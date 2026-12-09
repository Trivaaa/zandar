/** Referrer is only a signal, never a verified search query. No raw URLs are sent. */
export function searchEntrySource(url: string, referrer: string): "organic_search" | "campaign" | "internal" | "referral" | "direct_or_unknown" {
  try {
    const entry = new URL(url);
    if ([...entry.searchParams.keys()].some((key) => key.startsWith("utm_") || ["gclid", "gbraid", "wbraid", "fbclid", "msclkid"].includes(key))) return "campaign";
    if (!referrer) return "direct_or_unknown";
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (host === entry.hostname.replace(/^www\./, "")) return "internal";
    if (/^(google\.(com|ba|hr|rs|me|de|at|ch|si|co\.uk)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) return "organic_search";
    return "referral";
  } catch { return "direct_or_unknown"; }
}

export type EntrySource = ReturnType<typeof searchEntrySource>;

/**
 * The first guide page of a document is a site entry only when the visitor
 * came from outside: a new tab or reload from our own pages is `internal`.
 */
export function seoEntry(firstPage: boolean, url: string, referrer: string): { isEntry: boolean; source: EntrySource } {
  if (!firstPage) return { isEntry: false, source: "internal" };
  const source = searchEntrySource(url, referrer);
  return { isEntry: source !== "internal", source };
}

export type NavigationKind = "navigate" | "reload" | "back_forward" | "prerender" | "unknown" | "client";

export function navigationType(type: string | undefined): NavigationKind {
  return type === "navigate" || type === "reload" || type === "back_forward" || type === "prerender" ? type : "unknown";
}
