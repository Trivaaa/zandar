import { classifyRemiMeld } from "@zandar/game-core";
import type { RemiGameState } from "@zandar/shared-types";

/** Ponovljiv dev scenario: duplikati, dvije završene grupe, džoker i otvaranje. */
export function remiClarityPreview(input: RemiGameState): RemiGameState {
  const s = structuredClone(input);
  const pool = [...s.deck, ...s.seats.flatMap((seat) => seat.hand)];
  const take = (key: string) => {
    const at = pool.findIndex((c) => c.joker ? key === "joker" : `${c.rank}-${c.suit}` === key);
    if (at < 0) throw new Error(`Nedostaje karta scenarija: ${key}`);
    return pool.splice(at, 1)[0]!;
  };
  const hands = ["Q-spades", "Q-diamonds", "Q-clubs", "J-hearts", "J-diamonds", "J-spades", "8-clubs", "8-diamonds", "8-spades", "10-clubs", "10-clubs", "6-spades", "2-hearts", "A-spades"];
  s.seats[0]!.hand = hands.map(take);
  const groups = [
    ["7-spades", "7-hearts", "7-diamonds", "7-clubs"],
    ["9-spades", "9-hearts", "9-diamonds", "9-clubs"],
    ["6-hearts", "6-diamonds", "6-clubs", "joker"],
    ["2-diamonds", "3-diamonds", "4-diamonds", "5-diamonds"],
  ];
  s.melds = groups.map((keys, i) => {
    const shape = classifyRemiMeld(keys.map(take), s.rules);
    if (!shape) throw new Error("Neispravna kombinacija scenarija");
    return { ...shape, id: `m${i + 1}`, ownerId: s.seats[1]!.playerId };
  });
  s.pile = [take("8-hearts")];
  for (const seat of s.seats.slice(1)) {
    seat.hand = pool.splice(0, 8);
    seat.opened = true;
  }
  s.deck = pool;
  s.currentPlayerId = s.seats[0]!.playerId;
  s.turnNo = 2;
  s.step = "draw";
  s.nextMeldNo = 5;
  return s;
}
