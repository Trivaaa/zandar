import { remiDealMs, remiTurnSteps } from "@zandar/game-core";
import type { RemiCard, RemiGamePayload, RemiMeld, RemiTurnRecord } from "@zandar/shared-types";

/**
 * Remi sto kao PRIČA. Server za jedan potez pošalje jedno stanje u kojem je sve
 * već gotovo; ovdje se iz razlike pravi niz koraka, svaki sa scenom koju sto tada
 * crta. Trajanja su iz `pace` koji šalje server — isti po kojem odgađa sat.
 *
 * Čisto: bez DOM-a i vremena. Koristi samo ono što pogled već nosi.
 */

export type Origin = "deck" | "pile" | { seat: string };

/** Karta u letu koja nije ni u ruci ni na stolu (poleđina protivnika, uzet džoker). */
export interface Flyer {
  id: string;
  /** `null` = poleđina (skrivena karta). */
  card: RemiCard | null;
  from: Origin;
  to: Origin;
  delayMs: number;
}

export interface RemiScene {
  myCards: RemiCard[];
  melds: RemiMeld[];
  /** Gomila koliko je klijent vidi; zadnja je gornja. */
  pile: RemiCard[];
  pileCount: number;
  deckCount: number;
  counts: Record<string, number>;
  /** Odakle dolaze karte koje se prvi put pojavljuju. */
  origins: Record<string, Origin>;
  delays: Record<string, number>;
  flyers: Flyer[];
  /** Istaknute kombinacije (upravo promijenjene). */
  fresh: string[];
  caption: { playerId: string; kind: "take" | "open" | "swap" | "close" | "handClose"; value?: number } | null;
  activeId: string | null;
}

export type RemiSfx = "deal" | "place" | "capture" | "lift" | "sweep" | "win";

export interface RemiBeatStep {
  ms: number;
  /** Trajanje leta karata u ovom koraku (ostatak je mir). */
  moveMs: number;
  scene: RemiScene;
  sfx?: RemiSfx;
}

type V = Pick<
  RemiGamePayload,
  | "matchId"
  | "roomId"
  | "dealNo"
  | "turnNo"
  | "phase"
  | "step"
  | "myPlayerId"
  | "myCards"
  | "melds"
  | "pileTop"
  | "pileCount"
  | "deckCount"
  | "seats"
  | "currentPlayerId"
  | "lastTurn"
  | "rules"
  | "dealerId"
  | "pace"
>;

/** Scena iz gotovog stanja. `pile` su karte gomile koje je ovaj klijent vidio. */
export function sceneOf(v: V, pile: readonly RemiCard[]): RemiScene {
  return {
    myCards: v.myCards,
    melds: v.melds,
    pile: [...pile],
    pileCount: v.pileCount,
    deckCount: v.deckCount,
    counts: Object.fromEntries(v.seats.map((s) => [s.playerId, s.handCount])),
    origins: {},
    delays: {},
    flyers: [],
    fresh: [],
    caption: null,
    activeId: v.currentPlayerId,
  };
}

/** Gomila koju klijent zna, uskladjena sa stanjem (poslije osvježavanja zna samo vrh). */
export function reconcilePile(known: readonly RemiCard[], v: Pick<V, "pileTop" | "pileCount">): RemiCard[] {
  if (!v.pileTop) return [];
  const top = v.pileTop;
  const i = known.findLastIndex((c) => c.id === top.id);
  return (i >= 0 ? known.slice(0, i + 1) : [top]).slice(-v.pileCount);
}

/**
 * Gomila poslije poteza, koliko je klijent zna: bez karte koja je uzeta, sa
 * bačenim. Isti potez smije stići dvaput (vučenje sljedećeg nosi isti opis).
 */
export function pileAfter(known: readonly RemiCard[], turn: RemiTurnRecord | null): RemiCard[] {
  if (!turn) return [...known];
  const gone = new Set([...turn.discard.map((c) => c.id), ...(turn.pileCard ? [turn.pileCard.id] : [])]);
  return [...known.filter((c) => !gone.has(c.id)), ...turn.discard];
}

/** Redoslijed dijeljenja: od prvog igrača, u smjeru igre. */
export function dealOrder(v: Pick<V, "seats" | "dealerId" | "rules">): string[] {
  const n = v.seats.length;
  const d = v.seats.findIndex((s) => s.playerId === v.dealerId);
  const out: string[] = [];
  for (let k = 1; k <= n; k++) {
    const s = v.seats[(((d + k * v.rules.direction) % n) + n) % n]!;
    if (!s.out) out.push(s.playerId);
  }
  return out;
}

function dealSteps(next: V): RemiBeatStep[] {
  const order = dealOrder(next);
  const scene = sceneOf(next, []);
  const p = next.pace;
  const { handSize } = next.rules;
  const mine = order.indexOf(next.myPlayerId);
  next.myCards.forEach((c, i) => {
    scene.origins[c.id] = "deck";
    scene.delays[c.id] = (Math.min(i, handSize - 1) * order.length + Math.max(0, mine)) * p.dealStaggerMs;
  });
  order.forEach((pid, seat) => {
    if (pid === next.myPlayerId) return;
    for (let i = 0; i < handSize; i++) {
      scene.flyers.push({
        id: `deal-${next.dealNo}-${pid}-${i}`,
        card: null,
        from: "deck",
        to: { seat: pid },
        delayMs: (i * order.length + seat) * p.dealStaggerMs,
      });
    }
  });
  return [{ ms: remiDealMs(order.length, handSize, p), moveMs: p.dealFlightMs, scene, sfx: "deal" }];
}

function drawStep(prev: V, next: V, pile: readonly RemiCard[]): RemiBeatStep {
  const pid = next.currentPlayerId!;
  const scene = sceneOf(next, pile);
  if (pid === next.myPlayerId) {
    const had = new Set(prev.myCards.map((c) => c.id));
    for (const c of next.myCards) if (!had.has(c.id)) scene.origins[c.id] = "deck";
  } else {
    scene.flyers.push({
      id: `draw-${next.dealNo}-${next.turnNo}`,
      card: null,
      from: "deck",
      to: { seat: pid },
      delayMs: 0,
    });
  }
  return { ms: next.pace.drawMs, moveMs: next.pace.drawMs, scene, sfx: "lift" };
}

function turnSteps(prev: V, next: V, turn: RemiTurnRecord, knownPile: readonly RemiCard[]): RemiBeatStep[] {
  const p = next.pace;
  const me = turn.playerId === next.myPlayerId;
  const seat: Origin = { seat: turn.playerId };
  const plan = remiTurnSteps(turn, p);
  const factor = (ms: number, full: number) => (full > 0 ? Math.min(1, ms / full) : 0);

  // Moj potez je već na stolu (traka): samo nek karte sjednu na mjesto.
  if (me) {
    const scene = sceneOf(next, reconcilePile(pileAfter(knownPile, turn), next));
    scene.activeId = turn.playerId;
    if (turn.closed) scene.caption = { playerId: turn.playerId, kind: turn.closed === "hand" ? "handClose" : "close" };
    const tail = plan.filter((s) => s.kind === "close" || s.kind === "settle" || s.kind === "reshuffle" || s.kind === "discard");
    return [{ ms: tail.reduce((a, s) => a + s.ms, 0), moveMs: Math.min(p.discardMs, tail.reduce((a, s) => a + s.ms, 0)), scene, sfx: turn.closed ? "win" : "place" }];
  }

  const steps: RemiBeatStep[] = [];
  let cur: RemiScene = { ...sceneOf(prev, knownPile), activeId: turn.playerId };
  let pile = [...knownPile];
  const count = (d: number) => ({ ...cur.counts, [turn.playerId]: Math.max(0, (cur.counts[turn.playerId] ?? 0) + d) });
  const push = (ms: number, moveMs: number, patch: Partial<RemiScene>, sfx?: RemiSfx) => {
    cur = { ...cur, origins: {}, delays: {}, flyers: [], fresh: [], caption: null, ...patch };
    steps.push({ ms, moveMs, scene: cur, ...(sfx ? { sfx } : {}) });
  };
  // Stanje prije vučenja (klijent nije vidio zaseban korak): broj karata se slaže sam od sebe na kraju.
  if (turn.source === "deck" && prev.step === "draw") cur = { ...cur, counts: count(1), deckCount: Math.max(0, cur.deckCount - 1) };

  for (const s of plan) {
    if (s.kind === "take" && turn.pileCard) {
      pile = pile.filter((c) => c.id !== turn.pileCard!.id);
      push(
        s.ms,
        s.ms,
        {
          pile,
          pileCount: Math.max(0, cur.pileCount - 1),
          counts: count(1),
          flyers: [{ id: turn.pileCard.id, card: turn.pileCard, from: "pile", to: seat, delayMs: 0 }],
          caption: { playerId: turn.playerId, kind: "take" },
        },
        "lift",
      );
    } else if (s.event !== undefined) {
      const e = turn.events[s.event]!;
      const meld: RemiMeld = {
        ...e.shape,
        id: e.meldId,
        ownerId: cur.melds.find((m) => m.id === e.meldId)?.ownerId ?? turn.playerId,
      };
      const melds = cur.melds.some((m) => m.id === e.meldId)
        ? cur.melds.map((m) => (m.id === e.meldId ? meld : m))
        : [...cur.melds, meld];
      if (e.type === "meld") {
        const full = p.meldMs + (e.shape.slots.length - 1) * p.meldStaggerMs + p.meldGapMs;
        const f = factor(s.ms, full);
        const origins = Object.fromEntries(e.shape.slots.map((x) => [x.card.id, seat] as const));
        const delays = Object.fromEntries(e.shape.slots.map((x, i) => [x.card.id, i * p.meldStaggerMs * f] as const));
        const opening = turn.opened && s.event === 0;
        push(
          s.ms,
          p.meldMs * f,
          {
            melds,
            counts: count(-e.shape.slots.length),
            origins,
            delays,
            fresh: [e.meldId],
            caption: opening ? { playerId: turn.playerId, kind: "open", value: turn.openingSum } : null,
          },
          "place",
        );
      } else if (e.type === "layoff") {
        push(s.ms, s.ms * 0.8, { melds, counts: count(-1), origins: { [e.card.id]: seat }, fresh: [e.meldId] }, "place");
      } else {
        push(
          s.ms,
          s.ms * 0.7,
          {
            melds,
            origins: { [e.card.id]: seat },
            flyers: [{ id: e.joker.id, card: e.joker, from: seat, to: seat, delayMs: s.ms * 0.2 }],
            fresh: [e.meldId],
            caption: { playerId: turn.playerId, kind: "swap" },
          },
          "capture",
        );
      }
    } else if (s.kind === "discard") {
      pile = [...pile, ...turn.discard];
      push(
        s.ms,
        s.ms,
        {
          pile,
          pileCount: cur.pileCount + turn.discard.length,
          counts: count(-turn.discard.length),
          origins: Object.fromEntries(turn.discard.map((c) => [c.id, seat] as const)),
        },
        "place",
      );
    } else if (s.kind === "reshuffle") {
      pile = pile.slice(-1);
      push(s.ms, s.ms, { pile, pileCount: 1, deckCount: next.deckCount }, "sweep");
    } else if (s.kind === "close") {
      push(
        s.ms,
        Math.min(s.ms, p.discardMs),
        { caption: { playerId: turn.playerId, kind: turn.closed === "hand" ? "handClose" : "close" } },
        "win",
      );
    } else {
      push(s.ms, Math.min(s.ms, p.discardMs), {});
    }
  }
  return steps;
}

/** Koraci prelaza; prazno = odmah novo stanje (drugi meč, preskočeni potezi, ponovno slanje). */
export function remiBeats(prev: V, next: V, knownPile: readonly RemiCard[]): RemiBeatStep[] {
  if (prev.matchId !== next.matchId || prev.roomId !== next.roomId) return [];
  if (next.dealNo !== prev.dealNo) return next.phase === "playing" && next.turnNo === 1 ? dealSteps(next) : [];
  const turn = next.lastTurn;
  const advanced = next.turnNo === prev.turnNo + 1 || (next.turnNo === prev.turnNo && prev.phase === "playing" && next.phase !== "playing");
  if (advanced && turn && turn.dealNo === prev.dealNo && turn.turnNo === prev.turnNo) {
    const steps = turnSteps(prev, next, turn, knownPile);
    // Sljedeći je u međuvremenu već vukao (stiglo zajedno): i to se vidi.
    return next.phase === "playing" && next.step === "commit" && next.currentPlayerId
      ? [...steps, drawStep({ ...next, myCards: prev.myCards }, next, reconcilePile(pileAfter(knownPile, turn), next))]
      : steps;
  }
  if (next.turnNo === prev.turnNo && prev.step === "draw" && next.step === "commit") {
    return [drawStep(prev, next, knownPile)];
  }
  return [];
}

export const totalBeatMs = (steps: readonly RemiBeatStep[]) => steps.reduce((a, s) => a + s.ms, 0);
