import {
  isUpcomingGameSlug,
  type Card,
  type Suit,
  type UpcomingGameSlug,
} from "@zandar/shared-types";

import type { CardDeck } from "@/lib/hungarianDeck";
import { pokerLive } from "@/lib/pokerRelease";
import { raubLive } from "@/lib/raubRelease";
import { belaLive } from "@/lib/belaRelease";
import { tablicLive } from "@/lib/tablicRelease";
import { remiLive } from "@/lib/remiRelease";
import { sr } from "@/lib/sr";

/**
 * Igre „U planu?" — podaci, ne tekst.
 *
 * Spisak slugova živi u `@zandar/shared-types` jer ga čita i server (validacija
 * prijave), pa web i server ne mogu da se raziđu. Ovdje je samo vizuelni opis;
 * sav tekst je u `sr.games`. Dodavanje igre = slug u shared-types + red ovdje +
 * blok u `sr.games` — bez nove stranice i nove komponente.
 *
 * Samo poker ima stvarnu reprezentaciju u našem špilu (asovi); za ostale se
 * namjerno NE izmišljaju kombinacije — crta se prigušena poleđina sa znakom.
 */
export type CardFace = Pick<Card, "rank" | "suit">;

export type UpcomingGame = {
  slug: UpcomingGameSlug;
  /** Znak na prigušenoj poleđini teaser kartice. */
  suit: Suit;
  /** Lica karata za motiv na teaser stranici; `null` → poleđine. */
  heroCards: readonly CardFace[] | null;
};

export const UPCOMING_GAMES: readonly UpcomingGame[] = [
  {
    slug: "poker",
    suit: "spades",
    heroCards: [
      { rank: "A", suit: "spades" },
      { rank: "A", suit: "hearts" },
      { rank: "A", suit: "diamonds" },
    ],
  },
  { slug: "remi", suit: "clubs", heroCards: null },
  { slug: "bela", suit: "hearts", heroCards: null },
  { slug: "raub", suit: "diamonds", heroCards: null },
  { slug: "tablic", suit: "diamonds", heroCards: null },
  { slug: "lora", suit: "hearts", heroCards: null },
];

export function findUpcomingGame(slug: string): UpcomingGame | null {
  if (!isUpcomingGameSlug(slug)) return null;
  return UPCOMING_GAMES.find((g) => g.slug === slug) ?? null;
}

/** Glavni motiv Žandara: žandar pik, dama herc, kralj karo. */
export const HOME_HERO_CARDS: readonly CardFace[] = [
  { rank: "J", suit: "spades" },
  { rank: "Q", suit: "hearts" },
  { rank: "K", suit: "diamonds" },
];

// ====================================================
// Igre na početnoj (SPEC_POCETNA §8) — konfiguracija, ne kod.
// Dodavanje igre = red ovdje + blok u `sr.games`; raspored početne (H1/H2/H3)
// zavisi SAMO od ove liste. „live" se igra, „upcoming" stoji u redu „Uskoro",
// „door" su lažna vrata: izgleda kao prava igra, a dodir otvara „dolazi uskoro".
// ====================================================

export type GameSlug = "zandar" | UpcomingGameSlug;

export type GameConfig = {
  slug: GameSlug;
  /** Slovo na maloj karti u redu igre (Ž, P, R). */
  letter: string;
  suit: Suit;
  /** Okvirno trajanje partije u minutima („~10 min"). */
  minutes: number;
  status: "live" | "upcoming" | "door";
  /** Dan objave (ISO). NOVO stoji 7 dana od njega; `null` dok igra nije objavljena. */
  releasedAt: string | null;
  /** Motiv velike kartice; `null` → velika karta sa slovom. */
  heroCards: readonly CardFace[] | null;
  /** Ima li igra list pravila (`RulesModal`). */
  hasRules: boolean;
  /** Boja igre (SPEC_POCETNA_V3 §4) — ključ za `--game-<tint>-1/2`, ne heks. */
  tint: GameTint;
  /** Komplet karata za slike igre (Raub: mađarice, odluka 12). Bez polja = francuski. */
  deck?: CardDeck;
  /** Dvije prave karte na pločici igre (i na stolu, kad igra nema `heroCards`). */
  tileCards: readonly [CardFace, CardFace];
  /** Igra u beta fazi (Bela, odluka 16): oznaka „BETA" uz ime na svim karticama. */
  beta?: true;
  /** Tri karte na slici kartice u listi igara (tabla „UI · Početna — opcija 1 Lista"). */
  listCards: readonly [CardFace, CardFace, CardFace];
};

export type GameTint = "zandar" | "poker" | "raub" | "bela" | "tablic" | "remi" | "lora";

export const GAMES: readonly GameConfig[] = [
  {
    slug: "zandar",
    letter: "Ž",
    suit: "diamonds",
    minutes: 10,
    status: "live",
    releasedAt: "2026-05-01",
    heroCards: HOME_HERO_CARDS,
    hasRules: true,
    tint: "zandar",
    tileCards: [
      { rank: "J", suit: "spades" },
      { rank: "Q", suit: "hearts" },
    ],
    listCards: [
      { rank: "J", suit: "spades" },
      { rank: "Q", suit: "hearts" },
      { rank: "K", suit: "diamonds" },
    ],
  },
  {
    slug: "poker",
    letter: "P",
    suit: "spades",
    minutes: 15,
    // Iza prekidača izdanja (IARC) — vidi `lib/pokerRelease.ts`.
    status: pokerLive ? "live" : "upcoming",
    releasedAt: pokerLive ? "2026-11-06" : null,
    heroCards: [
      { rank: "10", suit: "spades" },
      { rank: "J", suit: "spades" },
      { rank: "Q", suit: "spades" },
      { rank: "K", suit: "spades" },
      { rank: "A", suit: "spades" },
    ],
    hasRules: true,
    tint: "poker",
    tileCards: [
      { rank: "A", suit: "spades" },
      { rank: "K", suit: "spades" },
    ],
    listCards: [
      { rank: "A", suit: "spades" },
      { rank: "A", suit: "clubs" },
      { rank: "A", suit: "diamonds" },
    ],
  },
  {
    slug: "raub",
    letter: "R",
    suit: "clubs",
    // Simulacija: 4 igrača od 21, botovi 2–5,6 s (29.11.2026, × 0,8), medijan ~32 min
    // (bilo 2,5–7 s → ~37 min, changelog 136).
    minutes: 30,
    // Iza prekidača izdanja (odluka 8) — vidi `lib/raubRelease.ts`.
    status: raubLive ? "live" : "upcoming",
    releasedAt: raubLive ? "2026-11-07" : null,
    heroCards: null,
    hasRules: true,
    tint: "raub",
    deck: "hungarian",
    tileCards: [
      { rank: "7", suit: "clubs" },
      { rank: "A", suit: "diamonds" },
    ],
    listCards: [
      { rank: "7", suit: "clubs" },
      { rank: "A", suit: "spades" },
      { rank: "K", suit: "diamonds" },
    ],
  },
  {
    slug: "bela",
    letter: "B",
    suit: "hearts",
    // Simulacija (changelog 203): Quick Play do 501, medijan ~13 min (model).
    minutes: 15,
    // Iza prekidača izdanja — vidi `lib/belaRelease.ts`.
    status: belaLive ? "live" : "upcoming",
    releasedAt: belaLive ? "2026-11-21" : null,
    heroCards: null,
    hasRules: true,
    beta: true,
    tint: "bela",
    deck: "hungarian",
    // Bela: kralj i dama srca (J = U, Q = O na mađaricama).
    tileCards: [
      { rank: "Q", suit: "hearts" },
      { rank: "K", suit: "hearts" },
    ],
    listCards: [
      { rank: "J", suit: "hearts" },
      { rank: "9", suit: "hearts" },
      { rank: "A", suit: "hearts" },
    ],
  },
  // Lažna vrata od 21.11.2026; prava igra iza prekidača — vidi `lib/tablicRelease.ts`.
  {
    slug: "tablic",
    letter: "T",
    suit: "diamonds",
    // Simulacija (changelog 280): brza do 51, ~12–15 min.
    minutes: 15,
    status: tablicLive ? "live" : "door",
    releasedAt: tablicLive ? "2026-12-10" : null,
    heroCards: null,
    hasRules: tablicLive,
    ...(tablicLive ? { beta: true as const } : {}),
    tint: "tablic",
    tileCards: [
      { rank: "10", suit: "diamonds" },
      { rank: "2", suit: "clubs" },
    ],
    listCards: [
      { rank: "10", suit: "diamonds" },
      { rank: "2", suit: "clubs" },
      { rank: "A", suit: "spades" },
    ],
  },
  {
    slug: "remi",
    letter: "R",
    suit: "clubs",
    minutes: 20,
    // Iza prekidača izdanja; ugašen ostaje lažna vrata — vidi `lib/remiRelease.ts`.
    status: remiLive ? "live" : "door",
    releasedAt: remiLive ? "2026-11-30" : null,
    heroCards: null,
    hasRules: remiLive,
    ...(remiLive ? { beta: true as const } : {}),
    tint: "remi",
    tileCards: [
      { rank: "7", suit: "clubs" },
      { rank: "8", suit: "clubs" },
    ],
    listCards: [
      { rank: "7", suit: "clubs" },
      { rank: "8", suit: "clubs" },
      { rank: "9", suit: "clubs" },
    ],
  },
  // Lažna vrata od 10.12.2026 (isti sistem kao Tablić i Remi, changelog 212):
  // mjeri se zanimanje prije ikakvog koda igre. Uvijek zadnja (van `HOME_ORDER`).
  {
    slug: "lora",
    letter: "L",
    suit: "hearts",
    minutes: 30,
    status: "door",
    releasedAt: null,
    heroCards: null,
    hasRules: false,
    tint: "lora",
    // Kralj srca i dame su ugovori u Lori.
    tileCards: [
      { rank: "K", suit: "hearts" },
      { rank: "Q", suit: "spades" },
    ],
    listCards: [
      { rank: "K", suit: "hearts" },
      { rank: "Q", suit: "spades" },
      { rank: "J", suit: "clubs" },
    ],
  },
];

/** Šta početna zna o igraču — sve lokalno (`lib/homePrefs.ts`). */
export type HomeHistory = {
  /** Zakačena igra (samo jedna). */
  pinned: GameSlug | null;
  /** Kad je koja igra zadnji put pokrenuta (ms). */
  played: Partial<Record<GameSlug, number>>;
};

export type HomeLayout = {
  main: GameConfig;
  more: GameConfig[];
  upcoming: GameConfig[];
  /** Lažna vrata: crtaju se kao igre, ali nikad ne pokreću sto. */
  doors: GameConfig[];
};

const NEW_FOR_MS = 7 * 24 * 60 * 60 * 1000;

/** NOVO: 7 dana od objave, ili dok je igrač prvi put ne pokrene. */
export function isNewGame(game: GameConfig, history: HomeHistory, now: number): boolean {
  if (game.status !== "live" || !game.releasedAt || history.played[game.slug] !== undefined) return false;
  const released = Date.parse(game.releasedAt);
  return Number.isFinite(released) && now >= released && now - released < NEW_FOR_MS;
}

/**
 * Raspored početne (SPEC_POCETNA §3, §5.1). Čista funkcija.
 * - Glavna: zakačena → zadnja igrana → Žandar → prva živa.
 * - „Još igara": ostale žive — po zadnjoj igri (novije prvo), pa neigrane
 *   redom iz konfiguracije. Zakačena je uvijek glavna, pa ovdje ne stoji.
 * - „Uskoro": sve najavljene, redom iz konfiguracije.
 * Zakačena ili igrana igra koja više nije živa se ignoriše.
 */
export function homeLayout(games: readonly GameConfig[], history: HomeHistory): HomeLayout {
  const live = games.filter((g) => g.status === "live");
  const upcoming = games.filter((g) => g.status === "upcoming");
  const doors = games.filter((g) => g.status === "door");
  if (live.length === 0) throw new Error("Nema nijedne igre koja se igra");

  const playedAt = (g: GameConfig) => history.played[g.slug];
  const lastPlayed = live
    .filter((g) => playedAt(g) !== undefined)
    .sort((a, b) => (playedAt(b) ?? 0) - (playedAt(a) ?? 0))[0];

  const main =
    live.find((g) => g.slug === history.pinned) ??
    lastPlayed ??
    live.find((g) => g.slug === "zandar") ??
    live[0]!;

  const rest = live.filter((g) => g !== main);
  const more = [
    ...rest.filter((g) => playedAt(g) !== undefined).sort((a, b) => (playedAt(b) ?? 0) - (playedAt(a) ?? 0)),
    ...rest.filter((g) => playedAt(g) === undefined),
  ];
  return { main, more, upcoming, doors };
}

/**
 * Stalan redoslijed kartica početne, web i aplikacija (odluka vlasnika
 * 10.12.2026; zamjenjuje web-only redoslijed od 23.11.2026).
 */
export const HOME_ORDER: readonly GameSlug[] = ["raub", "bela", "remi", "tablic", "poker", "zandar"];

/**
 * Kartice početne (web i aplikacija) i Profil → Moje igre: žive igre i lažna
 * vrata. Prva je zakačena živa igra, inače zadnja igrana živa; sve ostale idu
 * redom iz `HOME_ORDER` (igra van niza — npr. Lora — na kraj, redom kojim je
 * stigla). Najavljena igra („Uskoro") se ne pojavljuje.
 */
export function homeOrder(layout: HomeLayout, history: HomeHistory): GameConfig[] {
  const games = [layout.main, ...layout.more, ...layout.doors];
  const live = games.filter((g) => g.status === "live");
  const playedAt = (g: GameConfig) => history.played[g.slug];
  const lastPlayed = live
    .filter((g) => playedAt(g) !== undefined)
    .sort((a, b) => (playedAt(b) ?? 0) - (playedAt(a) ?? 0))[0];
  const first = live.find((g) => g.slug === history.pinned) ?? lastPlayed;
  const rank = (g: GameConfig) => {
    const i = HOME_ORDER.indexOf(g.slug);
    return i === -1 ? HOME_ORDER.length : i;
  };
  // `sort` je stabilan: igre van niza zadržavaju međusobni redoslijed.
  const rest = games.filter((g) => g !== first).sort((a, b) => rank(a) - rank(b));
  return first ? [first, ...rest] : rest;
}

/** Oznaka na slici kartice u listi: zakačena, nova ili zadnje igrana (tabla „Lista"). */
export type GameBadge = "pinned" | "last" | "new" | null;

export function gameBadge(game: GameConfig, history: HomeHistory, now: number): GameBadge {
  if (history.pinned === game.slug) return "pinned";
  if (isNewGame(game, history, now)) return "new";
  const played = Object.entries(history.played) as Array<[GameSlug, number]>;
  const last = played.sort((a, b) => b[1] - a[1])[0];
  return last && last[0] === game.slug ? "last" : null;
}

export const upcomingGamePath = (slug: UpcomingGameSlug) => `/igre/${slug}`;

/**
 * Straža u vrijeme kompajliranja: igra (ili slug iz shared-types) bez bloka u
 * `sr.games` ne prolazi typecheck, umjesto da ekran tiho crta `undefined`.
 */
const copyCoversEveryGame: Record<GameSlug, { name: string; players: string }> = sr.games;
void copyCoversEveryGame;
