import type { Card, RaubAction, RaubGameState, RaubPlayerView, Rank, Suit } from "@zandar/shared-types";
import { beats, isSeven, raubRankValue, trickWinnerIndex, weakestCard } from "./cards";

/**
 * Raub bot V1 — pravila, bez učenja (spec: „Botovi").
 *
 * Ulaz je `RaubPlayerView`: isti pogled koji dobija klijent. Bot nema pristup
 * tuđim kartama, špilu ni odbačenim kartama — to drži tip. Igra samo poteze
 * iz `legalCardIds` / `maxExchange` (HARD RULE 2). Svi pragovi su config
 * (HARD RULE 7).
 */
export interface RaubBotConfig {
  /** Štih na sedmicu: najmanje aduta računajući i tu sedmicu (ili as/kralj sa strane). */
  stihMinTrumps: number;
  /** Vjerovatnoća štiha i sa slabom rukom (mora samo 1). */
  stihLooseP: number;
  /** Licitacija (Raub i Moja): najmanje aduta (uz talon kartu ako je dobija zamjenom sedmice). */
  bidMinTrumps: number;
  /** Ili jedan jak adut (A, K) i ovoliko aseva sa strane. */
  bidStrongTrumpSideAces: number;
  /**
   * Djelilac na prvoj karti ovog ranga UVIJEK kaže „Raub”, bez procjene ruke
   * (odluka 17: as je jaka karta, propušten raub na asu izgleda glupo).
   */
  alwaysRaubRanks: Rank[];
  /**
   * Djelilac naslijepo (odluka 26): ne vidi karte, pa raubuje sa ovom
   * vjerovatnoćom po rangu ponuđene karte (rang koji fali = 0).
   */
  blindRaubP: Partial<Record<Rank, number>>;
  /** Djelilac naslijepo na sedmici: vjerovatnoća „Štih" (mora samo 1). */
  blindStihP: number;
  /** Na zadnjoj okrenutoj karti bot je hrabriji: prag aduta manje za ovoliko (refa je skupa za sve). */
  lastFlipLeniency: number;
  /** Nasumični pomak praga aduta (± cijeli broj sa ovom vjerovatnoćom). */
  noiseP: number;
  /** „Idem": ide kad ima bar ovoliko aduta, ili asa sa strane. */
  goMinTrumps: number;
  /** Vjerovatnoća da ide i sa slabom rukom (ljudsko „da vidim šta dođe u zamjeni"). */
  goLooseP: number;
  /** Vjerovatnoća namjerno slabijeg (ali dozvoljenog) poteza u štihu. */
  blunderP: number;
  /** Najniži rang koji se zadržava pri zamjeni (0 = 7 … 7 = A); ispod se mijenja. */
  keepSideRank: number;
  thinkMinMs: number;
  thinkMaxMs: number;
  /** Posljednja karta u štihovima: nema izbora, nasumično 1–2 s. */
  lastCardThinkMinMs: number;
  lastCardThinkMaxMs: number;
  /**
   * Odluka djelioca na prvoj karti kad smije „Raub” (i kad raubuje i kad kaže
   * „Dalje”): širi raspon, da brzina ne oda kartu ni odluku (odluka 17).
   */
  raubThinkMinMs: number;
  raubThinkMaxMs: number;
  /**
   * Ruka u kojoj nijedan čovjek ne igra (svi rekli „Ne idem"): brži tempo, da
   * čovjek ne gleda prazan hod (odluka 18). Svaki potez i dalje nasumično.
   */
  idleThinkMinMs: number;
  idleThinkMaxMs: number;
}

export const DEFAULT_RAUB_BOT_CONFIG: RaubBotConfig = {
  stihMinTrumps: 2,
  stihLooseP: 0.25,
  bidMinTrumps: 2,
  bidStrongTrumpSideAces: 1,
  alwaysRaubRanks: ["A"],
  // Odluka 26: bez karata u ruci odluka zavisi samo od ponuđene karte.
  blindRaubP: { A: 1, K: 0.8, Q: 0.5, J: 0.35 },
  blindStihP: 0.7,
  lastFlipLeniency: 0,
  noiseP: 0.15,
  goMinTrumps: 2,
  goLooseP: 0.1,
  blunderP: 0.05,
  keepSideRank: 7,
  // Odluka 39 (29.11.2026): sva vremena × 0,8 — botovi 20 % brži.
  // Odluka 11: 2–5,6 s, nasumično (bilo 2,5–7 s; 1–3 s je djelovalo mašinski).
  thinkMinMs: 2000,
  thinkMaxMs: 5600,
  lastCardThinkMinMs: 1000,
  lastCardThinkMaxMs: 2000,
  // Odluka 17: od 0,8 s poslije okretanja prve karte do 6,4 s, nasumično (bilo 1–8 s).
  raubThinkMinMs: 800,
  raubThinkMaxMs: 6400,
  // Odluka 18: kad nijedan čovjek ne igra ruku, 0,64–1,6 s (bilo 0,8–2 s).
  idleThinkMinMs: 640,
  idleThinkMaxMs: 1600,
};

const isHigh = (c: Card) => c.rank === "A" || c.rank === "K";

/**
 * Kako karta s talona ulazi u ruku za procjenu: `add` (Raub, odluka 14 — ide u
 * ruku), `swap` (Moja sa sedmicom — zamjenjuje sedmicu), `none` (ostaje na stolu).
 */
type TalonUse = "add" | "swap" | "none";

/** Procjena ruke za boju `suit`: broj aduta i da li uz jak adut ima as sa strane. */
function strengthFor(hand: readonly Card[], suit: Suit, talon: Card | null, use: TalonUse) {
  let trumps = hand.filter((c) => c.suit === suit);
  if (talon && talon.suit === suit) {
    if (use === "add") trumps = [...trumps, talon];
    else if (use === "swap" && trumps.some(isSeven)) {
      trumps = [...trumps.filter((c) => !isSeven(c)), talon];
    }
  }
  const sideAces = hand.filter((c) => c.suit !== suit && c.rank === "A").length;
  return { trumps: trumps.length, strongTrump: trumps.some(isHigh), sideAces };
}

function jitter(rng: () => number, p: number): number {
  const r = rng();
  if (r < p / 2) return -1;
  if (r < p) return 1;
  return 0;
}

export function selectRaubBotAction(
  view: RaubPlayerView,
  config: RaubBotConfig = DEFAULT_RAUB_BOT_CONFIG,
  rng: () => number = Math.random,
): RaubAction {
  if (view.phase !== "playing" || view.currentPlayerId !== view.myPlayerId) {
    throw new Error("BOT_NOT_ON_TURN");
  }
  const trump = view.trumpSuit;
  const hand = view.myCards;

  switch (view.step) {
    case "seven_choice": {
      // Sedmica na talonu: sa njom u ruci, mora samo 1 štih.
      const seven = view.talon.at(-1)!;
      // Odluka 26: djelilac naslijepo ne zna ruku.
      if (view.myCardsHidden) return { type: "stih", take: rng() < config.blindStihP };
      const trumps = hand.filter((c) => c.suit === seven.suit).length + 1;
      const sideHigh = hand.some((c) => c.suit !== seven.suit && isHigh(c));
      const take = trumps >= config.stihMinTrumps || sideHigh || rng() < config.stihLooseP;
      return { type: "stih", take };
    }
    case "bidding": {
      // Server kaže šta je dozvoljeno (Raub samo djelilac na A/K/Q/J, Moja svako).
      const options = view.bidOptions ?? { raub: false, moja: false };
      if (!options.raub && !options.moja) return { type: "bid", bid: "pass" };
      const offered = view.talon.at(-1)!;
      if (options.raub && config.alwaysRaubRanks.includes(offered.rank)) return { type: "bid", bid: "raub" };
      if (view.myCardsHidden) {
        // Odluka 26: naslijepo — samo po rangu ponuđene karte.
        const p = options.raub ? (config.blindRaubP[offered.rank] ?? 0) : 0;
        return { type: "bid", bid: rng() < p ? "raub" : "pass" };
      }
      const hasSeven = hand.some((c) => isSeven(c) && c.suit === offered.suit);
      const lastFlip = view.talonFlips >= view.rules.maxTalonFlips;
      const need = config.bidMinTrumps - (lastFlip ? config.lastFlipLeniency : 0) + jitter(rng, config.noiseP);
      const enough = (s: ReturnType<typeof strengthFor>) =>
        s.trumps >= Math.max(1, need) || (s.strongTrump && s.sideAces >= config.bidStrongTrumpSideAces);
      // Isti ugovor (mora 2): bira se ono što ruci daje više.
      const raub = options.raub ? strengthFor(hand, offered.suit, offered, "add") : null;
      const moja = options.moja ? strengthFor(hand, offered.suit, offered, hasSeven ? "swap" : "none") : null;
      if (raub && enough(raub) && (!moja || raub.trumps >= moja.trumps)) return { type: "bid", bid: "raub" };
      if (moja && enough(moja)) return { type: "bid", bid: "moja" };
      if (raub && enough(raub)) return { type: "bid", bid: "raub" };
      return { type: "bid", bid: "pass" };
    }
    case "swap_seven":
      // Talon karta je uvijek jača od sedmice iste boje.
      return { type: "swap_seven", swap: view.swapOffer !== null };
    case "going": {
      if (view.mustGo) return { type: "go", go: true };
      const trumps = hand.filter((c) => c.suit === trump).length;
      const aces = hand.filter((c) => c.suit !== trump && c.rank === "A").length;
      const go = trumps >= config.goMinTrumps || aces > 0 || rng() < config.goLooseP;
      return { type: "go", go };
    }
    case "discard_extra": {
      const blocked = new Set<string>();
      if (view.lockedCardId) blocked.add(view.lockedCardId);
      if (view.openCard?.playerId === view.myPlayerId) blocked.add(view.openCard.card.id);
      return { type: "discard", cardId: weakestCard(hand.filter((c) => !blocked.has(c.id)), trump).id };
    }
    case "exchange":
      return { type: "exchange", cardIds: chooseExchange(view, config) };
    case "tricks":
      return { type: "play", cardId: choosePlay(view, config, rng).id };
    default:
      throw new Error("BOT_NO_ACTION");
  }
}

/** Zadržava adute i aseve; mijenja ostalo. Nosilac nikad ne mijenja sve 4. */
function chooseExchange(view: RaubPlayerView, config: RaubBotConfig): string[] {
  const trump = view.trumpSuit;
  const candidates = view.myCards
    .filter((c) => c.id !== view.lockedCardId)
    .filter((c) => c.suit !== trump && raubRankValue(c) < config.keepSideRank)
    .sort((a, b) => raubRankValue(a) - raubRankValue(b));
  let limit = view.maxExchange;
  if (view.declarerId === view.myPlayerId) limit = Math.min(limit, 3);
  return candidates.slice(0, limit).map((c) => c.id);
}

function choosePlay(view: RaubPlayerView, config: RaubBotConfig, rng: () => number): Card {
  const legalIds = new Set(view.legalCardIds ?? []);
  const legal = view.myCards.filter((c) => legalIds.has(c.id));
  if (legal.length === 0) throw new Error("BOT_NO_LEGAL_MOVES");
  if (legal.length === 1) return legal[0]!;
  const trump = view.trumpSuit;
  const byRank = (a: Card, b: Card) => raubRankValue(a) - raubRankValue(b);
  const weakest = weakestCard(legal, trump);
  if (rng() < config.blunderP) return legal[Math.floor(rng() * legal.length)]!;

  const trick = view.tricks.at(-1);
  const plays = trick && trick.winnerId === null ? trick.plays : [];

  if (plays.length === 0) {
    // Otvaranje: nosilac kome trebaju štihovi ide jakim adutom; inače as sa strane.
    const me = view.seats.find((s) => s.playerId === view.myPlayerId)!;
    const needs = view.declarerId === view.myPlayerId && me.tricks < view.requiredTricks;
    const trumps = legal.filter((c) => c.suit === trump).sort(byRank);
    if (needs && trumps.length > 0 && isHigh(trumps.at(-1)!)) return trumps.at(-1)!;
    const sideAce = legal.find((c) => c.suit !== trump && c.rank === "A");
    if (sideAce) return sideAce;
    if (needs && trumps.length > 0) return trumps.at(-1)!;
    return [...legal].sort(byRank).at(-1)!;
  }

  const led = plays[0]!.card.suit;
  const cards = plays.map((p) => p.card);
  const best = cards[trickWinnerIndex(cards, trump)]!;
  const winners = legal.filter((c) => beats(c, best, led, trump)).sort((a, b) => {
    // Najjeftiniji pobjednik: prvo ne-adut, pa najniži rang.
    const ta = Number(a.suit === trump);
    const tb = Number(b.suit === trump);
    return ta - tb || byRank(a, b);
  });
  if (winners.length === 0) return weakest;
  const last = plays.length === view.seats.length - 1;
  // Zadnji u štihu uzima najjeftinijim; inače najjačim da ga ne nadjačaju poslije.
  if (last) return winners[0]!;
  // Nije zadnji: u boji igra najjaču da ga ne nadjačaju poslije; adut ne troši —
  // najjeftiniji adut koji nosi štih.
  if (winners[0]!.suit === trump) return winners[0]!;
  return winners.filter((c) => c.suit === winners[0]!.suit).sort(byRank).at(-1)!;
}

/**
 * Vrijeme odluke: 2–5,6 s; posebna licitacija 0,8–6,4 s, bez čovjeka
 * 0,64–1,6 s (odluka 39). Posljednja karta u štihovima uvijek 1–2 s.
 */
export function raubBotThinkMs(
  config: RaubBotConfig = DEFAULT_RAUB_BOT_CONFIG,
  rng: () => number = Math.random,
  view?: RaubPlayerView,
  idle = false,
): number {
  // Broj karata u ruci, ne broj legalnih poteza. Važi i kad su ljudi preskočili ruku.
  if (view?.phase === "playing" && view.step === "tricks" && view.myCards.length === 1) {
    return Math.round(config.lastCardThinkMinMs + (config.lastCardThinkMaxMs - config.lastCardThinkMinMs) * rng());
  }
  // Odluka 17 (i 26: Štih naslijepo isto tako) — širi raspon, da brzina ne oda odluku.
  const raubChoice =
    (view?.step === "bidding" && view.bidOptions?.raub === true) ||
    (view?.step === "seven_choice" && view.myCardsHidden === true);
  const min = idle ? config.idleThinkMinMs : raubChoice ? config.raubThinkMinMs : config.thinkMinMs;
  const max = idle ? config.idleThinkMaxMs : raubChoice ? config.raubThinkMaxMs : config.thinkMaxMs;
  return Math.round(min + (max - min) * rng());
}

/**
 * Da li u tekućoj ruci više ne igra nijedan čovjek: za stolom je bar jedan
 * čovjek i svaki je rekao „Ne idem" (odluka 18). Prije odgovora `going` je
 * `null`, pa licitacija nikad nije „bez čovjeka". Nosilac uvijek ide.
 */
export function raubNoHumanInHand(state: RaubGameState, humanIds: readonly string[]): boolean {
  if (state.phase !== "playing" || humanIds.length === 0) return false;
  return humanIds.every((id) => state.seats.find((seat) => seat.playerId === id)?.going === false);
}
