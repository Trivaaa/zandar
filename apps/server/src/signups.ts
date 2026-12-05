import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { link, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { FastifyInstance } from "fastify";
import {
  CONSENT_TEXTS,
  consentCoversTopic,
  IOS_WAITLIST_TOPIC,
  isConsentTextId,
  isIosWaitlistPlace,
  isSignupTopic,
  normalizeEmail,
  type ConsentTextId,
  type IosWaitlistPlace,
  type SignupListResponse,
  type SignupTopic,
} from "@zandar/shared-types";

/**
 * Prijave za obavještenje o budućim igrama — jedan JSON fajl po (e-adresa, igra).
 *
 * Zašto NE `PersistenceAdapter`: njegov `save` je „posljednji piše" i ne zna da li
 * je fajl već postojao. Dva istovremena zahtjeva sa istom adresom bi oba javila
 * uspjeh i DVAPUT okinula `signup_succeeded`. Ovdje je upis `writeFile(tmp)` →
 * `link(tmp, cilj)`: `link` je atomičan i ekskluzivan, pa `EEXIST` znači
 * „već prijavljen" — i za dupli klik i za trku dva zahtjeva, jednim potezom.
 *
 * ⚠ Gdje fajlovi žive: `DATA_DIR` na Railwayu pokazuje na folder SOBA, a
 * hidracija (`persistence.loadAll`) čita svaki `.json` u njemu. Zato prijave idu
 * u PODFOLDER `_signups` — unutar istog volumena (preživljavaju deploy), ali van
 * `readdir` filtera soba i van dosega TTL sweepera. `SIGNUPS_DIR` ga nadjačava.
 * Staging i produkcija imaju zasebne volumene, pa i zasebne prijave.
 *
 * ⚠ Volumen nema backup. Gubitak volumena = gubitak adresa; povremeni export
 * (`GET /api/signups/export`) je jedina kopija van servera.
 */
export type SignupRecord = {
  /** Buduća igra ili iOS lista čekanja (`ios-app`). */
  game: SignupTopic;
  /** Već normalizovana (`normalizeEmail`). */
  email: string;
  consentTextId: ConsentTextId;
  /** Serversko vrijeme saglasnosti — ne klijentsko, klijentu se ne vjeruje. */
  consentedAt: number;
  createdAt: number;
  /** Samo iOS lista; stari zapisi ga nemaju. */
  source?: IosWaitlistPlace;
};

type SignupInput = Pick<SignupRecord, "game" | "email" | "consentTextId" | "source">;

/** Tijelo `POST /api/signups` → provjeren unos ili poruka greške (400). */
export function parseSignup(body: {
  game?: unknown;
  email?: unknown;
  consentTextId?: unknown;
  source?: unknown;
}): { ok: true; input: SignupInput } | { ok: false; error: string } {
  if (!isSignupTopic(body.game)) return { ok: false, error: "Nepoznata igra" };
  const email = normalizeEmail(body.email);
  if (!email) return { ok: false, error: "Neispravna e-adresa" };
  // Nepoznat id = ustajao klijent ili lažna saglasnost; bez teksta nema pristanka.
  if (!isConsentTextId(body.consentTextId) || !consentCoversTopic(body.consentTextId, body.game)) {
    return { ok: false, error: "Nedostaje saglasnost" };
  }
  const source = body.game === IOS_WAITLIST_TOPIC && isIosWaitlistPlace(body.source) ? body.source : null;
  return {
    ok: true,
    input: { game: body.game, email, consentTextId: body.consentTextId, ...(source ? { source } : {}) },
  };
}

export function signupsDir(): string {
  if (process.env.SIGNUPS_DIR) return resolve(process.env.SIGNUPS_DIR);
  const roomsDir = process.env.DATA_DIR || resolve(process.cwd(), ".data", "rooms");
  return join(roomsDir, "_signups");
}

/**
 * Ključ fajla. Hash, a ne sama adresa: `safeId` iz persistence-a bi `a@b.com` i
 * `ab@c.om` sveo na isto ime, a adresa u imenu fajla bi se vidjela u svakom
 * `ls`-u volumena.
 */
export function signupId(email: string, game: SignupTopic): string {
  return createHash("sha256").update(`${game}:${email}`).digest("hex").slice(0, 40);
}

export async function saveSignup(
  record: SignupRecord,
  dir: string = signupsDir(),
): Promise<{ created: boolean }> {
  await mkdir(dir, { recursive: true });
  const id = signupId(record.email, record.game);
  const file = join(dir, `${id}.json`);
  const tmp = join(dir, `${id}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  await writeFile(tmp, JSON.stringify(record), "utf8");
  try {
    await link(tmp, file);
    return { created: true };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return { created: false };
    throw err;
  } finally {
    await unlink(tmp).catch(() => undefined);
  }
}

/** Svi zapisi sa putanjom fajla; korumpiran fajl se preskače, isto kao kod soba. */
async function readEntries(dir: string): Promise<Array<{ file: string; record: SignupRecord }>> {
  let files: string[];
  try {
    files = await readdir(dir);
  } catch {
    return [];
  }
  const out: Array<{ file: string; record: SignupRecord }> = [];
  for (const name of files) {
    if (!name.endsWith(".json")) continue;
    const file = join(dir, name);
    try {
      out.push({ file, record: JSON.parse(await readFile(file, "utf8")) as SignupRecord });
    } catch {
      // korumpiran fajl
    }
  }
  return out;
}

export async function listSignups(dir: string = signupsDir()): Promise<SignupRecord[]> {
  return (await readEntries(dir)).map((e) => e.record).sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Najduži rok čuvanja — politika privatnosti obećava brisanje „najkasnije 24
 * mjeseca od prijave". Obećanje je tačno samo zato što ga ovaj automat drži;
 * brisanje „kad pošaljemo obavještenje" je ručno (export pa DELETE po adresi).
 */
export const SIGNUP_MAX_AGE_MS = 730 * 24 * 60 * 60 * 1000;

/** Obriši prijave starije od roka. Vraća broj obrisanih. */
export async function sweepExpiredSignups(
  now: number = Date.now(),
  dir: string = signupsDir(),
  maxAgeMs: number = SIGNUP_MAX_AGE_MS,
): Promise<number> {
  let removed = 0;
  for (const { file, record } of await readEntries(dir)) {
    if (typeof record.createdAt === "number" && now - record.createdAt > maxAgeMs) {
      await unlink(file).catch(() => undefined);
      removed++;
    }
  }
  return removed;
}

/**
 * Brisanje na zahtjev: SVE prijave jedne adrese, za sve igre. Poredi zapisani
 * `email`, a ne hash po trenutnom spisku igara — igra skinuta sa spiska ne smije
 * da ostavi prijavu koju više niko ne može naći.
 */
export async function removeSignupsForEmail(
  email: string,
  dir: string = signupsDir(),
): Promise<number> {
  let removed = 0;
  for (const { file, record } of await readEntries(dir)) {
    if (record.email === email) {
      await unlink(file).catch(() => undefined);
      removed++;
    }
  }
  return removed;
}

/**
 * CSV za ručnu analizu. Svako polje u navodnicima; vrijednost koja počinje sa
 * `= + - @` dobija apostrof, da je tabelarni program ne izvrši kao formulu.
 */
/**
 * Ruta za vlasnika, zahtjev nosi `ADMIN_TOKEN`.
 *
 * Token u ZAGLAVLJU, ne u `?token=`: Fastify loguje URL svakog zahtjeva, pa bi
 * query token završio u Railway logovima. Bez `ADMIN_TOKEN`-a, ili sa pogrešnim
 * tokenom, odgovor je ISTI 404 kao za nepostojeću rutu — endpoint se ne odaje.
 */
export function isAdmin(authorization: string | undefined): boolean {
  const expected = process.env.ADMIN_TOKEN;
  const header = authorization ?? "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  return Boolean(expected && given && tokenMatches(given, expected));
}

/** Pregled prijava za `/admin/prijave`. Izlaze samo polja koja pregled crta. */
export function registerSignupListRoute(app: FastifyInstance, dir: () => string = signupsDir): void {
  app.get("/api/signups", async (request, reply) => {
    if (!isAdmin(request.headers.authorization)) {
      return reply.callNotFound();
    }
    const signups = (await listSignups(dir())).map(({ game, email, createdAt, source }) => ({
      game,
      email,
      createdAt,
      ...(source ? { source } : {}),
    }));
    const body: SignupListResponse = { signups };
    return reply.header("cache-control", "no-store").send(body);
  });
}

export function signupsToCsv(records: readonly SignupRecord[]): string {
  const cell = (value: string) => {
    const safe = /^[=+@-]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const header = ["game", "email", "consentTextId", "consentText", "consentedAt", "createdAt", "source"];
  const rows = records.map((r) =>
    [
      r.game,
      r.email,
      r.consentTextId,
      CONSENT_TEXTS[r.consentTextId] ?? "",
      new Date(r.consentedAt).toISOString(),
      new Date(r.createdAt).toISOString(),
      r.source ?? "",
    ].map(cell),
  );
  return [header.map(cell), ...rows].map((row) => row.join(",")).join("\n") + "\n";
}

/** Poređenje tokena u konstantnom vremenu (hash izjednačava dužine). */
export function tokenMatches(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
