import assert from "node:assert/strict";
import { test } from "node:test";
import { GAMES } from "./games";
import { breadcrumbJsonLd, canIndexSite, GAME_GUIDES, GUIDE_PAGES, guideCrumbs, guidePagesFor, indexablePaths, jsonLdText, publicMetadata, rulesPath, SITE_URL, videoGameJsonLd } from "./seo";
import { navigationType, searchEntrySource, seoEntry } from "./seoAttribution";
import { belaHandAward, calculateHandScore, createBelaRules, createDeck, createInitialGameState, createRulesConfig, DEFAULT_RAUB_RULES, RAUB_START_SCORES, RAUB_TRICKS_PER_HAND, raubPlacements, raubScoreDelta, classifyRemiMeld, createRemiRules, DEFAULT_REMI_RULES, remiDeckSize, remiDiscardError, remiHandPenalty, remiHandPoints, remiMeldValue, remiPlacements, remiRulesFromHouse, swapRemiJoker, validateRemiCommit, type RemiTurnContext } from "@zandar/game-core";
import { DEFAULT_REMI_HOUSE, REMI_HOUSE_OPTIONS, type RemiCard, type Rank, type Suit } from "@zandar/shared-types";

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

// ---- Remi (/igre/remi, /otvaranje-51, /dzoker, /bodovanje) ----
const SUIT: Record<string, Suit> = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
let remiId = 0;
/** "K♠" → prava karta, "Dž" → džoker. */
const rc = (t: string): RemiCard => {
  remiId++;
  if (t === "Dž") return { id: `j${remiId}`, joker: true };
  const suit = SUIT[t.slice(-1)]!;
  return { id: `c${remiId}`, joker: false, suit, rank: t.slice(0, -1) as Rank };
};
const cards = (s: string) => s.split(" ").map(rc);
const remiRules = createRemiRules(4);
const meld = (s: string) => classifyRemiMeld(cards(s), remiRules);
const meldValue = (s: string) => {
  const m = meld(s);
  assert.ok(m, s);
  return remiMeldValue(m);
};
const runRanks = (s: string) => {
  const m = meld(s);
  assert.ok(m && m.kind === "run", s);
  return m.slots.map((x) => x.pos);
};

test("Remi house rules and defaults on the guides agree with the engine", () => {
  const r = DEFAULT_REMI_RULES;
  assert.equal(remiDeckSize(r), 108);
  assert.equal(r.handSize, 14);
  assert.equal(r.openingMin, 51);
  assert.equal(r.maxJokersPerMeld, 1);
  assert.equal(r.minNaturalsPerMeld, 2);
  assert.equal(r.closeBonus, -40);
  assert.equal(r.handCloseBonus, -100);
  assert.equal(r.handCloseMultiplier, 2);
  assert.equal(r.notOpenedPenalty, 100);
  assert.equal(r.jokerPenalty, 20);
  assert.equal(r.acePenalty, 10);
  assert.equal(r.jokerDiscard, "with_card");
  assert.equal(r.swappedJokerMustUse, false);
  assert.equal(r.maxReshuffles, 1);
  assert.deepEqual(r.matchEnd, { kind: "hands", hands: 5 });
  assert.deepEqual(REMI_HOUSE_OPTIONS.hands, [5, 3, 7]);
  assert.deepEqual(REMI_HOUSE_OPTIONS.opening, [51, 41]);
  assert.deepEqual(REMI_HOUSE_OPTIONS.handClose, [-100, -80, -140]);
  assert.deepEqual(REMI_HOUSE_OPTIONS.jokerDiscard, ["with_card", "never"]);
  assert.deepEqual(REMI_HOUSE_OPTIONS.joker, ["free", "use"]);
  assert.equal(remiRulesFromHouse(4, { ...DEFAULT_REMI_HOUSE, joker: "use" }).swappedJokerMustUse, true);
});

test("published Remi opening examples (/igre/remi/otvaranje-51) agree with the engine", () => {
  // Prolaze
  assert.equal(meldValue("K♠ K♥ K♦") + meldValue("7♣ 8♣ 9♣"), 54);
  assert.equal(meldValue("10♠ J♠ Q♠ K♠") + meldValue("6♥ 6♣ 6♦"), 58);
  assert.equal(meldValue("Q♥ K♥ A♥"), 30);
  assert.equal(meldValue("9♠ 9♥ 9♣ 9♦"), 36);
  assert.equal(meldValue("10♦ Dž Q♦") + meldValue("8♠ 8♥ 8♣"), 54);
  assert.equal(meldValue("9♠ 10♠ J♠ Q♠ K♠ A♠"), 59);
  // Ne prolaze
  assert.equal(meldValue("Q♠ Q♥ Q♦") + meldValue("4♣ 5♣ 6♣"), 45);
  assert.equal(meldValue("A♥ 2♥ 3♥"), 6);
  assert.equal(meldValue("A♥ 2♥ 3♥") + meldValue("J♠ J♥ J♣"), 36);
  assert.equal(meld("K♣ A♣ 2♣"), null);
  // Džoker: 7 8 Dž = 6-7-8 (21), A 2 Dž = A-2-3
  assert.deepEqual(runRanks("7♥ 8♥ Dž"), [6, 7, 8]);
  assert.equal(meldValue("7♥ 8♥ Dž"), 21);
  assert.deepEqual(runRanks("A♥ 2♥ Dž"), [1, 2, 3]);

  // Kroz cijeli potez: 45 pada na 51, prolazi na 41; doloženo se ne broji; karta sa gomile mora ući.
  const ctx = (hand: RemiCard[], extra: Partial<RemiTurnContext> = {}): RemiTurnContext => ({
    rules: remiRules, playerId: "p", hand, opened: false, melds: [], pileTop: null, canTakePile: false, nextMeldNo: 1, ...extra,
  });
  const ids = (cs: RemiCard[]) => cs.map((c) => c.id);
  const q = cards("Q♠ Q♥ Q♦"), low = cards("4♣ 5♣ 6♣"), rest = cards("2♦");
  const commit = { takePile: false, ops: [{ type: "meld" as const, cardIds: ids(q) }, { type: "meld" as const, cardIds: ids(low) }], discard: ids(rest) };
  assert.deepEqual(validateRemiCommit(ctx([...q, ...low, ...rest]), commit), { ok: false, error: "OPENING_BELOW_MIN" });
  const at41 = validateRemiCommit(ctx([...q, ...low, ...rest], { rules: remiRulesFromHouse(4, { ...DEFAULT_REMI_HOUSE, opening: 41 }) }), commit);
  assert.ok(at41.ok);

  const tableRun = { id: "m1", ownerId: "x", ...meld("3♠ 4♠ 5♠")! } as RemiTurnContext["melds"][number];
  const k = cards("K♠ K♥ K♦"), r7 = cards("7♣ 8♣ 9♣"), six = cards("6♠"), d = cards("2♦");
  // Doložavanje prije 51 ne prolazi; poslije 51 prolazi, ali zbir ostaje 54.
  const layoffFirst = validateRemiCommit(ctx([...k, ...six, ...d], { melds: [tableRun], nextMeldNo: 2 }), { takePile: false, ops: [{ type: "layoff", meldId: "m1", cardId: six[0]!.id }, { type: "meld", cardIds: ids(k) }], discard: ids(d) });
  assert.deepEqual(layoffFirst, { ok: false, error: "NOT_OPENED", opIndex: 0 });
  const layoffAfter = validateRemiCommit(ctx([...k, ...r7, ...six, ...d], { melds: [tableRun], nextMeldNo: 2 }), { takePile: false, ops: [{ type: "meld", cardIds: ids(k) }, { type: "meld", cardIds: ids(r7) }, { type: "layoff", meldId: "m1", cardId: six[0]!.id }], discard: ids(d) });
  assert.ok(layoffAfter.ok && layoffAfter.openingSum === 54);
  // Karta sa gomile mora ući u otvaranje.
  const pile = rc("5♦");
  const pileUnused = validateRemiCommit(ctx([...k, ...r7, ...d], { pileTop: pile, canTakePile: true }), { takePile: true, ops: [{ type: "meld", cardIds: ids(k) }, { type: "meld", cardIds: ids(r7) }], discard: ids(d) });
  assert.deepEqual(pileUnused, { ok: false, error: "PILE_CARD_NOT_USED" });
  // Potez se završava bacanjem: bez bacanja nema poteza.
  assert.deepEqual(validateRemiCommit(ctx([...k, ...r7]), { takePile: false, ops: [{ type: "meld", cardIds: ids(k) }, { type: "meld", cardIds: ids(r7) }], discard: [] }), { ok: false, error: "INVALID_DISCARD" });
  // Otvaranje i zatvaranje u istom potezu = iz ruke.
  const closeFromHand = validateRemiCommit(ctx([...k, ...r7, ...d]), { takePile: false, ops: [{ type: "meld", cardIds: ids(k) }, { type: "meld", cardIds: ids(r7) }], discard: ids(d) });
  assert.ok(closeFromHand.ok && closeFromHand.closed === "hand");
});

test("published Remi joker rules (/igre/remi/dzoker) agree with the engine", () => {
  assert.equal(meld("8♥ Dž Dž 8♣"), null); // najviše jedan džoker
  assert.equal(meld("8♥ Dž Dž"), null);
  assert.equal(meld("8♥ Dž"), null); // bar dvije prave + tri karte
  assert.equal(meldValue("8♥ 8♣ Dž"), 24);
  assert.equal(meldValue("10♠ Dž Q♠"), 30);
  assert.deepEqual(runRanks("10♠ Dž Q♠"), [10, 11, 12]);
  // Iz kente samo tačna karta
  const run = meld("10♠ Dž Q♠")!;
  assert.ok(swapRemiJoker(run, rc("J♠")));
  assert.equal(swapRemiJoker(run, rc("J♥")), null);
  assert.equal(swapRemiJoker(run, rc("9♠")), null);
  // Iz grupe: ni sa dvije ni sa tri prave dok se ne doda četvrta boja
  const set2 = meld("5♠ 5♥ Dž")!;
  assert.equal(swapRemiJoker(set2, rc("5♦")), null);
  const set3 = meld("5♠ 5♥ 5♦ Dž")!;
  assert.equal(swapRemiJoker(set3, rc("5♥")), null);
  assert.ok(swapRemiJoker(set3, rc("5♣")));
  // Bacanje: sam ne, ispod prave karte da, samo džokeri u ruci da, kućno „nikad" ne
  const [j, seven] = [rc("Dž"), rc("7♣")];
  const hand = [j, seven, rc("K♠")];
  assert.equal(remiDiscardError(hand, [j.id], DEFAULT_REMI_RULES), "JOKER_DISCARD");
  assert.equal(remiDiscardError(hand, [j.id, seven.id], DEFAULT_REMI_RULES), null);
  assert.equal(remiDiscardError(hand, [seven.id, j.id], DEFAULT_REMI_RULES), "INVALID_DISCARD");
  const onlyJokers = [rc("Dž"), rc("Dž")];
  assert.equal(remiDiscardError(onlyJokers, [onlyJokers[0]!.id], DEFAULT_REMI_RULES), null);
  assert.equal(remiDiscardError(hand, [j.id, seven.id], { jokerDiscard: "never" }), "JOKER_DISCARD");
  // Džoker u ruci 20, a poslije zatvaranja iz ruke 40
  assert.equal(remiHandPenalty(cards("Dž"), DEFAULT_REMI_RULES), 20);
  assert.equal(remiHandPoints({ hand: cards("Dž"), opened: true }, false, "hand", remiRules), 40);
});

test("published Remi scoring examples (/igre/remi/bodovanje) agree with the engine", () => {
  const pts = (hand: string, opened: boolean, kind: "normal" | "hand" | "dead", closer = false) =>
    remiHandPoints({ hand: hand ? cards(hand) : [], opened }, closer, kind, remiRules);
  assert.equal(remiHandPenalty(cards("K♠ 7♦ Dž"), remiRules), 37);
  assert.equal(remiHandPenalty(cards("A♠"), remiRules), 10);
  // Primjer ruke (snimak): Ana −40, Marko 2, Jelena 7, ti 100
  assert.equal(pts("", true, "normal", true), -40);
  assert.equal(pts("2♦", true, "normal"), 2);
  assert.equal(pts("7♣", true, "normal"), 7);
  assert.equal(pts("K♠ Q♥ 3♦", false, "normal"), 100);
  // Ista ruka iz ruke: −100, 4, 14, 200
  assert.equal(pts("", true, "hand", true), -100);
  assert.equal(pts("2♦", true, "hand"), 4);
  assert.equal(pts("7♣", true, "hand"), 14);
  assert.equal(pts("K♠ Q♥ 3♦", false, "hand"), 200);
  assert.equal(remiRulesFromHouse(4, { ...DEFAULT_REMI_HOUSE, handClose: -80 }).handCloseBonus, -80);
  // Mrtva ruka: niko ne dobija minus, svi pišu ruku ili 100
  assert.equal(pts("7♣", true, "dead"), 7);
  assert.equal(pts("7♣", false, "dead"), 100);
  // Kraj partije: Ana −20 prva, Marko i Jelena 45 dijele drugo, ti 130 četvrti
  const seat = (playerId: string, score: number) => ({ playerId, score });
  const places = remiPlacements({ seats: [seat("ana", -20), seat("marko", 45), seat("jelena", 45), seat("ti", 130)], history: [] } as never);
  assert.deepEqual(places.map((p) => [p.playerId, p.place]), [["ana", 1], ["marko", 2], ["jelena", 2], ["ti", 4]]);
});

test("Remi guide pages are registered and in the sitemap", () => {
  assert.equal(GAME_GUIDES.remi.ogImage, "/games/remi/og.jpg");
  assert.deepEqual(guidePagesFor("remi").map((p) => p.path), ["/igre/remi/otvaranje-51", "/igre/remi/dzoker", "/igre/remi/bodovanje"]);
  assert.equal(videoGameJsonLd("remi").image, `${SITE_URL}/games/remi/og.jpg`);
});
