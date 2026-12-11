"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { GameId, PublicPlayer } from "@zandar/shared-types";

import { autoClaimNickname } from "@/components/friends/autoNickname";
import type { NicknameAskReason } from "@/lib/nicknameAuto";
import { NicknameSheet } from "@/components/friends/NicknameSheet";
import { PokerAvatar } from "@/components/poker/PokerParts";
import { usePlayerInfo } from "@/components/profile/PlayerInfo";
import { getAuthInstance } from "@/lib/auth";
import { matchModeOf, offerAction, offerTargets, orderSides, type OfferSide } from "@/lib/friendOffer";
import { acceptFriendRequest, fetchRelations, sendFriendRequest, type Relation } from "@/lib/friends";
import { fetchMe, peekMe } from "@/lib/profile";
import { sr } from "@/lib/sr";
import { track } from "@/lib/track";

/** V3: poruka iznad dugmadi traje 2,5 s. */
const MESSAGE_MS = 2500;

type Mode = "quick" | "host" | "guest";

export type FriendOffer = {
  /** Dugme ili stanje u redu igrača (`null` = ništa: ti, bez profila, blokiran). */
  action: (player: PublicPlayer | undefined) => ReactNode;
  /** Mali red ispod imena: „želi da budete prijatelji" / „Nije poslato". */
  sub: (player: PublicPlayer | undefined) => ReactNode;
  /** Slika igrača; sa profilom je dugme koje otvara tuđi profil. */
  avatar: (player: PublicPlayer | undefined) => ReactNode;
  /** Poruka iznad dugmadi (V3) — `role="status"`, uvijek u DOM-u. */
  status: ReactNode;
  /** List za nadimak (R4) i tuđi profil — renderovati jednom, bilo gdje. */
  layer: ReactNode;
};

/** Da li uopšte postoji prijavljen korisnik — bez pravljenja gosta (`authed` bi ga napravio). */
async function hasUser(): Promise<boolean> {
  const auth = await getAuthInstance();
  if (!auth) return false;
  await auth.authStateReady();
  return auth.currentUser !== null;
}

/**
 * SPEC_PRIJATELJI_SA_STOLA R3/R4 — „Dodaj" u rezultatu na kraju partije, u
 * svih šest igara. Odluka je SAMO po `profileId` (HARD RULE 3/5): gost bez
 * nadimka i bot nemaju ni dugme ni tekst.
 *
 * `active` = ekran kraja PARTIJE koja je odigrana (ne ruka, ne prekid).
 */
export function useFriendOffer({
  game,
  mode,
  players,
  myPlayerId,
  active,
}: {
  game: GameId;
  mode: Mode;
  players: ReadonlyArray<PublicPlayer | undefined>;
  myPlayerId: string;
  active: boolean;
}): FriendOffer {
  const targets = useMemo(() => offerTargets(players, myPlayerId), [players, myPlayerId]);
  const targetsKey = targets.join(",");
  const [relations, setRelations] = useState<Record<string, Relation>>({});
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [sheetFor, setSheetFor] = useState<{
    profileId: string;
    name: string;
    reason?: NicknameAskReason | undefined;
    suggestions: string[];
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const tracked = useRef(false);

  // Odnosi jednim pozivom; gledalac bez nadimka ih nema, pa ne pita.
  useEffect(() => {
    if (!active || targetsKey === "") return;
    let cancelled = false;
    void (async () => {
      let hasProfile = false;
      try {
        if (await hasUser()) {
          const me = peekMe() ?? (await fetchMe());
          hasProfile = Boolean(me.nickname);
        }
      } catch {
        // Bez profila: dugmad ostaju „Dodaj", list nadimka radi i bez ovoga.
      }
      if (cancelled) return;
      if (!tracked.current) {
        tracked.current = true;
        track("friend_offer_viewed", {
          game,
          mode: matchModeOf(mode),
          eligible_count: targetsKey.split(",").length,
          viewer_has_profile: hasProfile,
        });
      }
      if (!hasProfile) return;
      try {
        const next = await fetchRelations(targetsKey.split(","));
        if (!cancelled) setRelations((prev) => ({ ...prev, ...next }));
      } catch {
        // Do odgovora (i bez njega) dugme kaže „Dodaj"; server odbija duplikat.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, targetsKey, game, mode, reload]);

  useEffect(() => {
    if (message === null) return;
    const t = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);

  const mark = useCallback((profileId: string, on: boolean) => {
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(profileId);
      else next.delete(profileId);
      return next;
    });
  }, []);
  const markFailed = useCallback((profileId: string, on: boolean) => {
    setFailed((prev) => {
      if (prev.has(profileId) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(profileId);
      else next.delete(profileId);
      return next;
    });
  }, []);

  const send = useCallback(
    async (profileId: string, name: string, claimed?: string) => {
      mark(profileId, true);
      markFailed(profileId, false);
      try {
        const relation = await sendFriendRequest(profileId, { source: "match_end", game });
        setRelations((prev) => ({ ...prev, [profileId]: relation }));
        setMessage(
          relation === "friends"
            ? sr.friends.offer.acceptedToast(name)
            : claimed
              ? sr.friends.offer.claimedToast(claimed, name)
              : sr.friends.offer.sentToast(name),
        );
      } catch {
        markFailed(profileId, true);
      } finally {
        mark(profileId, false);
      }
    },
    [game, mark, markFailed],
  );

  const add = useCallback(
    async (profileId: string, name: string) => {
      let hasProfile = Boolean(peekMe()?.nickname);
      if (!hasProfile) {
        try {
          if (await hasUser()) hasProfile = Boolean((await fetchMe()).nickname);
        } catch {
          hasProfile = false;
        }
      }
      if (!hasProfile) {
        // R4: gost bez nadimka. Ime za stolom postaje nadimak bez pitanja;
        // list (pa zahtjev u istom koraku) samo kad to ne prođe.
        mark(profileId, true);
        const claimed = await autoClaimNickname("match_end");
        mark(profileId, false);
        if (claimed.kind === "saved") {
          await send(profileId, name, claimed.me.nickname ?? undefined);
        } else {
          setSheetFor({ profileId, name, reason: claimed.reason, suggestions: claimed.suggestions });
        }
        return;
      }
      await send(profileId, name);
    },
    [mark, send],
  );

  const accept = useCallback(
    async (profileId: string, name: string) => {
      mark(profileId, true);
      markFailed(profileId, false);
      try {
        const relation = await acceptFriendRequest(profileId);
        setRelations((prev) => ({ ...prev, [profileId]: relation }));
        setMessage(sr.friends.offer.acceptedToast(name));
      } catch {
        markFailed(profileId, true);
      } finally {
        mark(profileId, false);
      }
    },
    [mark, markFailed],
  );

  // Dodir na sliku → tuđi profil; radnje odatle mijenjaju odnos, pa ponovo pitamo.
  const info = usePlayerInfo(() => setReload((n) => n + 1), undefined, undefined, {
    request: "match_end",
    action: "match_end",
  });

  const eligible = (player: PublicPlayer | undefined): player is PublicPlayer & { profileId: string } =>
    active && !!player && !!player.profileId && player.id !== myPlayerId;

  const action = (player: PublicPlayer | undefined): ReactNode => {
    if (!eligible(player)) return null;
    const id = player.profileId;
    const name = player.displayName;
    const kind = offerAction(relations[id]);
    const pending = busy.has(id);
    switch (kind) {
      case "add":
        return (
          <button
            type="button"
            className="fo-btn"
            aria-label={sr.friends.offer.addLabel(name)}
            disabled={pending}
            aria-busy={pending || undefined}
            onClick={() => void add(id, name)}
          >
            {sr.friends.offer.add}
          </button>
        );
      case "accept":
        return (
          <button
            type="button"
            className="fo-btn fo-btn--accept"
            aria-label={sr.friends.offer.acceptLabel(name)}
            disabled={pending}
            aria-busy={pending || undefined}
            onClick={() => void accept(id, name)}
          >
            {sr.friends.offer.accept}
          </button>
        );
      case "sent":
        return (
          <span className="fo-state" data-state="sent">
            <span aria-hidden="true">✓</span> {sr.friends.offer.sent}
          </span>
        );
      case "friend":
        return (
          <span className="fo-state" data-state="friend">
            {sr.friends.offer.friend}
          </span>
        );
      default:
        return null;
    }
  };

  const sub = (player: PublicPlayer | undefined): ReactNode => {
    if (!eligible(player)) return null;
    if (failed.has(player.profileId)) return <small className="fo-sub fo-sub--error">{sr.friends.offer.notSent}</small>;
    if (offerAction(relations[player.profileId]) === "accept") {
      return <small className="fo-sub">{sr.friends.offer.wantsYou}</small>;
    }
    return null;
  };

  const avatar = (player: PublicPlayer | undefined): ReactNode => {
    if (!eligible(player)) return <PokerAvatar player={player} />;
    return (
      <button
        type="button"
        className="fo-avatar"
        aria-label={player.displayName}
        onClick={(e) => info.open(player, e.currentTarget.getBoundingClientRect())}
      >
        <PokerAvatar player={player} />
      </button>
    );
  };

  const status = (
    <p className="fo-msg" role="status" data-empty={message === null || undefined}>
      {message ?? ""}
    </p>
  );

  const layer = (
    <>
      {info.layer}
      {sheetFor ? (
        <NicknameSheet
          recognizeName={sheetFor.name}
          from="match_end"
          reason={sheetFor.reason}
          initialSuggestions={sheetFor.suggestions}
          submitLabel={sr.friends.nick.send}
          onClose={() => setSheetFor(null)}
          onSaved={async (me) => {
            const target = sheetFor;
            setSheetFor(null);
            await send(target.profileId, target.name, me.nickname ?? undefined);
          }}
        />
      ) : null}
    </>
  );

  return { action, sub, avatar, status, layer };
}

/**
 * V4 — Bela, Tablić 2 na 2: red strane sa bodovima, ispod njega njeni igrači
 * sa slikom/slovom i radnjom. Strana sa jednim igračem je običan red (1 na 1).
 */
export function OfferSides({
  sides,
  myPlayerId,
  labelOf,
  playerOf,
  offer,
}: {
  sides: readonly OfferSide[];
  myPlayerId: string;
  labelOf: (side: OfferSide) => ReactNode;
  playerOf: (id: string) => PublicPlayer | undefined;
  offer: FriendOffer;
}) {
  return (
    <ol className="pk-card__list fo-sides">
      {orderSides(sides, myPlayerId).map((side) => {
        const pos = <span className="pk-card__pos">{side.place ? sr.poker.place(side.place) : "–"}</span>;
        const score = side.score === null ? null : <span className="rb-end__score">{side.score}</span>;
        if (side.playerIds.length === 1) {
          const id = side.playerIds[0]!;
          return (
            <li
              key={side.key}
              {...(side.place === 1 ? { "data-first": true } : {})}
              {...(id === myPlayerId ? { "data-me": true } : {})}
            >
              {pos}
              <OfferMember id={id} myPlayerId={myPlayerId} playerOf={playerOf} offer={offer} />
              {score}
            </li>
          );
        }
        const mine = side.playerIds.includes(myPlayerId);
        return (
          <li key={side.key} className="fo-team" {...(side.place === 1 ? { "data-first": true } : {})}>
            <div className="fo-team__head">
              {pos}
              <span className="pk-card__name">{labelOf(side)}</span>
              {score}
            </div>
            <ul className="fo-team__members">
              {(mine
                ? [myPlayerId, ...side.playerIds.filter((p) => p !== myPlayerId)]
                : side.playerIds
              ).map((id) => (
                <li key={id} {...(id === myPlayerId ? { "data-me": true } : {})}>
                  <OfferMember id={id} myPlayerId={myPlayerId} playerOf={playerOf} offer={offer} />
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** Slika, ime (+ „ti" / red ispod) i radnja — jedan igrač u rezultatu. */
export function OfferMember({
  id,
  myPlayerId,
  playerOf,
  offer,
}: {
  id: string;
  myPlayerId: string;
  playerOf: (id: string) => PublicPlayer | undefined;
  offer: FriendOffer;
}) {
  const player = playerOf(id);
  const sub = offer.sub(player);
  return (
    <>
      {offer.avatar(player)}
      <span className="fo-name">
        <span className="pk-card__name">{player?.displayName ?? ""}</span>
        {sub}
      </span>
      {id === myPlayerId ? <small>{sr.poker.you}</small> : null}
      {offer.action(player)}
    </>
  );
}
