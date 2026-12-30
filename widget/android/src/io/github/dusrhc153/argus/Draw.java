package io.github.dusrhc153.argus;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.LinearGradient;
import android.graphics.Path;
import android.graphics.Shader;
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

  /** 품목 색: 0 하나 보기 바탕, 1 목록 줄 바탕 */
  static int back(String id, int kind) {
    switch (id) {
      case "pear": return kind == 0 ? R.drawable.c_pear : R.drawable.r_pear;
      case "grape": return kind == 0 ? R.drawable.c_grape : R.drawable.r_grape;
      case "peach": return kind == 0 ? R.drawable.c_peach : R.drawable.r_peach;
      case "mandarin": return kind == 0 ? R.drawable.c_mandarin : R.drawable.r_mandarin;
      case "sweetpers": return kind == 0 ? R.drawable.c_sweetpers : R.drawable.r_sweetpers;
      default: return kind == 0 ? R.drawable.c_apple : R.drawable.r_apple;
    }
  }

  static PendingIntent open(Context c, String id, int code) {
    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(Data.SITE + "index.html" + (id == null ? "" : "#fruit-" + id)));
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  static RemoteViews one(Context c, JSONObject d, JSONObject x, int wDp, int hDp, int code) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.one);
    boolean wide = wDp >= 200, tall = hDp >= 150 && wDp >= 150;
    int dp = android.util.TypedValue.COMPLEX_UNIT_DIP; String id = x.optString("id");
    v.setInt(R.id.root, "setBackgroundResource", back(id, 0));
    v.setImageViewResource(tall ? R.id.big : R.id.img, icon(id));
    v.setViewVisibility(R.id.big, tall ? View.VISIBLE : View.GONE);
    v.setViewVisibility(R.id.img, tall ? View.GONE : View.VISIBLE);
    v.setTextViewText(R.id.name, x.optString("short").replace("·거래 없음", ""));
    v.setTextViewText(R.id.sub, (x.optBoolean("nt") ? "거래 없음" : "원/" + x.optString("u")) + " · " + Data.day(d));
    v.setTextViewText(R.id.price, won(x));
    v.setTextViewTextSize(R.id.price, dp, wide ? 38 : 28);
    v.setTextViewTextSize(R.id.name, dp, wide ? 19 : wDp >= 150 ? 16 : 14);
    v.setTextViewTextSize(R.id.sub, dp, wide ? 13 : 11);
    // 전년은 흰 알약에 오름 빨강·내림 파랑, 아주 좁으면 전년만
    v.setTextViewText(R.id.py, "전년 " + rate(x, "py")); v.setTextColor(R.id.py, chip(x));
    v.setTextViewText(R.id.pn, "평년 " + rate(x, "pn"));
    v.setViewVisibility(R.id.pn, wDp >= 160 ? View.VISIBLE : View.GONE);
    v.setTextViewTextSize(R.id.py, dp, wide ? 15 : 12); v.setTextViewTextSize(R.id.pn, dp, wide ? 15 : 12);
    v.setImageViewBitmap(R.id.chart, chart(c, x, Math.max(80, wDp), Math.max(24, hDp - (tall ? 140 : 106)), true, 0xFFFFFFFF));
    v.setOnClickPendingIntent(R.id.root, open(c, x.optString("id"), code));
    return v;
  }

  static int chip(JSONObject x) { int t = tone(x, "py"); return t == UP ? 0xFFD92C3C : t == DOWN ? 0xFF2A6FD6 : 0xFF6B7684; }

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
      int t = tone(x, "py");
      r.setInt(R.id.py, "setBackgroundResource", t == UP ? R.drawable.chip_up : t == DOWN ? R.drawable.chip_down : R.drawable.chip_flat);
      r.setInt(R.id.row, "setBackgroundResource", back(x.optString("id"), 1));
      r.setImageViewBitmap(R.id.chart, chart(c, x, 44, 26, false, t));
      r.setOnClickPendingIntent(R.id.row, open(c, x.optString("id"), 1000 + n++));
      v.addView(R.id.rows, r);
    }
    v.setOnClickPendingIntent(R.id.root, open(c, null, 999));
    return v;
  }

  /** 최근 12주 가격 선. area면 양옆 여백 없이 바탕 아래에 채움 */
  static Bitmap chart(Context c, JSONObject x, int wDp, int hDp, boolean area, int col) {
    float s = Math.min(3f, c.getResources().getDisplayMetrics().density);
    int W = Math.round(Math.min(wDp, 420) * s), H = Math.round(Math.min(hDp, 300) * s);
    Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    JSONArray a = x.optJSONArray("w"); int n = 0; double lo = 1e18, hi = 0; double[] v = new double[a == null ? 0 : a.length()];
    for (int i = 0; i < v.length; i++) { double q = a.optDouble(i, 0); if (q > 0) { v[n++] = q; lo = Math.min(lo, q); hi = Math.max(hi, q); } }
    if (n < 2) return b;
    Canvas g = new Canvas(b); float m = 5 * s, e = area ? 9 * s : m, lx = 0, ly = 0; Path p = new Path();
    for (int i = 0; i < n; i++) {
      float ox = lx, oy = ly;
      lx = (area ? 0 : m) + i * (W - e - (area ? 0 : m)) / (n - 1); ly = (float) (H - m - (hi > lo ? (v[i] - lo) / (hi - lo) : .5) * (H - 2 * m));
      if (i == 0) p.moveTo(lx, ly); else p.cubicTo((ox + lx) / 2, oy, (ox + lx) / 2, ly, lx, ly);
    }
    Paint t = new Paint(Paint.ANTI_ALIAS_FLAG); t.setColor(col);
    if (area) { Path f = new Path(p); f.lineTo(lx, H); f.lineTo(0, H); f.close(); t.setShader(new LinearGradient(0, 0, 0, H, col & 0x66FFFFFF, col & 0x0AFFFFFF, Shader.TileMode.CLAMP)); g.drawPath(f, t); t.setShader(null); }
    t.setStyle(Paint.Style.STROKE); t.setStrokeWidth((area ? 3f : 2.2f) * s); t.setStrokeJoin(Paint.Join.ROUND); t.setStrokeCap(Paint.Cap.ROUND);
    g.drawPath(p, t);
    if (area) { t.setStyle(Paint.Style.FILL); t.setAlpha(90); g.drawCircle(lx, ly, 8 * s, t); t.setAlpha(255); g.drawCircle(lx, ly, 4.5f * s, t); }
    return b;
  }
}
