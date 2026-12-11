"use client";

import { useState } from "react";

import { FriendsEmptyArt } from "@/components/friends/FriendsEmptyArt";
import { NicknameSheet } from "@/components/friends/NicknameSheet";
import type { Me } from "@/lib/profile";
import { sr } from "@/lib/sr";

/**
 * Tab Prijatelji za gosta bez nadimka — SPEC_PRIJATELJI_SA_STOLA R5a
 * (zamjenjuje F1 „Prijatelji su za igrače s nalogom"). Glavna radnja je
 * nadimak (isti list kao R4a, bez reda „Da te … prepozna"); prijava na
 * postojeći nalog ostaje kao manji link.
 */
export function FriendsGuest({ onLogin, onNickname }: { onLogin: () => void; onNickname: (me: Me) => void }) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="profile__col">
      <h1 className="profile__title">{sr.friends.title}</h1>
      <div className="profile__empty">
        <FriendsEmptyArt />
        <h2 className="profile__empty-title">{sr.friends.guestNoNickTitle}</h2>
        <p className="profile__empty-body">{sr.friends.guestNoNickBody}</p>
      </div>
      <div className="profile__actions">
        <button type="button" className="home__cta" onClick={() => setPicking(true)}>
          {sr.friends.pickNickname}
        </button>
        <button type="button" className="friends__link" onClick={onLogin}>
          {sr.friends.haveAccount}
        </button>
      </div>
      {picking ? (
        <NicknameSheet
          from="friends_tab"
          submitLabel={sr.friends.nick.save}
          onClose={() => setPicking(false)}
          onSaved={(me) => {
            setPicking(false);
            onNickname(me);
          }}
        />
      ) : null}
    </div>
  );
}
