package com.kartaonica.zandar;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Play In-App Review (SPEC_OCJENE). Odluku kome i kada donosi JS
 * (`apps/web/lib/reviewAsk.ts`), karticu crta Google.
 *
 * Nijedna metoda NIKAD ne odbija: instalacija van Play-a, uređaj bez Play
 * usluga ili greška daju `false`. Play ne javlja da li je kartica prikazana ni
 * šta je igrač ocijenio — `launched` znači samo da je poziv prošao bez greške.
 */
@CapacitorPlugin(name = "InAppReview")
public class InAppReviewPlugin extends Plugin {

    private ReviewManager manager;
    /** Jednokratan i kratkog vijeka; troši ga prvi `launch`. */
    private volatile ReviewInfo prepared;

    @Override
    public void load() {
        try {
            manager = ReviewManagerFactory.create(getContext());
        } catch (Exception e) {
            manager = null; // bez Play usluga
        }
    }

    @PluginMethod
    public void prepare(final PluginCall call) {
        final JSObject result = new JSObject();
        result.put("ready", false);
        prepared = null;
        if (manager == null) {
            call.resolve(result);
            return;
        }
        try {
            manager.requestReviewFlow().addOnCompleteListener(task -> {
                if (task.isSuccessful()) {
                    prepared = task.getResult();
                    result.put("ready", prepared != null);
                }
                call.resolve(result);
            });
        } catch (Exception e) {
            call.resolve(result);
        }
    }

    @PluginMethod
    public void launch(final PluginCall call) {
        final JSObject result = new JSObject();
        result.put("launched", false);
        final ReviewInfo info = prepared;
        prepared = null;
        if (manager == null || info == null || getActivity() == null) {
            call.resolve(result);
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                manager.launchReviewFlow(getActivity(), info).addOnCompleteListener(task -> {
                    result.put("launched", task.isSuccessful());
                    call.resolve(result);
                });
            } catch (Exception e) {
                call.resolve(result); // aktivnost nestala usred poziva
            }
        });
    }

    /** Play stranica ove aplikacije: Play aplikacija, pa pregledač. */
    @PluginMethod
    public void openStore(final PluginCall call) {
        String pkg = getContext().getPackageName();
        JSObject result = new JSObject();
        result.put(
            "opened",
            view("market://details?id=" + pkg) || view("https://play.google.com/store/apps/details?id=" + pkg)
        );
        call.resolve(result);
    }

    private boolean view(String uri) {
        try {
            getContext().startActivity(
                new Intent(Intent.ACTION_VIEW, Uri.parse(uri)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            );
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
