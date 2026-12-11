"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { GameId } from "@zandar/shared-types";

import { PlayingCard } from "@/components/felt/PlayingCard";
import { CloseIcon, FlameIcon } from "@/components/icons";
import { shareStreak, trackStreakViewed } from "@/components/streak/streakActions";
import { GAMES } from "@/lib/games";
import { sr } from "@/lib/sr";
import { eligibleStreak, markStreak, STREAK_STORAGE_KEY, type StoredStreak } from "@/lib/streakShare";
import { track } from "@/lib/track";

export type StreakBannerProps = {
  game: GameId;
  onShare: () => void;
  onDismiss: () => void;
  copied?: boolean;
  className?: string;
};

/**
 * B · niz na početnoj (SPEC_NIZ_POBJEDA §3): traka u mjestu „Vrati se za sto"
 * (ista mjera i boja igre), jedno dugme za izazov i X. Ne zaklanja igre.
 * Konačan izgled je zaseban zadatak — sad dijeli stil `resume-bar`.
 */
export function StreakBanner({ game, onShare, onDismiss, copied = false, className = "" }: StreakBannerProps) {
  const config = GAMES.find((g) => g.slug === game);
  return (
    <div className={`resume-bar resume-bar--done streak-bar ${className}`} data-tint={config?.tint ?? game} role="status">
      {config ? (
        <span className="resume-bar__fan" aria-hidden="true">
          {config.listCards.map((face, i) => (
            <span key={`${face.rank}${face.suit}`} className="resume-bar__slot" style={{ "--i": i } as React.CSSProperties}>
              <PlayingCard card={{ id: `streak-${game}-${face.rank}-${face.suit}`, ...face }} size="sm" deck={config.deck} />
            </span>
          ))}
        </span>
      ) : null}
      <span className="resume-bar__text">
        <span className="resume-bar__top streak-bar__top">
          <FlameIcon className="streak-bar__icon" />
          {sr.streak.badge(game)}
        </span>
        <span className="resume-bar__detail">{sr.streak.bannerSub}</span>
      </span>
      <button type="button" className="resume-bar__result" onClick={onShare}>
        {copied ? sr.streak.copiedShort : sr.streak.ctaShort}
      </button>
      <button type="button" className="resume-bar__x" onClick={onDismiss} aria-label={sr.streak.dismiss}>
        <CloseIcon className="resume-bar__x-icon" />
      </button>
    </div>
  );
}

/* Zapis niza kao vanjska prodavnica: SSR i hidracija vide `null`, pa nema razlike u markupu. */
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STREAK_STORAGE_KEY) l();
  };
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", l);
  };
}
function snapshot(): string | null {
  try {
    return window.localStorage.getItem(STREAK_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Traka za početnu: niz mlađi od 24 h, nije zatvoren ni predat (`now` je
 * „sada" početne, jednom po prikazu). `null` = nema trake.
 */
export function useStreakBanner(now: number): React.ReactNode {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  // `raw` je ovdje samo okidač: zapis se čita i provjerava u `eligibleStreak`.
  const streak: StoredStreak | null = raw ? eligibleStreak(now) : null;
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);
  const id = streak?.achievementId;
  const game = streak?.game;

  useEffect(() => {
    if (id && game) trackStreakViewed(id, game, "home_screen");
  }, [id, game]);

  if (!streak) return null;
  const s = streak;

  async function onShare() {
    if (busy.current) return;
    busy.current = true;
    try {
      const outcome = await shareStreak(s.achievementId, s.game, "home_screen");
      if (outcome === "copied") {
        // Kratko „Link je kopiran", pa traka nestaje (već je označena kao predata).
        setCopied(true);
        setTimeout(() => {
          setCopied(false);
          notify();
        }, 1500);
      } else {
        notify();
      }
    } finally {
      busy.current = false;
    }
  }

  function onDismiss() {
    track("streak_banner_dismissed", { achievement_id: s.achievementId, game: s.game });
    markStreak(s.achievementId, "dismissed");
    notify();
  }

  return <StreakBanner game={s.game} copied={copied} onShare={() => void onShare()} onDismiss={onDismiss} />;
}
