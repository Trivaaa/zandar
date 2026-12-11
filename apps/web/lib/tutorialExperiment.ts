export const TUTORIAL_EXPERIMENT = "game-help-v1";
export type TutorialArm = "control" | "tutorial";
export type TutorialAssignment = { arm: TutorialArm; subject: string; preview: boolean };

/** Uniform half of the SHA-256 space. Same account → same arm across devices. */
export function tutorialArmFromDigest(digest: string): TutorialArm {
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("Invalid tutorial digest");
  return parseInt(digest.slice(0, 8), 16) < 0x80000000 ? "control" : "tutorial";
}

/** Explicit production opt-in; a staging merge cannot start the live experiment. */
export function tutorialExperimentEnabled(env: string | undefined, flag: string | undefined): boolean {
  return env === "staging" || env === "development" || flag === "1";
}

export function tutorialPreviewArm(env: string | undefined, value: string | null): TutorialArm | null {
  if (env === "production") return null;
  return value === "a" ? "control" : value === "b" ? "tutorial" : null;
}

/**
 * `tutorial_activity` najviše jednom na sat po subjektu (changelog 290). D1/D7 traže samo
 * „barem jedan u prozoru od 24 h", pa sat razmaka gubi najviše aktivnost u satu
 * neposredno poslije početka prozora, i to samo ako je ista osoba bila aktivna i sat prije.
 */
export const TUTORIAL_ACTIVITY_EVERY_MS = 60 * 60 * 1000;

export function tutorialActivityDue(lastSent: number | null, now: number): boolean {
  return lastSent === null || !Number.isFinite(lastSent) || now - lastSent >= TUTORIAL_ACTIVITY_EVERY_MS || now < lastSent;
}
