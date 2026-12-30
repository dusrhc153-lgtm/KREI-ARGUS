/* 오프라인에서도 마지막으로 본 화면과 자료를 보여 줍니다. 앱 화면을 고치면 VERSION을 올리세요. */
const VERSION = "fd-v87";
const SHELL = ["./", "index.html", "weather.html", "apps.html", "color.html", "forecast.html", "assets/colormap.js", "assets/applesize.js", "assets/vendor/korea-map.json", "config/apps.json", "config/view.json", "config/variety.json", "assets/calc.js", "assets/nav.js", "assets/theme.js", "assets/nav.css", "assets/argus.js", "assets/argus.css", "assets/chat.js", "assets/chat-worker.js", "assets/chat.css", "assets/argus-mark.svg", "assets/argus-mark-red.svg", "assets/argus-mark-green.svg", "assets/admin.js", "assets/lock.js", "config/lock.json", "assets/sealbox.js", "assets/vendor/nacl-fast.min.js", "manifest.webmanifest", "assets/fruits/apple.png", "assets/fruits/pear.png", "assets/fruits/grape.png", "assets/fruits/peach.png", "assets/fruits/mandarin.png", "assets/fruits/sweetpers.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "no-cache" }))).catch(() => {})).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// 화면(탭)이 따로 기억하는 것도 막으려고 응답에도 no-cache를 붙임
const fresh = r => {
  if (r.status !== 200 || r.type !== "basic" || r.redirected) return r;
  const h = new Headers(r.headers); h.set("cache-control", "no-cache");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // 과일 그림과 외부 라이브러리는 바뀌지 않으므로 저장본 먼저 (바꿀 때는 VERSION을 올리면 새로 받음)
  if (/\/assets\/(fruits|vendor)\//.test(e.request.url)) {
    e.respondWith(caches.open(VERSION).then(c => c.match(e.request).then(m => m || fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  // 자료와 화면 모두 네트워크 먼저, 안 되면 저장본. no-cache: 브라우저가 10분간 기억하는 예전 파일을 쓰지 않고 매번 새 파일인지 확인
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(fresh).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});

// 매일 아침 시세 알림 (GitHub Actions → 웹 푸시)
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: "KREI ARGUS", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "KREI ARGUS", {
    body: d.body || "", icon: "assets/icon-192.png", badge: "assets/icon-192.png", tag: "krei-daily", renotify: true, data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) if ("focus" in w) return w.focus();
    return clients.openWindow(e.notification.data?.url || "./");
  }));
});
