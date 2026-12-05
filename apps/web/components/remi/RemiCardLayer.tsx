"use client";

import { memo, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { RemiCard } from "@zandar/shared-types";

import type { Pose } from "@/lib/remiLayout";

/**
 * Sloj karata: SVAKA vidljiva karta je jedan trajan element (`key` = id karte)
 * koji se kreće samo promjenom `transform`-a. Zato putanja ruka → traka → sto
 * nema kopija, skokova ni mjerenja DOM-a, a novi cilj usred leta nastavlja iz
 * trenutnog položaja.
 */

const SUIT = { spades: "S", hearts: "H", diamonds: "D", clubs: "C" } as const;
const SUIT_NAME = { spades: "pik", hearts: "srce", diamonds: "karo", clubs: "tref" } as const;

export const remiCardLabel = (c: RemiCard) => (c.joker ? "džoker" : `${c.rank} ${SUIT_NAME[c.suit]}`);

export interface LayerCard {
  id: string;
  /** `null` = poleđina. */
  card: RemiCard | null;
  pose: Pose;
  /** Odakle kreće kad se prvi put pojavi (bez njega samo stoji na mjestu). */
  from?: Pose | undefined;
  /** Licem nadolje na početku pa se okrene u letu (moja vučena karta). */
  flip?: boolean | undefined;
  delayMs?: number | undefined;
  mark?: "must" | "new" | undefined;
  /** Dio moje ruke — prima dodir. */
  mine?: boolean | undefined;
  selected?: boolean | undefined;
  collecting?: boolean | undefined;
}

const transformOf = (p: Pose) =>
  `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${p.scale.toFixed(4)})`;

const EASE = "cubic-bezier(0.3, 0.05, 0.2, 1)";

type Props = LayerCard & { moveMs: number; dragging: boolean; w: number; h: number };

const CardEl = memo(function CardEl(props: Props) {
  const { id, card, pose, from, flip, delayMs = 0, mark, mine, selected, moveMs, dragging, w, h } = props;
  const ref = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const spot = useRef<Pose | null>(null);
  const landing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const target = transformOf(pose);
  const transition = dragging
    ? "none"
    : `transform ${moveMs}ms ${EASE} ${delayMs}ms, opacity ${Math.min(moveMs, 220)}ms linear ${delayMs + (pose.opacity < 1 ? Math.max(0, moveMs - 220) : 0)}ms`;

  // Pojava: prvo mjesto polaska bez tranzicije, pa cilj. React već nosi cilj u
  // `style`, pa se stil koji on zna i stvarni stil poslije ovoga poklapaju.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || last.current !== null) return;
    last.current = target;
    if (!from || moveMs <= 0) return;
    const face = inner.current;
    el.style.transition = "none";
    el.style.transform = transformOf(from);
    el.style.opacity = String(from.opacity);
    if (flip && face) {
      face.style.transition = "none";
      face.style.transform = "rotateY(180deg)";
    }
    void el.offsetWidth; // prelom stila: od ovog trenutka važi polazak
    el.style.transition = transition;
    el.style.transform = target;
    el.style.opacity = String(pose.opacity);
    if (flip && face) {
      face.style.transition = `transform ${moveMs * 0.6}ms ${EASE} ${delayMs + moveMs * 0.3}ms`;
      face.style.transform = "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- samo pojava
  }, []);

  // Karta u pokretu je iznad ostalih dok ne sleti.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const prev = spot.current ?? from ?? null;
    spot.current = pose;
    // Samo pravi let ide iznad ostalih: podizanje karte u ruci ne smije ni na
    // trenutak pokriti ivicu susjedne (brz drugi dodir bi pogodio pogrešnu).
    const moved = prev !== null && Math.hypot(prev.x - pose.x, prev.y - pose.y) > w * 0.9;
    el.dataset.flown = "1";
    if (!moved) return;
    el.style.zIndex = String(500 + pose.z);
    if (landing.current) clearTimeout(landing.current);
    // Bez gašenja u čišćenju efekta: ponovno crtanje usred leta ne smije
    // ostaviti kartu zauvijek podignutu.
    landing.current = setTimeout(() => {
      el.style.zIndex = String(pose.z);
    }, moveMs + delayMs);
  }, [pose, moveMs, delayMs, from, w]);

  const style: CSSProperties = {
    width: w,
    height: h,
    transform: target,
    opacity: pose.opacity,
    zIndex: dragging ? 900 : pose.z,
    transition,
  };
  return (
    <div
      ref={ref}
      className="rm-card"
      style={style}
      data-remi-card={id}
      data-mark={mark}
      data-mine={mine ? "" : undefined}
      data-selected={selected ? "" : undefined}
      data-dragging={dragging ? "" : undefined}
      data-collecting={props.collecting ? "" : undefined}
      {...(mine && card
        ? { role: "button", tabIndex: 0, "aria-pressed": selected === true, "aria-label": remiCardLabel(card) }
        : { "aria-hidden": true })}
    >
      <div ref={inner} className="rm-card__in">
        {card ? (
          card.joker ? (
            <span className="rm-card__face rm-joker" aria-hidden="true">
              <b>DŽ</b>
              <i>★</i>
              <b>DŽ</b>
            </span>
          ) : (
            <span className="rm-card__face" style={{ backgroundImage: `url(/cards/${card.rank}${SUIT[card.suit]}.webp)` }} />
          )
        ) : null}
        <span className={card ? "rm-card__back" : "rm-card__back rm-card__back--only"} />
      </div>
    </div>
  );
});

export function RemiCardLayer({
  cards,
  moveMs,
  w,
  h,
  drag,
}: {
  cards: readonly LayerCard[];
  moveMs: number;
  w: number;
  h: number;
  /** Karta pod prstom: njen položaj nadjačava raspored. */
  drag: { id: string; x: number; y: number } | null;
}) {
  return (
    <>
      {cards.map((c) => {
        const dragging = drag?.id === c.id;
        return (
          <CardEl
            key={c.id}
            {...c}
            pose={dragging ? { ...c.pose, x: drag.x, y: drag.y, scale: c.pose.scale * 1.08, z: 900 } : c.pose}
            moveMs={moveMs}
            dragging={dragging}
            w={w}
            h={h}
          />
        );
      })}
    </>
  );
}
