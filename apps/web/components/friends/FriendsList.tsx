"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { WarningIcon } from "@/components/icons";
import { FriendsEmptyArt } from "@/components/friends/FriendsEmptyArt";
import { InviteSheet } from "@/components/friends/InviteSheet";
import { SaveProfileStrip } from "@/components/friends/SaveProfileStrip";
import { PushPrompt } from "@/components/push/PushPrompt";
import { Avatar } from "@/components/profile/Avatar";
import { usePlayerInfo } from "@/components/profile/PlayerInfo";
import {
  acceptFriendRequest,
  declineFriendRequest,
  fetchFriends,
  peekFriends,
  sendFriendRequest,
  type FriendEntry,
  type RecentEntry,
} from "@/lib/friends";
import { friendsInviteLink, publicWebBase } from "@/lib/routes";
import { shareInvite } from "@/lib/share";
import { sr } from "@/lib/sr";
import { track } from "@/lib/track";
import { useFriendRequestCount } from "@/lib/userChannel";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; friends: FriendEntry[]; incoming: FriendEntry[]; recent: RecentEntry[] };

/** Stariji server ne šalje `recent` — lista je onda prazna. */
function ready(data: { friends: FriendEntry[]; incoming: FriendEntry[]; recent?: RecentEntry[] }): Load {
  return { status: "ready", friends: data.friends, incoming: data.incoming, recent: data.recent ?? [] };
}

function Face({ entry }: { entry: FriendEntry }) {
  return entry.avatar ? (
    <Avatar id={entry.avatar} />
  ) : (
    <span className="friends__letter" aria-hidden="true">
      {entry.nickname.charAt(0).toLocaleUpperCase("sr-Latn")}
    </span>
  );
}

/**
 * Tab Prijatelji za nalog i gosta sa nadimkom (§6.6, SPEC_PRIJATELJI_SA_STOLA
 * R5b): Zahtjevi → Prijatelji → Nedavno za stolom (R14); prazna sekcija se ne
 * prikazuje. Bez prijatelja: F2 (nedavni) ili F3. F8 učitavanje, F9 greška,
 * D5 poruka poslije prihvatanja. Gost vidi traku R7 na vrhu. Lista se osvježi
 * kad korisnički kanal javi novi broj zahtjeva. Bez statusa na mreži.
 */
export function FriendsList({ guest = false, onSaveProfile }: { guest?: boolean; onSaveProfile?: () => void } = {}) {
  const router = useRouter();
  const requestCount = useFriendRequestCount();
  // Zadnja lista iz ove sesije (ili tihog učitavanja sa trake) odmah; svjež
  // odgovor je zamijeni.
  const [load, setLoad] = useState<Load>(() => {
    const cached = peekFriends();
    return cached ? ready(cached) : { status: "loading" };
  });
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    fetchFriends().then(
      (data) => setLoad(ready(data)),
      () => setLoad((cur) => (cur.status === "ready" ? cur : { status: "error" })),
    );
  }, []);
  // E2: list poziva; `undefined` = zatvoren, string = dodirnuti prijatelj.
  const [inviting, setInviting] = useState<string | undefined>(undefined);
  // Radnja iz tuđeg profila (npr. Ukloni) mijenja listu iza lista; F5 poziva.
  const info = usePlayerInfo(refresh, (profile) => setInviting(profile.profileId), undefined, {
    request: "recent",
    action: "friends",
  });

  // Prvo učitavanje i svaka promjena broja zahtjeva sa kanala (D4).
  useEffect(refresh, [refresh, requestCount]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // R14: „Dodaj" iz nedavnih; poslije uspjeha red kaže „Poslato" (svjež odgovor).
  async function addRecent(entry: RecentEntry) {
    setBusyId(entry.profileId);
    try {
      const relation = await sendFriendRequest(entry.profileId, { source: "recent", game: entry.game });
      if (relation === "friends") setToast(sr.friends.accepted(entry.nickname));
      refresh();
    } catch {
      setToast(sr.account.genericError);
    } finally {
      setBusyId(null);
    }
  }

  // Prazan tab: opšti link (sistemski meni ili kopiranje).
  async function inviteByLink() {
    const url = friendsInviteLink(publicWebBase());
    const outcome = await shareInvite({ title: sr.friends.inviteTitle, text: sr.friends.inviteText(url), url });
    track("friends_invite_shared", { outcome });
    if (outcome === "copied") setToast(sr.friends.inviteCopied);
  }

  async function answer(entry: FriendEntry, accept: boolean) {
    setBusyId(entry.profileId);
    try {
      if (accept) {
        await acceptFriendRequest(entry.profileId);
        setToast(sr.friends.accepted(entry.nickname));
      } else {
        await declineFriendRequest(entry.profileId);
      }
      refresh();
    } catch {
      setToast(sr.account.genericError);
    } finally {
      setBusyId(null);
    }
  }

  // §8: blagi upit za obavještenja kad prvi put otvori Prijatelje sa nalogom.
  const prompt = <PushPrompt context="friends" />;

  const header = (
    <div className="friends__head">
      <h1 className="profile__title">{sr.friends.title}</h1>
      {load.status === "ready" && (load.friends.length > 0 || load.incoming.length > 0) ? (
        <button type="button" className="friends__add" onClick={() => router.push("/prijatelji/dodaj")}>
          {sr.friends.add}
        </button>
      ) : null}
    </div>
  );
  const strip =
    load.status === "ready" && onSaveProfile ? (
      <SaveProfileStrip guest={guest} friends={load.friends.length} onSave={onSaveProfile} allowEmpty />
    ) : null;
  const top = (
    <>
      {header}
      {strip}
      {prompt}
    </>
  );

  if (load.status === "loading") {
    return (
      <div className="profile__col" aria-busy="true" aria-label={sr.friends.loading}>
        {top}
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="skeleton profile__skel-row" />
        ))}
      </div>
    );
  }

  if (load.status === "error") {
    return (
      <div className="profile__col">
        {top}
        <div className="profile__empty" role="alert">
          <span className="profile__empty-icon" aria-hidden="true">
            <WarningIcon className="profile__empty-svg" />
          </span>
          <h2 className="profile__empty-title">{sr.friends.loadError}</h2>
          <p className="profile__empty-body">{sr.friends.loadErrorBody}</p>
          <button
            type="button"
            className="home__cta profile__empty-cta"
            onClick={() => {
              setLoad({ status: "loading" });
              refresh();
            }}
          >
            {sr.profile.retry}
          </button>
        </div>
      </div>
    );
  }

  const openProfile = (entry: FriendEntry, el: HTMLElement) =>
    info.open({ displayName: entry.nickname, profileId: entry.profileId }, el.getBoundingClientRect());

  const recent =
    load.recent.length > 0 ? (
      <section className="friends__section" aria-label={sr.friends.recentTitle}>
        <h2 className="friends__section-title">{sr.friends.recentTitle}</h2>
        {load.recent.map((entry) => (
          <div key={entry.profileId} className="friends__row">
            <button type="button" className="friends__open" onClick={(e) => openProfile(entry, e.currentTarget)}>
              <Face entry={entry} />
              <span className="friends__who">
                <span className="friends__name">{entry.nickname}</span>
                <span className="friends__sub">{sr.friends.recentWhen(entry.game, entry.at)}</span>
              </span>
            </button>
            {entry.relation === "outgoing" ? (
              <span className="friends__state">{sr.friends.offer.sent}</span>
            ) : (
              <button
                type="button"
                className="friends__btn friends__btn--primary"
                aria-label={sr.friends.offer.addLabel(entry.nickname)}
                disabled={busyId === entry.profileId}
                onClick={() => void addRecent(entry)}
              >
                {sr.friends.offer.add}
              </button>
            )}
          </div>
        ))}
      </section>
    ) : null;

  const toastLine = toast ? (
    <p className="friends__toast" role="status">
      {toast}
    </p>
  ) : null;

  if (load.friends.length === 0 && load.incoming.length === 0) {
    // F2: nema prijatelja, ima nedavnih — lista ljudi za dodavanje umjesto praznog ekrana.
    if (load.recent.length > 0) {
      return (
        <div className="profile__col">
          {top}
          <h2 className="profile__empty-title">{sr.friends.emptyTitle}</h2>
          <p className="friends__intro">{sr.friends.emptyRecentBody}</p>
          {recent}
          <button type="button" className="home__friends" onClick={() => router.push("/prijatelji/dodaj")}>
            {sr.friends.searchByNickname}
          </button>
          {toastLine}
          {info.layer}
        </div>
      );
    }
    // F3: ni prijatelja ni nedavnih — poziv linkom, gost uz to traku za nalog.
    return (
      <div className="profile__col">
        {top}
        <div className="profile__empty">
          <FriendsEmptyArt />
          <h2 className="profile__empty-title">{sr.friends.emptyTitle}</h2>
          <p className="profile__empty-body">{sr.friends.emptyInviteBody}</p>
        </div>
        <div className="profile__actions profile__actions--tight">
          <button type="button" className="home__cta" onClick={inviteByLink}>
            {sr.friends.inviteCta}
          </button>
          <button type="button" className="friends__link" onClick={() => router.push("/prijatelji/dodaj")}>
            {sr.friends.searchByNickname}
          </button>
        </div>
        {toastLine}
      </div>
    );
  }


  return (
    <div className="profile__col">
      {top}
      {load.incoming.length > 0 ? (
        <section className="friends__section" aria-label={sr.friends.requestsTitle(load.incoming.length)}>
          <h2 className="friends__section-title">{sr.friends.requestsTitle(load.incoming.length)}</h2>
          {load.incoming.map((entry) => (
            <div key={entry.profileId} className="friends__row">
              <Face entry={entry} />
              <span className="friends__name">{entry.nickname}</span>
              <button
                type="button"
                className="friends__btn friends__btn--primary"
                disabled={busyId === entry.profileId}
                onClick={() => void answer(entry, true)}
              >
                {sr.friends.accept}
              </button>
              <button
                type="button"
                className="friends__btn"
                disabled={busyId === entry.profileId}
                onClick={() => void answer(entry, false)}
              >
                {sr.friends.decline}
              </button>
            </div>
          ))}
        </section>
      ) : null}
      {load.friends.length > 0 ? (
        <section className="friends__section" aria-label={sr.friends.listTitle(load.friends.length)}>
          <h2 className="friends__section-title">{sr.friends.listTitle(load.friends.length)}</h2>
          {load.friends.map((entry) => (
            <div key={entry.profileId} className="friends__row">
              <button
                type="button"
                className="friends__open"
                onClick={(e) => openProfile(entry, e.currentTarget)}
              >
                <Face entry={entry} />
                <span className="friends__name">{entry.nickname}</span>
              </button>
              <button
                type="button"
                className="friends__btn"
                onClick={() => setInviting(entry.profileId)}
              >
                {sr.invite.open}
              </button>
            </div>
          ))}
        </section>
      ) : null}
      {recent}
      {toastLine}
      {info.layer}
      {inviting !== undefined ? (
        <InviteSheet preselect={inviting} onClose={() => setInviting(undefined)} />
      ) : null}
    </div>
  );
}
