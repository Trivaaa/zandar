import type { TablicRules } from "@zandar/shared-types";

/** Pravila iz docs/tablic-spec.md v0.2. HARD RULE 7: ovdje se mijenja vrijednost, ne kod. */
export const DEFAULT_TABLIC_RULES: Omit<TablicRules, "playerCount"> = {
  direction: 1, // odluka 5
  tableCards: 4,
  handSize: 6,
  aceLow: 1, // odluka 7
  aceHigh: 11, // odluka 7
  jackValue: 12,
  queenValue: 13,
  kingValue: 14,
  captureRequired: false, // odluka 8
  tablaPoints: 1,
  tablaOnLastCard: false, // odluka 4
  leftoverTo: "last_capturer", // odluka 1 (bez nošenja: djelilac, odluka 9)
  honourPoints: 1,
  bigTenPoints: 2,
  smallTwoPoints: 1,
  mostCardsPoints: 3,
  targetScore: 51, // odluka 3 (brza igra)
  maxHands: 60,
  turnTimeoutSeconds: 25,
};

/** Odluka 3: brza igra. */
export const TABLIC_QUICKPLAY_TARGET = 51;
/** Odluka 3 i 12: izbor privatnog stola; prvi je podrazumijevani. */
export const TABLIC_PRIVATE_TARGETS = [101, 51] as const;

export function createTablicRules(
  playerCount: 2 | 4,
  overrides: Partial<Omit<TablicRules, "playerCount">> = {},
): TablicRules {
  return { playerCount, ...DEFAULT_TABLIC_RULES, ...overrides };
}
