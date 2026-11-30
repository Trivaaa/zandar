"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { isNative } from "./platform";
import { lockNativeLandscape, unlockNativeOrientation } from "./orientation";
import type { RemiStage } from "./remiLayout";

/** Desktop: sto ne raste preko ovoga. */
const MAX_W = 1280;
const MAX_H = 720;

/**
 * Na Androidu je izrez sa strane rupa kamere (mala), pa ruka i pozadina stola
 * idu skoro do ivice; iPhone ima visok izrez i zadržava cijelu uvlaku.
 */
const edgeInset = (safe: number) => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? safe : Math.min(safe, 10));

/** Do prvog mjerenja. */
const INITIAL: RemiStage = { w: 780, h: 360, safeL: 0, safeR: 0, safeB: 0 };

type LockableOrientation = ScreenOrientation & { lock?: (o: "landscape") => Promise<void> };

function insets(): { l: number; r: number; b: number } {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return out;
}

/**
 * Pozornica Remija: veličina, uvlake i položaj ekrana (P-22). U aplikaciji se
 * ekran zaključa položeno dok je sto otvoren i vrati na izlasku; na webu se
 * traži pun ekran tek na dodir (pregledač ga bez dodira ne da), a dok je telefon
 * uspravan stoji „Okreni telefon".
 */
export function useRemiStage(noRotate: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<RemiStage>(INITIAL);
  const [portrait, setPortrait] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const i = insets();
      const w = Math.min(el.clientWidth, MAX_W);
      const h = Math.min(el.clientHeight, MAX_H);
      const full = el.clientWidth <= MAX_W;
      setPortrait(!noRotate && el.clientHeight > el.clientWidth);
      setStage((s) => {
        const safeL = full ? i.l : 0;
        const safeR = full ? i.r : 0;
        const next = { w, h, safeL, safeR, safeB: i.b, handL: edgeInset(safeL), handR: edgeInset(safeR) };
        return (Object.keys(next) as (keyof typeof next)[]).every((key) => s[key] === next[key]) ? s : next;
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [noRotate]);

  useEffect(() => {
    if (noRotate || !isNative) return;
    void lockNativeLandscape();
    return () => void unlockNativeOrientation();
  }, [noRotate]);

  // Web: pun ekran koji smo mi tražili se gasi na izlasku sa stola.
  const mine = useRef(false);
  useEffect(
    () => () => {
      if (mine.current && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );
  const requestLandscape = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
      mine.current = true;
      await (screen.orientation as LockableOrientation).lock?.("landscape");
    } catch {
      // iPhone i stariji pregledači: ostaje uputstvo „Okreni telefon"
    }
  }, []);

  const canRequest =
    !isNative && typeof document !== "undefined" && typeof document.documentElement.requestFullscreen === "function";
  return { ref, stage, measured: stage !== INITIAL, portrait, requestLandscape: canRequest ? () => void requestLandscape() : null };
}
