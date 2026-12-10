import { test } from "node:test";
import assert from "node:assert/strict";

import Fastify from "fastify";
import { checkNickname, NICKNAME_CHANGE_INTERVAL_MS } from "@zandar/shared-types";

import type { AuthUser } from "../auth/idToken";
import { registerProfileRoutes } from "./routes";
import { createMemoryProfileStore, type ProfileStore } from "./store";

/**
 * Lažna prijava: `Bearer user:<uid>` = nalog, `Bearer anon:<uid>` = gost,
 * ostalo = 401. Pravu provjeru tokena pokriva `auth/idToken.test.ts`.
 */
async function fakeRequireUser(
  request: { headers: { authorization?: string | undefined } },
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
): Promise<AuthUser | null> {
  const m = /^Bearer (user|anon):(\w+)(?::(\d+))?$/.exec(request.headers.authorization ?? "");
  if (!m) {
    reply.code(401).send({ code: "invalid" });
    return null;
  }
  return {
    uid: m[2]!,
    anonymous: m[1] === "anon",
    provider: m[1] === "anon" ? "anonymous" : "password",
    emailVerified: false,
    // `user:u1:<ms>` = prijava u tom trenutku (auth_time).
    ...(m[3] ? { authTime: Number(m[3]) } : {}),
  };
}

function setup(
  store: ProfileStore = createMemoryProfileStore(),
  sharesPrivateTable?: (viewerUid: string, targetUid: string, roomId: string) => boolean,
) {
  let clock = 1_000_000_000;
  const app = Fastify();
  const unbound: string[] = [];
  registerProfileRoutes(app, {
    store,
    requireUser: fakeRequireUser,
    now: () => clock,
    unbindDevices: (uid) => unbound.push(uid),
    ...(sharesPrivateTable ? { sharesPrivateTable } : {}),
  });
  const as = (who: string) => ({ authorization: `Bearer ${who}` });
  return {
    app,
    store,
    unbound,
    now: () => clock,
    as,
    advance: (ms: number) => (clock += ms),
    check: async (who: string, n: string) =>
      (await app.inject({ method: "GET", url: `/api/nicknames/check?n=${encodeURIComponent(n)}`, headers: as(who) })),
    setNick: (who: string, nickname: unknown) =>
      app.inject({ method: "PUT", url: "/api/me/nickname", headers: as(who), payload: { nickname } }),
  };
}

test("bez prijave nema ničega", async () => {
  const { app } = setup();
  for (const [method, url] of [["GET", "/api/me"], ["GET", "/api/nicknames/check?n=abc"], ["PUT", "/api/me/nickname"], ["PUT", "/api/me/avatar"]] as const) {
    assert.equal((await app.inject({ method, url })).statusCode, 401, url);
  }
});

test("/api/me: gost bez profila", async () => {
  const { app, as } = setup();
  const res = await app.inject({ method: "GET", url: "/api/me", headers: as("anon:g1") });
  assert.deepEqual(res.json(), {
    uid: "g1",
    anonymous: true,
    completedMatches: 0,
    completedMatchesByGame: { zandar: 0, poker: 0, raub: 0, bela: 0, remi: 0, tablic: 0 },
    stats: { v: 1, since: null, byGame: {} },
    statsVisible: true,
    nickname: null,
    avatar: null,
    nicknameChangeAllowedAt: null,
  });
});

test("/api/me: statistika po igri (SPEC_STATISTIKA F0)", async () => {
  const { app, as, store } = setup();
  const base = { place: 1, players: 3, mode: "quick_play" as const, opponents: ["bot:2", "bot:3"], hands: 9 };
  await store.recordMatchResult("m1", "u1", "raub", { ...base, outcome: "win" }, 1000);
  await store.recordMatchResult("m2", "u1", "raub", { ...base, outcome: "win" }, 2000);
  await store.recordMatchResult("m3", "u1", "raub", { ...base, place: null, outcome: "abandon", left: true }, 3000);
  const me = (await app.inject({ method: "GET", url: "/api/me", headers: as("user:u1") })).json() as Record<string, unknown>;
  assert.equal(me.completedMatches, 2, "napuštena se ne broji u završene");
  assert.deepEqual(me.stats, {
    v: 1,
    since: 1000,
    byGame: { raub: { won: 2, lost: 0, abandoned: 1, streak: 0, bestStreak: 2, lastAt: 3000, tables: { "3": 3 } } },
  });
  assert.ok(!JSON.stringify(me).includes("bot:"), "protivnici i oznaka bota nikad ne idu klijentu");
});

test("provjera: oblik (sa znakom), zabranjena riječ, slobodan, svoj", async () => {
  const { check, setNick } = setup();
  assert.deepEqual((await check("user:u1", "Marko Polo")).json(), {
    status: "invalid",
    problem: "invalid_chars",
    char: " ",
  });
  assert.deepEqual((await check("user:u1", "ab")).json(), { status: "invalid", problem: "too_short" });
  // K6: ni riječ ni razlog.
  assert.deepEqual((await check("user:u1", "Kreten")).json(), { status: "blocked" });
  assert.deepEqual((await check("user:u1", " Marko ")).json(), { status: "free", nickname: "Marko" });
  await setNick("user:u1", "Marko");
  assert.deepEqual((await check("user:u1", "MARKO")).json(), { status: "own", nickname: "MARKO" });
});

test("zauzet: tri slobodna, ispravna prijedloga, nijedan nije zauzet", async () => {
  const { check, setNick } = setup();
  await setNick("user:u1", "Marko");
  const body = (await check("user:u2", "marko")).json() as { status: string; suggestions: string[] };
  assert.equal(body.status, "taken");
  assert.equal(body.suggestions.length, 3);
  for (const s of body.suggestions) {
    assert.equal(checkNickname(s).ok, true, s);
    assert.match(s, /^Marko/i);
    assert.equal(((await check("user:u2", s)).json() as { status: string }).status, "free", s);
  }
});

test("upis: gost ne može, nalog može; brava od prve promjene", async () => {
  const { setNick, advance } = setup();
  assert.equal((await setNick("anon:g1", "Marko")).statusCode, 403);
  assert.equal(((await setNick("anon:g1", "Marko")).json() as { code: string }).code, "account_required");

  const first = await setNick("user:u1", "Marko");
  assert.equal(first.statusCode, 200);
  assert.equal((first.json() as { nickname: string }).nickname, "Marko");
  assert.equal((first.json() as { nicknameChangeAllowedAt: number | null }).nicknameChangeAllowedAt, null);

  advance(1);
  const second = await setNick("user:u1", "Zvonko");
  assert.equal(second.statusCode, 200);
  const lockedUntil = (second.json() as { nicknameChangeAllowedAt: number }).nicknameChangeAllowedAt;
  assert.ok(lockedUntil > 0, "poslije prve promjene profil javlja bravu (P2)");

  const third = await setNick("user:u1", "Petar");
  assert.equal(third.statusCode, 423);
  assert.deepEqual(third.json(), { code: "locked", allowedAt: lockedUntil });

  advance(NICKNAME_CHANGE_INTERVAL_MS);
  assert.equal((await setNick("user:u1", "Petar")).statusCode, 200);
});

test("upis: neispravan, zabranjen i zauzet nadimak", async () => {
  const { setNick } = setup();
  assert.deepEqual((await setNick("user:u1", "a@b")).json(), {
    code: "invalid",
    status: "invalid",
    problem: "invalid_chars",
    char: "@",
  });
  const blocked = await setNick("user:u1", "ustaša");
  assert.equal(blocked.statusCode, 400);
  assert.deepEqual(blocked.json(), { code: "blocked" });
  await setNick("user:u1", "Ana");
  const taken = await setNick("user:u2", "ANA");
  assert.equal(taken.statusCode, 409);
  assert.equal((taken.json() as { code: string }).code, "taken");
});

test("avatar: samo a1–a10, gost ne može", async () => {
  const { app, as } = setup();
  const put = (who: string, avatar: unknown) =>
    app.inject({ method: "PUT", url: "/api/me/avatar", headers: as(who), payload: { avatar } });
  assert.equal((await put("anon:g1", "lisica")).statusCode, 403);
  assert.equal((await put("user:u1", "a1")).statusCode, 400);
  const ok = await put("user:u1", "medvjed");
  assert.equal(ok.statusCode, 200);
  assert.equal((ok.json() as { avatar: string }).avatar, "medvjed");
});

test("T6 abandon: gost se briše (204), nalog ne može da obriše sebe ovom rutom (403)", async () => {
  const { app, as, store } = setup();
  await store.recordCompletedMatch("m1", "g1", "zandar");
  const res = await app.inject({ method: "POST", url: "/api/me/abandon", headers: as("anon:g1") });
  assert.equal(res.statusCode, 204);
  assert.equal(await store.getProfile("g1"), null);

  await store.recordCompletedMatch("m1", "u1", "zandar");
  const acc = await app.inject({ method: "POST", url: "/api/me/abandon", headers: as("user:u1") });
  assert.equal(acc.statusCode, 403);
  assert.deepEqual(await store.getProfile("u1"), { completedMatches: 1, completedMatchesByGame: { zandar: 1 } });
});

test("tok c: brisanje naloga traži nalog i prijavu iz zadnjih 5 minuta", async () => {
  const { app, as, store, unbound, setNick, now } = setup();
  await setNick("user:u1", "Marko");
  await store.recordCompletedMatch("m1", "u1", "zandar");
  const del = (who: string) => app.inject({ method: "DELETE", url: "/api/me", headers: as(who) });

  assert.equal((await del("anon:g1")).statusCode, 403);
  const noAuthTime = await del("user:u1");
  assert.equal(noAuthTime.statusCode, 401);
  assert.equal((noAuthTime.json() as { code: string }).code, "recent_login_required");
  assert.equal((await del(`user:u1:${now() - 6 * 60 * 1000}`)).statusCode, 401, "stara prijava");
  assert.ok(await store.getProfile("u1"), "ništa nije obrisano prije svježe prijave");

  assert.equal((await del(`user:u1:${now() - 60 * 1000}`)).statusCode, 204);
  assert.equal(await store.getProfile("u1"), null);
  assert.deepEqual(unbound, ["u1"]);
  assert.equal(await store.nicknameAvailability("marko", "u2", now()), "taken", "nadimak rezervisan");
});

test("tuđi profil: samo javno lice; nepoznat, napušten nadimak i gost → 404", async () => {
  const { app, as, store, setNick, advance } = setup();
  await setNick("user:u1", "Marko");
  await store.setAvatar("u1", "jez");
  await store.recordCompletedMatch("m1", "u1", "zandar");
  const get = (who: string, id: string) => app.inject({ method: "GET", url: `/api/profiles/${id}`, headers: as(who) });

  const res = await get("anon:g1", "marko");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), {
    profileId: "marko",
    nickname: "Marko",
    avatar: "jez",
    completedMatches: 1,
    relation: "none",
  });
  assert.doesNotMatch(res.body, /u1|email|provider|password/, "G4: nikad uid, e-mail ni način prijave");
  assert.equal((await get("user:u1", "MARKO")).json().relation, "self");
  assert.equal((await get("user:u2", "nepostoji")).statusCode, 404);

  advance(1);
  await setNick("user:u1", "Zvonko");
  assert.equal((await get("user:u2", "marko")).statusCode, 404, "stari nadimak više ne vodi na profil");
  assert.equal((await get("user:u2", "zvonko")).statusCode, 200);
});

test("§6.9 blokada: samo nalog, ne sebe, odnos „blocked\" u profilu, odblokiranje", async () => {
  const { app, as, setNick } = setup();
  await setNick("user:u1", "Marko");
  await setNick("user:u2", "Ana");
  const block = (who: string, id: string, method: "POST" | "DELETE" = "POST") =>
    app.inject({ method, url: `/api/blocks/${id}`, headers: as(who) });
  const relation = async (who: string, id: string) =>
    ((await app.inject({ method: "GET", url: `/api/profiles/${id}`, headers: as(who) })).json() as { relation: string }).relation;

  assert.equal((await block("anon:g1", "marko")).statusCode, 403);
  assert.equal((await block("user:u1", "marko")).statusCode, 400, "ne sebe");
  assert.equal((await block("user:u1", "nepostoji")).statusCode, 404);
  assert.equal((await block("user:u2", "marko")).statusCode, 204);
  assert.equal(await relation("user:u2", "marko"), "blocked");
  assert.equal(await relation("user:u1", "ana"), "none", "blokirani ne saznaje ništa");
  assert.equal((await block("user:u2", "marko", "DELETE")).statusCode, 204);
  assert.equal(await relation("user:u2", "marko"), "none");
});

test("§6.9 prijava: i gost; razlog sa spiska; ne sebe; 10 dnevno", async () => {
  const reports: unknown[] = [];
  const store = createMemoryProfileStore();
  const spy: ProfileStore = { ...store, addReport: async (r) => void reports.push(r) };
  const { app, as, setNick } = setup(spy);
  await setNick("user:u1", "Marko");
  const report = (who: string, body: object) =>
    app.inject({ method: "POST", url: "/api/reports", headers: as(who), payload: body });

  assert.equal((await report("anon:g1", { profileId: "marko", reason: "nickname" })).statusCode, 204);
  assert.deepEqual(reports[0], { reporterUid: "g1", reportedUid: "u1", nickname: "Marko", reason: "nickname", at: 1_000_000_000 });
  assert.equal((await report("anon:g1", { profileId: "marko", reason: "spam" })).statusCode, 400);
  assert.equal((await report("user:u1", { profileId: "marko", reason: "other" })).statusCode, 400, "ne sebe");
  for (let i = 0; i < 9; i++) await report("anon:g2", { profileId: "marko", reason: "harassment" });
  assert.equal((await report("anon:g2", { profileId: "marko", reason: "harassment" })).statusCode, 204);
  assert.equal((await report("anon:g2", { profileId: "marko", reason: "harassment" })).statusCode, 429);
});

test("previše provjera u minuti → 429", async () => {
  const { check } = setup();
  for (let i = 0; i < 60; i++) assert.equal((await check("user:u1", `abc${i}`)).statusCode, 200);
  const over = await check("user:u1", "abc");
  assert.equal(over.statusCode, 429);
  assert.equal((await check("user:u2", "abc")).statusCode, 200, "limit je po igraču");
});

test("skladište ne odgovara → 503 store_unavailable, ne 500", async () => {
  const broken: ProfileStore = {
    ...createMemoryProfileStore(),
    getProfile: async () => {
      throw new Error("Firestore get 503");
    },
  };
  const { app, as } = setup(broken);
  const res = await app.inject({ method: "GET", url: "/api/me", headers: as("user:u1") });
  assert.equal(res.statusCode, 503);
  assert.equal((res.json() as { code: string }).code, "store_unavailable");
});

// ---------------------------------------------------------------------------
// SPEC_STATISTIKA v0.3 — tuđa statistika: prijatelji i isti privatni sto
// ---------------------------------------------------------------------------

const R = { place: 1, players: 4, mode: "private_room" as const, opponents: ["bot:2", "u2"], hands: 5 };

async function statsSetup() {
  // Sto „sto1" je privatan i u njemu sjede u1 i u2; u3 nije za stolom.
  const ctx = setup(createMemoryProfileStore(), (viewer, target, room) =>
    room === "sto1" && [viewer, target].every((u) => u === "u1" || u === "u2"),
  );
  await ctx.setNick("user:u1", "Marko");
  await ctx.setNick("user:u2", "Ana");
  await ctx.setNick("user:u3", "Zoki");
  await ctx.store.recordMatchResult("m1", "u1", "raub", { ...R, outcome: "win" }, 1000);
  await ctx.store.recordMatchResult("m2", "u1", "raub", { ...R, place: 3, outcome: "loss" }, 2000);
  await ctx.store.recordMatchResult("m3", "u1", "raub", { ...R, place: null, outcome: "abandon", left: true }, 3000);
  const get = (who: string, room?: string) =>
    ctx.app.inject({ method: "GET", url: `/api/profiles/marko${room ? `?room=${room}` : ""}`, headers: ctx.as(who) });
  return { ...ctx, get };
}

test("tuđa statistika: isti privatni sto vidi, tuđi sto i brza igra bez prijateljstva ne vide", async () => {
  const { get } = await statsSetup();
  const atTable = (await get("user:u2", "sto1")).json() as { stats?: unknown };
  assert.deepEqual(atTable.stats, {
    v: 1,
    since: 1000,
    showCompletes: false,
    byGame: { raub: { won: 1, lost: 1, abandoned: 0, streak: 0, bestStreak: 1, tables: { "4": 3 } } },
  });
  assert.equal((await get("user:u2")).json().stats, undefined, "bez sobe i bez prijateljstva");
  assert.equal((await get("user:u3", "sto1")).json().stats, undefined, "u3 ne sjedi za tim stolom");
  assert.equal((await get("user:u2", "drugi")).json().stats, undefined, "podmetnuta soba");
});

test("tuđa statistika: prijatelj vidi bez sobe; odgovor nikad ne nosi bot:, lastAt ni protivnike", async () => {
  const { get, store } = await statsSetup();
  await store.setFriends("u1", "u2", true);
  const res = await get("user:u2");
  assert.ok((res.json() as { stats?: unknown }).stats);
  assert.doesNotMatch(res.body, /bot:|lastAt|opponents|u1/);
});

test("tuđa statistika: skrivena ili blokada u bilo kom smjeru → nema je; sebi se ne šalje", async () => {
  const { get, store, app, as } = await statsSetup();
  await store.setFriends("u1", "u2", true);
  const hide = await app.inject({ method: "PUT", url: "/api/me/stats-visibility", headers: as("user:u1"), payload: { visible: false } });
  assert.equal(hide.statusCode, 200);
  assert.equal((hide.json() as { statsVisible: boolean }).statsVisible, false);
  assert.equal((await get("user:u2", "sto1")).json().stats, undefined, "skrivena");
  await app.inject({ method: "PUT", url: "/api/me/stats-visibility", headers: as("user:u1"), payload: { visible: true } });
  assert.ok((await get("user:u2", "sto1")).json().stats, "ponovo vidljiva");

  await store.setBlock("u1", "u2", true);
  assert.equal((await get("user:u2", "sto1")).json().stats, undefined, "vlasnik blokirao gledaoca");
  await store.setBlock("u1", "u2", false);
  await store.setBlock("u2", "u1", true);
  assert.equal((await get("user:u2", "sto1")).json().stats, undefined, "gledalac blokirao vlasnika");
  assert.equal((await get("user:u1", "sto1")).json().stats, undefined, "svoje se gleda na profilu");
});

test("prekidač: samo nalog, samo boolean", async () => {
  const { app, as } = setup();
  const put = (who: string, payload: unknown) =>
    app.inject({ method: "PUT", url: "/api/me/stats-visibility", headers: as(who), payload: payload as object });
  assert.equal((await put("anon:g1", { visible: false })).statusCode, 403);
  assert.equal((await put("user:u1", { visible: "ne" })).statusCode, 400);
});
