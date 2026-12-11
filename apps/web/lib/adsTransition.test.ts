import test from "node:test";
import assert from "node:assert/strict";
import { AD_TRANSITION_MS, transitionRemaining } from "./adsTransition";

test("prelaz stoji puno vrijeme kad je oglas odmah spreman", () => {
  assert.equal(transitionRemaining(1000, 1000), AD_TRANSITION_MS);
  assert.equal(transitionRemaining(1000, 1300), AD_TRANSITION_MS - 300);
});
test("poslije isteka nema dodatnog čekanja", () => {
  assert.equal(transitionRemaining(1000, 1000 + AD_TRANSITION_MS), 0);
  assert.equal(transitionRemaining(1000, 5000), 0);
});
test("sat koji ide unazad ne produžava prelaz preko minimuma", () => {
  assert.equal(transitionRemaining(1000, 500), AD_TRANSITION_MS);
});
