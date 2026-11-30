package com.kartaonica.zandar;

import android.content.pm.ActivityInfo;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Položaj ekrana po stolu (Remi, docs/remi-spec.md P-22). Aplikacija je
 * uspravna po manifestu; Remi sto traži položeno dok je otvoren, pa ga vrati.
 * SENSOR_LANDSCAPE = obje položene strane, i kad je automatsko okretanje ugašeno.
 */
@CapacitorPlugin(name = "Orientation")
public class OrientationPlugin extends Plugin {

    @PluginMethod
    public void landscape(PluginCall call) {
        set(call, ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
    }

    @PluginMethod
    public void reset(PluginCall call) {
        set(call, ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
    }

    private void set(final PluginCall call, final int orientation) {
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(orientation);
            call.resolve();
        });
    }
}
