/**
 * Simulacija Tablić mečeva samo s botovima.
 *
 *   pnpm --filter @zandar/game-core simulate:tablic [-- --matches 10000 --players 2 --target 51 --seed 1 --novice]
 *
 * `--novice`: strana `s1` igra kao početnik (pohlepno, bez straha od table), a
 * `s0` kao protivnik iz brze igre (`TABLIC_BOT_CONFIGS.opponent`) — mjeri koliko
 * protivnik pobjeđuje novog igrača.
 *
 * Trajanje je model, ne mjerenje: priče po `TABLIC_PACE` + razmišljanje botova
 * + jedan čovjek koji po potezu troši HUMAN_MS + HAND_OVERHEAD_MS po ruci.
 */
import { TABLIC_BOT_CONFIGS, TABLIC_NOVICE_BOT_CONFIG } from "../src/tablic/bot";
import { simulateTablicMatches } from "../src/tablic/simulate";

const HUMAN_MS = Number(process.env.HUMAN_MS ?? 5_000);
const HAND_OVERHEAD_MS = 8_000;

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

const matches = arg("matches", 1000);
const players = arg("players", 2) as 2 | 4;
const target = arg("target", 51);
const novice = process.argv.includes("--novice");
const t0 = Date.now();
const r = simulateTablicMatches({
  matches,
  players,
  seed: arg("seed", 1),
  rules: { targetScore: target },
  // Kao brza igra: s0 je protivnik čovjeka, s1 početnik.
  botConfigs: novice ? { s0: TABLIC_BOT_CONFIGS.opponent, s1: TABLIC_NOVICE_BOT_CONFIG } : undefined,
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
const wins = (side: string) => r.matches.filter((m) => m.winner === side).length;

console.log(`Tablić: ${matches} × ${players} igrača, do ${target}${novice ? ", s1 = početnik" : ""} (${Date.now() - t0} ms)`);
console.log(
  `greške karata ${r.cardErrors} · greške bodova ${r.scoreErrors} · odbijeni potezi ${r.illegalActions} · zaglavljeni ${r.stuck}`,
);
console.log(`odluka bota: prosjek ${r.decideAvgMs.toFixed(2)} ms, najduža ${r.decideMaxMs.toFixed(0)} ms`);
console.log(
  `ruke po meču: medijan ${pct(r.matches.map((m) => m.hands), 0.5)}, p90 ${pct(r.matches.map((m) => m.hands), 0.9)} · table po ruci ${(sum((m) => m.tablas) / totalHands).toFixed(2)}`,
);
console.log(`pobjede: s0 ${((wins("s0") / matches) * 100).toFixed(1)}% · s1 ${((wins("s1") / matches) * 100).toFixed(1)}%`);
console.log(`prikaz po potezu ${(sum((m) => m.showMs) / sum((m) => m.turns) / 1000).toFixed(2)} s`);
console.log(`procjena (min): medijan ${pct(mins, 0.5).toFixed(1)}, p10 ${pct(mins, 0.1).toFixed(1)}, p90 ${pct(mins, 0.9).toFixed(1)}`);
