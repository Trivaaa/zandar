import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_REMI_BOT_CONFIG,
  REMI_PACE,
  applyRemiAction,
  createRemiMatch,
  createRemiRules,
  createSeededRandom,
  getRemiView,
  remiPresentationMs,
  selectRemiBotAction,
  startRemiHand,
} from "@zandar/game-core";
import {
  DEFAULT_REMI_HOUSE,
  type Rank,
  type RemiCard,
  type RemiGamePayload,
  type RemiGameState,
  type RemiMeld,
  type Suit,
} from "@zandar/shared-types";

import { pileAfter, remiBeats, reconcilePile, totalBeatMs } from "./remiBeat";
import {
  checkCommit,
  discardOrder,
  draftMeld,
  meldReason,
  draftOnto,
  draftSwap,
  draftTargets,
  draftTargetActions,
  draftTargetError,
  draftUnmeld,
  emptyDraft,
  moveInHand,
  orderHand,
  sortRemiHand,
  viewDraft,
  undoDraftStep,
  type RemiDraft,
} from "./remiDraft";
import { houseChanges, parseStoredHouse } from "./remiHouse";
import { handIndexAt, remiLayout, type RemiStage } from "./remiLayout";
import { remiEnabled } from "./remiRelease";
import { remiReportSnapshot, remiTurnSeconds, signed } from "./remiView";
import { isCompletedRemiSet, nextCompletedRemiSet } from "./remiCompleted";
import { remiClarityPreview } from "./remiPreview";

test("brojač koristi puni serverski rok: prvi 120 s, obični 60 s", () => {
  const rules = createRemiRules(4);
  assert.equal(remiTurnSeconds({ rules, turnStartsAt: 5000, turnDeadline: 125000 }), 120);
  assert.equal(remiTurnSeconds({ rules, turnStartsAt: 5000, turnDeadline: 65000 }), 60);
  assert.equal(remiTurnSeconds({ rules }), rules.turnTimeoutSeconds);
});

const S: Record<string, Suit> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
const c = (t: string): RemiCard =>
  t.startsWith("Jk")
    ? { id: `joker-${t.slice(2) || 1}`, joker: true }
    : { id: `${S[t.at(-1)!]}-${t.slice(0, -1)}-a`, joker: false, suit: S[t.at(-1)!]!, rank: t.slice(0, -1) as Rank };
const cs = (t: string) => t.split(" ").map(c);
const ids = (t: string) => cs(t).map((x) => x.id);

function payload(s: RemiGameState, me = "p0"): RemiGamePayload {
  return { ...getRemiView(s, me), players: [], pace: { ...REMI_PACE } };
}
function match(n: 2 | 3 | 4 = 2, seed = 5, rules = {}) {
  const rng = createSeededRandom(seed);
  const s = createRemiMatch({
    roomId: "r",
    matchId: "m",
    playerIds: ["p0", "p1", "p2", "p3"].slice(0, n),
    rules: createRemiRules(n, rules),
    rng,
    dealerId: "p1",
  });
  return { s, rng };
}
/** Pogled sa zadatom rukom (moj potez, već vučeno). */
function view(hand: string, over: Partial<RemiGamePayload> = {}): RemiGamePayload {
  return { ...payload(match().s), myCards: cs(hand), step: "commit", currentPlayerId: "p0", ...over };
}
const sel = (v: RemiGamePayload, t: string, d: RemiDraft = emptyDraft(v)): RemiDraft => ({ ...d, selected: ids(t) });
const ok = (r: ReturnType<typeof draftMeld>): RemiDraft => {
  if (!r.ok) throw new Error(r.error);
  return r.draft;
};

describe("remi: nacrt poteza", () => {
  test("grupa: treća prava karta ostavlja džokera, četvrta ga uzima; vraćanje obnavlja grupu", () => {
    const m: RemiMeld = { kind: "set", rank: "J", id: "m1", ownerId: "p1", slots: cs("JS JC Jk").map((card) => ({ card, pos: 0 })) };
    const v = view("JD JH 2H 4S", { melds: [m], myOpened: true });
    assert.deepEqual(draftSwap(v, sel(v, "JD"), m.id), { ok: false, error: "INVALID_SWAP" });
    assert.equal(draftTargetActions(v, sel(v, "JD"), [m]).get(m.id), "add");
    assert.equal(draftTargetError(v, sel(v, "JD"), m, "INVALID_SWAP"), "SET_JOKER_FOURTH");
    assert.equal(draftTargetError(v, sel(v, "JD"), m, "NOT_OPENED"), "NOT_OPENED");
    const third = ok(draftOnto(v, sel(v, "JD"), m.id));
    assert.equal(draftTargetActions(v, sel(v, "JH", third), viewDraft(v, third).melds).get(m.id), "swap");
    assert.equal(viewDraft(v, third).hand.some((card) => card.joker), false);
    assert.equal(isCompletedRemiSet(viewDraft(v, third).melds[0]!), false);
    const fourth = ok(draftSwap(v, sel(v, "JH", third), m.id));
    assert.equal(viewDraft(v, fourth).hand.some((card) => card.joker), true);
    assert.equal(isCompletedRemiSet(viewDraft(v, fourth).melds[0]!), true);
    assert.equal(checkCommit(v, sel(v, "2H", fourth)).ok, true);
    assert.deepEqual(undoDraftStep(fourth).ops, third.ops);
    assert.equal(viewDraft(v, undoDraftStep(fourth)).hand.some((card) => card.joker), false);
  });
  const HAND = "QS QD QC JH JD JS 8C 2H 4S";
  test("oznake i razlozi prate dozvoljene poteze i zabranu prije otvaranja", () => {
    const m: RemiMeld = { kind: "run", suit: "clubs", id: "m1", ownerId: "p1", slots: cs("6C Jk 8C").map((card, i) => ({ card, pos: i + 6 })) };
    const v = view("7C 9C 9H 2C", { melds: [m], myOpened: true });
    assert.equal(draftTargetActions(v, sel(v, "7C"), [m]).get(m.id), "swap");
    assert.equal(draftTargetActions(v, sel(v, "9C"), [m]).get(m.id), "add");
    assert.equal(draftTargetActions(v, sel(v, "9H"), [m]).size, 0);
    assert.equal(draftTargetActions({ ...v, myOpened: false }, sel(v, "9C"), [m]).size, 0);
    assert.equal(draftTargetError(v, sel(v, "9H"), m, "INVALID_LAYOFF"), "RUN_WRONG_SUIT");
    assert.equal(draftTargetError(v, sel(v, "2C"), m, "INVALID_LAYOFF"), "RUN_POSITION");
    const set: RemiMeld = { kind: "set", rank: "9", id: "m2", ownerId: "p1", slots: cs("9S 9H 9D").map((card) => ({ card, pos: 0 })) };
    assert.equal(draftTargetError(v, sel(v, "9H"), set, "INVALID_LAYOFF"), "SET_DUPLICATE_SUIT");
    assert.equal(draftTargetError(v, sel(v, "2C"), set, "INVALID_LAYOFF"), "SET_WRONG_RANK");
  });
  test("Vrati korak vraća proširenje kombinacije, a čuva prethodno slaganje", () => {
    const v = view("5C 6C 7C 8C 2H");
    const first = ok(draftMeld(v, sel(v, "5C 6C 7C")));
    const extended = ok(draftOnto(v, sel(v, "8C", first), viewDraft(v, first).staged[0]!.id));
    const back = undoDraftStep(extended);
    assert.deepEqual(back.ops, first.ops);
    assert.equal(viewDraft(v, back).staged[0]!.slots.length, 3);
    assert.ok(viewDraft(v, back).hand.some((card) => card.id === c("8C").id));
    assert.equal(undoDraftStep(back).ops.length, 0);
  });
  test("Vrati korak vraća cijelo višestruko doložavanje i zamjenu džokera", () => {
    const m: RemiMeld = { kind: "run", suit: "clubs", id: "m1", ownerId: "p1", slots: cs("6C 7C 8C").map((card, i) => ({ card, pos: 6 + i })) };
    const v = view("10C 9C 2H", { melds: [m], myOpened: true });
    const d = ok(draftOnto(v, sel(v, "10C 9C"), m.id));
    assert.equal(d.ops.length, 2);
    assert.equal(undoDraftStep(d).ops.length, 0);
    const joker: RemiMeld = { ...m, slots: [c("6C"), c("7C"), c("Jk")].map((card, i) => ({ card, pos: i + 6 })) };
    const jv = view("8C 2H", { melds: [joker], myOpened: true });
    const swapped = ok(draftSwap(jv, sel(jv, "8C"), joker.id));
    const undone = viewDraft(jv, undoDraftStep(swapped));
    assert.ok(undone.melds[0]!.slots.at(-1)!.card.joker);
    assert.ok(undone.hand.some((card) => card.id === c("8C").id));
  });
  test("spuštanje u traku, zbir, vraćanje", () => {
    const v = view(HAND);
    let d = ok(draftMeld(v, sel(v, "QS QD QC")));
    assert.equal(viewDraft(v, d).openingSum, 30);
    assert.deepEqual(checkCommit(v, sel(v, "2H", d)), { ok: false, error: "OPENING_BELOW_MIN" });
    d = ok(draftMeld(v, sel(v, "JH JD JS", d)));
    assert.equal(viewDraft(v, d).openingSum, 60);
    assert.equal(viewDraft(v, d).staged.length, 2);
    assert.equal(checkCommit(v, sel(v, "2H", d)).ok, true);
    const back = draftUnmeld(v, d, viewDraft(v, d).staged[0]!.id);
    assert.equal(viewDraft(v, back).openingSum, 30);
    assert.equal(viewDraft(v, emptyDraft(v)).hand.length, 9);
  });
  test("neispravna kombinacija je odbijena sa razlogom", () => {
    const v = view(HAND);
    assert.deepEqual(draftMeld(v, sel(v, "8C 2H 4S")), { ok: false, error: "MELD_MIXED" });
  });
  test("ruka iz prijave 20261206-175439: tačan razlog za kombinaciju i bacanje, otvaranje prolazi", () => {
    const v = view("Jk3 10C 7C 10H 2D 6S Jk2 8H 2C 8S 2H 5H JH QH 9D");
    const err = (t: string) => {
      const r = draftMeld(v, sel(v, t));
      return r.ok ? "ok" : r.error;
    };
    assert.equal(err("JH QH Jk2 Jk3"), "MELD_JOKERS");
    assert.equal(err("5H 8H 10H JH QH Jk2"), "MELD_RUN_GAP");
    assert.equal(err("JH Jk2 Jk3"), "MELD_JOKERS");
    assert.equal(err("JH Jk2"), "MELD_TOO_FEW");
    assert.equal(err("2D 2C 7C"), "MELD_MIXED");
    assert.equal(meldReason([...cs("8H 8S"), { ...c("8H"), id: "hearts-8-b" }], v.rules), "MELD_SET_SUIT");
    assert.equal(err("8H 10H JH QH"), "MELD_RUN_GAP");
    assert.equal(err("8H Jk2 10H JH QH"), "ok");
    // „Baci" sa kombinacijom ili sa dvije prave karte.
    assert.deepEqual(checkCommit(v, sel(v, "2D 2C 2H")), { ok: false, error: "DISCARD_MELD_FIRST" });
    assert.deepEqual(checkCommit(v, sel(v, "5H 7C 9D")), { ok: false, error: "DISCARD_ONE" });
    assert.deepEqual(checkCommit(v, sel(v, "5H 7C")), { ok: false, error: "DISCARD_ONE" });
    assert.deepEqual(checkCommit(v, sel(v, "Jk2")), { ok: false, error: "JOKER_DISCARD" });
    // Otvaranje: 47 + 21 + 6 = 74.
    let d = ok(draftMeld(v, sel(v, "8H Jk2 10H JH QH")));
    assert.deepEqual(checkCommit(v, sel(v, "7C", d)), { ok: false, error: "OPENING_BELOW_MIN" });
    d = ok(draftMeld(v, sel(v, "6S Jk3 8S", d)));
    d = ok(draftMeld(v, sel(v, "2D 2C 2H", d)));
    assert.equal(viewDraft(v, d).openingSum, 74);
    assert.equal(checkCommit(v, sel(v, "7C", d)).ok, true);
  });
  test("karta na kombinaciju iz trake proširi nju i prije otvaranja", () => {
    const v = view("5C 6C 7C 8C 2H");
    const d = ok(draftMeld(v, sel(v, "5C 6C 7C")));
    const staged = viewDraft(v, d).staged[0]!;
    const e = ok(draftOnto(v, sel(v, "8C", d), staged.id));
    assert.equal(e.ops.length, 1);
    assert.equal(viewDraft(v, e).openingSum, 26);
  });
  test("više karata na sto, redom kojim staju; poslije vraćanja padaju zavisni koraci", () => {
    const m: RemiMeld = { kind: "run", suit: "clubs", id: "m1", ownerId: "p1", slots: cs("6C 7C 8C").map((card, i) => ({ card, pos: 6 + i })) };
    const v = view("10C 9C 2H 4S", { melds: [m], myOpened: true });
    const d = ok(draftOnto(v, sel(v, "10C 9C"), "m1"));
    assert.equal(viewDraft(v, d).melds[0]!.slots.length, 5);
    assert.deepEqual([...draftTargets(v, sel(v, "9C"), [m])], ["m1"]);
    assert.equal(draftTargets(v, sel(v, "2H"), [m]).size, 0);
    assert.deepEqual(draftOnto(v, sel(v, "2H"), "m1"), { ok: false, error: "INVALID_LAYOFF" });
  });
  test("zamjena džokera: džoker dolazi u ruku i smije ostati (odluka 15)", () => {
    const m: RemiMeld = {
      kind: "run",
      suit: "diamonds",
      id: "m1",
      ownerId: "p1",
      slots: [c("5D"), c("Jk"), c("7D")].map((card, i) => ({ card, pos: 5 + i })),
    };
    const v = view("6D 2H 4S", { melds: [m], myOpened: true });
    const d = ok(draftSwap(v, sel(v, "6D"), "m1"));
    assert.ok(viewDraft(v, d).hand.some((x) => x.joker));
    assert.equal(checkCommit(v, sel(v, "2H", d)).ok, true);
    assert.equal(draftSwap(v, sel(v, "6D 2H"), "m1").ok, false);
  });
  test("karta sa gomile: prije otvaranja mora na sto, poslije ne", () => {
    const base = { step: "draw" as const, pileTop: c("KC"), pileCount: 1 };
    const a = view("2H 4S 9D", base);
    const d = { ...emptyDraft(a), takePile: true };
    assert.equal(viewDraft(a, d).pileMustUse, c("KC").id);
    assert.equal(checkCommit(a, sel(a, "2H", d)).ok, false);
    const b = view("2H 4S 9D", { ...base, myOpened: true });
    const e = { ...emptyDraft(b), takePile: true };
    assert.equal(viewDraft(b, e).pileMustUse, null);
    assert.equal(checkCommit(b, sel(b, "2H", e)).ok, true);
    assert.equal(checkCommit(b, sel(b, "KC", e)).ok, false);
  });
  test("džoker uz kartu: džoker uvijek ide ispod, kojim god redom izabran", () => {
    const v = view("Jk 2H 4S");
    assert.deepEqual(discardOrder(v.myCards, ids("2H Jk")), ids("Jk 2H"));
    assert.equal(checkCommit(v, sel(v, "2H Jk")).ok, true);
    assert.deepEqual(checkCommit(v, sel(v, "Jk")), { ok: false, error: "JOKER_DISCARD" });
  });
  test("zatvaranje se prepoznaje", () => {
    const v = view("2H", { myOpened: true });
    const r = checkCommit(v, sel(v, "2H"));
    assert.ok(r.ok && r.closes);
  });
  test("redoslijed ruke: sortiranje, nova karta desno, pomjeranje", () => {
    const hand = cs("KH 3S Jk 3H AS");
    assert.deepEqual(sortRemiHand(hand, "suit"), ids("AS 3S 3H KH Jk"));
    assert.deepEqual(sortRemiHand(hand, "rank"), ids("AS 3S 3H KH Jk"));
    assert.deepEqual(orderHand([...hand, c("9D")], sortRemiHand(hand, "suit")).at(-1)!.id, c("9D").id);
    assert.deepEqual(moveInHand(["a", "b", "c"], "a", 2), ["b", "c", "a"]);
  });
});

test("završene grupe se biraju redom; džoker i niz ostaju; scenario čuva 108 karata", () => {
  const state = remiClarityPreview(match(4).s);
  assert.deepEqual(state.melds.map(isCompletedRemiSet), [true, true, false, false]);
  assert.equal(nextCompletedRemiSet(state.melds, []), "m1");
  assert.equal(nextCompletedRemiSet(state.melds, ["m1"]), "m2");
  assert.equal(nextCompletedRemiSet(state.melds, ["m1", "m2"]), null);
  const all = [...state.deck, ...state.pile, ...state.seats.flatMap((s) => s.hand), ...state.melds.flatMap((m) => m.slots.map((s) => s.card))];
  assert.equal(all.length, 108);
  assert.equal(new Set(all.map((c) => c.id)).size, 108);
});

describe("remi: raspored", () => {
  const stages: [string, RemiStage][] = [
    ["640×360", { w: 640, h: 360, safeL: 0, safeR: 0, safeB: 0 }],
    ["760×360 sa rupom kamere", { w: 760, h: 360, safeL: 39, safeR: 0, safeB: 0 }],
    ["844×390", { w: 844, h: 390, safeL: 47, safeR: 47, safeB: 21 }],
    ["desktop", { w: 1280, h: 720, safeL: 0, safeR: 0, safeB: 0 }],
  ];
  const run = (id: string, owner: string, from: number, len: number, suit: Suit): RemiMeld => ({
    kind: "run",
    suit,
    id,
    ownerId: owner,
    slots: Array.from({ length: len }, (_, i) => ({
      card: { id: `${id}-${i}`, joker: false as const, suit, rank: "2" as Rank },
      pos: from + i,
    })),
  });
  for (const [name, stage] of stages) {
    test(`${name}: sve je na pozornici, zone se ne preklapaju`, () => {
      const hand = Array.from({ length: 15 }, (_, i) => ({ id: `h${i}`, joker: true as const }));
      const melds = ["p0", "p1", "p2", "p3"].flatMap((p, k) => [
        run(`${p}a`, p, 1, 4, "spades"),
        run(`${p}b`, p, 1, 3, "hearts"),
        run(`${p}c`, p, 1, 3 + k, "clubs"),
      ]);
      const staged = [run("s1", "p0", 1, 4, "diamonds"), run("s2", "p0", 5, 4, "diamonds")];
      const l = remiLayout(
        { hand, selected: new Set(["h3"]), staged, melds, pile: cs("2H"), owners: ["p0", "p1", "p2", "p3"] },
        stage,
      );
      assert.ok(l.baseW >= 60, `karta u ruci ${l.baseW}`);
      assert.ok(l.deck.x >= stage.safeL && l.pile.x >= stage.safeL, "špil van izreza");
      for (const m of staged) {
        const b = l.staged.get(m.id)!;
        assert.ok(b.y >= l.zone.y - 1 && b.y + b.h <= l.zone.y + l.zone.h + 1, `${m.id} nova na stolu`);
      }
      assert.equal(l.poses.size, 15 + melds.reduce((a, m) => a + m.slots.length, 0) + 8 + 1);
      for (const [id, p] of l.poses) {
        const w = (l.baseW * p.scale) / 2;
        const h = (l.baseH * p.scale) / 2;
        assert.ok(p.x - w >= stage.safeL - 1 && p.x + w <= stage.w - stage.safeR + 1, `${id} širina`);
        assert.ok(p.y - h >= 0 && p.y + h <= stage.h - stage.safeB + 1, `${id} visina`);
      }
      assert.ok(l.zone.y + l.zone.h <= l.strip.y);
      assert.ok(l.hand.x + l.hand.w <= l.buttons.x);
      for (const m of melds) {
        const b = l.melds.get(m.id)!;
        assert.ok(b.x >= l.deck.x + l.deck.w && b.x + b.w <= l.zone.x + l.zone.w + 1, `${m.id} u zoni`);
        assert.ok(b.y >= l.zone.y - 1 && b.y + b.h <= l.zone.y + l.zone.h + 1, `${m.id} visina ${b.y}`);
      }
      // Vidljiv ugao svake karte u ruci: dovoljno za oznaku.
      const xs = hand.map((x) => l.poses.get(x.id)!.x);
      assert.ok(xs[1]! - xs[0]! >= 28, `korak ${xs[1]! - xs[0]!}`);
    });
  }
  for (const [name, stage] of stages) {
    test(`${name}: gornji red se ne preklapa, karte na stolu su krupne`, () => {
      for (const n of [2, 3, 4]) {
        const owners = ["p0", "p1", "p2", "p3"].slice(0, n);
        const melds = Array.from({ length: 6 }, (_, i) => run(`m${i}`, owners[i % 2]!, 1, 3, "spades"));
        const l = remiLayout({ hand: [], selected: new Set(), staged: [], melds, pile: [], owners }, stage);
        assert.ok(l.meldW >= 50, `${n}: kombinacija ${l.meldW}`);
        const xs = n === 2 ? [l.seats.top.x] : n === 3 ? [l.seats.left.x, l.seats.right.x] : [l.seats.left.x, l.seats.top.x, l.seats.right.x];
        const btn = Math.max(44, 44 * l.k);
        let edge = l.top.pill + l.top.pillW;
        for (const x of xs) {
          assert.ok(x - l.seatW / 2 >= edge, `${n}: sjedište ${x}`);
          edge = x + l.seatW / 2;
        }
        assert.ok(edge <= stage.w - l.top.react - btn, `${n}: reakcije`);
        assert.ok(l.seatW >= 110, `${n}: širina ${l.seatW}`);
      }
    });
  }
  test("izrez sa strane: ruka ide do ivice, špil i dugmad ne", () => {
    const stage: RemiStage = { w: 760, h: 360, safeL: 39, safeR: 0, safeB: 0, handL: 10, handR: 0 };
    const l = remiLayout({ hand: [], selected: new Set(), staged: [], melds: [], pile: [], owners: [] }, stage);
    assert.equal(l.hand.x, 18);
    assert.equal(l.zone.x, 18);
    assert.ok(l.deck.x >= 39 && l.top.menu >= 39);
  });
  test("prevlačenje: mjesto u ruci iz položaja prsta", () => {
    const stage = stages[0]![1];
    const hand = Array.from({ length: 10 }, (_, i) => ({ id: `h${i}`, joker: true as const }));
    const l = remiLayout({ hand, selected: new Set(), staged: [], melds: [], pile: [], owners: [] }, stage);
    hand.forEach((x, i) => assert.equal(handIndexAt(l.poses.get(x.id)!.x, 10, l, l.k), i));
    assert.equal(handIndexAt(-100, 10, l, l.k), 0);
    assert.equal(handIndexAt(9999, 10, l, l.k), 9);
  });
});

describe("remi: priča", () => {
  test("cijeli mečevi: klijent nikad ne priča duže nego što server čeka, i uvijek stigne do pravog stanja", () => {
    for (const n of [2, 3, 4] as const) {
      const { s: first, rng } = match(n, 20 + n);
      let s = first;
      let pile: RemiCard[] = [];
      let moves = 0;
      while (s.phase !== "match_finished" && moves < 600) {
        const prev = s;
        s =
          s.phase === "hand_complete"
            ? startRemiHand(s, rng)
            : applyRemiAction(s, s.currentPlayerId!, selectRemiBotAction(getRemiView(s, s.currentPlayerId!), DEFAULT_REMI_BOT_CONFIG, rng), rng);
        moves++;
        for (const me of ["p0", "p1"]) {
          const a = payload(prev, me);
          const b = payload(s, me);
          const steps = remiBeats(a, b, pile);
          assert.ok(steps.length > 0, "svaki prelaz se priča");
          assert.ok(totalBeatMs(steps) <= remiPresentationMs(prev, s, REMI_PACE), `${n}/${me}/${moves}`);
          for (const st of steps) {
            assert.ok(st.moveMs <= st.ms + 1);
            // Ista karta nikad na dva mjesta (ruka, sto, gomila).
            const all = [...st.scene.myCards, ...st.scene.melds.flatMap((m) => m.slots.map((x) => x.card)), ...st.scene.pile].map((x) => x.id);
            assert.equal(new Set(all).size, all.length, `duplikat u potezu ${moves}`);
          }
          const end = steps.at(-1)!.scene;
          assert.deepEqual(end.melds.map((m) => m.id), b.melds.map((m) => m.id));
          assert.equal(end.pile.at(-1)?.id, b.pileTop?.id);
          assert.deepEqual(end.counts, Object.fromEntries(b.seats.map((x) => [x.playerId, x.handCount])));
        }
        const known = s.dealNo === prev.dealNo ? pileAfter(pile, s.lastTurn) : [];
        pile = reconcilePile(known, payload(s));
      }
      assert.ok(moves > 20);
    }
  });
  test("drugi meč i preskočeni potezi ne pričaju ništa; isto stanje ništa", () => {
    const { s } = match();
    const a = payload(s);
    assert.deepEqual(remiBeats(a, { ...a, matchId: "x" }, []), []);
    assert.deepEqual(remiBeats(a, { ...a, turnNo: a.turnNo + 3 }, []), []);
    assert.deepEqual(remiBeats(a, a, []), []);
  });
  test("tuđe vučenje je poleđina bez identiteta", () => {
    const { s, rng } = match(2, 9);
    let x = s;
    while (x.step !== "draw" || x.currentPlayerId !== "p1") {
      x = applyRemiAction(x, x.currentPlayerId!, selectRemiBotAction(getRemiView(x, x.currentPlayerId!), DEFAULT_REMI_BOT_CONFIG, rng), rng);
    }
    const y = applyRemiAction(x, "p1", { type: "draw" }, rng);
    const st = remiBeats(payload(x), payload(y), reconcilePile([], payload(x)));
    assert.equal(st[0]!.scene.flyers[0]!.card, null);
    assert.ok(!JSON.stringify(st).includes(y.drawnCardId!));
  });
  test("gomila: poslije osvježavanja zna samo vrh", () => {
    assert.deepEqual(reconcilePile([], { pileTop: c("2H"), pileCount: 5 }).length, 1);
    assert.deepEqual(reconcilePile(cs("3S 2H 9D"), { pileTop: c("2H"), pileCount: 5 }).map((x) => x.id), ids("3S 2H"));
    assert.deepEqual(reconcilePile(cs("3S"), { pileTop: null, pileCount: 0 }), []);
  });
});

describe("remi: ostalo", () => {
  test("prekidač: staging i razvoj da, produkcija tek sa 1", () => {
    assert.equal(remiEnabled({ appEnv: "production" }), false);
    assert.equal(remiEnabled({ appEnv: "production", flag: "1" }), true);
    assert.equal(remiEnabled({ appEnv: "staging" }), true);
    assert.equal(remiEnabled({ appEnv: "staging", flag: "0" }), false);
  });
  test("zapamćena kućna pravila: pokvaren zapis pada na podrazumijevano", () => {
    assert.deepEqual(parseStoredHouse("{x"), DEFAULT_REMI_HOUSE);
    assert.equal(parseStoredHouse('{"hands":7}').hands, 7);
    assert.equal(houseChanges({ ...DEFAULT_REMI_HOUSE, hands: 3 }), 0);
    assert.equal(houseChanges({ ...DEFAULT_REMI_HOUSE, opening: 41 }), 1);
  });
  test("prijava sa stola nosi moje karte, a nikad tuđe", () => {
    const { s } = match(2);
    const snap = JSON.stringify(
      remiReportSnapshot(payload(s), { ui: [], viewport: null, lastError: null, draft: emptyDraft(payload(s)) }),
    );
    for (const x of s.seats[1]!.hand) assert.ok(!snap.includes(`"${x.id}"`));
    assert.ok(snap.includes(s.seats[0]!.hand[0]!.id));
  });
  test("minus", () => assert.equal(signed(-40), "−40"));
});
