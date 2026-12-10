import { test } from "node:test";
import assert from "node:assert/strict";

import Fastify from "fastify";

import type { AuthUser } from "../auth/idToken";
import { registerFriendRoutes } from "./friendRoutes";
import { createMemoryProfileStore } from "./store";

/** `Bearer user:<uid>` = nalog, `Bearer anon:<uid>` = gost (vidi routes.test.ts). */
async function fakeRequireUser(
  request: { headers: { authorization?: string | undefined } },
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
): Promise<AuthUser | null> {
  const m = /^Bearer (user|anon):(\w+)$/.exec(request.headers.authorization ?? "");
  if (!m) {
    reply.code(401).send({ code: "invalid" });
    return null;
  }
  return { uid: m[2]!, anonymous: m[1] === "anon", provider: "password", emailVerified: false };
}

async function setup() {
  const store = createMemoryProfileStore();
  await store.setNickname("u1", "Marko", "marko");
  await store.setNickname("u2", "Marina", "marina");
  await store.setNickname("u3", "Ana", "ana");
  const notified: string[][] = [];
  const tracked: { id: string | null | undefined; event: string; props: Record<string, unknown> }[] = [];
  let clock = 10 * 24 * 60 * 60 * 1000;
  const app = Fastify();
  registerFriendRoutes(app, {
    store,
    requireUser: fakeRequireUser,
    onFriendsChanged: (u) => notified.push(u),
    track: (id, event, props) => void tracked.push({ id, event, props: props as Record<string, unknown> }),
    now: () => clock,
  });
  const call = (method: "GET" | "POST" | "DELETE", url: string, who: string, payload?: object) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${who}` }, ...(payload ? { payload } : {}) });
  return { store, notified, tracked, call, now: () => clock, advance: (ms: number) => (clock += ms) };
}

test("profil je uslov: bez nadimka 403 nickname_required (i gost i nalog)", async () => {
  const { call } = await setup();
  assert.equal((await call("GET", "/api/friends", "anon:g1")).json().code, "nickname_required");
  assert.equal((await call("GET", "/api/friends", "user:bez")).json().code, "nickname_required");
});

test("R2: gost sa nadimkom šalje, prima i prihvata zahtjeve", async () => {
  const { call, store } = await setup();
  await store.setNickname("g1", "Dule", "dule");
  await store.setNickname("g2", "Zoki", "zoki");
  assert.deepEqual((await call("POST", "/api/friend-requests", "anon:g1", { profileId: "zoki" })).json(), { relation: "outgoing" });
  assert.deepEqual((await call("GET", "/api/friends", "anon:g2")).json().incoming.map((e: { nickname: string }) => e.nickname), ["Dule"]);
  assert.deepEqual((await call("POST", "/api/friend-requests/dule/accept", "anon:g2")).json(), { relation: "friends" });
  assert.deepEqual((await call("GET", "/api/friends", "anon:g1")).json().friends.map((e: { nickname: string }) => e.nickname), ["Zoki"]);
});

test("R0: izvor ide na zahtjev; sent jednom po upisu, accepted prihvatiocu sa wait_ms", async () => {
  const { call, store, tracked, advance } = await setup();
  await store.setNickname("g1", "Dule", "dule");
  const body = { profileId: "marko", source: "match_end", game: "bela", guestId: "guest-1", platform: "web" };
  await call("POST", "/api/friend-requests", "anon:g1", body);
  await call("POST", "/api/friend-requests", "anon:g1", body); // ponovljen — ni upis ni događaj
  assert.deepEqual((await store.getRequest("g1", "u1"))?.source, "match_end");
  advance(5000);
  await call("POST", "/api/friend-requests/dule/accept", "user:u1", { guestId: "guest-2", platform: "android" });
  assert.deepEqual(tracked.map((t) => [t.id, t.event, t.props]), [
    ["guest-1", "friend_request_sent", { source: "match_end", game: "bela", sender_registered: false, platform: "web" }],
    ["guest-2", "friend_request_accepted", { source: "match_end", wait_ms: 5000, receiver_registered: true, platform: "android" }],
  ]);
});

test("R0: obostran zahtjev = prihvatanje; stari klijent bez izvora ne šalje sent", async () => {
  const { call, tracked } = await setup();
  await call("POST", "/api/friend-requests", "user:u1", { profileId: "ana" });
  assert.equal(tracked.length, 0, "bez izvora (stari klijent) nema sent");
  await call("POST", "/api/friend-requests", "user:u3", { profileId: "marko", source: "search", guestId: "guest-3" });
  assert.deepEqual(tracked.map((t) => [t.event, t.props.source]), [["friend_request_accepted", "unknown"]]);
});

test("R14 nedavno za stolom: 7 dana, bez prijatelja, dolaznih, blokiranih i igrača bez profila; najviše 5", async () => {
  const { call, store, now, advance } = await setup();
  const t0 = now();
  const res = (opponents: string[], partner?: string) => ({
    place: 1, players: 4, mode: "quick_play" as const, opponents, ...(partner ? { partner } : {}), hands: 3, outcome: "win" as const,
  });
  for (const [uid, nick] of [["p1", "Pero"], ["p2", "Pavle"], ["p3", "Petra"], ["p4", "Pino"], ["p5", "Pupi"], ["p6", "Pajo"], ["old", "Stari"]] as const) {
    await store.setNickname(uid, nick, nick.toLowerCase());
  }
  await store.recordMatchResult("m0", "u1", "raub", res(["old"]), t0 - 8 * 24 * 60 * 60 * 1000);
  await store.recordMatchResult("m1", "u1", "bela", res(["u2", "bot:2"], "u3"), t0 - 3000);
  await store.recordMatchResult("m2", "u1", "poker", res(["p1", "p2", "p3", "human"]), t0 - 2000);
  await store.recordMatchResult("m3", "u1", "remi", res(["p4", "p5", "p6", "nobody"]), t0 - 1000);
  await store.setFriends("u1", "u3", true); // prijatelj — ne
  await store.setRequest("p6", "u1", true); // dolazni — već u „Zahtjevi"
  await store.setBlock("p5", "u1", true); // on blokirao mene — ne
  await store.setRequest("u1", "p4", true); // poslat — da, „Poslato"

  const recent = (await call("GET", "/api/friends", "user:u1")).json().recent as { nickname: string; game: string; relation: string; at: number }[];
  assert.deepEqual(recent.map((r) => [r.nickname, r.game, r.relation]), [
    ["Pino", "remi", "outgoing"],
    ["Pero", "poker", "none"],
    ["Pavle", "poker", "none"],
    ["Petra", "poker", "none"],
    ["Marina", "bela", "none"],
  ]);
  assert.doesNotMatch(JSON.stringify(recent), /"u2"|p1|bot:/, "nikad uid ni oznaka bota");
  advance(8 * 24 * 60 * 60 * 1000);
  assert.deepEqual((await call("GET", "/api/friends", "user:u1")).json().recent, []);
});

test("pretraga: ≥3 slova, prefiks, bez sebe i blokiranih, sa odnosom", async () => {
  const { call, store } = await setup();
  assert.equal((await call("GET", "/api/players/search?q=ma", "user:u1")).statusCode, 400);
  const res = await call("GET", "/api/players/search?q=MAR", "user:u3");
  assert.deepEqual(res.json(), {
    results: [
      { profileId: "marina", nickname: "Marina", avatar: null, relation: "none" },
      { profileId: "marko", nickname: "Marko", avatar: null, relation: "none" },
    ],
  });
  assert.doesNotMatch(res.body, /u1|u2/, "nikad uid");
  const self = await call("GET", "/api/players/search?q=mar", "user:u1");
  assert.deepEqual(self.json().results.map((r: { profileId: string }) => r.profileId), ["marina"]);

  await store.setBlock("u2", "u3", true);
  const hidden = await call("GET", "/api/players/search?q=mar", "user:u3");
  assert.deepEqual(hidden.json().results.map((r: { profileId: string }) => r.profileId), ["marko"], "ko me blokirao, nije u pretrazi");
});

test("zahtjev → dolazni → prihvati; kanal javlja broj; lista po abecedi", async () => {
  const { call, notified } = await setup();
  assert.deepEqual((await call("POST", "/api/friend-requests", "user:u1", { profileId: "marina" })).json(), { relation: "outgoing" });
  assert.deepEqual(notified.at(-1), ["u2", "u1"]);

  const inbox = (await call("GET", "/api/friends", "user:u2")).json();
  assert.deepEqual(inbox.incoming, [{ profileId: "marko", nickname: "Marko", avatar: null }]);

  assert.deepEqual((await call("POST", "/api/friend-requests/marko/accept", "user:u2")).json(), { relation: "friends" });
  await call("POST", "/api/friend-requests", "user:u3", { profileId: "marko" });
  await call("POST", "/api/friend-requests/ana/accept", "user:u1");
  const list = (await call("GET", "/api/friends", "user:u1")).json();
  assert.deepEqual(list.friends.map((f: { nickname: string }) => f.nickname), ["Ana", "Marina"]);
  assert.deepEqual(list.incoming, []);

  assert.deepEqual((await call("DELETE", "/api/friends/ana", "user:u1")).json(), { relation: "none" });
  assert.equal((await call("POST", "/api/friend-requests", "user:u1", { profileId: "nepostoji" })).statusCode, 404);
});

test("povuci i odbij", async () => {
  const { call } = await setup();
  await call("POST", "/api/friend-requests", "user:u1", { profileId: "ana" });
  assert.deepEqual((await call("DELETE", "/api/friend-requests/ana", "user:u1")).json(), { relation: "none" });
  await call("POST", "/api/friend-requests", "user:u1", { profileId: "ana" });
  assert.deepEqual((await call("POST", "/api/friend-requests/marko/decline", "user:u3")).json(), { relation: "none" });
  assert.deepEqual((await call("GET", "/api/friends", "user:u3")).json().incoming, []);
});

test("§8 push za zahtjev: samo kad je zahtjev upisan — tiho odbijen (blokada) ne šalje", async () => {
  const store = createMemoryProfileStore();
  await store.setNickname("u1", "Marko", "marko");
  await store.setNickname("u2", "Ana", "ana");
  const sent: { from: string; to: string }[] = [];
  const app = Fastify();
  registerFriendRoutes(app, {
    store,
    requireUser: fakeRequireUser,
    onRequestSent: (from, to) => sent.push({ from: from.nickname, to }),
  });
  const send = (who: string, profileId: string) =>
    app.inject({ method: "POST", url: "/api/friend-requests", headers: { authorization: `Bearer ${who}` }, payload: { profileId } });

  await send("user:u1", "ana");
  assert.deepEqual(sent, [{ from: "Marko", to: "u2" }]);

  await store.setBlock("u2", "u1", false);
  await store.setRequest("u1", "u2", false);
  await store.setBlock("u2", "u1", true);
  await send("user:u1", "ana");
  assert.equal(sent.length, 1, "blokirani ne pravi buku kod blokatora");

  await send("user:u2", "marko");
  assert.equal(sent.length, 1, "blokator ne može slati zahtjev blokiranom (relation blocked)");
});
