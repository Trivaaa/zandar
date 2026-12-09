import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { DEFAULT_QUICK_PLAY_PREFS, defaultQuickPlayPrefs, parseQuickPlayPrefs, quickPlayPrefsKey } from "./quickPlayPrefs";
import { tableThemeKey } from "./tableTheme";

describe("parseQuickPlayPrefs", () => {
  test("bez zapisa → 4 / 21, kako je brza igra radila prije izbora", () => {
    assert.deepEqual(parseQuickPlayPrefs(null), { playerCount: 4, targetScore: 21 });
    assert.deepEqual(parseQuickPlayPrefs(""), DEFAULT_QUICK_PLAY_PREFS);
  });

  test("validan zapis se vraća", () => {
    assert.deepEqual(parseQuickPlayPrefs('{"playerCount":2,"targetScore":11}'), {
      playerCount: 2,
      targetScore: 11,
    });
  });

  test("pokvaren JSON i ne-objekat → podrazumijevano", () => {
    assert.deepEqual(parseQuickPlayPrefs("{"), DEFAULT_QUICK_PLAY_PREFS);
    assert.deepEqual(parseQuickPlayPrefs("null"), DEFAULT_QUICK_PLAY_PREFS);
    assert.deepEqual(parseQuickPlayPrefs("7"), DEFAULT_QUICK_PLAY_PREFS);
  });

  test("sto za 3 se u brzoj igri ne nudi", () => {
    assert.equal(parseQuickPlayPrefs('{"playerCount":3,"targetScore":11}').playerCount, 4);
  });

  test("nevalidno polje ne odnosi ono drugo", () => {
    assert.deepEqual(parseQuickPlayPrefs('{"playerCount":2,"targetScore":15}'), {
      playerCount: 2,
      targetScore: 21,
    });
    assert.deepEqual(parseQuickPlayPrefs('{"playerCount":"2","targetScore":11}'), {
      playerCount: 4,
      targetScore: 11,
    });
  });
});

describe("ključevi po igri (SPEC_POCETNA §4)", () => {
  test("Žandar zadržava zatečene ključe — niko ne gubi izbor", () => {
    assert.equal(quickPlayPrefsKey(), "zandar:quickplay");
    assert.equal(quickPlayPrefsKey("zandar"), "zandar:quickplay");
    assert.equal(tableThemeKey("zandar"), "zandar:table");
  });

  test("druga igra ima svoj ključ", () => {
    assert.equal(quickPlayPrefsKey("poker"), "kartaonica:quickplay:poker");
    assert.equal(tableThemeKey("poker"), "kartaonica:table:poker");
  });
});

describe("Tablić — 1 na 1 dok igrač ne izabere 2 na 2 (odluka 14)", () => {
  test("bez zapisa i sa pokvarenim zapisom: 2 igrača", () => {
    const fallback = defaultQuickPlayPrefs("tablic");
    assert.equal(fallback.playerCount, 2);
    assert.equal(parseQuickPlayPrefs(null, fallback).playerCount, 2);
    assert.equal(parseQuickPlayPrefs("{", fallback).playerCount, 2);
    assert.equal(parseQuickPlayPrefs('{"playerCount":3}', fallback).playerCount, 2);
  });
  test("zapamćen izbor 2 na 2 važi; ostale igre zadržavaju 4", () => {
    assert.equal(parseQuickPlayPrefs('{"playerCount":4,"targetScore":21}', defaultQuickPlayPrefs("tablic")).playerCount, 4);
    assert.deepEqual(defaultQuickPlayPrefs("zandar"), DEFAULT_QUICK_PLAY_PREFS);
    assert.equal(quickPlayPrefsKey("tablic"), "kartaonica:quickplay:tablic");
  });
});
