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

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/**
 * Every day at 21:00 checks the tour plan the web app last handed over and, when
 * there is a tour tomorrow, posts a reminder notification. The plan is refreshed
 * each time the app shows the calendar or the accounting page.
 */
public final class TourReminder extends BroadcastReceiver {
    static final String ACTION_FIRE = "com.ekremkonca.rehberlikmuhasebe.TOUR_REMINDER";
    private static final String PREFS = "tour_reminders";
    private static final String PREF_PLAN = "plan";
    private static final String CHANNEL_ID = "tour_reminders";
    private static final int NOTIFICATION_ID = 2100;
    private static final int HOUR = 21;

    /** Stores the upcoming plan (JSON array of {date,title,time,company}) and arms the alarm. */
    static void savePlan(Context context, String json) {
        try {
            new JSONArray(json == null ? "[]" : json); // validate
        } catch (Exception invalid) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_PLAN, json).apply();
        schedule(context);
    }

    /** Arms (or re-arms) the next 21:00 alarm. */
    static void schedule(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, HOUR);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis() + 1000) next.add(Calendar.DAY_OF_YEAR, 1);
        PendingIntent pending = alarmIntent(context);
        alarms.cancel(pending);
        if (Build.VERSION.SDK_INT >= 23) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pending);
        } else {
            alarms.set(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pending);
        }
    }

    private static PendingIntent alarmIntent(Context context) {
        Intent intent = new Intent(context, TourReminder.class).setAction(ACTION_FIRE);
        return PendingIntent.getBroadcast(context, 21, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : String.valueOf(intent.getAction());
        if (ACTION_FIRE.equals(action)) notifyTomorrow(context);
        schedule(context);
    }

    private static void notifyTomorrow(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Calendar tomorrow = Calendar.getInstance();
        tomorrow.add(Calendar.DAY_OF_YEAR, 1);
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(tomorrow.getTime());
        List<String> lines = new ArrayList<>();
        try {
            JSONArray plan = new JSONArray(prefs.getString(PREF_PLAN, "[]"));
            for (int i = 0; i < plan.length(); i++) {
                JSONObject item = plan.optJSONObject(i);
                if (item == null || !day.equals(item.optString("date"))) continue;
                String title = item.optString("title", "Tur").trim();
                String company = item.optString("company", "").trim();
                String time = item.optString("time", "").trim();
                StringBuilder line = new StringBuilder();
                if (!time.isEmpty()) line.append(time).append(" · ");
                line.append(title.isEmpty() ? "Tur" : title);
                if (!company.isEmpty() && !company.equalsIgnoreCase(title)) line.append(" · ").append(company);
                lines.add(line.toString());
            }
        } catch (Exception ignored) {
            return;
        }
        if (lines.isEmpty()) return;

        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Tur hatırlatıcı", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Ertesi gün tur varsa her akşam 21:00'de hatırlatır.");
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/takvim/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(context, 22, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String title = lines.size() == 1 ? "Yarın turun var" : "Yarın " + lines.size() + " turun var";
        String body = String.join("\n", lines);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL_ID)
            : new Notification.Builder(context);
        builder.setSmallIcon(android.R.drawable.ic_menu_my_calendar)
            .setContentTitle(title)
            .setContentText(lines.get(0) + (lines.size() > 1 ? " +" + (lines.size() - 1) : ""))
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(content)
            .setAutoCancel(true);
        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException noPermission) {
            // Notifications are turned off for the app.
        }
    }

    /** Re-arms the alarm after a reboot or an app update. */
    public static final class Boot extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent == null ? "" : String.valueOf(intent.getAction());
            if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
                schedule(context);
                CollectReminder.schedule(context);
                SmartNotice.scheduleAll(context);
                SummaryWidget.updateAll(context);
                CalendarWidget.updateAll(context);
            }
        }
    }
}
