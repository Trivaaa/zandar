// Remi — čist motor. Spec: docs/remi-spec.md

export { DEFAULT_REMI_RULES, REMI_ELIMINATE_OVER, REMI_MAX_HANDS, createRemiRules, remiRulesFromHouse } from "./config";
export {
  REMI_RANKS,
  REMI_SUITS,
  cardPenalty as remiCardPenalty,
  createRemiDeck,
  handPenalty as remiHandPenalty,
  rankNo as remiRankNo,
  remiDeckSize,
} from "./cards";
export {
  classifyMeld as classifyRemiMeld,
  layoffMeld as layoffRemiMeld,
  meldValue as remiMeldValue,
  swapMeldJoker as swapRemiJoker,
} from "./melds";
export { applyRemiOps, remiDiscardError, validateRemiCommit } from "./turn";
export type { RemiCommitError, RemiCommitOk, RemiDraftResult, RemiTurnContext, RemiTurnFail } from "./turn";
export {
  applyRemiAction,
  createRemiMatch,
  finishRemiMatchEarly,
  isRemiMatchFinished,
  nextRemiPlayerId,
  remiCardIds,
  remiHandPoints,
  remiPlacements,
  startRemiHand,
} from "./match";
export type { CreateRemiMatchParams, RemiRng } from "./match";
export { getRemiAutoAction, getRemiView, remiViewContext } from "./view";
export { REMI_PACE, remiDealMs, remiPresentationMs, remiTurnSteps, resolveRemiPace } from "./pace";
export type { RemiPaceFrame, RemiTurnStep } from "./pace";
export { DEFAULT_REMI_BOT_CONFIG, remiBotThinkMs, selectRemiBotAction } from "./bot";
export type { RemiBotConfig } from "./bot";
export { simulateRemiMatches } from "./simulate";
