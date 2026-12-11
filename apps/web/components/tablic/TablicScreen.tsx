"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type {
  AbandonVote,
  Card,
  PublicPlayer,
  ReactionType,
  TableTheme,
  TablicAction,
  TablicGamePayload,
} from "@zandar/shared-types";

import { ReactionFab } from "@/components/ReactionFab";
import { ReviewAsk } from "@/components/ReviewAsk";
import { RulesModal } from "@/components/RulesModal";
import { BelaReportSheet, BugButton, ReportMenuRow, TurnBar } from "@/components/bela/BelaParts";
import { FeltHeader } from "@/components/felt/FeltHeader";
import { PlayerHand } from "@/components/felt/PlayerHand";
import { PlayerSeat } from "@/components/felt/PlayerSeat";
import { ReactionBubble } from "@/components/overlay/EmojiReactions";
import { GameMenuSheet } from "@/components/overlay/GameMenuSheet";
import { LeaveTableSheet } from "@/components/overlay/LeaveTableSheet";
import { PauseAbandonOverlay } from "@/components/overlay/PauseAbandonOverlay";
import { Toast } from "@/components/overlay/Toast";
import { runBackHandler, useBackHandler, useBrowserBackGuard } from "@/lib/backHandlers";
import { belaOverlayPhase } from "@/lib/belaView";
import { HAPTIC, vibrate } from "@/lib/haptics";
import { isNative } from "@/lib/platform";
import type { ActiveReaction } from "@/lib/reactions";
import { arrangeSeats } from "@/lib/seating";
import { sr } from "@/lib/sr";
import {
  sortTablicHand,
  tablicGroupIndex,
  tablicOtherLabel,
  tablicPhaseLabel,
  tablicReportContext,
  tablicSelectionGroups,
  tablicSides,
  tablicStrip,
  tablicSuggest,
  tablicToggle,
  tablicTurnCaption,
  tablicTurnText,
} from "@/lib/tablicView";
import { uiTrail } from "@/lib/uiTrail";
import { useCountdown } from "@/lib/useCountdown";
import { useTablicBeat } from "@/lib/useTablicBeat";

import {
  CaptureStrip,
  LeftoverToast,
  TablicDeck,
  TablicHandSummary,
  TablicMatchEnd,
  TablicPile,
  TablicScore,
  TablicTable,
  TablicTableSheet,
  type Dir,
  type TableCardMark,
} from "./TablicParts";

const TOAST_MS = 3500;
const BAD_MS = 1800;
/** Odbijanja koja znače samo „stanje je otišlo dalje" — bez poruke igraču. */
const QUIET_ERRORS = new Set(["NOT_YOUR_TURN", "STALE_STATE", "INVALID_GAME_PHASE", "INVALID_ACTION", "INVALID_PHASE"]);

export type TablicScreenProps = {
  state: TablicGamePayload;
  tableTheme?: TableTheme | undefined;
  /** Javni sto (Quick Play): kraj meča nudi „Igraj ponovo", ne revanš. */
  isQuickPlay: boolean;
  onAction: (action: TablicAction) => Promise<void>;
  onNextHand: () => Promise<void>;
  onRematch: () => Promise<void>;
  onNewTable: () => Promise<void>;
  onReact: (type: ReactionType) => Promise<void>;
  onLeave: () => void;
  onWaitMore?: (() => Promise<void>) | undefined;
  onAbandonVote?: ((vote: AbandonVote) => Promise<void>) | undefined;
  activeReactions: ActiveReaction[];
  onPlayerTap?: ((player: PublicPlayer, anchor: DOMRect) => void) | undefined;
  /** Pregled (`/dev/tablic`): tabela otvorena odmah. */
  initialTableOpen?: boolean | undefined;
  /** Pregled: karta podignuta odmah (T2). */
  initialPick?: string | undefined;
  /** Naša veza sa stolom je prekinuta — potez zaključan. */
  offline?: boolean | undefined;
};

type Pick = { v: number; id: string; sel: string[] };

/**
 * Tablić sto (tabla `UI_Tablic`, docs/tablic-spec.md). Isti felt, podloge,
 * `PlayerSeat`, meni, reakcije, pauza i list za izlazak kao Bela; novo je
 * biranje nošenja: dodir na kartu ruke označi najbolje nošenje (grupe u boji
 * i sa brojem), dodir na sto mijenja izbor, drugi dodir ili prevlačenje igra.
 * Priča poteza (`useTablicBeat`) ide istim tempom kojim server čeka sa satom.
 * Server je sudija; klijent samo ne šalje izbor koji ne bi prošao.
 */
export function TablicScreen({
  state,
  tableTheme,
  isQuickPlay,
  onAction,
  onNextHand,
  onRematch,
  onNewTable,
  onReact,
  onLeave,
  onWaitMore,
  onAbandonVote,
  activeReactions,
  onPlayerTap,
  initialTableOpen = false,
  initialPick,
  offline = false,
}: TablicScreenProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(initialTableOpen);
  const [reportOpen, setReportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busyAt, setBusyAt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const inflight = useRef(false);
  const busy = running || busyAt === state.stateVersion || offline;

  const beat = useTablicBeat(state);
  const view = beat.view;

  const initial = (): Pick | null => {
    const card = initialPick ? state.myCards.find((c) => c.id === initialPick) : undefined;
    return card ? { v: state.stateVersion, id: card.id, sel: tablicSuggest(card, state.table, state.rules) } : null;
  };
  const [pickState, setPick] = useState<Pick | null>(initial);
  const pick = pickState && pickState.v === state.stateVersion ? pickState : null;
  const [bad, setBad] = useState<{ v: number; id: string; reason: string } | null>(null);
  const badNow = bad && bad.v === state.stateVersion ? bad : null;

  const playerOf = (id: string) => state.players.find((p) => p.id === id);
  const nameOf = (id: string) => playerOf(id)?.displayName ?? "";
  const me = playerOf(state.myPlayerId);
  const four = state.rules.playerCount === 4;
  const matchOver = state.phase === "match_finished" || state.phase === "abandoned";
  const handOver = state.phase === "hand_complete";
  // Isto kao Bela: prekid veze = pauza, pa glasanje (`PauseAbandonOverlay`).
  const pausePhase = belaOverlayPhase(state);
  const interrupted = pausePhase !== null;
  const myTurn =
    state.phase === "playing" && !interrupted && !offline && !beat.busy && state.currentPlayerId === state.myPlayerId;
  const totalSeconds = state.rules.turnTimeoutSeconds;
  const turnSeconds = useCountdown(state.turnDeadline, totalSeconds);
  const pauseTotalMs = state.interruption ? Math.max(1, state.interruption.endsAt - state.interruption.startedAt) : 1;
  const pauseSeconds = useCountdown(state.interruption?.endsAt, pauseTotalMs / 1000);
  const waiting =
    state.players.find((p) => p.connectionStatus !== "connected" && !p.left) ??
    state.players.find((p) => p.connectionStatus !== "connected");

  const [mine, theirs] = tablicSides(view);
  const myLabel = four ? sr.tablic.score.mi : sr.tablic.score.ti;
  const otherLabel = tablicOtherLabel(state);
  const target = state.rules.targetScore;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!bad) return;
    const t = setTimeout(() => setBad(null), BAD_MS);
    return () => clearTimeout(t);
  }, [bad]);

  const seats = arrangeSeats(state.players, state.myPlayerId);
  const dirOf = (id: string): Dir =>
    id === state.myPlayerId ? "bottom" : id === seats.partner?.id ? "top" : id === seats.oppL?.id ? "left" : "right";
  const sideOf = (playerId: string) => state.sides.find((s) => s.playerIds.includes(playerId));
  const dirOfSide = (sideId: string): Dir => {
    if (sideId === state.mySideId) return "bottom";
    const side = state.sides.find((s) => s.id === sideId);
    const turnPlayer = beat.plan?.turn.playerId;
    const id = turnPlayer && side?.playerIds.includes(turnPlayer) ? turnPlayer : side?.playerIds[0];
    return id ? dirOf(id) : "top";
  };
  const sideName = (sideId: string) =>
    sideId === state.mySideId ? (four ? sr.tablic.score.mi : sr.tablic.you) : four ? sr.tablic.score.vi : otherLabel;

  const requestLeave = () => {
    if (matchOver) onLeave();
    else setLeaveOpen(true);
  };
  useBackHandler(true, () => {
    if (matchOver) onLeave();
    else setMenuOpen(true);
  });
  useBackHandler(menuOpen, () => setMenuOpen(false));
  useBackHandler(rulesOpen, () => setRulesOpen(false));
  useBackHandler(tableOpen, () => setTableOpen(false));
  useBackHandler(reportOpen, () => setReportOpen(false));
  useBrowserBackGuard(!isNative, !matchOver, () => void runBackHandler());

  function showError(err: unknown) {
    const code = err instanceof Error ? err.message : "";
    if (QUIET_ERRORS.has(code)) return;
    setToast(
      code === "GAME_PAUSED"
        ? sr.tablic.errors.paused
        : code === "INVALID_CAPTURE" || code === "CARD_NOT_ON_TABLE"
          ? sr.tablic.errors.invalid
          : sr.tablic.errors.generic,
    );
  }

  async function act(action: TablicAction) {
    if (busy || inflight.current) return;
    inflight.current = true;
    setBusyAt(state.stateVersion);
    uiTrail("send", `play ${action.cardId} [${action.captureIds.join(",")}]`);
    vibrate(HAPTIC.play);
    try {
      await onAction(action);
      uiTrail("ok");
    } catch (err) {
      uiTrail("error", err instanceof Error ? err.message : "?");
      setBusyAt(null);
      showError(err);
    } finally {
      inflight.current = false;
    }
  }

  async function run(fn: () => Promise<void>) {
    if (running || inflight.current) return;
    inflight.current = true;
    setRunning(true);
    try {
      await fn();
    } catch (err) {
      showError(err);
    } finally {
      inflight.current = false;
      setRunning(false);
    }
  }

  // ---- ruka i izbor ----
  const handCards = beat.handHidden ? [] : sortTablicHand(state.myCards, state.rules);
  const pickedCard = pick ? state.myCards.find((c) => c.id === pick.id) : undefined;
  const lastCardOfHand =
    state.deckCount === 0 &&
    state.seats.every((s) => (s.playerId === state.myPlayerId ? s.handCount === 1 : s.handCount === 0));
  const selectable = myTurn && !busy;

  function choose(card: Card) {
    vibrate(HAPTIC.lift);
    setPick({ v: state.stateVersion, id: card.id, sel: tablicSuggest(card, state.table, state.rules) });
  }

  function play(card: Card, sel: readonly string[]) {
    if (!tablicSelectionGroups(card, state.table, state.rules, sel)) {
      setToast(sr.tablic.errors.invalid);
      return;
    }
    void act({ type: "play", cardId: card.id, captureIds: [...sel] });
  }

  function onCard(card: Card) {
    if (!selectable) {
      uiTrail("tap-blocked", `${card.id} ${!myTurn ? "nije potez" : "čeka"}`);
      return;
    }
    uiTrail("tap", card.id);
    // Drugi dodir na istu kartu igra izabrano nošenje (isto kao ostale igre).
    if (pick?.id === card.id) play(card, pick.sel);
    else choose(card);
  }

  function onTableCard(card: Card) {
    if (!selectable || !pickedCard || !pick) return;
    const r = tablicToggle(pickedCard, state.table, state.rules, pick.sel, card.id);
    uiTrail("table-tap", `${card.id} ${r.ok ? "ok" : "ne ide"}`);
    if (r.ok) {
      setPick({ ...pick, sel: r.selection });
      setBad(null);
    } else {
      vibrate(HAPTIC.error);
      setBad({ v: state.stateVersion, id: card.id, reason: r.reason });
    }
  }

  const preDrag = useRef<Pick | null>(null);
  const onDragStart = (card: Card) => {
    preDrag.current = pick;
    if (pick?.id !== card.id) choose(card);
  };
  const onDragCancel = () => setPick(preDrag.current);
  const onDragDrop = (card: Card) => {
    uiTrail("drop", card.id);
    if (!selectable) return onDragCancel();
    // Ista karta: izbor koji je igrač složio; nova karta: predloženo nošenje.
    const sel = preDrag.current?.id === card.id ? preDrag.current.sel : tablicSuggest(card, state.table, state.rules);
    play(card, sel);
  };

  // ---- sto: oznake ----
  const stage = beat.stage;
  const turn = beat.plan?.turn ?? null;
  const marks = new Map<string, TableCardMark>();
  let played: Card | null = null;
  let collectPlayed: Dir | null = null;
  if (turn && stage && stage !== "deal" && stage !== "leftover" && stage !== "hold") {
    played = turn.card;
    const showGroups = stage === "capture" || stage === "tabla" || stage === "collect";
    const to = stage === "collect" ? dirOf(turn.playerId) : null;
    if (showGroups) {
      turn.groups.forEach((g, i) => g.cardIds.forEach((id) => marks.set(id, { group: i + 1, collect: to })));
    }
    collectPlayed = to;
  } else if (turn && stage === "leftover" && turn.leftoverSideId) {
    const to = dirOfSide(turn.leftoverSideId);
    for (const c of turn.leftover) marks.set(c.id, { collect: to });
  } else if (pick && pickedCard && !beat.busy) {
    const groups = tablicSelectionGroups(pickedCard, state.table, state.rules, pick.sel) ?? [];
    const index = tablicGroupIndex(groups);
    for (const c of state.table) {
      const g = index.get(c.id);
      marks.set(c.id, { ...(g ? { group: g } : {}), ...(groups.length > 0 && !g ? { dim: true } : {}) });
    }
  }
  if (badNow) marks.set(badNow.id, { ...(marks.get(badNow.id) ?? {}), bad: true });
  const tablaText =
    stage === "tabla" && turn ? (turn.playerId === state.myPlayerId ? sr.tablic.tablaMe : sr.tablic.tablaBy(nameOf(turn.playerId))) : null;
  // Tuđe nošenje se i napiše (QA P2): igrač vidi zašto je baš to otišlo.
  const caption =
    turn && turn.playerId !== state.myPlayerId && (stage === "capture" || stage === "tabla" || stage === "collect")
      ? tablicTurnCaption(turn, state.rules, nameOf(turn.playerId))
      : null;
  const leftoverShown =
    turn && turn.leftoverSideId && turn.leftover.length > 0 && (stage === "leftover" || stage === "hold") ? turn : null;

  const strip =
    pick && pickedCard && myTurn
      ? tablicStrip(pickedCard, state.table, state.rules, pick.sel, { lastCardOfHand })
      : null;
  const turnLine = tablicTurnText(state, { offline, interrupted }) ;
  // Dok se priča prethodni potez, uputa „Tvoj red" čeka kraj priče.
  const turnText = beat.busy && turnLine?.active ? null : turnLine;

  function reactionFor(id: string) {
    const r = [...activeReactions].reverse().find((x) => x.playerId === id);
    return r ? <ReactionBubble type={r.type as ReactionType} visible /> : undefined;
  }

  function renderSeat(player: PublicPlayer, orientation: Dir, className: string, style: CSSProperties) {
    const seat = state.seats.find((s) => s.playerId === player.id);
    if (!seat) return null;
    const away = player.connectionStatus !== "connected";
    const side = sideOf(player.id);
    const line = side?.id === mine.id ? mine : theirs;
    // U 2 na 2 gomila je zajednička: crta se jednom, kod prvog igrača strane.
    const showPile = !four || side?.playerIds[0] === player.id || side?.id === state.mySideId;
    return (
      <PlayerSeat
        key={player.id}
        player={player}
        orientation={orientation}
        teamTone={side?.id === state.mySideId ? "a" : "b"}
        isActive={state.phase === "playing" && !interrupted && !beat.busy && state.currentPlayerId === player.id}
        secondsRemaining={turnSeconds}
        totalSeconds={totalSeconds}
        cardCount={seat.handCount}
        statusText={away ? sr.bela.seat.waitingConnection : undefined}
        adornment={
          <>
            {state.dealerId === player.id && !matchOver ? (
              <span className="rb-tags">
                <span className="pk-tag" data-tag="D">
                  {sr.bela.seat.dealer}
                </span>
              </span>
            ) : null}
            {showPile && side?.id !== state.mySideId ? (
              <span className="tb-seat-pile">
                <TablicPile side={line} compact={four} />
              </span>
            ) : null}
          </>
        }
        reaction={reactionFor(player.id)}
        onTap={onPlayerTap ? (anchor) => onPlayerTap(player, anchor) : undefined}
        className={[className, "z-20", away ? "pk-away" : ""].filter(Boolean).join(" ")}
        style={style}
      />
    );
  }

  const mode: "quick" | "host" | "guest" = isQuickPlay ? "quick" : me?.isHost ? "host" : "guest";
  const host = state.players.find((p) => p.isHost);
  const showSummary = handOver && !beat.busy && state.lastHand !== null;
  const tie =
    state.lastHand !== null &&
    (() => {
      const scores = state.lastHand.rows.map((r) => r.scoreAfter);
      const top = Math.max(...scores);
      return top >= target && scores.filter((s) => s === top).length > 1;
    })();
  const dealKey = `${state.handNo}`;
  const totalTablas = state.history.length > 0 ? state.history.reduce((s, h) => s + (h.rows.find((r) => r.sideId === state.mySideId)?.tablas ?? 0), 0) : 0;

  const pauseFrame =
    pausePhase === "abandoned"
      ? "absolute inset-0 z-50"
      : pausePhase === "abandon_vote"
        ? "absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        : "absolute inset-x-0 z-50 flex justify-center p-3 top-[calc(var(--safe-top)+var(--stage-header-h))]";

  return (
    <div className="h-[100dvh] w-full bg-surface flex justify-center">
      <div
        className="felt-stage relative h-full w-full max-w-[600px] overflow-hidden md:shadow-2xl md:ring-1 md:ring-black/40"
        data-game="tablic"
        data-partner={seats.partner ? "true" : "false"}
        data-sides={four ? "true" : "false"}
        data-table={tableTheme}
        data-strip={strip ? "true" : undefined}
        data-beat={stage ?? undefined}
        // Trajanja letova iz tempa servera (`TABLIC_PACE`), da CSS i sat
        // sljedećeg igrača idu istim ritmom.
        style={
          {
            "--tb-play-ms": `${state.pace.playMs}ms`,
            "--tb-collect-ms": `${state.pace.collectMs}ms`,
            "--tb-tabla-ms": `${state.pace.tablaMs}ms`,
            "--tb-leftover-ms": `${state.pace.leftoverMs}ms`,
            "--tb-deal-ms": `${state.pace.dealFlightMs}ms`,
            "--tb-deal-stagger": `${state.pace.dealStaggerMs}ms`,
          } as CSSProperties
        }
      >
        <FeltHeader onMenu={() => setMenuOpen(true)}>
          <span className="rb-head tb-head">
            <b className="rb-head__phase">{tablicPhaseLabel(state)}</b>
            <TablicScore
              mine={mine}
              theirs={theirs}
              myLabel={myLabel}
              otherLabel={otherLabel}
              target={target}
              onOpen={() => setTableOpen(true)}
            />
            <TablicDeck count={view.deckCount} />
          </span>
        </FeltHeader>

        {seats.partner
          ? renderSeat(seats.partner, "top", "absolute left-1/2 -translate-x-1/2", {
              top: "calc(var(--safe-top) + var(--stage-header-h) + var(--stage-partner-lift))",
            })
          : null}
        {seats.oppL ? renderSeat(seats.oppL, "left", "absolute left-1 -translate-y-1/2 pl-safe-left", { top: "var(--table-mid)" }) : null}
        {seats.oppR ? renderSeat(seats.oppR, "right", "absolute right-1 -translate-y-1/2 pr-safe-right", { top: "var(--table-mid)" }) : null}

        <div
          className="tb-box absolute left-1/2 -translate-x-1/2 z-10"
          {...(selectable && pick ? { "data-drag-target": true } : {})}
          style={{
            top: "var(--table-top)",
            bottom: "var(--table-bottom)",
            width: "calc(100% - 2 * var(--seat-gutter))",
          }}
        >
          <TablicTable
            cards={beat.table}
            marks={marks}
            interactive={selectable && !!pick}
            onTap={onTableCard}
            played={played}
            playedFrom={turn ? dirOf(turn.playerId) : "bottom"}
            playedGroup={stage === "capture" || stage === "tabla"}
            collectPlayed={collectPlayed}
            tabla={tablaText}
            dealKey={dealKey}
          />
          {caption ? (
            <p className="tb-caption" role="status">
              {caption}
            </p>
          ) : null}
          {leftoverShown && leftoverShown.leftoverSideId ? (
            <LeftoverToast cards={leftoverShown.leftover} name={sideName(leftoverShown.leftoverSideId)} />
          ) : null}
        </div>

        {/* Nad rukom: traka nošenja ili uputa, i tvoja gomila. */}
        {!matchOver ? (
          <div className="tb-above absolute left-0 right-0 z-30" style={{ bottom: "var(--stage-hand-top)" }}>
            {strip && pickedCard ? (
              <CaptureStrip
                strip={strip}
                bad={badNow?.reason ?? null}
                busy={busy}
                onAction={() => play(pickedCard, pick!.sel)}
              />
            ) : (
              <div className="tb-mine-row">
                {turnText && !handOver ? <TurnBar text={turnText.text} active={turnText.active} warn={false} /> : <span />}
                <TablicPile side={mine} />
              </div>
            )}
          </div>
        ) : null}

        <div className="absolute bottom-0 left-0 right-0 pb-safe-bottom z-20">
          {handCards.length > 0 ? (
            <PlayerHand
              key={`${state.handNo}:${state.dealNo}`}
              cards={handCards}
              selectedCardId={pick?.id ?? null}
              disabledCardIds={selectable ? [] : handCards.map((c) => c.id)}
              idle={!selectable}
              animateDeal
              onSelect={onCard}
              {...(selectable ? { onDragStart, onDragDrop, onDragCancel } : {})}
            />
          ) : null}
        </div>

        {!strip ? (
          <ReactionFab
            onReact={onReact}
            disabled={interrupted}
            aboveFab={<BugButton onClick={() => setReportOpen(true)} />}
            style={{ bottom: "var(--fab-bottom, calc(var(--stage-hand-top) - var(--safe-bottom)))" }}
          />
        ) : null}

        {showSummary && !matchOver && state.lastHand ? (
          <TablicHandSummary
            key={`sum-${state.lastHand.handNo}`}
            result={state.lastHand}
            mySideId={state.mySideId}
            rules={state.rules}
            myLabel={myLabel}
            otherLabel={otherLabel}
            isHost={me?.isHost === true}
            hostName={host?.displayName ?? ""}
            nextHandAt={state.nextHandAt}
            tie={tie}
            busy={busy}
            onNextHand={() => void run(onNextHand)}
            onTable={() => setTableOpen(true)}
          />
        ) : null}

        {state.phase === "match_finished" && !beat.busy ? (
          <ReviewAsk
            game="tablic"
            matchId={state.matchId}
            won={state.placements.some((p) => p.sideId === state.mySideId && p.place === 1)}
            quickPlay={isQuickPlay}
          />
        ) : null}

        {matchOver && !beat.busy && pausePhase !== "abandoned" ? (
          <TablicMatchEnd
            placements={state.placements}
            mySideId={state.mySideId}
            myPlayerId={state.myPlayerId}
            myLabel={myLabel}
            otherLabel={otherLabel}
            score={[mine.score, theirs.score]}
            line={sr.tablic.end.line(state.rules.playerCount, target, state.history.length, totalTablas)}
            playerOf={playerOf}
            abandoned={state.phase === "abandoned"}
            mode={mode}
            busy={busy}
            onPlayAgain={() => void run(onNewTable)}
            onRematch={() => void run(onRematch)}
            onLeave={onLeave}
            onTable={() => setTableOpen(true)}
          />
        ) : null}

        {tableOpen ? (
          <TablicTableSheet
            history={state.history}
            mySideId={state.mySideId}
            myLabel={myLabel}
            otherLabel={otherLabel}
            target={target}
            onClose={() => setTableOpen(false)}
          />
        ) : null}

        {menuOpen ? (
          <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => setMenuOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
              <GameMenuSheet
                game="tablic"
                title={sr.games.tablic.name}
                subtitle={sr.tablic.menuLine(state.rules.playerCount, target)}
                extra={
                  <ReportMenuRow
                    onClick={() => {
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                  />
                }
                onRules={() => {
                  setMenuOpen(false);
                  setRulesOpen(true);
                }}
                onLeave={() => {
                  setMenuOpen(false);
                  requestLeave();
                }}
                onClose={() => setMenuOpen(false)}
              />
            </div>
          </div>
        ) : null}

        {pausePhase ? (
          <div className={pauseFrame}>
            <PauseAbandonOverlay
              phase={pausePhase}
              players={state.players}
              waitingForName={waiting?.displayName}
              waitingLeft={waiting?.left === true}
              myPlayerId={state.myPlayerId}
              {...(state.interruption ? { remainingMs: pauseSeconds * 1000, totalMs: pauseTotalMs } : {})}
              {...(state.interruption?.votes ? { abandonVotes: state.interruption.votes } : {})}
              {...(onWaitMore ? { onWait: () => void run(onWaitMore) } : {})}
              {...(onAbandonVote ? { onVote: (v: AbandonVote) => void run(() => onAbandonVote(v)) } : {})}
              onLeave={requestLeave}
            />
          </div>
        ) : null}

        <Toast
          message={toast ?? ""}
          visible={toast != null}
          className="absolute left-1/2 -translate-x-1/2 z-50 max-w-[90vw]"
          style={{ bottom: "calc(var(--stage-hand-top) + 4.5rem)" }}
        />

        <RulesModal game="tablic" isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />

        {reportOpen ? (
          <BelaReportSheet context={tablicReportContext(state)} topics="tablic" onClose={() => setReportOpen(false)} />
        ) : null}

        {leaveOpen ? (
          <LeaveTableSheet
            onConfirm={() => {
              setLeaveOpen(false);
              onLeave();
            }}
            onClose={() => setLeaveOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}
