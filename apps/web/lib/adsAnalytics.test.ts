import test from "node:test";
import assert from "node:assert/strict";
import { BannerTallies, BannerTally, consentOutcome, consentRequired, placementForKind, shouldReportConsent, warmFailureReason } from "./adsAnalytics";

test("consent: obtained splits into accepted/declined by TCF purpose 1; outside EU is not_required", () => {
  assert.equal(consentOutcome({ ready: true, status: "obtained", purposeOne: true }), "accepted");
  assert.equal(consentOutcome({ ready: true, status: "obtained", purposeOne: false }), "declined");
  assert.equal(consentOutcome({ ready: true, status: "not_required" }), "not_required");
  assert.equal(consentOutcome({ ready: false, status: "required" }), "unknown");
  assert.equal(consentOutcome({ ready: false }), "unknown");
  assert.equal(consentRequired({ ready: true, status: "obtained" }), true);
  assert.equal(consentRequired({ ready: true, status: "not_required" }), false);
});

test("consent is reported when the dialog was shown or the outcome changed, never for unknown", () => {
  assert.equal(shouldReportConsent("accepted", true, "accepted"), true);
  assert.equal(shouldReportConsent("accepted", false, "accepted"), false);
  assert.equal(shouldReportConsent("declined", false, "accepted"), true);
  assert.equal(shouldReportConsent("not_required", false, null), true);
  assert.equal(shouldReportConsent("unknown", true, null), false);
});

test("load failure reason and placement mapping", () => {
  assert.equal(warmFailureReason(3), "no_fill");
  assert.equal(warmFailureReason(0), "not_loaded");
  assert.equal(warmFailureReason(undefined), "not_loaded");
  assert.equal(placementForKind("banner"), "BN-01");
  assert.equal(placementForKind("interstitial"), "IN-01");
  assert.equal(placementForKind("rewarded"), "RW");
});

test("banner tally sums one session, resets on flush and ignores a second currency", () => {
  const t = new BannerTally();
  assert.equal(t.flush(), null);
  t.impression(); t.impression(); t.click(); t.paid(1500, "EUR"); t.paid(500, "EUR"); t.paid(999, "USD"); t.paid(-5, "EUR");
  assert.deepEqual(t.flush(), { impressions: 2, clicks: 1, value_micros: 2000, currency: "EUR" });
  assert.equal(t.flush(), null);
  t.paid(100, "EUR");
  assert.deepEqual(t.flush(), { impressions: 0, clicks: 0, value_micros: 100, currency: "EUR" });
});

test("banner tallies keep the group from the moment of the impression, not of the flush", () => {
  const t = new BannerTallies();
  assert.deepEqual(t.flush(), []);
  // Tester (b) vidi baner, pa ga dodjela prebaci u kontrolu prije slanja.
  t.impression("b"); t.impression("b"); t.paid("b", 700, "EUR");
  t.impression("control"); t.click("control");
  assert.deepEqual(t.flush(), [
    { variant: "b", impressions: 2, clicks: 0, value_micros: 700, currency: "EUR" },
    { variant: "control", impressions: 1, clicks: 1, value_micros: 0, currency: "" },
  ]);
  assert.deepEqual(t.flush(), []);
  t.impression("off");
  assert.deepEqual(t.flush(), [{ variant: "off", impressions: 1, clicks: 0, value_micros: 0, currency: "" }]);
});
