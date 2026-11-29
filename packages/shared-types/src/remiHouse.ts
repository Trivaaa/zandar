// Kućna pravila Remija (odluka 13): bira ih ko pravi sto, i svaki igrač za brzu
// igru. Šalje se samo ovaj mali izbor, nikad cijela pravila — server sastavlja
// `RemiRules`, a nepoznata vrijednost tiho postaje podrazumijevana (nikad 400).

export const REMI_HOUSE_OPTIONS = {
  hands: [5, 3, 7],
  opening: [51, 41],
  /** Karta sa gomile poslije otvaranja: slobodno u ruku, ili odmah na sto (odluka 14). */
  pile: ["free", "use"],
  /** Uzet džoker: smije u ruku, ili odmah na sto (odluka 15). */
  joker: ["free", "use"],
  /** Zatvaranje iz ruke (odluka 9). */
  handClose: [-100, -80, -140],
  /** Bacanje džokera (odluka 10). */
  jokerDiscard: ["with_card", "never"],
} as const;

type Options = typeof REMI_HOUSE_OPTIONS;
export type RemiHouse = { [K in keyof Options]: Options[K][number] };

/** Prva vrijednost svakog izbora je podrazumijevana. */
export function parseRemiHouse(raw: unknown): RemiHouse {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const [k, values] of Object.entries(REMI_HOUSE_OPTIONS)) {
    out[k] = (values as readonly unknown[]).includes(r[k]) ? r[k] : values[0];
  }
  return out as RemiHouse;
}

export const DEFAULT_REMI_HOUSE: RemiHouse = parseRemiHouse(null);

/** Isti izbor = isti ključ; brza igra spaja samo igrače istog izbora. */
export function remiHouseKey(h: RemiHouse): string {
  return (Object.keys(REMI_HOUSE_OPTIONS) as (keyof RemiHouse)[]).map((k) => String(h[k])).join("|");
}
