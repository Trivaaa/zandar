#!/usr/bin/env node
/**
 * Snimke za SEO vodiče (/igre/*) iz PRAVOG motora igre — dev pregledi
 * `/dev/<igra>?s=…` vode meč kroz game-core i bota do traženog stanja, pa je
 * svaka slika stanje koje se može desiti za stolom (nije crtež).
 *
 *   1. U apps/web: `pnpm exec next dev -p 3217` (/dev/* je 404 u produkciji).
 *   2. `node scripts/capture-guide-shots.mjs [--base http://localhost:3217] [--only raub]`
 *
 * Izlaz: `public/games/<igra>/<ime>.webp` (720 px širine, telefon 390×740 @2x)
 * i `public/games/<igra>/og.jpg` (1200×630, za dijeljenje linka).
 * Bez novih zavisnosti: Chrome preko CDP-a (ugrađeni WebSocket, Node 22) i
 * `sharp` iz pnpm skladišta (isti loader kao build-icons.mjs).
 *
 * Zamka (changelog): headless Chrome na Windowsu ne otvara prozor uži od ~500 px,
 * zato telefon dolazi iz `Emulation.setDeviceMetricsOverride`, ne iz veličine prozora.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const WEB_ROOT = dirname(import.meta.dirname);
const OUT = join(WEB_ROOT, "public", "games");

/** name → dev URL. `phone` = 390×740 @2x, `og` = 1200×630 @1x (sto na računaru). */
const SHOTS = {
  raub: [
    { name: "licitacija", url: "/dev/raub?s=bid&n=4&seed=3" },
    { name: "zamjena", url: "/dev/raub?s=exchange&n=4&seed=3" },
    { name: "stih", url: "/dev/raub?s=trick&n=4&seed=3" },
    // Samo tabela ruke: gornji okvir je iz ugla igrača koji ne igra („preskočena").
    { name: "kraj-ruke", url: "/dev/raub?s=handEnd&n=4&seed=3", clip: { x: 8, y: 268, width: 374, height: 250 } },
    { name: "og", url: "/dev/raub?s=trick&n=4&seed=3", og: true },
  ],
  remi: [
    // Fiksna scena (lib/remiPreview.ts): kombinacije sa džokerom, brojač otvaranja 0/51.
    { name: "sto", url: "/dev/remi?s=clarity&n=4" },
    { name: "dzokeri", url: "/dev/remi?n=2&skip=30" },
    // Samo pregled ruke, bez dugmadi ispod.
    { name: "kraj-ruke", url: "/dev/remi?s=handEnd&n=4&seed=1", clip: { x: 8, y: 205, width: 374, height: 265 } },
    { name: "og", url: "/dev/remi?s=clarity&n=4", og: true },
  ],
  bela: [
    { name: "zvanje-aduta", url: "/dev/bela?s=call" },
    // Ivan zove tercu u žiru, karte zvanja se vide prije prve karte (odluka 23).
    { name: "zvanja", url: "/dev/bela?s=declTop&k=0" },
    { name: "stih", url: "/dev/bela?s=trick" },
    { name: "bela", url: "/dev/bela?s=belaMine" },
    // Samo tabela ruke, bez dugmadi ispod.
    { name: "prolaz", url: "/dev/bela?s=handEnd", clip: { x: 12, y: 118, width: 366, height: 332 } },
    { name: "pad", url: "/dev/bela?s=fail", clip: { x: 12, y: 118, width: 366, height: 332 } },
    { name: "og", url: "/dev/bela?s=trick", og: true },
  ],
};

const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const BASE = arg("base", "http://localhost:3217");
const ONLY = arg("only", null);
const SETTLE_MS = Number(arg("settle", "2500"));

function loadSharp() {
  try { return require("sharp"); } catch { /* pnpm ga ne hoistuje */ }
  const pnpm = resolve(WEB_ROOT, "..", "..", "node_modules", ".pnpm");
  for (const d of existsSync(pnpm) ? readdirSync(pnpm).filter((x) => x.startsWith("sharp@")) : []) {
    try { return require(join(pnpm, d, "node_modules", "sharp")); } catch { /* sljedeći */ }
  }
  throw new Error("sharp nije pronađen — pokreni `pnpm install` u korijenu");
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("Chrome nije pronađen — postavi CHROME_PATH");
  return found;
}

const CLEANUP = `
  document.querySelectorAll("nextjs-portal").forEach((e) => e.remove());
  [...document.querySelectorAll("span")].filter((e) => e.textContent === "Instaliraj Kartaonicu")
    .forEach((e) => e.parentElement?.remove());
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), "guide-shots-"));
  const chrome = spawn(findChrome(), [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--hide-scrollbars", "--mute-audio", "--no-first-run", "--window-size=1280,900", "about:blank",
  ], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = pages.find((p) => p.type === "page");
      if (page) return { chrome, ws: page.webSocketDebuggerUrl };
    } catch { /* još se diže */ }
    await sleep(200);
  }
  chrome.kill();
  throw new Error("Chrome se nije javio na CDP port");
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else ok(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  };
  const ready = new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  return {
    ready,
    send: (method, params = {}) => new Promise((ok, reject) => {
      const n = ++id;
      pending.set(n, { resolve: ok, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    }),
    once: (method) => new Promise((ok) => {
      const l = (msg) => { if (msg.method === method) { listeners.delete(l); ok(msg.params); } };
      listeners.add(l);
    }),
    close: () => ws.close(),
  };
}

async function capture(page, url, og, clip) {
  await page.send("Emulation.setDeviceMetricsOverride", og
    ? { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false }
    : { width: 390, height: 740, deviceScaleFactor: 2, mobile: true });
  const loaded = page.once("Page.loadEventFired");
  await page.send("Page.navigate", { url: `${BASE}${url}` });
  await loaded;
  await sleep(SETTLE_MS);
  // Next dev indikator i ponuda „Instaliraj Kartaonicu" (headless Chrome dobija
  // beforeinstallprompt) ne smiju u sliku: prekrivaju ruku.
  await page.send("Runtime.evaluate", { expression: CLEANUP });
  await sleep(150);
  const { data } = await page.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  return Buffer.from(data, "base64");
}

async function main() {
  const sharp = loadSharp();
  // `--try dir url1 url2 …`: probne snimke (npr. biranje sjemena) u zaseban folder.
  const tryAt = args.indexOf("--try");
  const trial = tryAt >= 0 ? { dir: resolve(args[tryAt + 1]), urls: args.slice(tryAt + 2).filter((x) => x.startsWith("/")) } : null;
  const games = trial
    ? { [trial.dir]: trial.urls.map((url, i) => ({ name: `try-${i}`, url })) }
    : ONLY ? { [ONLY]: SHOTS[ONLY] } : SHOTS;
  if (!trial && ONLY && !SHOTS[ONLY]) throw new Error(`nepoznata igra: ${ONLY}`);
  const { chrome, ws } = await launch();
  const page = cdp(ws);
  try {
    await page.ready;
    await page.send("Page.enable");
    for (const [game, shots] of Object.entries(games)) {
      const dir = trial ? game : join(OUT, game);
      mkdirSync(dir, { recursive: true });
      for (const shot of shots) {
        const png = await capture(page, shot.url, shot.og, shot.clip);
        const file = join(dir, shot.og ? `${shot.name}.jpg` : `${shot.name}.webp`);
        await (shot.og
          ? sharp(png).jpeg({ quality: 80, mozjpeg: true })
          : sharp(png).resize({ width: 720 }).webp({ quality: 72 })
        ).toFile(file);
        const { width, height } = await sharp(file).metadata();
        console.log(`✓ ${trial ? shot.url : `${game}/${shot.name}`} ${width}×${height} ${(statSync(file).size / 1024).toFixed(0)} KB`);
      }
    }
  } finally {
    page.close();
    chrome.kill();
  }
}

main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
