package io.github.dusrhc153.argus;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** 위젯 그리기. 오름 빨강, 내림 파랑(사이트와 같음). 밝은·어두운 바탕 모두에서 읽히는 색 */
final class Draw {
  static final int UP = 0xFFF04452, DOWN = 0xFF3D8BF5, FLAT = 0xFF8A929C;

  static int tone(JSONObject x, String k) { double v = x.optDouble(k, 0); return v > 0 ? UP : v < 0 ? DOWN : FLAT; }

  static String rate(JSONObject x, String k) {
    if (x.isNull(k)) return "–";
    double v = x.optDouble(k), a = Math.abs(v);
    return (v > 0 ? "▲" : v < 0 ? "▼" : "") + String.format(Locale.KOREA, a < 10 ? "%.1f%%" : "%.0f%%", a);
  }

  static String won(JSONObject x) {
    long b = x.has("b") ? x.optLong("b") : Math.round(x.optDouble("p", 0) * x.optDouble("box", 1));
    return String.format(Locale.KOREA, "%,d", b);
  }

  static int icon(String id) {
    switch (id) {
      case "apple": return R.drawable.f_apple;
      case "pear": return R.drawable.f_pear;
      case "grape": return R.drawable.f_grape;
      case "peach": return R.drawable.f_peach;
      case "mandarin": return R.drawable.f_mandarin;
      case "sweetpers": return R.drawable.f_sweetpers;
      default: return R.drawable.icon;
    }
  }

  static PendingIntent open(Context c, String id, int code) {
    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(Data.SITE + "index.html" + (id == null ? "" : "#fruit-" + id)));
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static RemoteViews one(Context c, JSONObject d, JSONObject x, int wDp, int hDp, int code) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.one);
    boolean wide = wDp >= 200;
    v.setImageViewResource(R.id.img, icon(x.optString("id")));
    v.setTextViewText(R.id.name, x.optString("short"));
    v.setTextViewText(R.id.day, Data.day(d) + "까지");
    v.setTextViewText(R.id.price, won(x));
    v.setTextViewText(R.id.unit, "원/" + x.optString("u"));
    // 좁은 위젯: 이름과 값이 잘리지 않게 단위·날짜를 아래 줄로, 아주 좁으면 전년만
    v.setTextViewText(R.id.sub, "원/" + x.optString("u") + " · " + Data.day(d));
    v.setViewVisibility(R.id.day, wide ? View.VISIBLE : View.GONE);
    v.setViewVisibility(R.id.unit, wide ? View.VISIBLE : View.GONE);
    v.setViewVisibility(R.id.sub, wide ? View.GONE : View.VISIBLE);
    v.setViewVisibility(R.id.pn, wDp >= 160 ? View.VISIBLE : View.GONE);
    int dp = android.util.TypedValue.COMPLEX_UNIT_DIP;
    v.setTextViewTextSize(R.id.price, dp, wide ? 34 : 26);
    v.setTextViewTextSize(R.id.name, dp, wide ? 17 : wDp >= 150 ? 14 : 13);
    for (int[] q : new int[][] {{R.id.py, 0}, {R.id.pn, 1}}) {
      String k = q[1] == 0 ? "py" : "pn";
      v.setTextViewText(q[0], (q[1] == 0 ? "전년 " : "평년 ") + rate(x, k));
      v.setTextColor(q[0], tone(x, k));
      v.setTextViewTextSize(q[0], dp, wide ? 15 : 12);
    }
    v.setImageViewBitmap(R.id.chart, chart(c, x, Math.max(80, wDp - 24), Math.max(24, hDp - 108), true));
    v.setOnClickPendingIntent(R.id.root, open(c, x.optString("id"), code));
    return v;
  }

  static RemoteViews all(Context c, JSONObject d) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.all);
    v.setTextViewText(R.id.day, Data.day(d) + "까지 · 전년비");
    v.removeAllViews(R.id.rows);
    JSONArray a = d.optJSONArray("items");
    for (int i = 0, n = 0; i < a.length(); i++) {
      JSONObject x = a.optJSONObject(i);
      if (!x.optString("v").isEmpty()) continue;
      RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.row);
      r.setImageViewResource(R.id.img, icon(x.optString("id")));
      String name = x.optString("name"), kind = x.optString("short").replaceFirst("^" + name + " ?", "");
      r.setTextViewText(R.id.name, name);
      r.setTextViewText(R.id.unit, (kind.isEmpty() ? "원/" : kind + " ") + x.optString("u"));
      r.setTextViewText(R.id.price, won(x));
      r.setTextViewText(R.id.py, rate(x, "py"));
      r.setTextColor(R.id.py, tone(x, "py"));
      r.setImageViewBitmap(R.id.chart, chart(c, x, 48, 24, false));
      r.setOnClickPendingIntent(R.id.row, open(c, x.optString("id"), 1000 + n++));
      v.addView(R.id.rows, r);
    }
    v.setOnClickPendingIntent(R.id.root, open(c, null, 999));
    return v;
  }

  /** 최근 12주 가격 선 */
  static Bitmap chart(Context c, JSONObject x, int wDp, int hDp, boolean area) {
    float s = Math.min(3f, c.getResources().getDisplayMetrics().density);
    int W = Math.round(Math.min(wDp, 420) * s), H = Math.round(Math.min(hDp, 300) * s);
    Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    JSONArray a = x.optJSONArray("w"); int n = 0; double lo = 1e18, hi = 0; double[] v = new double[a == null ? 0 : a.length()];
    for (int i = 0; i < v.length; i++) { double q = a.optDouble(i, 0); if (q > 0) { v[n++] = q; lo = Math.min(lo, q); hi = Math.max(hi, q); } }
    if (n < 2) return b;
    Canvas g = new Canvas(b); float m = 5 * s, lx = 0, ly = 0; Path p = new Path();
    for (int i = 0; i < n; i++) {
      lx = m + i * (W - 2 * m) / (n - 1); ly = (float) (H - m - (hi > lo ? (v[i] - lo) / (hi - lo) : .5) * (H - 2 * m));
      if (i == 0) p.moveTo(lx, ly); else p.lineTo(lx, ly);
    }
    int col = tone(x, "py"); Paint t = new Paint(Paint.ANTI_ALIAS_FLAG); t.setColor(col);
    if (area) { Path f = new Path(p); f.lineTo(lx, H); f.lineTo(m, H); f.close(); t.setAlpha(36); g.drawPath(f, t); t.setAlpha(255); }
    t.setStyle(Paint.Style.STROKE); t.setStrokeWidth((area ? 2.5f : 1.8f) * s); t.setStrokeJoin(Paint.Join.ROUND); t.setStrokeCap(Paint.Cap.ROUND);
    g.drawPath(p, t);
    if (area) { t.setStyle(Paint.Style.FILL); g.drawCircle(lx, ly, 4 * s, t); }
    return b;
  }
}
