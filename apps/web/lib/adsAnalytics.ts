/**
 * Analitika oglasa (docs/Specs/PLAN_ANALITIKA_OGLASA.md). Čiste odluke su ovdje
 * (testirane u `adsAnalytics.test.ts`); `lib/ads.ts` ih zove i šalje kroz `track()`,
 * koji šalje SAMO produkcija.
 */
import type { AdAnalyticsPlacement, AdConsent } from "@zandar/shared-types";

/** Ono što native `consent()` vrati (KartaonicaAdsPlugin.finishConsent). */
export type NativeConsent = { ready: boolean; status?: string; shown?: boolean; purposeOne?: boolean };

/**
 * UMP ne kaže da li je igrač pristao ili odbio — oba su „obtained". Razliku nosi
 * TCF svrha 1 (čuvanje na uređaju): `1` = pristao.
 */
export function consentOutcome(c: NativeConsent): AdConsent {
  if (c.status === "not_required") return "not_required";
  if (c.status === "obtained") return c.purposeOne ? "accepted" : "declined";
  return "unknown";
}

export function consentRequired(c: NativeConsent): boolean {
  return c.status === "required" || c.status === "obtained";
}

/** Šalje se kad je dijalog upravo prikazan ili kad se ishod promijenio od zadnjeg slanja. */
export function shouldReportConsent(outcome: AdConsent, shown: boolean, lastReported: string | null): boolean {
  if (outcome === "unknown") return false;
  return shown || lastReported !== outcome;
}

/** Googleov kod greške učitavanja 3 = nema oglasa za ovaj zahtjev (no fill). */
export const ADMOB_NO_FILL = 3;

export function warmFailureReason(error: number | undefined): "no_fill" | "not_loaded" {
  return error === ADMOB_NO_FILL ? "no_fill" : "not_loaded";
}

/** Native „kind" → mjesto u analitici. */
export function placementForKind(kind: string): AdAnalyticsPlacement {
  return kind === "banner" ? "BN-01" : kind === "rewarded" ? "RW" : "IN-01";
}

/**
 * Banner se osvježava otprilike svake minute, pa se njegovi prikazi, klikovi i
 * prihod zbrajaju i šalju jednom po sesiji (kad aplikacija ode u pozadinu).
 */
export class BannerTally {
  impressions = 0; clicks = 0; valueMicros = 0; currency = "";
  impression() { this.impressions++; }
  click() { this.clicks++; }
  paid(valueMicros: number, currency: string) {
    if (!Number.isFinite(valueMicros) || valueMicros < 0) return;
    // Jedna valuta po nalogu; ako ikad stigne druga, zbir bi bio besmislen — ne miješaj.
    if (this.currency && currency && currency !== this.currency) return;
    this.valueMicros += valueMicros; if (currency) this.currency = currency;
  }
  /** Vrati zbir i počni ispočetka; `null` kad nije bilo ničega. */
  flush(): { impressions: number; clicks: number; value_micros: number; currency: string } | null {
    if (this.impressions === 0 && this.clicks === 0 && this.valueMicros === 0) return null;
    const out = { impressions: this.impressions, clicks: this.clicks, value_micros: this.valueMicros, currency: this.currency };
    this.impressions = 0; this.clicks = 0; this.valueMicros = 0;
    return out;
  }
}

type BannerSummary<V extends string> = { variant: V } & NonNullable<ReturnType<BannerTally["flush"]>>;
/**
 * Zbir banera po A/B grupi: grupa se bilježi u trenutku prikaza, klika i
 * prihoda, ne pri slanju. Inače prikaz iz vremena prije dodjele (npr. tester)
 * stigne sa grupom koja važi pri slanju, pa „kontrola" ispadne da vidi baner.
 */
export class BannerTallies<V extends string = string> {
  private byVariant = new Map<V, BannerTally>();
  private of(variant: V) {
    let t = this.byVariant.get(variant);
    if (!t) { t = new BannerTally(); this.byVariant.set(variant, t); }
    return t;
  }
  impression(variant: V) { this.of(variant).impression(); }
  click(variant: V) { this.of(variant).click(); }
  paid(variant: V, valueMicros: number, currency: string) { this.of(variant).paid(valueMicros, currency); }
  /** Jedan zbir po grupi koja je nešto imala; prazno kad nije bilo ničega. */
  flush(): BannerSummary<V>[] {
    const out: BannerSummary<V>[] = [];
    for (const [variant, t] of this.byVariant) { const f = t.flush(); if (f) out.push({ variant, ...f }); }
    return out;
  }
}
