"use client";

import { useEffect, useRef, useState } from "react";
import type { GameId } from "@zandar/shared-types";
import { PlayingCard } from "@/components/felt/PlayingCard";
import { ZandarRulesBody } from "@/components/ZandarRules";
import { RaubRulesBody } from "@/components/raub/RaubRules";
import { BelaRulesBody } from "@/components/bela/BelaRules";
import { PokerRulesBody } from "@/components/poker/PokerRules";
import { RemiRulesBody } from "@/components/remi/RemiRules";
import { TablicRulesBody } from "@/components/tablic/TablicRules";
import { useBackHandler } from "@/lib/backHandlers";
import { TUTORIALS } from "@/lib/tutorials";

export type TutorialEvent = { action: "opened" | "started" | "answer" | "completed" | "closed" | "play" | "rules"; step?: string; correct?: boolean };

const ruleBodies = { zandar: ZandarRulesBody, raub: RaubRulesBody, bela: BelaRulesBody, poker: PokerRulesBody, remi: RemiRulesBody, tablic: TablicRulesBody };
const SectionTitle = ({ children }: { children: React.ReactNode }) => <h3 className="tutorial__section-title">{children}</h3>;

/** Local practice only: never creates a room or updates the player's match history. */
export function TutorialDialog({ game, onClose, onPlay, onEvent }: {
  game: GameId;
  onClose: () => void;
  onPlay: () => void;
  onEvent?: (event: TutorialEvent) => void;
}) {
  const tutorial = TUTORIALS[game];
  const [view, setView] = useState<"overview" | "practice" | "done" | "rules">("overview");
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const lastView = useRef(view);
  const step = tutorial.steps[index]!;
  const correct = picked === step.answer;
  const selected = step.choices.find((choice) => choice.id === picked);
  const deck = game === "raub" || game === "bela" ? "hungarian" : "french";
  const Rules = ruleBodies[game];
  function close() { onEvent?.({ action: "closed", step: view === "practice" ? step.id : view }); onClose(); }
  function back() {
    if (view === "overview") close();
    else { setView("overview"); setPicked(null); }
  }
  useBackHandler(true, back);

  useEffect(() => {
    const previous = document.activeElement;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = bodyOverflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
    if (lastView.current !== view || index > 0) heading.current?.focus();
    lastView.current = view;
  }, [view, index]);

  function start() {
    setIndex(0); setPicked(null); setView("practice"); onEvent?.({ action: "started" });
  }
  function next() {
    if (!correct) return;
    if (index === tutorial.steps.length - 1) { setView("done"); onEvent?.({ action: "completed" }); }
    else { setIndex(index + 1); setPicked(null); }
  }
  function play() { onEvent?.({ action: "play", step: view }); onPlay(); }

  return (
    <div className="tutorial-scrim" onClick={close}>
      <div ref={dialog} className="tutorial" data-game={game} role="dialog" aria-modal="true" aria-labelledby="tutorial-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") { event.stopPropagation(); back(); }
          if (event.key !== "Tab") return;
          const focusable = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]') ?? [])];
          const first = focusable[0]; const last = focusable[focusable.length - 1];
          if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }}>
        <header className="tutorial__header">
          <button type="button" onClick={back} aria-label={view === "overview" ? "Zatvori pregled" : "Nazad na pregled"}>‹</button>
          <span>{view === "practice" || view === "done" ? "Proba" : view === "rules" ? "Pravila" : "Upoznaj igru"} · {tutorial.name}</span>
          <button ref={closeButton} type="button" onClick={close} aria-label="Zatvori pomoć">×</button>
        </header>
        <div className="tutorial__scroll" ref={scroll}>
          {view === "overview" ? <>
            <p className="tutorial__eyebrow">Bez žurbe · bez obavezne probe</p>
            <h2 ref={heading} tabIndex={-1} id="tutorial-title">Upoznaj {tutorial.name}</h2>
            <p className="tutorial__lead">{tutorial.goal}</p>
            <div className="tutorial__fan" aria-hidden="true">
              {tutorial.steps.find((s) => s.table.length)?.table.slice(0, 3).map((card) => <PlayingCard key={card.id} card={card} deck={deck} size="sm" />)}
            </div>
            <ul className="tutorial__basics">{tutorial.basics.map((text) => <li key={text}>{text}</li>)}</ul>
            <p className="tutorial__note">{tutorial.steps.length === 4 ? "Četiri kratke vježbe." : `${tutorial.steps.length} kratkih vježbi.`} Bez sata i bez uticaja na statistiku.</p>
            <div className="tutorial__actions">
              <button className="tutorial__primary" type="button" onClick={start}>Probaj osnove</button>
              <button className="tutorial__secondary" type="button" onClick={play}>Znam igru · Igraj</button>
              <button className="tutorial__link" type="button" onClick={() => { setView("rules"); onEvent?.({ action: "rules" }); }}>Sva pravila</button>
            </div>
          </> : view === "practice" ? <>
            <div className="tutorial__progress" aria-label={`Vježba ${index + 1} od ${tutorial.steps.length}`}>
              {tutorial.steps.map((s, i) => <span key={s.id} data-done={i <= index} />)}
            </div>
            <p className="tutorial__eyebrow">{index + 1} od {tutorial.steps.length} · Probaj potez</p>
            <h2 ref={heading} tabIndex={-1} id="tutorial-title">{step.title}</h2>
            <p className="tutorial__lead">{step.instruction}</p>
            {step.turnFlow ? <ol className="tutorial__turn-flow" aria-label="Redoslijed poteza">{step.turnFlow.map((label, i) => <li key={label} aria-current={i === step.turnFlow!.length - 1 ? "step" : undefined}><span>{i + 1}</span>{label}</li>)}</ol> : null}
            <div className="tutorial__table">
              <p>{step.context}</p>
              {step.table.length > 0 ? <div className="tutorial__cards">{step.table.map((card) => <PlayingCard key={card.id} card={card} deck={deck} size="sm" />)}</div> : null}
              {step.groups ? <div className="tutorial__groups">{step.groups.map((group) => <div key={group.label}><p>{group.label}</p><div className="tutorial__cards">{group.cards.map((card) => <PlayingCard key={card.id} card={card} deck={deck} size="sm" />)}</div></div>)}</div> : null}
              {step.scoring ? <dl className="tutorial__scoring">{step.scoring.map((row) => <div key={row.label}><dt><strong>{row.label}</strong><span>{row.rule}</span></dt><dd>{row.points}</dd></div>)}</dl> : null}
              {step.tableNote ? <p className="tutorial__table-note">{step.tableNote}</p> : null}
              {step.illustration === "raub-join" ? <div className="tutorial__seats" role="group" aria-label="Primjer odluka za stolom">
                <div className="tutorial__seat"><span className="tutorial__person" aria-hidden="true">1</span><strong>Nosilac</strong><span>Moja · igra</span></div>
                <div className="tutorial__seat"><span className="tutorial__person" aria-hidden="true">2</span><strong>Drugi igrač</strong><span>Idem · igra</span></div>
                <div className="tutorial__seat tutorial__seat--you"><span className="tutorial__person" aria-hidden="true">Ti</span><strong>{correct ? "Ne idem" : "Tvoja odluka"}</strong><span>{correct ? "Preskačeš ruku" : "Možeš preskočiti"}</span></div>
              </div> : null}
            </div>
            <div className="tutorial__choices" data-cards={step.choices.every((choice) => choice.cards)}>
              {step.choices.map((choice) => <button key={choice.id} type="button" className="tutorial__choice"
                disabled={correct} data-picked={picked === choice.id} data-correct={picked === choice.id && correct}
                onClick={() => { setPicked(choice.id); onEvent?.({ action: "answer", step: step.id, correct: choice.id === step.answer }); }}>
                {choice.cards ? <span className="tutorial__cards">{choice.cards.map((card) => <PlayingCard key={card.id} card={card} deck={deck} size="sm" />)}</span> : null}
                {choice.label ? <span>{choice.label}</span> : null}
              </button>)}
            </div>
            <div className="tutorial__feedback" role="status" aria-live="polite" data-success={correct}>
              {selected ? <><strong>{correct ? "Tako je." : "Probaj ponovo."}</strong> {correct ? step.success : selected.feedback}</> : "Dodirni kartu ili akciju. Možeš pokušati više puta."}
            </div>
            {correct ? <button type="button" className="tutorial__primary" onClick={next}>{index === tutorial.steps.length - 1 ? "Završi probu" : "Sljedeća vježba"}</button> : null}
            <button type="button" className="tutorial__link" onClick={() => { onEvent?.({ action: "closed", step: step.id }); setView("overview"); }}>Preskoči probu</button>
          </> : view === "done" ? <>
            <div className="tutorial__complete" aria-hidden="true">✓</div>
            <h2 ref={heading} tabIndex={-1} id="tutorial-title">Spreman za prvu partiju?</h2>
            <p className="tutorial__lead">{tutorial.recap}</p>
            {tutorial.beforePlay ? <section className="tutorial__reminders" aria-label="Prije prve partije">
              {tutorial.beforePlay.map((tip) => <div key={tip.title}><h3>{tip.title}</h3><p>{tip.text}</p></div>)}
            </section> : null}
            <p className="tutorial__note">Ovo su osnove. Pravila su ti uvijek dostupna u meniju igre.</p>
            <div className="tutorial__actions">
              <button type="button" className="tutorial__primary" onClick={play}>Igraj {tutorial.name}</button>
              <button type="button" className="tutorial__secondary" onClick={start}>Ponovi probu</button>
              <button type="button" className="tutorial__link" onClick={close}>Nazad na početnu</button>
            </div>
          </> : <>
            <h2 ref={heading} tabIndex={-1} id="tutorial-title">Pravila · {tutorial.name}</h2>
            <Rules SectionTitle={SectionTitle} />
            <button type="button" className="tutorial__secondary" onClick={() => setView("overview")}>Nazad na pregled</button>
          </>}
        </div>
      </div>
    </div>
  );
}
