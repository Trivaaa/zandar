import type { ProfileClaimSource } from "@zandar/shared-types";

import { autoNicknameCandidate, type AutoNicknameResult } from "@/lib/nicknameAuto";
import { readPlayerName } from "@/lib/playerName";
import { saveNickname, type Me } from "@/lib/profile";

/**
 * Pokuša ime za stolom kao nadimak. Uspjeh vraća svjež profil; sve ostalo
 * vraća razlog i prijedloge za list (`NicknameSheet` ih pokaže odmah).
 */
export async function autoClaimNickname(from: ProfileClaimSource): Promise<AutoNicknameResult<Me>> {
  const candidate = autoNicknameCandidate(readPlayerName());
  if (!candidate) return { kind: "ask", suggestions: [] };
  try {
    const result = await saveNickname(candidate, from);
    if (result.ok) return { kind: "saved", me: result.me };
    if (result.code === "taken") return { kind: "ask", reason: "taken", suggestions: result.suggestions.slice(0, 3) };
    if (result.code === "blocked" || result.code === "invalid") return { kind: "ask", reason: result.code, suggestions: [] };
    return { kind: "ask", suggestions: [] };
  } catch {
    return { kind: "ask", suggestions: [] };
  }
}
