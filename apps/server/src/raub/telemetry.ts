import { createHash } from "node:crypto";
import type { AnalyticsEvents, RaubEndTelemetry, RaubEndTrigger, RaubHandTrigger, RaubMatchTelemetry } from "@zandar/shared-types";
import type { LobbyRoom } from "../rooms";
import type { Capture } from "../analytics";

type HandEvent = "raub_hand_started" | "raub_hand_ended";
export type RaubCapture = Capture<"raub_hand_started"> | Capture<"raub_hand_ended">;
type Moves = { manual: number; auto: number; steps: Record<string, number> };
/** JSON-only, server-only, persisted with the room. No card data. */
export type RaubTelemetry = {
  matchId: string;
  startedAt?: number;
  rulesVersion: string;
  paceVersion: string;
  startSent?: boolean;
  endSent?: boolean;
  handNo: number;
  handStartedAt?: number;
  endedHand: number;
  reviewSince?: number;
  reviewMs: number;
  interruptedMs: number;
  handInterruptedMs: number;
  observedAt: number;
  interrupted: boolean;
  complete: boolean;
  moves: Record<string, Moves>;
  lastPhase: string;
  lastStep: string;
  endTrigger?: RaubEndTrigger;
  continuation?: { playerId: string; actionId: string; handNo: number };
};

/** Stable UUID for SDK transport deduplication as well as the model's event_id. */
export function raubEventId(...parts: (string | number)[]): string {
  const h = createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32).split("");
  h[12] = "5"; h[16] = "8";
  const v = h.join("");
  return `${v.slice(0,8)}-${v.slice(8,12)}-${v.slice(12,16)}-${v.slice(16,20)}-${v.slice(20)}`;
}

export function initRaubTelemetry(room: LobbyRoom, now: number, fresh: boolean): RaubTelemetry {
  const s = room.raub!;
  if (room.raubTelemetry?.matchId === s.matchId) return room.raubTelemetry;
  const t: RaubTelemetry = {
    matchId: s.matchId, rulesVersion: fresh ? "raub-38" : "unknown", paceVersion: fresh ? "raub-last-card-v1" : "unknown",
    handNo: fresh ? 0 : s.dealNo, endedHand: fresh ? 0 : s.history.length,
    reviewMs: 0, interruptedMs: 0, handInterruptedMs: 0, observedAt: now,
    interrupted: !!s.interruption, complete: fresh, moves: {}, lastPhase: s.phase, lastStep: s.step ?? "unknown",
    ...(fresh ? { startedAt: now } : { startSent: true }),
  };
  room.raubTelemetry = t;
  return t;
}

export function raubMove(room: LobbyRoom, playerId: string, kind: "manual" | "auto", step: string): void {
  const t = room.raubTelemetry;
  if (!t || room.players.find(p => p.id === playerId)?.isBot) return;
  const m = t.moves[playerId] ??= { manual: 0, auto: 0, steps: {} };
  m[kind]++;
  if (kind === "auto") m.steps[step] = (m.steps[step] ?? 0) + 1;
}

/** Called synchronously before broadcasting each accepted state transition. */
export function observeRaub(room: LobbyRoom, now = Date.now(), trigger: RaubHandTrigger = "unknown"): RaubCapture[] {
  const s = room.raub;
  if (!s) return [];
  const t = initRaubTelemetry(room, now, false);
  if (t.endSent) return [];
  const dt = Math.max(0, now - t.observedAt);
  if (t.interrupted) { t.interruptedMs += dt; t.handInterruptedMs += dt; }
  if (t.reviewSince !== undefined && !t.interrupted) t.reviewMs += dt;
  t.observedAt = now;
  t.interrupted = !!s.interruption;
  if (s.phase !== "match_finished" && s.phase !== "abandoned") {
    t.lastPhase = s.phase; t.lastStep = s.step ?? "unknown";
  }
  const humans = room.players.filter(p => !p.isBot && p.guestId && s.seats.some(x => x.playerId === p.id));
  const base = (event: HandEvent, playerId: string, handNo: number) => ({
    game: "raub" as const, analytics_schema_version: 2 as const, source: "server" as const,
    event_id: raubEventId(event, s.matchId, handNo, playerId), match_id: s.matchId,
    room_id: room.id, hand_no: handNo, hand_id: `${s.matchId}:${handNo}`,
  });
  const out: RaubCapture[] = [];
  if (s.dealNo > t.handNo && s.phase === "playing") {
    const previous = t.handNo || null;
    const wait = t.reviewSince === undefined ? null : Math.max(0, now - t.reviewSince);
    t.handNo = s.dealNo; t.handStartedAt = now; t.handInterruptedMs = 0; t.moves = {};
    delete t.reviewSince;
    for (const p of humans) out.push({ distinctId: p.guestId!, event: "raub_hand_started", properties: {
      ...base("raub_hand_started", p.id, s.dealNo), ...(p.platform ? { platform: p.platform } : {}),
      previous_hand_no: previous, trigger, review_wait_ms: wait, start_score: s.rules.startScore,
      timing_complete: t.complete,
      ...(t.continuation?.playerId === p.id && t.continuation.handNo === s.dealNo - 1
        ? { action_id: t.continuation.actionId } : {}),
    }});
  }
  const hand = s.lastHand;
  if (hand && hand.dealNo > t.endedHand) {
    t.endedHand = hand.dealNo;
    for (const p of humans) {
      const row = hand.rows.find(r => r.playerId === p.id);
      const score = s.seats.find(x => x.playerId === p.id)!.score;
      const m = t.moves[p.id] ?? { manual: 0, auto: 0, steps: {} };
      out.push({ distinctId: p.guestId!, event: "raub_hand_ended", properties: {
        ...base("raub_hand_ended", p.id, hand.dealNo), ...(p.platform ? { platform: p.platform } : {}),
        hand_outcome: hand.void ? "refa" : "played", scenario: hand.scenario,
        multiplier: hand.multiplier, pending_refas: hand.pendingRefasAfter,
        tricks_taken: row?.tricks ?? null, required_tricks: hand.requiredTricks,
        was_declarer: hand.declarerId === p.id, participated: hand.void ? null : !(row?.dropped ?? true),
        score_before: row?.scoreBefore ?? score, score_after: row?.scoreAfter ?? score, score_delta: row?.delta ?? 0,
        hand_duration_ms: t.complete && t.handStartedAt !== undefined ? Math.max(0, now - t.handStartedAt) : null,
        interrupted_ms: t.complete ? t.handInterruptedMs : null,
        manual_moves: m.manual, auto_moves: m.auto, auto_moves_by_step: { ...m.steps },
        timing_complete: t.complete, match_finished: s.phase === "match_finished",
      }});
    }
    if (s.phase === "hand_complete") t.reviewSince = now;
  }
  return out;
}

export function raubMatchProperties(room: LobbyRoom, playerId: string, event: "match_started" | "match_ended"): RaubMatchTelemetry {
  const s = room.raub!;
  const t = initRaubTelemetry(room, Date.now(), false);
  const p = room.players.find(p => p.id === playerId);
  return {
    analytics_schema_version: 2, source: "server", event_id: raubEventId(event, s.matchId, playerId),
    room_id: room.id, start_score: s.rules.startScore, start_score_source: p?.startScoreSource ?? "unknown",
    rules_version: t.rulesVersion, pace_version: t.paceVersion,
    continuation_policy: room.players.filter(p => !p.isBot).length >= 2 ? "auto_multihuman" : "manual_solo",
    ...(p?.playRequestId && !s.matchId.includes("-rematch-") ? { play_request_id: p.playRequestId } : {}),
  };
}

export function raubEndProperties(room: LobbyRoom, trigger: RaubEndTrigger): RaubEndTelemetry {
  const s = room.raub!;
  const t = initRaubTelemetry(room, Date.now(), false);
  return {
    end_trigger: trigger, last_phase: t.lastPhase, last_step: t.lastStep, last_hand_no: s.dealNo,
    completed_hands: s.history.filter(h => !h.void).length, void_hands: s.history.filter(h => h.void).length,
    ...(t.complete ? { hand_review_wait_ms: t.reviewMs, interrupted_ms: t.interruptedMs } : {}),
    timing_complete: t.complete,
  };
}

export function enrichRaubCaptures<E extends "match_started" | "match_ended">(
  room: LobbyRoom, captures: Capture<E>[], trigger: RaubEndTrigger = "unknown",
): Capture<E>[] {
  return captures.map(c => {
    const p = room.players.find(p => p.guestId === c.distinctId && !p.isBot)!;
    const props = { ...c.properties, ...raubMatchProperties(room, p.id, c.event),
      ...(c.event === "match_ended" ? raubEndProperties(room, p.left ? "explicit_leave" : trigger) : {}) };
    return { ...c, properties: props as AnalyticsEvents[E] };
  });
}
