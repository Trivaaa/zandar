/**
 * Da li se Tablić igra u OVOM buildu (docs/tablic-spec.md).
 *
 * Isti obrazac kao `belaRelease.ts`: staging i razvoj ga imaju odmah, a
 * produkcija tek svjesnim upisom `NEXT_PUBLIC_TABLIC=1` (Vercel /
 * `build-mobile.mjs`) — ne sama od sebe kad kod stigne na `production`.
 * `NEXT_PUBLIC_TABLIC=0` gasi ga svuda. Dok je ugašen, Tablić ostaje lažna
 * vrata na početnoj.
 */
export function tablicEnabled(env: { appEnv?: string | undefined; flag?: string | undefined }): boolean {
  if (env.flag === "1") return true;
  if (env.flag === "0") return false;
  return env.appEnv !== "production";
}

export const tablicLive = tablicEnabled({
  appEnv: process.env.NEXT_PUBLIC_APP_ENV,
  flag: process.env.NEXT_PUBLIC_TABLIC,
});
