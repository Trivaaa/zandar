"use client";

import { useState } from "react";

import { readSaveStripSnooze, shouldShowSaveStrip, snoozeSaveStrip } from "@/lib/saveStrip";
import { sr } from "@/lib/sr";
import { track } from "@/lib/track";

/**
 * SPEC_PRIJATELJI_SA_STOLA R7 (tabla R5b): gost sa bar jednim prijateljem
 * vidi da su prijatelji samo na ovom telefonu. „Sačuvaj profil" = registracija
 * (isti `uid`, pa prijatelji ostaju); „Ne sada" je skriva 14 dana.
 */
export function SaveProfileStrip({
  guest,
  friends,
  onSave,
  allowEmpty = false,
}: {
  guest: boolean;
  friends: number;
  onSave: () => void;
  /** Tab Prijatelji: i bez prijatelja, sa tekstom „Napravi nalog". */
  allowEmpty?: boolean;
}) {
  // Čita se jednom pri prikazu; „Ne sada" je sakrije odmah.
  const [snoozedAt, setSnoozedAt] = useState<number | null>(() => readSaveStripSnooze());
  const [now] = useState(() => Date.now());
  if (!shouldShowSaveStrip({ guest, friends, snoozedAt, allowEmpty }, now)) return null;
  const empty = friends === 0;
  return (
    <section className="savestrip" aria-label={sr.friends.saveStripTitle}>
      <p className="savestrip__title">{empty ? sr.friends.saveStripEmptyTitle : sr.friends.saveStripTitle}</p>
      <p className="savestrip__body">{empty ? sr.friends.saveStripEmptyBody : sr.friends.saveStripBody}</p>
      <div className="savestrip__actions">
        <button
          type="button"
          className="friends__btn friends__btn--primary"
          onClick={() => {
            track("account_cta_tapped", { action: "register", from: "friends_strip" });
            onSave();
          }}
        >
          {sr.friends.saveStripCta}
        </button>
        <button
          type="button"
          className="friends__btn"
          onClick={() => {
            const at = Date.now();
            snoozeSaveStrip(at);
            setSnoozedAt(at);
          }}
        >
          {sr.friends.saveStripLater}
        </button>
      </div>
    </section>
  );
}
