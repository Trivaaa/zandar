import type { Rank, RemiCard, RemiGameState, RemiRules, Suit } from "@zandar/shared-types";
import { createRemiDeck, remiDeckSize } from "./cards";
import { classifyMeld } from "./melds";
import { createRemiRules } from "./config";
import { createRemiMatch, remiCardIds } from "./match";

/** Samo za testove: „7H" = sedmica srca, „7H'" = drugi primjerak, „Jk"/„Jk2" = džoker. */
const SUIT: Record<string, Suit> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };

export function c(s: string): RemiCard {
  if (s.startsWith("Jk")) return { id: `joker-${s.slice(2) || "1"}`, joker: true };
  const second = s.endsWith("'");
  const t = second ? s.slice(0, -1) : s;
  const suit = SUIT[t.at(-1)!]!;
  const rank = t.slice(0, -1) as Rank;
  return { id: `${suit}-${rank}-${second ? "b" : "a"}`, joker: false, suit, rank };
}

export const cs = (s: string): RemiCard[] => (s ? s.split(" ").map(c) : []);
export const ids = (s: string): string[] => cs(s).map((x) => x.id);

export interface Setup {
  players?: 2 | 3 | 4;
  rules?: Partial<Omit<RemiRules, "playerCount">>;
  /** Ruke po igraču p0, p1, … */
  hands: string[];
  /** Na potezu (podrazumijevano p0). */
  turn?: string;
  step?: "draw" | "commit";
  opened?: string[];
  pile?: string;
  melds?: [owner: string, cards: string][];
  /** Gornje karte špila. */
  deck?: string;
  /** Zadrži samo ovoliko karata u špilu (ostatak ide na dno gomile). */
  deckSize?: number;
}

/** Stanje usred ruke: zadate karte su gdje treba, ostatak je u špilu. Uvijek cijeli špil. */
export function setup(o: Setup): RemiGameState {
  const n = o.players ?? 2;
  const rules = createRemiRules(n, o.rules);
  const s = createRemiMatch({
    roomId: "r",
    matchId: "m",
    playerIds: Array.from({ length: n }, (_, i) => `p${i}`),
    rules,
    rng: () => 0,
    dealerId: "p0",
  });
  s.seats.forEach((seat, i) => {
    seat.hand = cs(o.hands[i] ?? "");
    seat.opened = o.opened?.includes(seat.playerId) ?? false;
  });
  s.melds = (o.melds ?? []).map(([ownerId, cards], i) => {
    const shape = classifyMeld(cs(cards), rules);
    if (!shape) throw new Error(`testkit: nije kombinacija ${cards}`);
    return { ...shape, id: `m${i + 1}`, ownerId };
  });
  s.nextMeldNo = s.melds.length + 1;
  s.pile = cs(o.pile ?? "");
  const top = cs(o.deck ?? "");
  const used = new Set(
    [...s.seats.flatMap((x) => x.hand), ...s.melds.flatMap((m) => m.slots.map((x) => x.card)), ...s.pile, ...top].map(
      (x) => x.id,
    ),
  );
  s.deck = [...top, ...createRemiDeck(rules).filter((x) => !used.has(x.id))];
  if (o.deckSize !== undefined) s.pile = [...s.deck.splice(o.deckSize), ...s.pile];
  const all = remiCardIds(s);
  if (all.length !== remiDeckSize(rules) || new Set(all).size !== all.length) {
    throw new Error("testkit: ista karta na dva mjesta");
  }
  s.currentPlayerId = o.turn ?? "p0";
  s.step = o.step ?? "commit";
  s.turnNo = 5;
  return s;
}
