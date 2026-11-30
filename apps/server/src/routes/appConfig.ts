import type { FastifyInstance } from "fastify";

/**
 * Konfiguracija koju aplikacija čita pri pokretanju (Play In-App Updates).
 *
 * `minVersionCode`: Android verzija ispod ove dobija obavezno ažuriranje
 * (Play-ov ekran preko cijele aplikacije). Postavlja se u Railway dashboardu
 * (`ANDROID_MIN_VERSION_CODE`), pa se mijenja bez novog APK-a.
 *
 * Fail-open: bez env-a ili sa neispravnom vrijednošću → 0, tj. prisile nema.
 * Klijent ionako traži ažuriranje samo kad Play kaže da novija verzija postoji,
 * pa ni prevelik broj nikoga ne zaključava.
 */
export function parseMinVersionCode(raw: string | undefined): number {
  if (raw === undefined || !/^\d+$/.test(raw.trim())) return 0;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) ? n : 0;
}

/** Pragovi ocjenjivanja (SPEC_OCJENE §5); izostavljeno polje = podrazumijevano u klijentu. */
const REVIEW_ENV = {
  minDays: "REVIEW_MIN_DAYS",
  minMatches: "REVIEW_MIN_MATCHES",
  cooldownDays: "REVIEW_COOLDOWN_DAYS",
  maxAsks: "REVIEW_MAX_ASKS",
} as const;

export type ReviewAppConfig = { enabled: true } & Partial<Record<keyof typeof REVIEW_ENV, number>>;

/**
 * Prekidač Google Play kartice za ocjenu. Fail-closed: samo tačno
 * `REVIEW_PROMPT=1` je pali, inače polja nema i aplikacija ne pita nikoga.
 */
export function readReviewConfig(env: Record<string, string | undefined>): ReviewAppConfig | null {
  if (env["REVIEW_PROMPT"]?.trim() !== "1") return null;
  const config: ReviewAppConfig = { enabled: true };
  for (const key of Object.keys(REVIEW_ENV) as Array<keyof typeof REVIEW_ENV>) {
    const n = parseMinVersionCode(env[REVIEW_ENV[key]]);
    if (n >= 1) config[key] = n;
  }
  return config;
}

export function registerAppConfigRoute(
  fastify: FastifyInstance,
  readEnv: () => string | undefined = () => process.env.ANDROID_MIN_VERSION_CODE,
  readReview: () => ReviewAppConfig | null = () => readReviewConfig(process.env),
): void {
  fastify.get("/api/app-config", async () => {
    const review = readReview();
    return {
      android: { minVersionCode: parseMinVersionCode(readEnv()), ...(review ? { review } : {}) },
    };
  });
}
