import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createRulesConfig, resolveRemiPace } from "@zandar/game-core";
import { clientSupportsGame, inviteSummary, parseGameId, parseRemiHouse, type Player, type RemiGamePayload } from "@zandar/shared-types";
import type { LobbyRoom } from "../rooms";
import { pokerMatchEndedEvents, raubMatchLike } from "../analytics";
import { remiServerEnabled } from "./release";
import { RemiTables, parseRemiAction, type RemiSocketLike, type RemiTiming } from "./table";

type Emitted = { event: string; payload: unknown };
const FAST = resolveRemiPace(0);

function fakeSocket(playerId: string): RemiSocketLike & { log: Emitted[] } {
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
  return {
    id: "sto1",
    status: "waiting",
    hostPlayerId: players[0]!.id,
    players: players.map((p) => (players.length === 4 ? { ...p, teamId: p.seatIndex % 2 } : p)),
    rulesConfig: createRulesConfig(players.length as 2 | 3 | 4),
    gameState: null,
    sessionTokens: new Map(),
    joinRequests: new Map(),
    createdAt: Date.now(),
    game: "remi",
    remi: null,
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
let tables: RemiTables[] = [];
afterEach(() => {
  for (const t of tables) t.dispose();
  tables = [];
});
function setup(r: LobbyRoom, sockets: RemiSocketLike[] = [], timing: Partial<RemiTiming> = {}, botThink = 1) {
  const ended: string[] = [];
  const awayEnds: (number | undefined)[] = [];
  const events: Emitted[] = [];
  let n = 0;
  const t = new RemiTables({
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
      unopenedHumanTurnMs: timing.turnMs ?? 120_000,
      pace: FAST,
      graceMs: 60_000,
      handEndGraceMs: 60_000,
      pauseMs: 60_000,
      voteMs: 60_000,
      waitExtensionMs: 60_000,
      matchWindowMs: 20,
      ...timing,
    },
    botThinkMs: () => botThink,
    onMatchEnded: (_r, reason, extra) => {
      ended.push(reason);
      awayEnds.push(extra?.awaySince);
    },
  });
  tables.push(t);
  return { t, ended, awayEnds, events };
}
const states = (s: { log: Emitted[] }) =>
  s.log.filter((e) => e.event === "game:state").map((e) => e.payload as RemiGamePayload);

describe("remi: ulaz", () => {
  test("prekidač: produkcija tek uz REMI_ENABLED=1", () => {
    assert.equal(remiServerEnabled({ appEnv: "production" }), false);
    assert.equal(remiServerEnabled({ appEnv: "production", flag: "1" }), true);
    assert.equal(remiServerEnabled({ appEnv: "staging" }), true);
    assert.equal(remiServerEnabled({ appEnv: "staging", flag: "0" }), false);
  });
  test("parseRemiAction prima ispravno, odbija ostalo", () => {
    assert.deepEqual(parseRemiAction({ type: "draw", x: 1 }), { type: "draw" });
    const commit = {
      type: "commit",
      takePile: false,
      ops: [
        { type: "meld", cardIds: ["a", "b", "c"] },
        { type: "layoff", meldId: "m1", cardId: "d", end: "low" },
        { type: "swap", meldId: "m1", cardId: "e" },
      ],
      discard: ["f"],
      clientKnownStateVersion: 4,
    };
    assert.deepEqual(parseRemiAction(commit), commit);
    for (const bad of [
      null,
      "x",
      { type: "close" },
      { ...commit, takePile: 1 },
      { ...commit, ops: "x" },
      { ...commit, ops: [{ type: "meld", cardIds: [1] }] },
      { ...commit, ops: [{ type: "layoff", meldId: "m1", cardId: "d", end: "mid" }] },
      { ...commit, ops: Array(41).fill(commit.ops[0]) },
      { ...commit, discard: ["a", "b", "c"] },
      { ...commit, discard: ["x".repeat(40)] },
      { ...commit, clientKnownStateVersion: "4" },
    ]) {
      assert.equal(parseRemiAction(bad), null);
    }
  });
  test("stari klijent nema Remi; poziv kaže broj ruku", () => {
    assert.equal(parseGameId("remi"), "remi");
    assert.equal(clientSupportsGame(["zandar", "remi"], "remi"), false);
    assert.equal(clientSupportsGame(["zandar", "remi", "remi:1"], "remi"), true);
    assert.equal(inviteSummary("remi", 4, 5), "Remi · 4 igrača · 5 ruku");
  });
});

describe("remi: sto", () => {
  for (const count of [2, 3, 4]) {
    test(`${count} igrača: 120 s do svog otvaranja, zatim 60 s; nova ruka ponovo 120 s`, async () => {
      const r = room(Array.from({ length: count }, (_, i) => human(`h${i}`, i)));
      const { t } = setup(r);
      t.start(r);
      for (let deal = 1; deal <= 2; deal++) {
        const active = r.remi!.seats.filter((s) => !s.out).length;
        for (let turn = 1; turn <= active * 3; turn++) {
          const pid = r.remi!.currentPlayerId!;
          const before = t.payload(r, pid)!;
          const seat = r.remi!.seats.find((s) => s.playerId === pid)!;
          assert.equal(before.turnDeadline! - before.turnStartsAt!, seat.opened ? 60_000 : 120_000);
          // Samo ovaj igrač je otvorio. Tek njegov naredni potez dobija kraći sat.
          if (turn === active + 1) seat.opened = true;
          await t.broadcast(r.id);
          assert.equal(t.payload(r, pid)!.turnDeadline, before.turnDeadline);
          if (r.remi!.step === "draw") {
            assert.deepEqual(await t.act(r.id, pid, { type: "draw" }), { ok: true });
            assert.equal(t.payload(r, pid)!.turnDeadline, before.turnDeadline);
          }
          const card = r.remi!.seats.find((s) => s.playerId === pid)!.hand.find((c) => !c.joker)!;
          assert.deepEqual(await t.act(r.id, pid, { type: "commit", takePile: false, ops: [], discard: [card.id] }), { ok: true });
        }
        if (deal === 1) {
          r.remi!.phase = "hand_complete";
          // Ispadanje mijenja broj aktivnih mjesta u narednoj ruci.
          if (count > 2) r.remi!.seats.at(-1)!.out = true;
          assert.deepEqual(await t.nextHand(r.id, "h0"), { ok: true });
        }
      }
    });
  }

  test("bot zadržava obični sat i odigra po svom tempu u prvom krugu", async () => {
    const r = room([human("h", 0), bot("b", 1)]);
    const { t } = setup(r, [], {}, 5);
    t.start(r);
    if (r.remi!.currentPlayerId === "h") {
      const card = r.remi!.seats.find((s) => s.playerId === "h")!.hand.find((c) => !c.joker)!;
      await t.act(r.id, "h", { type: "commit", takePile: false, ops: [], discard: [card.id] });
    }
    const view = t.payload(r, "h")!;
    assert.equal(view.currentPlayerId, "b");
    assert.equal(view.turnDeadline! - view.turnStartsAt!, 60_000);
    await until(() => r.remi!.currentPlayerId === "h", 2000);
  });

  test("kućna pravila iz sobe, i bez njih podrazumijevana", () => {
    const a = room([human("h", 0), human("g", 1)], { remiHouse: parseRemiHouse({ hands: 3, opening: 41 }) });
    setup(a).t.start(a);
    assert.deepEqual(a.remi!.rules.matchEnd, { kind: "hands", hands: 3 });
    assert.equal(a.remi!.rules.openingMin, 41);
    const b = room([human("h", 0), human("g", 1)]);
    setup(b).t.start(b);
    assert.deepEqual(b.remi!.rules.matchEnd, { kind: "hands", hands: 5 });
  });

  test("bez curenja: ni isBot, ni tim, ni tuđe karte", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const sock = fakeSocket("h");
    const { t } = setup(r, [sock], { turnMs: 5 });
    t.start(r);
    await until(() => r.remi!.phase !== "playing");
    assert.ok(states(sock).length > 10);
    for (const s of states(sock)) {
      const text = JSON.stringify(s);
      assert.ok(!text.includes("isBot") && !text.includes("botProfile") && !text.includes("teamId"));
      assert.ok(!("deck" in s) && !("pile" in s) && !("drawnCardId" in s));
      assert.equal(s.pace.discardMs, 0);
    }
  });

  test("bez curenja: SVAKO poslato stanje u meču poređeno sa punim stanjem servera", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    let checked = 0;
    const leaks: string[] = [];
    const spy = (viewer: string): RemiSocketLike => ({
      data: { playerId: viewer },
      emit: (event, payload) => {
        const full = r.remi;
        if (event !== "game:state" || !full || full.phase !== "playing") return;
        checked++;
        const t = JSON.stringify(payload);
        // Skriveno: špil, tuđe ruke, gomila ispod vrha — osim karata koje je zadnji potez javno pokazao.
        const last = full.lastTurn;
        const shown = new Set([
          ...(last?.discard ?? []).map((c) => c.id),
          ...(last?.pileCard ? [last.pileCard.id] : []),
          ...(last?.events ?? []).flatMap((e) => [
            ...e.shape.slots.map((x) => x.card.id),
            ...(e.type === "swap" ? [e.joker.id] : []),
          ]),
        ]);
        // Karte iz ruku prethodnih završenih ruku su javne (`history.left`).
        const { history: _h, lastHand: _l, ...current } = payload as RemiGamePayload;
        const now = JSON.stringify(current);
        const secret = [
          ...full.deck,
          ...full.pile.slice(0, -1),
          ...full.seats.filter((x) => x.playerId !== viewer).flatMap((x) => x.hand),
        ];
        for (const c of secret) if (!shown.has(c.id) && now.includes(`"${c.id}"`)) leaks.push(`${viewer}:${c.id}`);
        if (/isBot|botProfile|teamId/.test(t)) leaks.push("polje");
      },
    });
    const { t } = setup(r, [spy("h"), spy("b2")], { turnMs: 4 });
    t.start(r);
    for (let i = 1; i <= 5; i++) {
      await until(() => r.remi!.phase !== "playing");
      if (i < 5) await t.nextHand(r.id, "h");
    }
    assert.ok(checked > 200, `provjereno ${checked}`);
    assert.deepEqual(leaks, []);
  });

  test("cijeli meč botova i jednog čovjeka koji ne igra završi se, uz svih 5 ruku", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, events } = setup(r, [], { turnMs: 4 });
    t.start(r);
    for (let i = 1; i <= 5; i++) {
      await until(() => r.remi!.phase !== "playing");
      assert.equal(r.remi!.dealNo, i);
      if (i < 5) assert.deepEqual(await t.nextHand(r.id, "h"), { ok: true });
    }
    assert.equal(r.remi!.phase, "match_finished");
    assert.deepEqual(ended, ["completed"]);
    assert.ok(events.some((e) => e.event === "game:autoPlay"));
    const manual = Object.values(r.moveCounts ?? {}).length;
    assert.ok(manual >= 0);
    const captured = pokerMatchEndedEvents(raubMatchLike(r.remi!), r.players, { mode: "quick_play", reason: "completed", now: 1, startedAt: 0 } as never, "remi");
    assert.equal(captured.length, 1);
    assert.equal(captured[0]!.properties.game, "remi");
  });

  test("jedan sat za potez: vučenje ga ne vraća na početak", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const sock = fakeSocket("h");
    const { t } = setup(r, [sock], { turnMs: 30_000 });
    t.start(r);
    const first = r.remi!.currentPlayerId!;
    const other = first === "h" ? "g" : "h";
    const card = r.remi!.seats.find((x) => x.playerId === first)!.hand.find((c) => !c.joker)!;
    assert.deepEqual(await t.act(r.id, first, { type: "commit", takePile: false, ops: [], discard: [card.id] }), { ok: true });
    const before = states(sock).at(-1)!.turnDeadline;
    await wait(30);
    assert.deepEqual(await t.act(r.id, other, { type: "draw" }), { ok: true });
    assert.equal(states(sock).at(-1)!.turnDeadline, before);
  });

  test("sat počinje poslije priče prethodnog poteza; ponovno slanje ga ne pomjera", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const sock = fakeSocket("h");
    const pace = { ...FAST, maxTurnMs: 7000, discardMs: 500, settleMs: 300, dealFlightMs: 1000 };
    const { t } = setup(r, [sock], { turnMs: 30_000, pace });
    const t0 = Date.now();
    t.start(r);
    await wait(10);
    const s1 = states(sock).at(-1)!;
    assert.ok(Math.abs(s1.turnStartsAt! - (t0 + 1000)) < 100, "dijeljenje se priča prije sata");
    assert.equal(s1.turnDeadline! - s1.turnStartsAt!, 30_000);
    const first = r.remi!.currentPlayerId!;
    const card = r.remi!.seats.find((x) => x.playerId === first)!.hand.find((c) => !c.joker)!;
    const t1 = Date.now();
    await t.act(r.id, first, { type: "commit", takePile: false, ops: [], discard: [card.id] });
    const s2 = states(sock).at(-1)!;
    assert.ok(Math.abs(s2.turnStartsAt! - (t1 + 800)) < 100);
    await t.broadcast(r.id);
    assert.equal(states(sock).at(-1)!.turnStartsAt, s2.turnStartsAt);
  });

  test("istekao rok: vuče pa baca, i to je JEDAN auto potez", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t, events } = setup(r, [], { turnMs: 30 });
    t.start(r);
    await until(() => r.remi!.turnNo >= 3);
    const auto = events.filter((e) => e.event === "game:autoPlay").length;
    assert.ok(auto >= 2 && auto <= 4, `auto = ${auto}`);
  });

  test("tuđ potez, loš ulaz i bacanje bez vučenja su odbijeni", async () => {
    const r = room([human("h", 0), human("g", 1)]);
    const { t } = setup(r);
    t.start(r);
    const other = r.remi!.currentPlayerId === "h" ? "g" : "h";
    assert.deepEqual(await t.act(r.id, other, { type: "draw" }), { ok: false, error: "NOT_YOUR_TURN" });
    assert.deepEqual(await t.act(r.id, "h", { type: "x" }), { ok: false, error: "INVALID_PAYLOAD" });
    assert.deepEqual(await t.act(r.id, r.remi!.currentPlayerId!, { type: "draw" }), { ok: false, error: "INVALID_ACTION" });
  });

  test("restart usred poteza: hidrirana soba nastavlja", async () => {
    const r = room([human("h", 0), bot("b1", 1)]);
    const a = setup(r, [], { turnMs: 60_000 });
    a.t.start(r);
    await until(() => r.remi!.currentPlayerId === "h" || r.remi!.turnNo > 1);
    a.t.dispose();
    const copy: LobbyRoom = { ...r, ...JSON.parse(JSON.stringify({ remi: r.remi, players: r.players })) };
    const sock = fakeSocket("h");
    const b = setup(copy, [sock], { turnMs: 60_000 });
    b.t.rearm(copy);
    await b.t.onSubscribe(copy.id, "h", sock);
    await until(() => copy.remi!.currentPlayerId === "h");
    assert.equal(copy.players[0]!.connectionStatus, "connected");
    assert.equal(states(sock).at(-1)!.game, "remi");
  });

  test("Quick Play: prozor istekne → botovi popune i meč kreće", async () => {
    const r = room([human("h", 0)], { isPublic: true, rulesConfig: createRulesConfig(4) });
    const { t } = setup(r);
    t.openMatching(r);
    await until(() => r.status === "playing");
    assert.equal(r.remi!.seats.length, 4);
  });

  test("izlazak: čovjek sam sa botovima → prekid; dvoje → glasanje", async () => {
    const a = room([human("h", 0), bot("b1", 1)]);
    const x = setup(a);
    x.t.start(a);
    await x.t.leave(a.id, "h");
    assert.equal(a.remi!.phase, "abandoned");
    const b = room([human("h", 0), human("g", 1)]);
    const y = setup(b);
    y.t.start(b);
    await y.t.leave(b.id, "g");
    assert.equal(b.remi!.interruption?.kind, "vote");
    assert.deepEqual(await y.t.castVote(b.id, "h", "end"), { ok: true });
    assert.equal(b.remi!.phase, "abandoned");
  });

  test("sam sa botovima otpadne usred ruke: sto odmah stane, server ne igra umjesto njega", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { turnMs: 5, graceMs: 5 }, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    assert.equal(r.players[0]!.connectionStatus, "reconnecting");
    assert.equal(r.remi!.interruption?.kind, "paused");
    const version = r.remi!.stateVersion;
    await new Promise((ok) => setTimeout(ok, 60));
    assert.equal(r.remi!.stateVersion, version);
    assert.equal(r.moveCounts, undefined);
    assert.deepEqual(ended, []);
    const it = r.remi!.interruption!;
    assert.equal(it.endsAt - it.startedAt, 10 * 60_000);
  });

  test("sam sa botovima: povratak u roku nastavlja istu ruku", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { soloPauseMs: 40 }, 60_000);
    t.start(r);
    const dealNo = r.remi!.dealNo;
    await t.onDisconnect(r.id, "h");
    await t.onSubscribe(r.id, "h", fakeSocket("h"));
    assert.equal(r.players[0]!.connectionStatus, "connected");
    assert.equal(r.remi!.interruption, null);
    await new Promise((ok) => setTimeout(ok, 80)); // stari rok pauze ne smije prekinuti
    assert.notEqual(r.remi!.phase, "abandoned");
    assert.equal(r.remi!.dealNo, dealNo);
    assert.deepEqual(ended, []);
  });

  test("sam sa botovima: ne vrati se → prekid bez glasanja, trajanje do pucanja veze", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, awayEnds } = setup(r, [], { soloPauseMs: 20 }, 60_000);
    t.start(r);
    const before = Date.now();
    await t.onDisconnect(r.id, "h");
    await until(() => r.remi!.phase === "abandoned");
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
    assert.equal(r.remi!.phase, "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.deepEqual(awayEnds, [undefined]);
  });

  test("sam sa botovima: restart usred pauze drži rok; istekao rok → prekid", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { graceMs: 5 }, 60_000);
    t.start(r);
    r.players[0]!.connectionStatus = "reconnecting";
    const endsAt = Date.now() + 60;
    r.remi = { ...r.remi!, interruption: { kind: "paused", startedAt: Date.now(), endsAt } };
    t.rearm(r);
    await new Promise((ok) => setTimeout(ok, 30)); // dvostruki grace je prošao
    assert.equal(r.remi!.interruption?.endsAt, endsAt);
    await until(() => r.remi!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
  });

  test("sam sa botovima: restart usred ruke, ne vrati se u grace roku → sto stane", async () => {
    const r = room([human("h", 0), bot("b1", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended } = setup(r, [], { graceMs: 5 }, 60_000);
    t.start(r);
    t.rearm(r);
    await until(() => r.remi!.interruption?.kind === "paused");
    assert.deepEqual(ended, []);
  });

  test("dva čovjeka uz botove, oba otpadnu: kao prije, prekid poslije grace roka", async () => {
    const r = room([human("h", 0), human("g", 1), bot("b2", 2), bot("b3", 3)]);
    const { t, ended, awayEnds } = setup(r, [], { graceMs: 20 }, 60_000);
    t.start(r);
    await t.onDisconnect(r.id, "h");
    assert.equal(r.remi!.interruption ?? null, null); // partija teče
    await t.onDisconnect(r.id, "g");
    assert.equal(r.remi!.interruption ?? null, null);
    await until(() => r.remi!.phase === "abandoned");
    assert.deepEqual(ended, ["abandoned"]);
    assert.deepEqual(awayEnds, [undefined]);
  });

  test("revanš koristi ista kućna pravila", async () => {
    const r = room([human("h", 0), bot("b1", 1)], { remiHouse: parseRemiHouse({ hands: 3 }) });
    const { t } = setup(r, [], { turnMs: 3 });
    t.start(r);
    for (let i = 0; i < 3; i++) {
      await until(() => r.remi!.phase !== "playing");
      if (i < 2) await t.nextHand(r.id, "h");
    }
    assert.deepEqual(t.rematch(r.id, "h"), { ok: true });
    assert.deepEqual(r.remi!.rules.matchEnd, { kind: "hands", hands: 3 });
    assert.equal(r.remi!.dealNo, 1);
  });
});
