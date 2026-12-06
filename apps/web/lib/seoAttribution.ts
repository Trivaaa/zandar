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
