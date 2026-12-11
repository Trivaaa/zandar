import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { applyOutcome, isStreakMilestone, type GameId, type GameStats, type MatchOutcome, type StatsUpdatePayload } from "@zandar/shared-types";

import type { MatchResult, PlayerOutcome } from "./profile/outcomes";
import { recordMatchResults } from "./profile/results";
import { createMemoryProfileStore } from "./profile/store";
import {
  humanOpponents,
  readStreakSharePercent,
  streakDecision,
  streakShareArm,
  withStreakMilestone,
} from "./streakShare";

/** Niz ishoda kroz `applyOutcome`; vraća indekse (od 1) partija koje su zaradile niz. */
function milestonesOf(outcomes: MatchOutcome[]): number[] {
  let s: GameStats | undefined;
  const hits: number[] = [];
  outcomes.forEach((o, i) => {
    const next = applyOutcome(s, o, i);
    if (isStreakMilestone(s ?? null, next)) hits.push(i + 1);
    s = next;
  });
  return hits;
}

describe("isStreakMilestone (AC-01, 03, 06, 07)", () => {
  test("tri pobjede zaredom → jedan niz, na trećoj", () => {
    assert.deepEqual(milestonesOf(["win", "win", "win"]), [3]);
  });
  test("4. i 5. pobjeda nisu novi niz", () => {
    assert.deepEqual(milestonesOf(["win", "win", "win", "win", "win"]), [3]);
  });
  test("poraz prekida; poslije novih tri — novi niz", () => {
    assert.deepEqual(milestonesOf(["win", "win", "win", "loss", "win", "win", "win"]), [3, 7]);
  });
  test("pobjeda, pobjeda, poraz, pobjeda → niz 1, bez niza", () => {
    assert.deepEqual(milestonesOf(["win", "win", "loss", "win"]), []);
  });
  test("napuštanje prekida niz kao poraz (isto kao profil)", () => {
    assert.deepEqual(milestonesOf(["win", "win", "abandon", "win"]), []);
  });
});

describe("readStreakSharePercent (fail-closed)", () => {
  test("produkcija bez vrijednosti → 0, staging/dev → 100", () => {
    assert.equal(readStreakSharePercent({ APP_ENV: "production" }), 0);
    assert.equal(readStreakSharePercent({ APP_ENV: "staging" }), 100);
    assert.equal(readStreakSharePercent({}), 100);
  });
  test("ispravna vrijednost važi; neispravna se ponaša kao da je nema", () => {
    assert.equal(readStreakSharePercent({ APP_ENV: "production", STREAK_SHARE_PERCENT: "80" }), 80);
    assert.equal(readStreakSharePercent({ APP_ENV: "staging", STREAK_SHARE_PERCENT: "0" }), 0);
    for (const raw of ["101", "-1", "50%", "abc", "", "1e2"]) {
      assert.equal(readStreakSharePercent({ APP_ENV: "production", STREAK_SHARE_PERCENT: raw }), 0, raw);
    }
  });
});

describe("streakShareArm", () => {
  test("isti uid → ista grupa; 0 i 100 su krajnosti", () => {
    assert.equal(streakShareArm("u1", 50), streakShareArm("u1", 50));
    assert.equal(streakShareArm("u1", 0), "holdout");
    assert.equal(streakShareArm("u1", 100), "treatment");
  });
  test("80 % daje otprilike 80 % treatment", () => {
    let t = 0;
    for (let i = 0; i < 4000; i++) if (streakShareArm(`uid-${i}`, 80) === "treatment") t++;
    assert.ok(t > 3000 && t < 3400, `treatment ${t}/4000`);
  });
});

test("humanOpponents broji ljude, ne botove", () => {
  assert.equal(humanOpponents(["bot:2", "u9", "human", "bot:3"]), 2);
});

const WIN: MatchResult = { outcome: "win", place: 1, players: 4, mode: "quick_play", opponents: ["bot:2", "u2", "bot:3"], hands: 5 };

/** Isti tok kao `statsNotifier`: upis → odluka → payload. */
function play(percent = 100) {
  const store = createMemoryProfileStore();
  const sent: StatsUpdatePayload[] = [];
  const events: NonNullable<ReturnType<typeof streakDecision>>["event"][] = [];
  const finish = (matchId: string, result: MatchResult, g: GameId = "raub") =>
    recordMatchResults(store, matchId, g, [{ uid: "u1", playerId: "p1", result }], undefined, (o: PlayerOutcome, stats) => {
      const decision = streakDecision(o, stats, matchId, g, percent, "web");
      if (decision) events.push(decision.event);
      sent.push(withStreakMilestone({ matchId, game: g, outcome: o.result.outcome, before: stats.before, after: stats.after }, decision, 1000));
    });
  return { sent, events, finish };
}

describe("tok kraja partije (memorija)", () => {
  test("treća pobjeda: jedan događaj i milestone u payloadu; ponovljena dostava ništa (AC-05)", async () => {
    const { sent, events, finish } = play();
    await finish("m1", WIN);
    await finish("m2", WIN);
    await finish("m3", WIN);
    await finish("m3", WIN);
    assert.equal(sent.length, 3);
    assert.equal(events.length, 1);
    assert.deepEqual(events[0], {
      achievement_id: "m3",
      game: "raub",
      mode: "quick_play",
      players: 4,
      vs_humans: 1,
      arm: "treatment",
      platform: "web",
    });
    assert.deepEqual(sent[2]?.milestone, { threshold: 3, earnedAt: 1000 });
    assert.equal(sent[0]?.milestone, undefined);
    assert.equal(sent[1]?.milestone, undefined);
  });

  test("igre su odvojene: dvije u Raubu i jedna u Beli nisu niz (AC-02)", async () => {
    const { events, finish } = play();
    await finish("m1", WIN, "raub");
    await finish("m2", WIN, "raub");
    await finish("m3", WIN, "bela");
    assert.equal(events.length, 0);
  });

  test("holdout: događaj ide (grupa poznata), payload bez milestone", async () => {
    const { sent, events, finish } = play(0);
    for (const id of ["m1", "m2", "m3"]) await finish(id, WIN);
    assert.equal(events.length, 1);
    assert.equal(events[0]?.arm, "holdout");
    assert.ok(sent.every((p) => p.milestone === undefined));
  });

  test("payload klijentu nikad ne nosi sastav stola (HARD RULE 3)", async () => {
    const { sent, finish } = play();
    for (const id of ["m1", "m2", "m3"]) await finish(id, WIN);
    for (const p of sent) {
      const keys = ["after", "before", "game", "matchId", "outcome", ...(p.milestone ? ["milestone"] : [])];
      assert.deepEqual(Object.keys(p).sort(), keys.sort());
      assert.doesNotMatch(JSON.stringify(p), /bot|opponents|u2/);
    }
  });
});
