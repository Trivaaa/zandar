"use client";

import { useEffect } from "react";

import type { AnalyticsEvents, GameId } from "@zandar/shared-types";

import { isNative } from "@/lib/platform";
import {
  fetchReviewConfig,
  launchReview,
  matchEndPushShownSince,
  noteMatchCompleted,
  prepareReview,
  readReviewState,
  writeReviewState,
} from "@/lib/playReview";
import { appOpenDays } from "@/lib/push";
import { decideReviewAsk, REVIEW_DELAY_MS } from "@/lib/reviewAsk";
import { CLIENT_BASE_PROPS, track } from "@/lib/track";

/**
 * Google Play kartica za ocjenu na kraju partije (SPEC_OCJENE R3). Ne crta
 * ništa: karticu crta Play, a oko nje ne smije biti našeg teksta ni dugmadi.
 * Stoji samo uz završni ekran ODIGRANE partije. Dodir na bilo koje dugme prije
 * kartice znači da igrač ide dalje — pitanje se poništava i ne troši.
 */
export function ReviewAsk({
  game,
  matchId,
  won,
  quickPlay,
}: {
  game: GameId;
  matchId: string;
  won: boolean;
  quickPlay: boolean;
}) {
  useEffect(() => {
    if (!isNative) return;
    noteMatchCompleted(matchId);
    // Bez pobjede u brzoj igri nema ni zahtjeva ka serveru.
    if (!won || !quickPlay) return;

    const mountedAt = Date.now();
    const days = appOpenDays();
    const version = CLIENT_BASE_PROPS.app_version;
    let cancelled = false;
    let tapped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const onTap = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("button, a")) tapped = true;
    };
    document.addEventListener("pointerdown", onTap, true);

    const skip = (reason: AnalyticsEvents["review_skipped"]["reason"]) => track("review_skipped", { game, reason });

    const launch = () => {
      if (cancelled) return;
      if (tapped || document.hidden) return skip("moved_on");
      if (matchEndPushShownSince(mountedAt)) return skip("push_prompt");
      const before = readReviewState();
      // Upis PRIJE poziva: aplikacija ugašena dok kartica stoji ne smije pitati odmah opet.
      const asked = { ...before, asks: before.asks + 1, lastAskAt: Date.now(), lastAskVersion: version };
      if (!writeReviewState(asked)) return;
      void launchReview().then((launched) => {
        if (!launched) {
          // Poziv nije krenuo: prilika se ne troši.
          const { asks, lastAskAt, lastAskVersion } = before;
          writeReviewState({ ...readReviewState(), asks, lastAskAt, lastAskVersion });
        }
        track("review_requested", { game, days, matches: asked.matches, ask_no: asked.asks, launched });
      });
    };

    void (async () => {
      const config = await fetchReviewConfig();
      if (cancelled) return;
      const decision = decideReviewAsk({
        won,
        quickPlay,
        days,
        version,
        state: readReviewState(),
        now: Date.now(),
        ...(config ? { config } : {}),
      });
      if (!decision.ask) {
        if (decision.reason) skip(decision.reason);
        return;
      }
      if (!config) return skip("disabled");
      const ready = await prepareReview();
      if (cancelled) return;
      if (!ready) return skip("not_ready");
      timer = setTimeout(launch, Math.max(0, REVIEW_DELAY_MS - (Date.now() - mountedAt)));
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onTap, true);
    };
  }, [game, matchId, won, quickPlay]);

  return null;
}
