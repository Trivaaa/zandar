import { newTelemetryId } from "./raubTelemetry";
import { readQuickPlayPrefsRaw } from "./quickPlayPrefs";
import { CLIENT_GAMES } from "@/lib/clientGames";
import { getGuestId } from "@/lib/guestId";
import {
  CURRENT_CONSENT_TEXT_ID,
  IOS_CONSENT_TEXT_ID,
  IOS_WAITLIST_TOPIC,
  type FeedbackKind,
  type FeedbackRequest,
  type FeedbackSnapshot,
  type FeedbackTopic,
  type GameId,
  type RemiHouse,
  type ProfileAvatar,
  type IosWaitlistPlace,
  type SignupListResponse,
  type SignupRequest,
  type SignupResponse,
  type TableTheme,
  type UpcomingGameSlug,
} from "@zandar/shared-types";
import { authHeaders } from "@/lib/auth";
import { analyticsPlatform, isNative, resolveApiBase } from "@/lib/platform";
import { track } from "@/lib/track";

const API_BASE = resolveApiBase();

/**
 * Ko igra i odakle — server ga pamti na igraču pa start i kraj meča
 * pripisuje i čovjeku koji do tad nije otvorio socket (docs/analytics.md).
 */
function analyticsIdentity(): { guestId: string; platform: typeof analyticsPlatform } {
  return { guestId: getGuestId(), platform: analyticsPlatform };
}

export type RoomPlayer = {
  id: string;
  displayName: string;
  seatIndex: number;
  isHost: boolean;
  teamId?: number;
  /** Nalog (SPEC_IDENTITET §6.8). Stariji server ih ne šalje. */
  avatar?: ProfileAvatar | null;
  profileId?: string | null;
};

export type RoomInfo = {
  /** Remi: kućna pravila stola. */
  remiHouse?: RemiHouse;
  id: string;
  status: string;
  /** Igra za stolom. Stariji server ga ne šalje → Žandar. */
  game?: GameId;
  isPublic: boolean;
  createdAt: number;
  players: RoomPlayer[];
  playerCount: number;
  targetScore: number;
  slotsAvailable: number;
  /** Host bot-fill (C3): prazna mjesta popunjena botovima. */
  botFill: boolean;
  /** E3: pozvani koji još nisu sjeli (stariji server ih ne šalje). */
  invites?: { profileId: string; nickname: string; avatar: ProfileAvatar | null }[];
  /** Podloga stola. Opciono: server od prije izbora podloge je ne šalje. */
  tableTheme?: TableTheme;
};

export type CreateRoomResponse = {
  roomId: string;
  playerId: string;
  playerSessionToken: string;
};

export type JoinRequestResponse = {
  requestId: string;
  expiresAt: number;
};

export type JoinRequestStatusResponse =
  | { status: "pending" | "rejected" | "expired" }
  | { status: "approved"; playerId: string; sessionToken: string };

export type PendingJoinRequest = {
  id: string;
  displayName: string;
  expiresAt: number;
};

export async function createRoom(input: {
  displayName: string;
  playerCount: 2 | 3 | 4;
  targetScore: number;
  tableTheme?: TableTheme;
  /** Bez polja = Žandar. */
  game?: GameId;
  /** Remi: kućna pravila stola. */
  remiHouse?: RemiHouse;
}): Promise<CreateRoomResponse> {
  const playRequestId = input.game === "raub" ? newTelemetryId() : undefined;
  track("play_requested", { mode: "private_room", game: input.game ?? "zandar", ...(playRequestId ? { play_request_id: playRequestId, start_score: input.targetScore } : {}) });
  const res = await fetch(`${API_BASE}/api/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ ...input, ...analyticsIdentity(), ...(playRequestId ? { playRequestId, startScoreSource: "private_host" } : {}) }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

export async function getRoom(roomId: string): Promise<RoomInfo> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}`);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

export async function submitJoinRequest(
  roomId: string,
  displayName: string,
  /** Uređaj za push "ulazak je odobren" (PRD §51); null na webu i bez dozvole. */
  pushId: string | null = null,
): Promise<JoinRequestResponse> {
  track("play_requested", { mode: "private_room" });
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/join-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({
      displayName,
      ...(pushId ? { pushId } : {}),
      ...analyticsIdentity(),
      games: CLIENT_GAMES,
    }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

/**
 * Veži uređaj za zahtjev koji je VEĆ poslat — gost najčešće da dozvolu tek
 * dok čeka odobrenje. `requestId` zna samo gost koji je zahtjev poslao.
 */
export async function attachJoinRequestPush(
  roomId: string,
  requestId: string,
  pushId: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/rooms/${roomId}/join-request/${requestId}/push`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pushId }),
    },
  );
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

/** Registracija uređaja za push. Odgovor nosi `pushId` koji klijent MORA sačuvati. */
export async function registerPushDevice(input: {
  token: string;
  pushId?: string | undefined;
  tz?: string | undefined;
  guestId?: string | undefined;
  table: boolean;
  /** SPEC_PUSH_V2: preklopka podsjetnika i mogućnosti ovog paketa. */
  reminders: boolean;
  caps: readonly string[];
}): Promise<{ pushId: string }> {
  const res = await fetch(`${API_BASE}/api/push/devices`, {
    method: "POST",
    // Token naloga veže uređaj za nalog (obavještenja o prijateljima, §8).
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

/** T3: odjava — uređaj prestaje da prima obavještenja tog naloga. Ne baca. */
export async function unbindPushDevice(pushId: string): Promise<void> {
  await fetch(`${API_BASE}/api/push/devices/unbind`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pushId }),
  }).catch(() => undefined);
}

export async function setPushDevicePrefs(
  pushId: string,
  prefs: { table?: boolean; reminders?: boolean },
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/push/devices/prefs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pushId, ...prefs }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

export async function getJoinRequestStatus(
  roomId: string,
  requestId: string,
): Promise<JoinRequestStatusResponse> {
  const res = await fetch(
    `${API_BASE}/api/rooms/${roomId}/join-request/${requestId}`,
  );
  // Server više ne zna za zahtjev (ili sobu) — za gosta je to isto što i istek;
  // bez ovoga bi poll zauvijek ćutke ponavljao 404.
  if (res.status === 404) return { status: "expired" };
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

export async function approveJoinRequest(
  roomId: string,
  requestId: string,
  hostPlayerId: string,
  hostSessionToken: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId, hostPlayerId, hostSessionToken }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

export async function rejectJoinRequest(
  roomId: string,
  requestId: string,
  hostPlayerId: string,
  hostSessionToken: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId, hostPlayerId, hostSessionToken }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

export async function getPendingJoinRequests(
  roomId: string,
  playerId: string,
  token: string,
): Promise<PendingJoinRequest[]> {
  const url = new URL(`${API_BASE}/api/rooms/${roomId}/join-requests`);
  url.searchParams.set("playerId", playerId);
  url.searchParams.set("token", token);
  const res = await fetch(url.toString());
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  const data = await res.json();
  return data.pending;
}

export async function startGame(
  roomId: string,
  playerId: string,
  sessionToken: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId, sessionToken }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}
/** Host bot-fill (C3): uključi/isključi popunjavanje praznih mjesta botovima. */
export async function setBotFill(
  roomId: string,
  playerId: string,
  sessionToken: string,
  enabled: boolean,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/bot-fill`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId, sessionToken, enabled }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

export type QuickPlayResponse = {
  roomId: string;
  playerId: string;
  playerSessionToken: string;
};

/** Quick Play: veličina stola i cilj su zapamćen izbor igrača (`lib/quickPlayPrefs.ts`). */
export async function quickPlay(input: {
  displayName: string;
  playerCount: number;
  targetScore: number;
  tableTheme?: TableTheme;
  /** Poker: server sam bira 4 mjesta i ignoriše veličinu i cilj. */
  game?: GameId;
  /** Raub: od koliko se kreće (11 ili 21); bez polja server uzima 21. */
  startScore?: number;
  /** Bela: do koliko se igra (501 ili 1001); bez polja server uzima 501. */
  belaTarget?: number;
  /** Remi: pravila brze igre iz podešavanja. */
  remiHouse?: RemiHouse;
}, analytics: { guest?: true } = {}): Promise<QuickPlayResponse> {
  const playRequestId = input.game === "raub" ? newTelemetryId() : undefined;
  let startScoreSource = "unknown";
  if (playRequestId) {
    try {
      const raw = readQuickPlayPrefsRaw("raub");
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && [11, 21].includes(saved.targetScore) && saved.targetScore === input.startScore) startScoreSource = "saved_preference";
      else if (!raw && (input.startScore === undefined || input.startScore === 21)) startScoreSource = "default";
    } catch { /* malformed storage means unknown provenance */ }
  }
  // guest ide samo u analitiku, ne serveru.
  track("play_requested", {
    mode: "quick_play",
    ...(playRequestId ? { play_request_id: playRequestId } : {}),
    game: input.game ?? "zandar",
    ...(input.game === "raub" && input.startScore !== undefined ? { start_score: input.startScore } : {}),
    ...(input.game === "bela" && input.belaTarget !== undefined ? { target_score: input.belaTarget } : {}),
    ...analytics,
  });
  const res = await fetch(`${API_BASE}/api/quickplay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({
      ...input,
      ...(playRequestId ? { playRequestId, startScoreSource } : {}),
      ...analyticsIdentity(),
    }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

export async function kickPlayer(
  roomId: string,
  playerId: string,
  hostPlayerId: string,
  hostSessionToken: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/rooms/${roomId}/kick`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId, hostPlayerId, hostSessionToken }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Greška");
  }
}

/**
 * Prijava za obavještenje o budućoj igri. Tekst saglasnosti se šalje kao ID
 * (`CURRENT_CONSENT_TEXT_ID`) — server upisuje baš taj ID, pa se zna na koji
 * je tekst igrač pristao. Poruku servera forma ne prikazuje: igrač dobija
 * jednu rečenicu i ponovni pokušaj, bez obzira na uzrok.
 */
export async function submitSignup(input: {
  game: UpcomingGameSlug;
  email: string;
}): Promise<SignupResponse> {
  const body: SignupRequest = {
    ...input,
    consentTextId: CURRENT_CONSENT_TEXT_ID,
    guestId: getGuestId(),
    platform: isNative ? "native" : "web",
  };
  const res = await fetch(`${API_BASE}/api/signups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Greška");
  }
  return res.json();
}

/**
 * iOS lista čekanja (SPEC_IOS_LISTA). Greška nosi `status`, jer 429 ima svoju
 * rečenicu; ponovljena adresa je za igrača uspjeh.
 */
export async function submitIosWaitlist(email: string, source: IosWaitlistPlace): Promise<void> {
  const body: SignupRequest = {
    game: IOS_WAITLIST_TOPIC,
    email,
    consentTextId: IOS_CONSENT_TEXT_ID,
    guestId: getGuestId(),
    platform: "web",
    source,
  };
  const res = await fetch(`${API_BASE}/api/signups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Object.assign(new Error("Greška"), { status: res.status });
}

/**
 * „Pošalji utisak". Verzija, platforma i uređaj (user agent — u Android
 * WebViewu nosi model telefona) idu sami; token naloga samo ako ga ima, pa
 * server zna nadimak. Baca sa porukom servera (ijekavica) ili „Greška".
 */
export async function sendFeedback(input: {
  kind: FeedbackKind;
  text: string;
  email?: string;
  images: string[];
  /** Prijava sa stola: igra, sto, ruka (`lib/belaView.ts` `belaReportContext`). */
  context?: string;
  /** Tema kratke prijave (spec C2). */
  topic?: FeedbackTopic;
  /** Snimak stanja partije (spec C1, `belaReportSnapshot`). */
  snapshot?: FeedbackSnapshot;
}): Promise<void> {
  const body: FeedbackRequest = {
    ...input,
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "",
    userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    guestId: getGuestId(),
    platform: isNative ? "native" : "web",
  };
  const res = await fetch(`${API_BASE}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(res.status === 413 ? "Slike su prevelike." : err.error || "Greška");
  }
}

/** Odgovor pregleda: 404 je i pogrešan token (ruta se ne odaje), pa `null` znači „nije prihvaćeno". */
export async function fetchSignups(token: string): Promise<SignupListResponse | null> {
  const res = await fetch(`${API_BASE}/api/signups`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Greška");
  return res.json();
}

export async function fetchSignupsCsv(token: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/signups/export`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Greška");
  return res.blob();
}
