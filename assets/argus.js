/* ARGUS 상징(가운데 큰 눈 + 둘레의 눈 6개)과 인트로 화면.
   - data-argus 가 붙은 칸에는 작은 상징을 그려 넣습니다.
   - 앱·탭을 새로 열 때 인트로를 한 번 보여 줍니다(누르면 건너뜀).
   화면이 그려지기 전에 인트로가 덮이도록 각 화면의 <body> 바로 아래에서 부릅니다. */
{
  const KEY = "argusIntroSeen";
  const HOLD = 3800;       // 인트로가 머무는 시간(ms)
  const HOLD_STILL = 1500; // 움직임 줄이기 설정일 때
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;

  const almond = (w, h) => `M${-w} 0Q0 ${-h * 2} ${w} 0Q0 ${h * 2} ${-w} 0Z`;

  // 바깥 눈 6개: 위에서부터 60도 간격. 눈은 원둘레 방향으로 눕습니다.
  const outer = Array.from({ length: 6 }, (_, i) => {
    const a = (i * 60 - 90) * Math.PI / 180;
    const x = (90 * Math.cos(a)).toFixed(1), y = (90 * Math.sin(a)).toFixed(1);
    return `<g transform="translate(${x} ${y}) rotate(${i * 60})"><g class="ag-lid" style="--i:${i}"><path class="ag-eye" d="${almond(30, 17)}"/><g class="ag-look" data-r="${i * 60}"><circle class="ag-iris" r="8"/></g></g></g>`;
  }).join("");

  const LINES = [
    ["M-127 0H-234L-270 -36H-325", -325, -36],
    ["M-111 63H-204L-240 99H-304", -304, 99],
    ["M111 -63H204L240 -99H304", 304, -99],
    ["M127 0H234L270 36H325", 325, 36],
  ];
  const lines = LINES.map(([d, x, y]) => `<path class="ag-line" pathLength="1" d="${d}"/><path class="ag-pulse" pathLength="1" d="${d}"/><circle class="ag-node" cx="${x}" cy="${y}" r="6"/>`).join("");

  const emblem = full => `<svg class="ag" viewBox="${full ? "-335 -132 670 264" : "-132 -132 264 264"}" aria-hidden="true">
    ${full ? lines : ""}<circle class="ag-ring" r="127"/><circle class="ag-orbit" r="104"/><g class="ag-outer">${outer}</g>
    <g class="ag-lid ag-main"><path class="ag-white" d="${almond(76, 42)}"/><g class="ag-look ag-gaze" data-main><circle class="ag-irisring" r="33"/><circle class="ag-iris" r="18"/><circle class="ag-glint" cx="-7" cy="-7" r="6"/></g><path class="ag-frown" d="M-50 -24Q0 -60 50 -24L0 -6Z"/><path class="ag-droop" d="M-62 -14Q0 -70 62 -14L0 -31Z"/></g><g class="ag-tears">${[-26, 26, -8].map((x, i) => `<path transform="translate(${x} 38)" style="--i:${i}" d="M0 -13C6 -4 9 1 9 6A9 9 0 0 1 -9 6C-9 1 -6 -4 0 -13Z"/>`).join("")}</g></svg>`;

  const play = () => {
    if (document.getElementById("intro")) return;
    const el = document.createElement("div");
    el.id = "intro";
    el.innerHTML = `<div class="in-body">${emblem(true)}
      <p class="in-name"><span>KREI</span> ARGUS</p><p class="in-sys">FRUIT OUTLOOK INTELLIGENCE SYSTEM</p><p class="in-ko">과일관측 통합정보시스템</p>
      <div class="in-foot"><p class="in-motto" lang="en">See Everything. Miss Nothing.</p><p class="in-team" lang="en">AGRICULTURAL OUTLOOK CENTER · FRUIT TEAM</p></div></div>
      <button type="button" class="in-skip">건너뛰기</button>`;
    document.body.prepend(el);
    document.documentElement.classList.add("intro-on");
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("intro-on");
      // 가운데 눈동자가 열리면서 뒤의 화면이 보입니다.
      const r = el.querySelector(".ag-main .ag-iris").getBoundingClientRect();
      el.style.setProperty("--x", `${r.left + r.width / 2}px`);
      el.style.setProperty("--y", `${r.top + r.height / 2}px`);
      el.classList.add("out");
      setTimeout(() => el.remove(), still ? 0 : 750);
    };
    const onKey = e => { if (["Escape", "Enter", " "].includes(e.key)) { e.preventDefault(); close(); } };
    const timer = setTimeout(close, still ? HOLD_STILL : HOLD);
    addEventListener("keydown", onKey);
    el.addEventListener("click", close);
  };

  // 앱·탭을 새로 열면 어느 화면으로 들어와도 한 번 나오고, 새로고침이나 화면 이동 때는 나오지 않습니다.
  let seen = false;
  try { seen = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, "1"); } catch (e) {}
  if (!seen) play();

  // 눈을 빠르게 5번 누르면 지금 메인 색에 따라 기분이 바뀌며 다음 색으로 넘어갑니다: 파랑 → 빨강 → 초록 → 파랑.
  // 고른 색은 설정의 화면 색상과 같은 곳에 저장됩니다. wait: 색이 바뀌기 전 움직임(ms), argus.css의 길이와 같게
  const ray = i => `<path d="M-2.2 -34L0 ${i % 2 ? -72 : -98}L2.2 -34Z" transform="rotate(${i * 20})"/>`;
  const leaf = i => `<path d="M0 ${i % 2 ? -30 : -52}c10 -14 10 -28 0 -42c-10 14 -10 28 0 42Z" transform="rotate(${i * 20})"/>`;
  const burst = shape => `<b></b><i></i><i></i><i></i><svg viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => shape(i)).join("")}</svg>`;
  const MOODS = {
    blue: { cls: "mad", to: "red", wait: 900, buzz: [40, 30, 40, 30, 60, 30, 80, 30, 200], hit: burst(ray) },  // 화나서 떨다가 터짐
    red: { cls: "joy", to: "green", wait: 900, buzz: [30, 200, 30, 200, 150], hit: burst(leaf) },              // 눈들이 돌다가 잎을 터뜨림
    green: { cls: "cry", to: "blue", wait: 1900, buzz: [30, 400, 30, 400, 30],                                 // 눈물이 떨어져 아래부터 파랗게 차오름
      early: Array.from({ length: 16 }, (_, i) => `<u style="--dx:${(i * 37 % 100) - 50}px;--d:${i * 110}ms;--s:${10 + i * 7 % 13}px"></u>`).join(""),
      hit: '<svg class="wave" viewBox="0 0 1200 280" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40Q75 0 150 40T300 40T450 40T600 40T750 40T900 40T1050 40T1200 40V280H0Z"/></svg>' },
  };
  const feel = (btn, done) => {
    const m = MOODS[Theme.now.color], paint = () => Theme.set({ color: m.to });
    if (still) { paint(); done(); return; }
    const root = document.documentElement, el = document.createElement("div");
    const place = () => {
      const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      el.style.cssText = `--x:${x}px;--y:${y}px`;
      return [x, y];
    };
    el.id = "mood"; el.className = m.cls; el.innerHTML = m.early || "";
    place();
    document.body.append(el);
    btn.classList.add(m.cls);
    navigator.vibrate?.(m.buzz);
    setTimeout(() => {
      const [x, y] = place();
      el.insertAdjacentHTML("beforeend", m.hit);
      if (m.cls !== "cry") root.classList.add("jolt");
      if (document.startViewTransition) {
        const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        const clip = m.cls === "cry" ? ["inset(100% 0 0 0)", "inset(0 0 0 0)"] : [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`];
        document.startViewTransition(paint).ready.then(() => root.animate({ clipPath: clip },
          { duration: m.cls === "cry" ? 900 : 700, easing: "cubic-bezier(.3,.6,.3,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
      } else paint();
      setTimeout(() => { el.remove(); btn.classList.remove(m.cls); root.classList.remove("jolt"); done(); }, 1300);
    }, m.wait);
  };

  // 눈동자들이 마우스(휴대폰은 손가락)를 따라갑니다. 누르면 그 자리에서 멈추고, 다시 누르면 따라갑니다. 빠르게 5번 누르면 기분과 메인 색이 바뀝니다.
  const follow = btn => {
    let on = true, busy = false, moody = false, mx = 0, my = 0, taps = [];
    const eyes = [...btn.querySelectorAll(".ag-look")];
    const look = () => {
      busy = false;
      const box = btn.getBoundingClientRect();
      if (!on || moody || !box.width) return;
      const dx = mx - box.left - box.width / 2, dy = my - box.top - box.height / 2;
      const d = Math.hypot(dx, dy), k = Math.min(1, d / 160), t = Math.atan2(dy, dx);
      for (const g of eyes) {
        // 둘레의 눈은 기울어져 있어 그만큼 되돌려 계산합니다.
        const a = t - (g.dataset.r || 0) * Math.PI / 180, [rx, ry] = "main" in g.dataset ? [24, 7] : [11, 4];
        g.style.transform = `translate(${(Math.cos(a) * rx * k).toFixed(1)}px,${(Math.sin(a) * ry * k).toFixed(1)}px)`;
      }
    };
    const move = e => { mx = e.clientX; my = e.clientY; if (!busy) { busy = true; requestAnimationFrame(look); } };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", move, { passive: true });
    const label = () => { btn.title = on ? "누르면 눈이 멈춥니다" : "누르면 눈이 다시 따라갑니다"; btn.setAttribute("aria-label", "마우스를 따라가는 눈"); btn.setAttribute("aria-pressed", on); };
    btn.addEventListener("click", e => {
      if (moody) return;
      taps = [...taps.filter(t => e.timeStamp - t < 2500), e.timeStamp];
      if (taps.length >= 5) {
        taps = []; moody = on = true; label();
        for (const g of eyes) g.style.transform = "";
        feel(btn, () => { moody = false; });
        return;
      }
      on = !on; label(); if (on && e.detail) move(e);
    });
    label();
  };

  addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-argus]").forEach(n => { n.innerHTML = emblem(false); if (n.tagName === "BUTTON") follow(n); });
    document.getElementById("introAgain")?.addEventListener("click", play);
  });
}
