import type { Card, Rank, Suit, TablicGameState, TablicRules } from "@zandar/shared-types";
import { createDeck } from "../deck";
import { createTablicRules } from "./config";
import { TABLIC_DECK_SIZE, createTablicMatch, tablicCardIds } from "./match";

/** Samo za testove: „7H" = sedmica srca, „10D" = velika, „2C" = mala. */
const SUIT: Record<string, Suit> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };

export function c(s: string): Card {
  const suit = SUIT[s.at(-1)!]!;
  const rank = s.slice(0, -1) as Rank;
  return { id: `${suit}-${rank}`, suit, rank };
}

export const cs = (s: string): Card[] => (s ? s.split(" ").map(c) : []);
export const ids = (s: string): string[] => cs(s).map((x) => x.id);

export interface Setup {
  players?: 2 | 4;
  rules?: Partial<Omit<TablicRules, "playerCount">>;
  /** Ruke po igraču p0, p1, … */
  hands: string[];
  table: string;
  /** Na potezu (podrazumijevano p0). */
  turn?: string;
  /** Zadrži samo ovoliko karata u špilu (ostatak ide na gomilu strane `s1`). */
  deckSize?: number;
  /** Nošene karte po strani (`s0`, `s1`). */
  captured?: Record<string, string>;
  lastCapturer?: string | null;
  dealer?: string;
}

/** Stanje usred ruke: zadate karte su gdje treba, ostatak je u špilu. Uvijek cijeli špil. */
export function setup(o: Setup): TablicGameState {
  const n = o.players ?? 2;
  const s = createTablicMatch({
    roomId: "r",
    matchId: "m",
    playerIds: Array.from({ length: n }, (_, i) => `p${i}`),
    rules: createTablicRules(n, o.rules),
    rng: () => 0,
    dealerId: o.dealer ?? `p${n - 1}`,
  });
  s.seats.forEach((seat, i) => {
    seat.hand = cs(o.hands[i] ?? "");
  });
  s.table = cs(o.table);
  for (const side of s.sides) side.captured = cs(o.captured?.[side.id] ?? "");
  const used = new Set(
    [...s.seats.flatMap((x) => x.hand), ...s.table, ...s.sides.flatMap((x) => x.captured)].map((x) => x.id),
  );
  s.deck = createDeck().filter((x) => !used.has(x.id));
  if (o.deckSize !== undefined) s.sides[1]!.captured.push(...s.deck.splice(o.deckSize));
  s.lastCapturerSideId = o.lastCapturer === undefined ? null : o.lastCapturer;
  const all = tablicCardIds(s);
  if (all.length !== TABLIC_DECK_SIZE || new Set(all).size !== all.length) {
    throw new Error("testkit: ista karta na dva mjesta");
  }
  s.currentPlayerId = o.turn ?? "p0";
  s.turnNo = 5;
  return s;
}
