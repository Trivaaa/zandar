"use client";

import { useState } from "react";
import { REMI_HOUSE_OPTIONS, type RemiHouse } from "@zandar/shared-types";

import { houseChanges } from "@/lib/remiHouse";
import { sr } from "@/lib/sr";

const SHOWN: readonly (keyof RemiHouse)[] = ["hands"];
const MORE: readonly (keyof RemiHouse)[] = ["opening", "pile", "joker", "handClose", "jokerDiscard"];

/** Kućna pravila (odluka 13): broj ruku odmah, ostalo pod „Više pravila". */
export function RemiHouseFields({
  house,
  onChange,
}: {
  house: RemiHouse;
  onChange: (next: RemiHouse, changed: keyof RemiHouse) => void;
}) {
  const [open, setOpen] = useState(() => houseChanges(house) > 0);
  const t = sr.remi.house;
  const field = (key: keyof RemiHouse) => {
    // Brojevi redom veličine; tekstualni izbori redom iz ponude.
    const values = [...REMI_HOUSE_OPTIONS[key]] as (number | string)[];
    if (typeof values[0] === "number") values.sort((a, b) => Math.abs(a as number) - Math.abs(b as number));
    return (
      <div className="create__field" key={key}>
        <span className="create__label font-sans text-sm">{t[key]}</span>
        <div className="create__segmented" role="radiogroup" aria-label={t[key]}>
          {values.map((v) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={house[key] === v}
              className="create__option font-display text-base"
              data-selected={house[key] === v}
              onClick={() => house[key] !== v && onChange({ ...house, [key]: v } as RemiHouse, key)}
            >
              {t.values[key]![String(v)]}
            </button>
          ))}
        </div>
      </div>
    );
  };
  return (
    <>
      {SHOWN.map(field)}
      <button type="button" className="rm-house__more" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t.less : t.more}
      </button>
      {open ? MORE.map(field) : null}
    </>
  );
}
