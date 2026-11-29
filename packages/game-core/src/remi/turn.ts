import type {
  RemiCard,
  RemiCommit,
  RemiMeld,
  RemiMeldShape,
  RemiOp,
  RemiRules,
  RemiTurnEvent,
} from "@zandar/shared-types";
import { classifyMeld, layoffMeld, meldValue, swapMeldJoker } from "./melds";

/** Sve što treba za provjeru poteza — isto iz stanja (server) i iz pogleda (klijent, bot). */
export interface RemiTurnContext {
  rules: RemiRules;
  playerId: string;
  hand: readonly RemiCard[];
  opened: boolean;
  melds: readonly RemiMeld[];
  pileTop: RemiCard | null;
  /** Još nije vukao, pa smije uzeti sa gomile. */
  canTakePile: boolean;
  nextMeldNo: number;
}

export type RemiCommitError =
  | "PILE_NOT_AVAILABLE"
  | "CARD_NOT_IN_HAND"
  | "INVALID_MELD"
  | "MELD_NOT_FOUND"
  | "INVALID_LAYOFF"
  | "INVALID_SWAP"
  | "NOT_OPENED"
  | "OPENING_BELOW_MIN"
  | "PILE_CARD_NOT_USED"
  | "SWAPPED_JOKER_NOT_USED"
  | "INVALID_DISCARD"
  | "JOKER_DISCARD";

export interface RemiDraftResult {
  ok: true;
  hand: RemiCard[];
  melds: RemiMeld[];
  opened: boolean;
  openedNow: boolean;
  openingSum: number;
  events: RemiTurnEvent[];
  nextMeldNo: number;
  pileCard: RemiCard | null;
  swappedJokers: string[];
}

export interface RemiTurnFail {
  ok: false;
  error: RemiCommitError;
  /** Korak koji ne prolazi. */
  opIndex?: number;
}

function shapeOf(m: RemiMeld): RemiMeldShape {
  return m.kind === "run"
    ? { kind: "run", suit: m.suit, slots: m.slots }
    : { kind: "set", rank: m.rank, slots: m.slots };
}

/** Primijeni korake bez bacanja. Klijent ovim crta nacrt i brojač, server provjerava. */
export function applyRemiOps(
  ctx: RemiTurnContext,
  takePile: boolean,
  ops: readonly RemiOp[],
): RemiDraftResult | RemiTurnFail {
  const { rules } = ctx;
  if (takePile && (!ctx.canTakePile || !ctx.pileTop)) return { ok: false, error: "PILE_NOT_AVAILABLE" };
  const pileCard = takePile ? ctx.pileTop : null;
  let hand = pileCard ? [...ctx.hand, pileCard] : [...ctx.hand];
  const melds = [...ctx.melds];
  const events: RemiTurnEvent[] = [];
  const swappedJokers: string[] = [];
  let nextMeldNo = ctx.nextMeldNo;
  let openingSum = 0;

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]!;
    const fail = (error: RemiCommitError): RemiTurnFail => ({ ok: false, error, opIndex: i });

    if (op.type === "meld") {
      const ids = new Set(op.cardIds);
      const cards = hand.filter((c) => ids.has(c.id));
      if (cards.length !== op.cardIds.length) return fail("CARD_NOT_IN_HAND");
      const shape = classifyMeld(cards, rules);
      if (!shape) return fail("INVALID_MELD");
      hand = hand.filter((c) => !ids.has(c.id));
      const id = `m${nextMeldNo++}`;
      melds.push({ ...shape, id, ownerId: ctx.playerId });
      if (!ctx.opened) openingSum += meldValue(shape);
      events.push({ type: "meld", meldId: id, shape });
      continue;
    }

    // Doložavanje i zamjena: tek poslije otvaranja, ili u istom potezu kad je prag položen (P-13).
    if (!ctx.opened && !(rules.layoffInOpeningTurn && openingSum >= rules.openingMin)) return fail("NOT_OPENED");
    const card = hand.find((c) => c.id === op.cardId);
    if (!card) return fail("CARD_NOT_IN_HAND");
    const k = melds.findIndex((m) => m.id === op.meldId);
    if (k < 0) return fail("MELD_NOT_FOUND");
    const meld = melds[k]!;
    hand = hand.filter((c) => c.id !== card.id);

    if (op.type === "layoff") {
      const shape = layoffMeld(shapeOf(meld), card, rules, op.end);
      if (!shape) return fail("INVALID_LAYOFF");
      melds[k] = { ...shape, id: meld.id, ownerId: meld.ownerId };
      events.push({ type: "layoff", meldId: meld.id, card, shape });
    } else {
      const r = swapMeldJoker(shapeOf(meld), card);
      if (!r) return fail("INVALID_SWAP");
      melds[k] = { ...r.shape, id: meld.id, ownerId: meld.ownerId };
      hand.push(r.joker);
      swappedJokers.push(r.joker.id);
      events.push({ type: "swap", meldId: meld.id, card, joker: r.joker, shape: r.shape });
    }
  }

  const openedNow = !ctx.opened && events.length > 0;
  return {
    ok: true,
    hand,
    melds,
    opened: ctx.opened || openedNow,
    openedNow,
    openingSum,
    events,
    nextMeldNo,
    pileCard,
    swappedJokers,
  };
}

/** Smiju li se `cardIds` baciti iz `hand`; `null` = smiju (odluka 10, P-26). */
export function remiDiscardError(
  hand: readonly RemiCard[],
  cardIds: readonly string[],
  rules: Pick<RemiRules, "jokerDiscard">,
): RemiCommitError | null {
  const cards = cardIds.map((id) => hand.find((c) => c.id === id));
  if (cards.length === 0 || cards.length > 2 || new Set(cardIds).size !== cardIds.length || cards.some((c) => !c)) {
    return "INVALID_DISCARD";
  }
  const jokers = cards.filter((c) => c!.joker).length;
  if (jokers === 0) return cards.length === 1 ? null : "INVALID_DISCARD";
  if (cards.length === 1) {
    // Bez ijedne prave karte u ruci nema drugog bacanja (i zadnja karta pri zatvaranju).
    return rules.jokerDiscard === "free" || hand.every((c) => c.joker) ? null : "JOKER_DISCARD";
  }
  if (rules.jokerDiscard !== "with_card") return "JOKER_DISCARD";
  // Sahranjivanje: džoker ispod, prava karta na vrhu.
  return jokers === 1 && !cards[1]!.joker ? null : "INVALID_DISCARD";
}

export interface RemiCommitOk extends RemiDraftResult {
  discarded: RemiCard[];
  closed: "normal" | "hand" | null;
}

/** Cijeli potez: koraci + bacanje. Ista funkcija na serveru, klijentu i botu. */
export function validateRemiCommit(ctx: RemiTurnContext, commit: RemiCommit): RemiCommitOk | RemiTurnFail {
  const d = applyRemiOps(ctx, commit.takePile, commit.ops);
  if (!d.ok) return d;
  const { rules } = ctx;
  if (d.openedNow && d.openingSum < rules.openingMin) return { ok: false, error: "OPENING_BELOW_MIN" };

  if (d.pileCard && d.hand.some((c) => c.id === d.pileCard!.id)) {
    const must = rules.pileTakeMustUse === "always" || !ctx.opened;
    if (must || commit.discard.includes(d.pileCard.id)) return { ok: false, error: "PILE_CARD_NOT_USED" };
  }
  if (rules.swappedJokerMustUse && d.hand.some((c) => d.swappedJokers.includes(c.id))) {
    return { ok: false, error: "SWAPPED_JOKER_NOT_USED" };
  }
  const bad = remiDiscardError(d.hand, commit.discard, rules);
  if (bad) return { ok: false, error: bad };

  const discarded = commit.discard.map((id) => d.hand.find((c) => c.id === id)!);
  const hand = d.hand.filter((c) => !commit.discard.includes(c.id));
  if (hand.length === 0 && !d.opened) return { ok: false, error: "INVALID_DISCARD" };
  const closed = hand.length > 0 ? null : d.openedNow ? "hand" : "normal";
  return { ...d, hand, discarded, closed };
}
