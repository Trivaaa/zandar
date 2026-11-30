"use client";

import { useEffect, useState } from "react";
import type { RemiCard, RemiGamePayload } from "@zandar/shared-types";

import { pileAfter, reconcilePile, remiBeats, sceneOf, totalBeatMs, type RemiBeatStep, type RemiScene, type RemiSfx } from "./remiBeat";
import { HAPTIC, vibrate } from "./haptics";
import { playSfx } from "./sound";

type Beat = { target: RemiGamePayload; steps: RemiBeatStep[]; i: number; scale: number };
type Shown = { view: RemiGamePayload; pile: RemiCard[] };

export interface RemiBeatState {
  /** Stanje čija je priča ispričana (ili ono ka kojem priča ide). */
  view: RemiGamePayload;
  scene: RemiScene;
  /** Trajanje leta karata u sceni. */
  moveMs: number;
  /** Priča traje — moj potez čeka. */
  busy: boolean;
  /** Raste sa svakim korakom (ključ za natpise). */
  tick: number;
}

/** Najjače sabijanje kad priča kasni za satom servera. */
const MIN_SCALE = 0.3;

function scaleFor(target: RemiGamePayload, steps: readonly RemiBeatStep[]): number {
  if (typeof document !== "undefined" && document.hidden) return 0.02;
  if (target.turnStartsAt === undefined || target.phase !== "playing") return 1;
  const budget = target.turnStartsAt - Date.now();
  const total = totalBeatMs(steps);
  return budget >= total - 250 ? 1 : Math.max(MIN_SCALE, budget / Math.max(1, total));
}

function feedback(sfx: RemiSfx | undefined): void {
  if (!sfx || (typeof document !== "undefined" && document.hidden)) return;
  playSfx(sfx);
  if (sfx === "place" || sfx === "capture") vibrate(HAPTIC.lift);
}

/** Prva ruka meča prije ijednog poteza se dijeli; povratak usred ruke ne priča ništa. */
function firstBeat(live: RemiGamePayload): Beat | null {
  const fresh = live.phase === "playing" && live.turnNo === 1 && !live.lastTurn && live.melds.length === 0 && live.pileCount === 0;
  if (!fresh || live.turnStartsAt === undefined || live.turnStartsAt < Date.now()) return null;
  const steps = remiBeats({ ...live, dealNo: live.dealNo - 1 }, live, []);
  return steps.length ? { target: live, steps, i: 0, scale: scaleFor(live, steps) } : null;
}

/**
 * Izvodi priču Remi stola korak po korak (obrazac `usePokerBeat`). Novo stanje
 * koje stigne usred priče čeka; ako ih stigne više, priča se samo prelaz do
 * najnovijeg. Kad klijent kasni ili je u pozadini, koraci se sabiju.
 */
export function useRemiBeat(live: RemiGamePayload): RemiBeatState {
  const [seen, setSeen] = useState(live);
  const [shown, setShown] = useState<Shown>(() => ({ view: live, pile: reconcilePile([], live) }));
  const [beat, setBeat] = useState<Beat | null>(() => firstBeat(live));
  const [pending, setPending] = useState<RemiGamePayload | null>(null);
  const [tick, setTick] = useState(0);

  const start = (from: Shown, to: RemiGamePayload): { beat: Beat | null; shown: Shown } => {
    const steps = remiBeats(from.view, to, from.pile);
    const known = to.dealNo === from.view.dealNo ? pileAfter(from.pile, to.lastTurn) : [];
    const next = { view: to, pile: reconcilePile(known, to) };
    return { beat: steps.length ? { target: to, steps, i: 0, scale: scaleFor(to, steps) } : null, shown: next };
  };

  // Novo stanje (izvedeno u renderu, bez efekta).
  if (live !== seen) {
    setSeen(live);
    if (beat) setPending(live);
    else {
      const r = start(shown, live);
      setShown(r.shown);
      setBeat(r.beat);
    }
  }
  if (beat && beat.i >= beat.steps.length) {
    if (pending) {
      const r = start(shown, pending);
      setPending(null);
      setShown(r.shown);
      setBeat(r.beat);
    } else setBeat(null);
  }

  useEffect(() => {
    if (!beat || beat.i >= beat.steps.length) return;
    const step = beat.steps[beat.i]!;
    feedback(step.sfx);
    const t = setTimeout(() => {
      setTick((n) => n + 1);
      setBeat({ ...beat, i: beat.i + 1 });
    }, step.ms * beat.scale);
    return () => clearTimeout(t);
  }, [beat]);

  if (beat && beat.i < beat.steps.length) {
    const step = beat.steps[beat.i]!;
    return { view: beat.target, scene: step.scene, moveMs: step.moveMs * beat.scale, busy: true, tick };
  }
  return { view: shown.view, scene: sceneOf(shown.view, shown.pile), moveMs: live.pace.myMoveMs, busy: false, tick };
}
