"use client";

import { FriendsEmptyArt } from "@/components/friends/FriendsEmptyArt";
import { useNicknameClaim } from "@/components/friends/useNicknameClaim";
import type { Me } from "@/lib/profile";
import { sr } from "@/lib/sr";

/**
 * Tab Prijatelji za gosta bez nadimka (dugme pretvara ime za stolom u
 * nadimak, list samo kad to ne prođe) — SPEC_PRIJATELJI_SA_STOLA R5a
 * (zamjenjuje F1 „Prijatelji su za igrače s nalogom"). Glavna radnja je
 * nadimak (isti list kao R4a, bez reda „Da te … prepozna"); prijava na
 * postojeći nalog ostaje kao manji link.
 */
export function FriendsGuest({ onLogin, onNickname }: { onLogin: () => void; onNickname: (me: Me) => void }) {
  const claim = useNicknameClaim("friends_tab", onNickname);
  return (
    <div className="profile__col">
      <h1 className="profile__title">{sr.friends.title}</h1>
      <div className="profile__empty">
        <FriendsEmptyArt />
        <h2 className="profile__empty-title">{sr.friends.guestNoNickTitle}</h2>
        <p className="profile__empty-body">{claim.body}</p>
      </div>
      <div className="profile__actions">
        <button
          type="button"
          className="home__cta"
          disabled={claim.busy}
          aria-busy={claim.busy || undefined}
          onClick={claim.start}
        >
          {claim.label}
        </button>
        <button type="button" className="friends__link" onClick={onLogin}>
          {sr.friends.haveAccount}
        </button>
      </div>
      {claim.layer}
    </div>
  );
}
