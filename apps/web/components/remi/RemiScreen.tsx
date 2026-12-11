"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as RPointerEvent } from "react";
import { classifyRemiMeld } from "@zandar/game-core";
import type {
  AbandonVote,
  FeedbackSnapshot,
  PublicPlayer,
  ReactionType,
  RemiAction,
  RemiCard,
  RemiGamePayload,
  RemiMeld,
  TableTheme,
} from "@zandar/shared-types";

import { BelaReportSheet, BugButton, ReportMenuRow } from "@/components/bela/BelaParts";
import { ReactionFab } from "@/components/ReactionFab";
import { RulesModal } from "@/components/RulesModal";
import { ReactionBubble } from "@/components/overlay/EmojiReactions";
import { GameMenuSheet } from "@/components/overlay/GameMenuSheet";
import { LeaveTableSheet } from "@/components/overlay/LeaveTableSheet";
import { PauseAbandonOverlay } from "@/components/overlay/PauseAbandonOverlay";
import { Toast } from "@/components/overlay/Toast";
import { runBackHandler, useBackHandler, useBrowserBackGuard } from "@/lib/backHandlers";
import { HAPTIC, vibrate } from "@/lib/haptics";
import { shake } from "@/lib/motion";
import { isNative } from "@/lib/platform";
import type { ActiveReaction } from "@/lib/reactions";
import {
  checkCommit,
  discardOrder,
  draftKey,
  draftMeld,
  draftOnto,
  draftSwap,
  draftTargetActions,
  draftTargetError,
  draftUnmeld,
  emptyDraft,
  moveInHand,
  orderHand,
  rememberDraft,
  undoDraftStep,
  sortRemiHand,
  viewDraft,
  type DraftStep,
  type RemiDraft,
  type RemiTargetAction,
  type SortMode,
} from "@/lib/remiDraft";
import {
  boxCenter,
  handIndexAt,
  inBox,
  remiLayout,
  REMI_TOKENS,
  type Box,
  type Pose,
  type RemiTokens,
  type SeatPos,
} from "@/lib/remiLayout";
import { remiCardShort, remiOverlayPhase, remiReportContext, remiReportSnapshot, remiTurnSeconds, signed } from "@/lib/remiView";
import type { Origin } from "@/lib/remiBeat";
import { arrangeSeats } from "@/lib/seating";
import { playSfx } from "@/lib/sound";
import { sr } from "@/lib/sr";
import { uiTrail, uiTrailLastError, uiTrailSnapshot, viewportInfo } from "@/lib/uiTrail";
import { useCountdown } from "@/lib/useCountdown";
import { useRemiBeat } from "@/lib/useRemiBeat";
import { useRemiStage } from "@/lib/useRemiStage";
import { useRemiCompleted } from "@/lib/useRemiCompleted";
import { isCompletedRemiSet } from "@/lib/remiCompleted";

import { RemiCardLayer, type LayerCard } from "./RemiCardLayer";
import { RemiHandSummary, RemiMatchEnd, RemiSeat, RemiTableSheet, RotatePhone, usePreloadCards } from "./RemiParts";

const TOAST_MS = 3200;
const DRAG_SLOP = 8;
/** Odbijanja koja znače samo „stanje je otišlo dalje". */
const QUIET = new Set(["NOT_YOUR_TURN", "STALE_STATE", "INVALID_GAME_PHASE", "INVALID_ACTION"]);

export type RemiScreenProps = {
  state: RemiGamePayload;
  tableTheme?: TableTheme | undefined;
  isQuickPlay: boolean;
  onAction: (action: RemiAction) => Promise<void>;
  onNextHand: () => Promise<void>;
  onRematch: () => Promise<void>;
  onNewTable: () => Promise<void>;
  onReact: (type: ReactionType) => Promise<void>;
  onLeave: () => void;
  onWaitMore?: (() => Promise<void>) | undefined;
  onAbandonVote?: ((vote: AbandonVote) => Promise<void>) | undefined;
  activeReactions: ActiveReaction[];
  onPlayerTap?: ((player: PublicPlayer, anchor: DOMRect) => void) | undefined;
  offline?: boolean | undefined;
  /** `/dev/remi`: izmijenjen raspored i fiksna pozornica. */
  tokens?: RemiTokens | undefined;
  initialDraft?: Partial<RemiDraft> | undefined;
  initialTableOpen?: boolean | undefined;
  /** Pregled ne okreće ekran. */
  noRotate?: boolean | undefined;
};

/**
 * Remi sto (docs/remi-spec.md, tabla `UI_RemiSto`) — položen. Sve karte su u
 * jednom sloju (`RemiCardLayer`), raspored je čista funkcija (`remiLayout`), a
 * tuđi potez se priča korak po korak (`useRemiBeat`) tempom koji šalje server.
 */
export function RemiScreen(props: RemiScreenProps) {
  const { state: live, tableTheme, isQuickPlay, onAction, offline = false, tokens = REMI_TOKENS } = props;
  const { ref: stageRef, stage, measured, portrait, requestLandscape } = useRemiStage(props.noRotate === true);
  usePreloadCards();
  const beat = useRemiBeat(live);
  const { view, scene } = beat;

  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(props.initialTableOpen ?? false);
  const [report, setReport] = useState<{ snap: FeedbackSnapshot } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const inflight = useRef(false);
  const [draftRaw, setDraft] = useState<RemiDraft>(() => ({ ...emptyDraft(live), ...props.initialDraft }));
  const [order, setOrder] = useState<string[]>(() => sortRemiHand(live.myCards, "suit"));
  const [sortMode, setSortMode] = useState<SortMode>("suit");
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Nacrt važi za JEDAN potez (ne za verziju stanja).
  const draft = draftRaw.key === draftKey(view) ? draftRaw : emptyDraft(view);

  const me = live.players.find((p) => p.id === live.myPlayerId);
  const playerOf = (id: string) => live.players.find((p) => p.id === id);
  const matchOver = live.phase === "match_finished" || live.phase === "abandoned";
  const pausePhase = remiOverlayPhase(live);
  const interrupted = pausePhase !== null;
  const iAmOnTurn = live.phase === "playing" && live.currentPlayerId === live.myPlayerId && !interrupted && !offline;
  const busy = running || sending === live.stateVersion;
  /** Priča prethodnog poteza mora stati prije mog poteza. */
  const canAct = iAmOnTurn && !beat.busy && !busy && view === live;
  const needDraw = view.step === "draw" && !draft.takePile;
  const canCompose = canAct && !needDraw;

  const total = remiTurnSeconds(live);
  const turnSeconds = Math.min(total, useCountdown(live.turnDeadline, total));
  const pauseTotalMs = live.interruption ? Math.max(1, live.interruption.endsAt - live.interruption.startedAt) : 1;
  const pauseSeconds = useCountdown(live.interruption?.endsAt, pauseTotalMs / 1000);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  // Zvuk i vibracija kad potez dođe na mene (poslije priče).
  const myMove = iAmOnTurn && !beat.busy;
  useEffect(() => {
    if (!myMove || document.hidden) return;
    playSfx("turn");
    vibrate(HAPTIC.turn);
  }, [myMove]);

  // ── šta se crta ──
  // Dok priča traje, crta se scena; inače moj nacrt preko zadnjeg stanja.
  const drafting = !beat.busy && view.currentPlayerId === view.myPlayerId;
  const dv = useMemo(
    () => (drafting ? viewDraft(view, draft) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `draft` je nov objekat i kad je prazan
    [drafting, view, draft.key, draft.ops, draft.takePile, draft.discarding],
  );
  const handCards = useMemo(() => orderHand(dv?.hand ?? scene.myCards, order), [dv, scene.myCards, order]);
  const completed = useRemiCompleted(`${view.matchId}:${view.dealNo}`, scene.melds, beat.busy);
  const melds = useMemo(() => (dv?.melds ?? scene.melds).filter((m) => !completed.hidden.includes(m.id)), [dv, scene.melds, completed.hidden]);
  const staged: RemiMeld[] = useMemo(() => dv?.staged ?? [], [dv]);
  const selected = useMemo(
    () => new Set(drafting ? draft.selected : []),
     
    [drafting, draft.selected],
  );
  const pile = useMemo(() => {
    const shown = dv && draft.takePile ? scene.pile.slice(0, -1) : scene.pile;
    const sent = draft.discarding
      .map((id) => view.myCards.find((c) => c.id === id))
      .filter((c): c is RemiCard => !!c && !shown.some((x) => x.id === c.id));
    return [...shown, ...(drafting ? sent : [])].slice(-3);
     
  }, [scene.pile, dv, draft.takePile, draft.discarding, drafting, view.myCards]);

  const arranged = useMemo(() => arrangeSeats(live.players, live.myPlayerId), [live.players, live.myPlayerId]);
  const posOf = (id: string): SeatPos =>
    id === live.myPlayerId ? "bottom" : id === arranged.partner?.id ? "top" : id === arranged.oppL?.id ? "left" : "right";
  const owners = useMemo(
    () => [live.myPlayerId, ...[arranged.oppR, arranged.partner, arranged.oppL].flatMap((p) => (p ? [p.id] : []))],
    [live.myPlayerId, arranged],
  );

  const layout = useMemo(
    () => remiLayout({ hand: handCards, selected, staged, melds, pile, owners }, stage, tokens),
    [handCards, selected, staged, melds, pile, owners, stage, tokens],
  );
  const k = layout.k;

  function originPose(o: Origin): Pose {
    const small = layout.deck.w / layout.baseW;
    if (o === "deck") return { ...boxCenter(layout.deck), scale: small, z: 30, opacity: 1 };
    if (o === "pile") return { ...boxCenter(layout.pile), scale: small, z: 45, opacity: 1 };
    const s = layout.seats[posOf(o.seat)];
    return { x: s.x, y: s.y, scale: small * 0.6, z: 320, opacity: 0 };
  }

  const cards: LayerCard[] = [];
  const add = (card: RemiCard, extra: Partial<LayerCard> = {}) => {
    const pose = layout.poses.get(card.id);
    if (!pose || cards.some((x) => x.id === card.id)) return;
    const o = scene.origins[card.id];
    cards.push({ id: card.id, card, pose, from: o ? originPose(o) : undefined, delayMs: scene.delays[card.id], ...extra });
  };
  const swapped = new Set(dv?.swappedJokers ?? []);
  for (const c of handCards) {
    const must = c.id === dv?.pileMustUse || (view.rules.swappedJokerMustUse && swapped.has(c.id));
    add(c, {
      mine: true,
      selected: selected.has(c.id),
      flip: scene.origins[c.id] === "deck",
      mark: must ? "must" : c.id === view.myDrawnCardId && drafting ? "new" : undefined,
    });
  }
  for (const m of staged) for (const s of m.slots) add(s.card);
  for (const m of melds) for (const s of m.slots) add(s.card, { collecting: completed.retiring === m.id });
  for (const c of pile) add(c);
  for (const f of scene.flyers) {
    const to = originPose(f.to);
    const at = cards.findIndex((x) => x.id === f.id);
    if (at >= 0) cards.splice(at, 1);
    cards.push({ id: f.id, card: f.card, pose: to, from: originPose(f.from), delayMs: f.delayMs });
  }
  // Stalan redoslijed u DOM-u: premještanje elementa bi prekinulo tranziciju.
  cards.sort((a, b) => (a.id < b.id ? -1 : 1));

  const targets = useMemo(
    () => (canCompose ? draftTargetActions(view, draft, [...melds, ...staged]) : new Map<string, RemiTargetAction>()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canCompose, view, draft.selected, draft.ops, draft.takePile, melds, staged],
  );

  // ── radnje ──
  const requestLeave = () => (matchOver ? props.onLeave() : setLeaveOpen(true));
  useBackHandler(true, () => (matchOver ? props.onLeave() : setMenuOpen(true)));
  useBackHandler(menuOpen, () => setMenuOpen(false));
  useBackHandler(rulesOpen, () => setRulesOpen(false));
  useBackHandler(tableOpen, () => setTableOpen(false));
  useBackHandler(report !== null, () => setReport(null));
  useBrowserBackGuard(!isNative, !matchOver, () => void runBackHandler());

  const say = (code: string) => {
    if (QUIET.has(code)) return;
    const texts: Record<string, string> = sr.remi.errors;
    setToast(
      code === "OPENING_BELOW_MIN"
        ? sr.remi.errorOpening(view.rules.openingMin, dv?.openingSum ?? 0)
        : (texts[code] ?? sr.remi.errors.generic!),
    );
  };
  const deny = (code: string) => {
    uiTrail("remi-deny", code);
    vibrate(HAPTIC.error);
    shake(rootRef.current?.querySelector<HTMLElement>(".rm-strip") ?? null);
    say(code);
  };
  const step = (r: DraftStep) => {
    if (!r.ok) return deny(r.error);
    playSfx("place");
    vibrate(HAPTIC.play);
    setDraft(r.draft);
  };

  async function send(action: RemiAction): Promise<boolean> {
    if (busy || inflight.current) return false;
    inflight.current = true;
    setSending(live.stateVersion);
    uiTrail("send", action.type === "draw" ? "draw" : `commit ops ${action.ops.length}`);
    try {
      await onAction(action);
      return true;
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      uiTrail("error", code);
      setSending(null);
      say(code);
      return false;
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
      say(err instanceof Error ? err.message : "");
    } finally {
      inflight.current = false;
      setRunning(false);
    }
  }

  const drawDeck = () => {
    if (!canAct || !needDraw) return;
    playSfx("lift");
    void send({ type: "draw" });
  };
  const takePile = () => {
    if (!canAct || view.step !== "draw" || !view.pileTop) return;
    playSfx("lift");
    setDraft(rememberDraft(draft, { ...draft, takePile: true, selected: [view.pileTop.id] }));
  };
  const undo = () => setDraft(emptyDraft(view));
  const toggle = (id: string) => {
    if (!canAct) return;
    vibrate(HAPTIC.lift);
    playSfx("lift");
    const on = draft.selected.includes(id);
    setDraft({ ...draft, selected: on ? draft.selected.filter((x) => x !== id) : [...draft.selected, id] });
  };
  const meld = () => (canCompose ? step(draftMeld(view, draft)) : undefined);

  function finish(ids: string[] = draft.selected) {
    if (!canCompose) return;
    const d = { ...draft, selected: ids };
    const c = checkCommit(view, d);
    if (!c.ok) return deny(c.error);
    setDraft({ ...d, selected: [], discarding: c.commit.discard });
    playSfx("place");
    void send({ type: "commit", ...c.commit }).then((ok) => {
      // Odbijen potez: karta se glatko vrati u ruku (isti element).
      if (!ok) setDraft((cur) => (cur.key === d.key ? { ...cur, discarding: [] } : cur));
    });
  }

  /** Dodir na kombinaciju: sa izabranim kartama doloži (na džokera: zamijeni); bez izbora vrati svoju iz trake. */
  function onMeld(m: RemiMeld, e: MouseEvent<HTMLElement> | null, box: Box) {
    if (draft.selected.length === 0 && !staged.some((x) => x.id === m.id)) {
      setTableOpen(true);
      return;
    }
    if (!canCompose) {
      if (canAct && needDraw && draft.selected.length > 0) deny("MUST_DRAW");
      return;
    }
    const isStaged = staged.some((x) => x.id === m.id);
    if (draft.selected.length === 0) {
      if (isStaged) setDraft(draftUnmeld(view, draft, m.id));
      return;
    }
    const onto = draftOnto(view, draft, m.id);
    const swap = draftSwap(view, draft, m.id);
    let onJoker = false;
    if (e && m.slots.length > 1) {
      const rect = rootRef.current!.getBoundingClientRect();
      const at = (e.clientX - rect.left - box.x) / Math.max(1, layout.meldStep);
      const i = Math.min(m.slots.length - 1, Math.max(0, Math.floor(at)));
      onJoker = m.slots[i]!.card.joker;
    }
    if (swap.ok && (onJoker || !onto.ok)) step(swap);
    else if (onto.ok) {
      step(onto);
      if (onJoker && m.kind === "set" && m.slots.some((s) => s.card.joker)) say("SET_JOKER_FOURTH");
    } else deny(draftTargetError(view, draft, m, onto.error));
  }

  const resort = () => {
    const mode: SortMode = sortMode === "suit" ? "rank" : "suit";
    setSortMode(mode);
    setOrder(sortRemiHand(handCards, mode));
    playSfx("sweep");
  };

  // ── prst ──
  // Slušaoci na `window`, bez `setPointerCapture`: WebView preusmjeri dodir pa
  // `pointermove` prestane stizati (changelog 188).
  const gesture = useRef<{ id: string; pid: number; x: number; y: number; moved: boolean } | null>(null);
  const latest = useRef({ layout, handCards, canCompose, draft, melds, staged });
  useEffect(() => {
    latest.current = { layout, handCards, canCompose, draft, melds, staged };
  });

  function onPointerDown(e: RPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || gesture.current) return;
    const el = (e.target as Element).closest<HTMLElement>("[data-remi-card][data-mine]");
    const root = rootRef.current;
    if (!el || !root) return;
    const id = el.dataset.remiCard!;
    const rect = root.getBoundingClientRect();
    gesture.current = { id, pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    let raf = 0;
    let px = 0;
    let py = 0;

    const move = (ev: PointerEvent) => {
      const g = gesture.current;
      if (!g || ev.pointerId !== g.pid) return;
      if (!g.moved && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < DRAG_SLOP) return;
      if (!g.moved) {
        g.moved = true;
        vibrate(HAPTIC.pick);
      }
      px = ev.clientX - rect.left;
      py = ev.clientY - rect.top;
      raf ||= requestAnimationFrame(() => {
        raf = 0;
        setDrag({ id: g.id, x: px, y: py });
        const cur = latest.current;
        if (inBox(cur.layout.hand, px, py, 20)) {
          const visible = cur.handCards.map((c) => c.id);
          const to = handIndexAt(px, visible.length, cur.layout, cur.layout.k);
          if (visible.indexOf(g.id) !== to) setOrder(moveInHand(visible, g.id, to));
        }
      });
    };
    const end = (ev: PointerEvent) => {
      const g = gesture.current;
      if (!g || ev.pointerId !== g.pid) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (raf) cancelAnimationFrame(raf);
      gesture.current = null;
      setDrag(null);
      if (ev.type === "pointercancel") return;
      if (!g.moved) {
        handlers.current.toggle(g.id);
        return;
      }
      handlers.current.drop(g.id, px, py);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function drop(id: string, x: number, y: number) {
    vibrate(HAPTIC.drop);
    if (!canCompose) return;
    const picked = draft.selected.includes(id) ? draft.selected : [id];
    if (inBox(layout.pile, x, y, 16 * k)) return finish(discardOrder(handCards, picked));
    const all = [...staged, ...melds];
    const hit = all.find((m) => {
      const b = layout.staged.get(m.id) ?? layout.melds.get(m.id);
      return b && inBox(b, x, y, 8 * k);
    });
    if (hit) {
      const d = { ...draft, selected: picked };
      const onto = draftOnto(view, d, hit.id);
      const swap = draftSwap(view, d, hit.id);
      if (onto.ok) step(onto);
      else if (swap.ok) step(swap);
      else deny(draftTargetError(view, d, hit, onto.error));
      return;
    }
    // Na prazan dio stola (ili traku): izabrane karte postaju kombinacija.
    if ((inBox(layout.zone, x, y) || inBox(layout.strip, x, y)) && picked.length >= 3) step(draftMeld(view, { ...draft, selected: picked }));
  }
  const handlers = useRef({ toggle, drop });
  useEffect(() => {
    handlers.current = { toggle, drop };
  });

  const openReport = () => {
    uiTrail("report");
    setReport({
      snap: remiReportSnapshot(live, { ui: uiTrailSnapshot(), viewport: viewportInfo(), lastError: uiTrailLastError(), draft }),
    });
  };

  // ── dugmad ──
  const check = canCompose ? checkCommit(view, draft) : null;
  const pickedCards = draft.selected.map((id) => handCards.find((c) => c.id === id)).filter((c): c is RemiCard => !!c);
  const meldable = canCompose && pickedCards.length >= 3 && classifyRemiMeld(pickedCards, view.rules) !== null;
  const dirty = draft.ops.length > 0 || draft.takePile;
  const canUndo = canAct && dirty && (view.rules.pileReturnAllowed || !draft.takePile);
  const previous = draft.history?.at(-1);
  const canUndoStep = canAct && !!previous && (view.rules.pileReturnAllowed || !draft.takePile || previous.takePile);
  const discardLabel =
    check?.ok && check.closes
      ? sr.remi.close
      : pickedCards.length > 0 && pickedCards.length <= 2
        ? sr.remi.discardCards(pickedCards.map(remiCardShort).join(" + "))
        : sr.remi.discard;

  const sumShown = !view.myOpened;
  const openOk = (dv?.openingSum ?? 0) >= view.rules.openingMin;
  const hint = offline
    ? sr.remi.hint.offline
    : !iAmOnTurn || beat.busy || interrupted
      ? null
      : dv?.pileMustUse
        ? sr.remi.hint.pileMustUse
        : view.rules.swappedJokerMustUse && (dv?.swappedJokers.length ?? 0) > 0
          ? sr.remi.hint.jokerMustUse
        : needDraw
          ? sr.remi.hint.draw
          : view.turnNo === 1 && view.step === "commit" && draft.ops.length === 0 && draft.selected.length === 0
            ? sr.remi.hint.first
            : targets.size > 0
              ? sr.remi.targetHint
            : check && !check.ok && check.error === "OPENING_BELOW_MIN"
              ? sr.remi.errorOpening(view.rules.openingMin, dv?.openingSum ?? 0)
            : check?.ok
              ? sr.remi.hint.finish
              : meldable || targets.size > 0
                ? sr.remi.hint.meld
                : !view.myOpened && !openOk
                  ? (dv?.openingSum ?? 0) > 0
                    ? sr.remi.errorOpening(view.rules.openingMin, dv?.openingSum ?? 0)
                    : sr.remi.hint.opening(view.rules.openingMin)
                  : sr.remi.hint.compose;

  const handOver = (live.phase === "hand_complete" || live.phase === "match_finished") && !beat.busy && live.lastHand !== null;
  const [seenSummary, setSeenSummary] = useState<number | null>(null);
  const showSummary = handOver && (live.phase === "hand_complete" || seenSummary !== live.lastHand!.dealNo) && pausePhase === null;
  const mode: "quick" | "host" | "guest" = isQuickPlay ? "quick" : me?.isHost ? "host" : "guest";
  const waiting =
    live.players.find((p) => p.connectionStatus !== "connected" && !p.left) ??
    live.players.find((p) => p.connectionStatus !== "connected");

  const boxStyle = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
  const reactionFor = (id: string) => {
    const r = [...props.activeReactions].reverse().find((x) => x.playerId === id);
    return r ? <ReactionBubble type={r.type as ReactionType} visible /> : undefined;
  };
  const captionFor = (id: string) => {
    const c = scene.caption;
    if (!c || c.playerId !== id) return null;
    return c.kind === "open" ? sr.remi.caption.open(c.value ?? 0) : sr.remi.caption[c.kind];
  };
  const activeId = live.phase === "playing" && !interrupted ? scene.activeId : null;

  function seat(p: PublicPlayer | undefined, pos: SeatPos) {
    const s = p ? live.seats.find((x) => x.playerId === p.id) : undefined;
    if (!p || !s) return null;
    return (
      <RemiSeat
        key={p.id}
        player={p}
        pos={pos}
        at={layout.seats[pos]}
        k={k}
        w={layout.seatW}
        count={scene.counts[p.id] ?? s.handCount}
        score={s.score}
        opened={s.opened && (!beat.busy || scene.melds.some((m) => m.ownerId === p.id))}
        out={s.out}
        active={activeId === p.id}
        seconds={activeId === p.id && !beat.busy ? turnSeconds : null}
        caption={captionFor(p.id)}
        reaction={reactionFor(p.id)}
        onTap={props.onPlayerTap ? (a) => props.onPlayerTap!(p, a) : undefined}
      />
    );
  }

  const pauseFrame =
    pausePhase === "abandoned"
      ? "absolute inset-0 z-[1200]"
      : pausePhase === "abandon_vote"
        ? "absolute inset-0 z-[1200] flex items-center justify-center bg-black/60 p-3"
        : "absolute inset-x-0 top-0 z-[1200] flex justify-center p-2";

  return (
    <div className="rm-root" ref={stageRef} data-game="remi">
      <div
        ref={rootRef}
        className="rm-stage"
        data-table={tableTheme}
        data-dragging={drag ? "" : undefined}
        style={{ "--k": k, width: stage.w, height: stage.h } as CSSProperties}
        onPointerDown={onPointerDown}
        onKeyDown={(e) => {
          const el = (e.target as Element).closest<HTMLElement>("[data-remi-card][data-mine]");
          if (!el || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          toggle(el.dataset.remiCard!);
        }}
      >
        <div className="rm-zone" style={boxStyle(layout.zone)} />

        <button type="button" className="rm-round rm-menu" style={{ left: layout.top.menu }} aria-label={sr.header.menu} onClick={() => setMenuOpen(true)}>
          <span className="felt-header__bars" aria-hidden="true" />
        </button>
        <button type="button" className="rm-pill rm-hand-no" style={{ left: layout.top.pill, width: layout.top.pillW }} onClick={() => setTableOpen(true)}>
          {live.rules.matchEnd.kind === "hands" ? sr.remi.handOf(live.dealNo, live.rules.matchEnd.hands) : sr.remi.handNo(live.dealNo)}
        </button>
        <div className="rm-bug" style={{ right: layout.top.bug }}>
          <BugButton onClick={openReport} />
        </div>

        {seat(arranged.partner, "top")}
        {seat(arranged.oppL, "left")}
        {seat(arranged.oppR, "right")}

        {/* Špil i gomila: mjesta; karte su u sloju. */}
        <button
          type="button"
          className="rm-deck"
          style={boxStyle(layout.deck)}
          data-go={canAct && needDraw ? "" : undefined}
          aria-label={sr.remi.deckAria(scene.deckCount)}
          aria-disabled={!(canAct && needDraw)}
          onClick={drawDeck}
        >
          {scene.deckCount > 0 ? <span className="rm-card__back rm-deck__back" /> : null}
          <span className="rm-deck__n">{sr.remi.deckCount(scene.deckCount)}</span>
        </button>
        <button
          type="button"
          className="rm-pile"
          style={boxStyle(layout.pile)}
          data-go={canAct && needDraw && view.pileTop ? "" : undefined}
          data-drop={drag && canCompose ? "" : undefined}
          aria-label={sr.remi.pileAria}
          onClick={() => {
            if (draft.takePile && canAct && view.rules.pileReturnAllowed) undo();
            else if (needDraw) takePile();
            else if (canCompose && draft.selected.length > 0) finish();
          }}
        >
          {scene.pileCount === 0 && pile.length === 0 ? <span className="rm-pile__empty">{sr.remi.pile}</span> : null}
        </button>

        {layout.owners.map((o) => (
          <span key={o.id} className="rm-owner" style={{ left: o.x, top: o.y }} data-me={o.id === live.myPlayerId ? "" : undefined}>
            {o.id === live.myPlayerId ? sr.remi.you : (playerOf(o.id)?.displayName ?? "?")}
          </span>
        ))}

        <div className="rm-strip" style={boxStyle(layout.strip)}>
          <span className="rm-me" data-active={activeId === live.myPlayerId ? "" : undefined}>
            <span className="rm-score"><small>{sr.remi.scoreLabel}</small> <b>{signed(live.seats.find((s) => s.playerId === live.myPlayerId)?.score ?? 0)}</b></span>
            <span>
              {activeId === live.myPlayerId && !beat.busy ? (
                <em data-low={turnSeconds <= 10 ? "" : undefined}>{sr.remi.myTurn(Math.ceil(turnSeconds))}</em>
              ) : (
                <small>{view.myOpened ? sr.remi.opened : sr.remi.notOpened}</small>
              )}
            </span>
          </span>
          {sumShown ? (
            <span className="rm-sum" data-ok={openOk ? "" : undefined}>
              {sr.remi.openingLabel}: <b>{dv?.openingSum ?? 0}</b> / {view.rules.openingMin}
            </span>
          ) : null}
          <div className="rm-guidance">
            <span className="rm-hint" aria-live="polite">{hint}</span>
            {canUndoStep ? <button type="button" className="rm-undo" onClick={() => setDraft(undoDraftStep(draft))}>{sr.remi.undoStep}</button> : null}
            {canUndo ? <button type="button" className="rm-undo" onClick={undo}>{sr.remi.undo}</button> : null}
          </div>
        </div>

        {/* Tek poslije mjerenja: karta pamti polazak kad se pojavi. */}
        <RemiCardLayer
          cards={measured ? cards : []}
          moveMs={drag || (!beat.busy && drafting) ? live.pace.myMoveMs : beat.moveMs}
          w={layout.baseW}
          h={layout.baseH}
          drag={drag}
        />

        {/* Mete kombinacija: iznad karata na stolu, ispod ruke. */}
        {[...melds, ...staged].map((m) => {
          const b = layout.staged.get(m.id) ?? layout.melds.get(m.id);
          if (!b) return null;
          const action = targets.get(m.id);
          const actionLabel = action ? sr.remi.targetAction[action] : null;
          return (
            <button
              key={m.id}
              type="button"
              className="rm-meld"
              style={boxStyle(b)}
              data-target={action}
              data-fresh={scene.fresh.includes(m.id) ? "" : undefined}
              data-staged={layout.staged.has(m.id) || draft.ops.some((op) => op.type !== "meld" && op.meldId === m.id) ? "" : undefined}
              data-completed={isCompletedRemiSet(m) && !layout.staged.has(m.id) ? "" : undefined}
              tabIndex={0}
              aria-label={[actionLabel, sr.remi.meldAria(m.slots.map((x) => remiCardShort(x.card)).join(" "))].filter(Boolean).join(": ")}
              onClick={(e) => onMeld(m, e.detail > 0 ? e : null, b)}
            >
              {actionLabel ? <span className="rm-target-tag">{actionLabel}</span> : null}
              {layout.staged.has(m.id) || draft.ops.some((op) => op.type !== "meld" && op.meldId === m.id) ? <span className="rm-draft-tag">{sr.remi.draftLabel}</span> : null}
            </button>
          );
        })}

        <div className="rm-buttons" style={boxStyle(layout.buttons)}>
          <button type="button" className="rm-btn rm-btn--thin" onClick={resort} aria-label={`${sr.remi.sort}: ${sortMode === "suit" ? sr.remi.sortRank : sr.remi.sortSuit}`}>
            {sr.remi.sort} · {sortMode === "suit" ? sr.remi.sortRank : sr.remi.sortSuit}
          </button>
          {canAct && needDraw ? (
            <>
              {view.pileTop ? (
                <button type="button" className="rm-btn" onClick={takePile}>
                  {sr.remi.take(remiCardShort(view.pileTop))}
                </button>
              ) : null}
              <button type="button" className="rm-btn rm-btn--go" onClick={drawDeck}>
                {sr.remi.draw}
              </button>
            </>
          ) : (
            <>
              {iAmOnTurn && !beat.busy ? (
                <div className="rm-btn-row">
                  <button type="button" className="rm-btn" aria-disabled={!meldable} onClick={meld}>
                    {sr.remi.meld}
                  </button>
                  <button type="button" className="rm-btn rm-btn--go" aria-disabled={!check?.ok} onClick={() => finish()}>
                    {discardLabel}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="rm-react" style={{ right: layout.top.react }}>
          <ReactionFab
            onReact={props.onReact}
            disabled={interrupted}
            style={{ top: 0, bottom: "auto", padding: 0, flexDirection: "column-reverse" }}
          />
        </div>

        {showSummary && live.lastHand ? (
          <RemiHandSummary
            key={`sum-${live.lastHand.dealNo}`}
            state={live}
            playerOf={playerOf}
            isHost={me?.isHost === true}
            hostName={live.players.find((p) => p.isHost)?.displayName ?? ""}
            last={live.phase === "match_finished"}
            busy={busy}
            onNext={() =>
              live.phase === "match_finished" ? setSeenSummary(live.lastHand!.dealNo) : void run(props.onNextHand)
            }
            onTable={() => setTableOpen(true)}
          />
        ) : null}

        {live.phase === "match_finished" && !beat.busy && !showSummary ? (
          <RemiMatchEnd
            state={live}
            playerOf={playerOf}
            mode={mode}
            busy={busy}
            onPlayAgain={() => void run(props.onNewTable)}
            onRematch={() => void run(props.onRematch)}
            onLeave={props.onLeave}
            onTable={() => setTableOpen(true)}
          />
        ) : null}

        {tableOpen ? <RemiTableSheet state={live} playerOf={playerOf} onClose={() => setTableOpen(false)} /> : null}

        {menuOpen ? (
          <div className="rm-menu-scrim absolute inset-0 z-[1100] flex items-center justify-center bg-black/60" onClick={() => setMenuOpen(false)}>
            <div className="rm-menu-sheet" onClick={(e) => e.stopPropagation()}>
              <GameMenuSheet
                game="remi"
                title={sr.remi.name}
                subtitle={sr.remi.menuLine(live.players.length, live.rules)}
                extra={
                  <>
                  <button type="button" className="rm-btn" onClick={() => { setMenuOpen(false); setTableOpen(true); }}>{sr.remi.confirmedMelds}</button>
                  <ReportMenuRow
                    onClick={() => {
                      setMenuOpen(false);
                      openReport();
                    }}
                  />
                  </>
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
              players={live.players}
              waitingForName={waiting?.displayName}
              waitingLeft={waiting?.left === true}
              myPlayerId={live.myPlayerId}
              {...(live.interruption ? { remainingMs: pauseSeconds * 1000, totalMs: pauseTotalMs } : {})}
              {...(live.interruption?.votes ? { abandonVotes: live.interruption.votes } : {})}
              {...(props.onWaitMore ? { onWait: () => void run(props.onWaitMore!) } : {})}
              {...(props.onAbandonVote ? { onVote: (v: AbandonVote) => void run(() => props.onAbandonVote!(v)) } : {})}
              onLeave={requestLeave}
            />
          </div>
        ) : null}

        <Toast
          message={toast ?? ""}
          visible={toast != null}
          className="absolute left-1/2 -translate-x-1/2 z-[1000] max-w-[80%]"
          style={{ bottom: stage.h - layout.strip.y + 4, width: "max-content" }}
        />

        {report ? <BelaReportSheet context={remiReportContext(live)} snapshot={report.snap} topics="remi" onClose={() => setReport(null)} /> : null}
      </div>
      <RulesModal game="remi" isOpen={rulesOpen} onClose={() => setRulesOpen(false)} remiRules={live.rules} />
      {portrait ? <RotatePhone onLandscape={requestLandscape} onLeave={requestLeave} /> : null}
      {/* Van pozornice: karte u letu ne smiju preko potvrde. */}
      {leaveOpen ? (
        <div className="rm-over">
          <LeaveTableSheet
            onConfirm={() => {
              setLeaveOpen(false);
              props.onLeave();
            }}
            onClose={() => setLeaveOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
