import type {
  Card,
  TablicGamePayload,
  TablicHandResult,
  TablicRules,
  TablicTurnRecord,
} from "@zandar/shared-types";
import {
  tablicCaptureGroups,
  tablicCaptureOptions,
  tablicCardPoints,
  tablicCardValues,
  tablicTurnSteps,
  type TablicTurnStep,
} from "@zandar/game-core";

import { sr } from "@/lib/sr";

/**
 * Tablić sto (tabla `UI_Tablic`, docs/tablic-spec.md) — čista logika prikaza:
 * biranje nošenja (T2–T4), tekstovi, rezultat po stranama, obračun ruke i
 * plan priče poteza. Server je sudija; ovo samo pomaže igraču da složi potez
 * koji će server prihvatiti, istom funkcijom kojom ga server provjerava.
 */

type Rules = TablicRules;

/** Skup karata stola koje su izabrane za nošenje (id-jevi). */
export type TablicSelection = readonly string[];

const RANK_TITLE: Record<string, string> = { A: "As", J: "Žandar", Q: "Dama", K: "Kralj" };

/** „Dama", „As", „7" — ime karte u traci. */
export function tablicCardTitle(card: Pick<Card, "rank">): string {
  return RANK_TITLE[card.rank] ?? card.rank;
}

/** „13", „1 ili 11" — vrijednost karte za zbir. */
export function tablicValueLabel(card: Card, rules: Rules): string {
  return tablicCardValues(card, rules).join(" ili ");
}

/** Redoslijed u ruci: po vrijednosti (2 … 10, Ž, D, K, A), pa po boji. */
const SUIT_ORDER = { clubs: 0, diamonds: 1, hearts: 2, spades: 3 } as const;
export function sortTablicHand(cards: readonly Card[], rules: Rules): Card[] {
  const v = (c: Card) => (c.rank === "A" ? 100 : tablicCardValues(c, rules)[0]!);
  return [...cards].sort((a, b) => v(a) - v(b) || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]);
}

/** Najbolje nošenje karte (najviše bodova + tabla, pa karata) ili prazno. */
export function tablicSuggest(card: Card, table: readonly Card[], rules: Rules): string[] {
  return tablicCaptureOptions(card, table, rules, 1)[0]?.cardIds ?? [];
}

/** Grupe trenutnog izbora (za boje i brojeve); `null` = izbor nije ispravan. */
export function tablicSelectionGroups(
  card: Card,
  table: readonly Card[],
  rules: Rules,
  selection: TablicSelection,
): string[][] | null {
  if (selection.length === 0) return [];
  const chosen = table.filter((c) => selection.includes(c.id));
  if (chosen.length !== selection.length) return null;
  return tablicCaptureGroups(card, chosen, rules)?.map((g) => g.cardIds) ?? null;
}

/** Broj grupe (1, 2, 3 …) za svaku izabranu kartu stola. */
export function tablicGroupIndex(groups: readonly (readonly string[])[]): Map<string, number> {
  const out = new Map<string, number>();
  groups.forEach((g, i) => g.forEach((id) => out.set(id, i + 1)));
  return out;
}

export type TablicToggle =
  | { ok: true; selection: string[] }
  /** Karta ne ulazi ni u jedno nošenje ove karte — zadrhti (T3). */
  | { ok: false; reason: string };

/**
 * Dodir na kartu stola dok je karta iz ruke podignuta (T2/T3):
 * - izabrana → skida se cijela njena grupa;
 * - nova, a staje uz izbor → dodaje se najbolja grupa koja je sadrži;
 * - nova, a ne staje uz izbor → izbor postaje najbolje nošenje sa njom;
 * - ne ulazi ni u jedno nošenje → izbor ostaje, uz razlog.
 */
export function tablicToggle(
  card: Card,
  table: readonly Card[],
  rules: Rules,
  selection: TablicSelection,
  tappedId: string,
): TablicToggle {
  const tapped = table.find((c) => c.id === tappedId);
  if (!tapped) return { ok: true, selection: [...selection] };
  if (selection.includes(tappedId)) {
    const groups = tablicSelectionGroups(card, table, rules, selection) ?? [];
    const drop = new Set(groups.find((g) => g.includes(tappedId)) ?? [tappedId]);
    return { ok: true, selection: selection.filter((id) => !drop.has(id)) };
  }
  const options = tablicCaptureOptions(card, table, rules);
  const withIt = options.filter((o) => o.cardIds.includes(tappedId));
  if (withIt.length === 0) {
    return { ok: false, reason: sr.tablic.pick.notInSum(tablicCardTitle(tapped), tablicValueLabel(card, rules)) };
  }
  const chosen = new Set(selection);
  for (const o of withIt) {
    for (const g of o.groups) {
      if (!g.cardIds.includes(tappedId) || g.cardIds.some((id) => chosen.has(id))) continue;
      const next = [...selection, ...g.cardIds];
      if (tablicSelectionGroups(card, table, rules, next)) return { ok: true, selection: next };
    }
  }
  return { ok: true, selection: [...withIt[0]!.cardIds] };
}

export type TablicStrip = {
  kind: "capture" | "put";
  title: string;
  /** „8 + 5" po grupi, redom kao boje na stolu. */
  chips: string[];
  note: string | null;
  action: string;
};

/** Zbir grupe kako ga igrač broji: „8 + 5", „A(1) + 3 + 9". */
function groupText(ids: readonly string[], table: readonly Card[], value: number, rules: Rules): string {
  const cards = ids.map((id) => table.find((c) => c.id === id)).filter((c): c is Card => !!c);
  // As u grupi: vrijednost koja daje zbir (1 ili 11).
  const fixed = cards.filter((c) => c.rank !== "A").reduce((s, c) => s + tablicCardValues(c, rules)[0]!, 0);
  const aces = cards.filter((c) => c.rank === "A").length;
  const highAces = aces > 0 ? Math.round((value - fixed - aces * rules.aceLow) / (rules.aceHigh - rules.aceLow || 1)) : 0;
  let shown = 0;
  return cards
    .map((c) => {
      if (c.rank !== "A") return c.rank === "J" || c.rank === "Q" || c.rank === "K" ? tablicCardTitle(c)[0]! : c.rank;
      shown += 1;
      return `A(${shown <= highAces ? rules.aceHigh : rules.aceLow})`;
    })
    .join(" + ");
}

/** Traka nad rukom dok je karta podignuta (T2 nosi, T4 spusti). */
export function tablicStrip(
  card: Card,
  table: readonly Card[],
  rules: Rules,
  selection: TablicSelection,
  opts: { lastCardOfHand: boolean },
): TablicStrip {
  const name = tablicCardTitle(card);
  const groups = tablicSelectionGroups(card, table, rules, selection);
  if (!groups || groups.length === 0) {
    const could = tablicCaptureOptions(card, table, rules, 1).length > 0;
    return {
      kind: "put",
      title: could ? sr.tablic.pick.skip(name) : sr.tablic.pick.nothing(name),
      chips: [],
      note: sr.tablic.pick.putNote,
      action: sr.tablic.pick.put,
    };
  }
  const chosen = table.filter((c) => selection.includes(c.id));
  const value = tablicCaptureGroups(card, chosen, rules)![0]!.value;
  const points = tablicCardPoints(card, rules) + chosen.reduce((s, c) => s + tablicCardPoints(c, rules), 0);
  const clears = chosen.length === table.length;
  const tabla = clears && (rules.tablaOnLastCard || !opts.lastCardOfHand);
  return {
    kind: "capture",
    title: sr.tablic.pick.takes(name, value, chosen.length + 1, points, tabla),
    chips: groups.map((g) => groupText(g, table, value, rules)),
    note: clears && !tabla ? sr.tablic.pick.lastNoTabla : null,
    action: sr.tablic.pick.take,
  };
}

/**
 * Tuđe nošenje dok se priča (QA 10.12. P2): „Branko: Kralj nosi K + 6 + 3 + 5".
 * Spuštanje (bez grupa) nema natpis — karta na stolu govori sama.
 */
export function tablicTurnCaption(
  turn: Pick<TablicTurnRecord, "card" | "groups" | "captured">,
  rules: Rules,
  playerName: string,
): string | null {
  if (turn.groups.length === 0) return null;
  // Ista karta nosi istu („As nosi A", „Kralj nosi K"): bez zbira i bez (1)/(11).
  const sameRank = (g: { cardIds: string[] }) =>
    g.cardIds.length === 1 && turn.captured.find((c) => c.id === g.cardIds[0])?.rank === turn.card.rank;
  const short = turn.card.rank === "J" || turn.card.rank === "Q" || turn.card.rank === "K" ? tablicCardTitle(turn.card)[0]! : turn.card.rank;
  const values = [...new Set(turn.groups.filter((g) => !sameRank(g)).map((g) => g.value))];
  const title = tablicCardTitle(turn.card);
  const name = turn.card.rank === "A" && values.length === 1 ? `${title} (${values[0]})` : title;
  const groups = turn.groups.map((g) => (sameRank(g) ? short : groupText(g.cardIds, turn.captured, g.value, rules)));
  return sr.tablic.turnCaption(playerName, name, groups);
}

// ---------------------------------------------------------------- strane

export type TablicSideLine = {
  id: string;
  score: number;
  tablas: number;
  cards: number;
  handPoints: number;
  last: boolean;
};

/** [moja strana, druga strana] — u 2 na 2 par, u 1 na 1 igrač. */
export function tablicSides(state: Pick<TablicGamePayload, "sides" | "mySideId" | "lastCapturerSideId">): [TablicSideLine, TablicSideLine] {
  const line = (s: TablicGamePayload["sides"][number]): TablicSideLine => ({
    id: s.id,
    score: s.score,
    tablas: s.tablas,
    cards: s.capturedCount,
    handPoints: s.handPoints,
    last: state.lastCapturerSideId === s.id,
  });
  const mine = state.sides.find((s) => s.id === state.mySideId) ?? state.sides[0]!;
  const theirs = state.sides.find((s) => s.id !== mine.id) ?? mine;
  return [line(mine), line(theirs)];
}

/** Natpis druge strane u traci: ime protivnika (1 na 1) ili „VI" (2 na 2). */
export function tablicOtherLabel(state: Pick<TablicGamePayload, "rules" | "players" | "myPlayerId">): string {
  if (state.rules.playerCount === 4) return sr.tablic.score.vi;
  return state.players.find((p) => p.id !== state.myPlayerId)?.displayName ?? sr.tablic.score.vi;
}

export function tablicPhaseLabel(state: Pick<TablicGamePayload, "phase" | "handNo">): string {
  if (state.phase === "match_finished" || state.phase === "abandoned") return sr.tablic.phase.matchEnd;
  if (state.phase === "hand_complete") return sr.tablic.phase.handEnd;
  return sr.tablic.phase.hand(state.handNo);
}

// ---------------------------------------------------------------- obračun

export type TablicHandRowView = {
  label: string;
  sub: string;
  mine: string;
  theirs: string;
  kind?: "sum" | "total";
};

const signed = (n: number) => (n > 0 ? `+${n}` : "—");

/** Obračun ruke (T9): karte, slike/asevi/desetke, 10 ♦, 2 ♣, table, zbir, ukupno. */
export function tablicHandTable(result: TablicHandResult, mySideId: string | null, rules: Rules): TablicHandRowView[] {
  const mine = result.rows.find((r) => r.sideId === mySideId) ?? result.rows[0]!;
  const theirs = result.rows.find((r) => r.sideId !== mine.sideId) ?? mine;
  const s = sr.tablic.summary;
  return [
    { label: s.cards, sub: s.cardsSub(mine.cards, theirs.cards, rules.mostCardsPoints), mine: signed(mine.mostCards), theirs: signed(theirs.mostCards) },
    { label: s.honours, sub: s.perOne(rules.honourPoints), mine: signed(mine.honours), theirs: signed(theirs.honours) },
    { label: s.bigTen, sub: s.points(rules.bigTenPoints), mine: signed(mine.bigTen), theirs: signed(theirs.bigTen) },
    { label: s.smallTwo, sub: s.points(rules.smallTwoPoints), mine: signed(mine.smallTwo), theirs: signed(theirs.smallTwo) },
    { label: s.tablas, sub: s.perOne(rules.tablaPoints), mine: signed(mine.tablas), theirs: signed(theirs.tablas) },
    { label: s.hand, sub: "", mine: String(mine.points), theirs: String(theirs.points), kind: "sum" },
    {
      label: s.total,
      sub: `${mine.scoreBefore} + ${mine.points} · ${theirs.scoreBefore} + ${theirs.points}`,
      mine: String(mine.scoreAfter),
      theirs: String(theirs.scoreAfter),
      kind: "total",
    },
  ];
}

export function progressPercent(score: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((score / target) * 100)));
}

// ---------------------------------------------------------------- priča poteza

export type TablicBeatStage = TablicTurnStep["kind"];

export type TablicBeatPlan = {
  key: string;
  turn: TablicTurnRecord;
  /** Sto prije poteza (karte koje su stajale dok je karta letjela). */
  before: Card[];
  steps: { kind: TablicBeatStage; at: number; ms: number }[];
  total: number;
};

/** Ključ poteza — isti potez se priča jednom. */
export const tablicTurnKey = (t: Pick<TablicTurnRecord, "handNo" | "turnNo">) => `${t.handNo}:${t.turnNo}`;

/**
 * Plan priče zadnjeg poteza: isti koraci kojima server odgađa sat sljedećeg
 * igrača (`tablicTurnSteps`). `prevTable` je sto iz prethodnog stanja ako ga
 * klijent ima; inače se sastavlja iz zapisa poteza.
 */
export function tablicBeatPlan(
  state: Pick<TablicGamePayload, "lastTurn" | "table" | "pace" | "rules">,
  prevTable: readonly Card[] | null,
): TablicBeatPlan | null {
  const turn = state.lastTurn;
  if (!turn) return null;
  const after = turn.leftoverSideId !== null || turn.leftover.length > 0 ? turn.leftover : state.table;
  const rebuilt = [...after.filter((c) => c.id !== turn.card.id), ...turn.captured];
  const ids = new Set(rebuilt.map((c) => c.id));
  // Prethodni sto drži raspored karata; koristi se samo ako je to stvarno taj sto.
  const before =
    prevTable && prevTable.length === rebuilt.length && prevTable.every((c) => ids.has(c.id)) ? [...prevTable] : rebuilt;
  const raw = tablicTurnSteps(turn, state.pace, { players: state.rules.playerCount, handSize: state.rules.handSize });
  let at = 0;
  const steps = raw.map((s) => {
    const out = { kind: s.kind, at, ms: s.ms };
    at += s.ms;
    return out;
  });
  return { key: tablicTurnKey(turn), turn, before, steps, total: at };
}

/** Faza priče u trenutku `elapsed` (ms od početka); `null` = priča gotova. */
export function tablicBeatStageAt(plan: TablicBeatPlan, elapsed: number): TablicBeatStage | null {
  for (const s of plan.steps) if (elapsed < s.at + s.ms) return s.kind;
  return null;
}

// ---------------------------------------------------------------- ostalo

/** Uputa nad rukom kad nijedna karta nije podignuta. */
export function tablicTurnText(
  state: Pick<TablicGamePayload, "phase" | "currentPlayerId" | "myPlayerId" | "players" | "table">,
  opts: { offline: boolean; interrupted: boolean },
): { text: string; active: boolean } | null {
  if (opts.offline) return { text: sr.tablic.hint.offline, active: false };
  if (state.phase !== "playing" || opts.interrupted || !state.currentPlayerId) return null;
  if (state.currentPlayerId === state.myPlayerId) {
    return { text: state.table.length === 0 ? sr.tablic.hint.emptyTable : sr.tablic.hint.yourTurn, active: true };
  }
  const name = state.players.find((p) => p.id === state.currentPlayerId)?.displayName ?? "";
  return { text: sr.tablic.hint.waiting(name), active: false };
}

/** Kratak opis stola za prijavu greške. */
export function tablicReportContext(state: Pick<TablicGamePayload, "rules" | "handNo" | "turnNo" | "phase">): string {
  return `tablic ${state.rules.playerCount}P do ${state.rules.targetScore} · ruka ${state.handNo} · potez ${state.turnNo} · ${state.phase}`;
}
