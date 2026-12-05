import { describe, expect, it } from "vitest";
import type { RemiCard, RemiMeldShape } from "@zandar/shared-types";
import { createRemiDeck, handPenalty } from "./cards";
import { createRemiRules } from "./config";
import { classifyMeld, layoffMeld, meldValue, swapMeldJoker } from "./melds";
import { c, cs } from "./testkit";

const R = createRemiRules(4);
const meld = (s: string, rules = R) => classifyMeld(cs(s), rules);
const pos = (m: RemiMeldShape | null) => m?.slots.map((s) => s.pos);
const must = (s: string, rules = R) => {
  const m = meld(s, rules);
  if (!m) throw new Error(`nije kombinacija: ${s}`);
  return m;
};

describe("špil", () => {
  it("108 karata, svaki id jedinstven, svaka karta dvaput (odluka 4)", () => {
    const deck = createRemiDeck(R);
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((x) => x.id)).size).toBe(108);
    expect(deck.filter((x) => x.joker)).toHaveLength(4);
    expect(deck.filter((x) => !x.joker && x.suit === "hearts" && x.rank === "7")).toHaveLength(2);
  });
  it("broj džokera je parametar", () => {
    expect(createRemiDeck({ jokers: 2 })).toHaveLength(106);
  });
});

describe("kente i grupe (P-4, P-5, P-6)", () => {
  it.each(["5H 6H 7H", "7H 5H 6H", "AS 2S 3S", "QS KS AS", "2C 3C 4C 5C 6C 7C"])("kenta %s", (s) => {
    expect(meld(s)?.kind).toBe("run");
  });
  it.each(["7H 7S 7D", "7H 7S 7D 7C", "AH AS AD"])("grupa %s", (s) => {
    expect(meld(s)?.kind).toBe("set");
  });
  it.each([
    ["dvije karte", "5H 6H"],
    ["preko kralja", "KS AS 2S"],
    ["razne boje", "5H 6S 7H"],
    ["rupa", "5H 6H 8H"],
    ["ista karta u grupi", "7H 7H' 7S"],
    ["ista karta u kenti", "5H 6H 6H' 7H"],
    ["pet u grupi", "7H 7S 7D 7C 7H'"],
  ])("nije: %s", (_, s) => expect(meld(s)).toBeNull());
  it("kenta od 13 da, od 14 ne (P-4)", () => {
    expect(meld("AS 2S 3S 4S 5S 6S 7S 8S 9S 10S JS QS KS")?.slots).toHaveLength(13);
    expect(meld("AS 2S 3S 4S 5S 6S 7S 8S 9S 10S JS QS KS AS'")).toBeNull();
  });
  it("aceHigh: false gasi Q-K-A", () => {
    expect(meld("QS KS AS", createRemiRules(4, { aceHigh: false }))).toBeNull();
  });
});

describe("džoker (P-7, odluka 12)", () => {
  it("popunjava rupu", () => expect(pos(meld("7H Jk 9H"))).toEqual([7, 8, 9]));
  it("bez rupe ide na donji kraj", () => {
    const m = must("7H 8H Jk");
    expect(pos(m)).toEqual([6, 7, 8]);
    expect(m.slots[0]!.card.joker).toBe(true);
  });
  it("kad kenta počinje asom ide na gornji", () => expect(pos(meld("AH 2H Jk"))).toEqual([1, 2, 3]));
  it("Q-K + džoker = J", () => expect(pos(meld("QH KH Jk"))).toEqual([11, 12, 13]));
  it("as gore + džoker", () => {
    expect(pos(meld("KH AH Jk"))).toEqual([12, 13, 14]);
    expect(pos(meld("QH AH Jk"))).toEqual([12, 13, 14]);
  });
  it("jokerEnd: high", () => {
    expect(pos(meld("7H 8H Jk", createRemiRules(4, { jokerEnd: "high" })))).toEqual([7, 8, 9]);
  });
  it("najviše jedan; parametar dozvoljava više", () => {
    expect(meld("7H 8H Jk Jk2")).toBeNull();
    const two = createRemiRules(4, { maxJokersPerMeld: 2 });
    expect(pos(meld("7H 8H Jk Jk2", two))).toEqual([5, 6, 7, 8]);
  });
  it("bar dvije prave karte", () => {
    expect(meld("7H Jk Jk2", createRemiRules(4, { maxJokersPerMeld: 2 }))).toBeNull();
  });
});

describe("vrijednost (P-9, odluka 2)", () => {
  it.each([
    ["AS 2S 3S", 6],
    ["QS KS AS", 30],
    ["AH AS AD", 30],
    ["3C Jk 5C", 12],
    ["7H 8H Jk", 21],
    ["9H 9S Jk", 27],
    ["10H JH QH", 30],
  ])("%s = %i", (s, v) => expect(meldValue(must(s))).toBe(v));
  it("kazna u ruci: džoker 20, as 10, slike 10; parametri", () => {
    const hand = cs("Jk AS KH 7D");
    expect(handPenalty(hand, R)).toBe(47);
    expect(handPenalty(hand, createRemiRules(4, { jokerPenalty: 25, acePenalty: 15 }))).toBe(57);
  });
});

describe("doložavanje", () => {
  it("na oba kraja kente, džoker na stolu se ne pomjera", () => {
    const m = must("7H 8H Jk"); // 6-7-8
    expect(pos(layoffMeld(m, c("9H"), R))).toEqual([6, 7, 8, 9]);
    expect(pos(layoffMeld(m, c("5H"), R))).toEqual([5, 6, 7, 8]);
    expect(layoffMeld(m, c("6H"), R)).toBeNull();
    expect(layoffMeld(m, c("9S"), R)).toBeNull();
  });
  it("as ide na A-2-3 i na Q-K-A, ništa iza njega", () => {
    expect(pos(layoffMeld(must("2S 3S 4S"), c("AS"), R))).toEqual([1, 2, 3, 4]);
    const high = layoffMeld(must("JS QS KS"), c("AS"), R)!;
    expect(pos(high)).toEqual([11, 12, 13, 14]);
    expect(layoffMeld(high, c("2S"), R)).toBeNull();
    expect(layoffMeld(must("AS 2S 3S"), c("KS"), R)).toBeNull();
  });
  it("grupa: četvrta boja da, ista boja i peta karta ne", () => {
    const m = must("7H 7S 7D");
    expect(layoffMeld(m, c("7H'"), R)).toBeNull();
    const four = layoffMeld(m, c("7C"), R)!;
    expect(four.slots).toHaveLength(4);
    expect(layoffMeld(four, c("Jk"), R)).toBeNull();
  });
  it("drugi džoker na istu kombinaciju ne", () => {
    expect(layoffMeld(must("7H 8H Jk"), c("Jk2"), R)).toBeNull();
    expect(pos(layoffMeld(must("7H 8H 9H"), c("Jk"), R))).toEqual([6, 7, 8, 9]);
  });
});

describe("zamjena džokera (odluke 5 i 12)", () => {
  it("u kenti samo tačna karta", () => {
    const m = must("5D Jk 7D");
    const r = swapMeldJoker(m, c("6D"))!;
    expect(r.joker.joker).toBe(true);
    expect(r.shape.slots.every((s) => !s.card.joker)).toBe(true);
    expect(swapMeldJoker(m, c("6H"))).toBeNull();
    expect(swapMeldJoker(m, c("8D"))).toBeNull();
  });
  it("u grupi tek četvrta prava karta oslobađa džokera", () => {
    const m = must("JS JC Jk");
    expect(swapMeldJoker(m, c("JD"))).toBeNull();
    expect(swapMeldJoker(m, c("JH"))).toBeNull();
    const three = layoffMeld(m, c("JD"), R)!;
    expect(three.slots).toHaveLength(4);
    expect(three.slots.some((s) => s.card.joker)).toBe(true);
    expect(swapMeldJoker(three, c("JS'"))).toBeNull();
    expect(swapMeldJoker(three, c("QH"))).toBeNull();
    const four = swapMeldJoker(three, c("JH"))!;
    expect(four.joker.joker).toBe(true);
    expect(four.shape.slots).toHaveLength(4);
    expect(four.shape.slots.every((s) => !s.card.joker)).toBe(true);
  });
  it("bez džokera i džokerom ne", () => {
    expect(swapMeldJoker(must("5D 6D 7D"), c("6D'"))).toBeNull();
    expect(swapMeldJoker(must("5D Jk 7D"), c("Jk2"))).toBeNull();
  });
  it("sve tri karte mogu biti i id drugog primjerka", () => {
    const ids: RemiCard[] = cs("6D 6D'");
    expect(ids[0]!.id).not.toBe(ids[1]!.id);
  });
});
