import { describe, test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

import type { AuthUser } from "../auth/idToken";
import type { PushMessage } from "../push/messages";
import { LEAGUE_DURATION_MS, LEAGUE_GRACE_MS } from "./rules";
import { registerLeagueRoutes } from "./routes";
import { LeagueService, type LeaguePlayer, type LeagueUser } from "./service";
import { LeagueStore, memoryBackend } from "./store";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 14, 8, 0, 0);

function fixture() {
  let now = T0;
  const pushes: { uid: string; msg: PushMessage; key: string }[] = [];
  const events: { event: string; props: unknown }[] = [];
  const backend = memoryBackend();
  const store = new LeagueStore(backend);
  const service = new LeagueService({
    store,
    now: () => now,
    notify: (uid, msg, key) => pushes.push({ uid, msg, key }),
    track: (_id, event, props) => events.push({ event, props }),
  });
  return {
    service,
    store,
    backend,
    pushes,
    events,
    advance: (ms: number) => (now += ms),
    at: () => now,
  };
}

const user = (uid: string, extra: Partial<LeagueUser> = {}): LeagueUser => ({
  uid,
  anonymous: false,
  nickname: uid.toUpperCase(),
  email: `${uid}@example.com`,
  ...extra,
});

let roomSeq = 0;
function room(startedAt: number, over: { isPublic?: boolean; seats?: number; startScore?: number } = {}) {
  const id = `ab${(roomSeq++).toString(16).padStart(4, "0")}`;
  const matchId = id;
  return {
    id,
    game: "raub",
    isPublic: over.isPublic ?? true,
    raub: { matchId, seats: Array.from({ length: over.seats ?? 4 }, (_, i) => ({ playerId: `p${i}` })), rules: { startScore: over.startScore ?? 21 } },
    raubTelemetry: { matchId, startedAt },
  };
}

const humans = (...uids: string[]): LeaguePlayer[] => [
  ...uids.map((uid, i) => ({ id: `p${i}`, uid, guestId: `g-${uid}` })),
  ...Array.from({ length: 4 - uids.length }, (_, i) => ({ id: `b${i}`, isBot: true })),
];

type Outcome = "win" | "loss" | "abandon";
const outcomes = (o: Record<string, Outcome>) =>
  Object.entries(o).map(([uid, outcome], i) => ({ uid, playerId: `p${i}`, result: { outcome } }));

/** Jedna cijela partija: početak, `ms` kasnije kraj sa ishodima. */
async function play(f: ReturnType<typeof fixture>, uids: string[], result: Record<string, Outcome>, ms = 20 * 60_000) {
  const r = room(f.at());
  const players = humans(...uids);
  await f.service.onMatchStarted(r, players);
  f.advance(ms);
  return f.service.onMatchEnded(r, players, outcomes(result));
}

describe("upis", () => {
  test("bez lige: status none, upis odbijen", async () => {
    const f = fixture();
    const board = await f.service.board();
    assert.equal(board.status, "none");
    assert.equal(board.league, null);
    assert.deepEqual(await f.service.join(user("a")), { ok: false, code: "no_league" });
  });

  test("gost i igrač bez nadimka ne mogu u ligu", async () => {
    const f = fixture();
    await f.service.launch();
    assert.deepEqual(await f.service.join(user("a", { anonymous: true })), { ok: false, code: "needs_account" });
    assert.deepEqual(await f.service.join(user("a", { nickname: undefined })), { ok: false, code: "needs_nickname" });
  });

  test("upis je idempotentan i bilježi se jednom", async () => {
    const f = fixture();
    const launched = await f.service.launch();
    assert.ok(launched.ok);
    assert.equal(launched.value.id, "r1");
    assert.equal(launched.value.name, "Sedmična Raub liga #1");
    const a = await f.service.join(user("a"), { guestId: "g", platform: "android" });
    const b = await f.service.join(user("a"));
    assert.ok(a.ok && b.ok);
    assert.equal(b.value.entry?.remaining, 20);
    assert.equal(f.events.filter((e) => e.event === "league_joined").length, 1);
  });

  test("dvije lige istovremeno nisu moguće (AC-44)", async () => {
    const f = fixture();
    assert.ok((await f.service.launch()).ok);
    assert.deepEqual(await f.service.launch(), { ok: false, code: "already_running" });
  });

  test("zakazana liga: upis odmah, partije se broje tek od početka", async () => {
    const f = fixture();
    await f.service.launch({ startsAt: T0 + DAY });
    assert.equal((await f.service.board()).status, "scheduled");
    const j = await f.service.join(user("a"));
    assert.ok(j.ok);
    assert.deepEqual(await play(f, ["a"], { a: "win" }), []);
    f.advance(DAY);
    const settled = await play(f, ["a"], { a: "win" });
    assert.equal(settled[0]?.payload.delta, 3);
  });
});

describe("partije", () => {
  test("pobjeda 3, poraz 1, napuštanje 0; botovi i neupisani ne dobijaju ništa", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    await f.service.join(user("b"));
    await f.service.join(user("c"));
    const settled = await play(f, ["a", "b", "c", "x"], { a: "win", b: "loss", c: "abandon", x: "loss" });
    assert.deepEqual(
      settled.map((s) => [s.uid, s.payload.outcome, s.payload.delta, s.payload.used]),
      [["a", "win", 3, 1], ["b", "loss", 1, 1], ["c", "abandon", 0, 1]],
    );
    assert.equal(settled[0]!.payload.rank, 1);
    assert.equal(settled[2]!.payload.rank, 3);
    assert.ok(!(await f.store.entry("r1", "x")));
  });

  test("ostao za stolom koji je drugi napustio: poništeno, prilika vraćena (D4)", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    await f.service.join(user("b"));
    const settled = await play(f, ["a", "b"], { b: "abandon" });
    const a = settled.find((s) => s.uid === "a")!;
    assert.equal(a.payload.outcome, "void");
    assert.equal(a.payload.used, 0);
    const me = await f.service.me({ uid: "a", anonymous: false });
    assert.equal(me.entry?.remaining, 20);
    assert.equal(me.entry?.voided, 1);
  });

  test("sam zaglavio sto (stalled, 10 min bez Sljedeća ruka): napuštanje, prilika potrošena", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    const r = room(f.at());
    const players = humans("a");
    await f.service.onMatchStarted(r, players);
    f.advance(15 * 60_000);
    // Povezan igrač nema ishod u profilu (`matchOutcomes` ga preskače).
    const settled = await f.service.onMatchEnded(r, players, [], { stalled: true });
    assert.equal(settled[0]!.payload.outcome, "abandon");
    assert.equal(settled[0]!.payload.used, 1);
    assert.equal(settled[0]!.payload.delta, 0);
  });

  test("nelegalni stolovi se ne broje: privatni, od 11, za troje", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    for (const over of [{ isPublic: false }, { startScore: 11 }, { seats: 3 }]) {
      const r = room(f.at(), over);
      await f.service.onMatchStarted(r, humans("a"));
      assert.deepEqual(await f.service.onMatchEnded(r, humans("a"), outcomes({ a: "win" })), []);
    }
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).entry?.used, 0);
  });

  test("partija počela prije upisa se ne broji (AC-45)", async () => {
    const f = fixture();
    await f.service.launch();
    const r = room(f.at());
    await f.service.onMatchStarted(r, humans("a"));
    f.advance(60_000);
    await f.service.join(user("a"));
    await f.service.onMatchStarted(r, humans("a"));
    assert.deepEqual(await f.service.onMatchEnded(r, humans("a"), outcomes({ a: "win" })), []);
  });

  test("dupli kraj ne broji dvaput (AC-13)", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    const r = room(f.at());
    const first = await f.service.onMatchStarted(r, humans("a", "x"));
    assert.deepEqual(first.map((c) => [c.uid, c.payload.used, c.payload.cap]), [["a", 1, 20]]);
    await f.service.onMatchStarted(r, humans("a"));
    assert.equal((await f.service.onMatchEnded(r, humans("a"), outcomes({ a: "win" }))).length, 1);
    assert.equal((await f.service.onMatchEnded(r, humans("a"), outcomes({ a: "win" }))).length, 0);
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).entry?.points, 3);
  });

  test("igrač koji je izašao prije početka i stara soba bez vremena početka ne dobijaju priliku", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    const r = room(f.at());
    await f.service.onMatchStarted(r, [{ id: "p0", uid: "a", left: true }]);
    const old = { ...room(f.at()), raubTelemetry: { matchId: "x" } };
    await f.service.onMatchStarted(old, humans("a"));
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).entry?.inProgress, 0);
  });

  test("dvadeset prilika, dvadeset prva partija se ne broji (AC-10)", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    for (let i = 0; i < 20; i++) await play(f, ["a"], { a: i % 2 ? "loss" : "win" });
    assert.deepEqual(await play(f, ["a"], { a: "win" }), []);
    const me = await f.service.me({ uid: "a", anonymous: false });
    assert.equal(me.entry?.used, 20);
    assert.equal(me.entry?.remaining, 0);
    assert.equal(me.entry?.points, 10 * 3 + 10);
  });

  test("kvar skladišta na početku: partija se ne broji, ništa ne puca", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    const original = f.store.changeEntry.bind(f.store);
    f.store.changeEntry = async () => {
      throw new Error("firestore down");
    };
    await f.service.onMatchStarted(room(f.at()), humans("a"));
    f.store.changeEntry = original;
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).entry?.used, 0);
  });
});

describe("zatvaranje", () => {
  test("rok + grace: otvorene partije = 0, tabela, pobjednici, push jednom", async () => {
    const f = fixture();
    await f.service.launch();
    for (const u of ["a", "b", "c", "d"]) await f.service.join(user(u));
    await play(f, ["a"], { a: "win" });
    await play(f, ["b"], { b: "win" });
    await play(f, ["c"], { c: "loss" });
    await f.service.onMatchStarted(room(f.at()), humans("c"));
    f.advance(LEAGUE_DURATION_MS);
    await f.service.tick();
    assert.equal((await f.service.board()).status, "closing");
    assert.equal(f.pushes.length, 0);

    f.advance(LEAGUE_GRACE_MS);
    await f.service.tick();
    await f.service.tick();
    const board = await f.service.board("a");
    assert.equal(board.status, "finished");
    assert.deepEqual(
      board.standings.map((r) => [r.rank, r.nickname, r.points, r.used]),
      [[1, "A", 3, 1], [1, "B", 3, 1], [3, "C", 1, 2]],
    );
    assert.equal(board.standings[0]!.me, true);
    assert.deepEqual(board.league?.winners.map((w) => w.nickname), ["A", "B"]);
    assert.ok(!JSON.stringify(board).includes("example.com"), "javna tabela bez e-mailova");
    assert.ok(!JSON.stringify(board).includes('"uid"'), "javna tabela bez uid-ova");

    // Svako dobija rezultat tačno jednom, i onaj bez ijedne partije.
    assert.deepEqual(f.pushes.map((p) => p.uid).sort(), ["a", "b", "c", "d"]);
    assert.match(f.pushes.find((p) => p.uid === "a")!.msg.body, /Pobijedio si/);
    assert.equal(f.pushes.find((p) => p.uid === "a")!.msg.data.path, "/liga?id=r1");

    const meta = await f.store.meta();
    assert.equal(meta.history.length, 1);
    assert.equal((await f.service.boardFor("r1"))?.status, "finished");
  });

  test("poslije zatvaranja nova liga kreće od nule, broj raste", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    await play(f, ["a"], { a: "win" });
    f.advance(LEAGUE_DURATION_MS + LEAGUE_GRACE_MS);
    await f.service.tick();
    const next = await f.service.launch();
    assert.ok(next.ok);
    assert.equal(next.value.id, "r2");
    const board = await f.service.board();
    assert.equal(board.status, "active");
    assert.deepEqual(board.standings, []);
    assert.equal(board.history[0]?.id, "r1");
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).entry, null);
  });

  test("brisanje naloga: upis nestaje, u konačnoj tabeli „Izbrisan nalog”", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    await play(f, ["a"], { a: "win" });
    f.advance(LEAGUE_DURATION_MS + LEAGUE_GRACE_MS);
    await f.service.tick();
    await f.service.deleteUser("a");
    assert.equal(await f.store.entry("r1", "a"), null);
    const board = await f.service.boardFor("r1");
    assert.equal(board?.standings[0]?.nickname, "Izbrisan nalog");
    assert.equal(board?.standings[0]?.points, 3);
    // Izbrisan nalog se ne može otvoriti kao profil.
    assert.equal(board?.standings[0]?.profileId, undefined);
  });

  test("red tabele nosi javni ID profila (ključ nadimka), bez uid-a", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a", { nickname: "Mićo" }));
    await play(f, ["a"], { a: "win" });
    const board = await f.service.board();
    assert.equal(board.standings[0]?.profileId, "mićo");
    assert.ok(!JSON.stringify(board).includes('"uid"'));
    f.advance(LEAGUE_DURATION_MS + LEAGUE_GRACE_MS);
    await f.service.tick();
    assert.equal((await f.service.boardFor("r1"))?.standings[0]?.profileId, "mićo");
  });
});

describe("mejling liste", () => {
  test("po ligi: samo učesnici te lige, bez duplikata; `next` = prijave na čekanju; izbrisan nalog nije na listi", async () => {
    const f = fixture();
    await f.service.launch();
    await f.service.join(user("a"));
    await f.service.join(user("b", { email: "A@example.com" }));
    await f.service.join(user("c"));
    await f.service.deleteUser("c");
    const r1 = await f.service.mailingList("r1");
    assert.deepEqual(r1.map((p) => p.email), ["a@example.com"]);
    f.advance(LEAGUE_DURATION_MS + LEAGUE_GRACE_MS);
    await f.service.tick();
    await f.service.signup(user("d"));
    assert.deepEqual((await f.service.mailingList("next")).map((p) => [p.email, p.nickname]), [["d@example.com", "D"]]);
    assert.deepEqual(await f.service.mailingList("r9"), []);
  });
});

describe("prijava za sljedeću", () => {
  test("bez lige: prijava čeka, pokretanje je pretvara u upis tačno jednom (AC-53, AC-54)", async () => {
    const f = fixture();
    const s = await f.service.signup(user("a"), { emailConsent: true });
    assert.ok(s.ok);
    assert.equal(s.value.signup, "pending");
    await f.service.signup(user("a"));
    assert.equal((await f.store.pendingSignups()).length, 1);
    assert.equal(f.events.filter((e) => e.event === "league_next_signup").length, 1);

    await f.service.launch();
    assert.equal(await f.service.activateSignups(), 0);
    const entry = await f.store.entry("r1", "a");
    assert.equal(entry?.source, "advance");
    assert.equal(entry?.emailConsent, true);
    assert.deepEqual(f.pushes.map((p) => [p.uid, p.msg.data.type, p.msg.data.path]), [["a", "league", "/liga"]]);
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).signup, "none");
  });

  test("dok liga traje, prijava je upis u nju", async () => {
    const f = fixture();
    await f.service.launch();
    const s = await f.service.signup(user("a"));
    assert.ok(s.ok);
    assert.equal(s.value.entry?.leagueId, "r1");
  });

  test("odjava briše prijavu", async () => {
    const f = fixture();
    await f.service.signup(user("a"));
    await f.service.cancelSignup("a");
    assert.equal((await f.service.me({ uid: "a", anonymous: false })).signup, "none");
  });
});

describe("rute", () => {
  async function app() {
    const f = fixture();
    const a = Fastify();
    const users: Record<string, AuthUser> = {
      "Bearer reg": { uid: "reg", anonymous: false, provider: "password", email: "reg@example.com", emailVerified: true },
      "Bearer anon": { uid: "anon", anonymous: true, provider: "anonymous", emailVerified: false },
    };
    registerLeagueRoutes(a, {
      service: f.service,
      requireUser: async (req, reply) => {
        const u = users[req.headers.authorization ?? ""];
        if (!u) reply.code(401).send({ error: "auth" });
        return u ?? null;
      },
      optionalUser: async (h) => users[h ?? ""] ?? null,
      store: { getProfile: async (uid: string) => (uid === "reg" ? ({ nickname: "Reg" } as never) : null) },
    });
    return { f, a };
  }

  test("javna tabela bez tokena, upis traži nalog, operater bez tokena = 404", async () => {
    process.env.ADMIN_TOKEN = "admin-secret";
    const { a } = await app();
    try {
      const cur = await a.inject({ method: "GET", url: "/api/league/current" });
      assert.equal(cur.statusCode, 200);
      assert.equal(cur.json().status, "none");
      assert.equal((await a.inject({ method: "POST", url: "/api/league/join", payload: {} })).statusCode, 401);
      assert.equal((await a.inject({ method: "GET", url: "/api/admin/league" })).statusCode, 404);
      assert.equal((await a.inject({ method: "GET", url: "/api/admin/league", headers: { authorization: "Bearer wrong" } })).statusCode, 404);
      assert.equal((await a.inject({ method: "GET", url: "/api/league/nope" })).statusCode, 404);

      const launch = await a.inject({ method: "POST", url: "/api/admin/league", headers: { authorization: "Bearer admin-secret" }, payload: { action: "launch" } });
      assert.equal(launch.statusCode, 200);
      assert.equal(launch.json().id, "r1");
      assert.equal(
        (await a.inject({ method: "POST", url: "/api/admin/league", headers: { authorization: "Bearer admin-secret" }, payload: { action: "launch" } })).statusCode,
        409,
      );

      const anon = await a.inject({ method: "POST", url: "/api/league/join", headers: { authorization: "Bearer anon" }, payload: {} });
      assert.equal(anon.statusCode, 403);
      assert.equal(anon.json().error, "needs_account");
      const join = await a.inject({ method: "POST", url: "/api/league/join", headers: { authorization: "Bearer reg" }, payload: { emailConsent: true, platform: "web" } });
      assert.equal(join.statusCode, 200);
      assert.equal(join.json().entry.remaining, 20);

      const me = await a.inject({ method: "GET", url: "/api/league/me", headers: { authorization: "Bearer reg" } });
      assert.equal(me.json().entry.leagueId, "r1");

      const csv = await a.inject({ method: "GET", url: "/api/admin/league?format=csv", headers: { authorization: "Bearer admin-secret" } });
      assert.equal(csv.statusCode, 200);
      assert.match(csv.body, /reg@example\.com/);
      assert.match(csv.headers["content-type"] as string, /text\/csv/);
    } finally {
      await a.close();
      delete process.env.ADMIN_TOKEN;
    }
  });
});
