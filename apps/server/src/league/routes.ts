import type { FastifyInstance } from "fastify";
import type { LeagueErrorCode } from "@zandar/shared-types";

import type { AuthUser } from "../auth/idToken";
import type { ProfileStore } from "../profile/store";
import { SlidingWindowLimiter } from "../rateLimit";
import { isAdmin } from "../signups";
import type { JoinOptions, LeagueService } from "./service";

/**
 * Rute Sedmične Raub lige (discovery §4.4).
 *
 * Javno (bez tokena): tekuća tabela i konačna tabela po id-ju — iz keša, bez
 * čitanja Firestorea po pregledu. Sa tokenom: moj status, upis, prijava za
 * sljedeću. Operater: Bearer `ADMIN_TOKEN`, inače 404 (kao `/api/admin/ads`).
 */

type RequireUser = (
  request: { headers: { authorization?: string | undefined } },
  reply: { code: (status: number) => { send: (body: unknown) => unknown } },
) => Promise<AuthUser | null>;

export type LeagueRouteDeps = {
  service: LeagueService;
  requireUser: RequireUser;
  /** Opcioni token: javna tabela označi „ti" kad ga ima, a bez njega radi i dalje. */
  optionalUser?: (authorization: string | undefined) => Promise<AuthUser | null>;
  store: Pick<ProfileStore, "getProfile">;
};

const ERROR_STATUS: Record<LeagueErrorCode, number> = {
  needs_account: 403,
  needs_nickname: 409,
  no_league: 404,
  league_closed: 409,
  already_running: 409,
  unavailable: 503,
};

const LEAGUE_ID = /^r\d{1,6}$/;

type JoinBody = { emailConsent?: unknown; guestId?: unknown; platform?: unknown };

function joinOptions(b: JoinBody | undefined): JoinOptions {
  const guestId = typeof b?.guestId === "string" && b.guestId.length <= 100 ? b.guestId : undefined;
  const platform: JoinOptions["platform"] = b?.platform === "web" || b?.platform === "android" ? b.platform : undefined;
  return {
    emailConsent: b?.emailConsent === true,
    ...(guestId ? { guestId } : {}),
    ...(platform ? { platform } : {}),
  };
}

export function registerLeagueRoutes(app: FastifyInstance, deps: LeagueRouteDeps): void {
  const { service } = deps;
  const publicLimiter = new SlidingWindowLimiter(120, 60_000);
  const userLimiter = new SlidingWindowLimiter(30, 60_000);
  const timer = setInterval(() => {
    publicLimiter.sweep();
    userLimiter.sweep();
  }, 5 * 60_000);
  timer.unref();
  app.addHook("onClose", async () => clearInterval(timer));

  const viewer = async (authorization: string | undefined) =>
    authorization && deps.optionalUser ? (await deps.optionalUser(authorization).catch(() => null))?.uid : undefined;

  /** Igrač sa profilom: nadimak i avatar se uzimaju sa servera, ne od klijenta. */
  const leagueUser = async (user: AuthUser) => {
    const profile = await deps.store.getProfile(user.uid);
    return {
      uid: user.uid,
      anonymous: user.anonymous,
      ...(user.email ? { email: user.email } : {}),
      ...(profile?.nickname ? { nickname: profile.nickname } : {}),
      ...(profile?.avatar ? { avatar: profile.avatar } : {}),
    };
  };

  // ── Javno ──
  app.get("/api/league/current", async (req, reply) => {
    if (!publicLimiter.tryHit(req.ip)) return reply.code(429).send({ error: "rate_limited" });
    const uid = await viewer(req.headers.authorization);
    // Sa tokenom odgovor nosi „me", pa se ne kešira dijeljeno.
    reply.header("Cache-Control", uid ? "private, no-store" : "public, max-age=30");
    reply.header("Vary", "Authorization");
    return service.board(uid);
  });

  app.get<{ Params: { id: string } }>("/api/league/:id", async (req, reply) => {
    if (!publicLimiter.tryHit(req.ip)) return reply.code(429).send({ error: "rate_limited" });
    if (!LEAGUE_ID.test(req.params.id)) return reply.code(404).send({ error: "no_league" });
    const uid = await viewer(req.headers.authorization);
    const board = await service.boardFor(req.params.id, uid);
    if (!board) return reply.code(404).send({ error: "no_league" });
    reply.header("Cache-Control", uid ? "private, no-store" : "public, max-age=60");
    reply.header("Vary", "Authorization");
    return board;
  });

  // ── Sa tokenom ──
  app.get("/api/league/me", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const user = await deps.requireUser(req, reply);
    if (!user) return;
    if (!userLimiter.tryHit(user.uid)) return reply.code(429).send({ error: "rate_limited" });
    return service.me(user);
  });

  app.post<{ Body: JoinBody }>("/api/league/join", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const user = await deps.requireUser(req, reply);
    if (!user) return;
    if (!userLimiter.tryHit(user.uid)) return reply.code(429).send({ error: "rate_limited" });
    const r = await service.join(await leagueUser(user), joinOptions(req.body));
    if (!r.ok) return reply.code(ERROR_STATUS[r.code]).send({ error: r.code });
    return r.value;
  });

  app.post<{ Body: JoinBody }>("/api/league/signup", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const user = await deps.requireUser(req, reply);
    if (!user) return;
    if (!userLimiter.tryHit(user.uid)) return reply.code(429).send({ error: "rate_limited" });
    const r = await service.signup(await leagueUser(user), joinOptions(req.body));
    if (!r.ok) return reply.code(ERROR_STATUS[r.code]).send({ error: r.code });
    return r.value;
  });

  app.delete("/api/league/signup", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const user = await deps.requireUser(req, reply);
    if (!user) return;
    if (!userLimiter.tryHit(user.uid)) return reply.code(429).send({ error: "rate_limited" });
    await service.cancelSignup(user.uid);
    return reply.code(204).send();
  });

  // ── Operater ──
  app.get<{ Querystring: { format?: string } }>("/api/admin/league", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!isAdmin(req.headers.authorization)) return reply.callNotFound();
    const view = await service.adminView();
    if (req.query.format !== "csv") return view;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["vrsta", "nadimak", "email", "saglasnost_mejl", "mjesto", "bodovi", "partije", "izvor"].join(","),
      ...view.participants.map((p) =>
        ["ucesnik", p.nickname, p.email, p.emailConsent ? "da" : "ne", p.ranked ? p.rank : "", p.points, p.used, p.source].map(esc).join(","),
      ),
      ...view.signups.map((s) => ["prijava", s.nickname, s.email, s.emailConsent ? "da" : "ne", "", "", "", "prijava"].map(esc).join(",")),
    ];
    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", `attachment; filename="liga-${view.league?.id ?? "prijave"}.csv"`);
    return "﻿" + lines.join("\n");
  });

  /** Mejling lista jedne lige (`?id=r1`) ili prijava za sljedeću (`?id=next`): CSV `email,nadimak`. */
  app.get<{ Querystring: { id?: string } }>("/api/admin/league/emails", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!isAdmin(req.headers.authorization)) return reply.callNotFound();
    const id = req.query.id ?? "";
    if (id !== "next" && !/^r\d{1,6}$/.test(id)) return reply.code(400).send({ error: "Nepoznata lista" });
    const list = await service.mailingList(id);
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = ["email,nadimak", ...list.map((p) => [p.email, p.nickname].map(esc).join(","))];
    reply.header("Content-Type", "text/csv; charset=utf-8");
    reply.header("Content-Disposition", `attachment; filename="liga-${id === "next" ? "prijave" : id}-mejlovi.csv"`);
    return "\uFEFF" + lines.join("\n");
  });

  app.post<{ Body: { action?: string; startsAt?: unknown; durationMs?: unknown; name?: unknown } }>(
    "/api/admin/league",
    async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      if (!isAdmin(req.headers.authorization)) return reply.callNotFound();
      const b = req.body ?? {};
      if (b.action === "launch") {
        const startsAt = typeof b.startsAt === "number" && Number.isFinite(b.startsAt) ? b.startsAt : undefined;
        const durationMs =
          typeof b.durationMs === "number" && b.durationMs >= 60_000 && b.durationMs <= 31 * 86_400_000 ? b.durationMs : undefined;
        const name = typeof b.name === "string" && b.name.trim().length <= 80 ? b.name : undefined;
        const r = await service.launch({ ...(startsAt !== undefined ? { startsAt } : {}), ...(durationMs ? { durationMs } : {}), ...(name ? { name } : {}) });
        if (!r.ok) return reply.code(ERROR_STATUS[r.code]).send({ error: r.code });
        return r.value;
      }
      if (b.action === "activate") return { activated: await service.activateSignups() };
      if (b.action === "end_now") {
        const r = await service.endNow();
        if (!r.ok) return reply.code(ERROR_STATUS[r.code]).send({ error: r.code });
        return r.value;
      }
      if (b.action === "finalize") {
        await service.tick();
        return service.adminView();
      }
      return reply.code(400).send({ error: "Nepoznata radnja" });
    },
  );
}
