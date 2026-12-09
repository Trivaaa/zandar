import { describe, expect, it } from "vitest";
import type { TablicGameState } from "@zandar/shared-types";
import { createSeededRandom } from "../shuffle";
import { createTablicRules } from "./config";
import {
  applyTablicAction,
  createTablicMatch,
  finishTablicMatchEarly,
  startTablicHand,
  tablicCardIds,
} from "./match";
import { c, ids, setup } from "./testkit";
import { getTablicAutoAction, getTablicView } from "./view";

const rng = createSeededRandom(11);
const play = (s: TablicGameState, card: string, take = "", who = s.currentPlayerId!) =>
  applyTablicAction(s, who, { type: "play", cardId: c(card).id, captureIds: ids(take) });
const full = (s: TablicGameState) => {
  const all = tablicCardIds(s);
  return all.length === 52 && new Set(all).size === 52;
};
const side = (s: TablicGameState, id: string) => s.sides.find((x) => x.id === id)!;
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const suit = (x: string, skip: string[] = []) =>
  RANKS.filter((r) => !skip.includes(r))
    .map((r) => `${r}${x}`)
    .join(" ");

describe("dijeljenje (odluke 2, 5, 6)", () => {
  const start = (n: 2 | 4) =>
    createTablicMatch({
      roomId: "r",
      matchId: "m",
      playerIds: ["p0", "p1", "p2", "p3"].slice(0, n),
      rules: createTablicRules(n),
      rng,
      dealerId: `p${n - 1}`,
    });

  it("2 igrača: 4 na sto, po 6, prvi je desno od djelioca", () => {
    const s = start(2);
    expect(s.table).toHaveLength(4);
    expect(s.seats.map((x) => x.hand.length)).toEqual([6, 6]);
    expect(s.deck).toHaveLength(36); // 52 − 4 − 2 × 6; još 3 dijeljenja
    expect(s.currentPlayerId).toBe("p0");
    expect(s.sides.map((x) => x.playerIds)).toEqual([["p0"], ["p1"]]);
    expect(full(s)).toBe(true);
  });

  it("4 igrača: parovi naspram (0+2, 1+3), 2 dijeljenja", () => {
    const s = start(4);
    expect(s.sides.map((x) => x.playerIds)).toEqual([
      ["p0", "p2"],
      ["p1", "p3"],
    ]);
    expect(s.deck).toHaveLength(24);
    expect(full(s)).toBe(true);
  });

  it("nova ruka: djelilac kruži, sve karte se vraćaju u špil", () => {
    let s = setup({ hands: ["9S", ""], table: "4H 5D", deckSize: 0 });
    s = play(s, "9S", "4H 5D");
    expect(s.phase).toBe("hand_complete");
    const next = startTablicHand(s, rng);
    expect(next.dealerId).toBe("p0");
    expect(next.currentPlayerId).toBe("p1");
    expect(next.handNo).toBe(2);
    expect(next.sides.every((x) => x.captured.length === 0 && x.tablas === 0)).toBe(true);
    expect(full(next)).toBe(true);
  });

  it("igra cijelu ruku do kraja sa automatskim potezima i ne gubi karte", () => {
    let s = createTablicMatch({ roomId: "r", matchId: "m", playerIds: ["a", "b"], rules: createTablicRules(2), rng });
    let turns = 0;
    while (s.phase === "playing") {
      s = applyTablicAction(s, s.currentPlayerId!, getTablicAutoAction(s, s.currentPlayerId!)!);
      expect(full(s)).toBe(true);
      turns++;
    }
    expect(turns).toBe(48);
    expect(s.lastHand!.rows.reduce((a, r) => a + r.cards, 0)).toBe(52);
  });
});

describe("potez", () => {
  it("nošenje ide na gomilu strane; spuštanje ostaje na stolu", () => {
    let s = setup({ hands: ["9S 2H", "KD"], table: "4H 5D 7C" });
    s = play(s, "9S", "4H 5D");
    expect(side(s, "s0").captured.map((x) => x.id).sort()).toEqual(ids("9S 4H 5D").sort());
    expect(s.table.map((x) => x.id)).toEqual(ids("7C"));
    expect(s.lastCapturerSideId).toBe("s0");
    expect(s.currentPlayerId).toBe("p1");
    s = play(s, "KD");
    expect(s.table.map((x) => x.id)).toEqual(ids("7C KD"));
    expect(full(s)).toBe(true);
  });

  it("odbija neispravno nošenje, tuđu kartu, tuđi potez i staro stanje", () => {
    const s = setup({ hands: ["9S", "KD"], table: "4H 3D" });
    expect(() => play(s, "9S", "4H 3D")).toThrow("INVALID_CAPTURE");
    expect(() => play(s, "KD", "", "p0")).toThrow("CARD_NOT_IN_HAND");
    expect(() => play(s, "KD", "", "p1")).toThrow("NOT_YOUR_TURN");
    expect(() => play(s, "9S", "5H")).toThrow("CARD_NOT_ON_TABLE");
    expect(() =>
      applyTablicAction(s, "p0", { type: "play", cardId: c("9S").id, captureIds: [], clientKnownStateVersion: 0 }),
    ).toThrow("STALE_STATE");
  });

  it("nošenje nije obavezno (odluka 8)", () => {
    const s = play(setup({ hands: ["9S", "KD"], table: "4H 5D" }), "9S");
    expect(s.table).toHaveLength(3);
  });

  it("sa `captureRequired` spuštanje karte koja nosi se odbija", () => {
    const s = setup({ hands: ["9S", "KD"], table: "4H 5D", rules: { captureRequired: true } });
    expect(() => play(s, "9S")).toThrow("CAPTURE_REQUIRED");
  });

  it("nova podjela kad se ruke isprazne, a špil nije prazan", () => {
    let s = setup({ hands: ["9S", "KD"], table: "4H 7C" });
    s = play(s, "9S");
    s = play(s, "KD");
    expect(s.lastTurn!.redealt).toBe(true);
    expect(s.seats.map((x) => x.hand.length)).toEqual([6, 6]);
    expect(s.phase).toBe("playing");
    expect(s.currentPlayerId).toBe("p0");
  });
});

describe("tabla (odluka 4)", () => {
  it("čist sto usred ruke = +1", () => {
    const s = play(setup({ hands: ["9S 2H", "KD"], table: "4H 5D 6C 3S" }), "9S", "4H 5D 6C 3S");
    expect(s.lastTurn!.tabla).toBe(true);
    expect(side(s, "s0").tablas).toBe(1);
  });

  it("zadnja karta ruke čisti sto, ali tabla se ne broji", () => {
    const s = play(setup({ hands: ["9S", ""], table: "4H 5D", deckSize: 0 }), "9S", "4H 5D");
    expect(s.lastTurn!.cleared).toBe(true);
    expect(s.lastTurn!.tabla).toBe(false);
    expect(s.lastHand!.rows.find((r) => r.sideId === "s0")!.tablas).toBe(0);
  });
});

describe("kraj ruke (odluke 1, 9) i bodovanje", () => {
  it("ostatak stola dobija zadnji koji je nosio", () => {
    const s = play(setup({ hands: ["", "2D"], table: "7C", turn: "p1", deckSize: 0, lastCapturer: "s0" }), "2D");
    expect(s.lastTurn!.leftoverSideId).toBe("s0");
    expect(s.lastTurn!.leftover.map((x) => x.id).sort()).toEqual(ids("7C 2D").sort());
    expect(side(s, "s0").captured.map((x) => x.id)).toContain(c("2D").id);
  });

  it("bez ijednog nošenja ostatak dobija djelilac", () => {
    const s = play(setup({ hands: ["", "2D"], table: "7C", turn: "p1", deckSize: 0, dealer: "p0" }), "2D");
    expect(s.lastTurn!.leftoverSideId).toBe("s0");
  });

  it("26 : 26 — niko ne dobija 3; ukupno 22", () => {
    // s0: sav pik + srce bez kralja (25), kralj srce ide s0 kao ostatak; s1: karo i tref (26).
    const s = play(
      setup({
        hands: ["KH", ""],
        table: "",
        captured: { s0: `${suit("S")} ${suit("H", ["K"])}` },
        deckSize: 0,
        lastCapturer: "s0",
      }),
      "KH",
    );
    const [a, b] = s.lastHand!.rows;
    expect([a!.cards, b!.cards]).toEqual([26, 26]);
    expect([a!.mostCards, b!.mostCards]).toEqual([0, 0]);
    expect(a).toMatchObject({ honours: 10, bigTen: 0, smallTwo: 0, points: 10 });
    expect(b).toMatchObject({ honours: 9, bigTen: 2, smallTwo: 1, points: 12 });
  });

  it("najviše karata nosi 3; zbir ruke je 25 + table", () => {
    const s = play(
      setup({ hands: ["KH", ""], table: "", captured: { s0: `${suit("S")} ${suit("H", ["K"])} 3D` }, deckSize: 0, lastCapturer: "s0" }),
      "KH",
    );
    const [a, b] = s.lastHand!.rows;
    expect(a!.cards).toBe(27);
    expect(a!.mostCards).toBe(3);
    expect(a!.points + b!.points).toBe(25);
  });
});

describe("kraj partije (odluke 3, 10)", () => {
  const ending = (s0: number, s1: number) => {
    const s = setup({ hands: ["9S", ""], table: "4H 5D", deckSize: 0 });
    side(s, "s0").score = s0;
    side(s, "s1").score = s1;
    return play(s, "9S", "4H 5D");
  };

  it("na cilju pobjeđuje viši zbir", () => {
    const s = ending(50, 40);
    expect(s.phase).toBe("match_finished");
    expect(s.placements[0]!.sideId).toBe(side(s, "s0").score > side(s, "s1").score ? "s0" : "s1");
    expect(s.sides.every((x) => x.place !== null)).toBe(true);
  });

  it("jednak najviši zbir: još jedna ruka", () => {
    let s = setup({ hands: ["9S", ""], table: "4H 5D", deckSize: 0 });
    s = play(s, "9S", "4H 5D");
    const row = (id: string) => s.lastHand!.rows.find((r) => r.sideId === id)!.points;
    // Ponovi isti kraj sa početnim zbirom koji izjednačava strane preko cilja.
    let t = setup({ hands: ["9S", ""], table: "4H 5D", deckSize: 0 });
    side(t, "s0").score = 60 - row("s0");
    side(t, "s1").score = 60 - row("s1");
    t = play(t, "9S", "4H 5D");
    expect(side(t, "s0").score).toBe(side(t, "s1").score);
    expect(t.phase).toBe("hand_complete");
  });

  it("prijevremen kraj", () => {
    const s = finishTablicMatchEarly(setup({ hands: ["9S", "KD"], table: "4H" }));
    expect(s.phase).toBe("abandoned");
    expect(s.currentPlayerId).toBeNull();
  });
});

describe("pogled (anti-leak)", () => {
  it("nema špila ni tuđe ruke; nošene karte su javne", () => {
    const s = play(setup({ hands: ["9S 2H", "KD QS"], table: "4H 5D 7C" }), "9S", "4H 5D");
    const v = getTablicView(s, "p1");
    expect(v.myCards.map((x) => x.id)).toEqual(ids("KD QS"));
    expect(JSON.stringify(v)).not.toContain(c("2H").id);
    expect(v.deckCount).toBe(s.deck.length);
    expect("deck" in v).toBe(false);
    expect(v.sides.find((x) => x.id === "s0")!.capturedCount).toBe(3);
    expect(v.seats.find((x) => x.playerId === "p0")!.handCount).toBe(1);
  });
});

describe("automatski potez (istekao rok)", () => {
  it("bira najbolje nošenje", () => {
    const s = setup({ hands: ["2S 10S", "KD"], table: "10D 6H 4C" });
    expect(getTablicAutoAction(s, "p0")).toEqual({ type: "play", cardId: c("10S").id, captureIds: expect.arrayContaining(ids("10D 6H 4C")) });
  });

  it("bez nošenja spušta kartu koja najmanje vrijedi", () => {
    const s = setup({ hands: ["KS 3H 10D", "KD"], table: "QC" });
    expect(getTablicAutoAction(s, "p0")).toEqual({ type: "play", cardId: c("3H").id, captureIds: [] });
  });

  it("nije na potezu = null", () => {
    expect(getTablicAutoAction(setup({ hands: ["KS", "KD"], table: "QC" }), "p1")).toBeNull();
  });
});
