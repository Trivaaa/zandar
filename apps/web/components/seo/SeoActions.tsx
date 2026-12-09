"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { GameId } from "@zandar/shared-types";
import { gameGuidePlayPath } from "@/lib/routes";
import { sr } from "@/lib/sr";
import { track } from "@/lib/track";
import { navigationType, seoEntry } from "@/lib/seoAttribution";

export function SeoActions({ game, path }: { game: GameId; path: string }) {
  return <div className="flex flex-wrap gap-3">
    <Link prefetch={false} href={gameGuidePlayPath(game)}
      onClick={() => track("seo_cta_clicked", { game, path, action: "quick_play" })}
      className="inline-flex min-h-12 items-center justify-center rounded-token-md bg-accent px-6 py-3 font-bold text-accent-contrast active:opacity-80">
      Igraj {sr.games[game].name}
    </Link>
    <Link prefetch={false} href={`/create?game=${game}`}
      onClick={() => track("seo_cta_clicked", { game, path, action: "private_room" })}
      className="inline-flex min-h-12 items-center justify-center rounded-token-md border border-white/30 px-5 py-3 font-bold active:bg-white/10">
      Napravi privatni sto
    </Link>
  </div>;
}

// One entry event per document, including back/forward SPA navigation.
let entryTracked = false;

export function SeoPageView({ game, path }: { game: GameId; path: string }) {
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current === path) return;
    seen.current = path;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const entryUrl = navigation?.name ?? window.location.href;
    const firstPage = !entryTracked && new URL(entryUrl).pathname.replace(/\/$/, "") === path;
    if (firstPage) entryTracked = true;
    const { isEntry, source } = seoEntry(firstPage, entryUrl, document.referrer);
    track("seo_page_viewed", {
      game, path, is_entry: isEntry, entry_source: source,
      navigation_type: firstPage ? navigationType(navigation?.type) : "client",
    });
  }, [game, path]);
  return null;
}
