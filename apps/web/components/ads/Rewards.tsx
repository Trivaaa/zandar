"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { rewardLabel, type RewardPlacement } from "@zandar/shared-types";
import { adPrivacy, adsBuild, adsRequest, refreshAds, useAds, watchReward } from "@/lib/ads";
import { isStaging } from "@/lib/platform";

export const AdsMatchContext = createContext<string | null>(null);
export function ResultReward() {
  const matchId = useContext(AdsMatchContext);
  return matchId ? <MatchReward matchId={matchId} /> : null;
}

export function RewardButton({ placement, matchId = "" }: { placement: RewardPlacement; matchId?: string }) {
  const state = useAds(); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  if (!adsBuild || !state?.placements[placement]) return null;
  async function watch() {
    if (busy) return; setBusy(true); setMessage("");
    try { setMessage(await watchReward(placement, matchId) ? "Nagrada je dodijeljena." : "Oglas nije završen. Možeš nastaviti bez nagrade."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Pokušaj kasnije."); }
    finally { setBusy(false); }
  }
  return <div className="ads-reward"><button type="button" className="ads-button" disabled={busy} onClick={() => void watch()}>{busy ? "Sačekaj…" : rewardLabel(placement, state.rewards)}</button><small>Dobrovoljno · testni oglas. Nagrada se koristi samo u aplikaciji.</small>{message && <p role="status">{message}</p>}</div>;
}
export function MatchReward({ matchId }: { matchId: string }) {
  const state = useAds();
  const [eligibleMatch, setEligibleMatch] = useState<string | null>(null);
  const enabled = !!state?.placements["RW-03"];
  useEffect(() => {
    if (!adsBuild || !enabled) return;
    let stopped = false; let timer: ReturnType<typeof setTimeout> | undefined;
    const claim = async (attempt: number) => {
      try {
        const result = await adsRequest<{ eligible: boolean }>("base_coins", { matchId });
        if (stopped) return;
        if (result.eligible) { setEligibleMatch(matchId); await refreshAds(); return; }
      } catch { /* The authoritative match write may still be in flight. */ }
      if (!stopped && attempt < 3) timer = setTimeout(() => void claim(attempt + 1), 1500);
    };
    void claim(0);
    return () => { stopped = true; clearTimeout(timer); };
  }, [enabled, matchId]);
  return enabled && eligibleMatch === matchId ? <div className="ads-match-reward"><span>10 kozmetičkih novčića za završenu partiju</span><RewardButton placement="RW-03" matchId={matchId} /></div> : null;
}
export function AdsProfile() {
  const state = useAds(); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => { if (!adsBuild) return; const tick = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(tick); }, []);
  if (!adsBuild) return null;
  if (!state) return <button type="button" className="ads-button" onClick={() => void adPrivacy().catch(() => {})}>Privatnost oglasa</button>;
  // Production has no rewards (owner decision 5.12.2026): only the privacy entry
  // (withdrawing consent, GDPR) and the account ID the owner needs for `testers`.
  if (!isStaging) return <section className="ads-profile" aria-label="Oglasi">
    {state.privacyRequired && <button type="button" className="ads-button" onClick={() => void adPrivacy().catch(() => setMessage("Postavke trenutno nisu dostupne."))}>Privatnost oglasa</button>}
    {message && <p role="status">{message}</p>}
    <details><summary>Podaci za podršku</summary><p>ID: <code>{state.uid}</code></p></details>
  </section>;
  const e = state.entitlements;
  async function cosmetic(action: string) {
    if (busy) return; setBusy(true);
    try { await adsRequest("cosmetic", { cosmetic: action, expectedPrice: state?.rewards.goldFrameCoins }); await refreshAds(); setMessage("Izgled je sačuvan."); }
    catch (err) { setMessage(err instanceof Error ? err.message : "Pokušaj kasnije."); }
    finally { setBusy(false); }
  }
  return <section className="ads-profile" aria-label="Nagrade i oglasi">
    <h2>Nagrade i oglasi</h2>
    <p>Kozmetički novčići: <strong>{e.coins}</strong></p>
    <p>Izgledi su lični: podloga na tvom uređaju i okvir na tvom profilu.</p>
    <button type="button" className="ads-button" disabled={busy || (!e.goldFrame && e.coins < state.rewards.goldFrameCoins)} onClick={() => void cosmetic("buy_gold")}>{e.goldFrame ? "Koristi zlatni okvir" : `Zlatni okvir · ${state.rewards.goldFrameCoins} novčića`}</button>
    {now > 0 && e.themeUntil > now && <button type="button" className="ads-button" disabled={busy} onClick={() => void cosmetic(e.selectedTheme ? "theme_off" : "theme_on")}>{e.selectedTheme ? "Vrati običnu podlogu" : "Koristi podlogu Aurora"}</button>}
    {now > 0 && e.frameUntil > now && <button type="button" className="ads-button" disabled={busy} onClick={() => void cosmetic("frame_on")}>Koristi nagradni okvir</button>}
    {e.selectedFrame !== "none" && <button type="button" className="ads-button" disabled={busy} onClick={() => void cosmetic("frame_off")}>Ukloni okvir</button>}
    {now > 0 && e.noAdsUntil > now && <p>Bez automatskih reklama do {new Date(e.noAdsUntil).toLocaleTimeString("bs-BA", { hour: "2-digit", minute: "2-digit" })}.</p>}
    <RewardButton placement="RW-04" />
    {state.privacyRequired && <button type="button" className="ads-button" onClick={() => void adPrivacy().catch(() => setMessage("Postavke trenutno nisu dostupne."))}>Privatnost oglasa</button>}
    {message && <p role="status">{message}</p>}
    <details><summary>Staging dijagnostika</summary><p>Testni UID: <code>{state.uid}</code></p><p>Verzija konfiguracije: {state.revision}; grupa: {state.variant}</p></details>
  </section>;
}
