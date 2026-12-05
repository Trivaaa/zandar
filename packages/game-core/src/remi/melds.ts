import type { RemiCard, RemiMeldShape, RemiNaturalCard, RemiRules, RemiSlot } from "@zandar/shared-types";
import { isNatural, posValue, rankNo, rankValue } from "./cards";

export type RemiMeldRules = Pick<
  RemiRules,
  "maxJokersPerMeld" | "minNaturalsPerMeld" | "maxRunLength" | "aceHigh" | "jokerEnd"
>;

const maxPos = (rules: RemiMeldRules) => (rules.aceHigh ? 14 : 13);

/** Da li karta stoji na mjestu `pos` kente (as na oba kraja). */
function sitsAt(card: RemiNaturalCard, pos: number): boolean {
  return card.rank === "A" ? pos === 1 || pos === 14 : rankNo(card.rank) === pos;
}

/** Kenta od zadatih pravih karata i džokera, sa asom dolje (1) ili gore (14). */
function buildRun(
  naturals: readonly RemiNaturalCard[],
  jokers: readonly RemiCard[],
  acePos: 1 | 14,
  rules: RemiMeldRules,
): RemiSlot[] | null {
  const slots: RemiSlot[] = naturals.map((c) => ({ card: c, pos: c.rank === "A" ? acePos : rankNo(c.rank) }));
  const taken = new Set(slots.map((s) => s.pos));
  if (taken.size !== slots.length) return null;
  let lo = Math.min(...taken);
  let hi = Math.max(...taken);
  const free = [...jokers];
  for (let p = lo + 1; p < hi; p++) {
    if (taken.has(p)) continue;
    const j = free.shift();
    if (!j) return null;
    slots.push({ card: j, pos: p });
  }
  // Odluka 12: džoker bez rupe ide na donji kraj, a ako ne može, na gornji.
  for (const j of free) {
    const canLow = lo > 1;
    const canHigh = hi < maxPos(rules);
    if (!canLow && !canHigh) return null;
    const useLow = rules.jokerEnd === "low" ? canLow : !canHigh;
    slots.push({ card: j, pos: useLow ? --lo : ++hi });
  }
  if (slots.length > rules.maxRunLength) return null;
  return slots.sort((a, b) => a.pos - b.pos);
}

/**
 * Da li karte (bilo kojim redom) čine kombinaciju, i koju. Igrač ne bira šta je
 * džoker (odluka 12). `null` = nije kombinacija.
 */
export function classifyMeld(cards: readonly RemiCard[], rules: RemiMeldRules): RemiMeldShape | null {
  if (cards.length < 3) return null;
  const naturals = cards.filter(isNatural);
  const jokers = cards.filter((c) => c.joker);
  if (jokers.length > rules.maxJokersPerMeld || naturals.length < Math.max(1, rules.minNaturalsPerMeld)) return null;
  const first = naturals[0]!;

  if (naturals.every((c) => c.rank === first.rank)) {
    if (cards.length > 4 || new Set(naturals.map((c) => c.suit)).size !== naturals.length) return null;
    return { kind: "set", rank: first.rank, slots: [...naturals, ...jokers].map((card) => ({ card, pos: 0 })) };
  }
  if (!naturals.every((c) => c.suit === first.suit)) return null;
  const aceHigh = rules.aceHigh && naturals.some((c) => c.rank === "A");
  const slots = buildRun(naturals, jokers, 1, rules) ?? (aceHigh ? buildRun(naturals, jokers, 14, rules) : null);
  return slots ? { kind: "run", suit: first.suit, slots } : null;
}

export function meldValue(shape: RemiMeldShape): number {
  if (shape.kind === "set") return rankValue(shape.rank) * shape.slots.length;
  return shape.slots.reduce((s, x) => s + posValue(x.pos), 0);
}

/** Kombinacija poslije doložavanja, ili `null`. Džokeri na stolu se ne pomjeraju. */
export function layoffMeld(
  shape: RemiMeldShape,
  card: RemiCard,
  rules: RemiMeldRules,
  end?: "low" | "high",
): RemiMeldShape | null {
  if (card.joker && shape.slots.filter((s) => s.card.joker).length >= rules.maxJokersPerMeld) return null;
  if (shape.kind === "set") {
    if (shape.slots.length >= 4) return null;
    if (isNatural(card)) {
      if (card.rank !== shape.rank) return null;
      if (shape.slots.some((s) => isNatural(s.card) && s.card.suit === card.suit)) return null;
    }
    return { kind: "set", rank: shape.rank, slots: [...shape.slots, { card, pos: 0 }] };
  }
  if (shape.slots.length >= rules.maxRunLength) return null;
  if (isNatural(card) && card.suit !== shape.suit) return null;
  const ends = end ? [end] : rules.jokerEnd === "low" ? (["low", "high"] as const) : (["high", "low"] as const);
  for (const e of ends) {
    const pos = e === "low" ? shape.slots[0]!.pos - 1 : shape.slots.at(-1)!.pos + 1;
    if (pos < 1 || pos > maxPos(rules)) continue;
    if (isNatural(card) && !sitsAt(card, pos)) continue;
    const slot = { card, pos };
    return { kind: "run", suit: shape.suit, slots: e === "low" ? [slot, ...shape.slots] : [...shape.slots, slot] };
  }
  return null;
}

/** Zamjena džokera pravom kartom koju predstavlja (odluke 5 i 12). */
export function swapMeldJoker(
  shape: RemiMeldShape,
  card: RemiCard,
): { shape: RemiMeldShape; joker: RemiCard } | null {
  if (!isNatural(card)) return null;
  if (shape.kind === "set") {
    // Džoker se oslobađa tek četvrtom pravom kartom, svih četiriju boja.
    if (shape.slots.filter((s) => isNatural(s.card)).length !== 3) return null;
    if (card.rank !== shape.rank) return null;
    if (shape.slots.some((s) => isNatural(s.card) && s.card.suit === card.suit)) return null;
  } else if (card.suit !== shape.suit) return null;
  const i = shape.slots.findIndex((s) => s.card.joker && (shape.kind === "set" || sitsAt(card, s.pos)));
  if (i < 0) return null;
  const joker = shape.slots[i]!.card;
  return { shape: { ...shape, slots: shape.slots.map((s, k) => (k === i ? { ...s, card } : s)) }, joker };
}
