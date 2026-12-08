import { createHash, randomUUID } from "node:crypto";
import { ADS_CAPABILITY, AD_PLACEMENTS, defaultAdsConfig, emptyAdsEntitlements, isAdsEnvironment, validateAdsConfig, type AdsConfig, type AdsEnvironment, type AdsEntitlements, type AdsSnapshot, type RewardPlacement } from "@zandar/shared-types";
import type { AdsStore } from "./store";

type Revision = { revision: number; at: number; note: string; config: AdsConfig };
type Settings = { revision: number; config: AdsConfig; draft: AdsConfig; history: Revision[] };
type Match = { id: string; game: AdsConfig["games"][number]; at: number; ordinal: number; consumed: boolean; baseClaimed: boolean };
type Offer = { id: string; placement: RewardPlacement; amount: number; at: number; revision: number; matchId: string; granted: boolean; transaction: string | null };
export type AdsUser = { firstSeen: number; entitlements: AdsEntitlements; matches: Match[]; day: string; count: number; shown: number; lastAuto: number; lastReward: number; offers: Offer[]; assignments: Record<string, "control" | "a" | "b"> };
const settings = (): Settings => ({ revision: 0, config: defaultAdsConfig(), draft: defaultAdsConfig(), history: [] });
const user = (now: number): AdsUser => ({ firstSeen: now, entitlements: emptyAdsEntitlements(), matches: [], day: "", count: 0, shown: 0, lastAuto: 0, lastReward: 0, offers: [], assignments: {} });
export const bucket = (key: string) => createHash("sha256").update(key).digest().readUInt32BE(0) % 10000 / 100;
const day = (now: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sarajevo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
function today(u: AdsUser, now: number) { if (u.day !== day(now)) { u.day = day(now); u.count = 0; u.shown = 0; } }
export type AdsClient = { uid: string; anonymous: boolean; version: number; capabilities: string[]; completed: number };

/** How long player requests reuse the published config (see `AdsService.settings`). */
export const CONFIG_TTL_MS = 30_000;
export class AdsService {
  constructor(readonly store: AdsStore, readonly environment: string, readonly now: () => number = Date.now, readonly configTtlMs = CONFIG_TTL_MS) {}
  private configCache: { value: Settings; at: number } | null = null;
  private configGen = 0;
  /**
   * Published config for player requests, kept in memory for `configTtlMs`: the
   * app polls `/api/ads/config` every 60 s, and every poll used to read this
   * same document. A local `edit()` replaces the cache at once (kill switch is
   * immediate); the TTL only bounds a publish made on another instance (deploy
   * overlap). Never mutated by callers — `evaluate`/`offer` only read it.
   */
  private async settings(): Promise<Settings> {
    const c = this.configCache;
    if (c && this.now() - c.at < this.configTtlMs) return c.value;
    const gen = this.configGen;
    const value = await this.store.read("config", settings);
    // An edit that landed while this read was in flight wins.
    if (gen === this.configGen) this.configCache = { value, at: this.now() };
    return value;
  }
  /** Staging (demo units) and production (real units); never dev, never without a durable store. */
  available() { return isAdsEnvironment(this.environment) && this.store.durable; }
  /**
   * Rewards (RW-01–04) only on staging: production has no SSV-verified grant path yet
   * (owner decision 5.12.2026). Enforced here, so an admin toggle cannot turn them on.
   */
  rewardsAllowed() { return this.environment === "staging" && this.store.durable; }
  async admin() { return { ...(await this.store.read("config", settings)), environment: this.environment, available: this.available() }; }
  async edit(action: "draft" | "publish" | "rollback" | "kill", input: unknown, revision: number, note: string) {
    if (!this.available()) throw new Error("Oglasi su dostupni samo na stagingu i produkciji s trajnom bazom");
    // A rejected edit may mean another instance changed the config: drop the cache.
    const saved = await this.store.change("config", settings, s => {
      if (revision !== s.revision) throw new Error("Konfiguracija je promijenjena; učitaj ponovo");
      if (action === "draft") { s.draft = validateAdsConfig(input); s.revision++; return s; }
      let next = action === "kill" ? { ...s.config, enabled: false } : action === "rollback" ? s.history.find(h => h.revision === input)?.config : s.draft;
      if (!next) throw new Error("Nepostojeća verzija");
      next = validateAdsConfig(next);
      // Re-weighting an active experiment must not silently change existing assignments.
      if (next.experiment.enabled && s.config.experiment.enabled && next.experiment.id === s.config.experiment.id && (next.experiment.controlPercent !== s.config.experiment.controlPercent || next.experiment.aPercent !== s.config.experiment.aPercent)) throw new Error("Za nove omjere koristi novi ID eksperimenta");
      s.history.push({ revision: s.revision, at: this.now(), note: note.slice(0, 250), config: s.config });
      s.history = s.history.slice(-50); s.config = next; s.draft = next; s.revision++;
      return s;
    }).catch((err: unknown) => { this.configGen++; this.configCache = null; throw err; });
    this.configGen++;
    this.configCache = { value: structuredClone(saved), at: this.now() };
    return saved;
  }
  async recordMatch(uid: string, matchId: string, game: AdsConfig["games"][number] = "zandar") {
    if (!this.available()) return;
    await this.store.change(`user:${uid}`, () => user(this.now()), u => {
      if (u.matches.some(m => m.id === matchId)) return;
      today(u, this.now()); u.count++;
      u.matches.push({ id: matchId, game, at: this.now(), ordinal: u.count, consumed: false, baseClaimed: false });
      u.matches = u.matches.slice(-100);
    });
  }
  private evaluate(c: AdsConfig, client: AdsClient, u: AdsUser) {
    const eligible = this.available() && c.enabled && client.version >= c.minVersion && client.capabilities.includes(ADS_CAPABILITY)
      && client.completed >= c.minCompletedMatches && (c.maxCompletedMatches === null || client.completed <= c.maxCompletedMatches)
      && !c.excluded.includes(client.uid) && bucket(`rollout:${client.uid}`) < c.rolloutPercent
      && (c.audience === "all" || c.audience === "testers" && c.testers.includes(client.uid) || c.audience === "registered" && !client.anonymous || c.audience === "guests" && client.anonymous);
    let variant: AdsSnapshot["variant"] = eligible ? "b" : "off";
    if (eligible && c.experiment.enabled) {
      const e = c.experiment;
      const b = bucket(`${e.id}:${client.uid}`);
      variant = u.assignments[e.id] ?? (b < e.controlPercent ? "control" : b < e.controlPercent + e.aPercent ? "a" : "b");
      if (!u.assignments[e.id]) { if (Object.keys(u.assignments).length >= 100) throw new Error("ads_experiment_limit"); u.assignments[e.id] = variant; }
    }
    const automatic = eligible && variant !== "control" && u.entitlements.noAdsUntil <= this.now()
      && this.now() - u.firstSeen >= c.interstitial.graceHours * 3600000 && client.completed > c.interstitial.graceMatches;
    const placements = Object.fromEntries(AD_PLACEMENTS.map(p => [p, c.placements[p] && eligible && (p.startsWith("RW") ? this.rewardsAllowed() && c.testers.includes(client.uid) : automatic)])) as AdsConfig["placements"];
    return { eligible, variant, placements };
  }
  async snapshot(client: AdsClient): Promise<AdsSnapshot> {
    const s = await this.settings();
    return this.store.change(`user:${client.uid}`, () => user(this.now()), u => {
      const e = this.evaluate(s.config, client, u);
      return { schema: 1, environment: this.environment as AdsEnvironment, revision: s.revision, expiresAt: this.now() + 300000, uid: client.uid, enabled: e.eligible, placements: e.placements, variant: e.variant, experimentId: s.config.experiment.enabled ? s.config.experiment.id : null, entitlements: u.entitlements, rewards: s.config.rewards };
    });
  }
  async reserve(client: AdsClient, matchId: string) {
    const s = await this.settings();
    return this.store.change(`user:${client.uid}`, () => user(this.now()), u => {
      const e = this.evaluate(s.config, client, u); today(u, this.now());
      const m = u.matches.find(m => m.id === matchId); const i = s.config.interstitial;
      if (!m || !s.config.games.includes(m.game) || m.consumed || this.now() - m.at > 600000 || day(m.at) !== day(this.now()) || !e.placements["IN-01"] || m.ordinal % i.everyMatches !== 0 || u.shown >= (e.variant === "a" ? Math.min(i.dailyCap, 1) : i.dailyCap) || this.now() - Math.max(u.lastAuto, u.lastReward) < i.cooldownMinutes * 60000) return { allowed: false };
      // Reserve conservatively BEFORE show, so timeouts/concurrent devices cannot overserve.
      m.consumed = true; u.shown++; u.lastAuto = this.now();
      return { allowed: true, revision: s.revision };
    });
  }
  async offer(client: AdsClient, placement: RewardPlacement, matchId: string, revision?: number) {
    const s = await this.settings();
    if (revision !== undefined && revision !== s.revision) throw new Error("reward_offer_changed");
    return this.store.change(`user:${client.uid}`, () => user(this.now()), u => {
      if (!this.evaluate(s.config, client, u).placements[placement]) throw new Error("reward_disabled");
      if (u.offers.filter(o => this.now() - o.at < 86400000).length >= 20) throw new Error("reward_daily_limit");
      const pending = u.offers.find(o => !o.granted && this.now() - o.at < 900000);
      if (pending) {
        if (pending.placement === placement && pending.matchId === matchId && pending.revision === s.revision) return pending;
        throw new Error("reward_pending");
      }
      if (placement === "RW-03") {
        const m = u.matches.find(m => m.id === matchId);
        if (!m || !s.config.games.includes(m.game) || m.consumed || this.now() - m.at > 600000) throw new Error("match_not_eligible");
        m.consumed = true;
        if (!m.baseClaimed) { m.baseClaimed = true; u.entitlements.coins += 10; }
      }
      const r = s.config.rewards;
      const amount = placement === "RW-01" ? r.themeHours * 3600000 : placement === "RW-02" ? r.frameDays * 86400000 : placement === "RW-03" ? r.bonusCoins : r.noAdsMinutes * 60000;
      const offer: Offer = { id: randomUUID(), placement, amount, at: this.now(), revision: s.revision, matchId, granted: false, transaction: null };
      u.offers.push(offer); u.offers = u.offers.filter(o => this.now() - o.at < 7 * 86400000).slice(-140);
      return offer;
    });
  }
  /** Staging demo units do not have our AdMob SSV settings. Test ledger is environment-isolated. */
  async grantTest(client: AdsClient, offerId: string) {
    // Membership was checked when issuing the user-bound offer. A later kill/exclusion
    // must not confiscate a reward already earned, including offline receipt retries.
    if (!this.rewardsAllowed()) throw new Error("test_reward_disabled");
    return this.grant(client.uid, offerId, `test:${offerId}`);
  }
  async grant(uid: string, offerId: string, transaction: string) {
    return this.store.change(`user:${uid}`, () => user(this.now()), u => {
      const o = u.offers.find(o => o.id === offerId);
      if (!o || this.now() - o.at > 7 * 86400000) throw new Error("offer_expired");
      if (o.granted) return u.entitlements;
      if (u.offers.some(x => x.transaction === transaction)) throw new Error("duplicate_transaction");
      const e = u.entitlements;
      if (o.placement === "RW-01") { e.themeUntil = Math.max(e.themeUntil, this.now()) + o.amount; e.selectedTheme = true; }
      if (o.placement === "RW-02") { e.frameUntil = Math.max(e.frameUntil, this.now()) + o.amount; e.selectedFrame = "reward"; }
      if (o.placement === "RW-03") e.coins += o.amount;
      if (o.placement === "RW-04") e.noAdsUntil = Math.max(e.noAdsUntil, this.now()) + o.amount;
      o.granted = true; o.transaction = transaction; u.lastReward = this.now();
      return e;
    });
  }
  async cosmetic(uid: string, action: string, expectedPrice?: number) {
    const s = await this.settings();
    const price = s.config.rewards.goldFrameCoins;
    if (action === "buy_gold" && expectedPrice !== undefined && expectedPrice !== price) throw new Error("Cijena se promijenila. Učitaj ponovo.");
    return this.store.change(`user:${uid}`, () => user(this.now()), u => {
      const e = u.entitlements;
      if (action === "buy_gold") { if (!e.goldFrame) { if (e.coins < price) throw new Error("Nedovoljno novčića"); e.coins -= price; e.goldFrame = true; } e.selectedFrame = "gold"; }
      else if (action === "theme_off") e.selectedTheme = false;
      else if (action === "theme_on" && e.themeUntil > this.now()) e.selectedTheme = true;
      else if (action === "frame_off") e.selectedFrame = "none";
      else if (action === "frame_on" && e.frameUntil > this.now()) e.selectedFrame = "reward";
      else throw new Error("Nedostupan izgled");
      return e;
    });
  }
  async baseCoins(client: AdsClient, matchId: string) {
    const s = await this.settings();
    return this.store.change(`user:${client.uid}`, () => user(this.now()), u => {
      if (!this.evaluate(s.config, client, u).placements["RW-03"]) return { eligible: false, entitlements: u.entitlements };
      const m = u.matches.find(m => m.id === matchId);
      if (!m || !s.config.games.includes(m.game)) return { eligible: false, entitlements: u.entitlements };
      if (m && !m.baseClaimed && this.now() - m.at < 600000) { m.baseClaimed = true; u.entitlements.coins += 10; }
      return { eligible: !!m && this.now() - m.at < 600000, entitlements: u.entitlements };
    });
  }
}
