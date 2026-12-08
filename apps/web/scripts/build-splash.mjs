/**
 * JEDNOKRATNI alat: iz `assets/splash-source.png` (zlatne karte + KARTAONICA
 * na tamnom suknu, uspravno) pravi sve što treba ekranu pri pokretanju
 * aplikacije. Izlaz JESTE commit-ovan.
 *
 *   node apps/web/scripts/build-splash.mjs [putanja/do/izvora.png]
 *
 * - `drawable-port-* /splash.png`, `drawable/splash.png`: cover na postojeće
 *   dimenzije (Android < 12 crta cijelu sliku, CENTER_CROP).
 * - `drawable-land-* /splash.png`: traka pune širine oko znaka.
 * - `drawable-xxxhdpi/splash_icon.png`: samo zlatni dijelovi karata, za
 *   Android 12+ (sistem crta ikonu na `windowSplashScreenBackground`, krug
 *   prečnika 2/3 ikone je vidljiv).
 * - `public/splash/splash.webp` + `gold-mask.png`: web sloj sa odsjajem
 *   (`components/AppSplash.tsx`); maska je alfa = „zlatnost" piksela.
 *
 * Boja sukna se UZORKUJE sa slike i ispisuje — ista mora stajati u
 * `capacitor.config.ts` (SplashScreen.backgroundColor), `styles.xml`
 * (`windowSplashScreenBackground`) i `.app-splash` u `felt.css`.
 */
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const WEB_ROOT = dirname(import.meta.dirname);
const SRC = resolve(process.argv[2] || join(WEB_ROOT, "assets/splash-source.png"));

/** Isti obrazac kao build-icons.mjs — sharp je tranzitivna zavisnost koju pnpm ne hoistuje. */
function loadSharp() {
  try {
    return require("sharp");
  } catch {
    /* pretraga ispod */
  }
  const pnpm = join(resolve(WEB_ROOT, "..", ".."), "node_modules", ".pnpm");
  let dirs = [];
  try {
    dirs = readdirSync(pnpm).filter((d) => d.startsWith("sharp@"));
  } catch {
    dirs = [];
  }
  for (const d of dirs) {
    try {
      return require(join(pnpm, d, "node_modules", "sharp"));
    } catch {
      /* sljedeći */
    }
  }
  return null;
}

const sharp = loadSharp();
if (!sharp) {
  console.error("✗ `sharp` nije pronađen — pokreni `pnpm install` u korijenu.");
  process.exit(1);
}

const RES = join(WEB_ROOT, "android/app/src/main/res");
const PORT = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
const LAND = { mdpi: [480, 320], hdpi: [800, 480], xhdpi: [1280, 720], xxhdpi: [1600, 960], xxxhdpi: [1920, 1280] };

const toHex = (n) => Math.round(n).toString(16).padStart(2, "0");

/** Zlatno/krem (R visok, B nizak) → 1; zeleno sukno (R ≈ B) → 0. */
const goldness = (r, b) => Math.max(0, Math.min(1, (r - b - 40) / 110));

async function main() {
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const px = (x, y) => (y * W + x) * C;

  // Maska zlatnih dijelova + njen okvir (cijeli znak) i okvir karata (gornji dio).
  const mask = Buffer.alloc(W * H * 4);
  const box = { x0: W, y0: H, x1: 0, y1: 0 };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = px(x, y);
      const g = goldness(data[i], data[i + 2]);
      mask[(y * W + x) * 4 + 3] = Math.round(g * 255);
      if (g > 0.5) {
        box.x0 = Math.min(box.x0, x);
        box.y0 = Math.min(box.y0, y);
        box.x1 = Math.max(box.x1, x);
        box.y1 = Math.max(box.y1, y);
      }
    }
  }
  // Karte: zlatni pikseli iznad natpisa. Natpis počinje prvim redom ispod
  // karata u kojem nema zlata (praznina između karata i slova).
  let cardsBottom = box.y0;
  let gap = 0;
  for (let y = box.y0; y <= box.y1; y++) {
    let any = false;
    for (let x = 0; x < W && !any; x++) {
      const i = px(x, y);
      if (goldness(data[i], data[i + 2]) > 0.5) any = true;
    }
    if (any) {
      if (gap > 6) break;
      cardsBottom = y;
      gap = 0;
    } else gap++;
  }
  const cards = { x0: W, x1: 0, y0: box.y0, y1: cardsBottom };
  for (let y = cards.y0; y <= cards.y1; y++) {
    for (let x = 0; x < W; x++) {
      const i = px(x, y);
      if (goldness(data[i], data[i + 2]) > 0.5) {
        cards.x0 = Math.min(cards.x0, x);
        cards.x1 = Math.max(cards.x1, x);
      }
    }
  }

  // Boja sukna: prosjek dva polja lijevo i desno od karata, u visini njihove sredine.
  const midY = Math.round((cards.y0 + cards.y1) / 2);
  const avg = [0, 0, 0];
  let n = 0;
  for (const x0 of [30, W - 70]) {
    for (let y = midY - 20; y < midY + 20; y++) {
      for (let x = x0; x < x0 + 40; x++) {
        const i = px(x, y);
        avg[0] += data[i];
        avg[1] += data[i + 1];
        avg[2] += data[i + 2];
        n++;
      }
    }
  }
  const bg = avg.map((v) => v / n);
  const bgHex = `#${bg.map(toHex).join("")}`.toUpperCase();
  const bgObj = { r: Math.round(bg[0]), g: Math.round(bg[1]), b: Math.round(bg[2]), alpha: 1 };

  console.log(`Izvor ${W}×${H} · boja sukna ${bgHex}`);
  console.log(`Znak x ${box.x0}–${box.x1}, y ${box.y0}–${box.y1} · karte x ${cards.x0}–${cards.x1}, y ${cards.y0}–${cards.y1}`);

  // Android < 12: cijela slika.
  writeFileSync(join(RES, "drawable/splash.png"), await sharp(SRC).resize(480, 320, { fit: "contain", background: bgObj }).png().toBuffer());
  for (const [d, [w, h]] of Object.entries(PORT)) {
    writeFileSync(join(RES, `drawable-port-${d}/splash.png`), await sharp(SRC).resize(w, h, { fit: "cover" }).png().toBuffer());
  }
  // Položeno: traka pune širine oko znaka (aplikacija je uspravna, ovo je rezerva).
  const markMid = Math.round((box.y0 + box.y1) / 2);
  for (const [d, [w, h]] of Object.entries(LAND)) {
    // Visina trake = znak + 35 %; strane koje fale dopuni ponavljanjem ivične kolone (tamno sukno).
    const bandH = Math.round((box.y1 - box.y0) * 1.35);
    const top = Math.max(0, Math.min(H - bandH, markMid - Math.round(bandH / 2)));
    const side = Math.max(0, Math.ceil((bandH * w) / h - W) / 2);
    const band = await sharp(SRC)
      .extract({ left: 0, top, width: W, height: bandH })
      .extend({ left: Math.ceil(side), right: Math.ceil(side), extendWith: "copy" })
      .toBuffer();
    writeFileSync(join(RES, `drawable-land-${d}/splash.png`), await sharp(band).resize(w, h, { fit: "cover" }).png().toBuffer());
  }
  console.log("Android: splash.png × 11");

  // Android 12+: samo zlatni dijelovi karata (RGB izvora, alfa = zlatnost),
  // u kvadratu 1152 (288dp × 4), dijagonala karata ≤ 0,9 vidljivog kruga (768).
  const cw = cards.x1 - cards.x0 + 1;
  const ch = cards.y1 - cards.y0 + 1;
  const rgba = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = px(cards.x0 + x, cards.y0 + y);
      const o = (y * cw + x) * 4;
      rgba[o] = data[i];
      rgba[o + 1] = data[i + 1];
      rgba[o + 2] = data[i + 2];
      rgba[o + 3] = Math.round(goldness(data[i], data[i + 2]) * 255);
    }
  }
  const scale = (768 * 0.9) / Math.hypot(cw, ch);
  const iw = Math.round(cw * scale);
  const ih = Math.round(ch * scale);
  const icon = await sharp(rgba, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(iw, ih)
    .extend({
      top: Math.floor((1152 - ih) / 2),
      bottom: Math.ceil((1152 - ih) / 2),
      left: Math.floor((1152 - iw) / 2),
      right: Math.ceil((1152 - iw) / 2),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  mkdirSync(join(RES, "drawable-xxxhdpi"), { recursive: true });
  writeFileSync(join(RES, "drawable-xxxhdpi/splash_icon.png"), icon);
  console.log(`Android 12+: splash_icon.png 1152×1152 (karte ${iw}×${ih})`);

  // Web sloj.
  const PUB = join(WEB_ROOT, "public/splash");
  mkdirSync(PUB, { recursive: true });
  writeFileSync(join(PUB, "splash.webp"), await sharp(SRC).webp({ quality: 86 }).toBuffer());
  writeFileSync(
    join(PUB, "gold-mask.png"),
    await sharp(mask, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer(),
  );
  console.log("Web: public/splash/splash.webp + gold-mask.png");
  // Položaj karata u slici (%), za sjaj iza njih u CSS-u.
  console.log(
    `Sredina karata: ${((100 * (cards.x0 + cards.x1)) / 2 / W).toFixed(1)}% × ${((100 * (cards.y0 + cards.y1)) / 2 / H).toFixed(1)}%`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
