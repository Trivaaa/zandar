"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type {
  AbandonVote,
  Card,
  PublicPlayer,
  RaubAction,
  RaubGamePayload,
  ReactionType,
  TableTheme,
} from "@zandar/shared-types";

import { ReactionFab } from "@/components/ReactionFab";
import { ReviewAsk } from "@/components/ReviewAsk";
import { RulesModal } from "@/components/RulesModal";
import { FeltHeader } from "@/components/felt/FeltHeader";
import { TableSoundButton } from "@/components/felt/TableSoundButton";
import { RaubDeckPicker } from "@/components/raub/RaubDeckPicker";
import { useRaubDeck } from "@/lib/settings";
import { raubMenuLine } from "@/lib/tableMenu";
import { PlayerHand } from "@/components/felt/PlayerHand";
import { PlayerSeat } from "@/components/felt/PlayerSeat";
import { SeatCaption } from "@/components/felt/SeatCaption";
import { ReactionBubble } from "@/components/overlay/EmojiReactions";
import { GameMenuSheet } from "@/components/overlay/GameMenuSheet";
import { LeaveTableSheet } from "@/components/overlay/LeaveTableSheet";
import { PauseAbandonOverlay } from "@/components/overlay/PauseAbandonOverlay";
import { Toast } from "@/components/overlay/Toast";
import { runBackHandler, useBackHandler, useBrowserBackGuard } from "@/lib/backHandlers";
import { isNative } from "@/lib/platform";
import {
  declarerTag,
  exchangeFlights,
  isDropped,
  overlayPhase,
  lockedHandIds,
  panelFor,
  phaseLabel,
  revealSlotKeys,
  seatCaptionText,
  sortedRaubPlacements,
  type Dir,
  type ExchangeSnapshot,
  type RevealSnapshot,
} from "@/lib/raubView";
import type { ActiveReaction } from "@/lib/reactions";
import { faceArtOf } from "@/lib/flyAnimation";
import {
  flyCard,
  flyFromDeck,
  flyPlayedCard,
  snapshotHand,
  snapshotDeck,
  snapshotTalonTop,
  type DeckSnapshot,
  type TalonSnapshot,
} from "@/lib/raubFly";
import { arrangeSeats } from "@/lib/seating";
import { CardDeckContext } from "@/components/felt/cardDeck";
import { sr } from "@/lib/sr";
import { useCountdown } from "@/lib/useCountdown";
import { trickSnapOf } from "@/lib/trickSound";
import { trickStageVisible } from "@/lib/trickView";
import { useRaubTelemetry } from "@/lib/useRaubTelemetry";
import type { RaubContinueRequest } from "@zandar/shared-types";
import { useTrickSound } from "@/lib/useTrickSound";
import { useLeagueCounting } from "@/lib/league";
import { LEAVE_NOTE } from "@/lib/leagueView";

import {
  ActionPanel,
  HandSummaryCard,
  OpenCardNote,
  RaubMatchEnd,
  ScoreTableSheet,
  SeatTags,
  TalonPile,
  TrickArea,
  TrumpBadge,
} from "./RaubParts";

const TOAST_MS = 3500;
/**
 * Odbijanja koja samo znače „stanje je već otišlo dalje" (dvostruki dodir,
 * potez bota stigao prvi). Novo stanje stiže samo — bez poruke igraču.
 */
const QUIET_ERRORS = new Set(["NOT_YOUR_TURN", "STALE_STATE", "INVALID_GAME_PHASE", "INVALID_ACTION", "INVALID_PHASE"]);
/** Pun štih ostaje vidljiv (spec: 1 s), pa karte klize ka pobjedniku. */
const TRICK_HOLD_MS = 1000;
/** Pokriva CSS prelaz kupljenja (`--t-card-collect` × 1,2 = 384 ms). */
const TRICK_COLLECT_MS = 420;

export type RaubScreenProps = {
  state: RaubGamePayload;
  tableTheme?: TableTheme | undefined;
  /** Javni sto (Quick Play): kraj meča nudi „Igraj ponovo", ne revanš. */
  isQuickPlay: boolean;
  onAction: (action: RaubAction) => Promise<void>;
  onNextHand: (request?: RaubContinueRequest) => Promise<void>;
  onRematch: () => Promise<void>;
  /** Novi javni Raub sto (Igraj ponovo). */
  onNewTable: () => Promise<void>;
  onReact: (type: ReactionType) => Promise<void>;
  onLeave: () => void;
  onWaitMore?: (() => Promise<void>) | undefined;
  onAbandonVote?: ((vote: AbandonVote) => Promise<void>) | undefined;
  activeReactions: ActiveReaction[];
  onPlayerTap?: ((player: PublicPlayer, anchor: DOMRect) => void) | undefined;
  /** Pregled (`/dev/raub`): tabela otvorena odmah. */
  initialTableOpen?: boolean | undefined;
  /** Naša veza sa stolom je prekinuta — potez zaključan (PK-B3). */
  offline?: boolean | undefined;
};

/** Karte licem nadolje za djelioca prije odluke — bez ikakve informacije. */
function hiddenCards(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => ({ id: `hidden-${i}`, suit: "spades", rank: "7" }));
}

/**
 * Raub sto (Claude Design „UI · Raub — kompletan UI"; docs/raub-spec.md).
 *
 * Isti felt, iste podloge, isti `PlayerSeat`, `PlayerHand`, meni, reakcije,
 * pauza i list za izlazak kao Žandar; novo je samo ono što Raub ima: talon,
 * oznaka aduta, panel licitacije/zamjene, prostor štiha, tabela. Server je
 * sudija: panel šalje namjeru, dozvoljene karte su `legalCardIds`, a sto se
 * crta tek iz sljedećeg stanja.
 */
export function RaubScreen({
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
  offline = false,
}: RaubScreenProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [deck] = useRaubDeck();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  // Sedmična Raub liga: server je javio da se ova partija broji (D14).
  const leagueCounting = useLeagueCounting();
  const [tableOpen, setTableOpen] = useState(initialTableOpen);
  const [toast, setToast] = useState<string | null>(null);
  // Zaključano za JEDNU verziju stanja: novo stanje sa servera otključava samo.
  const [busyAt, setBusyAt] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const busy = running || busyAt === state.stateVersion || offline;
  // Sinhrona brava: `busyAt` je stanje i važi tek od sljedećeg rendera, pa bi
  // drugi dodir u istom trenutku poslao isti potez još jednom.
  const inflight = useRef(false);
  // Izbor karata važi samo za verziju stanja u kojoj je napravljen.
  const [pick, setPick] = useState<{ v: number; ids: string[] }>({ v: -1, ids: [] });
  const picked = pick.v === state.stateVersion ? pick.ids : [];

  const me = state.players.find((p) => p.id === state.myPlayerId);
  const mySeat = state.seats.find((s) => s.playerId === state.myPlayerId);
  const playerOf = (id: string) => state.players.find((p) => p.id === id);
  const nameOf = (id: string) => playerOf(id)?.displayName ?? "";
  const seatOf = (id: string) => state.seats.find((s) => s.playerId === id);

  const matchOver = state.phase === "match_finished" || state.phase === "abandoned";
  const handOver = state.phase === "hand_complete";
  const pausePhase = overlayPhase(state);
  const interrupted = pausePhase !== null;
  // Bez veze (PK-B3) ruka i panel ne primaju dodir, kao kad nisi na redu.
  const myTurn =
    state.phase === "playing" && !interrupted && !offline && state.currentPlayerId === state.myPlayerId;
  const totalSeconds = state.rules.turnTimeoutSeconds;
  const turnSeconds = useCountdown(state.turnDeadline, totalSeconds);

  // Zvuk i vibracija na prelaz stanja (dijeljenje, karta, štih, moj red, kraj).
  useTrickSound(trickSnapOf(state, myTurn, state.talonTakenBy), {
    mine: (id) => id === state.myPlayerId,
    holdMs: TRICK_HOLD_MS,
  });

  // Pauza/glasanje: apsolutni rok sa servera, isti sat kao za potez.
  const pauseTotalMs = state.interruption ? Math.max(1, state.interruption.endsAt - state.interruption.startedAt) : 1;
  const pauseSeconds = useCountdown(state.interruption?.endsAt, pauseTotalMs / 1000);
  const waiting = state.players.find((p) => p.connectionStatus !== "connected" && !p.left) ??
    state.players.find((p) => p.connectionStatus !== "connected");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- pun štih: 1 s vidljiv, pa klizi ka pobjedniku ----
  const tricks = state.tricks;
  const current = tricks.at(-1);
  const currentOpen = current && current.winnerId === null && current.plays.length > 0 ? current : null;
  const lastDoneIdx = tricks.findLastIndex((t) => t.winnerId !== null);
  const doneKey = lastDoneIdx >= 0 ? `${state.dealNo}:${lastDoneIdx}` : null;
  const [released, setReleased] = useState<string | null>(null);
  const [collecting, setCollecting] = useState<string | null>(null);
  const holding = !currentOpen && doneKey !== null && released !== doneKey;
  useEffect(() => {
    if (!holding || !doneKey) return;
    const t1 = setTimeout(() => setCollecting(doneKey), TRICK_HOLD_MS);
    const t2 = setTimeout(() => setReleased(doneKey), TRICK_HOLD_MS + TRICK_COLLECT_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [holding, doneKey]);

  const seats = arrangeSeats(state.players, state.myPlayerId);
  const dirOf = (id: string): Dir =>
    id === state.myPlayerId
      ? "bottom"
      : id === seats.partner?.id
        ? "top"
        : id === seats.oppL?.id
          ? "left"
          : "right";
  const shownTrick = currentOpen ?? (holding && lastDoneIdx >= 0 ? tricks[lastDoneIdx]! : null);
  const collectTo =
    !currentOpen && shownTrick?.winnerId && collecting === doneKey ? dirOf(shownTrick.winnerId) : null;

  const handPositions = useRef<{ deal: number; cards: Map<string, DOMRect> } | null>(null);
  const dragOrigin = useRef<{ id: string; rect: DOMRect } | null>(null);
  const playedAnimations = useRef(new Set<Animation>());
  useLayoutEffect(() => {
    const previous = handPositions.current;
    if (previous?.deal === state.dealNo) {
      for (const play of shownTrick?.plays ?? []) {
        if (play.playerId !== state.myPlayerId) continue;
        const from = previous.cards.get(play.card.id);
        if (!from) continue;
        const slot = document.querySelector<HTMLElement>(`.rb-trick [data-card-id="${CSS.escape(play.card.id)}"]`)?.parentElement;
        if (!slot) continue;
        const origin = dragOrigin.current?.id === play.card.id ? dragOrigin.current.rect : from;
        const animation = flyPlayedCard(origin, slot);
        dragOrigin.current = null;
        if (animation) {
          const active = playedAnimations.current;
          active.add(animation);
          animation.onfinish = animation.oncancel = () => active.delete(animation);
        }
      }
    }
    handPositions.current = { deal: state.dealNo, cards: snapshotHand() };
  });
  useEffect(() => {
    const active = playedAnimations.current;
    return () => { for (const animation of active) animation.cancel(); };
  }, []);

  const inTricks = trickStageVisible(state);
  // Adut ostaje u zaglavlju dok se zadnji štih partije još gleda.
  const showTrump = !matchOver || (inTricks && holding);

  // ---- karta s talona leti nosiocu (Raub, Štih, Moja sa sedmicom) ----
  // Samo na prelaz „niko → igrač" u ovoj sesiji: prvo crtanje, reconnect i
  // hidracija ne lete (karta je već kod nosioca). Talon se mjeri na svakom
  // crtanju, jer ga React ukloni u istom commitu u kojem stigne uzimanje.
  const takeKey =
    state.talonTakenBy && state.takenTalonCard
      ? `${state.dealNo}:${state.talonTakenBy}:${state.takenTalonCard.id}`
      : null;
  const prevTakeKey = useRef<string | null | undefined>(undefined);
  const talonSnap = useRef<TalonSnapshot | null>(null);
  useLayoutEffect(() => {
    const prev = prevTakeKey.current;
    prevTakeKey.current = takeKey;
    const snap = talonSnap.current;
    talonSnap.current = snapshotTalonTop();
    if (prev === undefined || !takeKey || takeKey === prev) return;
    const card = state.takenTalonCard;
    const by = state.talonTakenBy;
    if (!card || !by || !snap || snap.cardId !== card.id) return;
    const seatEl = document.querySelector(`[data-seat-id="${CSS.escape(by)}"]`);
    const target =
      by === state.myPlayerId
        ? (document.querySelector(".hand__slot[data-locked]") ?? seatEl)
        : (seatEl?.querySelector("[data-taken-card]") ?? seatEl);
    if (target) flyCard(snap.rect, target, snap.art);
    // „Moja" sa sedmicom: sedmica ide od nosioca na talon.
    const seven = document.querySelector(".rb-talon__top[data-arrive]");
    if (seven && seatEl) flyCard(seatEl.getBoundingClientRect(), seven, faceArtOf(seven));
  });

  // ---- zamjena: iz špila igraču onoliko karata koliko je tražio ----
  // Ko je tražio 0 ili je odustao ne dobija let (`exchangeFlights`). Izvor je
  // PRETHODNI snimak špila: kad zadnji zamijeni, isti commit prelazi u štihove
  // i talon sa špilom nestaje.
  const prevExchange = useRef<ExchangeSnapshot | undefined>(undefined);
  const prevHandIds = useRef<ReadonlySet<string>>(new Set());
  const deckSnap = useRef<DeckSnapshot | null>(null);
  useLayoutEffect(() => {
    const next: ExchangeSnapshot = {
      dealNo: state.dealNo,
      seats: state.seats.map((s) => ({ playerId: s.playerId, exchanged: s.exchanged })),
    };
    const flights = exchangeFlights(prevExchange.current, next);
    const handBefore = prevHandIds.current;
    const from = deckSnap.current;
    prevExchange.current = next;
    prevHandIds.current = new Set(state.myCards.map((c) => c.id));
    deckSnap.current = snapshotDeck();
    if (!from) return;
    for (const f of flights) {
      if (f.playerId === state.myPlayerId && !state.myCardsHidden) {
        const openId = state.openCard?.playerId === state.myPlayerId ? state.openCard.card.id : null;
        const fresh = state.myCards
          .filter((c) => !handBefore.has(c.id) && c.id !== openId)
          .map((c) => document.querySelector(`.hand [data-card-id="${CSS.escape(c.id)}"]`)?.closest(".hand__slot"))
          .filter((el): el is Element => el != null);
        if (fresh.length > 0) {
          flyFromDeck(from, fresh, f.count, true);
          continue;
        }
      }
      const seatEl = document.querySelector(`[data-seat-id="${CSS.escape(f.playerId)}"]`);
      if (seatEl) flyFromDeck(from, [seatEl], f.count, false);
    }
  });

  const requestLeave = () => {
    if (matchOver) onLeave();
    else setLeaveOpen(true);
  };
  // Nazad (Android i pregledač) dok partija traje otvara meni (M6); izlazak
  // je meni → „Napusti partiju" → potvrda. Otvoreni slojevi se zatvaraju prvi.
  useBackHandler(true, () => {
    if (matchOver) onLeave();
    else setMenuOpen(true);
  });
  useBackHandler(menuOpen, () => setMenuOpen(false));
  useBackHandler(rulesOpen, () => setRulesOpen(false));
  useBackHandler(tableOpen, () => setTableOpen(false));
  useBrowserBackGuard(!isNative, !matchOver, () => void runBackHandler());

  function showError(err: unknown) {
    const code = err instanceof Error ? err.message : "";
    if (QUIET_ERRORS.has(code)) return;
    setToast(code === "GAME_PAUSED" ? sr.raub.errors.paused : sr.raub.errors.generic);
  }

  async function act(action: RaubAction) {
    if (busy || inflight.current) return;
    inflight.current = true;
    setBusyAt(state.stateVersion);
    try {
      await onAction(action);
    } catch (err) {
      setBusyAt(null);
      dragOrigin.current = null;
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

  // ---- ruka: šta se može dodirnuti ----
  const panel = interrupted ? ({ kind: "none" } as const) : panelFor(state, nameOf);
  const legal = new Set(state.legalCardIds ?? []);
  const blocked = new Set<string>();
  if (state.lockedCardId) blocked.add(state.lockedCardId);
  if (state.openCard?.playerId === state.myPlayerId) blocked.add(state.openCard.card.id);

  const handCards = state.myCardsHidden ? hiddenCards(mySeat?.handCount ?? 0) : state.myCards;
  // Odluka 26: kad djelilac odluči, iste karte u ruci se okrenu (isti ključ
  // mjesta → CSS prelaz `data-face-up`), umjesto da se samo pojave.
  const handIds = handCards.map((c) => c.id);
  const [reveal, setReveal] = useState<RevealSnapshot | null>(null);
  if (
    !reveal ||
    reveal.dealNo !== state.dealNo ||
    reveal.hidden !== state.myCardsHidden ||
    reveal.cardIds.join() !== handIds.join()
  ) {
    const next = { dealNo: state.dealNo, hidden: state.myCardsHidden, cardIds: handIds };
    setReveal({ ...next, keys: revealSlotKeys(reveal, next) });
  }
  const revealKeys = reveal?.keys ?? {};
  const revealing = Object.keys(revealKeys).length > 0;
  const selectable = (card: Card): boolean => {
    if (!myTurn || busy || state.myCardsHidden) return false;
    if (panel.kind === "play") return legal.has(card.id);
    if (panel.kind === "exchange") return card.id !== state.lockedCardId;
    if (panel.kind === "discard") return !blocked.has(card.id);
    return false;
  };
  const disabledIds = handCards.filter((c) => !selectable(c)).map((c) => c.id);
  // Bira li se sad karta iz ruke? Ako ne, ruka je samo za gledanje: pune boje.
  const picking = myTurn && (panel.kind === "play" || panel.kind === "exchange" || panel.kind === "discard");
  // Zatamnjene su samo karte koje pravila zabranjuju u štihu (glavna pomoć početnicima).
  const dimmedIds = panel.kind === "play" ? handCards.filter((c) => !legal.has(c.id)).map((c) => c.id) : [];
  const lockedIds = lockedHandIds(state, panel.kind);

  function onCard(card: Card) {
    if (!selectable(card)) return;
    if (panel.kind === "play") {
      // Tap pa potvrda (isti obrazac kao Žandar): drugi dodir na istu kartu je potez.
      if (picked[0] === card.id) void act({ type: "play", cardId: card.id });
      else setPick({ v: state.stateVersion, ids: [card.id] });
      return;
    }
    if (panel.kind === "discard") {
      setPick({ v: state.stateVersion, ids: picked[0] === card.id ? [] : [card.id] });
      return;
    }
    if (panel.kind === "exchange") {
      const has = picked.includes(card.id);
      if (!has && picked.length >= panel.max) return;
      setPick({ v: state.stateVersion, ids: has ? picked.filter((x) => x !== card.id) : [...picked, card.id] });
    }
  }

  // Prevlačenje (samo štih): spuštanje na sto je isto što i drugi tap.
  // Odbacivanje i zamjena su izbor sa potvrdom, pa tamo ostaje samo tap.
  const preDragPickRef = useRef<string[]>([]);
  function onCardDragStart(card: Card) {
    preDragPickRef.current = picked;
    setPick({ v: state.stateVersion, ids: [card.id] });
  }
  function onCardDragCancel() {
    setPick({ v: state.stateVersion, ids: preDragPickRef.current });
  }
  function onCardDrop(card: Card) {
    if (panel.kind !== "play" || !selectable(card)) {
      onCardDragCancel();
      return;
    }
    const ghost = document.querySelector<HTMLElement>(".card-drag-ghost");
    dragOrigin.current = ghost ? { id: card.id, rect: ghost.getBoundingClientRect() } : null;
    void act({ type: "play", cardId: card.id });
  }

  function reactionFor(id: string) {
    const r = [...activeReactions].reverse().find((x) => x.playerId === id);
    return r ? <ReactionBubble type={r.type as ReactionType} visible /> : undefined;
  }

  function renderSeat(player: PublicPlayer, orientation: Dir, className: string, style: CSSProperties) {
    const seat = seatOf(player.id);
    if (!seat) return null;
    const isMe = player.id === state.myPlayerId;
    const dropped = isDropped(state, seat);
    const caption = seatCaptionText(state, seat);
    const decl = declarerTag(state, seat);
    const away = player.connectionStatus !== "connected";
    // Bočna sjedišta: oznaka nosioca ide u red ispod bodova — pločica uz avatar
    // bi ušla u sto i pokrila talon i štih (izmjereno na 360 px).
    const side = orientation === "left" || orientation === "right";
    const sideDecl = side && decl ? (decl.progress ?? sr.raub.declarer.short(state.requiredTricks)) : undefined;
    return (
      <PlayerSeat
        key={player.id}
        player={player}
        orientation={orientation}
        isYou={isMe}
        isActive={state.phase === "playing" && !interrupted && state.currentPlayerId === player.id}
        secondsRemaining={turnSeconds}
        totalSeconds={totalSeconds}
        cardCount={isMe || dropped ? 0 : seat.handCount}
        shownCard={
          !isMe && state.talonTakenBy === player.id && state.step !== "tricks" && !handOver
            ? (state.takenTalonCard ?? undefined)
            : undefined
        }
        coins={seat.score}
        showCoins
        statusText={away ? sr.raub.seat.waitingConnection : dropped ? sr.raub.seat.dropped : sideDecl}
        adornment={
          <SeatTags
            dealer={state.dealerId === player.id && !matchOver}
            declarer={side ? null : decl}
            tricks={inTricks ? seat.tricks : null}
          />
        }
        caption={
          caption ? (
            <SeatCaption key={`${state.dealNo}-${state.step}-${caption}`} text={caption} tone={caption === sr.raub.bid.raub ? "bet" : "normal"} />
          ) : undefined
        }
        reaction={reactionFor(player.id)}
        onTap={onPlayerTap && !isMe ? (anchor) => onPlayerTap(player, anchor) : undefined}
        className={[className, "z-20", dropped ? "rb-dropped" : "", away ? "pk-away" : "", sideDecl && !away ? "rb-declarer" : ""]
          .filter(Boolean)
          .join(" ")}
        style={style}
      />
    );
  }

  const hasSides = Boolean(seats.oppL || seats.oppR);
  const biddingNow = state.phase === "playing" && (state.step === "seven_choice" || state.step === "bidding" || (state.step === "swap_seven" && state.exchangeOrder === null));
  const showSummary = handOver && !holding && state.lastHand !== null;
  const trackedNextHand = useRaubTelemetry({
    matchId: state.matchId, roomId: state.roomId, handNo: state.dealNo, stateVersion: state.stateVersion,
    phase: state.phase, step: state.step ?? "unknown", review: showSummary && !matchOver,
    details: tableOpen || rulesOpen || menuOpen || leaveOpen || interrupted,
    host: me?.isHost === true, countdown: state.nextHandAt !== undefined, offline,
    continuationActionId: state.continuationActionId,
  });
  const mode: "quick" | "host" | "guest" = isQuickPlay ? "quick" : me?.isHost ? "host" : "guest";
  const host = state.players.find((p) => p.isHost);

  const pauseFrame =
    pausePhase === "abandoned"
      ? "absolute inset-0 z-50"
      : pausePhase === "abandon_vote"
        ? "absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        : "absolute inset-x-0 z-50 flex justify-center p-3 top-[calc(var(--safe-top)+var(--stage-header-h))]";

  return (
    // Raub se igra mađaricama (odluka 12), a igrač u meniju smije izabrati
    // klasične karte (M7) — samo prikaz. Sve karte ispod čitaju komplet iz konteksta.
    <CardDeckContext.Provider value={deck}>
    <div className="h-[100dvh] w-full bg-surface flex justify-center">
      <div
        data-deck={deck}
        className="felt-stage relative h-full w-full max-w-[600px] overflow-hidden md:shadow-2xl md:ring-1 md:ring-black/40"
        data-game="raub"
        data-partner={seats.partner ? "true" : "false"}
        data-sides={hasSides ? "true" : "false"}
        data-table={tableTheme}
        data-tricks={inTricks ? "true" : "false"}
      >
        <FeltHeader onMenu={() => setMenuOpen(true)}>
          <span className="rb-head">
            {/* Refa na čekanju je ispod faze: u redu je na 360 px imala 38 px od
                potrebnih 54–70, pa se na užem telefonu broj nije vidio. */}
            <span className="rb-head__left">
              <b className="rb-head__phase">{phaseLabel(state)}</b>
              {state.pendingRefas > 0 && !matchOver && !(state.phase === "playing" && state.multiplier === 2) ? (
                <span className="rb-x2" aria-label={sr.raub.summary.pending(state.pendingRefas)}>
                  {sr.raub.refaChip(state.pendingRefas)}
                </span>
              ) : null}
            </span>
            {/* Adut u zaglavlju: vidljiv na svakoj visini ekrana i ne pokriva sto
                (u uglu stola je na 360×640 pokrivao talon i štih). */}
            {showTrump ? (
              <TrumpBadge
                trump={state.trumpSuit}
                offered={state.offeredSuit}
                double={state.phase === "playing" && state.multiplier === 2}
              />
            ) : null}
            <button type="button" className="rb-head__table" onClick={() => setTableOpen(true)}>
              {sr.raub.table.title}
            </button>
          </span>
        </FeltHeader>

        {seats.partner
          ? renderSeat(seats.partner, "top", "absolute left-1/2 -translate-x-1/2", {
              top: "calc(var(--safe-top) + var(--stage-header-h) + var(--stage-partner-lift))",
            })
          : null}
        {seats.oppL ? renderSeat(seats.oppL, "left", "absolute left-1 -translate-y-1/2 pl-safe-left", { top: "var(--table-mid)" }) : null}
        {seats.oppR ? renderSeat(seats.oppR, "right", "absolute right-1 -translate-y-1/2 pr-safe-right", { top: "var(--table-mid)" }) : null}

        {/* Kutija stola: talon (licitacija, zamjena) ili prostor štiha, adut u uglu. */}
        <div
          className="rb-table absolute left-1/2 -translate-x-1/2 z-10"
          {...(panel.kind === "play" ? { "data-drag-target": true } : {})}
          style={{
            top: "var(--table-top)",
            bottom: "var(--table-bottom)",
            width: "calc(100% - 2 * var(--seat-gutter))",
          }}
        >
          {inTricks ? (
            shownTrick ? <TrickArea plays={shownTrick.plays} dirOf={dirOf} collectTo={collectTo} winnerId={shownTrick.winnerId} /> : null
          ) : state.phase === "playing" ? (
            <TalonPile
              talon={state.talon}
              flips={state.talonFlips}
              maxFlips={state.rules.maxTalonFlips}
              deckCount={state.deckCount}
              showCounter={biddingNow}
              taken={
                state.claimedTalon && state.talonTakenBy
                  ? {
                      label:
                        state.talonTakenBy === state.myPlayerId
                          ? sr.raub.talonTakenMe
                          : sr.raub.talonTaken(nameOf(state.talonTakenBy)),
                    }
                  : state.takenTalonCard && state.talonTakenBy
                    ? state.scenario === "moja"
                      ? "seven"
                      : "gone"
                    : null
              }
            />
          ) : null}
          {/* Tuđa otvorena karta (moja je već u ruci, sa katancem). */}
          {state.openCard && state.openCard.playerId !== state.myPlayerId && state.phase === "playing" && !inTricks ? (
            <OpenCardNote card={state.openCard.card} name={nameOf(state.openCard.playerId)} />
          ) : null}
        </div>

        {/* Panel nad rukom — ista pozicija za sve korake. */}
        {!matchOver ? (
          <div className="rb-panel-slot absolute left-0 right-0 z-30" style={{ bottom: "var(--stage-hand-top)" }}>
            <ActionPanel
              panel={panel}
              busy={busy}
              selectedCount={picked.length}
              deckCount={state.deckCount}
              onStih={(take) => void act({ type: "stih", take })}
              onBid={(bid) => void act({ type: "bid", bid })}
              onRefa={() => void act({ type: "refa" })}
              onSwap={(swap) => void act({ type: "swap_seven", swap })}
              onDiscard={() => picked[0] && void act({ type: "discard", cardId: picked[0] })}
              onGo={(go) => void act({ type: "go", go })}
              onExchange={() => void act({ type: "exchange", cardIds: picked })}
            />
          </div>
        ) : null}

        {seats.me
          ? // Položaj je u CSS-u (`.rb-me`): u širokom prozoru sjedište ide pored ruke.
            renderSeat(seats.me, "bottom", "rb-me absolute", {})
          : null}

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 pb-safe-bottom z-20">
          {handCards.length > 0 ? (
            <PlayerHand
              cards={handCards}
              faceUp={!state.myCardsHidden}
              slotKey={(c) => revealKeys[c.id] ?? c.id}
              className={revealing ? "hand--reveal" : ""}
              selectedCardIds={picked}
              lockedCardIds={lockedIds}
              disabledCardIds={disabledIds}
              dimmedCardIds={dimmedIds}
              idle={!picking}
              onSelect={onCard}
              {...(panel.kind === "play"
                ? { onDragStart: onCardDragStart, onDragDrop: onCardDrop, onDragCancel: onCardDragCancel }
                : {})}
            />
          ) : null}
        </div>

        {/* Kontrole su uz vlastito sjedište, izvan lepeze i akcionog panela. */}
        <div className="rb-sound"><TableSoundButton /></div>
        <ReactionFab onReact={onReact} disabled={interrupted} style={{ bottom: "var(--fab-bottom, calc(var(--stage-banner-top) + 0.25rem))", right: "0.75rem" }} />

        {showSummary && !matchOver && state.lastHand ? (
          <HandSummaryCard
            key={`sum-${state.lastHand.dealNo}`}
            result={state.lastHand}
            playerOf={playerOf}
            myPlayerId={state.myPlayerId}
            isHost={me?.isHost === true}
            hostName={host?.displayName ?? ""}
            nextHandAt={state.nextHandAt}
            busy={busy}
            onNextHand={() => void run(() => trackedNextHand(onNextHand))}
            onTable={() => setTableOpen(true)}
          />
        ) : null}

        {state.phase === "match_finished" && !holding ? (
          <ReviewAsk
            game="raub"
            matchId={state.matchId}
            won={sortedRaubPlacements(state).some((r) => r.playerId === state.myPlayerId && r.place === 1)}
            quickPlay={isQuickPlay}
          />
        ) : null}

        {matchOver && !holding && pausePhase !== "abandoned" ? (
          <RaubMatchEnd
            rows={sortedRaubPlacements(state)}
            myPlayerId={state.myPlayerId}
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
          <ScoreTableSheet
            startScore={state.rules.startScore}
            history={state.history}
            seats={state.seats}
            pendingRefas={state.pendingRefas}
            playerOf={playerOf}
            myPlayerId={state.myPlayerId}
            onClose={() => setTableOpen(false)}
          />
        ) : null}

        {menuOpen ? (
          <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => setMenuOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
              <GameMenuSheet
                game="raub"
                title={sr.games.raub.name}
                subtitle={raubMenuLine(state.rules.playerCount, state.rules.startScore)}
                extra={<RaubDeckPicker />}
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
          style={{ bottom: "calc(var(--stage-hand-top) + 3.5rem)" }}
        />

        <RulesModal game="raub" isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />

        {leaveOpen ? (
          <LeaveTableSheet
            note={leagueCounting ? LEAVE_NOTE : undefined}
            onConfirm={() => {
              setLeaveOpen(false);
              onLeave();
            }}
            onClose={() => setLeaveOpen(false)}
          />
        ) : null}
      </div>
    </div>
    </CardDeckContext.Provider>
  );
}
