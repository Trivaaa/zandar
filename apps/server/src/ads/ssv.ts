import { createPublicKey, verify } from "node:crypto";
/** Verify the ORIGINAL encoded query, not a reserialized URLSearchParams value. */
export function verifySsvQuery(query: string, pem: string): URLSearchParams {
  const match = /^(.*)&signature=([^&]+)&key_id=(\d+)$/.exec(query);
  if (!match || !verify("sha256", Buffer.from(match[1]!), createPublicKey(pem), Buffer.from(decodeURIComponent(match[2]!), "base64url"))) throw new Error("invalid_ssv_signature");
  const values = new URLSearchParams(query);
  if ([...values.keys()].some((key, i, keys) => keys.indexOf(key) !== i)) throw new Error("duplicate_ssv_parameter");
  return values;
}
export function createSsvVerifier(fetcher: typeof fetch = fetch) {
  let keys: { keyId: number; pem: string }[] = []; let expires = 0; let fetchedAt = 0;
  return async (query: string) => {
    const id = new URLSearchParams(query).get("key_id");
    if (Date.now() > expires || (!keys.some(k => String(k.keyId) === id) && Date.now() - fetchedAt > 60000)) {
      const res = await fetcher("https://www.gstatic.com/admob/reward/verifier-keys.json", { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error("ssv_keys_unavailable");
      const body = await res.json() as { keys: typeof keys }; keys = body.keys; fetchedAt = Date.now(); expires = fetchedAt + 12 * 3600000;
    }
    const key = keys.find(k => String(k.keyId) === id);
    if (!key) throw new Error("unknown_ssv_key");
    return verifySsvQuery(query, key.pem);
  };
}
