import assert from "node:assert/strict";
import { test } from "node:test";
import { applyRaubAction, getRaubAutoAction, createRaubMatch, createRaubRules, createRulesConfig } from "@zandar/game-core";
import type { LobbyRoom } from "../rooms";
import { initRaubTelemetry, observeRaub, raubEventId, raubMatchProperties, raubEndProperties } from "./telemetry";

function room(): LobbyRoom {
  return { id: "r", status: "playing", hostPlayerId: "h", players: [
    { id: "h", displayName: "Private name", seatIndex: 0, isHost: true, connectionStatus: "connected", consecutiveAutoPlays: 0, guestId: "guest-h", startScoreSource: "saved_preference", playRequestId: "request-1234" },
    { id: "b", displayName: "Bot", seatIndex: 1, isHost: false, connectionStatus: "connected", consecutiveAutoPlays: 0, isBot: true }],
    game: "raub", gameState: null, rulesConfig: createRulesConfig(2), sessionTokens: new Map(), joinRequests: new Map(), createdAt: 0,
    raub: createRaubMatch({ roomId: "r", matchId: "match-1234", playerIds: ["h", "b"], rules: createRaubRules(2, { startScore: 11 }), rng: Math.random }) };
}
test("stable unique event IDs; persisted guards survive JSON round trip", () => {
  const r = room(); initRaubTelemetry(r, 100, true);
  const first = observeRaub(r, 100, "match_start");
  assert.equal(first.length, 1);
  r.raubTelemetry = JSON.parse(JSON.stringify(r.raubTelemetry));
  assert.deepEqual(observeRaub(r, 200), []);
  assert.equal(raubEventId("end", "m", "h"), raubEventId("end", "m", "h"));
  assert.notEqual(raubEventId("end", "m", "h"), raubEventId("end", "m", "g"));
  assert.match(first[0]!.properties.event_id, /^[a-f0-9-]{36}$/);
});
test("actual score and source; legacy snapshots remain unknown without fabricated durations", () => {
  const r = room();
  const props = raubMatchProperties(r, "h", "match_started");
  assert.equal(props.start_score, 11);
  assert.equal(props.start_score_source, "saved_preference");
  assert.equal(props.rules_version, "unknown");
  const end = raubEndProperties(r, "sweeper");
  assert.equal(end.timing_complete, false);
  assert.equal(end.hand_review_wait_ms, undefined);
  assert.deepEqual(observeRaub(r), []);
});
test("review and interruption duration do not overlap; terminal guard stops observer", () => {
  const r = room(); const t = initRaubTelemetry(r, 100, true);
  observeRaub(r, 100);
  t.reviewSince = 100;
  observeRaub(r, 300);
  t.interrupted = true;
  observeRaub(r, 500);
  assert.equal(t.reviewMs, 200);
  assert.equal(t.interruptedMs, 200);
  t.endSent = true;
  assert.deepEqual(observeRaub(r, 1000), []);
  assert.equal(t.observedAt, 500);
});


test("last hand is emitted once even when match finishes; moves preserved", () => {
  const r = room(); initRaubTelemetry(r, 0, true); observeRaub(r, 0);
  for (let i = 0; i < 200 && r.raub!.phase === "playing"; i++) {
    const s = r.raub!, id = s.currentPlayerId!;
    const action = getRaubAutoAction(s, id);
    assert.ok(action);
    r.raub = applyRaubAction(s, id, action);
  }
  assert.ok(r.raub!.lastHand);
  r.raub = { ...r.raub!, phase: "match_finished" };
  const events = observeRaub(r, 1000);
  assert.equal(events.length, 1);
  const e = events[0]!;
  assert.equal(e.event, "raub_hand_ended");
  if (e.event !== "raub_hand_ended") throw new Error("missing hand end");
  assert.equal(e.properties.match_finished, true);
  assert.equal(e.properties.hand_duration_ms, 1000);
  assert.equal(r.raubTelemetry!.reviewSince, undefined);
  assert.deepEqual(observeRaub(r, 1100), []);
});
