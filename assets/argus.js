/* ARGUS 상징(가운데 큰 눈 + 품목 6개의 눈)과 인트로 화면.
   - data-argus 가 붙은 칸에는 작은 상징을 그려 넣습니다.
   - 시세 첫 화면을 열 때 인트로를 한 번 보여 줍니다(앱·탭을 새로 열 때마다 한 번, 누르면 건너뜀).
   화면이 그려지기 전에 인트로가 덮이도록 index.html의 <body> 바로 아래에서 부릅니다. */
{
  const FRUITS = ["apple", "pear", "grape", "peach", "mandarin", "sweetpers"];
  const KEY = "argusIntro";
  const HOLD = 3000;       // 인트로가 머무는 시간(ms)
  const HOLD_STILL = 1500; // 움직임 줄이기 설정일 때
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;

  const almond = (w, h) => `M${-w} 0Q0 ${-h * 2} ${w} 0Q0 ${h * 2} ${-w} 0Z`;

  // 바깥 눈 6개: 위에서부터 60도 간격. 눈은 원둘레 방향으로 눕고 과일은 똑바로 섭니다.
  const outer = fruits => FRUITS.map((f, i) => {
    const deg = i * 60, a = (deg - 90) * Math.PI / 180;
    const x = (90 * Math.cos(a)).toFixed(1), y = (90 * Math.sin(a)).toFixed(1);
    const iris = fruits
      ? `<image href="assets/fruits/${f}.png" x="-12.5" y="-12.5" width="25" height="25" transform="rotate(${-deg})"/>`
      : `<circle class="ag-iris" r="8"/>`;
    return `<g transform="translate(${x} ${y}) rotate(${deg})"><g class="ag-lid" style="--i:${i}"><path class="ag-eye" d="${almond(30, 17)}"/>${iris}</g></g>`;
  }).join("");

  const LINES = [
    ["M-127 0H-234L-270 -36H-325", -325, -36],
    ["M-111 63H-204L-240 99H-304", -304, 99],
    ["M111 -63H204L240 -99H304", 304, -99],
    ["M127 0H234L270 36H325", 325, 36],
  ];
  const lines = LINES.map(([d, x, y]) => `<path class="ag-line" pathLength="1" d="${d}"/><circle class="ag-node" cx="${x}" cy="${y}" r="6"/>`).join("");

  const emblem = full => `<svg class="ag" viewBox="${full ? "-335 -132 670 264" : "-132 -132 264 264"}" aria-hidden="true">
    ${full ? lines : ""}<circle class="ag-ring" r="127"/><circle class="ag-orbit" r="104"/>${outer(full)}
    <g class="ag-lid ag-main"><path class="ag-white" d="${almond(76, 42)}"/><g class="ag-gaze"><circle class="ag-irisring" r="33"/><circle class="ag-iris" r="18"/><circle class="ag-glint" cx="-7" cy="-7" r="6"/></g></g></svg>`;

  const play = () => {
    if (document.getElementById("intro")) return;
    const el = document.createElement("div");
    el.id = "intro";
    el.innerHTML = `<div class="in-body">${emblem(true)}
      <p class="in-name">ARGUS</p><p class="in-sys">FRUIT INTELLIGENCE SYSTEM</p><p class="in-ko">과일산업 통합 관측정보 시스템</p>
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

  const onHome = /(\/|index\.html)$/.test(location.pathname) && ["", "#home"].includes(location.hash);
  let seen = false;
  try { seen = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, "1"); } catch (e) {}
  if (onHome && !seen) play();

  addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-argus]").forEach(n => { n.innerHTML = emblem(false); });
    document.getElementById("introAgain")?.addEventListener("click", play);
  });
}
