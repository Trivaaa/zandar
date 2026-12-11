import type { GameId, StreakTouchpoint } from "@zandar/shared-types";

import { sr } from "@/lib/sr";

/**
 * Niz od tri pobjede kao izazov (docs/Specs/SPEC_NIZ_POBJEDA.md) — čist dio:
 * tekst i link za dijeljenje. Bez mreže i UI-ja. Izazov je samo na kraju
 * partije (traka na početnoj uklonjena 11.12.2026, odluka vlasnika).
 */

/** 8 heks znakova, nasumično po dijeljenju. Nije identitet igrača. */
export function newShareId(rand: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  return [...rand(new Uint8Array(4))].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * Link izazova: vodič igre (`/igre/<slug>`, sa slikom za pregled u Viberu i
 * WhatsAppu) i `utm_*` za atribuciju. Nikad `uid`, `matchId` ni soba.
 */
export function streakLink(base: string, game: GameId, touchpoint: StreakTouchpoint, shareId: string): string {
  const q = new URLSearchParams({
    utm_source: "share",
    utm_medium: "streak",
    utm_campaign: "streak3",
    utm_content: touchpoint,
    utm_term: shareId,
  });
  return `${base}/igre/${game}?${q.toString()}`;
}

export function streakShareInput(base: string, game: GameId, touchpoint: StreakTouchpoint, shareId: string) {
  const url = streakLink(base, game, touchpoint, shareId);
  return { title: sr.streak.shareTitle(game), text: sr.streak.shareText(game, url), url };
}
