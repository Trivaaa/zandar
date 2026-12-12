import type {
  LeagueRules,
  LeagueStandingRow,
  LeagueStatus,
  LeagueWinner,
  ProfileAvatar,
} from "@zandar/shared-types";

/**
 * Sedmična Raub liga — čista pravila (bez Firestore-a, socketa i sata).
 * PRD v0.4 §5 + odluke D1–D19 iz docs/Specs/weekly-raub-league-discovery.md.
 *
 * - Broji se prvih `cap` (20) JAVNIH partija Rauba za 4, od 21, započetih
 *   poslije upisa u ligu i unutar roka lige (AC-02, AC-12, AC-45).
 * - Prilika se troši na POČETKU partije; bodovi stižu na kraju: pobjeda 3,
 *   završena bez pobjede 1, napuštanje 0 (AC-07).
 * - D4: igrač koji je OSTAO za stolom koji je prekinuo neko drugi (ili server)
 *   dobija „poništeno" — prilika mu se vraća, bez bodova.
 * - D5: partija započeta prije roka se broji; ako do `endsAt + grace` nije
 *   gotova, obračunava se kao napuštena (0, prilika potrošena).
 * - D9: jednaki bodovi dijele mjesto (1, 2, 2, 4); u tabeli tek poslije prve
 *   obračunate partije; bez minimuma.
 */

export const DEFAULT_LEAGUE_RULES: LeagueRules = {
  cap: 20,
  points: { win: 3, loss: 1, abandon: 0 },
  eligibility: { game: "raub", seats: 4, startScore: 21 },
};

/** Koliko se poslije roka čeka da se završe partije započete prije roka (D5). */
export const LEAGUE_GRACE_MS = 2 * 60 * 60 * 1000;
export const LEAGUE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export type AttemptState = "open" | "win" | "loss" | "abandon" | "void";
export type SettledOutcome = Exclude<AttemptState, "open">;

export type Attempt = {
  /** Jedinstven ključ partije (`leagueMatchKey`). */
  key: string;
  startedAt: number;
  state: AttemptState;
  points: number;
  settledAt?: number;
};

export type League = {
  id: string;
  number: number;
  name: string;
  rules: LeagueRules;
  startsAt: number;
  endsAt: number;
  createdAt: number;
  finalizedAt?: number;
  /** Konačna tabela, upisana jednom pri zatvaranju. */
  final?: { standings: (LeagueStandingRow & { uid: string })[]; winners: LeagueWinner[] };
};

export type LeagueEntry = {
  leagueId: string;
  uid: string;
  nickname: string;
  avatar?: ProfileAvatar;
  enrolledAt: number;
  source: "active" | "scheduled" | "advance";
  /** E-mail naloga — samo za operatera (prijave), nikad klijentu. */
  email?: string;
  emailConsent?: boolean;
  attempts: Attempt[];
  /** Kad je poslat push sa konačnim rezultatom (dedupe preko restarta). */
  finalPushAt?: number;
};

// ── Stanje lige ─────────────────────────────────────────────────────────────

/** Poslije roka a prije finalizacije je `closing` (i kad je grace prošao, dok tajmer ne zatvori). */
export function leagueStatus(league: League | null, now: number): LeagueStatus {
  if (!league) return "none";
  if (league.finalizedAt !== undefined) return "finished";
  if (now < league.startsAt) return "scheduled";
  if (now < league.endsAt) return "active";
  return "closing";
}

/** Rok za finalizaciju prošao (i liga nije već zatvorena). */
export function dueForFinalize(league: League, now: number, graceMs = LEAGUE_GRACE_MS): boolean {
  return league.finalizedAt === undefined && now >= league.endsAt + graceMs;
}

/** U ligu se može ući (D8: i dok je zakazana — upis važi od početka). */
export function canEnroll(league: League | null, now: number): boolean {
  if (!league) return false;
  const s = leagueStatus(league, now);
  return s === "scheduled" || s === "active";
}

// ── Šta se broji ────────────────────────────────────────────────────────────

/** Ono što pravila trebaju od sobe — da se testira bez cijelog `LobbyRoom`-a. */
export type LeagueRoomLike = {
  id: string;
  game?: string;
  isPublic?: boolean;
  raub?: { matchId: string; seats: readonly unknown[]; rules: { startScore: number } } | null;
  raubTelemetry?: { matchId: string; startedAt?: number };
};

/** AC-01–04: samo javni Raub, 4 mjesta, od 21 (D7: od 11 se ne broji). */
export function isLeagueRoom(room: LeagueRoomLike, rules: LeagueRules = DEFAULT_LEAGUE_RULES): boolean {
  const s = room.raub;
  return (
    room.game === rules.eligibility.game &&
    room.isPublic === true &&
    !!s &&
    s.seats.length === rules.eligibility.seats &&
    s.rules.startScore === rules.eligibility.startScore
  );
}

/**
 * Ključ partije za ligu. NE `matchId`: prvi meč sobe nosi id sobe (6 hex), a
 * id sobe se ponovo koristi kad se stara soba obriše — vrijeme početka ga
 * čini jedinstvenim. `null` = početak nije poznat (stara hidrirana soba) →
 * partija se ne broji.
 */
export function leagueMatchKey(room: LeagueRoomLike): string | null {
  const s = room.raub;
  const t = room.raubTelemetry;
  if (!s || !t || t.matchId !== s.matchId || t.startedAt === undefined) return null;
  return `${room.id}:${s.matchId}:${t.startedAt}`;
}

// ── Pokušaji ────────────────────────────────────────────────────────────────

/** Iskorištene prilike: sve osim poništenih (i otvorene se broje — AC-12). */
export function usedAttempts(entry: Pick<LeagueEntry, "attempts">): number {
  return entry.attempts.filter((a) => a.state !== "void").length;
}

export function entryPoints(entry: Pick<LeagueEntry, "attempts">): number {
  return entry.attempts.reduce((sum, a) => sum + a.points, 0);
}

/** Ima bar jednu obračunatu (ne poništenu, ne otvorenu) partiju → u tabeli je (D9). */
export function isRanked(entry: Pick<LeagueEntry, "attempts">): boolean {
  return entry.attempts.some((a) => a.state !== "open" && a.state !== "void");
}

/**
 * Rezerviše priliku na početku partije. Mijenja `entry` i vraća `true` samo
 * kad se partija broji; isti ključ drugi put ne mijenja ništa (AC-13).
 */
export function reserveAttempt(league: League, entry: LeagueEntry, key: string, startedAt: number): boolean {
  if (entry.leagueId !== league.id) return false;
  if (league.finalizedAt !== undefined) return false;
  if (startedAt < league.startsAt || startedAt >= league.endsAt) return false;
  if (startedAt < entry.enrolledAt) return false;
  if (entry.attempts.some((a) => a.key === key)) return false;
  if (usedAttempts(entry) >= league.rules.cap) return false;
  entry.attempts.push({ key, startedAt, state: "open", points: 0 });
  return true;
}

export function pointsFor(outcome: SettledOutcome, rules: LeagueRules): number {
  if (outcome === "win") return rules.points.win;
  if (outcome === "loss") return rules.points.loss;
  if (outcome === "abandon") return rules.points.abandon;
  return 0;
}

/** Obračun otvorene prilike. Već obračunata ostaje kakva jeste (AC-13). */
export function settleAttempt(
  entry: LeagueEntry,
  key: string,
  outcome: SettledOutcome,
  rules: LeagueRules,
  now: number,
): Attempt | null {
  const a = entry.attempts.find((x) => x.key === key);
  if (!a || a.state !== "open") return null;
  a.state = outcome;
  a.points = pointsFor(outcome, rules);
  a.settledAt = now;
  return a;
}

/** D5: pri zatvaranju lige, partija koja još nije gotova = napuštena (0). */
export function closeOpenAttempts(entry: LeagueEntry, rules: LeagueRules, now: number): number {
  let n = 0;
  for (const a of entry.attempts) {
    if (a.state === "open") {
      a.state = "abandon";
      a.points = pointsFor("abandon", rules);
      a.settledAt = now;
      n++;
    }
  }
  return n;
}

/**
 * Ishod iz profila (`matchOutcomes`) → ishod u ligi. Igrač bez ishoda je
 * ostao za prekinutim stolom (ili ga je zatvorio server) → poništeno (D4).
 * Izuzetak je `stalled`: niko nije pritisnuo „Sljedeća ruka" 10 min, a to
 * pravilo važi samo kad je igrač sam sa botovima — sto je zaglavio on, pa je
 * to napuštanje (0, prilika potrošena), ne poništenje. Inače bi se gubitnik
 * mogao izvući čekanjem.
 */
export function leagueOutcome(
  profileOutcome: "win" | "loss" | "abandon" | undefined,
  stalled = false,
): SettledOutcome {
  return profileOutcome ?? (stalled ? "abandon" : "void");
}

// ── Tabela ──────────────────────────────────────────────────────────────────

export type StandingInput = Pick<LeagueEntry, "uid" | "nickname" | "avatar" | "attempts">;

/**
 * Tabela: bodovi opadajuće; jednaki bodovi dijele mjesto (1, 2, 2, 4). Redoslijed
 * unutar istog mjesta je samo abecedni prikaz — nikad ne bira pobjednika (AC-14).
 */
export function standings(entries: readonly StandingInput[]): (LeagueStandingRow & { uid: string })[] {
  const rows = entries
    .filter(isRanked)
    .map((e) => ({
      uid: e.uid,
      nickname: e.nickname,
      ...(e.avatar ? { avatar: e.avatar } : {}),
      // Ključ nadimka — `/api/profiles/:id` traži `uidForNickname(id.toLowerCase())`.
      profileId: e.nickname.toLowerCase(),
      used: usedAttempts(e),
      points: entryPoints(e),
      rank: 0,
    }));
  rows.sort((a, b) => b.points - a.points || a.nickname.localeCompare(b.nickname, "sr"));
  for (const r of rows) r.rank = 1 + rows.filter((o) => o.points > r.points).length;
  return rows;
}

/** Svi sa prvim mjestom (AC-29: dijeljeno prvo mjesto = više pobjednika). */
export function winnersOf(rows: readonly (LeagueStandingRow & { uid: string })[]): LeagueWinner[] {
  return rows
    .filter((r) => r.rank === 1)
    .map((r) => ({ nickname: r.nickname, ...(r.avatar ? { avatar: r.avatar } : {}), points: r.points }));
}
