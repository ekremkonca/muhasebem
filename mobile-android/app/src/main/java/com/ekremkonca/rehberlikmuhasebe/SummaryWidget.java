package com.ekremkonca.rehberlikmuhasebe;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * Home screen widget: today's earnings counting up every second, this month's net,
 * how many collections are still open and the next tour.
 *
 * Widgets cannot redraw themselves every second, so the counter is a flipper whose
 * pages are the value one second apart (see {@link EarningsFlipService}); the launcher
 * flips them each second without the app running. Every refresh starts the pages from
 * "now" again: on app use, and through a 15-minute alarm that fires when the phone is awake.
 */
public final class SummaryWidget extends AppWidgetProvider {
    static final String PREFS = "summary_widget";
    static final String PREF_DATA = "data";
    static final String PREF_PLAN = "earn_plan";
    static final String PREF_BASE = "earn_base";
    private static final String ACTION_REFRESH = "com.ekremkonca.rehberlikmuhasebe.WIDGET_REFRESH";

    static void saveData(Context context, String json) {
        if (!valid(json)) return;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_DATA, json).apply();
        updateAll(context);
    }

    static void saveEarningsPlan(Context context, String json) {
        if (!valid(json)) return;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_PLAN, json).apply();
        updateAll(context);
    }

    private static boolean valid(String json) {
        try {
            new JSONObject(json == null ? "" : json);
            return true;
        } catch (Exception invalid) {
            return false;
        }
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SummaryWidget.class));
        if (ids == null || ids.length == 0) return;
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        // The counter pages start at this moment.
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putLong(PREF_BASE, System.currentTimeMillis()).commit();
        for (int id : ids) manager.updateAppWidget(id, build(context, id));
        manager.notifyAppWidgetViewDataChanged(ids, R.id.w_flip);
        for (int id : ids) {
            RemoteViews restart = new RemoteViews(context.getPackageName(), R.layout.widget_summary);
            restart.setDisplayedChild(R.id.w_flip, 0);
            manager.partiallyUpdateAppWidget(id, restart);
        }
        scheduleRefresh(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) updateAll(context);
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(refreshIntent(context));
    }

    private static PendingIntent refreshIntent(Context context) {
        Intent intent = new Intent(context, SummaryWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(context, 42, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Not a wake-up alarm: it is delivered when the phone is in use anyway. */
    private static void scheduleRefresh(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        alarms.setInexactRepeating(AlarmManager.ELAPSED_REALTIME,
            SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_FIFTEEN_MINUTES,
            AlarmManager.INTERVAL_FIFTEEN_MINUTES, refreshIntent(context));
    }

    private static RemoteViews build(Context context, int widgetId) {
        JSONObject data;
        try {
            data = new JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PREF_DATA, "{}"));
        } catch (Exception ignored) {
            data = new JSONObject();
        }
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_summary);
        boolean empty = data.length() == 0;
        views.setTextViewText(R.id.w_month, data.optString("month", ""));
        views.setTextViewText(R.id.w_net, empty ? "—" : data.optString("net", "—"));
        views.setTextViewText(R.id.w_pending, empty ? "—" : data.optString("pending", "—"));
        String next = data.optString("next", "");
        views.setTextViewText(R.id.w_next, next);
        views.setViewVisibility(R.id.w_next, next.isEmpty() ? View.GONE : View.VISIBLE);

        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/muhasebe/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, 41, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);

        Intent openAssets = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/varliklar/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent assets = PendingIntent.getActivity(context, 43, openAssets,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);

        Intent service = new Intent(context, EarningsFlipService.class)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        service.setData(Uri.parse(service.toUri(Intent.URI_INTENT_SCHEME)));
        views.setRemoteAdapter(R.id.w_flip, service);
        views.setPendingIntentTemplate(R.id.w_flip, assets);
        return views;
    }
}
