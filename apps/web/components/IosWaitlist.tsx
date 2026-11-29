"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { CONSENT_TEXTS, IOS_CONSENT_TEXT_ID, normalizeEmail, type IosWaitlistPlace } from "@zandar/shared-types";

import { submitIosWaitlist } from "@/lib/api";
import { useBackHandler } from "@/lib/backHandlers";
import {
  canShowIosWaitlist,
  claimIosWaitlist,
  isIosDevice,
  markIosWaitlistDone,
  MATCH_END_DELAY_MS,
  tickLanding,
} from "@/lib/iosWaitlist";
import { isNative } from "@/lib/platform";
import { sr } from "@/lib/sr";
import { STORE_LINKS } from "@/lib/stores";
import { track } from "@/lib/track";

const t = sr.iosWaitlist;

/** Web na iOS-u, dok aplikacije nema u App Storeu. Zovu je samo efekti (klijent). */
function eligible(place: IosWaitlistPlace): boolean {
  return (
    !isNative &&
    STORE_LINKS["app-store"] === null &&
    isIosDevice(navigator.userAgent, navigator.maxTouchPoints) &&
    canShowIosWaitlist(place)
  );
}

/**
 * Prikaz 1 (J1): 3 s vidljivog vremena na početnoj. Čim je `blocked` jednom
 * istinit (igrač tapnuo Igraj, otvorio list, ima partiju u toku) prikaz se
 * otkazuje za ovaj dolazak i NE troši se.
 */
export function IosWaitlistLanding({ blocked }: { blocked: boolean }) {
  const [open, setOpen] = useState(false);

  // `blocked` uklanja sat; vraća ga tek novi dolazak na početnu (novi mount).
  const cancelled = useRef(false);
  useEffect(() => {
    if (blocked) cancelled.current = true;
    if (cancelled.current || !eligible("landing")) return;

    let clock = { visibleMs: 0, lastTick: Date.now() };
    let lastScroll = 0;
    const onScroll = () => {
      lastScroll = Date.now();
    };
    // `capture`: skroluje `.screen`, a `scroll` ne pliva do prozora.
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    const timer = window.setInterval(() => {
      const next = tickLanding(clock, Date.now(), document.visibilityState === "visible", lastScroll);
      clock = next.clock;
      if (!next.due) return;
      window.clearInterval(timer);
      if (claimIosWaitlist("landing")) setOpen(true);
    }, 250);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [blocked]);

  return open && !blocked ? <IosWaitlistSheet place="landing" onClose={() => setOpen(false)} /> : null;
}

/** Prikaz 2 (J7): montira ga završni ekran partije koja nije napuštena. */
export function IosWaitlistMatchEnd() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!eligible("match_end")) return;
    const timer = window.setTimeout(() => {
      if (claimIosWaitlist("match_end")) setOpen(true);
    }, MATCH_END_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return open ? <IosWaitlistSheet place="match_end" onClose={() => setOpen(false)} /> : null;
}

type Phase = "form" | "sending" | "done";
export type IosWaitlistPreview = { phase?: Phase; email?: string; problem?: string };

/**
 * Sam list (tabla `UI_IosLista`, J1–J9). Izgleda kao iOS list, ali nije sistemski
 * dijalog, i bez App Store oznake i Apple logoa dok aplikacija nije u prodavnici.
 *
 * Portal na `body`: završni ekrani stoje u kontejnerima sa `transform`-om, pa bi
 * `position: fixed` bio vezan za njih.
 */
export function IosWaitlistSheet({
  place,
  onClose,
  preview,
}: {
  place: IosWaitlistPlace;
  onClose: () => void;
  /** Samo `/dev/home`: početno stanje, bez slanja i događaja. */
  preview?: IosWaitlistPreview | undefined;
}) {
  const titleId = useId();
  const problemId = useId();
  const [email, setEmail] = useState(preview?.email ?? "");
  const [phase, setPhase] = useState<Phase>(preview?.phase ?? "form");
  const [problem, setProblem] = useState<string | null>(preview?.problem ?? null);
  // `phase` stiže na sljedećem renderu; dvostruki dodir stigne prije njega.
  const sending = useRef(false);
  const submitted = useRef(false);
  const shown = useRef(false);
  const scrim = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const live = preview === undefined;

  useEffect(() => {
    if (!live || shown.current) return;
    shown.current = true;
    track("ios_waitlist_shown", { place });
  }, [live, place]);

  // Fokus na panel, ne u polje: tastatura ne smije iskočiti sama.
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  // Polje nestaje ispod fokusa — čitač ekrana treba ishod.
  useEffect(() => {
    if (phase === "done") panel.current?.focus({ preventScroll: true });
  }, [phase]);

  useKeyboard(scrim);

  function close() {
    if (live && !submitted.current) track("ios_waitlist_dismissed", { place });
    onClose();
  }

  useBackHandler(true, close);

  async function submit() {
    if (sending.current || !live) return;
    const address = normalizeEmail(email);
    if (!address) {
      setProblem(t.invalid);
      input.current?.focus();
      return;
    }
    sending.current = true;
    setProblem(null);
    setPhase("sending");
    try {
      await submitIosWaitlist(address, place);
      submitted.current = true;
      markIosWaitlistDone();
      track("ios_waitlist_submitted", { place });
      setEmail(address);
      setPhase("done");
    } catch (err) {
      setProblem((err as { status?: number }).status === 429 ? t.tooMany : t.failed);
      setPhase("form");
    } finally {
      sending.current = false;
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "Tab" || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>("button, input, a[href]")].filter(
      (el) => el.offsetParent !== null,
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const title = phase === "done" ? t.doneTitle : t.title[place];

  return createPortal(
    <div
      ref={scrim}
      className="ios-scrim"
      onClick={(e) => {
        // React događaj prolazi kroz portal do završnog ekrana ispod.
        e.stopPropagation();
        close();
      }}
    >
      <div
        ref={panel}
        className="ios-sheet ph-no-capture"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <span className="ios-sheet__grip" aria-hidden="true" />
        <button type="button" className="ios-sheet__close" aria-label={t.close} onClick={close}>
          <span className="ios-sheet__close-dot">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </span>
        </button>

        {phase === "done" ? (
          <>
            <span className="ios-sheet__ok" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M5 12.5 10 17.5 19.5 7" />
              </svg>
            </span>
            <h2 id={titleId} className="ios-sheet__title">
              {title}
            </h2>
            <p className="ios-sheet__sub ios-sheet__sub--done" role="status">
              {t.doneBody} <b>{email}</b>
            </p>
            <button type="button" className="ios-sheet__go" onClick={close}>
              {t.doneGo}
            </button>
          </>
        ) : (
          <form
            className="ios-sheet__form"
            noValidate
            aria-busy={phase === "sending"}
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="ios-sheet__icon" src="/icon-192.png" alt="" width={64} height={64} />
            <h2 id={titleId} className="ios-sheet__title">
              {title}
            </h2>
            <p className="ios-sheet__sub">{t.body}</p>
            <input
              ref={input}
              className="ios-sheet__input ph-no-capture"
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              aria-label={t.label}
              placeholder={t.placeholder}
              value={email}
              readOnly={phase === "sending"}
              aria-invalid={problem === t.invalid ? true : undefined}
              aria-describedby={problem ? problemId : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (problem) setProblem(null);
              }}
            />
            {problem ? (
              <p id={problemId} className="ios-sheet__problem" role="alert">
                {problem}
              </p>
            ) : null}
            <button type="submit" className="ios-sheet__go" aria-disabled={phase === "sending"}>
              {phase === "sending" ? (
                <>
                  <span className="ios-sheet__spin" aria-hidden="true" />
                  {t.sending}
                </>
              ) : (
                t.go
              )}
            </button>
            <button type="button" className="ios-sheet__later" onClick={close}>
              {t.later}
            </button>
            <p className="ios-sheet__legal">
              {CONSENT_TEXTS[IOS_CONSENT_TEXT_ID]}{" "}
              {/* Novi tab: navigacija u istom bi odnijela upisanu adresu. */}
              <a href="/privatnost" target="_blank" rel="noopener">
                {t.privacy}
              </a>
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Ispod ovoga je visina pokrivena tastaturom, a ne trakom pregledača. */
const KEYBOARD_MIN = 120;
/** Vidljivo ispod ovoga (mali iPhone sa tastaturom, J9): i podnaslov se sklanja. */
const TIGHT_HEIGHT = 300;

/**
 * Tastatura na iOS-u ne smanjuje layout viewport, pa bi list ostao iza nje.
 * Poredi se visina samog scrima, ne `innerHeight` — on na iOS-u zna pratiti
 * vidljivi dio, pa bi razlika bila 0.
 */
function useKeyboard(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const inset = Math.max(0, Math.round(el.offsetHeight - vv.height - vv.offsetTop));
      const keyboard = inset >= KEYBOARD_MIN;
      el.style.setProperty("--kb-inset", `${inset}px`);
      el.style.setProperty("--kb-top", `${Math.max(0, Math.round(vv.offsetTop))}px`);
      el.dataset.kb = keyboard ? (vv.height < TIGHT_HEIGHT ? "tight" : "open") : "closed";
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [ref]);
}
