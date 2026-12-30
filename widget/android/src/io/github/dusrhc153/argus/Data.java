package io.github.dusrhc153.argus;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** 사이트의 data/widget.json(하루 두 번 바뀜)을 받아 저장합니다. 못 받으면 마지막 저장본을 씁니다. */
final class Data {
  static final String SITE = "https://dusrhc153-lgtm.github.io/KREI-ARGUS/";

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("w", Context.MODE_PRIVATE); }

  static JSONObject saved(Context c) {
    try { return new JSONObject(prefs(c).getString("json", "")); } catch (Exception e) { return null; }
  }

  /** 네트워크를 쓰므로 화면 스레드에서 부르지 마세요 */
  static JSONObject load(Context c) {
    HttpURLConnection h = null;
    try {
      h = (HttpURLConnection) new URL(SITE + "data/widget.json").openConnection();
      h.setConnectTimeout(4000); h.setReadTimeout(4000); h.setUseCaches(false);
      if (h.getResponseCode() == 200) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        InputStream in = h.getInputStream(); byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        String s = o.toString("UTF-8");
        JSONObject j = new JSONObject(s);
        if (j.getJSONArray("items").length() > 0) { prefs(c).edit().putString("json", s).commit(); return j; }
      }
    } catch (Exception e) { /* 저장본 */ } finally { if (h != null) h.disconnect(); }
    return saved(c);
  }

  /** key는 "apple|"(품목 대표 품종)이나 "apple|홍로" */
  static String key(JSONObject x) { return x.optString("id") + "|" + x.optString("v"); }

  static JSONObject find(JSONObject d, String key) {
    JSONArray a = d.optJSONArray("items"); String id = key.split("\\|")[0]; JSONObject main = null;
    for (int i = 0; a != null && i < a.length(); i++) {
      JSONObject x = a.optJSONObject(i);
      if (key(x).equals(key)) return x;
      if (key(x).equals(id + "|")) main = x;
    }
    return main;
  }

  static String day(JSONObject d) {
    String s = d.optString("updated");
    try { return Integer.parseInt(s.substring(5, 7)) + "." + Integer.parseInt(s.substring(8, 10)); } catch (Exception e) { return ""; }
  }
}
