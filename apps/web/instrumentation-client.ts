// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { getGuestId, peekGuestId } from "@/lib/guestId";
import { armLandingEngaged } from "@/lib/landingEngaged";
import {
  applyTesterFlag,
  CLIENT_BASE_PROPS,
  isAnalyticsEnabled,
  recordFirstOpen,
} from "@/lib/track";

Sentry.init({
  dsn: "https://7d96f7464b04a409c8e48593145bbbe3@o4511503641739264.ingest.de.sentry.io/4511503655239760",

  // Sentry filtrira po environment-u nativno, pa staging greske ne ulaze u
  // produkcijski sum. Build-time konstanta (`NEXT_PUBLIC_APP_ENV`), postavljena
  // po Vercel projektu i u `build-mobile.mjs` — vidi CLAUDE.md Deployment.
  environment: process.env.NEXT_PUBLIC_APP_ENV ?? "development",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,
  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: true,
});

// PostHog SAMO u produkcijskom buildu (docs/analytics.md). Neinicijalizovan
// posthog-js nema autocapture, `$pageview`, `ph_*` storage ni mrežu — staging i
// lokalni dev ostaju potpuno tihi.
if (isAnalyticsEnabled()) {
  // PRIJE `getGuestId()` — on ID pravi ako ga nema, a `first_open` mora znati
  // da li je igrač postojao od ranije (vidi `recordFirstOpen`).
  const hadGuestId = peekGuestId() !== null;

  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    defaults: '2026-01-30',
    // `$web_vitals` niko ne čita, a bio je ~2 % obima (changelog 290).
    capture_performance: false,
    bootstrap: {
      distinctID: getGuestId(),
      isIdentifiedID: false,
    },
  });
  posthog.register(CLIENT_BASE_PROPS);
  recordFirstOpen(hadGuestId);
  armLandingEngaged();
  applyTesterFlag();
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
