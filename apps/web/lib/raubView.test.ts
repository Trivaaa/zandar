import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  applyRaubAction,
  createRaubMatch,
  createRaubRules,
  createSeededRandom,
  getRaubView,
  raubTalonDead,
  selectRaubBotAction,
  startRaubHand,
} from "@zandar/game-core";
import type { RaubGameState, RaubHandResult, RaubPlayerView } from "@zandar/shared-types";

import {
  declarerTag,
  exchangeFlights,
  formatDelta,
  handRows,
  handSentence,
  leaderIds,
  lockedHandIds,
  overlayPhase,
  panelFor,
  phaseLabel,
  playHint,
  revealSlotKeys,
  scoreTable,
  seatCaptionText,
  sortedRaubPlacements,
} from "./raubView";
import { sr } from "./sr";

const IDS = ["p0", "p1", "p2", "p3"];

/** Pravi motor vodi meč (botovi) dok uslov ne važi — isto kao /dev/raub. */
function until(pred: (s: RaubGameState) => boolean, seed = 1): RaubGameState {
  for (let k = 0; k < 30; k++) {
    const rng = createSeededRandom(seed + k);
    let s = createRaubMatch({ roomId: "r", matchId: "m", playerIds: IDS, rules: createRaubRules(4), rng });
    for (let i = 0; i < 4000; i++) {
      if (pred(s)) return s;
      if (s.phase === "match_finished") break;
      if (s.phase === "hand_complete") {
        s = startRaubHand(s, rng);
        continue;
      }
      const pid = s.currentPlayerId!;
      s = applyRaubAction(s, pid, selectRaubBotAction(getRaubView(s, pid), undefined, rng));
    }
  }
  throw new Error("stanje nije nađeno");
}

const mine = (step: RaubGameState["step"]) => (s: RaubGameState) =>
  s.phase === "playing" && s.step === step && s.currentPlayerId === "p0";

const name = (id: string) => ({ p0: "Ti", p1: "Marko", p2: "Milica", p3: "Goga" })[id] ?? id;

describe("raubView: faza i panel", () => {
  test("natpis faze prati korak", () => {
    const base: Pick<RaubPlayerView, "tricks" | "exchangeOrder"> = { tricks: [], exchangeOrder: null };
    assert.equal(phaseLabel({ ...base, phase: "playing", step: "bidding" }), "Licitacija");
    assert.equal(phaseLabel({ ...base, phase: "playing", step: "going" }), "Idem?");
    assert.equal(phaseLabel({ ...base, phase: "playing", step: "exchange" }), "Zamjena");
    // Ponuda sedmice poslije zamjene (odluke 29, 37) je zamjena; bez reda zamjene (stari snapshot) licitacija.
    assert.equal(phaseLabel({ ...base, phase: "playing", step: "swap_seven", exchangeOrder: ["p0", "p1"] }), "Zamjena");
    assert.equal(phaseLabel({ ...base, phase: "playing", step: "swap_seven" }), "Licitacija");
    assert.equal(
      phaseLabel({ phase: "playing", step: "tricks", exchangeOrder: null, tricks: [{ leaderId: "p0", plays: [], winnerId: null }, { leaderId: "p0", plays: [], winnerId: null }] }),
      "Štih 2 od 4",
    );
    assert.equal(phaseLabel({ ...base, phase: "hand_complete", step: null }), "Kraj ruke");
    assert.equal(phaseLabel({ ...base, phase: "match_finished", step: null }), "Kraj partije");
  });

  test("panel: sedmica (Štih), licitacija, idem, zamjena, štih, čekanje", () => {
    assert.equal(panelFor(getRaubView(until(mine("seven_choice")), "p0"), name).kind, "seven");
    const bid = panelFor(getRaubView(until(mine("bidding")), "p0"), name);
    assert.equal(bid.kind, "bid");
    const going = until(mine("going"));
    const gp = panelFor(getRaubView(going, "p0"), name);
    assert.equal(gp.kind, "going");
    if (gp.kind === "going") assert.equal(gp.declarerName, name(going.declarerId!));
    // Odluka 19: p0 je zadnji, ostali su rekli „Ne idem” → samo „Idem”. Od
    // odluke 24 motor takvog igrača ne pita; panel ostaje za stari snapshot.
    const forced = structuredClone(going);
    for (const x of forced.seats) {
      if (x.playerId !== "p0" && x.playerId !== forced.declarerId) x.going = false;
    }
    const fp = panelFor(getRaubView(forced, "p0"), name);
    assert.equal(fp.kind === "going" && fp.mustGo, true);
    // QA 2026-11-09 P1: cijena „Idem” se udvostručuje u ruci poslije refe.
    assert.equal(gp.kind === "going" && gp.double, going.multiplier === 2);
    const doubled = structuredClone(going);
    doubled.multiplier = 2;
    const dp = panelFor(getRaubView(doubled, "p0"), name);
    assert.equal(dp.kind === "going" && dp.double, true);
    assert.equal(panelFor(getRaubView(until(mine("exchange")), "p0"), name).kind, "exchange");
    // Odluka 20: nosilac Rauba/Štiha mijenja dok mu karta čeka na stolu.
    const claim = until((s) => mine("exchange")(s) && s.talonTakenBy === "p0" && s.talon.at(-1)?.id === s.lockedCardId);
    const cp = panelFor(getRaubView(claim, "p0"), name);
    assert.equal(cp.kind === "exchange" && cp.claim, true);
    const plain = until((s) => mine("exchange")(s) && s.talonTakenBy !== "p0");
    const pp = panelFor(getRaubView(plain, "p0"), name);
    assert.equal(pp.kind === "exchange" && pp.claim, false);
    assert.equal(panelFor(getRaubView(until(mine("tricks")), "p0"), name).kind, "play");
    const other = until((s) => s.phase === "playing" && s.currentPlayerId === "p2");
    assert.deepEqual(panelFor(getRaubView(other, "p0"), name), { kind: "wait", name: "Milica" });
  });

  test("odluka 23: „Refa” samo djeliocu na prvoj karti", () => {
    const first = until((s) => mine("bidding")(s) && s.dealerId === "p0" && s.talonFlips === 1);
    const fp = panelFor(getRaubView(first, "p0"), name);
    assert.equal(fp.kind === "bid" && fp.refa, true);
    const later = until((s) => mine("bidding")(s) && s.dealerId === "p0" && s.talonFlips === 2);
    const lp = panelFor(getRaubView(later, "p0"), name);
    assert.equal(lp.kind === "bid" && lp.refa, false);
    const notDealer = until((s) => mine("bidding")(s) && s.dealerId !== "p0" && s.talonFlips === 1);
    const np = panelFor(getRaubView(notDealer, "p0"), name);
    assert.equal(np.kind === "bid" && np.refa, false);
    const seven = until((s) => mine("seven_choice")(s) && s.dealerId === "p0");
    const sp = panelFor(getRaubView(seven, "p0"), name);
    assert.equal(sp.kind === "seven" && sp.refa, true);
  });

  test("odluka 26: djelilac na prvoj karti za Raub/Štih odlučuje naslijepo", () => {
    const raub = until((s) => mine("bidding")(s) && s.dealerId === "p0" && s.talonFlips === 1 && ["A", "K", "Q", "J"].includes(s.talon.at(-1)!.rank));
    const v = getRaubView(raub, "p0");
    assert.equal(v.myCardsHidden, true);
    const rp = panelFor(v, name);
    assert.equal(rp.kind === "bid" && rp.blind, true);
    const seven = until((s) => mine("seven_choice")(s) && s.dealerId === "p0");
    const sp = panelFor(getRaubView(seven, "p0"), name);
    assert.equal(sp.kind === "seven" && sp.blind, true);
    const notDealer = until((s) => mine("bidding")(s) && s.dealerId !== "p0");
    const np = panelFor(getRaubView(notDealer, "p0"), name);
    assert.equal(np.kind === "bid" && np.blind, false);
  });

  test("uputa u štihu: otvaranje, boja, adut", () => {
    const lead = until((s) => mine("tricks")(s) && s.tricks.at(-1)!.plays.length === 0);
    assert.match(playHint(getRaubView(lead, "p0")), /bilo koja/i);
    const follow = until((s) => {
      if (!mine("tricks")(s)) return false;
      const v = getRaubView(s, "p0");
      const led = s.tricks.at(-1)!.plays[0]?.card.suit;
      return !!led && v.legalCardIds!.length < v.myCards.length && v.myCards.some((c) => c.suit === led);
    });
    assert.match(playHint(getRaubView(follow, "p0")), /Odgovori na boju/);
  });

  test("uputa kaže „nadjačaj” kad server suzi izbor na jače karte (odluka 21)", () => {
    const card = (suit: "hearts" | "spades", rank: "9" | "10" | "K" | "7") => ({ id: `${suit}-${rank}`, suit, rank });
    const led = { playerId: "p1", card: card("hearts", "10") };
    const myCards = [card("hearts", "9"), card("hearts", "K"), card("spades", "7")];
    const base = { tricks: [{ plays: [led], winnerId: null }], myCards, trumpSuit: "hearts" } as unknown as Pick<
      RaubPlayerView,
      "tricks" | "myCards" | "trumpSuit" | "legalCardIds"
    >;
    assert.match(playHint({ ...base, legalCardIds: ["hearts-K"] }), /i nadjačaj/);
    assert.doesNotMatch(playHint({ ...base, legalCardIds: ["hearts-9", "hearts-K"] }), /nadjačaj/);
  });

  test("licitacija (odluke 15 i 16): dugmad prate bidOptions servera", () => {
    const raub = until((s) => mine("bidding")(s) && getRaubView(s, "p0").bidOptions?.raub === true);
    const rp = panelFor(getRaubView(raub, "p0"), name);
    // Odluka 16: djelilac na kartu za Raub bira samo Raub ili Dalje.
    assert.ok(rp.kind === "bid" && rp.raub && !rp.moja);
    const low = until((s) => {
      if (!mine("bidding")(s)) return false;
      const o = getRaubView(s, "p0").bidOptions;
      return o?.raub === false && o.moja === true;
    });
    const lp = panelFor(getRaubView(low, "p0"), name);
    assert.ok(lp.kind === "bid" && !lp.raub && lp.moja);
    // „Moja" i bez sedmice: panel je nudi, a `seven` je null.
    const hasSeven = (s: Parameters<typeof getRaubView>[0], want: boolean) => {
      const v = getRaubView(s, "p0");
      const offered = v.talon.at(-1);
      return (
        !!offered &&
        v.bidOptions?.raub === false &&
        v.myCards.some((c) => c.rank === "7" && c.suit === offered.suit) === want
      );
    };
    const noSeven = panelFor(getRaubView(until((s) => mine("bidding")(s) && hasSeven(s, false)), "p0"), name);
    assert.ok(noSeven.kind === "bid" && noSeven.moja && noSeven.seven === null);
    const withSeven = panelFor(getRaubView(until((s) => mine("bidding")(s) && hasSeven(s, true)), "p0"), name);
    assert.ok(withSeven.kind === "bid" && withSeven.moja);
    if (withSeven.kind === "bid") {
      assert.equal(withSeven.seven?.rank, "7");
      assert.equal(withSeven.seven?.suit, withSeven.card.suit);
    }
  });

  test("odluka 31: niža karta odbijene boje — panel samo Dalje, uz objašnjenje", () => {
    const dead = panelFor(getRaubView(until((s) => mine("bidding")(s) && raubTalonDead(s)), "p0"), name);
    assert.ok(dead.kind === "bid" && dead.dead && !dead.moja && !dead.raub);
    const alive = panelFor(getRaubView(until((s) => mine("bidding")(s) && s.talonFlips === 2 && !raubTalonDead(s)), "p0"), name);
    assert.ok(alive.kind === "bid" && !alive.dead);
  });

  test("Moja: natpis iznad avatara i oznaka nosioca", () => {
    const s = until((x) => x.phase === "playing" && x.scenario === "moja" && x.step !== "tricks");
    const v = getRaubView(s, "p0");
    const decl = v.seats.find((t) => t.playerId === v.declarerId)!;
    assert.equal(declarerTag(v, decl)!.label, "Moja · mora 2");
  });
});

describe("raubView: sjedišta", () => {
  test("natpis licitacije i zamjene (rodno neutralno)", () => {
    const s = until((x) => x.phase === "playing" && x.step === "exchange" && x.seats.some((t) => t.exchanged !== null));
    const v = getRaubView(s, "p0");
    const done = v.seats.find((t) => t.exchanged !== null)!;
    const text = seatCaptionText(v, done)!;
    assert.ok(text === "Bez zamjene" || /^Zamjena \d$/.test(text), text);
    assert.ok(!/Zamijenio|Zamijenila/.test(text));
  });

  test("odluka 29: ponuda sedmice usred zamjene — sjedišta i dalje pokazuju zamjenu", () => {
    const s = until((x) => x.phase === "playing" && x.step === "swap_seven" && x.exchangeOrder !== null);
    const me = s.currentPlayerId!;
    const v = getRaubView(s, me);
    assert.equal(panelFor(v, name).kind, "swap");
    const done = v.seats.find((t) => t.exchanged !== null)!;
    const text = seatCaptionText(v, done)!;
    assert.ok(text === "Bez zamjene" || /^Zamjena \d$/.test(text), text);
  });

  test("oznaka nosioca: ugovor, pa uzeto/obaveza u štihovima", () => {
    const s = until((x) => x.phase === "playing" && x.step === "tricks");
    const v = getRaubView(s, "p0");
    const decl = v.seats.find((t) => t.playerId === v.declarerId)!;
    const tag = declarerTag(v, decl)!;
    assert.match(tag.label, /mora [12]/);
    assert.equal(tag.progress, `${decl.tricks}/${v.requiredTricks}`);
    const notDecl = v.seats.find((t) => t.playerId !== v.declarerId)!;
    assert.equal(declarerTag(v, notDecl), null);
  });
});

describe("raubView: rezultat", () => {
  const result: RaubHandResult = {
    dealNo: 6,
    dealerId: "p1",
    void: false,
    trumpSuit: "hearts",
    scenario: "bid",
    declarerId: "p1",
    requiredTricks: 2,
    multiplier: 2,
    pendingRefasAfter: 0,
    rows: [
      { playerId: "p0", tricks: 2, delta: -4, penalty: false, dropped: false, scoreBefore: 13, scoreAfter: 9 },
      { playerId: "p1", tricks: 1, delta: 6, penalty: true, dropped: false, scoreBefore: 11, scoreAfter: 17 },
      { playerId: "p2", tricks: 1, delta: -2, penalty: false, dropped: false, scoreBefore: 14, scoreAfter: 12 },
      { playerId: "p3", tricks: 0, delta: 0, penalty: false, dropped: true, scoreBefore: 17, scoreAfter: 17 },
    ],
  };

  test("primjer sa table 11: nosilac prvi, kazna crvena, ×2", () => {
    const rows = handRows(result);
    assert.equal(rows[0]!.playerId, "p1");
    assert.equal(rows[0]!.isDeclarer, true);
    assert.equal(formatDelta(rows[0]!.delta), "+6");
    assert.equal(formatDelta(-4), "−4");
    assert.equal(formatDelta(0), "0");
    assert.match(handSentence(result, name), /Marko: uzeto 1 od 2 — kazna/);
    assert.match(handSentence({ ...result, void: true }, name), /poništava/);
    assert.match(handSentence({ ...result, void: true, refaBy: "p1" }, name), /Refa djelioca \(Marko\)/);
  });

  test("tabela: refa kao red, ne idem bez broja", () => {
    const refa: RaubHandResult = { ...result, dealNo: 5, void: true, rows: [], multiplier: 1, pendingRefasAfter: 1 };
    const rows = scoreTable([refa, result]);
    assert.equal(rows[0]!.void, true);
    assert.equal(rows[1]!.multiplier, 2);
    assert.equal(rows[1]!.deltas.p3, null);
    assert.deepEqual(rows[1]!.deltas.p1, { delta: 6, penalty: true });
  });

  test("pločica refa na čekanju nema „×” (poslije Štiha se čitala kao množilac)", () => {
    for (const n of [1, 2, 3]) assert.doesNotMatch(sr.raub.refaChip(n), /[×x]\s*\d/);
    assert.equal(sr.raub.refaChip(1), "Refa čeka");
    assert.equal(sr.raub.refaChip(2), "Refe: 2");
  });

  test("plasman i vodeći (najbliži nuli)", () => {
    const seats = [
      { playerId: "p0", seatNo: 0, score: 7, tricks: 0, bid: null, exchanged: null, going: null, handCount: 0, place: 3 },
      { playerId: "p1", seatNo: 1, score: 0, tricks: 0, bid: null, exchanged: null, going: null, handCount: 0, place: 1 },
      { playerId: "p2", seatNo: 2, score: 0, tricks: 0, bid: null, exchanged: null, going: null, handCount: 0, place: 1 },
    ];
    assert.deepEqual(
      sortedRaubPlacements({ seats, placements: [] }).map((r) => [r.playerId, r.place]),
      [
        ["p1", 1],
        ["p2", 1],
        ["p0", 3],
      ],
    );
    assert.deepEqual([...leaderIds(seats)].sort(), ["p1", "p2"]);
  });

  test("prekid: pauza, glasanje, raspušten sto", () => {
    assert.equal(overlayPhase({ phase: "playing", interruption: null }), null);
    assert.equal(overlayPhase({ phase: "playing", interruption: { kind: "paused", startedAt: 0, endsAt: 1 } }), "paused_for_reconnect");
    assert.equal(overlayPhase({ phase: "hand_complete", interruption: { kind: "vote", startedAt: 0, endsAt: 1 } }), "abandon_vote");
    assert.equal(overlayPhase({ phase: "abandoned", interruption: null }), "abandoned");
  });
});

describe("raubView: katanac", () => {
  const base = { myCardsHidden: false, lockedCardId: "clubs-7", openCard: null, myPlayerId: "p0" } as const;
  test("katanac samo prije štihova; u štihu se talon karta igra kao svaka druga", () => {
    assert.deepEqual(lockedHandIds({ ...base, step: "discard_extra" }, "discard"), ["clubs-7"]);
    assert.deepEqual(lockedHandIds({ ...base, step: "exchange" }, "exchange"), ["clubs-7"]);
    assert.deepEqual(lockedHandIds({ ...base, step: "tricks" }, "play"), []);
    assert.deepEqual(lockedHandIds({ ...base, step: "tricks" }, "none"), []);
  });
  test("otvorena karta pri višku je zaključana samo meni, i samo dok odbacujem", () => {
    const open = { playerId: "p0", card: { id: "spades-K", suit: "spades", rank: "K" } } as const;
    const v = { ...base, lockedCardId: null, openCard: open };
    assert.deepEqual(lockedHandIds({ ...v, step: "exchange" }, "discard"), ["spades-K"]);
    assert.deepEqual(lockedHandIds({ ...v, step: "tricks" }, "play"), []);
  });
});

describe("raubView: let zamjene", () => {
  const snap = (dealNo: number, ex: Array<number | null>) => ({
    dealNo,
    seats: ex.map((exchanged, i) => ({ playerId: `p${i}`, exchanged })),
  });
  test("prvo crtanje (reconnect, hidracija) ne leti", () => {
    assert.deepEqual(exchangeFlights(undefined, snap(1, [2, null, null, null])), []);
  });
  test("leti tačno onoliko karata koliko je traženo", () => {
    for (const n of [1, 2, 3, 4]) {
      assert.deepEqual(exchangeFlights(snap(1, [null, null, null, null]), snap(1, [n, null, null, null])), [
        { playerId: "p0", count: n },
      ]);
    }
  });
  test("0 karata i odustali (ostaje null) — ništa", () => {
    assert.deepEqual(exchangeFlights(snap(1, [null, null, null, null]), snap(1, [0, null, null, null])), []);
    assert.deepEqual(exchangeFlights(snap(1, [2, null, null, null]), snap(1, [2, 0, null, null])), []);
  });
  test("već zamijenjeni ne lete ponovo; dva u istom crtanju lete oba", () => {
    assert.deepEqual(exchangeFlights(snap(1, [2, null, null, null]), snap(1, [2, 3, 1, null])), [
      { playerId: "p1", count: 3 },
      { playerId: "p2", count: 1 },
    ]);
  });
  test("nova ruka ne leti", () => {
    assert.deepEqual(exchangeFlights(snap(1, [null, null, null, null]), snap(2, [2, null, null, null])), []);
  });
});

describe("revealSlotKeys (odluka 26: okretanje karata djelioca)", () => {
  const hidden = { dealNo: 3, hidden: true, cardIds: ["hidden-0", "hidden-1"], keys: {} };

  test("otkrivanje u istoj ruci: prava karta dobija ključ skrivenog mjesta", () => {
    assert.deepEqual(revealSlotKeys(hidden, { dealNo: 3, hidden: false, cardIds: ["hearts-A", "clubs-9"] }), {
      "hearts-A": "hidden-0",
      "clubs-9": "hidden-1",
    });
  });

  test("ista ruka poslije: mapa ostaje, karta iz zamjene nije u njoj", () => {
    const keys: Record<string, string> = { "hearts-A": "hidden-0", "clubs-9": "hidden-1" };
    const prev = { dealNo: 3, hidden: false, cardIds: ["hearts-A", "clubs-9"], keys };
    const next = revealSlotKeys(prev, { dealNo: 3, hidden: false, cardIds: ["hearts-A", "spades-K"] });
    assert.equal(next, keys);
    assert.equal(next["spades-K"], undefined);
  });

  test("nova ruka, još skriveno ili prvi pogled već otkriven (reconnect): bez okreta", () => {
    assert.deepEqual(revealSlotKeys(hidden, { dealNo: 4, hidden: false, cardIds: ["hearts-A"] }), {});
    assert.deepEqual(revealSlotKeys(hidden, { dealNo: 3, hidden: true, cardIds: ["hidden-0"] }), {});
    assert.deepEqual(revealSlotKeys(null, { dealNo: 3, hidden: false, cardIds: ["hearts-A"] }), {});
  });
});
