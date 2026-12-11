import { describe, test } from "node:test";
import assert from "node:assert/strict";

import type { GameId } from "@zandar/shared-types";

import { newShareId, streakLink, streakShareInput } from "./streakShare";

describe("tekst i link (AC-13)", () => {
  test("link vodi na vodič igre sa utm-om, bez identiteta", () => {
    const url = new URL(streakLink("https://kartaonica.com", "bela", "post_match", "a1b2c3d4"));
    assert.equal(url.pathname, "/igre/bela");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      utm_source: "share",
      utm_medium: "streak",
      utm_campaign: "streak3",
      utm_content: "post_match",
      utm_term: "a1b2c3d4",
    });
  });

  test("tekst: igra u lokativu, izazov, link; bez glagola u rodu", () => {
    const want: Record<GameId, string> = { zandar: "Žandaru", poker: "Pokeru", raub: "Raubu", bela: "Beli", remi: "Remiju", tablic: "Tabliću" };
    for (const [game, loc] of Object.entries(want) as [GameId, string][]) {
      const s = streakShareInput("https://kartaonica.com", game, "post_match", "00000000");
      assert.match(s.text, new RegExp(`^Tri pobjede zaredom u ${loc} na Kartaonici! Možeš li i ti\\? 🃏 https://`));
      assert.ok(s.text.endsWith(s.url));
      assert.doesNotMatch(s.text, /uspio|uspjela|bot/i);
      assert.match(s.url, /utm_content=post_match/);
    }
  });

  test("share id: 8 heks znakova", () => {
    assert.equal(newShareId((b) => b.fill(171)), "abababab");
    assert.match(newShareId(), /^[0-9a-f]{8}$/);
  });
});
