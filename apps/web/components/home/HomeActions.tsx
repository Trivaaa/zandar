"use client";
import type { GameConfig } from "@/lib/games";
import { sr } from "@/lib/sr";

/** Explain the choices only on the first card, on both web and mobile. */
export function HomeActions({ game, hints = false, loading, disabled, onPlay, onCreate }: {
  game: GameConfig; hints?: boolean; loading: boolean; disabled: boolean;
  onPlay: () => void; onCreate: () => void;
}) {
  const name = sr.games[game.slug].name;
  const door = game.status === "door";
  return (
    <div className="home-actions" data-hints={hints || undefined}>
      <button type="button" className="home-actions__play" onClick={onPlay}
        disabled={disabled} aria-busy={loading}
        aria-label={door ? sr.home.notifyFor(name) : sr.home.playGame(name)}>
        <span>{loading ? sr.home.playLoading : door ? sr.homeWeb.doorPlay : sr.home.play}</span>
        {hints && !door ? <small>{sr.home.playSub}</small> : null}
      </button>
      {!door ? (
        <button type="button" className="home-actions__create" onClick={onCreate}
          disabled={disabled} aria-label={sr.home.createGame(name)}>
          <span>{sr.home.create}</span>
          {hints ? <small>{sr.home.createSub}</small> : null}
        </button>
      ) : null}
    </div>
  );
}
