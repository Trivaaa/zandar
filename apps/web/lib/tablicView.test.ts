import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { Card, Rank, Suit, TablicHandResult, TablicTurnRecord } from "@zandar/shared-types";
import { TABLIC_PACE, createTablicRules } from "@zandar/game-core";

import { tablicEnabled } from "./tablicRelease";
import {
  sortTablicHand,
  tablicBeatPlan,
  tablicBeatStageAt,
  tablicHandTable,
  tablicSelectionGroups,
  tablicSides,
  tablicStrip,
  tablicSuggest,
  tablicToggle,
  tablicTurnCaption,
} from "./tablicView";

const SUIT: Record<string, Suit> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
const c = (s: string): Card => ({ id: `${SUIT[s.at(-1)!]}-${s.slice(0, -1)}`, suit: SUIT[s.at(-1)!]!, rank: s.slice(0, -1) as Rank });
const cs = (s: string) => s.split(" ").map(c);
const ids = (s: string) => cs(s).map((x) => x.id);
const rules = createTablicRules(2, { targetScore: 51 });

describe("Tablić — biranje nošenja (T2–T4)", () => {
  // Tabla T2: Dama (13) na stolu 8 5 10 3 9 7 → (8+5) i (10+3).
  const table = cs("8S 5H 10C 3D 9H 7S");
  const queen = c("QH");

  test("dodir na kartu ruke predloži najbolje nošenje", () => {
    assert.deepEqual(new Set(tablicSuggest(queen, table, rules)), new Set(ids("8S 5H 10C 3D")));
  });

  test("grupe izbora dobiju brojeve redom", () => {
    const groups = tablicSelectionGroups(queen, table, rules, ids("8S 5H 10C 3D"));
    assert.equal(groups?.length, 2);
  });

  test("dodir na izabranu kartu skida cijelu njenu grupu", () => {
    const r = tablicToggle(queen, table, rules, ids("8S 5H 10C 3D"), c("5H").id);
    assert.ok(r.ok);
    assert.deepEqual(new Set(r.selection), new Set(ids("10C 3D")));
  });

  test("dodir na kartu koja staje uz izbor dodaje njenu grupu", () => {
    const r = tablicToggle(queen, table, rules, ids("10C 3D"), c("8S").id);
    assert.ok(r.ok);
    assert.deepEqual(new Set(r.selection), new Set(ids("10C 3D 8S 5H")));
  });

  test("karta koja ne ulazi ni u jedno nošenje: razlog, izbor ostaje (T3)", () => {
    const r = tablicToggle(queen, table, rules, ids("8S 5H"), c("9H").id);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.reason, /9 ne ulazi u zbir 13/);
  });

  test("karta koja ne staje uz izbor prebaci na najbolje nošenje sa njom", () => {
    // Sedmica nosi 7, ili 4+3; izabrana 4+3, dodir na sedmicu stola → dodaje 7.
    const t = cs("4C 3S 7D 2H");
    const seven = c("7H");
    const r = tablicToggle(seven, t, rules, ids("4C 3S"), c("7D").id);
    assert.ok(r.ok);
    assert.deepEqual(new Set(r.selection), new Set(ids("4C 3S 7D")));
  });

  test("traka: nosi sa bodovima, grupama i tablom", () => {
    const nine = c("9C");
    const t = cs("4C 5D 6H 3S");
    const strip = tablicStrip(nine, t, rules, ids("4C 5D 6H 3S"), { lastCardOfHand: false });
    assert.equal(strip.kind, "capture");
    assert.match(strip.title, /TABLA/);
    assert.equal(strip.chips.length, 2);
    assert.equal(strip.action, "Nosi");
  });

  test("zadnja karta ruke čisti sto: bez table i sa napomenom (odluka 4)", () => {
    const strip = tablicStrip(c("9C"), cs("4C 5D"), rules, ids("4C 5D"), { lastCardOfHand: true });
    assert.doesNotMatch(strip.title, /TABLA/);
    assert.ok(strip.note);
  });

  test("karta bez nošenja: Spusti (T4)", () => {
    const strip = tablicStrip(c("2S"), cs("KS QS JC 10S"), rules, [], { lastCardOfHand: false });
    assert.equal(strip.kind, "put");
    assert.equal(strip.action, "Spusti");
  });

  test("nošenje nije obavezno: prazan izbor kad može nositi kaže da ide bez nošenja", () => {
    const strip = tablicStrip(queen, table, rules, [], { lastCardOfHand: false });
    assert.equal(strip.kind, "put");
    assert.match(strip.title, /bez nošenja/);
  });

  test("as je 1 ili 11 u zbiru grupe", () => {
    const strip = tablicStrip(c("AC"), cs("6H 5S"), rules, ids("6H 5S"), { lastCardOfHand: false });
    assert.match(strip.title, /\(11\)/);
  });

  test("ruka je poredana po vrijednosti, as na kraju", () => {
    const sorted = sortTablicHand(cs("AC KH 2S QD 10H"), rules).map((x) => x.rank);
    assert.deepEqual(sorted, ["2", "10", "Q", "K", "A"]);
  });
});

describe("Tablić — strane i obračun", () => {
  test("moja strana je prva, oznaka zadnjeg koji je nosio", () => {
    const side = (id: string, score: number) => ({
      id,
      playerIds: [id === "s0" ? "p0" : "p1"],
      capturedCount: 3,
      captured: [],
      tablas: 1,
      handPoints: 2,
      score,
      place: null,
    });
    const [mine, theirs] = tablicSides({ sides: [side("s0", 10), side("s1", 20)], mySideId: "s1", lastCapturerSideId: "s0" });
    assert.equal(mine.score, 20);
    assert.equal(theirs.last, true);
  });

  test("obračun ruke: 25 bodova + table, ukupno sa prethodnim", () => {
    const result: TablicHandResult = {
      handNo: 2,
      leftoverSideId: "s1",
      rows: [
        { sideId: "s0", cards: 28, honours: 10, bigTen: 2, smallTwo: 0, mostCards: 3, tablas: 2, points: 17, scoreBefore: 22, scoreAfter: 39 },
        { sideId: "s1", cards: 24, honours: 9, bigTen: 0, smallTwo: 1, mostCards: 0, tablas: 0, points: 10, scoreBefore: 26, scoreAfter: 36 },
      ],
    };
    const rows = tablicHandTable(result, "s0", rules);
    assert.equal(rows[0]!.mine, "+3");
    assert.equal(rows[0]!.theirs, "—");
    assert.equal(rows.at(-1)!.mine, "39");
    assert.equal(rows.at(-1)!.theirs, "36");
  });
});

describe("Tablić — priča poteza", () => {
  const turn = (over: Partial<TablicTurnRecord>): TablicTurnRecord => ({
    handNo: 1,
    turnNo: 3,
    playerId: "p1",
    card: c("QH"),
    groups: [{ cardIds: ids("8S 5H"), value: 13 }],
    captured: cs("8S 5H"),
    cleared: false,
    tabla: false,
    redealt: false,
    leftover: [],
    leftoverSideId: null,
    ...over,
  });

  test("sto prije poteza: današnji sto + nošene karte", () => {
    const plan = tablicBeatPlan({ lastTurn: turn({}), table: cs("9H"), pace: TABLIC_PACE, rules }, null)!;
    assert.deepEqual(new Set(plan.before.map((x) => x.id)), new Set(ids("9H 8S 5H")));
    assert.deepEqual(
      plan.steps.map((s) => s.kind),
      ["play", "capture", "collect"],
    );
  });

  test("prethodni sto čuva raspored kad je to isti sto", () => {
    const prev = cs("5H 9H 8S");
    const plan = tablicBeatPlan({ lastTurn: turn({}), table: cs("9H"), pace: TABLIC_PACE, rules }, prev)!;
    assert.deepEqual(plan.before.map((x) => x.id), prev.map((x) => x.id));
  });

  test("spuštanje: karta nije na stolu prije poteza", () => {
    const t = turn({ card: c("2S"), groups: [], captured: [] });
    const plan = tablicBeatPlan({ lastTurn: t, table: cs("9H 2S"), pace: TABLIC_PACE, rules }, null)!;
    assert.deepEqual(plan.before.map((x) => x.id), ids("9H"));
    assert.equal(tablicBeatStageAt(plan, 0), "play");
    assert.equal(tablicBeatStageAt(plan, plan.total), null);
  });

  test("tabla i ostatak na kraju ruke", () => {
    const t = turn({ tabla: true, cleared: true, leftover: [], leftoverSideId: null });
    const plan = tablicBeatPlan({ lastTurn: t, table: [], pace: TABLIC_PACE, rules }, null)!;
    assert.ok(plan.steps.some((s) => s.kind === "tabla"));
    const end = turn({ groups: [], captured: [], card: c("2S"), leftover: cs("9H 2S"), leftoverSideId: "s0" });
    const plan2 = tablicBeatPlan({ lastTurn: end, table: [], pace: TABLIC_PACE, rules }, null)!;
    assert.deepEqual(plan2.before.map((x) => x.id), ids("9H"));
    assert.equal(plan2.steps.at(-1)!.kind, "leftover");
  });
});

test("prekidač izdanja: produkcija tek uz zastavicu", () => {
  assert.equal(tablicEnabled({ appEnv: "production" }), false);
  assert.equal(tablicEnabled({ appEnv: "production", flag: "1" }), true);
  assert.equal(tablicEnabled({ appEnv: "staging" }), true);
  assert.equal(tablicEnabled({ appEnv: "staging", flag: "0" }), false);
});

describe("Tablić — natpis tuđeg nošenja (QA P2)", () => {
  const rec = (card: string, groups: Array<[string, number]>) => ({
    card: c(card),
    groups: groups.map(([g, value]) => ({ cardIds: ids(g), value })),
    captured: cs(groups.map(([g]) => g).join(" ")),
  });

  test("jedna grupa: slike slovom", () => {
    assert.equal(tablicTurnCaption(rec("KH", [["6H 3C 5D", 14]]), rules, "Branko"), "Branko: Kralj nosi 6 + 3 + 5");
    assert.equal(tablicTurnCaption(rec("KH", [["QS AC", 14]]), rules, "Branko"), "Branko: Kralj nosi D + A(1)");
  });

  test("dvije grupe i As kao 11", () => {
    assert.equal(tablicTurnCaption(rec("9H", [["4S 5H", 9], ["6C 3D", 9]]), rules, "Mira"), "Mira: 9 nosi 4 + 5 · 6 + 3");
    assert.equal(tablicTurnCaption(rec("AH", [["6S 5C", 11]]), rules, "Mira"), "Mira: As (11) nosi 6 + 5");
  });

  test("ista karta nosi istu: bez zbira i bez vrijednosti asa", () => {
    assert.equal(tablicTurnCaption(rec("AH", [["AS", 1]]), rules, "Ana"), "Ana: As nosi A");
    assert.equal(tablicTurnCaption(rec("KH", [["KS", 14], ["6H 3C 5D", 14]]), rules, "Ana"), "Ana: Kralj nosi K · 6 + 3 + 5");
    assert.equal(tablicTurnCaption(rec("AH", [["AS", 11], ["6S 5C", 11]]), rules, "Ana"), "Ana: As (11) nosi A · 6 + 5");
  });

  test("spuštanje nema natpis", () => {
    assert.equal(tablicTurnCaption(rec("7H", []), rules, "Mira"), null);
  });
});
