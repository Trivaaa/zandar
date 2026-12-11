"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { PublicPlayer, RemiGamePayload } from "@zandar/shared-types";

import { MatchStatsRow } from "@/components/MatchStatsRow";
import { useFriendOffer } from "@/components/friends/FriendOffer";
import { PokerAvatar } from "@/components/poker/PokerParts";
import { PushPrompt } from "@/components/push/PushPrompt";
import { ResultReward } from "@/components/ads/Rewards";
import { nextHandText } from "@/lib/nextHand";
import type { SeatPos } from "@/lib/remiLayout";
import { remiCardShort, signed } from "@/lib/remiView";
import { isCompletedRemiSet } from "@/lib/remiCompleted";
import { sr } from "@/lib/sr";
import { useCountdown } from "@/lib/useCountdown";

/** Sjedište protivnika: avatar, broj karata, bodovi, „otvorio", sat. */
export function RemiSeat({
  player,
  pos,
  at,
  k,
  w,
  count,
  score,
  opened,
  out,
  active,
  seconds,
  caption,
  reaction,
  onTap,
}: {
  player: PublicPlayer;
  pos: SeatPos;
  at: { x: number; y: number };
  k: number;
  /** Širina mjesta u gornjem redu; usko mjesto pokazuje ✓ umjesto „Na stolu". */
  w: number;
  count: number;
  score: number;
  opened: boolean;
  out: boolean;
  active: boolean;
  seconds: number | null;
  caption: string | null;
  reaction?: ReactNode;
  onTap?: ((anchor: DOMRect) => void) | undefined;
}) {
  const away = player.connectionStatus !== "connected";
  const style = { left: at.x, top: at.y, width: w, "--k": k } as CSSProperties;
  const compact = w < 138 * k;
  return (
    <div
      className="rm-seat"
      style={style}
      data-pos={pos}
      data-active={active ? "" : undefined}
      data-away={away ? "" : undefined}
      data-out={out ? "" : undefined}
      data-seat-id={player.id}
    >
      <button
        type="button"
        className="rm-seat__av"
        aria-label={player.displayName}
        disabled={!onTap}
        onClick={(e) => onTap?.(e.currentTarget.getBoundingClientRect())}
      >
        <PokerAvatar player={player} />
        <span className="rm-seat__n" aria-label={sr.remi.cardsCount(count)}>
          {count}
        </span>
        {seconds !== null ? (
          <span className="rm-seat__t" data-low={seconds <= 10 ? "" : undefined}>
            {Math.ceil(seconds)}
          </span>
        ) : null}
      </button>
      <span className="rm-seat__info">
        <span className="rm-seat__name">{player.displayName}</span>
        <span className="rm-seat__line">
          <b>{signed(score)}</b>
          {away ? sr.remi.away : out ? sr.remi.outLabel : opened ? <i aria-label={sr.remi.opened}>{compact ? "✓" : sr.remi.opened}</i> : null}
        </span>
      </span>
      {caption ? (
        <span key={caption} className="rm-seat__cap">
          {caption}
        </span>
      ) : null}
      {reaction ? <span className="rm-seat__react">{reaction}</span> : null}
    </div>
  );
}

/** Uspravan telefon (R0): Remi se igra položeno. */
export function RotatePhone({ onLandscape, onLeave }: { onLandscape: (() => void) | null; onLeave: () => void }) {
  return (
    <div className="rm-rotate" role="dialog" aria-modal="true" aria-label={sr.remi.rotate.title}>
      <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="7.5" y="2.5" width="9" height="15" rx="1.8" />
        <path d="M3 14.5a9 9 0 0 0 7.5 7M10.5 18.5v3H7.6" />
      </svg>
      <h2>{sr.remi.rotate.title}</h2>
      <p>{sr.remi.rotate.body}</p>
      {onLandscape ? (
        <button type="button" className="rm-btn rm-btn--go" onClick={onLandscape}>
          {sr.remi.rotate.button}
        </button>
      ) : null}
      <button type="button" className="rm-btn" onClick={onLeave}>
        {sr.remi.rotate.leave}
      </button>
    </div>
  );
}

type PlayerOf = (id: string) => PublicPlayer | undefined;
const nameFor = (state: RemiGamePayload, playerOf: PlayerOf, id: string) =>
  id === state.myPlayerId ? sr.remi.you : (playerOf(id)?.displayName ?? "");

/** Kraj ruke (R10): ko je zatvorio, šta je kome ostalo, bodovi. */
export function RemiHandSummary({
  state,
  playerOf,
  isHost,
  hostName,
  last,
  busy,
  onNext,
  onTable,
}: {
  state: RemiGamePayload;
  playerOf: PlayerOf;
  isHost: boolean;
  hostName: string;
  last: boolean;
  busy: boolean;
  onNext: () => void;
  onTable: () => void;
}) {
  const h = state.lastHand!;
  const remaining = useCountdown(state.nextHandAt, 30);
  const auto = last ? null : nextHandText(state.nextHandAt, remaining, sr.remi.summary.next);
  const title = sr.remi.summary.title(h.dealNo);
  const rows = [...h.rows].sort((a, b) => a.points - b.points);
  return (
    <div className="pk-card-scrim rm-scrim">
      <div className="pk-card rm-card-panel" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        <p>
          {h.kind === "dead"
            ? sr.remi.summary.dead
            : (h.kind === "hand" ? sr.remi.summary.closedHand : sr.remi.summary.closed)(
                h.closerId === state.myPlayerId,
                nameFor(state, playerOf, h.closerId!),
              )}
        </p>
        <div className="rm-rows">
          {rows.map((r) => (
            <div key={r.playerId} className="rm-row" data-me={r.playerId === state.myPlayerId ? "" : undefined}>
              <b>{nameFor(state, playerOf, r.playerId)}</b>
              <span className="rm-row__left">
                {r.closed
                  ? sr.remi.summary.closedTag
                  : `${r.opened ? "" : `${sr.remi.notOpenedTag} · `}${r.left.map(remiCardShort).join(" ")}`}
              </span>
              <span className="rm-row__pts" data-good={r.points < 0 ? "" : undefined}>
                {signed(r.points)}
              </span>
              <span className="rm-row__sum">{signed(r.scoreAfter)}</span>
            </div>
          ))}
        </div>
        <div className="pk-card__actions rm-actions">
          <button type="button" className="pk-card__secondary" onClick={onTable}>
            {sr.remi.table.open}
          </button>
          {isHost || last ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onNext}>
              {last ? sr.remi.summary.toEnd : (auto?.button ?? sr.remi.summary.next)}
            </button>
          ) : (
            <span className="pk-card__status" aria-live="polite">
              {auto?.status ?? sr.remi.summary.waitingHost(hostName)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Tabela meča: ruke po kolonama, igrači po redovima. */
export function RemiGrid({ state, playerOf }: { state: RemiGamePayload; playerOf: PlayerOf }) {
  const seats = [...state.seats].sort((a, b) => a.score - b.score);
  return (
    <div className="rm-grid-wrap">
      <table className="rm-grid">
        <thead>
          <tr>
            <th />
            {state.history.map((h) => (
              <th key={h.dealNo}>{h.dealNo}</th>
            ))}
            <th>{sr.remi.table.total}</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((s) => (
            <tr key={s.playerId} data-me={s.playerId === state.myPlayerId ? "" : undefined}>
              <th>{nameFor(state, playerOf, s.playerId)}</th>
              {state.history.map((h) => {
                const r = h.rows.find((x) => x.playerId === s.playerId);
                return (
                  <td key={h.dealNo} data-good={r && r.points < 0 ? "" : undefined}>
                    {r ? signed(r.points) : "—"}
                  </td>
                );
              })}
              <td className="rm-grid__sum">{signed(s.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RemiTableSheet({
  state,
  playerOf,
  onClose,
}: {
  state: RemiGamePayload;
  playerOf: PlayerOf;
  onClose: () => void;
}) {
  return (
    <div className="pk-card-scrim rm-scrim rm-scrim--top" onClick={onClose}>
      <div
        className="pk-card rm-card-panel"
        role="dialog"
        aria-modal="true"
        aria-label={sr.remi.table.title}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{sr.remi.table.title}</h3>
        {state.history.length === 0 ? <p>{sr.remi.table.empty}</p> : <RemiGrid state={state} playerOf={playerOf} />}
        <p className="rm-note">{sr.remi.table.note}</p>
        {state.melds.length > 0 ? (
          <section className="rm-review" aria-label={sr.remi.confirmedMelds}>
            <h4>{sr.remi.confirmedMelds}</h4>
            <p>{sr.remi.meldReviewNote}</p>
            {state.melds.map((m) => (
              <div key={m.id} className="rm-review__meld">
                <b>{nameFor(state, playerOf, m.ownerId)}{isCompletedRemiSet(m) ? ` · ${sr.remi.completedSet}` : ""}</b>
                <div className="rm-review__cards">
                  {m.slots.map(({ card }) => <span key={card.id} data-red={!card.joker && (card.suit === "hearts" || card.suit === "diamonds") ? "" : undefined}>{remiCardShort(card)}</span>)}
                </div>
              </div>
            ))}
          </section>
        ) : null}
        <div className="pk-card__actions rm-actions">
          <button type="button" className="pk-card__secondary" onClick={onClose}>
            {sr.remi.table.close}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Kraj meča (R11). */
export function RemiMatchEnd({
  state,
  playerOf,
  mode,
  busy,
  onPlayAgain,
  onRematch,
  onLeave,
  onTable,
}: {
  state: RemiGamePayload;
  playerOf: PlayerOf;
  mode: "quick" | "host" | "guest";
  busy: boolean;
  onPlayAgain: () => void;
  onRematch: () => void;
  onLeave: () => void;
  onTable: () => void;
}) {
  const offer = useFriendOffer({
    game: "remi",
    mode,
    players: state.placements.map((p) => playerOf(p.playerId)),
    myPlayerId: state.myPlayerId,
    active: true,
  });
  const winners = state.placements.filter((p) => p.place === 1);
  const won = winners.some((p) => p.playerId === state.myPlayerId);
  const title = won ? sr.remi.end.win : sr.remi.end.lose(winners.map((p) => nameFor(state, playerOf, p.playerId)).join(", "));
  return (
    <div className="pk-card-scrim rm-scrim">
      <div className="pk-card rm-card-panel" role="dialog" aria-modal="true" aria-label={title}>
        <h3 data-won={won || undefined}>{title}</h3>
        <div className="rm-rows">
          {state.placements.map((p) => (
            <div key={p.playerId} className="rm-row rm-row--end" data-me={p.playerId === state.myPlayerId ? "" : undefined}>
              <span className="rm-row__place">{p.place}.</span>
              {offer.avatar(playerOf(p.playerId))}
              <span className="fo-name">
                <b>{nameFor(state, playerOf, p.playerId)}</b>
                {offer.sub(playerOf(p.playerId))}
              </span>
              <span className="rm-row__sum">{signed(p.score)}</span>
              {offer.action(playerOf(p.playerId)) ?? <span />}
            </div>
          ))}
        </div>
        {offer.status}
        <MatchStatsRow game="remi" />
        <div className="pk-card__actions rm-actions">
          <button type="button" className="pk-card__secondary" onClick={onLeave}>
            {sr.remi.end.home}
          </button>
          <button type="button" className="pk-card__secondary" onClick={onTable}>
            {sr.remi.table.open}
          </button>
          {mode === "quick" ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onPlayAgain}>
              {sr.remi.end.playAgain}
            </button>
          ) : mode === "host" ? (
            <button type="button" className="pk-card__primary" disabled={busy} onClick={onRematch}>
              {sr.remi.end.rematch}
            </button>
          ) : (
            <span className="pk-card__status">{sr.poker.waitingRematch}</span>
          )}
        </div>
        <PushPrompt context="match_end" className="pushprompt--end" />
        <ResultReward />
      </div>
      {offer.layer}
    </div>
  );
}

/** Učitaj slike lica unaprijed: prva karta koju neko spusti ne smije doletjeti prazna. */
export function usePreloadCards(): void {
  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    for (const s of ["S", "H", "D", "C"]) {
      for (const r of ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]) {
        const img = new Image();
        img.src = `/cards/${r}${s}.webp`;
        imgs.push(img);
      }
    }
  }, []);
}
