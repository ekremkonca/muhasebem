package com.ekremkonca.rehberlikmuhasebe;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/** Month calendar widget: days with tours are filled, today is ringed, upcoming tour below. */
public final class CalendarWidget extends AppWidgetProvider {
    private static final String PREFS = "calendar_widget";
    private static final String PREF_DATA = "data";
    private static final String ACTION_MIDNIGHT = "com.ekremkonca.rehberlikmuhasebe.CALENDAR_MIDNIGHT";
    private static final String[] MONTHS = {"Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
        "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"};
    private static final int[] CELLS = {
        R.id.c0, R.id.c1, R.id.c2, R.id.c3, R.id.c4, R.id.c5, R.id.c6,
        R.id.c7, R.id.c8, R.id.c9, R.id.c10, R.id.c11, R.id.c12, R.id.c13,
        R.id.c14, R.id.c15, R.id.c16, R.id.c17, R.id.c18, R.id.c19, R.id.c20,
        R.id.c21, R.id.c22, R.id.c23, R.id.c24, R.id.c25, R.id.c26, R.id.c27,
        R.id.c28, R.id.c29, R.id.c30, R.id.c31, R.id.c32, R.id.c33, R.id.c34,
        R.id.c35, R.id.c36, R.id.c37, R.id.c38, R.id.c39, R.id.c40, R.id.c41};

    static void saveData(Context context, String json) {
        try {
            new JSONObject(json == null ? "" : json);
        } catch (Exception invalid) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_DATA, json).apply();
        updateAll(context);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CalendarWidget.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews views = build(context);
        for (int id : ids) manager.updateAppWidget(id, views);
        scheduleMidnight(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = build(context);
        for (int id : ids) manager.updateAppWidget(id, views);
        scheduleMidnight(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_MIDNIGHT.equals(intent.getAction())) updateAll(context);
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(midnightIntent(context));
    }

    private static PendingIntent midnightIntent(Context context) {
        Intent intent = new Intent(context, CalendarWidget.class).setAction(ACTION_MIDNIGHT);
        return PendingIntent.getBroadcast(context, 51, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Moves "today" after midnight; not a wake-up alarm. */
    private static void scheduleMidnight(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_MONTH, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 1);
        next.set(Calendar.SECOND, 0);
        alarms.set(AlarmManager.RTC, next.getTimeInMillis(), midnightIntent(context));
    }

    private static String iso(Calendar c) {
        return String.format(Locale.US, "%04d-%02d-%02d",
            c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    private static RemoteViews build(Context context) {
        JSONObject data;
        try {
            data = new JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PREF_DATA, "{}"));
        } catch (Exception broken) {
            data = new JSONObject();
        }
        JSONObject days = data.optJSONObject("days");
        if (days == null) days = new JSONObject();
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_calendar);

        Calendar today = Calendar.getInstance();
        String todayIso = iso(today);
        views.setTextViewText(R.id.cal_title, MONTHS[today.get(Calendar.MONTH)] + " " + today.get(Calendar.YEAR));

        int ink = context.getColor(R.color.widget_ink);
        int muted = context.getColor(R.color.widget_muted);
        int accent = context.getColor(R.color.widget_accent);
        int onAccent = context.getColor(R.color.widget_on_accent);

        int todayCount = days.optInt(todayIso, 0);
        if (data.length() == 0) {
            views.setTextViewText(R.id.cal_today, "Uygulamayı aç");
            views.setTextColor(R.id.cal_today, muted);
        } else if (todayCount > 0) {
            views.setTextViewText(R.id.cal_today, "Bugün " + todayCount + " tur");
            views.setTextColor(R.id.cal_today, context.getColor(R.color.widget_up));
        } else {
            views.setTextViewText(R.id.cal_today, "Bugün boş");
            views.setTextColor(R.id.cal_today, muted);
        }

        Calendar cursor = (Calendar) today.clone();
        cursor.set(Calendar.DAY_OF_MONTH, 1);
        int lead = (cursor.get(Calendar.DAY_OF_WEEK) + 5) % 7; // Monday first
        int daysInMonth = cursor.getActualMaximum(Calendar.DAY_OF_MONTH);
        int weeks = (lead + daysInMonth + 6) / 7;
        for (int i = 0; i < CELLS.length; i++) {
            int id = CELLS[i];
            int dayNum = i - lead + 1;
            if (dayNum < 1 || dayNum > daysInMonth) {
                views.setTextViewText(id, "");
                views.setInt(id, "setBackgroundResource", 0);
                views.setViewVisibility(id, i / 7 < weeks ? View.VISIBLE : View.GONE);
                continue;
            }
            views.setViewVisibility(id, View.VISIBLE);
            cursor.set(Calendar.DAY_OF_MONTH, dayNum);
            String key = iso(cursor);
            boolean busy = days.optInt(key, 0) > 0;
            boolean isToday = key.equals(todayIso);
            boolean past = key.compareTo(todayIso) < 0;
            views.setTextViewText(id, String.valueOf(dayNum));
            int bg = 0, color = past ? muted : ink;
            if (busy && isToday) { bg = R.drawable.cal_busy_today; color = onAccent; }
            else if (busy) { bg = past ? R.drawable.cal_busy_past : R.drawable.cal_busy; color = onAccent; }
            else if (isToday) { bg = R.drawable.cal_today; color = accent; }
            views.setInt(id, "setBackgroundResource", bg);
            views.setTextColor(id, color);
        }

        JSONArray upcoming = data.optJSONArray("upcoming");
        String next = upcoming != null && upcoming.length() > 0 ? upcoming.optString(0, "") : "";
        views.setTextViewText(R.id.cal_next, next.isEmpty() ? "Yaklaşan tur yok" : next);

        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/takvim/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.cal_root, PendingIntent.getActivity(context, 52, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return views;
    }
}
