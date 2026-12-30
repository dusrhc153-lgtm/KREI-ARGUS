package io.github.dusrhc153.argus;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** 잠금화면 시세. 갤럭시 잠금화면에는 다른 앱의 위젯을 놓을 수 없어, 소리 없는 고정 알림으로 띄웁니다.
    접힌 모양은 품목 3개, 펼친 모양은 6개까지. 고른 품목은 "lock"에 쉼표로 저장(없으면 꺼짐) */
final class Lock {
  static final int ID = 7; static final String CH = "lock", ALL = "apple|,pear|,grape|,peach|,mandarin|,sweetpers|";

  static String keys(Context c) { return Data.prefs(c).getString("lock", ""); }

  static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

  static List<JSONObject> items(JSONObject d, String keys) {
    List<JSONObject> l = new ArrayList<JSONObject>();
    for (String k : keys.split(",")) { JSONObject x = k.isEmpty() ? null : Data.find(d, k); if (x != null && l.size() < 6) l.add(x); }
    return l;
  }

  static void set(Context c, String keys) {
    Data.prefs(c).edit().putString("lock", keys).commit();
    JobScheduler j = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (keys.isEmpty()) { j.cancel(ID); nm(c).cancel(ID); return; }
    // 2시간마다 새 값으로. 휴대폰을 껐다 켜도 이어짐
    j.schedule(new JobInfo.Builder(ID, new ComponentName(c, LockJob.class)).setPeriodic(2 * 3600000L).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    show(c, Data.saved(c));
  }

  static void show(Context c, JSONObject d) {
    String keys = keys(c); if (keys.isEmpty() || d == null) return;
    List<JSONObject> l = items(d, keys); if (l.isEmpty()) return;
    RemoteViews s = new RemoteViews(c.getPackageName(), R.layout.lock), b = new RemoteViews(c.getPackageName(), R.layout.lock_big);
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < l.size(); i++) {
      JSONObject x = l.get(i); boolean main = x.optString("v").isEmpty();
      String fruit = x.optString("name"), kind = x.optString("short").replaceFirst("^" + fruit + " ?", "");
      String name = main ? fruit : x.optString("short");
      if (i < 3) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.lock_col); fill(r, x, name); s.addView(R.id.rows, r);
      }
      RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.lock_row); fill(r, x, name);
      r.setImageViewResource(R.id.img, Draw.icon(x.optString("id")));
      r.setTextViewText(R.id.unit, (main && !kind.isEmpty() ? kind + " " : "") + x.optString("u"));
      b.addView(R.id.rows, r);
      text.append(i == 0 ? "" : " · ").append(name).append(' ').append(Draw.won(x)).append(' ').append(Draw.rate(x, "py"));
    }
    Notification.Builder n;
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel h = new NotificationChannel(CH, "잠금화면 시세", NotificationManager.IMPORTANCE_DEFAULT);
      h.setSound(null, null); h.enableVibration(false); h.setShowBadge(false); h.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
      nm(c).createNotificationChannel(h); n = new Notification.Builder(c, CH);
    } else n = new Notification.Builder(c);
    String title = "가락시장 " + Data.day(d) + " · 전년비";
    n.setSmallIcon(R.drawable.eye).setColor(0xFF3182F6).setContentTitle(title).setContentText(text).setSubText(title)
      .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_STATUS).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
      .setContentIntent(Draw.open(c, null, 998));
    if (Build.VERSION.SDK_INT >= 24) n.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(s).setCustomBigContentView(b);
    else { Notification.InboxStyle t = new Notification.InboxStyle(); for (String q : text.toString().split(" · ")) t.addLine(q); n.setStyle(t); }
    try { nm(c).notify(ID, n.build()); } catch (SecurityException e) { /* 알림 권한 없음 */ }
  }

  static void fill(RemoteViews r, JSONObject x, String name) {
    r.setTextViewText(R.id.name, name); r.setTextViewText(R.id.price, Draw.won(x));
    r.setTextViewText(R.id.py, Draw.rate(x, "py")); r.setTextColor(R.id.py, Draw.tone(x, "py"));
  }
}
