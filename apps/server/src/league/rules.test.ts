import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  DEFAULT_LEAGUE_RULES,
  canEnroll,
  closeOpenAttempts,
  dueForFinalize,
  isLeagueRoom,
  leagueMatchKey,
  leagueOutcome,
  leagueStatus,
  reserveAttempt,
  settleAttempt,
  standings,
  usedAttempts,
  entryPoints,
  winnersOf,
  LEAGUE_GRACE_MS,
  type League,
  type LeagueEntry,
  type LeagueRoomLike,
} from "./rules";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 14, 23, 0); // ponedjeljak 00:00 Sarajevo

const league = (extra: Partial<League> = {}): League => ({
  id: "L1",
  number: 1,
  name: "Sedmična Raub liga #1",
  rules: DEFAULT_LEAGUE_RULES,
  startsAt: T0,
  endsAt: T0 + 7 * DAY,
  createdAt: T0 - DAY,
  ...extra,
});

const entry = (extra: Partial<LeagueEntry> = {}): LeagueEntry => ({
  leagueId: "L1",
  uid: "u1",
  nickname: "Mićo",
  enrolledAt: T0,
  source: "active",
  attempts: [],
  ...extra,
});

const room = (extra: Partial<LeagueRoomLike> = {}): LeagueRoomLike => ({
  id: "abc123",
  game: "raub",
  isPublic: true,
  raub: { matchId: "abc123", seats: [1, 2, 3, 4], rules: { startScore: 21 } },
  raubTelemetry: { matchId: "abc123", startedAt: T0 + 1000 },
  ...extra,
});

describe("isLeagueRoom (AC-01–04)", () => {
  test("javni Raub za 4 od 21 se broji", () => assert.equal(isLeagueRoom(room()), true));
  test("privatni sto se ne broji", () => assert.equal(isLeagueRoom(room({ isPublic: false })), false));
  test("bez isPublic (stara soba) se ne broji", () => assert.equal(isLeagueRoom(room({ isPublic: undefined })), false));
  test("od 11 se ne broji (D7)", () =>
    assert.equal(isLeagueRoom(room({ raub: { matchId: "abc123", seats: [1, 2, 3, 4], rules: { startScore: 11 } } })), false));
  test("3 mjesta se ne broje", () =>
    assert.equal(isLeagueRoom(room({ raub: { matchId: "abc123", seats: [1, 2, 3], rules: { startScore: 21 } } })), false));
  test("druga igra se ne broji", () => assert.equal(isLeagueRoom(room({ game: "bela" })), false));
});

describe("leagueMatchKey", () => {
  test("soba + meč + početak (id sobe se ponavlja kroz vrijeme)", () =>
    assert.equal(leagueMatchKey(room()), `abc123:abc123:${T0 + 1000}`));
  test("bez vremena početka → ne broji se", () =>
    assert.equal(leagueMatchKey(room({ raubTelemetry: { matchId: "abc123" } })), null));
  test("telemetrija drugog meča → ne broji se", () =>
    assert.equal(leagueMatchKey(room({ raubTelemetry: { matchId: "old", startedAt: 1 } })), null));
});

describe("leagueStatus", () => {
  test("zakazana → aktivna → zatvaranje → gotova", () => {
    assert.equal(leagueStatus(null, T0), "none");
    assert.equal(leagueStatus(league(), T0 - 1), "scheduled");
    assert.equal(leagueStatus(league(), T0), "active");
    assert.equal(leagueStatus(league(), T0 + 7 * DAY), "closing");
    assert.equal(leagueStatus(league({ finalizedAt: T0 + 8 * DAY }), T0 + 8 * DAY), "finished");
  });
  test("upis je moguć dok je zakazana ili traje (D8, AC-45)", () => {
    assert.equal(canEnroll(league(), T0 - 1), true);
    assert.equal(canEnroll(league(), T0 + 7 * DAY - 1), true);
    assert.equal(canEnroll(league(), T0 + 7 * DAY), false);
  });
  test("finalizacija tek poslije roka + grace", () => {
    assert.equal(dueForFinalize(league(), T0 + 7 * DAY + LEAGUE_GRACE_MS - 1), false);
    assert.equal(dueForFinalize(league(), T0 + 7 * DAY + LEAGUE_GRACE_MS), true);
    assert.equal(dueForFinalize(league({ finalizedAt: 1 }), T0 + 9 * DAY), false);
  });
});

describe("reserveAttempt (AC-08, AC-12, AC-13, AC-45)", () => {
  test("prva partija troši priliku", () => {
    const e = entry();
    assert.equal(reserveAttempt(league(), e, "k1", T0 + 10), true);
    assert.equal(usedAttempts(e), 1);
    assert.equal(e.attempts[0]!.state, "open");
  });
  test("isti ključ dvaput ne troši dvije prilike", () => {
    const e = entry();
    reserveAttempt(league(), e, "k1", T0 + 10);
    assert.equal(reserveAttempt(league(), e, "k1", T0 + 10), false);
    assert.equal(usedAttempts(e), 1);
  });
  test("partija započeta prije upisa se ne broji", () => {
    const e = entry({ enrolledAt: T0 + 100 });
    assert.equal(reserveAttempt(league(), e, "k1", T0 + 50), false);
  });
  test("partija van roka lige se ne broji", () => {
    assert.equal(reserveAttempt(league(), entry(), "k1", T0 - 1), false);
    assert.equal(reserveAttempt(league(), entry(), "k1", T0 + 7 * DAY), false);
  });
  test("najviše 20; dvadeset prva se ne broji (AC-08)", () => {
    const e = entry();
    for (let i = 0; i < 20; i++) assert.equal(reserveAttempt(league(), e, `k${i}`, T0 + i), true);
    assert.equal(reserveAttempt(league(), e, "k20", T0 + 99), false);
    assert.equal(usedAttempts(e), 20);
  });
  test("poništena se ne broji u iskorištene — vraća se prilika (D4)", () => {
    const e = entry();
    for (let i = 0; i < 20; i++) reserveAttempt(league(), e, `k${i}`, T0 + i);
    settleAttempt(e, "k3", "void", DEFAULT_LEAGUE_RULES, T0 + 100);
    assert.equal(usedAttempts(e), 19);
    assert.equal(reserveAttempt(league(), e, "k20", T0 + 200), true);
  });
  test("zatvorena liga ne prima partije", () =>
    assert.equal(reserveAttempt(league({ finalizedAt: T0 + 8 * DAY }), entry(), "k", T0 + 10), false));
  test("upis za drugu ligu se ne miješa", () =>
    assert.equal(reserveAttempt(league(), entry({ leagueId: "L0" }), "k", T0 + 10), false));
});

describe("settleAttempt (AC-07, AC-09)", () => {
  test("pobjeda 3, završena bez pobjede 1, napuštena 0", () => {
    const e = entry();
    reserveAttempt(league(), e, "a", T0 + 1);
    reserveAttempt(league(), e, "b", T0 + 2);
    reserveAttempt(league(), e, "c", T0 + 3);
    settleAttempt(e, "a", "win", DEFAULT_LEAGUE_RULES, T0 + 9);
    settleAttempt(e, "b", "loss", DEFAULT_LEAGUE_RULES, T0 + 9);
    settleAttempt(e, "c", "abandon", DEFAULT_LEAGUE_RULES, T0 + 9);
    assert.equal(entryPoints(e), 4);
    assert.equal(usedAttempts(e), 3);
  });
  test("ponovljen kraj ne mijenja obračun", () => {
    const e = entry();
    reserveAttempt(league(), e, "a", T0 + 1);
    settleAttempt(e, "a", "win", DEFAULT_LEAGUE_RULES, T0 + 9);
    assert.equal(settleAttempt(e, "a", "abandon", DEFAULT_LEAGUE_RULES, T0 + 10), null);
    assert.equal(entryPoints(e), 3);
  });
  test("20 pobjeda = tačno 60 (AC-09)", () => {
    const e = entry();
    for (let i = 0; i < 25; i++) {
      if (reserveAttempt(league(), e, `k${i}`, T0 + i)) settleAttempt(e, `k${i}`, "win", DEFAULT_LEAGUE_RULES, T0 + i + 1);
    }
    assert.equal(entryPoints(e), 60);
  });
  test("primjer iz PRD-a: 8 pobjeda, 10 poraza, 2 napuštene = 34", () => {
    const e = entry();
    const outcomes = [...Array(8).fill("win"), ...Array(10).fill("loss"), "abandon", "abandon"] as const;
    outcomes.forEach((o, i) => {
      reserveAttempt(league(), e, `k${i}`, T0 + i);
      settleAttempt(e, `k${i}`, o, DEFAULT_LEAGUE_RULES, T0 + 100);
    });
    assert.equal(entryPoints(e), 34);
    assert.equal(usedAttempts(e), 20);
  });
  test("ostao za prekinutim stolom → poništeno (D4)", () => {
    assert.equal(leagueOutcome(undefined), "void");
    assert.equal(leagueOutcome("abandon"), "abandon");
    // Zaglavljen sto (sam sa botovima, 10 min bez „Sljedeća ruka") = napuštanje.
    assert.equal(leagueOutcome(undefined, true), "abandon");
    assert.equal(leagueOutcome("win", true), "win");
  });
  test("otvorena partija pri zatvaranju lige = napuštena (D5)", () => {
    const e = entry();
    reserveAttempt(league(), e, "a", T0 + 1);
    assert.equal(closeOpenAttempts(e, DEFAULT_LEAGUE_RULES, T0 + 8 * DAY), 1);
    assert.equal(e.attempts[0]!.state, "abandon");
    assert.equal(usedAttempts(e), 1);
  });
});

describe("standings (AC-14, AC-15, AC-29)", () => {
  const withPoints = (uid: string, nickname: string, results: ("win" | "loss" | "abandon")[]): LeagueEntry => {
    const e = entry({ uid, nickname });
    results.forEach((r, i) => {
      reserveAttempt(league(), e, `${uid}-${i}`, T0 + i);
      settleAttempt(e, `${uid}-${i}`, r, DEFAULT_LEAGUE_RULES, T0 + 50);
    });
    return e;
  };

  test("jednaki bodovi dijele mjesto: 1, 2, 2, 4", () => {
    const rows = standings([
      withPoints("a", "Ana", ["win", "win"]), // 6
      withPoints("b", "Boro", ["win", "loss"]), // 4
      withPoints("c", "Ceca", ["loss", "win"]), // 4
      withPoints("d", "Dule", ["loss"]), // 1
    ]);
    assert.deepEqual(rows.map((r) => [r.nickname, r.rank, r.points]), [
      ["Ana", 1, 6],
      ["Boro", 2, 4],
      ["Ceca", 2, 4],
      ["Dule", 4, 1],
    ]);
  });
  test("dijeljeno prvo mjesto = oba pobjednika", () => {
    const rows = standings([withPoints("a", "Žika", ["win"]), withPoints("b", "Ana", ["win"])]);
    assert.deepEqual(winnersOf(rows).map((w) => w.nickname).sort(), ["Ana", "Žika"]);
  });
  test("bez obračunate partije nema reda u tabeli; napuštena (0) ima", () => {
    const fresh = entry({ uid: "x", nickname: "Novi" });
    const open = entry({ uid: "y", nickname: "Igra" });
    reserveAttempt(league(), open, "y1", T0 + 1);
    const zero = withPoints("z", "Nula", ["abandon"]);
    const rows = standings([fresh, open, zero]);
    assert.deepEqual(rows.map((r) => r.nickname), ["Nula"]);
    assert.equal(rows[0]!.points, 0);
  });
  test("„Partije” broji i partiju u toku", () => {
    const e = withPoints("a", "Ana", ["win"]);
    reserveAttempt(league(), e, "a-open", T0 + 20);
    assert.equal(standings([e])[0]!.used, 2);
  });
});
