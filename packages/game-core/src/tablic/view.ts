import type { Card, TablicAction, TablicGameState, TablicPlayerView, TablicRules } from "@zandar/shared-types";
import { tablicBestCapture, tablicCardPoints, tablicCardValues } from "./capture";
import { tablicHandPointsSoFar } from "./match";

/** Pogled jednog igrača (i bota). Nikad špil ni tuđe ruke; nošene karte su javne. */
export function getTablicView(state: TablicGameState, viewerId: string): TablicPlayerView {
  const me = state.seats.find((s) => s.playerId === viewerId);
  return {
    game: "tablic",
    roomId: state.roomId,
    matchId: state.matchId,
    phase: state.phase,
    stateVersion: state.stateVersion,
    rules: structuredClone(state.rules),
    handNo: state.handNo,
    dealNo: state.dealNo,
    turnNo: state.turnNo,
    dealerId: state.dealerId,
    currentPlayerId: state.currentPlayerId,
    seats: state.seats.map((s) => ({
      playerId: s.playerId,
      seatNo: s.seatNo,
      sideId: s.sideId,
      handCount: s.hand.length,
    })),
    sides: state.sides.map((x) => ({
      id: x.id,
      playerIds: [...x.playerIds],
      capturedCount: x.captured.length,
      captured: x.captured.map((c) => ({ ...c })),
      tablas: x.tablas,
      handPoints: tablicHandPointsSoFar(x, state.rules),
      score: x.score,
      place: x.place,
    })),
    table: state.table.map((c) => ({ ...c })),
    deckCount: state.deck.length,
    myPlayerId: viewerId,
    mySideId: me?.sideId ?? null,
    myCards: me ? me.hand.map((c) => ({ ...c })) : [],
    lastCapturerSideId: state.lastCapturerSideId,
    lastTurn: state.lastTurn,
    lastHand: state.lastHand,
    history: [...state.history],
    placements: state.placements.map((p) => ({ ...p, playerIds: [...p.playerIds] })),
  };
}

/**
 * Potez kad istekne rok: najbolje nošenje (bodovi + tabla, pa karte) među svim
 * kartama u ruci; inače na sto ide karta koja najmanje vrijedi.
 */
export function tablicAutoAction(hand: readonly Card[], table: readonly Card[], rules: TablicRules): TablicAction | null {
  if (hand.length === 0) return null;
  let best: { cardId: string; captureIds: string[]; score: number; cards: number } | null = null;
  for (const card of hand) {
    const o = tablicBestCapture(card, table, rules);
    if (!o) continue;
    const score = o.points + (o.clears ? rules.tablaPoints : 0);
    if (!best || score > best.score || (score === best.score && o.cards > best.cards)) {
      best = { cardId: card.id, captureIds: o.cardIds, score, cards: o.cards };
    }
  }
  if (best) return { type: "play", cardId: best.cardId, captureIds: best.captureIds };
  const weight = (c: Card) => tablicCardPoints(c, rules) * 100 + Math.max(...tablicCardValues(c, rules));
  const trail = [...hand].sort((a, b) => weight(a) - weight(b))[0]!;
  return { type: "play", cardId: trail.id, captureIds: [] };
}

export function getTablicAutoAction(state: TablicGameState, playerId: string): TablicAction | null {
  if (state.phase !== "playing" || state.currentPlayerId !== playerId) return null;
  const hand = state.seats.find((s) => s.playerId === playerId)?.hand ?? [];
  return tablicAutoAction(hand, state.table, state.rules);
}
