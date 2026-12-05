package com.kartaonica.zandar;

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

/** Native safety boundary: this release ONLY serves Google's demo units in the staging package. */
@CapacitorPlugin(name = "KartaonicaAds")
public class KartaonicaAdsPlugin extends Plugin {
    private static final String INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712";
    private static final String REWARDED = "ca-app-pub-3940256099942544/5224354917";
    private static final String BANNER = "ca-app-pub-3940256099942544/6300978111";
    private ConsentInformation consent;
    private boolean initialized, initializing, foreground = true, showing, loadingInterstitial, loadingReward;
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private long interstitialAt, rewardedAt, bannerLease;
    private AdView banner;
    private FrameLayout bannerHost;
    private boolean bannerLoaded;
    private int loadGeneration;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean staging() { return getContext().getPackageName().equals("com.kartaonica.zandar.staging"); }
    private boolean allowed() { return staging() && initialized && consent != null && consent.canRequestAds(); }
    private JSObject result(boolean value) { JSObject r = new JSObject(); r.put("ready", value); return r; }
    private void hideBanner() { bannerLease = 0; if (bannerHost != null) bannerHost.setVisibility(View.GONE); }

    @Override public void load() {
        if (!staging()) return;
        getActivity().runOnUiThread(() -> {
            // Native touch/scroll invalidates geometry BEFORE asynchronous JS can move its slot.
            getBridge().getWebView().setOnTouchListener((v, event) -> { hideBanner(); return false; });
            getBridge().getWebView().getViewTreeObserver().addOnScrollChangedListener(this::hideBanner);
        });
    }
    @PluginMethod public void info(PluginCall call) {
        JSObject r = new JSObject(); r.put("supported", staging());
        try { r.put("version", androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0))); }
        catch (Exception e) { r.put("version", 0); }
        call.resolve(r);
    }
    @PluginMethod public void consent(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!staging() || showing) { call.resolve(result(false)); return; }
            consent = UserMessagingPlatform.getConsentInformation(getContext());
            consent.requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), error -> finishConsent(call)),
                error -> finishConsent(call));
        });
    }
    private void finishConsent(PluginCall call) {
        JSObject r = result(consent.canRequestAds());
        r.put("privacyRequired", consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED);
        if (consent.canRequestAds() && !initialized && !initializing) {
            initializing = true;
            new Thread(() -> MobileAds.initialize(getContext(), status -> getActivity().runOnUiThread(() -> {
                initialized = true; initializing = false; call.resolve(r);
            }))).start();
        } else call.resolve(r);
    }
    @PluginMethod public void privacy(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            hideBanner(); interstitial = null; rewarded = null;
            if (!staging() || showing) { call.resolve(result(false)); return; }
            if (consent == null) consent = UserMessagingPlatform.getConsentInformation(getContext());
            if (consent.getPrivacyOptionsRequirementStatus() != ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) { call.resolve(result(consent.canRequestAds())); return; }
            UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), error -> call.resolve(result(consent.canRequestAds())));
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
                    RewardedAd.load(getContext(), REWARDED, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                        @Override public void onAdLoaded(@NonNull RewardedAd ad) { if (generation != loadGeneration) return; rewarded = ad; rewardedAt = System.currentTimeMillis(); loadingReward = false; }
                        @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { loadingReward = false; }
                    });
                }
                call.resolve(result(rewarded != null));
            } else {
                if (now - interstitialAt > 3300000) interstitial = null;
                if (interstitial == null && !loadingInterstitial) {
                    loadingInterstitial = true;
                    InterstitialAd.load(getContext(), INTERSTITIAL, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
                        @Override public void onAdLoaded(@NonNull InterstitialAd ad) { if (generation != loadGeneration) return; interstitial = ad; interstitialAt = System.currentTimeMillis(); loadingInterstitial = false; }
                        @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { loadingInterstitial = false; }
                    });
                }
                call.resolve(result(interstitial != null));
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
            FullScreenContentCallback callback = new FullScreenContentCallback() {
                private boolean done;
                private void finish() {
                    if (done) return; done = true; showing = false;
                    JSObject r = result(true); r.put("earned", earned[0]); r.put("impression", impression[0]); call.resolve(r);
                }
                @Override public void onAdDismissedFullScreenContent() { finish(); }
                @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { finish(); }
                @Override public void onAdImpression() { impression[0] = true; }
            };
            if (reward) {
                RewardedAd ad = rewarded; rewarded = null;
                ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder().setUserId(call.getString("uid", "")).setCustomData(call.getString("customData", "")).build());
                ad.setFullScreenContentCallback(callback);
                ad.show(getActivity(), item -> earned[0] = true);
            } else {
                InterstitialAd ad = interstitial; interstitial = null;
                ad.setFullScreenContentCallback(callback); ad.show(getActivity());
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
                banner = new AdView(getContext()); banner.setAdSize(AdSize.BANNER); banner.setAdUnitId(BANNER);
                bannerHost = new FrameLayout(getContext()); bannerHost.setClipChildren(true); bannerHost.setVisibility(View.GONE);
                bannerHost.addView(banner, new FrameLayout.LayoutParams(adW, adH));
                ((ViewGroup)getActivity().findViewById(android.R.id.content)).addView(bannerHost);
                banner.setAdListener(new AdListener() {
                    @Override public void onAdLoaded() { bannerLoaded = true; }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { bannerLoaded = false; hideBanner(); }
                    @Override public void onAdOpened() { hideBanner(); }
                });
                banner.loadAd(new AdRequest.Builder().build());
            }
            int[] webPos = new int[2], rootPos = new int[2]; web.getLocationInWindow(webPos);
            getActivity().findViewById(android.R.id.content).getLocationInWindow(rootPos);
            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(adW, adH);
            params.leftMargin = webPos[0] - rootPos[0] + (int)((x + width / 2) * scale) - adW / 2;
            params.topMargin = webPos[1] - rootPos[1] + (int)(y * scale);
            bannerHost.setLayoutParams(params); bannerLease = System.currentTimeMillis() + 350;
            bannerHost.setVisibility(bannerLoaded ? View.VISIBLE : View.GONE);
            handler.postDelayed(() -> { if (System.currentTimeMillis() >= bannerLease) hideBanner(); }, 360);
            call.resolve();
        });
    }
    @PluginMethod public void clear(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            loadGeneration++; loadingInterstitial = false; loadingReward = false;
            interstitial = null; rewarded = null; hideBanner();
            if (banner != null) { banner.destroy(); ((ViewGroup)bannerHost.getParent()).removeView(bannerHost); banner = null; bannerHost = null; bannerLoaded = false; }
            call.resolve();
        });
    }
    @Override protected void handleOnPause() { foreground = false; hideBanner(); if (banner != null) banner.pause(); }
    @Override protected void handleOnResume() { foreground = true; if (banner != null) banner.resume(); }
    @Override protected void handleOnDestroy() { handler.removeCallbacksAndMessages(null); if (banner != null) banner.destroy(); }
}
