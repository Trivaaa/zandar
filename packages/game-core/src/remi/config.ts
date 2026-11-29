import type { RemiHouse, RemiRules } from "@zandar/shared-types";

/** Pravila iz docs/remi-spec.md v0.2. HARD RULE 7: ovdje se mijenja vrijednost, ne kod. */
export const DEFAULT_REMI_RULES: Omit<RemiRules, "playerCount"> = {
  direction: 1, // P-1
  jokers: 4, // odluka 4
  handSize: 14, // odluka 4
  openingMin: 51, // odluka 2
  maxJokersPerMeld: 1, // P-7
  minNaturalsPerMeld: 2,
  maxRunLength: 13, // P-4
  aceHigh: true, // P-6
  jokerEnd: "low", // odluka 12
  pileTakeMustUse: "before_opening", // odluka 14 (zamjenjuje 3 poslije otvaranja)
  pileReturnAllowed: true, // P-25
  swappedJokerMustUse: false, // odluka 15 (zamjenjuje 5)
  jokerDiscard: "with_card", // odluka 10
  layoffInOpeningTurn: true, // P-13
  closeBonus: -40,
  handCloseBonus: -100, // odluka 9
  handCloseMultiplier: 2, // odluka 6
  notOpenedPenalty: 100, // P-19
  jokerPenalty: 20, // odluka 4
  acePenalty: 10, // P-9
  maxReshuffles: 1, // P-18
  matchEnd: { kind: "hands", hands: 5 }, // odluka 13
  turnTimeoutSeconds: 40, // P-23
};

/** Granica ispadanja kad se tako igra (odluka 7). */
export const REMI_ELIMINATE_OVER = 1001;
/** Osigurač: meč sa granicom bodova nikad ne traje duže. */
export const REMI_MAX_HANDS = 30;

export function createRemiRules(
  playerCount: 2 | 3 | 4,
  overrides: Partial<Omit<RemiRules, "playerCount">> = {},
): RemiRules {
  return { playerCount, ...DEFAULT_REMI_RULES, ...overrides };
}

/** Pravila stola iz izbora igrača (odluka 13). */
export function remiRulesFromHouse(playerCount: 2 | 3 | 4, h: RemiHouse): RemiRules {
  return createRemiRules(playerCount, {
    matchEnd: { kind: "hands", hands: h.hands },
    openingMin: h.opening,
    pileTakeMustUse: h.pile === "use" ? "always" : "before_opening",
    swappedJokerMustUse: h.joker === "use",
    handCloseBonus: h.handClose,
    jokerDiscard: h.jokerDiscard,
  });
}
