/**
 * Brojčanik „Sljedeća ruka" (29.11.2026): za stolom sa bar dva čovjeka server
 * šalje `nextHandAt` (epoch ms), a ruka kreće sama kad istekne. Host i dalje
 * može ranije. Bez polja (jedan čovjek protiv botova, stariji server) ostaje
 * današnji tekst — pozivalac tada dobija `null`.
 *
 * Čisto: sekunde dolaze iz `useCountdown`, ovdje se samo bira tekst.
 */

import { sr } from "./sr";

export type NextHandText = {
  /** Natpis dugmeta hosta. */
  button: string;
  /** Red za ostale igrače (umjesto „Čeka se: host"). */
  status: string;
};

/** `remaining` su sekunde iz `useCountdown` (razlomljene); `null` = nema brojčanika. */
export function nextHandText(
  nextHandAt: number | undefined | null,
  remaining: number,
  plainButton: string,
): NextHandText | null {
  if (nextHandAt == null) return null;
  const s = Math.ceil(remaining);
  if (s <= 0) return { button: plainButton, status: sr.end.nextHandNow };
  return { button: sr.end.nextHandButton(s), status: sr.end.nextHandIn(s) };
}
