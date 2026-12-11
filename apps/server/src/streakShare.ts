import { createHash } from "node:crypto";

import {
  isStreakMilestone,
  STREAK_MILESTONE,
  type AnalyticsEvents,
  type AnalyticsPlatform,
  type GameId,
  type RecordedStats,
  type StatsUpdatePayload,
} from "@zandar/shared-types";

import type { PlayerOutcome } from "./profile/outcomes";

/**
 * Niz od tri pobjede kao izazov (docs/Specs/SPEC_NIZ_POBJEDA.md).
 *
 * Niz već vodi statistika (F0, `applyOutcome`); ovdje se samo prepozna prelaz
 * 2 → 3, odluči grupa igrača i javi PostHogu. Ništa novo se ne upisuje u bazu.
 * Ponovljen kraj iste partije ne stiže ovamo (`onRecorded` se ne zove).
 */

export const STREAK_SHARE_EXPERIMENT = "streak-share-v1";
export type StreakShareArm = "treatment" | "holdout";

/**
 * Udio igrača kojima se nudi dijeljenje, 0–100 (`STREAK_SHARE_PERCENT`).
 * Fail-closed: produkcija bez ispravne vrijednosti = 0 (isključeno); staging
 * i dev bez nje = 100. Neispravna vrijednost se ponaša kao da je nema.
 */
export function readStreakSharePercent(env: { APP_ENV?: string | undefined; STREAK_SHARE_PERCENT?: string | undefined }): number {
  const raw = env.STREAK_SHARE_PERCENT?.trim();
  if (raw !== undefined && /^\d{1,3}$/.test(raw)) {
    const n = Number(raw);
    if (n <= 100) return n;
  }
  return env.APP_ENV === "production" ? 0 : 100;
}

/** Ista grupa za isti `uid` na svakom uređaju; 0 → svi holdout, 100 → svi treatment. */
export function streakShareArm(uid: string, percent: number): StreakShareArm {
  if (percent <= 0) return "holdout";
  if (percent >= 100) return "treatment";
  const digest = createHash("sha256").update(`${STREAK_SHARE_EXPERIMENT}:${uid}`).digest();
  const bucket = digest.readUInt32BE(0) / 0x1_0000_0000; // [0, 1)
  return bucket < percent / 100 ? "treatment" : "holdout";
}

/** Ljudi među protivnicima (`opponents`: `uid`, `human` ili `bot:<tier>`). SAMO server. */
export function humanOpponents(opponents: readonly string[]): number {
  return opponents.filter((o) => !o.startsWith("bot:")).length;
}

export type StreakIdentity = { guestId?: string | undefined; platform?: AnalyticsPlatform | undefined };

export type StreakDecision = {
  arm: StreakShareArm;
  event: AnalyticsEvents["winning_streak_achieved"];
};

/** `null` kad ova partija nije zaradila niz od tri. */
export function streakDecision(
  o: PlayerOutcome,
  stats: RecordedStats,
  matchId: string,
  game: GameId,
  percent: number,
  platform?: AnalyticsPlatform,
): StreakDecision | null {
  if (o.result.outcome !== "win" || !isStreakMilestone(stats.before, stats.after)) return null;
  const arm = streakShareArm(o.uid, percent);
  return {
    arm,
    event: {
      achievement_id: matchId,
      game,
      mode: o.result.mode,
      players: o.result.players,
      vs_humans: humanOpponents(o.result.opponents),
      arm,
      ...(platform ? { platform } : {}),
    },
  };
}

/** Payload za klijenta: `milestone` samo za treatment. Ništa o stolu. */
export function withStreakMilestone(payload: StatsUpdatePayload, decision: StreakDecision | null, now: number): StatsUpdatePayload {
  if (!decision || decision.arm !== "treatment") return payload;
  return { ...payload, milestone: { threshold: STREAK_MILESTONE, earnedAt: now } };
}
