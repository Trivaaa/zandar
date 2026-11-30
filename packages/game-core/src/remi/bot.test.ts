import { describe, expect, it } from "vitest";
import {
  DEFAULT_REMI_HOUSE,
  parseRemiHouse,
  remiHouseKey,
  type RemiPace,
  type RemiTurnRecord,
} from "@zandar/shared-types";
import { createSeededRandom } from "../shuffle";
import { DEFAULT_REMI_BOT_CONFIG, selectRemiBotAction } from "./bot";
import { createRemiRules, remiRulesFromHouse } from "./config";
import { applyRemiAction } from "./match";
import { REMI_PACE, remiPresentationMs, remiTurnSteps, resolveRemiPace } from "./pace";
import { simulateRemiMatches } from "./simulate";
import { c, ids, setup } from "./testkit";
import { getRemiView } from "./view";

const cfg = { ...DEFAULT_REMI_BOT_CONFIG, openP: 1, takePileP: 1, sloppyDiscardP: 0 };
const bot = (s: ReturnType<typeof setup>, p = "p0") =>
  selectRemiBotAction(getRemiView(s, p), cfg, createSeededRandom(3));

describe("bot", () => {
  it("otvara kad ima 51", () => {
    const a = bot(setup({ hands: ["QS QD QC JH JD JS 2H 4S 9D", "2C"] }));
    expect(a.type === "commit" && a.ops.length).toBe(2);
  });
  it("uzima sa gomile kad njome otvara, inače vuče", () => {
    const hands = ["QS QD JH JD JS 2H 4S 9D", "2C"];
    expect(bot(setup({ hands, step: "draw", pile: "QC" }))).toMatchObject({ type: "commit", takePile: true });
    expect(bot(setup({ hands, step: "draw", pile: "6C" }))).toEqual({ type: "draw" });
  });
  it("zatvara kad može", () => {
    const s = setup({ hands: ["2S 3S 4S 9D", "2C"], opened: ["p0"] });
    expect(applyRemiAction(s, "p0", bot(s), () => 0).lastHand!.closerId).toBe("p0");
  });
  it("dvije kente od oba primjerka iste karte", () => {
    const s = setup({ hands: ["2S 3S 4S 2S' 3S' 4S' 9D", "2C"], opened: ["p0"] });
    expect(applyRemiAction(s, "p0", bot(s), () => 0).melds).toHaveLength(2);
  });
  it("zamijeni džokera samo kad ga može iskoristiti", () => {
    const s = setup({ hands: ["6D 9S 10S 2H 4C", "2C"], opened: ["p0"], melds: [["p1", "5D Jk 7D"]] });
    const a = bot(s);
    expect(a.type === "commit" && a.ops[0]).toMatchObject({ type: "swap", cardId: c("6D").id });
  });
  it("ne baca džokera sam", () => {
    const a = bot(setup({ hands: ["Jk 2H 4S 9D", "2C"] }));
    expect(a.type === "commit" && a.discard).not.toContain(ids("Jk")[0]);
  });
});

describe("simulacija", () => {
  it.each([2, 3, 4] as const)("%i igrača: nema odbijenih poteza ni izgubljenih karata", (players) => {
    const r = simulateRemiMatches({ matches: 15, players, seed: 11 });
    expect(r).toMatchObject({ illegalActions: 0, cardErrors: 0, stuck: 0 });
  });
  it.each([
    ["ispadanje", { matchEnd: { kind: "eliminate" as const, over: 301, maxHands: 12 } }],
    ["stroga gomila i džoker", { pileTakeMustUse: "always" as const, swappedJokerMustUse: true }],
    ["džoker slobodno na gomilu", { jokerDiscard: "free" as const }],
    ["strože", { jokerDiscard: "never" as const, layoffInOpeningTurn: false, maxReshuffles: 0, aceHigh: false }],
    ["dva džokera, visoki kraj", { maxJokersPerMeld: 2, jokerEnd: "high" as const, jokers: 6 }],
  ])("drugačija pravila: %s", (_, rules) => {
    const r = simulateRemiMatches({ matches: 6, players: 3, seed: 5, rules });
    expect(r).toMatchObject({ illegalActions: 0, cardErrors: 0, stuck: 0 });
  });
  it("deterministično", () => {
    const run = () => simulateRemiMatches({ matches: 3, players: 4, seed: 9 }).matches;
    expect(run()).toEqual(run());
  });
});

describe("kućna pravila (odluka 13)", () => {
  it("podrazumijevano = DEFAULT_REMI_RULES", () => {
    expect(remiRulesFromHouse(4, DEFAULT_REMI_HOUSE)).toEqual(createRemiRules(4));
  });
  it("izbor prelazi u pravila, nepoznato postaje podrazumijevano", () => {
    const h = parseRemiHouse({ hands: 7, opening: 41, pile: "use", joker: "use", handClose: -140, jokerDiscard: "x" });
    expect(remiRulesFromHouse(3, h)).toMatchObject({
      matchEnd: { kind: "hands", hands: 7 },
      openingMin: 41,
      pileTakeMustUse: "always",
      swappedJokerMustUse: true,
      handCloseBonus: -140,
      jokerDiscard: "with_card",
    });
    for (const bad of [null, 5, "x", [], { hands: 99 }]) expect(parseRemiHouse(bad)).toEqual(DEFAULT_REMI_HOUSE);
  });
  it("ključ razlikuje izbore", () => {
    expect(remiHouseKey(parseRemiHouse({ hands: 3 }))).not.toBe(remiHouseKey(DEFAULT_REMI_HOUSE));
  });
});

describe("tempo", () => {
  const turn = (over: Partial<RemiTurnRecord> = {}): RemiTurnRecord => ({
    dealNo: 1,
    turnNo: 2,
    playerId: "p0",
    source: "deck",
    pileCard: null,
    events: [],
    opened: false,
    openingSum: 0,
    discard: [c("2H")],
    closed: null,
    reshuffled: false,
    ...over,
  });
  const sum = (t: RemiTurnRecord, p: RemiPace = REMI_PACE) => remiTurnSteps(t, p).reduce((a, x) => a + x.ms, 0);

  it("običan potez = bacanje + mir; sa gomile i uzimanje", () => {
    expect(sum(turn())).toBe(REMI_PACE.discardMs + REMI_PACE.settleMs);
    expect(remiTurnSteps(turn({ source: "pile" }), REMI_PACE).map((x) => x.kind)).toEqual(["take", "discard", "settle"]);
  });
  it("dug potez se sabije na granicu, redoslijed ostaje", () => {
    const shape = { kind: "set" as const, rank: "7" as const, slots: [c("7H"), c("7S"), c("7D")].map((card) => ({ card, pos: 0 })) };
    const events = Array.from({ length: 8 }, (_, i) => ({ type: "meld" as const, meldId: `m${i}`, shape }));
    const steps = remiTurnSteps(turn({ events }), REMI_PACE);
    expect(steps.map((x) => x.event)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, undefined, undefined]);
    expect(sum(turn({ events }))).toBeLessThanOrEqual(REMI_PACE.maxTurnMs);
  });
  it("procenat i pojedinačne izmjene; neispravno se preskače", () => {
    expect(resolveRemiPace(150).discardMs).toBe(1050);
    expect(resolveRemiPace(150, { discardMs: 200 }).discardMs).toBe(200);
    expect(resolveRemiPace(Number.NaN, { discardMs: "x", drawMs: -5, nepoznato: 1 })).toEqual(REMI_PACE);
    expect(resolveRemiPace(100, null)).toEqual(REMI_PACE);
  });
  it("sat servera: potez, vučenje, dijeljenje; isto stanje i hidracija 0", () => {
    const s0 = setup({ hands: ["2H 4S 9D", "2C"], step: "draw" });
    const s1 = applyRemiAction(s0, "p0", { type: "draw" }, () => 0);
    const s2 = applyRemiAction(s1, "p0", { type: "commit", takePile: false, ops: [], discard: ids("2H") }, () => 0);
    expect(remiPresentationMs(s0, s1, REMI_PACE)).toBe(REMI_PACE.drawMs);
    expect(remiPresentationMs(s1, s2, REMI_PACE)).toBe(sum(s2.lastTurn!));
    expect(remiPresentationMs(s2, s2, REMI_PACE)).toBe(0);
    expect(remiPresentationMs(null, s2, REMI_PACE)).toBe(0);
    expect(remiPresentationMs({ ...s2, dealNo: 0 }, s2, REMI_PACE)).toBe(28 * REMI_PACE.dealStaggerMs + REMI_PACE.dealFlightMs);
  });
});
