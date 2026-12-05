import test from "node:test";
import assert from "node:assert/strict";
import { AdActionGate } from "./adsGate";
test("a second full-screen flow cannot enter, and navigation waits for dismissal", async () => {
  const gate = new AdActionGate(); assert.equal(gate.acquire(), true); assert.equal(gate.acquire(), false);
  let navigated = 0; const continuation = gate.idle().then(() => { navigated++; });
  await Promise.resolve(); assert.equal(navigated, 0);
  gate.release(); await continuation; assert.equal(navigated, 1);
  gate.release(); await Promise.resolve(); assert.equal(navigated, 1);
  assert.equal(gate.acquire(), true);
});
test("idle flow continues immediately; a failed ad can release the next action", async () => {
  const gate = new AdActionGate(); await gate.idle();
  try { gate.acquire(); throw new Error("no_fill"); } catch { gate.release(); }
  await gate.idle(); assert.equal(gate.busy, false);
});
