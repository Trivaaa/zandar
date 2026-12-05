"use client";
import { useEffect, useRef } from "react";
import { adsBuild, nativeAds, placementEnabled, useAds } from "@/lib/ads";

/** Separate from controls. Never anchors to navigation; partially visible slots show nothing. */
export function InlineAd({ placement }: { placement: "BN-01A" | "BN-01B" }) {
  const state = useAds(); const slot = useRef<HTMLDivElement>(null);
  const enabled = adsBuild && !!state?.placements[placement];
  useEffect(() => {
    if (!enabled) return;
    let lastMovement = Date.now(), last = "", stopped = false;
    const hide = () => { lastMovement = Date.now(); void nativeAds.banner({ visible: false }).catch(() => {}); };
    const update = () => {
      const el = slot.current; if (!el || stopped) return;
      const r = el.getBoundingClientRect();
      const geometry = `${r.x},${r.y},${r.width},${r.height},${window.innerHeight}`;
      if (geometry !== last) { last = geometry; hide(); return; }
      const covered = [[r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1], [r.left + r.width / 2, r.top + r.height / 2]].some(([x, y]) => !el.contains(document.elementFromPoint(x!, y!)));
      const visible = document.visibilityState === "visible" && window.location.pathname === "/" && placementEnabled(placement) && Date.now() - lastMovement > 250 && r.top >= 24 && r.bottom < innerHeight - 90 && !covered;
      void nativeAds.banner({ visible, viewport: innerWidth, x: r.x, y: r.y, width: r.width, height: r.height }).catch(() => {});
    };
    const timer = setInterval(update, 120);
    window.addEventListener("scroll", hide, true); window.addEventListener("touchstart", hide, true); window.addEventListener("resize", hide);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener("scroll", hide, true); window.removeEventListener("touchstart", hide, true); window.removeEventListener("resize", hide); hide(); };
  }, [enabled, placement]);
  if (!enabled) return null;
  return <div className="ads-inline" aria-label="Oglas"><span>Oglas · test</span><div ref={slot} className="ads-inline__slot" /></div>;
}
