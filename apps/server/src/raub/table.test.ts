import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createRulesConfig } from "@zandar/game-core";
import { clientSupportsGame, parseGameId, type Player, type RaubGamePayload } from "@zandar/shared-types";
import type { LobbyRoom } from "../rooms";
import { pokerMatchEndedEvents, pokerMatchStartedEvents, raubMatchLike } from "../analytics";
import { RaubTables, parseRaubAction, raubPausePhase, type RaubSocketLike, type RaubTiming } from "./table";

type Emitted = { event: string; payload: unknown };

function fakeSocket(playerId: string): RaubSocketLike & { log: Emitted[] } {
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

function bot(id: string, seatIndex: number): Player {
  return { ...human(id, seatIndex), displayName: `Bot ${id}`, isBot: true, guestId: undefined, isHost: false };
}

function room(players: Player[], extra: Partial<LobbyRoom> = {}): LobbyRoom {
  const rulesConfig = createRulesConfig(players.length as 2 | 3 | 4);
  return {
    id: "sto1",
    status: "waiting",
    hostPlayerId: players[0]!.id,
    // 4P Žandar pravila nose timove — Raub ih ne smije pokazati.
    players: players.map((p) => (players.length === 4 ? { ...p, teamId: p.seatIndex % 2 } : p)),
    rulesConfig,
    gameState: null,
    sessionTokens: new Map(),
    joinRequests: new Map(),
    createdAt: Date.now(),
    game: "raub",
    raub: null,
    ...extra,
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("until: istekao rok");
    await wait(5);
  }
}

let tables: RaubTables[] = [];
afterEach(() => {
  for (const t of tables) t.dispose();
  tables = [];
});

function setup(
  r: LobbyRoom,
  sockets: RaubSocketLike[] = [],
  timing: Partial<RaubTiming> = {},
  botThink = 1,
) {
  const rooms = new Map([[r.id, r]]);
  const telemetry: import("./telemetry").RaubCapture[] = [];
  const ended: string[] = [];
  const stalledEnds: boolean[] = [];
  const awayEnds: (number | undefined)[] = [];
  const started: string[] = [];
  const roomEvents: Emitted[] = [];
  let botSeq = 0;
  const t = new RaubTables({
    getRoom: (id) => rooms.get(id),
    socketsIn: async () => sockets,
    persist: () => {},
    fillBots: (room) => {
      while (room.players.length < room.rulesConfig.playerCount) {
        room.players.push(bot(`b${++botSeq}`, room.players.length));
      }
    },
    emitToRoom: (_id, event, payload) => roomEvents.push({ event, payload }),
    log: { info: () => {}, error: () => {} },
    timing: {
      turnMs: 60_000,
      graceMs: 60_000,
      handEndGraceMs: 60_000,
      pauseMs: 60_000,
      voteMs: 60_000,
      waitExtensionMs: 60_000,
      matchWindowMs: 20,
      ...timing,
    },
    botThinkMs: () => botThink,
    onTelemetry: (capture) => telemetry.push(capture),
    onMatchStarted: (room) => started.push(room.raub!.matchId),
    onMatchEnded: (_room, reason, extra) => {
      ended.push(reason);
      stalledEnds.push(extra?.stalled === true);
      awayEnds.push(extra?.awaySince);
    },
  });
  tables.push(t);
  return { t, ended, stalledEnds, awayEnds, started, roomEvents, telemetry };
}

const lastState = (s: { log: Emitted[] }) =>
  [...s.log].reverse().find((e) => e.event === "game:state")?.payload as RaubGamePayload | undefined;

describe("raub: parseRaubAction", () => {
  test("prima ispravne namjere", () => {
    assert.deepEqual(parseRaubAction({ type: "stih", take: true }), { type: "stih", take: true });
    assert.deepEqual(parseRaubAction({ type: "bid", bid: "moja" }), { type: "bid", bid: "moja" });
    assert.equal(parseRaubAction({ type: "open" }), null);
    assert.deepEqual(parseRaubAction({ type: "refa", extra: 1 }), { type: "refa" });
    assert.equal(parseRaubAction({ type: "blind" }), null);
    assert.equal(parseRaubAction({ type: "stih" }), null);
    assert.deepEqual(parseRaubAction({ type: "bid", bid: "raub" }), { type: "bid", bid: "raub" });
    assert.deepEqual(parseRaubAction({ type: "go", go: false }), { type: "go", go: false });
    assert.deepEqual(parseRaubAction({ type: "exchange", cardIds: ["hearts-7"], clientKnownStateVersion: 3 }), {
      type: "exchange",
      cardIds: ["hearts-7"],
      clientKnownStateVersion: 3,
    });
    assert.deepEqual(parseRaubAction({ type: "play", cardId: "spades-A" }), { type: "play", cardId: "spades-A" });
  });

  test("odbija sve ostalo", () => {
    for (const bad of [
      null,
      "open",
      {},
      { type: "fold" },
      { type: "bid", bid: "maybe" },
      { type: "go", go: "yes" },
      { type: "swap_seven" },
      { type: "play" },
      { type: "play", cardId: 7 },
      { type: "exchange", cardIds: "hearts-7" },
      { type: "exchange", cardIds: ["a", "b", "c", "d", "e"] },
      { type: "open", clientKnownStateVersion: "1" },
    ]) {
      assert.equal(parseRaubAction(bad), null, JSON.stringify(bad));
    }
  });
});

describe("raub: igra i stari klijent", () => {
  test("parseGameId prepoznaje raub; stari klijent ga ne zna", () => {
    assert.equal(parseGameId("raub"), "raub");
    assert.equal(parseGameId("RAUB"), "zandar");
    assert.equal(clientSupportsGame(undefined, "raub"), false);
    assert.equal(clientSupportsGame(["zandar", "poker"], "raub"), false);
    // APK 1.4.0 zna Raub, ali ne pravila v2 (odluka 13).
    assert.equal(clientSupportsGame(["zandar", "poker", "raub"], "raub"), false);
    assert.equal(clientSupportsGame(["zandar", "poker", "raub", "raub:2"], "raub"), true);
    assert.equal(clientSupportsGame(["zandar", "poker"], "poker"), true);
  });
});

describe("raub: sto", () => {
  test("Quick Play: prozor istekne, botovi popune do 4, meč počinje", async () => {
    const r = room([human("h", 0)], { isPublic: true });
    r.rulesConfig = createRulesConfig(4);
    const sock = fakeSocket("h");
    const { t, started } = setup(r, [sock]);
    t.openMatching(r);
    await until(() => r.status === "playing");
    assert.equal(r.players.length, 4);
    assert.equal(r.raub!.seats.length, 4);
    assert.equal(started.length, 1);
    assert.equal(r.gameState, null); // Žandar kod raub sobu preskače
  });

  test("početni bodovi iz sobe (odluka 34): 11 i 21; stara soba / van ponude → 21; revanš isto", () => {
    for (const [target, expected] of [
      [11, 11],
      [21, 21],
      [99, 21],
    ] as const) {
      const r = room([human("h", 0), bot("b1", 1)]);
      r.rulesConfig.targetScore = target;
      const { t } = setup(r);
      t.start(r);
      assert.equal(r.raub!.rules.startScore, expected, `cilj ${target}`);
      assert.ok(r.raub!.seats.every((s) => s.score === expected), "svi kreću od startScore");
      t.start(r, "revans-1");
      assert.equal(r.raub!.rules.startScore, expected, `revanš, cilj ${target}`);
    }
  });

  test("refa pa Štih: oba igrača istovremeno dobiju ×1 i refu na čekanju (prijava 30.11.2026)", async () => {
    const r = room([human("a", 0), human("b", 1)]);
    const socks = [fakeSocket("a"), fakeSocket("b")];
    const { t } = setup(r, socks);
    for (let i = 0; i < 500 && r.raub?.step !== "seven_choice"; i++) t.start(r, `m${i}`);
    assert.equal(r.raub!.step, "seven_choice");
    r.raub = { ...r.raub!, pendingRefas: 1, multiplier: 2 };
    await t.broadcast(r.id);
    for (const s of socks) assert.equal(lastState(s)!.multiplier, 2);
    assert.equal((await t.act(r.id, r.raub.dealerId, { type: "stih", take: true })).ok, true);
    for (const s of socks) {
      const p = lastState(s)!;
      assert.deepEqual([p.scenario, p.multiplier, p.pendingRefas], ["seven", 1, 1]);
    }
  });

  test("pogled: bez isBot, teamId, tuđih ruku, špila i odbačenih karata", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const sock = fakeSocket("h");
    const { t } = setup(r, [sock]);
    t.start(r);
    await until(() => lastState(sock) !== undefined);
    const p = lastState(sock)!;
    assert.equal(p.game, "raub");
    const json = JSON.stringify(p);
    assert.ok(!json.includes("isBot"));
    assert.ok(!json.includes("botProfile"));
    assert.ok(!json.includes("guestId"));
    assert.ok(!json.includes("teamId"));
    assert.ok(!("deck" in p));
    assert.ok(!("discarded" in p));
    // Botovi igraju dalje dok test čita: karta koja je u snimku bila javna
    // (talon, uzeta sa talona — npr. „Moja") može sad biti u ruci bota.
    const shown = new Set([
      ...p.talon.map((c) => c.id),
      ...(p.takenTalonCard ? [p.takenTalonCard.id] : []),
      ...(p.openCard ? [p.openCard.card.id] : []),
      ...p.tricks.flatMap((tr) => tr.plays.map((pl) => pl.card.id)),
    ]);
    for (const seat of r.raub!.seats) {
      if (seat.playerId === "h") continue;
      for (const c of seat.hand) {
        if (!shown.has(c.id)) assert.ok(!json.includes(`"${c.id}"`), `curi ${c.id}`);
      }
    }
    for (const c of r.raub!.deck) assert.ok(!json.includes(`"${c.id}"`), `curi špil ${c.id}`);
    assert.ok(typeof p.turnDeadline === "number");
  });

  test("botovi igraju sami, a čovjeku istek roka odigra najsigurniju akciju", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const sock = fakeSocket("h");
    const { t, roomEvents } = setup(r, [sock], { turnMs: 15 });
    t.start(r);
    await until(() => r.raub!.phase === "hand_complete" || r.raub!.phase === "match_finished");
    assert.ok(r.raub!.history.length >= 1);
    // Ako je čovjek bio na potezu, server je javio auto potez.
    if (roomEvents.length > 0) assert.equal(roomEvents[0]!.event, "game:autoPlay");
  });

  test("sljedeću ruku pokreće samo host (odluka 2)", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r, [], { turnMs: 5 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    assert.deepEqual(await t.nextHand(r.id, "g"), { ok: false, error: "NOT_HOST" });
    const dealNo = r.raub!.dealNo;
    assert.deepEqual(await t.nextHand(r.id, "h"), { ok: true });
    assert.equal(r.raub!.dealNo, dealNo + 1);
    assert.deepEqual(await t.nextHand(r.id, "h"), { ok: false, error: "INVALID_PHASE" });
  });

  test("rok za „Sljedeća ruka”: niko ne pritisne → meč napušten kao zaglavljen (27.11.2026)", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t, ended, stalledEnds } = setup(r, [], { turnMs: 5, nextHandIdleMs: 40 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    assert.equal(typeof r.handEndedAt, "number", "početak čekanja je na sobi (preživi restart)");
    await until(() => r.raub!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.deepEqual(stalledEnds, [true]);
  });

  test("dva čovjeka: sljedeća ruka kreće sama, svi vide `nextHandAt` (29.11.2026)", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const sock = fakeSocket("g");
    const { t, ended } = setup(r, [sock], { turnMs: 5, nextHandIdleMs: 40, nextHandAutoMs: 10_000 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    assert.equal(typeof r.handEndedAt, "number");
    assert.equal(lastState(sock)?.nextHandAt, r.handEndedAt! + 10_000, "gost vidi kad ruka kreće");
    await wait(150);
    assert.equal(r.raub!.phase, "hand_complete", "rok zaglavljenog stola ne važi uz dva čovjeka");
    assert.deepEqual(ended, []);
  });

  test("dva čovjeka: niko ne pritisne → nova ruka poslije roka", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t, ended } = setup(r, [], { turnMs: 5, nextHandAutoMs: 40 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    const dealNo = r.raub!.dealNo;
    await until(() => r.raub!.dealNo === dealNo + 1);
    assert.deepEqual(ended, []);
  });

  test("jedan čovjek + botovi: bez `nextHandAt`, sljedeću ruku i dalje čeka host", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const sock = fakeSocket("h");
    const { t } = setup(r, [sock], { turnMs: 5, nextHandAutoMs: 20 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    const dealNo = r.raub!.dealNo;
    assert.equal(lastState(sock)?.nextHandAt, undefined);
    await wait(100);
    assert.equal(r.raub!.dealNo, dealNo);
    assert.equal(r.raub!.phase, "hand_complete");
  });

  test("dva čovjeka: host pritisne prije roka → nova ruka, rok obrisan", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const sock = fakeSocket("g");
    const { t } = setup(r, [sock], { turnMs: 5, nextHandAutoMs: 10_000 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    const dealNo = r.raub!.dealNo;
    assert.deepEqual(await t.nextHand(r.id, "h"), { ok: true });
    assert.equal(r.raub!.dealNo, dealNo + 1);
    assert.equal(r.handEndedAt, undefined, "nova ruka briše početak čekanja");
    assert.equal(lastState(sock)?.nextHandAt, undefined, "u igri nema brojčanika");
  });

  test("rok za „Sljedeća ruka”: host pritisne na vrijeme → nova ruka, početak čekanja obrisan", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t, ended } = setup(r, [], { turnMs: 5, nextHandIdleMs: 10_000 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    if (r.raub!.phase === "match_finished") return;
    const dealNo = r.raub!.dealNo;
    assert.deepEqual(await t.nextHand(r.id, "h"), { ok: true });
    assert.equal(r.raub!.dealNo, dealNo + 1);
    assert.equal(r.handEndedAt, undefined, "nova ruka briše početak čekanja");
    assert.deepEqual(ended, []);
  });

  test("auto potez čovjeka se broji (afk.ts), bot se ne broji", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t } = setup(r, [], { turnMs: 5 });
    t.start(r);
    await until(() => r.raub!.phase !== "playing");
    const counts = r.moveCounts;
    assert.equal(counts?.matchId, r.raub!.matchId);
    assert.ok((counts?.byPlayer.h?.auto ?? 0) >= 1);
    assert.equal(counts?.byPlayer.h?.manual, 0);
    assert.equal(counts?.byPlayer.b1, undefined);
  });

  test("akcija van reda i nevažeća akcija se odbijaju kodom", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    const notOnTurn = r.raub!.currentPlayerId === "h" ? "g" : "h";
    assert.deepEqual(await t.act(r.id, notOnTurn, { type: "bid", bid: "pass" }), { ok: false, error: "NOT_YOUR_TURN" });
    assert.deepEqual(await t.act(r.id, "h", { type: "fold" }), { ok: false, error: "INVALID_PAYLOAD" });
  });
});

describe("raub: prekid veze, pauza i glasanje (odluka 3)", () => {
  test("sam sa botovima otpadne usred ruke: sto odmah stane, server ne igra umjesto njega", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { turnMs: 5, graceMs: 5 }, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    assert.equal(r.players[0]!.connectionStatus, "reconnecting");
    assert.equal(r.raub!.interruption?.kind, "paused");
    const version = r.raub!.stateVersion;
    await new Promise((ok) => setTimeout(ok, 60));
    assert.equal(r.raub!.stateVersion, version);
    assert.equal(r.moveCounts, undefined);
    assert.deepEqual(ended, []);
    const it = r.raub!.interruption!;
    assert.equal(it.endsAt - it.startedAt, 10 * 60_000);
  });

  test("sam sa botovima: povratak u roku nastavlja istu ruku", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { soloPauseMs: 40 }, 60_000);
    t.start(r);
    const dealNo = r.raub!.dealNo;
    await t.onDisconnect(r.id, "h");
    await t.onSubscribe(r.id, "h", fakeSocket("h"));
    assert.equal(r.players[0]!.connectionStatus, "connected");
    assert.equal(r.raub!.interruption, null);
    await new Promise((ok) => setTimeout(ok, 80)); // stari rok pauze ne smije prekinuti
    assert.notEqual(r.raub!.phase, "abandoned");
    assert.equal(r.raub!.dealNo, dealNo);
    assert.deepEqual(ended, []);
  });

  test("sam sa botovima: ne vrati se → prekid bez glasanja, trajanje do pucanja veze", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, awayEnds } = setup(r, [], { soloPauseMs: 20 }, 60_000);
    t.start(r);
    const before = Date.now();
    await t.onDisconnect(r.id, "h");
    await until(() => r.raub!.phase === "abandoned");
    assert.equal(r.status, "finished");
    assert.equal(r.players[0]!.connectionStatus, "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.equal(awayEnds.length, 1);
    assert.ok(awayEnds[0]! >= before && awayEnds[0]! <= Date.now() - 15);
  });

  test("sam sa botovima: izlazak dok sto čeka → prekid odmah, nije `away`", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, awayEnds } = setup(r, [], {}, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    await t.leave(r.id, "h");
    assert.equal(r.raub!.phase, "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.deepEqual(awayEnds, [undefined]);
  });

  test("sam sa botovima: restart usred pauze drži rok; istekao rok → prekid", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { graceMs: 5 }, 60_000);
    t.start(r);
    r.players[0]!.connectionStatus = "reconnecting";
    const endsAt = Date.now() + 60;
    r.raub = { ...r.raub!, interruption: { kind: "paused", startedAt: Date.now(), endsAt } };
    t.rearm(r);
    await new Promise((ok) => setTimeout(ok, 30)); // dvostruki grace je prošao
    assert.equal(r.raub!.interruption?.endsAt, endsAt);
    await until(() => r.raub!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
  });

  test("sam sa botovima: restart usred ruke, ne vrati se u grace roku → sto stane", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { graceMs: 5 }, 60_000);
    t.start(r);
    t.rearm(r);
    await until(() => r.raub!.interruption?.kind === "paused");
    assert.deepEqual(ended, []);
  });

  test("dva čovjeka uz botove, oba otpadnu: kao prije, prekid poslije grace roka", async () => {
    const r = room([human("h", 0), human("g", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, awayEnds } = setup(r, [], { graceMs: 20 }, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    assert.equal(r.raub!.interruption ?? null, null); // partija teče
    await t.onDisconnect(r.id, "g");
    assert.equal(r.raub!.interruption ?? null, null);
    await until(() => r.raub!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.deepEqual(awayEnds, [undefined]);
  });

  test("drugi čovjek otpadne: pauza, akcije stoje; povratak nastavlja", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r, [], { graceMs: 20 });
    t.start(r);
    await t.onDisconnect(r.id, "g");
    await until(() => r.raub!.interruption?.kind === "paused");
    assert.equal(raubPausePhase(r.raub!), "paused_for_reconnect");
    const pid = r.raub!.currentPlayerId!;
    assert.deepEqual(await t.act(r.id, pid, { type: "bid", bid: "pass" }), { ok: false, error: "GAME_PAUSED" });
    await t.onSubscribe(r.id, "g", fakeSocket("g"));
    assert.equal(r.players[1]!.connectionStatus, "connected");
    assert.equal(r.raub!.interruption, null);
  });

  test('pauza → glasanje; „Završi" svih preostalih prekida meč', async () => {
    const r = room([human("h", 0), human("g", 1), human("k", 2)]);
    const { t, ended } = setup(r, [], { graceMs: 10, pauseMs: 20 });
    t.start(r);
    await t.onDisconnect(r.id, "k");
    await until(() => r.raub!.interruption?.kind === "vote");
    assert.deepEqual(await t.castVote(r.id, "h", "end"), { ok: true });
    assert.equal(r.raub!.phase, "playing"); // još se čeka g
    await t.castVote(r.id, "g", "end");
    assert.equal(r.raub!.phase, "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
  });

  test('jedan „Čekaj" pobjeđuje: nova pauza', async () => {
    const r = room([human("h", 0), human("g", 1), human("k", 2)]);
    const { t } = setup(r, [], { graceMs: 10, pauseMs: 20 });
    t.start(r);
    await t.onDisconnect(r.id, "k");
    await until(() => r.raub!.interruption?.kind === "vote");
    await t.castVote(r.id, "h", "wait");
    assert.equal(r.raub!.interruption?.kind, "paused");
    assert.deepEqual(await t.waitMore(r.id), { ok: true });
  });

  test("namjeran izlazak: ostali odmah glasaju, bez pauze (QA 2026-11-09 B3)", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    await t.leave(r.id, "g");
    assert.equal(r.players[1]!.left, true);
    assert.equal(r.raub!.interruption?.kind, "vote");
    // Jedini preostali čovjek glasa „prekini" → meč je gotov odmah.
    await t.castVote(r.id, "h", "end");
    assert.equal(r.raub!.phase, "abandoned");
  });

  test("kreator izađe iz privatnog lobija: sto se zatvara", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    r.rulesConfig = createRulesConfig(3);
    const guest = fakeSocket("g");
    const { t } = setup(r, [guest]);
    await t.leave(r.id, "h");
    assert.equal(r.status, "finished");
    assert.equal(guest.log[0]?.event, "room:kicked");
  });

  test("hidracija: istekao rok pauze prelazi u glasanje odmah", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    r.raub = { ...r.raub!, interruption: { kind: "paused", startedAt: 0, endsAt: Date.now() - 1 } };
    t.rearm(r);
    assert.equal(r.players[0]!.connectionStatus, "reconnecting");
    await until(() => r.raub!.interruption?.kind === "vote");
  });

  test("hidracija: ruka iz starog snapshota u await_open ide u licitaciju (odluka 13)", () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    r.raub = { ...r.raub!, step: "await_open", dealerOpened: false, currentPlayerId: r.raub!.dealerId };
    t.rearm(r);
    assert.equal(r.raub!.step, "bidding");
    assert.equal(r.raub!.dealerOpened, true);
    t.dispose();
  });
});

describe("raub: revanš i analitika", () => {
  test("revanš samo host i samo poslije kraja meča; svi ponovo od 21", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    assert.deepEqual(t.rematch(r.id, "h"), { ok: false, error: "INVALID_GAME_PHASE" });
    r.raub = { ...r.raub!, phase: "match_finished" };
    assert.deepEqual(t.rematch(r.id, "g"), { ok: false, error: "NOT_HOST" });
    assert.deepEqual(t.rematch(r.id, "h"), { ok: true });
    assert.ok(r.raub!.matchId.startsWith("sto1-rematch-"));
    assert.ok(r.raub!.seats.every((s) => s.score === 21));
  });

  test("ko izađe poslije kraja meča ne ulazi u revanš", async () => {
    const r = room([human("h", 0), human("g", 1), human("k", 2)]);
    const { t } = setup(r);
    t.start(r);
    r.raub = { ...r.raub!, phase: "match_finished" };
    await t.leave(r.id, "k");
    assert.equal(r.players.find((p) => p.id === "k")?.left, true);
    assert.deepEqual(t.rematch(r.id, "h"), { ok: true });
    assert.deepEqual(r.raub!.seats.map((s) => s.playerId).sort(), ["g", "h"]);
    t.dispose();
  });

  test("match_started / match_ended nose game: raub i plasman", () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const { t } = setup(r);
    t.start(r);
    const startedEv = pokerMatchStartedEvents(raubMatchLike(r.raub!), r.players, "quick_play", "raub");
    assert.equal(startedEv.length, 1);
    assert.equal(startedEv[0]!.properties.game, "raub");
    assert.equal(startedEv[0]!.properties.bot_count, 1);
    const finished = { ...r.raub!, seats: r.raub!.seats.map((s) => ({ ...s, place: s.playerId === "h" ? 1 : 2 })) };
    const endedEv = pokerMatchEndedEvents(raubMatchLike(finished), r.players, {
      mode: "quick_play",
      reason: "completed",
      now: Date.now(),
    }, "raub");
    assert.equal(endedEv[0]!.properties.game, "raub");
    assert.equal(endedEv[0]!.properties.is_winner, true);
    assert.equal(endedEv[0]!.properties.placement, 1);
  });
});


test("telemetry: human-only, persisted dedup, correlated next hand and private echo", async () => {
  const r = room([human("h", 0), human("g", 1)]);
  const socks = [fakeSocket("h"), fakeSocket("g")];
  const { t, telemetry } = setup(r, socks, { turnMs: 5 });
  t.start(r);
  assert.equal(telemetry.filter(e => e.event === "raub_hand_started").length, 2);
  await until(() => r.raub!.phase === "hand_complete");
  const ends = telemetry.filter(e => e.event === "raub_hand_ended");
  assert.equal(ends.length, 2);
  assert.ok(ends.every(e => e.properties.timing_complete));
  const serialized = JSON.stringify(r.raubTelemetry);
  r.raubTelemetry = JSON.parse(serialized);
  await t.broadcast(r.id);
  assert.equal(telemetry.filter(e => e.event === "raub_hand_ended").length, 2);
  const req = { actionId: "qa-action-1234", matchId: r.raub!.matchId, handNo: r.raub!.dealNo };
  assert.deepEqual(await t.nextHand(r.id, "h", { ...req, handNo: req.handNo - 1 }), { ok: false, error: "STALE_STATE" });
  assert.deepEqual(await t.nextHand(r.id, "h", req), { ok: true });
  assert.deepEqual(await t.nextHand(r.id, "h", req), { ok: true });
  assert.equal(r.raub!.dealNo, req.handNo + 1);
  assert.equal(lastState(socks[0]!)!.continuationActionId, req.actionId);
  assert.equal(lastState(socks[1]!)!.continuationActionId, undefined);
  const starts = telemetry.filter(e => e.event === "raub_hand_started");
  assert.equal(starts.length, 4);
  assert.equal(starts[2]!.properties.trigger, "host_click");
  assert.equal(starts[2]!.properties.action_id, req.actionId);
  assert.equal(starts[3]!.properties.action_id, undefined);
});

test("telemetry: bots excluded; hydration marks timing incomplete; rematch resets", async () => {
  const r = room([human("h", 0), bot("b", 1)]);
  const { t, telemetry } = setup(r);
  t.start(r, "first-match");
  assert.equal(telemetry.length, 1);
  assert.equal(telemetry[0]!.distinctId, "g-h");
  t.rearm(r);
  assert.equal(r.raubTelemetry!.complete, false);
  t.start(r, "second-match");
  assert.equal(r.raubTelemetry!.complete, true);
  assert.equal(r.raubTelemetry!.matchId, "second-match");
  assert.equal(telemetry.length, 2);
  const props = JSON.stringify(telemetry.map(e => e.properties));
  for (const forbidden of ["displayName", "guestId", "cardId", "deck", "sessionToken"]) assert.ok(!props.includes(forbidden));
});
