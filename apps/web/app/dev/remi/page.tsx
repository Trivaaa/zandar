"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  REMI_PACE,
  applyRemiAction,
  createRemiMatch,
  createRemiRules,
  createSeededRandom,
  finishRemiMatchEarly,
  getRemiView,
  remiPresentationMs,
  selectRemiBotAction,
  DEFAULT_REMI_BOT_CONFIG,
  startRemiHand,
} from "@zandar/game-core";
import {
  parseTableTheme,
  type PublicPlayer,
  type RemiAction,
  type RemiGamePayload,
  type RemiGameState,
  type RemiPace,
} from "@zandar/shared-types";

import { RemiScreen } from "@/components/remi/RemiScreen";
import { REMI_TOKENS, type RemiTokens } from "@/lib/remiLayout";
import { useQueryParam } from "@/lib/useQuery";
import { remiClarityPreview } from "@/lib/remiPreview";

/**
 * Dev pregled Remi stola — igra se PRAVI motor u pregledaču (bez servera), pa su
 * tempo, raspored i prelazi isti kao za stolom. /dev/* je 404 u produkciji.
 *
 *   /dev/remi                     igraj protiv protivnika (isti bot kao na serveru)
 *   ?n=2|3|4 · ?seed=N
 *   ?auto=1                       i mene vodi bot — gledanje tempa
 *   ?skip=N                       preskoči N poteza prije prikaza
 *   ?s=handEnd | end | table | pause | vote | abandoned
 *   ?tune=1                       klizači za tempo i raspored
 *   ?table=wood|cloth
 */
const NAMES = ["Ti", "Ana", "Marko", "Jelena"];
const ME = "p0";

function players(n: number, away: boolean): PublicPlayer[] {
  return NAMES.slice(0, n).map((displayName, i) => ({
    id: `p${i}`,
    displayName,
    seatIndex: i,
    isHost: i === 0,
    connectionStatus: away && i === 1 ? "reconnecting" : "connected",
    avatar: (["sova", "lisica", null, "medvjed"] as const)[i] ?? null,
    // Igrači sa slikom imaju profil (kao u stvarnosti) — vide „Dodaj" na kraju partije.
    profileId: i === 1 || i === 3 ? `uid-p${i}` : null,
  })) as PublicPlayer[];
}

function botMove(s: RemiGameState, rng: () => number): RemiGameState {
  const pid = s.currentPlayerId!;
  return applyRemiAction(s, pid, selectRemiBotAction(getRemiView(s, pid), DEFAULT_REMI_BOT_CONFIG, rng), rng);
}

function build(n: 2 | 3 | 4, seed: number, scenario: string, skip: number): { state: RemiGameState; rng: () => number } {
  const rng = createSeededRandom(seed);
  let s = createRemiMatch({
    roomId: "dev",
    matchId: `dev-${seed}-${scenario}-${skip}`,
    playerIds: Array.from({ length: n }, (_, i) => `p${i}`),
    rules: createRemiRules(n),
    rng,
    dealerId: `p${n - 1}`,
  });
  for (let i = 0; i < skip && s.phase === "playing"; i++) s = botMove(s, rng);
  if (scenario === "clarity") s = remiClarityPreview(s);
  if (scenario === "handEnd") while (s.phase === "playing") s = botMove(s, rng);
  if (scenario === "end" || scenario === "table") {
    const hands = scenario === "end" ? 5 : 3;
    while (s.phase !== "match_finished" && s.history.length < hands) {
      s = s.phase === "hand_complete" ? startRemiHand(s, rng) : botMove(s, rng);
    }
  }
  if (scenario === "abandoned") s = finishRemiMatchEarly(s);
  return { state: s, rng };
}

export default function DevRemiPage() {
  const n = (Number(useQueryParam("n")) || 4) as 2 | 3 | 4;
  const seed = Number(useQueryParam("seed")) || 7;
  const scenario = useQueryParam("s") ?? "play";
  const skip = Number(useQueryParam("skip")) || 0;
  const auto = useQueryParam("auto") === "1";
  const tune = useQueryParam("tune") === "1";
  const theme = useQueryParam("table");
  const [pace, setPace] = useState<RemiPace>({ ...REMI_PACE });
  const [tokens, setTokens] = useState<RemiTokens>({ ...REMI_TOKENS });
  const [speed, setSpeed] = useState(1);
  const [run, setRun] = useState(0);
  return (
    <>
      <Game
        key={`${n}-${seed}-${scenario}-${skip}-${run}`}
        {...{ n, seed, scenario, skip, auto, tokens }}
        pace={Object.fromEntries(Object.entries(pace).map(([k, v]) => [k, Math.round(v / speed)])) as unknown as RemiPace}
        theme={theme ? parseTableTheme(theme) : undefined}
      />
      {tune ? (
        <Tuner
          {...{ pace, setPace, tokens, setTokens, speed, setSpeed }}
          onRestart={() => setRun((x) => x + 1)}
        />
      ) : null}
    </>
  );
}

function Game({
  n,
  seed,
  scenario,
  skip,
  auto,
  pace,
  tokens,
  theme,
}: {
  n: 2 | 3 | 4;
  seed: number;
  scenario: string;
  skip: number;
  auto: boolean;
  pace: RemiPace;
  tokens: RemiTokens;
  theme: ReturnType<typeof parseTableTheme> | undefined;
}) {
  const [game] = useState(() => build(n, seed, scenario, skip));
  const paceRef = useRef(pace);
  useEffect(() => {
    paceRef.current = pace;
  }, [pace]);
  const payload = useCallback(
    (s: RemiGameState, show: number): RemiGamePayload => {
      const now = Date.now();
      const kind = scenario === "pause" ? ("paused" as const) : scenario === "vote" ? ("vote" as const) : null;
      return {
        ...getRemiView(s, ME),
        players: players(n, kind !== null),
        pace: paceRef.current,
        interruption: kind ? { kind, startedAt: now, endsAt: now + 60_000, votes: {} } : null,
        ...(s.phase === "playing" ? { turnStartsAt: now + show, turnDeadline: now + show + (s.currentPlayerId === ME && !s.seats.find((seat) => seat.playerId === ME)?.opened ? 120_000 : 60_000) } : {}),
      };
    },
    [n, scenario],
  );
  const [live, setLive] = useState<{ s: RemiGameState; p: RemiGamePayload } | null>(null);

  // Prvo stanje tek u pregledaču (koristi sat).
  useEffect(() => {
    const t = setTimeout(
      () => setLive({ s: game.state, p: payload(game.state, remiPresentationMs({ ...game.state, dealNo: 0 }, game.state, paceRef.current)) }),
      0,
    );
    return () => clearTimeout(t);
  }, [game, payload]);

  const advance = useCallback(
    (prev: RemiGameState, next: RemiGameState) =>
      setLive((current) => {
        const p = payload(next, remiPresentationMs(prev, next, paceRef.current));
        if (current && prev.matchId === next.matchId && prev.dealNo === next.dealNo && prev.turnNo === next.turnNo && prev.currentPlayerId === next.currentPlayerId) {
          p.turnStartsAt = current.p.turnStartsAt;
          p.turnDeadline = current.p.turnDeadline;
        }
        return { s: next, p };
      }),
    [payload],
  );

  useEffect(() => {
    if (!live || live.s.phase !== "playing" || live.p.interruption) return;
    const pid = live.s.currentPlayerId!;
    if (pid === ME && !auto) return;
    const wait = Math.max(0, (live.p.turnStartsAt ?? 0) - Date.now()) + 900;
    const t = setTimeout(() => advance(live.s, botMove(live.s, game.rng)), wait);
    return () => clearTimeout(t);
  }, [live, auto, advance, game]);

  if (!live) return null;
  return (
    <RemiScreen
      state={live.p}
      tableTheme={theme}
      tokens={tokens}
      isQuickPlay
      noRotate
      initialTableOpen={scenario === "table"}
      onAction={async (a: RemiAction) => {
        await new Promise((r) => setTimeout(r, 120)); // kao mreža
        advance(live.s, applyRemiAction(live.s, ME, a, game.rng));
      }}
      onNextHand={async () => advance(live.s, startRemiHand(live.s, game.rng))}
      onRematch={async () => console.info("[remi dev] revanš")}
      onNewTable={async () => console.info("[remi dev] novi sto")}
      onReact={async () => undefined}
      onLeave={() => console.info("[remi dev] izlazak")}
      activeReactions={[]}
    />
  );
}

/** Klizači: tempo i raspored uživo, pa „Kopiraj" daje vrijednosti za kod / `REMI_PACE_JSON`. */
function Tuner({
  pace,
  setPace,
  tokens,
  setTokens,
  speed,
  setSpeed,
  onRestart,
}: {
  pace: RemiPace;
  setPace: (p: RemiPace) => void;
  tokens: RemiTokens;
  setTokens: (t: RemiTokens) => void;
  speed: number;
  setSpeed: (n: number) => void;
  onRestart: () => void;
}) {
  const [open, setOpen] = useState(true);
  const row = (label: string, value: number, max: number, onChange: (v: number) => void, step = 10) => (
    <label key={label} style={{ display: "grid", gridTemplateColumns: "92px 1fr 44px", gap: 6, alignItems: "center" }}>
      <span>{label}</span>
      <input type="range" min={0} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b style={{ textAlign: "right" }}>{value}</b>
    </label>
  );
  return (
    <div
      style={{
        position: "fixed",
        right: 8,
        top: 60,
        zIndex: 2000,
        width: 270,
        maxHeight: "80vh",
        overflow: "auto",
        padding: 10,
        borderRadius: 10,
        background: "rgba(12,12,12,.93)",
        color: "#eee",
        font: "12px/1.4 system-ui",
      }}
    >
      <button type="button" onClick={() => setOpen(!open)} style={{ fontWeight: 700 }}>
        {open ? "▾" : "▸"} Podešavanje
      </button>
      {open ? (
        <>
          <div style={{ display: "flex", gap: 4, margin: "6px 0" }}>
            {[0.25, 0.5, 1, 1.5, 2].map((v) => (
              <button key={v} type="button" onClick={() => setSpeed(v)} style={{ padding: "2px 6px", background: v === speed ? "#c9a227" : "#333" }}>
                {v}×
              </button>
            ))}
            <button type="button" onClick={onRestart} style={{ padding: "2px 6px", background: "#333" }}>
              Ponovi
            </button>
          </div>
          {(Object.keys(pace) as (keyof RemiPace)[]).map((key) =>
            row(key, pace[key], key === "maxTurnMs" ? 15000 : 3000, (v) => setPace({ ...pace, [key]: v })),
          )}
          <button type="button" style={{ background: "#333", padding: "2px 8px" }} onClick={() => void navigator.clipboard.writeText(JSON.stringify(pace))}>
            Kopiraj REMI_PACE_JSON
          </button>
          <hr style={{ margin: "8px 0", opacity: 0.3 }} />
          {(Object.keys(tokens) as (keyof RemiTokens)[]).map((key) =>
            row(key, tokens[key], key === "meldStep" ? 1 : 160, (v) => setTokens({ ...tokens, [key]: v }), key === "meldStep" ? 0.02 : 1),
          )}
          <button type="button" style={{ background: "#333", padding: "2px 8px" }} onClick={() => void navigator.clipboard.writeText(JSON.stringify(tokens, null, 2))}>
            Kopiraj raspored
          </button>
        </>
      ) : null}
    </div>
  );
}
