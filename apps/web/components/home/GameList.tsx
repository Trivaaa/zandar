"use client";
import { Fragment } from "react";
import { InlineAd } from "@/components/ads/InlineAd";
import { adsBuild, useAds } from "@/lib/ads";

import { BetaTag } from "@/components/home/BetaTag";
import { PlayingCard } from "@/components/felt/PlayingCard";
import { ArrowRightIcon, FriendsIcon } from "@/components/icons";
import type { GameBadge, GameConfig } from "@/lib/games";
import { sr } from "@/lib/sr";
import { useSeenOnce } from "@/lib/useSeenOnce";

export type GameListItem = { game: GameConfig; badge: GameBadge };

const badgeText: Record<Exclude<GameBadge, null>, string> = {
  pinned: sr.home.pinned,
  last: sr.home.lastPlayed,
  new: sr.home.isNew,
};

/**
 * Početna sa više živih igara — tabla „UI · Početna — opcija 1 Lista" (K1):
 * svaka igra svoja kartica u boji igre, obje radnje uvijek vidljive. Redoslijed
 * daje host (zakačena → zadnje igrana → ostale). Samo prikaz.
 */
export function GameList({
  items,
  compact = false,
  loadingSlug,
  error,
  onPlay,
  onCreate,
  onSeen,
}: {
  items: readonly GameListItem[];
  /**
   * Iznad je traka „Vrati se za sto" (V1): slika niža (58 px), bez oznake
   * „ZADNJE IGRANO", da sve i dalje stane bez skrolanja.
   */
  compact?: boolean;
  /** Igra za koju se upravo traži sto (dugme pokazuje „Tražim sto..."). */
  loadingSlug: string | null;
  /** Greška zadnjeg traženja — stoji na kartici igre koja je tražena. */
  error?: string | undefined;
  onPlay: (game: GameConfig) => void;
  onCreate: (game: GameConfig) => void;
  /** Kartica je stvarno viđena (lažna vrata: analitika). Jednom po prikazu. */
  onSeen?: ((game: GameConfig) => void) | undefined;
}) {
  const busy = loadingSlug !== null && !error;
  const ads = useAds();
  return (
    <ul className="home-list" data-compact={compact || undefined}>
      {items.map(({ game, badge }, index) => {
        const name = sr.games[game.slug].name;
        const mine = loadingSlug === game.slug;
        return (
          <Fragment key={game.slug}>
          <SeenLi key={game.slug} className="home-list__card" tint={game.tint} onSeen={onSeen ? () => onSeen(game) : undefined}>
            <div className="home-list__art">
              {/* Greška traženja ima prednost nad oznakom: tekst raste nagore. */}
              {badge && !compact && !(mine && error) ? (
                <span className="home-list__tag" data-badge={badge}>
                  {badgeText[badge]}
                </span>
              ) : null}
              <span className="home-list__cards" aria-hidden="true">
                {game.listCards.map((face, i) => (
                  <span
                    key={`${face.rank}${face.suit}`}
                    className="home-list__card-slot"
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    <PlayingCard card={{ id: `list-${game.slug}-${face.rank}-${face.suit}`, ...face }} size="sm" deck={game.deck} />
                  </span>
                ))}
              </span>
              <div className="home-list__text">
                <h2 className="home-list__name">
                  {name}
                  <BetaTag game={game} />
                </h2>
                <p className="home-list__sub" data-error={mine && Boolean(error)} role="status">
                  {mine && error ? error : sr.home.listSub[game.slug]}
                </p>
              </div>
            </div>
            <div className="home-list__actions">
              <button
                type="button"
                className="home-list__play"
                onClick={() => onPlay(game)}
                disabled={busy}
                aria-busy={mine && busy}
                aria-label={sr.home.playGame(name)}
              >
                {mine && busy ? sr.home.playLoading : sr.home.play}
                {mine && busy ? null : <ArrowRightIcon className="home-list__icon" />}
              </button>
              <button
                type="button"
                className="home-list__create"
                onClick={() => onCreate(game)}
                aria-label={sr.home.createGame(name)}
              >
                <FriendsIcon className="home-list__icon" />
                {sr.home.create}
              </button>
            </div>
          </SeenLi>
          {index === 1 && items.length > 2 && adsBuild && ads?.placements["BN-01B"] ? <li><InlineAd placement="BN-01B" /></li> : null}
          </Fragment>
        );
      })}
      {adsBuild && ads?.placements["BN-01A"] ? <li><InlineAd placement="BN-01A" /></li> : null}
    </ul>
  );
}

/** `<li>` koji javi kad je viđen; bez `onSeen` je običan red. */
function SeenLi({
  className,
  tint,
  onSeen,
  children,
}: {
  className: string;
  tint: string;
  onSeen: (() => void) | undefined;
  children: React.ReactNode;
}) {
  const ref = useSeenOnce<HTMLLIElement>(onSeen);
  return (
    <li ref={ref} className={className} data-tint={tint}>
      {children}
    </li>
  );
}
