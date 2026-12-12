"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import type {
  LeagueBoard,
  LeagueCountingPayload,
  LeagueErrorCode,
  LeagueMe,
  LeagueUpdatePayload,
} from "@zandar/shared-types";

import { authHeaders } from "@/lib/auth";
import { getGuestId } from "@/lib/guestId";
import { analyticsPlatform, resolveApiBase } from "@/lib/platform";
import { authed } from "@/lib/profile";
import { getSocket } from "@/lib/socket";

/**
 * Sedmična Raub liga na klijentu: rute `/api/league/*` i socket događaji
 * `league:counting` / `league:update`. Server je jedini sudija — ovdje se
 * ništa ne računa, samo prikazuje (HARD RULE 1).
 */

const API_BASE = resolveApiBase();

/** Tabla (javna) + moj status (sa tokenom). `me` je `null` za igrača bez Firebase prijave. */
export type LeagueState = { board: LeagueBoard; me: LeagueMe | null };

export class LeagueError extends Error {
  constructor(readonly code: LeagueErrorCode | "network") {
    super(code);
  }
}

async function readError(res: Response): Promise<LeagueError> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  const known: LeagueErrorCode[] = ["needs_account", "no_league", "league_closed", "needs_nickname", "already_running", "unavailable"];
  return new LeagueError(known.includes(body.error as LeagueErrorCode) ? (body.error as LeagueErrorCode) : "network");
}

/** Tabla; token se šalje kad ga ima, da server označi „ti". */
export async function fetchLeagueBoard(id?: string): Promise<LeagueBoard> {
  const headers = await authHeaders().catch(() => ({}));
  const path = id ? `/api/league/${encodeURIComponent(id)}` : "/api/league/current";
  const res = await fetch(`${API_BASE}${path}`, { headers, cache: "no-store" });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as LeagueBoard;
}

export async function fetchLeagueMe(): Promise<LeagueMe | null> {
  try {
    const res = await authed("/api/league/me");
    return res.ok ? ((await res.json()) as LeagueMe) : null;
  } catch {
    return null; // bez Firebase prijave (okruženje bez naloga, ili offline)
  }
}

async function post(path: string, emailConsent: boolean): Promise<LeagueMe> {
  let res: Response;
  try {
    res = await authed(path, {
      method: "POST",
      body: JSON.stringify({ emailConsent, guestId: getGuestId(), platform: analyticsPlatform }),
    });
  } catch {
    throw new LeagueError("needs_account");
  }
  if (!res.ok) throw await readError(res);
  return (await res.json()) as LeagueMe;
}

/** Upis u ligu koja traje ili je zakazana. */
export const joinLeague = (emailConsent: boolean) => post("/api/league/join", emailConsent);
/** Prijava za sljedeću (dok liga traje — upis u nju). */
export const signupLeague = (emailConsent: boolean) => post("/api/league/signup", emailConsent);

export async function cancelLeagueSignup(): Promise<void> {
  const res = await authed("/api/league/signup", { method: "DELETE" });
  if (!res.ok && res.status !== 204) throw await readError(res);
}

// ── Keš za traku na početnoj i Raub karticu ───────────────────────────────

/** Tabla se na početnoj osvježava najviše ovako često (kvota servera nije problem, ali baterija jeste). */
const STALE_MS = 60_000;
let cached: { state: LeagueState; at: number } | null = null;
let inFlight: Promise<LeagueState> | null = null;
const subscribers = new Set<() => void>();

function publish(state: LeagueState): void {
  cached = { state, at: Date.now() };
  subscribers.forEach((s) => s());
}

export function loadLeague(force = false): Promise<LeagueState> {
  if (!force && cached && (cached.at === Number.POSITIVE_INFINITY || Date.now() - cached.at < STALE_MS)) return Promise.resolve(cached.state);
  if (inFlight) return inFlight;
  const request = Promise.all([fetchLeagueBoard(), fetchLeagueMe()]).then(([board, me]) => {
    // `/dev/liga` je posijao stanje: odgovor servera ga ne smije pregaziti.
    if (cached?.at === Number.POSITIVE_INFINITY) return cached.state;
    const state = { board, me };
    publish(state);
    return state;
  });
  inFlight = request;
  void request.then(
    () => (inFlight = null),
    () => (inFlight = null),
  );
  return request;
}

/** Poslije upisa/prijave: novi status odmah u keš, bez čekanja mreže. */
export function setLeagueMe(me: LeagueMe): void {
  if (cached) publish({ ...cached.state, me });
  void loadLeague(true).catch(() => undefined);
}

/** Samo za `/dev/liga`: stanje bez servera, nikad zastarjelo. */
export function seedLeague(state: LeagueState): void {
  cached = { state, at: Number.POSITIVE_INFINITY };
  subscribers.forEach((s) => s());
}

/**
 * Partija se broji ili je obračunata: stanje u kešu je staro. Ostaje na
 * ekranu (bez treptanja trake), a sljedeći `useLeague` ga povuče ponovo.
 * `league:update` ne stigne igraču koji je već napustio sto, pa se zastarjelost
 * označava već na `league:counting` (staging 12.12.2026: „0/20" poslije izlaska).
 */
function markLeagueStale(): void {
  if (cached && cached.at !== Number.POSITIVE_INFINITY) cached = { ...cached, at: 0 };
  if (subscribers.size > 0) void loadLeague(true).catch(() => undefined);
}

export function peekLeague(): LeagueState | null {
  return cached?.state ?? null;
}

/**
 * Stanje lige za početnu i Raub karticu. `null` dok ne stigne ili kad server
 * ne odgovori — traka se tada jednostavno ne crta.
 */
export function useLeague(): { state: LeagueState | null; refresh: () => void } {
  const state = useSyncExternalStore(
    (cb) => {
      subscribers.add(cb);
      return () => subscribers.delete(cb);
    },
    () => cached?.state ?? null,
    () => null,
  );
  const refresh = useCallback(() => void loadLeague(true).catch(() => undefined), []);
  useEffect(() => {
    void loadLeague().catch(() => undefined);
  }, []);
  return { state, refresh };
}

/** Jedna tabla po id-ju (konačni rezultati), bez keša. */
export function useLeagueBoard(id: string | null, enabled: boolean): { board: LeagueBoard | null; error: boolean; retry: () => void } {
  const [board, setBoard] = useState<LeagueBoard | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || !id) return;
    let cancelled = false;
    fetchLeagueBoard(id).then(
      (b) => !cancelled && (setBoard(b), setError(false)),
      () => !cancelled && setError(true),
    );
    return () => {
      cancelled = true;
    };
  }, [id, enabled, attempt]);
  return { board, error, retry: () => setAttempt((n) => n + 1) };
}

// ── Namjera preko registracije ────────────────────────────────────────────

const INTENT_KEY = "kartaonica:league-intent";
export type LeagueIntent = "join" | "signup";

/** Gost klikne „Pridruži se" → registracija → vraća se na `/liga` i upis ide sam. */
export function setLeagueIntent(intent: LeagueIntent, emailConsent: boolean): void {
  try {
    sessionStorage.setItem(INTENT_KEY, JSON.stringify({ intent, emailConsent, at: Date.now() }));
  } catch {
    /* privatni prozor */
  }
}

export function peekLeagueIntent(): { intent: LeagueIntent; emailConsent: boolean } | null {
  try {
    const raw = sessionStorage.getItem(INTENT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { intent?: string; emailConsent?: boolean; at?: number };
    // Namjera stara sat vremena više nije ono što igrač radi.
    if ((v.intent !== "join" && v.intent !== "signup") || Date.now() - (v.at ?? 0) > 60 * 60_000) return null;
    return { intent: v.intent, emailConsent: v.emailConsent === true };
  } catch {
    return null;
  }
}

export function clearLeagueIntent(): void {
  try {
    sessionStorage.removeItem(INTENT_KEY);
  } catch {
    /* privatni prozor */
  }
}

// ── Socket: ova partija se broji / obračun ────────────────────────────────

const FRESH_MS = 60_000;
let listening = false;
let counting: { payload: LeagueCountingPayload; at: number } | null = null;
let settled: { payload: LeagueUpdatePayload; at: number } | null = null;
const socketListeners = new Set<() => void>();

function isCounting(raw: unknown): raw is LeagueCountingPayload {
  const p = raw as Partial<LeagueCountingPayload> | null;
  return typeof p === "object" && p !== null && typeof p.leagueId === "string" && typeof p.used === "number" && typeof p.cap === "number";
}

function isUpdate(raw: unknown): raw is LeagueUpdatePayload {
  const p = raw as Partial<LeagueUpdatePayload> | null;
  return (
    typeof p === "object" &&
    p !== null &&
    typeof p.leagueId === "string" &&
    (p.outcome === "win" || p.outcome === "loss" || p.outcome === "abandon" || p.outcome === "void") &&
    typeof p.used === "number"
  );
}

/** Jednom po aplikaciji; poziva se pri ulasku u sobu (RoomScreen). */
export function listenLeagueUpdates(): void {
  if (listening) return;
  listening = true;
  const socket = getSocket();
  socket.on("league:counting", (raw: unknown) => {
    if (!isCounting(raw)) return;
    counting = { payload: raw, at: Date.now() };
    settled = null;
    socketListeners.forEach((l) => l());
    markLeagueStale();
  });
  socket.on("league:update", (raw: unknown) => {
    if (!isUpdate(raw)) return;
    settled = { payload: raw, at: Date.now() };
    counting = null;
    socketListeners.forEach((l) => l());
    // Traka na početnoj mora pokazati nove bodove kad se igrač vrati.
    markLeagueStale();
  });
}

/** Novi sto: stari „broji se" ne smije ostati (soba bez lige nikad ne pošalje novi). */
export function resetLeagueCounting(): void {
  counting = null;
  settled = null;
  socketListeners.forEach((l) => l());
}

function useSocketValue<T>(read: () => T): T {
  return useSyncExternalStore(
    (cb) => {
      listenLeagueUpdates();
      socketListeners.add(cb);
      return () => socketListeners.delete(cb);
    },
    read,
    () => null as T,
  );
}

/** Da li se partija koja upravo traje broji za ligu (red u „Napusti partiju?"). */
export function useLeagueCounting(): LeagueCountingPayload | null {
  return useSocketValue(() => counting?.payload ?? null);
}

/** Obračun za završni ekran; `null` dok ne stigne (red se tad ne crta). */
export function useLeagueSettled(): LeagueUpdatePayload | null {
  return useSocketValue(() => (settled && Date.now() - settled.at < FRESH_MS ? settled.payload : null));
}
