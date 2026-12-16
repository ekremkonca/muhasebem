package com.ekremkonca.rehberlikmuhasebe;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://rehberlikmuhasebe.pages.dev/";
    private static final String APP_HOST = "rehberlikmuhasebe.pages.dev";
    static final String EXTRA_OPEN_PATH = "open_path";
    private static final String PREF_ASKED_NOTIFY = "asked_notifications";
    private static final String KEY_ALIAS = "rehberlik_muhasebe_pin";
    private static final String PREFS = "native_auth";
    private static final String PREF_PIN = "pin_cipher";
    private static final String PREF_IV = "pin_iv";
    private static final String OFFLINE_HTML =
        "<!DOCTYPE html><html lang='tr'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
        + "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:sans-serif;background:#f3f4f6;color:#111827;text-align:center}"
        + "div{padding:28px}h1{font-size:20px;margin:12px 0 6px}p{color:#6b7280;font-size:14px;margin:0 0 20px}"
        + "button{border:0;border-radius:12px;padding:12px 22px;background:#1ea4dc;color:#fff;font-size:15px;font-weight:700}"
        + "@media (prefers-color-scheme:dark){body{background:#0b0b0c;color:#f4f4f5}p{color:#a1a1aa}}</style></head>"
        + "<body><div><div style='font-size:42px'>📡</div><h1>Bağlantı yok</h1><p>İnternet bağlantını kontrol edip tekrar dene.</p>"
        + "<button onclick=\"location.href='" + APP_URL + "'\">Tekrar dene</button></div></body></html>";

    private WebView webView;
    private WebView printView;
    private ProgressBar progressBar;
    private FrameLayout root;
    private AppUpdater updater;
    private View splash;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(243, 244, 246));

        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            6
        );
        progressParams.gravity = Gravity.TOP;
        root.addView(progressBar, progressParams);

        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (savedInstanceState == null) {
            splash = buildSplash(night);
            root.addView(splash, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));
            progressBar.setVisibility(View.GONE);
            root.postDelayed(this::hideSplash, 8000); // never keep it longer than this
        }

        setContentView(root);
        if (night) applySystemBars(Color.rgb(12, 13, 16), true);
        else applySystemBars(Color.rgb(243, 244, 246), false);
        configureWebView();
        updater = new AppUpdater(this);

        TourReminder.schedule(this);
        CollectReminder.schedule(this);
        SmartNotice.scheduleAll(this);
        if (savedInstanceState == null) {
            webView.loadUrl(urlFor(getIntent()));
            updater.autoCheck();
        } else {
            webView.restoreState(savedInstanceState);
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT); // site files stay in the HTTP cache between launches
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString() + " RehberlikMuhasebeAndroid/1.7");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new NativeBridge(), "AndroidAuth");
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isAppUri(uri)) {
                    return false;
                }
                openExternal(uri);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    view.loadDataWithBaseURL(APP_URL, OFFLINE_HTML, "text/html", "utf-8", APP_URL);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
                // Give React a moment to draw the first screen before the splash fades out.
                root.postDelayed(MainActivity.this::hideSplash, 350);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 || splash != null ? ProgressBar.GONE : ProgressBar.VISIBLE);
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            Uri uri = Uri.parse(url);
            if ("https".equalsIgnoreCase(uri.getScheme())) {
                openExternal(uri);
            }
        });
    }

    private static boolean isAppUri(Uri uri) {
        return uri != null && "https".equalsIgnoreCase(uri.getScheme()) && APP_HOST.equalsIgnoreCase(uri.getHost());
    }

    /** The bridge only acts for pages of the app itself. */
    private boolean onAppPage() {
        String url = webView == null ? null : webView.getUrl();
        return url != null && isAppUri(Uri.parse(url));
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {
            toast("Bağlantı açılamadı.");
        }
    }

    private void toast(String message) {
        Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show();
    }

    // ---- Splash ------------------------------------------------------------

    private int dp(int value) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics());
    }

    private View buildSplash(boolean night) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(night ? Color.rgb(12, 13, 16) : Color.rgb(243, 244, 246));
        box.setClickable(true); // swallow touches while loading

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_logo);
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(84), dp(84));
        box.addView(logo, logoParams);

        TextView name = new TextView(this);
        name.setText("Rehberlik Muhasebe");
        name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        name.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL));
        name.setTextColor(night ? Color.rgb(243, 244, 246) : Color.rgb(18, 19, 22));
        name.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nameParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nameParams.topMargin = dp(18);
        box.addView(name, nameParams);

        TextView hint = new TextView(this);
        hint.setText("Hesapların hazırlanıyor…");
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hint.setTextColor(night ? Color.rgb(141, 146, 156) : Color.rgb(128, 132, 141));
        hint.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hintParams.topMargin = dp(6);
        box.addView(hint, hintParams);

        ProgressBar spinner = new ProgressBar(this, null, android.R.attr.progressBarStyleSmall);
        LinearLayout.LayoutParams spinParams = new LinearLayout.LayoutParams(dp(22), dp(22));
        spinParams.topMargin = dp(22);
        box.addView(spinner, spinParams);
        return box;
    }

    private void hideSplash() {
        final View view = splash;
        if (view == null) return;
        splash = null;
        view.animate().alpha(0f).setDuration(260).withEndAction(() -> root.removeView(view)).start();
    }

    // ---- Haptics -----------------------------------------------------------

    private void hapticNow(String kind) {
        if (webView == null) return;
        int effect;
        if ("success".equals(kind)) {
            effect = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.LONG_PRESS;
        } else if ("warning".equals(kind)) {
            effect = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS;
        } else {
            effect = HapticFeedbackConstants.VIRTUAL_KEY;
        }
        webView.performHapticFeedback(effect);
    }

    // ---- System bars -------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void applySystemBars(int color, boolean dark) {
        Window window = getWindow();
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
        root.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(dark ? 0 : light, light);
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                light |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            decor.setSystemUiVisibility(dark ? (flags & ~light) : (flags | light));
        }
    }

    // ---- PIN storage (Android Keystore, AES-GCM) ---------------------------

    private SecretKey pinKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
        return generator.generateKey();
    }

    private void storePin(String pin) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, pinKey());
        byte[] encrypted = cipher.doFinal(pin.getBytes(StandardCharsets.UTF_8));
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(PREF_PIN, Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .putString(PREF_IV, Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
            .apply();
    }

    private String readPin() {
        SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String data = prefs.getString(PREF_PIN, null), iv = prefs.getString(PREF_IV, null);
        if (data == null || iv == null) return null;
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, pinKey(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private void forgetPin() {
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
    }

    // ---- Biometric login ---------------------------------------------------

    @SuppressWarnings("deprecation")
    private void startBiometric() {
        final String pin = readPin();
        if (pin == null) {
            toast("Önce bir kez PIN ile giriş yap.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            toast("Parmak izi girişi bu Android sürümünde desteklenmiyor.");
            return;
        }
        BiometricPrompt.Builder builder = new BiometricPrompt.Builder(this)
            .setTitle("Rehberlik Muhasebe")
            .setSubtitle("Parmak izi ile giriş");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            builder.setDeviceCredentialAllowed(true);
        } else {
            builder.setNegativeButton("İptal", getMainExecutor(), (dialog, which) -> { });
        }
        builder.build().authenticate(new CancellationSignal(), getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    loginWithPin(pin);
                }

                @Override
                public void onAuthenticationError(int errorCode, CharSequence errString) {
                    if (errString != null && errString.length() > 0) toast(errString.toString());
                }
            });
    }

    private void loginWithPin(String pin) {
        if (!onAppPage()) return;
        String script = "(function(){fetch('/api/auth',{method:'POST',credentials:'same-origin',cache:'no-store',"
            + "headers:{'content-type':'application/json',accept:'application/json'},"
            + "body:JSON.stringify({action:'login',pin:" + JSONObject.quote(pin) + "})})"
            + ".then(function(r){if(r.ok){location.reload();}else{alert('Kayıtlı PIN geçersiz. Lütfen PIN ile giriş yap.');}})"
            + ".catch(function(){alert('Bağlantı hatası.');});})();";
        webView.evaluateJavascript(script, null);
    }

    // ---- Sharing & printing ------------------------------------------------

    private void shareTextNow(String text) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        try {
            startActivity(Intent.createChooser(send, "Paylaş"));
        } catch (Exception e) {
            toast("Paylaşım açılamadı.");
        }
    }

    private void shareFileNow(String fileName, String mime, String base64) {
        try {
            String safeName = new File(fileName == null || fileName.isEmpty() ? "dosya" : fileName).getName();
            File dir = new File(getCacheDir(), SharedFileProvider.DIR);
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("cache");
            File file = new File(dir, safeName);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            }
            Uri uri = SharedFileProvider.uriFor(this, safeName);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(send, "Dosyayı paylaş"));
        } catch (Exception e) {
            toast("Dosya paylaşılamadı.");
        }
    }

    /** Renders a full HTML report off-screen and hands it to the system print service (Save as PDF). */
    private void printHtmlNow(final String title, String html) {
        final String jobName = (title == null || title.isEmpty()) ? "Rehberlik Muhasebe" : title;
        final WebView view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(false);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                PrintManager manager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (manager == null) {
                    toast("Yazdırma hizmeti bulunamadı.");
                    return;
                }
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                    .build();
                manager.print(jobName, v.createPrintDocumentAdapter(jobName), attributes);
            }
        });
        printView = view; // keep a reference until printing is set up
        view.loadDataWithBaseURL(APP_URL, html, "text/html", "utf-8", null);
    }

    private final class NativeBridge {
        @JavascriptInterface
        public void savePin(final String pin) {
            runOnUiThread(() -> {
                if (!onAppPage() || pin == null || !pin.matches("\\d{4,8}")) return;
                try {
                    storePin(pin);
                } catch (Exception ignored) {
                    // Biometric login simply stays unavailable.
                }
            });
        }

        @JavascriptInterface
        public void clearPin() {
            runOnUiThread(() -> {
                if (onAppPage()) forgetPin();
            });
        }

        @JavascriptInterface
        public void authenticate() {
            runOnUiThread(() -> {
                if (onAppPage()) startBiometric();
            });
        }

        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(() -> {
                if (onAppPage()) shareTextNow(text == null ? "" : text);
            });
        }

        @JavascriptInterface
        public void sharePdfText(final String title, final String text) {
            shareText(text);
        }

        @JavascriptInterface
        public void shareFileBase64(final String fileName, final String mime, final String base64) {
            runOnUiThread(() -> {
                if (onAppPage() && base64 != null) shareFileNow(fileName, mime, base64);
            });
        }

        @JavascriptInterface
        public void printHtml(final String title, final String html) {
            runOnUiThread(() -> {
                if (onAppPage() && html != null) printHtmlNow(title, html);
            });
        }

        @JavascriptInterface
        public void checkForUpdate() {
            runOnUiThread(() -> {
                if (onAppPage()) updater.check(true);
            });
        }

        @JavascriptInterface
        public void setTourPlan(final String json) {
            TourReminder.savePlan(getApplicationContext(), json);
            runOnUiThread(MainActivity.this::askNotificationPermissionOnce);
        }

        @JavascriptInterface
        public void setCollectReminder(final String json) {
            CollectReminder.saveSummary(getApplicationContext(), json);
        }

        /** Saves the weekly backup into Download/RehberlikMuhasebe; returns where, or "". */
        @JavascriptInterface
        public String saveBackupFile(final String fileName, final String base64) {
            return BackupSaver.save(getApplicationContext(), fileName, base64);
        }

        @JavascriptInterface
        public void haptic(final String kind) {
            runOnUiThread(() -> {
                if (onAppPage()) hapticNow(kind == null ? "tick" : kind);
            });
        }

        /** Texts for the home screen widget, already formatted (and masked) by the web app. */
        @JavascriptInterface
        public void setWidgetData(final String json) {
            SummaryWidget.saveData(getApplicationContext(), json);
        }

        /** Busy days and upcoming tours for the calendar widget. */
        @JavascriptInterface
        public void setCalendarData(final String json) {
            CalendarWidget.saveData(getApplicationContext(), json);
        }

        /** Today's-earnings plan for the widget's ticking counter. */
        @JavascriptInterface
        public void setEarningsPlan(final String json) {
            SummaryWidget.saveEarningsPlan(getApplicationContext(), json);
        }

        /** Plans (or with an empty value cancels) a one-off notification such as the weekly summary. */
        @JavascriptInterface
        public void setNotice(final String id, final String json) {
            SmartNotice.save(getApplicationContext(), id, json);
            runOnUiThread(MainActivity.this::askNotificationPermissionOnce);
        }

        @JavascriptInterface
        public String getAppVersion() {
            return updater == null ? "" : updater.currentVersion();
        }

        @JavascriptInterface
        public void setSystemBars(final String color, final boolean dark) {
            runOnUiThread(() -> {
                try {
                    applySystemBars(Color.parseColor(color), dark);
                } catch (Exception ignored) {
                    // Invalid colour: keep the current bars.
                }
            });
        }
    }

    // ---- Lifecycle ---------------------------------------------------------

    /** A reminder notification opens the calendar page directly. */
    private String urlFor(Intent intent) {
        String path = intent == null ? null : intent.getStringExtra(EXTRA_OPEN_PATH);
        if (path == null || !path.matches("^/[a-z/]{0,40}$")) return APP_URL;
        return "https://" + APP_HOST + path;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (webView != null && intent != null && intent.hasExtra(EXTRA_OPEN_PATH)) webView.loadUrl(urlFor(intent));
    }

    /** Android 13+ needs a runtime permission for notifications; ask once. */
    private void askNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean(PREF_ASKED_NOTIFY, false)) return;
        prefs.edit().putBoolean(PREF_ASKED_NOTIFY, true).apply();
        requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 2100);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (updater != null) updater.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        if (!onAppPage()) {
            // Offline page or similar: plain history back, else leave.
            if (webView.canGoBack()) webView.goBack();
            else moveTaskToBack(true);
            return;
        }
        // The site closes an open window / settings first, then returns to Muhasebe.
        webView.evaluateJavascript(
            "(function(){try{return !!(window.__appBack&&window.__appBack());}catch(e){return false;}})()",
            handled -> {
                if (!"true".equals(handled)) moveTaskToBack(true);
            });
    }

    @Override
    protected void onDestroy() {
        if (updater != null) updater.shutdown();
        if (printView != null) {
            printView.destroy();
            printView = null;
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
