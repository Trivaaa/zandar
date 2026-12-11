"use client";

import { useState, type ReactNode } from "react";

import type { ProfileClaimSource } from "@zandar/shared-types";

import { autoClaimNickname } from "@/components/friends/autoNickname";
import { NicknameSheet } from "@/components/friends/NicknameSheet";
import type { NicknameAskReason } from "@/lib/nicknameAuto";
import { usePlayerName } from "@/lib/playerName";
import type { Me } from "@/lib/profile";
import { sr } from "@/lib/sr";

/**
 * Prijatelji (R5a) i Profil: jedno dugme pretvara ime za stolom u nadimak.
 * List se otvara samo kad to ne prođe (zauzeto, nedozvoljeno, nema imena).
 */
export function useNicknameClaim(from: ProfileClaimSource, onSaved: (me: Me) => void) {
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ reason?: NicknameAskReason | undefined; suggestions: string[] } | null>(null);
  // Bez hidracijske razlike (statičan izvoz za APK): ime stiže iz `usePlayerName`.
  const name = usePlayerName();

  async function start() {
    if (busy) return;
    setBusy(true);
    const result = await autoClaimNickname(from);
    setBusy(false);
    if (result.kind === "saved") onSaved(result.me);
    else setAsk({ reason: result.reason, suggestions: result.suggestions });
  }

  const body = name ? sr.friends.guestNameBody(name) : sr.friends.guestNoNickBody;
  const label = name ? sr.friends.makeNickname : sr.friends.pickNickname;
  const layer: ReactNode = ask ? (
    <NicknameSheet
      from={from}
      submitLabel={sr.friends.nick.save}
      reason={ask.reason}
      initialSuggestions={ask.suggestions}
      onClose={() => setAsk(null)}
      onSaved={(me) => {
        setAsk(null);
        onSaved(me);
      }}
    />
  ) : null;

  return { start: () => void start(), busy, body, label, layer };
}
