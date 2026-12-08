import type { FastifyInstance } from "fastify";
import { AD_PLACEMENTS, validateAdsConfig, type RewardPlacement } from "@zandar/shared-types";
import type { AuthUser } from "../auth/idToken";
import type { ProfileStore } from "../profile/store";
import { isAdmin } from "../signups";
import { SlidingWindowLimiter } from "../rateLimit";
import { AdsService, type AdsClient } from "./service";
import { createAdsStore } from "./store";
import { createSsvVerifier } from "./ssv";

export const adsService = new AdsService(createAdsStore(), process.env.APP_ENV ?? "development");

/** How long the periodic `config` poll reuses a player's completed-match count. */
export const COMPLETED_TTL_MS = 120_000;
/**
 * Completed-match count for the 60 s `config` poll only: it used to read the
 * profile on every poll. `forget(uid)` runs when a result is recorded, so the
 * first poll after a match sees the new count. The generation guard keeps a
 * read that was in flight during `forget` from caching the old count.
 * Decisions that matter at once (reserve, offer, base coins…) read fresh.
 */
export class CompletedCache {
  private entries = new Map<string, { completed: number; at: number }>();
  private gens = new Map<string, { gen: number; at: number }>();
  constructor(readonly now: () => number = Date.now, readonly ttlMs = COMPLETED_TTL_MS) {}
  async get(uid: string, load: () => Promise<number>): Promise<number> {
    const hit = this.entries.get(uid);
    if (hit && this.now() - hit.at < this.ttlMs) return hit.completed;
    const gen = this.gens.get(uid)?.gen ?? 0;
    const completed = await load();
    if ((this.gens.get(uid)?.gen ?? 0) === gen) this.entries.set(uid, { completed, at: this.now() });
    return completed;
  }
  forget(uid: string): void {
    this.entries.delete(uid);
    this.gens.set(uid, { gen: (this.gens.get(uid)?.gen ?? 0) + 1, at: this.now() });
  }
  sweep(): void {
    const now = this.now();
    for (const [uid, e] of this.entries) if (now - e.at >= this.ttlMs) this.entries.delete(uid);
    // A generation only matters while a read is in flight (milliseconds); keep it a TTL to be safe.
    for (const [uid, g] of this.gens) if (now - g.at >= this.ttlMs) this.gens.delete(uid);
  }
}
const completedCache = new CompletedCache();
/** Call after a player's match result is recorded (`completedMatches` changed). */
export function forgetCompleted(uid: string): void { completedCache.forget(uid); }

type RequireUser = (request: { headers: { authorization?: string | undefined } }, reply: { code: (status: number) => { send: (body: unknown) => unknown } }) => Promise<AuthUser | null>;
export function registerAdsRoutes(app: FastifyInstance, deps: { requireUser: RequireUser; store: ProfileStore; service?: AdsService; completed?: CompletedCache }) {
  const ads = deps.service ?? adsService;
  const completed = deps.completed ?? completedCache;
  const limiter = new SlidingWindowLimiter(120, 60000);
  const verifySsv = createSsvVerifier();
  const timer = setInterval(() => { limiter.sweep(); completed.sweep(); }, 300000); timer.unref();
  app.addHook("onClose", async () => clearInterval(timer));
  app.get("/api/admin/ads", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!isAdmin(req.headers.authorization)) return reply.callNotFound();
    return ads.admin();
  });
  app.post<{ Body: { action: string; config?: unknown; revision: number; targetRevision?: number; note?: string } }>("/api/admin/ads", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!isAdmin(req.headers.authorization)) return reply.callNotFound();
    const b = req.body;
    try {
      if (b.action === "validate") return { valid: true, config: validateAdsConfig(b.config) };
      if (!["draft", "publish", "rollback", "kill"].includes(b.action)) return reply.code(400).send({ error: "Nepoznata radnja" });
      return await ads.edit(b.action as "draft" | "publish" | "rollback" | "kill", b.action === "rollback" ? b.targetRevision : b.config, b.revision, b.note ?? b.action);
    } catch (e) { return reply.code(409).send({ error: e instanceof Error ? e.message : "ads_config_error" }); }
  });
  app.post<{ Body: { action?: string; version?: number; capabilities?: string[]; placement?: string; matchId?: string; offerId?: string; cosmetic?: string; revision?: number; expectedPrice?: number } }>("/api/ads/config", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store"); reply.header("Vary", "Authorization");
    if (!ads.available()) return reply.code(503).send({ error: "ads_unavailable" });
    const who = await deps.requireUser(req, reply); if (!who) return;
    if (!limiter.tryHit(who.uid)) return reply.code(429).send({ error: "rate_limited" });
    const b = req.body;
    if (!b || !Number.isInteger(b.version) || !Array.isArray(b.capabilities) || b.capabilities.length > 20 || b.capabilities.some(c => typeof c !== "string") || (b.matchId !== undefined && (typeof b.matchId !== "string" || b.matchId.length > 200))) return reply.code(400).send({ error: "invalid_client" });
    const loadCompleted = async () => (await deps.store.getProfile(who.uid))?.completedMatches ?? 0;
    const action = b.action ?? "config";
    // Only the periodic poll uses the cache; every other action reads fresh, as before.
    const count = action === "config" ? await completed.get(who.uid, loadCompleted) : await loadCompleted();
    const client: AdsClient = { uid: who.uid, anonymous: who.anonymous, version: b.version!, capabilities: b.capabilities, completed: count };
    try {
      switch (b.action ?? "config") {
        case "config": return await ads.snapshot(client);
        case "reserve": return await ads.reserve(client, b.matchId ?? "");
        case "offer":
          if (!AD_PLACEMENTS.includes(b.placement as RewardPlacement) || !b.placement?.startsWith("RW")) return reply.code(400).send({ error: "invalid_placement" });
          if (!Number.isInteger(b.revision)) return reply.code(400).send({ error: "missing_revision" });
          return await ads.offer(client, b.placement as RewardPlacement, b.matchId ?? "", b.revision);
        case "test_grant": return await ads.grantTest(client, b.offerId ?? "");
        case "cosmetic":
          if (b.cosmetic === "buy_gold" && !Number.isInteger(b.expectedPrice)) return reply.code(400).send({ error: "missing_price" });
          return await ads.cosmetic(who.uid, b.cosmetic ?? "", b.expectedPrice);
        case "base_coins": return await ads.baseCoins(client, b.matchId ?? "");
        default: return reply.code(400).send({ error: "invalid_action" });
      }
    } catch (e) { return reply.code(409).send({ error: e instanceof Error ? e.message : "ads_unavailable" }); }
  });
  app.get("/api/ads/ssv", async (req, reply) => {
    // Real SSV can be exercised on staging only with an explicitly configured unit.
    if (!ads.available() || !process.env.ADMOB_SSV_AD_UNIT) return reply.code(503).send({ error: "ssv_disabled" });
    try {
      const p = await verifySsv(req.raw.url?.split("?")[1] ?? "");
      if (p.get("ad_unit") !== process.env.ADMOB_SSV_AD_UNIT) throw new Error("wrong_ad_unit");
      const timestamp = Number(p.get("timestamp"));
      if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 7 * 86400000) throw new Error("stale_ssv");
      const [uid, offer] = JSON.parse(Buffer.from(p.get("custom_data") ?? "", "base64url").toString()) as [string, string];
      if (!uid || !offer || p.get("user_id") !== uid || !p.get("transaction_id")) throw new Error("invalid_offer");
      await ads.grant(uid, offer, p.get("transaction_id")!);
      return { ok: true };
    } catch { return reply.code(400).send({ error: "invalid_ssv" }); }
  });
}
