import type { Card, TablicGroup, TablicRules } from "@zandar/shared-types";

/**
 * Nošenje u Tabliću. Jedna odigrana karta nosi jednu ili više odvojenih grupa
 * karata sa stola; zbir svake grupe je jednak vrijednosti odigrane karte, a
 * svaka karta stola je u najviše jednoj grupi. As vrijedi 1 ili 11 — za kartu
 * na stolu bira se po grupi, a odigrani as ima jednu vrijednost u potezu
 * (odluka 7). Žandarov `capture.ts` se ne dira (HARD RULE 9).
 */

type ValueRules = Pick<TablicRules, "aceLow" | "aceHigh" | "jackValue" | "queenValue" | "kingValue">;
type PointRules = Pick<TablicRules, "honourPoints" | "bigTenPoints" | "smallTwoPoints">;

/** Moguće vrijednosti karte (as ima dvije). */
export function tablicCardValues(card: Card, rules: ValueRules): number[] {
  switch (card.rank) {
    case "A":
      return rules.aceLow === rules.aceHigh ? [rules.aceLow] : [rules.aceLow, rules.aceHigh];
    case "J":
      return [rules.jackValue];
    case "Q":
      return [rules.queenValue];
    case "K":
      return [rules.kingValue];
    default:
      return [Number(card.rank)];
  }
}

/** Bodovi jedne nošene karte: velika (10 ♦), mala (2 ♣), asovi, slike i desetke. */
export function tablicCardPoints(card: Card, rules: PointRules): number {
  if (card.rank === "10" && card.suit === "diamonds") return rules.bigTenPoints;
  if (card.rank === "2" && card.suit === "clubs") return rules.smallTwoPoints;
  if (card.rank === "A" || card.rank === "K" || card.rank === "Q" || card.rank === "J" || card.rank === "10") {
    return rules.honourPoints;
  }
  return 0;
}

/** Granica pretrage po pozivu (server je jedna nit; stvarni stolovi su mali). */
const MAX_NODES = 50_000;

/**
 * Podijeli `cards` u grupe sa zbirom `target`. Svaka karta mora biti u tačno
 * jednoj grupi. `null` = nemoguće.
 */
function partitionInto(cards: readonly Card[], target: number, rules: ValueRules): string[][] | null {
  const n = cards.length;
  if (n === 0) return [];
  const vals = cards.map((c) => tablicCardValues(c, rules));
  const used = new Array<boolean>(n).fill(false);
  const failed = new Set<string>();
  let nodes = 0;
  const key = () => used.map((u) => (u ? "1" : "0")).join("");

  const solve = (): string[][] | null => {
    const first = used.indexOf(false);
    if (first < 0) return [];
    const k = key();
    if (failed.has(k)) return null;
    // Grupe koje sadrže `first`, pa rekurzija na ostatak.
    const group: number[] = [first];
    used[first] = true;
    const tryFrom = (start: number, sum: number): string[][] | null => {
      if (++nodes > MAX_NODES) return null;
      if (sum === target) {
        const rest = solve();
        if (rest) return [group.map((i) => cards[i]!.id), ...rest];
        return null;
      }
      for (let j = start; j < n; j++) {
        if (used[j]) continue;
        for (const v of vals[j]!) {
          if (sum + v > target) continue;
          used[j] = true;
          group.push(j);
          const r = tryFrom(j + 1, sum + v);
          group.pop();
          used[j] = false;
          if (r) return r;
        }
      }
      return null;
    };
    let result: string[][] | null = null;
    for (const v of vals[first]!) {
      if (v > target) continue;
      result = tryFrom(first + 1, v);
      if (result) break;
    }
    used[first] = false;
    if (!result) failed.add(k);
    return result;
  };
  return solve();
}

/**
 * Da li se izabrane karte stola mogu nositi kartom `played`. Vraća grupe
 * (sa vrijednošću odigrane karte) ili `null`.
 */
export function tablicCaptureGroups(
  played: Card,
  selected: readonly Card[],
  rules: ValueRules,
): TablicGroup[] | null {
  if (selected.length === 0) return null;
  for (const value of tablicCardValues(played, rules)) {
    const parts = partitionInto(selected, value, rules);
    if (parts) return parts.map((cardIds) => ({ cardIds, value }));
  }
  return null;
}

/**
 * Vrijednosti karte koja bi jednim potezom očistila cijeli sto (tabla).
 * Bot po tome procjenjuje šta ostavlja protivniku.
 */
export function tablicClearValues(table: readonly Card[], rules: ValueRules): number[] {
  if (table.length === 0) return [];
  const max = Math.max(rules.aceHigh, rules.kingValue, rules.queenValue, rules.jackValue, 10);
  const out: number[] = [];
  for (let v = 1; v <= max; v++) if (partitionInto(table, v, rules)) out.push(v);
  return out;
}

export interface TablicCaptureOption {
  /** Sve nošene karte stola (unija grupa). */
  cardIds: string[];
  groups: TablicGroup[];
  /** Bodovi nošenih karata + odigrane karte. */
  points: number;
  /** Broj karata na gomili (nošene + odigrana). */
  cards: number;
  /** Nošenje čisti cijeli sto. */
  clears: boolean;
}

/** Sve grupe stola sa zbirom `target` (svaka kao skup indeksa). */
function groupsFor(table: readonly Card[], target: number, rules: ValueRules): number[][] {
  const vals = table.map((c) => tablicCardValues(c, rules));
  const out: number[][] = [];
  const seen = new Set<string>();
  const cur: number[] = [];
  let nodes = 0;
  const walk = (start: number, sum: number) => {
    if (++nodes > MAX_NODES) return;
    if (sum === target && cur.length > 0) {
      const k = cur.join(",");
      if (!seen.has(k)) {
        seen.add(k);
        out.push([...cur]);
      }
      return;
    }
    for (let j = start; j < table.length; j++) {
      for (const v of new Set(vals[j]!)) {
        if (sum + v > target) continue;
        cur.push(j);
        walk(j + 1, sum + v);
        cur.pop();
      }
    }
  };
  walk(0, 0);
  return out;
}

/**
 * Sva nošenja koja karta `played` ima na stolu: najveći skupovi odvojenih grupa
 * (ne može se dodati još jedna). Isti skup karata se javlja jednom. Poredano od
 * najboljeg: bodovi (+ tabla), pa broj karata. Prazno = karta samo ide na sto.
 */
export function tablicCaptureOptions(
  played: Card,
  table: readonly Card[],
  rules: ValueRules & PointRules & Pick<TablicRules, "tablaPoints">,
  limit = 64,
): TablicCaptureOption[] {
  const byKey = new Map<string, TablicCaptureOption>();
  const playedPoints = tablicCardPoints(played, rules);
  for (const value of new Set(tablicCardValues(played, rules))) {
    const groups = groupsFor(table, value, rules);
    if (groups.length === 0) continue;
    const used = new Array<boolean>(table.length).fill(false);
    const chosen: number[][] = [];
    let nodes = 0;
    const record = () => {
      const idx = chosen.flat().sort((a, b) => a - b);
      const k = idx.join(",");
      if (byKey.has(k)) return;
      const cards = idx.map((i) => table[i]!);
      byKey.set(k, {
        cardIds: cards.map((c) => c.id),
        groups: chosen.map((g) => ({ cardIds: g.map((i) => table[i]!.id), value })),
        points: playedPoints + cards.reduce((s, c) => s + tablicCardPoints(c, rules), 0),
        cards: cards.length + 1,
        clears: cards.length === table.length,
      });
    };
    const fits = (g: number[]) => g.every((i) => !used[i]);
    const walk = (from: number) => {
      if (++nodes > MAX_NODES || byKey.size >= limit * 4) return;
      let extended = false;
      for (let gi = from; gi < groups.length; gi++) {
        const g = groups[gi]!;
        if (!fits(g)) continue;
        extended = true;
        for (const i of g) used[i] = true;
        chosen.push(g);
        walk(gi + 1);
        chosen.pop();
        for (const i of g) used[i] = false;
      }
      // Najveći: nijedna grupa (ni ranija) više ne staje.
      if (!extended && chosen.length > 0 && !groups.some(fits)) record();
    };
    walk(0);
  }
  const score = (o: TablicCaptureOption) => o.points + (o.clears ? rules.tablaPoints : 0);
  return [...byKey.values()]
    .sort((a, b) => score(b) - score(a) || b.cards - a.cards)
    .slice(0, limit);
}

/** Najbolje nošenje karte ili `null` kad ništa ne nosi. */
export function tablicBestCapture(
  played: Card,
  table: readonly Card[],
  rules: ValueRules & PointRules & Pick<TablicRules, "tablaPoints">,
): TablicCaptureOption | null {
  return tablicCaptureOptions(played, table, rules, 1)[0] ?? null;
}
