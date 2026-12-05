import type { RemiAction, RemiGameState, RemiPlayerView } from "@zandar/shared-types";
import { cardPenalty } from "./cards";
import type { RemiTurnContext } from "./turn";

/** Pogled jednog igrača (i bota). Nikad špil, tuđe ruke, tuđa vučena karta ni gomila ispod vrha. */
export function getRemiView(state: RemiGameState, viewerId: string): RemiPlayerView {
  const me = state.seats.find((s) => s.playerId === viewerId);
  return {
    game: "remi",
    roomId: state.roomId,
    matchId: state.matchId,
    phase: state.phase,
    stateVersion: state.stateVersion,
    rules: structuredClone(state.rules),
    dealNo: state.dealNo,
    turnNo: state.turnNo,
    dealerId: state.dealerId,
    step: state.step,
    currentPlayerId: state.currentPlayerId,
    seats: state.seats.map((s) => ({
      playerId: s.playerId,
      seatNo: s.seatNo,
      handCount: s.hand.length,
      opened: s.opened,
      score: s.score,
      out: s.out,
      place: s.place,
    })),
    deckCount: state.deck.length,
    pileTop: state.pile.at(-1) ?? null,
    pileCount: state.pile.length,
    reshuffles: state.reshuffles,
    melds: structuredClone(state.melds),
    myPlayerId: viewerId,
    myCards: me ? me.hand.map((c) => ({ ...c })) : [],
    myOpened: me?.opened ?? false,
    myDrawnCardId: state.currentPlayerId === viewerId ? state.drawnCardId : null,
    lastTurn: state.lastTurn,
    lastHand: state.lastHand,
    history: [...state.history],
    placements: state.placements.map((p) => ({ ...p })),
  };
}

/** Kontekst poteza iz pogleda — klijent i bot provjeravaju istom funkcijom kao server. */
export function remiViewContext(v: RemiPlayerView): RemiTurnContext {
  return {
    rules: v.rules,
    playerId: v.myPlayerId,
    hand: v.myCards,
    opened: v.myOpened,
    melds: v.melds,
    pileTop: v.pileTop,
    canTakePile: v.step === "draw",
    // Kombinacije se nikad ne brišu u ruci, pa je sljedeći broj isti kao na serveru.
    nextMeldNo: v.melds.length + 1,
  };
}

/**
 * Istekao rok (P-23): vuci iz špila, pa baci vučenu kartu. Džoker se ne baca
 * sam, pa umjesto njega ide najskuplja prava karta. Ništa se ne spušta.
 */
export function getRemiAutoAction(state: RemiGameState, playerId: string): RemiAction | null {
  if (state.phase !== "playing" || state.currentPlayerId !== playerId) return null;
  if (state.step === "draw") return { type: "draw" };
  const hand = state.seats.find((s) => s.playerId === playerId)!.hand;
  const naturals = hand.filter((c) => !c.joker);
  const card =
    naturals.find((c) => c.id === state.drawnCardId) ??
    [...naturals].sort((a, b) => cardPenalty(b, state.rules) - cardPenalty(a, state.rules))[0] ??
    hand[0]!;
  return { type: "commit", takePile: false, ops: [], discard: [card.id] };
}
