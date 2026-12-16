package com.ekremkonca.rehberlikmuhasebe;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

import java.util.Map;

/**
 * One-off notifications planned by the web app (weekly summary, deposit maturity).
 * Each has an id; saving the same id again replaces it, an empty value cancels it.
 * Stored as {at, title, body, path} and re-armed after a reboot or an app update.
 */
public final class SmartNotice extends BroadcastReceiver {
    static final String ACTION_FIRE = "com.ekremkonca.rehberlikmuhasebe.SMART_NOTICE";
    private static final String PREFS = "smart_notices";
    private static final String CHANNEL_ID = "smart_notices";

    static void save(Context context, String id, String json) {
        if (id == null || !id.matches("[a-z0-9-]{1,40}")) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject notice = null;
        try {
            if (json != null && !json.isEmpty()) notice = new JSONObject(json);
        } catch (Exception invalid) {
            return;
        }
        cancel(context, id);
        if (notice == null || notice.optLong("at", 0) <= System.currentTimeMillis()) {
            prefs.edit().remove(id).apply();
            return;
        }
        prefs.edit().putString(id, notice.toString()).apply();
        arm(context, id, notice.optLong("at", 0));
    }

    /** Re-arms every stored notice (after boot / app update / app start). */
    static void scheduleAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        for (Map.Entry<String, ?> entry : prefs.getAll().entrySet()) {
            try {
                long at = new JSONObject(String.valueOf(entry.getValue())).optLong("at", 0);
                if (at > System.currentTimeMillis()) arm(context, entry.getKey(), at);
                else editor.remove(entry.getKey());
            } catch (Exception broken) {
                editor.remove(entry.getKey());
            }
        }
        editor.apply();
    }

    private static PendingIntent alarmIntent(Context context, String id) {
        Intent intent = new Intent(context, SmartNotice.class)
            .setAction(ACTION_FIRE)
            .setData(Uri.parse("rmnotice://" + id));
        return PendingIntent.getBroadcast(context, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void arm(Context context, String id, long at) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent pending = alarmIntent(context, id);
        if (Build.VERSION.SDK_INT >= 23) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        } else {
            alarms.set(AlarmManager.RTC_WAKEUP, at, pending);
        }
    }

    private static void cancel(Context context, String id) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(alarmIntent(context, id));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_FIRE.equals(intent.getAction()) || intent.getData() == null) return;
        String id = intent.getData().getHost();
        if (id == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(id, null);
        prefs.edit().remove(id).apply();
        if (raw == null) return;
        try {
            show(context, id, new JSONObject(raw));
        } catch (Exception ignored) {
            // Broken entry: nothing to show.
        }
    }

    private static void show(Context context, String id, JSONObject notice) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Özet ve uyarılar", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Haftalık kazanç özeti ve mevduat vadesi uyarıları.");
            manager.createNotificationChannel(channel);
        }
        String path = notice.optString("path", "/muhasebe/");
        if (!path.matches("^/[a-z/]{0,40}$")) path = "/muhasebe/";
        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, path)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int code = 2300 + (id.hashCode() & 0xff);
        PendingIntent content = PendingIntent.getActivity(context, code, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = notice.optString("body", "");
        String first = body.contains("\n") ? body.substring(0, body.indexOf('\n')) : body;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(notice.optString("title", "Rehberlik Muhasebe"))
            .setContentText(first)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(content)
            .setAutoCancel(true);
        try {
            manager.notify(code, builder.build());
        } catch (SecurityException noPermission) {
            // Notifications are turned off for the app.
        }
    }
}
