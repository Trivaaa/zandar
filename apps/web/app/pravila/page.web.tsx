import type { Metadata } from "next";
import Link from "next/link";

import { RulesFrame } from "@/components/RulesPage";
import { RULES_COPY, rulesPageSlugs } from "@/lib/rulesPages";
import { rulesPath } from "@/lib/seo";
import { sr } from "@/lib/sr";

export const metadata: Metadata = {
  title: "Pravila igara — Kartaonica",
  description: "Pravila kartaških igara na našem jeziku: Raub, Remi, Bela, Žandar i poker.",
  alternates: { canonical: "https://kartaonica.com/pravila" },
};

/** Spisak pravila. SAMO web (`page.web.tsx`): aplikacija pravila ima u igri. */
export default function PravilaPage() {
  return (
    <RulesFrame title={sr.homeWeb.rules} back={{ href: "/", text: "Nazad na početnu" }}>
      <ul className="space-y-6 font-sans text-base">
        {rulesPageSlugs().map((slug) => (
          <li key={slug}>
            <Link
              href={rulesPath(slug)}
              className="inline-flex min-h-11 items-center text-lg font-bold text-accent underline"
            >
              {sr.rulesTitle[slug]}
            </Link>
            <p>{RULES_COPY[slug].intro[0]}</p>
          </li>
        ))}
      </ul>
    </RulesFrame>
  );
}
