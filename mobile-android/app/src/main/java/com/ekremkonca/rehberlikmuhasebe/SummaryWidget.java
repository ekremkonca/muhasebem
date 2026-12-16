package com.ekremkonca.rehberlikmuhasebe;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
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

    /** Mini cash-flow sparkline (last 12 months): soft area, line and a dot on this month. */
    private static Bitmap chart(Context context, JSONArray flow) {
        if (flow == null || flow.length() < 2) return null;
        int n = flow.length();
        double[] v = new double[n];
        double min = 0, max = 0;
        for (int i = 0; i < n; i++) {
            v[i] = flow.optDouble(i, 0);
            min = Math.min(min, v[i]);
            max = Math.max(max, v[i]);
        }
        if (max - min < 1) max = min + 1;
        final int w = 720, h = 150, pad = 10;
        Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        int accent = context.getColor(R.color.widget_accent);
        float[] xs = new float[n], ys = new float[n];
        for (int i = 0; i < n; i++) {
            xs[i] = pad + (w - 2f * pad) * i / (n - 1);
            ys[i] = (float) (pad + (h - 2f * pad) * (1 - (v[i] - min) / (max - min)));
        }
        Path line = new Path();
        line.moveTo(xs[0], ys[0]);
        for (int i = 1; i < n; i++) {
            float cx = (xs[i - 1] + xs[i]) / 2f;
            line.cubicTo(cx, ys[i - 1], cx, ys[i], xs[i], ys[i]);
        }
        Path area = new Path(line);
        area.lineTo(xs[n - 1], h);
        area.lineTo(xs[0], h);
        area.close();
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setShader(new LinearGradient(0, 0, 0, h, (accent & 0x00FFFFFF) | 0x55000000, accent & 0x00FFFFFF, Shader.TileMode.CLAMP));
        canvas.drawPath(area, fill);
        if (min < 0) {
            float zero = (float) (pad + (h - 2f * pad) * (1 - (0 - min) / (max - min)));
            Paint base = new Paint(Paint.ANTI_ALIAS_FLAG);
            base.setColor(context.getColor(R.color.widget_muted));
            base.setAlpha(110);
            base.setStrokeWidth(2f);
            base.setPathEffect(new DashPathEffect(new float[] {8f, 8f}, 0));
            canvas.drawLine(pad, zero, w - pad, zero, base);
        }
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(5f);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        stroke.setColor(accent);
        canvas.drawPath(line, stroke);
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        dot.setColor(context.getColor(R.color.widget_bg));
        canvas.drawCircle(xs[n - 1], ys[n - 1], 9f, dot);
        dot.setColor(accent);
        canvas.drawCircle(xs[n - 1], ys[n - 1], 6f, dot);
        return bitmap;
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
        String month = data.optString("month", "");
        views.setTextViewText(R.id.w_month, month);
        views.setViewVisibility(R.id.w_month, month.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.w_income, empty ? "—" : data.optString("income", data.optString("net", "—")));
        views.setTextViewText(R.id.w_pending, empty ? "—" : data.optString("pending", "—"));
        Bitmap chart = chart(context, data.optJSONArray("flow"));
        if (chart != null) {
            views.setImageViewBitmap(R.id.w_chart, chart);
            views.setViewVisibility(R.id.w_chart, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.w_chart, View.INVISIBLE);
        }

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
