"use client";

import { useState } from "react";

import { readSaveStripSnooze, shouldShowSaveStrip, snoozeSaveStrip } from "@/lib/saveStrip";
import { sr } from "@/lib/sr";

/**
 * SPEC_PRIJATELJI_SA_STOLA R7 (tabla R5b): gost sa bar jednim prijateljem
 * vidi da su prijatelji samo na ovom telefonu. „Sačuvaj profil" = registracija
 * (isti `uid`, pa prijatelji ostaju); „Ne sada" je skriva 14 dana.
 */
export function SaveProfileStrip({
  guest,
  friends,
  onSave,
}: {
  guest: boolean;
  friends: number;
  onSave: () => void;
}) {
  // Čita se jednom pri prikazu; „Ne sada" je sakrije odmah.
  const [snoozedAt, setSnoozedAt] = useState<number | null>(() => readSaveStripSnooze());
  const [now] = useState(() => Date.now());
  if (!shouldShowSaveStrip({ guest, friends, snoozedAt }, now)) return null;
  return (
    <section className="savestrip" aria-label={sr.friends.saveStripTitle}>
      <p className="savestrip__title">{sr.friends.saveStripTitle}</p>
      <p className="savestrip__body">{sr.friends.saveStripBody}</p>
      <div className="savestrip__actions">
        <button type="button" className="friends__btn friends__btn--primary" onClick={onSave}>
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
