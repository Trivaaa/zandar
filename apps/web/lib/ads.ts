"use client";

import { registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { ADS_CAPABILITY, type AdsSnapshot, type RewardPlacement, type AdPlacement, type AdVariant } from "@zandar/shared-types";
import { isNative, isStaging } from "./platform";
import { track } from "./track";
import { BannerTallies, consentOutcome, consentRequired, placementForKind, shouldReportConsent, warmFailureReason, type NativeConsent } from "./adsAnalytics";
import { authed } from "./profile";
import { ensureSignedIn } from "./auth";
import { AdActionGate } from "./adsGate";
import { transitionRemaining } from "./adsTransition";

type AdResult = { ready: boolean; earned?: boolean; impression?: boolean; privacyRequired?: boolean; error?: number } & Omit<NativeConsent, "ready">;
/** Native `adEvent` (KartaonicaAdsPlugin.emit). */
type NativeAdEvent = { type: "impression" | "click" | "paid"; kind: string; msSinceImpression?: number; valueMicros?: number; currency?: string; precision?: string };
interface NativeAds {
  info(): Promise<{ supported: boolean; version: number }>;
  consent(): Promise<AdResult>; privacy(): Promise<AdResult>;
  warm(options: { kind: "interstitial" | "rewarded" }): Promise<AdResult>;
  show(options: { kind: "interstitial" | "rewarded"; uid?: string; customData?: string }): Promise<AdResult>;
  banner(options: { visible: boolean; viewport?: number; x?: number; y?: number; width?: number; height?: number }): Promise<void>;
  clear(): Promise<void>;
  addListener(event: "adEvent", fn: (e: NativeAdEvent) => void): Promise<{ remove: () => Promise<void> }>;
}
// Capacitor proxy stays synchronous; returning it through an async function hangs on `then`.
export const nativeAds = registerPlugin<NativeAds>("KartaonicaAds");
/**
 * Oglasi postoje samo u Android aplikaciji, u staging (demo jedinice) i
 * produkcijskom (prave jedinice) buildu. Web i lokalni dev ih nemaju.
 */
const adsEnvironment = isStaging ? "staging" : process.env.NEXT_PUBLIC_APP_ENV === "production" ? "production" : null;
export const adsBuild = isNative && adsEnvironment !== null;
let snapshot: AdsSnapshot | null = null;
let version = 0, ready = false, generation = 0, blockedUntil = 0;
const gate = new AdActionGate();
export function adFlowBusy(): boolean { return gate.busy; }
let refreshInFlight: Promise<void> | null = null;
const consumed = new Set<string>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function useAds() { return useSyncExternalStore(subscribe, () => snapshot, () => null); }
/** Prelaz prije IN-01 (lib/adsTransition.ts): sloj preko ekrana koji ne prima dodire. */
let transitionOn = false;
function setTransition(on: boolean) { if (transitionOn === on) return; transitionOn = on; notify(); }
export function useAdTransition() { return useSyncExternalStore(subscribe, () => transitionOn, () => false); }
export function adsSnapshot() { return snapshot && snapshot.expiresAt > Date.now() ? snapshot : null; }
export function placementEnabled(p: AdPlacement) { return !!adsSnapshot()?.placements[p]; }
export function suppressAutomaticAds() { blockedUntil = Date.now() + 20 * 60000; }
export function resetAds() { generation++; refreshInFlight = null; snapshot = null; ready = false; notify(); if (adsBuild) void nativeAds.clear().catch(() => {}); }
export async function adsRequest<T>(action: string, data: Record<string, unknown> = {}, timeout = 5000): Promise<T> {
  if (!adsBuild) throw new Error("ads_disabled");
  const res = await authed("/api/ads/config", { method: "POST", body: JSON.stringify({ action, version, capabilities: [ADS_CAPABILITY], ...data }), signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error("Oglasi trenutno nisu dostupni. Pokušaj kasnije.");
  return await res.json() as T;
}
export function refreshAds(): Promise<void> {
  if (!adsBuild) return Promise.resolve();
  if (refreshInFlight) return refreshInFlight;
  const epoch = generation;
  const request = (async () => {
    try {
      const info = await nativeAds.info(); version = info.version;
      if (!info.supported) return;
      const uid = await ensureSignedIn();
      const next = await adsRequest<AdsSnapshot>("config");
      if (epoch !== generation || uid !== next.uid) return;
      if (next.schema !== 1 || next.environment !== adsEnvironment || !Number.isFinite(next.expiresAt) || next.expiresAt <= Date.now() || next.expiresAt > Date.now() + 310000) throw new Error("invalid_ads_config");
      snapshot = { ...next, privacyRequired: snapshot?.privacyRequired === true }; notify();
      reportAssignment(next);
      if (!next.enabled) { ready = false; await nativeAds.clear(); return; }
      // Consent UI only on a safe non-game screen; never interrupt an active table.
      if (!ready && !window.location.pathname.startsWith("/room")) {
        const consent = await nativeAds.consent();
        if (epoch !== generation) return;
        ready = consent.ready;
        reportConsent(consent);
        if (snapshot && epoch === generation) { snapshot = { ...snapshot, privacyRequired: consent.privacyRequired === true }; notify(); }
      }
      if (ready && !gate.busy) {
        if (next.placements["IN-01"]) void nativeAds.warm({ kind: "interstitial" }).catch(() => {});
        if (["RW-01", "RW-02", "RW-03", "RW-04"].some(p => next.placements[p as AdPlacement])) void nativeAds.warm({ kind: "rewarded" }).catch(() => {});
      }
    // Prolazna greška (mreža, timeout) ne baca učitanu reklamu: bez snapshota se ništa
    // ne prikazuje, a `ready` (saglasnost) ostaje, jer se za stolom ne pita ponovo.
    // `clear()` je samo za promjenu naloga (`resetAds`) i ugašene oglase.
    } catch { if (epoch === generation) { snapshot = null; notify(); void nativeAds.banner({ visible: false }).catch(() => {}); } }
  })().finally(() => { if (refreshInFlight === request) refreshInFlight = null; });
  refreshInFlight = request;
  return refreshInFlight;
}
/** Never waits for an ad to load. A show callback is awaited until DISMISSAL, not reward earned. */
export async function beforeNextMatch(matchId: string, isCurrent: () => boolean = () => true): Promise<void> {
  if (!adsBuild) return;
  await gate.idle();
  if (!isCurrent() || consumed.has(matchId) || Date.now() < blockedUntil || !ready || !placementEnabled("IN-01") || document.visibilityState !== "visible" || !gate.acquire()) return;
  const epoch = generation;
  try {
    const warm = await nativeAds.warm({ kind: "interstitial" });
    // Nespremna reklama ne troši priliku: drugi izlaz za isti meč može pokušati ponovo.
    if (!warm.ready) { track("ad_show_failed", { placement: "IN-01", variant: variant(), reason: warmFailureReason(warm.error), ...(warm.error !== undefined && warm.error >= 0 ? { error_code: warm.error } : {}) }); return; }
    consumed.add(matchId);
    const decision = await adsRequest<{ allowed: boolean }>("reserve", { matchId }, 1200);
    if (!decision.allowed || !isCurrent() || epoch !== generation || document.visibilityState !== "visible" || Date.now() < blockedUntil) return;
    // Oglas ne smije iskočiti pod prst koji je upravo tapnuo „Novi sto": prvo
    // prelaz koji guta dodire, pa oglas (changelog 292).
    setTransition(true);
    const shownAt = Date.now();
    await new Promise<void>(resolve => setTimeout(resolve, transitionRemaining(shownAt, Date.now())));
    if (!isCurrent() || epoch !== generation || document.visibilityState !== "visible" || Date.now() < blockedUntil) return;
    const startedAt = Date.now();
    const r = await showNative({ kind: "interstitial" });
    if (!r.ready) { track("ad_show_failed", { placement: "IN-01", variant: variant(), reason: "not_loaded" }); return; }
    if (r.error !== undefined && r.error >= 0) track("ad_show_failed", { placement: "IN-01", variant: variant(), reason: "show_error", error_code: r.error });
    track("ad_closed", { placement: "IN-01", variant: variant(), duration_ms: Date.now() - startedAt, impression: r.impression === true });
    diagnostic("ad_closed", { placement: "IN-01", impression: r.impression === true });
  } catch { /* Ad availability never blocks the next game. */ }
  finally { setTransition(false); gate.release(); void refreshAds(); }
}
export async function watchReward(placement: RewardPlacement, matchId = ""): Promise<boolean> {
  if (!gate.acquire()) throw new Error("Sačekaj da se prethodni oglas zatvori.");
  const offeredRevision = snapshot?.revision;
  const epoch = generation;
  try {
    await refreshAds();
    if (!ready || !placementEnabled(placement) || document.visibilityState !== "visible") throw new Error("Oglas trenutno nije dostupan. Pokušaj kasnije.");
    if (!(await nativeAds.warm({ kind: "rewarded" })).ready) throw new Error("Oglas se priprema. Pokušaj za nekoliko sekundi.");
    if (offeredRevision !== snapshot?.revision) throw new Error("Ponuda je osvježena. Provjeri nagradu i pokušaj ponovo.");
    const offer = await adsRequest<{ id: string }>("offer", { placement, matchId, revision: offeredRevision });
    if (epoch !== generation || !snapshot || document.visibilityState !== "visible") return false;
    if (matchId) consumed.add(matchId);
    const uid = snapshot.uid;
    const customData = btoa(JSON.stringify([uid, offer.id])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const r = await showNative({ kind: "rewarded", uid, customData });
    if (!r.earned) return false;
    suppressAutomaticAds();
    // Staging-only demo receipt. Never used to grant production rewards.
    const pending = { uid, offerId: offer.id };
    try { localStorage.setItem("ads:test-receipt", JSON.stringify(pending)); } catch { /* best effort */ }
    await adsRequest("test_grant", { offerId: offer.id });
    try { localStorage.removeItem("ads:test-receipt"); } catch { /* best effort */ }
    diagnostic("reward_granted", { placement });
    return true;
  } finally { gate.release(); await refreshAds(); }
}
async function showNative(options: Parameters<NativeAds["show"]>[0]) {
  const { muteForAd } = await import("./sound");
  muteForAd(true);
  try { return await nativeAds.show(options); } finally { muteForAd(false); }
}
export async function recoverReward() {
  if (!isStaging) return; // Test receipts exist only on staging.
  try {
    const p = JSON.parse(localStorage.getItem("ads:test-receipt") ?? "null") as { uid: string; offerId: string } | null;
    if (p && p.uid === adsSnapshot()?.uid) { await adsRequest("test_grant", { offerId: p.offerId }); localStorage.removeItem("ads:test-receipt"); await refreshAds(); }
  } catch { /* Keep receipt for the next foreground refresh. */ }
}
export async function adPrivacy() {
  const result = await nativeAds.privacy(); ready = result.ready;
  // The privacy form exists only where consent applies (EU/UK/CH), so a decision there is "obtained".
  if (result.purposeOne !== undefined) reportConsent({ ...result, status: "obtained", shown: true });
  await refreshAds();
}
export function diagnostic(event: string, properties: Record<string, unknown>) {
  if (adsBuild && isStaging) console.info("[ads:staging]", event, { ...properties, revision: snapshot?.revision, variant: snapshot?.variant });
}

// ── Analitika (docs/Specs/PLAN_ANALITIKA_OGLASA.md) ──────────────────────────
function variant(): AdVariant { return snapshot?.variant ?? "off"; }
function remember(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function store(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* best effort */ } }

/** Jednom po nalogu i eksperimentu, i za kontrolu — bez toga A/B nema s čim da poredi. */
function reportAssignment(s: AdsSnapshot) {
  if (!s.experimentId || s.variant === "off") return;
  const key = `ads:assigned:${s.experimentId}:${s.uid}`;
  if (remember(key) === s.variant) return;
  store(key, s.variant);
  track("ad_assignment", { experiment_id: s.experimentId, variant: s.variant, $set: { ads_variant: s.variant, ads_experiment: s.experimentId } });
}
function reportConsent(c: AdResult) {
  const outcome = consentOutcome(c);
  const key = "ads:consent-reported";
  if (!shouldReportConsent(outcome, c.shown === true, remember(key))) return;
  store(key, outcome);
  track("ad_consent_result", { can_request_ads: c.ready, consent_required: consentRequired(c), shown: c.shown === true, consent: outcome, $set: { ads_consent: outcome } });
}

const bannerTally = new BannerTallies<AdVariant>();
function flushBanner() {
  for (const t of bannerTally.flush()) track("ad_banner_summary", t);
}
function onNativeAdEvent(e: NativeAdEvent) {
  const placement = placementForKind(e.kind);
  if (e.type === "impression") {
    if (placement === "BN-01") bannerTally.impression(variant());
    else track("ad_impression", { placement, variant: variant() });
  } else if (e.type === "click") {
    if (placement === "BN-01") bannerTally.click(variant());
    track("ad_click", { placement, variant: variant(), ms_since_impression: e.msSinceImpression ?? -1 });
  } else if (e.type === "paid" && typeof e.valueMicros === "number") {
    if (placement === "BN-01") bannerTally.paid(variant(), e.valueMicros, e.currency ?? "");
    else track("ad_revenue", { placement, variant: variant(), value_micros: e.valueMicros, currency: e.currency ?? "", precision: e.precision ?? "unknown" });
  }
}
let analyticsBound = false;
/** Poziva AdsBoot jednom. Zbir banera ide kad aplikacija ode u pozadinu. */
export function bindAdsAnalytics(): () => void {
  if (!adsBuild || analyticsBound) return () => {};
  analyticsBound = true;
  let handle: { remove: () => Promise<void> } | undefined;
  // Plugin proxy se ne vraća iz async funkcije (CLAUDE.md, Capacitor zamka): addListener direktno.
  void nativeAds.addListener("adEvent", onNativeAdEvent).then(h => { handle = h; }).catch(() => {});
  const hidden = () => { if (document.visibilityState === "hidden") flushBanner(); };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", flushBanner);
  return () => {
    analyticsBound = false; flushBanner();
    document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", flushBanner);
    void handle?.remove().catch(() => {});
  };
}
