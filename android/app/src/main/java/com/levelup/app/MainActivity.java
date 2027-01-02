package com.levelup.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public class LevelUPNativeBridge {
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> {
                finishAndRemoveTask();
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Dark status & navigation bars matching LevelUP theme (#0F172A)
        Window window = getWindow();
        if (window != null) {
            int barColor = Color.parseColor("#0F172A");
            window.setStatusBarColor(barColor);
            window.setNavigationBarColor(barColor);
        }

        // Hardware acceleration, seamless muted intro.mp4 autoplay & native exit bridge
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.parseColor("#11151A"));
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            webView.addJavascriptInterface(new LevelUPNativeBridge(), "LevelUPNative");
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        }
    }
}
