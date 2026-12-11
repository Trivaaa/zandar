"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { getCaptureOptions, type GameEvent } from "@zandar/game-core";
import type {
  AbandonVote,
  Card as CardType,
  CaptureOption,
  PrivateGameStateView,
  PublicPlayer,
  ReactionType,
  TableTheme,
} from "@zandar/shared-types";
import { PlayerSeat } from "@/components/felt/PlayerSeat";
import { TableSurface, type LandFrom } from "@/components/felt/TableSurface";
import { PlayerHand } from "@/components/felt/PlayerHand";
import { TurnBanner } from "@/components/felt/TurnBanner";
import { AppOfferRow } from "@/components/AppOffer";
import { GameMenuSheet } from "@/components/overlay/GameMenuSheet";
import { ReactionFab } from "@/components/ReactionFab";
import { PauseAbandonOverlay } from "@/components/overlay/PauseAbandonOverlay";
import { RoundEndOverlay } from "@/components/overlay/RoundEndOverlay";
import { Toast } from "@/components/overlay/Toast";
import { pileIdOf } from "@/lib/piles";
import { ReviewAsk } from "@/components/ReviewAsk";
import { RulesModal } from "@/components/RulesModal";
import { LeaveTableSheet } from "@/components/overlay/LeaveTableSheet";
import { runBackHandler, useBackHandler, useBrowserBackGuard } from "@/lib/backHandlers";
import { isNative } from "@/lib/platform";
import { PlayingCard } from "@/components/felt/PlayingCard";
import { SeatCaption } from "@/components/felt/SeatCaption";
import { DeckPile } from "@/components/felt/DeckPile";
import { FeltHeader } from "@/components/felt/FeltHeader";
import { TableSoundButton } from "@/components/felt/TableSoundButton";
import { zandarMenuLine } from "@/lib/tableMenu";
import { ScoreBar } from "@/components/felt/ScoreBar";
import { ScoreDetails } from "@/components/felt/ScoreDetails";
import { arrangeSeats } from "@/lib/seating";
import { sr } from "@/lib/sr";
import { ReactionBubble } from "@/components/overlay/EmojiReactions";
import { vibrate, HAPTIC } from "@/lib/haptics";
import { playSfx } from "@/lib/sound";
import { useGameEvents } from "@/lib/useGameEvents";
import {
  barView,
  cardNews,
  detailRows,
  handEndNews,
  handEndPending,
} from "@/lib/scoreBar";
import { useScoreNews } from "@/lib/useScoreNews";
import { useTableBeat } from "@/lib/useTableBeat";
import { dealFromDeck, flyCardFromHand, type OutgoingCard } from "@/lib/flyAnimation";
import { prefersReducedMotion } from "@/lib/motion";
import { useCountdown } from "@/lib/useCountdown";
import { decideHandDrop, decideHandTap, resolveQueuedPlay, type DropTarget } from "@/lib/handTap";
import type { ActiveReaction } from "@/lib/reactions";

/**
 * GameScreen — pozicijski live game ekran (DS Faza B integracija).
 *
 * Spaja sve B-komponente sa public game state-om: pozicijski sto (TableSeats +
 * GameTable), TableArea (capture/trail), HandArea (fluid tap), TurnTimer na
 * aktivnom, ScoreBar, ReactionFab, PauseAbandonOverlay (uklj. abandoned ekran).
 * Bot-agnostičan — koristi samo PublicPlayer/PrivateGameStateView.
 */

/** Pun turn-timeout (= rulesConfig.turnTimeoutSeconds) — za ratio pilule. */
const TURN_TOTAL_SECONDS = 30;

/**
 * Mir između kraja poteza i početka dijeljenja. Zadnji potez runde i novo
 * dijeljenje stižu u istom snapshotu, pa bez ove pauze poleđine kreću dok karte
 * poteza još lete u pile — runda se završi i počne bez ijedne tačke.
 */
const DEAL_PAUSE_MS = 800;

/**
 * Dijeljenje koje ne slijedi ničiji potez (početak ruke) nema šta da sačeka —
 * pauza je odgovor na potez, ne obred pred svako dijeljenje. Ostaje samo
 * trenutak mira da se ekran slegne prije nego što karte krenu.
 */
const DEAL_SETTLE_MS = 250;

/**
 * Koliko karta smije da stoji „na putu" bez odgovora servera prije nego što se
 * vrati u ruku. Normalan odgovor stiže za ~150 ms; ovo je samo za pad veze.
 */
const PLAY_STALL_MS = 5000;

type GameStateWithDeadline = PrivateGameStateView & { turnDeadline?: number };

type GameScreenProps = {
  state: GameStateWithDeadline;
  onPlayCard: (
    cardId: string,
    selectedCaptureCardIds: string[],
  ) => Promise<void>;
  onNextHand: () => Promise<void>;
  onRematch: () => Promise<void>;
  onReact: (type: string) => Promise<void>;
  onLeave?: () => void;
  /** Napusti ovaj sto i nađi novi (Quick Play sa novim igračima). */
  onFindNewTable?: () => void;
  /** "Sačekaj još" tokom pauze — resetuje rok na serveru. */
  onWaitMore?: () => Promise<void>;
  /** Glas u glasanju o prekidu partije. */
  onAbandonVote?: (vote: AbandonVote) => Promise<void>;
  activeReactions: ActiveReaction[];
  /** Podloga stola (bira je onaj ko pravi sto). Bez nje: podrazumijevana iz CSS-a. */
  tableTheme?: TableTheme | undefined;
  /** Podnaslov u zaglavlju: javni sto vs prijateljska partija. */
  /**
   * Početno izabrana karta u ruci. Postoji zbog `/dev/game`: traka izbora se
   * pojavi tek kad je karta izabrana, a headless snimak ne može da tapne —
   * bez ovoga se stanje sa trakom ne bi moglo ni izmjeriti. U produkciji je
   * `undefined` i ekran kreće bez selekcije, kao i do sad.
   */
  initialSelectedCardId?: string;
  /** Dodir na protivnika/partnera → tuđi profil ili kartica gosta (T1/T3). */
  onPlayerTap?: ((player: PublicPlayer, anchor: DOMRect) => void) | undefined;
  /** Naša veza sa stolom je prekinuta — potez zaključan (PK-B3). */
  offline?: boolean | undefined;
  /** Javni sto — samo za ocjenu na Play-u (SPEC_OCJENE). */
  isQuickPlay?: boolean | undefined;
};

export function GameScreen({
  state,
  onPlayCard,
  onNextHand,
  onRematch,
  onReact,
  onLeave,
  onFindNewTable,
  onWaitMore,
  onAbandonVote,
  activeReactions,
  isQuickPlay = false,
  tableTheme,
  initialSelectedCardId,
  onPlayerTap,
  offline = false,
}: GameScreenProps) {
  const tapFor = (player: PublicPlayer) =>
    onPlayerTap ? (anchor: DOMRect) => onPlayerTap(player, anchor) : undefined;
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedCardId ?? null,
  );
  // Drugi dodir koji je stigao dok sto animira prethodni potez (QA P6).
  const [queuedPlayId, setQueuedPlayId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /*
   * Karta koja je otišla iz ruke na dodir, prije nego što server potvrdi
   * (`flyCardFromHand`). Ruka je ne crta; vraća se samo ako server odbije.
   * `toCenter`: duh je doletio na sredinu stola, pa prava karta tamo samo
   * slegne (`landFrom = "self"`), umjesto da ponovo dolijeće odozdo.
   */
  const [outgoing, setOutgoing] = useState<{ cardId: string; toCenter: boolean } | null>(null);
  const ghostRef = useRef<OutgoingCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  // Meni i detalji rezultata su prezentacijski; otvorenost drži ekran.
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);

  useEffect(() => {
    if (!error) return;
    vibrate(HAPTIC.error); // haptika na nevažeću akciju (§50.3)
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  // Feedback sloj (§50.6): jedinstvena detekcija događaja pokreće capture-flash i
  // haptiku (a u Fazi 2 i zvuk). Capture-flash je keyed overlay u play-zoni.
  const [flash, setFlash] = useState<{ key: number; sweep: boolean }>({
    key: 0,
    sweep: false,
  });
  /*
   * Dijeljenje ima svoj red vožnje, jer server zadnji potez runde i novo
   * dijeljenje šalje u JEDNOM snapshotu. Bez ovoga poleđine kreću iz špila dok
   * karte tog poteza još lete u pile — "prebrzo, bez imalo pauze".
   *
   *   pending   potez se dovršava (beat), pa još `DEAL_PAUSE_MS` mira. Sto,
   *             ruka i špil se drže na PRED-deal stanju (vidi `dealHold`).
   *   running   poleđine lete; karte su u ruci.
   *
   * Dok traje bilo koja od te dvije faze nema odbrojavanja — jasan slijed
   * (podijeljeno → čiji je red / koliko vremena).
   */
  const [deal, setDeal] = useState<{
    phase: "none" | "pending" | "running";
    /** Koliko je karata otišlo kome — stiže iz `deal` događaja, ne pogađa se. */
    perSeat: number;
    toTable: number;
  }>({ phase: "none", perSeat: 0, toTable: 0 });
  const dealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Da li ovo dijeljenje slijedi potez (pa ima šta da sačeka) — vidi efekt. */
  const dealAfterMoveRef = useRef(false);
  useEffect(
    () => () => {
      if (dealTimerRef.current) clearTimeout(dealTimerRef.current);
    },
    [],
  );
  const endSfxRef = useRef<"win" | "lose" | null>(null);

  // Potez kao slijed na stolu, ne kao panel preko njega (vidi `useTableBeat`).
  const beat = useTableBeat(state, {
    onLand: (m) => {
      if (m.byMe) {
        // Prava karta je na stolu — duh je odradio svoje.
        ghostRef.current?.release();
        ghostRef.current = null;
      }
      // Moj dodir je već odsvirao spuštanje (`play`); dvaput bi zvučalo kao eho.
      if (!m.byMe || m.isAutoPlay) playSfx("place");
    },
    onCollect: (m) => {
      setFlash((f) => ({ key: f.key + 1, sweep: m.jackSweep }));
      playSfx(m.jackSweep ? "sweep" : "capture");
      if (m.byMe) vibrate(HAPTIC.capture); // haptika samo za MOJE kupljenje
    },
  });

  const interrupted =
    state.phase === "paused_for_reconnect" ||
    state.phase === "abandon_vote" ||
    state.phase === "abandoned";
  // Vijest u traci rezultata čeka da karta sleti, da ne oda potez unaprijed.
  const { queue: newsQueue, enqueue: enqueueScoreNews } = useScoreNews(
    beat.phase !== "land" && beat.phase !== "hold",
    `${state.matchId}:${state.handNumber}:${interrupted}`,
  );

  const handleGameEvent = useCallback((
    event: GameEvent,
    next: PrivateGameStateView,
    prev: PrivateGameStateView | null,
  ) => {
    switch (event.type) {
      // Zvuk, flash i haptika kupljenja i traila NISU ovdje. Ranije su padali svi
      // u isti trenutak — zajedno sa panelom koji je pokrivao sto. Sad potez ima
      // DVA trenutka (karta dodirne sto / karte odlete u pile), a vlasnik tog sata
      // je `useTableBeat`. Ovdje je samo vijest o maloj i velikoj.
      case "capture": {
        const news = (event.scoring ?? []).flatMap((key) => {
          const pile = next.liveHand?.breakdown[key]?.winnerPileId;
          return pile === undefined
            ? []
            : [cardNews(key, pile, event.playerId, next.players, next.myPlayerId)];
        });
        if (news.length > 0) enqueueScoreNews(news);
        break;
      }
      case "deal": {
        if (prefersReducedMotion()) {
          // Nema ni leta ni zadržavanja — karte su već u ruci, ostaje zvuk.
          playSfx("deal");
          break;
        }
        // Zvuk ide UZ karte, a one lete tek kad beat prođe — vidi efekt ispod.
        setDeal({ phase: "pending", perSeat: event.perSeat, toTable: event.toTable });
        break;
      }
      case "yourTurn":
        playSfx("turn");
        vibrate(HAPTIC.turn);
        break;
      case "matchEnd":
      case "handEnd": {
        // Ne odmah: rezultat se pokaže tek kad zadnji potez završi na stolu,
        // a fanfara prije njega bi odala ishod dok karte još lete.
        // handEnd nema zvuk (matchEnd nosi rezultat), ali oba idu kroz traku.
        if (event.type === "matchEnd") endSfxRef.current = event.iWon ? "win" : "lose";
        const hand = next.handScores.at(-1);
        if (hand) {
          enqueueScoreNews([handEndNews(hand, next.players, next.myPlayerId, prev?.liveHand)]);
        }
        break;
      }
    }
  }, [enqueueScoreNews]);
  useGameEvents(state, handleGameEvent);

  /*
   * Sat dijeljenja. Čeka da se potez odigra do kraja (`beat.phase === "idle"`)
   * pa još `DEAL_PAUSE_MS`; dijeljenje koje ne slijedi potez (početak ruke)
   * čeka samo `DEAL_SETTLE_MS`. `useTableBeat` fazu računa PRI RENDERU, pa je
   * ovdje uvijek tačna — ne treba joj poseban kanal.
   *
   * Faza koja izađe iz "playing" (kraj ruke, pauza, reconnect) otkazuje red:
   * karte nema smisla dijeliti preko overlay-a.
   */
  const dealBlocked = beat.phase !== "idle";
  if (deal.phase !== "none" && state.phase !== "playing") {
    // Otkazivanje ide PRI RENDERU, ne u efektu ("Adjusting state when a prop
    // changes", isti obrazac koji koristi `useTableBeat`) — inače bi ekran
    // stigao da nacrta jedan kadar sa zadržanom (praznom) rukom preko
    // rezultata ruke. Guard je i zaštita od petlje: poslije ovoga je "none".
    setDeal((d) => (d.phase === "none" ? d : { ...d, phase: "none" }));
  }
  useEffect(() => {
    if (deal.phase !== "pending") return;
    if (dealBlocked) {
      // Beat traje → ovo dijeljenje JESTE odgovor na potez. Zapamti, jer se do
      // trenutka kad se pauza mjeri beat već ugasio i to se više ne vidi.
      dealAfterMoveRef.current = true;
      return;
    }
    const pauseMs = dealAfterMoveRef.current ? DEAL_PAUSE_MS : DEAL_SETTLE_MS;
    const start = setTimeout(() => {
      dealAfterMoveRef.current = false;
      playSfx("deal");
      const durMs = dealFromDeck(deal.perSeat, deal.toTable); // poleđine iz špila
      setDeal((d) => ({ ...d, phase: "running" }));
      if (dealTimerRef.current) clearTimeout(dealTimerRef.current);
      dealTimerRef.current = setTimeout(
        () => setDeal((d) => ({ ...d, phase: "none" })),
        durMs > 0 ? durMs : 0,
      );
    }, pauseMs);
    return () => clearTimeout(start);
  }, [deal, dealBlocked]);

  const me = state.players.find((p) => p.id === state.myPlayerId);
  const isHost = me?.isHost ?? false;
  const isPlaying = state.phase === "playing";
  // Bez veze (PK-B3) ruka ne prima dodir, kao kad nisi na redu.
  const myTurn = isPlaying && !offline && state.currentPlayerId === state.myPlayerId;
  // Dok beat traje sto crta ZADRŽANI raspored, a `getCaptureOptions` računa po
  // pravom `state.table` — ponuditi potez nad zastarjelim stolom znači pustiti
  // igrača da bira grupu koje više nema. Sto zato ne prima dodir dok karte lete.
  // Ruka prima: izbor karte ne zavisi od stola, a drugi dodir čeka u redu
  // (`queuedPlayId`) dok se sto ne smiri (QA P6, `lib/handTap.ts`).
  const tableBusy = beat.phase !== "idle";
  // Karta koja je otišla više nije u ruci i njen potez je odigran na stolu →
  // nema šta da se pamti. Do tada `landFrom` mora ostati stabilan (vidi dolje).
  if (
    outgoing !== null &&
    !busy &&
    !tableBusy &&
    !state.myHand.some((c) => c.id === outgoing.cardId)
  ) {
    setOutgoing(null);
  }
  if (
    queuedPlayId !== null &&
    (!myTurn || !state.myHand.some((c) => c.id === queuedPlayId))
  ) {
    // Pri renderu, kao otkazivanje dijeljenja gore: red bez poteza ili bez
    // karte nema šta da izvrši. Guard sprečava petlju.
    setQueuedPlayId(null);
  }
  const isHandOver = state.phase === "hand_finished";
  const isMatchOver = state.phase === "match_finished";
  /*
   * Rezultat čeka zadnji potez. Kraj ruke stiže u ISTOM snapshotu kao potez koji
   * ju je završio, pa bi overlay inače pokrio sto prije nego što se vidi koja je
   * karta bačena. `useTableBeat` fazu računa pri renderu, pa nema kadra u kojem
   * rezultat bljesne prije beat-a. Ulazak u već završenu ruku (reload, reconnect)
   * nema beat i rezultat se vidi odmah.
   */
  const endReveal = (isHandOver || isMatchOver) && beat.phase !== "idle";
  // I traka prvo kaže „Kraj dijeljenja · Mi +3 · Oni +1". Ulazak u već završenu
  // ruku nema `handEnd`, pa ni te vijesti, i rezultat ide odmah.
  const showResult =
    (isHandOver || isMatchOver) && !endReveal && !handEndPending(newsQueue);
  if (detailsOpen && !isPlaying) {
    // Pri renderu, kao i ostala otkazivanja ovdje: bez kadra sa panelom preko
    // kraja ruke, i bez ponovnog otvaranja u sljedećoj ruci.
    setDetailsOpen(false);
  }
  useEffect(() => {
    if (!showResult || !endSfxRef.current) return;
    playSfx(endSfxRef.current);
    endSfxRef.current = null;
  }, [showResult]);

  const selectedCard = myTurn
    ? (state.myHand.find((c) => c.id === selectedId) ?? null)
    : null;
  // Opcije na stolu tek kad se sto smiri — do tada je nacrtan stari raspored.
  const tableCard = tableBusy ? null : selectedCard;

  const reactionsDisabled = interrupted;
  const pauseFrame =
    state.phase === "abandoned"
      ? "absolute inset-0 z-50"
      : state.phase === "abandon_vote"
        ? "absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        : "absolute inset-x-0 z-50 flex justify-center p-3 top-[calc(var(--safe-top)+var(--stage-header-h))]";

  const turnDeadline = isPlaying ? state.turnDeadline : undefined;
  // Sat živi ovdje; TurnBanner/TurnPill su čista prezentacija (primaju sekunde, ne rok).
  const turnSeconds = useCountdown(turnDeadline, TURN_TOTAL_SECONDS);

  // Pauza/glasanje: server šalje apsolutni rok, sat je isti kao za potez.
  // `totalMs` je nominalno trajanje faze — kod produženja od 5 min traka samo
  // stoji puna dok ne padne ispod (PauseAbandonOverlay klampuje fill na 1).
  const pauseTotalMs = state.phase === "abandon_vote" ? 60_000 : 120_000;
  const pauseSeconds = useCountdown(state.pauseEndsAt, pauseTotalMs / 1000);
  const waiting = state.players.find((p) => p.connectionStatus !== "connected");

  // Izlazak dok partija traje traži potvrdu (QA B1/B11); na kraju meča i
  // poslije raspuštenog stola nema šta da se izgubi, pa ide odmah.
  const matchLive =
    state.phase === "playing" ||
    state.phase === "hand_finished" ||
    state.phase === "paused_for_reconnect" ||
    state.phase === "abandon_vote";
  const requestLeave = onLeave
    ? () => {
        setMenuOpen(false);
        if (matchLive) setLeaveOpen(true);
        else onLeave();
      }
    : undefined;

  // Android nazad (`lib/backHandlers.ts`): najmlađi sloj se zatvara prvi.
  // Sto se prijavljuje na mount, pa je najdublji — tek kad nema otvorenog
  // menija/pravila/potvrde, nazad otvara MENI (tabla „Gdje je dugme za meni",
  // M6), umjesto da `NativeShell` uradi `router.back()` i tiho izvede igrača.
  // Izlazak su dva svjesna koraka: meni → „Napusti partiju" → potvrda. Kad
  // partija ne traje, nema šta da se izgubi, pa nazad izlazi kao ranije.
  useBackHandler(true, () => {
    if (matchLive && onLeave) setMenuOpen(true);
    else requestLeave?.();
  });
  useBackHandler(menuOpen, () => setMenuOpen(false));
  useBackHandler(rulesOpen, () => setRulesOpen(false));
  // Back u pregledaču (web) ide kroz isti stek, pa se ponaša kao Android.
  useBrowserBackGuard(!isNative, matchLive && !!onLeave, () => void runBackHandler());

  const closeDetails = useCallback(() => setDetailsOpen(false), [setDetailsOpen]);

  async function play(cardId: string, captureIds: string[]) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDetailsOpen(false);
    // Odziv ODMAH, ne kad se server javi: zvuk, vibracija i karta kreće iz
    // ruke. Dok sto još animira tuđi potez, duh staje na ivicu stola da ne
    // pokrije ono što igrač gleda; prava karta sleti kad dođe njen red.
    playSfx("place");
    vibrate(HAPTIC.play);
    const toCenter = !tableBusy;
    ghostRef.current?.release();
    ghostRef.current = flyCardFromHand(cardId, toCenter); // mjeri PRIJE skrivanja
    setOutgoing({ cardId, toCenter });
    setSelectedId(null);
    const sendBack = () => {
      // Karta se vraća u ruku tamo odakle je krenula.
      const backMs = ghostRef.current?.returnHome() ?? 0;
      ghostRef.current = null;
      setTimeout(() => setOutgoing((o) => (o?.cardId === cardId ? null : o)), backMs);
    };
    // Odgovor koji ne stiže (veza pala usred poteza): karta ne smije ostati
    // nevidljiva. Ako potez ipak prođe kasnije, snapshot je skine iz ruke.
    const stall = setTimeout(sendBack, PLAY_STALL_MS);
    try {
      await onPlayCard(cardId, captureIds);
    } catch (e) {
      sendBack(); // odbijeno
      setError(e instanceof Error ? e.message : "Greška");
    } finally {
      clearTimeout(stall);
      setBusy(false);
    }
  }
  // Ekran koji se zatvori dok duh leti ne smije ostaviti kartu na `body`-ju.
  useEffect(
    () => () => {
      ghostRef.current?.release();
      ghostRef.current = null;
    },
    [],
  );

  function handleCapture(option: CaptureOption) {
    if (tableCard) void play(tableCard.id, option.cardIds);
  }
  function handleTrail() {
    if (tableCard) void play(tableCard.id, []);
  }
  // Prvi tap: selekcija/lift. Drugi tap iste karte: izvrši ako je jednoznačno
  // (trail bez capture-a / jedan capture). Više opcija → tapni grupu na stolu.
  // Dok sto animira, drugi tap čeka u redu i izvršava se kad se smiri.
  function handleSelect(card: CardType) {
    const tap = decideHandTap({
      card,
      selectedId,
      myTurn,
      busy,
      tableBusy,
      table: state.table,
    });
    if (tap.kind === "select") {
      setSelectedId(tap.cardId);
      setQueuedPlayId(null);
      // Potvrda dodira — tiha, jer je ovo izbor, ne potez.
      playSfx("lift");
      vibrate(HAPTIC.lift);
    } else if (tap.kind === "queue") {
      setQueuedPlayId(tap.cardId);
    } else if (tap.kind === "play") {
      void play(tap.cardId, tap.captureIds);
    }
  }

  // Prevlačenje: karta se podigne čim krene (sto pokaže grupe kupljenja), a
  // spuštanje je isto što i drugi tap — vidi `decideHandDrop`.
  const preDragSelectedRef = useRef<string | null>(null);
  function handleDragStart(card: CardType) {
    preDragSelectedRef.current = selectedId;
    setSelectedId(card.id);
    setQueuedPlayId(null);
  }
  function handleDragCancel() {
    setSelectedId(preDragSelectedRef.current);
  }
  function handleDrop(card: CardType, target: DropTarget) {
    const drop = decideHandDrop({ card, target, myTurn, busy, tableBusy, table: state.table });
    if (drop.kind === "ignore") {
      handleDragCancel();
    } else if (drop.kind === "queue") {
      setSelectedId(drop.cardId);
      setQueuedPlayId(drop.cardId);
    } else if (drop.kind === "play") {
      void play(drop.cardId, drop.captureIds);
    }
    // "choose": karta ostaje podignuta, traka traži izbor grupe na stolu.
  }

  // Zapamćen drugi dodir se izvršava nad PRAVIM stolom čim beat završi.
  const runQueuedPlay = useEffectEvent((cardId: string) => {
    setQueuedPlayId(null);
    const next = resolveQueuedPlay(cardId, state.myHand, state.table);
    if (next.kind === "play") void play(next.cardId, next.captureIds);
    // "choose": karta ostaje podignuta, traka traži izbor grupe na stolu.
  });
  useEffect(() => {
    if (queuedPlayId === null || tableBusy) return;
    // Callback, ne tijelo efekta: setState u tijelu = kaskadni render (lint).
    const t = setTimeout(() => runQueuedPlay(queuedPlayId), 0);
    return () => clearTimeout(t);
  }, [queuedPlayId, tableBusy]);

  async function runAction(fn: () => Promise<void>) {
    setPendingAction(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška");
    } finally {
      setPendingAction(false);
    }
  }

  const lastHandScore =
    state.handScores.length > 0
      ? state.handScores[state.handScores.length - 1]
      : null;
  const matchWinner = isMatchOver
    ? (Object.entries(state.matchScore).sort(([, a], [, b]) => b - a)[0]?.[0] ??
      null)
    : null;

  // TableSurface je prezentacijska — opcije računa roditelj, kroz game-core.
  const tableOptions: CaptureOption[] = tableCard
    ? getCaptureOptions(tableCard, state.table)
    : [];
  const canTrail = !!tableCard && tableOptions.length === 0;
  // Force-capture: kad kupljenje postoji, trail je odbijen — igrač MORA dobiti
  // objašnjenje, inače tapne sto i ništa se ne desi bez razloga.
  // canTrail i forceCaptureBlocked su dvije polovine iste odluke.
  const forceCaptureBlocked = !!tableCard && tableOptions.length > 0;

  // Uputstvo igraču ima JEDAN kanal — traku iznad ruke. Ranije su ove tri
  // rečenice rasle unutar play-zone, pa je izbor karte u ruci mijenjao visinu
  // stola: force-capture objašnjenje je bilo 103 znaka u ~109px širokoj kutiji
  // (~9 prelomljenih redova) i preklapalo se sa samom trakom.
  const instruction =
    tableOptions.length > 1
      ? sr.table.chooseCapture
      : forceCaptureBlocked
        ? sr.table.mustCapture
        : canTrail
          ? sr.table.trailHint
          : sr.turn.you;
  // Ton je "must" SAMO za odbijanje trailu. "Izaberi koje karte kupiš" je
  // ponuda, ne prekršaj — narandžasto bi od nje napravilo upozorenje.
  const instructionTone = instruction === sr.table.mustCapture ? "must" : "turn";

  // Pozicijski raspored: ti dole, partner gore, protivnici lijevo/desno.
  const seats = arrangeSeats(state.players, state.myPlayerId);

  // Prsten iz ugla igrača, iste boje kao Mi/Oni u traci.
  const toneOf = (player: PublicPlayer) =>
    player.teamId === undefined ? undefined : player.teamId === me?.teamId ? "a" : "b";

  const scoreView = barView({
    players: state.players,
    myPlayerId: state.myPlayerId,
    playing: isPlaying,
    matchScore: state.matchScore,
    targetScore: state.targetScore,
    handNumber: state.handNumber,
    liveHand: state.liveHand,
    queue: newsQueue,
  });

  // Dok karte "padaju" (i dok se na njih čeka) ne prikazuj odbrojavanje —
  // jasan slijed na startu runde.
  const showTimer = deal.phase === "none" && turnDeadline != null;

  /*
   * Zadržavanje PRED-deal stanja dok traje pauza. Bez ovoga bi popravka
   * izgledala gore od buga koji rješava: karte se pojave u ruci čim snapshot
   * stigne, pa bi ih animacija "dijelila" skoro dvije sekunde kasnije.
   *
   * Isti obrazac kojim `useTableBeat` zadržava sto — samo je ovdje zadržano
   * stanje trivijalno: prije dijeljenja su sve ruke prazne (`advanceTurnOrPhase`
   * dijeli tek kad su sve prazne), a špilu se vraća tačno onoliko karata koliko
   * ih je upravo napustilo.
   */
  const dealHold = deal.phase === "pending";
  const dealtCount = dealHold
    ? deal.perSeat * state.players.length + deal.toTable
    : 0;

  // Sa kojeg sjedišta je zadnja karta sletjela na sto. Smjer je RELATIVAN na
  // tebe (ti si uvijek dole), isto kao raspored sjedišta.
  function landDirection(playerId: string | undefined): LandFrom {
    if (!playerId) return "bottom";
    if (playerId === seats.oppL?.id) return "left";
    if (playerId === seats.oppR?.id) return "right";
    if (playerId === seats.partner?.id) return "top";
    return "bottom";
  }

  // Trail: karta JESTE u `state.table` i sleti u samu mrežu (`table-land`).
  // Kupljenje: karta nikad nije na stolu — pluta iznad njega do leta u pile
  // (`beat.playedCard`), pa ovdje nema šta da sleti.
  const justPlayed = state.lastMove?.playedCard;
  const landingCardIds =
    justPlayed && beat.cards.some((c) => c.id === justPlayed.id)
      ? [justPlayed.id]
      : [];
  // Moj potez čiji duh već stoji na sredini stola: karta se samo slegne.
  // `outgoing` živi do kraja beat-a, pa se smjer ne mijenja usred slijetanja.
  const landFrom: LandFrom =
    outgoing?.toCenter && beat.seatId === state.myPlayerId
      ? "self"
      : landDirection(beat.seatId ?? state.lastMove?.playerId);

  // Natpis uz sjedište onoga ko je upravo odigrao. Atribuciju primarno nosi
  // POKRET — karte lete ka njegovom sjedištu; natpis je potvrda, ne nosilac.
  function seatCaption(playerId: string) {
    // Natpis ima VLASTITI vijek i nadživi beat, pa se čita iz `beat.caption`, a
    // ne iz `beat.phase` / `beat.seatId` — oni su u tom trenutku već prazni.
    const c = beat.caption;
    if (!c || c.seatId !== playerId) return undefined;
    return (
      <SeatCaption
        text={
          c.jackSweep
            ? sr.reveal.sweep
            : c.kind === "capture"
              ? sr.reveal.captures
              : sr.reveal.trails
        }
        tone={c.jackSweep ? "sweep" : "normal"}
        note={c.isAutoPlay ? sr.reveal.autoPlay : undefined}
        leaving={c.leaving}
      />
    );
  }

  // Najnovija aktivna reakcija za dato sjedište → emoji uz tog igrača.
  function seatReaction(playerId: string) {
    const r = [...activeReactions].reverse().find((x) => x.playerId === playerId);
    return r ? (
      <ReactionBubble type={r.type as ReactionType} visible />
    ) : undefined;
  }

  return (
    // Outer surround: na desktopu felt-stage se centrira, ostatak je tamna
    // podloga. Na mobilu (stage = w-full) izgleda identično kao prije.
    <div className="h-[100dvh] w-full bg-surface flex justify-center">
    <div
      /* `felt-stage` nosi CIJELI vertikalni budžet ekrana kao varijable (vidi
         felt.css). Svako apsolutno dijete ispod čita `--stage-*` / `--table-*`
         umjesto da nosi svoj px — zato se trake ne mogu razići kad se doda još
         jedan sloj. `data-*` biraju varijantu: 3P nema partnera, 2P nema bočnih.

         Pozadina (sukno + nacrtani obod stola) je slika i živi u `felt.css`,
         zajedno sa bojom poda — zato ovdje nema `bg-*` klase. `data-table`
         bira podlogu.
         Ranije su ovdje stajala dva inline `radial-gradient`-a — inline stil
         pobjeđuje svaki `@layer`, pa bi slika iz CSS-a bila nevidljiva dok god
         su tu. */
      className="felt-stage relative h-full w-full max-w-[600px] overflow-hidden md:shadow-2xl md:ring-1 md:ring-black/40"
      data-partner={seats.partner ? "true" : "false"}
      data-sides={seats.oppL || seats.oppR ? "true" : "false"}
      data-table={tableTheme}
    >
      <FeltHeader onMenu={() => setMenuOpen(true)}>
        <ScoreBar
          view={scoreView}
          news={newsQueue.current}
          detailsOpen={detailsOpen}
          onToggleDetails={() => {
            if (isPlaying) setDetailsOpen((v) => !v);
          }}
        />
      </FeltHeader>

      {detailsOpen && (
        <ScoreDetails
          view={scoreView}
          rows={detailRows(state.liveHand, scoreView.sides)}
          targetLine={sr.score.playTo(state.targetScore)}
          roundLine={sr.score.barRound(state.handNumber).toLowerCase()}
          onClose={closeDetails}
        />
      )}

      {/* Partner / jedini protivnik — gore-centar, ispod zaglavlja.

          Nije više PRISLONJEN uz zaglavlje: lepeza poleđina viri iznad avatara,
          a ona je apsolutna i ne širi kutiju sjedišta — pa bez ovog razmaka
          karte ulaze u traku rezultata. `--stage-partner-lift` je ista
          vrijednost koju `--table-top` dodaje stolu, deklarisana jednom u
          `felt.css`. Na 3P je 0 — tamo ovog sjedišta nema. */}
      {seats.partner && (
        <PlayerSeat
          player={seats.partner}
          teamTone={toneOf(seats.partner)}
          isActive={isPlaying && state.currentPlayerId === seats.partner.id}
          secondsRemaining={showTimer ? turnSeconds : 0}
          totalSeconds={TURN_TOTAL_SECONDS}
          cardCount={dealHold ? 0 : (state.handCounts[seats.partner.id] ?? 0)}
          orientation="top"
          reaction={seatReaction(seats.partner.id)}
          caption={seatCaption(seats.partner.id)}
          onTap={tapFor(seats.partner)}
          /* `z-20` (kao i tvoje sjediste): sjediste nosi `-translate-x-1/2`, a
             transform pravi stacking context — pa natpis unutra ne moze da se
             podigne iznad kutije stola (`z-10`) koliko god z-index imao.
             Partnerov natpis je bez ovoga bio PRESJECEN gornjim redom karata. */
          className="absolute left-1/2 -translate-x-1/2 z-20"
          style={{
            top: "calc(var(--safe-top) + var(--stage-header-h) + var(--stage-partner-lift))",
          }}
        />
      )}
      {/* Protivnici sa strane — u visini sredine stola, kao na referenci.
          Uvučeni su 0.25rem od ivice (`left-1` / `right-1`), a `.seat--left` /
          `.seat--right` su za isto toliko uži, pa desna ivica sjedišta ostaje
          na granici `--seat-gutter` — čip i karta se i dalje ne mogu sudariti
          ni na jednoj širini ekrana. Sto ne plaća ništa za to uvlačenje. */}
      {seats.oppL && (
        <PlayerSeat
          player={seats.oppL}
          teamTone={toneOf(seats.oppL)}
          isActive={isPlaying && state.currentPlayerId === seats.oppL.id}
          secondsRemaining={showTimer ? turnSeconds : 0}
          totalSeconds={TURN_TOTAL_SECONDS}
          cardCount={dealHold ? 0 : (state.handCounts[seats.oppL.id] ?? 0)}
          orientation="left"
          reaction={seatReaction(seats.oppL.id)}
          caption={seatCaption(seats.oppL.id)}
          onTap={tapFor(seats.oppL)}
          className="absolute left-1 -translate-y-1/2 pl-safe-left z-20"
          style={{ top: "var(--table-mid)" }}
        />
      )}
      {seats.oppR && (
        <PlayerSeat
          player={seats.oppR}
          teamTone={toneOf(seats.oppR)}
          isActive={isPlaying && state.currentPlayerId === seats.oppR.id}
          secondsRemaining={showTimer ? turnSeconds : 0}
          totalSeconds={TURN_TOTAL_SECONDS}
          cardCount={dealHold ? 0 : (state.handCounts[seats.oppR.id] ?? 0)}
          orientation="right"
          reaction={seatReaction(seats.oppR.id)}
          caption={seatCaption(seats.oppR.id)}
          onTap={tapFor(seats.oppR)}
          className="absolute right-1 -translate-y-1/2 pr-safe-right z-20"
          style={{ top: "var(--table-mid)" }}
        />
      )}

      {/* Kutija stola — odigrane karte, kupljenje i trail.

          Granice dolaze iz `--table-top` / `--table-bottom`, a širina je puna
          minus dva bočna pojasa (`--seat-gutter`), tačno onoliko koliko sjedišta
          zauzimaju. Sudar karte i čipa je time spriječen GEOMETRIJOM; ranije se
          sprječavao pomjeranjem sjedišta gore, što je sto svelo na jednu kartu
          po redu na 360px.

          Kutija ima i `top` i `bottom`: `.table__drop` je query container sa
          `contain: size`, pa mu visina MORA doći odozgo. Ako iko na ovom putu
          dobije `auto` visinu, sve karte padnu na minimum. */}
      <div
        className="absolute left-1/2 -translate-x-1/2 z-10 flex items-center justify-center"
        style={{
          top: "var(--table-top)",
          bottom: "var(--table-bottom)",
          width: "calc(100% - 2 * var(--seat-gutter))",
        }}
      >
        <div data-table-drop data-drag-target className="relative h-full w-full">
          <TableSurface
            cards={beat.cards}
            takenCardIds={beat.takenIds}
            captureOptions={tableOptions}
            onSelectOption={handleCapture}
            canTrail={canTrail}
            onTrail={handleTrail}
            forceCaptureBlocked={forceCaptureBlocked}
            landFrom={landFrom}
            landingCardIds={landingCardIds}
          />
          {/* Odigrana karta kod KUPLJENJA — pluta IZNAD mreže, ne ulazi u nju:
              `n → n+1` bi na granicama 2→3 i 9→10 promijenio broj kolona i
              smanjio sve karte usred beat-a. Renderuje se ovdje, a ne u
              `TableSurface`: `.table__drop` unutra ima `overflow-y: auto` i
              sjekao bi kartu dok slijeće spolja. */}
          {beat.playedCard && (
            <div
              className="table__played"
              data-land-from={landFrom}
              data-collect-card
              aria-hidden="true"
            >
              <PlayingCard card={beat.playedCard} size="sm" />
            </div>
          )}
          {flash.key > 0 && (
            <span
              key={flash.key}
              aria-hidden
              className={`pointer-events-none absolute inset-0 rounded-token-lg ${
                flash.sweep ? "animate-jack-sweep" : "animate-capture-flash"
              }`}
            />
          )}
        </div>
      </div>

      {/* Ti — jedna traka iznad ruke: rečenica, broj i linija koja se prazni.
          PlayerSeat namjerno nema "bottom" orijentaciju: tvoj potez se čita
          iz trake nad rukom, ne iz čipa. Dok se dijeli traka se ne crta:
          "Ti si na potezu" nad praznom rukom je uputstvo za nešto što igrač
          još ne može da uradi. Vrati se čim karte slegnu. */}
      {isPlaying && myTurn && deal.phase === "none" && (
        <div
          className="absolute left-0 right-0 px-3 z-20 flex flex-col items-center pointer-events-none"
          style={{ bottom: "var(--stage-hand-top)" }}
        >
          <TurnBanner
            isYou
            text={instruction}
            tone={instructionTone}
            {...(showTimer
              ? { secondsRemaining: turnSeconds, totalSeconds: TURN_TOTAL_SECONDS }
              : {})}
          />
        </div>
      )}
      {/* Tvoje sjedište — avatar sa čipom ime/rezultat, kao i ostali.
          Ranije ga uopšte nije bilo: sto je imao tri igrača i prazno dno.
          Reakcija ide kroz sjedište (ne kao zaseban mjehur), pa je emoji uz
          tebe na isti način kao uz svakoga drugog. */}
      {seats.me && (
        <PlayerSeat
          player={seats.me}
          teamTone={toneOf(seats.me)}
          isYou
          isActive={myTurn}
          cardCount={0}
          orientation="bottom"
          reaction={seatReaction(seats.me.id)}
          caption={seatCaption(seats.me.id)}
          className="absolute left-1/2 -translate-x-1/2 z-20"
          style={{ bottom: "var(--stage-banner-top)" }}
        />
      )}

      {/* Ruka — lepeza na dnu.
          `data-seat-id` NAMJERNO nije ovdje: nosi ga tvoje sjedište iznad.
          Dva ista sidra su značila da `collectCardsToSeat` (querySelector, jednina)
          bira po redoslijedu u DOM-u, a `dealFromDeck` (querySelectorAll) tebi
          dijeli dvaput. Ne vraćati ga. */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 pb-safe-bottom z-20">
        <PlayerHand
          cards={
            dealHold
              ? []
              : outgoing
                ? state.myHand.filter((c) => c.id !== outgoing.cardId)
                : state.myHand
          }
          selectedCardId={selectedId}
          /* Bez sivljenja dok se čeka server (`busy`): karta je već otišla, a
             siva ruka je djelovala kao zamrznut ekran. Dodir tada ionako ne
             radi ništa (`decideHandTap` → ignore). */
          disabledCardIds={myTurn ? [] : state.myHand.map((card) => card.id)}
          onSelect={handleSelect}
          onDragStart={handleDragStart}
          onDragDrop={handleDrop}
          onDragCancel={handleDragCancel}
        />
      </div>

      {/* Špil — stanjuje se kako runde idu; sidro za deal animaciju. Lijevi
          pojas u visini tvog sjedišta: donji lijevi ugao je sad tvoje sjedište,
          a ne prazan felt. */}
      {(isPlaying || endReveal) && (
        <DeckPile
          remaining={state.deckCount + dealtCount}
          size="xs"
          className="deck--bare absolute left-2 pl-safe-left"
          style={{ bottom: "var(--stage-banner-top)" }}
        />
      )}

      {/* Meni stola. Scrim i pozicioniranje daje ekran, komponenta samo
          sadržaj — isti dogovor kao kod pauze i kraja ruke. */}
      {menuOpen && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center bg-black/60"
          onClick={() => setMenuOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
            <GameMenuSheet
              game="zandar"
              title={sr.games.zandar.name}
              subtitle={zandarMenuLine(state.players.length, state.targetScore)}
              onRules={() => {
                setMenuOpen(false);
                setRulesOpen(true);
              }}
              {...(requestLeave ? { onLeave: requestLeave } : {})}
              onClose={() => setMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Overlay: reactions */}
      <ReactionFab
        onReact={onReact}
        disabled={reactionsDisabled}
        aboveFab={<TableSoundButton />}
      />

      {/* Reakcije se sad prikazuju uz svako sjedište (seatReaction) — vidi gore. */}

      {/* Pause / abandon */}
      {/* Pauza je baner na vrhu, glasanje je modal nad scrimom, prekid je pun
          ekran — komponenta crta sadržaj, ekran bira gdje sjedi. */}
      {interrupted && (
        <div className={pauseFrame}>
          <PauseAbandonOverlay
            phase={state.phase}
            players={state.players}
            waitingForName={waiting?.displayName}
            waitingLeft={waiting?.left === true}
            myPlayerId={state.myPlayerId}
            {...(state.pauseEndsAt !== undefined
              ? { remainingMs: pauseSeconds * 1000, totalMs: pauseTotalMs }
              : {})}
            {...(state.abandonVotes ? { abandonVotes: state.abandonVotes } : {})}
            {...(onWaitMore ? { onWait: () => void runAction(onWaitMore) } : {})}
            {...(onAbandonVote
              ? { onVote: (v: AbandonVote) => void runAction(() => onAbandonVote(v)) }
              : {})}
            onLeave={requestLeave}
          />
        </div>
      )}

      {/* Kraj ruke / kraj meča. Ekran daje scrim i okvir, komponenta sadržaj —
          isto kao kod pauze. */}
      {showResult && isMatchOver && me && (
        <ReviewAsk
          game="zandar"
          matchId={state.matchId}
          won={matchWinner === pileIdOf(me, state.players)}
          quickPlay={isQuickPlay}
        />
      )}
      {showResult && lastHandScore && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <RoundEndOverlay
            phase={isMatchOver ? "match_finished" : "hand_finished"}
            players={state.players}
            handScore={lastHandScore}
            matchScore={state.matchScore}
            targetScore={state.targetScore}
            {...(matchWinner ? { winnerPileId: matchWinner } : {})}
            isHost={isHost}
            nextHandAt={state.nextHandAt}
            pending={pendingAction}
            onNextHand={() => void runAction(onNextHand)}
            onRematch={() => void runAction(onRematch)}
            {...(onFindNewTable ? { onFindNewTable } : {})}
            {...(requestLeave ? { onLeave: requestLeave } : {})}
            appOffer={<AppOfferRow />}
            myPlayerId={state.myPlayerId}
            mode={isQuickPlay ? "quick" : isHost ? "host" : "guest"}
          />
        </div>
      )}

      {/* Greška na potez — iznad ruke, roditelj drži i tajmer gašenja (4s). */}
      <Toast
        message={error ?? ""}
        visible={error != null}
        className="absolute left-1/2 -translate-x-1/2 z-50 max-w-[90vw]"
        style={{ bottom: "var(--stage-banner-top)" }}
      />

      <RulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />

      {leaveOpen && onLeave && (
        <LeaveTableSheet
          onConfirm={() => {
            setLeaveOpen(false);
            onLeave();
          }}
          onClose={() => setLeaveOpen(false)}
        />
      )}
    </div>
    </div>
  );
}
