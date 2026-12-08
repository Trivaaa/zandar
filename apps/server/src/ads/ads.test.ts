import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import Fastify from "fastify";
import { ADS_CAPABILITY, defaultAdsConfig, validateAdsConfig } from "@zandar/shared-types";
import { AdsService, CONFIG_TTL_MS, type AdsClient } from "./service";
import { memoryAdsStore, firestoreAdsStore } from "./store";
import { FirestoreConflictError, type Firestore, type FsDoc, type FsWrite } from "../google/firestore";
import { verifySsvQuery } from "./ssv";
import { COMPLETED_TTL_MS, CompletedCache, registerAdsRoutes } from "./routes";
import { createMemoryProfileStore } from "../profile/store";

async function fixture() {
  let now = Date.UTC(2026, 11, 1, 10);
  const store = memoryAdsStore(); store.durable = true;
  const service = new AdsService(store, "staging", () => now);
  const client: AdsClient = { uid: "tester", anonymous: true, version: 16, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.testers = [client.uid];
  config.placements["IN-01"] = true; config.placements["RW-01"] = true; config.placements["RW-02"] = true; config.placements["RW-03"] = true; config.placements["RW-04"] = true;
  await service.edit("draft", config, 0, "test"); await service.edit("publish", null, 1, "test");
  await service.snapshot(client);
  return { service, store, client, config, advance: (ms: number) => { now += ms; } };
}
test("schema rejects banner overlap, unsafe limits, unknown placements and invalid rollout", () => {
  const c = defaultAdsConfig(); c.placements["BN-01A"] = c.placements["BN-01B"] = true;
  assert.throws(() => validateAdsConfig(c));
  assert.throws(() => validateAdsConfig({ ...defaultAdsConfig(), rolloutPercent: NaN }));
  assert.throws(() => validateAdsConfig({ ...defaultAdsConfig(), interstitial: { ...c.interstitial, dailyCap: 101 } }));
  assert.throws(() => validateAdsConfig({ ...defaultAdsConfig(), interstitial: { ...c.interstitial, everyMatches: 0 } }));
  const open = validateAdsConfig({ ...defaultAdsConfig(), interstitial: { dailyCap: 10, cooldownMinutes: 0, everyMatches: 1, graceHours: 0, graceMatches: 0 } });
  assert.deepEqual(open.interstitial, { dailyCap: 10, cooldownMinutes: 0, everyMatches: 1, graceHours: 0, graceMatches: 0 });
  assert.throws(() => validateAdsConfig({ ...defaultAdsConfig(), placements: { ...defaultAdsConfig().placements, "BN-01C": true } }));
  assert.throws(() => validateAdsConfig({ ...defaultAdsConfig(), interstitial: { ...c.interstitial, graceHours: -1 } }));
  assert.equal(validateAdsConfig({ ...defaultAdsConfig(), interstitial: { ...c.interstitial, graceHours: 0 } }).interstitial.graceHours, 0);
});
test("graceHours 0 serves automatic ads on the first visit; 24 waits a day", async () => {
  const now = Date.UTC(2026, 11, 1, 10);
  const store = memoryAdsStore(); store.durable = true;
  const service = new AdsService(store, "production", () => now);
  const client: AdsClient = { uid: "tester", anonymous: true, version: 20, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.testers = [client.uid]; config.placements["IN-01"] = true; config.placements["BN-01B"] = true;
  await service.edit("draft", config, 0, "test"); await service.edit("publish", null, 1, "test");
  assert.equal((await service.snapshot(client)).placements["BN-01B"], false);
  config.interstitial.graceHours = 0;
  await service.edit("draft", config, 2, "test"); await service.edit("publish", null, 3, "test");
  const s = await service.snapshot(client);
  assert.equal(s.placements["BN-01B"], true); assert.equal(s.placements["IN-01"], true);
});
test("dev and non-durable stores cannot activate; staging and production can", async () => {
  const f = await fixture();
  assert.equal(new AdsService(f.store, "development").available(), false);
  assert.equal(new AdsService(f.store, "production").available(), true);
  assert.equal(new AdsService(memoryAdsStore(), "staging").available(), false);
  assert.equal(new AdsService(memoryAdsStore(), "production").available(), false);
  await assert.rejects(new AdsService(f.store, "development").edit("publish", null, 2, "test"));
});
test("production serves automatic ads but never rewards, even when an admin enables them", async () => {
  let now = Date.UTC(2026, 11, 1, 10);
  const store = memoryAdsStore(); store.durable = true;
  const service = new AdsService(store, "production", () => now);
  const client: AdsClient = { uid: "tester", anonymous: true, version: 17, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.testers = [client.uid];
  config.placements["IN-01"] = true; config.placements["BN-01A"] = true;
  config.placements["RW-01"] = config.placements["RW-02"] = config.placements["RW-03"] = config.placements["RW-04"] = true;
  await service.edit("draft", config, 0, "test"); await service.edit("publish", null, 1, "test");
  const first = await service.snapshot(client);
  assert.equal(first.environment, "production");
  assert.equal(first.enabled, true);
  for (const p of ["RW-01", "RW-02", "RW-03", "RW-04"] as const) assert.equal(first.placements[p], false);
  now += 25 * 3600000;
  const later = await service.snapshot(client);
  assert.equal(later.placements["IN-01"], true);
  assert.equal(later.placements["BN-01A"], true);
  await assert.rejects(service.offer(client, "RW-04", "", later.revision), /reward_disabled/);
  await assert.rejects(service.grantTest(client, "any"), /test_reward_disabled/);
});
test("default config waits for 2 completed matches and splits control 50 / B 50", async () => {
  const c = defaultAdsConfig();
  assert.equal(c.enabled, false);
  assert.equal(c.minCompletedMatches, 2);
  assert.deepEqual([c.experiment.controlPercent, c.experiment.aPercent], [50, 0]);
  const store = memoryAdsStore(); store.durable = true;
  const service = new AdsService(store, "production");
  const on = { ...c, enabled: true, audience: "all" as const };
  await service.edit("draft", on, 0, "test"); await service.edit("publish", null, 1, "test");
  const base: AdsClient = { uid: "u", anonymous: true, version: 17, capabilities: [ADS_CAPABILITY], completed: 1 };
  assert.equal((await service.snapshot(base)).enabled, false);
  assert.equal((await service.snapshot({ ...base, completed: 2 })).enabled, true);
});
test("audience, version and capability fail closed", async () => {
  const { service, client } = await fixture();
  assert.equal((await service.snapshot({ ...client, uid: "stranger" })).enabled, false);
  assert.equal((await service.snapshot({ ...client, capabilities: [] })).enabled, false);
  assert.equal((await service.snapshot({ ...client, version: 15 })).enabled, false);
  assert.equal((await service.snapshot(client)).placements["IN-01"], false);
});
test("new-user grace, verified matches, every second finish, concurrent reservation and global cooldown", async () => {
  const { service, client, advance } = await fixture();
  await service.recordMatch(client.uid, "m1"); await service.recordMatch(client.uid, "m2");
  assert.equal((await service.reserve(client, "m2")).allowed, false);
  advance(25 * 3600000);
  await service.recordMatch(client.uid, "m3"); await service.recordMatch(client.uid, "m4");
  assert.equal((await service.reserve(client, "invented")).allowed, false);
  assert.equal((await service.reserve(client, "m3")).allowed, false);
  assert.equal((await service.reserve({ ...client, completed: 2 }, "m4")).allowed, false);
  const results = await Promise.all([service.reserve(client, "m4"), service.reserve(client, "m4")]);
  assert.equal(results.filter(r => r.allowed).length, 1);
  await service.recordMatch(client.uid, "m5"); await service.recordMatch(client.uid, "m6");
  assert.equal((await service.reserve(client, "m6")).allowed, false);
  advance(21 * 60000);
  await service.recordMatch(client.uid, "m7"); await service.recordMatch(client.uid, "m8");
  assert.equal((await service.reserve(client, "m8")).allowed, true);
  advance(21 * 60000);
  await service.recordMatch(client.uid, "m9"); await service.recordMatch(client.uid, "m10");
  assert.equal((await service.reserve(client, "m10")).allowed, false);
});
test("published kill switch overrides an existing eligible snapshot and supports rollback", async () => {
  const { service, client, advance } = await fixture(); advance(25 * 3600000);
  await service.recordMatch(client.uid, "m1"); await service.recordMatch(client.uid, "m2");
  assert.equal((await service.snapshot(client)).placements["IN-01"], true);
  await service.edit("kill", null, 2, "stop");
  assert.equal((await service.reserve(client, "m2")).allowed, false);
  await service.edit("rollback", 2, 3, "restore");
  assert.equal((await service.snapshot(client)).enabled, true);
});
test("stale admin publishes/drafts are rejected", async () => {
  const { service, config } = await fixture();
  await service.edit("draft", config, 2, "edit");
  await assert.rejects(service.edit("publish", null, 2, "stale"));
  await assert.rejects(service.edit("draft", config, 2, "stale"));
});
test("reward grant is idempotent and survives kill, service recreation and retry", async () => {
  const { service, store, client } = await fixture();
  const offer = await service.offer(client, "RW-03", "bad").catch(() => null); assert.equal(offer, null);
  const reward = await service.offer(client, "RW-01", "");
  assert.equal((await service.offer(client, "RW-01", "")).id, reward.id);
  await service.edit("kill", null, 2, "stop");
  const granted = await service.grantTest(client, reward.id);
  const restored = new AdsService(store, "staging", service.now);
  assert.deepEqual(await restored.grantTest(client, reward.id), granted);
  assert.ok(granted.themeUntil > service.now());
  await assert.rejects(restored.grantTest({ ...client, uid: "stranger" }, reward.id));
});
test("base coins are once per match, reward doubles them and consumes interstitial opportunity", async () => {
  const { service, client, advance } = await fixture(); advance(25 * 3600000);
  await service.recordMatch(client.uid, "m1"); await service.recordMatch(client.uid, "m2");
  assert.equal((await service.baseCoins(client, "m2")).entitlements.coins, 10);
  assert.equal((await service.baseCoins(client, "m2")).entitlements.coins, 10);
  const o = await service.offer(client, "RW-03", "m2");
  assert.equal((await service.reserve(client, "m2")).allowed, false);
  assert.equal((await service.grantTest(client, o.id)).coins, 20);
  assert.equal((await service.grantTest(client, o.id)).coins, 20);
  await assert.rejects(service.cosmetic(client.uid, "buy_gold"));
});
test("no-ads entitlement disables automatic placements while voluntary reward remains", async () => {
  const { service, client, advance } = await fixture(); advance(25 * 3600000);
  const o = await service.offer(client, "RW-04", ""); await service.grantTest(client, o.id);
  const s = await service.snapshot(client); assert.equal(s.placements["IN-01"], false); assert.equal(s.placements["RW-01"], true);
  advance(61 * 60000); assert.equal((await service.snapshot(client)).placements["IN-01"], true);
});
test("stable experiment assignment, control and excluded users", async () => {
  const { service, client, config, advance } = await fixture(); advance(25 * 3600000);
  config.experiment = { id: "control-test", enabled: true, controlPercent: 100, aPercent: 0 };
  await service.edit("draft", config, 2, "control"); await service.edit("publish", null, 3, "control");
  const s = await service.snapshot(client); assert.equal(s.variant, "control"); assert.equal(s.placements["IN-01"], false);
  assert.equal((await service.snapshot(client)).variant, s.variant);
  config.excluded = [client.uid]; await service.edit("draft", config, 4, "exclude"); await service.edit("publish", null, 5, "exclude");
  assert.equal((await service.snapshot(client)).enabled, false);
});
test("SSV verifies raw signed query and rejects tampering/duplicate fields", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const encode = (raw: string) => `${raw}&signature=${sign("sha256", Buffer.from(raw), privateKey).toString("base64url")}&key_id=1`;
  const query = encode("custom_data=a%2Bb&transaction_id=tx");
  assert.equal(verifySsvQuery(query, pem).get("custom_data"), "a+b");
  assert.throws(() => verifySsvQuery(query.replace("transaction_id=tx", "transaction_id=forged"), pem));
  assert.throws(() => verifySsvQuery(encode("user_id=a&user_id=b"), pem));
});
test("HTTP auth, cache isolation and malformed request validation", async () => {
  const f = await fixture(); const app = Fastify();
  registerAdsRoutes(app, { service: f.service, store: createMemoryProfileStore(), requireUser: async (req, reply) => { if (req.headers.authorization !== "Bearer tester") { reply.code(401).send({ error: "auth" }); return null; } return { uid: "tester", anonymous: true, provider: "anonymous", emailVerified: false }; } });
  try {
    assert.equal((await app.inject({ method: "GET", url: "/api/admin/ads" })).statusCode, 404);
    assert.equal((await app.inject({ method: "POST", url: "/api/ads/config", payload: {} })).statusCode, 401);
    const res = await app.inject({ method: "POST", url: "/api/ads/config", headers: { authorization: "Bearer tester" }, payload: { version: 16, capabilities: [ADS_CAPABILITY] } });
    assert.equal(res.statusCode, 200); assert.equal(res.headers["cache-control"], "private, no-store");
    assert.equal((await app.inject({ method: "POST", url: "/api/ads/config", headers: { authorization: "Bearer tester" }, payload: { version: "16", capabilities: [] } })).statusCode, 400);
  } finally { await app.close(); }
});
test("Firestore CAS retries rather than losing concurrent updates", async () => {
  let saved: FsDoc | null = null; let revision = 0;
  const db = {
    async getDoc() { return saved ? structuredClone(saved) : null; },
    async commit(writes: FsWrite[]) {
      const w = writes[0]!; assert.equal(w.kind, "set"); if (w.kind !== "set") return;
      if ((w.exists === false && saved) || (w.updateTime !== undefined && w.updateTime !== saved?.updateTime)) throw new FirestoreConflictError("retry");
      saved = { fields: w.fields, updateTime: String(++revision) };
    },
  } as unknown as Firestore;
  const store = firestoreAdsStore(db, "staging");
  await Promise.all(Array.from({ length: 5 }, () => store.change("counter", () => ({ count: 0 }), value => ++value.count)));
  assert.equal((await store.read("counter", () => ({ count: 0 }))).count, 5);
});
test("issued reward amount survives a changed catalog and removal from testers", async () => {
  const { service, client, config } = await fixture();
  const offer = await service.offer(client, "RW-01", "", 2);
  config.rewards.themeHours = 1; config.testers = [];
  await service.edit("draft", config, 2, "change"); await service.edit("publish", null, 3, "change");
  const reward = await service.grantTest(client, offer.id);
  assert.equal(reward.themeUntil - service.now(), 24 * 3600000);
  await assert.rejects(service.offer(client, "RW-01", "", 2));
});
test("game and match-count targeting uses server facts", async () => {
  const { service, client, config, advance } = await fixture(); advance(25 * 3600000);
  config.games = ["bela"]; config.minCompletedMatches = 4; config.maxCompletedMatches = 10;
  await service.edit("draft", config, 2, "target"); await service.edit("publish", null, 3, "target");
  assert.equal((await service.snapshot({ ...client, completed: 11 })).enabled, false);
  await service.recordMatch(client.uid, "m1", "zandar"); await service.recordMatch(client.uid, "m2", "zandar");
  assert.equal((await service.reserve(client, "m2")).allowed, false);
  assert.equal((await service.baseCoins(client, "m2")).eligible, false);
  await service.recordMatch(client.uid, "m3", "bela"); await service.recordMatch(client.uid, "m4", "bela");
  assert.equal((await service.reserve(client, "m4")).allowed, true);
});
test("admin can loosen IN-01: every match, no cooldown, more than two a day", async () => {
  const now = Date.UTC(2026, 11, 1, 10);
  const store = memoryAdsStore(); store.durable = true;
  const service = new AdsService(store, "production", () => now);
  const client: AdsClient = { uid: "tester", anonymous: true, version: 20, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.testers = [client.uid]; config.placements["IN-01"] = true;
  config.interstitial = { dailyCap: 5, cooldownMinutes: 0, everyMatches: 1, graceHours: 0, graceMatches: 0 };
  await service.edit("draft", config, 0, "test"); await service.edit("publish", null, 1, "test");
  await service.snapshot(client);
  for (let n = 1; n <= 6; n++) {
    await service.recordMatch(client.uid, `m${n}`);
    assert.equal((await service.reserve(client, `m${n}`)).allowed, n <= 5, `partija ${n}`);
  }
});

// ---- Firestore budget (changelog: ads poll exhausted the daily read quota) ----

function countingDb() {
  const docs = new Map<string, FsDoc>(); let revision = 0; const counts = { get: 0, commit: 0 };
  const db = {
    async getDoc(path: string) { counts.get++; const d = docs.get(path); return d ? structuredClone(d) : null; },
    async commit(writes: FsWrite[]) {
      counts.commit++;
      for (const w of writes) {
        if (w.kind !== "set") { docs.delete(w.path); continue; }
        const cur = docs.get(w.path);
        if ((w.exists === false && cur) || (w.updateTime !== undefined && w.updateTime !== cur?.updateTime)) throw new FirestoreConflictError("retry");
        docs.set(w.path, { fields: w.fields, updateTime: String(++revision) });
      }
    },
  } as unknown as Firestore;
  return { db, counts };
}

test("Firestore store: unchanged existing doc is not rewritten; a missing doc is still created", async () => {
  const { db, counts } = countingDb();
  const store = firestoreAdsStore(db, "staging");
  assert.equal(await store.change("u", () => ({ n: 0 }), v => v.n), 0);
  assert.equal(counts.commit, 1, "missing doc is created (firstSeen persisted)");
  assert.equal(await store.change("u", () => ({ n: 0 }), v => v.n), 0);
  assert.equal(counts.commit, 1, "no-op change does not write");
  assert.equal(await store.change("u", () => ({ n: 0 }), v => ++v.n), 1);
  assert.equal(counts.commit, 2, "real change writes");
  assert.equal((await store.read("u", () => ({ n: 0 }))).n, 1);
});

test("snapshot polling writes once (first A/B assignment) and keeps the variant stable", async () => {
  const { db, counts } = countingDb();
  let now = Date.UTC(2026, 11, 1, 10);
  const service = new AdsService(firestoreAdsStore(db, "production"), "production", () => now);
  const client: AdsClient = { uid: "p1", anonymous: true, version: 20, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.audience = "all"; config.rolloutPercent = 100; config.placements["IN-01"] = true;
  config.experiment = { ...config.experiment, enabled: true };
  await service.edit("draft", config, 0, "t"); await service.edit("publish", null, 1, "t");
  const writesBefore = counts.commit;
  const first = await service.snapshot(client);
  assert.equal(counts.commit - writesBefore, 1, "new user doc + assignment");
  for (let i = 0; i < 5; i++) { now += 60000; assert.equal((await service.snapshot(client)).variant, first.variant); }
  assert.equal(counts.commit - writesBefore, 1, "polls do not write");
});

test("published config is cached for player requests; a local edit applies at once", async () => {
  let now = Date.UTC(2026, 11, 1, 10);
  const store = memoryAdsStore(); store.durable = true;
  let configReads = 0; const read = store.read.bind(store);
  store.read = async (key, fallback) => { if (key === "config") configReads++; return read(key, fallback); };
  const service = new AdsService(store, "production", () => now);
  const client: AdsClient = { uid: "p1", anonymous: true, version: 20, capabilities: [ADS_CAPABILITY], completed: 4 };
  const config = defaultAdsConfig(); config.enabled = true; config.audience = "all"; config.rolloutPercent = 100; config.experiment.enabled = false;
  config.placements["IN-01"] = true; config.interstitial = { dailyCap: 5, cooldownMinutes: 0, everyMatches: 1, graceHours: 0, graceMatches: 0 };
  await service.edit("draft", config, 0, "t"); await service.edit("publish", null, 1, "t");
  for (let i = 0; i < 10; i++) assert.equal((await service.snapshot(client)).enabled, true);
  assert.equal(configReads, 0, "edit primed the cache");
  await service.edit("kill", null, 2, "stop");
  assert.equal((await service.snapshot(client)).enabled, false, "kill switch is immediate");
  await service.recordMatch(client.uid, "m1");
  assert.equal((await service.reserve(client, "m1")).allowed, false);
  now += CONFIG_TTL_MS;
  await service.snapshot(client);
  assert.equal(configReads, 1, "re-read after the TTL");
  assert.equal((await service.admin()).revision, 3);
  assert.equal(configReads, 2, "admin always reads the store");
});

test("config poll caches the completed count; other actions and recorded results read fresh", async () => {
  const f = await fixture(); const app = Fastify();
  let now = 0; let completedMatches = 1; let reads = 0;
  const profiles = createMemoryProfileStore();
  profiles.getProfile = async () => { reads++; return { completedMatches } as Awaited<ReturnType<typeof profiles.getProfile>>; };
  const cache = new CompletedCache(() => now);
  registerAdsRoutes(app, { service: f.service, store: profiles, completed: cache, requireUser: async () => ({ uid: "tester", anonymous: true, provider: "anonymous", emailVerified: false }) });
  const call = (body: Record<string, unknown> = {}) => app.inject({ method: "POST", url: "/api/ads/config", headers: { authorization: "Bearer tester" }, payload: { version: 16, capabilities: [ADS_CAPABILITY], ...body } });
  try {
    assert.equal((await call()).statusCode, 200); assert.equal((await call({ action: "config" })).statusCode, 200);
    assert.equal(reads, 1, "two polls, one profile read");
    await call({ action: "reserve", matchId: "m1" }); await call({ action: "reserve", matchId: "m1" });
    assert.equal(reads, 3, "reserve always reads fresh");
    completedMatches = 2; cache.forget("tester");
    await call(); assert.equal(reads, 4, "a recorded result forces a fresh read");
    now += COMPLETED_TTL_MS; await call(); assert.equal(reads, 5, "TTL expiry");
  } finally { await app.close(); }
});

test("CompletedCache: a read in flight during forget() is not cached", async () => {
  const cache = new CompletedCache(() => 0);
  let release!: (n: number) => void;
  const pending = cache.get("u", () => new Promise<number>(r => { release = r; }));
  cache.forget("u"); release(1);
  assert.equal(await pending, 1);
  assert.equal(await cache.get("u", async () => 2), 2, "old count was not cached");
  assert.equal(await cache.get("u", async () => 3), 2, "fresh count is cached");
});
