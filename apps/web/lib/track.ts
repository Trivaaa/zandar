"use client";

import posthog from "posthog-js";
import type { SeoAnalyticsEvents } from "./seoEvents";
import type { AnalyticsEvents, ClientAnalyticsEvent } from "@zandar/shared-types";

import { analyticsPlatform } from "@/lib/platform";

/**
 * Klijentski omotač za PostHog događaje (docs/analytics.md).
 *
 * Serverski `track()` (`apps/server/src/lib/posthog.ts`) nosi sve što se desi
 * NA serveru — i to je izvor istine za ishode (start i kraj meča, prijava).
 * Ovdje idu samo stvari koje zna jedino klijent: šta je igrač OTVORIO i TRAŽIO.
 *
 * Tipiziran preko `AnalyticsEvents` — događaj ili parametar van mape ne
 * kompajlira. ⚠ Nikad e-adresa, nadimak ili bilo šta što je igrač ukucao.
 */

/**
 * Analitika je FAIL-CLOSED: radi SAMO u produkcijskom buildu (kartaonica.com i
 * produkcijski APK), na tačno `NEXT_PUBLIC_APP_ENV=production`. Staging web,
 * staging APK i lokalni dev ne inicijalizuju PostHog i ne šalju ništa.
 *
 * Funkcija, ne konstanta: Next i dalje zapeče vrijednost u bundle, a testovi
 * mogu da je mijenjaju bez ponovnog učitavanja modula.
 */
export function isAnalyticsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_APP_ENV === "production";
}

/**
 * Parametri svakog događaja, registrovani jednom u `instrumentation-client.ts`
 * (pa ih nose i PostHog-ovi automatski događaji). `platform` je build-time
 * konstanta — WebView se predstavlja kao Chrome, pa user-agent laže.
 */
export const CLIENT_BASE_PROPS = {
  game: "zandar",
  platform: analyticsPlatform,
  app_env: process.env.NEXT_PUBLIC_APP_ENV ?? "development",
  app_version: process.env.NEXT_PUBLIC_APP_VERSION ?? "dev",
} as const;

type WebAnalyticsEvents = AnalyticsEvents & SeoAnalyticsEvents;
type WebAnalyticsEvent = ClientAnalyticsEvent | keyof SeoAnalyticsEvents;
type PropsArg<E extends WebAnalyticsEvent> =
  WebAnalyticsEvents[E] extends Record<string, never> ? [] : [properties: WebAnalyticsEvents[E]];

export function track<E extends WebAnalyticsEvent>(event: E, ...args: PropsArg<E>): void {
  if (typeof window === "undefined") return;
  if (process.env.NEXT_PUBLIC_APP_ENV === "staging") {
    // Local QA observation only: no SDK init, storage or analytics network.
    try { window.dispatchEvent(new CustomEvent("kartaonica:analytics", { detail: { event, properties: args[0] } })); } catch { /* no-op */ }
  }
  if (!isAnalyticsEnabled()) return;
  try {
    posthog.capture(event, args[0]);
  } catch {
    // analitika nikad ne smije da obori ekran
  }
}

const FIRST_OPEN_KEY = "kartaonica_first_open";

/** Stranice koje nisu igra — otvaranje politike privatnosti nije prvo otvaranje aplikacije. */
const NON_APP_PATHS = ["/privatnost", "/privacy", "/uslovi", "/delete-account", "/o-nama", "/dev", "/admin"];

export function isNonAppPath(path: string): boolean {
  return NON_APP_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * `first_open` — jednom po guest ID-u. Poziva se PRIJE nego što PostHog napravi
 * guest ID, sa informacijom da li je ID već postojao.
 *
 * Van produkcije ne dira ni `localStorage`: oznaka napisana na stagingu ne smije
 * da postoji, ni kao `sent` ni kao `pending`.
 *
 * Zašto stanje `pending`: ID nastaje na svakoj stranici (bootstrap PostHog-a),
 * pa bez njega igrač koji prvo otvori `/privatnost` ne bi nikad dobio
 * `first_open` — sljedeći put bi izgledao kao zatečen igrač.
 *
 * Zatečeni igrači (ID od prije ovog događaja) se tiho označe: inače bi svi
 * dobili lažan `first_open` na dan deploya i zagadili tu kohortu.
 *
 * Oznaka se piše PRIJE slanja — radije događaj manje nego duplikat.
 */
export function recordFirstOpen(hadGuestId: boolean): void {
  if (!isAnalyticsEnabled() || typeof window === "undefined") return;
  try {
    const state = localStorage.getItem(FIRST_OPEN_KEY);
    if (state === "sent") return;

    if (isNonAppPath(window.location.pathname)) {
      if (!hadGuestId) localStorage.setItem(FIRST_OPEN_KEY, "pending");
      return;
    }

    localStorage.setItem(FIRST_OPEN_KEY, "sent");
    if (hadGuestId && state !== "pending") return;
    track("first_open");
  } catch {
    // localStorage ume da baci (WebView bez site data) — bez događaja, bez pada
  }
}

/**
 * Igrač ima nalog: osobina osobe `registered=true` (filter „aktivni
 * registrovani"), a uz `method` i događaj `account_registered` — samo kad je
 * gost upravo POSTAO nalog. Prijava na postojeći nalog (`null`) daje samo
 * osobinu, inače bi novi uređaj brojao istu registraciju dvaput.
 */
export function recordAccount(method: AnalyticsEvents["account_registered"]["method"] | null): void {
  if (!isAnalyticsEnabled() || typeof window === "undefined") return;
  try {
    posthog.setPersonProperties({ registered: true });
  } catch {
    // analitika nikad ne smije da obori ekran
  }
  if (method) track("account_registered", { method });
}

/**
 * Prijava na POSTOJEĆI nalog (T10 `login_completed`): ista osobina kao
 * registracija, ali svoj događaj — nije nova registracija.
 */
export function recordLogin(method: AnalyticsEvents["login_completed"]["method"]): void {
  recordAccount(null);
  track("login_completed", { method });
}

/**
 * `invite_shared`: link je stvarno poslat ili kopiran. `shareInvite` vraća
 * `cancelled` kad igrač zatvori meni — to nije poslata pozivnica.
 */
export function recordInviteShared(roomId: string, outcome: "shared" | "copied" | "cancelled"): void {
  if (outcome === "cancelled") return;
  track("invite_shared", { room_id: roomId, method: outcome === "shared" ? "share" : "copy" });
}

/**
 * `invite_opened`: jednom po sobi u sesiji pregledača — osvježavanje ekrana
 * pozivnice nije novo otvaranje. Bez `sessionStorage`-a radije duplikat nego
 * izgubljeno otvaranje, jer je ovo prvi korak lijevka.
 */
export function recordInviteOpened(roomId: string, seatsLeft: number): void {
  if (!isAnalyticsEnabled() || typeof window === "undefined") return;
  const key = `kartaonica_invite_opened:${roomId}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    // WebView bez site data — događaj ipak ide
  }
  track("invite_opened", { room_id: roomId, seats_left: seatsLeft });
}

/**
 * `?tester=1` / `?tester=0` — osobina osobe, ne događaja, pa PostHog-ov filter
 * internih korisnika skida i istoriju prije označavanja.
 */
export function applyTesterFlag(): void {
  if (!isAnalyticsEnabled() || typeof window === "undefined") return;
  try {
    const value = new URLSearchParams(window.location.search).get("tester");
    if (value === "1") posthog.setPersonProperties({ is_tester: true });
    else if (value === "0") posthog.setPersonProperties({ is_tester: false });
  } catch {
    // isto kao gore
  }
}
