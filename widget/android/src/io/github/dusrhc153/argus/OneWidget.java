package io.github.dusrhc153.argus;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import org.json.JSONObject;

/** 위젯 하나에 품목 하나 */
public class OneWidget extends AppWidgetProvider {
  @Override public void onUpdate(final Context c, final AppWidgetManager m, final int[] ids) {
    // 앱에서 '추가'로 놓은 위젯이면 그때 고른 품목을 이 위젯의 품목으로 정함
    SharedPreferences p = Data.prefs(c); String next = p.getString("next", null);
    if (next != null) for (int id : ids) if (!p.contains("k" + id)) { p.edit().putString("k" + id, next).remove("next").commit(); break; }
    draw(c, m, ids, Data.saved(c));
    final BroadcastReceiver.PendingResult r = goAsync();
    new Thread() { @Override public void run() { try { JSONObject d = Data.load(c); draw(c, m, ids, d); Lock.show(c, d); } finally { if (r != null) r.finish(); } } }.start();
  }

  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, new int[] {id}, Data.saved(c)); }

  @Override public void onDeleted(Context c, int[] ids) {
    SharedPreferences.Editor e = Data.prefs(c).edit(); for (int id : ids) e.remove("k" + id); e.apply();
  }

  static void draw(Context c, AppWidgetManager m, int[] ids, JSONObject d) {
    if (d == null) return;
    for (int id : ids) {
      JSONObject x = Data.find(d, Data.prefs(c).getString("k" + id, "apple|")); if (x == null) continue;
      Bundle o = m.getAppWidgetOptions(id); // 세로 화면 크기: 폭은 최소, 높이는 최대
      int w = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
      m.updateAppWidget(id, Draw.one(c, d, x, w > 0 ? w : 150, h > 0 ? h : 150, id));
    }
  }
}
