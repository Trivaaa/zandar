import type { MetadataRoute } from "next";
import { canIndexSite, indexablePaths, SITE_URL } from "@/lib/seo";

// Required by the Capacitor static export as well as the web build.
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return canIndexSite() ? indexablePaths().map((path) => ({ url: `${SITE_URL}${path}` })) : [];
}
