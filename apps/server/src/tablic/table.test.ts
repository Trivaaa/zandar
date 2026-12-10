import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { TABLIC_BOT_CONFIGS, createRulesConfig, resolveTablicPace, tablicCaptureOptions } from "@zandar/game-core";
import { clientSupportsGame, inviteSummary, parseGameId, type Player, type TablicGamePayload } from "@zandar/shared-types";
import type { LobbyRoom } from "../rooms";
import { pokerMatchEndedEvents, tablicMatchLike } from "../analytics";
import { describeSeat } from "../activeTable";
import { silentTableReason } from "../tableWatch";
import { tablicServerEnabled } from "./release";
import {
  TablicTables,
  parseTablicAction,
  parseTablicPlayerCount,
  tablicBotConfig,
  tablicTargetFor,
  type TablicSocketLike,
  type TablicTiming,
} from "./table";

type Emitted = { event: string; payload: unknown };
const FAST = resolveTablicPace(0);

function fakeSocket(playerId: string): TablicSocketLike & { log: Emitted[] } {
  const log: Emitted[] = [];
  return { data: { playerId }, log, emit: (event, payload) => log.push({ event, payload }) };
}
function human(id: string, seatIndex: number, extra: Partial<Player> = {}): Player {
  return {
    id,
    displayName: `Čovjek ${id}`,
    seatIndex,
    connectionStatus: "connected",
    isHost: seatIndex === 0,
    consecutiveAutoPlays: 0,
    guestId: `g-${id}`,
    ...extra,
  };
}
const bot = (id: string, seatIndex: number): Player => ({
  ...human(id, seatIndex),
  displayName: `Ime ${id}`,
  isBot: true,
  guestId: undefined,
  isHost: false,
});
function room(players: Player[], extra: Partial<LobbyRoom> = {}): LobbyRoom {
  const rulesConfig = createRulesConfig(players.length as 2 | 3 | 4);
  rulesConfig.targetScore = 101;
  return {
    id: "sto1",
    status: "waiting",
    hostPlayerId: players[0]!.id,
    // Lobi upisuje `teamId` za 4 igrača (Žandar pravila) — ne smije stići klijentu.
    players: players.map((p) => (players.length === 4 ? { ...p, teamId: p.seatIndex % 2 } : p)),
    rulesConfig,
    gameState: null,
    sessionTokens: new Map(),
    joinRequests: new Map(),
    createdAt: Date.now(),
    game: "tablic",
    tablic: null,
    ...extra,
  };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 15_000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("until: istekao rok");
    await wait(5);
  }
}
let tables: TablicTables[] = [];
afterEach(() => {
  for (const t of tables) t.dispose();
  tables = [];
});
function setup(r: LobbyRoom, sockets: TablicSocketLike[] = [], timing: Partial<TablicTiming> = {}, botThink = 1) {
  const ended: string[] = [];
  const awayEnds: (number | undefined)[] = [];
  const events: Emitted[] = [];
  let started = 0;
  let n = 0;
  const t = new TablicTables({
    getRoom: (id) => (id === r.id ? r : undefined),
    socketsIn: async () => sockets,
    persist: () => {},
    fillBots: (x) => {
      while (x.players.length < x.rulesConfig.playerCount) x.players.push(bot(`b${++n}`, x.players.length));
    },
    emitToRoom: (_id, event, payload) => events.push({ event, payload }),
    log: { info: () => {}, error: () => {} },
    timing: {
      turnMs: 60_000,
      pace: FAST,
      graceMs: 60_000,
      handEndGraceMs: 60_000,
      pauseMs: 60_000,
      voteMs: 60_000,
      waitExtensionMs: 60_000,
      // Bez samostalne sljedeće ruke, osim gdje test to traži.
      nextHandAutoMs: 60_000,
      matchWindowMs: 20,
      ...timing,
    },
    botThinkMs: () => botThink,
    onMatchStarted: () => started++,
    onMatchEnded: (_r, reason, extra) => {
      ended.push(reason);
      awayEnds.push(extra?.awaySince);
    },
  });
  tables.push(t);
  return { t, ended, awayEnds, events, started: () => started };
}
const states = (s: { log: Emitted[] }) =>
  s.log.filter((e) => e.event === "game:state").map((e) => e.payload as TablicGamePayload);

/** Igra ruke dok meč ne završi; host pokreće svaku sljedeću ruku. */
async function playOut(t: TablicTables, r: LobbyRoom, host: string): Promise<number> {
  let hands = 0;
  for (;;) {
    await until(() => r.tablic!.phase !== "playing");
    hands++;
    if (r.tablic!.phase !== "hand_complete") return hands;
    assert.deepEqual(await t.nextHand(r.id, host), { ok: true });
  }
}

/** Prva ispravna karta igrača: najbolje nošenje ako ga ima, inače spuštanje. */
function anyPlay(r: LobbyRoom, pid: string): { type: "play"; cardId: string; captureIds: string[] } {
  const s = r.tablic!;
  const hand = s.seats.find((x) => x.playerId === pid)!.hand;
  for (const card of hand) {
    const best = tablicCaptureOptions(card, s.table, s.rules)[0];
    if (best) return { type: "play", cardId: card.id, captureIds: best.cardIds };
  }
  return { type: "play", cardId: hand[0]!.id, captureIds: [] };
}

describe("tablić: ulaz", () => {
  test("prekidač: produkcija tek uz TABLIC_ENABLED=1", () => {
    assert.equal(tablicServerEnabled({ appEnv: "production" }), false);
    assert.equal(tablicServerEnabled({ appEnv: "production", flag: "1" }), true);
    assert.equal(tablicServerEnabled({ appEnv: "staging" }), true);
    assert.equal(tablicServerEnabled({ appEnv: "staging", flag: "0" }), false);
  });

  test("parseTablicAction prima ispravno, odbija ostalo", () => {
    const ok = { type: "play", cardId: "9H", captureIds: ["4C", "5D"], clientKnownStateVersion: 3 };
    assert.deepEqual(parseTablicAction({ ...ok, x: 1 }), ok);
    assert.deepEqual(parseTablicAction({ type: "play", cardId: "9H", captureIds: [] }), {
      type: "play",
      cardId: "9H",
      captureIds: [],
    });
    for (const bad of [
      null,
      "x",
      { type: "draw" },
      { type: "play", captureIds: [] },
      { type: "play", cardId: "", captureIds: [] },
      { type: "play", cardId: "9H" },
      { type: "play", cardId: "9H", captureIds: "4C" },
      { type: "play", cardId: "9H", captureIds: [4] },
      { type: "play", cardId: "9H", captureIds: Array(53).fill("4C") },
      { type: "play", cardId: "x".repeat(40), captureIds: [] },
      { ...ok, clientKnownStateVersion: "3" },
    ]) {
      assert.equal(parseTablicAction(bad), null);
    }
  });

  test("stari klijent nema Tablić; poziv kaže 1 na 1 / 2 na 2 i cilj", () => {
    assert.equal(parseGameId("tablic"), "tablic");
    assert.equal(clientSupportsGame(["zandar", "tablic"], "tablic"), false);
    assert.equal(clientSupportsGame(["zandar", "tablic", "tablic:1"], "tablic"), true);
    assert.equal(inviteSummary("tablic", 2, 101), "Tablić · 1 na 1 · do 101");
    assert.equal(inviteSummary("tablic", 4, 51), "Tablić · 2 na 2 · do 51");
  });

  test("broj igrača 2 ili 4 (odluka 2); cilj: brza 51, privatni 101/51 (odluke 3 i 12)", () => {
    assert.equal(parseTablicPlayerCount(2), 2);
    assert.equal(parseTablicPlayerCount(4), 4);
    for (const bad of [3, 1, "2", undefined]) assert.equal(parseTablicPlayerCount(bad), null);
    const quick = createRulesConfig(2);
    quick.targetScore = 101;
    assert.equal(tablicTargetFor({ isPublic: true, rulesConfig: quick }), 51);
    assert.equal(tablicTargetFor({ isPublic: false, rulesConfig: quick }), 101);
    quick.targetScore = 51;
    assert.equal(tablicTargetFor({ isPublic: false, rulesConfig: quick }), 51);
    quick.targetScore = 21; // hidrirana soba sa čudnim ciljem → podrazumijevano
    assert.equal(tablicTargetFor({ isPublic: false, rulesConfig: quick }), 101);
  });
});

describe("tablić: sto", () => {
  for (const count of [2, 4] as const) {
    test(`${count} igrača: meč do kraja, svi potezi ispravni, broj karata tačan`, async () => {
      const players = [human("h", 0), ...Array.from({ length: count - 1 }, (_, i) => bot(`b${i + 1}`, i + 1))];
      const r = room(players);
      const { t, ended, started } = setup(r, [], { turnMs: 3 });
      t.start(r);
      assert.equal(started(), 1);
      assert.equal(r.tablic!.rules.playerCount, count);
      assert.equal(r.tablic!.rules.targetScore, 101);
      const hands = await playOut(t, r, "h");
      assert.equal(r.tablic!.phase, "match_finished");
      assert.equal(r.status, "finished");
      assert.ok(hands >= 4, `ruku ${hands}`);
      assert.deepEqual(ended, ["completed"]);
      const top = Math.max(...r.tablic!.sides.map((s) => s.score));
      assert.ok(top >= 101);
      assert.equal(r.tablic!.placements.filter((p) => p.place === 1).length, 1);
    });
  }

  test("2 na 2: parovi po redu ulaska (0+2 protiv 1+3) na privatnom stolu", () => {
    const r = room([human("h", 0), human("g", 1), human("k", 2), human("m", 3)]);
    setup(r).t.start(r);
    const side = (id: string) => r.tablic!.seats.find((s) => s.playerId === id)!.sideId;
    assert.equal(side("h"), side("k"));
    assert.equal(side("g"), side("m"));
    assert.notEqual(side("h"), side("g"));
  });

  test("brza igra 2 na 2: redoslijed nasumičan (odluka 11), cilj 51", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const r = room([human("h", 0), human("g", 1), human("k", 2), human("m", 3)], { isPublic: true });
      setup(r).t.start(r);
      assert.equal(r.tablic!.rules.targetScore, 51);
      const partner = r.tablic!.seats.find(
        (s) => s.playerId !== "h" && s.sideId === r.tablic!.seats.find((x) => x.playerId === "h")!.sideId,
      )!.playerId;
      seen.add(partner);
    }
    assert.ok(seen.size >= 2, `partneri ${[...seen]}`);
  });

  test("bot partner čovjeka igra bez namjernih grešaka, ostali kao protivnik", () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    setup(r).t.start(r);
    assert.equal(tablicBotConfig(r, r.tablic!, "b2"), TABLIC_BOT_CONFIGS.partner);
    assert.equal(tablicBotConfig(r, r.tablic!, "b1"), TABLIC_BOT_CONFIGS.opponent);
    assert.equal(tablicBotConfig(r, r.tablic!, "b3"), TABLIC_BOT_CONFIGS.opponent);
  });

  test("bez curenja: SVAKO poslato stanje poređeno sa punim stanjem servera", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    let checked = 0;
    const leaks: string[] = [];
    const spy = (viewer: string): TablicSocketLike => ({
      data: { playerId: viewer },
      emit: (event, payload) => {
        const full = r.tablic;
        if (event !== "game:state" || !full) return;
        checked++;
        const text = JSON.stringify(payload);
        if (/isBot|botProfile|teamId/.test(text)) leaks.push("polje");
        if ("deck" in (payload as object)) leaks.push("deck");
        // Skriveno: špil i tuđe ruke. Sto, odigrane i nošene karte su javne.
        const secret = [...full.deck, ...full.seats.filter((x) => x.playerId !== viewer).flatMap((x) => x.hand)];
        const { history: _h, lastHand: _l, lastTurn: _t, ...current } = payload as TablicGamePayload;
        const now = JSON.stringify(current);
        for (const c of secret) if (now.includes(`"${c.id}"`)) leaks.push(`${viewer}:${c.id}`);
      },
    });
    const { t } = setup(r, [spy("h"), spy("b2")], { turnMs: 3 });
    t.start(r);
    await playOut(t, r, "h");
    assert.ok(checked > 100, `provjereno ${checked}`);
    assert.deepEqual(leaks, []);
  });

  test("istekao rok: najbolje nošenje ili spuštanje, broji se kao auto potez", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t, events } = setup(r, [], { turnMs: 20 });
    t.start(r);
    await until(() => r.tablic!.turnNo >= 4);
    const auto = events.filter((e) => e.event === "game:autoPlay").length;
    assert.ok(auto >= 3, `auto = ${auto}`);
    const by = r.moveCounts!.byPlayer;
    assert.ok((by.h?.auto ?? 0) + (by.g?.auto ?? 0) >= 3);
  });

  test("ručni potez: prolazi i broji se kao ručni", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    const pid = r.tablic!.currentPlayerId!;
    assert.deepEqual(await t.act(r.id, pid, anyPlay(r, pid)), { ok: true });
    assert.equal(r.moveCounts?.byPlayer[pid]?.manual, 1);
    assert.notEqual(r.tablic!.currentPlayerId, pid);
  });

  test("tuđ potez, loš ulaz i nepostojeće nošenje su odbijeni", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    const cur = r.tablic!.currentPlayerId!;
    const other = cur === "h" ? "g" : "h";
    assert.deepEqual(await t.act(r.id, other, anyPlay(r, other)), { ok: false, error: "NOT_YOUR_TURN" });
    assert.deepEqual(await t.act(r.id, cur, { type: "draw" }), { ok: false, error: "INVALID_PAYLOAD" });
    const card = r.tablic!.seats.find((x) => x.playerId === cur)!.hand[0]!;
    assert.deepEqual(await t.act(r.id, cur, { type: "play", cardId: card.id, captureIds: ["nema"] }), {
      ok: false,
      error: "CARD_NOT_ON_TABLE",
    });
    assert.deepEqual(await t.nextHand(r.id, "g"), { ok: false, error: "NOT_HOST" });
    assert.deepEqual(await t.nextHand(r.id, "h"), { ok: false, error: "INVALID_PHASE" });
  });

  test("sat počinje poslije priče prethodnog poteza; ponovno slanje ga ne pomjera", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const sock = fakeSocket("h");
    const pace = { ...FAST, maxTurnMs: 7000, dealFlightMs: 1000, playMs: 300, settleMs: 200, captureHoldMs: 200, collectMs: 200 };
    const { t } = setup(r, [sock], { turnMs: 30_000, pace });
    const t0 = Date.now();
    t.start(r);
    await wait(10);
    const s1 = states(sock).at(-1)!;
    assert.ok(Math.abs(s1.turnStartsAt! - (t0 + 1000)) < 100, `dijeljenje se priča prije sata (${s1.turnStartsAt! - t0})`);
    assert.equal(s1.turnDeadline! - s1.turnStartsAt!, 30_000);
    const pid = r.tablic!.currentPlayerId!;
    const t1 = Date.now();
    await t.act(r.id, pid, anyPlay(r, pid));
    const s2 = states(sock).at(-1)!;
    assert.ok(s2.turnStartsAt! - t1 >= 450, `priča poteza ${s2.turnStartsAt! - t1}`);
    await t.broadcast(r.id);
    assert.equal(states(sock).at(-1)!.turnStartsAt, s2.turnStartsAt);
  });

  test("restart usred poteza: hidrirana soba nastavlja", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const a = setup(r);
    a.t.start(r);
    await until(() => r.tablic!.currentPlayerId === "h");
    a.t.dispose();
    const copy: LobbyRoom = { ...r, ...JSON.parse(JSON.stringify({ tablic: r.tablic, players: r.players })) };
    const sock = fakeSocket("h");
    const b = setup(copy, [sock]);
    b.t.rearm(copy);
    await b.t.onSubscribe(copy.id, "h", sock);
    assert.equal(copy.players[0]!.connectionStatus, "connected");
    const last = states(sock).at(-1)!;
    assert.equal(last.game, "tablic");
    assert.equal(last.currentPlayerId, "h");
    assert.deepEqual(await b.t.act(copy.id, "h", anyPlay(copy, "h")), { ok: true });
  });

  test("Quick Play: prozor istekne → botovi popune i meč kreće (1 na 1 i 2 na 2)", async () => {
    for (const n of [2, 4] as const) {
      const r = room([human("h", 0)], { isPublic: true, rulesConfig: createRulesConfig(n) });
      const { t } = setup(r);
      t.openMatching(r);
      await until(() => r.status === "playing");
      assert.equal(r.tablic!.seats.length, n);
      assert.equal(r.tablic!.rules.targetScore, 51);
    }
  });

  test("privatni sto kreće sam kad se popuni", () => {
    const r = room([human("h", 0)], { rulesConfig: { ...createRulesConfig(2), targetScore: 101 } });
    const { t } = setup(r);
    assert.equal(t.startIfFull(r), false);
    r.players.push(human("g", 1));
    assert.equal(t.startIfFull(r), true);
    assert.equal(r.status, "playing");
  });

  test("izlazak: čovjek sam sa botom → prekid; dvoje → glasanje", async () => {
    const a = room([human("h", 0), bot("b1", 1)]);
    const x = setup(a);
    x.t.start(a);
    await x.t.leave(a.id, "h");
    assert.equal(a.tablic!.phase, "abandoned");
    assert.deepEqual(x.ended, ["abandoned"]);
    const b = room([human("h", 0), human("g", 1)]);
    const y = setup(b);
    y.t.start(b);
    await y.t.leave(b.id, "g");
    assert.equal(b.tablic!.interruption?.kind, "vote");
    assert.deepEqual(await y.t.castVote(b.id, "h", "end"), { ok: true });
    assert.equal(b.tablic!.phase, "abandoned");
  });

  test("sam sa botovima otpadne: sto odmah stane, povratak nastavlja istu ruku", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], {}, 60_000);
    t.start(r);
    const version = r.tablic!.stateVersion;
    await t.onDisconnect(r.id, "h");
    assert.equal(r.tablic!.interruption?.kind, "paused");
    const it = r.tablic!.interruption!;
    assert.equal(it.endsAt - it.startedAt, 10 * 60_000);
    await t.onSubscribe(r.id, "h", fakeSocket("h"));
    assert.equal(r.tablic!.interruption, null);
    assert.equal(r.tablic!.stateVersion, version); // pauza i nastavak nisu potez
    assert.deepEqual(ended, []);
  });

  test("sam sa botovima: ne vrati se → prekid bez glasanja, `away`", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t, ended, awayEnds } = setup(r, [], { soloPauseMs: 20 }, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    await until(() => r.tablic!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.equal(awayEnds.length, 1);
    assert.ok(awayEnds[0] !== undefined);
  });

  test("dva čovjeka: sljedeća ruka sama poslije kraja ruke (host ne zaglavi sto)", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r, [], { turnMs: 3, nextHandAutoMs: 10 });
    t.start(r);
    await until(() => r.tablic!.handNo >= 2 || r.tablic!.phase === "match_finished");
    assert.ok(r.tablic!.handNo >= 2);
  });

  test("revanš: isti sto, ista pravila, nov meč", async () => {
    const r = room([human("h", 0), bot("b1", 1)], { rulesConfig: { ...createRulesConfig(2), targetScore: 51 } });
    const { t, started } = setup(r, [], { turnMs: 3 });
    t.start(r);
    const first = r.tablic!.matchId;
    await playOut(t, r, "h");
    assert.deepEqual(t.rematch(r.id, "g"), { ok: false, error: "NOT_HOST" });
    assert.deepEqual(t.rematch(r.id, "h"), { ok: true });
    assert.notEqual(r.tablic!.matchId, first);
    assert.equal(r.tablic!.rules.targetScore, 51);
    assert.equal(r.tablic!.phase, "playing");
    assert.equal(started(), 2);
  });

  test("traka „Vrati se za sto”, analitika i straža stola znaju za Tablić", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t } = setup(r, [], { turnMs: 3 });
    t.start(r);
    const live = describeSeat(r, "h")!;
    assert.equal(live.game, "tablic");
    assert.equal(live.phase, "playing");
    assert.equal(live.state.kind, "score");
    assert.equal(describeSeat(r, "b1"), null);
    assert.equal(silentTableReason({ ...r, tablic: null, status: "playing" }), "tablic soba je playing bez stanja stola");
    await playOut(t, r, "h");
    const done = describeSeat(r, "h")!;
    assert.equal(done.phase, "finished");
    const winner = r.tablic!.placements.find((p) => p.place === 1)!.playerIds;
    assert.equal(done.result?.kind === "score" && done.result.won, winner.includes("h"));
    const captured = pokerMatchEndedEvents(
      tablicMatchLike(r.tablic!),
      r.players,
      { mode: "quick_play", reason: "completed", now: 1, startedAt: 0 } as never,
      "tablic",
    );
    assert.equal(captured.length, 1);
    assert.equal(captured[0]!.properties.game, "tablic");
  });
});
