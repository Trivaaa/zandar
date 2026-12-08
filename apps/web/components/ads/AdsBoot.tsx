"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { adsBuild, bindAdsAnalytics, nativeAds, refreshAds, recoverReward, resetAds, useAds } from "@/lib/ads";
import { getAuthInstance } from "@/lib/auth";

export function AdsBoot() {
  const path = usePathname(); const state = useAds();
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
  return null;
}
