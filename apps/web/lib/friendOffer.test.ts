import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { matchModeOf, offerAction, offerTargets, orderSides } from "./friendOffer";
import { daysAgo } from "./sr";

describe("offerAction (R3)", () => {
  it("odnos → radnja u redu", () => {
    assert.equal(offerAction("none"), "add");
    assert.equal(offerAction("outgoing"), "sent");
    assert.equal(offerAction("incoming"), "accept");
    assert.equal(offerAction("friends"), "friend");
    assert.equal(offerAction("blocked"), "none");
    assert.equal(offerAction("self"), "none");
  });

  it("dok odnos ne stigne, dugme kaže Dodaj", () => {
    assert.equal(offerAction(undefined), "add");
  });
});

describe("offerTargets (R3)", () => {
  const p = (id: string, profileId: string | null) => ({ id, profileId });

  it("samo drugi igrači sa profilom; gost bez nadimka i bot su isti null", () => {
    const players = [p("me", "uid-me"), p("bot", null), p("guest", null), p("mirza", "uid-m")];
    assert.deepEqual(offerTargets(players, "me"), ["uid-m"]);
  });

  it("sto bez ijednog profila → nijedno dugme (V5)", () => {
    assert.deepEqual(offerTargets([p("me", null), p("a", null), p("b", null)], "me"), []);
  });

  it("bez duplikata, preskače nepoznata mjesta, najviše 8", () => {
    const many = Array.from({ length: 10 }, (_, i) => p(`p${i}`, `u${i}`));
    assert.equal(offerTargets([undefined, ...many, p("x", "u0")], "me").length, 8);
    assert.deepEqual(offerTargets([p("a", "u1"), p("b", "u1")], "me"), ["u1"]);
  });
});

describe("orderSides (V4)", () => {
  it("po mjestu, a na istom mjestu tvoja strana prva", () => {
    const sides = [
      { key: "b", place: 1, score: 10, playerIds: ["x"] },
      { key: "a", place: 2, score: 5, playerIds: ["me"] },
      { key: "c", place: 1, score: 10, playerIds: ["me2"] },
    ];
    assert.deepEqual(orderSides(sides, "me2").map((s) => s.key), ["c", "b", "a"]);
  });
});

describe("matchModeOf", () => {
  it("brza igra i privatni sto", () => {
    assert.equal(matchModeOf("quick"), "quick_play");
    assert.equal(matchModeOf("host"), "private_room");
    assert.equal(matchModeOf("guest"), "private_room");
  });
});

describe("daysAgo (R14)", () => {
  const now = new Date(2026, 11, 10, 9, 0).getTime();
  it("danas, juče, prije N dana — po kalendarskom danu", () => {
    assert.equal(daysAgo(new Date(2026, 11, 10, 0, 5).getTime(), now), "danas");
    assert.equal(daysAgo(new Date(2026, 11, 9, 23, 50).getTime(), now), "juče");
    assert.equal(daysAgo(new Date(2026, 11, 7, 12, 0).getTime(), now), "prije 3 dana");
    assert.equal(daysAgo(new Date(2026, 11, 5, 12, 0).getTime(), now), "prije 5 dana");
  });
});
