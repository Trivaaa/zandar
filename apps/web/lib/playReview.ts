import { isNative, resolveApiBase } from "./platform";
import { countMatch, parseReviewConfig, parseReviewState, type ReviewConfig, type ReviewState } from "./reviewAsk";
import { STORE_LINKS } from "./stores";
import { adFlowBusy, suppressAutomaticAds } from "./ads";

/**
 * Uređaj i Play dio ocjenjivanja (SPEC_OCJENE): skladište, prekidač sa servera
 * i native `InAppReviewPlugin.java`. Odluka je u `reviewAsk.ts`.
 */

const KEY = "zandar:review";

export function readReviewState(): ReviewState {
  try {
    return parseReviewState(window.localStorage.getItem(KEY));
  } catch {
    return parseReviewState(null);
  }
}

/** `false` kad skladište ne radi — tada se ne pita, jer se razmak ne bi pamtio. */
export function writeReviewState(state: ReviewState): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function noteMatchCompleted(matchId: string): void {
  if (!isNative) return;
  const state = readReviewState();
  const next = countMatch(state, matchId);
  if (next !== state) writeReviewState(next);
}

/** Igrač je prijavio grešku (`bug`) ili mu je nešto zapelo (`friction`). */
export function noteReviewTrouble(kind: "bug" | "friction"): void {
  if (!isNative) return;
  const at = Date.now();
  writeReviewState({ ...readReviewState(), ...(kind === "bug" ? { bugAt: at } : { frictionAt: at }) });
}

/** Kad je na kraju partije zadnji put pokazana ponuda obavještenja — ona ima prednost. */
let pushShownAt = 0;

export function noteMatchEndPush(): void {
  pushShownAt = Date.now();
}

export function matchEndPushShownSince(since: number): boolean {
  return pushShownAt >= since;
}

/** Prekidač i pragovi sa servera; svaki neuspjeh = ugašeno. */
export async function fetchReviewConfig(): Promise<ReviewConfig | null> {
  try {
    const res = await fetch(`${resolveApiBase()}/api/app-config`);
    if (!res.ok) return null;
    const body = (await res.json()) as { android?: { review?: unknown } };
    return parseReviewConfig(body.android?.review);
  } catch {
    return null;
  }
}

type InAppReviewPlugin = {
  prepare(): Promise<{ ready: boolean }>;
  launch(): Promise<{ launched: boolean }>;
  openStore(): Promise<{ opened: boolean }>;
};

/*
 * Plugin objekat se NIKAD ne vraća iz async funkcije niti awaituje kao
 * vrijednost (Capacitor proxy puca na `.then`, vidi CLAUDE.md).
 */

/** Play priprema karticu unaprijed, da se ne otvori tek kad igrač ode dalje. */
export async function prepareReview(): Promise<boolean> {
  try {
    const { registerPlugin } = await import("@capacitor/core");
    return (await registerPlugin<InAppReviewPlugin>("InAppReview").prepare()).ready;
  } catch {
    return false;
  }
}

/** `true` = poziv je krenuo; ne znači da je kartica prikazana (Play to ne javlja). */
export async function launchReview(): Promise<boolean> {
  if (adFlowBusy()) return false;
  suppressAutomaticAds();
  try {
    const { registerPlugin } = await import("@capacitor/core");
    return (await registerPlugin<InAppReviewPlugin>("InAppReview").launch()).launched;
  } catch {
    return false;
  }
}

/** Postavke: Play stranica aplikacije (nikad Google kartica — kvota je možda potrošena). */
export async function openStoreListing(): Promise<void> {
  try {
    const { registerPlugin } = await import("@capacitor/core");
    if ((await registerPlugin<InAppReviewPlugin>("InAppReview").openStore()).opened) return;
  } catch {
    // ljuska bez dodatka — link ispod
  }
  const url = STORE_LINKS["google-play"];
  if (url) window.open(url, "_blank", "noopener,noreferrer");
}
