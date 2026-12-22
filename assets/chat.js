/* 아르고스에게 물어보기: 오른쪽 아래 버튼과 대화창. 답은 assets/chat-worker.js가 저장된 자료에서 찾습니다.
   누르면 색이 바뀌는 아르고스 눈(.eye)과 겹치지 않도록, 여기 눈은 그림일 뿐 눌러도 기분이 바뀌지 않습니다.
   질문은 이 브라우저 밖으로 나가지 않고, 대화는 탭을 닫으면 지워집니다. */
{
  const KEY = "argusAsk", FIRST = ["이번 주 후지 가격", "작년 추석 배 가격", "샤인머스캣 월별 추이", "이번 주 사과 반입량", "가장 많이 오른 품목", "어제 안동 최저기온"];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const narrow = matchMedia("(max-width:600px)");
  let mem = { log: [], ctx: null, open: false };
  try { mem = { ...mem, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch (e) {}
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...mem, log: mem.log.slice(-20) })); } catch (e) {} };

  document.body.insertAdjacentHTML("beforeend", `<button id="askBtn" type="button" aria-haspopup="dialog"><span data-argus></span><span>물어보기</span></button>
<section id="ask" role="dialog" aria-label="아르고스에게 물어보기" hidden>
 <div class="ask-top"><span data-argus></span><div><b>아르고스에게 물어보기</b><small>저장된 자료에서 찾아 답합니다</small></div><button type="button" class="clr">지우기</button><button type="button" class="x" aria-label="닫기">×</button></div>
 <div id="askLog" role="log" aria-live="polite" tabindex="-1"></div>
 <form><input type="text" enterkeyhint="send" maxlength="120" autocomplete="off" aria-label="질문" placeholder="예: 이번 주 신고배 가격"><button>찾기</button></form>
</section>`);
  const btn = document.getElementById("askBtn"), box = document.getElementById("ask"), log = document.getElementById("askLog"), form = box.querySelector("form"), input = form.querySelector("input");

  /* ── 답 그리기 ── */
  const dir = p => p == null ? "" : p > .5 ? "up" : p < -.5 ? "down" : "";
  const pctTxt = p => p == null ? "–" : `${p > 0 ? "▲" : p < 0 ? "▼" : ""}${Math.abs(p).toLocaleString("ko-KR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
  const cell = c => "pct" in c ? `<span class="${dir(c.pct)}">${pctTxt(c.pct)}</span>` : esc(c.x) + (c.s ? `<small>${esc(c.s)}</small>` : "");
  const spark = v => {
    const lo = Math.min(...v), hi = Math.max(...v), pt = (x, i) => `${(i / (v.length - 1) * 300).toFixed(1)},${(44 - (x - lo) / (hi - lo || 1) * 40).toFixed(1)}`;
    return v.length < 2 ? "" : `<svg class="sp" viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true"><polyline points="${v.map(pt).join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  };
  const answer = (a, i) => `<div class="ask-a">${a.t ? `<h3>${esc(a.t)}</h3>` : ""}${a.s ? `<div class="when">${esc(a.s)}</div>` : ""}
    ${a.big ? `<div class="val">${esc(a.big[0])}<small>${esc(a.big[1])}</small></div>` : ""}${a.p ? `<p>${esc(a.p)}</p>` : ""}
    ${a.pills ? `<div class="diff">${a.pills.map(([t, p]) => `<span class="pill ${dir(p)}">${esc(t)} ${pctTxt(p)}</span>`).join("")}</div>` : ""}
    ${(a.d || []).map(x => `<div class="d">${esc(x)}</div>`).join("")}${a.spark ? spark(a.spark) : ""}
    ${a.rows ? `<div class="scroll"><table><thead><tr>${a.rows.h.map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${a.rows.r.map(r => `<tr>${r.map(c => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
    ${(a.news || []).map(x => `<a class="nw" href="${esc(x.h)}" target="_blank" rel="noopener">${esc(x.t)}<small>${esc(x.s)}</small></a>`).join("")}
    ${a.n?.length ? `<ul>${a.n.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${(a.go || []).map((x, k) => `<a class="go" href="${esc(x.h)}" data-go="${i},${k}">${esc(x.t)}<span aria-hidden="true">›</span></a>`).join("")}</div>`;
  const chips = L => L?.length ? `<div class="ask-chips">${L.map(x => `<button type="button">${esc(x)}</button>`).join("")}</div>` : "";
  const draw = () => {
    log.innerHTML = `<div class="ask-a"><p>가락시장 가격과 거래량, 기상 관측 자료를 찾아 드립니다. 품목이나 품종에 기간을 붙여 물어보세요.</p></div>${mem.log.length ? "" : chips(FIRST)}` +
      mem.log.map((x, i) => `<div class="ask-q">${esc(x.q)}</div>${x.a ? answer(x.a, i) + (i === mem.log.length - 1 ? chips(x.a.ask) : "") : `<div class="ask-a ask-wait">자료를 찾는 중…</div>`}`).join("");
    // 답이 길어도 질문부터 보이게
    const q = [...log.querySelectorAll(".ask-q")].at(-1);
    log.scrollTop = q ? q.offsetTop - log.offsetTop - 10 : 0;
  };

  /* ── 묻고 답 받기 ── */
  let worker = null, n = 0;
  const wait = new Map();
  const fail = () => { worker?.terminate(); worker = null; for (const done of wait.values()) done({ a: { p: "자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 물어봐 주세요." }, ctx: mem.ctx }); wait.clear(); };
  const call = q => new Promise(done => {
    if (!worker) {
      worker = new Worker("assets/chat-worker.js");
      worker.onmessage = e => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); };
      worker.onerror = fail;
    }
    // 화면에서 고른 등급·무게 단위·명절 기간을 함께 넘겨 같은 숫자가 나오게 함
    let set = {}; try { set = JSON.parse(localStorage.getItem("fd-price")) || {}; } catch (e) {}
    wait.set(++n, done);
    worker.postMessage({ id: n, q, ctx: mem.ctx, set: { gsel: set.gsel, usel: set.usel, hol: set.hol, cmpU: set.cmp?.u } });
  });
  let busy = false;
  const ask = async q => {
    q = q.trim(); if (!q || busy) return;
    busy = true; const x = { q }; mem.log.push(x); input.value = ""; box.classList.add("busy"); draw();
    const r = await call(q);
    x.a = r.a; mem.ctx = r.ctx || null; busy = false; box.classList.remove("busy"); keep(); draw();
  };

  /* ── 열고 닫기 ── */
  const fit = () => { const v = window.visualViewport; if (v && narrow.matches && !box.hidden) { box.style.setProperty("--vh", v.height + "px"); box.style.setProperty("--top", v.offsetTop + "px"); } };
  const open = focus => {
    box.hidden = false; mem.open = true; document.documentElement.classList.add("ask-on"); keep(); fit(); draw();
    if (focus) (narrow.matches ? log : input).focus({ preventScroll: true }); // 휴대폰은 자판이 바로 올라와 예시를 가리지 않게
  };
  const close = () => { box.hidden = true; mem.open = false; document.documentElement.classList.remove("ask-on"); keep(); btn.focus({ preventScroll: true }); };

  /* ── 처음 열 때: 왼쪽 위 로고의 눈이 튀어나와 통통 튀며 오른쪽으로 가다가, 물어보기 버튼 위로 떨어져 한 번 튄 뒤 그 자리에서 창이 열림 ──
     중력은 처음부터 끝까지 같고(떨어지는 데 FALL초가 되게 화면 높이로 정함), 옆으로 가는 빠르기도 버튼에 닿을 때까지 같음.
     탭을 새로 열고 처음 한 번만. 움직임 줄이기 설정이거나 도중에 화면을 누르면 바로 열림 */
  const SIZE = 50, FALL = .4, HOPS = [62, 36, 20], LAST = 84; // HOPS: 튀는 높이(px), LAST: 버튼에서 튀는 높이
  const hop = done => {
    const logo = document.querySelector(".brand i"), a = logo?.getBoundingClientRect(), b = btn.getBoundingClientRect(), eye = btn.firstElementChild.getBoundingClientRect();
    if (!a?.width || !b.width) return done();
    const R = SIZE / 2, x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = eye.left + eye.width / 2;
    const ledge = document.querySelector(".appbar").getBoundingClientRect().bottom + Math.min(90, innerHeight * .1) - R, land = b.top - R;
    if (land - ledge < 160) return done(); // 가로로 눕힌 휴대폰처럼 낮은 화면
    const G = 2 * (land - ledge + HOPS.at(-1)) / FALL ** 2, up = h => Math.sqrt(2 * h / G);
    // 닿는 때와 그 사이 구간: [시작 시각, 시작 높이, 튀는 높이, 끝 시각]
    const seg = []; let t = 0;
    const add = (from, h, to) => { const d = up(h) + up(to - from + h); seg.push([t, from, h, t + d]); t += d; };
    add(y0, 12, ledge); add(ledge, HOPS[0], ledge); add(ledge, HOPS[1], ledge); add(ledge, HOPS[2], land);
    const T1 = t; add(land, LAST, land);
    const T = t, hits = seg.map((s, i) => [s[3], [.55, .45, .35, 1, .5][i]]), turns = Math.max(1, Math.round((x1 - x0) / 520)) * 360;
    const move = [], roll = [], N = Math.ceil(T * 60);
    for (let i = 0; i <= N; i++) {
      const t = i / N * T, [s, from, h] = seg.find(q => t <= q[3] + 1e-9), d = t - s, v = -Math.sqrt(2 * G * h) + G * d, k = Math.min(1, t / T1);
      let y = from - Math.sqrt(2 * G * h) * d + G * d * d / 2, sy = 1 + Math.min(.14, Math.abs(v) / 24000); // 빠를수록 길쭉하게
      for (const [w, f] of hits) { const n = 1 - Math.abs(t - w) / .05; if (n > 0) sy = Math.min(sy, 1 - .34 * f * n); } // 닿는 순간 납작하게
      if (sy < 1) y += R * (1 - sy);
      const g = .62 + .38 * Math.min(1, t / .2); // 로고 크기에서 커짐
      move.push({ transform: `translate(${(x0 + (x1 - x0) * k - R).toFixed(1)}px,${(y - R).toFixed(1)}px) scale(${(g / sy).toFixed(3)},${(g * sy).toFixed(3)})` });
      roll.push({ transform: `rotate(${(turns * k).toFixed(1)}deg)` });
    }
    const el = document.createElement("div"); el.id = "hop"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `${hits.slice(0, 3).map(([w]) => `<i style="left:${x0 + (x1 - x0) * w / T1}px;top:${ledge + R}px;animation-delay:${w * 1000}ms"></i>`).join("")}<b><span></span></b>`;
    el.querySelector("span").style.backgroundImage = getComputedStyle(logo).backgroundImage; // 지금 고른 색의 로고
    document.body.append(el); logo.style.visibility = "hidden";
    const ms = T * 1000, ball = el.querySelector("b"), run = ball.animate(move, { duration: ms, fill: "forwards" });
    ball.firstElementChild.animate(roll, { duration: ms, fill: "forwards" });
    const press = btn.animate([{ transform: "none" }, { transform: "translateY(9px) scale(1.04,.88)", offset: .25 }, { transform: "translateY(-3px)", offset: .65 }, { transform: "none" }], { duration: 300, delay: T1 * 1000, easing: "ease-out" });
    let over = false;
    const end = () => {
      if (over) return; over = true;
      removeEventListener("pointerdown", end, true); removeEventListener("keydown", end, true); press.cancel();
      const r = ball.getBoundingClientRect(), p = [r.left + r.width / 2, r.top + r.height / 2];
      logo.style.visibility = ""; logo.animate([{ transform: "scaleY(0)" }, { transform: "none" }], { duration: 260, delay: 200, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });
      done(p);
      // 창이 펼쳐지는 동안 눈은 그 자리에서 커지며 사라짐
      run.commitStyles(); run.cancel();
      ball.animate([{ transform: "scale(1)" }, { transform: "scale(1.7)" }], { duration: 240, composite: "add", fill: "forwards" });
      ball.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: "ease-out", fill: "forwards" }).onfinish = () => el.remove();
    };
    addEventListener("pointerdown", end, true); addEventListener("keydown", end, true);
    run.onfinish = end;
  };
  // 눈이 내려앉은 자리에서부터 창이 둥글게 열림 (opacity .999: 휴대폰 전체 화면에서 아직 안 덮인 곳이 검게 나오는 것을 막음)
  const bloom = p => {
    if (!p) return;
    const r = box.getBoundingClientRect(), x = p[0] - r.left, y = p[1] - r.top, far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    box.animate([{ transform: "none", opacity: .999, clipPath: `circle(${SIZE / 2}px at ${x}px ${y}px)` }, { transform: "none", opacity: .999, clipPath: `circle(${far}px at ${x}px ${y}px)` }], { duration: 380, easing: "cubic-bezier(.3,.7,.2,1)" });
  };
  let hopping = false;
  btn.onclick = () => {
    if (hopping) return;
    if (mem.met || matchMedia("(prefers-reduced-motion:reduce)").matches) return open(true);
    hopping = mem.met = true; keep();
    hop(p => { hopping = false; open(true); bloom(p); });
  };
  box.querySelector(".x").onclick = close;
  box.querySelector(".clr").onclick = () => { if (busy) return; mem.log = []; mem.ctx = null; keep(); draw(); };
  box.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  form.onsubmit = e => { e.preventDefault(); ask(input.value); };
  visualViewport?.addEventListener("resize", fit); visualViewport?.addEventListener("scroll", fit);

  // "화면에서 보기": 답에 쓴 품종·등급·단위를 화면에도 골라 둔 뒤 옮겨 감
  const merge = (to, from) => { for (const k in from) if (from[k] && typeof from[k] === "object" && !Array.isArray(from[k])) merge(to[k] ??= {}, from[k]); else to[k] = from[k]; };
  log.onclick = e => {
    const c = e.target.closest(".ask-chips button"); if (c) return void ask(c.textContent);
    const g = e.target.closest("[data-go]"); if (!g) return;
    const [i, k] = g.dataset.go.split(",").map(Number), { h, set } = mem.log[i].a.go[k];
    if (narrow.matches) close(); else keep();
    let v = {}; try { v = JSON.parse(localStorage.getItem("fd-price")) || {}; } catch (x) {}
    if (set) { merge(v, set); try { localStorage.setItem("fd-price", JSON.stringify(v)); } catch (x) {} }
    if (typeof st !== "object" || !h.startsWith("index.html#")) return; // 다른 화면이면 옮겨 가면서 저장한 값을 읽음
    // 이미 시세 앱 안: 화면이 들고 있는 값(calc.js의 st)도 바꾸고 다시 그리게 함
    e.preventDefault(); if (set) { merge(st, set); try { localStorage.setItem("fd-price", JSON.stringify(st)); } catch (x) {} }
    const hash = h.slice(10); if (location.hash === hash) dispatchEvent(new Event("hashchange")); else location.hash = hash;
  };
  if (mem.open && !narrow.matches) open(false);
}
