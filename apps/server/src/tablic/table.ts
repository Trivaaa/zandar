import {
  TABLIC_BOT_CONFIGS,
  TABLIC_PACE,
  TABLIC_PRIVATE_TARGETS,
  TABLIC_QUICKPLAY_TARGET,
  applyTablicAction,
  createTablicMatch,
  createTablicRules,
  finishTablicMatchEarly,
  getTablicAutoAction,
  getTablicView,
  selectTablicBotAction,
  shuffleWith,
  startTablicHand,
  tablicBotThinkMs,
  tablicPresentationMs,
  type TablicBotConfig,
  type TablicPaceFrame,
} from "@zandar/game-core";
import type {
  AbandonVote,
  GamePhase,
  TablicActionRequest,
  TablicGamePayload,
  TablicGameState,
  TablicPace,
} from "@zandar/shared-types";
import type { LobbyRoom } from "../rooms";
import { toPublicPlayer } from "../publicPlayer";
import {
  afterDisconnect,
  afterGrace,
  afterLeave,
  afterPauseDeadline,
  connectedHumans,
  hasReconnectingHuman,
  resolveVote,
  resolveVoteTimeout,
} from "../pause";
import { cryptoRng } from "../poker/table";
import { AFK_CONFIG, countMove, nextHandAt, stallApplies } from "../afk";

/**
 * Tablić sto na serveru (docs/tablic-spec.md, faza F3).
 *
 * Isti okvir kao Remi: klijent šalje namjeru (`tablic:action`), motor je
 * provjerava, svaki socket i bot dobijaju samo svoj pogled (HARD RULE 2/3).
 * Potez je jedan korak (karta + nošenje). Sat sljedećeg igrača kreće tek kad
 * klijent ispriča prethodni potez (`tablicPresentationMs`); tempo ide klijentu
 * u svakom stanju, pa se mijenja bez novog paketa.
 */

export interface TablicSocketLike {
  data: { playerId?: unknown };
  emit(event: string, payload: unknown): void;
}

export interface TablicTiming {
  turnMs: number;
  /** Trajanja prikaza; bez polja `TABLIC_PACE`. */
  pace?: TablicPace;
  graceMs: number;
  handEndGraceMs: number;
  pauseMs: number;
  voteMs: number;
  waitExtensionMs: number;
  nextHandIdleMs?: number;
  nextHandAutoMs?: number;
  soloPauseMs?: number;
  /** Quick Play: prozor za druge prave igrače. */
  matchWindowMs: number;
}

export interface TablicDeps {
  getRoom(roomId: string): LobbyRoom | undefined;
  socketsIn(roomId: string): Promise<TablicSocketLike[]>;
  persist(room: LobbyRoom): void;
  /** Popuni prazna mjesta botovima (isti generator imena kao Žandar). */
  fillBots(room: LobbyRoom): void;
  emitToRoom?(roomId: string, event: string, payload: unknown): void;
  log: { info(msg: string): void; error(msg: string): void };
  timing: TablicTiming;
  rng?: () => number;
  /** Test: brže odluke bota. */
  botThinkMs?: () => number;
  onMatchStarted?(room: LobbyRoom): void;
  onMatchEnded?(
    room: LobbyRoom,
    reason: "completed" | "abandoned",
    extra?: { stalled?: boolean; awaySince?: number | undefined },
  ): void;
}

/** Odluke 3 i 12: brza igra do 51; privatni sto 101 ili 51 (bez izbora 101). */
export function tablicTargetFor(room: Pick<LobbyRoom, "isPublic" | "rulesConfig">): number {
  if (room.isPublic) return TABLIC_QUICKPLAY_TARGET;
  const t = room.rulesConfig.targetScore;
  return (TABLIC_PRIVATE_TARGETS as readonly number[]).includes(t) ? t : TABLIC_PRIVATE_TARGETS[0];
}

/** Odluka 2: 1 na 1 ili 2 na 2; sve drugo nije Tablić sto. */
export function parseTablicPlayerCount(value: unknown): 2 | 4 | null {
  return value === 2 || value === 4 ? value : null;
}

const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 32;

/** Mrežni ulaz → namjera. Nevalidno = null (nikad izuzetak u handleru). */
export function parseTablicAction(raw: unknown): TablicActionRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.type !== "play" || !isId(r.cardId)) return null;
  if (!Array.isArray(r.captureIds) || r.captureIds.length > 52 || !r.captureIds.every(isId)) return null;
  const out: TablicActionRequest = { type: "play", cardId: r.cardId, captureIds: [...r.captureIds] };
  if (r.clientKnownStateVersion !== undefined) {
    if (typeof r.clientKnownStateVersion !== "number") return null;
    out.clientKnownStateVersion = r.clientKnownStateVersion;
  }
  return out;
}

/** Tablić faza (+ prekid) u jeziku `pause.ts`, da odluke budu iste kao u Žandaru. */
export function tablicPausePhase(s: TablicGameState): GamePhase {
  if (s.interruption?.kind === "paused") return "paused_for_reconnect";
  if (s.interruption?.kind === "vote") return "abandon_vote";
  switch (s.phase) {
    case "playing":
      return "playing";
    case "hand_complete":
      return "hand_finished";
    case "match_finished":
      return "match_finished";
    default:
      return "abandoned";
  }
}

/**
 * Config bota po ulozi (kao Bela, odluka 21): partner čovjeka bez namjernih
 * grešaka, svi ostali kao protivnik.
 */
export function tablicBotConfig(
  room: Pick<LobbyRoom, "players">,
  state: Pick<TablicGameState, "seats">,
  playerId: string,
  configs: typeof TABLIC_BOT_CONFIGS = TABLIC_BOT_CONFIGS,
): TablicBotConfig {
  const humans = new Set(room.players.filter((p) => !p.isBot).map((p) => p.id));
  const side = state.seats.find((s) => s.playerId === playerId)?.sideId;
  const withHuman = state.seats.some((s) => s.sideId === side && s.playerId !== playerId && humans.has(s.playerId));
  return withHuman ? configs.partner : configs.opponent;
}

type Ack = { ok: true } | { ok: false; error: string };

export class TablicTables {
  private readonly rng: () => number;
  private readonly actTimers = new Map<string, NodeJS.Timeout>();
  private readonly stallTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly stalled = new Set<string>();
  private readonly awaySince = new Map<string, number>();
  /** roomId → za koji potez je tajmer naoružan (da broadcast ne resetuje sat). */
  private readonly armedFor = new Map<string, string>();
  private readonly deadlines = new Map<string, number>();
  private readonly turnStarts = new Map<string, number>();
  /** Zadnje stanje koje klijenti imaju prikazano — osnova za trajanje priče. */
  private readonly shown = new Map<string, TablicPaceFrame>();
  private readonly matchTimers = new Map<string, NodeJS.Timeout>();
  private readonly pauseTimers = new Map<string, NodeJS.Timeout>();
  private readonly graceTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly deps: TablicDeps) {
    this.rng = deps.rng ?? cryptoRng;
  }

  private get pace(): TablicPace {
    return this.deps.timing.pace ?? TABLIC_PACE;
  }

  // ── Početak meča ──────────────────────────────────────────────────────────

  /**
   * Nov meč za sve koji sjede u sobi. Privatni sto: parovi po redu ulaska
   * (0+2 protiv 1+3); brza igra: nasumično (odluka 11). Prvi djelilac nasumično.
   */
  start(room: LobbyRoom, matchId: string = room.id): void {
    this.clearMatching(room.id);
    let seated = room.players.filter((p) => p.left !== true).sort((a, b) => a.seatIndex - b.seatIndex);
    const count = parseTablicPlayerCount(seated.length);
    if (!count) {
      this.deps.log.error(`Tablić ${room.id}: ${seated.length} igrača — sto se ne pokreće`);
      return;
    }
    if (room.isPublic && count === 4) seated = shuffleWith(seated, this.rng);
    room.tablic = createTablicMatch({
      roomId: room.id,
      matchId,
      playerIds: seated.map((p) => p.id),
      rules: createTablicRules(count, {
        targetScore: tablicTargetFor(room),
        turnTimeoutSeconds: Math.round(this.deps.timing.turnMs / 1000),
      }),
      rng: this.rng,
    });
    room.status = "playing";
    // Prvo dijeljenje se priča od praznog stola.
    this.shown.set(room.id, { handNo: 0, turnNo: 0, phase: "hand_complete" });
    delete room.matchingUntil;
    this.deps.onMatchStarted?.(room);
    this.deps.log.info(`🂠 Tablić meč ${matchId} počinje (${count} igrača, do ${room.tablic.rules.targetScore})`);
    void this.broadcast(room.id);
  }

  /** Quick Play: sto čeka `matchWindowMs` druge prave igrače, pa ostatak dobijaju botovi. */
  openMatching(room: LobbyRoom): void {
    room.matchingUntil = Date.now() + this.deps.timing.matchWindowMs;
    this.clearMatching(room.id);
    this.matchTimers.set(
      room.id,
      setTimeout(() => this.closeMatching(room.id), this.deps.timing.matchWindowMs),
    );
  }

  closeMatching(roomId: string): void {
    this.matchTimers.delete(roomId);
    const room = this.deps.getRoom(roomId);
    if (!room || room.status !== "waiting" || room.game !== "tablic") return;
    this.deps.fillBots(room);
    this.start(room);
  }

  /** Privatna soba: meč kreće sam čim se popune sva mjesta (kao Remi). */
  startIfFull(room: LobbyRoom): boolean {
    if (room.game !== "tablic" || room.status !== "waiting") return false;
    if (room.players.length < room.rulesConfig.playerCount) return false;
    this.start(room);
    return true;
  }

  private clearMatching(roomId: string): void {
    const t = this.matchTimers.get(roomId);
    if (t) clearTimeout(t);
    this.matchTimers.delete(roomId);
  }

  // ── Slanje stanja ─────────────────────────────────────────────────────────

  payload(room: LobbyRoom, viewerId: string): TablicGamePayload | null {
    const s = room.tablic;
    if (!s) return null;
    const deadline = s.phase === "playing" && !s.interruption ? this.deadlines.get(room.id) : undefined;
    const nextHand = this.autoNextHandAt(room);
    return {
      ...getTablicView(s, viewerId),
      // Parovi su u `sides`; `teamId` iz lobija (Žandar pravila) ovdje ne važi.
      players: room.players.map((p) => {
        const { teamId: _team, ...pub } = toPublicPlayer(p);
        return pub;
      }),
      pace: this.pace,
      interruption: s.interruption ?? null,
      ...(deadline !== undefined ? { turnDeadline: deadline, turnStartsAt: this.turnStarts.get(room.id) ?? 0 } : {}),
      ...(nextHand !== undefined ? { nextHandAt: nextHand } : {}),
    };
  }

  private autoNextHandAt(room: LobbyRoom): number | undefined {
    const s = room.tablic;
    if (!s || s.phase !== "hand_complete" || s.interruption) return undefined;
    return nextHandAt(room, room.players, {
      ...AFK_CONFIG,
      nextHandAutoMs: this.deps.timing.nextHandAutoMs ?? AFK_CONFIG.nextHandAutoMs,
    });
  }

  async broadcast(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return;
    this.route(room);
    for (const socket of await this.deps.socketsIn(roomId)) {
      const viewer = socket.data.playerId;
      if (typeof viewer !== "string") continue;
      socket.emit("game:state", this.payload(room, viewer));
    }
    this.deps.persist(room);
  }

  // ── Tajmeri poteza ────────────────────────────────────────────────────────

  private clearAct(roomId: string): void {
    const t = this.actTimers.get(roomId);
    if (t) clearTimeout(t);
    this.actTimers.delete(roomId);
    this.armedFor.delete(roomId);
  }

  /** Koliko klijent priča prelaz od zadnjeg poslatog stanja; ponovno slanje istog je 0. */
  private presentation(room: LobbyRoom): number {
    const s = room.tablic!;
    const prev = this.shown.get(room.id) ?? null;
    this.shown.set(room.id, { handNo: s.handNo, turnNo: s.turnNo, phase: s.phase });
    return tablicPresentationMs(prev, s, this.pace);
  }

  /** Ko je na potezu i šta server čeka; kraj meča. Pauza gasi sat poteza. */
  private route(room: LobbyRoom): void {
    const s = room.tablic;
    if (!s) return;
    const show = this.presentation(room);

    if (s.phase === "playing" && s.currentPlayerId && !s.interruption) {
      const pid = s.currentPlayerId;
      const key = `${s.handNo}:${s.turnNo}:${pid}`;
      if (this.armedFor.get(room.id) === key) return; // isti potez — sat teče dalje
      this.clearAct(room.id);
      this.armedFor.set(room.id, key);
      const now = Date.now();
      this.turnStarts.set(room.id, now + show);
      this.deadlines.set(room.id, now + show + this.deps.timing.turnMs);
      const player = room.players.find((p) => p.id === pid);
      if (player?.isBot) {
        const cfg = tablicBotConfig(room, s, pid);
        const think = this.deps.botThinkMs?.() ?? tablicBotThinkMs(cfg, this.rng);
        this.actTimers.set(room.id, setTimeout(() => this.botAct(room.id, pid), show + think));
      } else {
        const left = Math.max(0, this.deadlines.get(room.id)! - now);
        this.actTimers.set(room.id, setTimeout(() => this.autoAct(room.id, pid), left));
      }
      return;
    }

    this.turnStarts.delete(room.id);
    this.clearAct(room.id);
    this.deadlines.delete(room.id);
    this.routeStall(room);

    if (s.phase === "match_finished" || s.phase === "abandoned") {
      if (room.status !== "finished") {
        room.status = "finished";
        this.shown.delete(room.id);
        this.clearPause(room.id);
        for (const key of [...this.graceTimers.keys()]) {
          if (key.startsWith(`${room.id}:`)) {
            clearTimeout(this.graceTimers.get(key)!);
            this.graceTimers.delete(key);
          }
        }
      }
      this.deps.onMatchEnded?.(room, s.phase === "match_finished" ? "completed" : "abandoned", {
        stalled: this.stalled.has(room.id),
        awaySince: this.awaySince.get(room.id),
      });
    }
  }

  /** Rok za „Sljedeća ruka" — isto kao Remi (`handEndedAt` preživi restart). */
  private routeStall(room: LobbyRoom): void {
    const s = room.tablic!;
    const waiting = s.phase === "hand_complete" && !s.interruption;
    if (!waiting) {
      this.clearStall(room.id);
      if (s.phase === "playing") delete room.handEndedAt;
      return;
    }
    if (this.stallTimers.has(room.id)) return;
    room.handEndedAt ??= Date.now();
    const handNo = s.handNo;
    const autoAt = this.autoNextHandAt(room);
    if (autoAt !== undefined) {
      this.stallTimers.set(
        room.id,
        setTimeout(() => {
          this.stallTimers.delete(room.id);
          void this.autoNextHand(room.id, handNo);
        }, Math.max(0, autoAt - Date.now())),
      );
      return;
    }
    if (!stallApplies(room.players)) return;
    const idleMs = this.deps.timing.nextHandIdleMs ?? AFK_CONFIG.nextHandIdleMs;
    const delay = Math.max(0, room.handEndedAt + idleMs - Date.now());
    this.stallTimers.set(
      room.id,
      setTimeout(() => {
        this.stallTimers.delete(room.id);
        void this.abandonStalled(room.id, handNo);
      }, delay),
    );
  }

  private clearStall(roomId: string): void {
    const t = this.stallTimers.get(roomId);
    if (t) clearTimeout(t);
    this.stallTimers.delete(roomId);
  }

  private async abandonStalled(roomId: string, handNo: number): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s || s.phase !== "hand_complete" || s.interruption || s.handNo !== handNo) return;
    this.stalled.add(roomId);
    this.deps.log.info(`⏳ Tablić sto ${roomId}: niko nije pokrenuo sljedeću ruku — prekid`);
    await this.abandon(roomId);
    this.stalled.delete(roomId);
  }

  private async autoNextHand(roomId: string, handNo: number): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s || s.phase !== "hand_complete" || s.interruption || s.handNo !== handNo) return;
    this.deps.log.info(`⏭ Tablić sto ${roomId}: sljedeća ruka sama`);
    this.dealNext(room);
    await this.broadcast(roomId);
  }

  private botAct(roomId: string, pid: string): void {
    this.actTimers.delete(roomId);
    this.armedFor.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s || s.phase !== "playing" || s.interruption || s.currentPlayerId !== pid) return;
    try {
      const action = selectTablicBotAction(getTablicView(s, pid), tablicBotConfig(room, s, pid), this.rng);
      room.tablic = applyTablicAction(s, pid, action);
    } catch (err) {
      // Bot nema AFK rok: pad odluke ne smije zaglaviti sto.
      this.deps.log.error(`Tablić bot ${pid} u ${roomId}: ${err} — auto potez`);
      const auto = getTablicAutoAction(s, pid);
      if (!auto) return;
      room.tablic = applyTablicAction(s, pid, auto);
    }
    void this.broadcast(roomId);
  }

  /** Istekao rok: najbolje nošenje, inače karta koja najmanje vrijedi (spec, „Tok meča"). */
  private autoAct(roomId: string, pid: string): void {
    this.actTimers.delete(roomId);
    this.armedFor.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s || s.phase !== "playing" || s.interruption || s.currentPlayerId !== pid) return;
    const auto = getTablicAutoAction(s, pid);
    if (!auto) return;
    try {
      room.tablic = applyTablicAction(s, pid, auto);
    } catch (err) {
      this.deps.log.error(`Tablić auto ${pid} u ${roomId}: ${err}`);
      return;
    }
    const player = room.players.find((p) => p.id === pid);
    if (player && !player.isBot) countMove(room, s.matchId, pid, "auto");
    this.deps.emitToRoom?.(roomId, "game:autoPlay", { playerId: pid, displayName: player?.displayName ?? "" });
    void this.broadcast(roomId);
  }

  // ── Akcije igrača ─────────────────────────────────────────────────────────

  /** `tablic:action`. Vraća grešku kao string kod (isto kao ostale igre). */
  async act(roomId: string, playerId: string, raw: unknown): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return { ok: false, error: "GAME_NOT_STARTED" };
    if (room.tablic.interruption) return { ok: false, error: "GAME_PAUSED" };
    const req = parseTablicAction(raw);
    if (!req) return { ok: false, error: "INVALID_PAYLOAD" };
    try {
      room.tablic = applyTablicAction(room.tablic, playerId, req);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "INVALID_ACTION" };
    }
    // Prije broadcast-a: kraj meča mora vidjeti i ovaj potez (`afk.ts`).
    countMove(room, room.tablic.matchId, playerId, "manual");
    await this.broadcast(roomId);
    return { ok: true };
  }

  /** `game:nextHand` — samo host, poslije pregleda ruke. */
  async nextHand(roomId: string, playerId: string): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s) return { ok: false, error: "GAME_NOT_STARTED" };
    if (playerId !== room.hostPlayerId) return { ok: false, error: "NOT_HOST" };
    if (s.phase !== "hand_complete" || s.interruption) return { ok: false, error: "INVALID_PHASE" };
    this.dealNext(room);
    await this.broadcast(roomId);
    return { ok: true };
  }

  private dealNext(room: LobbyRoom): void {
    const s = room.tablic!;
    this.clearStall(room.id);
    delete room.handEndedAt;
    // Za stolom mora biti bar jedan pravi igrač — meč samo s botovima se ne igra.
    const humanHere = room.players.some((p) => !p.isBot && p.left !== true && p.connectionStatus !== "abandoned");
    try {
      room.tablic = humanHere ? startTablicHand(s, this.rng) : finishTablicMatchEarly(s);
    } catch (err) {
      this.deps.log.error(`Tablić nextHand ${room.id}: ${err}`);
      room.tablic = finishTablicMatchEarly(s);
    }
  }

  /** Revanš: isto društvo (bez onih koji su otišli), ista pravila. */
  rematch(roomId: string, playerId: string): Ack {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return { ok: false, error: "GAME_NOT_STARTED" };
    if (playerId !== room.hostPlayerId) return { ok: false, error: "NOT_HOST" };
    if (room.tablic.phase !== "match_finished") return { ok: false, error: "INVALID_GAME_PHASE" };
    const staying = room.players.filter((p) => p.left !== true && p.connectionStatus !== "abandoned");
    // Tablić je 1 na 1 ili 2 na 2: revanš samo sa punim stolom.
    if (staying.length !== room.tablic.rules.playerCount || staying.every((p) => p.isBot)) {
      return { ok: false, error: "NOT_ENOUGH_PLAYERS" };
    }
    room.players = staying;
    this.start(room, `${room.id}-rematch-${Date.now()}`);
    return { ok: true };
  }

  // ── Izlazak, veza, pauza ─────────────────────────────────────────────────

  /** `room:leave`. U lobiju: kreator zatvara privatni sto. U meču: glasanje za ostale. */
  async leave(roomId: string, playerId: string): Promise<void> {
    this.clearGrace(roomId, playerId);
    const room = this.deps.getRoom(roomId);
    if (!room) return;
    if (room.status === "waiting") {
      if (playerId === room.hostPlayerId && !room.isPublic) await this.close(room);
      return;
    }
    const s = room.tablic;
    const player = room.players.find((p) => p.id === playerId);
    if (!s || !player || player.connectionStatus === "abandoned") return;

    const outcome = afterLeave({
      phase: tablicPausePhase(s),
      players: room.players.map((p) => (p.id === playerId ? { ...p, connectionStatus: "reconnecting" as const } : p)),
    });
    if (outcome === "ignore") return;
    player.connectionStatus = "reconnecting";
    player.left = true;
    this.deps.log.info(`🚪 Tablić: ${playerId} napustio ${roomId} (${outcome})`);

    if (outcome === "abandon") await this.abandon(roomId);
    else if (outcome === "vote") await this.vote(roomId);
    else if (outcome === "next_hand_then_vote") {
      this.dealNext(room);
      await this.vote(roomId);
    } else await this.broadcast(roomId);
  }

  private async close(room: LobbyRoom): Promise<void> {
    room.status = "finished";
    this.clearMatching(room.id);
    for (const socket of await this.deps.socketsIn(room.id)) {
      if (socket.data.playerId !== room.hostPlayerId) {
        socket.emit("room:kicked", { reason: "Kreator je zatvorio sto." });
      }
    }
    this.deps.persist(room);
  }

  private graceKey(roomId: string, playerId: string): string {
    return `${roomId}:${playerId}`;
  }

  private clearGrace(roomId: string, playerId: string): void {
    const key = this.graceKey(roomId, playerId);
    const t = this.graceTimers.get(key);
    if (t) clearTimeout(t);
    this.graceTimers.delete(key);
  }

  private armGrace(roomId: string, playerId: string, ms: number, handEndWaited: boolean): void {
    this.clearGrace(roomId, playerId);
    this.graceTimers.set(
      this.graceKey(roomId, playerId),
      setTimeout(() => {
        this.graceTimers.delete(this.graceKey(roomId, playerId));
        // Neuhvaćeno odbijanje = shutdown(1) = svi stolovi padaju; greška ostaje na ovom stolu.
        this.onGraceExpired(roomId, playerId, handEndWaited).catch((err) =>
          this.deps.log.error(`Tablić: istek čekanja za ${playerId} u ${roomId}: ${err}`),
        );
      }, ms),
    );
  }

  private async onGraceExpired(roomId: string, playerId: string, handEndWaited: boolean): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    const player = room?.players.find((p) => p.id === playerId);
    if (!room || !s || player?.connectionStatus !== "reconnecting") return;
    const outcome = afterGrace({ phase: tablicPausePhase(s), players: room.players }, handEndWaited);
    if (outcome === "abandon") await this.abandon(roomId);
    else if (outcome === "pause_solo") await this.pauseSolo(roomId);
    else if (outcome === "pause") await this.pause(roomId);
    else if (outcome === "wait_hand_end") {
      this.armGrace(roomId, playerId, this.deps.timing.handEndGraceMs, true);
    }
  }

  /** Socket igrača je pao (i nema drugog): partija teče, a rok za povratak kreće. */
  async onDisconnect(roomId: string, playerId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic || room.status !== "playing") return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot || player.connectionStatus === "abandoned") return;
    player.connectionStatus = "reconnecting";
    if (afterDisconnect({ phase: tablicPausePhase(room.tablic), players: room.players }) === "pause_solo") {
      this.clearGrace(roomId, playerId);
      await this.pauseSolo(roomId);
      return;
    }
    await this.broadcast(roomId);
    this.armGrace(roomId, playerId, this.deps.timing.graceMs, false);
  }

  /** `room:subscribe`: vratio se → povezan; ako niko drugi ne fali, sto nastavlja. */
  async onSubscribe(roomId: string, playerId: string, socket: TablicSocketLike): Promise<void> {
    this.clearGrace(roomId, playerId);
    const room = this.deps.getRoom(roomId);
    const s = room?.tablic;
    if (!room || !s) return;
    const player = room.players.find((p) => p.id === playerId);
    if (player && player.connectionStatus === "reconnecting" && player.left !== true) {
      player.connectionStatus = "connected";
      if (s.interruption && !hasReconnectingHuman({ players: room.players })) {
        room.tablic = { ...s, interruption: null };
        this.clearPause(roomId);
        this.deps.log.info(`▶ Tablić ${roomId} nastavlja`);
      }
      await this.broadcast(roomId);
      return;
    }
    this.route(room);
    socket.emit("game:state", this.payload(room, playerId));
  }

  private clearPause(roomId: string): void {
    const t = this.pauseTimers.get(roomId);
    if (t) clearTimeout(t);
    this.pauseTimers.delete(roomId);
  }

  /** Naoruža rok prekida prema apsolutnom `endsAt` (radi i poslije restarta). */
  private armPause(roomId: string): void {
    this.clearPause(roomId);
    const endsAt = this.deps.getRoom(roomId)?.tablic?.interruption?.endsAt;
    if (endsAt === undefined) return;
    this.pauseTimers.set(
      roomId,
      setTimeout(() => {
        this.onPauseDeadline(roomId).catch((err) => this.deps.log.error(`Tablić: rok prekida u ${roomId}: ${err}`));
      }, Math.max(0, endsAt - Date.now())),
    );
  }

  private async onPauseDeadline(roomId: string): Promise<void> {
    this.pauseTimers.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const it = room?.tablic?.interruption;
    if (!room || !it) return;
    if (it.kind === "paused") {
      if (afterPauseDeadline(room) === "abandon") {
        this.awaySince.set(roomId, it.startedAt);
        await this.abandon(roomId);
        this.awaySince.delete(roomId);
      } else await this.vote(roomId);
      return;
    }
    const voterIds = connectedHumans(room.players).map((p) => p.id);
    if (resolveVoteTimeout(it.votes, voterIds) === "extend") await this.pause(roomId, this.deps.timing.waitExtensionMs);
    else await this.abandon(roomId);
  }

  private async pause(roomId: string, durationMs: number = this.deps.timing.pauseMs): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return;
    const now = Date.now();
    room.tablic = { ...room.tablic, interruption: { kind: "paused", startedAt: now, endsAt: now + durationMs } };
    await this.broadcast(roomId); // gasi sat poteza (route)
    this.armPause(roomId);
    this.deps.log.info(`⏸ Tablić ${roomId} pauza ${Math.round(durationMs / 1000)}s`);
  }

  /** Sam sa botovima: sto čeka jedinog čovjeka (samo tada — `soloWithBots`). */
  private pauseSolo(roomId: string): Promise<void> {
    return this.pause(roomId, this.deps.timing.soloPauseMs ?? AFK_CONFIG.soloPauseMs);
  }

  private async vote(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return;
    const now = Date.now();
    room.tablic = {
      ...room.tablic,
      interruption: { kind: "vote", startedAt: now, endsAt: now + this.deps.timing.voteMs, votes: {} },
    };
    await this.broadcast(roomId);
    this.armPause(roomId);
  }

  private async abandon(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return;
    this.clearPause(roomId);
    for (const p of room.players) {
      if (p.connectionStatus === "reconnecting") p.connectionStatus = "abandoned";
    }
    room.tablic = { ...finishTablicMatchEarly(room.tablic), interruption: null };
    this.deps.log.info(`⚠ Tablić meč prekinut u ${roomId}`);
    await this.broadcast(roomId); // route: status finished + match_ended
  }

  /** `game:waitMore` — bilo ko za stolom, samo dok traje pauza: pun rok ispočetka. */
  async waitMore(roomId: string): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    if (!room?.tablic) return { ok: false, error: "GAME_NOT_STARTED" };
    if (room.tablic.interruption?.kind !== "paused") return { ok: false, error: "INVALID_PHASE" };
    await this.pause(roomId);
    return { ok: true };
  }

  /** `game:abandonVote` — jedan „čekaj" pobjeđuje; prekid samo ako svi hoće. */
  async castVote(roomId: string, playerId: string, vote: AbandonVote): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    const it = room?.tablic?.interruption;
    if (!room?.tablic) return { ok: false, error: "GAME_NOT_STARTED" };
    if (it?.kind !== "vote") return { ok: false, error: "INVALID_PHASE" };
    const votes = { ...(it.votes ?? {}), [playerId]: vote };
    room.tablic = { ...room.tablic, interruption: { ...it, votes } };
    const outcome = resolveVote(votes, connectedHumans(room.players).map((p) => p.id));
    if (outcome === "extend") await this.pause(roomId, this.deps.timing.waitExtensionMs);
    else if (outcome === "end") await this.abandon(roomId);
    else await this.broadcast(roomId);
    return { ok: true };
  }

  /**
   * Poslije hidracije (deploy = restart): restart je odspojio sve ljude, pa
   * dobijaju dvostruki rok za povratak; prekid nastavlja po apsolutnom roku.
   */
  rearm(room: LobbyRoom): void {
    if (room.game !== "tablic") return;
    if (room.status === "waiting" && room.isPublic) {
      this.closeMatching(room.id);
      return;
    }
    if (!room.tablic || room.status !== "playing") return;
    const s = room.tablic;
    for (const p of room.players) {
      if (p.isBot || p.left === true || p.connectionStatus === "abandoned") continue;
      p.connectionStatus = "reconnecting";
      this.armGrace(room.id, p.id, this.deps.timing.graceMs * 2, false);
    }
    if (s.interruption) this.armPause(room.id);
    this.route(room);
  }

  /** Test i gašenje: ugasi sve tajmere. */
  dispose(): void {
    for (const m of [this.actTimers, this.matchTimers, this.pauseTimers, this.graceTimers, this.stallTimers]) {
      for (const t of m.values()) clearTimeout(t);
      m.clear();
    }
    this.armedFor.clear();
    this.deadlines.clear();
  }
}
