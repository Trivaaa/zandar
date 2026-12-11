import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { SAVE_STRIP_SNOOZE_MS, shouldShowSaveStrip } from "./saveStrip";

describe("shouldShowSaveStrip (R7)", () => {
  const now = 1_800_000_000_000;
  it("gost sa bar jednim prijateljem", () => {
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 1, snoozedAt: null }, now), true);
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 0, snoozedAt: null }, now), false);
    assert.equal(shouldShowSaveStrip({ guest: false, friends: 3, snoozedAt: null }, now), false);
  });
  it("tab Prijatelji: i gost bez prijatelja, nalog nikad", () => {
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 0, snoozedAt: null, allowEmpty: true }, now), true);
    assert.equal(shouldShowSaveStrip({ guest: false, friends: 0, snoozedAt: null, allowEmpty: true }, now), false);
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 0, snoozedAt: now - 1000, allowEmpty: true }, now), false);
  });
  it(`„Ne sada" skriva 14 dana`, () => {
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 2, snoozedAt: now - 1000 }, now), false);
    assert.equal(shouldShowSaveStrip({ guest: true, friends: 2, snoozedAt: now - SAVE_STRIP_SNOOZE_MS }, now), true);
  });
});
