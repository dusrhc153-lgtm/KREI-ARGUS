package io.github.dusrhc153.argus;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.Context;
import org.json.JSONObject;

/** 6개 품목 목록 */
public class AllWidget extends AppWidgetProvider {
  @Override public void onUpdate(final Context c, final AppWidgetManager m, final int[] ids) {
    draw(c, m, ids, Data.saved(c));
    final BroadcastReceiver.PendingResult r = goAsync();
    new Thread() { @Override public void run() { try { draw(c, m, ids, Data.load(c)); } finally { if (r != null) r.finish(); } } }.start();
  }

  static void draw(Context c, AppWidgetManager m, int[] ids, JSONObject d) { if (d != null) for (int id : ids) m.updateAppWidget(id, Draw.all(c, d)); }
}
