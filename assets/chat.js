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
  btn.onclick = () => open(true);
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
