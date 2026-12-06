import { applyRemiOps, classifyRemiMeld, remiViewContext, validateRemiCommit, type RemiCommitError } from "@zandar/game-core";
import type { RemiCard, RemiCommit, RemiMeld, RemiOp, RemiNaturalCard, RemiPlayerView, RemiRules } from "@zandar/shared-types";

/**
 * Nacrt mog poteza: lokalan dok karta nije bačena, pa „Vrati potez" ne treba
 * server. Važi za jedan potez (`key`), a ne za jednu verziju stanja — reakcija
 * ili ponovna pretplata ga ne smiju obrisati. Sve provjerava ISTA funkcija kao
 * na serveru; server je i dalje sudija. Čisto, testirano.
 */
export interface RemiDraft {
  key: string;
  takePile: boolean;
  ops: RemiOp[];
  selected: string[];
  /** Karte poslate na bacanje, dok server ne odgovori. */
  discarding: string[];
  history?: Pick<RemiDraft, "takePile" | "ops">[];
}

/** Jedna radnja korisnika = jedan korak, čak i kad doloži više karata. */
export function rememberDraft(before: RemiDraft, after: RemiDraft): RemiDraft {
  return { ...after, history: [...(before.history ?? []), { takePile: before.takePile, ops: before.ops }] };
}

export function undoDraftStep(d: RemiDraft): RemiDraft {
  const previous = d.history?.at(-1);
  return previous ? { ...d, ...previous, selected: [], discarding: [], history: d.history!.slice(0, -1) } : d;
}

export const draftKey = (v: Pick<RemiPlayerView, "matchId" | "dealNo" | "turnNo">) =>
  `${v.matchId}:${v.dealNo}:${v.turnNo}`;

export function emptyDraft(v: Pick<RemiPlayerView, "matchId" | "dealNo" | "turnNo">): RemiDraft {
  return { key: draftKey(v), takePile: false, ops: [], selected: [], discarding: [] };
}

export interface RemiDraftView {
  hand: RemiCard[];
  /** Kombinacije na stolu, uključujući moja doložavanja i zamjene. */
  melds: RemiMeld[];
  /** Moje nove kombinacije ovog poteza. */
  staged: RemiMeld[];
  openingSum: number;
  opened: boolean;
  /** Karta sa gomile u ruci koja mora na sto prije bacanja. */
  pileMustUse: string | null;
  swappedJokers: string[];
}

export function viewDraft(v: RemiPlayerView, d: RemiDraft): RemiDraftView {
  const ctx = remiViewContext(v);
  const r = applyRemiOps(ctx, d.takePile, d.ops);
  if (!r.ok) {
    return {
      hand: v.myCards,
      melds: v.melds,
      staged: [],
      openingSum: 0,
      opened: v.myOpened,
      pileMustUse: null,
      swappedJokers: [],
    };
  }
  const pileId = r.pileCard?.id ?? null;
  const must = v.rules.pileTakeMustUse === "always" || !v.myOpened;
  const gone = new Set(d.discarding);
  return {
    hand: r.hand.filter((c) => !gone.has(c.id)),
    melds: r.melds.slice(0, v.melds.length),
    staged: r.melds.slice(v.melds.length),
    openingSum: r.openingSum,
    opened: r.opened,
    pileMustUse: pileId && must && r.hand.some((c) => c.id === pileId) ? pileId : null,
    swappedJokers: r.swappedJokers.filter((id) => r.hand.some((c) => c.id === id)),
  };
}

/** Precizniji razlog za igrača kad motor odbije kombinaciju ili bacanje (prijava 20261206-175439). */
export type RemiDraftReason =
  | "MELD_TOO_FEW"
  | "MELD_JOKERS"
  | "MELD_FEW_NATURALS"
  | "MELD_MIXED"
  | "MELD_SET_SUIT"
  | "MELD_SET_SIZE"
  | "MELD_RUN_DUPLICATE"
  | "MELD_RUN_GAP"
  | "DISCARD_MELD_FIRST"
  | "DISCARD_ONE";

export type DraftStep = { ok: true; draft: RemiDraft } | { ok: false; error: RemiCommitError | RemiDraftReason };

const runPos = (c: RemiNaturalCard, aceHigh: boolean) =>
  c.rank === "A" ? (aceHigh ? 14 : 1) : RANK_ORDER.indexOf(c.rank) + 1;

/**
 * Zašto izabrane karte nisu kombinacija. Samo objašnjava; da li jesu, odlučuje
 * `classifyRemiMeld` (isti motor kao server). `INVALID_MELD` = nema boljeg razloga.
 */
export function meldReason(
  cards: readonly RemiCard[],
  rules: Pick<RemiRules, "maxJokersPerMeld" | "minNaturalsPerMeld" | "aceHigh">,
): RemiDraftReason | "INVALID_MELD" {
  if (cards.length < 3) return "MELD_TOO_FEW";
  const naturals = cards.filter((c): c is RemiNaturalCard => !c.joker);
  const jokers = cards.length - naturals.length;
  if (jokers > rules.maxJokersPerMeld) return "MELD_JOKERS";
  if (naturals.length < Math.max(1, rules.minNaturalsPerMeld)) return "MELD_FEW_NATURALS";
  const first = naturals[0]!;
  if (naturals.every((c) => c.rank === first.rank)) {
    if (new Set(naturals.map((c) => c.suit)).size !== naturals.length) return "MELD_SET_SUIT";
    if (cards.length > 4) return "MELD_SET_SIZE";
    return "INVALID_MELD";
  }
  if (!naturals.every((c) => c.suit === first.suit)) return "MELD_MIXED";
  if (new Set(naturals.map((c) => c.rank)).size !== naturals.length) return "MELD_RUN_DUPLICATE";
  const gaps = (aceHigh: boolean) => {
    const pos = naturals.map((c) => runPos(c, aceHigh));
    return Math.max(...pos) - Math.min(...pos) + 1 - pos.length;
  };
  const missing = Math.min(gaps(false), rules.aceHigh ? gaps(true) : Infinity);
  return missing > jokers ? "MELD_RUN_GAP" : "INVALID_MELD";
}

function tryOps(v: RemiPlayerView, d: RemiDraft, ops: RemiOp[]): DraftStep {
  const r = applyRemiOps(remiViewContext(v), d.takePile, ops);
  return r.ok ? { ok: true, draft: rememberDraft(d, { ...d, ops, selected: [] }) } : { ok: false, error: r.error };
}

/** „Spusti": izabrane karte kao nova kombinacija. */
export function draftMeld(v: RemiPlayerView, d: RemiDraft): DraftStep {
  const r = tryOps(v, d, [...d.ops, { type: "meld", cardIds: d.selected }]);
  if (r.ok || r.error !== "INVALID_MELD") return r;
  const hand = viewDraft(v, d).hand;
  const cards = d.selected.map((id) => hand.find((c) => c.id === id)).filter((c): c is RemiCard => !!c);
  return { ok: false, error: meldReason(cards, v.rules) };
}

/** Koji `meld` korak je napravio kombinaciju iz trake. */
function stagedOpIndex(v: RemiPlayerView, d: RemiDraft, meldId: string): number {
  const no = Number(meldId.slice(1)) - (v.melds.length + 1);
  let seen = -1;
  return d.ops.findIndex((op) => op.type === "meld" && ++seen === no);
}

/** Izabrane karte na kombinaciju: iz trake se proširi ona sama, na stolu se doloži. */
export function draftOnto(v: RemiPlayerView, d: RemiDraft, meldId: string): DraftStep {
  const at = stagedOpIndex(v, d, meldId);
  if (at >= 0) {
    const op = d.ops[at] as Extract<RemiOp, { type: "meld" }>;
    const ops = d.ops.map((o, i) => (i === at ? { ...op, cardIds: [...op.cardIds, ...d.selected] } : o));
    return tryOps(v, d, ops);
  }
  // Više karata odjednom (9 i 10 na 6-7-8): probaj redom dok ima napretka.
  let left = [...d.selected];
  let cur: RemiDraft = d;
  let last: RemiCommitError | RemiDraftReason = "INVALID_LAYOFF";
  while (left.length > 0) {
    let moved = false;
    for (const id of left) {
      const r = tryOps(v, cur, [...cur.ops, { type: "layoff", meldId, cardId: id }]);
      if (r.ok) {
        cur = r.draft;
        left = left.filter((x) => x !== id);
        moved = true;
        break;
      }
      last = r.error;
    }
    if (!moved) return { ok: false, error: last };
  }
  return { ok: true, draft: rememberDraft(d, cur) };
}

/** Jedna izabrana karta na džokera u kombinaciji: zamjena. */
export function draftSwap(v: RemiPlayerView, d: RemiDraft, meldId: string): DraftStep {
  const id = d.selected[0];
  if (d.selected.length !== 1 || !id) return { ok: false, error: "INVALID_SWAP" };
  return tryOps(v, d, [...d.ops, { type: "swap", meldId, cardId: id }]);
}

/** Kombinacija iz trake nazad u ruku. Koraci koji bez nje više ne prolaze se skidaju. */
export function draftUnmeld(v: RemiPlayerView, d: RemiDraft, meldId: string): RemiDraft {
  const at = stagedOpIndex(v, d, meldId);
  if (at < 0) return d;
  const ops: RemiOp[] = [];
  d.ops.forEach((op, i) => {
    if (i === at) return;
    if (applyRemiOps(remiViewContext(v), d.takePile, [...ops, op]).ok) ops.push(op);
  });
  return rememberDraft(d, { ...d, ops, selected: [] });
}

/** Koje kombinacije primaju SVE izabrane karte (osvjetljavaju se). */
export function draftTargets(v: RemiPlayerView, d: RemiDraft, melds: readonly RemiMeld[]): Set<string> {
  return new Set(draftTargetActions(v, d, melds).keys());
}

export type RemiTargetAction = "add" | "swap" | "both";

/** Oznake koriste iste provjere kao potez, uključujući privremene kombinacije. */
export function draftTargetActions(v: RemiPlayerView, d: RemiDraft, melds: readonly RemiMeld[]): Map<string, RemiTargetAction> {
  const out = new Map<string, RemiTargetAction>();
  if (d.selected.length === 0) return out;
  for (const m of melds) {
    const add = draftOnto(v, d, m.id).ok;
    const swap = draftSwap(v, d, m.id).ok;
    if (add || swap) out.set(m.id, add && swap ? "both" : swap ? "swap" : "add");
  }
  return out;
}

/** Precizniji razlog samo nakon što motor odbije potez; zabrane otvaranja imaju prednost. */
export function draftTargetError(v: RemiPlayerView, d: RemiDraft, m: RemiMeld, fallback: string): string {
  if (fallback !== "INVALID_LAYOFF" && fallback !== "INVALID_SWAP") return fallback;
  const hand = viewDraft(v, d).hand;
  const cards = d.selected.map((id) => hand.find((c) => c.id === id));
  if (cards.length !== 1 || !cards[0] || cards[0].joker) return fallback;
  const card = cards[0];
  if (m.kind === "set") {
    if (m.slots.length === 4 && m.slots.every((s) => !s.card.joker)) return "SET_FULL";
    if (card.rank !== m.rank) return "SET_WRONG_RANK";
    if (m.slots.some((s) => !s.card.joker && s.card.suit === card.suit)) return "SET_DUPLICATE_SUIT";
    if (m.slots.some((s) => s.card.joker) && m.slots.filter((s) => !s.card.joker).length < 3) return "SET_JOKER_FOURTH";
    if (m.slots.length === 4) return "SET_FULL";
  } else {
    if (card.suit !== m.suit) return "RUN_WRONG_SUIT";
    return "RUN_POSITION";
  }
  return fallback;
}

/** Izbor za bacanje: jedna karta, ili džoker + jedna (džoker ide ispod, odluka 10). */
export function discardOrder(hand: readonly RemiCard[], selected: readonly string[]): string[] {
  const cards = selected.map((id) => hand.find((c) => c.id === id)).filter((c): c is RemiCard => !!c);
  return [...cards.filter((c) => c.joker), ...cards.filter((c) => !c.joker)].map((c) => c.id);
}

export type CommitCheck =
  | { ok: true; commit: RemiCommit; closes: boolean }
  | { ok: false; error: RemiCommitError | RemiDraftReason | "NOTHING_SELECTED" };

/** Može li se potez završiti bacanjem izabranih karata; `error` je razlog za igrača. */
export function checkCommit(v: RemiPlayerView, d: RemiDraft): CommitCheck {
  const view = viewDraft(v, d);
  if (d.selected.length === 0) return { ok: false, error: "NOTHING_SELECTED" };
  const commit: RemiCommit = { takePile: d.takePile, ops: d.ops, discard: discardOrder(view.hand, d.selected) };
  const r = validateRemiCommit(remiViewContext(v), commit);
  if (r.ok) return { ok: true, commit, closes: r.closed !== null };
  // Više karata na „Baci": igrač je najčešće htio spustiti kombinaciju.
  const picked = d.selected.map((id) => view.hand.find((c) => c.id === id)).filter((c): c is RemiCard => !!c);
  if (r.error === "INVALID_DISCARD" && (picked.length >= 3 || (picked.length === 2 && picked.every((c) => !c.joker)))) {
    return { ok: false, error: picked.length >= 3 && classifyRemiMeld(picked, v.rules) ? "DISCARD_MELD_FIRST" : "DISCARD_ONE" };
  }
  return { ok: false, error: r.error };
}

// ── redoslijed ruke ─────────────────────────────────────────────────────────

const SUIT_ORDER = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 } as const;
const RANK_ORDER = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export type SortMode = "suit" | "rank";

/** „Složi": po boji pa broju, ili po broju pa boji; džokeri na kraju. */
export function sortRemiHand(hand: readonly RemiCard[], mode: SortMode): string[] {
  const key = (c: RemiCard): [number, number] => {
    if (c.joker) return [99, 99];
    const s = SUIT_ORDER[c.suit];
    const r = RANK_ORDER.indexOf(c.rank);
    return mode === "suit" ? [s, r] : [r, s];
  };
  return [...hand]
    .sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1] || a.id.localeCompare(b.id))
    .map((c) => c.id);
}

/** Ruka po zapamćenom redoslijedu; nova karta ide na desni kraj, da se vidi. */
export function orderHand(hand: readonly RemiCard[], order: readonly string[]): RemiCard[] {
  const at = new Map(order.map((id, i) => [id, i]));
  return hand
    .map((c, i) => ({ c, k: at.get(c.id) ?? 1000 + i }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.c);
}

/** Pomjeri kartu na mjesto `to` u vidljivoj ruci. */
export function moveInHand(visible: readonly string[], id: string, to: number): string[] {
  const rest = visible.filter((x) => x !== id);
  return [...rest.slice(0, to), id, ...rest.slice(to)];
}
