import type { FastifyInstance } from "fastify";

import { nicknameChangeAllowedAt, parseProfileAvatar } from "@zandar/shared-types";

import type { AuthUser } from "../auth/idToken";
import type { IdentityAdmin } from "../google/identityToolkit";
import { abandonGuest, deleteAccount } from "./cleanup";
import { relationOf, severOnBlock } from "./friends";
import { canSeeStats, sharedStats } from "./statsAccess";
import { SlidingWindowLimiter } from "../rateLimit";
import { evaluateNickname } from "./nickname";
import { matchesByGameFull, REPORT_REASONS, type ProfileStore, type ReportReason } from "./store";

/**
 * Rute profila (SPEC_IDENTITET §6.2, §6.4, §7). Sve traže Firebase token;
 * izmjene traže NALOG — anonimni gost dobija 403 `account_required`.
 */

type RequireUser = (
  request: { headers: { authorization?: string | undefined } },
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
) => Promise<AuthUser | null>;

/** C3/C6: brisanje traži prijavu iz zadnjih 5 minuta (kao Firebase za osjetljive radnje). */
export const RECENT_LOGIN_MS = 5 * 60 * 1000;

/** Prijave: pregled je ručni, pa ih jedan igrač ne smije zatrpati. */
const REPORTS_PER_DAY = 10;

/** Provjera dok igrač kuca (0,5 s debounce) — 60 u minuti je daleko iznad ruke. */
const NICKNAME_LIMIT_PER_MINUTE = 60;

export function registerProfileRoutes(
  app: FastifyInstance,
  deps: {
    store: ProfileStore;
    requireUser: RequireUser;
    /** Firebase Auth admin; `null` = brišu se samo podaci, ne i Firebase nalog. */
    identity?: IdentityAdmin | null;
    /** Brisanje naloga: odveži sve push uređaje tog naloga (T3). */
    unbindDevices?: (uid: string) => void;
    deleteAdsData?: (uid: string) => Promise<void>;
    /** Promijenio se broj zahtjeva ovih igrača (blokada briše zahtjeve). */
    onFriendsChanged?: (uids: string[]) => void;
    /**
     * SPEC_STATISTIKA v0.3: oba igrača su sada za istim PRIVATNIM stolom
     * `roomId` (soba postoji, nije brza igra, oba `uid`-a sjede). Bez nje
     * statistiku vide samo prijatelji.
     */
    sharesPrivateTable?: (viewerUid: string, targetUid: string, roomId: string) => boolean;
    now?: () => number;
  },
): void {
  const { store, requireUser } = deps;
  const now = deps.now ?? Date.now;
  const nicknameLimiter = new SlidingWindowLimiter(NICKNAME_LIMIT_PER_MINUTE, 60_000);
  const reportLimiter = new SlidingWindowLimiter(REPORTS_PER_DAY, 24 * 60 * 60 * 1000);
  setInterval(() => {
    nicknameLimiter.sweep();
    reportLimiter.sweep();
  }, 5 * 60_000).unref();

  /** Vlasnik javnog ID-a (ključ nadimka), ili `null` kad profila nema. */
  async function targetOf(profileId: string): Promise<{ uid: string; nickname: string } | null> {
    const uid = await store.uidForNickname(profileId.toLowerCase());
    const profile = uid ? await store.getProfile(uid) : null;
    return uid && profile?.nickname ? { uid, nickname: profile.nickname } : null;
  }

  async function me(user: AuthUser) {
    const profile = await store.getProfile(user.uid);
    return {
      uid: user.uid,
      anonymous: user.anonymous,
      completedMatches: profile?.completedMatches ?? 0,
      /** Po igri, uvijek sve igre (0 = nema partija ili su odigrane prije brojača). */
      completedMatchesByGame: matchesByGameFull(profile?.completedMatchesByGame),
      /** SPEC_STATISTIKA F0: pobjede, porazi, napuštanja i niz po igri; prazno za stari profil. */
      stats: profile?.stats ?? { v: 1, since: null, byGame: {} },
      /** v0.3: vide li prijatelji i igrači za privatnim stolom statistiku. */
      statsVisible: profile?.statsHidden !== true,
      nickname: profile?.nickname ?? null,
      avatar: profile?.avatar ?? null,
      /** Kad je nadimak zaključan (P2); `null` = smije se mijenjati. */
      nicknameChangeAllowedAt: profile?.nickname
        ? nicknameChangeAllowedAt(profile.nicknameChangedAt ?? null, now())
        : null,
    };
  }

  type Reply = { code: (status: number) => { send: (body: unknown) => unknown } };

  function storeUnavailable(reply: Reply, err: unknown, where: string) {
    app.log.error(`[profile] ${where}: ${String(err).slice(0, 300)}`);
    return reply.code(503).send({ error: "Profil trenutno nije dostupan", code: "store_unavailable" });
  }

  function accountRequired(user: AuthUser, reply: Reply): boolean {
    if (!user.anonymous) return false;
    reply.code(403).send({ error: "Potreban je nalog", code: "account_required" });
    return true;
  }

  function rateLimited(user: AuthUser, reply: Reply): boolean {
    if (nicknameLimiter.tryHit(user.uid)) return false;
    reply.code(429).send({ error: "Previše pokušaja", code: "rate_limited" });
    return true;
  }

  app.get("/api/me", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    try {
      return await me(user);
    } catch (err) {
      return storeUnavailable(reply, err, "/api/me");
    }
  });

  app.get<{ Querystring: { n?: string } }>("/api/nicknames/check", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (rateLimited(user, reply)) return reply;
    try {
      const verdict = await evaluateNickname(request.query.n ?? "", user.uid, store, { now: now() });
      // Ključ je interni detalj skladišta.
      if (verdict.status === "free" || verdict.status === "own") {
        return { status: verdict.status, nickname: verdict.nickname };
      }
      return verdict;
    } catch (err) {
      return storeUnavailable(reply, err, "/api/nicknames/check");
    }
  });

  app.put<{ Body: { nickname?: unknown } }>("/api/me/nickname", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (accountRequired(user, reply)) return reply;
    if (rateLimited(user, reply)) return reply;
    try {
      const t = now();
      const verdict = await evaluateNickname(request.body?.nickname, user.uid, store, { now: t });
      if (verdict.status === "invalid") return reply.code(400).send({ code: "invalid", ...verdict });
      if (verdict.status === "blocked") return reply.code(400).send({ code: "blocked" });
      if (verdict.status === "taken") {
        return reply.code(409).send({ code: "taken", suggestions: verdict.suggestions });
      }
      const result = await store.setNickname(user.uid, verdict.nickname, verdict.key, t);
      if (!result.ok && result.reason === "locked") {
        return reply.code(423).send({ code: "locked", allowedAt: result.allowedAt });
      }
      if (!result.ok) return reply.code(409).send({ code: "taken", suggestions: [] });
      return await me(user);
    } catch (err) {
      return storeUnavailable(reply, err, "PUT /api/me/nickname");
    }
  });

  /**
   * T6: gost se prijavio na postojeći nalog. Klijent PRIJE prijave zapamti
   * token gosta i poslije uspjeha ga šalje ovdje — tako se gost briše samo
   * kad je prijava stvarno uspjela, a ne kad je lozinka bila pogrešna.
   */
  app.post("/api/me/abandon", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (!user.anonymous) {
      return reply.code(403).send({ error: "Samo gost", code: "guest_only" });
    }
    try {
      await deps.deleteAdsData?.(user.uid);
      await abandonGuest(user.uid, { store, identity: deps.identity ?? null });
      return reply.code(204).send();
    } catch (err) {
      return storeUnavailable(reply, err, "POST /api/me/abandon");
    }
  });

  /**
   * Tok c — brisanje naloga. Tek poslije ponovne prijave (C3/C6): token mora
   * nositi prijavu iz zadnjih 5 minuta, inače 401 `recent_login_required`.
   */
  app.delete("/api/me", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (accountRequired(user, reply)) return reply;
    if (user.authTime === undefined || now() - user.authTime > RECENT_LOGIN_MS) {
      return reply.code(401).send({ error: "Potrebna je ponovna prijava", code: "recent_login_required" });
    }
    try {
      await deps.deleteAdsData?.(user.uid);
      await deleteAccount(user.uid, {
        store,
        identity: deps.identity ?? null,
        unbindDevices: deps.unbindDevices ?? (() => {}),
      }, now());
      return reply.code(204).send();
    } catch (err) {
      return storeUnavailable(reply, err, "DELETE /api/me");
    }
  });

  /**
   * Tuđi profil (T1/T2, F2–F5): javno lice naloga — nadimak, avatar, broj
   * partija. NIKAD e-mail ni način prijave (G4). Gost i bot nemaju profil
   * (njihov `profileId` je `null`), pa ih ova ruta ne može ni naći.
   */
  app.get<{ Params: { profileId: string }; Querystring: { room?: string } }>("/api/profiles/:profileId", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    try {
      const uid = await store.uidForNickname(request.params.profileId.toLowerCase());
      const profile = uid ? await store.getProfile(uid) : null;
      if (!uid || !profile?.nickname) return reply.code(404).send({ code: "not_found" });
      // F2–F5 i „blocked" — uvijek iz ugla gledaoca (friends.ts).
      const relation = await relationOf(store, user.uid, uid);
      // SPEC_STATISTIKA v0.3: prijatelj ili isti privatni sto; soba iz upita
      // se provjerava na serveru (`sharesPrivateTable`), ne vjeruje se klijentu.
      const room = typeof request.query.room === "string" ? request.query.room : null;
      const stats =
        profile.stats &&
        canSeeStats({
          relation,
          blockedEitherWay: relation === "blocked" || (await store.isBlocked(uid, user.uid)),
          hidden: profile.statsHidden === true,
          sharesPrivateTable: room !== null && (deps.sharesPrivateTable?.(user.uid, uid, room) ?? false),
        })
          ? sharedStats(profile.stats)
          : undefined;
      return {
        profileId: profile.nicknameKey,
        nickname: profile.nickname,
        avatar: profile.avatar ?? null,
        completedMatches: profile.completedMatches,
        relation,
        ...(stats ? { stats } : {}),
      };
    } catch (err) {
      return storeUnavailable(reply, err, "GET /api/profiles/:id");
    }
  });

  /**
   * §6.9 Blokiraj / Odblokiraj — samo nalog (blokada štiti od zahtjeva i
   * poziva, a njih imaju samo nalozi). Tiho: drugi igrač ne saznaje ništa.
   */
  for (const method of ["POST", "DELETE"] as const) {
    app.route<{ Params: { profileId: string } }>({
      method,
      url: "/api/blocks/:profileId",
      handler: async (request, reply) => {
        const user = await requireUser(request, reply);
        if (!user) return reply;
        if (accountRequired(user, reply)) return reply;
        try {
          const target = await targetOf(request.params.profileId);
          if (!target) return reply.code(404).send({ code: "not_found" });
          if (target.uid === user.uid) return reply.code(400).send({ code: "self" });
          await store.setBlock(user.uid, target.uid, method === "POST", now());
          if (method === "POST") {
            // §6.9: blokada briše prijateljstvo i zahtjeve u oba smjera.
            await severOnBlock(store, user.uid, target.uid);
            deps.onFriendsChanged?.([user.uid, target.uid]);
          }
          return reply.code(204).send();
        } catch (err) {
          return storeUnavailable(reply, err, `${method} /api/blocks`);
        }
      },
    });
  }

  /**
   * §6.9 Prijava igrača — svako prijavljen (i gost: uvredljiv nadimak vidi i
   * on). Upis + upozorenje u logu servera; pregled je ručni (preimenovanje
   * nadimka ili suspenzija), V1 nema admin ekran.
   */
  app.post<{ Body: { profileId?: unknown; reason?: unknown } }>("/api/reports", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    const reason = REPORT_REASONS.find((r) => r === request.body?.reason);
    const profileId = typeof request.body?.profileId === "string" ? request.body.profileId : null;
    if (!reason || !profileId) return reply.code(400).send({ code: "invalid" });
    if (!reportLimiter.tryHit(user.uid)) {
      return reply.code(429).send({ error: "Previše prijava", code: "rate_limited" });
    }
    try {
      const target = await targetOf(profileId);
      if (!target) return reply.code(404).send({ code: "not_found" });
      if (target.uid === user.uid) return reply.code(400).send({ code: "self" });
      await store.addReport({
        reporterUid: user.uid,
        reportedUid: target.uid,
        nickname: target.nickname,
        reason: reason as ReportReason,
        at: now(),
      });
      app.log.warn(`🚩 Prijava igrača: „${target.nickname}" (${reason}) — pregledati ručno`);
      return reply.code(204).send();
    } catch (err) {
      return storeUnavailable(reply, err, "POST /api/reports");
    }
  });

  /** SPEC_STATISTIKA v0.3: prekidač „Statistiku vide prijatelji i igrači za privatnim stolom" (samo nalog). */
  app.put<{ Body: { visible?: unknown } }>("/api/me/stats-visibility", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (accountRequired(user, reply)) return reply;
    const visible = request.body?.visible;
    if (typeof visible !== "boolean") return reply.code(400).send({ code: "invalid" });
    try {
      await store.setStatsHidden(user.uid, !visible, now());
      return await me(user);
    } catch (err) {
      return storeUnavailable(reply, err, "PUT /api/me/stats-visibility");
    }
  });

  app.put<{ Body: { avatar?: unknown } }>("/api/me/avatar", async (request, reply) => {
    const user = await requireUser(request, reply);
    if (!user) return reply;
    if (accountRequired(user, reply)) return reply;
    const avatar = parseProfileAvatar(request.body?.avatar);
    if (!avatar) return reply.code(400).send({ code: "invalid" });
    try {
      await store.setAvatar(user.uid, avatar, now());
      return await me(user);
    } catch (err) {
      return storeUnavailable(reply, err, "PUT /api/me/avatar");
    }
  });
}
