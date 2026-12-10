"use client";

/**
 * RulesModal — puna pravila Žandara.
 *
 * Jedini ekran koji je do sad ostao na sirovoj `zinc` paleti i na 14px prozi.
 * Publika su ljudi 40–65 sa naočarima na dohvat ruke, a ovo je najduži tekst
 * u proizvodu — pa ide na `text-base` (16px) i kroz tokene kao i sve ostalo.
 *
 * Touch feedback ide preko `active:`, ne `hover:` (hover se lijepi na touchu).
 */

import type { GameId, RemiRules } from "@zandar/shared-types";

import { PokerRulesBody } from "@/components/poker/PokerRules";
import { RaubRulesBody } from "@/components/raub/RaubRules";
import { BelaRulesBody } from "@/components/bela/BelaRules";
import { RemiRulesBody } from "@/components/remi/RemiRules";
import { TablicRulesBody } from "@/components/tablic/TablicRules";
import { ZandarRulesBody } from "@/components/ZandarRules";
import { sr } from "@/lib/sr";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  /** Čija pravila. Bez polja = Žandar (svi postojeći pozivi). */
  game?: GameId | undefined;
  /** Remi za stolom: prava pravila stola (kućna pravila). */
  remiRules?: RemiRules | undefined;
};

/** Naslov sekcije — mesing, konzistentan kroz cijeli modal. */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-sans font-bold text-lg text-accent mb-2">{children}</h3>
  );
}

export function RulesModal({ isOpen, onClose, game = "zandar", remiRules }: Props) {
  if (!isOpen) return null;
  const title = sr.rulesTitle[game];

  return (
    <div
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-surface-raised rounded-token-lg p-4 sm:p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-accent/20 pt-safe-top pb-safe-bottom">
        <div className="flex justify-between items-center gap-2 mb-4">
          <h2 className="font-sans text-2xl font-bold">📖 {title}</h2>
          <button
            onClick={onClose}
            className="shrink-0 w-12 h-12 flex items-center justify-center rounded-token-md text-3xl leading-none text-muted active:bg-surface active:text-white"
            type="button"
            aria-label="Zatvori"
          >
            ×
          </button>
        </div>

        {game === "poker" ? (
          <PokerRulesBody SectionTitle={SectionTitle} />
        ) : game === "raub" ? (
          <RaubRulesBody SectionTitle={SectionTitle} />
        ) : game === "bela" ? (
          <BelaRulesBody SectionTitle={SectionTitle} />
        ) : game === "remi" ? (
          <RemiRulesBody SectionTitle={SectionTitle} rules={remiRules} />
        ) : game === "tablic" ? (
          <TablicRulesBody SectionTitle={SectionTitle} />
        ) : (
          <ZandarRulesBody SectionTitle={SectionTitle} />
        )}

        <button
          onClick={onClose}
          className="w-full mt-6 min-h-12 px-4 py-3 bg-accent text-accent-contrast rounded-token-md font-sans font-bold text-base active:opacity-80"
          type="button"
        >
          Jasno mi je!
        </button>
      </div>
    </div>
  );
}
