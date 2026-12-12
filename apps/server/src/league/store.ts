import type { LeagueSummary } from "@zandar/shared-types";

import { createFirestore, docId, FIRESTORE_SCOPE, FirestoreConflictError, type Firestore } from "../google/firestore";
import { createAccessTokenSource, parseServiceAccount } from "../google/serviceAuth";
import type { League, LeagueEntry } from "./rules";

/**
 * Skladište lige (samo server). Isti obrazac kao `ads/store.ts`: JSON u polju
 * `json`, izmjena kroz čitanje + `updateTime` preduslov + ponovni pokušaj, pa
 * dva istovremena upisa (dvije partije istog igrača) ne gaze jedan drugog.
 *
 * Kolekcije po okruženju (`APP_ENV`), odvojene i od Firebase projekta:
 * - `league_<env>/meta` — tekuća liga, zadnji broj, istorija pobjednika
 * - `league_<env>/<leagueId>` — liga (pravila zamrznuta, konačna tabela)
 * - `league_entries_<env>/<leagueId>__<uid>` — učesnik (polja `leagueId`, `uid` za upit)
 * - `league_signups_<env>/<uid>` — prijava za sljedeću ligu (polje `status` za upit)
 */

export type LeagueMeta = {
  currentId: string | null;
  lastNumber: number;
  /** Završene lige, najnovija prva (najviše `HISTORY_MAX`). */
  history: LeagueSummary[];
};

export type LeagueSignup = {
  uid: string;
  nickname: string;
  email?: string;
  emailConsent: boolean;
  createdAt: number;
  status: "pending" | "converted";
  /** Liga u koju je prijava pretvorena (jednom — AC-53). */
  leagueId?: string;
  convertedAt?: number;
};

export const HISTORY_MAX = 20;
export const EMPTY_META: LeagueMeta = { currentId: null, lastNumber: 0, history: [] };

/** Najniži sloj: dokumenti sa verzijom. Firestore i memorija ga implementiraju. */
export interface DocBackend {
  readonly durable: boolean;
  read(col: string, id: string): Promise<{ json: string; version: string } | null>;
  /** `version: null` = dokument ne smije postojati. Neispunjen uslov → `FirestoreConflictError`. */
  write(col: string, id: string, json: string, extra: Record<string, string>, version: string | null): Promise<void>;
  remove(col: string, id: string): Promise<void>;
  list(col: string, field: string, value: string): Promise<string[]>;
}

const MAX_TRIES = 8;

export class LeagueStore {
  constructor(private readonly db: DocBackend) {}

  get durable(): boolean {
    return this.db.durable;
  }

  private async read<T>(col: string, id: string): Promise<T | null> {
    const doc = await this.db.read(col, id);
    return doc ? (JSON.parse(doc.json) as T) : null;
  }

  /**
   * Čitaj–izmijeni–upiši sa preduslovom. `fn` dobija kopiju (ili `null`) i
   * vraća novu vrijednost (`undefined` = bez upisa) i rezultat.
   */
  private async change<T, R>(
    col: string,
    id: string,
    fn: (value: T | null) => { value?: T; result: R },
    extra: (value: T) => Record<string, string> = () => ({}),
  ): Promise<R> {
    for (let i = 0; i < MAX_TRIES; i++) {
      const doc = await this.db.read(col, id);
      const current = doc ? (JSON.parse(doc.json) as T) : null;
      const { value, result } = fn(current);
      if (value === undefined) return result;
      try {
        await this.db.write(col, id, JSON.stringify(value), extra(value), doc ? doc.version : null);
        return result;
      } catch (err) {
        if (!(err instanceof FirestoreConflictError)) throw err;
      }
    }
    throw new Error("league_store_conflict");
  }

  // ── Meta i lige ──────────────────────────────────────────────────────────

  async meta(): Promise<LeagueMeta> {
    return (await this.read<LeagueMeta>("league", "meta")) ?? structuredClone(EMPTY_META);
  }

  changeMeta<R>(fn: (m: LeagueMeta) => { value?: LeagueMeta; result: R }): Promise<R> {
    return this.change<LeagueMeta, R>("league", "meta", (m) => fn(m ?? structuredClone(EMPTY_META)));
  }

  league(id: string): Promise<League | null> {
    return this.read<League>("league", `L-${id}`);
  }

  changeLeague<R>(id: string, fn: (l: League | null) => { value?: League; result: R }): Promise<R> {
    return this.change<League, R>("league", `L-${id}`, fn);
  }

  // ── Učesnici ─────────────────────────────────────────────────────────────

  entry(leagueId: string, uid: string): Promise<LeagueEntry | null> {
    return this.read<LeagueEntry>("entries", docId(leagueId, uid));
  }

  changeEntry<R>(
    leagueId: string,
    uid: string,
    fn: (e: LeagueEntry | null) => { value?: LeagueEntry; result: R },
  ): Promise<R> {
    return this.change<LeagueEntry, R>("entries", docId(leagueId, uid), fn, (e) => ({ leagueId: e.leagueId, uid: e.uid }));
  }

  async entries(leagueId: string): Promise<LeagueEntry[]> {
    return (await this.db.list("entries", "leagueId", leagueId)).map((j) => JSON.parse(j) as LeagueEntry);
  }

  async entriesOf(uid: string): Promise<LeagueEntry[]> {
    return (await this.db.list("entries", "uid", uid)).map((j) => JSON.parse(j) as LeagueEntry);
  }

  removeEntry(leagueId: string, uid: string): Promise<void> {
    return this.db.remove("entries", docId(leagueId, uid));
  }

  // ── Prijave za sljedeću ligu ─────────────────────────────────────────────

  signup(uid: string): Promise<LeagueSignup | null> {
    return this.read<LeagueSignup>("signups", docId(uid));
  }

  changeSignup<R>(uid: string, fn: (s: LeagueSignup | null) => { value?: LeagueSignup; result: R }): Promise<R> {
    return this.change<LeagueSignup, R>("signups", docId(uid), fn, (s) => ({ uid: s.uid, status: s.status }));
  }

  async pendingSignups(): Promise<LeagueSignup[]> {
    return (await this.db.list("signups", "status", "pending")).map((j) => JSON.parse(j) as LeagueSignup);
  }

  removeSignup(uid: string): Promise<void> {
    return this.db.remove("signups", docId(uid));
  }
}

// ── Pozadine ─────────────────────────────────────────────────────────────────

export function firestoreBackend(db: Firestore, env: string): DocBackend {
  const collection = (col: string) => (col === "league" ? `league_${env}` : `league_${col}_${env}`);
  return {
    durable: true,
    async read(col, id) {
      const doc = await db.getDoc(`${collection(col)}/${id}`);
      return doc ? { json: String(doc.fields.json), version: doc.updateTime } : null;
    },
    async write(col, id, json, extra, version) {
      await db.commit([
        {
          kind: "set",
          path: `${collection(col)}/${id}`,
          fields: { ...extra, json },
          ...(version === null ? { exists: false } : { updateTime: version }),
        },
      ]);
    },
    async remove(col, id) {
      await db.commit([{ kind: "delete", path: `${collection(col)}/${id}` }]);
    },
    async list(col, field, value) {
      return (await db.findDocs(collection(col), field, value, 2000)).map((d) => String(d.fields.json));
    },
  };
}

/** Bez Firebase ključa (lokalni dev) i u testovima. Ne preživi restart. */
export function memoryBackend(): DocBackend & { docs: Map<string, { json: string; version: number; extra: Record<string, string> }> } {
  const docs = new Map<string, { json: string; version: number; extra: Record<string, string> }>();
  let clock = 0;
  const k = (col: string, id: string) => `${col}/${id}`;
  return {
    durable: false,
    docs,
    async read(col, id) {
      const d = docs.get(k(col, id));
      return d ? { json: d.json, version: String(d.version) } : null;
    },
    async write(col, id, json, extra, version) {
      const d = docs.get(k(col, id));
      if (version === null ? d !== undefined : !d || String(d.version) !== version) {
        throw new FirestoreConflictError("precondition");
      }
      docs.set(k(col, id), { json, version: ++clock, extra });
    },
    async remove(col, id) {
      docs.delete(k(col, id));
    },
    async list(col, field, value) {
      const out: string[] = [];
      for (const [key, d] of docs) if (key.startsWith(`${col}/`) && d.extra[field] === value) out.push(d.json);
      return out;
    },
  };
}

/** Firestore kad postoji servisni ključ, inače memorija (log „Liga: memorija"). */
export function createLeagueStore(): LeagueStore {
  const account = parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT_JSON);
  const env = process.env.APP_ENV === "staging" || process.env.APP_ENV === "production" ? process.env.APP_ENV : "dev";
  if (!account) return new LeagueStore(memoryBackend());
  return new LeagueStore(
    firestoreBackend(createFirestore(account.project_id, createAccessTokenSource(account, [FIRESTORE_SCOPE])), env),
  );
}
