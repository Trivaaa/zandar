import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../shuffle";
import { DEFAULT_TABLIC_BOT_CONFIG, TABLIC_BOT_CONFIGS, TABLIC_NOVICE_BOT_CONFIG, selectTablicBotAction } from "./bot";
import { checkTablicPlay } from "./match";
import { simulateTablicMatches } from "./simulate";
import { c, ids, setup } from "./testkit";
import { getTablicView } from "./view";

const sharp = { ...DEFAULT_TABLIC_BOT_CONFIG, sloppyP: 0 };
const pick = (s: ReturnType<typeof setup>, cfg = sharp) => selectTablicBotAction(getTablicView(s, "p0"), cfg, () => 0.5);

describe("bot (HARD RULE 2: samo ispravni potezi)", () => {
  it("uzima tablu kad može", () => {
    const a = pick(setup({ hands: ["9S 2H KD", "QS"], table: "4H 5D 6C 3S" }));
    expect(a.cardId).toBe(c("9S").id);
    expect([...a.captureIds].sort()).toEqual(ids("4H 5D 6C 3S").sort());
  });

  it("bira veliku (10 ♦) umjesto praznog nošenja", () => {
    const a = pick(setup({ hands: ["10S 9H", "QS"], table: "10D 5C 4S 7H" }));
    expect(a.cardId).toBe(c("10S").id);
    expect(a.captureIds).toContain(c("10D").id);
  });

  it("od dvije table bira onu koja nosi i bod (kralj)", () => {
    // 7H nosi 7C i (4D + 3D), kralj (14) nosi 7C + 4D + 3D — oba čiste sto, kralj nosi bod.
    const a = pick(setup({ hands: ["KH 7H", "QS QD QC"], table: "7C 4D 3D" }));
    expect(a.cardId).toBe(c("KH").id);
    expect(a.captureIds).toHaveLength(3);
  });

  it("ne ostavlja protivniku sto koji se čisti jednom kartom", () => {
    // Spuštena 2 pored 5 daje 7 (protivnik čisti); spuštena dama ne daje ništa čisto.
    const a = pick(setup({ hands: ["2S QH", "8S 8D 8C 8H 9S 9D"], table: "5C" }));
    expect(a).toEqual({ type: "play", cardId: c("QH").id, captureIds: [] });
  });

  it("svaki izbor iz nasumičnih stanja je ispravan potez", () => {
    const rng = createSeededRandom(5);
    const r = simulateTablicMatches({ matches: 30, players: 4, seed: 3, botConfigs: { s1: TABLIC_NOVICE_BOT_CONFIG } });
    expect(r.illegalActions).toBe(0);
    expect(r.cardErrors).toBe(0);
    expect(r.scoreErrors).toBe(0);
    expect(r.stuck).toBe(0);
    // Pogled je dovoljan za odluku i za provjeru istom funkcijom kao server.
    const s = setup({ hands: ["9S 2H KD 5C", "QS"], table: "4H 5D 6C 3S AH" });
    const v = getTablicView(s, "p0");
    const a = selectTablicBotAction(v, DEFAULT_TABLIC_BOT_CONFIG, rng);
    expect(checkTablicPlay(v.myCards, v.table, a.cardId, a.captureIds, v.rules).ok).toBe(true);
  });
});

describe("simulacija", () => {
  it("2 igrača do 51 i do 101: bez grešaka, meč se završava", () => {
    for (const target of [51, 101]) {
      const r = simulateTablicMatches({ matches: 40, players: 2, seed: target, rules: { targetScore: target } });
      expect(r.illegalActions + r.cardErrors + r.scoreErrors + r.stuck).toBe(0);
      expect(r.matches.every((m) => m.winner !== null)).toBe(true);
    }
  });

  it("protivnik iz brze igre je slabiji od punog bota, a i dalje jači od početnika (odluka 14)", () => {
    const wins = (s0: typeof DEFAULT_TABLIC_BOT_CONFIG, seed: number) => {
      const r = simulateTablicMatches({
        matches: 400,
        players: 2,
        seed,
        rules: { targetScore: 51 },
        botConfigs: { s0, s1: TABLIC_NOVICE_BOT_CONFIG },
      });
      expect(r.illegalActions + r.cardErrors + r.scoreErrors + r.stuck).toBe(0);
      return r.matches.filter((m) => m.winner === "s0").length / r.matches.length;
    };
    const opponent = wins(TABLIC_BOT_CONFIGS.opponent, 31);
    const full = wins(DEFAULT_TABLIC_BOT_CONFIG, 31);
    expect(opponent).toBeGreaterThan(0.55);
    expect(opponent).toBeLessThan(0.75);
    expect(full - opponent).toBeGreaterThan(0.1);
    expect(TABLIC_BOT_CONFIGS.partner.sloppyP).toBe(0);
  });
});
