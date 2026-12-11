import { checkNickname, suggestNicknameFromGuestName } from "@zandar/shared-types";

/**
 * Ime za stolom kao nadimak (odluka vlasnika 11.12.2026): igrač ne bira isto
 * ime dva puta. Kad zatreba profil („Dodaj", Prijatelji, Profil), ime za
 * stolom se pokuša upisati kao nadimak; list se otvara tek kad je zauzeto,
 * nedozvoljeno ili imena nema. `null` = nema kandidata, odmah list.
 */
export function autoNicknameCandidate(name: string | null): string | null {
  if (!name) return null;
  const candidate = suggestNicknameFromGuestName(name).nickname;
  return candidate && checkNickname(candidate).ok ? candidate : null;
}

/** Zašto se list ipak otvara; bez razloga = nije ni pokušano (nema imena) ili greška mreže. */
export type NicknameAskReason = "taken" | "blocked" | "invalid";

export type AutoNicknameResult<M> =
  | { kind: "saved"; me: M }
  | { kind: "ask"; reason?: NicknameAskReason; suggestions: string[] };
