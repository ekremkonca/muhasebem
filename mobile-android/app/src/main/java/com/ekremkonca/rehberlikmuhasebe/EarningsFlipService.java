package com.ekremkonca.rehberlikmuhasebe;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Pages for the widget's counter: page i shows today's earnings at (refresh time + i seconds). */
public final class EarningsFlipService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Factory(getApplicationContext());
    }

    private static final class Factory implements RemoteViewsFactory {
        private static final int PAGES = 3600; // one hour; a refresh comes much sooner
        private static final Locale TR = new Locale("tr", "TR");
        private final Context context;
        private long base;
        private boolean hidden;
        private JSONArray days = new JSONArray();

        Factory(Context context) {
            this.context = context;
        }

        @Override public void onCreate() { load(); }
        @Override public void onDataSetChanged() { load(); }
        @Override public void onDestroy() { }

        private void load() {
            SharedPreferences prefs = context.getSharedPreferences(SummaryWidget.PREFS, Context.MODE_PRIVATE);
            base = prefs.getLong(SummaryWidget.PREF_BASE, System.currentTimeMillis());
            try {
                JSONObject plan = new JSONObject(prefs.getString(SummaryWidget.PREF_PLAN, "{}"));
                hidden = plan.optBoolean("hidden", false);
                days = plan.optJSONArray("days");
                if (days == null) days = new JSONArray();
            } catch (Exception broken) {
                days = new JSONArray();
            }
        }

        private boolean ready() {
            return days.length() > 0;
        }

        @Override
        public int getCount() {
            return ready() && !hidden ? PAGES : 1;
        }

        /** Earned so far today at the given moment, from the plan's day entry. */
        private double valueAt(long at) {
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(at));
            for (int i = 0; i < days.length(); i++) {
                JSONObject entry = days.optJSONObject(i);
                if (entry == null || !day.equals(entry.optString("date"))) continue;
                Calendar midnight = Calendar.getInstance();
                midnight.setTimeInMillis(at);
                midnight.set(Calendar.HOUR_OF_DAY, 0);
                midnight.set(Calendar.MINUTE, 0);
                midnight.set(Calendar.SECOND, 0);
                midnight.set(Calendar.MILLISECOND, 0);
                double seconds = (at - midnight.getTimeInMillis()) / 1000.0;
                return entry.optDouble("start", 0) + entry.optDouble("perSecond", 0) * seconds;
            }
            return -1;
        }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews page = new RemoteViews(context.getPackageName(), R.layout.widget_earn_page);
            String text;
            if (!ready()) {
                text = "Varlıklar'ı bir kez aç";
            } else if (hidden) {
                text = "••••";
            } else {
                double value = valueAt(base + position * 1000L);
                text = value < 0 ? "Varlıklar'ı aç" : "+₺" + String.format(TR, "%,.2f", value);
            }
            page.setTextViewText(R.id.w_earn, text);
            page.setOnClickFillInIntent(R.id.w_earn, new Intent());
            return page;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return true; }
    }
}
