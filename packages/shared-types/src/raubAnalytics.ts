/** Raub telemetry v2. No cards or user-entered text. */
export type RaubScoreSource = "default" | "saved_preference" | "explicit_selection" | "private_host" | "unknown";
export type RaubEndTrigger = "target_reached" | "explicit_leave" | "disconnect_expired" | "next_hand_idle" | "sweeper" | "internal_error" | "vote_end" | "no_humans" | "unknown";
export type RaubHandTrigger = "match_start" | "host_click" | "multihuman_timeout" | "leave_transition" | "unknown";
export type RaubTelemetryBase = {
  game: "raub";
  analytics_schema_version: 2;
  source: "client" | "server";
  event_id: string;
  match_id: string;
  room_id: string;
  hand_no: number;
  hand_id: string;
};
export type RaubMatchTelemetry = {
  analytics_schema_version: 2;
  source: "server";
  event_id: string;
  room_id: string;
  start_score: number;
  start_score_source: RaubScoreSource;
  rules_version: string;
  pace_version: string;
  continuation_policy: "manual_solo" | "auto_multihuman";
  play_request_id?: string;
};
export type RaubEndTelemetry = {
  end_trigger: RaubEndTrigger;
  last_phase: string;
  last_step: string;
  last_hand_no: number;
  completed_hands: number;
  void_hands: number;
  hand_review_wait_ms?: number;
  interrupted_ms?: number;
  timing_complete: boolean;
};
export type RaubAnalyticsEvents = {
  raub_hand_started: RaubTelemetryBase & {
    source: "server";
    platform?: "web" | "android";
    previous_hand_no: number | null;
    trigger: RaubHandTrigger;
    review_wait_ms: number | null;
    action_id?: string;
    start_score: number;
    timing_complete: boolean;
  };
  raub_hand_ended: RaubTelemetryBase & {
    source: "server";
    platform?: "web" | "android";
    hand_outcome: "played" | "refa";
    scenario: string | null;
    multiplier: number;
    pending_refas: number;
    tricks_taken: number | null;
    required_tricks: number;
    was_declarer: boolean;
    participated: boolean | null;
    score_before: number;
    score_after: number;
    score_delta: number;
    hand_duration_ms: number | null;
    interrupted_ms: number | null;
    manual_moves: number;
    auto_moves: number;
    auto_moves_by_step: Record<string, number>;
    timing_complete: boolean;
    match_finished: boolean;
  };
  raub_hand_review: RaubTelemetryBase & {
    source: "client";
    action: "shown" | "hidden";
    view_id: string;
    segment_id: string;
    state_version: number;
    is_host: boolean;
    next_action: "manual" | "countdown" | "waiting";
    visible_ms?: number;
    hide_reason?: "continue" | "background" | "details" | "navigation" | "disconnect" | "other";
  };
  raub_continue_requested: RaubTelemetryBase & {
    source: "client";
    action_id: string;
    review_visible_ms: number;
    method: "manual";
    state_version: number;
  };
  raub_continue_result: RaubTelemetryBase & {
    source: "client";
    action_id: string;
    stage: "ack" | "state_received";
    status: "accepted" | "rejected" | "timeout";
    error_code?: string;
    elapsed_ms: number;
  };
  raub_presence_changed: RaubTelemetryBase & {
    source: "client";
    visibility: "foreground" | "background" | "unknown";
    connection: "connected" | "disconnected" | "unknown";
    phase: string;
    step: string;
    last_state_version: number;
  };
};
export type RaubContinueRequest = { actionId: string; handNo: number; matchId: string };

/** IDs only; arbitrary text from clients must not enter analytics. */
export function telemetryId(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(value) ? value : undefined;
}
export function raubScoreSource(value: unknown): RaubScoreSource {
  return ["default", "saved_preference", "explicit_selection", "private_host"].includes(value as string)
    ? value as RaubScoreSource : "unknown";
}
