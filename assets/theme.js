/* 화면 색상. 보는 사람이 설정에서 고른 색을 자기 기기에만 기억합니다.
   색(blue·red·green)은 <html data-color>, 바탕(light·dark, 없으면 기기 설정대로)은 <html data-theme>로 걸고 실제 색은 nav.css에 있습니다.
   화면이 그려지기 전에 걸리도록 각 화면의 <head>에서 부릅니다. */
const Theme = (() => {
  const KEY = "argusTheme", COLORS = ["blue", "red", "green"], MODES = ["auto", "light", "dark"];
  const BAR = { light: "#f2f4f6", dark: "#232428" }; // 휴대폰 상태 표시줄 색 = nav.css의 --bg
  const root = document.documentElement;
  const fixed = root.hasAttribute("data-theme"); // 늘 어두운 화면(apps.html)은 바탕을 바꾸지 않음
  const now = { color: "blue", mode: "auto" };
  const read = () => {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    now.color = COLORS.includes(v.color) ? v.color : "blue";
    now.mode = MODES.includes(v.mode) ? v.mode : "auto";
  };
  const apply = () => {
    root.dataset.color = now.color;
    if (!fixed) {
      if (now.mode === "auto") delete root.dataset.theme; else root.dataset.theme = now.mode;
      document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
        m.content = BAR[now.mode === "auto" ? (m.media.includes("dark") ? "dark" : "light") : now.mode];
      });
    }
    dispatchEvent(new Event("themechange"));
  };
  const reload = () => { read(); apply(); };
  reload();
  addEventListener("storage", e => { if (e.key === KEY || e.key === null) reload(); });
  addEventListener("pageshow", e => { if (e.persisted) reload(); });
  return {
    now,
    set(change) {
      Object.assign(now, change);
      try { localStorage.setItem(KEY, JSON.stringify(now)); } catch (e) {}
      apply();
    },
  };
})();
