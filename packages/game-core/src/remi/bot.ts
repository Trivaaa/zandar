import type { RemiAction, RemiCard, RemiCommit, RemiMeld, RemiOp, RemiPlayerView, RemiRules } from "@zandar/shared-types";
import { REMI_SUITS, cardPenalty, isNatural, rankNo } from "./cards";
import { classifyMeld, layoffMeld, meldValue, swapMeldJoker } from "./melds";
import { applyRemiOps, validateRemiCommit, type RemiTurnContext } from "./turn";
import { remiViewContext } from "./view";

/** Težine bota — HARD RULE 7, podešavaju se ovdje i provjeravaju simulacijom. */
export interface RemiBotConfig {
  /** Vjerovatnoća da otvori čim može (inače čeka krug). */
  openP: number;
  /** Vjerovatnoća da uzme kartu sa gomile kad mu koristi. */
  takePileP: number;
  /** Vjerovatnoća nasumičnog izbora među prve tri karte za bacanje. */
  sloppyDiscardP: number;
  /** Koliko vrijedi veza sa drugom kartom u ruci (nedovršena kombinacija). */
  linkWeight: number;
  /** Isto, kad je igrač već otvorio (kazna u ruci je tada bitnija). */
  linkWeightOpened: number;
  /** Kazna za bacanje karte koju neko može doložiti. */
  feedWeight: number;
  /** Granica čvorova pretrage po odluci (server je jedna nit). */
  maxNodes: number;
  thinkMinMs: number;
  thinkMaxMs: number;
}

export const DEFAULT_REMI_BOT_CONFIG: RemiBotConfig = {
  openP: 0.9,
  takePileP: 0.9,
  sloppyDiscardP: 0.15,
  linkWeight: 7,
  linkWeightOpened: 3,
  feedWeight: 4,
  maxNodes: 4000,
  thinkMinMs: 1800,
  thinkMaxMs: 4500,
};

export function remiBotThinkMs(cfg: RemiBotConfig, rng: () => number): number {
  return Math.round(cfg.thinkMinMs + rng() * (cfg.thinkMaxMs - cfg.thinkMinMs));
}

interface Candidate {
  cards: RemiCard[];
  value: number;
}

/** Sve kratke kombinacije iz ruke (kente do 5, grupe 3–4), sa najviše jednim džokerom. */
function candidates(hand: readonly RemiCard[], rules: RemiRules): Candidate[] {
  const byKey = new Map<string, RemiCard[]>();
  for (const c of hand) {
    if (!isNatural(c)) continue;
    const k = `${c.suit}-${c.rank}`;
    byKey.set(k, [...(byKey.get(k) ?? []), c]);
  }
  const joker = hand.find((c) => c.joker);
  const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
  const out: Candidate[] = [];
  const add = (cards: RemiCard[]) => {
    const shape = classifyMeld(cards, rules);
    if (shape) out.push({ cards, value: meldValue(shape) });
  };

  for (const suit of REMI_SUITS) {
    for (let len = 3; len <= 5; len++) {
      for (let lo = 1; lo + len - 1 <= (rules.aceHigh ? 14 : 13); lo++) {
        const found: RemiCard[] = [];
        for (let p = lo; p < lo + len; p++) {
          const c = byKey.get(`${suit}-${ranks[(p - 1) % 13]}`)?.[0];
          if (c) found.push(c);
        }
        if (found.length === len) add(found);
        else if (joker && found.length === len - 1) add([...found, joker]);
      }
    }
  }
  for (const rank of ranks) {
    const have = REMI_SUITS.map((s) => byKey.get(`${s}-${rank}`)?.[0]).filter((c): c is RemiCard => !!c);
    if (have.length < 2) continue;
    for (let mask = 1; mask < 1 << have.length; mask++) {
      const pick = have.filter((_, i) => mask & (1 << i));
      if (pick.length >= 3) add(pick);
      if (joker && (pick.length === 2 || pick.length === 3)) add([...pick, joker]);
    }
  }
  return out;
}

interface Plan {
  melds: RemiCard[][];
  value: number;
  used: number;
}

type Better = (a: Plan, b: Plan) => boolean;

/**
 * Najbolji skup kombinacija iz ruke. Kandidati se računaju ponovo poslije svake
 * izabrane, pa drugi primjerak iste karte i drugi džoker rade sami od sebe.
 * `mustUse`: karta koja mora biti u nekoj kombinaciji.
 */
function bestPlan(
  hand: readonly RemiCard[],
  rules: RemiRules,
  maxNodes: number,
  better: Better,
  accept: (p: Plan) => boolean,
): Plan | null {
  let best: Plan | null = null;
  let nodes = 0;
  const seen = new Set<string>();
  const walk = (rest: readonly RemiCard[], plan: Plan) => {
    if (accept(plan) && (!best || better(plan, best))) best = plan;
    if (++nodes > maxNodes) return;
    for (const c of candidates(rest, rules).sort((a, b) => b.value - a.value)) {
      const left = rest.filter((x) => !c.cards.includes(x));
      const key = left.map((x) => x.id).sort().join() + "|" + (plan.value + c.value);
      if (seen.has(key)) continue;
      seen.add(key);
      walk(left, {
        melds: [...plan.melds, c.cards],
        value: plan.value + c.value,
        used: plan.used + c.cards.length,
      });
      if (nodes > maxNodes) return;
    }
  };
  walk(hand, { melds: [], value: 0, used: 0 });
  return best;
}

const meldOps = (p: Plan): RemiOp[] => p.melds.map((m) => ({ type: "meld", cardIds: m.map((c) => c.id) }));

/**
 * Doloži i zamijeni sve što može, dok u ruci ostaje bar jedna karta. Zamjena
 * džokera samo kad se uzeti džoker odmah može iskoristiti.
 */
function extend(ctx: RemiTurnContext, takePile: boolean, start: RemiOp[]): RemiOp[] {
  let ops = start;
  for (let guard = 0; guard < 20; guard++) {
    const d = applyRemiOps(ctx, takePile, ops);
    if (!d.ok || d.hand.length < 2) return ops;
    const next = oneMore(d.hand, d.melds, ctx.rules, ops);
    if (!next) return ops;
    ops = next;
  }
  return ops;
}

function oneMore(hand: RemiCard[], melds: RemiMeld[], rules: RemiRules, ops: RemiOp[]): RemiOp[] | null {
  for (const c of hand) {
    if (c.joker) continue;
    for (const m of melds) {
      const s = swapMeldJoker(m, c);
      if (!s || hand.length < 3) continue;
      const after = hand.filter((x) => x.id !== c.id);
      const pair = after.length >= 4 ? candidates([...after, s.joker], rules).find((k) => k.cards.includes(s.joker)) : null;
      if (pair) {
        return [...ops, { type: "swap", meldId: m.id, cardId: c.id }, { type: "meld", cardIds: pair.cards.map((x) => x.id) }];
      }
      const home = melds.find((x) => x.id !== m.id && layoffMeld(x, s.joker, rules));
      if (home) {
        return [
          ...ops,
          { type: "swap", meldId: m.id, cardId: c.id },
          { type: "layoff", meldId: home.id, cardId: s.joker.id },
        ];
      }
    }
  }
  for (const c of hand) {
    // Džoker se čuva dok ne može zatvoriti ili dok ruka nije kratka.
    if (c.joker && hand.length > 3) continue;
    const m = melds.find((x) => layoffMeld(x, c, rules));
    if (m) return [...ops, { type: "layoff", meldId: m.id, cardId: c.id }];
  }
  return null;
}

/** Koliko karta vrijedi da ostane (veze sa drugima). Veće = čuvaj. */
function keepScore(c: RemiCard, hand: readonly RemiCard[], rules: RemiRules): number {
  if (!isNatural(c)) return 99;
  let links = 0;
  for (const o of hand) {
    if (o.id === c.id || !isNatural(o)) continue;
    if (o.rank === c.rank && o.suit !== c.suit) links += 1;
    if (o.suit === c.suit && o.rank !== c.rank) {
      let gap = Math.abs(rankNo(o.rank) - rankNo(c.rank));
      if (rules.aceHigh && (o.rank === "A" || c.rank === "A")) gap = Math.min(gap, 13 - gap);
      if (gap === 1) links += 1.2;
      else if (gap === 2) links += 0.7;
    }
  }
  return links;
}

function chooseDiscard(
  hand: readonly RemiCard[],
  melds: readonly RemiMeld[],
  v: RemiPlayerView,
  banned: string | null,
  cfg: RemiBotConfig,
  rng: () => number,
): string[] | null {
  const naturals = hand.filter((c) => !c.joker && c.id !== banned);
  if (naturals.length === 0) {
    const j = hand.find((c) => c.joker);
    return j && hand.every((c) => c.joker) ? [j.id] : null;
  }
  // Zatvaranje: džoker i zadnja prava karta zajedno (odluka 10).
  if (v.rules.jokerDiscard === "with_card" && hand.length === 2 && naturals.length === 1 && hand.some((c) => c.joker)) {
    return [hand.find((c) => c.joker)!.id, naturals[0]!.id];
  }
  const w = v.myOpened ? cfg.linkWeightOpened : cfg.linkWeight;
  const others = v.seats.some((s) => s.playerId !== v.myPlayerId && s.opened && !s.out);
  const scored = naturals
    .map((c) => ({
      id: c.id,
      s:
        cardPenalty(c, v.rules) -
        w * keepScore(c, hand, v.rules) -
        (others && melds.some((m) => layoffMeld(m, c, v.rules) || swapMeldJoker(m, c)) ? cfg.feedWeight : 0),
    }))
    .sort((a, b) => b.s - a.s);
  const i = rng() < cfg.sloppyDiscardP ? Math.floor(rng() * Math.min(3, scored.length)) : 0;
  return [scored[i]!.id];
}

/** Najbolji potez za zadati izvor karte; `null` kad ga nema (npr. karta sa gomile ne staje). */
function planCommit(
  v: RemiPlayerView,
  takePile: boolean,
  cfg: RemiBotConfig,
  rng: () => number,
): RemiCommit | null {
  const ctx = remiViewContext(v);
  const pile = takePile ? v.pileTop : null;
  const hand = pile ? [...v.myCards, pile] : v.myCards;
  const usesPile = (p: Plan) => !pile || p.melds.some((m) => m.some((c) => c.id === pile.id));
  const leaves = (p: Plan) => p.used < hand.length;

  const finish = (ops: RemiOp[]): RemiCommit | null => {
    const d = applyRemiOps(ctx, takePile, ops);
    if (!d.ok) return null;
    // I kad pravila dozvoljavaju da ostane u ruci, bot uzima samo kartu koju odmah iskoristi.
    if (pile && d.hand.some((c) => c.id === pile.id)) return null;
    const discard = chooseDiscard(d.hand, d.melds, { ...v, myOpened: d.opened }, pile?.id ?? null, cfg, rng);
    if (!discard) return null;
    const commit: RemiCommit = { takePile, ops, discard };
    return validateRemiCommit(ctx, commit).ok ? commit : null;
  };

  if (!v.myOpened) {
    const open = bestPlan(
      hand,
      v.rules,
      cfg.maxNodes,
      (a, b) => a.used > b.used || (a.used === b.used && a.value > b.value),
      (p) => p.value >= v.rules.openingMin && leaves(p) && usesPile(p),
    );
    const closesNow = open && open.used >= hand.length - 1;
    if (open && (closesNow || pile || rng() < cfg.openP)) {
      const c = finish(extend(ctx, takePile, meldOps(open))) ?? finish(meldOps(open));
      if (c) return c;
    }
    return pile ? null : finish([]);
  }

  // Otvoren: što više karata na sto, pa doloži ostalo.
  const plan = bestPlan(
    hand,
    v.rules,
    cfg.maxNodes,
    (a, b) => a.used > b.used || (a.used === b.used && a.value > b.value),
    (p) => leaves(p) && usesPile(p),
  );
  const full = extend(ctx, takePile, plan ? meldOps(plan) : []);
  const c = finish(full);
  if (c) return c;
  if (pile) {
    // Karta sa gomile mora na sto: prvo nju, pa ostalo.
    const m = v.melds.find((x) => layoffMeld(x, pile, v.rules));
    if (m) {
      const first: RemiOp[] = [{ type: "layoff", meldId: m.id, cardId: pile.id }];
      return finish(extend(ctx, true, first)) ?? finish(first);
    }
    return null;
  }
  return (plan ? finish(meldOps(plan)) : null) ?? finish([]);
}

/** Odluka bota — SAMO iz pogleda (HARD RULE 3). Uvijek legalna. */
export function selectRemiBotAction(
  v: RemiPlayerView,
  cfg: RemiBotConfig,
  rng: () => number,
): RemiAction {
  if (v.step === "draw") {
    if (v.pileTop && rng() < cfg.takePileP) {
      const c = planCommit(v, true, cfg, rng);
      if (c) return { type: "commit", ...c };
    }
    return { type: "draw" };
  }
  const c = planCommit(v, false, cfg, rng);
  if (c) return { type: "commit", ...c };
  // Rezerva koja je uvijek legalna: jedna prava karta, ili džoker ako je sve džoker.
  const card = v.myCards.find((x) => !x.joker) ?? v.myCards[0]!;
  return { type: "commit", takePile: false, ops: [], discard: [card.id] };
}
