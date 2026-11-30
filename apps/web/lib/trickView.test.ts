import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  applyBelaAction,
  applyRaubAction,
  createBelaMatch,
  createBelaRules,
  createRaubMatch,
  createRaubRules,
  createSeededRandom,
  finishRaubMatchEarly,
  getBelaView,
  getRaubView,
  selectBelaBotAction,
  selectRaubBotAction,
  startBelaHand,
  startRaubHand,
} from "@zandar/game-core";

import { trickStageVisible } from "./trickView";

describe("trickStageVisible", () => {
  test("štihovi, kraj ruke i kraj partije; ne licitacija ni prekid", () => {
    assert.equal(trickStageVisible({ phase: "playing", step: "tricks" }), true);
    assert.equal(trickStageVisible({ phase: "hand_complete", step: null }), true);
    assert.equal(trickStageVisible({ phase: "match_finished", step: null }), true);
    assert.equal(trickStageVisible({ phase: "playing", step: "bidding" }), false);
    assert.equal(trickStageVisible({ phase: "playing", step: "calling" }), false);
    assert.equal(trickStageVisible({ phase: "abandoned", step: null }), false);
  });

  test("Raub: kraj partije nosi pun zadnji štih, i vidi se (2, 3 i 4 igrača)", () => {
    for (const n of [2, 3, 4] as const) {
      const rng = createSeededRandom(n);
      let s = createRaubMatch({
        roomId: "r",
        matchId: "m",
        playerIds: ["p0", "p1", "p2", "p3"].slice(0, n),
        rules: createRaubRules(n),
        rng,
      });
      for (let i = 0; i < 6000 && s.phase !== "match_finished"; i++) {
        if (s.phase === "hand_complete") {
          s = startRaubHand(s, rng);
          continue;
        }
        const pid = s.currentPlayerId!;
        s = applyRaubAction(s, pid, selectRaubBotAction(getRaubView(s, pid), undefined, rng));
      }
      const v = getRaubView(s, "p0");
      assert.equal(v.phase, "match_finished");
      assert.equal(v.step, null);
      const last = v.tricks.at(-1);
      assert.ok(last?.winnerId, `${n}: zadnji štih ima pobjednika`);
      assert.ok(last.plays.length >= 2);
      assert.equal(trickStageVisible(v), true);
    }
  });

  test("Raub: prekinut meč ne drži prostor štiha", () => {
    const rng = createSeededRandom(1);
    const s = createRaubMatch({ roomId: "r", matchId: "m", playerIds: ["p0", "p1"], rules: createRaubRules(2), rng });
    assert.equal(trickStageVisible(getRaubView(finishRaubMatchEarly(s), "p0")), false);
  });

  test("Bela: kraj partije nosi pun zadnji štih, i vidi se", () => {
    const rng = createSeededRandom(3);
    let s = createBelaMatch({
      roomId: "b",
      matchId: "m",
      playerIds: ["p0", "p1", "p2", "p3"],
      rules: createBelaRules({ targetScore: 501 }),
      rng,
    });
    for (let i = 0; i < 4000 && s.phase !== "match_finished"; i++) {
      if (s.phase === "hand_complete") {
        s = startBelaHand(s, rng);
        continue;
      }
      const pid = s.currentPlayerId!;
      s = applyBelaAction(s, pid, selectBelaBotAction(getBelaView(s, pid), undefined, rng));
    }
    const v = getBelaView(s, "p0");
    assert.equal(v.phase, "match_finished");
    const last = v.tricks.at(-1);
    assert.ok(last?.winnerId);
    assert.equal(last.plays.length, 4);
    assert.equal(trickStageVisible(v), true);
  });
});
