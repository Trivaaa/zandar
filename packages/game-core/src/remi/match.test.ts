import { describe, expect, it } from "vitest";
import type { RemiGameState, RemiOp } from "@zandar/shared-types";
import { createSeededRandom } from "../shuffle";
import { createRemiRules } from "./config";
import {
  applyRemiAction,
  createRemiMatch,
  finishRemiMatchEarly,
  nextRemiPlayerId,
  remiCardIds,
  startRemiHand,
} from "./match";
import { c, cs, ids, setup } from "./testkit";
import { getRemiAutoAction, getRemiView, remiViewContext } from "./view";
import { applyRemiOps } from "./turn";

const rng = createSeededRandom(7);
const meld = (s: string): RemiOp => ({ type: "meld", cardIds: ids(s) });
const lay = (meldId: string, s: string): RemiOp => ({ type: "layoff", meldId, cardId: c(s).id });
const swap = (meldId: string, s: string): RemiOp => ({ type: "swap", meldId, cardId: c(s).id });

function commit(s: RemiGameState, ops: RemiOp[], discard: string, takePile = false, who = "p0") {
  return applyRemiAction(s, who, { type: "commit", takePile, ops, discard: ids(discard) }, rng);
}
const hand = (s: RemiGameState, p = "p0") => s.seats.find((x) => x.playerId === p)!.hand.map((x) => x.id);
const full = (s: RemiGameState) => new Set(remiCardIds(s)).size === 108 && remiCardIds(s).length === 108;

const OPEN = "QS QD QC JH JD JS"; // 60
const JUNK = "2H 4S' 9D";
const JUNK2 = "2D 4H 9S'";
const JUNK3 = "2C 4C' 9H";

describe("dijeljenje (odluka 4, P-1, P-2, P-3)", () => {
  const start = (n: 2 | 3 | 4) =>
    createRemiMatch({
      roomId: "r",
      matchId: "m",
      playerIds: ["p0", "p1", "p2", "p3"].slice(0, n),
      rules: createRemiRules(n),
      rng,
      dealerId: "p0",
    });
  it.each([2, 3, 4] as const)("%i igrača: prvi 15, ostali 14, gomila prazna", (n) => {
    const s = start(n);
    expect(s.seats.map((x) => x.hand.length)).toEqual([14, 15, 14, 14].slice(0, n));
    expect(s.currentPlayerId).toBe("p1");
    expect(s.step).toBe("commit");
    expect(s.pile).toEqual([]);
    expect(s.deck).toHaveLength(108 - 14 * n - 1);
    expect(full(s)).toBe(true);
  });
  it("prvi igrač ne smije vući", () => {
    expect(() => applyRemiAction(start(4), "p1", { type: "draw" }, rng)).toThrow("INVALID_ACTION");
  });
  it("djelilac kruži", () => {
    const s = commit(setup({ hands: [`${OPEN} 2H`], opened: ["p0"], players: 2 }), [meld("QS QD QC"), meld("JH JD JS")], "2H");
    expect(s.phase).toBe("hand_complete");
    expect(startRemiHand(s, rng).dealerId).toBe("p1");
  });
  it("smjer je parametar", () => {
    const s = start(4);
    expect(nextRemiPlayerId(s, "p0")).toBe("p1");
    s.rules.direction = -1;
    expect(nextRemiPlayerId(s, "p0")).toBe("p3");
  });
});

describe("tok poteza", () => {
  it("vuci pa baci; potez ide dalje", () => {
    let s = setup({ hands: [JUNK, JUNK2], step: "draw", deck: "5C" });
    s = applyRemiAction(s, "p0", { type: "draw" }, rng);
    expect(hand(s)).toContain(c("5C").id);
    s = commit(s, [], "5C");
    expect(s.currentPlayerId).toBe("p1");
    expect(s.step).toBe("draw");
    expect(s.lastTurn).toMatchObject({ playerId: "p0", source: "deck", closed: null });
  });
  it("odbija tuđi potez, zastarjelo stanje, bacanje bez vučenja", () => {
    const s = setup({ hands: [JUNK, JUNK2], step: "draw" });
    expect(() => applyRemiAction(s, "p1", { type: "draw" }, rng)).toThrow("NOT_YOUR_TURN");
    expect(() => applyRemiAction(s, "p0", { type: "draw", clientKnownStateVersion: 99 }, rng)).toThrow("STALE_STATE");
    expect(() => commit(s, [], "2H")).toThrow("MUST_DRAW");
  });
  it("ne mijenja ulazno stanje", () => {
    const s = setup({ hands: [JUNK, JUNK2], step: "draw" });
    const before = JSON.stringify(s);
    applyRemiAction(s, "p0", { type: "draw" }, rng);
    expect(JSON.stringify(s)).toBe(before);
  });
  it("odbija karte koje igrač nema i istu kartu dvaput", () => {
    const s = setup({ hands: [`${OPEN} ${JUNK}`, JUNK2] });
    expect(() => commit(s, [meld("KS KD KC")], "2H")).toThrow("CARD_NOT_IN_HAND");
    expect(() => commit(s, [{ type: "meld", cardIds: ids("QS QS QD") }], "2H")).toThrow("CARD_NOT_IN_HAND");
    expect(() => commit(s, [], "KS")).toThrow("INVALID_DISCARD");
  });
});

describe("otvaranje (odluka 2, P-11, P-12, P-13)", () => {
  it("51 i više prolazi, manje ne", () => {
    const ok = commit(setup({ hands: [`${OPEN} ${JUNK}`, JUNK2] }), [meld("QS QD QC"), meld("JH JD JS")], "2H");
    expect(ok.seats[0]!.opened).toBe(true);
    expect(ok.lastTurn).toMatchObject({ opened: true, openingSum: 60 });
    const low = setup({ hands: [`QS QD QC ${JUNK}`, JUNK2] });
    expect(() => commit(low, [meld("QS QD QC")], "2H")).toThrow("OPENING_BELOW_MIN");
  });
  it("tačno 51 prolazi (Q-Q-Q + 7-7-7)", () => {
    const s = setup({ hands: [`QS QD QC 7S 7D 7C ${JUNK}`, JUNK2] });
    expect(commit(s, [meld("QS QD QC"), meld("7S 7D 7C")], "2H").lastTurn!.openingSum).toBe(51);
  });
  it("prag je parametar", () => {
    const s = setup({ hands: [`QS QD QC ${JUNK}`, JUNK2], rules: { openingMin: 30 } });
    expect(commit(s, [meld("QS QD QC")], "2H").seats[0]!.opened).toBe(true);
  });
  it("nije obavezno", () => {
    expect(commit(setup({ hands: [`${OPEN} ${JUNK}`, JUNK2] }), [], "2H").seats[0]!.opened).toBe(false);
  });
  it("doložavanje prije otvaranja ne; u potezu otvaranja tek poslije 51", () => {
    const mk = (rules = {}) =>
      setup({ hands: [`${OPEN} 8C ${JUNK}`, JUNK2], melds: [["p1", "5C 6C 7C"]], opened: ["p1"], rules });
    expect(() => commit(mk(), [lay("m1", "8C")], "2H")).toThrow("NOT_OPENED");
    expect(() => commit(mk(), [meld("QS QD QC"), lay("m1", "8C"), meld("JH JD JS")], "2H")).toThrow("NOT_OPENED");
    const ok = commit(mk(), [meld("QS QD QC"), meld("JH JD JS"), lay("m1", "8C")], "2H");
    expect(ok.lastTurn!.openingSum).toBe(60);
    expect(ok.melds[0]!.slots).toHaveLength(4);
    expect(() =>
      commit(mk({ layoffInOpeningTurn: false }), [meld("QS QD QC"), meld("JH JD JS"), lay("m1", "8C")], "2H"),
    ).toThrow("NOT_OPENED");
  });
  it("kad je otvoren nema praga", () => {
    const s = setup({ hands: [`2S 3S 4S ${JUNK}`, JUNK2], opened: ["p0"] });
    expect(commit(s, [meld("2S 3S 4S")], "2H").melds).toHaveLength(1);
  });
});

describe("gomila (odluka 3, P-10, P-11)", () => {
  it("mora na sto u istom potezu; prije otvaranja kao dio otvaranja", () => {
    const mk = () => setup({ hands: [`QS QD JH JD JS ${JUNK}`, JUNK2], step: "draw", pile: "5H QC" });
    const ok = commit(mk(), [meld("QS QD QC"), meld("JH JD JS")], "2H", true);
    expect(ok.lastTurn).toMatchObject({ source: "pile", openingSum: 60 });
    expect(ok.pile.map((x) => x.id)).toEqual(ids("5H 2H"));
    expect(() => commit(mk(), [], "2H", true)).toThrow("PILE_CARD_NOT_USED");
  });
  it("poslije otvaranja slobodno (odluka 14), uz always ne; baciti se ne smije nikad", () => {
    const mk = (rules = {}) => setup({ hands: [JUNK, JUNK2], step: "draw", pile: "KC", opened: ["p0"], rules });
    expect(() => commit(mk({ pileTakeMustUse: "always" }), [], "2H", true)).toThrow("PILE_CARD_NOT_USED");
    expect(hand(commit(mk(), [], "2H", true))).toContain(c("KC").id);
    expect(() => commit(mk(), [], "KC", true)).toThrow("PILE_CARD_NOT_USED");
  });
  it("doložena karta sa gomile se računa kao iskorištena", () => {
    const s = setup({ hands: [JUNK, JUNK2], step: "draw", pile: "8C", opened: ["p0"], melds: [["p1", "5C 6C 7C"]] });
    expect(commit(s, [lay("m1", "8C")], "2H", true).melds[0]!.slots).toHaveLength(4);
  });
  it("ne poslije vučenja iz špila, ne sa prazne gomile", () => {
    expect(() => commit(setup({ hands: [JUNK, JUNK2], pile: "KC" }), [], "2H", true)).toThrow("PILE_NOT_AVAILABLE");
    expect(() => commit(setup({ hands: [JUNK, JUNK2], step: "draw" }), [], "2H", true)).toThrow("PILE_NOT_AVAILABLE");
  });
});

describe("zamjena džokera (odluka 5)", () => {
  it("grupa zadržava džokera do četvrte prave karte; prerani commit je odbijen", () => {
    const s = setup({ hands: ["JD JH 2H 4C", JUNK2], opened: ["p0"], melds: [["p1", "JS JC Jk"]] });
    expect(() => commit(s, [swap("m1", "JD")], "2H")).toThrow("INVALID_SWAP");
    const third = commit(s, [lay("m1", "JD")], "2H");
    expect(third.melds[0]!.slots).toHaveLength(4);
    expect(third.melds[0]!.slots.some((x) => x.card.joker)).toBe(true);
    expect(hand(third)).not.toContain("joker-1");
    const fourth = commit(s, [lay("m1", "JD"), swap("m1", "JH")], "2H");
    expect(fourth.melds[0]!.slots).toHaveLength(4);
    expect(fourth.melds[0]!.slots.every((x) => !x.card.joker)).toBe(true);
    expect(hand(fourth)).toContain("joker-1");
    expect(full(fourth)).toBe(true);
  });
  const mk = (rules = {}) =>
    setup({ hands: ["6D 9S 10S 2H 4C", JUNK2], opened: ["p0"], melds: [["p1", "5D Jk 7D"]], rules });
  const strict = { swappedJokerMustUse: true };
  it("uzet džoker odmah na sto", () => {
    const s = commit(mk(strict), [swap("m1", "6D"), meld("9S 10S Jk")], "2H");
    expect(s.melds[0]!.slots.some((x) => x.card.joker)).toBe(false);
    expect(s.melds[1]!.slots.some((x) => x.card.joker)).toBe(true);
    expect(full(s)).toBe(true);
  });
  it("ostao u ruci: smije (odluka 15), uz parametar ne", () => {
    expect(() => commit(mk(strict), [swap("m1", "6D")], "2H")).toThrow("SWAPPED_JOKER_NOT_USED");
    expect(hand(commit(mk(), [swap("m1", "6D")], "2H"))).toContain("joker-1");
  });
  it("prije otvaranja ne", () => {
    const s = setup({ hands: ["6D 9S 10S 2H", JUNK2], melds: [["p1", "5D Jk 7D"]] });
    expect(() => commit(s, [swap("m1", "6D")], "2H")).toThrow("NOT_OPENED");
  });
});

describe("bacanje (P-14, odluka 10, P-26)", () => {
  it("džoker samo uz pravu kartu, prava ide na vrh", () => {
    const s = setup({ hands: [`Jk ${JUNK}`, JUNK2] });
    expect(() => commit(s, [], "Jk")).toThrow("JOKER_DISCARD");
    expect(() => commit(s, [], "2H Jk")).toThrow("INVALID_DISCARD");
    const ok = commit(s, [], "Jk 2H");
    expect(ok.pile.map((x) => x.id)).toEqual(["joker-1", c("2H").id]);
    expect(getRemiView(ok, "p1").pileTop!.id).toBe(c("2H").id);
  });
  it("dvije prave karte ne, nijedna ne", () => {
    const s = setup({ hands: [JUNK, JUNK2] });
    expect(() => commit(s, [], "2H 4S'")).toThrow("INVALID_DISCARD");
    expect(() => commit(s, [], "")).toThrow("INVALID_DISCARD");
  });
  it("parametri: free dozvoljava sam, never zabranjuje i uz kartu", () => {
    const mk = (jokerDiscard: "free" | "never") => setup({ hands: [`Jk ${JUNK}`, JUNK2], rules: { jokerDiscard } });
    expect(commit(mk("free"), [], "Jk").pile).toHaveLength(1);
    expect(() => commit(mk("never"), [], "Jk 2H")).toThrow("JOKER_DISCARD");
  });
  it("zadnja karta smije biti sam džoker; ruka samo od džokera se ne zaglavljuje", () => {
    const last = setup({ hands: ["2S 3S 4S Jk", JUNK2], opened: ["p0"] });
    expect(commit(last, [meld("2S 3S 4S")], "Jk").lastHand!.closerId).toBe("p0");
    expect(commit(setup({ hands: ["Jk Jk2", JUNK2], opened: ["p0"] }), [], "Jk").currentPlayerId).toBe("p1");
  });
  it("sve na sto bez karte za bacanje ne prolazi", () => {
    const s = setup({ hands: ["2S 3S 4S", JUNK2], opened: ["p0"] });
    expect(() => commit(s, [meld("2S 3S 4S")], "")).toThrow("INVALID_DISCARD");
  });
  it("ko nije otvorio ne može ostati bez karata", () => {
    expect(() => commit(setup({ hands: ["2H", JUNK2] }), [], "2H")).toThrow("INVALID_DISCARD");
  });
});

describe("kraj ruke i bodovi (odluke 6, 9, P-19)", () => {
  it("obično: −40, otvoren zbir, neotvoren 100", () => {
    const s = setup({ players: 3, hands: ["2H", "7C 9D KH", JUNK2], opened: ["p0", "p1"] });
    const r = commit(s, [], "2H");
    expect(r.lastHand!.kind).toBe("normal");
    expect(r.lastHand!.rows.map((x) => x.points)).toEqual([-40, 26, 100]);
    expect(r.lastHand!.rows[1]!.left.map((x) => x.id)).toEqual(ids("7C 9D KH"));
  });
  it("iz ruke: −100, ostalima duplo", () => {
    const s = setup({ players: 3, hands: [`${OPEN} 2H`, "7C 9D KH", JUNK2], opened: ["p1"] });
    const r = commit(s, [meld("QS QD QC"), meld("JH JD JS")], "2H");
    expect(r.lastHand!.kind).toBe("hand");
    expect(r.lastHand!.rows.map((x) => x.points)).toEqual([-100, 52, 200]);
  });
  it("vrijednosti su parametri", () => {
    const rules = { handCloseBonus: -140, handCloseMultiplier: 3, notOpenedPenalty: null };
    const s = setup({ hands: [`${OPEN} 2H`, "7C 9D KH"], rules });
    const r = commit(s, [meld("QS QD QC"), meld("JH JD JS")], "2H");
    expect(r.lastHand!.rows.map((x) => x.points)).toEqual([-140, 78]);
  });
});

describe("potrošen špil (P-18)", () => {
  const mk = (rules = {}) =>
    setup({ hands: [JUNK, JUNK2], step: "draw", deckSize: 1, opened: ["p1"], rules });
  it("gomila bez gornje postaje špil", () => {
    let s = applyRemiAction(mk(), "p0", { type: "draw" }, rng);
    s = commit(s, [], "2H");
    expect(s.lastTurn!.reshuffled).toBe(true);
    expect(s.pile.map((x) => x.id)).toEqual(ids("2H"));
    expect(s.deck.length).toBeGreaterThan(90);
    expect(full(s)).toBe(true);
  });
  it("drugi put ruka je mrtva: svi pišu, niko −40", () => {
    let s = applyRemiAction(mk({ maxReshuffles: 0 }), "p0", { type: "draw" }, rng);
    s = commit(s, [], "2H");
    expect(s.lastHand).toMatchObject({ kind: "dead", closerId: null });
    expect(s.lastHand!.rows.map((x) => x.points)).toEqual([100, 15]);
  });
});

describe("kraj meča (odluka 7, P-20, P-21)", () => {
  const close = (s: RemiGameState) => commit(s, [], "2H");
  it("poslije zadatog broja ruku; manji zbir pobjeđuje, jednako dijeli mjesto", () => {
    const s = setup({ players: 3, hands: ["2H", JUNK2, JUNK3], opened: ["p0"], rules: { matchEnd: { kind: "hands", hands: 1 } } });
    const r = close(s);
    expect(r.phase).toBe("match_finished");
    expect(r.placements.map((p) => p.place)).toEqual([1, 2, 2]);
  });
  const elim = { matchEnd: { kind: "eliminate" as const, over: 1001, maxHands: 30 } };
  it("ispada ko PREĐE granicu, ostali igraju dalje bez njega", () => {
    const s = setup({ players: 3, hands: ["2H", JUNK2, JUNK3], opened: ["p0"], rules: elim });
    s.seats[1]!.score = 901; // 1001 — nije prešao
    s.seats[2]!.score = 902; // 1002 — ispao
    const r = close(s);
    expect(r.seats.map((x) => x.out)).toEqual([false, false, true]);
    const next = startRemiHand(r, rng);
    expect(next.seats[2]!.hand).toEqual([]);
    expect(next.seats.reduce((a, x) => a + x.hand.length, 0)).toBe(29);
    expect(nextRemiPlayerId(next, "p1")).toBe("p0");
  });
  it("svi ostali ispadnu zajedno: redoslijed po zbiru", () => {
    const s = setup({ players: 3, hands: ["2H", JUNK2, JUNK3], opened: ["p0"], rules: elim });
    s.seats[1]!.score = 990;
    s.seats[2]!.score = 950;
    const r = close(s);
    expect(r.phase).toBe("match_finished");
    expect(r.placements.map((p) => p.playerId)).toEqual(["p0", "p2", "p1"]);
  });
  it("first_over: gotovo čim iko pređe, najmanji zbir pobjeđuje", () => {
    const end = { matchEnd: { kind: "first_over" as const, over: 301, maxHands: 30 } };
    const s = setup({ players: 3, hands: ["2H", JUNK2, JUNK3], opened: ["p0"], rules: end });
    s.seats[0]!.score = 250;
    s.seats[2]!.score = 202;
    const r = close(s);
    expect(r.phase).toBe("match_finished");
    expect(r.placements.map((p) => p.playerId)).toEqual(["p1", "p0", "p2"]);
  });
  it("maxHands je osigurač", () => {
    const end = { matchEnd: { kind: "eliminate" as const, over: 1001, maxHands: 1 } };
    expect(close(setup({ hands: ["2H", JUNK2], opened: ["p0"], rules: end })).phase).toBe("match_finished");
  });
  it("prekinut meč", () => {
    expect(finishRemiMatchEarly(setup({ hands: [JUNK, JUNK2] }))).toMatchObject({ phase: "abandoned", currentPlayerId: null });
  });
});

describe("rok (P-23)", () => {
  it("vuče iz špila, pa baca vučenu", () => {
    let s = setup({ hands: [JUNK, JUNK2], step: "draw", deck: "5C" });
    expect(getRemiAutoAction(s, "p0")).toEqual({ type: "draw" });
    s = applyRemiAction(s, "p0", { type: "draw" }, rng);
    expect(getRemiAutoAction(s, "p0")).toMatchObject({ ops: [], discard: ids("5C") });
  });
  it("vučen džoker: baca se prava karta, potez je legalan", () => {
    let s = setup({ hands: [JUNK, JUNK2], step: "draw", deck: "Jk" });
    s = applyRemiAction(s, "p0", { type: "draw" }, rng);
    const a = getRemiAutoAction(s, "p0")!;
    expect(a).toMatchObject({ discard: ids("9D") });
    expect(() => applyRemiAction(s, "p0", a, rng)).not.toThrow();
  });
});

describe("pogled — bez curenja", () => {
  it("tuđe karte, špil, tuđa vučena karta i gomila ispod vrha se ne vide", () => {
    let s = setup({ hands: ["KS 3D 8H", "AC 6S 10D"], step: "draw", pile: "5H 9C", deck: "JC" });
    s = applyRemiAction(s, "p0", { type: "draw" }, rng);
    const v = getRemiView(s, "p1");
    const text = JSON.stringify(v);
    for (const hidden of [...hand(s, "p0"), ...s.deck.map((x) => x.id), ...ids("5H")]) expect(text).not.toContain(`"${hidden}"`);
    expect(v.myDrawnCardId).toBeNull();
    expect(getRemiView(s, "p0").myDrawnCardId).toBe(c("JC").id);
    expect(v.pileTop!.id).toBe(c("9C").id);
  });
  it("opis poteza nosi samo javne karte", () => {
    const s = commit(setup({ hands: [`${OPEN} ${JUNK}`, JUNK2] }), [meld("QS QD QC"), meld("JH JD JS")], "2H");
    const text = JSON.stringify(getRemiView(s, "p1").lastTurn);
    for (const x of hand(s, "p0")) expect(text).not.toContain(`"${x}"`);
  });
  it("nacrt klijenta daje iste oznake kombinacija kao server", () => {
    const s = setup({ hands: [`2S 3S 4S ${JUNK}`, JUNK2], opened: ["p0"], melds: [["p1", "5C 6C 7C"]] });
    const d = applyRemiOps(remiViewContext(getRemiView(s, "p0")), false, [meld("2S 3S 4S")]);
    const server = commit(s, [meld("2S 3S 4S")], "2H");
    expect(d.ok && d.melds.map((m) => m.id)).toEqual(server.melds.map((m) => m.id));
  });
  it("kombinacija sa kartama drugog primjerka ostaje odvojena", () => {
    expect(new Set(cs("7H 7H'").map((x) => x.id)).size).toBe(2);
  });
});
