import assert from "node:assert/strict";
import { test } from "node:test";
import { GAMES } from "./games";
import { canIndexSite, indexablePaths, publicMetadata, SITE_URL } from "./seo";
import { searchEntrySource } from "./seoAttribution";
import { belaHandAward, calculateHandScore, createBelaRules, createDeck, createInitialGameState, createRulesConfig, raubScoreDelta } from "@zandar/game-core";

test("only the production web build permits indexing", () => {
  assert.equal(canIndexSite({ app: "production", vercel: "production", platform: "web" }), true);
  assert.equal(canIndexSite({ app: "production", vercel: undefined, platform: undefined }), true);
  for (const env of [
    { app: "staging", vercel: "production", platform: "web" },
    { app: "production", vercel: "preview", platform: "web" },
    { app: "production", vercel: "production", platform: "native" },
    { app: undefined, vercel: undefined, platform: undefined },
  ]) assert.equal(canIndexSite(env), false);
});

test("release changes remove a game and its guides from the sitemap", () => {
  const onlyZandar = GAMES.map(game => ({ ...game, status: game.slug === "zandar" ? "live" as const : "upcoming" as const }));
  const paths = indexablePaths(onlyZandar);
  assert.ok(paths.includes("/igre/zandar"));
  assert.ok(paths.includes("/pravila/zandar"));
  assert.ok(paths.includes("/igre/zandar/bodovanje"));
  assert.equal(paths.some(path => /raub|bela|poker|remi|tablic|room|matching|nalog/.test(path)), false);
  const released = onlyZandar.map(game => game.slug === "bela" ? { ...game, status: "live" as const } : game);
  assert.ok(indexablePaths(released).includes("/igre/bela/sa-prijateljima"));
  assert.equal(new Set(indexablePaths(released)).size, indexablePaths(released).length);
});

test("each page has its own absolute canonical and unavailable games stay noindex", () => {
  const old = process.env.NEXT_PUBLIC_APP_ENV;
  const vercel = process.env.VERCEL_ENV;
  const platform = process.env.NEXT_PUBLIC_PLATFORM;
  try {
    process.env.NEXT_PUBLIC_APP_ENV = "production";
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_PLATFORM;
    const live = publicMetadata("Raub", "Pravila", "/igre/raub/pravila");
    assert.equal(live.alternates?.canonical, `${SITE_URL}/igre/raub/pravila`);
    assert.deepEqual(live.robots, { index: true, follow: true });
    assert.deepEqual(publicMetadata("Najava", "Uskoro", "/igre/remi", false).robots, { index: false, follow: true });
  } finally {
    for (const [key, value] of Object.entries({ NEXT_PUBLIC_APP_ENV: old, VERCEL_ENV: vercel, NEXT_PUBLIC_PLATFORM: platform })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("attribution distinguishes organic discovery from ads and internal navigation", () => {
  const page = "https://kartaonica.com/igre/raub";
  assert.equal(searchEntrySource(page, "https://www.google.hr/search?q=raub"), "organic_search");
  assert.equal(searchEntrySource(page, "https://www.bing.com/search?q=raub"), "organic_search");
  assert.equal(searchEntrySource(`${page}?gclid=ad`, "https://www.google.com/"), "campaign");
  assert.equal(searchEntrySource(`${page}?utm_source=newsletter`, ""), "campaign");
  assert.equal(searchEntrySource(page, "https://kartaonica.com/"), "internal");
  assert.equal(searchEntrySource(page, "https://google.com.example.org/"), "referral");
  assert.equal(searchEntrySource(page, ""), "direct_or_unknown");
  assert.equal(searchEntrySource(page, "invalid"), "direct_or_unknown");
});

test("published Žandar scoring examples agree with the game engine", () => {
  const deck = createDeck();
  const state = createInitialGameState({
    roomId: "seo-example", matchId: "example", dealerPlayerId: "ana", shuffleSeed: 1,
    players: ["ana", "marko"].map((id, seatIndex) => ({ id, displayName: id, seatIndex, isHost: seatIndex === 0, connectionStatus: "connected", consecutiveAutoPlays: 0 })),
    rulesConfig: createRulesConfig(2),
  });
  const clubs = deck.filter(c => c.suit === "clubs");
  const others = deck.filter(c => c.suit !== "clubs" && c.id !== "diamonds-10");
  const big = deck.find(c => c.id === "diamonds-10")!;
  const examples = [
    { ana: [...clubs.filter(c => c.id !== "clubs-2").slice(0, 8), big, ...others.slice(0, 21)], expected: { ana: 4, marko: 1 } },
    { ana: [clubs.find(c => c.id === "clubs-2")!, ...clubs.filter(c => c.id !== "clubs-2").slice(0, 6), ...others.slice(0, 19)], expected: { ana: 2, marko: 1 } },
  ];
  for (const { ana, expected } of examples) {
    const ids = new Set(ana.map(c => c.id));
    state.captured = { ana, marko: deck.filter(c => !ids.has(c.id)) };
    assert.deepEqual(calculateHandScore(state).pointsByPile, expected);
  }
});

test("published Raub and Bela examples agree with the game engine", () => {
  assert.equal(11 + raubScoreDelta({ declarer: true, requiredTricks: 2, tricks: 2 }).delta, 9);
  assert.equal(11 + raubScoreDelta({ declarer: true, requiredTricks: 2, tricks: 1 }).delta, 14);
  const base = { decl: [0, 0] as const, bela: [0, 0] as const, callerTeam: 0 as const, hanging: 0, rules: createBelaRules() };
  assert.deepEqual(belaHandAward({ ...base, card: [90, 72] }).awarded, [90, 72]);
  assert.deepEqual(belaHandAward({ ...base, card: [70, 92] }).awarded, [0, 162]);
  assert.deepEqual(belaHandAward({ ...base, card: [81, 81] }), { outcome: "hang", awarded: [0, 81], hanging: 81 });
});
