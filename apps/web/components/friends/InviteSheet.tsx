"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { GameId } from "@zandar/shared-types";

import { Avatar } from "@/components/profile/Avatar";
import { Sheet } from "@/components/sheet/Sheet";
import { fetchFriends, type FriendEntry } from "@/lib/friends";
import { createInviteRoom, inviteToRoom } from "@/lib/invites";
import { BELA_DEFAULT_TARGET, TABLE_GAMES, TABLIC_DEFAULT_TARGET, isSeatGame, pickTableGame } from "@/lib/liveGames";
import { roomPath } from "@/lib/routes";
import { readRemiHouse } from "@/lib/remiHouse";
import { sr } from "@/lib/sr";

const PREFS_KEY = "zandar:invite";
type Prefs = { playerCount: 2 | 4; targetScore: 11 | 21; game: GameId };

/** Igra, broj igrača i cilj pamte zadnji izbor (E2). Poker i Raub samo uz prekidač izdanja. */
function readPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<Prefs>;
    return {
      playerCount: raw.playerCount === 2 ? 2 : 4,
      targetScore: raw.targetScore === 11 ? 11 : 21,
      game: pickTableGame(raw.game),
    };
  } catch {
    return { playerCount: 4, targetScore: 21, game: "zandar" };
  }
}

function savePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // pamćenje je udobnost
  }
}

/**
 * E2 „Pozovi na partiju": broj igrača i cilj (samo za novu sobu), prijatelji
 * sa checkboxom (dodirnuti već označen), Pošalji poziv (N). Nova soba → host
 * ide u nju (E3). Iz sobe (`roomId`) samo poziva u postojeću.
 */
export function InviteSheet({
  preselect,
  roomId,
  onShareLink,
  onClose,
}: {
  preselect?: string | undefined;
  roomId?: string | undefined;
  /** F6 (tabla P1): iz lobija, nalog bez prijatelja dobija i dijeljenje linka. */
  onShareLink?: (() => void) | undefined;
  onClose: () => void;
}) {
  const router = useRouter();
  const [friends, setFriends] = useState<FriendEntry[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(preselect ? [preselect] : []));
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchFriends().then(
      (data) => setFriends(data.friends),
      () => setFriends([]),
    );
  }, []);

  const toggle = (id: string) =>
    setChosen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const choose = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  };

  async function send() {
    setBusy(true);
    setError(null);
    try {
      if (roomId) {
        await inviteToRoom(roomId, [...chosen]);
        onClose();
      } else {
        const id = await createInviteRoom({
          profileIds: [...chosen],
          // Bela: uvijek 4 igrača i 1001 (cilj se mijenja na `/create`).
          playerCount: prefs.game === "bela" ? 4 : prefs.playerCount,
          targetScore:
            prefs.game === "bela" ? BELA_DEFAULT_TARGET : prefs.game === "tablic" ? TABLIC_DEFAULT_TARGET : prefs.targetScore,
          ...(prefs.game !== "zandar" ? { game: prefs.game } : {}),
          ...(prefs.game === "remi" ? { remiHouse: readRemiHouse("table") } : {}),
        });
        onClose();
        router.push(roomPath(id));
      }
    } catch {
      setError(sr.account.genericError);
      setBusy(false);
    }
  }

  const segment = <T extends number>(value: T, current: T, onPick: () => void) => (
    <button
      key={value}
      type="button"
      className="invite__seg"
      aria-pressed={value === current}
      onClick={onPick}
    >
      {value}
    </button>
  );

  return (
    <Sheet
      title={sr.invite.title}
      // F6: bez prijatelja nema šta da se otkaže — „Zatvori", kao na tabli P1.
      closeLabel={friends?.length === 0 ? sr.invite.close : sr.account.cancel}
      onClose={onClose}
    >
      {roomId ? null : (
        <div className="invite__options">
          {TABLE_GAMES.length > 1 ? (
            <div className="invite__segs" role="group" aria-label={sr.create.game}>
              {TABLE_GAMES.map((g) => (
                <button
                  key={g}
                  type="button"
                  className="invite__seg"
                  aria-pressed={prefs.game === g}
                  onClick={() => choose({ game: g })}
                >
                  {sr.games[g].name}
                </button>
              ))}
            </div>
          ) : null}
          <span className="invite__label">{sr.invite.options}</span>
          <div className="invite__segs" role="group" aria-label={sr.invite.options}>
            {prefs.game === "bela" ? null : segment(2, prefs.playerCount, () => choose({ playerCount: 2 }))}
            {segment(4, prefs.game === "bela" ? 4 : prefs.playerCount, () => choose({ playerCount: 4 }))}
            {isSeatGame(prefs.game) || prefs.game === "bela" || prefs.game === "tablic" ? null : (
              <>
                <span className="invite__gap" aria-hidden="true" />
                {segment(11, prefs.targetScore, () => choose({ targetScore: 11 }))}
                {segment(21, prefs.targetScore, () => choose({ targetScore: 21 }))}
              </>
            )}
          </div>
        </div>
      )}
      {friends === null ? (
        <span className="skeleton profile__skel-row" />
      ) : friends.length === 0 ? (
        // F6: bez prijatelja list ne vodi u prazno — dodaj nekoga ili pošalji link.
        <>
          <p className="sheet__note">
            <strong>{sr.friends.emptyTitle}</strong>
          </p>
          <p className="sheet__note sheet__note--muted">
            {sr.friends.emptyBody}
            {onShareLink ? ` ${sr.invite.emptyLink}` : ""}
          </p>
          <button
            type="button"
            className="home__cta sheet__btn"
            onClick={() => {
              onClose();
              router.push("/prijatelji/dodaj");
            }}
          >
            {sr.friends.addFriend}
          </button>
          {onShareLink ? (
            <button
              type="button"
              className="home__friends sheet__btn"
              onClick={() => {
                onClose();
                onShareLink();
              }}
            >
              {sr.invite.linkInstead}
            </button>
          ) : null}
        </>
      ) : (
        <div className="invite__list">
          {friends.map((f) => (
            <label key={f.profileId} className="friends__row invite__friend">
              <input
                type="checkbox"
                className="invite__check"
                checked={chosen.has(f.profileId)}
                onChange={() => toggle(f.profileId)}
              />
              {f.avatar ? (
                <Avatar id={f.avatar} />
              ) : (
                <span className="friends__letter" aria-hidden="true">
                  {f.nickname.charAt(0).toLocaleUpperCase("sr-Latn")}
                </span>
              )}
              <span className="friends__name">{f.nickname}</span>
            </label>
          ))}
        </div>
      )}
      {friends?.length === 0 ? null : (
        <button
          type="button"
          className="home__cta sheet__btn"
          disabled={chosen.size === 0 || busy}
          aria-busy={busy}
          onClick={() => void send()}
        >
          {sr.invite.send(chosen.size)}
        </button>
      )}
      {error ? (
        <p className="acct__error" role="status">
          {error}
        </p>
      ) : null}
    </Sheet>
  );
}
