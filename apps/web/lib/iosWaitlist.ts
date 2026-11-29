import type { IosWaitlistPlace } from "@zandar/shared-types";

/**
 * iOS lista čekanja — kad se list prikazuje (`docs/Specs/SPEC_IOS_LISTA.md` §5).
 * Samo web. Najviše dva prikaza po pregledaču: dolazak na početnu i kraj prve
 * završene partije; ko se prijavi, ne vidi ga više.
 */

/** Koliko vidljivog vremena na početnoj prije lista (odluka vlasnika 29.11.2026). */
export const LANDING_DELAY_MS = 3000;
/** Igrač prvo vidi rezultat. */
export const MATCH_END_DELAY_MS = 2000;
/** Skrol je stao kad se ovoliko nije pomjerio. */
export const SCROLL_QUIET_MS = 300;

/**
 * iPhone, iPod i iPad, u svakom pregledaču (i Facebook/Instagram). iPad se
 * predstavlja kao Mac, pa ga odaje dodir — Mac nema ekran na dodir.
 */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

const KEYS: Record<IosWaitlistPlace, string> = {
  landing: "zandar:ios:landing",
  match_end: "zandar:ios:match",
};
const DONE_KEY = "zandar:ios:done";

type Store = Pick<Storage, "getItem" | "setItem">;

/** `null` kad ga pregledač ne da — tada se list ne prikazuje uopšte. */
function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Da li bi se list na tom mjestu smio prikazati (bez trošenja prikaza). */
export function canShowIosWaitlist(place: IosWaitlistPlace, store: Store | null = browserStore()): boolean {
  if (!store) return false;
  try {
    return store.getItem(DONE_KEY) === null && store.getItem(KEYS[place]) === null;
  } catch {
    return false;
  }
}

/**
 * Troši prikaz. `true` samo kad je upis stvarno ostao: pregledač koji ne pamti
 * bi inače pitao pri svakom dolasku, a pravilo je „samo jednom".
 */
export function claimIosWaitlist(place: IosWaitlistPlace, store: Store | null = browserStore()): boolean {
  if (!store || !canShowIosWaitlist(place, store)) return false;
  try {
    store.setItem(KEYS[place], "1");
    return store.getItem(KEYS[place]) !== null;
  } catch {
    return false;
  }
}

export function markIosWaitlistDone(store: Store | null = browserStore()): void {
  try {
    store?.setItem(DONE_KEY, "1");
  } catch {
    // Najgore: list se pojavi još jednom, a ponovljena adresa je uspjeh.
  }
}

/**
 * Sat prikaza pri dolasku: broji samo dok je stranica vidljiva, i čeka da skrol
 * stane. Čista funkcija — vrijeme se prosljeđuje.
 */
export type LandingClock = { visibleMs: number; lastTick: number };

export function tickLanding(
  clock: LandingClock,
  now: number,
  visible: boolean,
  lastScroll: number,
): { clock: LandingClock; due: boolean } {
  const visibleMs = visible ? clock.visibleMs + Math.max(0, now - clock.lastTick) : clock.visibleMs;
  return {
    clock: { visibleMs, lastTick: now },
    due: visible && visibleMs >= LANDING_DELAY_MS && now - lastScroll >= SCROLL_QUIET_MS,
  };
}
