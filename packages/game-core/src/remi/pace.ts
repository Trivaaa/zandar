import type { RemiGameState, RemiPace, RemiTurnRecord } from "@zandar/shared-types";

/**
 * Ritam prikaza — JEDNO mjesto za server i klijent. Server ga (sa izmjenama iz
 * okruženja) šalje klijentu u svakom stanju, pa se tempo mijenja i u već
 * instaliranoj aplikaciji. Namjerno sporo: igrač mora ispratiti svaki korak.
 */
export const REMI_PACE: Readonly<RemiPace> = {
  dealFlightMs: 420,
  dealStaggerMs: 70,
  drawMs: 650,
  meldMs: 900,
  meldStaggerMs: 90,
  meldGapMs: 350,
  layoffMs: 750,
  swapMs: 1100,
  discardMs: 700,
  settleMs: 450,
  reshuffleMs: 1200,
  closeHoldMs: 1800,
  myMoveMs: 320,
  maxTurnMs: 7000,
};

/**
 * Razriješi tempo: `percent` (100 = normalno, 150 = sporije), pa pojedinačna
 * trajanja iz `overrides`. Neispravno se preskače, da greška u okruženju ne
 * obori server.
 */
export function resolveRemiPace(percent = 100, overrides: unknown = {}): RemiPace {
  const scale = Number.isFinite(percent) && percent >= 0 ? percent / 100 : 1;
  const o = overrides && typeof overrides === "object" ? (overrides as Record<string, unknown>) : {};
  const out: RemiPace = { ...REMI_PACE };
  for (const k of Object.keys(out) as (keyof RemiPace)[]) {
    const v = o[k];
    const ok = typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 30_000;
    out[k] = Math.round(ok ? v : out[k] * scale);
  }
  return out;
}

export interface RemiTurnStep {
  kind: "take" | "meld" | "layoff" | "swap" | "discard" | "reshuffle" | "settle" | "close";
  ms: number;
  /** Indeks u `turn.events` (meld, layoff, swap). */
  event?: number;
}

/**
 * Potez kao niz koraka. Klijent ih izvodi, server sabira — isti izvor, pa sat
 * ne krene prije kraja priče. Vučenje iz špila je zasebna, već ispričana akcija.
 */
export function remiTurnSteps(turn: RemiTurnRecord, pace: RemiPace): RemiTurnStep[] {
  const steps: RemiTurnStep[] = [];
  if (turn.source === "pile") steps.push({ kind: "take", ms: pace.drawMs });
  turn.events.forEach((e, event) => {
    if (e.type === "meld") {
      const ms = pace.meldMs + (e.shape.slots.length - 1) * pace.meldStaggerMs + pace.meldGapMs;
      steps.push({ kind: "meld", event, ms });
    } else {
      steps.push({ kind: e.type, event, ms: e.type === "swap" ? pace.swapMs : pace.layoffMs });
    }
  });
  steps.push({ kind: "discard", ms: pace.discardMs });
  if (turn.reshuffled) steps.push({ kind: "reshuffle", ms: pace.reshuffleMs });
  steps.push(turn.closed ? { kind: "close", ms: pace.closeHoldMs } : { kind: "settle", ms: pace.settleMs });
  const total = steps.reduce((s, x) => s + x.ms, 0);
  if (total <= pace.maxTurnMs) return steps;
  const k = pace.maxTurnMs / total;
  return steps.map((x) => ({ ...x, ms: Math.floor(x.ms * k) }));
}

export function remiDealMs(players: number, handSize: number, pace: RemiPace): number {
  return players * handSize * pace.dealStaggerMs + pace.dealFlightMs;
}

export type RemiPaceFrame = Pick<RemiGameState, "dealNo" | "turnNo" | "step" | "phase">;

/**
 * Koliko traje prikaz prelaza `prev` → `next`. `prev` = `null` (hidracija) i
 * ponovno slanje istog stanja su 0.
 */
export function remiPresentationMs(
  prev: RemiPaceFrame | null,
  next: RemiPaceFrame & Pick<RemiGameState, "lastTurn" | "seats" | "rules">,
  pace: RemiPace,
): number {
  if (!prev || next.phase === "abandoned") return 0;
  if (next.dealNo !== prev.dealNo) {
    return remiDealMs(next.seats.filter((s) => !s.out).length, next.rules.handSize, pace);
  }
  const handOver = prev.phase === "playing" && next.phase !== "playing";
  if ((next.turnNo !== prev.turnNo || handOver) && next.lastTurn) {
    return remiTurnSteps(next.lastTurn, pace).reduce((s, x) => s + x.ms, 0);
  }
  return prev.step === "draw" && next.step === "commit" ? pace.drawMs : 0;
}
