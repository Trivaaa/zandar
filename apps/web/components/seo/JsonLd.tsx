import { jsonLdText } from "@/lib/seo";

/** Structured data rendered into the initial HTML (no client JS needed). */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}
