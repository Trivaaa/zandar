"use client";

import { useEffect, useRef, useState } from "react";

import { useBackHandler } from "@/lib/backHandlers";

/**
 * Pravila lige u tri slajda (discovery §3.6), u školjki tutorijala
 * (`.tutorial`). Slajd 2 namjerno ne pominje ko sjedi za stolom (HARD RULE 5,
 * D11). Kad je pravila otvorio „Pridruži se", zadnji slajd nosi saglasnost za
 * mejl (D12) i radnju — čitanje i upis su jedan tok.
 */

export type LeagueRulesAction = { label: string; busy?: boolean; onConfirm: (emailConsent: boolean) => void };

const SLIDES = [
  {
    eyebrow: "1 od 3",
    title: "Sedmična Raub liga",
    lead: "7 dana. 20 partija. Igraj kad hoćeš.",
    items: ["Skupljaj bodove u brzoj igri Rauba.", "Najviše bodova na kraju sedmice pobjeđuje.", "Svaka liga kreće od nule."],
  },
  {
    eyebrow: "2 od 3",
    title: "Koje partije se računaju?",
    lead: null,
    yes: ["Brza igra Rauba (dugme Igraj)", "Sto za četvoro, od 21", "Bez obzira ko sjedi za stolom"],
    no: ["Privatni sto se ne računa", "Partija od 11 se ne računa"],
  },
  {
    eyebrow: "3 od 3",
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
  const [consent, setConsent] = useState(false);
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
          <span aria-hidden="true" />
          <span className="lg-rules__dots" aria-hidden="true">
            {SLIDES.map((_, i) => (
              <i key={i} data-on={i === index} />
            ))}
          </span>
          <button type="button" onClick={onClose} aria-label="Zatvori pravila">
            ×
          </button>
        </header>
        <div className="tutorial__scroll">
          <p className="tutorial__eyebrow">{slide.eyebrow}</p>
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
          {last && action ? (
            <label className="lg-rules__consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Javite mi mejlom vijesti o ligi (neobavezno)</span>
            </label>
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
              Dalje ›
            </button>
          ) : action ? (
            <button type="button" className="tutorial__primary" disabled={action.busy} aria-busy={action.busy} onClick={() => action.onConfirm(consent)}>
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
