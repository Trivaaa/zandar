import type { FeedbackSnapshot, GamePhase, RemiCard, RemiGamePayload } from "@zandar/shared-types";

import type { RemiDraft } from "./remiDraft";
import { sr } from "./sr";

const SYMBOL = { spades: "♠", hearts: "♥", diamonds: "♦", clubs: "♣" } as const;

/** Trajanje određuje server; prvi ljudski potez može biti duži od običnog. */
export function remiTurnSeconds(v: Pick<RemiGamePayload, "turnDeadline" | "turnStartsAt" | "rules">): number {
  if (v.turnDeadline !== undefined && v.turnStartsAt !== undefined && v.turnDeadline > v.turnStartsAt) {
    return (v.turnDeadline - v.turnStartsAt) / 1000;
  }
  return v.rules.turnTimeoutSeconds;
}

/** „7♥", „Dž". */
export const remiCardShort = (c: RemiCard): string => (c.joker ? sr.remi.jokerShort : `${c.rank}${SYMBOL[c.suit]}`);

/** Bodovi sa pravim minusom. */
export const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));

export function remiOverlayPhase(p: Pick<RemiGamePayload, "phase" | "interruption">): GamePhase | null {
  if (p.phase === "abandoned") return "abandoned";
  if (p.interruption?.kind === "paused") return "paused_for_reconnect";
  if (p.interruption?.kind === "vote") return "abandon_vote";
  return null;
}

/** Jedan red uz prijavu sa stola. */
export const remiReportContext = (v: Pick<RemiGamePayload, "roomId" | "dealNo" | "turnNo">): string =>
  `Remi · sto ${v.roomId} · ruka ${v.dealNo} · potez ${v.turnNo}`;

/** Snimak za prijavu: moje karte, moj nacrt i javno stanje. Nikad tuđe ruke (klijent ih nema). */
export function remiReportSnapshot(
  v: RemiGamePayload,
  extra: { ui: unknown[]; viewport: unknown; lastError: string | null; draft: RemiDraft },
): FeedbackSnapshot {
  const seatNo = new Map(v.seats.map((s) => [s.playerId, s.seatNo]));
  const who = (id: string | null) => (id === null ? null : id === v.myPlayerId ? "ja" : `m${seatNo.get(id) ?? "?"}`);
  const onTurn = v.phase === "playing" && v.currentPlayerId === v.myPlayerId;
  const short = (cards: readonly RemiCard[]) => cards.map(remiCardShort).join(" ");
  return {
    summary: [
      `Faza: ${v.phase}${v.step ? ` / ${v.step}` : ""} · na potezu: ${onTurn ? "da" : `ne (${who(v.currentPlayerId) ?? "-"})`}`,
      `Moje karte: ${short(v.myCards) || "-"} · ${v.myOpened ? "otvorio" : "nije otvorio"}`,
      `Gomila: ${v.pileTop ? remiCardShort(v.pileTop) : "-"} (${v.pileCount}) · špil ${v.deckCount}`,
      `Nacrt: ${extra.draft.takePile ? "uzeta sa gomile, " : ""}${extra.draft.ops.length} koraka`,
      `Pravila: otvaranje ${v.rules.openingMin}, gomila ${v.rules.pileTakeMustUse}, džoker ${v.rules.jokerDiscard}`,
      ...(extra.lastError ? [`Zadnja greška: ${extra.lastError}`] : []),
    ],
    game: "remi",
    roomId: v.roomId,
    dealNo: v.dealNo,
    turnNo: v.turnNo,
    stateVersion: v.stateVersion,
    phase: v.phase,
    step: v.step,
    onTurn,
    current: who(v.currentPlayerId),
    myCards: v.myCards.map((c) => c.id),
    myOpened: v.myOpened,
    pileTop: v.pileTop?.id ?? null,
    melds: v.melds.map((m) => ({ id: m.id, by: who(m.ownerId), cards: m.slots.map((s) => `${s.card.id}@${s.pos}`) })),
    seats: v.seats.map((s) => ({ who: who(s.playerId), n: s.handCount, opened: s.opened, score: s.score })),
    lastTurn: v.lastTurn ? { by: who(v.lastTurn.playerId), source: v.lastTurn.source, events: v.lastTurn.events.length } : null,
    draft: { takePile: extra.draft.takePile, ops: extra.draft.ops },
    rules: v.rules,
    ui: extra.ui,
    viewport: extra.viewport,
    lastError: extra.lastError,
  };
}
