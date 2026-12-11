"use client";

import { useEffect, useMemo, useState } from "react";
import {
  applyRaubAction,
  createRaubMatch,
  createRaubRules,
  createSeededRandom,
  getRaubView,
  selectRaubBotAction,
  startRaubHand,
} from "@zandar/game-core";
import { parseTableTheme, type PublicPlayer, type RaubGamePayload, type RaubGameState } from "@zandar/shared-types";

import { RaubScreen } from "@/components/raub/RaubScreen";
import { useQueryParam } from "@/lib/useQuery";

/**
 * Dev pregled Raub stola — stanja sa table „UI · Raub — kompletan UI" bez
 * servera. /dev/* je 404 u produkciji.
 *
 * Stanja NISU ručno pisana: pravi motor (game-core) i bot vode meč iz zadatog
 * sjemena dok ne stignu do traženog koraka, pa je svako stanje moguće u igri.
 * Ti si uvijek `p0` (dolje).
 *
 *   /dev/raub?s=sevenChoice&n=4  sedmica na talonu, ti dijeliš: Štih / Dalje (n = 2 | 3 | 4)
 *   /dev/raub?s=bid           5 · licitacija, ti na potezu (Raub dozvoljen)
 *   /dev/raub?s=bidLow        licitacija na 10/9/8, imaš sedmicu: samo Moja / Dalje
 *   /dev/raub?s=bidNone       licitacija na 10/9/8 bez sedmice: samo Dalje
 *   /dev/raub?s=moja          neko je rekao „Moja” (oznaka nosioca, uzeta karta na stolu)
 *   /dev/raub?s=bid2          6 · druga karta na talonu, čeka se drugi
 *   /dev/raub?s=discard       7 · višak (5 karata, karta s talona zaključana)
 *   /dev/raub?s=going         Idem / Ne idem
 *   /dev/raub?s=seven         sedmica uzeta s talona, ostaje na stolu
 *   /dev/raub?s=exchange      8 · zamjena, ti na potezu
 *   /dev/raub?s=mojaSeven     svi su zamijenili, a ti imaš sedmicu aduta: ponuda „sedmica za
 *                            kartu s talona” (odluka 37)
 *   /dev/raub?s=trick         9 · štih, moraš odgovoriti (zatamnjene karte)
 *   /dev/raub?s=declarer      10 · ti si nosilac
 *   /dev/raub?s=handEnd       11 · kraj ruke ×2 (poslije refe)
 *   /dev/raub?s=refa          12 · refa
 *   /dev/raub?s=refaSeven     refa čeka, djelilac još nije odlučio o sedmici (×2)
 *   /dev/raub?s=refaStih      Štih uz refu na čekanju (ruka ×1, pločica „Refa čeka"); &refe=2 za dvije
 *   /dev/raub?s=table         13 · tabela rezultata
 *   /dev/raub?s=end           14 · kraj partije (&quick=0 → Revanš)
 *   /dev/raub?s=lastPlay&then=play  zadnja karta partije padne poslije 1,5 s (štih, pa rezultat);
 *                            s=lastPlayHand — isto za kraj ruke
 *   /dev/raub?s=pause | vote  prekid veze (pauza / glasanje)
 *   /dev/raub?s=exchange&then=exchange&ex=2  zamjena teče: svakih 1,5 s jedan igrač
 *                            (ti mijenjaš `ex` karata, botovi po svom) — provjera leta iz špila
 *   /dev/raub?table=wood|cloth · &seed=N
 *
 * URL je osnova (headless Chrome ne klikće); akcije samo pišu u konzolu.
 */

const NAMES = ["Zvonko", "Marko", "Milica.K", "Goga"];
const ME = "p0";

function players(n: number, away?: string): PublicPlayer[] {
  return NAMES.slice(0, n).map((name, i) => ({
    id: `p${i}`,
    displayName: name,
    seatIndex: i,
    isHost: i === 0,
    connectionStatus: `p${i}` === away ? "reconnecting" : "connected",
    avatar: (["sova", null, "lisica", null] as const)[i] ?? null,
    // Igrač sa slikom ima profil (kao u stvarnosti) — vidi „Dodaj" na kraju partije.
    profileId: i === 2 ? `uid-p${i}` : null,
  })) as PublicPlayer[];
}

type Pred = (s: RaubGameState) => boolean;

const onMyTurn = (step: RaubGameState["step"]): Pred => (s) =>
  s.phase === "playing" && s.step === step && s.currentPlayerId === ME;

/** Sljedeća karta završava ruku i daje fazu `phase`. */
const lastCardGives = (phase: RaubGameState["phase"]): Pred => (s) => {
  if (s.phase !== "playing" || s.step !== "tricks") return false;
  const pid = s.currentPlayerId!;
  const cardId = getRaubView(s, pid).legalCardIds?.[0];
  return !!cardId && applyRaubAction(s, pid, { type: "play", cardId }).phase === phase;
};

const SCENARIOS: Record<string, Pred> = {
  sevenChoice: onMyTurn("seven_choice"),
  bid: (s) => onMyTurn("bidding")(s) && s.talonFlips === 1 && getRaubView(s, ME).bidOptions?.raub === true,
  bidLow: (s) => {
    if (!onMyTurn("bidding")(s)) return false;
    const o = getRaubView(s, ME).bidOptions;
    return o?.raub === false && o.moja === true;
  },
  bidNone: (s) => {
    if (!onMyTurn("bidding")(s) || s.talon.at(-1)?.rank === "7") return false;
    const o = getRaubView(s, ME).bidOptions;
    return o?.raub === false && o.moja === false;
  },
  moja: (s) => s.phase === "playing" && s.scenario === "moja" && s.step === "going" && s.declarerId !== ME,
  // Za `then=raub` / `then=moja`: drugi igrač je na potezu i smije to reći.
  raubOther: (s) =>
    s.phase === "playing" && s.step === "bidding" && s.currentPlayerId !== ME &&
    getRaubView(s, s.currentPlayerId!).bidOptions?.raub === true,
  mojaSevenOther: (s) => {
    if (s.phase !== "playing" || s.step !== "bidding" || s.currentPlayerId === ME) return false;
    const offered = s.talon.at(-1);
    const seat = s.seats.find((x) => x.playerId === s.currentPlayerId)!;
    return (
      getRaubView(s, s.currentPlayerId!).bidOptions?.moja === true &&
      !!offered && seat.hand.some((c) => c.rank === "7" && c.suit === offered.suit)
    );
  },
  bid2: (s) => s.phase === "playing" && s.step === "bidding" && s.talonFlips === 2 && s.currentPlayerId !== ME,
  discard: onMyTurn("discard_extra"),
  going: onMyTurn("going"),
  // Sedmica na talonu: djelilac je uzima pri dijeljenju — mora ostati vidljiva.
  seven: (s) => s.phase === "playing" && s.scenario === "seven" && s.step === "going" && s.dealerId !== ME,
  exchange: onMyTurn("exchange"),
  mojaSeven: (s) =>
    onMyTurn("swap_seven")(s) && s.scenario === "moja" &&
    s.exchangeOrder !== null && s.exchangeIndex >= s.exchangeOrder.length,
  trick: (s) => {
    if (!onMyTurn("tricks")(s)) return false;
    const plays = s.tricks.at(-1)?.plays.length ?? 0;
    const hand = s.seats.find((x) => x.playerId === ME)!.hand.length;
    const legal = getRaubView(s, ME).legalCardIds?.length ?? hand;
    return plays > 0 && legal < hand;
  },
  declarer: (s) => onMyTurn("tricks")(s) && s.declarerId === ME,
  handEnd: (s) => s.phase === "hand_complete" && !s.lastHand!.void && s.lastHand!.multiplier === 2,
  refa: (s) => s.phase === "hand_complete" && s.lastHand!.void,
  refaSeven: (s) => s.phase === "playing" && s.step === "seven_choice" && s.pendingRefas > 0,
  refaStih: (s) => s.phase === "playing" && s.scenario === "seven" && s.step === "tricks" && s.pendingRefas > 0,
  table: (s) => s.phase === "hand_complete" && s.history.length >= 7,
  end: (s) => s.phase === "match_finished",
  lastPlay: lastCardGives("match_finished"),
  lastPlayHand: lastCardGives("hand_complete"),
};

/** Bot vodi sve (i tebe) dok `pred` ne važi; nova ruka kreće sama. */
function drive(n: number, seed: number, pred: Pred): RaubGameState {
  const rng = createSeededRandom(seed);
  let s = createRaubMatch({
    roomId: "dev",
    matchId: "dev",
    playerIds: NAMES.slice(0, n).map((_, i) => `p${i}`),
    rules: createRaubRules(n as 2 | 3 | 4),
    rng,
  });
  for (let i = 0; i < 6000; i++) {
    if (pred(s)) return s;
    if (s.phase === "match_finished") break;
    if (s.phase === "hand_complete") {
      s = startRaubHand(s, rng);
      continue;
    }
    const pid = s.currentPlayerId!;
    s = applyRaubAction(s, pid, selectRaubBotAction(getRaubView(s, pid), undefined, rng));
  }
  return s;
}

/** Stanje scenarija (prije `then` koraka). */
function scenarioState(name: string, n: number, seed: number): RaubGameState {
  const key = name === "pause" || name === "vote" ? "bid" : name;
  const pred = SCENARIOS[key] ?? SCENARIOS.bid!;
  let s: RaubGameState | null = null;
  // Isto sjeme daje isto stanje; ako ga nema, sljedeće sjeme.
  for (let k = 0; k < 40 && !s; k++) {
    const candidate = drive(n, seed + k, pred);
    if (pred(candidate)) s = candidate;
  }
  s ??= drive(n, seed, () => false);
  return s;
}

function scenario(
  name: string,
  n: number,
  seed: number,
  now: number,
  then: string | null,
  steps = 0,
  ex = 2,
): RaubGamePayload {
  let s = scenarioState(name, n, seed);
  if (then === "raub" || then === "moja") s = applyRaubAction(s, s.currentPlayerId!, { type: "bid", bid: then });
  if (then === "play") {
    const pid = s.currentPlayerId!;
    s = applyRaubAction(s, pid, { type: "play", cardId: getRaubView(s, pid).legalCardIds![0]! });
  }
  if (then === "exchange") {
    const rng = createSeededRandom(seed);
    for (let i = 0; i < steps && s.phase === "playing" && (s.step === "exchange" || s.step === "discard_extra"); i++) {
      const pid = s.currentPlayerId!;
      const v = getRaubView(s, pid);
      s =
        pid === ME && s.step === "exchange"
          ? applyRaubAction(s, pid, {
              type: "exchange",
              cardIds: v.myCards.filter((c) => c.id !== s.lockedCardId).slice(0, Math.min(ex, v.maxExchange)).map((c) => c.id),
            })
          : applyRaubAction(s, pid, selectRaubBotAction(v, undefined, rng));
    }
  }
  const away = name === "pause" || name === "vote" ? `p${Math.min(2, n - 1)}` : undefined;
  return {
    ...getRaubView(s, ME),
    players: players(n, away),
    interruption:
      name === "pause"
        ? { kind: "paused", startedAt: now - 30_000, endsAt: now + 90_000 }
        : name === "vote"
          ? { kind: "vote", startedAt: now, endsAt: now + 60_000, votes: {} }
          : null,
    ...(s.phase === "playing" && !away ? { turnDeadline: now + 11_000 } : {}),
  };
}

export default function RaubDevPage() {
  const s = useQueryParam("s") ?? "bid";
  const n = Math.max(2, Math.min(4, Number(useQueryParam("n") ?? 4) || 4));
  const seed = Number(useQueryParam("seed") ?? 1) || 1;
  const quick = useQueryParam("quick") !== "0";
  const table = parseTableTheme(useQueryParam("table"));
  // Rok poteza od trenutka otvaranja stranice (render mora biti čist).
  const [now] = useState(() => Date.now());
  // `then=raub|moja`: poslije 1,5 s igrač na potezu to kaže (provjera leta karte).
  const then = useQueryParam("then");
  const [stepped, setStepped] = useState(false);
  const [steps, setSteps] = useState(0);
  // `auto=1`: brojčanik sljedeće ruke (sto sa bar dva čovjeka).
  const auto = useQueryParam("auto") === "1";
  const ex = Math.max(0, Math.min(4, Number(useQueryParam("ex") ?? 2) || 0));
  // `refe=N`: broj refa na čekanju u prikazu (dvije zaredom su rijetke).
  const refe = Number(useQueryParam("refe") ?? 0) || 0;
  useEffect(() => {
    if (!then) return;
    const t = setTimeout(() => setStepped(true), 1500);
    // `then=exchange`: jedan potez zamjene svakih 1,5 s.
    const iv = then === "exchange" ? setInterval(() => setSteps((k) => k + 1), 1500) : null;
    return () => {
      clearTimeout(t);
      if (iv) clearInterval(iv);
    };
  }, [then]);
  const view = useMemo(
    () => scenario(s, n, seed, now, stepped ? then : null, steps, ex),
    [s, n, seed, now, stepped, then, steps, ex],
  );
  const shown = refe > 0 ? { ...view, pendingRefas: refe } : view;
  const log = (label: string) => async (...args: unknown[]) => console.info(`[raub dev] ${label}`, ...args);
  return (
    <RaubScreen
      key={`${s}-${n}-${seed}`}
      state={auto ? { ...shown, nextHandAt: now + 30_000 } : shown}
      tableTheme={table}
      isQuickPlay={quick}
      onAction={log("action")}
      onNextHand={log("nextHand")}
      onRematch={log("rematch")}
      onNewTable={log("newTable")}
      onReact={log("react")}
      onLeave={() => console.info("[raub dev] leave")}
      onWaitMore={log("waitMore")}
      onAbandonVote={log("vote")}
      activeReactions={[]}
      initialTableOpen={s === "table"}
    />
  );
}
