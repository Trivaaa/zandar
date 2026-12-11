import { GAME_IDS, type GameId, type StatsUpdatePayload, type StreakTouchpoint } from "@zandar/shared-types";

import { sr } from "@/lib/sr";

/**
 * Niz od tri pobjede kao izazov (docs/Specs/SPEC_NIZ_POBJEDA.md) — čist dio:
 * tekst i link za dijeljenje i zapis za traku na početnoj. Bez mreže i UI-ja.
 *
 * Zapis je na uređaju (`localStorage`), jedan — najnoviji niz. Server ga ne
 * pamti: niz se zna iz `results/` i `winning_streak_achieved`, a traka živi
 * samo 24 h.
 */

export const STREAK_STORAGE_KEY = "kartaonica:streak3";
/** Traka na početnoj nestaje 24 h poslije pobjede. Poslat link ne ističe. */
export const STREAK_BANNER_MS = 24 * 60 * 60 * 1000;

export type StoredStreak = {
  /** `matchId` partije u kojoj je niz zarađen. */
  achievementId: string;
  game: GameId;
  earnedAt: number;
  /** Igrač je zatvorio traku ili predao link (podijelio ili kopirao). */
  done?: "dismissed" | "shared";
};

type KV = Pick<Storage, "getItem" | "setItem">;

function storage(): KV | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // WebView bez site data, blokiran storage
  }
}

function parse(raw: string | null): StoredStreak | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<StoredStreak>;
    if (
      typeof v.achievementId !== "string" ||
      v.achievementId.length === 0 ||
      !(GAME_IDS as readonly string[]).includes(v.game as string) ||
      typeof v.earnedAt !== "number" ||
      !Number.isFinite(v.earnedAt)
    ) {
      return null;
    }
    return {
      achievementId: v.achievementId,
      game: v.game as GameId,
      earnedAt: v.earnedAt,
      ...(v.done === "dismissed" || v.done === "shared" ? { done: v.done } : {}),
    };
  } catch {
    return null;
  }
}

function write(kv: KV, s: StoredStreak): void {
  try {
    kv.setItem(STREAK_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // pun ili blokiran storage — traka jednostavno izostane
  }
}

/**
 * `stats:update` sa `milestone` → zapis za početnu. Najnoviji niz zamjenjuje
 * stariji; isti niz (ponovljen događaj) ne briše „zatvoreno/podijeljeno".
 */
export function saveStreakFromUpdate(p: StatsUpdatePayload, kv: KV | null = storage()): StoredStreak | null {
  const m = p.milestone;
  if (!kv || !m || typeof m.earnedAt !== "number" || p.outcome !== "win") return null;
  const prev = parse(kv.getItem(STREAK_STORAGE_KEY));
  if (prev?.achievementId === p.matchId) return prev;
  const next: StoredStreak = { achievementId: p.matchId, game: p.game, earnedAt: m.earnedAt };
  write(kv, next);
  return next;
}

/** Niz za traku na početnoj: mlađi od 24 h, nije zatvoren ni podijeljen. */
export function eligibleStreak(now: number, kv: KV | null = storage()): StoredStreak | null {
  if (!kv) return null;
  const s = parse(kv.getItem(STREAK_STORAGE_KEY));
  if (!s || s.done) return null;
  const age = now - s.earnedAt;
  return age >= 0 && age < STREAK_BANNER_MS ? s : null;
}

/** × na traci ili predat link. Odustajanje u meniju NIJE ovo (AC-12). */
export function markStreak(achievementId: string, done: "dismissed" | "shared", kv: KV | null = storage()): void {
  if (!kv) return;
  const s = parse(kv.getItem(STREAK_STORAGE_KEY));
  if (!s || s.achievementId !== achievementId || s.done) return;
  write(kv, { ...s, done });
}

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
    utm_content: touchpoint === "home_screen" ? "home" : "post_match",
    utm_term: shareId,
  });
  return `${base}/igre/${game}?${q.toString()}`;
}

export function streakShareInput(base: string, game: GameId, touchpoint: StreakTouchpoint, shareId: string) {
  const url = streakLink(base, game, touchpoint, shareId);
  return { title: sr.streak.shareTitle(game), text: sr.streak.shareText(game, url), url };
}
