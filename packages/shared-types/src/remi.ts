// ====================================================
// REMI — tipovi stanja i pogleda
// Spec: docs/remi-spec.md (v0.2). Oznake P-n i odluke N su odatle.
// ====================================================

import type { AbandonVote, PublicPlayer, Rank, Suit } from "./index";

/** Dva špila: ista karta postoji dvaput, pa je `id` jedinstven po primjerku („hearts-7-b"). */
export type RemiNaturalCard = { id: string; joker: false; suit: Suit; rank: Rank };
export type RemiJokerCard = { id: string; joker: true };
export type RemiCard = RemiNaturalCard | RemiJokerCard;

/**
 * Kraj meča (odluka 7): broj ruku; ispadanje preko granice; ili čim iko pređe
 * granicu. `maxHands` je osigurač: sa −40 za zatvaranje zbir dvojice u prosjeku
 * opada, pa ispadanje samo od sebe ne mora nikad završiti.
 */
export type RemiMatchEnd =
  | { kind: "hands"; hands: number }
  | { kind: "eliminate"; over: number; maxHands: number }
  | { kind: "first_over"; over: number; maxHands: number };

/**
 * Pravila stola. Sve što je u specu P-n ili odluka je parametar: upisuje se u
 * stanje meča, pa izmjena važi za nove mečeve, a započeti ostaju na svojima.
 */
export interface RemiRules {
  playerCount: 2 | 3 | 4;
  /** P-1: smjer po `seatNo` (+1 = na desno, kao ostale igre). */
  direction: 1 | -1;
  /** Odluka 4. */
  jokers: number;
  /** Odluka 4: prvi igrač dobija jednu više i ne vuče. */
  handSize: number;
  /** Odluka 2. */
  openingMin: number;
  /** P-7. */
  maxJokersPerMeld: number;
  /** Svaka kombinacija mora imati bar ovoliko pravih karata. */
  minNaturalsPerMeld: number;
  /** P-4: najduža kenta. */
  maxRunLength: number;
  /** P-6: smije li as iza kralja (Q-K-A) pored A-2-3. */
  aceHigh: boolean;
  /** Odluka 12: na koji kraj kente ide džoker koji ne popunjava rupu. */
  jokerEnd: "low" | "high";
  /** Odluka 3: `always` = uvijek odmah na sto; `before_opening` = samo dok igrač nije otvorio. */
  pileTakeMustUse: "always" | "before_opening";
  /** P-25: smije li se vratiti dok potez nije završen (klijent; potez je jedan paket). */
  pileReturnAllowed: boolean;
  /** Odluka 5: uzet džoker mora na sto u istom potezu. */
  swappedJokerMustUse: boolean;
  /** Odluka 10. */
  jokerDiscard: "with_card" | "never" | "free";
  /** P-13: doložavanje i zamjena u potezu otvaranja, kad je prag položen. */
  layoffInOpeningTurn: boolean;

  closeBonus: number;
  /** Odluka 9: zatvaranje iz ruke. */
  handCloseBonus: number;
  /** Odluka 6: množilac ostalima kod zatvaranja iz ruke. */
  handCloseMultiplier: number;
  /** P-19: kazna ko nije otvorio; `null` = zbir karata u ruci. */
  notOpenedPenalty: number | null;
  /** Odluka 4. */
  jokerPenalty: number;
  /** P-9. */
  acePenalty: number;
  /** P-18: koliko puta se gomila smije promiješati u nov špil. */
  maxReshuffles: number;
  /** Odluka 7. */
  matchEnd: RemiMatchEnd;
  /** P-23. */
  turnTimeoutSeconds: number;
}

/**
 * Jedno mjesto u kombinaciji. `pos` je mjesto u kenti: 1 (as dolje) … 14 (as
 * gore); u grupi 0. Za džokera u kenti to je karta koju predstavlja.
 */
export interface RemiSlot {
  card: RemiCard;
  pos: number;
}

export type RemiMeldShape =
  | { kind: "run"; suit: Suit; slots: RemiSlot[] }
  | { kind: "set"; rank: Rank; slots: RemiSlot[] };

export type RemiMeld = RemiMeldShape & { id: string; ownerId: string };

/** Korak unutar poteza, redom kojim se primjenjuje. */
export type RemiOp =
  | { type: "meld"; cardIds: string[] }
  | { type: "layoff"; meldId: string; cardId: string; end?: "low" | "high" }
  | { type: "swap"; meldId: string; cardId: string };

export interface RemiCommit {
  /** Uzmi gornju kartu sa gomile (umjesto vučenja iz špila). */
  takePile: boolean;
  ops: RemiOp[];
  /** Karte koje se bacaju; zadnja ide na vrh gomile. */
  discard: string[];
}

export type RemiAction = { type: "draw" } | ({ type: "commit" } & RemiCommit);
export type RemiActionRequest = RemiAction & { clientKnownStateVersion?: number };

export type RemiPhase = "playing" | "hand_complete" | "match_finished" | "abandoned";
/** `draw`: bira špil ili gomilu. `commit`: vukao je (ili počinje ruku sa 15). */
export type RemiStep = "draw" | "commit";

export type RemiTurnEvent =
  | { type: "meld"; meldId: string; shape: RemiMeldShape }
  | { type: "layoff"; meldId: string; card: RemiCard; shape: RemiMeldShape }
  | { type: "swap"; meldId: string; card: RemiCard; joker: RemiCard; shape: RemiMeldShape };

/** Javni opis završenog poteza — klijent ga priča korak po korak. Bez skrivenih karata. */
export interface RemiTurnRecord {
  dealNo: number;
  turnNo: number;
  playerId: string;
  source: "none" | "deck" | "pile";
  pileCard: RemiCard | null;
  events: RemiTurnEvent[];
  /** Otvorio je u ovom potezu. */
  opened: boolean;
  openingSum: number;
  discard: RemiCard[];
  closed: "normal" | "hand" | null;
  /** Poslije poteza je gomila promiješana u nov špil. */
  reshuffled: boolean;
}

/** SAMO server. */
export interface RemiSeat {
  playerId: string;
  seatNo: number;
  hand: RemiCard[];
  opened: boolean;
  score: number;
  /** Ispao (meč na ispadanje); ne dijeli mu se. */
  out: boolean;
  place: number | null;
}

export interface RemiHandRow {
  playerId: string;
  /** Karte koje su ostale u ruci (javno poslije ruke). */
  left: RemiCard[];
  opened: boolean;
  closed: boolean;
  points: number;
  scoreBefore: number;
  scoreAfter: number;
  out: boolean;
}

export interface RemiHandResult {
  dealNo: number;
  closerId: string | null;
  /** `dead`: špil se potrošio, nema pobjednika (P-18). */
  kind: "normal" | "hand" | "dead";
  rows: RemiHandRow[];
}

export interface RemiPlacement {
  playerId: string;
  place: number;
  score: number;
}

/** Pauza ili glasanje (isto kao Raub); rokovi su apsolutni. */
export interface RemiInterruption {
  kind: "paused" | "vote";
  startedAt: number;
  endsAt: number;
  votes?: Record<string, AbandonVote>;
}

/** Cijelo stanje — SAMO server. */
export interface RemiGameState {
  game: "remi";
  roomId: string;
  matchId: string;
  phase: RemiPhase;
  stateVersion: number;
  rules: RemiRules;
  dealNo: number;
  turnNo: number;
  dealerId: string;
  /** Poredani po `seatNo`. */
  seats: RemiSeat[];
  step: RemiStep | null;
  currentPlayerId: string | null;
  drawnCardId: string | null;
  deck: RemiCard[];
  /** Zadnja je gornja. */
  pile: RemiCard[];
  reshuffles: number;
  melds: RemiMeld[];
  nextMeldNo: number;
  lastTurn: RemiTurnRecord | null;
  lastHand: RemiHandResult | null;
  history: RemiHandResult[];
  placements: RemiPlacement[];
  interruption?: RemiInterruption | null;
}

export interface RemiSeatView {
  playerId: string;
  seatNo: number;
  handCount: number;
  opened: boolean;
  score: number;
  out: boolean;
  place: number | null;
}

/** Pogled jednog igrača (i bota). Nikad špil, tuđe ruke ni karte ispod vrha gomile. */
export interface RemiPlayerView {
  game: "remi";
  roomId: string;
  matchId: string;
  phase: RemiPhase;
  stateVersion: number;
  rules: RemiRules;
  dealNo: number;
  turnNo: number;
  dealerId: string;
  step: RemiStep | null;
  currentPlayerId: string | null;
  seats: RemiSeatView[];
  deckCount: number;
  pileTop: RemiCard | null;
  pileCount: number;
  reshuffles: number;
  melds: RemiMeld[];
  myPlayerId: string;
  myCards: RemiCard[];
  myOpened: boolean;
  /** Samo meni, samo dok traje moj potez. */
  myDrawnCardId: string | null;
  lastTurn: RemiTurnRecord | null;
  lastHand: RemiHandResult | null;
  history: RemiHandResult[];
  placements: RemiPlacement[];
}

/** Trajanja prikaza (ms) — jedan izvor za server i klijent; šalje ih server. */
export interface RemiPace {
  dealFlightMs: number;
  dealStaggerMs: number;
  drawMs: number;
  meldMs: number;
  meldStaggerMs: number;
  meldGapMs: number;
  layoffMs: number;
  swapMs: number;
  discardMs: number;
  settleMs: number;
  reshuffleMs: number;
  /** Mir na kraju ruke prije tabele. */
  closeHoldMs: number;
  /** Moj vlastiti pokret (slaganje, traka). */
  myMoveMs: number;
  /** Gornja granica priče jednog poteza. */
  maxTurnMs: number;
}

export interface RemiGamePayload extends RemiPlayerView {
  players: PublicPlayer[];
  pace: RemiPace;
  interruption?: RemiInterruption | null;
  turnDeadline?: number;
  /** Kad počinje sat (poslije priče prethodnog poteza). */
  turnStartsAt?: number;
  nextHandAt?: number;
}
