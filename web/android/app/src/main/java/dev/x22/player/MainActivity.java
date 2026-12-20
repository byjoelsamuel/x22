package dev.x22.player;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Locale;

public class MainActivity extends BridgeActivity {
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

        WebView webView = getBridge().getWebView();
        lockZoom(webView);
        reportInsets(webView);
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
     * In here x22 is an app, not a page. Pinch and double-tap zoom only ever leave the player
     * half scrolled off screen, and there is no browser chrome to reset it from. The website
     * keeps zoom, which people who need to magnify text depend on.
     */
    private void lockZoom(WebView webView) {
        WebSettings settings = webView.getSettings();
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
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
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            float density = getResources().getDisplayMetrics().density;
            String js = String.format(
                Locale.US,
                "document.documentElement.style.setProperty('--sa-top-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-right-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-bottom-raw','%.2fpx');"
                    + "document.documentElement.style.setProperty('--sa-left-raw','%.2fpx');",
                bars.top / density,
                bars.right / density,
                bars.bottom / density,
                bars.left / density);
            // The listener hands back a plain View, so go through the WebView we were given.
            webView.evaluateJavascript(js, null);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(webView);
    }
}
