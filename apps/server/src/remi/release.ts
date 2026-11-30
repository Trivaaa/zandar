/**
 * Da li ovaj server pravi Remi stolove. Isto pravilo kao klijentski
 * `remiRelease.ts`: staging i razvoj odmah, produkcija tek uz `REMI_ENABLED=1`;
 * `0` gasi svuda. Gasi samo NOVE stolove — započeti se dovrše.
 */
export function remiServerEnabled(env: { appEnv?: string | undefined; flag?: string | undefined }): boolean {
  if (env.flag === "1") return true;
  if (env.flag === "0") return false;
  return env.appEnv !== "production";
}
