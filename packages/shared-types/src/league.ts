/**
 * Sedmična Raub liga (docs/Specs/kartaonica-weekly-raub-league-prd-v0.4.md,
 * discovery docs/Specs/weekly-raub-league-discovery.md, odluke D1–D19 =
 * preporučene vrijednosti, 12.12.2026).
 *
 * Ovo je SAMO javni oblik koji ide klijentu. Pokušaji (`attempts`), ključevi
 * mečeva i sastav stola ostaju na serveru (HARD RULE 3): klijent vidi samo
 * nadimak, avatar, broj započetih partija i bodove.
 */

import type { ProfileAvatar } from "./index";

/**
 * `none` — nema lige ni istorije koju vrijedi pokazati.
 * `scheduled` — pokrenuta, počinje kasnije (prijava odmah upisuje u nju).
 * `active` — traje, partije se broje.
 * `closing` — rok prošao, čekaju se zadnje partije (do `endsAt + grace`).
 * `finished` — konačni rezultati objavljeni.
 */
export type LeagueStatus = "none" | "scheduled" | "active" | "closing" | "finished";

/** Pravila jedne lige — zamrznuta kad se liga pokrene (AC-25). */
export type LeagueRules = {
  /** Koliko prvih započetih partija se broji. */
  cap: number;
  points: { win: number; loss: number; abandon: number };
  /** Šta se broji: javni Raub, 4 mjesta, od 21. */
  eligibility: { game: "raub"; seats: number; startScore: number };
};

/** Red tabele. `rank` dijele jednaki bodovi (1, 2, 2, 4) — bez skrivenog razbijanja. */
export type LeagueStandingRow = {
  rank: number;
  nickname: string;
  avatar?: ProfileAvatar;
  /**
   * Javni ID za tuđi profil (ključ nadimka, kao `PublicPlayer.profileId`):
   * dodir na red otvara profil i „Dodaj prijatelja". Nema ga za izbrisan nalog.
   */
  profileId?: string;
  /** Započete partije (i prekinute napuštanjem, i partija u toku). */
  used: number;
  points: number;
  /** Samo u `/api/league/me` kontekstu: ovaj red je igrač koji pita. */
  me?: true;
};

export type LeagueWinner = { nickname: string; avatar?: ProfileAvatar; points: number };

/** Kratko o ligi, za traku i istoriju pobjednika. */
export type LeagueSummary = {
  id: string;
  number: number;
  name: string;
  startsAt: number;
  endsAt: number;
  finalizedAt?: number;
  /** Prazno dok liga nije gotova; više imena = dijeljeno prvo mjesto. */
  winners: LeagueWinner[];
};

/** `GET /api/league/current` i `GET /api/league/:id` (javno). */
export type LeagueBoard = {
  status: LeagueStatus;
  league: (LeagueSummary & { rules: LeagueRules }) | null;
  standings: LeagueStandingRow[];
  /** Prethodne završene lige, najnovija prva. */
  history: LeagueSummary[];
  serverNow: number;
};

/** Lično stanje igrača (`GET /api/league/me`). */
export type LeagueMe = {
  /** `null` = nije u ligi koja je u toku / zadnjoj ligi. */
  entry: {
    leagueId: string;
    used: number;
    remaining: number;
    points: number;
    /** `null` dok nema nijedne obračunate partije. */
    rank: number | null;
    completed: number;
    abandoned: number;
    inProgress: number;
    voided: number;
  } | null;
  /** Prijava za sljedeću ligu. */
  signup: "none" | "pending";
  /** Nalog je anoniman (gost) — za ligu treba pravi nalog. */
  needsAccount: boolean;
};

/**
 * `league:update` — igraču za stolom poslije obračuna partije (isti obrazac kao
 * `stats:update`). `counted: false` = partija se nije brojala (npr. od 11).
 */
export type LeagueUpdatePayload = {
  leagueId: string;
  outcome: "win" | "loss" | "abandon" | "void";
  delta: number;
  used: number;
  cap: number;
  points: number;
  rank: number | null;
};

/** Greške koje klijent prikazuje. */
export type LeagueErrorCode =
  | "needs_account"
  | "no_league"
  | "league_closed"
  | "needs_nickname"
  | "already_running"
  | "unavailable";

/**
 * `league:counting` — server javlja igraču za stolom da se OVA partija broji
 * za ligu (rezervisana prilika). Klijent ga koristi samo za red u potvrdi
 * izlaska; obračun stiže kasnije kao `league:update`.
 */
export type LeagueCountingPayload = { leagueId: string; used: number; cap: number };

/** Odredište push-a i linkova na konačnu tabelu (APK nema dinamičkih ruta). */
export function leaguePath(id?: string): string {
  return id ? `/liga?id=${encodeURIComponent(id)}` : "/liga";
}
