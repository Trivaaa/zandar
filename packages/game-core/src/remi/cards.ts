import type { Rank, RemiCard, RemiNaturalCard, RemiRules, Suit } from "@zandar/shared-types";

export const REMI_SUITS: readonly Suit[] = ["spades", "hearts", "diamonds", "clubs"];
export const REMI_RANKS: readonly Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

/** A = 1 … K = 13. */
export function rankNo(rank: Rank): number {
  return REMI_RANKS.indexOf(rank) + 1;
}

export function remiDeckSize(rules: Pick<RemiRules, "jokers">): number {
  return 104 + rules.jokers;
}

/** Dva špila + džokeri. Id nosi primjerak (`-a` / `-b`), jer ista karta postoji dvaput. */
export function createRemiDeck(rules: Pick<RemiRules, "jokers">): RemiCard[] {
  const out: RemiCard[] = [];
  for (const copy of ["a", "b"]) {
    for (const suit of REMI_SUITS) {
      for (const rank of REMI_RANKS) out.push({ id: `${suit}-${rank}-${copy}`, joker: false, suit, rank });
    }
  }
  for (let i = 1; i <= rules.jokers; i++) out.push({ id: `joker-${i}`, joker: true });
  return out;
}

export function isNatural(c: RemiCard): c is RemiNaturalCard {
  return !c.joker;
}

/** Vrijednost mjesta u kenti: as dolje 1, as gore i slike 10. */
export function posValue(pos: number): number {
  return pos >= 10 ? 10 : pos;
}

/** Vrijednost karte u grupi. */
export function rankValue(rank: Rank): number {
  const n = rankNo(rank);
  return n === 1 || n >= 10 ? 10 : n;
}

/** Kazna za kartu koja je ostala u ruci. */
export function cardPenalty(card: RemiCard, rules: Pick<RemiRules, "jokerPenalty" | "acePenalty">): number {
  if (card.joker) return rules.jokerPenalty;
  return card.rank === "A" ? rules.acePenalty : rankValue(card.rank);
}

export function handPenalty(
  hand: readonly RemiCard[],
  rules: Pick<RemiRules, "jokerPenalty" | "acePenalty">,
): number {
  return hand.reduce((s, c) => s + cardPenalty(c, rules), 0);
}
