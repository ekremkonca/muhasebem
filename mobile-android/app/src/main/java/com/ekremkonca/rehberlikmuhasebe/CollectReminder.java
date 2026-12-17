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
import android.os.Build;

import org.json.JSONObject;

import java.util.Calendar;

/**
 * Every Monday at 10:00 reminds about tour income that has waited more than
 * 30 days for payment. The web app hands over a ready summary
 * ({title, body, count}); with count 0 nothing is shown.
 */
public final class CollectReminder extends BroadcastReceiver {
    static final String ACTION_FIRE = "com.ekremkonca.rehberlikmuhasebe.COLLECT_REMINDER";
    private static final String PREFS = "collect_reminders";
    private static final String PREF_SUMMARY = "summary";
    private static final String CHANNEL_ID = "collect_reminders";
    private static final int NOTIFICATION_ID = 2200;

    static void saveSummary(Context context, String json) {
        try {
            new JSONObject(json == null ? "{}" : json); // validate
        } catch (Exception invalid) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_SUMMARY, json).apply();
        schedule(context);
    }

    /** Arms the next Monday 10:00 alarm. */
    static void schedule(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, 10);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        int days = (Calendar.MONDAY - next.get(Calendar.DAY_OF_WEEK) + 7) % 7;
        next.add(Calendar.DAY_OF_YEAR, days);
        if (next.getTimeInMillis() <= System.currentTimeMillis() + 1000) next.add(Calendar.DAY_OF_YEAR, 7);
        PendingIntent pending = alarmIntent(context);
        alarms.cancel(pending);
        if (Build.VERSION.SDK_INT >= 23) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pending);
        } else {
            alarms.set(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pending);
        }
    }

    private static PendingIntent alarmIntent(Context context) {
        Intent intent = new Intent(context, CollectReminder.class).setAction(ACTION_FIRE);
        return PendingIntent.getBroadcast(context, 31, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : String.valueOf(intent.getAction());
        if (ACTION_FIRE.equals(action)) notifyNow(context);
        schedule(context);
    }

    private static void notifyNow(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject summary;
        try {
            summary = new JSONObject(prefs.getString(PREF_SUMMARY, "{}"));
        } catch (Exception ignored) {
            return;
        }
        if (summary.optInt("count", 0) <= 0) return;
        String title = summary.optString("title", "Tahsilat hatırlatması");
        String body = summary.optString("body", "");

        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Tahsilat hatırlatıcı", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Ödemesi 30 günü geçen kayıtları her pazartesi hatırlatır.");
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/muhasebe/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(context, 32, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String first = body.contains("\n") ? body.substring(0, body.indexOf('\n')) : body;
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(first)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(content)
            .setAutoCancel(true);
        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException noPermission) {
            // Notifications are turned off for the app.
        }
    }
}
