import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  DISPLAY_NAME_MAX_LENGTH,
  parseBelaQuickTarget,
  parseDisplayName,
  parseRaubQuickStartScore,
  parseRoomTargetScore,
} from "./input";

describe("parseDisplayName", () => {
  test("obično ime prolazi, razmaci sa ivica se skidaju", () => {
    assert.equal(parseDisplayName("  Marko "), "Marko");
    assert.equal(parseDisplayName("Đorđe Ž."), "Đorđe Ž.");
  });

  test("ne-string i prazno → null (400, ne 500)", () => {
    for (const value of [undefined, null, 123, {}, [], true, "", "   "]) {
      assert.equal(parseDisplayName(value), null, `vrijednost: ${JSON.stringify(value)}`);
    }
  });

  test("predugo ime se skraćuje, ne odbija", () => {
    const name = parseDisplayName("a".repeat(200));
    assert.equal(name, "a".repeat(DISPLAY_NAME_MAX_LENGTH));
  });

  test("skraćivanje ne siječe emoji i ne ostavlja razmak na kraju", () => {
    const emoji = "🃏".repeat(DISPLAY_NAME_MAX_LENGTH + 5);
    assert.equal(Array.from(parseDisplayName(emoji) ?? "").length, DISPLAY_NAME_MAX_LENGTH);
    const spaced = `${"a".repeat(DISPLAY_NAME_MAX_LENGTH - 1)} bbb`;
    assert.equal(parseDisplayName(spaced), "a".repeat(DISPLAY_NAME_MAX_LENGTH - 1));
  });
});

describe("parseRoomTargetScore", () => {
  test("11 i 21 prolaze, izostavljen cilj → 21 (stari klijenti)", () => {
    assert.equal(parseRoomTargetScore(11, "zandar"), 11);
    assert.equal(parseRoomTargetScore(21, "zandar"), 21);
    assert.equal(parseRoomTargetScore(undefined, "zandar"), 21);
    assert.equal(parseRoomTargetScore(null, "zandar"), 21);
  });

  test("cilj van ponude se odbija", () => {
    for (const value of [0, 1, 9999, "21", NaN, {}]) {
      assert.equal(parseRoomTargetScore(value, "zandar"), null);
    }
  });

  test("poker uvijek 21, šta god stiglo", () => {
    assert.equal(parseRoomTargetScore(9999, "poker"), 21);
    assert.equal(parseRoomTargetScore(undefined, "poker"), 21);
  });

  test("raub: 11 ili 21 (odluka 34), sve ostalo 21 — nikad 400 (stari klijenti)", () => {
    assert.equal(parseRoomTargetScore(11, "raub"), 11);
    assert.equal(parseRoomTargetScore(21, "raub"), 21);
    for (const value of [undefined, null, 9999, "11", 0, {}]) {
      assert.equal(parseRoomTargetScore(value, "raub"), 21);
    }
  });

  test("tablić: 101 ili 51 (odluka 12), izostavljen → 101, ostalo 400", () => {
    assert.equal(parseRoomTargetScore(101, "tablic"), 101);
    assert.equal(parseRoomTargetScore(51, "tablic"), 51);
    assert.equal(parseRoomTargetScore(undefined, "tablic"), 101);
    for (const value of [21, 11, "101", 0, {}]) {
      assert.equal(parseRoomTargetScore(value, "tablic"), null);
    }
  });
});

describe("parseBelaQuickTarget", () => {
  test("izbor iz Profila: 501 ili 1001", () => {
    assert.equal(parseBelaQuickTarget(501), 501);
    assert.equal(parseBelaQuickTarget(1001), 1001);
  });

  test("bez polja ili van ponude → 501 (stari klijenti)", () => {
    for (const value of [undefined, null, 701, 21, "1001", 0, {}]) {
      assert.equal(parseBelaQuickTarget(value), 501);
    }
  });
});

describe("parseRaubQuickStartScore", () => {
  test("izbor iz podešavanja: 11 ili 21", () => {
    assert.equal(parseRaubQuickStartScore(11), 11);
    assert.equal(parseRaubQuickStartScore(21), 21);
  });

  test("bez polja ili van ponude → 21 (stari klijenti, odluka 35)", () => {
    for (const value of [undefined, null, 9999, "11", 0, {}]) {
      assert.equal(parseRaubQuickStartScore(value), 21);
    }
  });
});
