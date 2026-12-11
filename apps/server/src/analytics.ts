import type {
  AnalyticsEvents,
  AnalyticsPlatform,
  MatchEndReason,
  MatchMode,
} from "@zandar/shared-types";

import { ownEndReason, type MoveCount } from "./afk";

/**
 * Čiste odluke za analitiku mečeva (docs/analytics.md). Bez PostHog-a, bez
 * socket-a — stanje unutra, lista događaja napolje; `index.ts` ih samo šalje.
 *
 * Ljudi se broje iz `players`, NIKAD iz živih socketa: čovjek koji je pao s
 * veze prije kraja je i dalje igrao taj meč. Brojanje po socketima ga je tiho
 * izbacivalo iz stope završetka i win-rate-a.
 */

type PlayerLike = {
  id: string;
  teamId?: number | undefined;
  isBot?: boolean | undefined;
  guestId?: string | undefined;
  platform?: AnalyticsPlatform | undefined;
  /** Igrač je sam napustio meč (poker, raub, bela) — ostaje u sobi radi analitike. */
  left?: boolean | undefined;
  /** Javni ID profila; `string` = čovjek sa nadimkom (SPEC_PRIJATELJI_SA_STOLA). */
  profileId?: string | null | undefined;
};

type MatchLike = {
  matchId: string;
  players: readonly PlayerLike[];
  matchScore: Record<string, number>;
  handScores: readonly unknown[];
  targetScore: number;
};

export type Capture<E extends keyof AnalyticsEvents> = {
  distinctId: string;
  event: E;
  properties: AnalyticsEvents[E];
};

/** guestId iz tijela zahtjeva — string razumne dužine, inače ništa. */
export function parseGuestId(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= 64
    ? value
    : undefined;
}

/** `native` je zatečena vrijednost klijenta (prijave) — to je APK, dakle Android. */
export function parsePlatform(value: unknown): AnalyticsPlatform | undefined {
  if (value === "android" || value === "native") return "android";
  if (value === "web") return "web";
  return undefined;
}

/** Sastav stola: ljudi vs botovi. Ide samo u PostHog, nikad klijentu (HARD RULE 3). */
export function tableComposition(players: readonly { isBot?: boolean | undefined }[]): {
  humansAtTable: number;
  botsAtTable: number;
  botSeatShare: number;
} {
  const total = players.length;
  const botsAtTable = players.filter((p) => p.isBot).length;
  return {
    humansAtTable: total - botsAtTable,
    botsAtTable,
    botSeatShare: total > 0 ? botsAtTable / total : 0,
  };
}

/** Ljudi za stolom sa profilom (nadimkom) — `match_started.profiled_humans`. */
export function profiledHumans(players: readonly { isBot?: boolean | undefined; profileId?: string | null | undefined }[]): number {
  return players.filter((p) => !p.isBot && typeof p.profileId === "string").length;
}

/** Da li je pile (igrač u 2P/3P, tim u 4P) datog igrača pobjednik meča. */
export function isMatchWinner(
  gs: Pick<MatchLike, "players" | "matchScore">,
  playerId: string,
): boolean {
  const me = gs.players.find((p) => p.id === playerId);
  const myPile = me?.teamId != null ? `team-${me.teamId}` : playerId;
  const entries = Object.entries(gs.matchScore);
  if (entries.length === 0) return false;
  const top = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  return top[0] === myPile;
}

/**
 * Mjesto u Žandru za statistiku (SPEC_STATISTIKA F0): 1 = isto što i
 * `isMatchWinner` (analitika i profil se ne razilaze ni kod jednakih bodova),
 * ostali po broju pilova sa više bodova, najmanje 2. `null` bez rezultata.
 */
export function zandarPlace(
  gs: Pick<MatchLike, "players" | "matchScore">,
  playerId: string,
): number | null {
  const entries = Object.entries(gs.matchScore);
  if (entries.length === 0) return null;
  if (isMatchWinner(gs, playerId)) return 1;
  const me = gs.players.find((p) => p.id === playerId);
  const myPile = me?.teamId != null ? `team-${me.teamId}` : playerId;
  const mine = gs.matchScore[myPile] ?? 0;
  return Math.max(2, 1 + entries.filter(([, v]) => v > mine).length);
}

/** Revanš dobija novi matchId sa ovim sufiksom (`game:rematch`). */
export function isRematch(matchId: string): boolean {
  return matchId.includes("-rematch-");
}

/** Ljudi za koje znamo distinctId — jedini koji smiju u analitiku. */
export function trackedHumans<P extends PlayerLike>(
  players: readonly P[],
): (P & { guestId: string })[] {
  return players.filter(
    (p): p is P & { guestId: string } => !p.isBot && typeof p.guestId === "string" && p.guestId.length > 0,
  );
}

type JoinRequestLike = {
  createdAt: number;
  guestId?: string | undefined;
  platform?: AnalyticsPlatform | undefined;
};

/** Primljen zahtjev za ulazak. Stari klijent bez guestId-a nema kome da se pripiše. */
export function joinRequestedEvent(
  roomId: string,
  req: JoinRequestLike,
): Capture<"join_requested"> | null {
  if (!req.guestId) return null;
  return {
    distinctId: req.guestId,
    event: "join_requested",
    properties: { room_id: roomId, ...(req.platform ? { platform: req.platform } : {}) },
  };
}

/** Odobren ulazak; ide GOSTU, da lijevak ostane na jednoj osobi. */
export function joinApprovedEvent(
  roomId: string,
  req: JoinRequestLike,
  now: number,
): Capture<"join_approved"> | null {
  if (!req.guestId) return null;
  return {
    distinctId: req.guestId,
    event: "join_approved",
    properties: {
      room_id: roomId,
      wait_ms: Math.max(0, now - req.createdAt),
      ...(req.platform ? { platform: req.platform } : {}),
    },
  };
}

type AnalyticsGame = AnalyticsEvents["friend_invite_sent"]["game"];

/** Bez polja = Žandar (isto kao soba). */
function analyticsGame(game: string | undefined): AnalyticsGame {
  return game === "poker" || game === "raub" || game === "bela" || game === "remi" || game === "tablic"
    ? game
    : "zandar";
}

type IdentityLike = { guestId?: string | undefined; platform?: AnalyticsPlatform | undefined };

/** Poziv prijateljima iz liste; ide POZIVAOCU (hostu). */
export function friendInviteSentEvent(
  roomId: string,
  room: { game?: string | undefined },
  host: IdentityLike | undefined,
  invitedCount: number,
  source: "new_room" | "lobby",
): Capture<"friend_invite_sent"> | null {
  if (!host?.guestId || invitedCount <= 0) return null;
  return {
    distinctId: host.guestId,
    event: "friend_invite_sent",
    properties: {
      room_id: roomId,
      invited_count: invitedCount,
      source,
      game: analyticsGame(room.game),
      ...(host.platform ? { platform: host.platform } : {}),
    },
  };
}

/** Pozvani je ušao; ide POZVANOM. */
export function friendInviteAcceptedEvent(
  roomId: string,
  room: { game?: string | undefined },
  guest: IdentityLike,
  invitedAt: number,
  now: number,
): Capture<"friend_invite_accepted"> | null {
  if (!guest.guestId) return null;
  return {
    distinctId: guest.guestId,
    event: "friend_invite_accepted",
    properties: {
      room_id: roomId,
      game: analyticsGame(room.game),
      wait_ms: Math.max(0, now - invitedAt),
      ...(guest.platform ? { platform: guest.platform } : {}),
    },
  };
}

/** Pozvani nije ušao (istekao poziv ili pun sto); ide POZVANOM. Bez sobe nema igre. */
export function friendInviteFailedEvent(
  room: { game?: string | undefined } | null,
  guest: IdentityLike,
  reason: "expired" | "full",
): Capture<"friend_invite_failed"> | null {
  if (!guest.guestId) return null;
  return {
    distinctId: guest.guestId,
    event: "friend_invite_failed",
    properties: {
      reason,
      ...(room ? { game: analyticsGame(room.game) } : {}),
      ...(guest.platform ? { platform: guest.platform } : {}),
    },
  };
}

/** Jedan `match_started` po čovjeku. */
export function matchStartedEvents(
  gs: MatchLike,
  mode: MatchMode,
): Capture<"match_started">[] {
  const { humansAtTable, botsAtTable } = tableComposition(gs.players);
  return trackedHumans(gs.players).map((p) => ({
    distinctId: p.guestId,
    event: "match_started" as const,
    properties: {
      mode,
      match_id: gs.matchId,
      game: "zandar" as const,
      player_count: gs.players.length,
      human_count: humansAtTable,
      bot_count: botsAtTable,
      profiled_humans: profiledHumans(gs.players),
      target_score: gs.targetScore,
      is_rematch: isRematch(gs.matchId),
      ...(p.platform ? { platform: p.platform } : {}),
    },
  }));
}

/**
 * Jedan `match_ended` po čovjeku. `is_winner` samo za odigran meč — kod prekida
 * pobjednik ne postoji. `duration_ms` samo kad je start viđen u ovom procesu
 * (restart briše sat); bolje bez broja nego sa lažnim.
 */
export function matchEndedEvents(
  gs: MatchLike,
  opts: MatchEndOpts,
): Capture<"match_ended">[] {
  const { mode, startedAt, now } = opts;
  return trackedHumans(gs.players).map((p) => {
    const own = endFor(p, opts);
    return {
      distinctId: p.guestId,
      event: "match_ended" as const,
      properties: {
        mode,
        match_id: gs.matchId,
        game: "zandar" as const,
        end_reason: own.reason,
        hands_played: gs.handScores.length,
        ...(startedAt !== undefined ? { duration_ms: Math.max(0, now - startedAt) } : {}),
        ...(own.reason === "completed" ? { is_winner: isMatchWinner(gs, p.id) } : {}),
        ...own.props,
        ...(p.platform ? { platform: p.platform } : {}),
      },
    };
  });
}

/** Zajedničke opcije kraja meča za sve četiri igre. */
export type MatchEndOpts = {
  mode: MatchMode;
  reason: MatchEndReason;
  startedAt?: number | undefined;
  /** Kraj za `duration_ms` — kod zaglavljenog meča kraj zadnje ruke, ne zatvaranje. */
  now: number;
  /** Ručni/auto potezi po playerId-u (`afk.ts`); bez njih se AFK ne procjenjuje. */
  counts?: Record<string, MoveCount> | undefined;
  stalled?: boolean | undefined;
  /** Jedini čovjek je otpao i nije se vratio u roku (`AFK_CONFIG.soloPauseMs`). */
  away?: boolean | undefined;
};

/** Razlog i dodatna svojstva za jednog igrača (`left`, `afk`, potezi, `stalled`). */
function endFor(
  p: PlayerLike,
  opts: MatchEndOpts,
): { reason: MatchEndReason; props: Partial<AnalyticsEvents["match_ended"]> } {
  const count = opts.counts?.[p.id];
  const own = ownEndReason(opts.reason, p, count);
  return {
    reason: own.reason,
    props: {
      ...(own.left ? { left: true } : {}),
      ...(own.afk ? { afk: true } : {}),
      ...(count ? { manual_moves: count.manual, auto_moves: count.auto } : {}),
      ...(opts.stalled ? { stalled: true } : {}),
      ...(opts.away ? { away: true } : {}),
    },
  };
}

/**
 * Ljudi kojima se meč računa kao odigran do kraja — ulaz za profil
 * (`recordCompletedMatch`). Isto pravilo kao `end_reason` u analitici, pa se
 * profil i PostHog ne mogu razići.
 */
export function completedHumans<P extends PlayerLike>(
  players: readonly P[],
  opts: Pick<MatchEndOpts, "reason" | "counts">,
): P[] {
  return players.filter(
    (p) => !p.isBot && ownEndReason(opts.reason, p, opts.counts?.[p.id]).reason === "completed",
  );
}

// ── Poker i Raub (igre sa plasmanom po mjestima) ─────────────────────────────

type SeatMatchLike = {
  matchId: string;
  handNo: number;
  seats: readonly { playerId: string; place: number | null }[];
};

type SeatGame = "poker" | "raub" | "bela" | "remi" | "tablic";

/** Raub stanje u obliku koji dijeli sa pokerom (`dealNo` = broj ruke). */
export function raubMatchLike(s: {
  matchId: string;
  dealNo: number;
  seats: readonly { playerId: string; place: number | null }[];
}): SeatMatchLike {
  return { matchId: s.matchId, handNo: s.dealNo, seats: s.seats };
}

/**
 * Bela stanje u istom obliku: plasman je timski (1 = pobjednički tim, 2 = drugi)
 * i postoji tek na kraju meča (`placements`); do tada `null`.
 */
export function belaMatchLike(s: {
  matchId: string;
  dealNo: number;
  seats: readonly { playerId: string }[];
  placements: readonly { playerId: string; place: number }[];
}): SeatMatchLike {
  return {
    matchId: s.matchId,
    handNo: s.dealNo,
    seats: s.seats.map((x) => ({
      playerId: x.playerId,
      place: s.placements.find((p) => p.playerId === x.playerId)?.place ?? null,
    })),
  };
}

/**
 * Tablić stanje u istom obliku: plasman je po strani (1 na 1 ili par) i
 * postoji tek na kraju meča (`placements`); do tada `null`.
 */
export function tablicMatchLike(s: {
  matchId: string;
  handNo: number;
  seats: readonly { playerId: string }[];
  placements: readonly { playerIds: readonly string[]; place: number }[];
}): SeatMatchLike {
  return {
    matchId: s.matchId,
    handNo: s.handNo,
    seats: s.seats.map((x) => ({
      playerId: x.playerId,
      place: s.placements.find((p) => p.playerIds.includes(x.playerId))?.place ?? null,
    })),
  };
}

/** `match_started` za poker — isti događaj, `game: "poker"`, bez cilja. */
export function pokerMatchStartedEvents(
  state: SeatMatchLike,
  players: readonly PlayerLike[],
  mode: MatchMode,
  game: SeatGame = "poker",
): Capture<"match_started">[] {
  const atTable = players.filter((p) => state.seats.some((s) => s.playerId === p.id));
  const { humansAtTable, botsAtTable } = tableComposition(atTable);
  return trackedHumans(atTable).map((p) => ({
    distinctId: p.guestId,
    event: "match_started" as const,
    properties: {
      mode,
      match_id: state.matchId,
      game,
      player_count: atTable.length,
      human_count: humansAtTable,
      bot_count: botsAtTable,
      profiled_humans: profiledHumans(atTable),
      is_rematch: isRematch(state.matchId),
      ...(p.platform ? { platform: p.platform } : {}),
    },
  }));
}

/**
 * `match_ended` za poker. Pobjednik = 1. mjesto; `placement` se šalje kad je
 * poznat (i igraču koji je napustio meč — on ima najlošiji preostali plasman).
 *
 * Razlog je po igraču, ne po meču: ko je sam izašao dobija `abandoned` i
 * `left: true`, iako se meč za ostale završio. Do 21.11.2026 je izlazak iz
 * pokera stizao kao `completed` sa zadnjim mjestom (vidi docs/analytics.md).
 */
export function pokerMatchEndedEvents(
  state: SeatMatchLike,
  players: readonly PlayerLike[],
  opts: MatchEndOpts,
  game: SeatGame = "poker",
): Capture<"match_ended">[] {
  const { mode, startedAt, now } = opts;
  const atTable = players.filter((p) => state.seats.some((s) => s.playerId === p.id));
  return trackedHumans(atTable).map((p) => {
    const place = state.seats.find((s) => s.playerId === p.id)?.place ?? null;
    const own = endFor(p, opts);
    const ownReason = own.reason;
    return {
      distinctId: p.guestId,
      event: "match_ended" as const,
      properties: {
        mode,
        match_id: state.matchId,
        game,
        end_reason: ownReason,
        hands_played: state.handNo,
        ...(startedAt !== undefined ? { duration_ms: Math.max(0, now - startedAt) } : {}),
        ...(ownReason === "completed" ? { is_winner: place === 1 } : {}),
        ...(place !== null ? { placement: place } : {}),
        ...own.props,
        ...(p.platform ? { platform: p.platform } : {}),
      },
    };
  });
}
