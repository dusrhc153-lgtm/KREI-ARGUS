/* KREI ARGUS 공통 이동 메뉴. PC는 상단 #tabs, 휴대폰은 아래 탭 바(자동으로 붙음).
   시세 앱 안의 화면은 index.html#home 처럼 주소 끝(#)으로 구분합니다. */
{
  const I = {
    home: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>',
    price: '<path d="M4 4v15a1 1 0 0 0 1 1h15"/><path d="M7.5 14.5 11 10.5l3 2.5 5-6"/>',
    volume: '<path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"/><path d="M5 6l4 2 4-3 6 2"/>',
    compare: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    holiday: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="12" cy="15" r="2"/>',
    ai: '<path d="M10.5 4.5 12.2 9.3 17 11l-4.8 1.7-1.7 4.8-1.7-4.8L4 11l4.8-1.7z"/><path d="M18 15.5v5M15.5 18h5M18.5 3.5v3M17 5h3"/>',
    data: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/>',
    about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>',
    weather: '<path d="M7.5 18.5h9.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 6.9 11 3.8 3.8 0 0 0 7.5 18.5z"/>',
  };
  const TABS = [
    { id: "home", href: "index.html#home", label: "홈" },
    { id: "price", href: "index.html#price", label: "시세" },
    { id: "volume", href: "index.html#volume", label: "거래량" },
    { id: "compare", href: "index.html#compare", label: "비교" },
    { id: "holiday", href: "index.html#holiday", label: "명절 비교", short: "명절" },
    { id: "data", href: "index.html#data", label: "자료" },
    { id: "about", href: "index.html#about", label: "정보" },
    { id: "ai", href: "color.html", label: "AI 분석" },
    { id: "weather", href: "weather.html", label: "기상" },
  ];
  // AI 분석 탭 안의 화면들. 하나를 더하려면 여기에 적으면 됩니다(각 화면 위에 메뉴로 나옴)
  const AI = [
    { file: "color.html", label: "착색률 지도" },
    { file: "forecast.html", label: "가격 예측" },
    { file: "apps.html", label: "앱 내려받기" },
  ];
  const file = location.pathname.split("/").pop(), ai = AI.find(a => a.file === file);
  const page = ai ? "ai" : file === "weather.html" ? "weather" : "index";
  const onIndex = page === "index";
  const current = () => {
    if (!onIndex) return page;
    const h = location.hash.slice(1);
    if (h.startsWith("fruit-")) return "price";
    if (h === "auction") return "data";
    if (h === "admin") return "about";
    return TABS.some(t => t.id === h) ? h : "home";
  };
  const link = (t, icon) => {
    const href = onIndex && t.href.startsWith("index.html") ? "#" + t.id : t.href;
    const ic = icon ? `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[t.id]}</svg>` : "";
    return `<a href="${href}" data-tab="${t.id}">${ic}<span>${icon && t.short || t.label}</span></a>`;
  };
  const top = document.getElementById("tabs");
  if (top) { top.setAttribute("aria-label", "화면"); top.innerHTML = TABS.map(t => link(t, false)).join(""); }
  if (ai) {
    const sub = document.createElement("nav");
    sub.id = "aitabs"; sub.setAttribute("aria-label", "AI 분석");
    sub.innerHTML = `<div>${AI.map(a => `<a href="${a.file}"${a === ai ? ' aria-current="page"' : ""}>${a.label}</a>`).join("")}</div>`;
    document.querySelector(".appbar").after(sub);
  }
  let bottom = document.getElementById("bottombar");
  if (!bottom) { bottom = document.createElement("nav"); bottom.id = "bottombar"; document.body.append(bottom); }
  bottom.setAttribute("aria-label", "화면");
  bottom.innerHTML = TABS.map(t => link(t, true)).join("");
  const mark = () => {
    const c = current();
    document.querySelectorAll("#tabs a, #bottombar a").forEach(a => {
      if (a.dataset.tab === c) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  };
  mark();
  addEventListener("hashchange", mark);
  if ("serviceWorker" in navigator && location.protocol === "https:" && location.hostname.endsWith("github.io")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
