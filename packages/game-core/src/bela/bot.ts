import type { BelaAction, BelaPlayerView, Card, Suit } from "@zandar/shared-types";
import { belaBeats, belaCardPoints, belaCheapestCard, belaStrength, belaTrickWinnerIndex, createBelaDeck } from "./cards";
import { BELA_SUITS } from "./match";
import { belaStrongestSuit } from "./view";

/**
 * Bela bot V1 — pravila, bez učenja (spec: „Botovi").
 *
 * Ulaz je `BelaPlayerView`: isti pogled koji dobija klijent — bez partnerovih
 * i protivničkih karata, talona i špila (HARD RULE 3). Igra samo karte iz
 * `legalCardIds` i boje iz `callOptions` (HARD RULE 2). Svi pragovi su config
 * (HARD RULE 7). Igra za tim samo iz javnih informacija (odigrane karte, ko
 * nosi štih).
 */
export interface BelaBotConfig {
  /** Zove adut kad procjena boje dostigne ovaj prag (bodovi aduta + bonusi). */
  callThreshold: number;
  /** Bonus po karti boje koja bi bila adut (dužina aduta). */
  perTrumpBonus: number;
  /** Bonus po asu van te boje. */
  sideAceBonus: number;
  /** Kratak adut: manje od ovoliko karata, a bez U i IX zajedno… */
  minTrumpsToCall: number;
  /** …umanjuje procjenu te boje za ovoliko. */
  shortTrumpPenalty: number;
  /** Vjerovatnoća pomaka praga za ±`noiseAmount`. */
  noiseP: number;
  noiseAmount: number;
  /** Tim koji je zvao vuče adute najjačim adutom dok je on „gospodar". */
  callerPullsTrumps: boolean;
  /** I odbrana vuče „gospodara" aduta kad ima više aduta nego što ih je napolju. */
  defendersPullTrumps: boolean;
  /** Otvara najjaču kartu boje (as, X) i dok ima aduta, ako je protivnik ne može sigurno sjeći. */
  leadSideBoss: boolean;
  /** Najmanje neviđenih karata te boje za takvo otvaranje (manje = vjerovatnije sječenje). */
  leadSideBossMinUnseen: number;
  /** Najmanje bodova karte za takvo otvaranje. */
  leadSideBossMinPoints: number;
  /** Uzima najjačom kartom boje kad partner nosi slabom kartom, a protivnik je još na redu. */
  takeFromWeakPartner: boolean;
  /** Kad partner sigurno nosi štih, baca mu bodove („maže"). */
  smearToPartner: boolean;
  /** Vjerovatnoća namjerno slabijeg (ali dozvoljenog) poteza. */
  blunderP: number;
  thinkMinMs: number;
  thinkMaxMs: number;
}

export const DEFAULT_BELA_BOT_CONFIG: BelaBotConfig = {
  callThreshold: 36,
  perTrumpBonus: 5,
  sideAceBonus: 8,
  minTrumpsToCall: 3,
  shortTrumpPenalty: 24,
  noiseP: 0.2,
  noiseAmount: 8,
  callerPullsTrumps: true,
  defendersPullTrumps: true,
  leadSideBoss: true,
  leadSideBossMinUnseen: 3,
  leadSideBossMinPoints: 10,
  takeFromWeakPartner: true,
  smearToPartner: true,
  blunderP: 0.04,
  // Isto kao Raub (odluke 11 i 39 u Raub specu): 2–5,6 s, nasumično
  // (29.11.2026 × 0,8, bilo 2,5–7 s).
  thinkMinMs: 2000,
  thinkMaxMs: 5600,
};

/**
 * Config po ulozi za stolom (odluka 21): bot u timu sa čovjekom ne griješi
 * namjerno, jer se partnerova greška čita kao kvar; protivnik i dalje griješi.
 */
export const BELA_BOT_CONFIGS: { opponent: BelaBotConfig; partner: BelaBotConfig } = {
  opponent: DEFAULT_BELA_BOT_CONFIG,
  partner: { ...DEFAULT_BELA_BOT_CONFIG, blunderP: 0 },
};

/** Config bota u timu `team`; `humanTeams` su timovi u kojima sjedi bar jedan čovjek. */
export function belaBotConfigFor(team: number, humanTeams: ReadonlySet<number>, configs: typeof BELA_BOT_CONFIGS = BELA_BOT_CONFIGS): BelaBotConfig {
  return humanTeams.has(team) ? configs.partner : configs.opponent;
}

/** Procjena boje kao aduta iz vidljivih karata. */
export function belaSuitStrength(cards: readonly Card[], suit: Suit, config: BelaBotConfig = DEFAULT_BELA_BOT_CONFIG): number {
  let v = 0;
  let trumps = 0;
  let top = 0;
  for (const c of cards) {
    if (c.suit === suit) {
      v += belaCardPoints(c, suit) + config.perTrumpBonus;
      trumps += 1;
      if (c.rank === "J" || c.rank === "9") top += 1;
    } else if (c.rank === "A") v += config.sideAceBonus;
  }
  return trumps < config.minTrumpsToCall && top < 2 ? v - config.shortTrumpPenalty : v;
}

function chooseCall(view: BelaPlayerView, config: BelaBotConfig, rng: () => number): Suit | null {
  const opts = view.callOptions!;
  const suits = opts.suits.length > 0 ? opts.suits : [...BELA_SUITS];
  if (!opts.canPass) return belaStrongestSuit(view.myCards, suits);
  let best: Suit | null = null;
  let bestV = -Infinity;
  for (const s of suits) {
    const v = belaSuitStrength(view.myCards, s, config);
    if (v > bestV) {
      bestV = v;
      best = s;
    }
  }
  let threshold = config.callThreshold;
  if (rng() < config.noiseP) threshold += rng() < 0.5 ? -config.noiseAmount : config.noiseAmount;
  return best && bestV >= threshold ? best : null;
}

/** Sve odigrane karte u ovoj ruci (javno). */
function playedCards(view: BelaPlayerView): Card[] {
  return view.tricks.flatMap((t) => t.plays.map((p) => p.card));
}

/** Karte koje bot ne vidi (nisu kod njega i nisu odigrane) — mogu biti kod bilo koga. */
function unseenCards(view: BelaPlayerView): Card[] {
  const known = new Set([...view.myCards, ...playedCards(view)].map((c) => c.id));
  return createBelaDeck().filter((c) => !known.has(c.id));
}

/** Može li `card` biti nadjačana nekom neviđenom kartom (iste boje ili adutom). */
function isBoss(card: Card, view: BelaPlayerView, led: Suit): boolean {
  const trump = view.trumpSuit;
  return !unseenCards(view).some((u) => belaBeats(u, card, led, trump));
}

/** Je li karta najjača preostala u svojoj boji (bez obzira na sječenje adutom). */
function isSuitBoss(card: Card, view: BelaPlayerView): boolean {
  return !unseenCards(view).some((u) => u.suit === card.suit && belaStrength(u, view.trumpSuit) > belaStrength(card, view.trumpSuit));
}

/**
 * Igrač sigurno nema boju — samo iz odigranih karata: nije odgovorio na nju, ili
 * (za adut) nije ni odgovorio ni sjekao. Drugo važi samo dok je sječenje
 * obavezno i kad partner nosi (P-10, odluka 14).
 */
function isKnownVoid(view: BelaPlayerView, playerId: string, suit: Suit): boolean {
  return view.tricks.some((t) => {
    const led = t.plays[0]?.card.suit;
    const own = t.plays.find((p) => p.playerId === playerId)?.card.suit;
    if (!led || !own) return false;
    if (led === suit) return own !== suit;
    return suit === view.trumpSuit && view.rules.mustOvertakePartner && own !== led && own !== suit;
  });
}

function mayHoldTrump(view: BelaPlayerView, playerId: string): boolean {
  const trump = view.trumpSuit;
  return trump !== null && unseenCards(view).some((c) => c.suit === trump) && !isKnownVoid(view, playerId, trump);
}

/** Igrač zna se da nema boju, a može imati adut. */
function wouldRuff(view: BelaPlayerView, playerId: string, suit: Suit): boolean {
  if (!mayHoldTrump(view, playerId)) return false;
  return isKnownVoid(view, playerId, suit) || !unseenCards(view).some((c) => c.suit === suit);
}

function opponentsOf(view: BelaPlayerView): string[] {
  return view.seats.filter((s) => s.team !== view.myTeam).map((s) => s.playerId);
}

function teamOf(view: BelaPlayerView, playerId: string): number {
  return view.seats.find((s) => s.playerId === playerId)!.team;
}

function choosePlay(view: BelaPlayerView, config: BelaBotConfig, rng: () => number): Card {
  const trump = view.trumpSuit;
  const legal = view.myCards.filter((c) => view.legalCardIds!.includes(c.id));
  if (legal.length === 1) return legal[0]!;
  if (rng() < config.blunderP) return legal[Math.floor(rng() * legal.length)]!;

  const trick = view.tricks.at(-1)!;
  const byStrength = (a: Card, b: Card) => belaStrength(a, trump) - belaStrength(b, trump);

  if (trick.plays.length === 0) {
    // Otvaranje.
    const myTrumps = legal.filter((c) => c.suit === trump).sort(byStrength);
    const unseen = unseenCards(view);
    const opponents = opponentsOf(view);
    const trumpsOut = opponents.some((o) => mayHoldTrump(view, o));
    const weCalled = view.callerId !== null && teamOf(view, view.callerId) === view.myTeam;
    const topTrump = myTrumps.at(-1);
    const pulls = weCalled
      ? config.callerPullsTrumps
      : config.defendersPullTrumps && myTrumps.length > unseen.filter((c) => c.suit === trump).length;
    if (pulls && trumpsOut && topTrump && isBoss(topTrump, view, trump!)) return topTrump;
    const left = (c: Card) => unseen.filter((u) => u.suit === c.suit).length;
    const points = (c: Card) => belaCardPoints(c, trump);
    const sideBoss = legal
      .filter((c) => c.suit !== trump && isSuitBoss(c, view))
      .filter(
        (c) =>
          // Protivnici nemaju aduta: svaka najjača karta boje je siguran štih.
          !trumpsOut ||
          (config.leadSideBoss &&
            points(c) >= config.leadSideBossMinPoints &&
            left(c) >= config.leadSideBossMinUnseen &&
            !opponents.some((o) => wouldRuff(view, o, c.suit))),
      )
      .sort((a, b) => (trumpsOut ? left(b) - left(a) : 0) || points(b) - points(a));
    if (sideBoss.length > 0) return sideBoss[0]!;
    const side = legal.filter((c) => c.suit !== trump);
    return belaCheapestCard(side.length > 0 ? side : legal, trump);
  }

  const led = trick.plays[0]!.card.suit;
  const cards = trick.plays.map((p) => p.card);
  const bestIdx = belaTrickWinnerIndex(cards, trump);
  const best = cards[bestIdx]!;
  const partnerWinning = teamOf(view, trick.plays[bestIdx]!.playerId) === view.myTeam;
  const last = trick.plays.length === view.seats.length - 1;

  if (partnerWinning) {
    if (config.smearToPartner && (last || isBoss(best, view, led))) {
      // Maže: najviše bodova, ali ne adut (čuva adute).
      const side = legal.filter((c) => c.suit !== trump);
      if (side.length > 0) {
        return [...side].sort((a, b) => belaCardPoints(b, trump) - belaCardPoints(a, trump) || byStrength(a, b))[0]!;
      }
    }
    if (config.takeFromWeakPartner && !last && led !== trump && best.suit === led) {
      const take = legal.find((c) => c.suit === led && isSuitBoss(c, view) && belaBeats(c, best, led, trump));
      const played = new Set(trick.plays.map((p) => p.playerId));
      const toPlay = opponentsOf(view).filter((o) => !played.has(o));
      if (take && !toPlay.some((o) => wouldRuff(view, o, led))) return take;
    }
    return belaCheapestCard(legal, trump);
  }

  const winners = legal.filter((c) => belaBeats(c, best, led, trump)).sort(byStrength);
  if (winners.length > 0) {
    if (last) return winners[0]!;
    // Nije zadnji: najslabija karta koja ostaje gospodar, inače najslabija pobjednička.
    return winners.find((c) => isBoss(c, view, led)) ?? winners[0]!;
  }
  return belaCheapestCard(legal, trump);
}

/** Akcija bota za igrača na potezu (iz njegovog pogleda). */
export function selectBelaBotAction(
  view: BelaPlayerView,
  config: BelaBotConfig = DEFAULT_BELA_BOT_CONFIG,
  rng: () => number = Math.random,
): BelaAction {
  if (view.phase !== "playing" || view.currentPlayerId !== view.myPlayerId) throw new Error("NOT_YOUR_TURN");
  if (view.step === "calling" && view.callOptions) return { type: "call", suit: chooseCall(view, config, rng) };
  if (view.step === "tricks" && view.legalCardIds) {
    return { type: "play", cardId: choosePlay(view, config, rng).id, declare: true };
  }
  throw new Error("INVALID_ACTION");
}

/** Vrijeme odluke bota (ms), nasumično u rasponu iz configa. */
export function belaBotThinkMs(config: BelaBotConfig = DEFAULT_BELA_BOT_CONFIG, rng: () => number = Math.random): number {
  return Math.round(config.thinkMinMs + (config.thinkMaxMs - config.thinkMinMs) * rng());
}
