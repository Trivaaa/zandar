import { test } from "node:test";
import assert from "node:assert/strict";

import Fastify from "fastify";
import { checkNickname, NICKNAME_CHANGE_INTERVAL_MS, PROFILE_AVATARS } from "@zandar/shared-types";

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
  const tracked: { id: string | null | undefined; event: string; props: Record<string, unknown> }[] = [];
  const changed: string[][] = [];
  const profileDeleted: string[] = [];
  registerProfileRoutes(app, {
    store,
    requireUser: fakeRequireUser,
    now: () => clock,
    unbindDevices: (uid) => unbound.push(uid),
    onFriendsChanged: (uids) => changed.push(uids),
    onProfileDeleted: (uid) => profileDeleted.push(uid),
    // `user:<uid>` / `anon:<uid>` kao tokeni naloga za R6.
    verifyToken: async (token) => {
      const m = /^(user|anon):(\w+)$/.exec(token);
      return m ? { uid: m[2]!, anonymous: m[1] === "anon", provider: "password", emailVerified: false } : null;
    },
    track: (id, event, props) => void tracked.push({ id, event, props: props as Record<string, unknown> }),
    random: () => 0,
    ...(sharesPrivateTable ? { sharesPrivateTable } : {}),
  });
  const as = (who: string) => ({ authorization: `Bearer ${who}` });
  return {
    app,
    store,
    unbound,
    tracked,
    changed,
    profileDeleted,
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

test("R1 upis: i gost uzima nadimak i dobija avatar; nalog bez avatara ostaje bez", async () => {
  const { setNick, store } = setup();
  const guest = await setNick("anon:g1", "Dule");
  assert.equal(guest.statusCode, 200);
  assert.equal((guest.json() as { nickname: string }).nickname, "Dule");
  assert.equal((guest.json() as { avatar: string }).avatar, PROFILE_AVATARS[0], "nasumičan avatar (random = 0)");
  assert.equal(await store.uidForNickname("dule"), "g1");
  // Drugi nadimak gosta (promjena) ne mijenja avatar.
  await store.setAvatar("g1", "sova");
  assert.equal((await setNick("anon:g1", "Dule2")).json().avatar, "sova");

  assert.equal((await setNick("user:u9", "Marko")).json().avatar, null, "nalog bira avatar sam (kao do sada)");
});

test("R0 profile_claimed: samo prvi nadimak, sa izvorom i registracijom", async () => {
  const { app, as, tracked } = setup();
  const put = (who: string, payload: object) => app.inject({ method: "PUT", url: "/api/me/nickname", headers: as(who), payload });
  await put("anon:g1", { nickname: "Dule", from: "match_end", guestId: "guest-1", platform: "android" });
  await put("anon:g1", { nickname: "Dule2", from: "match_end", guestId: "guest-1" });
  await put("user:u1", { nickname: "Marko", from: "nešto", guestId: "guest-2" });
  assert.deepEqual(tracked.map((t) => [t.id, t.event, t.props]), [
    ["guest-1", "profile_claimed", { from: "match_end", registered: false, platform: "android" }],
    ["guest-2", "profile_claimed", { from: "unknown", registered: true }],
  ]);
});

test("upis: brava od prve promjene", async () => {
  const { setNick, advance } = setup();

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

test("avatar: samo poznati, i gost (R1)", async () => {
  const { app, as } = setup();
  const put = (who: string, avatar: unknown) =>
    app.inject({ method: "PUT", url: "/api/me/avatar", headers: as(who), payload: { avatar } });
  assert.equal((await put("anon:g1", "lisica")).statusCode, 200);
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

test("§6.9 blokada: i gost (R2), ne sebe, odnos „blocked\" u profilu, odblokiranje", async () => {
  const { app, as, setNick } = setup();
  await setNick("user:u1", "Marko");
  await setNick("user:u2", "Ana");
  const block = (who: string, id: string, method: "POST" | "DELETE" = "POST") =>
    app.inject({ method, url: `/api/blocks/${id}`, headers: as(who) });
  const relation = async (who: string, id: string) =>
    ((await app.inject({ method: "GET", url: `/api/profiles/${id}`, headers: as(who) })).json() as { relation: string }).relation;

  assert.equal((await block("anon:g1", "marko")).statusCode, 204, "gost smije blokirati");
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

test("prekidač: i gost, samo boolean", async () => {
  const { app, as } = setup();
  const put = (who: string, payload: unknown) =>
    app.inject({ method: "PUT", url: "/api/me/stats-visibility", headers: as(who), payload: payload as object });
  assert.equal((await put("anon:g1", { visible: false })).statusCode, 200);
  assert.equal((await put("user:u1", { visible: "ne" })).statusCode, 400);
});

// ---------------------------------------------------------------------------
// SPEC_PRIJATELJI_SA_STOLA — R6 spajanje, R8 brisanje profila gosta, R0
// ---------------------------------------------------------------------------

test("R6 abandon sa tokenom naloga: prijatelji, zahtjevi i blokade gosta prelaze na nalog", async () => {
  const { app, as, store, changed } = setup();
  for (const [uid, nick] of [["g1", "Gost"], ["u1", "Nalog"], ["a", "Ana"], ["b", "Bojan"], ["c", "Cica"], ["d", "Dino"], ["e", "Edo"]] as const) {
    await store.setNickname(uid, nick, nick.toLowerCase());
  }
  await store.setFriends("g1", "a", true);
  await store.setFriends("u1", "b", true);
  await store.setFriends("g1", "b", true); // već prijatelj naloga
  await store.setRequest("c", "g1", true, 500, { source: "match_end", game: "bela" });
  await store.setRequest("g1", "d", true, 600, { source: "recent" });
  await store.setBlock("g1", "e", true);
  await store.setFriends("g1", "u1", true); // gost i nalog — nikad sami sa sobom

  const res = await app.inject({
    method: "POST",
    url: "/api/me/abandon",
    headers: as("anon:g1"),
    payload: { accountToken: "user:u1" },
  });
  assert.equal(res.statusCode, 204);
  assert.deepEqual((await store.friendUids("u1")).sort(), ["a", "b"]);
  assert.deepEqual(await store.getRequest("c", "u1"), { at: 500, source: "match_end", game: "bela" });
  assert.deepEqual(await store.getRequest("u1", "d"), { at: 600, source: "recent" });
  assert.equal(await store.isBlocked("u1", "e"), true);
  assert.equal(await store.uidForNickname("gost"), null, "nadimak gosta oslobođen (rezervisan)");
  assert.deepEqual(await store.friendUids("g1"), [], "gost nema više ništa");
  assert.ok(changed.flat().includes("u1"));
});

test("R6 abandon: zahtjev preko blokade naloga se ne prenosi; uzajamni zahtjev = prijatelji", async () => {
  const { app, as, store } = setup();
  for (const uid of ["g1", "u1", "x", "y"]) await store.setNickname(uid, `N${uid}`, `n${uid}`);
  await store.setRequest("x", "g1", true, 1);
  await store.setBlock("u1", "x", true);
  await store.setRequest("y", "g1", true, 2);
  await store.setRequest("u1", "y", true, 3);
  await app.inject({ method: "POST", url: "/api/me/abandon", headers: as("anon:g1"), payload: { accountToken: "user:u1" } });
  assert.equal(await store.hasRequest("x", "u1"), false, "blokirani ne prelazi");
  assert.equal(await store.areFriends("u1", "y"), true, "nalog je već tražio y, a y je tražio gosta");
});

test("R6 abandon bez tokena (stari klijent) ili sa tuđim/gostujućim tokenom: briše bez spajanja", async () => {
  const { app, as, store } = setup();
  for (const uid of ["g1", "g2", "u1", "a"]) await store.setNickname(uid, `N${uid}`, `n${uid}`);
  await store.setFriends("g1", "a", true);
  await store.setFriends("g2", "a", true);
  await app.inject({ method: "POST", url: "/api/me/abandon", headers: as("anon:g1") });
  await app.inject({ method: "POST", url: "/api/me/abandon", headers: as("anon:g2"), payload: { accountToken: "anon:g3" } });
  assert.deepEqual(await store.friendUids("u1"), []);
  assert.deepEqual(await store.friendUids("a"), []);
});

test("R8 gost briše profil: nadimak rezervisan, prijatelji i zahtjevi nestaju, statistika ostaje", async () => {
  const { app, as, store, setNick, profileDeleted, changed } = setup();
  await setNick("anon:g1", "Dule");
  await setNick("user:u1", "Marko");
  await store.setFriends("g1", "u1", true);
  await store.recordMatchResult("m1", "g1", "raub", { place: 1, players: 2, mode: "quick_play", opponents: ["u1"], hands: 3, outcome: "win" }, 5);
  const del = (who: string) => app.inject({ method: "DELETE", url: "/api/me/profile", headers: as(who) });

  assert.equal((await del("user:u1")).statusCode, 403, "nalog briše nalog, ne profil");
  const res = await del("anon:g1");
  assert.equal(res.statusCode, 200);
  assert.equal((res.json() as { nickname: string | null }).nickname, null);
  assert.equal((res.json() as { avatar: string | null }).avatar, null);
  assert.equal((res.json() as { completedMatches: number }).completedMatches, 1, "statistika ostaje");
  assert.equal(await store.areFriends("g1", "u1"), false);
  assert.equal(await store.uidForNickname("dule"), null);
  assert.equal(((await setNick("user:u2", "Dule")).json() as { code: string }).code, "taken", "rezervacija 30 dana");
  assert.deepEqual(profileDeleted, ["g1"]);
  assert.ok(changed.some((c) => c.includes("u1")), "prijatelj dobija novo stanje");
  assert.equal((await store.getProfile("g1"))?.recent, undefined);
});

test("R0 player_blocked / player_reported: izvor i registracija", async () => {
  const { app, as, setNick, tracked } = setup();
  await setNick("user:u1", "Marko");
  await app.inject({ method: "POST", url: "/api/blocks/marko", headers: as("anon:g1"), payload: { source: "match_end", guestId: "guest-1" } });
  await app.inject({ method: "POST", url: "/api/reports", headers: as("user:u2"), payload: { profileId: "marko", reason: "nickname", source: "x", guestId: "guest-2" } });
  assert.deepEqual(tracked.filter((t) => t.event !== "profile_claimed").map((t) => [t.id, t.event, t.props]), [
    ["guest-1", "player_blocked", { source: "match_end", registered: false }],
    ["guest-2", "player_reported", { source: "unknown", registered: true }],
  ]);
});

test("R3 /api/relations: odnos prema više igrača, iz ugla gledaoca, najviše 8", async () => {
  const { app, as, store, setNick } = setup();
  await setNick("user:u1", "Marko");
  await setNick("user:u2", "Ana");
  await setNick("anon:g1", "Dule");
  await store.setRequest("g1", "u1", true);
  await store.setBlock("u2", "g1", true); // Ana blokirala gosta — gost to ne vidi
  const res = await app.inject({ method: "GET", url: "/api/relations?ids=MARKO,ana,dule,nepostoji", headers: as("anon:g1") });
  assert.deepEqual(res.json(), { relations: { marko: "outgoing", ana: "none", dule: "self" } });
  const ana = await app.inject({ method: "GET", url: "/api/relations?ids=dule", headers: as("user:u2") });
  assert.deepEqual(ana.json(), { relations: { dule: "blocked" } });
  assert.equal((await app.inject({ method: "GET", url: "/api/relations?ids=marko" })).statusCode, 401);
});
