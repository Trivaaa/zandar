import assert from "node:assert/strict";
import { test } from "node:test";
import { GAMES } from "./games";
import { breadcrumbJsonLd, canIndexSite, GAME_GUIDES, GUIDE_PAGES, guideCrumbs, guidePagesFor, indexablePaths, jsonLdText, publicMetadata, rulesPath, SITE_URL, videoGameJsonLd } from "./seo";
import { navigationType, searchEntrySource, seoEntry } from "./seoAttribution";
import { belaHandAward, calculateHandScore, createBelaRules, createDeck, createInitialGameState, createRulesConfig, DEFAULT_RAUB_RULES, RAUB_START_SCORES, RAUB_TRICKS_PER_HAND, raubPlacements, raubScoreDelta } from "@zandar/game-core";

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

test("guide registry drives the sitemap and stays under its game", () => {
  for (const page of GUIDE_PAGES) assert.ok(page.path.startsWith(`/igre/${page.game}/`), page.path);
  assert.equal(new Set(GUIDE_PAGES.map((page) => page.path)).size, GUIDE_PAGES.length);
  const allLive = GAMES.map((game) => ({ ...game, status: GAME_GUIDES[game.slug as keyof typeof GAME_GUIDES] ? "live" as const : game.status }));
  const paths = indexablePaths(allLive);
  for (const page of GUIDE_PAGES) assert.ok(paths.includes(page.path), page.path);
  assert.equal(new Set(paths).size, paths.length);
  const noRaub = allLive.map((game) => game.slug === "raub" ? { ...game, status: "upcoming" as const } : game);
  assert.equal(indexablePaths(noRaub).some((path) => path.includes("raub")), false);
  assert.deepEqual(guidePagesFor("raub").map((page) => page.path), ["/igre/raub/bodovanje"]);
});

test("rules live under /pravila except Remi, which came later", () => {
  assert.equal(rulesPath("raub"), "/pravila/raub");
  assert.equal(rulesPath("zandar"), "/pravila/zandar");
  assert.equal(rulesPath("remi"), "/igre/remi/pravila");
});

test("structured data mirrors the visible trail and cannot break out of its script tag", () => {
  const crumbs = guideCrumbs("raub", "Bodovanje u Raubu", "/igre/raub/bodovanje");
  const ld = breadcrumbJsonLd(crumbs);
  assert.deepEqual(ld.itemListElement.map((item) => [item.position, item.item]), [
    [1, SITE_URL], [2, `${SITE_URL}/igre`], [3, `${SITE_URL}/igre/raub`], [4, `${SITE_URL}/igre/raub/bodovanje`],
  ]);
  assert.equal(guideCrumbs("raub", "Raub online", "/igre/raub").length, 3);
  assert.equal(videoGameJsonLd("raub").url, `${SITE_URL}/igre/raub`);
  const text = jsonLdText({ name: "</script><script>alert(1)</script>" });
  assert.equal(text.includes("</script>"), false);
  assert.deepEqual(JSON.parse(text), { name: "</script><script>alert(1)</script>" });
});

test("a guide opened from our own pages is not counted as a site entry", () => {
  const page = "https://kartaonica.com/igre/zandar";
  assert.deepEqual(seoEntry(true, page, "https://kartaonica.com/"), { isEntry: false, source: "internal" });
  assert.deepEqual(seoEntry(true, page, "https://www.google.ba/"), { isEntry: true, source: "organic_search" });
  assert.deepEqual(seoEntry(true, page, ""), { isEntry: true, source: "direct_or_unknown" });
  assert.deepEqual(seoEntry(false, page, "https://www.google.ba/"), { isEntry: false, source: "internal" });
  assert.equal(navigationType("reload"), "reload");
  assert.equal(navigationType(undefined), "unknown");
});

test("Raub guide statements match the rules the engine plays", () => {
  assert.equal(DEFAULT_RAUB_RULES.startScore, 21);
  assert.deepEqual([...RAUB_START_SCORES], [11, 21]);
  assert.equal(RAUB_TRICKS_PER_HAND, 4);
  assert.equal(DEFAULT_RAUB_RULES.maxTalonFlips, 3);
  assert.equal(DEFAULT_RAUB_RULES.mustOvertrump, true);
  assert.equal(DEFAULT_RAUB_RULES.allowDrop, true);
  assert.deepEqual(DEFAULT_RAUB_RULES.raubRanks, ["A", "K", "Q", "J"]);
  assert.equal(DEFAULT_RAUB_RULES.raubDealerOnly, true);
  assert.equal(DEFAULT_RAUB_RULES.raubFirstFlipOnly, true);
  assert.equal(DEFAULT_RAUB_RULES.mojaRequiredTricks, 2);
  assert.equal(DEFAULT_RAUB_RULES.dealerBlindFirstFlip, true);
  assert.equal(DEFAULT_RAUB_RULES.dealerRefaFirstFlip, true);
  assert.equal(DEFAULT_RAUB_RULES.fullExchangeBonus, false);
  assert.equal(DEFAULT_RAUB_RULES.stihSkipsRefa, true);
});

test("published Raub scoring examples (/igre/raub/bodovanje) agree with the engine", () => {
  const delta = (declarer: boolean, requiredTricks: number, tricks: number, multiplier = 1) =>
    raubScoreDelta({ declarer, requiredTricks, tricks }).delta * multiplier;
  // Tabela
  assert.equal(delta(false, 2, 1), -1);
  assert.equal(delta(false, 2, 0), 2);
  assert.equal(delta(true, 1, 0), 2);
  assert.equal(delta(true, 2, 1), 3);
  assert.equal(delta(true, 2, 0), 4);
  // Uspješan Raub: 21 → 18; Milica 21 → 20
  assert.equal(21 + delta(true, 2, 3), 18);
  assert.equal(21 + delta(false, 2, 1), 20);
  // Moja sa jednim štihom: 15 → 18, bez štiha 19
  assert.equal(15 + delta(true, 2, 1), 18);
  assert.equal(15 + delta(true, 2, 0), 19);
  // Štih: 9 → 8 ili 11; igrač bez štiha 12 → 14
  assert.equal(9 + delta(true, 1, 1), 8);
  assert.equal(9 + delta(true, 1, 0), 11);
  assert.equal(12 + delta(false, 1, 0), 14);
  // Poslije refe (snimak): 17 → 23, 10 → 4
  assert.equal(17 + delta(true, 2, 1, 2), 23);
  assert.equal(10 + delta(false, 2, 3, 2), 4);
  // Kraj partije: Goga 2 → −1, Marko 1 → 0; Goga prva, isti rezultat dijeli mjesto
  assert.equal(2 + delta(false, 2, 3), -1);
  assert.equal(1 + delta(false, 2, 1), 0);
  const seat = (playerId: string, score: number, seatNo: number) => ({ playerId, score, seatNo });
  const places = raubPlacements({ seats: [seat("goga", -1, 0), seat("marko", 0, 1), seat("milica", 5, 2), seat("zvonko", 5, 3)] } as never);
  assert.deepEqual(places.map((p) => [p.playerId, p.place]), [["goga", 1], ["marko", 2], ["milica", 3], ["zvonko", 3]]);
});
