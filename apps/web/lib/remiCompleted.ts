import type { RemiMeld } from "@zandar/shared-types";

/** Četiri prave karte zatvaraju grupu. Džoker mora ostati dostupan za zamjenu. */
export const isCompletedRemiSet = (m: RemiMeld): boolean =>
  m.kind === "set" && m.slots.length === 4 && m.slots.every((s) => !s.card.joker);

export const REMI_COMPLETED_TIMING = { readMs: 2200, collectMs: 550 } as const;

/** Redoslijed je serverski; nacrt se nikad ne prosljeđuje ovoj funkciji. */
export function nextCompletedRemiSet(melds: readonly RemiMeld[], hidden: readonly string[]): string | null {
  return melds.find((m) => isCompletedRemiSet(m) && !hidden.includes(m.id))?.id ?? null;
}
