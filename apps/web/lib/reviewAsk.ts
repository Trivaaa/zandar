/**
 * Kada pokazati Google Play karticu za ocjenu (docs/Specs/SPEC_OCJENE.md).
 *
 * Bira se TRENUTAK i PONAŠANJE (igrač se vratio, igrao je i upravo pobijedio),
 * nikad mišljenje: Google zabranjuje pitanje „Sviđa li ti se?" prije kartice i
 * bilo kakvu nagradu za ocjenu. Kartica je Googleova; naš UI ne postoji.
 *
 * Play ne javlja ni da li je kartica prikazana ni šta je igrač ocijenio, pa se
 * pokrenut poziv računa kao pitanje. Čist modul: bez Reacta i Capacitora.
 */

export type ReviewConfig = {
  minDays: number;
  minMatches: number;
  cooldownDays: number;
  maxAsks: number;
};

/** Pragovi (HARD RULE 7: config); server ih smije nadjačati (`/api/app-config`). */
export const DEFAULT_REVIEW_CONFIG: ReviewConfig = {
  minDays: 2,
  minMatches: 3,
  cooldownDays: 15,
  maxAsks: 3,
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Poslije prijave greške se ne pita: nešto tom igraču ne radi. */
export const BUG_QUIET_MS = 14 * DAY_MS;
/** Poslije prekinute partije, dugog prekida veze ili zaglavljenog stola. */
export const FRICTION_QUIET_MS = DAY_MS;
/** Pauza da se kraj partije i red statistike vide prije kartice. */
export const REVIEW_DELAY_MS = 2500;
/** Kraći prekid veze (tunel, povratak iz pozadine) nije smetnja. */
export const CONNECTION_FRICTION_MS = 10_000;

export type ReviewState = {
  /** Završene partije na uređaju, od verzije koja nosi ovaj kod. */
  matches: number;
  /** Zadnja izbrojana partija — završni ekran se može nacrtati više puta. */
  lastMatchId: string;
  asks: number;
  lastAskAt: number;
  lastAskVersion: string;
  bugAt: number;
  frictionAt: number;
};

export const EMPTY_REVIEW_STATE: ReviewState = {
  matches: 0,
  lastMatchId: "",
  asks: 0,
  lastAskAt: 0,
  lastAskVersion: "",
  bugAt: 0,
  frictionAt: 0,
};

/** Zašto igrač koji ispunjava iskustvo i trenutak ipak nije pitan. */
export type ReviewSkipReason = "max_asks" | "cooldown" | "version" | "bug" | "friction";
/** `reason: null` = iskustvo ili trenutak nisu ispunjeni; ništa se ne bilježi. */
export type ReviewDecision = { ask: true } | { ask: false; reason: ReviewSkipReason | null };

export function decideReviewAsk(input: {
  won: boolean;
  quickPlay: boolean;
  days: number;
  version: string;
  state: ReviewState;
  now: number;
  config?: ReviewConfig;
}): ReviewDecision {
  const { won, quickPlay, days, version, state, now } = input;
  const config = input.config ?? DEFAULT_REVIEW_CONFIG;
  if (!won || !quickPlay) return { ask: false, reason: null };
  if (days < config.minDays || state.matches < config.minMatches) return { ask: false, reason: null };
  if (state.asks >= config.maxAsks) return { ask: false, reason: "max_asks" };
  if (state.asks > 0) {
    if (isWithin(state.lastAskAt, now, config.cooldownDays * DAY_MS)) return { ask: false, reason: "cooldown" };
    if (state.lastAskVersion === version) return { ask: false, reason: "version" };
  }
  if (isWithin(state.bugAt, now, BUG_QUIET_MS)) return { ask: false, reason: "bug" };
  if (isWithin(state.frictionAt, now, FRICTION_QUIET_MS)) return { ask: false, reason: "friction" };
  return { ask: true };
}

/** `at` u budućnosti (pomjeren sat) važi kao „upravo" — radije ne pitati. */
function isWithin(at: number, now: number, span: number): boolean {
  return at > 0 && now - at < span;
}

/** Broji završenu partiju jednom po `matchId`. */
export function countMatch(state: ReviewState, matchId: string): ReviewState {
  if (state.lastMatchId === matchId) return state;
  return { ...state, matches: state.matches + 1, lastMatchId: matchId };
}

/** Faza u kojoj je meč gotov — izlazak tada nije napuštanje. */
export function isMatchOverPhase(phase: string): boolean {
  return phase === "match_finished" || phase === "abandoned";
}

/** Server: `enabled` mora biti tačno `true`, sve ostalo je ugašeno (fail-closed). */
export function parseReviewConfig(raw: unknown): ReviewConfig | null {
  const r = raw as Partial<Record<keyof ReviewConfig | "enabled", unknown>> | null | undefined;
  if (typeof r !== "object" || r === null || r.enabled !== true) return null;
  const pick = (key: keyof ReviewConfig) => {
    const n = r[key];
    return typeof n === "number" && Number.isInteger(n) && n >= 1 ? n : DEFAULT_REVIEW_CONFIG[key];
  };
  return {
    minDays: pick("minDays"),
    minMatches: pick("minMatches"),
    cooldownDays: pick("cooldownDays"),
    maxAsks: pick("maxAsks"),
  };
}

export function parseReviewState(raw: string | null): ReviewState {
  if (!raw) return EMPTY_REVIEW_STATE;
  try {
    const p = JSON.parse(raw) as Partial<Record<keyof ReviewState, unknown>> | null;
    if (typeof p !== "object" || p === null) return EMPTY_REVIEW_STATE;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      matches: num(p.matches),
      lastMatchId: str(p.lastMatchId),
      asks: num(p.asks),
      lastAskAt: num(p.lastAskAt),
      lastAskVersion: str(p.lastAskVersion),
      bugAt: num(p.bugAt),
      frictionAt: num(p.frictionAt),
    };
  } catch {
    return EMPTY_REVIEW_STATE;
  }
}
