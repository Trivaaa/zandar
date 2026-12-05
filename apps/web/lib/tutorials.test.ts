import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { GAME_IDS, type RemiNaturalCard } from "@zandar/shared-types";
import { getCaptureOptions, belaBeats, raubBeats, raubScoreDelta, classifyRemiMeld, remiMeldValue, DEFAULT_REMI_RULES, evaluateBestHand } from "@zandar/game-core";
import { TUTORIALS, findTutorial, tutorialCard as c } from "./tutorials";
import { TUTORIAL_EXPERIMENT, tutorialArmFromDigest, tutorialExperimentEnabled, tutorialPreviewArm } from "./tutorialExperiment";

test("all supported games have complete exercises and retry explanations", () => {
  assert.deepEqual(Object.keys(TUTORIALS).sort(), [...GAME_IDS].sort());
  for (const t of Object.values(TUTORIALS)) {
    assert.equal(t.steps.length, t.game === "zandar" ? 6 : 4);
    assert.equal(new Set(t.steps.map((s) => s.id)).size, t.steps.length);
    for (const step of t.steps) {
      assert.equal(step.choices.filter((choice) => choice.id === step.answer).length, 1);
      assert.equal(new Set(step.choices.map((choice) => choice.id)).size, step.choices.length);
      assert.ok(step.success.length > 15);
      for (const choice of step.choices) if (choice.id !== step.answer) assert.ok(choice.feedback.length > 15);
    }
  }
  assert.equal(findTutorial("tablic"), null);
  assert.equal(findTutorial("constructor"), null);
});

test("Žandar examples obey the real capture engine", () => {
  for (const step of TUTORIALS.zandar.steps.filter((s) => ["same", "sum", "jack"].includes(s.id))) {
    const choice = step.choices.find((x) => x.id === step.answer)!;
    const options = getCaptureOptions(choice.cards![0]!, step.table);
    assert.ok(options.some((o) => o.cardIds.length === step.table.length));
  }
});

test("Raub and Bela keep their different card strengths and scoring", () => {
  assert.ok(raubBeats(c("A", "hearts"), c("10", "hearts"), "hearts", "spades"));
  assert.ok(raubBeats(c("K", "hearts"), c("10", "hearts"), "hearts", "spades"));
  assert.ok(belaBeats(c("10", "hearts"), c("K", "hearts"), "hearts", "spades"));
  assert.ok(belaBeats(c("J", "hearts"), c("9", "hearts"), "hearts", "hearts"));
  assert.ok(belaBeats(c("7", "spades"), c("A", "hearts"), "hearts", "spades"));
  assert.equal(raubScoreDelta({ declarer: true, requiredTricks: 2, tricks: 2 }).delta, -2);
  assert.equal(raubScoreDelta({ declarer: true, requiredTricks: 2, tricks: 1 }).delta, 3);
  assert.equal(raubScoreDelta({ declarer: true, requiredTricks: 2, tricks: 0 }).delta, 4);
});

test("Remi tutorial opens with 54 and rejects same-suit duplicates", () => {
  const natural = (rank: RemiNaturalCard["rank"], suit: RemiNaturalCard["suit"]): RemiNaturalCard => ({ ...c(rank, suit), joker: false });
  const run = classifyRemiMeld([natural("7", "clubs"), natural("8", "clubs"), natural("9", "clubs")], DEFAULT_REMI_RULES)!;
  const set = classifyRemiMeld([natural("K", "hearts"), natural("K", "clubs"), natural("K", "spades")], DEFAULT_REMI_RULES)!;
  assert.equal(remiMeldValue(run), 24);
  assert.equal(remiMeldValue(set), 30);
  assert.ok(remiMeldValue(run) + remiMeldValue(set) >= DEFAULT_REMI_RULES.openingMin);
  assert.equal(classifyRemiMeld([natural("K", "hearts"), natural("K", "clubs"), { ...natural("K", "hearts"), id: "other-deck" }], DEFAULT_REMI_RULES), null);
});

test("Poker example is actually a pair of aces", () => {
  const step = TUTORIALS.poker.steps[0]!;
  const cards = step.choices.find((x) => x.id === step.answer)!.cards!;
  assert.equal(evaluateBestHand([...cards, ...step.table]).category, "pair");
});

test("experiment is stable by identity, roughly 50/50, and cannot be forced in production", () => {
  const arm = (uid: string) => tutorialArmFromDigest(createHash("sha256").update(`${TUTORIAL_EXPERIMENT}:${uid}`).digest("hex"));
  assert.equal(arm("same-user"), arm("same-user"));
  const treatments = Array.from({ length: 10000 }, (_, i) => arm(`user-${i}`)).filter((x) => x === "tutorial").length;
  assert.ok(treatments > 4800 && treatments < 5200);
  assert.equal(tutorialExperimentEnabled("production", undefined), false);
  assert.equal(tutorialExperimentEnabled("production", "1"), true);
  assert.equal(tutorialExperimentEnabled("staging", undefined), true);
  assert.equal(tutorialPreviewArm("production", "b"), null);
  assert.equal(tutorialPreviewArm("staging", "a"), "control");
  assert.equal(tutorialPreviewArm("staging", "b"), "tutorial");
});
