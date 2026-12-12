"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import {
  getRoom,
  getPendingJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
  startGame,
  setBotFill,
  quickPlay,
  type RoomInfo,
  type PendingJoinRequest,
} from "@/lib/api";
import { clearSession, getSession, saveSession, type RoomSession } from "@/lib/session";
import { markTableSeen } from "@/lib/activeTable";
import { readPlayerName } from "@/lib/playerName";
import { getSocket } from "@/lib/socket";
import { listenStatsUpdates } from "@/lib/statsUpdates";
import { listenLeagueUpdates, resetLeagueCounting } from "@/lib/league";
import { beforeNextMatch } from "@/lib/ads";
import { AdsMatchContext } from "@/components/ads/Rewards";
import { isConnectionLost, type SocketStatus } from "@/lib/connection";
import { ConnectionBanner } from "@/components/felt/ConnectionBanner";
import { getIdToken } from "@/lib/auth";
import { getPushId, PUSH_REGISTERED_EVENT } from "@/lib/push";
import { PushPrompt } from "@/components/push/PushPrompt";
import { assertNoBotLeak } from "@/lib/antiLeak";
import { inviteLink, roomPath } from "@/lib/routes";
import { JoinFlow } from "@/components/JoinFlow";
import { parseQuickPlayPrefs, readQuickPlayPrefs, readQuickPlayPrefsRaw } from "@/lib/quickPlayPrefs";
import { ShuffleScreen } from "@/components/funnel/ShuffleScreen";
import { useSeatArrivals } from "@/lib/useSeatArrivals";
import { SHUFFLE_EXIT_MS, clearIntro, hasIntro, markIntro, shuffleKicker } from "@/lib/shuffleView";
import { LobbyScreen } from "@/components/lobby/LobbyScreen";
import { GameScreen } from "@/components/GameScreen";
import { PokerScreen } from "@/components/poker/PokerScreen";
import { RaubScreen } from "@/components/raub/RaubScreen";
import { BelaScreen } from "@/components/bela/BelaScreen";
import { RemiScreen } from "@/components/remi/RemiScreen";
import { TablicScreen } from "@/components/tablic/TablicScreen";
import { TableLoadStuckActions, useTableLoadStuck } from "@/components/TableLoadWatch";
import { noteReviewTrouble } from "@/lib/playReview";
import { CONNECTION_FRICTION_MS, isMatchOverPhase } from "@/lib/reviewAsk";
import { tableWaitPhase } from "@/lib/tableLoadWatch";
import { usePlayerInfo } from "@/components/profile/PlayerInfo";
import { RoomInviteSheet } from "@/components/friends/InviteGuestSheet";
import { shareInvite } from "@/lib/share";
import { sr } from "@/lib/sr";
import { emitWithAck } from "@/lib/emitAck";
import { recordInviteShared } from "@/lib/track";
import { identityUi } from "@/lib/features";
import type { ActiveReaction } from "@/lib/reactions";
import type {
  AbandonVote,
  BelaAction,
  BelaGamePayload,
  RemiAction,
  RemiGamePayload,
  TablicAction,
  TablicGamePayload,
  PokerActionRequest,
  PokerGamePayload,
  RaubAction,
  RaubGamePayload,
  PrivateGameStateView,
  PublicPlayer,
} from "@zandar/shared-types";

type ReactionEvent = {
  playerId: string;
  type: string;
  timestamp: number;
};

type AutoPlayEvent = {
  playerId: string;
  displayName: string;
};

// State sa turnDeadline poljem koje server šalje
type GameStateWithDeadline = PrivateGameStateView & {
  turnDeadline?: number;
};

/**
 * Soba — lobby, join flow i Sto. Dijele je path ruta (`/room/:id`, samo web,
 * invite linkovi) i query ruta (`/room?id=`, kanonska za in-app + WebView).
 */
export function RoomScreen({ roomId }: { roomId: string }) {
  const findingTable = useRef(false);
  const adsRoom = useRef<string | null>(roomId);
  useEffect(() => { adsRoom.current = roomId; return () => { adsRoom.current = null; }; }, [roomId]);
  // „Novi sto" se otključava tek u novoj sobi: u aplikaciji je `/room?id=` ista
  // stranica, pa završni ekran stoji dok novi sto ne stigne, i drugi dodir je
  // slao još jedan Quick Play (prijava 20261209-182515, igrač dva puta za stolom).
  useEffect(() => { findingTable.current = false; }, [roomId]);
  const router = useRouter();
  // E3 „Pozovi iz prijatelja" (host sa nalogom).
  const [inviteOpen, setInviteOpen] = useState(false);

  const [room, setRoom] = useState<RoomInfo | null>(null);
  // Dodir na igrača → tuđi profil / kartica gosta (SPEC_IDENTITET T1–T3).
  // Privatni sto (SPEC_STATISTIKA v0.3): igrači za njim vide statistiku jedan drugom.
  const playerInfo = usePlayerInfo(
    undefined,
    undefined,
    room && !room.isPublic ? roomId : undefined,
    room?.status === "waiting" ? { request: "room", action: "table" } : { request: "table", action: "table" },
  );
  const onPlayerTap = identityUi ? playerInfo.open : undefined;
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<RoomSession | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [socketStatus, setSocketStatus] = useState<SocketStatus>("disconnected");
  // Pregledač javi gubitak mreže odmah; socket.io tek na ping timeout (PK-B3).
  const browserOnline = useSyncExternalStore(subscribeOnline, readOnline, () => true);
  // Mreža je padala od zadnjeg (re)konekta → socket koji „misli da je povezan"
  // vjerovatno sjedi na mrtvom transportu.
  const wentOffline = useRef(false);
  /** Kod sa zadnjeg odbijenog `room:subscribe` (null = prošao ili još nije stigao). */
  const [subscribeError, setSubscribeError] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingJoinRequest[]>(
    [],
  );
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [gameState, setGameState] = useState<GameStateWithDeadline | null>(
    null,
  );
  // Poker sto ima svoj oblik stanja (`game: "poker"`); Žandar ga nikad ne vidi.
  const [pokerState, setPokerState] = useState<PokerGamePayload | null>(null);
  // Raub sto (`game: "raub"`) — isto kao poker, zaseban oblik stanja.
  const [raubState, setRaubState] = useState<RaubGamePayload | null>(null);
  // Bela sto (`game: "bela"`) — isto kao Raub, zaseban oblik stanja.
  const [belaState, setBelaState] = useState<BelaGamePayload | null>(null);
  const [remiState, setRemiState] = useState<RemiGamePayload | null>(null);
  // Tablić sto (`game: "tablic"`) — zaseban oblik stanja, kao Bela i Remi.
  const [tablicState, setTablicState] = useState<TablicGamePayload | null>(null);
  const [starting, setStarting] = useState(false);
  const [botFillLoading, setBotFillLoading] = useState(false);
  const [activeReactions, setActiveReactions] = useState<ActiveReaction[]>([]);
  const [autoPlayToast, setAutoPlayToast] = useState<string | null>(null);
  // Uvod „Miješamo špil" (tabla UI_MijesanjeSpila): samo kad je igrač upravo
  // krenuo za javni sto (Igraj / Novi sto). Ostali igrači sjedaju jedan po
  // jedan (~3 s, odluka vlasnika); S2 (0,65 s) kreće kad je stiglo stanje
  // partije I sjeo zadnji igrač, pa sto.
  const introWanted = useSyncExternalStore(subscribeNothing, () => hasIntro(roomId), () => false);
  // Stanje je stiglo (oznaka je tad obrisana), uvod još traje.
  const [introHolding, setIntroHolding] = useState(false);
  const [introExiting, setIntroExiting] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  // Igrači iz stanja partije: poker/Raub botovi sjedaju tek kad partija krene,
  // pa bi spisak sobe u S2 („Svi su tu") još imao prazna mjesta.
  const [introPlayers, setIntroPlayers] = useState<PublicPlayer[] | null>(null);
  const introTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const introStateArrived = useRef(false);
  const introAllSeated = useRef(false);
  const maybeExitIntro = useCallback(() => {
    if (!introStateArrived.current || !introAllSeated.current || introTimer.current) return;
    markTiming("shuffle:exit");
    setIntroExiting(true);
    introTimer.current = setTimeout(() => {
      markTiming("shuffle:table");
      setIntroDone(true);
    }, SHUFFLE_EXIT_MS);
  }, []);
  const prefsRaw = useSyncExternalStore(subscribeNothing, () => readQuickPlayPrefsRaw(), () => null);
  const introRoster = introPlayers ?? room?.players ?? [];
  const introCount = room?.playerCount ?? parseQuickPlayPrefs(prefsRaw).playerCount;
  // Po isteku S2 sto treba i sobu (podloga, javni sto). Na sporoj mreži socket
  // zna stići prije REST-a — tad „Počinjemo!" ostaje dok i soba ne stigne.
  const showIntro = (introWanted || introHolding) && (!introDone || !room);
  const seatedIds = useSeatArrivals(introRoster, session?.playerId ?? null, introCount, showIntro, () => {
    markTiming("shuffle:seated");
    introAllSeated.current = true;
    maybeExitIntro();
  });
  useEffect(
    () => () => {
      if (introTimer.current) clearTimeout(introTimer.current);
    },
    [],
  );

  // F1 S3: `stats:update` stiže na kraju partije, ponekad prije završnog ekrana.
  useEffect(() => listenStatsUpdates(), []);
  // Sedmična Raub liga: „broji se" i obračun stižu socketom; novi sto briše stari.
  useEffect(() => {
    listenLeagueUpdates();
    resetLeagueCounting();
  }, [roomId]);

  useEffect(() => {
    setSession(getSession(roomId));
    setSessionLoaded(true);
    setInviteUrl(inviteLink(roomId));
  }, [roomId]);

  useEffect(() => {
    let cancelled = false;
    getRoom(roomId)
      .then((info) => {
        if (!cancelled) setRoom(info);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId, refreshTrigger]);

  useEffect(() => {
    if (!session || !room) return;
    const me = room.players.find((p) => p.id === session.playerId);
    const iAmHost = me?.isHost ?? false;
    if (!iAmHost) {
      setPendingRequests([]);
      return;
    }

    let cancelled = false;
    getPendingJoinRequests(roomId, session.playerId, session.sessionToken)
      .then((pending) => {
        if (!cancelled) setPendingRequests(pending);
      })
      .catch((err) => console.error("Failed to fetch pending:", err));

    return () => {
      cancelled = true;
    };
  }, [session, room, roomId, refreshTrigger]);

  // Subscribe na sobu, promise-based (resolve-uje ok/ne-ok). Re-subscribe je
  // bezbjedan i idempotentan na serveru (samo postavi socket.data + join).
  const subscribeSocket = useCallback(async (): Promise<boolean> => {
    // Token PRIJE emita: server njime veže nalog za sjedište. `null` (nema
    // mreže, Firebase nedostupan) ne zadržava ulazak u sobu.
    const idToken = session ? await getIdToken() : null;
    return new Promise((resolve) => {
      if (!session) {
        resolve(false);
        return;
      }
      const s = getSocket();
      s.emit(
        "room:subscribe",
        {
          roomId,
          playerId: session.playerId,
          sessionToken: session.sessionToken,
          // Veže uređaj za sjedište (PRD §51); JSON izostavi undefined.
          pushId: getPushId() ?? undefined,
          idToken: idToken ?? undefined,
        },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) {
            console.error("Subscribe failed:", res.error);
            setSocketStatus("error");
            setSubscribeError(res.error ?? "UNKNOWN");
            // Odbijena pretplata = stanje stola nikad ne stiže. Bez izuzetka
            // Sentry to ne bi vidio (prijava 18.11.2026, changelog 224).
            try {
              Sentry.captureMessage("room_subscribe_failed", {
                level: "warning",
                tags: { subscribe_error: res.error ?? "UNKNOWN" },
                extra: { roomId },
              });
            } catch {
              // praćenje nikad ne smije da obori ekran
            }
          } else {
            setSocketStatus("connected");
            setSubscribeError(null);
          }
          resolve(res.ok);
        },
      );
    });
  }, [roomId, session]);

  // Emit game-akciju sa self-heal: ako socket nije subscribe-ovan (reconnect /
  // restart servera nakon deploya), transparentno re-subscribe i pokušaj JEDNOM
  // ponovo. U NOT_SUBSCRIBED slučaju potez nije primijenjen pa je retry siguran
  // (stateVersion nepromijenjen; isti clientMoveId → idempotentno). Bez odgovora
  // u roku → ACK_TIMEOUT, pa ekran otključa potez umjesto da čeka zauvijek.
  const emitAction = useCallback(
    (event: string, payload: unknown): Promise<void> => {
      return new Promise((resolve, reject) => {
        const s = getSocket();
        const send = (canRetry: boolean) => {
          // Rok na odgovor: izgubljen ack inače zaključa sto (lib/emitAck.ts).
          void emitWithAck(s, event, payload).then((res) => {
            if (res?.ok) {
              resolve();
              return;
            }
            if (res?.error === "NOT_SUBSCRIBED" && canRetry) {
              void subscribeSocket().then((ok) => {
                if (ok) send(false);
                else reject(new Error("Veza izgubljena — pokušaj ponovo"));
              });
              return;
            }
            reject(new Error(res?.error || "Greška"));
          });
        };
        send(true);
      });
    },
    [subscribeSocket],
  );

  useEffect(() => {
    if (!session) return;

    const s = getSocket();
    setSocketStatus(s.connected ? "connected" : "connecting");

    function subscribe() {
      void subscribeSocket();
    }

    function handleConnect() {
      wentOffline.current = false;
      setSocketStatus("connected");
      subscribe();
    }
    function handleDisconnect() {
      setSocketStatus("disconnected");
    }
    function handleRoomUpdate() {
      setRefreshTrigger((n) => n + 1);
    }
    function handleJoinRequested() {
      setRefreshTrigger((n) => n + 1);
    }
    function handleGameState(
      state: GameStateWithDeadline | PokerGamePayload | RaubGamePayload | BelaGamePayload | RemiGamePayload | TablicGamePayload,
    ) {
      // Singleton socket: stanje druge sobe (stari server još nije napustio
      // prethodnu socket sobu, B10) ne smije se nacrtati pod ovom rutom.
      if (state.roomId !== roomId) return;
      assertNoBotLeak(state.players); // dev straža (DS §7.1, C4)
      // Prvo stanje dok se špil miješa: S2 čim sjedne i zadnji igrač.
      if (hasIntro(roomId) && !introStateArrived.current) {
        markTiming("shuffle:state");
        introStateArrived.current = true;
        clearIntro();
        setIntroPlayers(state.players);
        setIntroHolding(true);
        maybeExitIntro();
      }
      if ("game" in state && state.game === "poker") setPokerState(state);
      else if ("game" in state && state.game === "raub") setRaubState(state);
      else if ("game" in state && state.game === "bela") setBelaState(state);
      else if ("game" in state && state.game === "remi") setRemiState(state);
      else if ("game" in state && state.game === "tablic") setTablicState(state);
      else setGameState(state as GameStateWithDeadline);
      // Kraj viđen za stolom → početna ne nudi „PARTIJA ZAVRŠENA" (V6) za nju.
      if (state.phase === "match_finished") markTableSeen(state);
    }
    // Isti nalog je otvorio ovaj sto na drugom uređaju („Vrati se za sto"):
    // ključ ovdje više ne važi, pa nazad na početnu umjesto mrtvog stola.
    function handleSeatMoved(event: { roomId?: string }) {
      if (event?.roomId !== roomId) return;
      clearSession(roomId);
      router.replace("/");
    }
    function handleReaction(event: ReactionEvent) {
      const id = `${event.timestamp}-${Math.random().toString(36).slice(2)}`;
      const reaction: ActiveReaction = {
        id,
        playerId: event.playerId,
        type: event.type,
      };
      setActiveReactions((prev) => [...prev, reaction]);
      setTimeout(() => {
        setActiveReactions((prev) => prev.filter((r) => r.id !== id));
      }, 3000);
    }
    function handleAutoPlay(event: AutoPlayEvent) {
      setAutoPlayToast(`⏱ ${event.displayName} nije odigrao — auto-play`);
      setTimeout(() => setAutoPlayToast(null), 3500);
    }

    // Uvijek slušaj connect → re-subscribe na SVAKI (re)connect socket.io-a
    // (auto-reconnect transporta). Prije je listener falio ako smo već povezani.
    s.on("connect", handleConnect);
    s.on("disconnect", handleDisconnect);
    s.on("room:update", handleRoomUpdate);
    s.on("room:joinRequested", handleJoinRequested);
    s.on("game:state", handleGameState);
    s.on("game:reaction", handleReaction);
    s.on("game:autoPlay", handleAutoPlay);
    s.on("room:seat_moved", handleSeatMoved);
    if (s.connected) handleConnect(); // već povezan na mount-u

    // Page-lifecycle reconnect (Faza D2): na povratak u foreground / online,
    // debounce ~500ms pa re-subscribe (i reconnect ako je socket mrtav) →
    // server pošalje svjež state. Bitno za mobilni (WhatsApp/Viber background).
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    function resume() {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (!s.connected) s.connect();
        else if (wentOffline.current) {
          // Svjež transport odmah, umjesto da emit ode u mrtav i čeka se ping
          // timeout (~20 s do prvog pravog stanja, PK-B3). `connect` → subscribe.
          s.disconnect();
          s.connect();
        } else subscribe();
      }, 500);
    }
    function onVisible() {
      if (document.visibilityState === "visible") resume();
    }
    function onOffline() {
      wentOffline.current = true;
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    // Dozvola za obavještenja data POSLIJE pretplate (tipično u lobiju) —
    // ponovi subscribe da server veže uređaj za ovo sjedište.
    window.addEventListener(PUSH_REGISTERED_EVENT, subscribe);

    return () => {
      s.off("connect", handleConnect);
      s.off("disconnect", handleDisconnect);
      s.off("room:update", handleRoomUpdate);
      s.off("room:joinRequested", handleJoinRequested);
      s.off("game:state", handleGameState);
      s.off("game:reaction", handleReaction);
      s.off("game:autoPlay", handleAutoPlay);
      s.off("room:seat_moved", handleSeatMoved);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener(PUSH_REGISTERED_EVENT, subscribe);
      if (resumeTimer) clearTimeout(resumeTimer);
    };
  }, [roomId, session, subscribeSocket, router, maybeExitIntro]);

  async function handleApprove(requestId: string) {
    if (!session) return;
    setActionLoading(requestId);
    try {
      await approveJoinRequest(
        roomId,
        requestId,
        session.playerId,
        session.sessionToken,
      );
      setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (err) {
      alert(
        "Greška: " + (err instanceof Error ? err.message : "Nepoznato"),
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleReject(requestId: string) {
    if (!session) return;
    setActionLoading(requestId);
    try {
      await rejectJoinRequest(
        roomId,
        requestId,
        session.playerId,
        session.sessionToken,
      );
      setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (err) {
      alert(
        "Greška: " + (err instanceof Error ? err.message : "Nepoznato"),
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleStartGame() {
    if (!session) return;
    setStarting(true);
    try {
      await startGame(roomId, session.playerId, session.sessionToken);
    } catch (err) {
      alert(
        "Greška: " + (err instanceof Error ? err.message : "Nepoznato"),
      );
    } finally {
      setStarting(false);
    }
  }

  async function handleToggleBotFill() {
    if (!session || !room) return;
    setBotFillLoading(true);
    try {
      await setBotFill(
        roomId,
        session.playerId,
        session.sessionToken,
        !room.botFill,
      );
      // room:update stiže preko socket-a; osvježi i odmah za svaki slučaj
      setRefreshTrigger((n) => n + 1);
    } catch (err) {
      alert("Greška: " + (err instanceof Error ? err.message : "Nepoznato"));
    } finally {
      setBotFillLoading(false);
    }
  }

  async function handlePlayCard(
    cardId: string,
    selectedCaptureCardIds: string[],
  ): Promise<void> {
    if (!gameState) throw new Error("Igra nije aktivna");
    await emitAction("game:playCard", {
      cardId,
      selectedCaptureCardIds,
      clientMoveId: `move-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      clientKnownStateVersion: gameState.stateVersion,
    });
  }

  async function handleNextHand(request?: import("@zandar/shared-types").RaubContinueRequest): Promise<void> {
    await emitAction("game:nextHand", request ?? {});
  }

  async function handleRematch(): Promise<void> {
    await emitAction("game:rematch", {});
  }

  /** Poker potez — namjera; legalnost provjerava server (`poker:action`). */
  async function handlePokerAction(
    action: Pick<PokerActionRequest, "type" | "amount">,
  ): Promise<void> {
    if (!pokerState) throw new Error("Igra nije aktivna");
    await emitAction("poker:action", {
      ...action,
      clientKnownStateVersion: pokerState.stateVersion,
    });
  }

  /** Raub potez — namjera; legalnost provjerava server (`raub:action`). */
  async function handleRaubAction(action: RaubAction): Promise<void> {
    if (!raubState) throw new Error("Igra nije aktivna");
    await emitAction("raub:action", {
      ...action,
      clientKnownStateVersion: raubState.stateVersion,
    });
  }

  /** Bela potez — namjera; legalnost provjerava server (`bela:action`). */
  async function handleBelaAction(action: BelaAction): Promise<void> {
    if (!belaState) throw new Error("Igra nije aktivna");
    await emitAction("bela:action", {
      ...action,
      clientKnownStateVersion: belaState.stateVersion,
    });
  }

  /** Remi potez — namjera; legalnost provjerava server (`remi:action`). */
  async function handleRemiAction(action: RemiAction): Promise<void> {
    if (!remiState) throw new Error("Igra nije aktivna");
    await emitAction("remi:action", { ...action, clientKnownStateVersion: remiState.stateVersion });
  }

  /** Tablić potez — namjera; legalnost provjerava server (`tablic:action`). */
  async function handleTablicAction(action: TablicAction): Promise<void> {
    if (!tablicState) throw new Error("Igra nije aktivna");
    await emitAction("tablic:action", { ...action, clientKnownStateVersion: tablicState.stateVersion });
  }

  /** "Sačekaj još" — resetuje rok pauze na serveru (§32.3). */
  /**
   * Izlazak sa stola (QA B1): serveru javi da igrač odlazi, pa ostali odmah
   * dobiju pauzu i glasanje, umjesto da čekaju puni sat na svaki njegov potez.
   * Ne čeka mrežu duže od 1,5 s — izlaz ne smije zaglaviti bez veze.
   */
  async function handleLeave(): Promise<void> {
    // Napuštena partija (ne igrač koji je u pokeru već ispao) — SPEC_OCJENE §5.
    const bankrupt = pokerState?.seats.some((s) => s.playerId === pokerState.myPlayerId && s.status === "bankrupt");
    if (matchRunning && !bankrupt) noteReviewTrouble("friction");
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 1500);
      getSocket().emit("room:leave", {}, () => {
        clearTimeout(timer);
        resolve();
      });
    });
    // Izlaz poslije završene brze partije je prilika za IN-01, kao „Novi sto"
    // (changelog: 1.6.1). Sto je već napušten, pa reklama nikoga ne zadržava.
    await maybeAdAfterMatch();
    // `replace`: na webu je iznad sobe čuvar za Back (useBrowserBackGuard) —
    // izlaz ga zamijeni, pa Back sa početne ne vodi u isti sto dva puta.
    router.replace("/");
  }

  /**
   * IN-01 poslije završene partije za javnim (brzim) stolom. Revanš i privatni
   * sto namjerno bez reklame. Isti `matchId` se ne prikazuje dva puta
   * (`consumed` u `lib/ads.ts`), pa dva izlaza za isti meč ne daju dvije.
   */
  async function maybeAdAfterMatch(): Promise<void> {
    const finished = gameState ?? pokerState ?? raubState ?? belaState ?? remiState ?? tablicState;
    if (room?.isPublic && finished?.phase === "match_finished") await beforeNextMatch(finished.matchId, () => adsRoom.current === roomId);
  }

  async function handleWaitMore(): Promise<void> {
    await emitAction("game:waitMore", {});
  }

  /** Glas u glasanju o prekidu (§32.4). */
  async function handleAbandonVote(vote: AbandonVote): Promise<void> {
    await emitAction("game:abandonVote", { vote });
  }

  async function handleFindNewTable(): Promise<void> {
    if (findingTable.current) return;
    findingTable.current = true;
    await maybeAdAfterMatch();
    if (adsRoom.current !== roomId) { findingTable.current = false; return; }
    // Napusti ovaj sto i nađi novi (Quick Play sa novim igračima).
    const myName =
      (gameState ?? pokerState ?? raubState ?? belaState ?? remiState ?? tablicState)?.players.find((p) => p.id === session?.playerId)?.displayName ??
      readPlayerName() ??
      "Igrač";
    try {
      // Isti sto kakav je upravo odigran (veličina i cilj), ne podrazumijevani:
      // ko je igrao u dvoje do 11, „novi sto" očekuje opet takav.
      const prefs = readQuickPlayPrefs();
      const seatGame =
        room?.game === "poker" || room?.game === "raub" || room?.game === "bela" || room?.game === "remi" || room?.game === "tablic"
          ? room.game
          : null;
      const res = await quickPlay({
        displayName: myName,
        // Poker i Raub: server sam postavlja 4 mjesta, cilj ne postoji.
        // Tablić: 1 na 1 ili 2 na 2 kao odigrani sto (cilj brze je uvijek 51).
        playerCount: seatGame === "tablic" ? (room?.playerCount === 4 ? 4 : 2) : seatGame ? 4 : (room?.playerCount ?? prefs.playerCount),
        targetScore: seatGame ? 21 : (room?.targetScore ?? prefs.targetScore),
        // I izgled: „novi sto" izgleda kao ovaj koji je upravo odigran.
        ...(room?.tableTheme ? { tableTheme: room.tableTheme } : {}),
        ...(seatGame ? { game: seatGame } : {}),
        // Bela: novi sto do istog cilja kao odigrani (501 ili 1001).
        ...(seatGame === "remi" && room?.remiHouse ? { remiHouse: room.remiHouse } : {}),
        ...(seatGame === "bela" ? { belaTarget: room?.targetScore === 1001 ? 1001 : 501 } : {}),
      });
      saveSession({
        roomId: res.roomId,
        playerId: res.playerId,
        sessionToken: res.playerSessionToken,
      });
      markIntro(res.roomId);
      router.push(roomPath(res.roomId));
      // Uspjeh: brava ostaje zaključana dok se ne promijeni soba (efekat gore).
    } catch (err) {
      findingTable.current = false;
      alert("Greška: " + (err instanceof Error ? err.message : "Nepoznato"));
    }
  }

  async function handleReact(type: string): Promise<void> {
    await emitAction("game:react", { type });
  }

  function copyInviteLink() {
    // `navigator.clipboard` traži siguran kontekst i može biti odbijen. U
    // Capacitoru je origin `https://localhost` (androidScheme), pa radi — ali
    // odbijanje ne smije srušiti handler.
    void navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    recordInviteShared(roomId, "copied");
    flashCopied();
  }

  function flashCopied() {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // P1: sistemski meni za dijeljenje; bez njega link ide u clipboard (P1-3).
  async function shareInviteLink() {
    if (!room) return;
    const host = room.players.find((p) => p.isHost)?.displayName ?? "";
    const missing = Math.max(0, room.playerCount - room.players.length);
    const outcome = await shareInvite({
      title: sr.share.title(room.game ?? "zandar"),
      text: sr.share.msg(room.game ?? "zandar", host, room.playerCount, missing, inviteUrl),
      url: inviteUrl,
    });
    recordInviteShared(roomId, outcome);
    if (outcome === "copied") flashCopied();
  }

  // Ekran koji čeka prvo stanje stola („Miješamo špil" / „Učitavanje stola"):
  // poslije roka javi Sentry/PostHog, a na webu ponudi izlaz (changelog 224).
  const tableWait = tableWaitPhase({
    showIntro: showIntro && (!room || !!session),
    hasSession: !!session,
    hasTableState: !!(gameState || pokerState || raubState || belaState || remiState || tablicState),
    room,
  });
  const tableStuck = useTableLoadStuck({
    roomId,
    game: room?.game ?? "zandar",
    phase: error ? null : tableWait,
    room,
    subscribeError,
  });

  // SPEC_OCJENE §5: prekinuta partija ili duži prekid veze usred partije = dan
  // bez pitanja za ocjenu (samo aplikacija). Skriven ekran nije prekid: Android
  // pozadinskoj aplikaciji sam ugasi vezu.
  const connectionLost = isConnectionLost({ browserOnline, socketStatus });
  const tablePhase = (gameState ?? pokerState ?? raubState ?? belaState ?? remiState ?? tablicState)?.phase ?? null;
  const matchRunning = tablePhase !== null && !isMatchOverPhase(tablePhase);
  useEffect(() => {
    if (tablePhase === "abandoned") noteReviewTrouble("friction");
  }, [tablePhase]);
  useEffect(() => {
    if (!connectionLost || !matchRunning) return;
    const timer = setTimeout(() => {
      if (!document.hidden) noteReviewTrouble("friction");
    }, CONNECTION_FRICTION_MS);
    return () => clearTimeout(timer);
  }, [connectionLost, matchRunning]);

  const retryTableLoad = () => {
    const s = getSocket();
    if (!s.connected) s.connect(); // `connect` handler sam ponovi pretplatu
    else void subscribeSocket();
    setRefreshTrigger((n) => n + 1);
  };
  const tableStuckActions = (floating: boolean) =>
    tableStuck ? (
      <TableLoadStuckActions
        subscribeError={subscribeError}
        onRetry={retryTableLoad}
        onHome={() => router.push("/")}
        floating={floating}
      />
    ) : null;

  if (error) {
    return (
      <main className="min-h-screen bg-green-900 text-white p-8 flex items-center justify-center">
        <div className="bg-red-800 rounded p-6 max-w-md">
          <h1 className="text-xl font-bold mb-2">⚠️ Greška</h1>
          <p>{error}</p>
          <button
            onClick={() => router.push("/")}
            className="mt-4 px-4 py-2 bg-zinc-700 hover:bg-zinc-600 rounded"
            type="button"
          >
            Nazad
          </button>
        </div>
      </main>
    );
  }

  // Po isteku S2 sto treba i sobu (podloga, javni sto). Na sporoj mreži socket
  // zna stići prije REST-a — tad „Počinjemo!" ostaje dok i soba ne stigne.
  if (showIntro && (!room || session)) {
    return (
      <>
        <ShuffleScreen
          kicker={room ? shuffleKicker(room) : null}
          players={introRoster.filter((p) => p.id === session?.playerId || seatedIds.has(p.id))}
          myPlayerId={session?.playerId ?? null}
          playerCount={introCount}
          exiting={introExiting}
        />
        {tableStuckActions(true)}
      </>
    );
  }

  if (!room || !sessionLoaded) {
    return (
      <main className="min-h-screen bg-green-900 text-white flex items-center justify-center">
        <p>Učitavanje...</p>
      </main>
    );
  }

  if (!session) {
    // Ekran nosi svoj `.screen` (felt, safe-area) — omotač bi mu dodao padding.
    return (
      <JoinFlow
        roomId={roomId}
        room={room}
        onApproved={(approved) => {
          setSession(approved);
          setRefreshTrigger((n) => n + 1);
        }}
      />
    );
  }

  if (tablicState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && tablicState.phase === "match_finished" ? tablicState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <TablicScreen
          offline={connectionLost}
          state={tablicState}
          tableTheme={room.tableTheme}
          isQuickPlay={room.isPublic}
          onAction={handleTablicAction}
          onNextHand={handleNextHand}
          onRematch={handleRematch}
          onNewTable={handleFindNewTable}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          onWaitMore={handleWaitMore}
          onAbandonVote={handleAbandonVote}
          activeReactions={activeReactions}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
      </AdsMatchContext.Provider>
    );
  }

  if (remiState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && remiState.phase === "match_finished" ? remiState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <RemiScreen
          offline={connectionLost}
          state={remiState}
          tableTheme={room.tableTheme}
          isQuickPlay={room.isPublic}
          onAction={handleRemiAction}
          onNextHand={handleNextHand}
          onRematch={handleRematch}
          onNewTable={handleFindNewTable}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          onWaitMore={handleWaitMore}
          onAbandonVote={handleAbandonVote}
          activeReactions={activeReactions}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
      </AdsMatchContext.Provider>
    );
  }

  if (belaState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && belaState.phase === "match_finished" ? belaState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <BelaScreen
          offline={connectionLost}
          state={belaState}
          tableTheme={room.tableTheme}
          isQuickPlay={room.isPublic}
          onAction={handleBelaAction}
          onNextHand={handleNextHand}
          onRematch={handleRematch}
          onNewTable={handleFindNewTable}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          onWaitMore={handleWaitMore}
          onAbandonVote={handleAbandonVote}
          activeReactions={activeReactions}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
      </AdsMatchContext.Provider>
    );
  }

  if (raubState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && raubState.phase === "match_finished" ? raubState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <RaubScreen
          offline={connectionLost}
          state={raubState}
          tableTheme={room.tableTheme}
          isQuickPlay={room.isPublic}
          onAction={handleRaubAction}
          onNextHand={handleNextHand}
          onRematch={handleRematch}
          onNewTable={handleFindNewTable}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          onWaitMore={handleWaitMore}
          onAbandonVote={handleAbandonVote}
          activeReactions={activeReactions}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
      </AdsMatchContext.Provider>
    );
  }

  if (pokerState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && pokerState.phase === "match_finished" ? pokerState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <PokerScreen
          offline={connectionLost}
          state={pokerState}
          tableTheme={room.tableTheme}
          isQuickPlay={room.isPublic}
          onAction={handlePokerAction}
          onRematch={handleRematch}
          onNewTable={handleFindNewTable}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          activeReactions={activeReactions}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
      </AdsMatchContext.Provider>
    );
  }

  if (gameState) {
    return (
      <AdsMatchContext.Provider value={room.isPublic && gameState.phase === "match_finished" ? gameState.matchId : null}>
        <ConnectionBanner show={connectionLost} />
        <GameScreen
          offline={connectionLost}
          isQuickPlay={room.isPublic}
          state={gameState}
          onPlayCard={handlePlayCard}
          onNextHand={handleNextHand}
          onRematch={handleRematch}
          onReact={handleReact}
          onLeave={() => void handleLeave()}
          onFindNewTable={handleFindNewTable}
          onWaitMore={handleWaitMore}
          onAbandonVote={handleAbandonVote}
          activeReactions={activeReactions}
          tableTheme={room.tableTheme}
          onPlayerTap={onPlayerTap}
        />
        {playerInfo.layer}
        {autoPlayToast && (
          <div className="fixed top-[calc(var(--safe-top)+var(--stage-header-h)+0.5rem)] left-1/2 -translate-x-1/2 bg-surface-raised border border-warn/40 text-white rounded-token-md px-4 py-2 z-50 max-w-md shadow-lg text-sm">
            {autoPlayToast}
          </div>
        )}
      </AdsMatchContext.Provider>
    );
  }

  // Igra je već pokrenuta na serveru (Quick Play startuje odmah, ili reconnect u
  // partiju u toku) — gameState stiže socket-om za koji trenutak. NE prikazuj
  // lobby (invite link, host kontrole, "Pokreni igru") u tom prozoru: nakon
  // matching ekrana mora doći Sto, ne lobby. Drži tih loading dok state ne stigne.
  // Javni sto nema lobi: poker Quick Play se na serveru puni do 2 s (prozor
  // za prave igrače) i kreće sam — do tad isti tihi ekran.
  if (room.status === "playing" || room.status === "finished" || room.isPublic) {
    return (
      <main className="min-h-screen bg-felt text-white flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <p className="text-muted">{sr.tableLoad.loading}</p>
          {tableStuckActions(false)}
        </div>
      </main>
    );
  }

  const me = room.players.find((p) => p.id === session.playerId);
  const isHost = me?.isHost ?? false;
  const playersNeeded = room.playerCount - room.players.length;
  const canStart = playersNeeded === 0;

  const statusBadge = {
    connected: { text: "🟢 Live", color: "bg-green-700" },
    connecting: { text: "🟡 Povezuje...", color: "bg-yellow-700" },
    disconnected: { text: "🔴 Offline", color: "bg-zinc-700" },
    error: { text: "⚠️ Greška", color: "bg-red-700" },
  }[socketStatus];

  return (
    <div className="relative">
      {/* Stanje veze je stanje SOCKET-a, ne lobija — ekran ga uokviruje,
          komponenta ga ne poznaje. */}
      <div
        className={`absolute top-2 right-2 z-10 rounded-token-md px-2.5 py-1 text-xs ${statusBadge.color}`}
      >
        {statusBadge.text}
      </div>

      <LobbyScreen
        roomId={room.id}
        players={room.players}
        playerCount={room.playerCount}
        targetScore={room.targetScore}
        myPlayerId={session.playerId}
        isHost={isHost}
        inviteUrl={inviteUrl}
        copied={copied}
        onCopyInvite={copyInviteLink}
        onShareInvite={playersNeeded > 0 ? () => void shareInviteLink() : undefined}
        joinRequests={
          isHost
            ? pendingRequests.map((r) => ({ id: r.id, displayName: r.displayName }))
            : []
        }
        onApprove={(id) => void handleApprove(id)}
        onReject={(id) => void handleReject(id)}
        {...(actionLoading ? { pendingRequestId: actionLoading } : {})}
        fillEmptySeats={room.botFill ?? false}
        onToggleFill={() => void handleToggleBotFill()}
        fillPending={botFillLoading}
        canStart={canStart}
        starting={starting}
        onStart={() => void handleStartGame()}
        onBack={() => router.push("/")}
        noticeSlot={
          room.isPublic ? undefined : (
            <PushPrompt context={isHost ? "host" : "waiting"} />
          )
        }
        onPlayerTap={onPlayerTap}
        game={room.game}
        invites={room.invites}
        onInviteFriends={
          // F5/F6: i gost-host i nalog bez prijatelja vide dugme; list im
          // nudi nalog / dodavanje prijatelja ili link (RoomInviteSheet).
          identityUi && isHost && playersNeeded > 0 ? () => setInviteOpen(true) : undefined
        }
      />
      {playerInfo.layer}
      {inviteOpen ? (
        <RoomInviteSheet
          roomId={room.id}
          onShareLink={() => void shareInviteLink()}
          onClose={() => setInviteOpen(false)}
        />
      ) : null}
    </div>
  );
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function readOnline(): boolean {
  return navigator.onLine;
}

const subscribeNothing = () => () => {};

/** Mjerenje trajanja uvoda (CDP / WebView devtools): `performance.getEntriesByType("mark")`. */
function markTiming(name: string): void {
  try {
    performance.mark(name);
  } catch {
    /* stari WebView bez User Timing — mjerenje nije bitno za igru */
  }
}
