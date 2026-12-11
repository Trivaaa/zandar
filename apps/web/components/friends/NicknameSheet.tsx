"use client";

import { useMemo, useRef, useState } from "react";

import {
  checkNickname,
  NICKNAME_MAX_LENGTH,
  suggestNicknameFromGuestName,
  type ProfileClaimSource,
} from "@zandar/shared-types";

import { Field } from "@/components/account/Field";
import { Sheet } from "@/components/sheet/Sheet";
import type { NicknameAskReason } from "@/lib/nicknameAuto";
import { readPlayerName } from "@/lib/playerName";
import { saveNickname, type Me } from "@/lib/profile";
import { sr } from "@/lib/sr";

function localProblem(value: string): string | null {
  const check = checkNickname(value);
  if (check.ok) return null;
  if (check.problem === "invalid_chars") {
    return check.char === " " || check.char === "\t" ? sr.account.space : sr.account.badChar(check.char ?? "?");
  }
  if (check.problem === "too_short") return sr.account.tooShort;
  return sr.account.nicknameRules;
}

/**
 * SPEC_PRIJATELJI_SA_STOLA R4a/R4b (i R5a): gost bez nadimka uzima nadimak u
 * jednom listu, jednim poljem. Polje stiže sa imenom za stolom (K7). Bez
 * naloga, e-maila i lozinke; X/„Zatvori" ne šalje ništa.
 *
 * Do lista se stiže tek kad ime za stolom ne može biti nadimak
 * (`autoClaimNickname`): zauzeto, nedozvoljeno ili ga nema.
 *
 * Provjera je na slanju (dugme je uvijek aktivno): zauzet nadimak pokaže
 * grešku ispod polja i slobodne prijedloge. Uspjeh vraća svjež profil —
 * pozivalac onda šalje zahtjev (R4: „nadimak + zahtjev u istom koraku").
 */
export function NicknameSheet({
  recognizeName,
  from,
  submitLabel,
  onSaved,
  onClose,
  reason,
  initialSuggestions = [],
}: {
  /** R4a: „Da te {ime} prepozna…"; bez njega (R5a) red se ne prikazuje. */
  recognizeName?: string;
  from: ProfileClaimSource;
  submitLabel: string;
  /** Poziva se sa svježim profilom; list zatvara pozivalac. */
  onSaved: (me: Me) => Promise<void> | void;
  onClose: () => void;
  /** Automatski pokušaj imena za stolom nije prošao: list odmah kaže zašto. */
  reason?: NicknameAskReason | undefined;
  initialSuggestions?: string[];
}) {
  const suggestion = useMemo(() => suggestNicknameFromGuestName(readPlayerName() ?? "").nickname ?? "", []);
  const [value, setValue] = useState(suggestion);
  const [error, setError] = useState<string | null>(() =>
    reason === "taken"
      ? sr.account.taken
      : reason === "blocked"
        ? sr.account.blocked
        : reason === "invalid"
          ? sr.account.nicknameRules
          : null,
  );
  const [suggestions, setSuggestions] = useState<string[]>(initialSuggestions);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit() {
    if (busy) return;
    const nickname = value.trim();
    const problem = localProblem(nickname);
    if (problem) {
      setError(problem);
      setSuggestions([]);
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await saveNickname(nickname, from);
      if (result.ok) {
        await onSaved(result.me);
        return;
      }
      if (result.code === "taken") {
        setError(sr.account.taken);
        setSuggestions(result.suggestions.slice(0, 3));
      } else if (result.code === "blocked") {
        setError(sr.account.blocked);
        setSuggestions([]);
      } else if (result.code === "invalid") {
        setError(sr.account.nicknameRules);
        setSuggestions([]);
      } else {
        setError(sr.account.genericError);
      }
    } catch {
      setError(sr.account.networkError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={sr.friends.nick.title} closeLabel={sr.friends.nick.close} onClose={onClose} initialFocusRef={inputRef}>
      <form
        className="acct acct__form nicksheet"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {recognizeName ? <p className="sheet__note">{sr.friends.nick.recognize(recognizeName)}</p> : null}
        <Field
          ref={inputRef}
          label={sr.account.nicknameLabel}
          autoComplete="nickname"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={NICKNAME_MAX_LENGTH}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          error={error !== null}
          message={
            <>
              {error ? <span className="acct__msg-line">{error}</span> : null}
              <span className="acct__msg-line acct__msg-line--muted">{sr.friends.nick.hint}</span>
            </>
          }
        >
          {suggestions.length > 0 ? (
            <div className="acct__suggestions">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="acct__chip"
                  onClick={() => {
                    setValue(s);
                    setError(null);
                    setSuggestions([]);
                    inputRef.current?.focus();
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
        </Field>
        <button type="submit" className="home__cta sheet__btn" aria-busy={busy} disabled={busy}>
          {submitLabel}
        </button>
        <p className="sheet__note sheet__note--muted nicksheet__foot">{sr.friends.nick.noAccount}</p>
      </form>
    </Sheet>
  );
}
