/** Versioned, data-only contract. Unknown capabilities never enable a placement. */
export const AD_PLACEMENTS = ["IN-01", "BN-01A", "BN-01B", "RW-01", "RW-02", "RW-03", "RW-04"] as const;
export type AdPlacement = typeof AD_PLACEMENTS[number];
export type AdsRewards = { themeHours: number; frameDays: number; noAdsMinutes: number; bonusCoins: number; goldFrameCoins: number };
export type RewardPlacement = Extract<AdPlacement, `RW-${string}`>;
export const ADS_CAPABILITY = "android-ads-v1";
/** Okruženje koje servira oglase. Produkcija: bez nagrada (odluka vlasnika 5.12.2026). */
export type AdsEnvironment = "staging" | "production";
export function isAdsEnvironment(value: unknown): value is AdsEnvironment { return value === "staging" || value === "production"; }
export type AdsConfig = {
  schema: 1;
  enabled: boolean;
  placements: Record<AdPlacement, boolean>;
  audience: "testers" | "all" | "registered" | "guests";
  testers: string[];
  excluded: string[];
  rolloutPercent: number;
  minVersion: number;
  minCompletedMatches: number;
  maxCompletedMatches: number | null;
  games: ("zandar" | "poker" | "raub" | "bela" | "remi" | "tablic")[];
  rewards: AdsRewards;
  interstitial: { dailyCap: number; cooldownMinutes: number; everyMatches: number; graceHours: number; graceMatches: number };
  experiment: { id: string; enabled: boolean; controlPercent: number; aPercent: number };
};
export const defaultAdsConfig = (): AdsConfig => ({
  schema: 1, enabled: false,
  placements: { "IN-01": false, "BN-01A": false, "BN-01B": false, "RW-01": false, "RW-02": false, "RW-03": false, "RW-04": false },
  audience: "testers", testers: [], excluded: [], rolloutPercent: 100, minVersion: 16,
  // Odluka vlasnika 5.12.2026: dijalog za saglasnost i oglasi tek poslije 2 završene partije.
  minCompletedMatches: 2, maxCompletedMatches: null, games: ["zandar", "poker", "raub", "bela", "remi", "tablic"],
  rewards: { themeHours: 24, frameDays: 7, noAdsMinutes: 60, bonusCoins: 10, goldFrameCoins: 100 },
  // Preporuka za prave igrače; admin smije sve od 0 (odluka vlasnika 6.12.2026, IN-01 bez UX donjih granica).
  interstitial: { dailyCap: 2, cooldownMinutes: 20, everyMatches: 2, graceHours: 24, graceMatches: 2 },
  // Dvije grupe (PLAN_ANALITIKA_OGLASA.md §4): kontrola 50 %, ostatak B (do 2 dnevno).
  experiment: { id: "ads-v1", enabled: false, controlPercent: 50, aPercent: 0 },
});
export type AdsEntitlements = { themeUntil: number; frameUntil: number; noAdsUntil: number; coins: number; goldFrame: boolean; selectedTheme: boolean; selectedFrame: "none" | "reward" | "gold" };
export const emptyAdsEntitlements = (): AdsEntitlements => ({ themeUntil: 0, frameUntil: 0, noAdsUntil: 0, coins: 0, goldFrame: false, selectedTheme: false, selectedFrame: "none" });
export type AdsSnapshot = {
  schema: 1; environment: AdsEnvironment; revision: number; expiresAt: number; uid: string;
  enabled: boolean; placements: Record<AdPlacement, boolean>;
  variant: "off" | "control" | "a" | "b"; experimentId: string | null;
  entitlements: AdsEntitlements; privacyRequired?: boolean;
  rewards: AdsRewards;
};
export const REWARD_LABELS: Record<RewardPlacement, string> = {
  "RW-01": "Pogledaj oglas · podloga Aurora na 24 sata",
  "RW-02": "Pogledaj oglas · ukrasni okvir na 7 dana",
  "RW-03": "Pogledaj oglas · još 10 kozmetičkih novčića",
  "RW-04": "Pogledaj oglas · 60 minuta bez automatskih reklama",
};
export function rewardLabel(p: RewardPlacement, r: AdsRewards): string {
  const reward = p === "RW-01" ? `podloga Aurora · ${r.themeHours} h` : p === "RW-02" ? `ukrasni okvir · ${r.frameDays} dana` : p === "RW-03" ? `još ${r.bonusCoins} kozmetičkih novčića` : `${r.noAdsMinutes} min bez automatskih reklama`;
  return `Pogledaj oglas · ${reward}`;
}

/** Strict allowlist + bounded settings: server cannot ship code or remove UX protections. */
export function validateAdsConfig(value: unknown): AdsConfig {
  if (new TextEncoder().encode(JSON.stringify(value)).length > 12000) throw new Error("Konfiguracija je prevelika");
  const c = value as AdsConfig;
  if (!c || c.schema !== 1 || typeof c.enabled !== "boolean") throw new Error("Nevažeća šema konfiguracije");
  if (!c.placements || Object.keys(c.placements).length !== AD_PLACEMENTS.length || AD_PLACEMENTS.some(p => typeof c.placements[p] !== "boolean")) throw new Error("Nevažeći placementi");
  if (c.placements["BN-01A"] && c.placements["BN-01B"]) throw new Error("BN-01A i BN-01B su alternative");
  if (!["testers", "all", "registered", "guests"].includes(c.audience)) throw new Error("Nevažeća publika");
  for (const ids of [c.testers, c.excluded]) if (!Array.isArray(ids) || ids.length > 200 || ids.some(id => typeof id !== "string" || !id || id.length > 128)) throw new Error("Nevažeći UID spisak");
  const bounded = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!bounded(c.rolloutPercent, 0, 100) || !bounded(c.minVersion, 16, 100000)) throw new Error("Nevažeći rollout/verzija");
  if (!bounded(c.minCompletedMatches, 0, 1000000) || (c.maxCompletedMatches !== null && !bounded(c.maxCompletedMatches, c.minCompletedMatches, 1000000))) throw new Error("Nevažeći raspon partija");
  if (!Array.isArray(c.games) || c.games.length > 6 || c.games.some(g => !["zandar", "poker", "raub", "bela", "remi", "tablic"].includes(g))) throw new Error("Nepoznata igra");
  const r = c.rewards;
  if (!r || !bounded(r.themeHours, 1, 168) || !bounded(r.frameDays, 1, 30) || !bounded(r.noAdsMinutes, 15, 1440) || !bounded(r.bonusCoins, 1, 100) || !bounded(r.goldFrameCoins, 10, 10000)) throw new Error("Nevažeći katalog nagrada");
  const i = c.interstitial;
  if (!i || !bounded(i.dailyCap, 0, 100) || !bounded(i.cooldownMinutes, 0, 1440) || !bounded(i.everyMatches, 1, 100) || !bounded(i.graceHours, 0, 8760) || !bounded(i.graceMatches, 0, 1000)) throw new Error("Nevažeći limiti za oglas poslije partije");
  const e = c.experiment;
  if (!e || typeof e.enabled !== "boolean" || !/^[a-zA-Z0-9_-]{1,64}$/.test(e.id) || !bounded(e.controlPercent, 0, 100) || !bounded(e.aPercent, 0, 100) || e.controlPercent + e.aPercent > 100) throw new Error("Nevažeći eksperiment");
  // Reconstruct the contract rather than forwarding unknown remotely supplied fields.
  return { schema: 1, enabled: c.enabled, placements: Object.fromEntries(AD_PLACEMENTS.map(p => [p, c.placements[p]])) as AdsConfig["placements"], audience: c.audience, testers: [...c.testers], excluded: [...c.excluded], rolloutPercent: c.rolloutPercent, minVersion: c.minVersion, minCompletedMatches: c.minCompletedMatches, maxCompletedMatches: c.maxCompletedMatches, games: [...c.games], rewards: { themeHours: r.themeHours, frameDays: r.frameDays, noAdsMinutes: r.noAdsMinutes, bonusCoins: r.bonusCoins, goldFrameCoins: r.goldFrameCoins }, interstitial: { dailyCap: i.dailyCap, cooldownMinutes: i.cooldownMinutes, everyMatches: i.everyMatches, graceHours: i.graceHours, graceMatches: i.graceMatches }, experiment: { id: e.id, enabled: e.enabled, controlPercent: e.controlPercent, aPercent: e.aPercent } };
}
