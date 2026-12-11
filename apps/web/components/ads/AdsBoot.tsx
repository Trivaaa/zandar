"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { adsBuild, bindAdsAnalytics, nativeAds, refreshAds, recoverReward, resetAds, useAdTransition, useAds } from "@/lib/ads";
import { sr } from "@/lib/sr";
import { getAuthInstance } from "@/lib/auth";

export function AdsBoot() {
  const path = usePathname(); const state = useAds(); const transition = useAdTransition();
  useEffect(() => {
    if (!adsBuild) return;
    let stopped = false; let unbind: (() => void) | undefined;
    const unbindAnalytics = bindAdsAnalytics();
    // Pozadina samo sakrije baner: učitana reklama važi 55 min, a ranije ju je
    // svaki odlazak u pozadinu bacao (1.6.0: 403 zahtjeva na 35 prikaza).
    const refresh = () => { if (document.visibilityState === "visible") void refreshAds().then(recoverReward); else void nativeAds.banner({ visible: false }).catch(() => {}); };
    void getAuthInstance().then(async auth => {
      if (!auth || stopped) return;
      const { onAuthStateChanged } = await import("@firebase/auth");
      if (stopped) return;
      unbind = onAuthStateChanged(auth, () => { resetAds(); refresh(); });
    });
    refresh();
    const poll = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { stopped = true; unbind?.(); unbindAnalytics(); clearInterval(poll); document.removeEventListener("visibilitychange", refresh); resetAds(); };
  }, []);
  useEffect(() => {
    if (!adsBuild) return;
    void nativeAds.banner({ visible: false }).catch(() => {});
    if (!path.startsWith("/room")) void refreshAds();
  }, [path]);
  useEffect(() => {
    if (!adsBuild) return;
    const apply = () => {
      const e = state?.entitlements;
      document.body.dataset.adsTheme = e?.selectedTheme && e.themeUntil > Date.now() ? "aurora" : "";
      document.body.dataset.adsFrame = e?.selectedFrame === "gold" && e.goldFrame ? "gold" : e?.selectedFrame === "reward" && e.frameUntil > Date.now() ? "reward" : "";
    };
    apply(); const timer = setInterval(apply, 1000);
    return () => { clearInterval(timer); delete document.body.dataset.adsTheme; delete document.body.dataset.adsFrame; };
  }, [state]);
  if (!transition) return null;
  // Guta dodire dok oglas ne krene: bez ovoga je drugi tap na „Novi sto" padao na oglas.
  return (
    <div className="ads-transition" role="status" aria-live="polite" onPointerDown={e => e.preventDefault()}>
      <p className="ads-transition__title">{sr.adTransition.title}</p>
      <p className="ads-transition__sub">{sr.adTransition.sub}</p>
    </div>
  );
}
