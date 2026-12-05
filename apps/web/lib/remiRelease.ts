/**
 * Da li se Remi igra u OVOM buildu (docs/remi-spec.md). Isti obrazac kao
 * `belaRelease.ts`: staging i razvoj odmah, produkcija tek uz
 * `NEXT_PUBLIC_REMI=1`; `0` gasi svuda. Ugašen Remi ostaje lažna vrata.
 */
export function remiEnabled(env: { appEnv?: string | undefined; flag?: string | undefined }): boolean {
  if (env.flag === "1") return true;
  if (env.flag === "0") return false;
  return env.appEnv !== "production";
}

export const remiLive = remiEnabled({
  appEnv: process.env.NEXT_PUBLIC_APP_ENV,
  flag: process.env.NEXT_PUBLIC_REMI,
});
