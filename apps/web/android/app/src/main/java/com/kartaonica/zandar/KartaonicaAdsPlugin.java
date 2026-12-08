package com.kartaonica.zandar;

import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.annotation.NonNull;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.*;
import com.google.android.gms.ads.interstitial.*;
import com.google.android.gms.ads.rewarded.*;
import com.google.android.ump.*;

/**
 * Native safety boundary. The module runs only where the build type turns it on
 * (`ads_enabled` in app/build.gradle): `staging` with Google's demo units,
 * `release` with the real units. `debug` (device dev loop) never serves ads.
 * Ad unit IDs come from the same build type, never from the server.
 *
 * Analytics: impressions, clicks and paid events go to JS as `adEvent`;
 * `lib/ads.ts` turns them into PostHog events (docs/Specs/PLAN_ANALITIKA_OGLASA.md).
 */
@CapacitorPlugin(name = "KartaonicaAds")
public class KartaonicaAdsPlugin extends Plugin {
    private ConsentInformation consent;
    private boolean initialized, initializing, foreground = true, showing, loadingInterstitial, loadingReward;
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private long interstitialAt, rewardedAt, bannerLease, fullscreenImpressionAt, bannerImpressionAt;
    private int interstitialError = -1, rewardedError = -1;
    private AdView banner;
    private FrameLayout bannerHost;
    private boolean bannerLoaded, bannerPaused;
    private int loadGeneration, interstitialRetries;
    private static final int MAX_INTERSTITIAL_RETRIES = 3;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean enabled() { return getContext().getResources().getBoolean(R.bool.ads_enabled); }
    private boolean allowed() { return enabled() && initialized && consent != null && consent.canRequestAds(); }
    private JSObject result(boolean value) { JSObject r = new JSObject(); r.put("ready", value); return r; }
    /**
     * A loaded banner is paused while hidden: an AdView keeps refreshing on its own,
     * so a hidden one made requests that could never become impressions (1.6.0).
     * Not paused before its first load, so that load can finish while hidden.
     */
    private void hideBanner() { bannerLease = 0; if (bannerHost != null) bannerHost.setVisibility(View.GONE); if (bannerLoaded) pauseBanner(); }
    private void pauseBanner() { if (banner != null && !bannerPaused) { banner.pause(); bannerPaused = true; } }
    private void resumeBanner() { if (banner != null && bannerPaused) { banner.resume(); bannerPaused = false; } }

    /** Main thread. Starts one interstitial load unless one is loaded or loading. */
    private void loadInterstitial() {
        if (!allowed() || !foreground || showing || interstitial != null || loadingInterstitial) return;
        loadingInterstitial = true;
        final int generation = loadGeneration;
        InterstitialAd.load(getContext(), getContext().getString(R.string.admob_interstitial), new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull InterstitialAd ad) {
                if (generation != loadGeneration) return;
                interstitial = ad; interstitialAt = System.currentTimeMillis(); interstitialError = -1; interstitialRetries = 0; loadingInterstitial = false;
            }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) {
                if (generation != loadGeneration) return;
                interstitialError = e.getCode(); loadingInterstitial = false;
                retryInterstitial(generation);
            }
        });
    }
    /**
     * After a failed load (e.g. code 0, internal error) try again in 30 s, 60 s, 120 s,
     * so the ad is ready at the end of the next match; a success resets the series.
     * Dropped when cleared (`loadGeneration`) or in the background.
     */
    private void retryInterstitial(int generation) {
        if (interstitialRetries >= MAX_INTERSTITIAL_RETRIES) return;
        long delay = 30000L << interstitialRetries;
        interstitialRetries++;
        handler.postDelayed(() -> { if (generation == loadGeneration) loadInterstitial(); }, delay);
    }

    /** One channel for analytics. Never carries IDs of the user, only ad facts. */
    private void emit(String type, String kind, JSObject extra) {
        JSObject e = extra != null ? extra : new JSObject();
        e.put("type", type); e.put("kind", kind);
        notifyListeners("adEvent", e);
    }
    private OnPaidEventListener paid(String kind) {
        return value -> {
            JSObject e = new JSObject();
            e.put("valueMicros", value.getValueMicros());
            e.put("currency", value.getCurrencyCode());
            int p = value.getPrecisionType();
            e.put("precision", p == AdValue.PrecisionType.PRECISE ? "precise" : p == AdValue.PrecisionType.PUBLISHER_PROVIDED ? "publisher_provided" : p == AdValue.PrecisionType.ESTIMATED ? "estimated" : "unknown");
            emit("paid", kind, e);
        };
    }
    /** TCF purpose 1 (store/access on device). '1' = the player accepted in the UMP form. */
    private boolean purposeOneConsent() {
        try {
            // Default preferences file (UMP writes IABTCF_* there); no androidx.preference dependency.
            SharedPreferences prefs = getContext().getSharedPreferences(getContext().getPackageName() + "_preferences", android.content.Context.MODE_PRIVATE);
            String purposes = prefs.getString("IABTCF_PurposeConsents", "");
            return purposes != null && purposes.length() > 0 && purposes.charAt(0) == '1';
        } catch (Exception e) { return false; }
    }

    @Override public void load() {
        if (!enabled()) return;
        getActivity().runOnUiThread(() -> {
            // Native touch/scroll invalidates geometry BEFORE asynchronous JS can move its slot.
            getBridge().getWebView().setOnTouchListener((v, event) -> { hideBanner(); return false; });
            getBridge().getWebView().getViewTreeObserver().addOnScrollChangedListener(this::hideBanner);
        });
    }
    @PluginMethod public void info(PluginCall call) {
        JSObject r = new JSObject(); r.put("supported", enabled());
        try { r.put("version", androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0))); }
        catch (Exception e) { r.put("version", 0); }
        call.resolve(r);
    }
    @PluginMethod public void consent(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!enabled() || showing) { call.resolve(result(false)); return; }
            consent = UserMessagingPlatform.getConsentInformation(getContext());
            consent.requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(),
                () -> {
                    // REQUIRED before the form = the form is about to be shown now.
                    final boolean shown = consent.getConsentStatus() == ConsentInformation.ConsentStatus.REQUIRED;
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), error -> finishConsent(call, shown));
                },
                error -> finishConsent(call, false));
        });
    }
    private void finishConsent(PluginCall call, boolean shown) {
        JSObject r = result(consent.canRequestAds());
        r.put("privacyRequired", consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED);
        int status = consent.getConsentStatus();
        r.put("status", status == ConsentInformation.ConsentStatus.NOT_REQUIRED ? "not_required" : status == ConsentInformation.ConsentStatus.OBTAINED ? "obtained" : status == ConsentInformation.ConsentStatus.REQUIRED ? "required" : "unknown");
        r.put("shown", shown);
        r.put("purposeOne", purposeOneConsent());
        if (consent.canRequestAds() && !initialized && !initializing) {
            initializing = true;
            new Thread(() -> MobileAds.initialize(getContext(), s -> getActivity().runOnUiThread(() -> {
                initialized = true; initializing = false; call.resolve(r);
            }))).start();
        } else call.resolve(r);
    }
    @PluginMethod public void privacy(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            hideBanner(); interstitial = null; rewarded = null;
            if (!enabled() || showing) { call.resolve(result(false)); return; }
            if (consent == null) consent = UserMessagingPlatform.getConsentInformation(getContext());
            if (consent.getPrivacyOptionsRequirementStatus() != ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) { call.resolve(result(consent.canRequestAds())); return; }
            UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), error -> {
                JSObject r = result(consent.canRequestAds()); r.put("purposeOne", purposeOneConsent()); call.resolve(r);
            });
        });
    }
    @PluginMethod public void warm(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!allowed() || !foreground || showing) { call.resolve(result(false)); return; }
            String kind = call.getString("kind", "interstitial");
            long now = System.currentTimeMillis();
            final int generation = loadGeneration;
            if (kind.equals("rewarded")) {
                if (now - rewardedAt > 3300000) rewarded = null;
                if (rewarded == null && !loadingReward) {
                    loadingReward = true;
                    RewardedAd.load(getContext(), getContext().getString(R.string.admob_rewarded), new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                        @Override public void onAdLoaded(@NonNull RewardedAd ad) { if (generation != loadGeneration) return; rewarded = ad; rewardedAt = System.currentTimeMillis(); rewardedError = -1; loadingReward = false; }
                        @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { rewardedError = e.getCode(); loadingReward = false; }
                    });
                }
                JSObject r = result(rewarded != null); r.put("error", rewardedError); call.resolve(r);
            } else {
                if (now - interstitialAt > 3300000) interstitial = null;
                loadInterstitial();
                JSObject r = result(interstitial != null); r.put("error", interstitialError); call.resolve(r);
            }
        });
    }
    @PluginMethod public void show(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String kind = call.getString("kind", "interstitial");
            boolean reward = kind.equals("rewarded");
            if (!allowed() || !foreground || showing || !getActivity().hasWindowFocus() || (reward ? rewarded == null : interstitial == null)) { call.resolve(result(false)); return; }
            if (System.currentTimeMillis() - (reward ? rewardedAt : interstitialAt) > 3300000) { call.resolve(result(false)); return; }
            showing = true; hideBanner(); final boolean[] earned = { false }; final boolean[] impression = { false };
            final int[] showError = { -1 };
            fullscreenImpressionAt = 0;
            FullScreenContentCallback callback = new FullScreenContentCallback() {
                private boolean done;
                private void finish() {
                    if (done) return; done = true; showing = false;
                    JSObject r = result(true); r.put("earned", earned[0]); r.put("impression", impression[0]); r.put("error", showError[0]); call.resolve(r);
                    // The next one is ready by the end of the next match, not only after a config poll.
                    if (!reward) loadInterstitial();
                }
                @Override public void onAdDismissedFullScreenContent() { finish(); }
                @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { showError[0] = e.getCode(); finish(); }
                @Override public void onAdImpression() { impression[0] = true; fullscreenImpressionAt = System.currentTimeMillis(); emit("impression", kind, null); }
                @Override public void onAdClicked() {
                    JSObject e = new JSObject(); e.put("msSinceImpression", fullscreenImpressionAt > 0 ? System.currentTimeMillis() - fullscreenImpressionAt : -1);
                    emit("click", kind, e);
                }
            };
            if (reward) {
                RewardedAd ad = rewarded; rewarded = null;
                ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder().setUserId(call.getString("uid", "")).setCustomData(call.getString("customData", "")).build());
                ad.setFullScreenContentCallback(callback);
                ad.setOnPaidEventListener(paid(kind));
                ad.show(getActivity(), item -> earned[0] = true);
            } else {
                InterstitialAd ad = interstitial; interstitial = null;
                ad.setFullScreenContentCallback(callback);
                ad.setOnPaidEventListener(paid(kind));
                ad.show(getActivity());
            }
        });
    }
    @PluginMethod public void banner(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!allowed() || !foreground || showing || !Boolean.TRUE.equals(call.getBoolean("visible", false))) { hideBanner(); call.resolve(); return; }
            double viewport = call.getDouble("viewport", 0.0);
            double x = call.getDouble("x", -1.0), y = call.getDouble("y", -1.0), width = call.getDouble("width", 0.0), height = call.getDouble("height", 0.0);
            View web = getBridge().getWebView();
            double scale = viewport > 0 ? web.getWidth() / viewport : 0;
            // Fixed standard banner in an INLINE slot. No anchor fallback, no partial clipping.
            float density = getContext().getResources().getDisplayMetrics().density;
            int adW = Math.round(320 * density), adH = Math.round(50 * density);
            if (scale <= 0 || x < 0 || y < 0 || width * scale < adW || height * scale < adH || (y + height) * scale > web.getHeight() || (x + width) * scale > web.getWidth()) { hideBanner(); call.resolve(); return; }
            if (banner == null) {
                banner = new AdView(getContext()); banner.setAdSize(AdSize.BANNER); banner.setAdUnitId(getContext().getString(R.string.admob_banner));
                bannerHost = new FrameLayout(getContext()); bannerHost.setClipChildren(true); bannerHost.setVisibility(View.GONE);
                bannerHost.addView(banner, new FrameLayout.LayoutParams(adW, adH));
                ((ViewGroup)getActivity().findViewById(android.R.id.content)).addView(bannerHost);
                banner.setAdListener(new AdListener() {
                    @Override public void onAdLoaded() { bannerLoaded = true; if (bannerHost == null || bannerHost.getVisibility() != View.VISIBLE) pauseBanner(); }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { bannerLoaded = false; hideBanner(); }
                    @Override public void onAdOpened() { hideBanner(); }
                    @Override public void onAdImpression() { bannerImpressionAt = System.currentTimeMillis(); emit("impression", "banner", null); }
                    @Override public void onAdClicked() {
                        JSObject e = new JSObject(); e.put("msSinceImpression", bannerImpressionAt > 0 ? System.currentTimeMillis() - bannerImpressionAt : -1);
                        emit("click", "banner", e);
                    }
                });
                banner.setOnPaidEventListener(paid("banner"));
                banner.loadAd(new AdRequest.Builder().build());
            }
            int[] webPos = new int[2], rootPos = new int[2]; web.getLocationInWindow(webPos);
            getActivity().findViewById(android.R.id.content).getLocationInWindow(rootPos);
            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(adW, adH);
            params.leftMargin = webPos[0] - rootPos[0] + (int)((x + width / 2) * scale) - adW / 2;
            params.topMargin = webPos[1] - rootPos[1] + (int)(y * scale);
            bannerHost.setLayoutParams(params); bannerLease = System.currentTimeMillis() + 350;
            if (bannerLoaded) { resumeBanner(); bannerHost.setVisibility(View.VISIBLE); } else bannerHost.setVisibility(View.GONE);
            handler.postDelayed(() -> { if (System.currentTimeMillis() >= bannerLease) hideBanner(); }, 360);
            call.resolve();
        });
    }
    @PluginMethod public void clear(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            loadGeneration++; loadingInterstitial = false; loadingReward = false; interstitialRetries = 0;
            interstitial = null; rewarded = null; hideBanner();
            if (banner != null) { banner.destroy(); ((ViewGroup)bannerHost.getParent()).removeView(bannerHost); banner = null; bannerHost = null; bannerLoaded = false; bannerPaused = false; }
            call.resolve();
        });
    }
    @Override protected void handleOnPause() { foreground = false; hideBanner(); pauseBanner(); }
    // A loaded banner resumes only when shown again (`banner`); one still loading resumes now.
    @Override protected void handleOnResume() { foreground = true; if (!bannerLoaded) resumeBanner(); }
    @Override protected void handleOnDestroy() { handler.removeCallbacksAndMessages(null); if (banner != null) banner.destroy(); }
}
