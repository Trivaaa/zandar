import type { RaubAnalyticsEvents, RaubContinueRequest } from "@zandar/shared-types";

type Event = Exclude<keyof RaubAnalyticsEvents, "raub_hand_started" | "raub_hand_ended">;
export type RaubTelemetrySink = <E extends Event>(event: E, props: RaubAnalyticsEvents[E]) => void;
export type RaubTelemetrySnapshot = {
  matchId: string; roomId: string; handNo: number; stateVersion: number;
  phase: string; step: string; review: boolean; details: boolean; host: boolean;
  countdown: boolean; offline: boolean; foreground: boolean;
  continuationActionId?: string | undefined;
};

export function newTelemetryId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Stateful observer, independent of React; timers/transport cannot change the game. */
export class RaubTelemetryObserver {
  private snap?: RaubTelemetrySnapshot;
  private presence = "";
  private segment?: { id: string; view: string; start: number; snap: RaubTelemetrySnapshot };
  private pending = new Map<string, { snap: RaubTelemetrySnapshot; start: number; ack: boolean; state: boolean }>();
  constructor(private sink: RaubTelemetrySink, private clock = () => performance.now(), private id = newTelemetryId) {}

  private base(s: RaubTelemetrySnapshot, eventId = this.id()) {
    return { game: "raub" as const, analytics_schema_version: 2 as const, source: "client" as const,
      event_id: eventId, match_id: s.matchId, room_id: s.roomId, hand_no: s.handNo, hand_id: `${s.matchId}:${s.handNo}` };
  }
  private emit<E extends Event>(event: E, props: RaubAnalyticsEvents[E]) {
    try { this.sink(event, props); } catch { /* telemetry must never affect the table */ }
  }
  update(s: RaubTelemetrySnapshot): void {
    const old = this.snap;
    const visible = s.review && !s.details && !s.offline && s.foreground;
    if (this.segment && (!visible || this.segment.snap.matchId !== s.matchId || this.segment.snap.handNo !== s.handNo)) {
      this.close(!s.foreground ? "background" : s.offline ? "disconnect" : s.details ? "details" : s.handNo !== old?.handNo ? "continue" : "other");
    }
    this.snap = s;
    const presence = `${s.matchId}:${s.foreground}:${s.offline}`;
    if (presence !== this.presence) {
      this.presence = presence;
      this.emit("raub_presence_changed", { ...this.base(s), visibility: s.foreground ? "foreground" : "background",
        connection: s.offline ? "disconnected" : "connected", phase: s.phase, step: s.step, last_state_version: s.stateVersion });
    }
    if (visible && !this.segment) {
      const id = this.id();
      this.segment = { id, view: id, start: this.clock(), snap: s };
      this.emit("raub_hand_review", { ...this.base(s), action: "shown", view_id: id, segment_id: id,
        state_version: s.stateVersion, is_host: s.host, next_action: s.countdown ? "countdown" : s.host ? "manual" : "waiting" });
    }
    for (const [actionId, p] of this.pending) {
      if (!p.state && s.matchId === p.snap.matchId && s.handNo === p.snap.handNo + 1 && s.continuationActionId === actionId) {
        p.state = true;
        this.emit("raub_continue_result", { ...this.base(p.snap), action_id: actionId, stage: "state_received",
          status: "accepted", elapsed_ms: Math.max(0, this.clock() - p.start) });
      }
      if ((p.state && p.ack) || s.matchId !== p.snap.matchId || s.handNo > p.snap.handNo + 1) this.pending.delete(actionId);
    }
  }
  close(reason: NonNullable<RaubAnalyticsEvents["raub_hand_review"]["hide_reason"]>): void {
    const seg = this.segment;
    if (!seg) return;
    this.segment = undefined;
    this.emit("raub_hand_review", { ...this.base(seg.snap), action: "hidden", view_id: seg.view, segment_id: seg.id,
      state_version: seg.snap.stateVersion, is_host: seg.snap.host,
      next_action: seg.snap.countdown ? "countdown" : seg.snap.host ? "manual" : "waiting",
      visible_ms: Math.max(0, this.clock() - seg.start), hide_reason: reason });
  }
  request(): RaubContinueRequest | undefined {
    const s = this.snap;
    if (!s) return;
    const actionId = this.id();
    // Bounded even when ACK or state is lost. A new attempt gets its own ID.
    if (this.pending.size >= 8) this.pending.delete(this.pending.keys().next().value!);
    this.pending.set(actionId, { snap: s, start: this.clock(), ack: false, state: false });
    this.emit("raub_continue_requested", { ...this.base(s), action_id: actionId, method: "manual",
      state_version: s.stateVersion, review_visible_ms: this.segment ? Math.max(0, this.clock() - this.segment.start) : 0 });
    return { actionId, handNo: s.handNo, matchId: s.matchId };
  }
  result(actionId: string, status: "accepted" | "rejected" | "timeout", error?: unknown): void {
    const p = this.pending.get(actionId);
    if (!p || p.ack) return;
    p.ack = true;
    const code = error instanceof Error ? error.message : "";
    const allowed = ["NOT_HOST", "INVALID_PHASE", "INVALID_PAYLOAD", "STALE_STATE", "NOT_SUBSCRIBED", "GAME_NOT_STARTED", "ACK_TIMEOUT"];
    this.emit("raub_continue_result", { ...this.base(p.snap), action_id: actionId, stage: "ack", status,
      elapsed_ms: Math.max(0, this.clock() - p.start), ...(status === "accepted" ? {} : { error_code: allowed.includes(code) ? code : "UNKNOWN" }) });
    if (p.state || status === "rejected") this.pending.delete(actionId);
  }
}
