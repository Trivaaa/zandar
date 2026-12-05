import assert from "node:assert/strict";
import { test } from "node:test";
import { RaubTelemetryObserver, type RaubTelemetrySnapshot } from "./raubTelemetry";

const snapshot: RaubTelemetrySnapshot = { matchId: "m", roomId: "r", handNo: 1, stateVersion: 3,
  phase: "hand_complete", step: "done", review: true, details: false, host: true,
  countdown: false, offline: false, foreground: true };
function setup() {
  const events: { event: string; props: Record<string, unknown> }[] = [];
  let now = 0, seq = 0;
  const observer = new RaubTelemetryObserver((event, props) => events.push({ event, props }), () => now, () => `event-id-${++seq}`);
  return { observer, events, at: (n: number) => { now = n; } };
}
test("review measures only visible segments; moves do not spam presence", () => {
  const { observer: o, events, at } = setup();
  o.update({ ...snapshot, review: false }); // animation still playing
  assert.equal(events.filter(e => e.event === "raub_hand_review").length, 0);
  o.update(snapshot); at(500); o.update({ ...snapshot, stateVersion: 4 });
  o.update({ ...snapshot, details: true });
  at(2000); o.update(snapshot); at(2200); o.update({ ...snapshot, foreground: false });
  assert.deepEqual(events.filter(e => e.props.action === "hidden").map(e => e.props.visible_ms), [500, 200]);
  assert.equal(events.filter(e => e.event === "raub_presence_changed").length, 2);
  o.close("navigation");
  assert.equal(events.filter(e => e.props.action === "hidden").length, 2);
});
test("state before ACK is correlated once, only to matching server echo", () => {
  const { observer: o, events, at } = setup(); o.update(snapshot);
  const req = o.request()!; at(90);
  o.update({ ...snapshot, handNo: 2, review: false, continuationActionId: "another-action" });
  assert.equal(events.filter(e => e.props.stage === "state_received").length, 0);
  o.update({ ...snapshot, handNo: 2, review: false, continuationActionId: req.actionId });
  at(100); o.result(req.actionId, "accepted"); o.result(req.actionId, "accepted");
  const results = events.filter(e => e.event === "raub_continue_result");
  assert.deepEqual(results.map(e => [e.props.stage, e.props.elapsed_ms]), [["state_received", 90], ["ack", 100]]);
});
test("timeout does not erase later state; rejected errors exclude user text", () => {
  const { observer: o, events } = setup(); o.update(snapshot);
  const req = o.request()!; o.result(req.actionId, "timeout", new Error("ACK_TIMEOUT"));
  o.update({ ...snapshot, handNo: 2, continuationActionId: req.actionId });
  const second = o.request()!; o.result(second.actionId, "rejected", new Error("private@email.example"));
  assert.equal(events.filter(e => e.props.stage === "state_received").length, 1);
  assert.equal(events.at(-1)!.props.error_code, "UNKNOWN");
  assert.ok(!JSON.stringify(events).includes("private@email"));
});
test("sink failure never throws or blocks continuation", () => {
  const o = new RaubTelemetryObserver(() => { throw new Error("sink failed"); });
  assert.doesNotThrow(() => { o.update(snapshot); const req = o.request()!; o.result(req.actionId, "accepted"); o.close("navigation"); });
});
