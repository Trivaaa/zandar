import type { RemiCard, RemiMeld } from "@zandar/shared-types";

/**
 * Raspored Remi stola — ČISTA funkcija: stanje + veličina pozornice → položaj
 * svake karte. Nema mjerenja DOM-a, pa karta putuje između ruke, trake, stola i
 * gomile samo promjenom cilja (CSS `transition`), i promjena usred leta nastavlja
 * odande gdje je karta.
 *
 * Svi brojevi su u `REMI_TOKENS` (za visinu 360) — klizači u `/dev/remi?tune=1`.
 */
export interface RemiTokens {
  pad: number;
  /** Karta u ruci; sve druge veličine su njen `scale`. */
  handW: number;
  handGap: number;
  lift: number;
  /** Kolona dugmadi desno od ruke. */
  buttonsW: number;
  stripH: number;
  /** Gornji red: meni, oznaka ruke, svi protivnici, reakcije, prijava. */
  topH: number;
  pillW: number;
  deckW: number;
  meldMaxW: number;
  meldMinW: number;
  /** Korak između karata kombinacije, udio širine. */
  meldStep: number;
  /** Koliko se kombinacija smije zbiti prije nego što se karta smanji. */
  meldStepMin: number;
  meldGap: number;
  rowGap: number;
  ownerW: number;
}

export const REMI_TOKENS: Readonly<RemiTokens> = {
  pad: 8,
  handW: 64,
  handGap: 3,
  lift: 8,
  buttonsW: 118,
  stripH: 40,
  topH: 52,
  pillW: 88,
  deckW: 52,
  meldMaxW: 56,
  meldMinW: 20,
  meldStep: 0.52,
  meldStepMin: 0.4,
  meldGap: 10,
  rowGap: 4,
  ownerW: 60,
};

/** Odnos visine i širine lica (`/cards/*.webp`). */
export const REMI_CARD_RATIO = 1.417;

export interface RemiStage {
  w: number;
  h: number;
  safeL: number;
  safeR: number;
  safeB: number;
  /** Uvlaka ruke i pozadine stola: manja od `safe*` gdje je izrez samo rupa kamere. */
  handL?: number;
  handR?: number;
}

export interface Pose {
  x: number;
  y: number;
  scale: number;
  z: number;
  opacity: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SeatPos = "top" | "left" | "right" | "bottom";

export interface RemiLayoutInput {
  hand: readonly RemiCard[];
  selected: ReadonlySet<string>;
  /** Moje nove kombinacije ovog poteza (na stolu, iza mojih ranijih). */
  staged: readonly RemiMeld[];
  melds: readonly RemiMeld[];
  pile: readonly RemiCard[];
  /** Redoslijed vlasnika na stolu (ja prvi, pa svi protivnici). */
  owners: readonly string[];
}

export interface RemiLayout {
  /** Širina karte u ruci (osnova za `scale`). */
  baseW: number;
  baseH: number;
  poses: Map<string, Pose>;
  melds: Map<string, Box>;
  staged: Map<string, Box>;
  owners: { id: string; x: number; y: number }[];
  deck: Box;
  pile: Box;
  hand: Box;
  strip: Box;
  zone: Box;
  buttons: Box;
  seats: Record<SeatPos, { x: number; y: number }>;
  seatW: number;
  /** Gornji red: lijeve ivice menija i oznake ruke, desni razmaci dugmadi. */
  top: { menu: number; pill: number; pillW: number; bug: number; react: number };
  meldW: number;
  /** Razmak karata u kombinaciji, px. */
  meldStep: number;
  /** Uvećanje u odnosu na visinu 360. */
  k: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Veličina prati visinu; na uskom telefonu širina je granica. */
export function stageScale(stage: RemiStage): number {
  return clamp(Math.min(stage.h / 360, (stage.w - stage.safeL - stage.safeR) / 640), 0.8, 1.75);
}

interface PackedMeld {
  id: string;
  x: number;
  y: number;
  w: number;
}

/** Složi kombinacije u redove po vlasniku za zadatu širinu karte; vraća i ukupnu visinu. */
function packMelds(
  melds: readonly RemiMeld[],
  owners: readonly string[],
  width: number,
  cardW: number,
  stepShare: number,
  t: RemiTokens,
  k: number,
): { items: PackedMeld[]; owners: { id: string; x: number; y: number }[]; height: number } {
  const cardH = cardW * REMI_CARD_RATIO;
  const step = cardW * stepShare;
  const items: PackedMeld[] = [];
  const tags: { id: string; x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  const line = () => {
    x = 0;
    y += cardH + t.rowGap * k;
  };
  for (const owner of owners) {
    const mine = melds.filter((m) => m.ownerId === owner);
    if (mine.length === 0) continue;
    // Vlasnik počinje u novom redu ako cijeli ne staje, da mu se kombinacije ne miješaju s tuđima.
    const all = mine.reduce((a, m) => a + cardW + (m.slots.length - 1) * step + t.meldGap * k, t.ownerW * k);
    if (x > 0 && x + all > width) line();
    tags.push({ id: owner, x: x + (t.ownerW * k) / 2, y: y + cardH / 2 });
    x += t.ownerW * k;
    for (const m of mine) {
      const w = cardW + (m.slots.length - 1) * step;
      if (x > 0 && x + w > width) line();
      items.push({ id: m.id, x, y, w });
      x += w + t.meldGap * k;
    }
    x += t.meldGap * k;
  }
  return { items, owners: tags, height: items.length ? y + cardH : 0 };
}

export function remiLayout(input: RemiLayoutInput, stage: RemiStage, t: RemiTokens = REMI_TOKENS): RemiLayout {
  const k = stageScale(stage);
  const s = (n: number) => n * k;
  const L = (stage.handL ?? stage.safeL) + s(t.pad);
  const R = stage.w - (stage.handR ?? stage.safeR) - s(t.pad);
  const baseW = s(t.handW);
  const baseH = baseW * REMI_CARD_RATIO;
  const poses = new Map<string, Pose>();

  // ── ruka ──
  const buttons: Box = { x: R - s(t.buttonsW), y: 0, w: s(t.buttonsW), h: 0 };
  const handTop = stage.h - stage.safeB - s(6) - baseH;
  const hand: Box = { x: L, y: handTop, w: buttons.x - s(t.pad) - L, h: baseH };
  const n = input.hand.length;
  const step = n > 1 ? Math.min(baseW + s(t.handGap), (hand.w - baseW) / (n - 1)) : 0;
  const used = baseW + step * Math.max(0, n - 1);
  const x0 = hand.x + Math.max(0, (hand.w - used) / 2);
  input.hand.forEach((c, i) => {
    const up = input.selected.has(c.id) ? s(t.lift) : 0;
    poses.set(c.id, { x: x0 + baseW / 2 + i * step, y: handTop + baseH / 2 - up, scale: 1, z: 200 + i, opacity: 1 });
  });

  // ── traka mog poteza ──
  const strip: Box = { x: L, y: handTop - s(8) - s(t.stripH), w: hand.w, h: s(t.stripH) };
  buttons.y = strip.y;
  buttons.h = stage.h - stage.safeB - s(6) - strip.y;

  // ── sto ──
  const zone: Box = {
    x: L,
    y: s(t.topH),
    w: R - L,
    h: strip.y - s(4) - s(t.topH),
  };
  const dW = Math.min(s(t.deckW), (zone.h - s(12)) / (2 * REMI_CARD_RATIO));
  const dH = dW * REMI_CARD_RATIO;
  const colGap = Math.max(s(4), (zone.h - 2 * dH) / 3);
  const deck: Box = { x: Math.max(zone.x + s(10), stage.safeL + s(t.pad)), y: zone.y + colGap, w: dW, h: dH };
  const pile: Box = { x: deck.x, y: deck.y + dH + colGap, w: dW, h: dH };
  input.pile.forEach((c, i) => {
    poses.set(c.id, { x: pile.x + dW / 2, y: pile.y + dH / 2, scale: dW / baseW, z: 40 + i, opacity: 1 });
  });

  const area: Box = {
    x: deck.x + dW + s(16),
    y: zone.y + s(1),
    w: Math.min(zone.x + zone.w - s(10), stage.w - stage.safeR - s(t.pad)) - (deck.x + dW + s(16)),
    h: zone.h - s(2),
  };
  const onTable = [...input.melds, ...input.staged];
  const newIds = new Set(input.staged.map((m) => m.id));
  // Prvo se kombinacije zbiju (oznaka u uglu ostaje cijela), pa tek onda karta
  // smanjuje; ispod najmanje se ne ide (tada se gusto poreda).
  const shares = [t.meldStep, (t.meldStep + t.meldStepMin) / 2, t.meldStepMin];
  let meldW = s(t.meldMaxW);
  let share = t.meldStep;
  const pack = () => packMelds(onTable, input.owners, area.w, meldW, share, t, k);
  let packed = pack();
  for (;;) {
    for (const next of shares) {
      share = next;
      packed = pack();
      if (packed.height <= area.h) break;
    }
    if (packed.height <= area.h || meldW <= s(t.meldMinW)) break;
    meldW = Math.max(s(t.meldMinW), meldW - 1);
  }
  const overflow = packed.height > area.h ? area.h / packed.height : 1;
  const top = area.y + Math.max(0, (area.h - packed.height) / 2);
  const meldH = meldW * REMI_CARD_RATIO;
  const meldStep = meldW * share;
  const melds = new Map<string, Box>();
  const staged = new Map<string, Box>();
  for (const it of packed.items) {
    const m = onTable.find((q) => q.id === it.id)!;
    const x = area.x + it.x;
    const y = top + it.y * overflow;
    (newIds.has(m.id) ? staged : melds).set(m.id, { x, y, w: it.w, h: meldH });
    m.slots.forEach((slot, i) => {
      poses.set(slot.card.id, {
        x: x + meldW / 2 + i * meldStep,
        y: y + meldH / 2,
        scale: meldW / baseW,
        z: 60 + i,
        opacity: 1,
      });
    });
  }

  // ── gornji red ──
  const btn = Math.max(44, s(44));
  const menuX = stage.safeL + s(t.pad);
  const pillX = menuX + btn + s(8);
  const bugR = stage.safeR + s(t.pad);
  const reactR = bugR + btn + s(6);
  const rowL = pillX + s(t.pillW) + s(8);
  const rowW = stage.w - reactR - btn - s(8) - rowL;
  const opponents = input.owners.length > 1 ? input.owners.length - 1 : 3;
  const slot = rowW / opponents;
  const seatAt = (n: number) => ({ x: rowL + slot * (n + 0.5), y: s(t.topH) / 2 });

  return {
    baseW,
    baseH,
    poses,
    melds,
    staged,
    owners: packed.owners.map((o) => ({ id: o.id, x: area.x + o.x, y: top + o.y * overflow })),
    deck,
    pile,
    hand,
    strip,
    zone,
    buttons,
    seats: {
      // Lijevi–srednji–desni; dvojica nemaju srednjeg, jedan je sam na sredini.
      left: seatAt(0),
      top: seatAt(opponents === 1 ? 0 : 1),
      right: seatAt(opponents - 1),
      bottom: { x: hand.x + hand.w / 2, y: handTop + baseH / 2 },
    },
    seatW: Math.min(slot - s(6), s(220)),
    top: { menu: menuX, pill: pillX, pillW: s(t.pillW), bug: bugR, react: reactR },
    meldW,
    meldStep,
    k,
  };
}

export const boxCenter = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Mjesto u ruci na koje pada karta povučena do `x`. */
export function handIndexAt(x: number, count: number, l: Pick<RemiLayout, "hand" | "baseW">, k: number): number {
  if (count <= 1) return 0;
  const step = Math.min(l.baseW + REMI_TOKENS.handGap * k, (l.hand.w - l.baseW) / (count - 1));
  const used = l.baseW + step * (count - 1);
  const x0 = l.hand.x + Math.max(0, (l.hand.w - used) / 2) + l.baseW / 2;
  return clamp(Math.round((x - x0) / step), 0, count - 1);
}

export const inBox = (b: Box, x: number, y: number, grow = 0) =>
  x >= b.x - grow && x <= b.x + b.w + grow && y >= b.y - grow && y <= b.y + b.h + grow;
