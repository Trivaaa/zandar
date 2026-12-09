import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { Player } from "@zandar/shared-types";

import { PendingSeatTokens, seatOfSameRequester } from "./quickplaySeat";

function player(id: string, extra: Partial<Player> = {}): Player {
  return {
    id,
    displayName: id,
    seatIndex: 0,
    connectionStatus: "connected",
    isHost: false,
    consecutiveAutoPlays: 0,
    ...extra,
  };
}

describe("seatOfSameRequester", () => {
  const players = [
    player("p1", { guestId: "g-1", uid: "u-1" }),
    player("p2", { guestId: "g-2" }),
    player("b1", { isBot: true }),
  ];

  test("isti uređaj (guestId) → njegovo sjedište", () => {
    assert.equal(seatOfSameRequester(players, { guestId: "g-2" })?.id, "p2");
  });

  test("isti nalog sa drugog uređaja (uid) → njegovo sjedište", () => {
    assert.equal(seatOfSameRequester(players, { uid: "u-1", guestId: "g-9" })?.id, "p1");
  });

  test("drugi igrač → nema sjedišta, spaja se normalno", () => {
    assert.equal(seatOfSameRequester(players, { uid: "u-7", guestId: "g-7" }), undefined);
  });

  test("bez guestId-a i naloga (stari klijent) → ne prepoznaje se", () => {
    assert.equal(seatOfSameRequester(players, {}), undefined);
    // Ni prazno polje igrača ne smije pogoditi prazan zahtjev.
    assert.equal(seatOfSameRequester([player("x")], {}), undefined);
    assert.equal(seatOfSameRequester([player("x")], { guestId: "g-1" }), undefined);
  });

  test("bot i igrač koji je otišao se preskaču", () => {
    assert.equal(seatOfSameRequester([player("b", { isBot: true, guestId: "g-1" })], { guestId: "g-1" }), undefined);
    assert.equal(seatOfSameRequester([player("l", { left: true, guestId: "g-1" })], { guestId: "g-1" }), undefined);
  });
});

describe("PendingSeatTokens", () => {
  test("isti token dok prozor traje, null poslije", () => {
    const t = new PendingSeatTokens();
    t.remember("r1", "p1", "tok", 2_000, 0);
    assert.equal(t.get("r1", "p1", 1_999), "tok");
    assert.equal(t.get("r1", "p1", 2_000), null);
    assert.equal(t.get("r1", "p2", 0), null);
    assert.equal(t.get("r2", "p1", 0), null);
  });

  test("istekli unosi se brišu pri sljedećem upisu", () => {
    const t = new PendingSeatTokens();
    t.remember("r1", "p1", "a", 1_000, 0);
    t.remember("r2", "p2", "b", 5_000, 0);
    t.remember("r3", "p3", "c", 9_000, 2_000);
    assert.equal(t.size, 2);
    assert.equal(t.get("r2", "p2", 2_000), "b");
  });
});
