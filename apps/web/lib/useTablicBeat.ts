"use client";

import { useEffect, useState } from "react";
import type { Card, TablicGamePayload } from "@zandar/shared-types";

import { HAPTIC, vibrate } from "./haptics";
import { playSfx, type SfxName } from "./sound";
import { tablicBeatPlan, tablicTurnKey, type TablicBeatPlan, type TablicBeatStage } from "./tablicView";

type Step = { kind: TablicBeatStage | "hold"; ms: number };
type Beat = { plan: TablicBeatPlan; from: TablicGamePayload; target: TablicGamePayload; steps: Step[]; i: number; scale: number };

export interface TablicBeatState {
  /** Faza priče; `null` = mirno, sto je ono što server kaže. */
  stage: TablicBeatStage | "hold" | null;
  plan: TablicBeatPlan | null;
  /** Karte stola koje se crtaju. */
  table: Card[];
  /** Stanje za traku rezultata i gomile: staro dok karte ne odu na gomilu. */
  view: TablicGamePayload;
  /** Ruka je prazna dok priča ne dođe do novog dijeljenja. */
  handHidden: boolean;
  /** Priča traje — moj potez čeka. */
  busy: boolean;
  /** Raste sa svakim korakom (ključ za animacije). */
  tick: number;
}

/** Najjače sabijanje kad priča kasni za satom servera. */
const MIN_SCALE = 0.3;

function scaleFor(target: TablicGamePayload, total: number): number {
  if (typeof document !== "undefined" && document.hidden) return 0.02;
  if (target.turnStartsAt === undefined || target.phase !== "playing") return 1;
  const budget = target.turnStartsAt - Date.now();
  return budget >= total - 250 ? 1 : Math.max(MIN_SCALE, budget / Math.max(1, total));
}

const SFX: Partial<Record<Step["kind"], SfxName>> = {
  play: "place",
  capture: "capture",
  tabla: "sweep",
  deal: "deal",
  leftover: "capture",
};

function feedback(kind: Step["kind"], mine: boolean): void {
  if (typeof document !== "undefined" && document.hidden) return;
  const sfx = SFX[kind];
  if (sfx) playSfx(sfx);
  if (kind === "tabla") vibrate(HAPTIC.capture);
  else if (kind === "capture" && mine) vibrate(HAPTIC.lift);
}

function startBeat(from: TablicGamePayload, to: TablicGamePayload): Beat | null {
  if (!to.lastTurn) return null;
  const key = tablicTurnKey(to.lastTurn);
  if (from.lastTurn && tablicTurnKey(from.lastTurn) === key) return null;
  // Potez mora biti nastavak onoga što je na ekranu; povratak poslije pauze ili
  // hidracija ne priča stare poteze.
  const sameHand = to.lastTurn.handNo === from.handNo;
  if (!sameHand || to.lastTurn.turnNo !== from.turnNo) return null;
  const plan = tablicBeatPlan(to, from.table);
  if (!plan) return null;
  const steps: Step[] = plan.steps.map((s) => ({ kind: s.kind, ms: s.ms }));
  if (to.phase !== "playing") steps.push({ kind: "hold", ms: to.pace.handEndHoldMs });
  const total = steps.reduce((s, x) => s + x.ms, 0);
  return { plan, from, target: to, steps, i: 0, scale: scaleFor(to, total) };
}

/**
 * Priča Tablić stola korak po korak (obrazac `useRemiBeat`): karta leti, grupe
 * zasvijetle, tabla, karte odu na gomilu, ostatak, mir prije obračuna. Isti
 * koraci kojima server odgađa sat sljedećeg igrača (`tablicTurnSteps`), pa
 * sat ne kreće usred priče. Novo stanje usred priče čeka; ako ih stigne više,
 * priča se samo zadnji potez.
 */
export function useTablicBeat(live: TablicGamePayload): TablicBeatState {
  const [seen, setSeen] = useState(live);
  const [shown, setShown] = useState(live);
  const [beat, setBeat] = useState<Beat | null>(null);
  const [pending, setPending] = useState<TablicGamePayload | null>(null);
  const [tick, setTick] = useState(0);

  // Novo stanje (izvedeno u renderu, bez efekta).
  if (live !== seen) {
    setSeen(live);
    if (beat) setPending(live);
    else {
      setBeat(startBeat(shown, live));
      setShown(live);
    }
  }
  if (beat && beat.i >= beat.steps.length) {
    if (pending) {
      setPending(null);
      setBeat(startBeat(beat.target, pending));
      setShown(pending);
    } else setBeat(null);
  }

  useEffect(() => {
    if (!beat || beat.i >= beat.steps.length) return;
    const step = beat.steps[beat.i]!;
    feedback(step.kind, beat.plan.turn.playerId === beat.target.myPlayerId);
    const t = setTimeout(() => {
      setTick((n) => n + 1);
      setBeat({ ...beat, i: beat.i + 1 });
    }, step.ms * beat.scale);
    return () => clearTimeout(t);
  }, [beat]);

  if (beat && beat.i < beat.steps.length) {
    const stage = beat.steps[beat.i]!.kind;
    const collected = beat.steps.slice(0, beat.i).some((s) => s.kind === "collect" || s.kind === "settle");
    const turn = beat.plan.turn;
    const dealing = beat.steps.slice(0, beat.i + 1).some((s) => s.kind === "deal");
    const leftGone = beat.steps.slice(0, beat.i).some((s) => s.kind === "leftover");
    return {
      stage,
      plan: beat.plan,
      // Do kraja poteza sto je onaj prije poteza; poslije (deal, ostatak, mir)
      // sto poslije poteza, a ostatak se crta dok leti.
      table: leftGone
        ? []
        : collected
          ? turn.leftover.length > 0
            ? turn.leftover
            : beat.target.table
          : beat.plan.before,
      view: collected ? beat.target : beat.from,
      handHidden: turn.redealt && !dealing,
      busy: true,
      tick,
    };
  }
  return { stage: null, plan: null, table: live.table, view: live, handHidden: false, busy: false, tick };
}
