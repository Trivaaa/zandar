"use client";

import { useEffect, useState } from "react";

import type { LeagueBoard, LeagueMe, LeagueStandingRow } from "@zandar/shared-types";

import { LeagueRules } from "@/components/league/LeagueRules";
import { LeagueScreen } from "@/components/league/LeagueScreen";
import { LeagueStrip } from "@/components/league/LeagueStrip";
import { MatchStatsLineView } from "@/components/MatchStatsRow";
import { StreakChallenge } from "@/components/streak/StreakChallenge";
import { TrophyIcon } from "@/components/icons";
import { seedLeague } from "@/lib/league";
import { endRow } from "@/lib/leagueView";
import { useQueryParam } from "@/lib/useQuery";

/**
 * `/dev/liga?s=…&v=strip|page|rules|end` — sva stanja lige bez servera.
 * s: join · first · play · capped · scheduled · closing · finished · winner · signed · empty · final
 */

const H = 3_600_000;
const D = 24 * H;
const RULES = { cap: 20, points: { win: 3, loss: 1, abandon: 0 }, eligibility: { game: "raub" as const, seats: 4, startScore: 21 } };
const NAMES = ["Mićo", "Dragan", "Nikola", "Zoran", "Jelena", "Bojana", "Kosta", "Vesna", "Asim", "Ljubo", "Tanja", "Edin"];
const AVATARS = ["lisica", "medvjed", "sova", "jez", "zec", undefined] as const;

function rows(meAt: number | null): LeagueStandingRow[] {
  const pts = [44, 39, 38, 38, 36, 33, 31, 28, 24, 18, 12, 5];
  return pts.map((p, i) => {
    const rank = 1 + pts.filter((x) => x > p).length;
    const avatar = AVATARS[i % AVATARS.length];
    return {
      rank,
      nickname: i === meAt ? "Ti_Ja" : NAMES[i]!,
      ...(avatar ? { avatar } : {}),
      profileId: (i === meAt ? "Ti_Ja" : NAMES[i]!).toLowerCase(),
      used: Math.min(20, 8 + i),
      points: p,
      ...(i === meAt ? { me: true as const } : {}),
    } as LeagueStandingRow;
  });
}

function scenario(s: string, now: number): { board: LeagueBoard; me: LeagueMe } {
  const league = { id: "r2", number: 2, name: "Sedmična Raub liga #2", startsAt: now - 2 * D, endsAt: now + 3 * D + 4 * H, winners: [], rules: RULES };
  const history = [{ id: "r1", number: 1, name: "Sedmična Raub liga #1", startsAt: now - 12 * D, endsAt: now - 5 * D, finalizedAt: now - 5 * D + 2 * H, winners: [{ nickname: "Mićo", points: 52 }] }];
  const entry = (used: number, points: number, rank: number | null) => ({
    leagueId: "r2", used, remaining: 20 - used, points, rank, completed: Math.max(0, used - 2), abandoned: used > 1 ? 1 : 0, inProgress: used > 0 ? 1 : 0, voided: 0,
  });
  const base = { status: "active" as const, league, standings: rows(null), history, serverNow: now };
  const none: LeagueMe = { entry: null, signup: "none", needsAccount: false };
  switch (s) {
    case "first":
      return { board: base, me: { ...none, entry: entry(0, 0, null) } };
    case "play":
      return { board: { ...base, standings: rows(4) }, me: { ...none, entry: entry(8, 36, 5) } };
    case "capped":
      return { board: { ...base, standings: rows(2) }, me: { ...none, entry: entry(20, 38, 3) } };
    case "scheduled":
      return { board: { ...base, status: "scheduled", league: { ...league, startsAt: now + 5 * H, endsAt: now + 7 * D }, standings: [] }, me: none };
    case "closing":
      return { board: { ...base, status: "closing", league: { ...league, endsAt: now - H }, standings: rows(4) }, me: { ...none, entry: entry(14, 36, 5) } };
    case "finished":
    case "final":
      return {
        board: { ...base, status: "finished", league: { ...league, endsAt: now - D, finalizedAt: now - D + 2 * H, winners: [{ nickname: "Mićo", points: 44 }] }, standings: rows(7) },
        me: { ...none, entry: entry(18, 28, 8) },
      };
    case "winner":
      return { board: { status: "none", league: null, standings: [], history, serverNow: now }, me: none };
    case "signed":
      return { board: { status: "none", league: null, standings: [], history, serverNow: now }, me: { ...none, signup: "pending" } };
    case "empty":
      return { board: { status: "none", league: null, standings: [], history: [], serverNow: now }, me: none };
    default:
      return { board: base, me: none };
  }
}

export default function DevLeague() {
  const s = useQueryParam("s") ?? "join";
  const v = useQueryParam("v") ?? "strip";
  const [now] = useState(() => Date.now());
  useEffect(() => seedLeague(scenario(s, now)), [s, now]);

  if (v === "page") return <LeagueScreen />;
  if (v === "rules") return <LeagueRules onClose={() => undefined} action={{ label: "Pridruži se", onConfirm: () => undefined }} />;
  // Kraj Raub partije kad je ligaška pobjeda ujedno treća zaredom: red
  // statistike + izazov + red lige (redoslijed kao u `RaubMatchEnd`).
  if (v === "streak") {
    const row = endRow({ leagueId: "r2", cap: 20, points: 21, rank: 4, outcome: "win", delta: 3, used: 9 });
    const names = [["1.", "Ti", "+12"], ["2.", "Dragana", "5"], ["3.", "Mićo", "18"], ["4.", "Zoran", "22"]];
    return (
      <div className="pk-card-scrim" data-game="raub">
        <div className="pk-card" role="dialog" aria-label="Kraj partije">
          <h3>Kraj partije</h3>
          <p>Pobijedio si!</p>
          <ol className="pk-card__list">
            {names.map(([pos, name, pts], i) => (
              <li key={name} {...(i === 0 ? { "data-first": true, "data-me": true } : {})}>
                <span className="pk-card__pos">{pos}</span>
                <span className="fo-name"><span className="pk-card__name">{name}</span></span>
                {i === 0 ? <small>ti</small> : null}
                <span className="rb-end__score">{pts}</span>
              </li>
            ))}
          </ol>
          <MatchStatsLineView line={{ kind: "streak", won: 15, streak: 3 }} />
          <StreakChallenge achievementId="dev-streak" game="raub" />
          <a className="lg-endrow" data-tone={row.tone} role="status">
            <TrophyIcon className="lg-endrow__icon" />
            <span>{row.text}</span>
            <span className="lg-endrow__go" aria-hidden="true">›</span>
          </a>
          <div className="pk-card__actions">
            <button type="button" className="pk-card__primary">Igraj ponovo</button>
            <button type="button" className="pk-card__secondary">Pogledaj sto</button>
            <button type="button" className="pk-card__secondary">Izađi</button>
          </div>
        </div>
      </div>
    );
  }
  if (v === "end") {
    const base = { leagueId: "r2", cap: 20, points: 21, rank: 4 } as const;
    return (
      <main className="screen" style={{ padding: 24, display: "grid", gap: 12, alignContent: "start" }}>
        <MatchStatsLineView line={{ kind: "win", won: 15 }} />
        {(["win", "loss", "abandon", "void"] as const).map((o) => (
          <p key={o} className="lg-endrow" data-tone={endRow({ ...base, outcome: o, delta: o === "win" ? 3 : o === "loss" ? 1 : 0, used: 9 }).tone}>
            {endRow({ ...base, outcome: o, delta: o === "win" ? 3 : o === "loss" ? 1 : 0, used: 9 }).text}
          </p>
        ))}
      </main>
    );
  }
  return (
    <main className="screen home">
      <div className="home__col" style={{ paddingTop: 24 }}>
        <LeagueStrip onPlay={() => undefined} />
        <p style={{ opacity: 0.6, fontSize: 12 }}>s={s}</p>
      </div>
    </main>
  );
}
