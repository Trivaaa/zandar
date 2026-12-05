import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  BUG_QUIET_MS,
  DEFAULT_REVIEW_CONFIG,
  EMPTY_REVIEW_STATE,
  FRICTION_QUIET_MS,
  countMatch,
  decideReviewAsk,
  isMatchOverPhase,
  parseReviewConfig,
  parseReviewState,
  type ReviewState,
} from "./reviewAsk";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function decide(state: Partial<ReviewState> = {}, over: Partial<Parameters<typeof decideReviewAsk>[0]> = {}) {
  return decideReviewAsk({
    won: true,
    quickPlay: true,
    days: 2,
    version: "v2",
    state: { ...EMPTY_REVIEW_STATE, matches: 3, ...state },
    now: NOW,
    ...over,
  });
}

describe("decideReviewAsk", () => {
  test("2. dan, 3 partije, pobjeda u brzoj igri → pita", () => {
    assert.deepEqual(decide(), { ask: true });
  });

  test("bez iskustva ili trenutka: ne pita i ne bilježi razlog", () => {
    const no = { ask: false, reason: null };
    assert.deepEqual(decide({}, { won: false }), no);
    assert.deepEqual(decide({}, { quickPlay: false }), no);
    assert.deepEqual(decide({}, { days: 1 }), no);
    assert.deepEqual(decide({ matches: 2 }), no);
  });

  test("razmak 15 dana, i tek u novijoj verziji", () => {
    const asked = { asks: 1, lastAskVersion: "v1" };
    assert.deepEqual(decide({ ...asked, lastAskAt: NOW - 15 * DAY + 1 }), { ask: false, reason: "cooldown" });
    assert.deepEqual(decide({ ...asked, lastAskAt: NOW - 15 * DAY }), { ask: true });
    assert.deepEqual(decide({ asks: 1, lastAskVersion: "v2", lastAskAt: NOW - 40 * DAY }), {
      ask: false,
      reason: "version",
    });
  });

  test("najviše tri puta ikad", () => {
    const old = { lastAskVersion: "v1", lastAskAt: NOW - 100 * DAY };
    assert.deepEqual(decide({ ...old, asks: 2 }), { ask: true });
    assert.deepEqual(decide({ ...old, asks: 3 }), { ask: false, reason: "max_asks" });
  });

  test("tišina poslije greške i smetnje", () => {
    assert.deepEqual(decide({ bugAt: NOW - BUG_QUIET_MS + 1 }), { ask: false, reason: "bug" });
    assert.deepEqual(decide({ bugAt: NOW - BUG_QUIET_MS }), { ask: true });
    assert.deepEqual(decide({ frictionAt: NOW - FRICTION_QUIET_MS + 1 }), { ask: false, reason: "friction" });
    assert.deepEqual(decide({ frictionAt: NOW - FRICTION_QUIET_MS }), { ask: true });
  });

  test("pomjeren sat unazad: radije ne pita", () => {
    assert.deepEqual(decide({ asks: 1, lastAskVersion: "v1", lastAskAt: NOW + DAY }), {
      ask: false,
      reason: "cooldown",
    });
  });

  test("pragovi sa servera nadjačavaju", () => {
    const config = { ...DEFAULT_REVIEW_CONFIG, minDays: 3 };
    assert.deepEqual(decide({}, { config }), { ask: false, reason: null });
    assert.deepEqual(decide({}, { config, days: 3 }), { ask: true });
  });
});

describe("countMatch", () => {
  test("ista partija se broji jednom", () => {
    const one = countMatch(EMPTY_REVIEW_STATE, "m1");
    assert.equal(one.matches, 1);
    assert.equal(countMatch(one, "m1").matches, 1);
    assert.equal(countMatch(one, "m2").matches, 2);
  });
});

describe("isMatchOverPhase", () => {
  test("kraj i prekid su gotov meč, ostalo nije", () => {
    assert.equal(isMatchOverPhase("match_finished"), true);
    assert.equal(isMatchOverPhase("abandoned"), true);
    assert.equal(isMatchOverPhase("player_turn"), false);
  });
});

describe("parseReviewConfig", () => {
  test("ugašeno dok server izričito ne uključi", () => {
    for (const raw of [undefined, null, {}, { enabled: false }, { enabled: "true" }, "x"]) {
      assert.equal(parseReviewConfig(raw), null);
    }
  });

  test("neispravan broj pada na podrazumijevani", () => {
    assert.deepEqual(parseReviewConfig({ enabled: true, minDays: 0, minMatches: 5, cooldownDays: "30" }), {
      ...DEFAULT_REVIEW_CONFIG,
      minMatches: 5,
    });
  });
});

describe("parseReviewState", () => {
  test("pokvaren zapis = prazno stanje", () => {
    for (const raw of [null, "", "{", "null", "5"]) assert.deepEqual(parseReviewState(raw), EMPTY_REVIEW_STATE);
    assert.deepEqual(parseReviewState('{"matches":4,"asks":"x","bugAt":-1}'), { ...EMPTY_REVIEW_STATE, matches: 4 });
  });
});
