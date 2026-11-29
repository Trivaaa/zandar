import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { filterSignups, groupSignups } from "./signupsOverview";

describe("groupSignups", () => {
  test("prazno", () => {
    assert.deepEqual(groupSignups([]), []);
  });

  test("ista adresa, dvije igre: jedan red, najraniji datum", () => {
    assert.deepEqual(
      groupSignups([
        { email: "a@b.com", game: "poker", createdAt: 20 },
        { email: "a@b.com", game: "raub", createdAt: 10 },
      ]),
      [{ email: "a@b.com", games: ["poker", "raub"], firstAt: 10 }],
    );
  });

  test("najnovija adresa prva", () => {
    const rows = groupSignups([
      { email: "stara@b.com", game: "poker", createdAt: 1 },
      { email: "nova@b.com", game: "poker", createdAt: 2 },
    ]);
    assert.deepEqual(rows.map((r) => r.email), ["nova@b.com", "stara@b.com"]);
  });

  test("iOS lista: filter i mjesto prijave", () => {
    const all = [
      { email: "a@b.com", game: "poker", createdAt: 1 },
      { email: "a@b.com", game: "ios-app", createdAt: 2, source: "landing" },
      { email: "c@b.com", game: "ios-app", createdAt: 3 },
    ] as const;
    assert.equal(groupSignups(filterSignups(all, "all")).length, 2);
    assert.deepEqual(groupSignups(filterSignups(all, "games")).map((r) => r.email), ["a@b.com"]);
    assert.deepEqual(groupSignups(filterSignups(all, "ios")), [
      { email: "c@b.com", games: ["ios-app"], firstAt: 3 },
      { email: "a@b.com", games: ["ios-app"], firstAt: 2, source: "landing" },
    ]);
  });

  test("ponovljena igra se ne duplira", () => {
    const [row] = groupSignups([
      { email: "a@b.com", game: "poker", createdAt: 1 },
      { email: "a@b.com", game: "poker", createdAt: 2 },
    ]);
    assert.deepEqual(row!.games, ["poker"]);
  });
});
