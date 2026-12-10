// Žandar game-core public API

export { createDeck } from "./deck";
export { shuffle, shuffleWith, createSeededRandom } from "./shuffle";
export { getCaptureOptions } from "./capture";
export { defaultRulesConfig, createRulesConfig } from "./rules";
export { createInitialGameState, dealCardsToPlayers } from "./deal";
export type { CreateInitialGameStateParams } from "./deal";
export { applyMove } from "./move";
export type { ApplyMoveOptions } from "./move";
export { advanceTurnOrPhase, finishHand, getMatchWinner } from "./phase";
export { calculateHandScore } from "./scoring";
export { autoPlay, findAutoPlayMove } from "./autoplay";
export { selectBotMove, DEFAULT_BOT_CONFIGS, ZANDAR_BOT_TIERS, zandarBotTier } from "./bot";
export type { BotConfig, BotWeights } from "./bot";
export {
  failsNicknameFilter,
  generateBotIdentity,
  generateTableIdentities,
  normalizeName,
} from "./identity";
export type { GeneratedWithMeta } from "./identity";
export { deriveGameEvents, isJackSweep } from "./gameEvents";
export type { GameEvent, EventSnapshot, ScoringCard } from "./gameEvents";

// Poker — zasebna igra, imena sa prefiksom `poker`/`Poker`.
export * from "./poker";

// Raub — zasebna igra, imena sa prefiksom `raub`/`Raub`.
export * from "./raub";

// Bela — zasebna igra, imena sa prefiksom `bela`/`Bela`.
export * from "./bela";

export const VERSION = "0.0.1";
// Remi — zasebna igra, imena sa prefiksom `remi`/`Remi`.
export * from "./remi";
// Tablić — zasebna igra, imena sa prefiksom `tablic`/`Tablic`.
export * from "./tablic";
