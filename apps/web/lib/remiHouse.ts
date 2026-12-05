import { useSyncExternalStore } from "react";
import { DEFAULT_REMI_HOUSE, parseRemiHouse, remiHouseKey, type RemiHouse } from "@zandar/shared-types";

/**
 * Kućna pravila Remija na ovom uređaju (odluka 13): posebno za brzu igru
 * (Profil → Moje igre) i za sto koji igrač pravi (`/create`).
 */
export type RemiHouseSlot = "quick" | "table";
const KEY: Record<RemiHouseSlot, string> = { quick: "kartaonica:remi:quick", table: "kartaonica:remi:table" };

/** Sirov zapis → pravila; sve nepoznato pada na podrazumijevano. */
export function parseStoredHouse(raw: string | null | undefined): RemiHouse {
  if (!raw) return DEFAULT_REMI_HOUSE;
  try {
    return parseRemiHouse(JSON.parse(raw));
  } catch {
    return DEFAULT_REMI_HOUSE;
  }
}

function readRaw(slot: RemiHouseSlot): string | null {
  try {
    return window.localStorage.getItem(KEY[slot]);
  } catch {
    return null;
  }
}

export const readRemiHouse = (slot: RemiHouseSlot): RemiHouse => parseStoredHouse(readRaw(slot));

const listeners = new Set<() => void>();
/** Rezerva kad skladište ne radi: izbor važi bar do kraja sesije. */
const memory: Partial<Record<RemiHouseSlot, string>> = {};

export function saveRemiHouse(slot: RemiHouseSlot, house: RemiHouse): void {
  memory[slot] = JSON.stringify(house);
  try {
    window.localStorage.setItem(KEY[slot], memory[slot]);
  } catch {
    // bez pamćenja
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useRemiHouse(slot: RemiHouseSlot): RemiHouse {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(slot) ?? memory[slot] ?? null,
    () => null,
  );
  return parseStoredHouse(raw);
}

/** Koliko pravila odstupa od podrazumijevanih (bez broja ruku). */
export function houseChanges(h: RemiHouse): number {
  return (Object.keys(DEFAULT_REMI_HOUSE) as (keyof RemiHouse)[]).filter(
    (k) => k !== "hands" && h[k] !== DEFAULT_REMI_HOUSE[k],
  ).length;
}

export { remiHouseKey };
