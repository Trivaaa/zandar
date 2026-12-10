// Tablić — čist motor. Spec: docs/tablic-spec.md

export { DEFAULT_TABLIC_RULES, TABLIC_PRIVATE_TARGETS, TABLIC_QUICKPLAY_TARGET, createTablicRules } from "./config";
export {
  tablicBestCapture,
  tablicCaptureGroups,
  tablicCaptureOptions,
  tablicCardPoints,
  tablicCardValues,
  tablicClearValues,
} from "./capture";
export type { TablicCaptureOption } from "./capture";
export {
  TABLIC_DECK_SIZE,
  applyTablicAction,
  checkTablicPlay,
  createTablicMatch,
  finishTablicMatchEarly,
  isTablicMatchFinished,
  nextTablicPlayerId,
  startTablicHand,
  tablicCardIds,
  tablicHandPointsSoFar,
  tablicPileBreakdown,
  tablicPlacements,
  tablicSideIdOf,
} from "./match";
export type { CreateTablicMatchParams, TablicPlayCheck, TablicPlayError, TablicRng } from "./match";
export { getTablicAutoAction, getTablicView, tablicAutoAction } from "./view";
export { TABLIC_PACE, resolveTablicPace, tablicDealMs, tablicPresentationMs, tablicTurnSteps } from "./pace";
export type { TablicPaceFrame, TablicTurnStep } from "./pace";
export {
  DEFAULT_TABLIC_BOT_CONFIG,
  TABLIC_BOT_CONFIGS,
  TABLIC_NOVICE_BOT_CONFIG,
  selectTablicBotAction,
  tablicBotThinkMs,
} from "./bot";
export type { TablicBotConfig } from "./bot";
export { simulateTablicMatches } from "./simulate";
