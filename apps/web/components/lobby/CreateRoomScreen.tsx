"use client";

import type { ReactNode } from "react";
import type { GameId, TableTheme } from "@zandar/shared-types";

import { TableSetupFields } from "@/components/lobby/TableSetupFields";
import { BELA_TARGETS, RAUB_TARGETS, TABLE_GAMES, TABLIC_TARGETS, isSeatGame } from "@/lib/liveGames";
import { isNative } from "@/lib/platform";
import { sr } from "@/lib/sr";

export type CreateRoomScreenProps = {
  /** Polja samo jedne igre (Remi: kućna pravila). */
  extra?: ReactNode;
  displayName: string;
  onDisplayName: (value: string) => void;
  playerCount: 2 | 3 | 4;
  onPlayerCount: (n: 2 | 3 | 4) => void;
  targetScore: number;
  onTargetScore: (n: number) => void;
  onCreate: () => void;
  onBack: () => void;
  loading: boolean;
  error?: string | undefined;
  /** Podloga stola. Bez `onTableTheme` red se ne crta. */
  tableTheme?: TableTheme | undefined;
  onTableTheme?: ((theme: TableTheme) => void) | undefined;
  /** Ponuđene veličine stola. Brza igra nudi samo 2 i 4. */
  counts?: readonly (2 | 3 | 4)[] | undefined;
  /** Naslov i natpisi. Isti ekran služi i brzoj igri (`sr.quickSetup`). */
  copy?: CreateRoomCopy | undefined;
  /** Igra za stolom. Bez `onGame` red izbora igre se ne crta (samo Žandar). */
  game?: GameId | undefined;
  onGame?: ((game: GameId) => void) | undefined;
  className?: string | undefined;
};

const GAME_CHOICES: readonly GameId[] = TABLE_GAMES;

export type CreateRoomCopy = {
  title: string;
  players: string;
  target: string;
  submit: string;
  submitting: string;
};

const DEFAULT_COUNTS: readonly (2 | 3 | 4)[] = [2, 3, 4];

/**
 * Set up a table: a private room, or a public one for quick play (`copy` +
 * `counts`). Presentation only: no routing, no storage, no timers.
 * The player count is a segmented control, never a dropdown.
 */
export function CreateRoomScreen({
  displayName,
  onDisplayName,
  playerCount,
  onPlayerCount,
  targetScore,
  onTargetScore,
  tableTheme,
  onTableTheme,
  onCreate,
  onBack,
  loading,
  error,
  counts = DEFAULT_COUNTS,
  copy = sr.create,
  game = "zandar",
  onGame,
  extra,
  className = "",
}: CreateRoomScreenProps) {
  const ctaDisabled = loading || displayName.trim() === "";

  return (
    <div className={`screen create ${className}`}>
      <header className="create__head">
        <h1 className="create__title font-display text-2xl">{copy.title}</h1>
      </header>

      <div className="create__form">
        <div className="create__field">
          <label className="create__label font-sans text-sm" htmlFor="create-name">
            {sr.create.name}
          </label>
          <input
            id="create-name"
            className="create__input font-sans text-base"
            type="text"
            inputMode="text"
            autoComplete="nickname"
            placeholder={sr.create.namePlaceholder}
            value={displayName}
            onChange={(e) => onDisplayName(e.target.value)}
          />
        </div>

        {onGame && (
          <div className="create__field">
            <span className="create__label font-sans text-sm">{sr.create.game}</span>
            <div className="create__segmented" role="radiogroup" aria-label={sr.create.game}>
              {GAME_CHOICES.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={game === g}
                  className="create__option font-display text-base"
                  data-selected={game === g}
                  onClick={() => onGame(g)}
                >
                  {sr.games[g].name}
                </button>
              ))}
            </div>
          </div>
        )}

        <TableSetupFields
          // Raub bira 11 / 21 samo na webu (odluka 34); aplikacija ostaje kakva jeste.
          showTarget={!isSeatGame(game) || (game === "raub" && !isNative)}
          {...(game === "bela"
            ? { targets: BELA_TARGETS }
            : game === "raub"
              ? { targets: RAUB_TARGETS }
              : game === "tablic"
                ? { targets: TABLIC_TARGETS }
                : {})}
          playerCount={playerCount}
          onPlayerCount={onPlayerCount}
          targetScore={targetScore}
          onTargetScore={onTargetScore}
          tableTheme={tableTheme}
          onTableTheme={onTableTheme}
          counts={counts}
          playersLabel={copy.players}
          targetLabel={game === "raub" ? sr.create.raubStart : copy.target}
        />
        {extra}

        <button
          type="button"
          className="create__cta font-display text-xl"
          onClick={onCreate}
          disabled={ctaDisabled}
          data-disabled={ctaDisabled}
        >
          {loading ? copy.submitting : copy.submit}
        </button>

        <p className="create__error font-sans text-base" data-empty={!error} role="status">
          {error ?? ""}
        </p>

        <button type="button" className="create__back font-sans text-base" onClick={onBack}>
          {sr.back}
        </button>
      </div>
    </div>
  );
}
