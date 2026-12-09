import type { Card, TablicAction, TablicPlayerView, TablicRules } from "@zandar/shared-types";
import { tablicCaptureOptions, tablicCardPoints, tablicCardValues, tablicClearValues } from "./capture";

/**
 * Težine bota — HARD RULE 7, podešavaju se ovdje i provjeravaju simulacijom.
 * Bot vidi samo `TablicPlayerView` i igra samo ispravne poteze (HARD RULE 2):
 * snaga dolazi isključivo iz izbora poteza.
 */
export interface TablicBotConfig {
  /** Vrijednost jedne karte na gomili (borba za „najviše karata"). */
  cardWeight: number;
  /** Dodatak za tablu, preko njenog boda. */
  tablaWeight: number;
  /** Strah da sljedeći protivnik očisti sto. */
  riskWeight: number;
  /** Kazna za bodove ostavljene na stolu. */
  exposeWeight: number;
  /** Broji viđene karte (nošene su javne); inače pretpostavlja da je sve još u igri. */
  memory: boolean;
  /** Vjerovatnoća nasumičnog izbora među prva tri poteza. */
  sloppyP: number;
  /** Koliko nošenja po karti se razmatra. */
  maxOptions: number;
  thinkMinMs: number;
  thinkMaxMs: number;
}

export const DEFAULT_TABLIC_BOT_CONFIG: TablicBotConfig = {
  cardWeight: 0.12,
  tablaWeight: 0.5,
  riskWeight: 1,
  exposeWeight: 0.25,
  memory: true,
  sloppyP: 0.1,
  maxOptions: 12,
  thinkMinMs: 800,
  thinkMaxMs: 2500,
};

/**
 * Protivnik i partner čovjeka (kao Bela, odluka 21): partner bez namjernih
 * grešaka, protivnik slabiji (odluka 14, 9.12.2026). Protivnik ne pamti
 * odigrane karte i u 25 % poteza bira nasumično među tri najbolja: protiv
 * početnika (`TABLIC_NOVICE_BOT_CONFIG`) do 51 pobjeđuje 65 % (1 na 1) i 67 %
 * (2 na 2) umjesto 85–87 % (4.000 mečeva, changelog 279).
 */
export const TABLIC_BOT_CONFIGS: { opponent: TablicBotConfig; partner: TablicBotConfig } = {
  opponent: { ...DEFAULT_TABLIC_BOT_CONFIG, memory: false, sloppyP: 0.25 },
  partner: { ...DEFAULT_TABLIC_BOT_CONFIG, sloppyP: 0 },
};

/** Slab bot za simulaciju „novog igrača" (pohlepan, bez straha, bez pamćenja). */
export const TABLIC_NOVICE_BOT_CONFIG: TablicBotConfig = {
  ...DEFAULT_TABLIC_BOT_CONFIG,
  riskWeight: 0,
  exposeWeight: 0,
  memory: false,
  sloppyP: 0.3,
};

export function tablicBotThinkMs(cfg: TablicBotConfig, rng: () => number): number {
  return Math.round(cfg.thinkMinMs + rng() * (cfg.thinkMaxMs - cfg.thinkMinMs));
}

const FULL_DECK_PER_VALUE = 4;

/** Vjerovatnoća da protivnik sa `h` karata ima bar jednu kartu vrijednosti `v`. */
function holdsValue(v: number, unseen: readonly Card[] | null, h: number, rules: TablicRules): number {
  if (h <= 0) return 0;
  let k: number;
  let total: number;
  if (unseen) {
    k = unseen.filter((c) => tablicCardValues(c, rules).includes(v)).length;
    total = unseen.length;
  } else {
    k = FULL_DECK_PER_VALUE;
    total = 40;
  }
  if (k === 0 || total <= 0) return 0;
  return 1 - Math.pow(1 - Math.min(1, k / total), h);
}

interface Candidate {
  action: TablicAction;
  score: number;
}

/** Bot bira potez iz pogleda: najveći dobitak minus rizik od table i izloženih bodova. */
export function selectTablicBotAction(
  view: TablicPlayerView,
  cfg: TablicBotConfig = DEFAULT_TABLIC_BOT_CONFIG,
  rng: () => number = Math.random,
): TablicAction {
  const rules = view.rules;
  const hand = view.myCards;
  if (hand.length === 0) throw new Error("NO_CARDS");

  // Ko igra poslije mene (kod 4 uvijek protivnik).
  const n = view.seats.length;
  const myIdx = view.seats.findIndex((s) => s.playerId === view.myPlayerId);
  const next = view.seats[(myIdx + rules.direction + n) % n]!;
  const othersLeft = view.seats.reduce((s, x) => s + (x.playerId === view.myPlayerId ? 0 : x.handCount), 0);
  const handEndsAfterMe = view.deckCount === 0 && othersLeft === 0 && hand.length === 1;
  const nextHand = next.handCount > 0 ? next.handCount : view.deckCount > 0 ? rules.handSize : 0;

  let unseen: Card[] | null = null;
  if (cfg.memory) {
    const seen = new Set([...hand, ...view.table, ...view.sides.flatMap((x) => x.captured)].map((c) => c.id));
    unseen = [];
    for (const suit of ["clubs", "diamonds", "hearts", "spades"] as const) {
      for (const rank of ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const) {
        const id = `${suit}-${rank}`;
        if (!seen.has(id)) unseen.push({ id, suit, rank });
      }
    }
  }

  const tableAfterRisk = (after: readonly Card[]): number => {
    if (after.length === 0 || handEndsAfterMe || nextHand === 0) return 0;
    const onTable = after.reduce((s, c) => s + tablicCardPoints(c, rules), 0);
    let p = 0;
    for (const v of tablicClearValues(after, rules)) p = Math.max(p, holdsValue(v, unseen, nextHand, rules));
    return cfg.riskWeight * p * (rules.tablaPoints + cfg.tablaWeight + onTable) + cfg.exposeWeight * onTable;
  };

  const candidates: Candidate[] = [];
  for (const card of hand) {
    for (const o of tablicCaptureOptions(card, view.table, rules, cfg.maxOptions)) {
      const taken = new Set(o.cardIds);
      const after = view.table.filter((c) => !taken.has(c.id));
      const tablaCounts = o.clears && (!handEndsAfterMe || rules.tablaOnLastCard);
      const gain = o.points + o.cards * cfg.cardWeight + (tablaCounts ? rules.tablaPoints + cfg.tablaWeight : 0);
      candidates.push({ action: { type: "play", cardId: card.id, captureIds: o.cardIds }, score: gain - tableAfterRisk(after) });
    }
    if (!rules.captureRequired || tablicCaptureOptions(card, view.table, rules, 1).length === 0) {
      // Spuštanje: karta i njeni bodovi ostaju protivniku na stolu.
      const after = [...view.table, card];
      candidates.push({ action: { type: "play", cardId: card.id, captureIds: [] }, score: -tableAfterRisk(after) });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length > 1 && rng() < cfg.sloppyP) {
    return candidates[Math.floor(rng() * Math.min(3, candidates.length))]!.action;
  }
  return candidates[0]!.action;
}
