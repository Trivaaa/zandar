/**
 * Da li ovaj server pravi Tablić stolove. Isto pravilo kao Remi: staging i
 * razvoj odmah, produkcija tek uz `TABLIC_ENABLED=1`; `0` gasi svuda. Gasi
 * samo NOVE stolove — započeti se dovrše.
 */
export function tablicServerEnabled(env: { appEnv?: string | undefined; flag?: string | undefined }): boolean {
  if (env.flag === "1") return true;
  if (env.flag === "0") return false;
  return env.appEnv !== "production";
}
