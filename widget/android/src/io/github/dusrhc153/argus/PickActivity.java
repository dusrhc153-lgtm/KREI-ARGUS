package io.github.dusrhc153.argus;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

/** 품목 고르기. 앱으로 열면 누른 품목의 위젯을 홈 화면에 추가하고, 위젯을 놓을 때 열리면 그 위젯의 품목을 정합니다. */
public class PickActivity extends Activity {
  int id; LinearLayout box; float s;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); s = getResources().getDisplayMetrics().density;
    id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
    setResult(RESULT_CANCELED, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
    ScrollView v = new ScrollView(this); v.setFitsSystemWindows(true); v.setClipToPadding(false);
    box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); int p = dp(16); box.setPadding(p, p, p, dp(32));
    v.addView(box); setContentView(v); show(Data.saved(this));
    new Thread() { @Override public void run() { final JSONObject d = Data.load(PickActivity.this);
      runOnUiThread(new Runnable() { @Override public void run() { if (!isFinishing()) show(d); } }); } }.start();
  }

  int dp(int n) { return Math.round(n * s); }

  TextView text(String t, int size, int color, boolean bold) {
    TextView v = new TextView(this); v.setText(t); v.setTextSize(size); v.setTextColor(getColor(color)); if (bold) v.setTypeface(null, 1); return v;
  }

  void show(JSONObject d) {
    box.removeAllViews();
    box.addView(text(id == 0 ? "위젯 추가" : "품목 선택", 24, R.color.ink, true));
    if (d == null) { TextView t = text("불러오는 중… 인터넷 연결 확인", 15, R.color.mute, false); t.setPadding(0, dp(12), 0, 0); box.addView(t); return; }
    if (id == 0) row(R.drawable.icon, "6개 품목 전체", "", "", true);
    JSONArray a = d.optJSONArray("items");
    for (int i = 0; i < a.length(); i++) {
      JSONObject x = a.optJSONObject(i); boolean main = x.optString("v").isEmpty();
      row(Draw.icon(x.optString("id")), main ? x.optString("name") : x.optString("short"), Draw.won(x) + "원/" + x.optString("u"), Data.key(x), main);
    }
  }

  void row(int icon, String name, String sub, final String key, boolean main) {
    LinearLayout r = new LinearLayout(this); r.setGravity(Gravity.CENTER_VERTICAL); r.setPadding(dp(14), dp(10), dp(14), dp(10)); r.setMinimumHeight(dp(56));
    r.setBackgroundResource(R.drawable.bg);
    ImageView g = new ImageView(this); g.setImageResource(icon); r.addView(g, new LinearLayout.LayoutParams(dp(main ? 36 : 26), dp(main ? 36 : 26)));
    LinearLayout.LayoutParams w = new LinearLayout.LayoutParams(0, -2, 1); w.leftMargin = dp(12);
    r.addView(text(name, main ? 18 : 16, R.color.ink, main), w);
    r.addView(text(sub, 14, R.color.mute, false));
    LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2); l.topMargin = dp(main ? 14 : 4); if (!main) l.leftMargin = dp(20);
    r.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { pick(key); } });
    box.addView(r, l);
  }

  void pick(String key) {
    AppWidgetManager m = AppWidgetManager.getInstance(this);
    if (id != 0) {
      Data.prefs(this).edit().putString("k" + id, key).commit();
      OneWidget.draw(this, m, new int[] {id}, Data.saved(this));
      setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)); finish(); return;
    }
    boolean ok = false;
    if (Build.VERSION.SDK_INT >= 26) try { // 휴대폰이 묻는 '홈 화면에 추가' 창 (Android 8부터)
      if (key.isEmpty()) Data.prefs(this).edit().remove("next").commit(); else Data.prefs(this).edit().putString("next", key).commit();
      ok = (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class)
        .invoke(m, new ComponentName(this, key.isEmpty() ? AllWidget.class : OneWidget.class), null, null);
    } catch (Exception e) { /* 아래 안내 */ }
    if (!ok) { Data.prefs(this).edit().remove("next").commit(); Toast.makeText(this, "홈 화면 길게 누르기 → 위젯 → KREI ARGUS 위젯", Toast.LENGTH_LONG).show(); }
  }
}
