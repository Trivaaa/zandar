/**
 * Prelaz prije oglasa poslije partije (IN-01).
 *
 * Bez njega je oglas iskakao 0,3–1,5 s poslije dodira na „Novi sto", dok ekran
 * ništa ne pokazuje — igrač tapne ponovo i taj dodir padne na oglas (A/B
 * `ads-v1-agresive`: 19 od 53 klika brže od 1 s). Sloj koji ne prima dodire
 * stoji najmanje AD_TRANSITION_MS prije nego što se oglas pokaže.
 */
export const AD_TRANSITION_MS = 1000;

/** Koliko još čekati da prelaz bude vidljiv bar `min` ms (nikad negativno). */
export function transitionRemaining(shownAt: number, now: number, min: number = AD_TRANSITION_MS): number {
  return Math.max(0, Math.min(min, shownAt + min - now));
}
