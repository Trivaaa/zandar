import { describe, expect, it } from "vitest";
import { createTablicRules } from "./config";
import { tablicCaptureGroups, tablicCaptureOptions, tablicCardPoints, tablicClearValues } from "./capture";
import { c, cs, ids } from "./testkit";

const rules = createTablicRules(2);
const sorted = (xs: string[]) => [...xs].sort();
const options = (card: string, table: string) => tablicCaptureOptions(c(card), cs(table), rules);
const can = (card: string, sel: string) => tablicCaptureGroups(c(card), cs(sel), rules) !== null;

describe("vrijednosti i bodovi", () => {
  it("žandar 12, dama 13, kralj 14", () => {
    expect(can("JS", "7H 5D")).toBe(true);
    expect(can("QS", "8H 5D")).toBe(true);
    expect(can("KS", "QH AD")).toBe(true); // 13 + 1
    expect(can("QS", "9H 3D")).toBe(false); // 12 nosi žandar
  });

  it("bodovi karata: velika 2, mala 1, A/K/D/Ž/10 po 1, ostalo 0", () => {
    expect(tablicCardPoints(c("10D"), rules)).toBe(2);
    expect(tablicCardPoints(c("2C"), rules)).toBe(1);
    expect(cs("AS KH QD JC 10S").map((x) => tablicCardPoints(x, rules))).toEqual([1, 1, 1, 1, 1]);
    expect(cs("2H 7S 9D").map((x) => tablicCardPoints(x, rules))).toEqual([0, 0, 0]);
  });
});

describe("as je 1 ili 11 (odluka 7)", () => {
  it("odigrani as kao 11 nosi 6 + 5, kao 1 nosi as", () => {
    expect(can("AS", "6H 5D")).toBe(true);
    expect(can("AS", "AH")).toBe(true);
    expect(can("AS", "2H")).toBe(false);
  });

  it("as na stolu se bira po grupi: 9 nosi (A + 8) i (3 + 6) — Pagat", () => {
    const g = tablicCaptureGroups(c("9S"), cs("AH 8D 3C 6S"), rules);
    expect(g?.map((x) => sorted(x.cardIds))).toEqual([sorted(ids("AH 8D")), sorted(ids("3C 6S"))]);
  });

  it("jedan as je u jednoj grupi: kralj (14) ne nosi tri asa", () => {
    expect(can("QS", "AH AD AC")).toBe(true); // 11 + 1 + 1
    expect(can("KS", "AH AD AC")).toBe(false); // 3, 13, 23, 33 — nikad 14
    expect(can("JS", "AH AD")).toBe(true); // 11 + 1
  });

  it("odigrani as kao 11 nosi i as sa stola i 6 + 5 odjednom", () => {
    expect(can("AS", "AH 6D 5C")).toBe(true);
    expect(can("AS", "AH 6D 3C")).toBe(false); // ni 11 + 9, ni 1 + 6 + 3 = 10
    expect(can("AS", "AH 6D 4C")).toBe(true); // 1 + 6 + 4 = 11
  });
});

describe("više grupa jednim potezom", () => {
  it("9 nosi (4 + 5) i (6 + 3): cijeli sto", () => {
    expect(can("9S", "4H 5D 6C 3S")).toBe(true);
    const best = options("9S", "4H 5D 6C 3S")[0]!;
    expect(best.clears).toBe(true);
    expect(best.groups).toHaveLength(2);
  });

  it("karta stola ne ide u dvije grupe: 9 na 2, 3, 4, 7 nosi 2+3+4 ili 2+7, ne oboje", () => {
    expect(can("9S", "2H 3D 4C")).toBe(true);
    expect(can("9S", "2H 7D")).toBe(true);
    expect(can("9S", "2H 3D 4C 7S")).toBe(false);
    const sets = options("9S", "2H 3D 4C 7S").map((o) => sorted(o.cardIds));
    expect(sets).toContainEqual(sorted(ids("2H 3D 4C")));
    expect(sets).toContainEqual(sorted(ids("2H 7S")));
  });

  it("višak karata u izboru je neispravan", () => {
    expect(can("9S", "4H 5D 2C")).toBe(false);
  });

  it("najbolje nošenje ide prvo: više bodova pa više karata", () => {
    // 10 nosi 10D i (6 + 4) odjednom; 9 ostaje.
    const best = options("10S", "10D 6H 4C 9S")[0]!;
    expect(sorted(best.cardIds)).toEqual(sorted(ids("10D 6H 4C")));
    expect(best.points).toBe(3); // 10S 1 + 10D 2
  });

  it("karta koja ništa ne nosi nema opcija", () => {
    expect(options("2S", "5H 9D")).toEqual([]);
  });
});

describe("tablicClearValues (rizik table)", () => {
  it("vrijednosti koje čiste sto", () => {
    expect(tablicClearValues(cs("4H 5D"), rules)).toEqual([9]);
    expect(tablicClearValues(cs("7H"), rules)).toEqual([7]);
    expect(tablicClearValues(cs("AH"), rules)).toEqual([1, 11]);
    expect(tablicClearValues([], rules)).toEqual([]);
  });
});
