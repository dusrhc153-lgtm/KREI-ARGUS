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

  // 휴대폰: 아래로 내리면 버튼이 비켜 있다가, 위로 올리거나 맨 위·맨 아래에 닿으면 다시 나옴
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 8;
    if (Math.abs(y - lastY) < 6 && !end) return;
    btn.classList.toggle("away", y > lastY && y > 40 && !end); lastY = y;
  }, { passive: true });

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

  /* ── 처음 열 때: 큰 아르고스 원형이 통째로 튀며 오른쪽으로 가다가, 물어보기 버튼 위로 떨어져 한 번 튄 뒤 그 자리에서 창이 열림 ──
     화면에 큰 아르고스(.eye)가 보이면 그 자리에서 몸을 웅크렸다 뛰고, 없거나 화면 밖이면 왼쪽 밖에서 튀어 들어옴.
     중력은 처음부터 끝까지 같고(버튼까지 떨어지는 데 FALL초가 되게 화면 높이로 정함), 옆으로 가는 빠르기도 버튼에 닿을 때까지 같음.
     탭을 새로 열고 처음 한 번만. 움직임 줄이기 설정이거나 도중에 화면을 누르면 바로 열림 */
  const FALL = .75, HOPS = [70, 48, 28], LAST = 56, CROUCH = .36; // HOPS: 튀는 높이(px), LAST: 버튼에서 튀는 높이, CROUCH: 뛰기 전 웅크리는 시간(초)
  const hop = done => {
    const b = btn.getBoundingClientRect(), face = btn.firstElementChild.getBoundingClientRect(), top = document.querySelector(".appbar")?.getBoundingClientRect().bottom || 0;
    if (!b.width) return done();
    // 뛰어갈 자리가 충분한 곳에 보이는 큰 아르고스
    const from = [...document.querySelectorAll(".eye")].find(e => { const r = e.getBoundingClientRect(); return r.width && r.top >= 0 && b.top - r.bottom > 200; });
    const a = from?.getBoundingClientRect(), size = a ? a.width : narrow.matches ? 72 : 104, R = size / 2;
    const x0 = a ? a.left + R : -R - 8, x1 = Math.min(face.left + face.width / 2, innerWidth - R - 4), land = b.top - R;
    const ledge = Math.max(a ? a.top + R : top + R + 40, HOPS[0] + R + 6), y0 = a ? a.top + R : ledge - HOPS[0]; // ledge: 튀는 바닥에 닿았을 때 가운데 높이
    if (land - ledge < 160) return done(); // 가로로 눕힌 휴대폰처럼 낮은 화면
    const G = 2 * (land - ledge + HOPS.at(-1)) / FALL ** 2, up = h => Math.sqrt(2 * h / G);
    // 닿는 때와 그 사이 구간: [시작 시각, 시작 높이, 튀는 높이, 끝 시각]
    const T0 = a ? CROUCH : 0, seg = []; let t = T0;
    const add = (y, h, to) => { const d = up(h) + up(to - y + h); seg.push([t, y, h, t + d]); t += d; };
    add(y0, a ? HOPS[0] - (ledge - y0) : 0, ledge); if (!a) add(ledge, HOPS[0], ledge);
    add(ledge, HOPS[1], ledge); add(ledge, HOPS[2], land);
    const T1 = t; add(land, LAST, land);
    const T = t, hits = seg.map(s => [s[3], s[3] === T1 ? .24 : .15]), turns = Math.max(1, Math.round((x1 - x0) / 560)) * 360;
    const move = [], roll = [], N = Math.ceil(T * 60), at = t => Math.min(1, Math.max(0, t - T0) / (T1 - T0));
    for (let i = 0; i <= N; i++) {
      const t = i / N * T; let y = y0, sy = 1;
      if (t < T0) sy = 1 - .17 * Math.sin(Math.PI * t / T0) ** 2;
      else {
        const [s, y1, h] = seg.find(q => t <= q[3] + 1e-9), d = t - s, v = Math.sqrt(2 * G * h);
        y = y1 - v * d + G * d * d / 2; sy = 1 + Math.min(.06, Math.abs(G * d - v) / 40000); // 빠를수록 조금 길쭉하게
        for (const [w, f] of hits) { const n = 1 - Math.abs(t - w) / .08; if (n > 0) sy = Math.min(sy, 1 - f * n); } // 닿는 순간 납작하게
      }
      if (sy < 1) y += R * (1 - sy);
      move.push({ transform: `translate(${(x0 + (x1 - x0) * at(t) - R).toFixed(1)}px,${(y - R).toFixed(1)}px) scale(${(1 / sy).toFixed(3)},${sy.toFixed(3)})` });
      roll.push({ transform: `rotate(${(turns * at(t)).toFixed(1)}deg)` });
    }
    const el = document.createElement("div"); el.id = "hop"; el.setAttribute("aria-hidden", "true"); el.style.setProperty("--size", size + "px");
    el.innerHTML = `${hits.filter(h => h[0] < T1).map(([w]) => `<i style="left:${x0 + (x1 - x0) * at(w)}px;top:${ledge + R}px;animation-delay:${w * 1000}ms"></i>`).join("")}<b><span>${(from || btn.firstElementChild).innerHTML}</span></b>`;
    document.body.append(el); if (from) from.style.visibility = "hidden";
    const ms = T * 1000, ball = el.querySelector("b"), run = ball.animate(move, { duration: ms, fill: "forwards" });
    ball.firstElementChild.animate(roll, { duration: ms, fill: "forwards" });
    const press = btn.animate([{ transform: "none" }, { transform: "translateY(12px) scale(1.05,.82)", offset: .22 }, { transform: "translateY(-4px)", offset: .6 }, { transform: "none" }], { duration: 480, delay: T1 * 1000 - 40, easing: "ease-out" });
    let over = false;
    const end = () => {
      if (over) return; over = true;
      removeEventListener("pointerdown", end, true); removeEventListener("keydown", end, true); press.cancel();
      const r = ball.getBoundingClientRect(), p = [r.left + r.width / 2, r.top + r.height / 2, R];
      if (from) { from.style.visibility = ""; from.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 260, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" }); }
      done(p);
      // 창이 펼쳐지는 동안 그 자리에서 커지며 사라짐
      run.commitStyles(); run.cancel();
      ball.animate([{ transform: "scale(1)" }, { transform: "scale(1.4)" }], { duration: 380, composite: "add", fill: "forwards" });
      ball.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-out", fill: "forwards" }).onfinish = () => el.remove();
    };
    addEventListener("pointerdown", end, true); addEventListener("keydown", end, true);
    run.onfinish = end;
  };
  // 아르고스가 내려앉은 자리에서부터 창이 둥글게 열림 (opacity .999: 휴대폰 전체 화면에서 아직 안 덮인 곳이 검게 나오는 것을 막음)
  const bloom = p => {
    if (!p) return;
    const r = box.getBoundingClientRect(), x = p[0] - r.left, y = p[1] - r.top, far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    box.animate([{ transform: "none", opacity: .999, clipPath: `circle(${p[2]}px at ${x}px ${y}px)` }, { transform: "none", opacity: .999, clipPath: `circle(${far}px at ${x}px ${y}px)` }], { duration: 560, easing: "cubic-bezier(.3,.7,.2,1)" });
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
