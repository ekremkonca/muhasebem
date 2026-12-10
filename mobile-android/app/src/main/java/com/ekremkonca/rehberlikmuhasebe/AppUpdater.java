package com.ekremkonca.rehberlikmuhasebe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * In-app updates from the repository's GitHub releases.
 * Checks the latest release, downloads its APK into the app cache, checks that the
 * file is this app at a newer version, then opens the system installer (the user
 * confirms there; Android never allows silent installs for sideloaded apps).
 */
final class AppUpdater {
    private static final String LATEST_URL = "https://api.github.com/repos/ekremkonca/muhasebem/releases/latest";
    private static final String DOWNLOAD_PREFIX = "https://github.com/ekremkonca/muhasebem/releases/download/";
    private static final String APK_NAME = "update.apk";
    private static final String PREFS = "app_updater";
    private static final String PREF_LAST_CHECK = "last_check";
    private static final long AUTO_CHECK_INTERVAL_MS = 12L * 60 * 60 * 1000;

    private final Activity activity;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean busy;
    private boolean installPending;
    private volatile boolean cancelled;

    AppUpdater(Activity activity) {
        this.activity = activity;
    }

    String currentVersion() {
        try {
            PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            return info.versionName == null ? "0" : info.versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "0";
        }
    }

    /** Quiet check at most every 12 hours; only speaks up when an update exists. */
    void autoCheck() {
        SharedPreferences prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (now - prefs.getLong(PREF_LAST_CHECK, 0) < AUTO_CHECK_INTERVAL_MS) return;
        prefs.edit().putLong(PREF_LAST_CHECK, now).apply();
        check(false);
    }

    /** manual = user asked: also report "up to date" and errors. */
    void check(final boolean manual) {
        if (busy) return;
        busy = true;
        if (manual) toast("Güncelleme kontrol ediliyor…");
        io.execute(() -> {
            try {
                JSONObject release = new JSONObject(readText(LATEST_URL));
                String tag = release.optString("tag_name", "");
                String latest = tag.replaceFirst("^mobile-v", "").replaceFirst("^v", "");
                String apkUrl = findApk(release.optJSONArray("assets"));
                String notes = cleanNotes(release.optString("body", ""));
                main.post(() -> {
                    busy = false;
                    if (activity.isFinishing()) return;
                    if (apkUrl != null && compareVersions(latest, currentVersion()) > 0) {
                        offerUpdate(latest, notes, apkUrl);
                    } else if (manual) {
                        info("Uygulama güncel", "En son sürümü kullanıyorsun (v" + currentVersion() + ").");
                    }
                });
            } catch (Exception e) {
                main.post(() -> {
                    busy = false;
                    if (manual) toast("Güncelleme kontrol edilemedi. İnternet bağlantını kontrol et.");
                });
            }
        });
    }

    /** Call from Activity.onResume: continues an install after the user allowed it in Settings. */
    void onResume() {
        if (installPending && canInstall()) {
            installPending = false;
            launchInstaller();
        }
    }

    void shutdown() {
        cancelled = true;
        io.shutdownNow();
    }

    // ---- UI ----------------------------------------------------------------

    private void offerUpdate(String version, String notes, String apkUrl) {
        String message = (notes.isEmpty() ? "" : notes + "\n\n") + "Yüklü sürüm: v" + currentVersion();
        new AlertDialog.Builder(activity)
            .setTitle("Yeni sürüm hazır: v" + version)
            .setMessage(message)
            .setPositiveButton("Güncelle", (d, w) -> download(apkUrl, version))
            .setNegativeButton("Sonra", null)
            .show();
    }

    private void info(String title, String message) {
        new AlertDialog.Builder(activity).setTitle(title).setMessage(message).setPositiveButton("Tamam", null).show();
    }

    private void toast(String message) {
        Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }

    private void download(final String apkUrl, final String version) {
        if (busy) return;
        busy = true;
        cancelled = false;
        int pad = Math.round(20 * activity.getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad / 2, pad, 0);
        final ProgressBar bar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setIndeterminate(true);
        final TextView label = new TextView(activity);
        label.setGravity(Gravity.END);
        label.setText("Bağlanıyor…");
        box.addView(bar);
        box.addView(label);
        final AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("v" + version + " indiriliyor")
            .setView(box)
            .setCancelable(false)
            .setNegativeButton("İptal", (d, w) -> cancelled = true)
            .show();

        io.execute(() -> {
            File target = updateFile();
            try {
                fetchFile(apkUrl, target, (done, total) -> main.post(() -> {
                    if (total > 0) {
                        bar.setIndeterminate(false);
                        bar.setProgress((int) (done * 100 / total));
                        label.setText(String.format(Locale.ROOT, "%.1f / %.1f MB", done / 1048576f, total / 1048576f));
                    } else {
                        label.setText(String.format(Locale.ROOT, "%.1f MB", done / 1048576f));
                    }
                }));
                String problem = verify(target, version);
                main.post(() -> {
                    busy = false;
                    dialog.dismiss();
                    if (problem != null) {
                        target.delete();
                        info("Güncelleme yüklenemedi", problem);
                    } else {
                        install();
                    }
                });
            } catch (Exception e) {
                target.delete();
                main.post(() -> {
                    busy = false;
                    dialog.dismiss();
                    if (!cancelled) info("İndirme başarısız", "Güncelleme indirilemedi. Bağlantını kontrol edip tekrar dene.");
                });
            }
        });
    }

    // ---- Install -----------------------------------------------------------

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.getPackageManager().canRequestPackageInstalls();
    }

    private void install() {
        if (canInstall()) {
            launchInstaller();
            return;
        }
        new AlertDialog.Builder(activity)
            .setTitle("Bir kerelik izin")
            .setMessage("Güncellemeyi kurabilmek için Android, bu uygulamanın uygulama yüklemesine izin vermeni istiyor. "
                + "Açılan ekranda \"Bu kaynaktan izin ver\" seçeneğini aç ve geri dön.")
            .setPositiveButton("Ayarları aç", (d, w) -> {
                installPending = true;
                try {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())));
                } catch (Exception e) {
                    installPending = false;
                    toast("Ayarlar açılamadı.");
                }
            })
            .setNegativeButton("Vazgeç", null)
            .show();
    }

    private void launchInstaller() {
        File file = updateFile();
        if (!file.isFile()) {
            toast("Güncelleme dosyası bulunamadı, tekrar dene.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(SharedFileProvider.uriFor(activity, APK_NAME), "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            activity.startActivity(intent);
        } catch (Exception e) {
            toast("Yükleyici açılamadı.");
        }
    }

    // ---- Helpers -----------------------------------------------------------

    private File updateFile() {
        File dir = new File(activity.getCacheDir(), SharedFileProvider.DIR);
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, APK_NAME);
    }

    /** Returns null when the file is this app at the offered (newer) version, else a message. */
    private String verify(File file, String version) {
        PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), 0);
        if (info == null) return "İndirilen dosya geçerli bir uygulama paketi değil.";
        if (!activity.getPackageName().equals(info.packageName)) return "İndirilen dosya bu uygulamaya ait değil.";
        if (compareVersions(info.versionName, currentVersion()) <= 0) return "İndirilen sürüm yüklü sürümden yeni değil.";
        if (compareVersions(info.versionName, version) != 0) return "İndirilen sürüm beklenenle eşleşmiyor.";
        return null;
    }

    private static String findApk(JSONArray assets) {
        if (assets == null) return null;
        String fallback = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.optJSONObject(i);
            if (asset == null) continue;
            String name = asset.optString("name", "");
            String url = asset.optString("browser_download_url", "");
            if (!url.startsWith(DOWNLOAD_PREFIX) || !name.toLowerCase(Locale.ROOT).endsWith(".apk")) continue;
            if ("RehberlikMuhasebe.apk".equals(name)) return url;
            if (fallback == null) fallback = url;
        }
        return fallback;
    }

    private static String cleanNotes(String body) {
        String text = body.replace("\r", "").replaceAll("(?m)^#+\\s*", "").replace("**", "").replaceAll("(?m)^[-*]\\s+", "• ").trim();
        return text.length() > 700 ? text.substring(0, 700).trim() + "…" : text;
    }

    static int compareVersions(String a, String b) {
        String[] x = (a == null ? "0" : a).split("[^0-9]+"), y = (b == null ? "0" : b).split("[^0-9]+");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0;
            int q = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
            if (p != q) return p < q ? -1 : 1;
        }
        return 0;
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("User-Agent", "RehberlikMuhasebeAndroid");
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        if (!"https".equals(connection.getURL().getProtocol())) throw new IllegalStateException("https only");
        return connection;
    }

    private static String readText(String url) throws Exception {
        HttpURLConnection connection = open(url);
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException("HTTP " + connection.getResponseCode());
            try (InputStream in = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            connection.disconnect();
        }
    }

    private interface Progress {
        void update(long done, long total);
    }

    private void fetchFile(String url, File target, Progress progress) throws Exception {
        HttpURLConnection connection = open(url);
        connection.setRequestProperty("Accept", "application/octet-stream");
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException("HTTP " + connection.getResponseCode());
            if (!"https".equals(connection.getURL().getProtocol())) throw new IllegalStateException("https only");
            long total = connection.getContentLengthLong();
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(target)) {
                byte[] buffer = new byte[16384];
                long done = 0, lastReport = 0;
                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (cancelled) throw new IllegalStateException("cancelled");
                    out.write(buffer, 0, n);
                    done += n;
                    if (done - lastReport > 32768 || done == total) {
                        lastReport = done;
                        progress.update(done, total);
                    }
                }
            }
        } finally {
            connection.disconnect();
        }
    }
}
