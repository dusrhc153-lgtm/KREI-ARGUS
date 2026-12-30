package io.github.dusrhc153.argus;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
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
    if (id == 0 && d != null) lock(d);
    box.addView(text(id == 0 ? "홈 화면 위젯" : "품목 선택", 24, R.color.ink, true));
    if (d == null) { TextView t = text("불러오는 중… 인터넷 연결 확인", 15, R.color.mute, false); t.setPadding(0, dp(12), 0, 0); box.addView(t); return; }
    if (id == 0) row(R.drawable.icon, "6개 품목 전체", "", "", true);
    JSONArray a = d.optJSONArray("items");
    for (int i = 0; i < a.length(); i++) {
      JSONObject x = a.optJSONObject(i); boolean main = x.optString("v").isEmpty();
      row(Draw.icon(x.optString("id")), main ? x.optString("name") : x.optString("short"), Draw.won(x) + "원/" + x.optString("u"), Data.key(x), main);
    }
  }

  /** 잠금화면 시세 켜기와 품목 고르기 */
  void lock(final JSONObject d) {
    final String keys = Lock.keys(this); final boolean on = !keys.isEmpty();
    box.addView(text("잠금화면", 24, R.color.ink, true));
    LinearLayout r = new LinearLayout(this); r.setGravity(Gravity.CENTER_VERTICAL); r.setPadding(dp(14), dp(10), dp(14), dp(10)); r.setMinimumHeight(dp(60)); r.setBackgroundResource(R.drawable.bg);
    LinearLayout t = new LinearLayout(this); t.setOrientation(LinearLayout.VERTICAL);
    t.addView(text("잠금화면에 시세 보기", 18, R.color.ink, true));
    StringBuilder n = new StringBuilder(); for (JSONObject x : Lock.items(d, on ? keys : Data.prefs(this).getString("lockLast", Lock.ALL))) n.append(n.length() == 0 ? "" : ", ").append(x.optString("v").isEmpty() ? x.optString("name") : x.optString("short"));
    t.addView(text(n.toString(), 14, R.color.mute, false));
    r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
    Switch w = new Switch(this); w.setChecked(on); w.setClickable(false); r.addView(w);
    r.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (on) { Lock.set(PickActivity.this, ""); show(d); } else ask(d); } });
    LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, -2); l.topMargin = dp(12); box.addView(r, l);
    TextView c = text("품목 바꾸기", 16, R.color.link, true); c.setGravity(Gravity.CENTER); c.setMinHeight(dp(48));
    c.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { choose(d); } });
    l = new LinearLayout.LayoutParams(-1, -2); l.bottomMargin = dp(16); box.addView(c, l);
  }

  JSONObject waiting;

  /** 안드로이드 13부터는 알림 허락을 받아야 잠금화면에 나옴 */
  void ask(JSONObject d) {
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) { waiting = d; requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1); return; }
    if (Build.VERSION.SDK_INT >= 24 && !Lock.nm(this).areNotificationsEnabled()) { denied(); return; }
    Lock.set(this, Data.prefs(this).getString("lockLast", Lock.ALL)); show(d);
  }

  void denied() { Toast.makeText(this, "휴대폰 설정 → 알림에서 KREI ARGUS 위젯을 켜 주세요", Toast.LENGTH_LONG).show(); }

  @Override public void onRequestPermissionsResult(int q, String[] p, int[] g) {
    if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED && waiting != null) ask(waiting); else denied();
  }

  void choose(final JSONObject d) {
    final JSONArray a = d.optJSONArray("items"); final String[] names = new String[a.length()]; final boolean[] sel = new boolean[a.length()];
    String now = "," + (Lock.keys(this).isEmpty() ? Data.prefs(this).getString("lockLast", Lock.ALL) : Lock.keys(this)) + ",";
    for (int i = 0; i < a.length(); i++) { JSONObject x = a.optJSONObject(i); names[i] = x.optString("v").isEmpty() ? x.optString("name") : "    " + x.optString("short"); sel[i] = now.contains("," + Data.key(x) + ","); }
    new AlertDialog.Builder(this).setTitle("6개까지 · 위 3개는 접힌 채로도 보임")
      .setMultiChoiceItems(names, sel, new DialogInterface.OnMultiChoiceClickListener() { @Override public void onClick(DialogInterface g, int i, boolean on) { sel[i] = on; } })
      .setNegativeButton("취소", null)
      .setPositiveButton("확인", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface g, int q) {
        StringBuilder k = new StringBuilder(); int n = 0;
        for (int i = 0; i < sel.length && n < 6; i++) if (sel[i]) { k.append(n++ == 0 ? "" : ",").append(Data.key(a.optJSONObject(i))); }
        if (n == 0) return;
        Data.prefs(PickActivity.this).edit().putString("lockLast", k.toString()).commit();
        if (Lock.keys(PickActivity.this).isEmpty()) ask(d); else { Lock.set(PickActivity.this, k.toString()); show(d); }
      } }).show();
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
