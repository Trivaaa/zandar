"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import type { LeagueMe } from "@zandar/shared-types";

import { useAccountEntry } from "@/components/account/AccountEntry";
import { PushPrompt } from "@/components/push/PushPrompt";
import { Sheet } from "@/components/sheet/Sheet";
import {
  LeagueError,
  clearLeagueIntent,
  joinLeague,
  peekLeagueIntent,
  setLeagueIntent,
  setLeagueMe,
  signupLeague,
  type LeagueIntent,
} from "@/lib/league";
import { partija } from "@/lib/leagueView";
import { isNative } from "@/lib/platform";
import { useMe } from "@/lib/profile";
import { track } from "@/lib/track";

import { LeagueRules } from "./LeagueRules";

const RULES_SEEN_KEY = "kartaonica:league-rules-seen";

function rulesSeen(): boolean {
  try {
    return localStorage.getItem(RULES_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markRulesSeen(): void {
  try {
    localStorage.setItem(RULES_SEEN_KEY, "1");
  } catch {
    /* privatni prozor */
  }
}

const ERRORS: Record<string, string> = {
  league_closed: "Liga se upravo zatvorila. Prijavi se za sljedeću.",
  no_league: "Liga trenutno ne traje.",
  network: "Server nije odgovorio. Pokušaj ponovo.",
};

function endDay(ms: number): string {
  return new Intl.DateTimeFormat("sr-Latn", { weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}

/**
 * Tok upisa (F1, F2, F6): pravila (prvi put cijela, kasnije samo bodovi) →
 * nalog (gost: registracija, pa povratak na `/liga` sa namjerom) → server →
 * potvrda sa stanjem obavještenja (AC-47). Upis nikad ne zavisi od push-a.
 */
export function useLeagueJoin({ endsAt, onPlay }: { endsAt?: number | undefined; onPlay?: () => void } = {}): {
  start: (intent: LeagueIntent) => void;
  openRules: () => void;
  layer: ReactNode;
  error: string | null;
} {
  const router = useRouter();
  const me = useMe();
  const [rules, setRules] = useState<{ intent: LeagueIntent | null; startAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ intent: LeagueIntent; me: LeagueMe } | null>(null);
  const resumed = useRef(false);
  // Registracija se otvara iz `perform`, a `perform` iz povratka sa prijave: veza ide kroz ref.
  const openRegister = useRef<() => void>(() => undefined);

  const perform = useCallback(
    async (intent: LeagueIntent, emailConsent: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const result = await (intent === "join" ? joinLeague(emailConsent) : signupLeague(emailConsent));
        clearLeagueIntent();
        setLeagueMe(result);
        setRules(null);
        setDone({ intent: result.entry ? "join" : "signup", me: result });
      } catch (err) {
        const code = err instanceof LeagueError ? err.code : "network";
        if (code === "needs_account") {
          setLeagueIntent(intent, emailConsent);
          setRules(null);
          openRegister.current();
        } else if (code === "needs_nickname") {
          // Nalog bez nadimka: nadimak → avatar → nazad na `/liga?join=1` (AvatarScreen čita namjeru).
          setLeagueIntent(intent, emailConsent);
          router.push("/nalog/nadimak");
        } else {
          setError(ERRORS[code] ?? ERRORS.network!);
          setRules(null);
        }
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  // Google prijava se vraća na isti ekran: namjera se izvrši odmah.
  const entry = useAccountEntry(() => {
    const intent = peekLeagueIntent();
    if (intent) void perform(intent.intent, intent.emailConsent);
  });
  useEffect(() => {
    openRegister.current = entry.openRegister;
  });

  // Povratak sa registracije e-mailom (`/liga?join=1`) ili poslije nadimka.
  const signedIn = me.status === "ready" && !me.me.anonymous;
  useEffect(() => {
    if (resumed.current || !signedIn) return;
    const intent = peekLeagueIntent();
    if (!intent) return;
    resumed.current = true;
    // Poslije renderovanja, ne u istom prolazu efekta (perform mijenja stanje).
    void Promise.resolve().then(() => perform(intent.intent, intent.emailConsent));
  }, [signedIn, perform]);

  function start(intent: LeagueIntent) {
    setError(null);
    track("league_join_started", { action: intent, guest: !signedIn });
    const seen = rulesSeen();
    if (!seen) track("league_rules_opened", { source: intent });
    setRules({ intent, startAt: seen ? 2 : 0 });
  }

  function openRules() {
    track("league_rules_opened", { source: "page" });
    setRules({ intent: null, startAt: 0 });
  }

  const layer = (
    <>
      {rules ? (
        <LeagueRules
          startAt={rules.startAt}
          onClose={() => {
            markRulesSeen();
            setRules(null);
          }}
          action={
            rules.intent
              ? {
                  label: rules.intent === "join" ? (signedIn ? "Pridruži se" : "Napravi nalog i pridruži se") : "Prijavi me",
                  busy,
                  onConfirm: () => {
                    markRulesSeen();
                    // Saglasnost za mejl se ne traži (odluka vlasnika 12.12.2026).
                    void perform(rules.intent!, false);
                  },
                }
              : undefined
          }
        />
      ) : null}
      {done ? (
        <Sheet title={done.intent === "join" ? "U ligi si!" : "Prijava je primljena!"} closeLabel="Zatvori" onClose={() => setDone(null)}>
          <p className="sheet__note">
            {done.intent === "join"
              ? `Imaš ${done.me.entry?.remaining ?? 20} ${partija(done.me.entry?.remaining ?? 20)}${endsAt ? ` do: ${endDay(endsAt)}` : ""}. Svaka započeta partija troši jednu priliku.`
              : "Javićemo ti kad sljedeća liga počne. Ne moraš se ponovo prijavljivati."}
          </p>
          {isNative ? (
            <PushPrompt context="league" className="pushprompt--end" />
          ) : (
            <p className="sheet__note sheet__note--muted">Na webu ne šaljemo obavještenja — rezultate vidiš ovdje, na stranici lige.</p>
          )}
          {done.intent === "join" && onPlay ? (
            <button
              type="button"
              className="home__cta sheet__btn"
              onClick={() => {
                setDone(null);
                onPlay();
              }}
            >
              Zaigraj Raub
            </button>
          ) : null}
        </Sheet>
      ) : null}
      {entry.sheet}
    </>
  );

  return { start, openRules, layer, error };
}
