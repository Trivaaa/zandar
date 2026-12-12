import { enrichRaubCaptures, initRaubTelemetry, observeRaub } from "./raub/telemetry";
import { telemetryId, raubScoreSource, type RaubEndTrigger } from "@zandar/shared-types";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server as SocketIOServer } from "socket.io";
import {
  applyMove,
  autoPlay,
  createInitialGameState,
  createRulesConfig,
  DEFAULT_BOT_CONFIGS,
  RAUB_QUICK_START_SCORE,
  ZANDAR_BOT_TIERS,
  zandarBotTier,
  DEFAULT_POKER_CONFIG,
  DEFAULT_REMI_RULES,
  resolveRemiPace,
  DEFAULT_TABLIC_RULES,
  TABLIC_QUICKPLAY_TARGET,
  resolveTablicPace,
  DEFAULT_RAUB_RULES,
  DEFAULT_BELA_RULES,
  generateTableIdentities,
  normalizeName,
  selectBotMove,
} from "@zandar/game-core";
import {
  clientSupportsGame,
  parseGameId,
  normalizeEmail,
  parseTableTheme,
  parseRemiHouse,
  remiHouseKey,
  type BotMoveTiming,
  type BotSkillTier,
  type GameId,
  type MatchEndReason,
  type MatchMode,
  type Player,
  type RecordedStats,
  type StatsUpdatePayload,
  type ServerAnalyticsEvent,
} from "@zandar/shared-types";
import {
  createPlayerId,
  createRequestId,
  createRoomId,
  createSessionToken,
  expireOldRequests,
  flushPendingPersists,
  getAllRooms,
  getRoom,
  hashToken,
  hydrateRooms,
  persistRoom,
  startRoomSweeper,
  storeRoom,
  sweepStaleRooms,
  verifyToken,
  type JoinRequest,
  type LobbyRoom,
} from "./rooms";
import { buildPrivateGameStateView } from "./gameStateView";
import {
  afterDisconnect,
  afterGrace,
  afterLeave,
  afterPauseDeadline,
  isMatchOpen,
  connectedHumans,
  hasReconnectingHuman,
  resolveVote,
  resolveVoteTimeout,
} from "./pause";
import { posthog, track } from "./lib/posthog";
import { readStreakSharePercent, streakDecision, withStreakMilestone, type StreakIdentity } from "./streakShare";
import {
  friendInviteAcceptedEvent,
  friendInviteFailedEvent,
  friendInviteSentEvent,
  joinApprovedEvent,
  joinRequestedEvent,
  matchEndedEvents,
  matchStartedEvents,
  parseGuestId,
  pokerMatchEndedEvents,
  pokerMatchStartedEvents,
  raubMatchLike,
  belaMatchLike,
  tablicMatchLike,
  zandarPlace,
  parsePlatform,
  tableComposition,
  trackedHumans,
  type Capture,
  type MatchEndOpts,
} from "./analytics";
import { AFK_CONFIG, countMove, countsFor, nextHandAt, stallApplies } from "./afk";
import { SlidingWindowLimiter } from "./rateLimit";
import {
  isAdmin,
  listSignups,
  registerSignupListRoute,
  removeSignupsForEmail,
  parseSignup,
  saveSignup,
  signupsToCsv,
  sweepExpiredSignups,
} from "./signups";
import { registerFeedbackRoutes, sweepExpiredFeedback } from "./feedback";
import { registerActiveTableRoutes } from "./activeTable";
import { mailer } from "./mail/resend";
import { deviceStore, startDeviceSweeper } from "./push/devices";
import { fcm } from "./push/fcm";
import {
  buildFriendRequestPush,
  buildGameStartedPush,
  buildInvitePush,
  buildJoinApprovedPush,
  buildJoinRequestPush,
  gameStartRecipients,
} from "./push/messages";
import { notifyDevices, notifyUser } from "./push/notify";
import { playRecordsFromCaptures } from "./push/playRecords";
import { reminderConfigFromEnv, startReminderScheduler } from "./push/scheduler";
import { parseBelaQuickTarget, parseDisplayName, parseRaubQuickStartScore, parseRoomTargetScore } from "./input";
import { parseQuickPlayConfig } from "./quickplay";
import { PendingSeatTokens, seatOfSameRequester } from "./quickplaySeat";
import {
  guarded,
  parsePlayCardPayload,
  parseReactionType,
  parseSubscribePayload,
} from "./socketGuard";
import { seatToLeave } from "./roomSwitch";
import { silentTableReason } from "./tableWatch";
import { trustFirstHop } from "./trustProxy";
import { bearerToken, idTokens, type AuthUser, type VerifyFailure } from "./auth/idToken";
import { identityAdmin } from "./profile/cleanup";
import { matchOutcomes, type PlayerOutcome } from "./profile/outcomes";
import { recordMatchResults } from "./profile/results";
import { registerProfileRoutes } from "./profile/routes";
import { registerAppConfigRoute } from "./routes/appConfig";
import { registerAdsRoutes, adsService, forgetCompleted } from "./ads/routes";
import { LeagueService, type LeaguePlayer } from "./league/service";
import { createLeagueStore } from "./league/store";
import { registerLeagueRoutes } from "./league/routes";
import { registerFriendRoutes } from "./profile/friendRoutes";
import {
  addInvites,
  inviteFor,
  missedInviteFor,
  noticeOf,
  publicInvites,
  removeInvite,
  type RoomInvite,
} from "./profile/invites";
import { accountIdentityFor, applyAccountIdentity } from "./profile/accountIdentity";
import { toPublicPlayer } from "./publicPlayer";
import { profileStore } from "./profile/store";
import { PokerTables } from "./poker/table";
import { RaubTables } from "./raub/table";
import { RemiTables } from "./remi/table";
import { remiServerEnabled } from "./remi/release";
import { TablicTables, parseTablicPlayerCount } from "./tablic/table";
import { tablicServerEnabled } from "./tablic/release";
import { BelaTables, belaTargetFor } from "./bela/table";

/**
 * Poker i Raub soba traže klijenta koji zna tu igru. Stari APK (1.0–1.3) ne
 * šalje `games`, pa bi takvo stanje crtao kao Žandar sto i pao.
 */
const UPDATE_REQUIRED = {
  code: "update_required",
  error: "Za ovu igru ažuriraj aplikaciju.",
} as const;
function needsUpdate(room: LobbyRoom, games: unknown): boolean {
  return !clientSupportsGame(games, parseGameId(room.game));
}

const JOIN_REQUEST_TTL_MS = 2 * 60 * 1000;
const REACTION_COOLDOWN_MS = 2000;
const VALID_REACTIONS = [
  "laugh",
  "wow",
  "fire",
  "clap",
  "cry",
  "angry",
  "thinking",
  "respect",
] as const;

/**
 * Iza Railwayevog proxyja `request.ip` bi inače bio IP proxyja, pa bi SVI
 * igrači dijelili jedan rate-limit. Vjeruje se tačno jednom skoku — vidi
 * `trustProxy.ts` (i zašto više nije broj `1`). Lokalno, bez proxyja, `ip` je
 * adresa konekcije.
 */
const fastify = Fastify({ logger: true, trustProxy: trustFirstHop });

/**
 * Dozvoljeni origini. Produkcija ide ISKLJUCIVO kroz `CORS_ORIGIN` (zarezom
 * razdvojeno) — vidi CLAUDE.md Deployment; tamo su `https://kartaonica.com` i
 * `https://localhost` (Capacitor WebView).
 */
const configuredOrigins = (
  process.env.CORS_ORIGIN || "http://localhost:3000"
).split(",").map((o) => o.trim()).filter(Boolean);

/**
 * U dev-u se uz to pusta cijeli privatni LAN. Telefon — bilo browser, bilo
 * Capacitor live reload (`pnpm dev:android`) — gadja `http://192.168.x.y:3000`,
 * a ne `localhost`, pa bi inace i REST i socket handshake tiho pali. Sablon
 * umjesto fiksne liste jer se IP mijenja sa mrezom.
 *
 * NIKAD u produkciji. Dva signala, jer Railway ne garantuje `NODE_ENV` u
 * runtime-u: postavljen `CORS_ORIGIN` je sam po sebi dokaz da neko vodi racuna
 * o listi (na Railwayu jeste — nosi `https://localhost` za APK), pa se tad
 * postuje samo ta lista.
 */
const isProduction =
  process.env.NODE_ENV === "production" || Boolean(process.env.CORS_ORIGIN);

/** Koje okruzenje ovaj proces vrti — cita ga `/health` i analitika (§43). */
export const APP_ENV = process.env.APP_ENV ?? "development";
const REMI_ENABLED = remiServerEnabled({ appEnv: process.env.APP_ENV, flag: process.env.REMI_ENABLED });
const TABLIC_ENABLED = tablicServerEnabled({ appEnv: process.env.APP_ENV, flag: process.env.TABLIC_ENABLED });
const LAN_ORIGIN =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?::\d+)?$/;

function isAllowedOrigin(origin: string | undefined): boolean {
  // Bez `Origin` zaglavlja: curl, health check, same-origin navigacija.
  if (!origin) return true;
  if (configuredOrigins.includes(origin)) return true;
  return !isProduction && LAN_ORIGIN.test(origin);
}

await fastify.register(cors, {
  origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
  // Podrazumijevano je GET,HEAD,POST — profil mijenja nadimak/avatar sa PUT, a
  // brisanje naloga je DELETE. Bez ovoga pregledač pada već na preflight-u.
  methods: ["GET", "HEAD", "POST", "PUT", "DELETE"],
  // Svaki zahtjev sa `Authorization` zaglavljem ide prvo kroz preflight
  // (OPTIONS) — sa telefona je to ~130 ms po zahtjevu. Pregledač ga sad pamti
  // 10 minuta (Chromium/WebView ionako ograničava na 2 h).
  maxAge: 600,
});

// ---- HEALTH ----
fastify.get("/", async () => ({ message: "Žandar server radi! 🃏" }));
/**
 * `env` je tu da se dva servisa nikad ne pomijesaju: staging i produkcija vrte
 * ISTI kod na istom obliku odgovora, pa bez ove rijeci `curl` ne razlikuje
 * koji je koji. Postavlja se preko `APP_ENV` (Railway), vidi CLAUDE.md Deployment.
 */
fastify.get("/health", async () => ({
  status: "ok",
  env: APP_ENV,
  timestamp: Date.now(),
}));

// ---- NALOG (docs/Specs/player-profile-v1.md) ----

/**
 * Ko šalje zahtjev, po Firebase ID tokenu iz `Authorization: Bearer`.
 *
 * Na rutama igre token je OPCION: verzije sa Play-a (1.0.0, 1.1.0) ga ne šalju,
 * a istekao ili pokvaren token ne smije nikoga da izbaci sa stola — tada je
 * zahtjev isto što i zahtjev bez tokena, i partija ide dalje kao do sad.
 */
async function optionalUid(request: {
  headers: { authorization?: string | undefined };
}): Promise<Pick<Player, "uid">> {
  const token = bearerToken(request.headers.authorization);
  if (!token) return {};
  const result = await idTokens.verify(token);
  return result.ok ? { uid: result.user.uid } : {};
}

const AUTH_FAILURE_STATUS: Record<VerifyFailure, number> = {
  disabled: 503,
  unavailable: 503,
  invalid: 401,
  expired: 401,
  wrong_project: 401,
};

/**
 * Zaštićene rute: bez ispravnog tokena nema odgovora. `code` je za klijenta —
 * na `expired` osvježi token i ponovi, na ostalo ne ponavlja.
 */
async function requireUser(
  request: { headers: { authorization?: string | undefined } },
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
): Promise<AuthUser | null> {
  const result = await idTokens.verify(bearerToken(request.headers.authorization));
  if (result.ok) return result.user;
  reply
    .code(AUTH_FAILURE_STATUS[result.reason])
    .send({ error: "Prijava nije važeća", code: result.reason });
  return null;
}

// `/api/me`, nadimak i avatar (SPEC_IDENTITET §6.2, §6.4).
registerAppConfigRoute(fastify);
registerAdsRoutes(fastify, { requireUser, store: profileStore });

// Sedmična Raub liga (docs/Specs/kartaonica-weekly-raub-league-prd-v0.4.md).
// Liga postoji tek kad je operater pokrene na /admin/liga; do tada sve rute
// vraćaju status „none", a kraj partije ne radi ništa.
const league = new LeagueService({
  store: createLeagueStore(),
  notify: (uid, msg, key) => notifyUser(uid, msg, key),
  track: (id, event, props) => track(id, event, props),
  log: { info: (m) => fastify.log.info(m), warn: (m) => fastify.log.warn(m) },
});
registerLeagueRoutes(fastify, {
  service: league,
  requireUser,
  optionalUser: async (authorization) => {
    const r = await idTokens.verify(bearerToken(authorization));
    return r.ok ? r.user : null;
  },
  store: profileStore,
});
setInterval(() => void league.tick(), 60_000).unref();

registerProfileRoutes(fastify, {
  store: profileStore,
  requireUser,
  identity: identityAdmin,
  unbindDevices: (uid) => void deviceStore.unbindUid(uid),
  deleteAdsData: async (uid) => { if (adsService.available()) await adsService.store.remove(`user:${uid}`); },
  deleteLeagueData: (uid) => league.deleteUser(uid),
  onFriendsChanged: (uids) => uids.forEach((uid) => void pushFriendCount(uid)),
  // SPEC_STATISTIKA v0.3: tuđu statistiku vide i igrači za istim privatnim
  // stolom. Soba dolazi od klijenta, pa se ovdje provjerava: postoji, nije brza
  // igra, i oba igrača sjede u njoj (bez onih koji su izašli).
  sharesPrivateTable: (viewerUid, targetUid, roomId) => {
    const room = getRoom(roomId);
    if (!room || room.isPublic) return false;
    const seated = (uid: string) => room.players.some((p) => !p.isBot && p.uid === uid && p.left !== true);
    return seated(viewerUid) && seated(targetUid);
  },
  // SPEC_PRIJATELJI_SA_STOLA R6: token naloga na koji se gost prijavio.
  verifyToken: async (token) => {
    const result = await idTokens.verify(token);
    return result.ok ? result.user : null;
  },
  // R8: gost obrisao profil — njegovi poslati i primljeni pozivi nestaju.
  onProfileDeleted: (uid) => {
    for (const room of getAllRooms()) {
      if (!room.invites?.some((i) => i.uid === uid || i.fromUid === uid)) continue;
      room.invites = room.invites.filter((i) => i.uid !== uid && i.fromUid !== uid);
      persistRoom(room);
    }
  },
  track,
});
// Prijatelji (SPEC_IDENTITET tok d, §6.6; gost sa nadimkom od SPEC_PRIJATELJI_SA_STOLA R2).
registerFriendRoutes(fastify, {
  store: profileStore,
  requireUser,
  track,
  onFriendsChanged: (uids) => uids.forEach((uid) => void pushFriendCount(uid)),
  // §8: push za novi zahtjev; ponovljen zahtjev istom igraču u istoj minuti se ignoriše.
  onRequestSent: (from, toUid) =>
    notifyUser(
      toUid,
      buildFriendRequestPush({ fromNickname: from.nickname }),
      `friend_request:${from.uid}:${toUid}:${Math.floor(Date.now() / 60_000)}`,
    ),
});

/**
 * Korisnički kanal (SPEC_IDENTITET T2): socket soba `user:<uid>`, nezavisna od
 * stola — broj zahtjeva na tabu Prijatelji (D4) stiže i kad igrač nije u sobi.
 * Ne baca: kanal je udobnost, ne uslov.
 */
async function pushFriendCount(uid: string): Promise<void> {
  try {
    const incoming = (await profileStore.incomingRequestUids(uid)).length;
    io.to(`user:${uid}`).emit("user:friends", { incoming });
  } catch (err) {
    fastify.log.error(`[friends] broj zahtjeva za kanal: ${String(err).slice(0, 200)}`);
  }
}

// ---- PUSH UREĐAJI (PRD §51) ----

type PushDeviceBody = {
  token?: unknown;
  pushId?: unknown;
  tz?: unknown;
  guestId?: unknown;
  table?: unknown;
  /** SPEC_PUSH_V2: preklopka podsjetnika i mogućnosti paketa (`["reminders"]`). */
  reminders?: unknown;
  caps?: unknown;
};

/**
 * Registracija uređaja. Zove je aplikacija na svakom startu (token rotira) i
 * odmah poslije date dozvole. Odgovor nosi `pushId` — tajnu uređaja koju
 * klijent čuva i šalje umjesto tokena.
 */
fastify.post<{ Body: PushDeviceBody }>("/api/push/devices", async (request, reply) => {
  const body = request.body ?? {};
  // `uid` samo iz provjerenog tokena — polje iz tijela se ne prosljeđuje.
  const result = deviceStore.register({
    token: body.token,
    pushId: body.pushId,
    tz: body.tz,
    guestId: body.guestId,
    table: body.table,
    reminders: body.reminders,
    caps: body.caps,
    uid: (await optionalUid(request)).uid,
  });
  if (!result.ok) {
    return reply.code(400).send({ error: result.error });
  }
  return { pushId: result.pushId };
});

fastify.post<{ Body: { pushId?: unknown; table?: unknown; reminders?: unknown } }>(
  "/api/push/devices/prefs",
  async (request, reply) => {
    const body = request.body ?? {};
    if (!deviceStore.setPrefs(body.pushId, { table: body.table, reminders: body.reminders })) {
      return reply.code(404).send({ error: "Uređaj nije registrovan" });
    }
    return { success: true };
  },
);

/** T3: odjava — uređaj se odvezuje od naloga. `pushId` je tajna uređaja, pa je dovoljan. */
fastify.post<{ Body: { pushId?: unknown } }>("/api/push/devices/unbind", async (request, reply) => {
  if (!deviceStore.unbind(request.body?.pushId)) {
    return reply.code(404).send({ error: "Uređaj nije registrovan" });
  }
  return { success: true };
});

// ---- ROOMS ----

type CreateRoomBody = {
  /** Remi: kućna pravila (odluka 13). */
  remiHouse?: unknown;
  displayName?: unknown;
  playerCount?: unknown;
  targetScore?: unknown;
  /** Raub: 11 ili 21 iz podešavanja Rauba; bez polja 21 (stari klijenti, odluka 35). */
  startScore?: unknown;
  tableTheme?: unknown; // podloga stola; stari klijenti je ne šalju
  guestId?: unknown; // analitika (PostHog distinctId)
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
  game?: unknown; // "poker" | "raub"; bez polja = Žandar
};

fastify.post<{ Body: CreateRoomBody }>(
  "/api/rooms",
  async (request, reply) => {
    const body = request.body ?? {};
    const displayName = parseDisplayName(body.displayName);
    if (!displayName) {
      return reply.code(400).send({ error: "displayName je obavezan" });
    }
    const playerCount = body.playerCount;
    if (playerCount !== 2 && playerCount !== 3 && playerCount !== 4) {
      return reply
        .code(400)
        .send({ error: "playerCount mora biti 2, 3 ili 4" });
    }
    const game = parseGameId(body.game);
    if (game === "remi" && !REMI_ENABLED) return reply.code(400).send(REMI_OFF);
    if (game === "tablic" && !TABLIC_ENABLED) return reply.code(400).send(TABLIC_OFF);
    // Bela je samo 2 na 2 (spec, odluka 1).
    if (game === "bela" && playerCount !== 4) {
      return reply.code(400).send({ error: "Bela se igra u 4 igrača" });
    }
    // Tablić: 1 na 1 ili 2 na 2 (odluka 2).
    if (game === "tablic" && !parseTablicPlayerCount(playerCount)) {
      return reply.code(400).send(TABLIC_PLAYERS);
    }
    const targetScore = parseRoomTargetScore(body.targetScore, game);
    if (targetScore === null) {
      return reply.code(400).send({
        error:
          game === "bela"
            ? "targetScore mora biti 501, 701 ili 1001"
            : game === "tablic"
              ? "targetScore mora biti 51 ili 101"
              : "targetScore mora biti 11 ili 21",
      });
    }
    const identity = { ...analyticsIdentity(body), ...(await optionalUid(request)) };

    const { room, playerId, sessionToken } = await createPrivateRoom({
      displayName,
      playerCount,
      targetScore,
      tableTheme: body.tableTheme,
      identity,
      game,
      remiHouse: body.remiHouse,
    });

    return { roomId: room.id, playerId, playerSessionToken: sessionToken };
  },
);

const REMI_OFF = { error: "Remi još nije dostupan" } as const;
const TABLIC_OFF = { error: "Tablić još nije dostupan" } as const;
const TABLIC_PLAYERS = { error: "Tablić se igra u 2 ili 4 igrača" } as const;

/** Polja Remi sobe. Broj ruku ide i u `rulesConfig.targetScore` (lobi, poziv). */
function remiRoomFields(house: unknown) {
  return { game: "remi" as const, remi: null, remiHouse: parseRemiHouse(house) };
}

/**
 * Privatna soba sa hostom — dijele je „Igraj s prijateljima" (`/api/rooms`) i
 * poziv prijateljima (`/api/invites`). Nalog sjeda pod nadimkom (§6.8).
 */
async function createPrivateRoom(opts: {
  displayName: string;
  playerCount: 2 | 3 | 4;
  targetScore: number;
  tableTheme: unknown;
  identity: Pick<Player, "guestId" | "platform" | "uid" | "playRequestId" | "startScoreSource">;
  game?: GameId;
  remiHouse?: unknown;
}): Promise<{ room: LobbyRoom; playerId: string; sessionToken: string }> {
  const roomId = createRoomId();
  const playerId = createPlayerId();
  const sessionToken = createSessionToken();

  const rulesConfig = createRulesConfig(opts.playerCount);
  rulesConfig.targetScore = opts.targetScore;
  const remi = opts.game === "remi" ? remiRoomFields(opts.remiHouse) : null;
  if (remi) rulesConfig.targetScore = remi.remiHouse.hands;

  const hostPlayer: Player = {
    id: playerId,
    displayName: opts.displayName,
    seatIndex: 0,
    connectionStatus: "connected",
    isHost: true,
    consecutiveAutoPlays: 0,
    ...opts.identity,
  };
  if (opts.playerCount === 4) {
    hostPlayer.teamId = 0;
  }
  applyAccountIdentity(hostPlayer, await accountIdentityFor(profileStore, opts.identity.uid));

  const room: LobbyRoom = {
    id: roomId,
    status: "waiting",
    hostPlayerId: playerId,
    players: [hostPlayer],
    rulesConfig,
    gameState: null,
    sessionTokens: new Map([[playerId, hashToken(sessionToken)]]),
    joinRequests: new Map(),
    createdAt: Date.now(),
    tableTheme: parseTableTheme(opts.tableTheme),
    // Samo poker, raub i bela upisuju polje — Žandar sobe ostaju bajt-za-bajt kao ranije.
    ...(opts.game === "poker" ? { game: "poker" as const, poker: null } : {}),
    ...(opts.game === "raub" ? { game: "raub" as const, raub: null } : {}),
    ...(opts.game === "bela" ? { game: "bela" as const, bela: null } : {}),
    ...(opts.game === "tablic" ? { game: "tablic" as const, tablic: null } : {}),
    ...(remi ?? {}),
  };

  storeRoom(room);
  return { room, playerId, sessionToken };
}

fastify.get<{ Params: { roomId: string } }>(
  "/api/rooms/:roomId",
  async (request, reply) => {
    const { roomId } = request.params;
    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    return {
      id: room.id,
      status: room.status,
      game: parseGameId(room.game),
      isPublic: room.isPublic ?? false,
      createdAt: room.createdAt,
      // Lobi ne prikazuje vezu (connectionStatus), ostalo je isti whitelist.
      players: room.players.map((p) => {
        const { connectionStatus: _connection, ...rest } = toPublicPlayer(p);
        return rest;
      }),
      playerCount: room.rulesConfig.playerCount,
      targetScore: room.rulesConfig.targetScore,
      slotsAvailable: room.rulesConfig.playerCount - room.players.length,
      // Room-level zastavica (NE per-player isBot) — host UI prikazuje toggle.
      botFill: room.botFill ?? false,
      // Sobe od prije izbora podloge polje nemaju → podrazumijevana.
      tableTheme: parseTableTheme(room.tableTheme),
      // E3: pozvani koji još nisu sjeli — samo javno lice.
      invites: publicInvites(room, Date.now()),
      ...(room.game === "remi" ? { remiHouse: parseRemiHouse(room.remiHouse) } : {}),
    };
  },
);

// ---- JOIN REQUESTS ----

type JoinRequestBody = {
  displayName?: unknown;
  games?: unknown; // igre koje klijent zna (poker); stari klijenti ne šalju
  pushId?: unknown;
  guestId?: unknown; // analitika (PostHog distinctId)
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
};

fastify.post<{ Params: { roomId: string }; Body: JoinRequestBody }>(
  "/api/rooms/:roomId/join-request",
  async (request, reply) => {
    const { roomId } = request.params;
    const displayName = parseDisplayName(request.body?.displayName);

    if (!displayName) {
      return reply.code(400).send({ error: "displayName je obavezan" });
    }

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }

    if (needsUpdate(room, request.body.games)) {
      return reply.code(426).send(UPDATE_REQUIRED);
    }

    expireOldRequests(room);

    const pendingCount = Array.from(room.joinRequests.values()).filter(
      (r) => r.status === "pending",
    ).length;
    if (
      room.players.length + pendingCount >=
      room.rulesConfig.playerCount
    ) {
      return reply
        .code(409)
        .send({ error: "Soba je puna ili sva mjesta na čekanju" });
    }

    const requestId = createRequestId();
    const now = Date.now();
    const joinReq: JoinRequest = {
      id: requestId,
      displayName,
      status: "pending",
      createdAt: now,
      expiresAt: now + JOIN_REQUEST_TTL_MS,
      ...analyticsIdentity(request.body),
      ...(await optionalUid(request)),
    };

    // Uređaj gosta, za "ulazak je odobren" (PRD §51). Nepoznat pushId se tiho ignoriše.
    const guestDevice = deviceStore.resolve(request.body.pushId);
    if (guestDevice) joinReq.pushIdHash = guestDevice;

    room.joinRequests.set(requestId, joinReq);

    const requested = joinRequestedEvent(roomId, joinReq);
    if (requested) track(requested.distinctId, requested.event, requested.properties);

    io.to(roomId).emit("room:joinRequested", {
      requestId,
      displayName: joinReq.displayName,
      expiresAt: joinReq.expiresAt,
    });

    // Host je često van aplikacije — podijelio je link pa otišao u Viber — a
    // zahtjev živi samo JOIN_REQUEST_TTL_MS. Socket event tada niko ne vidi.
    const hostDevice = room.pushIds?.[room.hostPlayerId];
    if (hostDevice && hostDevice !== guestDevice) {
      notifyDevices(
        [hostDevice],
        buildJoinRequestPush({
          roomId,
          guestName: joinReq.displayName,
          expiresAt: joinReq.expiresAt,
          now,
        }),
        `join_request:${requestId}`,
      );
    }

    fastify.log.info(
      `→ Join request ${requestId} (${joinReq.displayName}) za sobu ${roomId}`,
    );

    return {
      requestId,
      expiresAt: joinReq.expiresAt,
    };
  },
);

fastify.get<{
  Params: { roomId: string; requestId: string };
}>(
  "/api/rooms/:roomId/join-request/:requestId",
  async (request, reply) => {
    const { roomId, requestId } = request.params;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }

    expireOldRequests(room);

    const req = room.joinRequests.get(requestId);
    if (!req) {
      return reply.code(404).send({ error: "Zahtjev ne postoji" });
    }

    if (req.status === "approved" && req.playerId && req.sessionToken) {
      return {
        status: "approved",
        playerId: req.playerId,
        sessionToken: req.sessionToken,
      };
    }
    return { status: req.status };
  },
);

/**
 * Veži uređaj za zahtjev koji već čeka (PRD §51) — gost najčešće da dozvolu
 * tek dok čeka odobrenje, poslije slanja. `requestId` zna samo gost koji je
 * zahtjev poslao, a vezuje se samo POZNAT uređaj.
 */
fastify.post<{
  Params: { roomId: string; requestId: string };
  Body: { pushId?: unknown };
}>(
  "/api/rooms/:roomId/join-request/:requestId/push",
  async (request, reply) => {
    const { roomId, requestId } = request.params;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }

    expireOldRequests(room);
    const req = room.joinRequests.get(requestId);
    if (!req) {
      return reply.code(404).send({ error: "Zahtjev ne postoji" });
    }
    if (req.status !== "pending") {
      return reply
        .code(409)
        .send({ error: `Zahtjev nije pending: ${req.status}` });
    }

    const device = deviceStore.resolve(request.body?.pushId);
    if (!device) {
      return reply.code(404).send({ error: "Uređaj nije registrovan" });
    }
    req.pushIdHash = device;

    return { success: true };
  },
);

type ApproveBody = {
  requestId: string;
  hostPlayerId: string;
  hostSessionToken: string;
};

fastify.post<{ Params: { roomId: string }; Body: ApproveBody }>(
  "/api/rooms/:roomId/approve",
  async (request, reply) => {
    const { roomId } = request.params;
    const { requestId, hostPlayerId, hostSessionToken } = request.body;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    if (!verifyToken(room, hostPlayerId, hostSessionToken)) {
      return reply.code(401).send({ error: "Nevalidan token" });
    }
    if (hostPlayerId !== room.hostPlayerId) {
      return reply.code(403).send({ error: "Nisi host" });
    }

    expireOldRequests(room);
    const req = room.joinRequests.get(requestId);
    if (!req) {
      return reply.code(404).send({ error: "Zahtjev ne postoji" });
    }
    if (req.status !== "pending") {
      return reply
        .code(409)
        .send({ error: `Zahtjev nije pending: ${req.status}` });
    }

    const admitted = await admitPlayer(room, {
      displayName: req.displayName,
      ...(req.guestId ? { guestId: req.guestId } : {}),
      ...(req.platform ? { platform: req.platform } : {}),
      ...(req.uid ? { uid: req.uid } : {}),
    });
    if (!admitted) return reply.code(409).send({ error: "Soba je puna" });
    const { playerId, sessionToken } = admitted;

    req.status = "approved";
    req.playerId = playerId;
    req.sessionToken = sessionToken;

    const approved = joinApprovedEvent(roomId, req, Date.now());
    if (approved) track(approved.distinctId, approved.event, approved.properties);

    // Uređaj iz zahtjeva prelazi na sjedište — odatle ga čita "partija počinje".
    if (req.pushIdHash) {
      room.pushIds = { ...room.pushIds, [playerId]: req.pushIdHash };
      notifyDevices(
        [req.pushIdHash],
        buildJoinApprovedPush({ roomId }),
        `join_approved:${requestId}`,
      );
    }

    persistRoom(room); // novi igrač u lobby-ju → preživi restart

    io.to(roomId).emit("room:update");
    pokerTables.startIfFull(room);
    raubTables.startIfFull(room);
    belaTables.startIfFull(room);
    remiTables.startIfFull(room);
    tablicTables.startIfFull(room);

    fastify.log.info(
      `→ Approved ${requestId} → player ${playerId} (${req.displayName})`,
    );

    return { success: true };
  },
);
// ---- POZIVI PRIJATELJA (SPEC_IDENTITET tok e, Q1) ----

/** Tihi tehnički limit (Q9): 100 poziva dnevno po nalogu. */
const inviteLimiter = new SlidingWindowLimiter(100, 24 * 60 * 60 * 1000);
setInterval(() => inviteLimiter.sweep(), 10 * 60_000).unref();
/** Jedan poziv nosi najviše ovoliko prijatelja (sto ima 4 mjesta). */
const MAX_INVITEES = 8;

type ReplyLike = { code: (status: number) => { send: (body: unknown) => unknown } };

/** Pozivi su samo između igrača sa nadimkom (nalog ili gost, prijatelji). */
async function inviteMember(
  request: { headers: { authorization?: string | undefined } },
  reply: ReplyLike,
): Promise<{ uid: string; nickname: string } | null> {
  const user = await requireUser(request, reply);
  if (!user) return null;
  // SPEC_PRIJATELJI_SA_STOLA R2: gost sa nadimkom poziva i prima pozive kao nalog.
  const profile = await profileStore.getProfile(user.uid);
  if (!profile?.nickname) {
    reply.code(403).send({ error: "Prvo izaberi nadimak", code: "nickname_required" });
    return null;
  }
  return { uid: user.uid, nickname: profile.nickname };
}

/** Prijatelji iz javnih ID-eva; ko nije prijatelj ili je blokada — tiho preskočen. */
async function invitableFriends(me: string, profileIds: unknown, now: number): Promise<RoomInvite[]> {
  if (!Array.isArray(profileIds)) return [];
  const out: RoomInvite[] = [];
  for (const id of profileIds.slice(0, MAX_INVITEES)) {
    if (typeof id !== "string") continue;
    const uid = await profileStore.uidForNickname(id.toLowerCase());
    if (!uid || uid === me || out.some((i) => i.uid === uid)) continue;
    if (!(await profileStore.areFriends(me, uid))) continue;
    if ((await profileStore.isBlocked(me, uid)) || (await profileStore.isBlocked(uid, me))) continue;
    const p = await profileStore.getProfile(uid);
    if (!p?.nickname || !p.nicknameKey) continue;
    out.push({
      uid,
      profileId: p.nicknameKey,
      nickname: p.nickname,
      ...(p.avatar ? { avatar: p.avatar } : {}),
      fromUid: me,
      createdAt: now,
    });
  }
  return out;
}

/**
 * E4: poziv stiže na korisnički kanal pozvanog; uz `push` i kao obavještenje
 * van aplikacije (§8) — samo kad je poziv NOV, ne pri ponovnoj pretplati.
 * U prvom planu push ne pravi buku (NativePush), list E4 dolazi kanalom.
 */
function sendInviteNotices(room: LobbyRoom, invites: RoomInvite[], push = false): void {
  const host = room.players.find((p) => p.isHost);
  const now = Date.now();
  for (const invite of invites) {
    const notice = noticeOf(room.id, room, invite, host?.displayName ?? "");
    io.to(`user:${invite.uid}`).emit("user:invite", notice);
    if (push) {
      notifyUser(
        invite.uid,
        buildInvitePush({ ...notice, now }),
        `invite:${room.id}:${invite.uid}:${invite.createdAt}`,
      );
    }
  }
}

/** Ponovna pretplata (povratak u aplikaciju): svi pozivi koji još važe. */
function pushPendingInvites(uid: string): void {
  const now = Date.now();
  let missed: { key: string; at: number } | null = null;
  for (const room of getAllRooms()) {
    const invite = inviteFor(room, uid, now);
    if (invite) {
      sendInviteNotices(room, [invite]);
      continue;
    }
    const lost = missedInviteFor(room, uid, now);
    if (lost && (!missed || lost.createdAt > missed.at)) {
      missed = { key: `${room.id}:${lost.createdAt}`, at: lost.createdAt };
    }
  }
  // Propušten poziv (SPEC_PUSH_V2): samo najnoviji, samo ključ — klijent ga
  // pokaže jednom i uz njega ponudi obavještenja. Bez imena i sobe u tekstu.
  if (missed) io.to(`user:${uid}`).emit("user:invite_missed", { key: missed.key });
}

type InviteBody = {
  remiHouse?: unknown;
  profileIds?: unknown;
  playerCount?: unknown;
  targetScore?: unknown;
  tableTheme?: unknown;
  guestId?: unknown;
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
  game?: unknown;
};

/** E2 → E3: nova privatna soba sa pozivima izabranim prijateljima. */
fastify.post<{ Body: InviteBody }>("/api/invites", async (request, reply) => {
  const me = await inviteMember(request, reply);
  if (!me) return reply;
  const body = request.body ?? {};
  const playerCount = body.playerCount;
  const targetScore = body.targetScore;
  if (playerCount !== 2 && playerCount !== 3 && playerCount !== 4) {
    return reply.code(400).send({ error: "playerCount mora biti 2, 3 ili 4" });
  }
  const game = parseGameId(body.game);
  if (game === "remi" && !REMI_ENABLED) return reply.code(400).send(REMI_OFF);
  if (game === "tablic" && !TABLIC_ENABLED) return reply.code(400).send(TABLIC_OFF);
  if (game === "bela" && playerCount !== 4) {
    return reply.code(400).send({ error: "Bela se igra u 4 igrača" });
  }
  if (game === "tablic" && !parseTablicPlayerCount(playerCount)) {
    return reply.code(400).send(TABLIC_PLAYERS);
  }
  // Poker nema izbor cilja; upisuje se 21 samo da `rulesConfig` ostane istog oblika.
  // Raub: 11 ili 21 (odluka 34), sve drugo 21 — `parseRoomTargetScore` ne odbija.
  if (game === "zandar" && targetScore !== 11 && targetScore !== 21) {
    return reply.code(400).send({ error: "targetScore mora biti 11 ili 21" });
  }
  const belaTarget = game === "bela" ? parseRoomTargetScore(targetScore, "bela") : null;
  if (game === "bela" && belaTarget === null) {
    return reply.code(400).send({ error: "targetScore mora biti 501, 701 ili 1001" });
  }
  const tablicTarget = game === "tablic" ? parseRoomTargetScore(targetScore, "tablic") : null;
  if (game === "tablic" && tablicTarget === null) {
    return reply.code(400).send({ error: "targetScore mora biti 51 ili 101" });
  }
  const now = Date.now();
  const invitees = await invitableFriends(me.uid, body.profileIds, now);
  if (invitees.length === 0) return reply.code(400).send({ code: "no_friends" });
  if (!inviteLimiter.tryHit(me.uid)) return reply.code(429).send({ code: "rate_limited" });

  const { room, playerId, sessionToken } = await createPrivateRoom({
    displayName: me.nickname,
    playerCount,
    targetScore:
      game === "zandar"
        ? (targetScore as number)
        : game === "raub"
          ? (parseRoomTargetScore(targetScore, "raub") ?? 21)
          : (belaTarget ?? tablicTarget ?? 21),
    tableTheme: body.tableTheme,
    identity: { ...analyticsIdentity(body), uid: me.uid },
    game,
    remiHouse: body.remiHouse,
  });
  addInvites(room, invitees);
  persistRoom(room);
  sendInviteNotices(room, invitees, true);
  const sent = friendInviteSentEvent(
    room.id,
    room,
    room.players.find((p) => p.id === playerId),
    invitees.length,
    "new_room",
  );
  if (sent) track(sent.distinctId, sent.event, sent.properties);
  return {
    roomId: room.id,
    playerId,
    playerSessionToken: sessionToken,
  };
});

/** E3 „Pozovi iz prijatelja" — samo host sobe koja čeka. */
fastify.post<{ Params: { roomId: string }; Body: { profileIds?: unknown } }>(
  "/api/rooms/:roomId/invites",
  async (request, reply) => {
    const me = await inviteMember(request, reply);
    if (!me) return reply;
    const room = getRoom(request.params.roomId);
    if (!room) return reply.code(404).send({ error: "Soba ne postoji" });
    const host = room.players.find((p) => p.id === room.hostPlayerId);
    if (host?.uid !== me.uid) return reply.code(403).send({ error: "Nisi host" });
    if (room.status !== "waiting") return reply.code(409).send({ code: "not_waiting" });
    const invitees = await invitableFriends(me.uid, request.body?.profileIds, Date.now());
    if (invitees.length === 0) return reply.code(400).send({ code: "no_friends" });
    if (!inviteLimiter.tryHit(me.uid)) return reply.code(429).send({ code: "rate_limited" });
    addInvites(room, invitees);
    persistRoom(room);
    io.to(room.id).emit("room:update");
    sendInviteNotices(room, invitees, true);
    const sent = friendInviteSentEvent(room.id, room, host, invitees.length, "lobby");
    if (sent) track(sent.distinctId, sent.event, sent.properties);
    return { invited: invitees.length };
  },
);

/** E5 Pridruži se — pravo u sobu, BEZ odobrenja hosta. Istekao poziv → 410 (F7). */
fastify.post<{
  Params: { roomId: string };
  Body: { guestId?: unknown; platform?: unknown; games?: unknown };
}>(
  "/api/invites/:roomId/accept",
  async (request, reply) => {
    const me = await inviteMember(request, reply);
    if (!me) return reply;
    const room = getRoom(request.params.roomId);
    const invite = room ? inviteFor(room, me.uid, Date.now()) : null;
    const guestIdentity = analyticsIdentity(request.body ?? {});
    const failed = (reason: "expired" | "full") => {
      const event = friendInviteFailedEvent(room ?? null, guestIdentity, reason);
      if (event) track(event.distinctId, event.event, event.properties);
      return reply.code(410).send({ code: "expired" });
    };
    if (!room || !invite) return failed("expired");
    if (needsUpdate(room, request.body?.games)) return reply.code(426).send(UPDATE_REQUIRED);
    const admitted = await admitPlayer(room, {
      displayName: me.nickname,
      ...guestIdentity,
      uid: me.uid,
    });
    if (!admitted) return failed("full");
    const accepted = friendInviteAcceptedEvent(room.id, room, guestIdentity, invite.createdAt, Date.now());
    if (accepted) track(accepted.distinctId, accepted.event, accepted.properties);
    removeInvite(room, me.uid);
    persistRoom(room);
    io.to(room.id).emit("room:update");
    pokerTables.startIfFull(room);
    raubTables.startIfFull(room);
    belaTables.startIfFull(room);
    remiTables.startIfFull(room);
    tablicTables.startIfFull(room);
    return { roomId: room.id, playerId: admitted.playerId, sessionToken: admitted.sessionToken };
  },
);

/**
 * Sjedanje čovjeka u sobu koja čeka — odobren zahtjev (`/approve`) i
 * prihvaćen poziv prijatelja (bez hosta). `null` = soba je puna.
 * Pozivalac radi persist i `room:update`.
 */
async function admitPlayer(
  room: LobbyRoom,
  who: { displayName: string } & Pick<Player, "guestId" | "platform" | "uid" | "playRequestId" | "startScoreSource">,
): Promise<{ playerId: string; sessionToken: string } | null> {
  // Nadimak naloga PRIJE provjere mjesta: od provjere do upisa nema čekanja,
  // pa dva istovremena ulaska ne mogu oba proći kroz isto slobodno mjesto.
  const account = await accountIdentityFor(profileStore, who.uid);
  // Ljudi imaju prioritet nad botovima: kad je bot-fill uključen, oslobodi
  // bot-sjedišta da bi novi čovjek mogao da uđe (kasnije se opet popuni).
  if (room.botFill) removeBotsFromRoom(room);

  if (room.players.length >= room.rulesConfig.playerCount) {
    if (room.botFill) fillSeatsWithBots(room); // vrati botove ako nije bilo mjesta
    return null;
  }

  const playerId = createPlayerId();
  const sessionToken = createSessionToken();
  const seatIndex = room.players.length;

  const newPlayer: Player = {
    id: playerId,
    displayName: who.displayName,
    seatIndex,
    connectionStatus: "connected",
    isHost: false,
    consecutiveAutoPlays: 0,
    ...(who.guestId ? { guestId: who.guestId } : {}),
    ...(who.platform ? { platform: who.platform } : {}),
    ...(who.uid ? { uid: who.uid } : {}),
  };
  if (room.rulesConfig.playerCount === 4) {
    newPlayer.teamId = seatIndex % 2;
  }
  applyAccountIdentity(newPlayer, account);

  room.players.push(newPlayer);
  room.sessionTokens.set(playerId, hashToken(sessionToken));

  // Bot-fill ON → popuni preostala prazna mjesta nazad botovima (soba ostaje puna).
  if (room.botFill) fillSeatsWithBots(room);
  return { playerId, sessionToken };
}

type KickBody = {
  playerId: string;
  hostPlayerId: string;
  hostSessionToken: string;
};

fastify.post<{ Params: { roomId: string }; Body: KickBody }>(
  "/api/rooms/:roomId/kick",
  async (request, reply) => {
    const { roomId } = request.params;
    const { playerId, hostPlayerId, hostSessionToken } = request.body;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    if (!verifyToken(room, hostPlayerId, hostSessionToken)) {
      return reply.code(401).send({ error: "Nevalidan token" });
    }
    if (hostPlayerId !== room.hostPlayerId) {
      return reply.code(403).send({ error: "Nisi host" });
    }
    if (room.status !== "waiting") {
      return reply
        .code(409)
        .send({ error: "Kick je dozvoljen samo prije start-a igre" });
    }
    if (playerId === room.hostPlayerId) {
      return reply.code(400).send({ error: "Ne možeš kick-ovati sebe" });
    }

    const target = room.players.find((p) => p.id === playerId);
    if (!target) {
      return reply.code(404).send({ error: "Igrač ne postoji" });
    }

    // Notify the kicked player via socket
    const socketsInRoom = await io.in(roomId).fetchSockets();
    for (const socket of socketsInRoom) {
      if (socket.data.playerId === playerId) {
        socket.emit("room:kicked", {
          reason: "Host te je izbacio iz sobe.",
        });
        socket.leave(roomId);
        break;
      }
    }

    // Remove from room and renumber seats
    room.players = room.players.filter((p) => p.id !== playerId);
    room.sessionTokens.delete(playerId);
    // Izbačen igrač ne smije dobiti "partija počinje" za sto na kom više ne sjedi.
    if (room.pushIds) delete room.pushIds[playerId];
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      if (room.rulesConfig.playerCount === 4) {
        p.teamId = idx % 2;
      }
    });

    // Bot-fill ON → oslobođeno mjesto se opet popuni botom.
    if (room.botFill) fillSeatsWithBots(room);

    persistRoom(room); // inače restart vrati izbačenog igrača za sto
    io.to(roomId).emit("room:update");

    fastify.log.info(
      `→ Kicked ${playerId} (${target.displayName}) from room ${roomId}`,
    );

    return { success: true };
  },
);
type RejectBody = {
  requestId: string;
  hostPlayerId: string;
  hostSessionToken: string;
};

fastify.post<{ Params: { roomId: string }; Body: RejectBody }>(
  "/api/rooms/:roomId/reject",
  async (request, reply) => {
    const { roomId } = request.params;
    const { requestId, hostPlayerId, hostSessionToken } = request.body;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    if (!verifyToken(room, hostPlayerId, hostSessionToken)) {
      return reply.code(401).send({ error: "Nevalidan token" });
    }
    if (hostPlayerId !== room.hostPlayerId) {
      return reply.code(403).send({ error: "Nisi host" });
    }

    const req = room.joinRequests.get(requestId);
    if (!req) {
      return reply.code(404).send({ error: "Zahtjev ne postoji" });
    }
    if (req.status !== "pending") {
      return reply
        .code(409)
        .send({ error: `Zahtjev nije pending: ${req.status}` });
    }

    req.status = "rejected";
    persistRoom(room); // inače restart vrati zahtjev u "pending"
    fastify.log.info(`→ Rejected ${requestId} (${req.displayName})`);

    return { success: true };
  },
);

fastify.get<{
  Params: { roomId: string };
  Querystring: { playerId: string; token: string };
}>("/api/rooms/:roomId/join-requests", async (request, reply) => {
  const { roomId } = request.params;
  const { playerId, token } = request.query;

  const room = getRoom(roomId);
  if (!room) {
    return reply.code(404).send({ error: "Soba ne postoji" });
  }
  if (!verifyToken(room, playerId, token)) {
    return reply.code(401).send({ error: "Nevalidan token" });
  }
  if (playerId !== room.hostPlayerId) {
    return reply.code(403).send({ error: "Nisi host" });
  }

  expireOldRequests(room);

  const pending = Array.from(room.joinRequests.values())
    .filter((r) => r.status === "pending")
    .map((r) => ({
      id: r.id,
      displayName: r.displayName,
      expiresAt: r.expiresAt,
    }));

  return { pending };
});

// ---- QUICK PLAY ----

type QuickPlayBody = {
  /** Remi: pravila brze igre iz podešavanja; spajaju se samo igrači istog izbora. */
  remiHouse?: unknown;
  displayName?: unknown;
  game?: unknown; // "poker" | "raub" | "bela"; bez polja = Žandar (stari klijenti)
  /** Bela: 501 ili 1001 iz Profila (od 1.5.2); bez polja 501. */
  belaTarget?: unknown;
  playerCount?: unknown;
  targetScore?: unknown;
  /** Raub: 11 ili 21 iz podešavanja Rauba; bez polja 21 (stari klijenti, odluka 35). */
  startScore?: unknown;
  tableTheme?: unknown; // podloga stola; stari klijenti je ne šalju
  guestId?: unknown; // analitika (PostHog distinctId)
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
};

fastify.post<{ Body: QuickPlayBody }>(
  "/api/quickplay",
  async (request, reply) => {
    const displayName = parseDisplayName(request.body?.displayName);
    if (!displayName) {
      return reply.code(400).send({ error: "displayName je obavezan" });
    }
    const identity = { ...analyticsIdentity(request.body), ...(await optionalUid(request)) };
    const qpGame = parseGameId(request.body.game);
    if (qpGame === "remi" && !REMI_ENABLED) return reply.code(400).send(REMI_OFF);
    if (qpGame === "tablic" && !TABLIC_ENABLED) return reply.code(400).send(TABLIC_OFF);
    if (qpGame === "poker" || qpGame === "raub" || qpGame === "bela" || qpGame === "remi" || qpGame === "tablic") {
      const raubStart = qpGame === "raub" ? parseRaubQuickStartScore(request.body.startScore) : undefined;
      const belaTarget = qpGame === "bela" ? parseBelaQuickTarget(request.body.belaTarget) : undefined;
      // Tablić brza igra: 1 na 1 ili 2 na 2 po izboru; nikad 400.
      // Bez broja (ili neispravan) → 2 na 2 (odluka 15).
      const tablicPlayers = qpGame === "tablic" ? (parseTablicPlayerCount(request.body.playerCount) ?? 4) : undefined;
      return seatGameQuickPlay(
        qpGame,
        displayName,
        request.body.tableTheme,
        identity,
        raubStart,
        belaTarget,
        request.body.remiHouse,
        tablicPlayers,
      );
    }
    // Veličinu stola i cilj bira igrač (ekran `/igraj`) — oba su korisnički unos.
    const parsed = parseQuickPlayConfig(request.body);
    if (!parsed.ok) {
      return reply.code(400).send({ error: parsed.error });
    }
    const { playerCount, targetScore, tableTheme } = parsed.config;

    const playerId = createPlayerId();
    const sessionToken = createSessionToken();
    // Nadimak naloga PRIJE traženja sobe: od `find` do `push` nema čekanja,
    // inače soba za to vrijeme krene ili se popuni (changelog 287).
    const account = await accountIdentityFor(profileStore, identity.uid);

    // Pokušaj matchmaking: nađi javnu sobu koja čeka igrače. Podloga NIJE uslov:
    // ko se pridruži, vidi sto onoga ko ga je pokrenuo.
    const existingRoom = getAllRooms().find(
      (r) =>
        r.isPublic &&
        r.status === "waiting" &&
        r.rulesConfig.playerCount === playerCount &&
        r.rulesConfig.targetScore === targetScore &&
        r.players.length < r.rulesConfig.playerCount,
    );

    if (existingRoom) {
      // Pridruži se postojećoj sobi
      const seatIndex = existingRoom.players.length;
      const newPlayer: Player = {
        id: playerId,
        displayName,
        seatIndex,
        teamId: playerCount === 4 ? seatIndex % 2 : undefined,
        connectionStatus: "connected",
        isHost: false,
        consecutiveAutoPlays: 0,
        ...identity,
      };
      applyAccountIdentity(newPlayer, account);
      existingRoom.players.push(newPlayer);
      existingRoom.sessionTokens.set(playerId, hashToken(sessionToken));
      // Puna soba se upiše kroz broadcastGameState ispod; ova linija pokriva sobu koja još čeka.
      persistRoom(existingRoom);

      io.to(existingRoom.id).emit("room:update");
      fastify.log.info(`🤝 Matched ${playerId} into room ${existingRoom.id}`);

      if (existingRoom.players.length >= existingRoom.rulesConfig.playerCount) {
        // Soba puna — pokreni odmah
        startBotGame(existingRoom);
        emitMatchStarted(existingRoom);
        await broadcastGameState(existingRoom.id);
        fastify.log.info(`▶ Room ${existingRoom.id} full, game started`);
      }

      return { roomId: existingRoom.id, playerId, playerSessionToken: sessionToken };
    }

    // Nema odgovarajuće sobe — kreiraj novu, popuni botovima i startaj odmah (§49.2 fake matching)
    const roomId = createRoomId();
    const rulesConfig = createRulesConfig(playerCount);
    rulesConfig.targetScore = targetScore;

    const humanPlayer: Player = {
      id: playerId,
      displayName,
      seatIndex: 0,
      teamId: playerCount === 4 ? 0 : undefined,
      connectionStatus: "connected",
      isHost: true,
      consecutiveAutoPlays: 0,
      ...identity,
    };
    // Prije popune botovima — T5 mora vidjeti nadimak.
    applyAccountIdentity(humanPlayer, account);

    const room: LobbyRoom = {
      id: roomId,
      status: "waiting",
      hostPlayerId: playerId,
      players: [humanPlayer],
      rulesConfig,
      gameState: null,
      sessionTokens: new Map([[playerId, hashToken(sessionToken)]]),
      joinRequests: new Map(),
      createdAt: Date.now(),
      isPublic: true,
      tableTheme,
    };

    // Bez tiera: protivnici jači, partner isti (`ZANDAR_BOT_TIERS`, 22.11.2026).
    fillSeatsWithBots(room);
    startBotGame(room);
    storeRoom(room);
    emitMatchStarted(room);

    fastify.log.info(`🎲 Quick Play room ${roomId} created and started (${playerCount}P)`);
    return { roomId, playerId, playerSessionToken: sessionToken };
  },
);

/**
 * Poker i Raub Quick Play (oba speca: „Ulazak za sto"): uvijek 4 mjesta. Igrač
 * odmah dobija sto; server do `matchWindowMs` spaja druge prave igrače iste
 * igre koji stignu, a ostala mjesta tada popunjavaju botovi.
 */
async function seatGameQuickPlay(
  game: "poker" | "raub" | "bela" | "remi" | "tablic",
  displayName: string,
  tableTheme: unknown,
  identity: Pick<Player, "guestId" | "platform" | "uid" | "playRequestId" | "startScoreSource">,
  /** Raub: od koliko se kreće (11 ili 21); spajaju se samo igrači istog izbora. */
  raubStart: number = RAUB_QUICK_START_SCORE,
  /** Bela: do koliko se igra (501 ili 1001); spajaju se samo igrači istog izbora. */
  belaTarget: number = 501,
  /** Remi: kućna pravila; spajaju se samo igrači istog izbora (odluka 13). */
  remiHouse: unknown = null,
  /** Tablić: 2 ili 4 mjesta (podrazumijevano 4, odluka 15); spajaju se samo igrači istog izbora. */
  tablicPlayers: 2 | 4 = 4,
): Promise<{ roomId: string; playerId: string; playerSessionToken: string }> {
  const playerId = createPlayerId();
  const sessionToken = createSessionToken();
  const now = Date.now();
  const seat = (seatIndex: number, isHost: boolean): Player => ({
    id: playerId,
    displayName,
    seatIndex,
    connectionStatus: "connected",
    isHost,
    consecutiveAutoPlays: 0,
    ...identity,
  });

  // Nadimak naloga PRIJE traženja stola. Čekanje između `find` i `push`
  // (Firestore, do 1,5 s) je puštalo igrača kao petog u sto koji je za to
  // vrijeme krenuo sa botovima: bez mjesta u partiji, bez karata (prijava
  // 20261210-133317, changelog 287).
  const account = await accountIdentityFor(profileStore, identity.uid);

  const tables =
    game === "poker"
      ? pokerTables
      : game === "raub"
        ? raubTables
        : game === "remi"
          ? remiTables
          : game === "tablic"
            ? tablicTables
            : belaTables;
  const seats = game === "tablic" ? tablicPlayers : 4;
  const remi = game === "remi" ? remiRoomFields(remiHouse) : null;
  const open = getAllRooms().find(
    (r) =>
      r.game === game &&
      r.isPublic &&
      r.status === "waiting" &&
      (r.matchingUntil ?? 0) > now &&
      r.players.length < r.rulesConfig.playerCount &&
      (game !== "raub" || r.rulesConfig.targetScore === raubStart) &&
      (game !== "bela" || belaTargetFor(r) === belaTarget) &&
      r.rulesConfig.playerCount === seats &&
      (!remi || remiHouseKey(parseRemiHouse(r.remiHouse)) === remiHouseKey(remi.remiHouse)),
  );
  if (open) {
    // Isti igrač ponovo (dupli „Novi sto"): isto sjedište, ne drugo za istim stolom.
    const mine = seatOfSameRequester(open.players, identity);
    if (mine) {
      let token = pendingSeatTokens.get(open.id, mine.id, now);
      if (!token) {
        // Token nije u memoriji (restart u prozoru): novi za isto sjedište.
        token = createSessionToken();
        open.sessionTokens.set(mine.id, hashToken(token));
        persistRoom(open);
      }
      fastify.log.info(`🔁 ${game}: ${mine.id} ponovo traži sto, ostaje u ${open.id}`);
      return { roomId: open.id, playerId: mine.id, playerSessionToken: token };
    }
    const player = seat(open.players.length, false);
    applyAccountIdentity(player, account);
    open.players.push(player);
    open.sessionTokens.set(playerId, hashToken(sessionToken));
    pendingSeatTokens.remember(open.id, playerId, sessionToken, open.matchingUntil ?? now, now);
    io.to(open.id).emit("room:update");
    fastify.log.info(`🤝 ${game}: ${playerId} spojen u sto ${open.id}`);
    if (!tables.startIfFull(open)) persistRoom(open);
    return { roomId: open.id, playerId, playerSessionToken: sessionToken };
  }

  const host = seat(0, true);
  applyAccountIdentity(host, account);
  const rulesConfig = createRulesConfig(seats);
  // Tablić brza igra je uvijek do 51 (odluka 3); `tablicTargetFor` to drži.
  if (game === "tablic") rulesConfig.targetScore = TABLIC_QUICKPLAY_TARGET;
  // Raub brza igra: izbor iz podešavanja, podrazumijevano 21 (odluka 35);
  // `RaubTables.start` čita cilj iz sobe.
  if (game === "raub") rulesConfig.targetScore = raubStart;
  // Bela: izbor iz Profila (od 1.5.2); `belaTargetFor` čita cilj iz sobe.
  if (game === "bela") rulesConfig.targetScore = belaTarget;
  if (remi) rulesConfig.targetScore = remi.remiHouse.hands;
  const room: LobbyRoom = {
    id: createRoomId(),
    status: "waiting",
    hostPlayerId: playerId,
    players: [host],
    rulesConfig,
    gameState: null,
    sessionTokens: new Map([[playerId, hashToken(sessionToken)]]),
    joinRequests: new Map(),
    createdAt: now,
    isPublic: true,
    tableTheme: parseTableTheme(tableTheme),
    ...(game === "poker"
      ? { game: "poker" as const, poker: null }
      : game === "raub"
        ? { game: "raub" as const, raub: null }
        : game === "tablic"
          ? { game: "tablic" as const, tablic: null }
          : (remi ?? { game: "bela" as const, bela: null })),
  };
  storeRoom(room);
  tables.openMatching(room);
  pendingSeatTokens.remember(room.id, playerId, sessionToken, room.matchingUntil ?? now, now);
  fastify.log.info(`🃏 ${game} Quick Play ${room.id}: čeka prave igrače`);
  return { roomId: room.id, playerId, playerSessionToken: sessionToken };
}

// Single-player endpoint uklonjen u v3.2 — Quick Play sa lakim botovima je dovoljan (§37.5)

// ---- START GAME ----

type StartBody = {
  playerId: string;
  sessionToken: string;
};

fastify.post<{ Params: { roomId: string }; Body: StartBody }>(
  "/api/rooms/:roomId/start",
  async (request, reply) => {
    const { roomId } = request.params;
    const { playerId, sessionToken } = request.body;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    if (!verifyToken(room, playerId, sessionToken)) {
      return reply.code(401).send({ error: "Nevalidan token" });
    }
    if (playerId !== room.hostPlayerId) {
      return reply
        .code(403)
        .send({ error: "Samo host može pokrenuti igru" });
    }
    if (room.status !== "waiting") {
      return reply
        .code(409)
        .send({ error: "Igra je već pokrenuta ili završena" });
    }
    if (room.players.length !== room.rulesConfig.playerCount) {
      return reply.code(409).send({
        error: `Treba ${room.rulesConfig.playerCount} igrača (ima ${room.players.length})`,
      });
    }

    if (
      room.game === "poker" ||
      room.game === "raub" ||
      room.game === "bela" ||
      room.game === "remi" ||
      room.game === "tablic"
    ) {
      if (room.game === "poker") pokerTables.start(room);
      else if (room.game === "raub") raubTables.start(room);
      else if (room.game === "remi") remiTables.start(room);
      else if (room.game === "tablic") tablicTables.start(room);
      else belaTables.start(room);
      notifyDevices(
        gameStartRecipients(room),
        buildGameStartedPush({ roomId }),
        `game_started:${room.poker?.matchId ?? room.raub?.matchId ?? room.bela?.matchId ?? room.remi?.matchId ?? room.tablic?.matchId ?? roomId}`,
      );
      return { success: true };
    }

    const gameState = createInitialGameState({
      roomId,
      matchId: roomId,
      players: room.players,
      dealerPlayerId: room.hostPlayerId,
      rulesConfig: room.rulesConfig,
    });

    room.gameState = gameState;
    room.status = "playing";

    // Igrači u lobiju su možda van aplikacije, a turn timer kreće odmah (PRD §51).
    notifyDevices(
      gameStartRecipients(room),
      buildGameStartedPush({ roomId }),
      `game_started:${gameState.matchId}`,
    );
    emitMatchStarted(room);

    await broadcastGameState(roomId);
    fastify.log.info(`→ Game started in room ${roomId}`);

    return { success: true };
  },
);

// ---- HOST BOT-FILL (C3) ----

type BotFillBody = {
  playerId: string;
  sessionToken: string;
  enabled: boolean;
};

fastify.post<{ Params: { roomId: string }; Body: BotFillBody }>(
  "/api/rooms/:roomId/bot-fill",
  async (request, reply) => {
    const { roomId } = request.params;
    const { playerId, sessionToken, enabled } = request.body;

    const room = getRoom(roomId);
    if (!room) {
      return reply.code(404).send({ error: "Soba ne postoji" });
    }
    if (!verifyToken(room, playerId, sessionToken)) {
      return reply.code(401).send({ error: "Nevalidan token" });
    }
    if (playerId !== room.hostPlayerId) {
      return reply.code(403).send({ error: "Samo host može popuniti botovima" });
    }
    if (room.status !== "waiting") {
      return reply
        .code(409)
        .send({ error: "Bot-fill je dozvoljen samo prije start-a igre" });
    }

    // Uvijek kreni od čistih (samo ljudi) sjedišta pa popuni ako je uključeno —
    // ljudi imaju prioritet, botovi popunjavaju ostatak.
    removeBotsFromRoom(room);
    if (enabled) fillSeatsWithBots(room);
    room.botFill = enabled;

    persistRoom(room);
    io.to(roomId).emit("room:update");
    // Poker i Raub: kreator popuni prazna mjesta botovima i meč odmah kreće (spec).
    pokerTables.startIfFull(room);
    raubTables.startIfFull(room);
    belaTables.startIfFull(room);
    remiTables.startIfFull(room);
    tablicTables.startIfFull(room);

    fastify.log.info(
      `→ Bot-fill ${enabled ? "ON" : "OFF"} room ${roomId} (${room.players.length}/${room.rulesConfig.playerCount})`,
    );

    return { success: true, botFill: enabled, players: room.players.length };
  },
);

// ---- PRIJAVE ZA OBAVJEŠTENJE (buduće igre) ----

/**
 * Prvi neautentifikovan upis na serveru, pa jedini sa rate-limitom. Limiti su
 * široki namjerno: mobilni operateri drže mnogo korisnika iza jedne IP adrese
 * (CGNAT), pa bi uzak limit po IP-u blokirao stvarne ljude.
 */
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const signupIpLimiter = new SlidingWindowLimiter(30, SIGNUP_WINDOW_MS);
const signupGuestLimiter = new SlidingWindowLimiter(10, SIGNUP_WINDOW_MS);
setInterval(() => {
  signupIpLimiter.sweep();
  signupGuestLimiter.sweep();
}, 10 * 60 * 1000).unref();

type SignupBody = {
  game?: unknown;
  email?: unknown;
  consentTextId?: unknown;
  guestId?: unknown;
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
  source?: unknown;
};

fastify.post<{ Body: SignupBody | null }>("/api/signups", async (request, reply) => {
  const body = request.body ?? {};
  const guestId =
    typeof body.guestId === "string" && body.guestId.length <= 64 ? body.guestId : undefined;

  if (!signupIpLimiter.tryHit(request.ip) || (guestId && !signupGuestLimiter.tryHit(guestId))) {
    return reply.code(429).send({ error: "Previše pokušaja. Pokušaj ponovo kasnije." });
  }
  const parsed = parseSignup(body);
  if (!parsed.ok) {
    return reply.code(400).send({ error: parsed.error });
  }

  const now = Date.now();
  const { created } = await saveSignup({ ...parsed.input, consentedAt: now, createdAt: now });

  // ⚠ E-adresa NIKAD u log ni u analitiku. Ponovljena prijava ne šalje događaj.
  if (created) {
    track(guestId, "signup_succeeded", {
      game: parsed.input.game,
      platform: parsePlatform(body.platform) ?? "web",
    });
    fastify.log.info(`✉ Nova prijava za ${parsed.input.game}`);
  }
  return { created };
});

registerSignupListRoute(fastify);

/** Izvoz prijava za ručnu analizu: `curl -H "Authorization: Bearer $ADMIN_TOKEN"`. */
fastify.get("/api/signups/export", async (request, reply) => {
  if (!isAdmin(request.headers.authorization)) {
    return reply.callNotFound();
  }
  return reply
    .header("content-type", "text/csv; charset=utf-8")
    .header("content-disposition", 'attachment; filename="prijave.csv"')
    .header("cache-control", "no-store")
    .send(signupsToCsv(await listSignups()));
});

/**
 * Brisanje na zahtjev igrača (politika privatnosti → „Tvoja prava i brisanje"):
 * sve prijave jedne adrese, za sve igre.
 * `curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d '{"email":"…"}'`
 * Isti token i isti 404 kao export.
 */
fastify.delete<{ Body: { email?: unknown } | null }>("/api/signups", async (request, reply) => {
  if (!isAdmin(request.headers.authorization)) {
    return reply.callNotFound();
  }
  const email = normalizeEmail(request.body?.email);
  if (!email) {
    return reply.code(400).send({ error: "Neispravna e-adresa" });
  }
  return { removed: await removeSignupsForEmail(email) };
});

/** Politika privatnosti: prijava se briše najkasnije 24 mjeseca od upisa. */
function sweepSignups(): void {
  sweepExpiredSignups()
    .then((n) => {
      if (n > 0) fastify.log.info(`🧹 Obrisano ${n} isteklih prijava`);
    })
    .catch((err) => fastify.log.error(`Istek prijava nije uspio: ${err}`));
}
sweepSignups();
setInterval(sweepSignups, 24 * 60 * 60 * 1000).unref();

// ---- „VRATI SE ZA STO" (QA 10-24 P2) ----

/**
 * Početna pita svakih ~15 s dok je vidljiva, pa je limit širok: iza jedne IP
 * adrese mobilnog operatera (CGNAT) stoje mnogi igrači.
 */
const activeTableLimiter = new SlidingWindowLimiter(2000, 10 * 60 * 1000);
setInterval(() => activeTableLimiter.sweep(), 10 * 60 * 1000).unref();

registerActiveTableRoutes(fastify, {
  rooms: getAllRooms,
  getRoom,
  verifiedUid: async (authorization) => {
    const token = bearerToken(authorization);
    if (!token) return null;
    const result = await idTokens.verify(token);
    return result.ok ? result.user.uid : null;
  },
  onClaim: async (room, playerId) => {
    // Stari uređaj više nema važeći ključ: socket tog sjedišta izlazi sa stola,
    // a klijent briše ključ i ide na početnu (`room:seat_moved`).
    for (const socket of await io.in(room.id).fetchSockets()) {
      if (socket.data.playerId !== playerId) continue;
      socket.emit("room:seat_moved", { roomId: room.id });
      socket.leave(room.id);
      delete socket.data.roomId;
      delete socket.data.playerId;
    }
    persistRoom(room);
    fastify.log.info(`📱 Sjedište ${playerId} u ${room.id} prešlo na drugi uređaj`);
  },
  leaveSeat,
  limiter: activeTableLimiter,
});

// ---- UTISCI („Pošalji utisak") ----

registerFeedbackRoutes(fastify, {
  mailer,
  to: () => process.env.FEEDBACK_TO || undefined,
  // Nalog je samo dopuna utiska: pokvaren ili istekao token = poruka gosta, ne greška.
  resolveUser: async (authorization) => {
    const result = await idTokens.verify(bearerToken(authorization));
    if (!result.ok) return null;
    const profile = await profileStore.getProfile(result.user.uid).catch(() => null);
    return {
      uid: result.user.uid,
      ...(profile?.nickname ? { nickname: profile.nickname } : {}),
      // Adresa naloga iz PROVJERENOG tokena — za utisak o ligi (feedback.ts).
      ...(!result.user.anonymous && result.user.email ? { email: result.user.email } : {}),
    };
  },
  track: (guestId, props) => track(guestId, "feedback_sent", props),
  log: { info: (msg) => fastify.log.info(msg), error: (msg) => fastify.log.error(msg) },
});
fastify.log.info(
  mailer.enabled && process.env.FEEDBACK_TO ? "💬 Utisci: e-pošta uključena" : "💬 Utisci: samo disk (nema RESEND_API_KEY/FEEDBACK_TO)",
);

/** Politika privatnosti: utisak se na serveru briše 12 mjeseci od slanja. */
function sweepFeedback(): void {
  sweepExpiredFeedback()
    .then((n) => {
      if (n > 0) fastify.log.info(`🧹 Obrisano ${n} isteklih utisaka`);
    })
    .catch((err) => fastify.log.error(`Istek utisaka nije uspio: ${err}`));
}
sweepFeedback();
setInterval(sweepFeedback, 24 * 60 * 60 * 1000).unref();

// ---- SOCKET.IO ----

await fastify.ready();

const io = new SocketIOServer(fastify.server, {
  cors: {
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
  },
});

const lastReactionAt = new Map<string, number>();

// ---- TURN TIMERS ----
// Mapa roomId → timeout handle. Reset-uje se na svakom broadcast-u stanja.
const turnTimers = new Map<string, NodeJS.Timeout>();
// Mapa roomId → timestamp kad ističe turn (za client UI)
const turnDeadlines = new Map<string, number>();

// ---- PREKID PARTIJE (PRD v2 §32) ----
// playerId → timeout. Grace period: partija JOŠ NE staje, samo indikator na
// sjedištu. Tek po isteku ide pauza (ili odmah prekid ako nema drugog čovjeka).
const disconnectTimers = new Map<string, NodeJS.Timeout>();
// roomId → timeout. Pauza i glasanje su stanje SOBE, ne igrača — dvoje ljudi
// može otpasti a pauza je jedna.
const pauseTimers = new Map<string, NodeJS.Timeout>();

/**
 * Trajanja iz PRD §32. Override kroz env postoji zbog testiranja: pun tok na
 * default vrijednostima traje 3.5 minuta po prolazu, što ručnu provjeru čini
 * neupotrebljivom.
 */
const ms = (name: string, fallback: number): number => {
  const raw = process.env[name];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const GRACE_MS = ms("GRACE_MS", 30 * 1000);
/** Rezultat ruke je predah: toliko još čeka sto bez ijednog povezanog čovjeka. */
const HAND_END_GRACE_MS = ms("HAND_END_GRACE_MS", 10 * 60 * 1000);
const PAUSE_MS = ms("PAUSE_MS", 2 * 60 * 1000);
const VOTE_MS = ms("VOTE_MS", 60 * 1000);
const WAIT_EXTENSION_MS = ms("WAIT_EXTENSION_MS", 5 * 60 * 1000);
/** Koliko čekamo ispiranje pri gašenju prije nego svejedno izađemo. */
const SHUTDOWN_FLUSH_MS = ms("SHUTDOWN_FLUSH_MS", 3000);

// ---- POKER (docs/poker-spec.md) ----
const pokerTables = new PokerTables({
  getRoom,
  socketsIn: (roomId) => io.in(roomId).fetchSockets(),
  persist: persistRoom,
  fillBots: (room) => fillSeatsWithBots(room, 2),
  log: { info: (m) => fastify.log.info(m), error: (m) => fastify.log.error(m) },
  timing: {
    turnMs: ms("POKER_TURN_MS", DEFAULT_POKER_CONFIG.turnTimeoutSeconds * 1000),
    graceMs: ms("POKER_GRACE_MS", DEFAULT_POKER_CONFIG.disconnectGraceSeconds * 1000),
    handPauseMs: ms("POKER_HAND_PAUSE_MS", 2500),
    showdownPauseMs: ms("POKER_SHOWDOWN_PAUSE_MS", 5000),
    autoActMs: ms("POKER_AUTO_ACT_MS", 1200),
    matchWindowMs: ms("POKER_MATCH_WINDOW_MS", 2000), // spec: „do 3 s", a cilj je prva ruka < 3 s od klika
    // Vrijeme za animacije (POKER_PACE), u procentima: 130 = 30% sporije, 50 = upola brže.
    paceScale: ms("POKER_PACE_PERCENT", 100) / 100,
  },
  onMatchStarted: (room) => emitMatchStarted(room),
  onMatchEnded: (room, reason) => emitMatchEnded(room, reason),
});

// ---- RAUB (docs/raub-spec.md) ----
// Pauza i glasanje imaju iste rokove kao Žandar (odluka 3); potez je 15 s.
const raubTables = new RaubTables({
  getRoom,
  socketsIn: (roomId) => io.in(roomId).fetchSockets(),
  persist: persistRoom,
  fillBots: (room) => fillSeatsWithBots(room, 2),
  emitToRoom: (roomId, event, payload) => io.to(roomId).emit(event, payload),
  log: { info: (m) => fastify.log.info(m), error: (m) => fastify.log.error(m) },
  timing: {
    turnMs: ms("RAUB_TURN_MS", DEFAULT_RAUB_RULES.turnTimeoutSeconds * 1000),
    graceMs: GRACE_MS,
    handEndGraceMs: HAND_END_GRACE_MS,
    pauseMs: PAUSE_MS,
    voteMs: VOTE_MS,
    waitExtensionMs: WAIT_EXTENSION_MS,
    matchWindowMs: ms("RAUB_MATCH_WINDOW_MS", 2000),
  },
  onTelemetry: (capture) => { if (RAUB_TELEMETRY) sendCaptures([capture]); },
  onMatchStarted: (room) => emitMatchStarted(room),
  onMatchEnded: (room, reason, extra) => emitMatchEnded(room, reason, extra),
});

// ---- BELA (docs/bela-spec.md) ----
// Pauza i glasanje kao Žandar i Raub; potez 25 s (spec), Quick Play prozor kao Raub.
const belaTables = new BelaTables({
  getRoom,
  socketsIn: (roomId) => io.in(roomId).fetchSockets(),
  persist: persistRoom,
  fillBots: (room) => fillSeatsWithBots(room, 2),
  emitToRoom: (roomId, event, payload) => io.to(roomId).emit(event, payload),
  log: { info: (m) => fastify.log.info(m), error: (m) => fastify.log.error(m) },
  timing: {
    turnMs: ms("BELA_TURN_MS", DEFAULT_BELA_RULES.turnTimeoutSeconds * 1000),
    graceMs: GRACE_MS,
    handEndGraceMs: HAND_END_GRACE_MS,
    pauseMs: PAUSE_MS,
    voteMs: VOTE_MS,
    waitExtensionMs: WAIT_EXTENSION_MS,
    matchWindowMs: ms("BELA_MATCH_WINDOW_MS", 2000),
  },
  onMatchStarted: (room) => emitMatchStarted(room),
  onMatchEnded: (room, reason, extra) => emitMatchEnded(room, reason, extra),
});

// ---- REMI (docs/remi-spec.md) ----
// Tempo prikaza: REMI_PACE_PERCENT (150 = 50 % sporije) i REMI_PACE_JSON
// ({"meldMs":1200}); klijent ga dobija u svakom stanju, pa važi i bez novog paketa.
function remiPaceFromEnv() {
  let overrides: unknown = {};
  try {
    overrides = JSON.parse(process.env.REMI_PACE_JSON || "{}");
  } catch {
    console.error("[remi] REMI_PACE_JSON nije ispravan JSON — koristi se podrazumijevan tempo");
  }
  return resolveRemiPace(ms("REMI_PACE_PERCENT", 100), overrides);
}
const remiTables = new RemiTables({
  getRoom,
  socketsIn: (roomId) => io.in(roomId).fetchSockets(),
  persist: persistRoom,
  fillBots: (room) => fillSeatsWithBots(room, 2),
  emitToRoom: (roomId, event, payload) => io.to(roomId).emit(event, payload),
  log: { info: (m) => fastify.log.info(m), error: (m) => fastify.log.error(m) },
  timing: {
    turnMs: ms("REMI_TURN_MS", DEFAULT_REMI_RULES.turnTimeoutSeconds * 1000),
    pace: remiPaceFromEnv(),
    graceMs: GRACE_MS,
    handEndGraceMs: HAND_END_GRACE_MS,
    pauseMs: PAUSE_MS,
    voteMs: VOTE_MS,
    waitExtensionMs: WAIT_EXTENSION_MS,
    matchWindowMs: ms("REMI_MATCH_WINDOW_MS", 2000),
  },
  onMatchStarted: (room) => emitMatchStarted(room),
  onMatchEnded: (room, reason, extra) => emitMatchEnded(room, reason, extra),
});

// ---- TABLIĆ (docs/tablic-spec.md) ----
// Tempo prikaza kao Remi: TABLIC_PACE_PERCENT (150 = 50 % sporije) i
// TABLIC_PACE_JSON ({"tablaMs":1600}); klijent ga dobija u svakom stanju.
function tablicPaceFromEnv() {
  let overrides: unknown = {};
  try {
    overrides = JSON.parse(process.env.TABLIC_PACE_JSON || "{}");
  } catch {
    console.error("[tablic] TABLIC_PACE_JSON nije ispravan JSON — koristi se podrazumijevan tempo");
  }
  return resolveTablicPace(ms("TABLIC_PACE_PERCENT", 100), overrides);
}
const tablicTables = new TablicTables({
  getRoom,
  socketsIn: (roomId) => io.in(roomId).fetchSockets(),
  persist: persistRoom,
  fillBots: (room) => fillSeatsWithBots(room, 2),
  emitToRoom: (roomId, event, payload) => io.to(roomId).emit(event, payload),
  log: { info: (m) => fastify.log.info(m), error: (m) => fastify.log.error(m) },
  timing: {
    turnMs: ms("TABLIC_TURN_MS", DEFAULT_TABLIC_RULES.turnTimeoutSeconds * 1000),
    pace: tablicPaceFromEnv(),
    graceMs: GRACE_MS,
    handEndGraceMs: HAND_END_GRACE_MS,
    pauseMs: PAUSE_MS,
    voteMs: VOTE_MS,
    waitExtensionMs: WAIT_EXTENSION_MS,
    matchWindowMs: ms("TABLIC_MATCH_WINDOW_MS", 2000),
  },
  onMatchStarted: (room) => emitMatchStarted(room),
  onMatchEnded: (room, reason, extra) => emitMatchEnded(room, reason, extra),
});

// ---- BOT MOVE TIMERS ----
// roomId → timeout. Kad je bot na potezu, server interno odigra potez.
const botMoveTimers = new Map<string, NodeJS.Timeout>();

// Kašnjenje bot poteza po situaciji i tieru (§41.1). Globalni okviri:
//   firstMove 2.4–4s, normal 2–5.6s, lastCard 1.2–2s — randomizirano unutar benda.
// 29.11.2026: sve × 0,8 (odluka vlasnika, „botovi 20 % brži"; prije 3–5 / 2.5–7 / 1.5–2.5 s).
// Tier zadržava "ličnost": tier 1 = impulsivan (brži kraj), tier 3 = promišljen
// (sporiji kraj), uvijek unutar globalnih okvira. Bot upisuje timing u snapshot,
// pa hidrirane sobe zadržavaju staru brzinu do kraja partije.
const BOT_MOVE_TIMING: Record<BotSkillTier, BotMoveTiming> = {
  1: {
    firstMove: { minMs: 2400, maxMs: 3200 },
    normal:    { minMs: 2000, maxMs: 4000 },
    lastCard:  { minMs: 1200, maxMs: 1600 },
  },
  2: {
    firstMove: { minMs: 2640, maxMs: 3600 },
    normal:    { minMs: 2400, maxMs: 4800 },
    lastCard:  { minMs: 1280, maxMs: 1760 },
  },
  3: {
    firstMove: { minMs: 3040, maxMs: 4000 },
    normal:    { minMs: 2800, maxMs: 5600 },
    lastCard:  { minMs: 1440, maxMs: 2000 },
  },
};

function clearBotTimer(roomId: string): void {
  const t = botMoveTimers.get(roomId);
  if (t) { clearTimeout(t); botMoveTimers.delete(roomId); }
}

function scheduleBotMove(roomId: string): void {
  if (botMoveTimers.has(roomId)) return; // već zakazan
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const pid = room.gameState.currentPlayerId;
  const player = room.gameState.players.find((p) => p.id === pid);
  if (!player?.isBot || !player.botProfile) return;

  // Tolerantno na stari, perzistirani oblik timing-a ({minMs,maxMs}) — sobe koje su
  // preživjele restart preko promjene oblika nemaju firstMove/normal/lastCard bendove.
  // Fallback na svježu tabelu po tieru da scheduleBotMove NIKAD ne baci (inače bot
  // zaglavi: rok je postavljen, a potez se ne zakaže).
  const timing =
    player.botProfile.timing?.normal != null
      ? player.botProfile.timing
      : BOT_MOVE_TIMING[player.botProfile.tier] ?? BOT_MOVE_TIMING[2];

  const handSize = room.gameState.hands[pid]?.length ?? 4;
  // Prvi potez nakon (re)dijeljenja: svi igrači imaju pune ruke (niko još nije
  // odigrao iz svježe podijeljene grupe) → botu treba malo da sagleda novi sto.
  const cardsPerDeal = room.gameState.rulesConfig.cardsPerDeal;
  const isFirstMoveOfDeal = room.gameState.players.every(
    (p) => (room.gameState!.hands[p.id]?.length ?? 0) === cardsPerDeal,
  );

  // Izbor benda po situaciji (§41.1). 1 karta ima prioritet — odluka je trivijalna.
  const band =
    handSize <= 1 ? timing.lastCard
    : isFirstMoveOfDeal ? timing.firstMove
    : timing.normal;

  const delay = band.minMs + Math.random() * (band.maxMs - band.minMs);
  const timer = setTimeout(() => void driveBotTurn(roomId), delay);
  botMoveTimers.set(roomId, timer);
}

async function driveBotTurn(roomId: string): Promise<void> {
  botMoveTimers.delete(roomId);
  const room = getRoom(roomId);
  if (!room?.gameState || room.gameState.phase !== "playing") return;

  const pid = room.gameState.currentPlayerId;
  const player = room.gameState.players.find((p) => p.id === pid);
  if (!player?.isBot || !player.botProfile) return;

  try {
    const config = DEFAULT_BOT_CONFIGS[player.botProfile.tier]!;
    const { cardId, selectedCaptureCardIds } = selectBotMove(
      room.gameState,
      pid,
      config,
    );
    applyMove(room.gameState, {
      roomId,
      playerId: pid,
      cardId,
      selectedCaptureCardIds,
      clientMoveId: `bot-${room.gameState.stateVersion}`,
      clientKnownStateVersion: room.gameState.stateVersion,
    });
    fastify.log.info(`🤖 Bot ${pid} (${player.displayName}) played ${cardId}`);

    // Reakcija na vlastiti potez (§41.2)
    const lastMove = room.gameState.moveHistory.at(-1);
    if (lastMove) {
      scheduleBotReaction(roomId, pid, player.botProfile.reactionProbability, lastMove.capturedCards, lastMove.playedCard);
    }

    await broadcastGameState(roomId);
  } catch (err) {
    // Bot potez pao (npr. neočekivan state) — NE smije zaglaviti partiju jer bot
    // nema AFK timeout. Odigraj fallback auto-play (garantovano legalan) i rebroadcast.
    fastify.log.error(`Bot move failed in room ${roomId}: ${err} — autoplay fallback`);
    try {
      autoPlay(room.gameState);
      await broadcastGameState(roomId);
    } catch (err2) {
      fastify.log.error(`Bot autoplay fallback also failed in room ${roomId}: ${err2}`);
    }
  }
}

// ---- BOT REACTIONS (§41.2) ----

const BOT_REACTION_COOLDOWN_MS = 2000;

/**
 * Emituje reakciju jednog bota uz malo kašnjenje (da ne bude instant nakon poteza).
 * Poštuje isti 2s cooldown kao i ljudske reakcije.
 */
function emitBotReaction(
  roomId: string,
  botPlayerId: string,
  reactionType: string,
  delayMs = 600,
): void {
  const now = Date.now();
  const last = lastReactionAt.get(botPlayerId) ?? 0;
  if (now - last < BOT_REACTION_COOLDOWN_MS) return;
  lastReactionAt.set(botPlayerId, now + delayMs);

  setTimeout(() => {
    io.to(roomId).emit("game:reaction", {
      playerId: botPlayerId,
      type: reactionType,
      timestamp: Date.now(),
    });
  }, delayMs);
}

/**
 * Odlučuje da li i kako bot reaguje na vlastiti potez (§41.2):
 * - J sweep → 😮/🔥
 * - Kupio 2♣ ili 10♦ → 🔥
 * - Random (mala šansa) → 😂/🤔
 */
function scheduleBotReaction(
  roomId: string,
  botPlayerId: string,
  reactionProbability: number,
  capturedCards: import("@zandar/shared-types").Card[],
  playedCard: import("@zandar/shared-types").Card,
): void {
  const rand = Math.random();

  // J sweep
  if (playedCard.rank === "J" && capturedCards.length >= 2) {
    if (rand < reactionProbability * 2) {
      emitBotReaction(roomId, botPlayerId, rand < 0.5 ? "wow" : "fire");
      return;
    }
  }

  // Kupio 2♣ ili 10♦
  const gotBonus = capturedCards.some(
    (c) => c.id === "clubs-2" || c.id === "diamonds-10",
  );
  if (gotBonus && rand < reactionProbability) {
    emitBotReaction(roomId, botPlayerId, "fire");
    return;
  }

  // Nasumična reakcija (niska vjerovatnoća)
  if (rand < reactionProbability * 0.3) {
    emitBotReaction(roomId, botPlayerId, rand < 0.5 ? "laugh" : "thinking", 1200);
  }
}

/**
 * Bot gleda potez protivnika i reaguje (§41.2):
 * - Protivnik kupio 2♣ ili 10♦ → 😭
 * - Protivnik kupio puno karata (≥ 4) → 🙌
 */
function scheduleBotWatchReaction(
  roomId: string,
  capturedCards: import("@zandar/shared-types").Card[],
): void {
  const room = getRoom(roomId);
  if (!room?.gameState) return;

  const bots = room.gameState.players.filter((p) => p.isBot && p.botProfile);
  if (bots.length === 0) return;

  const lostBonus = capturedCards.some(
    (c) => c.id === "clubs-2" || c.id === "diamonds-10",
  );
  const bigCapture = capturedCards.length >= 4;

  if (!lostBonus && !bigCapture) return;

  // Nasumično jedan bot reaguje
  const reactor = bots[Math.floor(Math.random() * bots.length)]!;
  const prob = reactor.botProfile!.reactionProbability;

  if (lostBonus && Math.random() < prob * 1.5) {
    emitBotReaction(roomId, reactor.id, "cry", 800);
  } else if (bigCapture && Math.random() < prob) {
    emitBotReaction(roomId, reactor.id, "clap", 800);
  }
}

// ---- BOT HELPERS ----

/**
 * Popunjava prazna mjesta botovima. Bez `tier`-a, Žandar sto bira tier po mjestu
 * (`zandarBotTier`: protivnici jači, partner isti — `ZANDAR_BOT_TIERS`), a tempo
 * ostaje tier `timingTier`. Poker/Raub/Bela prosljeđuju tier eksplicitno (njihovi
 * botovi ga ne koriste za odluke).
 */
function fillSeatsWithBots(
  room: LobbyRoom,
  tier?: BotSkillTier,
): void {
  const slots = room.rulesConfig.playerCount - room.players.length;
  if (slots <= 0) return;

  const teams = room.rulesConfig.playerCount === 4;
  const humanTeams = new Set(
    room.players.filter((p) => !p.isBot).map((p) => p.teamId ?? p.seatIndex % 2),
  );
  const isZandar = room.game === undefined || room.game === "zandar";
  const tierFor = (seatIndex: number): BotSkillTier =>
    tier ?? (isZandar ? zandarBotTier(seatIndex, { teams, humanTeams }) : 2);
  const timingFor = (botTier: BotSkillTier): BotMoveTiming =>
    BOT_MOVE_TIMING[tier === undefined && isZandar ? ZANDAR_BOT_TIERS.timingTier : botTier];

  // Imena za stolom (ljudi — i nadimci naloga — plus postojeći botovi) → bot
  // ne smije dobiti isto ime (PRD §39, SPEC_IDENTITET T5). Generator poredi
  // NORMALIZOVANA imena (`normalizeName`), pa se tako i prosljeđuju.
  const atTable = new Set(room.players.map((p) => normalizeName(p.displayName)));
  const identities = generateTableIdentities(slots, atTable, () => Math.random());

  for (let i = 0; i < slots; i++) {
    const seatIndex = room.players.length;
    const identity = identities[i]!;
    const botTier = tierFor(seatIndex);
    const botPlayer: Player = {
      id: createPlayerId(),
      displayName: identity.displayName,
      seatIndex,
      teamId: room.rulesConfig.playerCount === 4 ? seatIndex % 2 : undefined,
      connectionStatus: "connected",
      isHost: false,
      consecutiveAutoPlays: 0,
      isBot: true,
      botProfile: {
        identity,
        tier: botTier,
        // Per-tier timing personality (§41.1): tier 1 = impulsivan, tier 3 = promišljen.
        // Žandar drži tempo `ZANDAR_BOT_TIERS.timingTier` i za jače protivnike.
        timing: timingFor(botTier),
        reactionProbability: 0.12,
      },
    };
    // Bots don't have session tokens — they are server-driven
    room.players.push(botPlayer);
  }
}

/**
 * Uklanja sve botove iz lobby sobe i renumerira sjedišta/timove (C3).
 * Botovi nemaju session token, pa nema dodatnog čišćenja. Samo prije start-a.
 */
function removeBotsFromRoom(room: LobbyRoom): void {
  room.players = room.players.filter((p) => !p.isBot);
  room.players.forEach((p, idx) => {
    p.seatIndex = idx;
    if (room.rulesConfig.playerCount === 4) p.teamId = idx % 2;
  });
}

function startBotGame(room: LobbyRoom): void {
  // J na početnom stolu → dno špila, dealer ga dobija u zadnjem dijeljenju
  // (award_to_dealer, iz rulesConfig). Špil ostaje djeljiv.
  const gameState = createInitialGameState({
    roomId: room.id,
    matchId: room.id,
    players: room.players,
    dealerPlayerId: room.hostPlayerId,
    rulesConfig: room.rulesConfig,
  });
  room.gameState = gameState;
  room.status = "playing";
}

function clearTurnTimer(roomId: string): void {
  const timer = turnTimers.get(roomId);
  if (timer) {
    clearTimeout(timer);
    turnTimers.delete(roomId);
  }
  turnDeadlines.delete(roomId);
}

function startTurnTimer(roomId: string): void {
  clearTurnTimer(roomId);

  const room = getRoom(roomId);
  if (!room?.gameState) return;
  if (room.gameState.phase !== "playing") return;

  const timeoutMs = room.gameState.rulesConfig.turnTimeoutSeconds * 1000;
  const deadline = Date.now() + timeoutMs;
  turnDeadlines.set(roomId, deadline);

  const timer = setTimeout(() => {
    void handleTurnTimeout(roomId);
  }, timeoutMs);

  turnTimers.set(roomId, timer);
}

async function handlePlayerDisconnect(
  roomId: string,
  playerId: string,
): Promise<void> {
  // Provjeri ima li drugih aktivnih socket-a za ovog igrača (multi-tab)
  const sockets = await io.in(roomId).fetchSockets();
  const stillConnected = sockets.some((s) => s.data.playerId === playerId);
  if (stillConnected) return;

  if (getRoom(roomId)?.game === "poker") {
    await pokerTables.onDisconnect(roomId, playerId);
    return;
  }
  if (getRoom(roomId)?.game === "raub") {
    await raubTables.onDisconnect(roomId, playerId);
    return;
  }
  if (getRoom(roomId)?.game === "remi") {
    await remiTables.onDisconnect(roomId, playerId);
    return;
  }
  if (getRoom(roomId)?.game === "tablic") {
    await tablicTables.onDisconnect(roomId, playerId);
    return;
  }
  if (getRoom(roomId)?.game === "bela") {
    await belaTables.onDisconnect(roomId, playerId);
    return;
  }

  const room = getRoom(roomId);
  if (!room?.gameState) return;

  const player = room.gameState.players.find((p) => p.id === playerId);
  if (!player) return;
  if (player.connectionStatus === "abandoned") return;

  player.connectionStatus = "reconnecting";
  // Sam sa botovima: sto odmah stane i čeka ga (`afterDisconnect`).
  if (afterDisconnect(room.gameState) === "pause_solo") {
    const pending = disconnectTimers.get(playerId);
    if (pending) clearTimeout(pending);
    disconnectTimers.delete(playerId);
    fastify.log.info(`📶 Player ${playerId} reconnecting (sam sa botovima, sto čeka)`);
    await enterPause(roomId, AFK_CONFIG.soloPauseMs);
    return;
  }
  // Potez se ne mijenja → sat teče dalje (B2), samo stolu javi status.
  await emitGameState(roomId);
  fastify.log.info(`📶 Player ${playerId} reconnecting...`);

  // Grace period (§32.2): partija NE staje. Turn timer teče dalje i auto-play
  // važi — kratak prekid veze ne smije da zaustavi sto.
  const existing = disconnectTimers.get(playerId);
  if (existing) clearTimeout(existing);

  armGraceTimer(roomId, playerId, GRACE_MS, false);
}

function armGraceTimer(
  roomId: string,
  playerId: string,
  delayMs: number,
  handEndWaited: boolean,
): void {
  const timer = setTimeout(() => {
    onGraceExpired(roomId, playerId, handEndWaited).catch((err) =>
      fastify.log.error(`Istek čekanja za ${playerId} u sobi ${roomId} nije obrađen: ${err}`),
    );
  }, delayMs);

  disconnectTimers.set(playerId, timer);
}

async function onGraceExpired(
  roomId: string,
  playerId: string,
  handEndWaited: boolean,
): Promise<void> {
  disconnectTimers.delete(playerId);
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const p = room.gameState.players.find((x) => x.id === playerId);
  if (!p || p.connectionStatus !== "reconnecting") return;

  // `ignore`: neko drugi je već zaustavio sto (dva igrača otpala jedan za
  // drugim) — ne diraj rok koji već teče, inače bi drugi otpad produžio pauzu.
  const outcome = afterGrace(room.gameState, handEndWaited);
  if (outcome === "abandon") {
    // Sto pun botova: nema koga pitati, raspusti bez glasanja (PRD v3.1 #5).
    await enterAbandoned(roomId);
  } else if (outcome === "pause_solo") {
    await enterPause(roomId, AFK_CONFIG.soloPauseMs);
  } else if (outcome === "pause") {
    await enterPause(roomId);
  } else if (outcome === "wait_hand_end") {
    armGraceTimer(roomId, playerId, HAND_END_GRACE_MS, true);
  }
}

async function handleTurnTimeout(roomId: string): Promise<void> {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  if (room.gameState.phase !== "playing") return;

  const currentPlayerId = room.gameState.currentPlayerId;
  const player = room.gameState.players.find((p) => p.id === currentPlayerId);
  if (!player) return;

  try {
    autoPlay(room.gameState);
    if (!player.isBot) countMove(room, room.gameState.matchId, player.id, "auto");

    fastify.log.info(
      `⏱ Auto-play in room ${roomId} for player ${currentPlayerId} (${player.displayName})`,
    );

    io.to(roomId).emit("game:autoPlay", {
      playerId: currentPlayerId,
      displayName: player.displayName,
    });

    await broadcastGameState(roomId);
  } catch (err) {
    fastify.log.error(`Auto-play failed in room ${roomId}: ${err}`);
  }
}

// ---- ANALITIKA (docs/analytics.md) ----
// Odluke (ko, šta, sa kojim parametrima) žive u `analytics.ts`; ovdje su samo
// guard-ovi i slanje. Raub dodatno čuva guard u snapshotu; ostali su in-memory.
const analyticsEmitted = new Set<string>();
/** Kad je meč počeo — Raub dodatno čuva vrijeme u snapshotu sobe. */
const matchStartTimes = new Map<string, number>();

/** Tokeni stolova brze igre koji još čekaju igrače (ponovljen zahtjev = isto sjedište). */
const pendingSeatTokens = new PendingSeatTokens();

/** guestId + platforma iz tijela zahtjeva, samo ako su ispravni. */
function analyticsIdentity(body: {
  guestId?: unknown;
  playRequestId?: unknown;
  startScoreSource?: unknown;
  platform?: unknown;
}): Pick<Player, "guestId" | "platform" | "playRequestId" | "startScoreSource"> {
  const guestId = parseGuestId(body.guestId);
  const platform = parsePlatform(body.platform);
  return { ...(guestId ? { guestId } : {}), ...(platform ? { platform } : {}),
    ...(telemetryId(body.playRequestId) ? { playRequestId: telemetryId(body.playRequestId)! } : {}),
    startScoreSource: raubScoreSource(body.startScoreSource),
  };
}

function roomMode(room: LobbyRoom): MatchMode {
  return room.isPublic ? "quick_play" : "private_room";
}

/**
 * `raub_hand_started` / `raub_hand_ended` (changelog 260) su bili ~30 % PostHog
 * obima, pa šalju tek uz `RAUB_TELEMETRY=1`. Praćenje stanja ruke (`observeRaub`)
 * radi i dalje — `match_ended` i dalje nosi Raub polja; samo se događaji po ruci ne šalju.
 */
const RAUB_TELEMETRY = process.env.RAUB_TELEMETRY === "1";

function sendCaptures<E extends ServerAnalyticsEvent>(captures: readonly Capture<E>[]): void {
  for (const c of captures) track(c.distinctId, c.event, c.properties);
}

/**
 * `match_started` po čovjeku. Zove se na SVAKOM mjestu gdje meč krene — Quick
 * Play, host `/start`, revanš — jer nijedno od njih ne prolazi kroz drugo.
 */
function emitMatchStarted(room: LobbyRoom): void {
  if (room.poker) {
    const key = `start:${room.poker.matchId}`;
    if (analyticsEmitted.has(key)) return;
    analyticsEmitted.add(key);
    matchStartTimes.set(room.poker.matchId, Date.now());
    sendCaptures(pokerMatchStartedEvents(room.poker, room.players, roomMode(room)));
    return;
  }
  if (room.raub) {
    const telemetry = initRaubTelemetry(room, Date.now(), false);
    if (telemetry.startSent) return;
    telemetry.startSent = true;
    persistRoom(room);
    const key = `start:${room.raub.matchId}`;
    if (analyticsEmitted.has(key)) return;
    analyticsEmitted.add(key);
    matchStartTimes.set(room.raub.matchId, Date.now());
    sendCaptures(enrichRaubCaptures(room, pokerMatchStartedEvents(raubMatchLike(room.raub), room.players, roomMode(room), "raub")));
    void announceLeague(room);
    return;
  }
  if (room.remi) {
    const key = `start:${room.remi.matchId}`;
    if (analyticsEmitted.has(key)) return;
    analyticsEmitted.add(key);
    matchStartTimes.set(room.remi.matchId, Date.now());
    sendCaptures(pokerMatchStartedEvents(raubMatchLike(room.remi), room.players, roomMode(room), "remi"));
    return;
  }
  if (room.tablic) {
    const key = `start:${room.tablic.matchId}`;
    if (analyticsEmitted.has(key)) return;
    analyticsEmitted.add(key);
    matchStartTimes.set(room.tablic.matchId, Date.now());
    sendCaptures(pokerMatchStartedEvents(tablicMatchLike(room.tablic), room.players, roomMode(room), "tablic"));
    return;
  }
  if (room.bela) {
    const key = `start:${room.bela.matchId}`;
    if (analyticsEmitted.has(key)) return;
    analyticsEmitted.add(key);
    matchStartTimes.set(room.bela.matchId, Date.now());
    sendCaptures(pokerMatchStartedEvents(belaMatchLike(room.bela), room.players, roomMode(room), "bela"));
    return;
  }
  const gs = room.gameState;
  if (!gs) return;
  const key = `start:${gs.matchId}`;
  if (analyticsEmitted.has(key)) return;
  analyticsEmitted.add(key);
  matchStartTimes.set(gs.matchId, Date.now());
  sendCaptures(matchStartedEvents(gs, roomMode(room)));
}

/**
 * `match_ended` u PostHog + statistika igranja na uređaju igrača (SPEC_PUSH_V2
 * B2) — isti događaji, pa podsjetnik i analitika vide isti ishod.
 */
function endMatchCaptures(
  room: LobbyRoom,
  captures: Capture<"match_ended">[],
  game: GameId,
  startedAt: number | undefined,
): void {
  sendCaptures(captures);
  try {
    for (const { idHash, input } of playRecordsFromCaptures(room, captures, game, {
      startedAt,
      endedAt: Date.now(),
    })) {
      deviceStore.recordPlay(idHash, input);
    }
  } catch (err) {
    console.error("[reminders] statistika igranja nije upisana:", err);
  }
}

/**
 * `match_ended` — jednom po meču: kraj i prekid dijele ključ, pa se ne mogu oba desiti.
 *
 * Razlog je po igraču (`afk.ts` `ownEndReason`): ko je izašao ili je većinu
 * poteza prepustio serveru dobija `abandoned`, iako se meč završio. Profil
 * (`matchOutcomes`) daje pobjedu/poraz tačno onima kojima je razlog `completed`,
 * a napuštanje onima koji su otišli ili su bili AFK — isto pravilo kao PostHog.
 *
 * `stalled`: niko nije pritisnuo „Sljedeća ruka" u roku; trajanje se računa
 * do kraja zadnje ruke (`handEndedAt`), ne do zatvaranja. `awaySince`: jedini
 * čovjek je otpao i nije se vratio; trajanje se računa do tada (`away`).
 */
function emitMatchEnded(
  room: LobbyRoom,
  reason: MatchEndReason,
  extra: { stalled?: boolean; awaySince?: number | undefined; endTrigger?: RaubEndTrigger } = {},
): void {
  const seat = room.poker
    ? { game: "poker" as const, like: room.poker, seats: room.poker.seats }
    : room.raub
      ? { game: "raub" as const, like: raubMatchLike(room.raub), seats: room.raub.seats }
      : room.bela
        ? { game: "bela" as const, like: belaMatchLike(room.bela), seats: room.bela.seats }
        : room.remi
          ? { game: "remi" as const, like: raubMatchLike(room.remi), seats: room.remi.seats }
          : room.tablic
            ? { game: "tablic" as const, like: tablicMatchLike(room.tablic), seats: room.tablic.seats }
            : null;
  const matchId = seat ? seat.like.matchId : room.gameState?.matchId;
  if (!matchId) return;
  const rt = room.raub ? initRaubTelemetry(room, Date.now(), false) : undefined;
  if (rt?.endSent) return;
  if (room.raub) {
    const handCaptures = observeRaub(room);
    if (RAUB_TELEMETRY) sendCaptures(handCaptures);
    rt!.endSent = true;
    persistRoom(room);
  }
  const key = `end:${matchId}`;
  if (analyticsEmitted.has(key)) return;
  analyticsEmitted.add(key);
  const startedAt = rt?.startedAt ?? matchStartTimes.get(matchId);
  matchStartTimes.delete(matchId);

  const stalled = extra.stalled === true;
  const opts: MatchEndOpts = {
    mode: roomMode(room),
    reason,
    startedAt,
    now: extra.awaySince ?? (stalled && room.handEndedAt !== undefined ? room.handEndedAt : Date.now()),
    away: extra.awaySince !== undefined,
    counts: countsFor(room, matchId),
    stalled,
  };

  // Ishodi za profil (SPEC_STATISTIKA F0): isto pravilo kao `end_reason` gore
  // (`ownEndReason`), pa se profil i PostHog ne mogu razići. Pobjeda i poraz
  // dižu i `completedMatches`; napuštanje samo statistiku.
  const outcomeBase = { reason, counts: opts.counts, mode: opts.mode, startedAt, now: opts.now };

  if (seat) {
    const captures = pokerMatchEndedEvents(seat.like, room.players, opts, seat.game);
    const trigger = extra.endTrigger ?? rt?.endTrigger ?? (reason === "completed" ? "target_reached" : "unknown");
    endMatchCaptures(room, seat.game === "raub" ? enrichRaubCaptures(room, captures, trigger) : captures, seat.game, startedAt);
    const seatNo = new Map(seat.seats.map((x, i) => [x.playerId, "seatNo" in x ? x.seatNo : i]));
    const placeById = new Map(seat.like.seats.map((x) => [x.playerId, x.place]));
    const outcomes = matchOutcomes({
      ...outcomeBase,
      game: seat.game,
      // Tim postoji samo u Beli i Tabliću 2 na 2 (mjesta 0 i 2 protiv 1 i 3);
      // `teamId` iz lobija (4P Žandar pravila) za poker i Raub ne važi.
      players: room.players
        .filter((p) => seatNo.has(p.id))
        .map((p) => ({
          ...p,
          teamId:
            seat.game === "bela" || (seat.game === "tablic" && seat.seats.length === 4)
              ? seatNo.get(p.id)! % 2
              : undefined,
        })),
      hands: seat.like.handNo,
      target:
        room.raub?.rules.startScore ??
        room.bela?.rules.targetScore ??
        room.tablic?.rules.targetScore ??
        (room.remi ? room.rulesConfig.targetScore : undefined),
      placeOf: (id) => placeById.get(id) ?? null,
      raubScores: room.raub ? Object.fromEntries(room.raub.seats.map((x) => [x.playerId, x.score])) : undefined,
    });
    if (outcomes.length > 0) void recordMatchResults(profileStore, matchId, seat.game, outcomes, undefined, statsNotifier(room, matchId, seat.game));
    if (seat.game === "raub") void settleLeague(room, outcomes, { stalled });
    return;
  }
  const gs = room.gameState!;
  endMatchCaptures(room, matchEndedEvents(gs, opts), "zandar", startedAt);
  const outcomes = matchOutcomes({
    ...outcomeBase,
    game: "zandar",
    players: gs.players,
    hands: gs.handScores.length,
    target: gs.targetScore,
    placeOf: (id) => zandarPlace(gs, id),
  });
  if (outcomes.length > 0) void recordMatchResults(profileStore, matchId, "zandar", outcomes, undefined, statsNotifier(room, matchId, "zandar"));
}

/** Ljudi za Raub stolom, onoliko koliko liga treba (uid, bot, izašao). */
function leaguePlayers(room: LobbyRoom): LeaguePlayer[] {
  const seated = new Set(room.raub?.seats.map((s) => s.playerId) ?? []);
  return room.players
    .filter((p) => seated.has(p.id))
    .map((p) => ({
      id: p.id,
      ...(p.uid ? { uid: p.uid } : {}),
      ...(p.isBot ? { isBot: true } : {}),
      ...(p.left ? { left: true } : {}),
      ...(p.guestId ? { guestId: p.guestId } : {}),
      ...(p.platform ? { platform: p.platform } : {}),
    }));
}

/** Početak ligaške partije: rezervacija pa `league:counting` igraču za stolom. */
async function announceLeague(room: LobbyRoom): Promise<void> {
  const counting = await league.onMatchStarted(room, leaguePlayers(room));
  if (counting.length === 0) return;
  try {
    const sockets = await io.in(room.id).fetchSockets();
    for (const { playerId, payload } of counting) {
      for (const s of sockets) if (s.data.playerId === playerId) s.emit("league:counting", payload);
    }
  } catch {
    /* ukras */
  }
}

/**
 * Kraj ligaške partije: obračun pa `league:update` socketima tog igrača u
 * sobi (isti obrazac kao `stats:update`). Red na završnom ekranu je ukras —
 * greška slanja se guta.
 */
async function settleLeague(room: LobbyRoom, outcomes: PlayerOutcome[], opts: { stalled?: boolean } = {}): Promise<void> {
  const roomId = room.id;
  const settled = await league.onMatchEnded(room, leaguePlayers(room), outcomes, opts);
  if (settled.length === 0) return;
  try {
    const sockets = await io.in(roomId).fetchSockets();
    for (const { playerId, payload } of settled) {
      for (const s of sockets) if (s.data.playerId === playerId) s.emit("league:update", payload);
    }
  } catch {
    /* ukras */
  }
}

/**
 * F1 S3: poslije upisa ishoda igraču za stolom stiže `stats:update` (prije i
 * poslije), da završni ekran pokaže red „Pobjeda 15 · niz 3". Samo socketi tog
 * igrača u toj sobi; oblik je isti za svaki sto (HARD RULE 3). Greška slanja
 * se guta — red je ukras, kraj partije ne smije zavisiti od njega.
 *
 * SPEC_NIZ_POBJEDA: treća pobjeda zaredom u igri → `winning_streak_achieved`
 * (obje grupe) i `milestone` u payloadu (samo treatment). Identitet za
 * analitiku se uzima ODMAH, jer upis traje, a igrač može napustiti sobu.
 */
function statsNotifier(room: LobbyRoom, matchId: string, game: GameId) {
  const roomId = room.id;
  const identity = new Map<string, StreakIdentity>();
  for (const p of [...room.players, ...(room.gameState?.players ?? [])]) {
    if (!p.isBot && !identity.has(p.id)) identity.set(p.id, { guestId: p.guestId, platform: p.platform });
  }
  return (o: PlayerOutcome, stats: RecordedStats): void => {
    // completedMatches just changed: the next ads config poll must read it fresh.
    forgetCompleted(o.uid);
    if (o.result.mode === "quick_play" && (o.result.outcome === "win" || o.result.outcome === "loss")) {
      void adsService.recordMatch(o.uid, matchId, game).catch(() => fastify.log.warn("[ads] match record unavailable"));
    }
    const who = identity.get(o.playerId);
    const streak = streakDecision(o, stats, matchId, game, readStreakSharePercent(process.env), who?.platform);
    if (streak) track(who?.guestId, "winning_streak_achieved", streak.event);
    const payload: StatsUpdatePayload = withStreakMilestone(
      { matchId, game, outcome: o.result.outcome, before: stats.before, after: stats.after },
      streak,
      Date.now(),
    );
    void io
      .in(roomId)
      .fetchSockets()
      .then((sockets) => {
        for (const s of sockets) if (s.data.playerId === o.playerId) s.emit("stats:update", payload);
      })
      .catch(() => undefined);
  };
}

/**
 * Kraj ruke / kraj meča. Ovdje (ne u playCard handleru) da se uhvate i partije
 * koje je BOT završio. Ljudi iz `players`, ne iz socketa — vidi `analytics.ts`.
 */
function emitEndAnalytics(room: LobbyRoom): void {
  const gs = room.gameState;
  if (!gs) return;
  if (gs.phase === "match_finished") {
    emitMatchEnded(room, "completed");
    return;
  }
  if (gs.phase !== "hand_finished") return;

  const key = `hand:${gs.matchId}:${gs.handNumber}`;
  if (analyticsEmitted.has(key)) return;
  analyticsEmitted.add(key);

  const comp = tableComposition(gs.players);
  for (const p of trackedHumans(gs.players)) {
    track(p.guestId, "hand_finished", {
      roomId: room.id,
      matchId: gs.matchId,
      handNumber: gs.handNumber,
      playerCount: gs.players.length,
      isPublic: room.isPublic ?? false,
      ...comp,
    });
  }
}

/**
 * Rutiranje timera + postavljanje roka poteza ZA PRIKAZ. Rok se šalje za SVAKI
 * aktivni potez — i čovjeka i bota (puni turnTimeoutSeconds). Bot odigra brzo
 * unutar toga (kao brz čovjek) → timer izgleda isto za sve (anti-leak).
 *
 * Zove se iz broadcastGameState (rok se čita POSLE rutiranja, pa je tačan za
 * aktuelni potez) i iz room:subscribe. Ovo drugo je bitno: svježa soba je
 * "playing" prije nego iko otvori socket, a broadcastGameState — jedino mjesto
 * koje je ranije postavljalo rok — do tada nije bio pozvan. Prvi state je zato
 * stizao bez `turnDeadline`, pa je klijent crtao pilulu na 0.
 */
function routeTurnTimers(roomId: string): void {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const gs = room.gameState;

  if (gs.phase === "hand_finished") armStallTimer(roomId);
  else clearStallTimer(roomId);

  if (gs.phase === "playing") {
    delete room.handEndedAt;
    const currentPlayer = gs.players.find((p) => p.id === gs.currentPlayerId);
    if (currentPlayer?.isBot) {
      clearTurnTimer(roomId); // bot nema AFK timeout
      turnDeadlines.set(
        roomId,
        Date.now() + gs.rulesConfig.turnTimeoutSeconds * 1000,
      );
      scheduleBotMove(roomId);
    } else {
      clearBotTimer(roomId);
      startTurnTimer(roomId); // postavlja rok + AFK timeout
    }
  } else {
    clearTurnTimer(roomId);
    clearBotTimer(roomId);
    // Kraj ruke: sljedeću ruku pokreće HOST dugmetom (game:nextHand). Kad za
    // stolom sjede bar dva čovjeka, kreće i sama poslije `nextHandAutoMs`
    // (armStallTimer); sam protiv botova — samo host, uz rok `nextHandIdleMs`.
  }
}

/**
 * Rok za „Sljedeća ruka" (odluka vlasnika 27.11.2026). Host ne pritisne dugme
 * u roku → partija je napuštena kao zaglavljena (`stalled`), umjesto da stoji
 * do sweepera (12 h) i stigne u analitiku sa napuhanim trajanjem. Početak
 * čekanja je na sobi (`handEndedAt`), pa rok preživi restart.
 */
const stallTimers = new Map<string, ReturnType<typeof setTimeout>>();

function armStallTimer(roomId: string): void {
  const room = getRoom(roomId);
  const gs = room?.gameState;
  if (!room || !gs || gs.phase !== "hand_finished" || stallTimers.has(roomId)) return;
  room.handEndedAt ??= Date.now();
  const handNumber = gs.handNumber;
  const autoAt = nextHandAt(room, gs.players);
  if (autoAt !== undefined) {
    // Bar dva čovjeka: ruka kreće sama, da host koji ode ne zaglavi ostale.
    stallTimers.set(
      roomId,
      setTimeout(() => {
        stallTimers.delete(roomId);
        const r = getRoom(roomId);
        if (r?.gameState?.phase !== "hand_finished" || r.gameState.handNumber !== handNumber) return;
        fastify.log.info(`⏭ Room ${roomId}: sljedeća ruka sama (rok ${AFK_CONFIG.nextHandAutoMs} ms)`);
        startNextHand(r);
        void broadcastGameState(roomId);
      }, Math.max(0, autoAt - Date.now())),
    );
    return;
  }
  if (!stallApplies(gs.players)) return;
  const delay = Math.max(0, room.handEndedAt + AFK_CONFIG.nextHandIdleMs - Date.now());
  stallTimers.set(
    roomId,
    setTimeout(() => {
      stallTimers.delete(roomId);
      const r = getRoom(roomId);
      if (r?.gameState?.phase !== "hand_finished" || r.gameState.handNumber !== handNumber) return;
      fastify.log.info(`⏳ Room ${roomId}: niko nije pokrenuo sljedeću ruku — prekid`);
      void enterAbandoned(roomId, { stalled: true });
    }, delay),
  );
}

/** Kad sljedeća ruka Žandara kreće sama (za brojčanik), samo na rezultatu ruke. */
function zandarNextHandAt(room: NonNullable<ReturnType<typeof getRoom>>): number | undefined {
  const gs = room.gameState;
  if (gs?.phase !== "hand_finished") return undefined;
  return nextHandAt(room, gs.players);
}

function clearStallTimer(roomId: string): void {
  const t = stallTimers.get(roomId);
  if (t) clearTimeout(t);
  stallTimers.delete(roomId);
}

/* ------------------------------------------------------------------ *
 * Prekid partije (PRD v2 §32)
 *
 *  playing ──disconnect──▶ playing + "reconnecting"   (grace, partija teče)
 *          ──GRACE_MS───▶ paused_for_reconnect        (ili odmah abandoned
 *                                                      ako nema povezanog čovjeka)
 *  Sam čovjek sa botovima (`soloWithBots`): disconnect ──▶ paused_for_reconnect
 *  odmah, `soloPauseMs` (10 min), pa abandoned bez glasanja.
 *          ──PAUSE_MS───▶ abandon_vote
 *          ──VOTE_MS────▶ abandoned  (osim ako neko glasa "čekaj")
 *
 * Povratak igrača u bilo kojoj fazi osim `abandoned` vraća partiju u `playing`.
 * ------------------------------------------------------------------ */

function clearPauseTimer(roomId: string): void {
  const timer = pauseTimers.get(roomId);
  if (timer) {
    clearTimeout(timer);
    pauseTimers.delete(roomId);
  }
}

/**
 * Naoruža timer prema `gs.pauseEndsAt`. Rok je APSOLUTAN, pa ovo radi i poslije
 * restarta servera: hidrirana soba nastavi odbrojavanje, a ako je rok u
 * međuvremenu prošao, tranzicija se izvrši odmah. Bez toga bi soba zaglavljena
 * u pauzi preživjela deploy i ostala zaglavljena zauvijek.
 */
function armPauseTimer(roomId: string): void {
  clearPauseTimer(roomId);
  const gs = getRoom(roomId)?.gameState;
  if (gs?.pauseEndsAt === undefined) return;
  const delay = Math.max(0, gs.pauseEndsAt - Date.now());
  pauseTimers.set(
    roomId,
    setTimeout(() => {
      // Neuhvaćeno odbijanje = shutdown(1) = svi stolovi padaju; greška ostaje na ovom stolu.
      onPauseDeadline(roomId).catch((err) =>
        fastify.log.error(`Rok pauze u sobi ${roomId} nije obrađen: ${err}`),
      );
    }, delay),
  );
}

async function onPauseDeadline(roomId: string): Promise<void> {
  pauseTimers.delete(roomId);
  const gs = getRoom(roomId)?.gameState;
  if (!gs) return;

  if (gs.phase === "paused_for_reconnect") {
    if (afterPauseDeadline(gs) === "abandon") {
      await enterAbandoned(roomId, { awaySince: gs.pauseStartedAt });
    } else await enterVote(roomId);
    return;
  }
  if (gs.phase === "abandon_vote") {
    const voterIds = connectedHumans(gs.players).map((p) => p.id);
    if (resolveVoteTimeout(gs.abandonVotes, voterIds) === "extend") {
      await enterPause(roomId, WAIT_EXTENSION_MS);
    } else {
      await enterAbandoned(roomId);
    }
  }
}

async function enterPause(
  roomId: string,
  durationMs: number = PAUSE_MS,
): Promise<void> {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const gs = room.gameState;

  const now = Date.now();
  gs.phase = "paused_for_reconnect";
  gs.pauseStartedAt = now;
  gs.pauseEndsAt = now + durationMs;
  delete gs.abandonVotes;

  await broadcastGameState(roomId); // gasi turn i bot timere (routeTurnTimers)
  armPauseTimer(roomId);
  fastify.log.info(`⏸ Room ${roomId} paused for ${Math.round(durationMs / 1000)}s`);
}

/**
 * Namjeran izlazak sa sjedišta (QA B1) — sa socketa (`room:leave`) ili sa
 * početne (`POST /api/rooms/:id/leave`, „Vrati se za sto" V5). Sto odmah zna:
 * bez grace perioda ide pauza i glasanje (PRD §32); poker i raub `leave()`.
 */
async function leaveSeat(roomId: string, playerId: string): Promise<void> {
  const graceTimer = disconnectTimers.get(playerId);
  if (graceTimer) {
    clearTimeout(graceTimer);
    disconnectTimers.delete(playerId);
  }

  const room = getRoom(roomId);
  if (room?.game === "poker") {
    await pokerTables.leave(roomId, playerId);
    return;
  }
  if (room?.game === "raub") {
    await raubTables.leave(roomId, playerId);
    return;
  }
  if (room?.game === "remi") {
    await remiTables.leave(roomId, playerId);
    return;
  }
  if (room?.game === "tablic") {
    await tablicTables.leave(roomId, playerId);
    return;
  }
  if (room?.game === "bela") {
    await belaTables.leave(roomId, playerId);
    return;
  }
  const gs = room?.gameState;
  const player = gs?.players.find((p) => p.id === playerId);
  if (!room || !gs || !player || player.connectionStatus === "abandoned") return;

  const outcome = afterLeave({
    phase: gs.phase,
    players: gs.players.map((p) =>
      p.id === playerId ? { ...p, connectionStatus: "reconnecting" } : p,
    ),
  });
  if (outcome !== "ignore") {
    player.connectionStatus = "reconnecting";
    player.left = true;
  }

  if (outcome === "abandon") await enterAbandoned(roomId);
  else if (outcome === "vote") await enterVote(roomId);
  else if (outcome === "next_hand_then_vote") {
    startNextHand(room);
    await enterVote(roomId);
  } else if (outcome === "mark_only") await broadcastGameState(roomId);

  fastify.log.info(`🚪 Player ${playerId} left room ${roomId} (${outcome})`);
}

async function enterVote(roomId: string): Promise<void> {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const gs = room.gameState;

  const now = Date.now();
  gs.phase = "abandon_vote";
  gs.pauseStartedAt = now;
  gs.pauseEndsAt = now + VOTE_MS;
  gs.abandonVotes = {};

  await broadcastGameState(roomId);
  armPauseTimer(roomId);
  fastify.log.info(`🗳 Room ${roomId} abandon vote started`);
}

async function enterAbandoned(
  roomId: string,
  extra: { stalled?: boolean; awaySince?: number | undefined } = {},
): Promise<void> {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const gs = room.gameState;

  clearPauseTimer(roomId);
  for (const p of gs.players) {
    if (p.connectionStatus === "reconnecting") p.connectionStatus = "abandoned";
  }
  gs.phase = "abandoned";
  delete gs.pauseEndsAt;
  delete gs.pauseStartedAt;
  delete gs.abandonVotes;
  // Sweeper time dobija kraći TTL za završene sobe umjesto 12h idle.
  room.status = "finished";
  clearStallTimer(roomId);
  emitMatchEnded(room, "abandoned", extra);

  await broadcastGameState(roomId);
  fastify.log.info(`⚠ Match abandoned in room ${roomId}`);
}

/**
 * Nova ruka poslije `hand_finished`: dijeli sljedeći do dealera, zadržava
 * rezultat meča. Zove je host (`game:nextHand`) i izlazak igrača (B1 — kad host
 * ode, sto inače ostaje na rezultatu ruke). Ne šalje stanje; to radi pozivalac.
 */
function startNextHand(room: NonNullable<ReturnType<typeof getRoom>>): void {
  const oldState = room.gameState;
  if (!oldState) return;
  const oldDealerIdx = oldState.players.findIndex(
    (p) => p.id === oldState.dealerPlayerId,
  );
  const newDealerIdx = (oldDealerIdx + 1) % oldState.players.length;
  const newDealerId = oldState.players[newDealerIdx]!.id;

  const newState = createInitialGameState({
    roomId: oldState.roomId,
    matchId: oldState.matchId,
    players: oldState.players,
    dealerPlayerId: newDealerId,
    rulesConfig: oldState.rulesConfig,
  });

  newState.matchScore = { ...oldState.matchScore };
  newState.handNumber = oldState.handNumber + 1;
  newState.handScores = [...oldState.handScores];

  room.gameState = newState;
  fastify.log.info(
    `→ Next hand started in room ${oldState.roomId} (hand #${newState.handNumber}, dealer ${newDealerId})`,
  );
}

async function resumeFromPause(roomId: string): Promise<void> {
  const room = getRoom(roomId);
  if (!room?.gameState) return;
  const gs = room.gameState;
  if (gs.phase !== "paused_for_reconnect" && gs.phase !== "abandon_vote") return;

  clearPauseTimer(roomId);
  gs.phase = "playing";
  delete gs.pauseEndsAt;
  delete gs.pauseStartedAt;
  delete gs.abandonVotes;

  // routeTurnTimers unutar broadcast-a naoružava potez ispočetka — punih
  // turnTimeoutSeconds, ne ostatak. Namjerno velikodušno prema igraču koji se
  // upravo vratio.
  await broadcastGameState(roomId);
  fastify.log.info(`▶ Room ${roomId} resumed`);
}

async function broadcastGameState(roomId: string): Promise<void> {
  if (!getRoom(roomId)?.gameState) return;
  routeTurnTimers(roomId);
  await emitGameState(roomId);
}

/**
 * Slanje stanja svima za stolom BEZ ponovnog rutiranja sata. Za promjene koje
 * ne mijenjaju ko je na potezu (veza igrača): `routeTurnTimers` bi igraču na
 * potezu vratio pun rok, pa se osvježavanjem stranice kupovalo vrijeme (QA
 * 2026-10-24 B2).
 */
async function emitGameState(roomId: string): Promise<void> {
  const room = getRoom(roomId);
  if (!room || !room.gameState) return;
  const gs = room.gameState;

  const deadline =
    gs.phase === "playing" ? turnDeadlines.get(roomId) : undefined;
  const nextHand = zandarNextHandAt(room);
  const socketsInRoom = await io.in(roomId).fetchSockets();
  for (const socket of socketsInRoom) {
    const viewerPlayerId = socket.data.playerId;
    if (typeof viewerPlayerId !== "string") continue;
    const privateState = buildPrivateGameStateView(gs, viewerPlayerId);
    socket.emit("game:state", {
      ...privateState,
      turnDeadline: deadline,
      ...(nextHand !== undefined ? { nextHandAt: nextHand } : {}),
    });
  }

  // §43: hand/match završetak (jednom po matchId, po svakom čovjeku, sa sastavom
  // stola + `won`). Ovdje da uhvati i partije koje bot završi.
  emitEndAnalytics(room);

  // Perzistuj svjež state (debounce) — preživi restart servera.
  persistRoom(room);
}

io.on("connection", (socket) => {
  fastify.log.info(`✓ Socket connected: ${socket.id}`);

  // T2: korisnički kanal. Token iz payload-a (ističe za sat; klijent ga šalje
  // pri svakom spajanju). I gost: od SPEC_PRIJATELJI_SA_STOLA R5 gost sa
  // nadimkom ima zahtjeve i pozive (broj na tabu). Gost bez nadimka je u
  // svom kanalu, ali u njega ništa ne stiže.
  socket.on(
    "user:subscribe",
    guarded("user:subscribe", fastify.log, async (payload, ack) => {
      const idToken = (payload as { idToken?: unknown } | null | undefined)?.idToken;
      const verified = typeof idToken === "string" ? await idTokens.verify(idToken) : null;
      if (!verified?.ok) {
        // Odjava / neispravan token: socket više ne sluša nijedan nalog (T3).
        for (const r of socket.rooms) if (r.startsWith("user:")) void socket.leave(r);
        ack?.({ ok: false });
        return;
      }
      const room = `user:${verified.user.uid}`;
      // Jedan nalog po socketu: prijava na drugi nalog izlazi iz starog kanala.
      for (const r of socket.rooms) if (r.startsWith("user:") && r !== room) void socket.leave(r);
      await socket.join(room);
      ack?.({ ok: true });
      void pushFriendCount(verified.user.uid);
      pushPendingInvites(verified.user.uid);
    }),
  );

  socket.on(
    "room:subscribe",
    guarded("room:subscribe", fastify.log, async (raw, ack) => {
      const payload = parseSubscribePayload(raw);
      if (!payload) {
        ack({ ok: false, error: "INVALID_PAYLOAD" });
        return;
      }
      const { roomId, playerId, sessionToken } = payload;

      // Odbijena pretplata = klijent nikad ne dobije stanje stola i visi na
      // „Učitavanje stola" / „Miješamo špil". Log nosi roomId, da se prijava
      // igrača nađe u Railway logu (changelog 224).
      const room = getRoom(roomId);
      if (!room) {
        fastify.log.warn(`⚠ room:subscribe odbijen ROOM_NOT_FOUND room=${roomId} player=${playerId}`);
        ack?.({ ok: false, error: "ROOM_NOT_FOUND" });
        return;
      }
      if (!verifyToken(room, playerId, sessionToken)) {
        fastify.log.warn(`⚠ room:subscribe odbijen INVALID_TOKEN room=${roomId} player=${playerId}`);
        ack?.({ ok: false, error: "INVALID_TOKEN" });
        return;
      }
      if (needsUpdate(room, socket.handshake.auth?.games)) {
        fastify.log.warn(`⚠ room:subscribe odbijen UPDATE_REQUIRED room=${roomId} player=${playerId}`);
        ack?.({ ok: false, error: "UPDATE_REQUIRED" });
        return;
      }
      const silent = silentTableReason(room);
      if (silent) {
        fastify.log.warn(`⚠ ${silent} room=${roomId} player=${playerId} game=${room.game}`);
      }

      // Prelazak iz druge sobe (B10): bez ovoga socket ostaje i u staroj
      // socket.io sobi i dobija njeno stanje izgrađeno za pogrešnog gledaoca.
      const left = seatToLeave(socket.data, { roomId, playerId });
      if (left && left.roomId !== roomId) void socket.leave(left.roomId);

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerId = playerId;
      socket.data.guestId = socket.handshake.auth.guestId ?? null;

      // Staro sjedište je ostalo bez ovog socketa — isti tok kao prekid veze
      // (grace → pauza/glasanje), pa ostatak stola vidi da je igrač otišao.
      // `handlePlayerDisconnect` sam provjeri da li sjedište ima drugi socket.
      if (left) {
        handlePlayerDisconnect(left.roomId, left.playerId).catch((err) =>
          fastify.log.error(`Room switch disconnect error: ${err}`),
        );
      }

      // Push (PRD §51): uređaj koji gleda ovo sjedište. Dozvola se često daje
      // TEK u lobiju, pa klijent ponovi subscribe čim dobije pushId. Upis samo
      // na promjenu — persistRoom osvježava lastActivityAt, a reconnect nije aktivnost.
      const device = deviceStore.resolve(payload.pushId);
      if (device && room.pushIds?.[playerId] !== device) {
        room.pushIds = { ...room.pushIds, [playerId]: device };
        persistRoom(room);
      }

      // Hidrirane sobe i stari klijenti nemaju guestId na igraču — dopuni iz
      // handshake-a, da kraj meča ne ostane bez vlasnika.
      const handshakeGuestId = parseGuestId(socket.handshake.auth.guestId);
      if (handshakeGuestId) {
        for (const p of [...room.players, ...(room.gameState?.players ?? [])]) {
          if (p.id === playerId && !p.isBot && !p.guestId) p.guestId = handshakeGuestId;
        }
      }

      // Isto za nalog: igrač koji je sjeo prije nego što je klijent slao token
      // (stara verzija, hidrirana soba) dobija uid sa prvog subscribe-a koji ga
      // nosi. Token je iz `payload`-a, ne iz handshake-a — handshake se šalje
      // jednom po konekciji, a ID token ističe za sat.
      if (typeof payload.idToken === "string") {
        const verified = await idTokens.verify(payload.idToken);
        if (verified.ok) {
          for (const p of [...room.players, ...(room.gameState?.players ?? [])]) {
            if (p.id === playerId && !p.isBot && !p.uid) p.uid = verified.user.uid;
          }
        }
      }

      // Nalog čiji je token stigao tek sad dobija nadimak i avatar — samo u
      // lobiju: usred partije se ime za stolom ne mijenja.
      const subscriber = room.players.find((p) => p.id === playerId);
      if (room.status === "waiting" && subscriber && !subscriber.isBot && subscriber.uid && !subscriber.profileId) {
        const account = await accountIdentityFor(profileStore, subscriber.uid);
        if (account) {
          applyAccountIdentity(subscriber, account);
          persistRoom(room);
          io.to(roomId).emit("room:update");
        }
      }

      fastify.log.info(
        `→ Player ${playerId} subscribed to room ${roomId}`,
      );
      ack?.({ ok: true });

      // Clear pending disconnect timer (ako se vraća)
      const existingTimer = disconnectTimers.get(playerId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        disconnectTimers.delete(playerId);
      }
      // Ako je bio reconnecting, vrati na connected
      let rejoined = false;
      if (room.gameState) {
        const player = room.gameState.players.find((p) => p.id === playerId);
        if (player && player.connectionStatus === "reconnecting") {
          player.connectionStatus = "connected";
          delete player.left; // vratio se preko linka poslije „Napusti partiju"
          fastify.log.info(`✓ Player ${playerId} reconnected`);
          // broadcast će ići za nekoliko linija dole

          // Vratio se posljednji koga smo čekali → partija se nastavlja.
          // Iz `abandoned` se NE vraća: taj meč je zaključan.
          // `resumeFromPause` šalje stanje svima samo ako je sto bio u pauzi.
          const phaseBefore = room.gameState.phase;
          if (!hasReconnectingHuman(room.gameState)) {
            await resumeFromPause(roomId);
          }
          const resumed =
            (phaseBefore === "paused_for_reconnect" || phaseBefore === "abandon_vote") &&
            room.gameState.phase === "playing";
          rejoined = !resumed;
        }
      }

      if (room.poker) await pokerTables.onSubscribe(roomId, playerId, socket);
      if (room.raub) await raubTables.onSubscribe(roomId, playerId, socket);
      if (room.bela) await belaTables.onSubscribe(roomId, playerId, socket);
      if (room.remi) await remiTables.onSubscribe(roomId, playerId, socket);
      if (room.tablic) await tablicTables.onSubscribe(roomId, playerId, socket);

      if (room.gameState) {
        // Svježa soba jos nije prošla kroz broadcastGameState, pa rok ne postoji.
        // Rutiraj ovdje da prvi state koji igrač vidi već nosi turnDeadline.
        if (!turnDeadlines.has(roomId)) routeTurnTimers(roomId);
        if (rejoined) {
          // Ostali za stolom inače vide „Ponovno povezivanje" do sljedećeg
          // poteza (QA 2026-10-24 B3). Bez rutiranja sata (B2).
          await emitGameState(roomId);
        } else {
          const deadline = turnDeadlines.get(roomId);
          const nextHand = zandarNextHandAt(room);
          const privateState = buildPrivateGameStateView(
            room.gameState,
            playerId,
          );
          socket.emit("game:state", {
            ...privateState,
            turnDeadline: deadline,
            ...(nextHand !== undefined ? { nextHandAt: nextHand } : {}),
          });
        }

        // Kick off bot chain if it's a bot's turn and no timer is running yet
        if (room.gameState.phase === "playing") {
          const cp = room.gameState.players.find(
            (p) => p.id === room.gameState!.currentPlayerId,
          );
          if (cp?.isBot && !botMoveTimers.has(roomId)) {
            scheduleBotMove(roomId);
          }
        }
      }
    }),
  );

  socket.on(
    "poker:action",
    guarded("poker:action", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      ack?.(await pokerTables.act(roomId, playerId, raw));
    }),
  );

  socket.on(
    "raub:action",
    guarded("raub:action", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      ack?.(await raubTables.act(roomId, playerId, raw));
    }),
  );

  socket.on(
    "remi:action",
    guarded("remi:action", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      ack?.(await remiTables.act(roomId, playerId, raw));
    }),
  );

  socket.on(
    "tablic:action",
    guarded("tablic:action", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      ack?.(await tablicTables.act(roomId, playerId, raw));
    }),
  );

  socket.on(
    "bela:action",
    guarded("bela:action", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      ack?.(await belaTables.act(roomId, playerId, raw));
    }),
  );

  socket.on(
    "game:playCard",
    guarded("game:playCard", fastify.log, async (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      const payload = parsePlayCardPayload(raw);
      if (!payload) {
        ack({ ok: false, error: "INVALID_PAYLOAD" });
        return;
      }

      const room = getRoom(roomId);
      if (!room) {
        ack?.({ ok: false, error: "ROOM_NOT_FOUND" });
        return;
      }
      if (!room.gameState) {
        ack?.({ ok: false, error: "GAME_NOT_STARTED" });
        return;
      }

      try {
        applyMove(room.gameState, {
          roomId,
          playerId,
          cardId: payload.cardId,
          selectedCaptureCardIds: payload.selectedCaptureCardIds,
          clientMoveId: payload.clientMoveId,
          clientKnownStateVersion: payload.clientKnownStateVersion,
        });
        // Prije broadcast-a: kraj meča (emitEndAnalytics) mora vidjeti i ovaj potez.
        countMove(room, room.gameState.matchId, playerId, "manual");

        // Bot gleda šta je čovjek uradio i možda reaguje (§41.2)
        const lastMove = room.gameState.moveHistory.at(-1);
        if (lastMove && lastMove.capturedCards.length > 0) {
          scheduleBotWatchReaction(roomId, lastMove.capturedCards);
        }

        // hand_finished / match_finished analitiku emituje broadcastGameState
        // (emitEndAnalytics) — hvata i partije koje bot završi, sa sastavom stola.
        await broadcastGameState(roomId);
        ack?.({ ok: true });
        fastify.log.info(
          `→ Move applied: ${playerId} played ${payload.cardId}`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        ack?.({ ok: false, error: message });
        fastify.log.warn(`✗ Move rejected: ${message}`);
      }
    }),
  );

  socket.on(
    "game:nextHand",
    guarded("game:nextHand", fastify.log, async (_payload, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }

      const room = getRoom(roomId);
      if (room?.game === "raub") {
        ack?.(await raubTables.nextHand(roomId, playerId, _payload));
        return;
      }
      if (room?.game === "remi") {
        ack?.(await remiTables.nextHand(roomId, playerId));
        return;
      }
      if (room?.game === "tablic") {
        ack?.(await tablicTables.nextHand(roomId, playerId));
        return;
      }
      if (room?.game === "bela") {
        ack?.(await belaTables.nextHand(roomId, playerId));
        return;
      }
      if (!room || !room.gameState) {
        ack?.({ ok: false, error: "GAME_NOT_STARTED" });
        return;
      }
      if (playerId !== room.hostPlayerId) {
        ack?.({ ok: false, error: "NOT_HOST" });
        return;
      }
      if (room.gameState.phase !== "hand_finished") {
        ack?.({ ok: false, error: "INVALID_PHASE" });
        return;
      }

      startNextHand(room);
      await broadcastGameState(roomId);
      ack?.({ ok: true });
    }),
  );

  // ---- NAMJERAN IZLAZAK (QA B1) ----
  // „Napusti partiju" (meni, prekid, Android nazad). Ranije je klijent samo
  // otišao na početnu: socket je ostajao u sobi, server je igrača vodio kao
  // prisutnog, a ostali su na svaki njegov potez čekali puni sat. Sad sto
  // odmah zna: bez grace perioda ide pauza i glasanje (PRD §32).
  socket.on(
    "room:leave",
    guarded("room:leave", fastify.log, async (_payload, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }

      // Socket više ne gleda ovo sjedište — `disconnect` i prelazak u drugu
      // sobu (B10) poslije ovoga nemaju šta da rade.
      void socket.leave(roomId);
      delete socket.data.roomId;
      delete socket.data.playerId;
      await leaveSeat(roomId, playerId);
      ack?.({ ok: true });
    }),
  );

  socket.on(
    "game:rematch",
    guarded("game:rematch", fastify.log, async (_payload, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }

      const room = getRoom(roomId);
      if (room?.game === "poker") {
        ack?.(pokerTables.rematch(roomId, playerId));
        return;
      }
      if (room?.game === "raub") {
        ack?.(raubTables.rematch(roomId, playerId));
        return;
      }
      if (room?.game === "remi") {
        ack?.(remiTables.rematch(roomId, playerId));
        return;
      }
      if (room?.game === "tablic") {
        ack?.(tablicTables.rematch(roomId, playerId));
        return;
      }
      if (room?.game === "bela") {
        ack?.(belaTables.rematch(roomId, playerId));
        return;
      }
      if (!room || !room.gameState) {
        ack?.({ ok: false, error: "GAME_NOT_STARTED" });
        return;
      }
      if (playerId !== room.hostPlayerId) {
        ack?.({ ok: false, error: "NOT_HOST" });
        return;
      }
      if (room.gameState.phase !== "match_finished") {
        ack?.({ ok: false, error: "INVALID_PHASE" });
        return;
      }

      const oldState = room.gameState;
      const oldDealerIdx = oldState.players.findIndex(
        (p) => p.id === oldState.dealerPlayerId,
      );
      const newDealerIdx =
        (oldDealerIdx + 1) % oldState.players.length;
      const newDealerId = oldState.players[newDealerIdx]!.id;

      const newState = createInitialGameState({
        roomId: oldState.roomId,
        matchId: `${oldState.matchId}-rematch-${Date.now()}`,
        players: oldState.players,
        dealerPlayerId: newDealerId,
        rulesConfig: oldState.rulesConfig,
      });

      room.gameState = newState;
      room.status = "playing";
      emitMatchStarted(room);

      await broadcastGameState(roomId);
      ack?.({ ok: true });
      fastify.log.info(`→ Rematch started in room ${roomId}`);
    }),
  );

  socket.on(
    "game:react",
    guarded("game:react", fastify.log, (raw, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }

      const type = parseReactionType(raw);
      if (!type || !(VALID_REACTIONS as readonly string[]).includes(type)) {
        ack?.({ ok: false, error: "INVALID_REACTION" });
        return;
      }

      const now = Date.now();
      const last = lastReactionAt.get(playerId) ?? 0;
      if (now - last < REACTION_COOLDOWN_MS) {
        ack?.({ ok: false, error: "REACTION_COOLDOWN" });
        return;
      }
      lastReactionAt.set(playerId, now);

      io.to(roomId).emit("game:reaction", {
        playerId,
        type,
        timestamp: now,
      });

      ack?.({ ok: true });
    }),
  );

  // ---- PREKID: "Sačekaj još" (§32.3) ----
  // Bilo koji igrač za stolom, ne samo host — onaj ko zna da se Marko vraća
  // ne mora biti host da bi to rekao stolu.
  socket.on(
    "game:waitMore",
    guarded("game:waitMore", fastify.log, async (_payload, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      const room = getRoom(roomId);
      if (room?.game === "raub") {
        ack?.(await raubTables.waitMore(roomId));
        return;
      }
      if (room?.game === "remi") {
        ack?.(await remiTables.waitMore(roomId));
        return;
      }
      if (room?.game === "tablic") {
        ack?.(await tablicTables.waitMore(roomId));
        return;
      }
      if (room?.game === "bela") {
        ack?.(await belaTables.waitMore(roomId));
        return;
      }
      if (!room?.gameState) {
        ack?.({ ok: false, error: "GAME_NOT_STARTED" });
        return;
      }
      if (room.gameState.phase !== "paused_for_reconnect") {
        ack?.({ ok: false, error: "INVALID_PHASE" });
        return;
      }

      await enterPause(roomId); // resetuje rok na pun PAUSE_MS
      ack?.({ ok: true });
      fastify.log.info(`⏸ Room ${roomId}: ${playerId} traži još vremena`);
    }),
  );

  // ---- PREKID: glasanje (§32.4) ----
  socket.on(
    "game:abandonVote",
    guarded("game:abandonVote", fastify.log, async (payload, ack) => {
      const playerId = socket.data.playerId;
      const roomId = socket.data.roomId;
      if (typeof playerId !== "string" || typeof roomId !== "string") {
        ack?.({ ok: false, error: "NOT_SUBSCRIBED" });
        return;
      }
      const vote = (payload as { vote?: unknown } | null | undefined)?.vote;
      if (vote !== "wait" && vote !== "end") {
        ack?.({ ok: false, error: "INVALID_VOTE" });
        return;
      }
      const room = getRoom(roomId);
      if (room?.game === "raub") {
        ack?.(await raubTables.castVote(roomId, playerId, vote));
        return;
      }
      if (room?.game === "remi") {
        ack?.(await remiTables.castVote(roomId, playerId, vote));
        return;
      }
      if (room?.game === "tablic") {
        ack?.(await tablicTables.castVote(roomId, playerId, vote));
        return;
      }
      if (room?.game === "bela") {
        ack?.(await belaTables.castVote(roomId, playerId, vote));
        return;
      }
      if (!room?.gameState) {
        ack?.({ ok: false, error: "GAME_NOT_STARTED" });
        return;
      }
      const gs = room.gameState;
      if (gs.phase !== "abandon_vote") {
        ack?.({ ok: false, error: "INVALID_PHASE" });
        return;
      }

      gs.abandonVotes = { ...(gs.abandonVotes ?? {}), [playerId]: vote };
      ack?.({ ok: true });

      const voterIds = connectedHumans(gs.players).map((p) => p.id);
      const outcome = resolveVote(gs.abandonVotes, voterIds);
      if (outcome === "extend") {
        // Jedan glas za čekanje pobjeđuje sve ostale — prekid samo ako NIKO
        // ne želi da nastavi.
        await enterPause(roomId, WAIT_EXTENSION_MS);
      } else if (outcome === "end") {
        await enterAbandoned(roomId);
      } else {
        await broadcastGameState(roomId); // tally se vidi odmah
      }
    }),
  );

  socket.on("disconnect", (reason) => {
    fastify.log.info(
      `✗ Socket disconnected: ${socket.id} (${reason})`,
    );
    const playerId = socket.data.playerId;
    const roomId = socket.data.roomId;
    if (typeof playerId === "string" && typeof roomId === "string") {
      setTimeout(() => {
        handlePlayerDisconnect(roomId, playerId).catch((err) =>
          fastify.log.error(`Disconnect handler error: ${err}`),
        );
      }, 100);
    }
  });
});

// Hydrate perzistirane sobe (preživi restart) + re-arm bot poteza za partije
// koje su bile u toku. Human turn timer se NE pokreće dok se igrač ne vrati
// (room:subscribe → broadcastGameState ga pokrene) — da ne auto-play-uje odsutne.
try {
  const restoredIds = await hydrateRooms();
  if (restoredIds.length > 0) {
    fastify.log.info(`♻ Restored ${restoredIds.length} room(s) from persistence`);
    for (const id of restoredIds) {
      const room = getRoom(id);
      if (room?.game === "poker") {
        pokerTables.rearm(room);
        continue;
      }
      if (room?.game === "raub") {
        raubTables.rearm(room);
        continue;
      }
      if (room?.game === "remi") {
        remiTables.rearm(room);
        continue;
      }
      if (room?.game === "tablic") {
        tablicTables.rearm(room);
        continue;
      }
      if (room?.game === "bela") {
        belaTables.rearm(room);
        continue;
      }
      if (room?.gameState?.phase === "playing") {
        const cp = room.gameState.players.find(
          (p) => p.id === room.gameState!.currentPlayerId,
        );
        if (cp?.isBot) scheduleBotMove(id);
      }
      // Soba zatečena u pauzi ili glasanju: rok je apsolutan, pa se timer
      // naoruža na ostatak — a ako je rok prošao dok je server bio dolje,
      // tranzicija ide odmah. Bez ovoga bi pauza preživjela deploy i ostala
      // zaglavljena zauvijek (ista klasa greške kao bot-stuck 2026-06-10).
      const phase = room?.gameState?.phase;
      if (phase === "paused_for_reconnect" || phase === "abandon_vote") {
        armPauseTimer(id);
      }
      // Rok za „Sljedeća ruka" teče od `handEndedAt` (soba bez njega: od sad).
      if (room?.gameState && phase === "hand_finished") {
        if (stallApplies(room.gameState.players)) armStallTimer(id);
        // Bar dva čovjeka: rok kreće iznova kad se prvi vrati (room:subscribe).
        // Od starog `handEndedAt` ruka bi krenula odmah i server bi igrao za odsutne.
        else delete room.handEndedAt;
      }
    }
  }
} catch (err) {
  fastify.log.error(`Hydrate failed (nastavljam in-memory): ${err}`);
}

// Sweep napuštenih soba: jednom odmah (čisti stare fajlove naslijeđene s diska)
// pa periodično — inače rooms Map i .data rastu neograničeno.
// Meč koji je sweeper zatekao otvoren dobija ishod, inače bi ostao bez `match_ended`.
// Sto zatečen u čekanju na „Sljedeća ruka" je zaglavljen: `stalled`, trajanje do kraja ruke.
const closeSweptMatch = (room: LobbyRoom) => {
  clearStallTimer(room.id);
  const zPhase = room.gameState?.phase;
  if (room.gameState && zPhase && isMatchOpen(zPhase)) {
    emitMatchEnded(room, "abandoned", { stalled: zPhase === "hand_finished" });
  }
  const pokerPhase = room.poker?.phase;
  if (pokerPhase === "betting" || pokerPhase === "hand_complete") emitMatchEnded(room, "abandoned");
  const raubPhase = room.raub?.phase;
  if (raubPhase === "playing" || raubPhase === "hand_complete") {
    emitMatchEnded(room, "abandoned", { stalled: raubPhase === "hand_complete", endTrigger: "sweeper" });
  }
  const remiPhase = room.remi?.phase;
  if (remiPhase === "playing" || remiPhase === "hand_complete") {
    emitMatchEnded(room, "abandoned", { stalled: remiPhase === "hand_complete" });
  }
  const tablicPhase = room.tablic?.phase;
  if (tablicPhase === "playing" || tablicPhase === "hand_complete") {
    emitMatchEnded(room, "abandoned", { stalled: tablicPhase === "hand_complete" });
  }
  const belaPhase = room.bela?.phase;
  if (belaPhase === "playing" || belaPhase === "hand_complete") {
    emitMatchEnded(room, "abandoned", { stalled: belaPhase === "hand_complete" });
  }
};
const sweptOnBoot = sweepStaleRooms(Date.now(), closeSweptMatch);
if (sweptOnBoot > 0) {
  fastify.log.info(`🧹 Sweep na startu: uklonjeno ${sweptOnBoot} napuštenih soba`);
}
startRoomSweeper((removed) => {
  fastify.log.info(`🧹 Sweep: uklonjeno ${removed} napuštenih soba`);
}, closeSweptMatch);

// Push uređaji (PRD §51). Hidriraju se i bez FCM ključa: preklopke i tokeni ne
// smiju nestati samo zato što je varijabla privremeno skinuta.
try {
  const deviceCount = await deviceStore.hydrate();
  const sweptDevices = deviceStore.sweep();
  fastify.log.info(
    `🔔 Push: ${fcm.enabled ? `FCM ${fcm.projectId}` : "isključen (nema FCM_SERVICE_ACCOUNT_JSON)"} · ${deviceCount - sweptDevices} uređaja`,
  );
} catch (err) {
  fastify.log.error(`Push hydrate failed (nastavljam bez uređaja): ${err}`);
}
fastify.log.info(
  `🔐 Nalog: ${idTokens.enabled ? `Firebase ${idTokens.projectId}` : "isključen (nema FIREBASE_PROJECT_ID ni servisnog ključa)"}`,
);
fastify.log.info(
  `👤 Profili: ${profileStore.kind === "firestore" ? "Firestore" : "memorija (nema servisnog ključa — ne preživljava restart)"}`,
);
startDeviceSweeper((removed) => {
  fastify.log.info(`🧹 Push: uklonjeno ${removed} zaboravljenih uređaja`);
});

// Podsjetnici neaktivnim igračima (SPEC_PUSH_V2). Planer radi uvijek — bilježi
// `reminder_would_send` i vodi niz — a šalje tek uz `PUSH_REMINDERS=1`.
{
  const remindersOn = process.env.PUSH_REMINDERS === "1";
  const reminderConfig = reminderConfigFromEnv();
  const tickMs = Number(process.env.PUSH_REMINDER_TICK_MS);
  startReminderScheduler(
    {
      store: deviceStore,
      fcm,
      sendingEnabled: remindersOn,
      config: reminderConfig,
      track,
    },
    Number.isFinite(tickMs) && tickMs >= 10_000 ? tickMs : undefined,
  );
  fastify.log.info(
    `🔔 Podsjetnici: ${remindersOn ? "šalju se" : "samo bilježenje (PUSH_REMINDERS nije 1)"}${reminderConfig.dayMs ? ` · dan = ${reminderConfig.dayMs} ms` : ""}`,
  );
}

try {
  await fastify.listen({
    port: parseInt(process.env.PORT || "3001", 10),
    host: "0.0.0.0",
  });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}

/**
 * Gašenje — uredan signal i pad idu kroz ISTI put, jer je posljedica ista:
 * proces prestaje da postoji, a sve partije žive u memorijskim Map-ovima.
 *
 * Ispiranje je obavezno: `persistRoom` je debounce-ovan, pa bi `process.exit`
 * bez njega pojeo zadnji potez svake aktivne sobe.
 */
let shuttingDown = false;

async function shutdown(code: number, reason: string, err?: unknown): Promise<void> {
  // Druga greška usred gašenja ne smije da prekine ispiranje koje već traje.
  if (shuttingDown) return;
  shuttingDown = true;

  if (err !== undefined) fastify.log.error({ err }, `Gašenje: ${reason}`);
  else fastify.log.info(`Gašenje: ${reason}`);

  try {
    // Timeout jer Railway ne čeka vječno; bolje ispisati većinu soba nego visiti.
    await Promise.race([
      (async () => {
        const n = await flushPendingPersists();
        if (n > 0) fastify.log.info(`💾 Ispisano ${n} soba prije gašenja`);
        await posthog.shutdown();
      })(),
      new Promise((r) => setTimeout(r, SHUTDOWN_FLUSH_MS)),
    ]);
  } catch (e) {
    fastify.log.error(`Ispiranje pri gašenju nije uspjelo: ${e}`);
  }

  process.exit(code);
}

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => void shutdown(0, sig));
}

/**
 * NE nastavljamo poslije neuhvaćene greške.
 *
 * Node garantuje da je proces poslije `uncaughtException` u nedefinisanom
 * stanju, a ovdje su SVE sobe u memoriji — rad sa pokvarenim stanjem je gori
 * od restarta, jer perzistencija + hydrate restart već čine preživljivim.
 * Izlazni kod != 0 da Railway digne novi proces.
 *
 * Bez ove straže jedan loš paket obara SVE stolove istovremeno, i to se već
 * desilo: malformiran `room:subscribe` → `ERR_INVALID_ARG_TYPE` u socket
 * handleru → pad procesa (vidi changelog). Straža ne sprječava takav bug —
 * ona osigurava da se stanje ispiše prije pada, pa se restart vrati na potez
 * koji su igrači stvarno vidjeli.
 *
 * `unhandledRejection` od Node 15 ionako obara proces; ovdje samo dobija
 * ispiranje i log koji se može pročitati u Railway logovima.
 */
process.on("uncaughtException", (err) => {
  void shutdown(1, "uncaughtException", err);
});
process.on("unhandledRejection", (reason) => {
  void shutdown(1, "unhandledRejection", reason);
});
