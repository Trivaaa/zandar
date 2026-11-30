/**
 * Simulacija Remi mečeva samo s botovima.
 *
 *   pnpm --filter @zandar/game-core simulate:remi [-- --matches 1000 --players 4 --seed 1 --hands 5 | --over 1001 | --first 301]
 *
 * Trajanje je model, ne mjerenje: priče po `REMI_PACE` + razmišljanje botova +
 * jedan čovjek koji po potezu troši HUMAN_MS + HAND_OVERHEAD_MS po ruci.
 */
import { simulateRemiMatches } from "../src/remi/simulate";

const HUMAN_MS = Number(process.env.HUMAN_MS ?? 12_000);
const HAND_OVERHEAD_MS = 8_000;

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

const matches = arg("matches", 1000);
const players = arg("players", 4) as 2 | 3 | 4;
const over = arg("over", 0);
const first = arg("first", 0);
const hands = arg("hands", 5);
const maxHands = arg("maxHands", 200);
const t0 = Date.now();
const r = simulateRemiMatches({
  matches,
  players,
  seed: arg("seed", 1),
  rules: {
    matchEnd:
      over > 0
        ? { kind: "eliminate", over, maxHands }
        : first > 0
          ? { kind: "first_over", over: first, maxHands }
          : { kind: "hands", hands },
  },
});

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]!;
const sum = (f: (m: (typeof r.matches)[number]) => number) => r.matches.reduce((a, m) => a + f(m), 0);
const totalHands = sum((m) => m.hands);
const mins = r.matches.map(
  (m) =>
    (m.showMs +
      (m.thinkMs * (players - 1)) / players +
      (m.turns / players) * HUMAN_MS +
      m.hands * HAND_OVERHEAD_MS) /
    60_000,
);

console.log(`Remi: ${matches} × ${players} igrača, ${over > 0 ? `ispadanje ${over}` : first > 0 ? `do prvog preko ${first}` : `${hands} ruku`} (${Date.now() - t0} ms)`);
console.log(`greške karata ${r.cardErrors} · odbijeni potezi ${r.illegalActions} · zaglavljeni ${r.stuck}`);
console.log(`odluka bota: prosjek ${r.decideAvgMs.toFixed(2)} ms, najduža ${r.decideMaxMs.toFixed(0)} ms`);
console.log(`ruke po meču: medijan ${pct(r.matches.map((m) => m.hands), 0.5)} · potezi po ruci ${(sum((m) => m.turns) / totalHands).toFixed(1)} (krugova ${(sum((m) => m.turns) / totalHands / players).toFixed(1)})`);
console.log(`mrtve ruke ${((sum((m) => m.deadHands) / totalHands) * 100).toFixed(1)}% · iz ruke ${((sum((m) => m.handCloses) / totalHands) * 100).toFixed(1)}%`);
console.log(`prikaz po potezu ${(sum((m) => m.showMs) / sum((m) => m.turns) / 1000).toFixed(1)} s`);
console.log(`procjena (min): medijan ${pct(mins, 0.5).toFixed(1)}, p10 ${pct(mins, 0.1).toFixed(1)}, p90 ${pct(mins, 0.9).toFixed(1)}`);
