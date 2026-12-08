"use client";

import { useEffect, useRef, useState } from "react";
import { isNative } from "@/lib/platform";

/** Koliko slika stoji poslije nativnog splasha (odsjaj traje unutar toga). */
const HOLD_MS = 1500;
const HOLD_REDUCED_MS = 600;
/** Mora biti >= trajanju `.app-splash` prelaza u felt.css. */
const FADE_MS = 450;

/**
 * Ekran pri pokretanju aplikacije: ista slika kao nativni splash
 * (`android/.../splash.png`, `scripts/build-splash.mjs`), preko nje zlatni
 * odsjaj kroz karte i natpis, pa nestaje.
 *
 * Nativni splash (Android 12+ crta samo ikonu na boji sukna) drži se dok ova
 * slika nije dekodirana, pa ga skidamo mi — prelaz je bez praznog ekrana.
 * `launchShowDuration` u capacitor.config.ts je samo osigurač.
 *
 * Samo aplikacija: `isNative` je build konstanta, web bundle ovo ne nosi.
 * Sloj je u izvezenom HTML-u (statički export), pa se crta već prvim frejmom.
 */
export function AppSplash() {
  const [phase, setPhase] = useState<"show" | "play" | "out" | "gone">("show");
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!isNative) return;
    let cancelled = false;
    const timers: number[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const start = () => {
      if (cancelled) return;
      // Plugin odmah u istom izrazu — Capacitor proxy ne smije kroz await kao vrijednost.
      void import("@capacitor/splash-screen")
        .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 250 }))
        .catch(() => {});
      setPhase("play");
      timers.push(
        window.setTimeout(() => setPhase("out"), reduced ? HOLD_REDUCED_MS : HOLD_MS),
        window.setTimeout(() => setPhase("gone"), (reduced ? HOLD_REDUCED_MS : HOLD_MS) + FADE_MS),
      );
    };

    const img = imgRef.current;
    if (!img || (img.complete && img.naturalWidth > 0)) start();
    else img.decode().then(start, start);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  if (!isNative || phase === "gone") return null;

  return (
    <div className="app-splash" data-phase={phase} aria-hidden="true">
      <div className="app-splash__art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imgRef} className="app-splash__img" src="/splash/splash.webp" alt="" />
        <div className="app-splash__glow" />
        <div className="app-splash__shine">
          <div className="app-splash__band" />
        </div>
      </div>
    </div>
  );
}
