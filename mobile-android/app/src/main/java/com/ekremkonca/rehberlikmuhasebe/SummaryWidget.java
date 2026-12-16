package com.ekremkonca.rehberlikmuhasebe;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * Home screen widget: this month's net income, pending collections and the next tour.
 * The web app formats the texts (and masks them when balances are hidden) and hands
 * them over through the bridge; the widget only shows what it was given.
 */
public final class SummaryWidget extends AppWidgetProvider {
    private static final String PREFS = "summary_widget";
    private static final String PREF_DATA = "data";

    static void saveData(Context context, String json) {
        try {
            new JSONObject(json == null ? "{}" : json); // validate
        } catch (Exception invalid) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PREF_DATA, json).apply();
        updateAll(context);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SummaryWidget.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) manager.updateAppWidget(id, build(context));
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, build(context));
    }

    private static RemoteViews build(Context context) {
        JSONObject data;
        try {
            data = new JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PREF_DATA, "{}"));
        } catch (Exception ignored) {
            data = new JSONObject();
        }
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_summary);
        boolean empty = data.length() == 0;
        views.setTextViewText(R.id.w_month, data.optString("month", ""));
        views.setTextViewText(R.id.w_value, empty ? "—" : data.optString("net", "—"));
        views.setTextViewText(R.id.w_value_label, data.optString("netLabel", "Bu ay net"));
        views.setTextViewText(R.id.w_pending, empty ? "Uygulamayı bir kez aç" : data.optString("pending", ""));
        String next = data.optString("next", "");
        views.setTextViewText(R.id.w_next, next);
        views.setViewVisibility(R.id.w_next, next.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.w_updated, data.optString("updated", ""));

        Intent open = new Intent(context, MainActivity.class)
            .putExtra(MainActivity.EXTRA_OPEN_PATH, "/muhasebe/")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, 41, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        return views;
    }
}
