"use client";

import { useEffect, useState } from "react";
import type { RemiMeld } from "@zandar/shared-types";
import { nextCompletedRemiSet, REMI_COMPLETED_TIMING } from "./remiCompleted";

/** Samo potvrđene kombinacije, nakon prikaza poteza, jedna po jedna. */
export function useRemiCompleted(key: string, melds: readonly RemiMeld[], busy: boolean) {
  const [state, setState] = useState<{ key: string; hidden: string[]; retiring: string | null }>({ key, hidden: [], retiring: null });
  const current = state.key === key ? state : { key, hidden: [], retiring: null };
  if (state.key !== key) setState(current);
  const next = nextCompletedRemiSet(melds, current.hidden);
  useEffect(() => {
    if (busy || !next) return;
    const retiring = current.retiring === next;
    const delay = retiring ? REMI_COMPLETED_TIMING.collectMs : REMI_COMPLETED_TIMING.readMs;
    const timer = setTimeout(() => {
      setState((s) => s.key !== key ? s : retiring
        ? { ...s, hidden: [...s.hidden, next], retiring: null }
        : { ...s, retiring: next });
    }, delay);
    return () => clearTimeout(timer);
  }, [key, next, current.retiring, busy]);
  return { hidden: current.hidden, retiring: busy ? null : current.retiring };
}
