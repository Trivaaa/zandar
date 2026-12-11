"use client";

import { useEffect, useMemo, useState } from "react";
import {
  TABLIC_PACE,
  applyTablicAction,
  createSeededRandom,
  createTablicMatch,
  createTablicRules,
  getTablicView,
  selectTablicBotAction,
  startTablicHand,
  tablicCaptureOptions,
} from "@zandar/game-core";
import { parseTableTheme, type PublicPlayer, type TablicGamePayload, type TablicGameState } from "@zandar/shared-types";

import { TablicScreen } from "@/components/tablic/TablicScreen";
import { useQueryParam } from "@/lib/useQuery";

/**
 * Dev pregled Tablić stola — stanja sa table „UI · Tablić" (T1–T11) bez
 * servera. /dev/* je 404 u produkciji.
 *
 * Stanja NISU ručno pisana: pravi motor (game-core) i bot vode meč iz zadatog
 * sjemena dok ne stignu do traženog koraka. Ti si uvijek `p0` (dolje).
 *
 *   /dev/tablic?s=deal      T1 · početak partije, protivnik na potezu
 *   /dev/tablic?s=turn      tvoj red, ništa nije podignuto
 *   /dev/tablic?s=pick      T2 · karta podignuta, predloženo nošenje u 2+ grupe
 *   /dev/tablic?s=put       T4 · karta bez nošenja („Spusti")
 *   /dev/tablic?s=capture   T5 · protivnik nosi 2+ grupe (priča poteza)
 *   /dev/tablic?s=tabla     T6 · neko čisti sto (TABLA!)
 *   /dev/tablic?s=leftover  T8 · zadnja karta ruke, ostatak zadnjem koji je nosio
 *   /dev/tablic?s=handEnd   T9 · obračun ruke (&auto=1 → odbrojavanje)
 *   /dev/tablic?s=table     tabela partije
 *   /dev/tablic?s=end       T10 · kraj partije (&quick=0 → Revanš)
 *   /dev/tablic?s=pause | vote  prekid veze
 *   &n=4  2 na 2 (T7) · &table=wood|cloth · &seed=N · &then=play (sljedeći potez poslije 1,5 s)
 *
 * `capture`, `tabla` i `leftover` same odigraju sljedeći potez poslije 1,5 s,
 * da se vidi priča. Akcije samo pišu u konzolu.
 */

const NAMES = ["Ti", "Mirza", "Tamara", "Ivan"];
const ME = "p0";

function players(n: 2 | 4, away?: string, long = false): PublicPlayer[] {
  return NAMES.slice(0, n).map((name, i) => ({
    id: `p${i}`,
    // `&long=1`: dugo ime protivnika — zaglavlje na 360 px (QA 10.12. B3).
    displayName: long && i === 1 ? "Aleksandrina" : n === 2 && i === 1 ? "Mirza" : name,
    seatIndex: i,
    teamId: i % 2,
    isHost: i === 0,
    connectionStatus: `p${i}` === away ? "reconnecting" : "connected",
    avatar: (["sova", null, "lisica", null] as const)[i] ?? null,
    // Igrač sa slikom ima profil (kao u stvarnosti) — vidi „Dodaj" na kraju partije.
    profileId: i === 2 ? `uid-p${i}` : null,
  })) as PublicPlayer[];
}

type Pred = (s: TablicGameState) => boolean;

/** Sljedeći potez — isti izbor svaki put za isto stanje (pretraga i priča se slažu). */
const advance = (s: TablicGameState) =>
  applyTablicAction(
    s,
    s.currentPlayerId!,
    selectTablicBotAction(getTablicView(s, s.currentPlayerId!), undefined, createSeededRandom(s.handNo * 1000 + s.turnNo)),
  );

const myTurn: Pred = (s) => s.phase === "playing" && s.currentPlayerId === ME;
const hand = (s: TablicGameState) => s.seats.find((x) => x.playerId === ME)!.hand;
const options = (s: TablicGameState, cardId: string) =>
  tablicCaptureOptions(hand(s).find((c) => c.id === cardId)!, s.table, s.rules);

const SCENARIOS: Record<string, Pred> = {
  deal: (s) => s.phase === "playing" && s.handNo === 1 && s.turnNo === 1 && s.currentPlayerId !== ME,
  turn: (s) => myTurn(s) && s.table.length >= 4 && hand(s).length >= 4,
  pick: (s) => myTurn(s) && hand(s).length >= 4 && hand(s).some((c) => (options(s, c.id)[0]?.groups.length ?? 0) >= 2),
  put: (s) => myTurn(s) && s.table.length >= 3 && hand(s).some((c) => options(s, c.id).length === 0),
  capture: (s) =>
    s.phase === "playing" && s.currentPlayerId !== ME && s.table.length >= 4 && (advance(s).lastTurn?.groups.length ?? 0) >= 2,
  tabla: (s) => s.phase === "playing" && s.currentPlayerId !== ME && s.table.length >= 2 && advance(s).lastTurn?.tabla === true,
  leftover: (s) => s.phase === "playing" && s.currentPlayerId !== ME && (advance(s).lastTurn?.leftover.length ?? 0) >= 2,
  handEnd: (s) => s.phase === "hand_complete" && s.history.length >= 1,
  table: (s) => s.phase === "hand_complete" && s.history.length >= 2,
  end: (s) => s.phase === "match_finished",
};
const AUTO_PLAY = new Set(["capture", "tabla", "leftover"]);

/** Bot vodi sve (i tebe) dok `pred` ne važi; nova ruka kreće sama. */
function drive(seed: number, n: 2 | 4, pred: Pred, target: number): TablicGameState {
  const rng = createSeededRandom(seed);
  let s = createTablicMatch({
    roomId: "dev",
    matchId: "dev",
    playerIds: NAMES.slice(0, n).map((_, i) => `p${i}`),
    rules: createTablicRules(n, { targetScore: target }),
    rng,
  });
  for (let i = 0; i < 3000; i++) {
    if (pred(s)) return s;
    if (s.phase === "match_finished") break;
    if (s.phase === "hand_complete") {
      s = startTablicHand(s, rng);
      continue;
    }
    const pid = s.currentPlayerId!;
    s = applyTablicAction(s, pid, selectTablicBotAction(getTablicView(s, pid), undefined, rng));
  }
  return s;
}

function findState(name: string, n: 2 | 4, seed: number): TablicGameState {
  const key = name === "pause" || name === "vote" ? "turn" : name;
  const pred = SCENARIOS[key] ?? SCENARIOS.turn!;
  const target = name === "end" ? 51 : 101;
  let s: TablicGameState | null = null;
  for (let k = 0; k < 40 && !s; k++) {
    const candidate = drive(seed + k, n, pred, target);
    if (pred(candidate)) s = candidate;
  }
  return s ?? drive(seed, n, () => false, target);
}

function pickFor(name: string, s: TablicGameState): string | undefined {
  if (name === "pick") return hand(s).find((c) => (options(s, c.id)[0]?.groups.length ?? 0) >= 2)?.id;
  if (name === "put") return hand(s).find((c) => options(s, c.id).length === 0)?.id;
  return undefined;
}

function payload(name: string, n: 2 | 4, s: TablicGameState, now: number, long: boolean): TablicGamePayload {
  const away = name === "pause" || name === "vote" ? "p1" : undefined;
  return {
      ...getTablicView(s, ME),
      players: players(n, away, long),
      pace: TABLIC_PACE,
      interruption:
        name === "pause"
          ? { kind: "paused", startedAt: now - 30_000, endsAt: now + 90_000 }
          : name === "vote"
            ? { kind: "vote", startedAt: now, endsAt: now + 60_000, votes: {} }
            : null,
      ...(s.phase === "playing" && !away ? { turnDeadline: now + 25_000 } : {}),
  };
}

export default function TablicDevPage() {
  const s = useQueryParam("s") ?? "turn";
  const n: 2 | 4 = useQueryParam("n") === "4" ? 4 : 2;
  const seed = Number(useQueryParam("seed") ?? 1) || 1;
  const quick = useQueryParam("quick") !== "0";
  const table = parseTableTheme(useQueryParam("table"));
  const auto = useQueryParam("auto") === "1";
  const long = useQueryParam("long") === "1";
  const then = useQueryParam("then") === "play" || AUTO_PLAY.has(s);
  const [now] = useState(() => Date.now());
  const [stepped, setStepped] = useState(false);
  useEffect(() => {
    if (!then) return;
    const t = setTimeout(() => setStepped(true), 1500);
    return () => clearTimeout(t);
  }, [then]);
  const found = useMemo(() => findState(s, n, seed), [s, n, seed]);
  const view = useMemo(
    () => payload(s, n, stepped && found.phase === "playing" ? advance(found) : found, now, long),
    [s, n, found, stepped, now, long],
  );
  const log = (label: string) => async (...args: unknown[]) => console.info(`[tablic dev] ${label}`, ...args);
  return (
    <TablicScreen
      key={`${s}-${n}-${seed}`}
      state={auto ? { ...view, nextHandAt: now + 30_000 } : view}
      tableTheme={table}
      isQuickPlay={quick}
      onAction={log("action")}
      onNextHand={log("nextHand")}
      onRematch={log("rematch")}
      onNewTable={log("newTable")}
      onReact={log("react")}
      onLeave={() => console.info("[tablic dev] leave")}
      onWaitMore={log("waitMore")}
      onAbandonVote={log("vote")}
      activeReactions={[]}
      initialTableOpen={s === "table"}
      initialPick={pickFor(s, found)}
    />
  );
}
