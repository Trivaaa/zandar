"use client";

import type { GameId, StreakTouchpoint } from "@zandar/shared-types";

import { publicWebBase } from "@/lib/routes";
import { shareInvite, type ShareOutcome } from "@/lib/share";
import { markStreak, newShareId, streakShareInput } from "@/lib/streakShare";
import { track } from "@/lib/track";

/**
 * Isto dijeljenje za oba mjesta (SPEC_NIZ_POBJEDA §3): sistemski meni ili
 * kopiranje. Predat ili kopiran link gasi traku na početnoj; odustajanje ne.
 */
export async function shareStreak(achievementId: string, game: GameId, touchpoint: StreakTouchpoint): Promise<ShareOutcome> {
  const shareId = newShareId();
  const base = { achievement_id: achievementId, game, touchpoint, share_id: shareId };
  track("streak_share_initiated", base);
  const outcome = await shareInvite(streakShareInput(publicWebBase(), game, touchpoint, shareId));
  track("streak_share_completed", { ...base, outcome });
  if (outcome !== "cancelled") markStreak(achievementId, "shared");
  return outcome;
}

/** Jednom po nizu i mjestu po pokretanju (remount ekrana ne broji dva puta). */
const viewed = new Set<string>();
export function trackStreakViewed(achievementId: string, game: GameId, touchpoint: StreakTouchpoint): void {
  const key = `${achievementId}:${touchpoint}`;
  if (viewed.has(key)) return;
  viewed.add(key);
  track("streak_achievement_viewed", { achievement_id: achievementId, game, touchpoint });
}
