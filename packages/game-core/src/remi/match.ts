import type {
  RemiActionRequest,
  RemiCard,
  RemiGameState,
  RemiHandResult,
  RemiHandRow,
  RemiPlacement,
  RemiRules,
  RemiSeat,
  RemiTurnRecord,
} from "@zandar/shared-types";
import { shuffleWith } from "../shuffle";
import { createRemiDeck, handPenalty, remiDeckSize } from "./cards";
import { validateRemiCommit, type RemiTurnContext } from "./turn";

/** Generator u [0, 1). Server daje kriptografski, testovi seeded. */
export type RemiRng = () => number;

export interface CreateRemiMatchParams {
  roomId: string;
  matchId: string;
  /** Igrači poredani po mjestu za stolom. */
  playerIds: readonly string[];
  rules: RemiRules;
  rng: RemiRng;
  /** Test: zadat prvi djelilac. */
  dealerId?: string;
  /** Test: zadat špil (vrh = indeks 0): prvi igrač 15, pa redom po 14. */
  deck?: RemiCard[];
}

/** Upisani redovi istorije se ne mijenjaju, pa se dijele. */
function clone(state: RemiGameState): RemiGameState {
  const { history, lastHand, lastTurn, ...rest } = state;
  return { ...structuredClone(rest), history: [...history], lastHand, lastTurn };
}

function seatOf(state: Pick<RemiGameState, "seats">, playerId: string): RemiSeat {
  const s = state.seats.find((x) => x.playerId === playerId);
  if (!s) throw new Error("PLAYER_NOT_IN_MATCH");
  return s;
}

/** Sljedeći igrač u smjeru igre koji nije ispao. */
export function nextRemiPlayerId(state: Pick<RemiGameState, "seats" | "rules">, playerId: string): string {
  const n = state.seats.length;
  let i = state.seats.findIndex((s) => s.playerId === playerId);
  if (i < 0) throw new Error("PLAYER_NOT_IN_MATCH");
  for (let k = 0; k < n; k++) {
    i = (i + state.rules.direction + n) % n;
    if (!state.seats[i]!.out) return state.seats[i]!.playerId;
  }
  throw new Error("NO_ACTIVE_PLAYER");
}

export function createRemiMatch(p: CreateRemiMatchParams): RemiGameState {
  if (p.playerIds.length !== p.rules.playerCount) throw new Error("INVALID_PLAYER_COUNT");
  if (new Set(p.playerIds).size !== p.playerIds.length) throw new Error("DUPLICATE_PLAYER");
  const dealerId = p.dealerId ?? p.playerIds[Math.floor(p.rng() * p.playerIds.length)]!;
  if (!p.playerIds.includes(dealerId)) throw new Error("PLAYER_NOT_IN_MATCH");
  const base: RemiGameState = {
    game: "remi",
    roomId: p.roomId,
    matchId: p.matchId,
    phase: "hand_complete",
    stateVersion: 0,
    rules: structuredClone(p.rules),
    dealNo: 0,
    turnNo: 0,
    dealerId,
    seats: p.playerIds.map((playerId, seatNo) => ({
      playerId,
      seatNo,
      hand: [],
      opened: false,
      score: 0,
      out: false,
      place: null,
    })),
    step: null,
    currentPlayerId: null,
    drawnCardId: null,
    deck: [],
    pile: [],
    reshuffles: 0,
    melds: [],
    nextMeldNo: 1,
    lastTurn: null,
    lastHand: null,
    history: [],
    placements: [],
  };
  return deal(base, p.rng, p.deck, false);
}

export function startRemiHand(
  prev: RemiGameState,
  rng: RemiRng,
  opts: { deck?: RemiCard[] } = {},
): RemiGameState {
  if (prev.phase !== "hand_complete") throw new Error("INVALID_GAME_PHASE");
  return deal(prev, rng, opts.deck, true);
}

function deal(prev: RemiGameState, rng: RemiRng, deck: RemiCard[] | undefined, rotate: boolean): RemiGameState {
  const s = clone(prev);
  if (rotate) s.dealerId = nextRemiPlayerId(s, s.dealerId); // P-2
  s.dealNo += 1;
  s.turnNo = 1;
  s.phase = "playing";
  s.deck = deck ? [...deck] : shuffleWith(createRemiDeck(s.rules), rng);
  if (s.deck.length !== remiDeckSize(s.rules)) throw new Error("INVALID_DECK");
  s.pile = []; // P-3
  s.melds = [];
  s.nextMeldNo = 1;
  s.reshuffles = 0;
  s.lastTurn = null;
  s.drawnCardId = null;
  for (const seat of s.seats) {
    seat.hand = [];
    seat.opened = false;
  }
  const first = nextRemiPlayerId(s, s.dealerId);
  let id = first;
  do {
    seatOf(s, id).hand = s.deck.splice(0, s.rules.handSize + (id === first ? 1 : 0));
    id = nextRemiPlayerId(s, id);
  } while (id !== first);
  s.currentPlayerId = first;
  s.step = "commit"; // prvi ne vuče (odluka 4)
  s.stateVersion += 1;
  return s;
}

/** Kontekst za provjeru poteza iz stanja (server). */
export function remiTurnContext(state: RemiGameState, playerId: string): RemiTurnContext {
  const seat = seatOf(state, playerId);
  return {
    rules: state.rules,
    playerId,
    hand: seat.hand,
    opened: seat.opened,
    melds: state.melds,
    pileTop: state.pile.at(-1) ?? null,
    canTakePile: state.step === "draw",
    nextMeldNo: state.nextMeldNo,
  };
}

export function applyRemiAction(
  prev: RemiGameState,
  playerId: string,
  action: RemiActionRequest,
  rng: RemiRng,
): RemiGameState {
  if (prev.phase !== "playing") throw new Error("INVALID_GAME_PHASE");
  if (prev.currentPlayerId !== playerId) throw new Error("NOT_YOUR_TURN");
  const known = action.clientKnownStateVersion;
  if (known !== undefined && known !== prev.stateVersion) throw new Error("STALE_STATE");

  if (action.type === "draw") {
    if (prev.step !== "draw") throw new Error("INVALID_ACTION");
    const s = clone(prev);
    const card = s.deck.shift();
    if (!card) throw new Error("DECK_EMPTY");
    seatOf(s, playerId).hand.push(card);
    s.drawnCardId = card.id;
    s.step = "commit";
    s.stateVersion += 1;
    return s;
  }

  if (prev.step === "draw" && !action.takePile) throw new Error("MUST_DRAW");
  const r = validateRemiCommit(remiTurnContext(prev, playerId), action);
  if (!r.ok) throw new Error(r.error);

  const s = clone(prev);
  const seat = seatOf(s, playerId);
  if (r.pileCard) s.pile.pop();
  seat.hand = structuredClone(r.hand);
  seat.opened = r.opened;
  s.melds = structuredClone(r.melds);
  s.nextMeldNo = r.nextMeldNo;
  s.pile.push(...structuredClone(r.discarded));
  const record: RemiTurnRecord = {
    dealNo: s.dealNo,
    turnNo: s.turnNo,
    playerId,
    source: r.pileCard ? "pile" : prev.drawnCardId ? "deck" : "none",
    pileCard: r.pileCard,
    events: structuredClone(r.events),
    opened: r.openedNow,
    openingSum: r.openingSum,
    discard: structuredClone(r.discarded),
    closed: r.closed,
    reshuffled: false,
  };
  s.lastTurn = record;
  s.drawnCardId = null;
  s.stateVersion += 1;

  if (r.closed) return finishHand(s, playerId, r.closed);

  // P-18: gomila bez gornje karte postaje nov špil; kad se i taj potroši, ruka je mrtva.
  if (s.deck.length === 0) {
    if (s.reshuffles >= s.rules.maxReshuffles || s.pile.length < 2) return finishHand(s, null, "dead");
    const top = s.pile.pop()!;
    s.deck = shuffleWith(s.pile, rng);
    s.pile = [top];
    s.reshuffles += 1;
    record.reshuffled = true;
  }
  s.currentPlayerId = nextRemiPlayerId(s, playerId);
  s.turnNo += 1;
  s.step = "draw";
  return s;
}

/** Bodovi ruke po igraču (odluke 4, 6, 9; P-19). */
export function remiHandPoints(
  seat: Pick<RemiSeat, "hand" | "opened">,
  closer: boolean,
  kind: RemiHandResult["kind"],
  rules: RemiRules,
): number {
  if (closer) return kind === "hand" ? rules.handCloseBonus : rules.closeBonus;
  const base =
    !seat.opened && rules.notOpenedPenalty !== null ? rules.notOpenedPenalty : handPenalty(seat.hand, rules);
  return base * (kind === "hand" ? rules.handCloseMultiplier : 1);
}

function finishHand(s: RemiGameState, closerId: string | null, kind: RemiHandResult["kind"]): RemiGameState {
  const end = s.rules.matchEnd;
  const rows: RemiHandRow[] = s.seats
    .filter((x) => !x.out)
    .map((seat) => {
      const closed = seat.playerId === closerId;
      const points = remiHandPoints(seat, closed, kind, s.rules);
      const scoreBefore = seat.score;
      seat.score += points;
      return {
        playerId: seat.playerId,
        left: structuredClone(seat.hand),
        opened: seat.opened,
        closed,
        points,
        scoreBefore,
        scoreAfter: seat.score,
        out: end.kind === "eliminate" && seat.score > end.over,
      };
    });
  for (const r of rows) if (r.out) seatOf(s, r.playerId).out = true;
  s.lastHand = { dealNo: s.dealNo, closerId, kind, rows };
  s.history = [...s.history, s.lastHand];
  s.step = null;
  s.currentPlayerId = null;
  const alive = s.seats.filter((x) => !x.out).length;
  const done =
    end.kind === "hands"
      ? s.dealNo >= end.hands
      : s.dealNo >= end.maxHands ||
        (end.kind === "eliminate" ? alive <= 1 : rows.some((r) => r.scoreAfter > end.over));
  s.phase = done ? "match_finished" : "hand_complete";
  if (done) {
    s.placements = remiPlacements(s);
    for (const p of s.placements) seatOf(s, p.playerId).place = p.place;
  }
  return s;
}

/**
 * Plasman: kod ispadanja bolji je ko je kasnije ispao (u istoj ruci manji zbir,
 * P-21); inače manji zbir. Jednako = dijeljeno mjesto (P-20).
 */
export function remiPlacements(s: Pick<RemiGameState, "seats" | "history">): RemiPlacement[] {
  const list = s.seats.map((x) => {
    const i = s.history.findIndex((h) => h.rows.some((r) => r.playerId === x.playerId && r.out));
    return { playerId: x.playerId, score: x.score, outAt: i < 0 ? Infinity : i };
  });
  type Row = (typeof list)[number];
  const better = (a: Row, b: Row) => (a.outAt !== b.outAt ? a.outAt > b.outAt : a.score < b.score);
  return list
    .map((x) => ({ playerId: x.playerId, score: x.score, place: 1 + list.filter((y) => better(y, x)).length }))
    .sort((a, b) => a.place - b.place);
}

export function isRemiMatchFinished(s: Pick<RemiGameState, "phase">): boolean {
  return s.phase === "match_finished" || s.phase === "abandoned";
}

export function finishRemiMatchEarly(prev: RemiGameState): RemiGameState {
  if (isRemiMatchFinished(prev)) return prev;
  const s = clone(prev);
  s.phase = "abandoned";
  s.step = null;
  s.currentPlayerId = null;
  s.drawnCardId = null;
  s.stateVersion += 1;
  return s;
}

/** Id-jevi svih karata, gdje god bile — uvijek cijeli špil. */
export function remiCardIds(s: RemiGameState): string[] {
  return [
    ...s.deck,
    ...s.pile,
    ...s.seats.flatMap((x) => x.hand),
    ...s.melds.flatMap((m) => m.slots.map((x) => x.card)),
  ].map((c) => c.id);
}
