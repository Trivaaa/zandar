import type { TablicGameState, TablicPace, TablicTurnRecord } from "@zandar/shared-types";

/**
 * Ritam prikaza — JEDNO mjesto za server i klijent. Server ga (sa izmjenama iz
 * okruženja) šalje klijentu u svakom stanju, pa se tempo mijenja i u već
 * instaliranoj aplikaciji. Tablić je brz: potez se vidi, ali ne vuče se.
 */
export const TABLIC_PACE: Readonly<TablicPace> = {
  dealFlightMs: 380,
  dealStaggerMs: 60,
  playMs: 420,
  captureHoldMs: 520,
  groupStaggerMs: 180,
  collectMs: 460,
  tablaMs: 1300,
  settleMs: 300,
  leftoverMs: 900,
  handEndHoldMs: 1200,
  myMoveMs: 260,
  maxTurnMs: 4500,
};

/**
 * Razriješi tempo: `percent` (100 = normalno, 150 = sporije), pa pojedinačna
 * trajanja iz `overrides`. Neispravno se preskače, da greška u okruženju ne
 * obori server.
 */
export function resolveTablicPace(percent = 100, overrides: unknown = {}): TablicPace {
  const scale = Number.isFinite(percent) && percent >= 0 ? percent / 100 : 1;
  const o = overrides && typeof overrides === "object" ? (overrides as Record<string, unknown>) : {};
  const out: TablicPace = { ...TABLIC_PACE };
  for (const k of Object.keys(out) as (keyof TablicPace)[]) {
    const v = o[k];
    const ok = typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 30_000;
    out[k] = Math.round(ok ? v : out[k] * scale);
  }
  return out;
}

export interface TablicTurnStep {
  kind: "play" | "capture" | "collect" | "tabla" | "settle" | "deal" | "leftover";
  ms: number;
}

/**
 * Potez kao niz koraka. Klijent ih izvodi, server sabira — isti izvor, pa sat
 * sljedećeg igrača ne krene prije kraja priče.
 */
export function tablicTurnSteps(
  turn: TablicTurnRecord,
  pace: TablicPace,
  deal: { players: number; handSize: number },
): TablicTurnStep[] {
  const steps: TablicTurnStep[] = [{ kind: "play", ms: pace.playMs }];
  if (turn.groups.length > 0) {
    steps.push({ kind: "capture", ms: pace.captureHoldMs + (turn.groups.length - 1) * pace.groupStaggerMs });
    if (turn.tabla) steps.push({ kind: "tabla", ms: pace.tablaMs });
    steps.push({ kind: "collect", ms: pace.collectMs });
  } else {
    steps.push({ kind: "settle", ms: pace.settleMs });
  }
  const total = steps.reduce((s, x) => s + x.ms, 0);
  const scaled =
    total <= pace.maxTurnMs ? steps : steps.map((x) => ({ ...x, ms: Math.floor((x.ms * pace.maxTurnMs) / total) }));
  // Dijeljenje i kraj ruke nisu dio priče poteza, pa ne ulaze u granicu.
  if (turn.redealt) scaled.push({ kind: "deal", ms: tablicDealMs(deal.players, deal.handSize, 0, pace) });
  if (turn.leftoverSideId) scaled.push({ kind: "leftover", ms: pace.leftoverMs });
  return scaled;
}

/** Dijeljenje: karte na sto (samo na početku ruke), pa po `handSize` svakom. */
export function tablicDealMs(players: number, handSize: number, tableCards: number, pace: TablicPace): number {
  return (tableCards + players * handSize) * pace.dealStaggerMs + pace.dealFlightMs;
}

export type TablicPaceFrame = Pick<TablicGameState, "handNo" | "turnNo" | "phase">;

/**
 * Koliko traje prikaz prelaza `prev` → `next`. `prev` = `null` (hidracija) i
 * ponovno slanje istog stanja su 0.
 */
export function tablicPresentationMs(
  prev: TablicPaceFrame | null,
  next: TablicPaceFrame & Pick<TablicGameState, "lastTurn" | "rules">,
  pace: TablicPace,
): number {
  if (!prev || next.phase === "abandoned") return 0;
  const { playerCount: players, handSize, tableCards } = next.rules;
  if (next.handNo !== prev.handNo) return tablicDealMs(players, handSize, tableCards, pace);
  const handOver = prev.phase === "playing" && next.phase !== "playing";
  if ((next.turnNo !== prev.turnNo || handOver) && next.lastTurn) {
    const steps = tablicTurnSteps(next.lastTurn, pace, { players, handSize });
    return steps.reduce((s, x) => s + x.ms, 0) + (handOver ? pace.handEndHoldMs : 0);
  }
  return 0;
}
