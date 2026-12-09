import type { TablicPace, TablicRules } from "@zandar/shared-types";
import { createSeededRandom } from "../shuffle";
import { DEFAULT_TABLIC_BOT_CONFIG, selectTablicBotAction, tablicBotThinkMs, type TablicBotConfig } from "./bot";
import { createTablicRules } from "./config";
import {
  TABLIC_DECK_SIZE,
  applyTablicAction,
  createTablicMatch,
  isTablicMatchFinished,
  startTablicHand,
  tablicCardIds,
} from "./match";
import { TABLIC_PACE, tablicPresentationMs } from "./pace";
import { getTablicView } from "./view";

export interface TablicSimOptions {
  matches: number;
  players: 2 | 4;
  seed: number;
  rules?: Partial<Omit<TablicRules, "playerCount">>;
  /** Bot po strani (`s0`, `s1`); podrazumijevano svi isti. */
  botConfigs?: Partial<Record<string, TablicBotConfig>>;
  pace?: TablicPace;
}

export interface TablicSimMatch {
  hands: number;
  turns: number;
  tablas: number;
  /** Pobjednička strana (`null` = dijeljeno mjesto na osiguraču). */
  winner: string | null;
  /** Trajanje priča i dijeljenja po `TABLIC_PACE` (ms). */
  showMs: number;
  /** Razmišljanje botova po potezu (ms). */
  thinkMs: number;
}

export interface TablicSimResult {
  matches: TablicSimMatch[];
  cardErrors: number;
  /** Ruka u kojoj zbir bodova nije 25 (22 kod 26:26) + table. */
  scoreErrors: number;
  illegalActions: number;
  stuck: number;
  decideMaxMs: number;
  decideAvgMs: number;
}

/** Mečevi samo s botovima; bot dobija samo `getTablicView`. Deterministično za isti seed. */
export function simulateTablicMatches(o: TablicSimOptions): TablicSimResult {
  const rng = createSeededRandom(o.seed);
  const pace = o.pace ?? TABLIC_PACE;
  const rules = createTablicRules(o.players, o.rules);
  const out: TablicSimResult = {
    matches: [],
    cardErrors: 0,
    scoreErrors: 0,
    illegalActions: 0,
    stuck: 0,
    decideMaxMs: 0,
    decideAvgMs: 0,
  };
  const pileTotal = rules.honourPoints * 19 + rules.bigTenPoints + rules.smallTwoPoints;
  let decisions = 0;
  let decideTotal = 0;
  for (let m = 0; m < o.matches; m++) {
    let s = createTablicMatch({
      roomId: "sim",
      matchId: `sim-${m}`,
      playerIds: Array.from({ length: o.players }, (_, i) => `b${i}`),
      rules,
      rng,
    });
    const rec: TablicSimMatch = { hands: 0, turns: 0, tablas: 0, winner: null, showMs: 0, thinkMs: 0 };
    rec.showMs += tablicPresentationMs({ ...s, handNo: 0 }, s, pace);
    while (!isTablicMatchFinished(s)) {
      const prev = s;
      if (s.phase === "hand_complete") {
        s = startTablicHand(s, rng);
      } else {
        const pid = s.currentPlayerId!;
        const side = s.seats.find((x) => x.playerId === pid)!.sideId;
        const cfg = o.botConfigs?.[side] ?? DEFAULT_TABLIC_BOT_CONFIG;
        const t0 = performance.now();
        const action = selectTablicBotAction(getTablicView(s, pid), cfg, rng);
        const dt = performance.now() - t0;
        decisions += 1;
        decideTotal += dt;
        out.decideMaxMs = Math.max(out.decideMaxMs, dt);
        try {
          s = applyTablicAction(s, pid, action);
        } catch {
          out.illegalActions += 1;
          break;
        }
        rec.turns += 1;
        rec.thinkMs += tablicBotThinkMs(cfg, rng);
        if (s.lastTurn?.tabla) rec.tablas += 1;
        if (s.phase !== "playing") {
          rec.hands += 1;
          const rows = s.lastHand!.rows;
          const tablas = rows.reduce((a, r) => a + r.tablas, 0);
          const most = rows.reduce((a, r) => a + r.mostCards, 0);
          const points = rows.reduce((a, r) => a + r.points, 0);
          const cards = rows.reduce((a, r) => a + r.cards, 0);
          if (cards !== TABLIC_DECK_SIZE || points !== pileTotal + most + tablas) out.scoreErrors += 1;
        }
      }
      rec.showMs += tablicPresentationMs(prev, s, pace);
      const ids = tablicCardIds(s);
      if (s.phase === "playing" && (ids.length !== TABLIC_DECK_SIZE || new Set(ids).size !== TABLIC_DECK_SIZE)) {
        out.cardErrors += 1;
      }
    }
    if (s.phase !== "match_finished") out.stuck += 1;
    const first = s.placements.filter((p) => p.place === 1);
    rec.winner = first.length === 1 ? first[0]!.sideId : null;
    out.matches.push(rec);
  }
  out.decideAvgMs = decisions ? decideTotal / decisions : 0;
  return out;
}
