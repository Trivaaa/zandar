"use client";

import { useEffect, useRef, useState } from "react";

import type { GameId } from "@zandar/shared-types";

import { sr } from "@/lib/sr";

import { shareStreak, trackStreakViewed } from "./streakActions";

/**
 * A · niz na kraju partije (SPEC_NIZ_POBJEDA §3): jedno sporedno dugme ispod
 * reda statistike. Bez prozora i bez koraka prije „Igraj ponovo" — dugmad
 * završnog ekrana ostaju kakva jesu i ostaju glavna.
 */
export function StreakChallenge({ achievementId, game }: { achievementId: string; game: GameId }) {
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    trackStreakViewed(achievementId, game, "post_match");
  }, [achievementId, game]);

  async function onShare() {
    if (busy.current) return;
    busy.current = true;
    try {
      const outcome = await shareStreak(achievementId, game, "post_match");
      if (outcome === "copied") {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } finally {
      busy.current = false;
    }
  }

  return (
    <button type="button" className="streak-challenge" onClick={() => void onShare()}>
      {copied ? sr.streak.copied : sr.streak.cta}
    </button>
  );
}
