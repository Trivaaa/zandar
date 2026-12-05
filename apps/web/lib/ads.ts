"use client";

import { registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { ADS_CAPABILITY, type AdsSnapshot, type RewardPlacement, type AdPlacement } from "@zandar/shared-types";
import { isNative, isStaging } from "./platform";
import { authed } from "./profile";
import { ensureSignedIn } from "./auth";
import { AdActionGate } from "./adsGate";

type AdResult = { ready: boolean; earned?: boolean; impression?: boolean; privacyRequired?: boolean };
interface NativeAds {
  info(): Promise<{ supported: boolean; version: number }>;
  consent(): Promise<AdResult>; privacy(): Promise<AdResult>;
  warm(options: { kind: "interstitial" | "rewarded" }): Promise<AdResult>;
  show(options: { kind: "interstitial" | "rewarded"; uid?: string; customData?: string }): Promise<AdResult>;
  banner(options: { visible: boolean; viewport?: number; x?: number; y?: number; width?: number; height?: number }): Promise<void>;
  clear(): Promise<void>;
}
// Capacitor proxy stays synchronous; returning it through an async function hangs on `then`.
export const nativeAds = registerPlugin<NativeAds>("KartaonicaAds");
export const adsBuild = isNative && isStaging;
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
      if (next.schema !== 1 || next.environment !== "staging" || !Number.isFinite(next.expiresAt) || next.expiresAt <= Date.now() || next.expiresAt > Date.now() + 310000) throw new Error("invalid_ads_config");
      snapshot = { ...next, privacyRequired: snapshot?.privacyRequired === true }; notify();
      if (!next.enabled) { ready = false; await nativeAds.clear(); return; }
      // Consent UI only on a safe non-game screen; never interrupt an active table.
      if (!ready && !window.location.pathname.startsWith("/room")) {
        const consent = await nativeAds.consent();
        if (epoch !== generation) return;
        ready = consent.ready;
        if (snapshot && epoch === generation) { snapshot = { ...snapshot, privacyRequired: consent.privacyRequired === true }; notify(); }
      }
      if (ready && !gate.busy) {
        if (next.placements["IN-01"]) void nativeAds.warm({ kind: "interstitial" }).catch(() => {});
        if (["RW-01", "RW-02", "RW-03", "RW-04"].some(p => next.placements[p as AdPlacement])) void nativeAds.warm({ kind: "rewarded" }).catch(() => {});
      }
    } catch { if (epoch === generation) { snapshot = null; ready = false; notify(); void nativeAds.clear().catch(() => {}); } }
  })().finally(() => { if (refreshInFlight === request) refreshInFlight = null; });
  refreshInFlight = request;
  return refreshInFlight;
}
/** Never waits for an ad to load. A show callback is awaited until DISMISSAL, not reward earned. */
export async function beforeNextMatch(matchId: string, isCurrent: () => boolean = () => true): Promise<void> {
  if (!adsBuild) return;
  await gate.idle();
  if (!isCurrent() || consumed.has(matchId) || Date.now() < blockedUntil || !ready || !placementEnabled("IN-01") || document.visibilityState !== "visible" || !gate.acquire()) return;
  consumed.add(matchId);
  const epoch = generation;
  try {
    if (!(await nativeAds.warm({ kind: "interstitial" })).ready) return;
    const decision = await adsRequest<{ allowed: boolean }>("reserve", { matchId }, 1200);
    if (!decision.allowed || !isCurrent() || epoch !== generation || document.visibilityState !== "visible" || Date.now() < blockedUntil) return;
    const r = await showNative({ kind: "interstitial" });
    diagnostic("ad_closed", { placement: "IN-01", impression: r.impression === true });
  } catch { /* Ad availability never blocks the next game. */ }
  finally { gate.release(); void refreshAds(); }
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
  try {
    const p = JSON.parse(localStorage.getItem("ads:test-receipt") ?? "null") as { uid: string; offerId: string } | null;
    if (p && p.uid === adsSnapshot()?.uid) { await adsRequest("test_grant", { offerId: p.offerId }); localStorage.removeItem("ads:test-receipt"); await refreshAds(); }
  } catch { /* Keep receipt for the next foreground refresh. */ }
}
export async function adPrivacy() { const result = await nativeAds.privacy(); ready = result.ready; await refreshAds(); }
export function diagnostic(event: string, properties: Record<string, unknown>) {
  if (adsBuild) console.info("[ads:staging]", event, { ...properties, revision: snapshot?.revision, variant: snapshot?.variant });
}
