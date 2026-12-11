/**
 * SPEC_PRIJATELJI_SA_STOLA R7 — traka „Prijatelji su samo na ovom telefonu".
 * Gost sa bar jednim prijateljem; „Ne sada" je skriva 14 dana. Registracija
 * je gasi sama (nalog nije gost). Tab Prijatelji (`allowEmpty`) je pokazuje
 * i gostu bez prijatelja (pregled vlasnika 11.12.2026).
 */
export const SAVE_STRIP_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const KEY = "zandar:friends:save-strip";

export function shouldShowSaveStrip(
  input: { guest: boolean; friends: number; snoozedAt: number | null; allowEmpty?: boolean },
  now: number,
): boolean {
  if (!input.guest || (input.friends < 1 && !input.allowEmpty)) return false;
  return input.snoozedAt === null || now - input.snoozedAt >= SAVE_STRIP_SNOOZE_MS;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readSaveStripSnooze(): number | null {
  try {
    const raw = storage()?.getItem(KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function snoozeSaveStrip(now: number = Date.now()): void {
  try {
    storage()?.setItem(KEY, String(now));
  } catch {
    // Privatni prozor: traka se vrati sljedeći put, ništa se ne lomi.
  }
}
