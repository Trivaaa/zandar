import type { GameId } from "@zandar/shared-types";
import type { EntrySource, NavigationKind } from "./seoAttribution";

// Web-only events: keep this release outside the server deployment watch paths.
export type SeoAnalyticsEvents = {
  seo_page_viewed: { game: GameId; path: string; is_entry: boolean; entry_source: EntrySource; navigation_type: NavigationKind };
  seo_cta_clicked: { game: GameId; path: string; action: "quick_play" | "private_room" };
};
