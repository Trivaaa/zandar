import type {
  Card,
  TablicActionRequest,
  TablicGameState,
  TablicGroup,
  TablicHandResult,
  TablicHandRow,
  TablicPlacement,
  TablicRules,
  TablicSeat,
  TablicSide,
  TablicTurnRecord,
} from "@zandar/shared-types";
import { createDeck } from "../deck";
import { shuffleWith } from "../shuffle";
import { tablicCaptureGroups, tablicCaptureOptions, tablicCardPoints } from "./capture";

/** Generator u [0, 1). Server daje kriptografski, testovi seeded. */
export type TablicRng = () => number;

export const TABLIC_DECK_SIZE = 52;

export interface CreateTablicMatchParams {
  roomId: string;
  matchId: string;
  /** Igrači poredani po mjestu za stolom; kod 4 partneri su 0+2 i 1+3. */
  playerIds: readonly string[];
  rules: TablicRules;
  rng: TablicRng;
  /** Test: zadat prvi djelilac. */
  dealerId?: string;
  /** Test: zadat špil (vrh = indeks 0): prvo sto, pa ruke. */
  deck?: Card[];
}

/** Upisani redovi istorije se ne mijenjaju, pa se dijele. */
function clone(state: TablicGameState): TablicGameState {
  const { history, lastHand, lastTurn, ...rest } = state;
  return { ...structuredClone(rest), history: [...history], lastHand, lastTurn };
}

function seatOf(state: Pick<TablicGameState, "seats">, playerId: string): TablicSeat {
  const s = state.seats.find((x) => x.playerId === playerId);
  if (!s) throw new Error("PLAYER_NOT_IN_MATCH");
  return s;
}

function sideById(state: Pick<TablicGameState, "sides">, sideId: string): TablicSide {
  const s = state.sides.find((x) => x.id === sideId);
  if (!s) throw new Error("SIDE_NOT_IN_MATCH");
  return s;
}

/** Strana igrača: kod 4 su partneri naspram (mjesta 0+2 i 1+3). */
export function tablicSideIdOf(seatNo: number, playerCount: number): string {
  return `s${playerCount === 4 ? seatNo % 2 : seatNo}`;
}

/** Sljedeći igrač u smjeru igre (odluka 5). */
export function nextTablicPlayerId(state: Pick<TablicGameState, "seats" | "rules">, playerId: string): string {
  const n = state.seats.length;
  const i = state.seats.findIndex((s) => s.playerId === playerId);
  if (i < 0) throw new Error("PLAYER_NOT_IN_MATCH");
  return state.seats[(i + state.rules.direction + n) % n]!.playerId;
}

export function createTablicMatch(p: CreateTablicMatchParams): TablicGameState {
  if (p.playerIds.length !== p.rules.playerCount) throw new Error("INVALID_PLAYER_COUNT");
  if (new Set(p.playerIds).size !== p.playerIds.length) throw new Error("DUPLICATE_PLAYER");
  const dealerId = p.dealerId ?? p.playerIds[Math.floor(p.rng() * p.playerIds.length)]!;
  if (!p.playerIds.includes(dealerId)) throw new Error("PLAYER_NOT_IN_MATCH");
  const n = p.rules.playerCount;
  const seats: TablicSeat[] = p.playerIds.map((playerId, seatNo) => ({
    playerId,
    seatNo,
    sideId: tablicSideIdOf(seatNo, n),
    hand: [],
  }));
  const sideIds = [...new Set(seats.map((s) => s.sideId))];
  const base: TablicGameState = {
    game: "tablic",
    roomId: p.roomId,
    matchId: p.matchId,
    phase: "hand_complete",
    stateVersion: 0,
    rules: structuredClone(p.rules),
    handNo: 0,
    dealNo: 0,
    turnNo: 0,
    dealerId,
    seats,
    sides: sideIds.map((id) => ({
      id,
      playerIds: seats.filter((s) => s.sideId === id).map((s) => s.playerId),
      captured: [],
      tablas: 0,
      score: 0,
      place: null,
    })),
    currentPlayerId: null,
    deck: [],
    table: [],
    lastCapturerSideId: null,
    lastTurn: null,
    lastHand: null,
    history: [],
    placements: [],
  };
  return startHand(base, p.rng, p.deck, false);
}

/** Nova ruka poslije „Sljedeća ruka"; djelilac kruži (odluka 5). */
export function startTablicHand(
  prev: TablicGameState,
  rng: TablicRng,
  opts: { deck?: Card[] } = {},
): TablicGameState {
  if (prev.phase !== "hand_complete") throw new Error("INVALID_GAME_PHASE");
  return startHand(prev, rng, opts.deck, true);
}

function startHand(prev: TablicGameState, rng: TablicRng, deck: Card[] | undefined, rotate: boolean): TablicGameState {
  const s = clone(prev);
  if (rotate) s.dealerId = nextTablicPlayerId(s, s.dealerId);
  s.handNo += 1;
  s.dealNo = 0;
  s.turnNo = 1;
  s.phase = "playing";
  s.deck = deck ? [...deck] : shuffleWith(createDeck(), rng);
  if (s.deck.length !== TABLIC_DECK_SIZE) throw new Error("INVALID_DECK");
  const perDeal = s.rules.playerCount * s.rules.handSize;
  if ((TABLIC_DECK_SIZE - s.rules.tableCards) % perDeal !== 0) throw new Error("INVALID_RULES");
  // Odluka 6: sto se ne dijeli ponovo, kakav god bio.
  s.table = s.deck.splice(0, s.rules.tableCards);
  for (const side of s.sides) {
    side.captured = [];
    side.tablas = 0;
  }
  s.lastCapturerSideId = null;
  s.lastTurn = null;
  dealHands(s);
  s.currentPlayerId = nextTablicPlayerId(s, s.dealerId);
  s.stateVersion += 1;
  return s;
}

/** Po `handSize` svakom, počevši desno od djelioca; djelilac zadnji. */
function dealHands(s: TablicGameState): void {
  s.dealNo += 1;
  const first = nextTablicPlayerId(s, s.dealerId);
  let id = first;
  do {
    seatOf(s, id).hand = s.deck.splice(0, s.rules.handSize);
    id = nextTablicPlayerId(s, id);
  } while (id !== first);
}

export type TablicPlayError =
  | "CARD_NOT_IN_HAND"
  | "CARD_NOT_ON_TABLE"
  | "DUPLICATE_CARD"
  | "INVALID_CAPTURE"
  | "CAPTURE_REQUIRED";

export type TablicPlayCheck =
  | { ok: true; card: Card; groups: TablicGroup[]; captured: Card[] }
  | { ok: false; error: TablicPlayError };

/**
 * Provjera poteza iz ruke i stola — ista funkcija za server, klijent i bota.
 * Prazan `captureIds` = karta ostaje na stolu.
 */
export function checkTablicPlay(
  hand: readonly Card[],
  table: readonly Card[],
  cardId: string,
  captureIds: readonly string[],
  rules: TablicRules,
): TablicPlayCheck {
  const card = hand.find((c) => c.id === cardId);
  if (!card) return { ok: false, error: "CARD_NOT_IN_HAND" };
  if (new Set(captureIds).size !== captureIds.length) return { ok: false, error: "DUPLICATE_CARD" };
  const captured: Card[] = [];
  for (const id of captureIds) {
    const t = table.find((c) => c.id === id);
    if (!t) return { ok: false, error: "CARD_NOT_ON_TABLE" };
    captured.push(t);
  }
  if (captured.length === 0) {
    if (rules.captureRequired && tablicCaptureOptions(card, table, rules, 1).length > 0) {
      return { ok: false, error: "CAPTURE_REQUIRED" };
    }
    return { ok: true, card, groups: [], captured };
  }
  const groups = tablicCaptureGroups(card, captured, rules);
  if (!groups) return { ok: false, error: "INVALID_CAPTURE" };
  return { ok: true, card, groups, captured };
}

export function applyTablicAction(
  prev: TablicGameState,
  playerId: string,
  action: TablicActionRequest,
): TablicGameState {
  if (prev.phase !== "playing") throw new Error("INVALID_GAME_PHASE");
  if (prev.currentPlayerId !== playerId) throw new Error("NOT_YOUR_TURN");
  if (action.type !== "play") throw new Error("INVALID_ACTION");
  const known = action.clientKnownStateVersion;
  if (known !== undefined && known !== prev.stateVersion) throw new Error("STALE_STATE");
  const r = checkTablicPlay(seatOf(prev, playerId).hand, prev.table, action.cardId, action.captureIds, prev.rules);
  if (!r.ok) throw new Error(r.error);

  const s = clone(prev);
  const seat = seatOf(s, playerId);
  seat.hand = seat.hand.filter((c) => c.id !== r.card.id);
  const side = sideById(s, seat.sideId);
  const lastCard = s.deck.length === 0 && s.seats.every((x) => x.hand.length === 0);
  let cleared = false;
  let tabla = false;
  if (r.captured.length > 0) {
    const taken = new Set(r.captured.map((c) => c.id));
    s.table = s.table.filter((c) => !taken.has(c.id));
    side.captured.push(structuredClone(r.card), ...structuredClone(r.captured));
    s.lastCapturerSideId = side.id;
    cleared = s.table.length === 0;
    // Odluka 4: tabla zadnjom kartom ruke se ne broji.
    tabla = cleared && (!lastCard || s.rules.tablaOnLastCard);
    if (tabla) side.tablas += 1;
  } else {
    s.table.push(structuredClone(r.card));
  }
  const record: TablicTurnRecord = {
    handNo: s.handNo,
    turnNo: s.turnNo,
    playerId,
    card: structuredClone(r.card),
    groups: structuredClone(r.groups),
    captured: structuredClone(r.captured),
    cleared,
    tabla,
    redealt: false,
    leftover: [],
    leftoverSideId: null,
  };
  s.lastTurn = record;
  s.stateVersion += 1;

  if (s.seats.every((x) => x.hand.length === 0)) {
    if (s.deck.length === 0) return finishHand(s, record);
    dealHands(s);
    record.redealt = true;
  }
  s.currentPlayerId = nextTablicPlayerId(s, playerId);
  s.turnNo += 1;
  return s;
}

/** Raspodjela bodova jedne gomile (bez „najviše karata"). */
export function tablicPileBreakdown(
  captured: readonly Card[],
  rules: TablicRules,
): Pick<TablicHandRow, "cards" | "honours" | "bigTen" | "smallTwo"> {
  let honours = 0;
  let bigTen = 0;
  let smallTwo = 0;
  for (const c of captured) {
    const p = tablicCardPoints(c, rules);
    if (c.rank === "10" && c.suit === "diamonds") bigTen += p;
    else if (c.rank === "2" && c.suit === "clubs") smallTwo += p;
    else honours += p;
  }
  return { cards: captured.length, honours, bigTen, smallTwo };
}

/** Bodovi strane u ruci do sada, bez „najviše karata" (traka rezultata). */
export function tablicHandPointsSoFar(side: Pick<TablicSide, "captured" | "tablas">, rules: TablicRules): number {
  const b = tablicPileBreakdown(side.captured, rules);
  return b.honours + b.bigTen + b.smallTwo + side.tablas * rules.tablaPoints;
}

function finishHand(s: TablicGameState, record: TablicTurnRecord): TablicGameState {
  // Odluka 1 i 9: ostatak zadnjem koji je nosio; bez nošenja djeliocu. Bez table.
  const dealerSide = seatOf(s, s.dealerId).sideId;
  const toId = s.rules.leftoverTo === "dealer" ? dealerSide : (s.lastCapturerSideId ?? dealerSide);
  record.leftover = structuredClone(s.table);
  record.leftoverSideId = s.table.length > 0 ? toId : null;
  sideById(s, toId).captured.push(...s.table);
  s.table = [];

  const counts = s.sides.map((x) => x.captured.length);
  const maxCards = Math.max(...counts);
  const mostUnique = counts.filter((c) => c === maxCards).length === 1;
  const rows: TablicHandRow[] = s.sides.map((side) => {
    const b = tablicPileBreakdown(side.captured, s.rules);
    const mostCards = mostUnique && side.captured.length === maxCards ? s.rules.mostCardsPoints : 0;
    const tablas = side.tablas * s.rules.tablaPoints;
    const points = b.honours + b.bigTen + b.smallTwo + mostCards + tablas;
    const scoreBefore = side.score;
    side.score += points;
    return { sideId: side.id, ...b, mostCards, tablas, points, scoreBefore, scoreAfter: side.score };
  });
  s.lastHand = { handNo: s.handNo, rows, leftoverSideId: record.leftoverSideId };
  s.history = [...s.history, s.lastHand];
  s.currentPlayerId = null;

  // Odluka 3 i 10: na cilju pobjeđuje najviši zbir; jednak najviši = još jedna ruka.
  const top = Math.max(...s.sides.map((x) => x.score));
  const leaders = s.sides.filter((x) => x.score === top).length;
  const done = (top >= s.rules.targetScore && leaders === 1) || s.handNo >= s.rules.maxHands;
  s.phase = done ? "match_finished" : "hand_complete";
  if (done) {
    s.placements = tablicPlacements(s);
    for (const p of s.placements) sideById(s, p.sideId).place = p.place;
  }
  return s;
}

/** Plasman po zbiru; jednako = dijeljeno mjesto (samo kad osigurač prekine meč). */
export function tablicPlacements(s: Pick<TablicGameState, "sides">): TablicPlacement[] {
  return s.sides
    .map((x) => ({
      sideId: x.id,
      playerIds: [...x.playerIds],
      score: x.score,
      place: 1 + s.sides.filter((y) => y.score > x.score).length,
    }))
    .sort((a, b) => a.place - b.place);
}

export function isTablicMatchFinished(s: Pick<TablicGameState, "phase">): boolean {
  return s.phase === "match_finished" || s.phase === "abandoned";
}

export function finishTablicMatchEarly(prev: TablicGameState): TablicGameState {
  if (isTablicMatchFinished(prev)) return prev;
  const s = clone(prev);
  s.phase = "abandoned";
  s.currentPlayerId = null;
  s.stateVersion += 1;
  return s;
}

/** Id-jevi svih karata, gdje god bile — uvijek cijeli špil. */
export function tablicCardIds(s: TablicGameState): string[] {
  return [...s.deck, ...s.table, ...s.seats.flatMap((x) => x.hand), ...s.sides.flatMap((x) => x.captured)].map(
    (c) => c.id,
  );
}
