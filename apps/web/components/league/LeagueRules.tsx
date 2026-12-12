"use client";

import { useEffect, useRef, useState } from "react";

import { useBackHandler } from "@/lib/backHandlers";

/**
 * Pravila lige u tri slajda (discovery §3.6), u školjki tutorijala
 * (`.tutorial`). Slajd 2 namjerno ne pominje ko sjedi za stolom (HARD RULE 5,
 * D11). Kad je pravila otvorio „Pridruži se", zadnji slajd nosi radnju —
 * čitanje i upis su jedan tok. Da se vidi da ima tri ekrana: koraci sa imenom
 * na vrhu (dodir skače na korak) i dugme koje imenuje sljedeći korak.
 */

export type LeagueRulesAction = { label: string; busy?: boolean; onConfirm: () => void };

const SLIDES = [
  {
    step: "Liga",
    next: "Dalje: koje partije se računaju ›",
    title: "Sedmična Raub liga",
    lead: "7 dana. 20 partija. Igraj kad hoćeš.",
    items: ["Skupljaj bodove u brzoj igri Rauba.", "Najviše bodova na kraju sedmice pobjeđuje.", "Svaka liga kreće od nule."],
  },
  {
    step: "Partije",
    next: "Dalje: bodovi ›",
    title: "Koje partije se računaju?",
    lead: null,
    yes: ["Brza igra Rauba (dugme Igraj)", "Sto za četvoro, od 21", "Bez obzira ko sjedi za stolom"],
    no: ["Privatni sto se ne računa", "Partija od 11 se ne računa"],
  },
  {
    step: "Bodovi",
    title: "Svaka partija se računa!",
    lead: "Svaka partija koju započneš troši 1 od 20 prilika.",
    scoring: [
      ["+3", "Pobijediš"],
      ["+1", "Izgubiš, ali završiš"],
      ["0", "Napustiš — prilika je izgubljena"],
    ],
    note: "Zato uvijek igraj do kraja!",
  },
] as const;

export function LeagueRules({
  onClose,
  action,
  startAt = 0,
}: {
  onClose: () => void;
  action?: LeagueRulesAction | undefined;
  /** Igrač koji je pravila već vidio kreće od zadnjeg slajda (bodovi + radnja). */
  startAt?: number;
}) {
  const [index, setIndex] = useState(startAt);
  const heading = useRef<HTMLHeadingElement>(null);
  const touch = useRef<number | null>(null);
  const last = index === SLIDES.length - 1;
  const slide = SLIDES[index]!;

  useBackHandler(true, onClose);
  useEffect(() => heading.current?.focus(), [index]);

  const go = (d: number) => setIndex((i) => Math.min(SLIDES.length - 1, Math.max(0, i + d)));

  return (
    <div className="tutorial-scrim" onClick={onClose}>
      <div
        className="tutorial lg-rules"
        data-game="raub"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lg-rules-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const start = touch.current;
          const end = e.changedTouches[0]?.clientX;
          touch.current = null;
          if (start === null || end === undefined || Math.abs(end - start) < 50) return;
          go(end < start ? 1 : -1);
        }}
      >
        <header className="tutorial__header">
          <nav className="lg-rules__steps" aria-label="Pravila lige">
            {SLIDES.map((s, i) => (
              <button
                key={s.step}
                type="button"
                data-state={i === index ? "on" : i < index ? "done" : "next"}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Korak ${i + 1} od ${SLIDES.length}: ${s.step}`}
                onClick={() => setIndex(i)}
              >
                <i aria-hidden="true" />
                <span>{s.step}</span>
              </button>
            ))}
          </nav>
          <button type="button" onClick={onClose} aria-label="Zatvori pravila">
            ×
          </button>
        </header>
        <div className="tutorial__scroll">
          <h2 id="lg-rules-title" ref={heading} tabIndex={-1} className="lg-rules__title">
            {slide.title}
          </h2>
          {slide.lead ? <p className="tutorial__lead">{slide.lead}</p> : null}
          {"items" in slide ? (
            <ul className="tutorial__basics">
              {slide.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : null}
          {"yes" in slide ? (
            <ul className="lg-rules__checks">
              {slide.yes.map((t) => (
                <li key={t} data-ok="true">
                  <span aria-hidden="true">✓</span>
                  {t}
                </li>
              ))}
              {slide.no.map((t) => (
                <li key={t} data-ok="false">
                  <span aria-hidden="true">✗</span>
                  {t}
                </li>
              ))}
            </ul>
          ) : null}
          {"scoring" in slide ? (
            <>
              <dl className="lg-rules__scoring">
                {slide.scoring.map(([pts, label]) => (
                  <div key={label}>
                    <dt>{pts}</dt>
                    <dd>{label}</dd>
                  </div>
                ))}
              </dl>
              <p className="lg-rules__note">{slide.note}</p>
            </>
          ) : null}
        <div className="tutorial__actions">
          {index > 0 ? (
            <button type="button" className="tutorial__secondary" onClick={() => go(-1)}>
              ‹ Nazad
            </button>
          ) : (
            <button type="button" className="tutorial__secondary" onClick={onClose}>
              Zatvori
            </button>
          )}
          {!last ? (
            <button type="button" className="tutorial__primary" onClick={() => go(1)}>
              {"next" in slide ? slide.next : "Dalje ›"}
            </button>
          ) : action ? (
            <button type="button" className="tutorial__primary" disabled={action.busy} aria-busy={action.busy} onClick={action.onConfirm}>
              {action.label}
            </button>
          ) : (
            <button type="button" className="tutorial__primary" onClick={onClose}>
              Razumijem
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
