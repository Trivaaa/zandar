import Link from "next/link";
import type { ReactNode } from "react";

import { BelaRulesBody } from "@/components/bela/BelaRules";
import { PokerRulesBody } from "@/components/poker/PokerRules";
import { RaubRulesBody } from "@/components/raub/RaubRules";
import { RemiRulesBody } from "@/components/remi/RemiRules";
import { ZandarRulesBody } from "@/components/ZandarRules";
import { TablicRulesBody } from "@/components/tablic/TablicRules";
import { RULES_COPY, type RulesSlug } from "@/lib/rulesPages";
import { sr } from "@/lib/sr";

/** U igri je naslov sekcije `h3` (ispod naslova lista), ovdje `h2` ispod `h1`. */
function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-sans font-bold text-lg text-accent mb-2">{children}</h2>;
}

const BODY: Record<RulesSlug, typeof RaubRulesBody> = {
  raub: RaubRulesBody,
  bela: BelaRulesBody,
  zandar: ZandarRulesBody,
  poker: PokerRulesBody,
  remi: RemiRulesBody,
  tablic: TablicRulesBody,
};

/** Okvir stranica `/pravila` i `/pravila/<igra>` (samo web). */
export function RulesFrame({
  title,
  back,
  children,
}: {
  title: string;
  back: { href: string; text: string };
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-felt text-white px-4 py-6 pt-safe-top pb-safe-bottom">
      <div className="mx-auto max-w-2xl">
        <Link href={back.href} className="font-sans text-base text-muted underline active:text-white">
          ← {back.text}
        </Link>
        <h1 className="font-sans text-2xl font-bold mt-4 mb-4">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function RulesPage({ slug }: { slug: RulesSlug }) {
  const Body = BODY[slug];
  const copy = RULES_COPY[slug];
  return (
    <RulesFrame title={sr.rulesTitle[slug]} back={{ href: "/pravila", text: sr.homeWeb.rules }}>
      <div className="space-y-2 font-sans text-base mb-6">
        {copy.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <Body SectionTitle={SectionTitle} />
      <section className="font-sans text-base mt-8">
        <SectionTitle>Česta pitanja</SectionTitle>
        <div className="space-y-4">
          {copy.faq.map(({ q, a }) => (
            <div key={q}>
              <h3 className="font-bold">{q}</h3>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </section>
      <Link
        href={`/?igra=${slug}`}
        className="mt-8 flex min-h-12 items-center justify-center rounded-token-md bg-accent px-4 py-3 font-sans text-base font-bold text-accent-contrast active:opacity-80"
      >
        {sr.home.playGame(sr.games[slug].name)}
      </Link>
    </RulesFrame>
  );
}
