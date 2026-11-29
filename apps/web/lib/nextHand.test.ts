import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { nextHandText } from "./nextHand";

describe("nextHandText — brojčanik sljedeće ruke", () => {
  test("bez nextHandAt → null (stari tekst, jedan čovjek protiv botova)", () => {
    assert.equal(nextHandText(undefined, 0, "Dalje"), null);
    assert.equal(nextHandText(null, 12, "Dalje"), null);
  });

  test("sekunde se zaokružuju naviše", () => {
    const t = nextHandText(1, 29.2, "Dalje")!;
    assert.equal(t.status, "Sljedeća ruka za 30 s");
    assert.equal(t.button, "Sljedeća ruka · 30 s");
    assert.equal(nextHandText(1, 0.1, "Dalje")!.status, "Sljedeća ruka za 1 s");
  });

  test("istekao rok → „počinje…”, dugme bez broja", () => {
    const t = nextHandText(1, 0, "Sljedeća ruka →")!;
    assert.equal(t.status, "Sljedeća ruka počinje…");
    assert.equal(t.button, "Sljedeća ruka →");
  });
});
