#!/usr/bin/env node
/**
 * Provjera (i označavanje) linkova u newsletteru prije slanja kroz Resend Broadcasts.
 *
 *   node scripts/newsletter-check.mjs docs/marketing/email-1.6.0.html docs/marketing/email-1.6.0.txt
 *   node scripts/newsletter-check.mjs --campaign remi_launch <fajlovi>   # upiše source/medium/campaign
 *
 * Pravila (docs/marketing/NEWSLETTER.md):
 * - svaki link na kartaonica.com i na Play stranicu Kartaonice nosi
 *   utm_source=newsletter, utm_medium=email, utm_campaign=<ista u cijelom fajlu>, utm_content=<jedinstven>;
 *   kod Play linka parametri su u `referrer` (tako ih Play preda aplikaciji pri instalaciji);
 * - vrijednosti su samo [a-z0-9_] — nikad e-mail, ime ili drugi lični podatak;
 * - postojeći parametri (npr. `igra=remi`) ostaju;
 * - {{{RESEND_UNSUBSCRIBE_URL}}} mora postojati;
 * - nema vlastitih piksela (slika 1×1) — otvaranja i klikove broji Resend.
 *
 * Ne šalje ništa i ne zove nikakav API.
 */
import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = "newsletter";
const MEDIUM = "email";
const UNSUBSCRIBE = "{{{RESEND_UNSUBSCRIBE_URL}}}";
const PLAY_ID = "com.kartaonica.zandar";
const VALUE = /^[a-z0-9_]{1,60}$/;

const args = process.argv.slice(2);
let campaignToSet = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--campaign") campaignToSet = args[++i];
  else files.push(args[i]);
}
if (files.length === 0) {
  console.error("Upotreba: node scripts/newsletter-check.mjs [--campaign ime_kampanje] <fajl.html|fajl.txt>...");
  process.exit(2);
}
if (campaignToSet !== null && !VALUE.test(campaignToSet)) {
  console.error(`--campaign mora biti [a-z0-9_]: "${campaignToSet}"`);
  process.exit(2);
}

const decodeHtml = (s) => s.replace(/&amp;/g, "&");
const encodeHtml = (s) => s.replace(/&(?!amp;)/g, "&amp;");

/** Koji link se prati: kartaonica.com ili Play stranica naše aplikacije. */
function kind(url) {
  if (url.hostname === "kartaonica.com" || url.hostname.endsWith(".kartaonica.com")) return "web";
  if (url.hostname === "play.google.com" && url.pathname.startsWith("/store/apps/details") && url.searchParams.get("id") === PLAY_ID) {
    return "play";
  }
  return null;
}

/** UTM parametri linka (kod Play linka iz `referrer`). */
function utmOf(url, k) {
  return k === "play" ? new URLSearchParams(url.searchParams.get("referrer") ?? "") : url.searchParams;
}

/** Postavi source/medium/campaign, ostalo (utm_content, igra, room…) zadrži. */
function tag(url, k, campaign) {
  const utm = utmOf(url, k);
  utm.set("utm_source", SOURCE);
  utm.set("utm_medium", MEDIUM);
  utm.set("utm_campaign", campaign);
  // utm_content ide na kraj, da red ostane source → medium → campaign → content
  const content = utm.get("utm_content");
  if (content !== null) {
    utm.delete("utm_content");
    utm.set("utm_content", content);
  }
  if (k === "play") url.searchParams.set("referrer", utm.toString());
  return url;
}

let failed = false;

for (const file of files) {
  const isHtml = /\.html?$/i.test(file);
  let text = readFileSync(file, "utf8");
  const errors = [];
  const rows = [];

  // HTML: href="…"; tekst: gole adrese. Komentari u HTML-u se ne gledaju.
  const scan = isHtml ? text.replace(/<!--[\s\S]*?-->/g, (m) => " ".repeat(m.length)) : text;
  const pattern = isHtml ? /href="([^"]+)"/g : /https?:\/\/[^\s<>"]+/g;
  const edits = [];
  for (const m of scan.matchAll(pattern)) {
    const raw = isHtml ? m[1] : m[0];
    if (raw === UNSUBSCRIBE || raw.startsWith("mailto:")) continue;
    let url;
    try {
      url = new URL(isHtml ? decodeHtml(raw) : raw);
    } catch {
      errors.push(`neispravan link: ${raw}`);
      continue;
    }
    const k = kind(url);
    if (!k) continue;
    if (campaignToSet !== null) {
      tag(url, k, campaignToSet);
      const out = isHtml ? encodeHtml(url.toString()) : url.toString();
      const start = m.index + (isHtml ? m[0].indexOf(raw) : 0);
      edits.push({ start, end: start + raw.length, out });
    }
    rows.push({ k, utm: utmOf(url, k), href: url.toString() });
  }

  if (campaignToSet !== null && edits.length > 0) {
    for (const e of edits.reverse()) text = text.slice(0, e.start) + e.out + text.slice(e.end);
    writeFileSync(file, text);
  }

  const campaigns = new Set();
  const contents = new Map();
  for (const { k, utm, href } of rows) {
    const where = `${k} ${utm.get("utm_content") ?? "?"}`;
    if (utm.get("utm_source") !== SOURCE) errors.push(`${where}: utm_source mora biti "${SOURCE}" (${href})`);
    if (utm.get("utm_medium") !== MEDIUM) errors.push(`${where}: utm_medium mora biti "${MEDIUM}" (${href})`);
    const campaign = utm.get("utm_campaign");
    if (!campaign) errors.push(`${where}: nema utm_campaign (${href})`);
    else campaigns.add(campaign);
    const content = utm.get("utm_content");
    if (!content) errors.push(`${k}: nema utm_content (${href})`);
    else contents.set(content, (contents.get(content) ?? 0) + 1);
    for (const [key, value] of utm) {
      if (key.startsWith("utm_") && !VALUE.test(value)) errors.push(`${where}: ${key}="${value}" — dozvoljeno samo [a-z0-9_]`);
    }
    if (/@|%40/.test(href)) errors.push(`${where}: link sadrži "@" — lični podatak ne smije u link (${href})`);
  }
  if (campaigns.size > 1) errors.push(`više kampanja u istom mejlu: ${[...campaigns].join(", ")}`);
  for (const [content, n] of contents) {
    if (n > 1) errors.push(`utm_content "${content}" se ponavlja ${n}× — svaki link treba svoj`);
  }
  if (rows.length === 0) errors.push("nijedan link na kartaonica.com ni na Google Play");
  if (!text.includes(UNSUBSCRIBE)) errors.push(`nema ${UNSUBSCRIBE} (odjava)`);
  if (isHtml && /<img[^>]*(width="1"|height="1"|width:\s*1px|height:\s*1px)/i.test(scan)) {
    errors.push("slika 1×1 (piksel) — otvaranja broji Resend, vlastiti piksel ne ide");
  }

  console.log(`\n${file}${campaignToSet !== null ? `  (označeno: ${edits.length} linkova)` : ""}`);
  for (const { k, utm } of rows) {
    console.log(`  ${k.padEnd(4)} ${utm.get("utm_campaign") ?? "-"} / ${utm.get("utm_content") ?? "-"}`);
  }
  if (errors.length) {
    failed = true;
    for (const e of errors) console.log(`  ✗ ${e}`);
  } else {
    console.log(`  ✓ ${rows.length} linkova, kampanja ${[...campaigns][0]}, odjava ok`);
  }
}

process.exit(failed ? 1 : 0);
