import type { LeagueBoard, LeagueMe, LeagueUpdatePayload } from "@zandar/shared-types";

import { pluralForm } from "@/lib/plural";

/**
 * Šta liga pokazuje na kojem mjestu — čiste funkcije, bez Reacta (testirane u
 * `leagueView.test.ts`). Brojevi dolaze sa servera; ovdje se samo biraju
 * stanje i tekst. Nigdje se ne pominje ko sjedi za stolom (HARD RULE 5).
 */

export const bodova = (n: number) => `${n} ${pluralForm(n, "bod", "boda", "bodova")}`;
export const partija = (n: number) => pluralForm(n, "partija", "partije", "partija");

/** Preostalo vrijeme: „3 dana 4 h", „5 h 20 min", „12 min". */
export function countdown(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return h > 0 ? `${d} ${pluralForm(d, "dan", "dana", "dana")} ${h} h` : `${d} ${pluralForm(d, "dan", "dana", "dana")}`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  return `${Math.max(1, m)} min`;
}

/** Kratko, za traku: „još 3 dana", „još 5 h", „još 12 min". */
export function shortLeft(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  if (min >= 1440) {
    const d = Math.floor(min / 1440);
    return `još ${d} ${pluralForm(d, "dan", "dana", "dana")}`;
  }
  if (min >= 60) return `još ${Math.floor(min / 60)} h`;
  return `još ${Math.max(1, min)} min`;
}

/** Koliko dugo poslije zatvaranja traka na početnoj još pokazuje rezultat. */
export const FINISHED_STRIP_MS = 3 * 86_400_000;

export type StripTarget = "join" | "page" | "signup";
export type StripView = {
  kind: "join" | "scheduled" | "play" | "first" | "capped" | "closing" | "finished" | "signed_up" | "winner";
  title: string;
  detail: string;
  /** Tekst dugmeta; `null` = cijela traka je link bez dugmeta. */
  cta: string | null;
  target: StripTarget;
};

function winnersLine(board: LeagueBoard): string | null {
  const w = board.league?.winners ?? board.history[0]?.winners ?? [];
  if (w.length === 0) return null;
  const names = w.map((x) => x.nickname);
  const joined = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}`;
  return `${joined} · ${bodova(w[0]!.points)}`;
}

/**
 * Traka na početnoj (§3.2). `null` = ništa: nema lige, nema istorije, igrač
 * nije prijavljen za sljedeću.
 */
export function stripView(board: LeagueBoard | null, me: LeagueMe | null, now: number): StripView | null {
  if (!board) return null;
  const l = board.league;
  const e = me?.entry ?? null;
  const name = l ? `Raub liga #${l.number}` : "Sedmična Raub liga";
  const pendingSignup = me?.signup === "pending";

  if (l && (board.status === "active" || board.status === "scheduled" || board.status === "closing")) {
    if (board.status === "closing") {
      return { kind: "closing", title: name, detail: "Liga se zatvara · rezultati uskoro", cta: e ? "Tabela" : null, target: "page" };
    }
    if (board.status === "scheduled") {
      const starts = `Počinje za ${countdown(l.startsAt - now)}`;
      return e
        ? { kind: "scheduled", title: name, detail: `${starts} · U ligi si`, cta: "Tabela", target: "page" }
        : { kind: "join", title: "Sedmična Raub liga", detail: `${starts} · ${l.rules.cap} partija`, cta: "Pridruži se", target: "join" };
    }
    const left = shortLeft(l.endsAt - now);
    if (!e) return { kind: "join", title: "Sedmična Raub liga", detail: `${capitalize(left)} · ${l.rules.cap} partija`, cta: "Pridruži se", target: "join" };
    const title = `${name} · ${left}`;
    if (e.used >= l.rules.cap) {
      return { kind: "capped", title, detail: `${e.rank ? `#${e.rank} · ` : ""}${bodova(e.points)} · ${e.used}/${l.rules.cap} ✓`, cta: "Tabela", target: "page" };
    }
    if (e.used === 0) return { kind: "first", title, detail: `U ligi si · 0/${l.rules.cap} · zaigraj prvu partiju`, cta: "Igraj", target: "page" };
    return { kind: "play", title, detail: `${e.rank ? `#${e.rank} · ` : ""}${bodova(e.points)} · ${e.used}/${l.rules.cap} ${partija(e.used)}`, cta: "Tabela", target: "page" };
  }

  if (l && board.status === "finished" && l.finalizedAt !== undefined && now - l.finalizedAt < FINISHED_STRIP_MS) {
    const mine = board.standings.find((r) => r.me);
    const won = winnersLine(board);
    const detail = mine ? `${won ? `Pobjednik: ${won.split(" · ")[0]} · ` : ""}Ti si #${mine.rank}` : won ? `Pobjednik: ${won}` : "Pogledaj konačnu tabelu";
    return { kind: "finished", title: `Liga #${l.number} završena`, detail, cta: "Rezultati", target: "page" };
  }

  if (pendingSignup) return { kind: "signed_up", title: "U sljedećoj Raub ligi si", detail: "Javićemo kad počne.", cta: null, target: "page" };

  const won = winnersLine(board);
  if (won) {
    const last = l?.finalizedAt !== undefined ? l : board.history[0];
    return { kind: "winner", title: `Pobjednik lige #${last?.number ?? ""}`.trim(), detail: won, cta: "Prijavi se", target: "signup" };
  }
  return null;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Red na Raub kartici (§3.3): samo dok liga traje. */
export function cardLine(board: LeagueBoard | null, me: LeagueMe | null): string | null {
  if (!board?.league || (board.status !== "active" && board.status !== "closing")) return null;
  const e = me?.entry;
  if (!e) return "Liga u toku";
  return `Liga: ${e.rank ? `#${e.rank} · ` : ""}${e.used}/${board.league.rules.cap}`;
}

/** Red na kraju partije (F3), iz `league:update`. */
export function endRow(u: LeagueUpdatePayload): { text: string; tone: "up" | "flat" | "void" } {
  const progress = `${u.used}/${u.cap}`;
  const rank = u.rank ? ` · #${u.rank}` : "";
  const done = u.used >= u.cap ? " · sve partije odigrane" : "";
  if (u.outcome === "void") return { text: "Raub liga: prekinuta partija se ne računa", tone: "void" };
  if (u.outcome === "abandon") return { text: `Raub liga: 0 bodova · ${progress}${rank}${done}`, tone: "flat" };
  return { text: `Raub liga: +${bodova(u.delta)} · ${progress}${rank}${done}`, tone: "up" };
}

/** Linija u „Napusti partiju?" kad se partija broji (D14). */
export const LEAVE_NOTE = "Ova partija se računa za ligu — ako izađeš, dobijaš 0 i gubiš priliku.";

export type PageMode = "loading" | "error" | "empty" | "live" | "final";

/** Šta stranica `/liga` crta za dobijenu tablu. */
export function pageMode(board: LeagueBoard | null, error: boolean): PageMode {
  if (!board) return error ? "error" : "loading";
  if (!board.league || board.status === "none") return "empty";
  return board.status === "finished" ? "final" : "live";
}

/** Gornja kartica na `/liga` za upisanog igrača. */
export function myCard(board: LeagueBoard, me: LeagueMe | null): {
  rank: string;
  points: number;
  used: number;
  cap: number;
  remaining: number;
  breakdown: string;
  note: string | null;
} | null {
  const e = me?.entry;
  const l = board.league;
  if (!e || !l || e.leagueId !== l.id) return null;
  const parts = [`${e.completed} završeno`];
  if (e.abandoned) parts.push(`${e.abandoned} napušteno`);
  if (e.inProgress) parts.push(`${e.inProgress} u toku`);
  if (e.voided) parts.push(`${e.voided} prekinuto (ne računa se)`);
  const note =
    e.used >= l.rules.cap
      ? `Sve prilike su iskorištene (${l.rules.cap}/${l.rules.cap}). Igraj dalje za zabavu — bodovi se više ne mijenjaju.`
      : e.used === 0
        ? "Još nemaš ligaških partija. Prva partija te stavlja u tabelu."
        : null;
  return {
    rank: e.rank ? `#${e.rank}` : "–",
    points: e.points,
    used: e.used,
    cap: l.rules.cap,
    remaining: e.remaining,
    breakdown: parts.join(" · "),
    note,
  };
}

/** Da li je mjesto dijeljeno (isti broj kao susjed) — za oznaku „=". */
export function sharedRanks(rows: readonly { rank: number }[]): boolean[] {
  return rows.map((r, i) => rows[i - 1]?.rank === r.rank || rows[i + 1]?.rank === r.rank);
}
