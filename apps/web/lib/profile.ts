"use client";

import { useCallback, useEffect, useState } from "react";

import type {
  GameId,
  PlayerActionSource,
  PlayerStats,
  ProfileAvatar,
  ProfileClaimSource,
  SharedStats,
} from "@zandar/shared-types";

import { authHeaders } from "@/lib/auth";
import { getGuestId } from "@/lib/guestId";
import { analyticsPlatform, resolveApiBase } from "@/lib/platform";

/** Odgovor `GET /api/me` (apps/server/src/profile/routes.ts). */
export type Me = {
  uid: string;
  /** `true` = gost (anonimni Firebase nalog). */
  anonymous: boolean;
  completedMatches: number;
  /**
   * Završene partije po igri (SPEC_PROFIL_POSTAVKE D8). Server od 22.11.2026;
   * opciono jer stariji server ga ne šalje. Partije prije toga nisu raspoređene.
   */
  completedMatchesByGame?: Record<GameId, number>;
  /** SPEC_STATISTIKA F0 (server od 28.11.2026); opciono jer stariji server ga ne šalje. */
  stats?: PlayerStats;
  /** v0.3: vide li prijatelji i igrači za privatnim stolom statistiku (bez polja = da). */
  statsVisible?: boolean;
  nickname: string | null;
  avatar: ProfileAvatar | null;
  /** Kad se nadimak smije opet mijenjati; `null` = odmah. */
  nicknameChangeAllowedAt: number | null;
};

const API_BASE = resolveApiBase();

/**
 * Zadnji poznati profil u ovoj sesiji — povratak na tab ga pokaže odmah, a
 * svjež odgovor ga zamijeni. Prijava i odjava ga brišu (`lib/account.ts`).
 */
let cachedMe: Me | null = null;
/** Zahtjev u letu — istovremeni pozivi (ekran + traka) dijele jedan. */
let meInFlight: Promise<Me> | null = null;
/** Raste sa svakom prijavom/odjavom: odgovor stare sesije ne puni keš. */
let session = 0;

export function forgetMe(): void {
  cachedMe = null;
  meInFlight = null;
  session += 1;
}

/** Zadnji poznati profil u ovoj sesiji, bez mreže (`null` dok ga nema). */
export function peekMe(): Me | null {
  return cachedMe;
}

/** Baca kad nema prijave (Firebase nedostupan) ili server ne odgovori. */
export function fetchMe(): Promise<Me> {
  if (meInFlight) return meInFlight;
  const started = session;
  const request = (async () => {
    const res = await authed("/api/me");
    if (!res.ok) throw new Error(`me_${res.status}`);
    const me = (await res.json()) as Me;
    if (session === started) cachedMe = me;
    return me;
  })();
  meInFlight = request;
  // Gotov zahtjev (i neuspjeh) više se ne dijeli: sljedeći poziv ide na mrežu.
  void request.then(
    () => {
      if (meInFlight === request) meInFlight = null;
    },
    () => {
      if (meInFlight === request) meInFlight = null;
    },
  );
  return request;
}

export async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = await authHeaders();
  if (!headers.Authorization) throw new Error("no_token");
  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...headers, ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
}

/** Odgovor `GET /api/nicknames/check` (K1–K7). */
export type NicknameVerdict =
  | { status: "invalid"; problem: "too_short" | "too_long" | "invalid_chars"; char?: string }
  | { status: "blocked" }
  | { status: "taken"; suggestions: string[] }
  | { status: "free" | "own"; nickname: string };

export async function checkNicknameRemote(n: string, signal?: AbortSignal): Promise<NicknameVerdict> {
  const res = await authed(`/api/nicknames/check?n=${encodeURIComponent(n)}`, signal ? { signal } : {});
  if (!res.ok) throw new Error(`check_${res.status}`);
  return (await res.json()) as NicknameVerdict;
}

export type SaveNicknameResult =
  | { ok: true; me: Me }
  | { ok: false; code: "taken"; suggestions: string[] }
  | { ok: false; code: "locked"; allowedAt: number }
  | { ok: false; code: "invalid" | "blocked" | "error" };

/** `from` (R0 `profile_claimed`): gdje je igrač prvi put uzeo nadimak. */
export async function saveNickname(nickname: string, from?: ProfileClaimSource): Promise<SaveNicknameResult> {
  const started = session;
  const res = await authed("/api/me/nickname", {
    method: "PUT",
    body: JSON.stringify({ nickname, ...(from ? { from } : {}), guestId: getGuestId(), platform: analyticsPlatform }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) {
    const me = body as unknown as Me;
    // Gost koji je upravo uzeo nadimak (R4) odmah se vidi kao profil svuda.
    if (session === started) cachedMe = me;
    return { ok: true, me };
  }
  if (res.status === 409) {
    return { ok: false, code: "taken", suggestions: (body.suggestions as string[] | undefined) ?? [] };
  }
  if (res.status === 423) return { ok: false, code: "locked", allowedAt: Number(body.allowedAt) };
  if (body.code === "blocked") return { ok: false, code: "blocked" };
  if (body.code === "invalid") return { ok: false, code: "invalid" };
  return { ok: false, code: "error" };
}

/**
 * T6: posle prijave na postojeći nalog — obriši gosta koji je ostao na ovom
 * uređaju. Token je GOSTOV (zapamćen prije prijave), ne trenutni. Sa tokenom
 * NALOGA server prije brisanja prebaci prijatelje gosta na nalog
 * (SPEC_PRIJATELJI_SA_STOLA R6). Ne baca: ako ne uspije, gost ostaje
 * siroče, a igrač to ne treba da vidi.
 */
export async function abandonGuest(guestToken: string): Promise<void> {
  const accountToken = (await authHeaders()).Authorization?.replace(/^Bearer /, "");
  await fetch(`${API_BASE}/api/me/abandon`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${guestToken}`,
      ...(accountToken ? { "Content-Type": "application/json" } : {}),
    },
    ...(accountToken ? { body: JSON.stringify({ accountToken }) } : {}),
  }).catch(() => undefined);
}

/**
 * R8: gost briše profil (nadimak, avatar, prijatelje) i ostaje gost. Vraća
 * svjež profil; baca na neuspjeh.
 */
export async function deleteGuestProfile(): Promise<Me> {
  const res = await authed("/api/me/profile", { method: "DELETE" });
  if (!res.ok) throw new Error(`profile_delete_${res.status}`);
  return (await res.json()) as Me;
}

/** Odgovor `GET /api/profiles/:id` — samo javno lice (G4). */
export type PublicProfile = {
  profileId: string;
  nickname: string;
  avatar: ProfileAvatar | null;
  completedMatches: number;
  /** `none` · `self`; prijatelji i blokada dolaze sa koracima 8d i 9. */
  relation: string;
  /** SPEC_STATISTIKA v0.3: samo prijatelju i igraču za istim privatnim stolom, i kad vlasnik nije sakrio. */
  stats?: SharedStats;
};

/** `roomId` = privatni sto za kojim oba sjede — server ga provjerava (v0.3). */
export async function fetchPublicProfile(profileId: string, roomId?: string): Promise<PublicProfile> {
  const query = roomId ? `?room=${encodeURIComponent(roomId)}` : "";
  const res = await authed(`/api/profiles/${encodeURIComponent(profileId)}${query}`);
  if (!res.ok) throw new Error(`profile_${res.status}`);
  return (await res.json()) as PublicProfile;
}

/** §6.9 Blokiraj (`true`) / Odblokiraj (`false`). Baca na neuspjeh. `source` = R0 analitika. */
export async function setBlocked(profileId: string, blocked: boolean, source: PlayerActionSource = "unknown"): Promise<void> {
  const res = await authed(`/api/blocks/${encodeURIComponent(profileId)}`, {
    method: blocked ? "POST" : "DELETE",
    ...(blocked ? { body: JSON.stringify({ source, guestId: getGuestId(), platform: analyticsPlatform }) } : {}),
  });
  if (res.status !== 204) throw new Error(`block_${res.status}`);
}

export const REPORT_REASONS = ["nickname", "impersonation", "harassment", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** §6.9 Prijava igrača. Baca na neuspjeh. */
export async function reportPlayer(profileId: string, reason: ReportReason, source: PlayerActionSource = "unknown"): Promise<void> {
  const res = await authed("/api/reports", {
    method: "POST",
    body: JSON.stringify({ profileId, reason, source, guestId: getGuestId(), platform: analyticsPlatform }),
  });
  if (res.status !== 204) throw new Error(`report_${res.status}`);
}

/** Tok c (C4). `recent_login` = prijava starija od 5 minuta → nazad na C3. */
export async function deleteMyAccount(): Promise<"ok" | "recent_login" | "error"> {
  try {
    const res = await authed("/api/me", { method: "DELETE" });
    if (res.status === 204) return "ok";
    if (res.status === 401) {
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      if (body.code === "recent_login_required") return "recent_login";
    }
    return "error";
  } catch {
    return "error";
  }
}

export async function saveAvatar(avatar: ProfileAvatar): Promise<Me> {
  const res = await authed("/api/me/avatar", { method: "PUT", body: JSON.stringify({ avatar }) });
  if (!res.ok) throw new Error(`avatar_${res.status}`);
  return (await res.json()) as Me;
}

/** v0.3 prekidač „Statistiku vide prijatelji i igrači za privatnim stolom". Baca na neuspjeh. */
export async function saveStatsVisible(visible: boolean): Promise<Me> {
  const res = await authed("/api/me/stats-visibility", { method: "PUT", body: JSON.stringify({ visible }) });
  if (!res.ok) throw new Error(`stats_visibility_${res.status}`);
  return (await res.json()) as Me;
}

export type MeState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; me: Me };

/** Profil za ekran — učitavanje, greška (sa ponovnim pokušajem) ili podaci. */
export function useMe(): MeState & { retry: () => void; update: (me: Me) => void } {
  const [state, setState] = useState<MeState>(() =>
    cachedMe ? { status: "ready", me: cachedMe } : { status: "loading" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchMe().then(
      (me) => {
        if (!cancelled) setState({ status: "ready", me });
      },
      () => {
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    cachedMe = null;
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  /** Svjež profil iz odgovora izmjene (PUT vraća isto što i GET /api/me). */
  const update = useCallback((me: Me) => {
    cachedMe = me;
    setState({ status: "ready", me });
  }, []);

  return { ...state, retry, update };
}
