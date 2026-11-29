/**
 * Bela beta (docs/bela-spec.md, odluka 16): prozor „Bela je u beta fazi" se
 * pokazuje jednom po uređaju, na prvoj Bela partiji. Pamti se u
 * `localStorage`; svaki pristup je u `try/catch` (privatni prozor, blokirano
 * skladište) — bez skladišta prozor se pokaže, a „Razumijem" ga zatvori za
 * ovu sesiju.
 */

export const BELA_BETA_KEY = "kartaonica:bela:beta-seen";

/** Igre u beta fazi: ključ „viđeno" po igri (Remi, odluka 16). */
export type BetaGame = "bela" | "remi";
export const BETA_KEYS: Record<BetaGame, string> = { bela: BELA_BETA_KEY, remi: "kartaonica:remi:beta-seen" };
export const isBetaGame = (game: string | null | undefined): game is BetaGame => game === "bela" || game === "remi";

type Store = Pick<Storage, "getItem" | "setItem">;

const listeners = new Set<() => void>();
/** Rezerva kad skladište ne radi: „viđeno" bar do kraja sesije. */
const seenInMemory = new Set<BetaGame>();

function storage(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readBetaSeen(game: BetaGame, store: Store | null = storage()): boolean {
  if (seenInMemory.has(game)) return true;
  try {
    return store?.getItem(BETA_KEYS[game]) === "1";
  } catch {
    return false;
  }
}

export function markBetaSeen(game: BetaGame, store: Store | null = storage()): void {
  seenInMemory.add(game);
  try {
    store?.setItem(BETA_KEYS[game], "1");
  } catch {
    // pamćenje je udobnost
  }
  for (const l of listeners) l();
}

/** Za `useSyncExternalStore`: promjena u ovom tabu i u drugom (storage event). */
export function subscribeBelaBeta(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === BELA_BETA_KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Samo za testove: vrati stanje sesije. */
export function resetBelaBetaMemory(): void {
  seenInMemory.clear();
}

export const readBelaBetaSeen = (store: Store | null = storage()): boolean => readBetaSeen("bela", store);
export const markBelaBetaSeen = (store: Store | null = storage()): void => markBetaSeen("bela", store);
