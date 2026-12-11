"use client";

import type { CSSProperties } from "react";
import type { Card, PublicPlayer, TablicHandResult, TablicPlacement, TablicRules } from "@zandar/shared-types";

import { MatchStatsRow } from "@/components/MatchStatsRow";
import { OfferSides, useFriendOffer } from "@/components/friends/FriendOffer";
import { PlayingCard } from "@/components/felt/PlayingCard";
import { PushPrompt } from "@/components/push/PushPrompt";
import { ResultReward } from "@/components/ads/Rewards";
import { nextHandText } from "@/lib/nextHand";
import { sr } from "@/lib/sr";
import { useCountdown } from "@/lib/useCountdown";
import { progressPercent, tablicHandTable, type TablicSideLine, type TablicStrip } from "@/lib/tablicView";

export type Dir = "top" | "left" | "right" | "bottom";

/** Rezultat u zaglavlju: „TI 22 : 26 MIRZA", ispod „do 51 · table 1 : 0" (T1). */
export function TablicScore({
  mine,
  theirs,
  myLabel,
  otherLabel,
  target,
  onOpen,
}: {
  mine: TablicSideLine;
  theirs: TablicSideLine;
  myLabel: string;
  otherLabel: string;
  target: number;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="tb-score" onClick={onOpen} aria-label={sr.tablic.score.open}>
      <span className="tb-score__line">
        <span className="tb-score__mi">{myLabel}</span>
        <b>{mine.score}</b>
        <i aria-hidden="true">:</i>
        <b>{theirs.score}</b>
        <span className="tb-score__vi">{otherLabel}</span>
      </span>
      <small>
        {sr.tablic.score.to(target)} · {sr.tablic.score.tablas(mine.tablas, theirs.tablas)}
      </small>
    </button>
  );
}

/** Špil desno gore: broj karata; prazan = ovo je zadnje dijeljenje ruke. */
export function TablicDeck({ count }: { count: number }) {
  return (
    <span className="tb-deck" data-empty={count === 0 || undefined} role="img" aria-label={sr.tablic.deck(count)}>
      <span className="tb-deck__back" aria-hidden="true" />
      {/* Prazan špil: „0" prigušeno, ne riječ — zaglavlje na 360 px (QA 10.12. B3). */}
      <b aria-hidden="true">{count}</b>
    </span>
  );
}

/** Gomila strane uz sjedište: „14 karata · 1 tabla" i oznaka zadnjeg koji je nosio. */
export function TablicPile({ side, compact = false }: { side: TablicSideLine; compact?: boolean }) {
  return (
    <span className="tb-pile" data-compact={compact || undefined}>
      <span>{sr.tablic.pile(side.cards)}</span>
      {side.tablas > 0 ? <em>{sr.tablic.pileTablas(side.tablas)}</em> : null}
      {side.last ? (
        <span className="tb-last" role="img" aria-label={sr.tablic.lastAria}>
          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
            <path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {compact ? null : sr.tablic.last}
        </span>
      ) : null}
    </span>
  );
}

export type TableCardMark = { group?: number; dim?: boolean; bad?: boolean; collect?: Dir | null };

/**
 * Karte stola (T1–T6). Raspored je mreža koja se smanjuje sa brojem karata;
 * dok je karta iz ruke podignuta, karte su dugmad (dodir mijenja izbor).
 */
export function TablicTable({
  cards,
  marks,
  interactive,
  onTap,
  played,
  playedFrom,
  playedGroup,
  collectPlayed,
  tabla,
  dealKey,
}: {
  cards: readonly Card[];
  marks: ReadonlyMap<string, TableCardMark>;
  interactive: boolean;
  onTap: (card: Card) => void;
  /** Karta koja upravo pada na sto (priča poteza). */
  played?: Card | null;
  playedFrom?: Dir;
  playedGroup?: boolean;
  collectPlayed?: Dir | null;
  tabla?: string | null;
  /** Mijenja se na novu ruku — karte stola ulaze iznova. */
  dealKey: string;
}) {
  const n = cards.length + (played ? 1 : 0);
  const cols = n <= 4 ? 4 : n <= 8 ? 4 : n <= 10 ? 5 : 6;
  const rows = Math.max(1, Math.ceil(n / cols));
  const style = { "--tb-cols": cols, "--tb-rows": rows } as CSSProperties;
  return (
    <div className="tb-table" style={style}>
      <div className="tb-table__cards">
        {cards.map((card, i) => {
          const m = marks.get(card.id) ?? {};
          return (
            <button
              key={`${dealKey}:${card.id}`}
              type="button"
              className="tb-tcard"
              data-group={m.group ? ((m.group - 1) % 3) + 1 : undefined}
              data-dim={m.dim || undefined}
              data-bad={m.bad || undefined}
              data-collect={m.collect ?? undefined}
              disabled={!interactive}
              aria-pressed={interactive ? m.group !== undefined : undefined}
              style={{ "--tb-i": i } as CSSProperties}
              onClick={() => onTap(card)}
            >
              <PlayingCard card={card} size="fluid" />
              {m.group ? (
                <span className="tb-tcard__badge" aria-hidden="true">
                  {m.group}
                </span>
              ) : null}
            </button>
          );
        })}
        {played ? (
          <span
            key={`played:${played.id}`}
            className="tb-tcard tb-tcard--played"
            data-from={playedFrom}
            data-group={playedGroup ? "1" : undefined}
            data-collect={collectPlayed ?? undefined}
          >
            <PlayingCard card={played} size="fluid" />
          </span>
        ) : null}
      </div>
      {tabla ? (
        <div className="tb-tabla" role="status">
          <b>{sr.tablic.tabla}</b>
          <small>{tabla}</small>
        </div>
      ) : null}
    </div>
  );
}

/** Traka nad rukom dok je karta podignuta: šta nosi i dugme (T2–T4). */
export function CaptureStrip({
  strip,
  bad,
  busy,
  onAction,
}: {
  strip: TablicStrip;
  bad: string | null;
  busy: boolean;
  onAction: () => void;
}) {
  return (
    <div className="tb-strip" data-kind={bad ? "bad" : strip.kind} role="status" aria-live="polite">
      <div className="tb-strip__text">
        <b>{bad ?? strip.title}</b>
        <small>
          {bad
            ? null
            : strip.chips.map((chip, i) => (
                <span key={chip + i} className="tb-sum" data-group={(i % 3) + 1}>
                  {chip}
                </span>
              ))}
          <span>{bad ? null : (strip.note ?? (strip.kind === "capture" ? sr.tablic.pick.hintTap : null))}</span>
        </small>
      </div>
      <button type="button" className="tb-go" data-kind={strip.kind} disabled={busy} onClick={onAction}>
        {strip.action}
      </button>
    </div>
  );
}

/** Ostatak stola na kraju ruke (T8). */
export function LeftoverToast({ cards, name }: { cards: readonly Card[]; name: string }) {
  return (
    <div className="tb-leftover" role="status">
      <span className="tb-leftover__cards" aria-hidden="true">
        {cards.slice(0, 3).map((c) => (
          <PlayingCard key={c.id} card={c} size="xs" />
        ))}
      </span>
      <span>
        <b>{sr.tablic.leftover(name)}</b>
        <small>{sr.tablic.leftoverSub(cards.length)}</small>
      </span>
    </div>
  );
}

/** Obračun ruke (T9): red po red, zbir, ukupno i traka do cilja. */
export function TablicHandSummary({
  result,
  mySideId,
  rules,
  myLabel,
  otherLabel,
  isHost,
  hostName,
  nextHandAt,
  tie,
  busy,
  onNextHand,
  onTable,
}: {
  result: TablicHandResult;
  mySideId: string | null;
  rules: TablicRules;
  myLabel: string;
  otherLabel: string;
  isHost: boolean;
  hostName: string;
  nextHandAt?: number | undefined;
  tie: boolean;
  busy: boolean;
  onNextHand: () => void;
  onTable: () => void;
}) {
  const auto = nextHandText(nextHandAt, useCountdown(nextHandAt, 30), sr.tablic.summary.next);
  const rows = tablicHandTable(result, mySideId, rules);
  const total = rows.at(-1)!;
  const target = rules.targetScore;
  return (
    <div className="pk-card-scrim rb-summary-scrim">
      <div className="pk-card tb-summary" role="dialog" aria-modal="true" aria-label={sr.tablic.summary.title(result.handNo)}>
        <h3 className="tb-summary__title">
          {sr.tablic.summary.title(result.handNo)}
          <small>{sr.tablic.score.to(target)}</small>
        </h3>
        <table className="tb-rows">
          <thead>
            <tr>
              <th />
              <th className="tb-mi">{myLabel}</th>
              <th className="tb-vi">{otherLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.label} data-kind={r.kind} style={{ "--tb-row": i } as CSSProperties}>
                <th>
                  {r.label}
                  {r.sub ? <small>{r.sub}</small> : null}
                </th>
                <td data-zero={r.mine === "—" || undefined}>{r.mine}</td>
                <td data-zero={r.theirs === "—" || undefined}>{r.theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="tb-bars">
          <div>
            <span className="tb-mi">{myLabel}</span>
            <i>
              <em style={{ width: `${progressPercent(Number(total.mine), target)}%` }} />
            </i>
            <b>
              {total.mine}/{target}
            </b>
          </div>
          <div>
            <span className="tb-vi">{otherLabel}</span>
            <i>
              <em data-other="true" style={{ width: `${progressPercent(Number(total.theirs), target)}%` }} />
            </i>
            <b>
              {total.theirs}/{target}
            </b>
          </div>
        </div>
        {tie ? <p className="tb-note">{sr.tablic.summary.tie}</p> : null}
        <div className="pk-card__actions">
          {isHost ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onNextHand}>
              {auto?.button ?? sr.tablic.summary.next}
            </button>
          ) : (
            <span className="pk-card__status" aria-live="polite">
              {auto?.status ?? sr.tablic.summary.waitingHost(hostName)}
            </span>
          )}
          <button type="button" className="pk-card__secondary" onClick={onTable}>
            {sr.tablic.summary.table}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tabela partije: ruka po red, zbir i traka do cilja. */
export function TablicTableSheet({
  history,
  mySideId,
  myLabel,
  otherLabel,
  target,
  onClose,
}: {
  history: readonly TablicHandResult[];
  mySideId: string | null;
  myLabel: string;
  otherLabel: string;
  target: number;
  onClose: () => void;
}) {
  const pair = (h: TablicHandResult) => {
    const mine = h.rows.find((r) => r.sideId === mySideId) ?? h.rows[0]!;
    const theirs = h.rows.find((r) => r.sideId !== mine.sideId) ?? mine;
    return [mine, theirs] as const;
  };
  const last = history.at(-1);
  const totals = last ? pair(last).map((r) => r.scoreAfter) : [0, 0];
  return (
    <div className="pk-card-scrim" onClick={onClose}>
      <div className="pk-card tb-summary" role="dialog" aria-modal="true" aria-label={sr.tablic.table.title(target)} onClick={(e) => e.stopPropagation()}>
        <h3 className="tb-summary__title">{sr.tablic.table.title(target)}</h3>
        <table className="tb-rows">
          <thead>
            <tr>
              <th>{sr.tablic.table.hand}</th>
              <th className="tb-mi">{myLabel}</th>
              <th className="tb-vi">{otherLabel}</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => {
              const [m, t] = pair(h);
              return (
                <tr key={h.handNo}>
                  <th>{h.handNo}</th>
                  <td>+{m.points}</td>
                  <td>+{t.points}</td>
                </tr>
              );
            })}
            <tr data-kind="total">
              <th>{sr.tablic.table.total}</th>
              <td>{totals[0]}</td>
              <td>{totals[1]}</td>
            </tr>
          </tbody>
        </table>
        <div className="pk-card__actions">
          <button type="button" className="pk-card__secondary" onClick={onClose}>
            {sr.tablic.table.close}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Kraj partije (T10): isti završni ekran kao u ostalim igrama. */
export function TablicMatchEnd({
  placements,
  mySideId,
  myPlayerId,
  myLabel,
  otherLabel,
  score,
  line,
  playerOf,
  abandoned,
  mode,
  busy,
  onPlayAgain,
  onRematch,
  onLeave,
  onTable,
}: {
  placements: readonly TablicPlacement[];
  mySideId: string | null;
  myPlayerId: string;
  myLabel: string;
  otherLabel: string;
  score: [number, number];
  line: string;
  playerOf: (id: string) => PublicPlayer | undefined;
  abandoned: boolean;
  mode: "quick" | "host" | "guest";
  busy: boolean;
  onPlayAgain: () => void;
  onRematch: () => void;
  onLeave: () => void;
  onTable: () => void;
}) {
  const offer = useFriendOffer({
    game: "tablic",
    mode,
    players: placements.flatMap((p) => p.playerIds.map(playerOf)),
    myPlayerId,
    active: !abandoned,
  });
  const winner = placements.find((p) => p.place === 1);
  const won = winner?.sideId === mySideId;
  const title = abandoned ? sr.tablic.end.abandoned : won ? sr.tablic.end.win : sr.tablic.end.lose;
  return (
    <div className="pk-card-scrim">
      <div className="pk-card bl-end" role="dialog" aria-modal="true" aria-label={title}>
        <h3 data-won={(!abandoned && won) || undefined}>{title}</h3>
        {abandoned ? (
          <p className="bl-end__score">
            <span className="tb-mi">{myLabel}</span> {score[0]} : {score[1]} <span className="tb-vi">{otherLabel}</span>
          </p>
        ) : (
          <>
            <p>{line}</p>
            {/* V4: strana sa bodovima, ispod nje igrači (1 na 1: običan red). */}
            <OfferSides
              sides={placements.map((p) => ({ key: p.sideId, place: p.place, score: p.score, playerIds: p.playerIds }))}
              myPlayerId={myPlayerId}
              playerOf={playerOf}
              offer={offer}
              labelOf={(side) =>
                side.key === mySideId ? <span className="tb-mi">{myLabel}</span> : <span className="tb-vi">{otherLabel}</span>
              }
            />
            {offer.status}
          </>
        )}
        {!abandoned ? <MatchStatsRow game="tablic" /> : null}
        <div className="pk-card__actions">
          {mode === "quick" ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onPlayAgain}>
              {sr.tablic.end.playAgain}
            </button>
          ) : mode === "host" && !abandoned ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onRematch}>
              {sr.tablic.end.rematch}
            </button>
          ) : !abandoned ? (
            <span className="pk-card__status">{sr.poker.waitingRematch}</span>
          ) : null}
          {!abandoned ? (
            <button type="button" className="pk-card__secondary" onClick={onTable}>
              {sr.tablic.end.table}
            </button>
          ) : null}
          <button type="button" className="pk-card__secondary" onClick={onLeave}>
            {sr.tablic.end.home}
          </button>
        </div>
        {!abandoned ? <PushPrompt context="match_end" className="pushprompt--end" /> : null}
        {!abandoned && mode === "quick" ? <ResultReward /> : null}
      </div>
      {offer.layer}
    </div>
  );
}
