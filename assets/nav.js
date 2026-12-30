/* KREI ARGUS 공통 이동 메뉴. PC는 상단 #tabs, 휴대폰은 아래 탭 바(자동으로 붙음).
   시세 앱 안의 화면은 index.html#home 처럼 주소 끝(#)으로 구분합니다. */
{
  const I = {
    home: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>',
    price: '<path d="M4 4v15a1 1 0 0 0 1 1h15"/><path d="M7.5 14.5 11 10.5l3 2.5 5-6"/>',
    volume: '<path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"/><path d="M5 6l4 2 4-3 6 2"/>',
    compare: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    ai: '<path d="M10.5 4.5 12.2 9.3 17 11l-4.8 1.7-1.7 4.8-1.7-4.8L4 11l4.8-1.7z"/><path d="M18 15.5v5M15.5 18h5M18.5 3.5v3M17 5h3"/>',
    data: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/>',
    about: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    weather: '<path d="M7.5 18.5h9.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 6.9 11 3.8 3.8 0 0 0 7.5 18.5z"/>',
  };
  const TABS = [
    { id: "home", href: "index.html#home", label: "홈" },
    { id: "price", href: "index.html#price", label: "가격동향" },
    { id: "volume", href: "index.html#volume", label: "반입량" },
    { id: "compare", href: "index.html#compare", label: "비교" },
    { id: "data", href: "index.html#data", label: "자료", pc: true },
    { id: "ai", href: "color.html", label: "AI 분석", phone: "사과 실측" },
    { id: "weather", href: "weather.html", label: "기상" },
    { id: "about", href: "index.html#about", label: "설정" },
  ];
  // pc: 휴대폰에서는 숨기는 화면(결과를 보는 화면이 아님). phone: 휴대폰에서 쓰는 이름
  // AI 분석 탭 안의 화면들. 하나를 더하려면 여기에 적으면 됩니다(각 화면 위에 메뉴로 나옴)
  const AI = [
    { file: "color.html", label: "사과 실측 분석" },
    { file: "forecast.html", label: "가격 전망 모형", pc: true },
    { file: "apps.html", label: "AI-ACES 설치", pc: true },
  ];
  const file = location.pathname.split("/").pop(), ai = AI.find(a => a.file === file);
  const page = ai ? "ai" : file === "weather.html" ? "weather" : "index";
  const onIndex = page === "index";
  const current = () => {
    if (!onIndex) return page;
    const h = location.hash.slice(1);
    if (h.startsWith("fruit-")) return "price";
    if (h.startsWith("volume-")) return "volume";
    if (h === "auction") return "data";
    if (h === "holiday" || h === "variety" || h === "years") return "compare";
    if (h === "admin") return "about";
    return TABS.some(t => t.id === h) ? h : "home";
  };
  const link = (t, icon) => {
    const href = onIndex && t.href.startsWith("index.html") ? "#" + t.id : t.href;
    const ic = icon ? `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[t.id]}</svg>` : "";
    return `<a href="${href}" data-tab="${t.id}"${icon && t.pc ? ' class="pc-only"' : ""}>${ic}${icon && t.phone ? `<span class="pc-only">${t.label}</span><span class="ph-only">${t.phone}</span>` : `<span>${t.label}</span>`}</a>`;
  };
  const top = document.getElementById("tabs");
  if (top) { top.setAttribute("aria-label", "화면"); top.innerHTML = TABS.map(t => link(t, false)).join(""); }
  if (ai) {
    const sub = document.createElement("nav");
    sub.id = "aitabs"; if (!ai.pc) sub.className = "pc-only"; sub.setAttribute("aria-label", "AI 분석");
    sub.innerHTML = `<div>${AI.map(a => `<a href="${a.file}"${a === ai ? ' aria-current="page"' : ""}>${a.label}</a>`).join("")}</div>`;
    document.querySelector(".appbar").after(sub);
  }
  let bottom = document.getElementById("bottombar");
  if (!bottom) { bottom = document.createElement("nav"); bottom.id = "bottombar"; document.body.append(bottom); }
  bottom.setAttribute("aria-label", "화면");
  // 휴대폰 아래 탭 바: 자주 쓰는 네 개와 '더보기'(나머지 화면)
  const MAIN = ["home", "price", "volume", "compare"], rest = TABS.filter(t => !MAIN.includes(t.id));
  bottom.innerHTML = TABS.filter(t => MAIN.includes(t.id)).map(t => link(t, true)).join("")
    + `<button type="button" id="moreBtn" aria-expanded="false" aria-controls="moreMenu"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><span>더보기</span></button>`
    + `<div id="moreMenu" hidden>${rest.map(t => link(t, true)).join("")}</div>`;
  const moreBtn = document.getElementById("moreBtn"), moreMenu = document.getElementById("moreMenu");
  const more = on => { moreMenu.hidden = !on; moreBtn.setAttribute("aria-expanded", on); };
  moreBtn.onclick = () => more(moreMenu.hidden);
  addEventListener("click", e => { if (!moreBtn.contains(e.target)) more(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !moreMenu.hidden) { more(false); moreBtn.focus(); } });
  const mark = () => {
    const c = current();
    document.querySelectorAll("#tabs a, #bottombar a").forEach(a => {
      if (a.dataset.tab === c) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    moreBtn.classList.toggle("on", !MAIN.includes(c));
  };
  mark();
  addEventListener("hashchange", mark);
  if ("serviceWorker" in navigator && location.protocol === "https:" && location.hostname.endsWith("github.io")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
