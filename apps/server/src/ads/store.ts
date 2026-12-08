import { createFirestore, docId, FIRESTORE_SCOPE, FirestoreConflictError, type Firestore } from "../google/firestore";
import { createAccessTokenSource, parseServiceAccount } from "../google/serviceAuth";

export interface AdsStore {
  durable: boolean;
  remove(key: string): Promise<void>;
  read<T>(key: string, fallback: () => T): Promise<T>;
  change<T, R>(key: string, fallback: () => T, change: (value: T) => R): Promise<R>;
}
/** CAS retries protect caps/rewards/admin publishes across concurrent requests/instances. */
export function firestoreAdsStore(db: Firestore, environment: string): AdsStore {
  const path = (key: string) => `ads_${environment}/${docId(key)}`;
  return {
    durable: true,
    async remove(key: string) { await db.commit([{ kind: "delete", path: path(key) }]); },
    async read<T>(key: string, fallback: () => T) {
      const doc = await db.getDoc(path(key));
      return doc ? JSON.parse(String(doc.fields.json)) as T : fallback();
    },
    async change<T, R>(key: string, fallback: () => T, change: (value: T) => R) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const doc = await db.getDoc(path(key));
        const value: T = doc ? JSON.parse(String(doc.fields.json)) : fallback();
        const before = JSON.stringify(value);
        const result = change(value);
        // Unchanged existing doc = a plain read: skip the write (the 60 s config
        // poll used to write every user doc on every call). A missing doc is
        // still created, so `firstSeen` is persisted once.
        if (doc && JSON.stringify(value) === before) return result;
        try {
          await db.commit([{ kind: "set", path: path(key), fields: { json: JSON.stringify(value) }, ...(doc ? { updateTime: doc.updateTime } : { exists: false }) }]);
          return result;
        } catch (err) { if (!(err instanceof FirestoreConflictError)) throw err; }
      }
      throw new Error("ads_store_conflict");
    },
  };
}
export function memoryAdsStore(): AdsStore {
  const docs = new Map<string, string>();
  return {
    durable: false,
    async remove(key: string) { docs.delete(key); },
    async read<T>(key: string, fallback: () => T) { return docs.has(key) ? JSON.parse(docs.get(key)!) as T : fallback(); },
    async change<T, R>(key: string, fallback: () => T, change: (value: T) => R) {
      const existed = docs.has(key);
      const value: T = existed ? JSON.parse(docs.get(key)!) : fallback();
      const before = JSON.stringify(value);
      const result = change(value);
      if (!existed || JSON.stringify(value) !== before) docs.set(key, JSON.stringify(value));
      return result;
    },
  };
}
/** Separate Firestore collection per environment (`ads_staging` / `ads_production`); separate Firebase projects as well. */
export function createAdsStore(): AdsStore {
  const account = parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT_JSON);
  return account ? firestoreAdsStore(createFirestore(account.project_id, createAccessTokenSource(account, [FIRESTORE_SCOPE])), process.env.APP_ENV === "staging" || process.env.APP_ENV === "production" ? process.env.APP_ENV : "disabled") : memoryAdsStore();
}
