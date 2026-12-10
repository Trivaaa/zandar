import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GAMES, gameBadge, homeLayout, isNewGame, homeOrder, type GameConfig, type HomeHistory } from "./games";

const NONE: HomeHistory = { pinned: null, played: {} };
const DAY = 24 * 60 * 60 * 1000;

/** Konfiguracija sa TAČNO izabranim živim igrama (ostale najavljene) — ne zavisi od `pokerLive`. */
function withLive(...live: string[]): GameConfig[] {
  return GAMES.map((g) =>
    // Tablić, Remi i Lora su lažna vrata dok ih test ne traži kao žive.
    (g.slug === "tablic" || g.slug === "remi" || g.slug === "lora") && !live.includes(g.slug)
      ? { ...g, status: "door" as const, releasedAt: null }
      : live.includes(g.slug)
      ? { ...g, status: "live" as const, releasedAt: g.releasedAt ?? "2026-10-01" }
      : { ...g, status: "upcoming" as const, releasedAt: null },
  );
}
const slugs = (games: GameConfig[]) => games.map((g) => g.slug);

describe("homeLayout (SPEC_POCETNA §3, §5)", () => {
  test("samo Žandar (H1): Žandar glavna, nema „Još igara\", Poker i Raub uskoro", () => {
    const l = homeLayout(withLive("zandar"), NONE);
    assert.equal(l.main.slug, "zandar");
    assert.deepEqual(slugs(l.more), []);
    assert.deepEqual(slugs(l.upcoming), ["poker", "raub", "bela"]);
  });

  test("dvije igre (H2): novi igrač dobija Žandar, Poker je red, Raub uskoro", () => {
    const l = homeLayout(withLive("zandar", "poker"), NONE);
    assert.equal(l.main.slug, "zandar");
    assert.deepEqual(slugs(l.more), ["poker"]);
    assert.deepEqual(slugs(l.upcoming), ["raub", "bela"]);
  });

  test("tri igre (H3): bez reda „Uskoro\"", () => {
    const l = homeLayout(withLive("zandar", "poker", "raub", "bela"), NONE);
    assert.deepEqual(slugs(l.more), ["poker", "raub", "bela"]);
    assert.deepEqual(slugs(l.upcoming), []);
  });

  test("zadnja igrana postaje glavna; ostale po zadnjoj igri, pa neigrane", () => {
    const games = withLive("zandar", "poker", "raub");
    const l = homeLayout(games, { pinned: null, played: { zandar: 100, raub: 300 } });
    assert.equal(l.main.slug, "raub");
    assert.deepEqual(slugs(l.more), ["zandar", "poker"]);
  });

  test("zakačena (H5) pobjeđuje zadnju igranu i ne stoji u listi", () => {
    const games = withLive("zandar", "poker", "raub");
    const l = homeLayout(games, { pinned: "poker", played: { zandar: 500 } });
    assert.equal(l.main.slug, "poker");
    assert.deepEqual(slugs(l.more), ["zandar", "raub"]);
  });

  test("lažna vrata (Tablić, Remi, Lora) su samo u `doors`, nikad glavna ni u listi", () => {
    const l = homeLayout(withLive("zandar", "poker", "raub", "bela"), { pinned: "remi", played: { tablic: 999 } });
    assert.equal(l.main.slug, "zandar");
    assert.deepEqual(slugs(l.more), ["poker", "raub", "bela"]);
    assert.deepEqual(slugs(l.upcoming), []);
    assert.deepEqual(slugs(l.doors), ["tablic", "remi", "lora"]);
  });

  test("zakačena ili igrana igra koja nije živa se ignoriše", () => {
    const l = homeLayout(withLive("zandar"), { pinned: "poker", played: { raub: 900 } });
    assert.equal(l.main.slug, "zandar");
  });
});

describe("isNewGame (NOVO)", () => {
  const poker: GameConfig = { ...GAMES.find((g) => g.slug === "poker")!, status: "live", releasedAt: "2026-10-20" };
  const released = Date.parse("2026-10-20");

  test("7 dana od objave", () => {
    assert.equal(isNewGame(poker, NONE, released), true);
    assert.equal(isNewGame(poker, NONE, released + 7 * DAY - 1), true);
    assert.equal(isNewGame(poker, NONE, released + 7 * DAY), false);
  });

  test("ne prije objave", () => {
    assert.equal(isNewGame(poker, NONE, released - 1), false);
  });

  test("nestaje čim je igrač pokrene", () => {
    assert.equal(isNewGame(poker, { pinned: null, played: { poker: released + DAY } }, released + DAY), false);
  });

  test("najavljena igra i igra bez datuma nisu NOVO", () => {
    // Eksplicitno najavljena: pravi Raub je živ ili ne zavisno od prekidača izdanja.
    assert.equal(isNewGame({ ...poker, status: "upcoming" }, NONE, released + DAY), false);
    assert.equal(isNewGame({ ...poker, releasedAt: null }, NONE, released), false);
  });
});

describe("izgled igre (SPEC_POCETNA_V3 §4)", () => {
  test("svaka igra ima svoju boju i dvije karte za pločicu", () => {
    const tints = GAMES.map((g) => g.tint);
    assert.equal(new Set(tints).size, GAMES.length, "dvije igre dijele boju");
    for (const g of GAMES) assert.equal(g.tileCards.length, 2, g.slug);
  });

  test("glavna igra bez motiva crta karte pločice, nikad prazan sto", () => {
    for (const g of GAMES) assert.ok((g.heroCards ?? g.tileCards).length >= 2, g.slug);
  });
});

describe("gameBadge (lista igara)", () => {
  const live = withLive("zandar", "poker");
  const zandar = live.find((g) => g.slug === "zandar")!;
  const poker = { ...live.find((g) => g.slug === "poker")!, releasedAt: "2026-11-06" };
  const now = Date.parse("2026-11-07");

  test("zakačena ima prednost, pa nova, pa zadnje igrana", () => {
    assert.equal(gameBadge(poker, { pinned: "poker", played: { zandar: 5 } }, now), "pinned");
    assert.equal(gameBadge(poker, { pinned: null, played: { zandar: 5 } }, now), "new");
    assert.equal(gameBadge(zandar, { pinned: null, played: { zandar: 5 } }, now), "last");
  });

  test("igra koja nije zadnja igrana nema oznaku", () => {
    assert.equal(gameBadge(zandar, { pinned: null, played: { zandar: 5, poker: 9 } }, now), null);
    assert.equal(gameBadge(zandar, NONE, now), null);
  });
});

describe("homeOrder (početna, web i aplikacija — odluka 10.12.2026)", () => {
  const all = withLive("zandar", "poker", "raub", "bela", "remi", "tablic");
  const order = (games: GameConfig[], h: HomeHistory) => slugs(homeOrder(homeLayout(games, h), h));

  test("novi igrač: Raub, Bela, Remi, Tablić, Poker, Žandar, pa Lora", () => {
    assert.deepEqual(order(all, NONE), ["raub", "bela", "remi", "tablic", "poker", "zandar", "lora"]);
  });

  test("zadnja igrana prva, ostale redom iz niza (bez kruženja)", () => {
    const h: HomeHistory = { pinned: null, played: { zandar: 5, tablic: 9 } };
    assert.deepEqual(order(all, h), ["tablic", "raub", "bela", "remi", "poker", "zandar", "lora"]);
  });

  test("zakačena igra ima prednost nad zadnjom igranom", () => {
    const h: HomeHistory = { pinned: "poker", played: { tablic: 9 } };
    assert.deepEqual(order(all, h), ["poker", "raub", "bela", "remi", "tablic", "zandar", "lora"]);
  });

  test("lažna vrata stoje na svom mjestu u nizu, nikad prva", () => {
    const games = withLive("zandar", "poker", "raub", "bela");
    assert.deepEqual(order(games, NONE), ["raub", "bela", "remi", "tablic", "poker", "zandar", "lora"]);
    const h: HomeHistory = { pinned: null, played: { tablic: 9, zandar: 5 } };
    assert.deepEqual(order(games, h), ["zandar", "raub", "bela", "remi", "tablic", "poker", "lora"]);
  });

  test("ugašena igra se ne pojavljuje", () => {
    const games = withLive("zandar", "poker", "raub");
    assert.deepEqual(order(games, NONE), ["raub", "remi", "tablic", "poker", "zandar", "lora"]);
  });
});
