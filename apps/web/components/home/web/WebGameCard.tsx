"use client";

import { TutorialInfoButton } from "@/components/home/TutorialInfoButton";
import { BetaTag } from "@/components/home/BetaTag";
import { PlayingCard } from "@/components/felt/PlayingCard";
import { HomeActions } from "@/components/home/HomeActions";
import type { GameBadge, GameConfig } from "@/lib/games";
import { sr } from "@/lib/sr";
import { useSeenOnce } from "@/lib/useSeenOnce";

const badgeText: Record<Exclude<GameBadge, null>, string> = {
  pinned: sr.home.pinned,
  last: sr.home.lastPlayed,
  new: sr.home.isNew,
};

/** Mala lepeza od tri karte igre — kartica (W1/W2) i red u listu W4. */
export function GameFan({ game, className }: { game: GameConfig; className: string }) {
  return (
    <span className={className} aria-hidden="true">
      {game.listCards.map((face, i) => (
        <span key={`${face.rank}${face.suit}`} className="web-fan__slot" style={{ "--i": i } as React.CSSProperties}>
          <PlayingCard card={{ id: `web-${game.slug}-${face.rank}-${face.suit}`, ...face }} size="sm" deck={game.deck} />
        </span>
      ))}
    </span>
  );
}

/** Artwork opens quick play; sibling actions also offer a private table. */
export function WebGameCard({
  game,
  badge,
  loading,
  disabled,
  error,
  onPlay,
  onCreate,
  hints = false,
  onSeen,
  onInfo,
  note,
}: {
  game: GameConfig;
  badge: GameBadge;
  /** Red lige na Raub kartici (discovery §3.3). */
  note?: string | null | undefined;
  /** Upravo se traži sto za ovu igru. */
  loading: boolean;
  disabled: boolean;
  /** Greška traženja za ovu igru — stoji umjesto podnaslova. */
  error?: string | undefined;
  onPlay: () => void;
  onCreate: () => void;
  onInfo?: (() => void) | undefined;
  hints?: boolean;
  /** Kartica je stvarno viđena (lažna vrata: analitika). Jednom po prikazu. */
  onSeen?: (() => void) | undefined;
}) {
  const name = sr.games[game.slug].name;
  // Najavljena igra ne smije izgledati kao da se igra odmah.
  const door = game.status === "door";
  const ref = useSeenOnce<HTMLLIElement>(onSeen);
  return (
    <li ref={ref} className="web-card" data-tint={game.tint}>
      <div className="web-card__hit">
      {onInfo && game.status === "live" ? <TutorialInfoButton name={name} disabled={disabled} onOpen={onInfo} /> : null}
      <button
        type="button"
        className="web-card__art-button"
        onClick={onPlay}
        disabled={disabled}
        aria-busy={loading}
        aria-label={door ? sr.home.notifyFor(name) : sr.home.playGame(name)}
      >
        <span className="web-card__art">
          <GameFan game={game} className="web-card__fan" />
          <span className="web-card__text">
            <span className="web-card__name">
              {name}
              <BetaTag game={game} />
              {badge ? (
                <span className="web-card__tag" data-badge={badge}>
                  {badgeText[badge]}
                </span>
              ) : null}
            </span>
            <span className="web-card__sub" data-error={Boolean(error)} role="status">
              {error ?? (door ? sr.homeWeb.doorSub : sr.homeWeb.sub[game.slug])}
            </span>
            {note && !error ? <span className="web-card__league">{note}</span> : null}
          </span>
        </span>
      </button>
      <HomeActions game={game} hints={hints} loading={loading} disabled={disabled}
        onPlay={onPlay} onCreate={onCreate} />
      </div>
    </li>
  );
}
