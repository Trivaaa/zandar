import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RulesPage } from "@/components/RulesPage";
import { RULES_COPY, rulesPageSlugs } from "@/lib/rulesPages";
import { sr } from "@/lib/sr";

export const dynamicParams = false;

export function generateStaticParams() {
  return rulesPageSlugs().map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => rulesPageSlugs().find((s) => s === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = find((await params).slug);
  if (!slug) return {};
  return {
    title: `${sr.rulesTitle[slug]} — Kartaonica`,
    description: RULES_COPY[slug].description,
    alternates: { canonical: `https://kartaonica.com/pravila/${slug}` },
  };
}

/** Pravila jedne igre. SAMO web (`page.web.tsx`). */
export default async function PravilaIgrePage({ params }: Props) {
  const slug = find((await params).slug);
  if (!slug) notFound();
  return <RulesPage slug={slug} />;
}
