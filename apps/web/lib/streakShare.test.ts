import { describe, test } from "node:test";
import assert from "node:assert/strict";

import type { GameId, StatsUpdatePayload } from "@zandar/shared-types";

import {
  eligibleStreak,
  markStreak,
  newShareId,
  saveStreakFromUpdate,
  STREAK_BANNER_MS,
  STREAK_STORAGE_KEY,
  streakLink,
  streakShareInput,
} from "./streakShare";

function kv(initial?: string) {
  const m = new Map<string, string>(initial ? [[STREAK_STORAGE_KEY, initial]] : []);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const STATS = { won: 3, lost: 0, abandoned: 0, streak: 3, bestStreak: 3, lastAt: 0 };
function update(matchId: string, extra: Partial<StatsUpdatePayload> = {}): StatsUpdatePayload {
  return {
    matchId,
    game: "raub",
    outcome: "win",
    before: { ...STATS, streak: 2 },
    after: STATS,
    milestone: { threshold: 3, earnedAt: 1000 },
    ...extra,
  };
}

describe("zapis niza", () => {
  test("payload bez milestone (stari server, holdout) ne upisuje ništa", () => {
    const s = kv();
    const { milestone: _, ...plain } = update("m1");
    assert.equal(saveStreakFromUpdate(plain, s), null);
    assert.equal(s.m.size, 0);
  });

  test("upis pa traka 24 h; poslije toga nema je (AC-10)", () => {
    const s = kv();
    saveStreakFromUpdate(update("m1"), s);
    assert.equal(eligibleStreak(1000, s)?.game, "raub");
    assert.ok(eligibleStreak(1000 + STREAK_BANNER_MS - 1, s));
    assert.equal(eligibleStreak(1000 + STREAK_BANNER_MS, s), null);
  });

  test("zatvorena ili podijeljena traka se ne vraća (AC-11)", () => {
    for (const done of ["dismissed", "shared"] as const) {
      const s = kv();
      saveStreakFromUpdate(update("m1"), s);
      markStreak("m1", done, s);
      assert.equal(eligibleStreak(2000, s), null);
    }
  });

  test("isti događaj ponovo ne vraća zatvorenu traku; novi niz je zamijeni", () => {
    const s = kv();
    saveStreakFromUpdate(update("m1"), s);
    markStreak("m1", "dismissed", s);
    saveStreakFromUpdate(update("m1"), s);
    assert.equal(eligibleStreak(2000, s), null);
    saveStreakFromUpdate(update("m9", { game: "bela", milestone: { threshold: 3, earnedAt: 5000 } }), s);
    assert.deepEqual(eligibleStreak(6000, s), { achievementId: "m9", game: "bela", earnedAt: 5000 });
  });

  test("oznaka za drugi niz ne dira trenutni", () => {
    const s = kv();
    saveStreakFromUpdate(update("m2"), s);
    markStreak("m1", "shared", s);
    assert.ok(eligibleStreak(2000, s));
  });

  test("pokvaren zapis → nema trake, bez bacanja", () => {
    for (const raw of ["{", "null", '{"achievementId":"m1","game":"uno","earnedAt":1}', '{"achievementId":"","game":"raub","earnedAt":1}']) {
      assert.equal(eligibleStreak(2, kv(raw)), null, raw);
    }
    assert.equal(eligibleStreak(2, null), null);
  });
});

describe("tekst i link (AC-13)", () => {
  test("link vodi na vodič igre sa utm-om, bez identiteta", () => {
    const url = new URL(streakLink("https://kartaonica.com", "bela", "home_screen", "a1b2c3d4"));
    assert.equal(url.pathname, "/igre/bela");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      utm_source: "share",
      utm_medium: "streak",
      utm_campaign: "streak3",
      utm_content: "home",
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
