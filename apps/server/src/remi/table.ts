import {
  DEFAULT_REMI_BOT_CONFIG,
  REMI_PACE,
  applyRemiAction,
  createRemiMatch,
  finishRemiMatchEarly,
  getRemiAutoAction,
  getRemiView,
  remiBotThinkMs,
  remiPresentationMs,
  remiRulesFromHouse,
  selectRemiBotAction,
  startRemiHand,
  type RemiPaceFrame,
} from "@zandar/game-core";
import type {
  AbandonVote,
  GamePhase,
  RemiActionRequest,
  RemiGamePayload,
  RemiGameState,
  RemiOp,
  RemiPace,
} from "@zandar/shared-types";
import { parseRemiHouse } from "@zandar/shared-types";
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
 * Remi sto na serveru (docs/remi-spec.md).
 *
 * Isti okvir kao Raub: klijent šalje namjeru (`remi:action`), motor je provjerava,
 * svaki socket i bot dobijaju samo svoj pogled (HARD RULE 2/3). Novo:
 *  - potez ima dva koraka (vuci, pa složi i baci) sa JEDNIM satom
 *  - sat počinje tek kad klijent ispriča prethodni potez (`remiPresentationMs`);
 *    tempo (`pace`) ide klijentu u svakom stanju, pa se mijenja bez novog paketa
 */

export interface RemiSocketLike {
  data: { playerId?: unknown };
  emit(event: string, payload: unknown): void;
}

export interface RemiTiming {
  /** Rok cijelog poteza (P-23). */
  turnMs: number;
  /** Prvi potez svakog čovjeka u svakoj ruci; botovi koriste postojeći tempo. */
  firstHumanTurnMs?: number;
  /** Trajanja prikaza; bez polja `REMI_PACE`. */
  pace?: RemiPace;
  /** Rok za povratak prije pauze (kao Žandar `GRACE_MS`). */
  graceMs: number;
  /** Rezultat ruke bez ijednog povezanog čovjeka: toliko još čeka. */
  handEndGraceMs: number;
  pauseMs: number;
  voteMs: number;
  /** „Čekaj" u glasanju produžava pauzu za ovoliko. */
  waitExtensionMs: number;
  /**
   * Rok za „Sljedeća ruka" (`AFK_CONFIG.nextHandIdleMs`); poslije toga je meč
   * napušten kao zaglavljen (`stalled`). Opciono — testovi ga skraćuju.
   */
  nextHandIdleMs?: number;
  /**
   * Sto sa bar dva čovjeka: sljedeća ruka kreće sama poslije ovoliko
   * (`AFK_CONFIG.nextHandAutoMs`). Opciono — testovi ga skraćuju.
   */
  nextHandAutoMs?: number;
  /** Sam sa botovima, veza pukla usred ruke (`AFK_CONFIG.soloPauseMs`); opciono. */
  soloPauseMs?: number;
  /** Quick Play: prozor za druge prave igrače (isto kao Poker). */
  matchWindowMs: number;
}

export interface RemiDeps {
  getRoom(roomId: string): LobbyRoom | undefined;
  socketsIn(roomId: string): Promise<RemiSocketLike[]>;
  persist(room: LobbyRoom): void;
  /** Popuni prazna mjesta botovima (isti generator imena kao Žandar). */
  fillBots(room: LobbyRoom): void;
  /** Poruka svima u sobi (npr. `game:autoPlay`). */
  emitToRoom?(roomId: string, event: string, payload: unknown): void;
  log: { info(msg: string): void; error(msg: string): void };
  timing: RemiTiming;
  rng?: () => number;
  /** Test: brže odluke bota. */
  botThinkMs?: () => number;
  onMatchStarted?(room: LobbyRoom): void;
  onMatchEnded?(room: LobbyRoom, reason: "completed" | "abandoned", extra?: { stalled?: boolean; awaySince?: number | undefined }): void;
}

const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 32;
const isIds = (x: unknown, max: number): x is string[] => Array.isArray(x) && x.length <= max && x.every(isId);

function parseOp(raw: unknown): RemiOp | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.type === "meld") return isIds(o.cardIds, 16) ? { type: "meld", cardIds: [...o.cardIds] } : null;
  if (!isId(o.meldId) || !isId(o.cardId)) return null;
  if (o.type === "swap") return { type: "swap", meldId: o.meldId, cardId: o.cardId };
  if (o.type !== "layoff") return null;
  if (o.end !== undefined && o.end !== "low" && o.end !== "high") return null;
  return { type: "layoff", meldId: o.meldId, cardId: o.cardId, ...(o.end ? { end: o.end } : {}) };
}

/** Mrežni ulaz → namjera. Nevalidno = null (nikad izuzetak u handleru). */
export function parseRemiAction(raw: unknown): RemiActionRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  let out: RemiActionRequest;
  if (r.type === "draw") out = { type: "draw" };
  else if (r.type === "commit") {
    if (typeof r.takePile !== "boolean" || !Array.isArray(r.ops) || r.ops.length > 40 || !isIds(r.discard, 2)) return null;
    const ops = r.ops.map(parseOp);
    if (ops.some((o) => o === null)) return null;
    out = { type: "commit", takePile: r.takePile, ops: ops as RemiOp[], discard: [...r.discard] };
  } else return null;
  if (r.clientKnownStateVersion !== undefined) {
    if (typeof r.clientKnownStateVersion !== "number") return null;
    out.clientKnownStateVersion = r.clientKnownStateVersion;
  }
  return out;
}

/** Remi faza (+ prekid) u jeziku `pause.ts`, da odluke budu iste kao u Žandaru. */
export function remiPausePhase(s: RemiGameState): GamePhase {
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

type Ack = { ok: true } | { ok: false; error: string };

export class RemiTables {
  private readonly rng: () => number;
  /** roomId → tajmer poteza (čovjek: rok; bot: odluka). */
  private readonly actTimers = new Map<string, NodeJS.Timeout>();
  /** Rok za „Sljedeća ruka" po sobi (`routeStall`). */
  private readonly stallTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Sobe koje se upravo zatvaraju kao zaglavljene — `stalled` u `match_ended`. */
  private readonly stalled = new Set<string>();
  /** Sobe koje se zatvaraju jer se jedini čovjek nije vratio → kad je otpao. */
  private readonly awaySince = new Map<string, number>();
  /** roomId → za koji potez je tajmer naoružan (da broadcast ne resetuje sat). */
  private readonly armedFor = new Map<string, string>();
  private readonly deadlines = new Map<string, number>();
  /** roomId → potez kojem pripada `deadlines` (vučenje ne počinje sat ispočetka). */
  private readonly clockFor = new Map<string, string>();
  private readonly turnStarts = new Map<string, number>();
  /** Zadnje stanje koje klijenti imaju prikazano — osnova za trajanje priče. */
  private readonly shown = new Map<string, RemiPaceFrame>();
  private readonly matchTimers = new Map<string, NodeJS.Timeout>();
  private readonly pauseTimers = new Map<string, NodeJS.Timeout>();
  /** `${roomId}:${playerId}` → istek roka za povratak. */
  private readonly graceTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly deps: RemiDeps) {
    this.rng = deps.rng ?? cryptoRng;
  }

  private get pace(): RemiPace {
    return this.deps.timing.pace ?? REMI_PACE;
  }

  // ── Početak meča ──────────────────────────────────────────────────────────

  /** Nov meč za sve koji sjede u sobi, redom mjesta; prvi djelilac nasumično. */
  start(room: LobbyRoom, matchId: string = room.id): void {
    this.clearMatching(room.id);
    const seated = room.players
      .filter((p) => p.left !== true)
      .sort((a, b) => a.seatIndex - b.seatIndex);
    room.remi = createRemiMatch({
      roomId: room.id,
      matchId,
      playerIds: seated.map((p) => p.id),
      // Kućna pravila iz sobe (odluka 13); bez njih podrazumijevana. Revanš koristi istu sobu.
      rules: {
        ...remiRulesFromHouse(seated.length as 2 | 3 | 4, parseRemiHouse(room.remiHouse)),
        turnTimeoutSeconds: Math.round(this.deps.timing.turnMs / 1000),
      },
      rng: this.rng,
    });
    room.status = "playing";
    // Prvo dijeljenje se priča od praznog stola.
    this.shown.set(room.id, { dealNo: 0, turnNo: 0, step: null, phase: "hand_complete" });
    delete room.matchingUntil;
    this.deps.onMatchStarted?.(room);
    this.deps.log.info(`🂡 Remi meč ${matchId} počinje (${seated.length} igrača)`);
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
    if (!room || room.status !== "waiting" || room.game !== "remi") return;
    this.deps.fillBots(room);
    this.start(room);
  }

  /** Privatna soba: meč kreće sam čim se popune sva mjesta (kao Poker). */
  startIfFull(room: LobbyRoom): boolean {
    if (room.game !== "remi" || room.status !== "waiting") return false;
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

  payload(room: LobbyRoom, viewerId: string): RemiGamePayload | null {
    const s = room.remi;
    if (!s) return null;
    const deadline = s.phase === "playing" && !s.interruption ? this.deadlines.get(room.id) : undefined;
    const nextHand = this.autoNextHandAt(room);
    return {
      ...getRemiView(s, viewerId),
      // Bez `teamId`: Remi nema timove, a 4P soba ga nasljeđuje iz Žandar pravila.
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

  /** Kad sljedeća ruka kreće sama (bar dva čovjeka), samo dok se čeka na rezultatu ruke. */
  private autoNextHandAt(room: LobbyRoom): number | undefined {
    const s = room.remi;
    if (!s || s.phase !== "hand_complete" || s.interruption) return undefined;
    return nextHandAt(room, room.players, {
      ...AFK_CONFIG,
      nextHandAutoMs: this.deps.timing.nextHandAutoMs ?? AFK_CONFIG.nextHandAutoMs,
    });
  }

  async broadcast(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return;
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
    const s = room.remi!;
    const prev = this.shown.get(room.id) ?? null;
    this.shown.set(room.id, { dealNo: s.dealNo, turnNo: s.turnNo, step: s.step, phase: s.phase });
    return remiPresentationMs(prev, s, this.pace);
  }

  /** Ko je na potezu i šta server čeka; kraj meča. Pauza gasi sat poteza. */
  private route(room: LobbyRoom): void {
    const s = room.remi;
    if (!s) return;
    const show = this.presentation(room);

    if (s.phase === "playing" && s.currentPlayerId && !s.interruption) {
      const pid = s.currentPlayerId;
      const turn = `${s.dealNo}:${s.turnNo}:${pid}`;
      const key = `${turn}:${s.step}`;
      if (this.armedFor.get(room.id) === key) return; // isti korak — sat teče dalje
      this.clearAct(room.id);
      this.armedFor.set(room.id, key);
      const now = Date.now();
      const player = room.players.find((p) => p.id === pid);
      const firstRound = s.turnNo <= s.seats.filter((seat) => !seat.out).length;
      const turnMs = player && !player.isBot && firstRound
        ? (this.deps.timing.firstHumanTurnMs ?? 120_000)
        : this.deps.timing.turnMs;
      // Jedan sat za cijeli potez: kreće poslije priče, i vučenje ga ne vraća na početak.
      if (this.clockFor.get(room.id) !== turn) {
        this.clockFor.set(room.id, turn);
        this.turnStarts.set(room.id, now + show);
        this.deadlines.set(room.id, now + show + turnMs);
      }
      if (player?.isBot) {
        const think = this.deps.botThinkMs?.() ?? remiBotThinkMs(DEFAULT_REMI_BOT_CONFIG, this.rng);
        this.actTimers.set(room.id, setTimeout(() => this.botAct(room.id, pid), show + think));
      } else {
        const left = Math.max(0, this.deadlines.get(room.id)! - now);
        this.actTimers.set(room.id, setTimeout(() => this.autoAct(room.id, pid), left));
      }
      return;
    }

    this.clockFor.delete(room.id);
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

  /**
   * Rok za „Sljedeća ruka" (odluka vlasnika 27.11.2026): ruka je gotova, a niko
   * ne pritisne dugme → poslije `nextHandIdleMs` meč je napušten kao zaglavljen.
   * Početak čekanja je na sobi (`handEndedAt`), pa rok preživi restart.
   */
  private routeStall(room: LobbyRoom): void {
    const s = room.remi!;
    const waiting = s.phase === "hand_complete" && !s.interruption;
    if (!waiting) {
      this.clearStall(room.id);
      if (s.phase === "playing") delete room.handEndedAt;
      return;
    }
    if (this.stallTimers.has(room.id)) return;
    room.handEndedAt ??= Date.now();
    const dealNo = s.dealNo;
    const autoAt = this.autoNextHandAt(room);
    if (autoAt !== undefined) {
      // Bar dva čovjeka: ruka kreće sama, da host koji ode ne zaglavi ostale.
      this.stallTimers.set(
        room.id,
        setTimeout(() => {
          this.stallTimers.delete(room.id);
          void this.autoNextHand(room.id, dealNo);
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
        void this.abandonStalled(room.id, dealNo);
      }, delay),
    );
  }

  private clearStall(roomId: string): void {
    const t = this.stallTimers.get(roomId);
    if (t) clearTimeout(t);
    this.stallTimers.delete(roomId);
  }

  private async abandonStalled(roomId: string, dealNo: number): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s || s.phase !== "hand_complete" || s.interruption || s.dealNo !== dealNo) return;
    this.stalled.add(roomId);
    this.deps.log.info(`⏳ Remi sto ${roomId}: niko nije pokrenuo sljedeću ruku — prekid`);
    await this.abandon(roomId);
    this.stalled.delete(roomId);
  }

  private async autoNextHand(roomId: string, dealNo: number): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s || s.phase !== "hand_complete" || s.interruption || s.dealNo !== dealNo) return;
    this.deps.log.info(`⏭ Remi sto ${roomId}: sljedeća ruka sama`);
    this.dealNext(room);
    await this.broadcast(roomId);
  }

  private botAct(roomId: string, pid: string): void {
    this.actTimers.delete(roomId);
    this.armedFor.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s || s.phase !== "playing" || s.interruption || s.currentPlayerId !== pid) return;
    try {
      const action = selectRemiBotAction(getRemiView(s, pid), DEFAULT_REMI_BOT_CONFIG, this.rng);
      room.remi = applyRemiAction(s, pid, action, this.rng);
    } catch (err) {
      // Bot nema AFK rok: pad odluke ne smije zaglaviti sto.
      this.deps.log.error(`Remi bot ${pid} u ${roomId}: ${err} — auto akcija`);
      const auto = getRemiAutoAction(s, pid);
      if (!auto) return;
      room.remi = applyRemiAction(s, pid, auto, this.rng);
    }
    void this.broadcast(roomId);
  }

  /** Istekao rok: najsigurnija dozvoljena akcija (spec, „Edge caseovi"). */
  private autoAct(roomId: string, pid: string): void {
    this.actTimers.delete(roomId);
    this.armedFor.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s || s.phase !== "playing" || s.interruption || s.currentPlayerId !== pid) return;
    const auto = getRemiAutoAction(s, pid);
    if (!auto) return;
    try {
      room.remi = applyRemiAction(s, pid, auto, this.rng);
    } catch (err) {
      this.deps.log.error(`Remi auto ${pid} u ${roomId}: ${err}`);
      return;
    }
    // Vučenje je samo prvi korak isteklog poteza: bacanje slijedi čim karta sleti.
    if (auto.type === "draw") this.deadlines.set(roomId, Date.now() + this.pace.drawMs + 500);
    const player = room.players.find((p) => p.id === pid);
    if (auto.type === "draw") {
      void this.broadcast(roomId);
      return;
    }
    if (player && !player.isBot) countMove(room, s.matchId, pid, "auto");
    this.deps.emitToRoom?.(roomId, "game:autoPlay", { playerId: pid, displayName: player?.displayName ?? "" });
    void this.broadcast(roomId);
  }

  // ── Akcije igrača ─────────────────────────────────────────────────────────

  /** `remi:action`. Vraća grešku kao string kod (isto kao Žandar i Poker). */
  async act(roomId: string, playerId: string, raw: unknown): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return { ok: false, error: "GAME_NOT_STARTED" };
    if (room.remi.interruption) return { ok: false, error: "GAME_PAUSED" };
    const req = parseRemiAction(raw);
    if (!req) return { ok: false, error: "INVALID_PAYLOAD" };
    try {
      room.remi = applyRemiAction(room.remi, playerId, req, this.rng);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "INVALID_ACTION" };
    }
    // Prije broadcast-a: kraj meča mora vidjeti i ovaj potez (`afk.ts`).
    // Potez je jedan (vučenje + slaganje), pa se broji samo njegov kraj.
    if (req.type === "commit") countMove(room, room.remi.matchId, playerId, "manual");
    await this.broadcast(roomId);
    return { ok: true };
  }

  /** `game:nextHand` — samo host, poslije pregleda ruke (odluka 2). */
  async nextHand(roomId: string, playerId: string): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s) return { ok: false, error: "GAME_NOT_STARTED" };
    if (playerId !== room.hostPlayerId) return { ok: false, error: "NOT_HOST" };
    if (s.phase !== "hand_complete" || s.interruption) return { ok: false, error: "INVALID_PHASE" };
    this.dealNext(room);
    await this.broadcast(roomId);
    return { ok: true };
  }

  private dealNext(room: LobbyRoom): void {
    const s = room.remi!;
    this.clearStall(room.id);
    delete room.handEndedAt;
    // Za stolom mora biti bar jedan pravi igrač — meč samo s botovima se ne igra.
    const humanHere = room.players.some(
      (p) => !p.isBot && p.left !== true && p.connectionStatus !== "abandoned",
    );
    try {
      room.remi = humanHere ? startRemiHand(s, this.rng) : finishRemiMatchEarly(s);
    } catch (err) {
      this.deps.log.error(`Remi nextHand ${room.id}: ${err}`);
      room.remi = finishRemiMatchEarly(s);
    }
  }

  /** Revanš: isto društvo (bez onih koji su otišli), ista pravila. */
  rematch(roomId: string, playerId: string): Ack {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return { ok: false, error: "GAME_NOT_STARTED" };
    if (playerId !== room.hostPlayerId) return { ok: false, error: "NOT_HOST" };
    if (room.remi.phase !== "match_finished") return { ok: false, error: "INVALID_GAME_PHASE" };
    const staying = room.players.filter((p) => p.left !== true && p.connectionStatus !== "abandoned");
    if (staying.length < 2 || staying.every((p) => p.isBot)) {
      return { ok: false, error: "NOT_ENOUGH_PLAYERS" };
    }
    room.players = staying;
    this.start(room, `${room.id}-rematch-${Date.now()}`);
    return { ok: true };
  }

  // ── Izlazak, veza, pauza (PRD v2 §32, odluka 3) ──────────────────────────

  /** `room:leave`. U lobiju: kreator zatvara privatni sto. U meču: glasanje za ostale. */
  async leave(roomId: string, playerId: string): Promise<void> {
    this.clearGrace(roomId, playerId);
    const room = this.deps.getRoom(roomId);
    if (!room) return;
    if (room.status === "waiting") {
      if (playerId === room.hostPlayerId && !room.isPublic) await this.close(room);
      return;
    }
    const s = room.remi;
    const player = room.players.find((p) => p.id === playerId);
    if (!s || !player || player.connectionStatus === "abandoned") return;

    const outcome = afterLeave({
      phase: remiPausePhase(s),
      players: room.players.map((p) =>
        p.id === playerId ? { ...p, connectionStatus: "reconnecting" as const } : p,
      ),
    });
    if (outcome === "ignore") return;
    player.connectionStatus = "reconnecting";
    player.left = true;
    this.deps.log.info(`🚪 Remi: ${playerId} napustio ${roomId} (${outcome})`);

    if (outcome === "abandon") await this.abandon(roomId);
    else if (outcome === "vote") await this.vote(roomId);
    else if (outcome === "next_hand_then_vote") {
      // Sljedeću ruku pokreće samo host; ako je otišao host, sto bi stao na rezultatu.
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
          this.deps.log.error(`Remi: istek čekanja za ${playerId} u ${roomId}: ${err}`),
        );
      }, ms),
    );
  }

  private async onGraceExpired(roomId: string, playerId: string, handEndWaited: boolean): Promise<void> {
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    const player = room?.players.find((p) => p.id === playerId);
    if (!room || !s || player?.connectionStatus !== "reconnecting") return;
    const outcome = afterGrace({ phase: remiPausePhase(s), players: room.players }, handEndWaited);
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
    if (!room?.remi || room.status !== "playing") return;
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot || player.connectionStatus === "abandoned") return;
    player.connectionStatus = "reconnecting";
    if (afterDisconnect({ phase: remiPausePhase(room.remi), players: room.players }) === "pause_solo") {
      this.clearGrace(roomId, playerId);
      await this.pauseSolo(roomId);
      return;
    }
    await this.broadcast(roomId);
    this.armGrace(roomId, playerId, this.deps.timing.graceMs, false);
  }

  /** `room:subscribe`: vratio se → povezan; ako niko drugi ne fali, sto nastavlja. */
  async onSubscribe(roomId: string, playerId: string, socket: RemiSocketLike): Promise<void> {
    this.clearGrace(roomId, playerId);
    const room = this.deps.getRoom(roomId);
    const s = room?.remi;
    if (!room || !s) return;
    const player = room.players.find((p) => p.id === playerId);
    if (player && player.connectionStatus === "reconnecting" && player.left !== true) {
      player.connectionStatus = "connected";
      if (s.interruption && !hasReconnectingHuman({ players: room.players })) {
        room.remi = { ...s, interruption: null };
        this.clearPause(roomId);
        this.deps.log.info(`▶ Remi ${roomId} nastavlja`);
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
    const endsAt = this.deps.getRoom(roomId)?.remi?.interruption?.endsAt;
    if (endsAt === undefined) return;
    this.pauseTimers.set(
      roomId,
      setTimeout(() => {
        this.onPauseDeadline(roomId).catch((err) =>
          this.deps.log.error(`Remi: rok prekida u ${roomId}: ${err}`),
        );
      }, Math.max(0, endsAt - Date.now())),
    );
  }

  private async onPauseDeadline(roomId: string): Promise<void> {
    this.pauseTimers.delete(roomId);
    const room = this.deps.getRoom(roomId);
    const it = room?.remi?.interruption;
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
    if (!room?.remi) return;
    const now = Date.now();
    room.remi = { ...room.remi, interruption: { kind: "paused", startedAt: now, endsAt: now + durationMs } };
    await this.broadcast(roomId); // gasi sat poteza (route)
    this.armPause(roomId);
    this.deps.log.info(`⏸ Remi ${roomId} pauza ${Math.round(durationMs / 1000)}s`);
  }

  /** Sam sa botovima: sto čeka jedinog čovjeka (samo tada — `soloWithBots`). */
  private pauseSolo(roomId: string): Promise<void> {
    return this.pause(roomId, this.deps.timing.soloPauseMs ?? AFK_CONFIG.soloPauseMs);
  }

  private async vote(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return;
    const now = Date.now();
    room.remi = {
      ...room.remi,
      interruption: { kind: "vote", startedAt: now, endsAt: now + this.deps.timing.voteMs, votes: {} },
    };
    await this.broadcast(roomId);
    this.armPause(roomId);
  }

  private async abandon(roomId: string): Promise<void> {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return;
    this.clearPause(roomId);
    for (const p of room.players) {
      if (p.connectionStatus === "reconnecting") p.connectionStatus = "abandoned";
    }
    room.remi = { ...finishRemiMatchEarly(room.remi), interruption: null };
    this.deps.log.info(`⚠ Remi meč prekinut u ${roomId}`);
    await this.broadcast(roomId); // route: status finished + match_ended
  }

  /** `game:waitMore` — bilo ko za stolom, samo dok traje pauza: pun rok ispočetka. */
  async waitMore(roomId: string): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    if (!room?.remi) return { ok: false, error: "GAME_NOT_STARTED" };
    if (room.remi.interruption?.kind !== "paused") return { ok: false, error: "INVALID_PHASE" };
    await this.pause(roomId);
    return { ok: true };
  }

  /** `game:abandonVote` — jedan „čekaj" pobjeđuje; prekid samo ako svi hoće. */
  async castVote(roomId: string, playerId: string, vote: AbandonVote): Promise<Ack> {
    const room = this.deps.getRoom(roomId);
    const it = room?.remi?.interruption;
    if (!room?.remi) return { ok: false, error: "GAME_NOT_STARTED" };
    if (it?.kind !== "vote") return { ok: false, error: "INVALID_PHASE" };
    const votes = { ...(it.votes ?? {}), [playerId]: vote };
    room.remi = { ...room.remi, interruption: { ...it, votes } };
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
    if (room.game !== "remi") return;
    if (room.status === "waiting" && room.isPublic) {
      this.closeMatching(room.id);
      return;
    }
    if (!room.remi || room.status !== "playing") return;
    const s = room.remi;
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
