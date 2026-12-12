import type {
  AnalyticsEvents,
  LeagueBoard,
  LeagueCountingPayload,
  LeagueErrorCode,
  LeagueMe,
  LeagueStandingRow,
  LeagueSummary,
  LeagueUpdatePayload,
  ProfileAvatar,
} from "@zandar/shared-types";
import { normalizeEmail } from "@zandar/shared-types";

import { buildLeagueFinalPush, buildLeagueLaunchPush, type PushMessage } from "../push/messages";
import {
  DEFAULT_LEAGUE_RULES,
  LEAGUE_DURATION_MS,
  LEAGUE_GRACE_MS,
  canEnroll,
  closeOpenAttempts,
  dueForFinalize,
  isLeagueRoom,
  leagueMatchKey,
  leagueOutcome,
  leagueStatus,
  reserveAttempt,
  settleAttempt,
  standings,
  usedAttempts,
  winnersOf,
  type League,
  type LeagueEntry,
  type LeagueRoomLike,
} from "./rules";
import { HISTORY_MAX, type LeagueMeta, type LeagueSignup, type LeagueStore } from "./store";

/**
 * Sedmična Raub liga — jedini vlasnik stanja lige na serveru.
 *
 * Keš: tekuća liga i njeni učesnici žive u memoriji (Railway je jedna
 * instanca), pa javna tabela nikad ne čita Firestore po pregledu (kvota,
 * changelog 7.12). Svaki upis ide prvo u Firestore pa u keš; keš se iz
 * skladišta osvježava najkasnije svakih `REFRESH_MS`.
 *
 * Kvar skladišta nikad ne kažnjava igrača: ako rezervacija na početku ne
 * uspije, partija se jednostavno ne broji (discovery §4.2).
 */

export const REFRESH_MS = 5 * 60 * 1000;
/** Rezultat se šalje samo dok je svjež — poslije restarta dan kasnije nema smisla. */
const FINAL_PUSH_WINDOW_MS = 24 * 60 * 60 * 1000;

type Track = <E extends "league_joined" | "league_next_signup" | "league_attempt_settled">(
  distinctId: string | undefined,
  event: E,
  props: AnalyticsEvents[E],
) => void;

export type LeagueDeps = {
  store: LeagueStore;
  now?: () => number;
  graceMs?: number;
  notify?: (uid: string, msg: PushMessage, dedupeKey: string) => void;
  track?: Track;
  log?: { info: (msg: string) => void; warn: (msg: string) => void };
};

/** Ko se upisuje: iz provjerenog tokena + profila. */
export type LeagueUser = {
  uid: string;
  anonymous: boolean;
  email?: string;
  nickname?: string;
  avatar?: ProfileAvatar;
};

export type JoinOptions = { emailConsent?: boolean; guestId?: string; platform?: "web" | "android" };

/** Igrač za stolom, onoliko koliko liga treba. */
export type LeaguePlayer = { id: string; uid?: string; isBot?: boolean; left?: boolean; guestId?: string; platform?: string };

export type LeagueSettled = { uid: string; playerId: string; payload: LeagueUpdatePayload };
export type LeagueCounting = { uid: string; playerId: string; payload: LeagueCountingPayload };

type Result<T> = { ok: true; value: T } | { ok: false; code: LeagueErrorCode };

export class LeagueService {
  private readonly now: () => number;
  private readonly graceMs: number;
  private meta: LeagueMeta | null = null;
  private current: League | null = null;
  private entries = new Map<string, LeagueEntry>();
  private loadedAt = -Infinity;
  private loading: Promise<void> | null = null;

  constructor(private readonly deps: LeagueDeps) {
    this.now = deps.now ?? Date.now;
    this.graceMs = deps.graceMs ?? LEAGUE_GRACE_MS;
  }

  get durable(): boolean {
    return this.deps.store.durable;
  }

  // ── Keš ─────────────────────────────────────────────────────────────────

  private async load(force = false): Promise<void> {
    if (!force && this.meta && this.now() - this.loadedAt < REFRESH_MS) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const meta = await this.deps.store.meta();
      const league = meta.currentId ? await this.deps.store.league(meta.currentId) : null;
      const list = league ? await this.deps.store.entries(league.id) : [];
      this.meta = meta;
      this.current = league;
      this.entries = new Map(list.map((e) => [e.uid, e]));
      this.loadedAt = this.now();
    })().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  /** Nakon promjene u skladištu koju je napravio neko drugi (admin, test). */
  invalidate(): void {
    this.loadedAt = -Infinity;
  }

  private rows(): (LeagueStandingRow & { uid: string })[] {
    return standings([...this.entries.values()]);
  }

  private summary(l: League): LeagueSummary {
    return {
      id: l.id,
      number: l.number,
      name: l.name,
      startsAt: l.startsAt,
      endsAt: l.endsAt,
      ...(l.finalizedAt !== undefined ? { finalizedAt: l.finalizedAt } : {}),
      winners: l.final?.winners ?? [],
    };
  }

  private publicRows(rows: readonly (LeagueStandingRow & { uid: string })[], viewer?: string): LeagueStandingRow[] {
    return rows.map(({ uid, ...r }) => (viewer && uid === viewer ? { ...r, me: true as const } : r));
  }

  // ── Javno ───────────────────────────────────────────────────────────────

  /** Tekuća (ili zadnja) liga sa tabelom. Bez e-mailova, uid-ova i pokušaja (AC-17). */
  async board(viewerUid?: string): Promise<LeagueBoard> {
    await this.load();
    const now = this.now();
    const l = this.current;
    const rows = l?.final ? l.final.standings : this.rows();
    return {
      status: leagueStatus(l, now),
      league: l ? { ...this.summary(l), rules: l.rules } : null,
      standings: this.publicRows(rows, viewerUid),
      history: (this.meta?.history ?? []).filter((h) => h.id !== l?.id || l?.finalizedAt === undefined),
      serverNow: now,
    };
  }

  /** Konačna tabela određene lige — odredište push-a o rezultatima (AC-48, AC-49). */
  async boardFor(id: string, viewerUid?: string): Promise<LeagueBoard | null> {
    await this.load();
    if (this.current?.id === id) return this.board(viewerUid);
    const l = await this.deps.store.league(id);
    if (!l) return null;
    return {
      status: leagueStatus(l, this.now()),
      league: { ...this.summary(l), rules: l.rules },
      standings: this.publicRows(l.final?.standings ?? [], viewerUid),
      history: this.meta?.history ?? [],
      serverNow: this.now(),
    };
  }

  async me(user: { uid: string; anonymous: boolean }): Promise<LeagueMe> {
    await this.load();
    const e = this.entries.get(user.uid);
    const l = this.current;
    let entry: LeagueMe["entry"] = null;
    if (e && l) {
      const rows = l.final ? l.final.standings : this.rows();
      const row = rows.find((r) => r.uid === user.uid);
      const used = usedAttempts(e);
      entry = {
        leagueId: l.id,
        used,
        remaining: Math.max(0, l.rules.cap - used),
        points: e.attempts.reduce((s, a) => s + a.points, 0),
        rank: row?.rank ?? null,
        completed: e.attempts.filter((a) => a.state === "win" || a.state === "loss").length,
        abandoned: e.attempts.filter((a) => a.state === "abandon").length,
        inProgress: e.attempts.filter((a) => a.state === "open").length,
        voided: e.attempts.filter((a) => a.state === "void").length,
      };
    }
    const signup = await this.deps.store.signup(user.uid).catch(() => null);
    return { entry, signup: signup?.status === "pending" ? "pending" : "none", needsAccount: user.anonymous };
  }

  // ── Upis i prijava ──────────────────────────────────────────────────────

  /** Upis u ligu koja traje ili je zakazana (AC-05, AC-45). Idempotentno. */
  async join(user: LeagueUser, opts: JoinOptions = {}): Promise<Result<LeagueMe>> {
    if (user.anonymous) return { ok: false, code: "needs_account" };
    if (!user.nickname) return { ok: false, code: "needs_nickname" };
    await this.load();
    const l = this.current;
    const now = this.now();
    if (!l) return { ok: false, code: "no_league" };
    if (!canEnroll(l, now)) return { ok: false, code: "league_closed" };
    const source = now < l.startsAt ? "scheduled" : "active";
    const { entry, created } = await this.deps.store.changeEntry(l.id, user.uid, (e) => {
      if (e) return { result: { entry: e, created: false } };
      const fresh = this.newEntry(l, user, source, now, opts.emailConsent);
      return { value: fresh, result: { entry: fresh, created: true } };
    });
    this.entries.set(user.uid, entry);
    if (created) {
      this.deps.track?.(opts.guestId, "league_joined", { league_id: l.id, source, ...(opts.platform ? { platform: opts.platform } : {}) });
      this.deps.log?.info(`🏆 Liga ${l.id}: novi učesnik (${source})`);
    }
    return { ok: true, value: await this.me(user) };
  }

  private newEntry(l: League, user: LeagueUser, source: LeagueEntry["source"], now: number, emailConsent?: boolean): LeagueEntry {
    return {
      leagueId: l.id,
      uid: user.uid,
      nickname: user.nickname ?? "Igrač",
      ...(user.avatar ? { avatar: user.avatar } : {}),
      enrolledAt: now,
      source,
      ...(user.email ? { email: user.email } : {}),
      emailConsent: emailConsent === true,
      attempts: [],
    };
  }

  /**
   * Prijava za sljedeću ligu (AC-23, AC-46). Dok liga traje, prijava = upis u
   * nju (PRD §6.5: ne tjerati na čekanje). Ponovljena prijava ne pravi duplikat.
   */
  async signup(user: LeagueUser, opts: JoinOptions = {}): Promise<Result<LeagueMe>> {
    if (user.anonymous) return { ok: false, code: "needs_account" };
    if (!user.nickname) return { ok: false, code: "needs_nickname" };
    await this.load();
    if (canEnroll(this.current, this.now())) return this.join(user, opts);
    const now = this.now();
    const created = await this.deps.store.changeSignup(user.uid, (s) => {
      if (s?.status === "pending") {
        // Saglasnost za mejl se može dati i kasnije; nikad se tiho ne povlači.
        if (opts.emailConsent && !s.emailConsent) return { value: { ...s, emailConsent: true }, result: false };
        return { result: false };
      }
      const value: LeagueSignup = {
        uid: user.uid,
        nickname: user.nickname!,
        ...(user.email ? { email: user.email } : {}),
        emailConsent: opts.emailConsent === true,
        createdAt: now,
        status: "pending",
      };
      return { value, result: true };
    });
    if (created) {
      this.deps.track?.(opts.guestId, "league_next_signup", {
        ...(this.current ? { previous_league_id: this.current.id } : {}),
        email_consent: opts.emailConsent === true,
        ...(opts.platform ? { platform: opts.platform } : {}),
      });
    }
    return { ok: true, value: await this.me(user) };
  }

  /** „Odjavi me" (D17). */
  async cancelSignup(uid: string): Promise<void> {
    const s = await this.deps.store.signup(uid);
    if (s?.status === "pending") await this.deps.store.removeSignup(uid);
  }

  // ── Partije ─────────────────────────────────────────────────────────────

  /**
   * Početak partije: svakom upisanom čovjeku za stolom rezerviše priliku
   * (AC-12). Zove se iz `emitMatchStarted`; nikad ne baca. Vraća kome se
   * partija broji (`league:counting`).
   */
  async onMatchStarted(room: LeagueRoomLike, players: readonly LeaguePlayer[]): Promise<LeagueCounting[]> {
    const out: LeagueCounting[] = [];
    try {
      if (!isLeagueRoom(room)) return out;
      const key = leagueMatchKey(room);
      if (!key) return out;
      await this.load();
      const l = this.current;
      if (!l || !isLeagueRoom(room, l.rules)) return out;
      const startedAt = room.raubTelemetry!.startedAt!;
      if (startedAt < l.startsAt || startedAt >= l.endsAt) return out;
      const uids = new Set<string>();
      for (const p of players) {
        if (p.isBot || p.left || !p.uid || uids.has(p.uid)) continue;
        uids.add(p.uid);
        if (!this.entries.has(p.uid)) continue;
        const entry = await this.updateEntry(l, p.uid, (e) => reserveAttempt(l, e, key, startedAt));
        if (entry?.attempts.some((a) => a.key === key && a.state === "open")) {
          out.push({ uid: p.uid, playerId: p.id, payload: { leagueId: l.id, used: usedAttempts(entry), cap: l.rules.cap } });
        }
      }
    } catch (err) {
      this.deps.log?.warn(`[league] rezervacija nije upisana: ${String(err).slice(0, 200)}`);
    }
    return out;
  }

  /**
   * Kraj partije: obračun otvorenih prilika (AC-07). `outcomes` je izlaz
   * `matchOutcomes` — igrač bez ishoda je ostao za prekinutim stolom → poništeno
   * (D4). Vraća šta treba javiti igračima za stolom (`league:update`).
   */
  async onMatchEnded(
    room: LeagueRoomLike,
    players: readonly LeaguePlayer[],
    outcomes: readonly { uid: string; result: { outcome: "win" | "loss" | "abandon" } }[],
    opts: { stalled?: boolean } = {},
  ): Promise<LeagueSettled[]> {
    const out: LeagueSettled[] = [];
    try {
      const key = leagueMatchKey(room);
      if (!key) return out;
      await this.load();
      const l = this.current;
      if (!l || l.finalizedAt !== undefined) return out;
      const byUid = new Map(outcomes.map((o) => [o.uid, o.result.outcome]));
      const now = this.now();
      const seen = new Set<string>();
      for (const p of players) {
        if (p.isBot || !p.uid || seen.has(p.uid)) continue;
        seen.add(p.uid);
        const cached = this.entries.get(p.uid);
        if (!cached?.attempts.some((a) => a.key === key && a.state === "open")) continue;
        const outcome = leagueOutcome(byUid.get(p.uid), opts.stalled === true);
        let delta = 0;
        const entry = await this.updateEntry(l, p.uid, (e) => {
          const a = settleAttempt(e, key, outcome, l.rules, now);
          delta = a?.points ?? 0;
          return a !== null;
        });
        if (!entry) continue;
        const used = usedAttempts(entry);
        const rank = this.rows().find((r) => r.uid === p.uid)?.rank ?? null;
        const points = entry.attempts.reduce((s, a) => s + a.points, 0);
        out.push({
          uid: p.uid,
          playerId: p.id,
          payload: { leagueId: l.id, outcome, delta, used, cap: l.rules.cap, points, rank },
        });
        this.deps.track?.(p.guestId, "league_attempt_settled", {
          league_id: l.id,
          outcome,
          points: delta,
          used,
          cap_reached: used >= l.rules.cap,
          ...(p.platform === "web" || p.platform === "android" ? { platform: p.platform } : {}),
        });
      }
    } catch (err) {
      this.deps.log?.warn(`[league] obračun nije upisan: ${String(err).slice(0, 200)}`);
    }
    return out;
  }

  /** Izmjena učesnika: Firestore pa keš. `change` vraća da li je nešto promijenio. */
  private async updateEntry(l: League, uid: string, change: (e: LeagueEntry) => boolean): Promise<LeagueEntry | null> {
    const updated = await this.deps.store.changeEntry(l.id, uid, (e) => {
      if (!e) return { result: null };
      return change(e) ? { value: e, result: e } : { result: e };
    });
    if (updated) this.entries.set(uid, updated);
    return updated;
  }

  // ── Zatvaranje ──────────────────────────────────────────────────────────

  /**
   * Zove se svake minute. Kad prođe rok + grace, zatvara ligu i objavljuje
   * konačnu tabelu (AC-27), pa šalje push sa rezultatom svakom učesniku
   * (AC-48). Ponovljen poziv (restart, dva tajmera) ništa ne duplira.
   */
  async tick(): Promise<void> {
    try {
      await this.load();
      const l = this.current;
      if (!l) return;
      if (dueForFinalize(l, this.now(), this.graceMs)) await this.finalize(l);
      const done = this.current;
      if (done?.finalizedAt !== undefined && this.now() - done.finalizedAt < FINAL_PUSH_WINDOW_MS) {
        await this.sendFinalPushes(done);
      }
    } catch (err) {
      this.deps.log?.warn(`[league] zatvaranje nije uspjelo, ponovo za minut: ${String(err).slice(0, 200)}`);
    }
  }

  private async finalize(l: League): Promise<void> {
    const now = this.now();
    // Svježe iz skladišta, ne iz keša: zatvaranje mora vidjeti sve.
    const fresh = await this.deps.store.entries(l.id);
    for (const e of fresh) {
      if (!e.attempts.some((a) => a.state === "open")) continue;
      const updated = await this.deps.store.changeEntry(l.id, e.uid, (x) => {
        if (!x) return { result: null };
        return closeOpenAttempts(x, l.rules, now) > 0 ? { value: x, result: x } : { result: x };
      });
      if (updated) Object.assign(e, updated);
    }
    const rows = standings(fresh);
    const winners = winnersOf(rows);
    const final = await this.deps.store.changeLeague(l.id, (x) => {
      if (!x) return { result: null };
      if (x.finalizedAt !== undefined) return { result: x };
      const value: League = { ...x, finalizedAt: now, final: { standings: rows, winners } };
      return { value, result: value };
    });
    if (!final) return;
    const summary = this.summary(final);
    await this.deps.store.changeMeta((m) => {
      if (m.history.some((h) => h.id === final.id)) return { result: undefined };
      return { value: { ...m, history: [summary, ...m.history].slice(0, HISTORY_MAX) }, result: undefined };
    });
    this.deps.log?.info(`🏁 Liga ${final.id} zatvorena: ${rows.length} u tabeli, pobjednik ${winners.map((w) => w.nickname).join(" i ") || "—"}`);
    await this.load(true);
  }

  private async sendFinalPushes(l: League): Promise<void> {
    const notify = this.deps.notify;
    if (!notify) return;
    const rows = l.final?.standings ?? [];
    for (const e of this.entries.values()) {
      if (e.finalPushAt !== undefined) continue;
      const row = rows.find((r) => r.uid === e.uid);
      const marked = await this.deps.store.changeEntry(l.id, e.uid, (x) => {
        if (!x || x.finalPushAt !== undefined) return { result: false };
        return { value: { ...x, finalPushAt: this.now() }, result: true };
      });
      e.finalPushAt = this.now();
      if (!marked) continue;
      notify(e.uid, buildLeagueFinalPush({ leagueId: l.id, name: l.name, rank: row?.rank ?? null, points: row?.points ?? 0 }), `league_final:${l.id}`);
    }
  }

  // ── Operater ────────────────────────────────────────────────────────────

  /**
   * Ručno pokretanje (AC-24): nova liga sa svježim bodovima, pa se prijave
   * unaprijed pretvaraju u upis TAČNO jednom (AC-53) i šalje se push (AC-54).
   * Ne postoji ništa što ligu pokreće samo.
   */
  async launch(input: { startsAt?: number; durationMs?: number; name?: string } = {}): Promise<Result<LeagueSummary>> {
    await this.load(true);
    if (this.current && this.current.finalizedAt === undefined) return { ok: false, code: "already_running" };
    const now = this.now();
    const number = (this.meta?.lastNumber ?? 0) + 1;
    const startsAt = input.startsAt ?? now;
    const league: League = {
      id: `r${number}`,
      number,
      name: input.name?.trim() || `Sedmična Raub liga #${number}`,
      rules: structuredClone(DEFAULT_LEAGUE_RULES),
      startsAt,
      endsAt: startsAt + (input.durationMs ?? LEAGUE_DURATION_MS),
      createdAt: now,
    };
    const created = await this.deps.store.changeLeague(league.id, (x) => (x ? { result: false } : { value: league, result: true }));
    if (!created) return { ok: false, code: "already_running" };
    const claimed = await this.deps.store.changeMeta((m) => {
      if (m.lastNumber >= number) return { result: false };
      return { value: { ...m, currentId: league.id, lastNumber: number }, result: true };
    });
    if (!claimed) return { ok: false, code: "already_running" };
    this.deps.log?.info(`🏆 Liga ${league.id} pokrenuta: ${new Date(league.startsAt).toISOString()} – ${new Date(league.endsAt).toISOString()}`);
    await this.load(true);
    await this.activateSignups();
    return { ok: true, value: this.summary(league) };
  }

  /**
   * Prijave unaprijed → učesnici tekuće lige. Sigurno za ponavljanje: upis se
   * pravi samo ako ne postoji, a prijava se označi tek poslije upisa.
   */
  async activateSignups(): Promise<number> {
    await this.load();
    const l = this.current;
    if (!l || !canEnroll(l, this.now())) return 0;
    let n = 0;
    for (const s of await this.deps.store.pendingSignups()) {
      const now = this.now();
      const entry = await this.deps.store.changeEntry(l.id, s.uid, (e) => {
        if (e) return { result: e };
        const fresh = this.newEntry(l, { uid: s.uid, anonymous: false, nickname: s.nickname, ...(s.email ? { email: s.email } : {}) }, "advance", now, s.emailConsent);
        return { value: fresh, result: fresh };
      });
      this.entries.set(s.uid, entry);
      const converted = await this.deps.store.changeSignup(s.uid, (x) => {
        if (!x || x.status !== "pending") return { result: false };
        return { value: { ...x, status: "converted", leagueId: l.id, convertedAt: now }, result: true };
      });
      if (!converted) continue;
      n++;
      this.deps.notify?.(s.uid, buildLeagueLaunchPush({ leagueId: l.id, name: l.name }), `league_launch:${l.id}`);
    }
    if (n > 0) this.deps.log?.info(`🏆 Liga ${l.id}: ${n} prijava unaprijed aktivirano`);
    return n;
  }

  /** Samo za provjeru na stagingu: rok odmah (finalizacija i dalje čeka grace). */
  async endNow(): Promise<Result<LeagueSummary>> {
    await this.load(true);
    const l = this.current;
    if (!l || l.finalizedAt !== undefined) return { ok: false, code: "no_league" };
    const now = this.now();
    const updated = await this.deps.store.changeLeague(l.id, (x) => {
      if (!x || x.finalizedAt !== undefined) return { result: null };
      const value = { ...x, endsAt: Math.min(x.endsAt, now), startsAt: Math.min(x.startsAt, now) };
      return { value, result: value };
    });
    await this.load(true);
    return updated ? { ok: true, value: this.summary(updated) } : { ok: false, code: "no_league" };
  }

  /** Pregled za `/admin/liga`: sve što operater treba, uključujući kontakte (AC-52). */
  async adminView(): Promise<{
    status: LeagueBoard["status"];
    league: League | null;
    participants: (LeagueStandingRow & { uid: string; email?: string; emailConsent: boolean; source: string; enrolledAt: number; ranked: boolean })[];
    signups: LeagueSignup[];
    history: LeagueSummary[];
    durable: boolean;
    graceMs: number;
  }> {
    await this.load(true);
    const l = this.current;
    const rows = l?.final ? l.final.standings : this.rows();
    const participants = [...this.entries.values()].map((e) => {
      const row = rows.find((r) => r.uid === e.uid);
      return {
        uid: e.uid,
        nickname: e.nickname,
        ...(e.avatar ? { avatar: e.avatar } : {}),
        rank: row?.rank ?? 0,
        used: usedAttempts(e),
        points: e.attempts.reduce((s, a) => s + a.points, 0),
        ...(e.email ? { email: e.email } : {}),
        emailConsent: e.emailConsent === true,
        source: e.source,
        enrolledAt: e.enrolledAt,
        ranked: row !== undefined,
      };
    });
    participants.sort((a, b) => (a.ranked === b.ranked ? b.points - a.points : a.ranked ? -1 : 1));
    return {
      status: leagueStatus(l, this.now()),
      league: l,
      participants,
      signups: await this.deps.store.pendingSignups(),
      history: this.meta?.history ?? [],
      durable: this.durable,
      graceMs: this.graceMs,
    };
  }

  // ── Brisanje naloga (D17) ───────────────────────────────────────────────

  /**
   * Upisi i prijava se brišu; u konačnim tabelama nadimak postaje „Izbrisan
   * nalog" (mjesto ostaje, da tabela ne promijeni poredak).
   */
  /**
   * Mejling lista za operatera (`/admin/liga`): adrese učesnika jedne lige
   * (`r1`, `r2`…) ili prijava za sljedeću (`next`). Jedinstvene, sortirane;
   * bez adrese se preskače. Izbrisan nalog nema upis, pa nije na listi.
   */
  async mailingList(target: string): Promise<{ email: string; nickname: string }[]> {
    const people: { email?: string; nickname: string }[] =
      target === "next" ? await this.deps.store.pendingSignups() : await this.deps.store.entries(target);
    const byEmail = new Map<string, string>();
    for (const p of people) {
      const email = normalizeEmail(p.email);
      if (email && !byEmail.has(email)) byEmail.set(email, p.nickname);
    }
    return [...byEmail].map(([email, nickname]) => ({ email, nickname })).sort((a, b) => a.email.localeCompare(b.email));
  }

  async deleteUser(uid: string): Promise<void> {
    await this.deps.store.removeSignup(uid).catch(() => undefined);
    for (const e of await this.deps.store.entriesOf(uid)) {
      await this.deps.store.removeEntry(e.leagueId, uid);
      const l = await this.deps.store.league(e.leagueId);
      if (!l?.final?.standings.some((r) => r.uid === uid)) continue;
      await this.deps.store.changeLeague(l.id, (x) => {
        if (!x?.final) return { result: undefined };
        const scrub = <T extends { uid?: string; nickname: string; avatar?: ProfileAvatar; profileId?: string }>(r: T): T =>
          r.uid === uid ? { ...r, nickname: "Izbrisan nalog", avatar: undefined, profileId: undefined } : r;
        return { value: { ...x, final: { ...x.final, standings: x.final.standings.map(scrub) } }, result: undefined };
      });
    }
    this.entries.delete(uid);
    this.invalidate();
  }
}
