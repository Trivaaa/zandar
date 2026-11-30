import type { RemiPace, RemiRules } from "@zandar/shared-types";
import { createSeededRandom } from "../shuffle";
import { DEFAULT_REMI_BOT_CONFIG, remiBotThinkMs, selectRemiBotAction, type RemiBotConfig } from "./bot";
import { remiDeckSize } from "./cards";
import { createRemiRules } from "./config";
import { applyRemiAction, createRemiMatch, isRemiMatchFinished, remiCardIds, startRemiHand } from "./match";
import { REMI_PACE, remiPresentationMs } from "./pace";
import { getRemiView } from "./view";

export interface RemiSimOptions {
  matches: number;
  players: 2 | 3 | 4;
  seed: number;
  rules?: Partial<Omit<RemiRules, "playerCount">>;
  botConfig?: RemiBotConfig;
  pace?: RemiPace;
  maxHands?: number;
}

export interface RemiSimMatch {
  hands: number;
  turns: number;
  deadHands: number;
  handCloses: number;
  /** Trajanje priča i dijeljenja po `REMI_PACE` (ms). */
  showMs: number;
  /** Razmišljanje botova po potezu (ms). */
  thinkMs: number;
}

export interface RemiSimResult {
  matches: RemiSimMatch[];
  cardErrors: number;
  illegalActions: number;
  stuck: number;
  /** Vrijeme odluke bota u procesu (ms). */
  decideMaxMs: number;
  decideAvgMs: number;
}

/** Mečevi samo s botovima; bot dobija samo `getRemiView`. Deterministično za isti seed. */
export function simulateRemiMatches(o: RemiSimOptions): RemiSimResult {
  const rng = createSeededRandom(o.seed);
  const cfg = o.botConfig ?? DEFAULT_REMI_BOT_CONFIG;
  const pace = o.pace ?? REMI_PACE;
  const rules = createRemiRules(o.players, o.rules);
  const deckSize = remiDeckSize(rules);
  const out: RemiSimResult = { matches: [], cardErrors: 0, illegalActions: 0, stuck: 0, decideMaxMs: 0, decideAvgMs: 0 };
  let decisions = 0;
  let decideTotal = 0;
  for (let m = 0; m < o.matches; m++) {
    let s = createRemiMatch({
      roomId: "sim",
      matchId: `sim-${m}`,
      playerIds: Array.from({ length: o.players }, (_, i) => `b${i}`),
      rules,
      rng,
    });
    const rec: RemiSimMatch = { hands: 0, turns: 0, deadHands: 0, handCloses: 0, showMs: 0, thinkMs: 0 };
    rec.showMs += remiPresentationMs({ ...s, dealNo: 0 }, s, pace);
    while (!isRemiMatchFinished(s)) {
      const prev = s;
      if (s.phase === "hand_complete") {
        if (s.dealNo >= (o.maxHands ?? 200)) break;
        s = startRemiHand(s, rng);
      } else {
        const pid = s.currentPlayerId!;
        const t0 = performance.now();
        const action = selectRemiBotAction(getRemiView(s, pid), cfg, rng);
        const dt = performance.now() - t0;
        decisions += 1;
        decideTotal += dt;
        out.decideMaxMs = Math.max(out.decideMaxMs, dt);
        try {
          s = applyRemiAction(s, pid, action, rng);
        } catch {
          out.illegalActions += 1;
          break;
        }
        if (action.type === "commit") {
          rec.turns += 1;
          rec.thinkMs += remiBotThinkMs(cfg, rng);
        }
        if (s.phase !== "playing") {
          rec.hands += 1;
          if (s.lastHand!.kind === "dead") rec.deadHands += 1;
          if (s.lastHand!.kind === "hand") rec.handCloses += 1;
        }
      }
      rec.showMs += remiPresentationMs(prev, s, pace);
      const ids = remiCardIds(s);
      if (ids.length !== deckSize || new Set(ids).size !== deckSize) out.cardErrors += 1;
    }
    if (s.phase !== "match_finished") out.stuck += 1;
    out.matches.push(rec);
  }
  out.decideAvgMs = decisions ? decideTotal / decisions : 0;
  return out;
}
