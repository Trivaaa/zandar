// ====================================================
// TABLIĆ — tipovi stanja i pogleda
// Spec: docs/tablic-spec.md (v0.2). Oznake „odluka N" su odatle.
// ====================================================

import type { AbandonVote, Card, PublicPlayer } from "./index";

/**
 * Pravila stola. Sve što je u specu odluka je parametar (HARD RULE 7): upisuje
 * se u stanje meča, pa izmjena važi za nove mečeve, a započeti ostaju na svojima.
 */
export interface TablicRules {
  /** Odluka 2: 2 igrača ili 4 u dva para (partner naspram). */
  playerCount: 2 | 4;
  /** Odluka 5: smjer po `seatNo` (+1 = na desno, kao ostale igre). */
  direction: 1 | -1;
  /** Karte otvoreno na sto na početku ruke. */
  tableCards: number;
  /** Karte po igraču u jednom dijeljenju. */
  handSize: number;
  /** Odluka 7: as vrijedi `aceLow` ili `aceHigh`, birano po grupi. */
  aceLow: number;
  aceHigh: number;
  jackValue: number;
  queenValue: number;
  kingValue: number;
  /** Odluka 8: nošenje nije obavezno. */
  captureRequired: boolean;
  tablaPoints: number;
  /** Odluka 4: tabla zadnjom kartom ruke se ne broji. */
  tablaOnLastCard: boolean;
  /** Odluka 1: ostatak stola na kraju ruke. */
  leftoverTo: "last_capturer" | "dealer";
  /** Bod za svaki as, kralja, damu, žandara i desetku. */
  honourPoints: number;
  /** 10 ♦ — ukupno (ne dodaje se na `honourPoints`). */
  bigTenPoints: number;
  /** 2 ♣. */
  smallTwoPoints: number;
  /** Najviše karata; kod jednakog broja niko. */
  mostCardsPoints: number;
  /** Odluka 3: brza 51, privatni sto 51 ili 101. */
  targetScore: number;
  /** Osigurač: meč nikad ne traje duže (odluka 10 može produžavati). */
  maxHands: number;
  turnTimeoutSeconds: number;
}

/** Jedna nošena grupa: karte sa stola čiji je zbir jednak vrijednosti odigrane karte. */
export interface TablicGroup {
  cardIds: string[];
  /** Vrijednost odigrane karte za ovu grupu (as: 1 ili 11). */
  value: number;
}

export type TablicAction = {
  type: "play";
  cardId: string;
  /** Karte stola koje se nose. Prazno = karta ostaje na stolu. */
  captureIds: string[];
};
export type TablicActionRequest = TablicAction & { clientKnownStateVersion?: number };

export type TablicPhase = "playing" | "hand_complete" | "match_finished" | "abandoned";

/** Javni opis završenog poteza — klijent ga priča korak po korak. */
export interface TablicTurnRecord {
  handNo: number;
  turnNo: number;
  playerId: string;
  card: Card;
  /** Prazno = spuštanje. */
  groups: TablicGroup[];
  captured: Card[];
  /** Sto očišćen ovim potezom (i kad tabla ne važi). */
  cleared: boolean;
  /** Tabla upisana (+1). */
  tabla: boolean;
  /** Poslije poteza su podijeljene nove karte. */
  redealt: boolean;
  /** Poslije poteza je ruka gotova; ostatak stola ide `leftoverSideId`. */
  leftover: Card[];
  leftoverSideId: string | null;
}

/** SAMO server. */
export interface TablicSeat {
  playerId: string;
  seatNo: number;
  sideId: string;
  hand: Card[];
}

/** Strana: igrač (2) ili par (4). Nošene karte su javne. */
export interface TablicSide {
  id: string;
  playerIds: string[];
  captured: Card[];
  tablas: number;
  score: number;
  place: number | null;
}

export interface TablicHandRow {
  sideId: string;
  cards: number;
  honours: number;
  bigTen: number;
  smallTwo: number;
  mostCards: number;
  tablas: number;
  points: number;
  scoreBefore: number;
  scoreAfter: number;
}

export interface TablicHandResult {
  handNo: number;
  rows: TablicHandRow[];
  leftoverSideId: string | null;
}

export interface TablicPlacement {
  sideId: string;
  playerIds: string[];
  place: number;
  score: number;
}

/** Pauza ili glasanje (isto kao Raub i Remi); rokovi su apsolutni. */
export interface TablicInterruption {
  kind: "paused" | "vote";
  startedAt: number;
  endsAt: number;
  votes?: Record<string, AbandonVote>;
}

/** Cijelo stanje — SAMO server. */
export interface TablicGameState {
  game: "tablic";
  roomId: string;
  matchId: string;
  phase: TablicPhase;
  stateVersion: number;
  rules: TablicRules;
  handNo: number;
  /** Dijeljenje unutar ruke (1 = prvo). */
  dealNo: number;
  turnNo: number;
  dealerId: string;
  /** Poredani po `seatNo`. */
  seats: TablicSeat[];
  sides: TablicSide[];
  currentPlayerId: string | null;
  deck: Card[];
  table: Card[];
  lastCapturerSideId: string | null;
  lastTurn: TablicTurnRecord | null;
  lastHand: TablicHandResult | null;
  history: TablicHandResult[];
  placements: TablicPlacement[];
  interruption?: TablicInterruption | null;
}

export interface TablicSeatView {
  playerId: string;
  seatNo: number;
  sideId: string;
  handCount: number;
}

export interface TablicSideView {
  id: string;
  playerIds: string[];
  capturedCount: number;
  /** Nošene karte su javne (svi ih vide kad se nose); bot ih broji. */
  captured: Card[];
  tablas: number;
  /** Bodovi ruke do sada, bez „najviše karata". */
  handPoints: number;
  score: number;
  place: number | null;
}

/** Pogled jednog igrača (i bota). Nikad špil ni tuđe ruke. */
export interface TablicPlayerView {
  game: "tablic";
  roomId: string;
  matchId: string;
  phase: TablicPhase;
  stateVersion: number;
  rules: TablicRules;
  handNo: number;
  dealNo: number;
  turnNo: number;
  dealerId: string;
  currentPlayerId: string | null;
  seats: TablicSeatView[];
  sides: TablicSideView[];
  table: Card[];
  deckCount: number;
  myPlayerId: string;
  mySideId: string | null;
  myCards: Card[];
  lastCapturerSideId: string | null;
  lastTurn: TablicTurnRecord | null;
  lastHand: TablicHandResult | null;
  history: TablicHandResult[];
  placements: TablicPlacement[];
}

/** Trajanja prikaza (ms) — jedan izvor za server i klijent; šalje ih server. */
export interface TablicPace {
  dealFlightMs: number;
  dealStaggerMs: number;
  /** Let karte iz ruke na sto. */
  playMs: number;
  /** Zadržavanje sa istaknutim grupama prije sakupljanja. */
  captureHoldMs: number;
  /** Dodatno po grupi preko prve. */
  groupStaggerMs: number;
  /** Sakupljanje na gomilu nosioca. */
  collectMs: number;
  /** Proslava table. */
  tablaMs: number;
  /** Spuštena karta se smiri. */
  settleMs: number;
  /** Ostatak stola leti zadnjem koji je nosio. */
  leftoverMs: number;
  /** Mir na kraju ruke prije obračuna. */
  handEndHoldMs: number;
  /** Moj vlastiti potez (bez čekanja na server). */
  myMoveMs: number;
  /** Gornja granica priče jednog poteza. */
  maxTurnMs: number;
}

export interface TablicGamePayload extends TablicPlayerView {
  players: PublicPlayer[];
  pace: TablicPace;
  interruption?: TablicInterruption | null;
  turnDeadline?: number;
  /** Kad počinje sat (poslije priče prethodnog poteza). */
  turnStartsAt?: number;
  nextHandAt?: number;
}
