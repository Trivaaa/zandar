import { describe, test } from "node:test";
import assert from "node:assert/strict";

import type { LeagueBoard, LeagueMe } from "@zandar/shared-types";

import { bodova, cardLine, countdown, endRow, myCard, pageMode, sharedRanks, shortLeft, stripView } from "./leagueView";

const H = 3_600_000;
const D = 24 * H;
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const RULES = { cap: 20, points: { win: 3, loss: 1, abandon: 0 }, eligibility: { game: "raub" as const, seats: 4, startScore: 21 } };

function board(over: Omit<Partial<LeagueBoard>, "league"> & { league?: Partial<NonNullable<LeagueBoard["league"]>> | null } = {}): LeagueBoard {
  const { league, ...rest } = over;
  return {
    status: "active",
    league:
      league === null
        ? null
        : { id: "r1", number: 1, name: "Sedmična Raub liga #1", startsAt: NOW - 2 * D, endsAt: NOW + 3 * D + 4 * H, winners: [], rules: RULES, ...league },
    standings: [],
    history: [],
    serverNow: NOW,
    ...rest,
  };
}

function me(entry: Partial<NonNullable<LeagueMe["entry"]>> | null, signup: LeagueMe["signup"] = "none"): LeagueMe {
  return {
    entry: entry
      ? { leagueId: "r1", used: 0, remaining: 20, points: 0, rank: null, completed: 0, abandoned: 0, inProgress: 0, voided: 0, ...entry }
      : null,
    signup,
    needsAccount: false,
  };
}

describe("vrijeme", () => {
  test("countdown i kratko", () => {
    assert.equal(countdown(3 * D + 4 * H), "3 dana 4 h");
    assert.equal(countdown(D), "1 dan");
    assert.equal(countdown(5 * H + 20 * 60_000), "5 h 20 min");
    assert.equal(countdown(30_000), "1 min");
    assert.equal(shortLeft(3 * D + 4 * H), "još 3 dana");
    assert.equal(shortLeft(2 * H), "još 2 h");
    assert.equal(bodova(1), "1 bod");
    assert.equal(bodova(3), "3 boda");
    assert.equal(bodova(21), "21 bod");
    assert.equal(bodova(38), "38 bodova");
  });
});

describe("traka na početnoj", () => {
  test("nema lige ni istorije → ništa", () => {
    assert.equal(stripView(board({ status: "none", league: null }), null, NOW), null);
    assert.equal(stripView(null, null, NOW), null);
  });

  test("liga traje, nisi u njoj → Pridruži se", () => {
    const v = stripView(board(), me(null), NOW)!;
    assert.equal(v.kind, "join");
    assert.equal(v.target, "join");
    assert.match(v.detail, /^Još 3 dana/);
  });

  test("učesnik: bez partija, u igri, sve iskorišteno", () => {
    assert.equal(stripView(board(), me({}), NOW)!.kind, "first");
    const play = stripView(board(), me({ used: 8, points: 18, rank: 5 }), NOW)!;
    assert.equal(play.kind, "play");
    assert.equal(play.detail, "#5 · 18 bodova · 8/20 partija");
    const capped = stripView(board(), me({ used: 20, points: 34, rank: 5 }), NOW)!;
    assert.equal(capped.kind, "capped");
    assert.match(capped.detail, /20\/20 ✓/);
  });

  test("zakazana i zatvaranje", () => {
    const sched = board({ status: "scheduled", league: { startsAt: NOW + 2 * H, endsAt: NOW + 7 * D } });
    assert.equal(stripView(sched, me(null), NOW)!.kind, "join");
    assert.match(stripView(sched, me(null), NOW)!.detail, /Počinje za 2 h/);
    assert.equal(stripView(board({ status: "closing" }), me({ used: 3 }), NOW)!.kind, "closing");
  });

  test("završena: 3 dana rezultat, poslije pobjednik i prijava", () => {
    const done = board({
      status: "finished",
      league: { finalizedAt: NOW - D, winners: [{ nickname: "Mićo", points: 52 }] },
      standings: [{ rank: 12, nickname: "Ja", used: 18, points: 32, me: true }],
    });
    const v = stripView(done, me({ used: 18 }), NOW)!;
    assert.equal(v.kind, "finished");
    assert.equal(v.detail, "Pobjednik: Mićo · Ti si #12");
    const later = stripView(done, me(null), NOW + 3 * D)!;
    assert.equal(later.kind, "winner");
    assert.equal(later.detail, "Mićo · 52 boda");
    assert.equal(later.target, "signup");
    assert.equal(stripView(done, me(null, "pending"), NOW + 3 * D)!.kind, "signed_up");
  });

  test("dijeljeni pobjednici se navode zajedno", () => {
    const done = board({ status: "finished", league: { finalizedAt: NOW - 5 * D, winners: [{ nickname: "A", points: 40 }, { nickname: "B", points: 40 }] } });
    assert.equal(stripView(done, me(null), NOW)!.detail, "A i B · 40 bodova");
  });
});

describe("kartica, kraj partije, stranica", () => {
  test("Raub kartica", () => {
    assert.equal(cardLine(board(), me(null)), "Liga u toku");
    assert.equal(cardLine(board(), me({ used: 8, rank: 5 })), "Liga: #5 · 8/20");
    assert.equal(cardLine(board({ status: "finished" }), me({ used: 8 })), null);
  });

  test("red na kraju partije", () => {
    const base = { leagueId: "r1", cap: 20, points: 21, rank: 4 } as const;
    assert.equal(endRow({ ...base, outcome: "win", delta: 3, used: 9 }).text, "Raub liga: +3 boda · 9/20 · #4");
    assert.equal(endRow({ ...base, outcome: "loss", delta: 1, used: 9 }).text, "Raub liga: +1 bod · 9/20 · #4");
    assert.equal(endRow({ ...base, outcome: "abandon", delta: 0, used: 20 }).text, "Raub liga: 0 bodova · 20/20 · #4 · sve partije odigrane");
    assert.equal(endRow({ ...base, outcome: "void", delta: 0, used: 8 }).tone, "void");
  });

  test("stranica i moja kartica", () => {
    assert.equal(pageMode(null, false), "loading");
    assert.equal(pageMode(null, true), "error");
    assert.equal(pageMode(board({ status: "none", league: null }), false), "empty");
    assert.equal(pageMode(board({ status: "finished" }), false), "final");
    const card = myCard(board(), me({ used: 8, completed: 6, abandoned: 1, inProgress: 1, points: 18, rank: 5, remaining: 12 }))!;
    assert.equal(card.breakdown, "6 završeno · 1 napušteno · 1 u toku");
    assert.equal(card.rank, "#5");
    assert.equal(myCard(board(), me(null)), null);
    assert.match(myCard(board(), me({ used: 20, remaining: 0 }))!.note!, /20\/20/);
  });

  test("dijeljena mjesta", () => {
    assert.deepEqual(sharedRanks([{ rank: 1 }, { rank: 2 }, { rank: 2 }, { rank: 4 }]), [false, true, true, false]);
  });
});
