package dev.x22.player;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

import java.util.Locale;

public class MainActivity extends BridgeActivity {
    /**
     * Versions up to 1.5.2 registered the website's offline cache inside the app, so the first
     * launch after an update showed the previous version's screens. New builds don't register
     * it, but the old page is what runs until it is gone, so it has to be removed from here:
     * drop it once, then reload into the files this version ships. Settings are untouched.
     */
    private static final String DROP_OLD_CACHE =
        "(async()=>{"
            + "if(!navigator.serviceWorker)return;"
            + "const r=await navigator.serviceWorker.getRegistrations();"
            + "if(!r.length)return;"
            + "await Promise.all(r.map(x=>x.unregister()));"
            + "await Promise.all((await caches.keys()).map(k=>caches.delete(k)));"
            + "if(sessionStorage.getItem('x22-cache-dropped'))return;"
            + "sessionStorage.setItem('x22-cache-dropped','1');"
            + "location.reload();"
            + "})()";

    /** The latest window insets, as the script that hands them to the page (see reportInsets). */
    private volatile String insetsScript;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NowPlayingPlugin.class);
        registerPlugin(ExternalMediaPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        // Android 15 (targetSdk 35) draws every app edge to edge and the opt-out flag is
        // deprecated, so the WebView already spans the whole window, system bars included.
        // Saying so explicitly keeps the behaviour the same on older phones.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        allowCutout();

        // Pinch-to-zoom is off (zoomEnabled in capacitor.config.ts). Follow the phone's font size
        // only as far as the screens can take it; past this, rows and buttons no longer fit.
        getBridge().getWebView().getSettings().setTextZoom(
            Math.round(100 * Math.max(0.9f, Math.min(1.15f, getResources().getConfiguration().fontScale))));
        reportInsets(getBridge().getWebView());
    }

    /**
     * Let the page reach into a notch or hole-punch. Without this the system letterboxes the
     * cutout strip, so the experimental "draw behind the notch" setting would have nothing to
     * draw into. ALWAYS covers landscape too, and only exists from API 30.
     */
    private void allowCutout() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return;
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.layoutInDisplayCutoutMode =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(params);
    }

    /**
     * CSS env(safe-area-inset-*) is not enough on Android. The WebView fills those from display
     * cutouts alone and reports 0 for the navigation bar, so a page that pads itself with env()
     * still runs underneath an opaque 3-button bar — which is what hid the sleep-timer chips.
     *
     * Hand the page the real window insets instead, in CSS pixels, as --sa-*-raw; index.css
     * derives --sa-* from them and everything else pads with those. Re-applied on every change,
     * so rotating the phone or switching to gesture navigation updates it straight away.
     */
    private void reportInsets(final WebView webView) {
        // Listen one level up, never on the WebView itself. A listener set on a view is called
        // INSTEAD of that view's own onApplyWindowInsets, so putting one on the WebView cut it
        // off from the insets it uses to fill env(safe-area-inset-*) for display cutouts, and
        // the page lost its fallback. Returning the insets unconsumed lets them carry on down
        // to the WebView exactly as they would without us.
        final View host = webView.getParent() instanceof View
            ? (View) webView.getParent()
            : findViewById(android.R.id.content);

        ViewCompat.setOnApplyWindowInsetsListener(host, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int keyboard = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            float density = getResources().getDisplayMetrics().density;
            insetsScript = String.format(
                Locale.US,
                "document.documentElement.style.setProperty('--sa-top-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-right-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-bottom-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-left-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--kb-raw','%.2fpx');",
                bars.top / density,
                bars.right / density,
                bars.bottom / density,
                bars.left / density,
                keyboard / density);
            webView.evaluateJavascript(insetsScript, null);
            return windowInsets;
        });

        // The first insets arrive at the first layout pass, long before the page has loaded,
        // and a document that loads afterwards starts without them. Android does not send them
        // again until something changes (rotating, opening the keyboard), so on a normal launch
        // the page never heard them and drew from the very top, under the status bar. Hand
        // over the latest ones every time a page finishes loading.
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView loaded) {
                String js = insetsScript;
                if (js != null) loaded.evaluateJavascript(js, null);
                loaded.evaluateJavascript(DROP_OLD_CACHE, null);
            }
        });

        ViewCompat.requestApplyInsets(host);
    }
}
