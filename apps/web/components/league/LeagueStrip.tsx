"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { ArrowRightIcon, TrophyIcon } from "@/components/icons";
import { useLeague } from "@/lib/league";
import { stripView } from "@/lib/leagueView";
import { track } from "@/lib/track";

import { useLeagueJoin } from "./useLeagueJoin";

/**
 * Traka lige na početnoj (discovery §3.2) — web i aplikacija, ispod „Vrati se
 * za sto". Stanje bira server (`/api/league/current` + `/me`); bez lige i bez
 * istorije traka se ne crta. „Pridruži se" i „Prijavi se" idu kroz isti tok
 * kao na `/liga`, ostalo vodi na stranicu lige.
 */
export function LeagueStrip({ onPlay }: { onPlay: () => void }) {
  const router = useRouter();
  const { state } = useLeague();
  // „Sada" po prikazu: render mora biti čist, a tekst „još 3 dana" ne mora biti tačan u sekundu.
  const [now] = useState(() => Date.now());
  const view = state ? stripView(state.board, state.me, now) : null;
  const join = useLeagueJoin({ endsAt: state?.board.league?.endsAt, onPlay });
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!view || !state || seen.current === view.kind) return;
    seen.current = view.kind;
    track("league_viewed", { surface: "home_strip", state: state.board.status, participant: !!state.me?.entry });
  }, [view, state]);

  if (!view) return join.layer;

  const open = () => {
    if (view.target === "join") join.start("join");
    else if (view.target === "signup") join.start("signup");
    else router.push("/liga");
  };

  return (
    <>
      <div className="lg-strip" data-kind={view.kind}>
        <button type="button" className="lg-strip__main" onClick={() => router.push("/liga")} aria-label={`${view.title}. ${view.detail}`}>
          <span className="lg-strip__icon" aria-hidden="true">
            <TrophyIcon className="lg-strip__trophy" />
          </span>
          <span className="lg-strip__text">
            <span className="lg-strip__title">{view.title}</span>
            <span className="lg-strip__detail">{view.detail}</span>
          </span>
          {!view.cta ? <ArrowRightIcon className="lg-strip__arrow" /> : null}
        </button>
        {view.cta ? (
          <button type="button" className="lg-strip__cta" onClick={open}>
            {view.cta}
          </button>
        ) : null}
      </div>
      {join.error ? (
        <p className="lg-strip__error" role="status">
          {join.error}
        </p>
      ) : null}
      {join.layer}
    </>
  );
}
