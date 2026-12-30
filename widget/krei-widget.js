// KREI ARGUS 시세 위젯 (Scriptable용) — 위젯 하나에 품목 하나
// 설치: 아이폰에 Scriptable 앱 → + → 이 내용 전체 붙여 넣기 → 이름 "과수 시세"
// 위젯의 Parameter 칸에 품목 하나를 적으면 그 품목만 크게(값, 전년·평년, 그래프) 보입니다. 예) 사과, 배, 샤인머스캣
// 비워 두거나 쉼표로 여러 개를 적으면 목록으로 보입니다.
const SITE = "https://dusrhc153-lgtm.github.io/KREI-ARGUS/";
const URL = SITE + "data/widget.json";
const UP = new Color("#f04452"), DOWN = new Color("#3182f6"), SUB = Color.dynamic(new Color("#6b7684"), new Color("#9aa4b2"));
const TEXT = Color.dynamic(new Color("#191f28"), new Color("#f2f4f6")), BG = Color.dynamic(Color.white(), new Color("#17171c"));

// 품목 색: 하나 보기 바탕(위, 아래), 목록 줄 바탕(밝을 때, 어두울 때)
const COLORS = { apple: ["#E0344A", "#A80F2C", "#FFE9EC", "#3A1D22"], pear: ["#AD7420", "#7A4C0C", "#FBF1DC", "#352B18"], grape: ["#8450CF", "#4E2896", "#F0E9FC", "#2A2140"], peach: ["#DB516D", "#A92A49", "#FFEBEE", "#3B2027"], mandarin: ["#D66A08", "#A44400", "#FFF0DC", "#3A2814"], sweetpers: ["#CB5510", "#923304", "#FFEADF", "#3A2318"] };
const WHITE = Color.white(), SOFT = new Color("#ffffff", .9);

const fam = config.widgetFamily || "medium";
const lock = fam.startsWith("accessory");
const data = await load();
const picked = pick(data.items, (args.widgetParameter || "").trim());
const pics = {};
if (!lock) for (const x of picked.slice(0, 6)) pics[x.id] ??= await photo(x.id);
// 작은 위젯은 늘 품목 하나, 큰 위젯은 품목을 하나만 적었을 때 하나만
const single = !lock && (picked.length === 1 || fam === "small");
const w = lock ? lockWidget(fam, picked, data) : single ? oneWidget(fam, picked[0], data) : homeWidget(fam, picked, data);
w.url = single || lock ? link(picked[0]) : SITE;
w.refreshAfterDate = new Date(Date.now() + 3 * 3600e3);
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();

async function load() {
  const fm = FileManager.local(), path = fm.joinPath(fm.cacheDirectory(), "krei-widget.json");
  try {
    const r = new Request(URL); r.timeoutInterval = 15;
    const j = await r.loadJSON();
    if (j && j.items) { fm.writeString(path, JSON.stringify(j)); return j; }
  } catch (e) {}
  if (fm.fileExists(path)) { const j = JSON.parse(fm.readString(path)); j.stale = true; return j; }
  return SAMPLE();
}
function pick(items, param) {
  if (!param) return items.filter(x => !x.v);
  const out = [];
  for (const q of param.split(/[,，\n]/).map(s => s.trim()).filter(Boolean)) {
    const n = q.replace(/\s+/g, "");
    const hit = items.find(x => x.name.replace(/\s+/g, "") === n) || items.find(x => x.short.replace(/\s+/g, "") === n)
      || items.find(x => x.name.replace(/\s+/g, "").includes(n));
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.length ? out : items.filter(x => !x.v);
}
function link(x) { return x ? SITE + "index.html#fruit-" + x.id : SITE; }
function won(x) { return x.b ?? Math.round(x.p * (x.box || 1)); }
function unit(x) { return "원/" + (x.u || (x.box ? x.box + "kg" : "kg")); }
async function photo(id) { // 품목 그림은 한 번만 받아 저장
  const fm = FileManager.local(), path = fm.joinPath(fm.cacheDirectory(), `krei-${id}.png`);
  try {
    if (!fm.fileExists(path)) { const r = new Request(`${SITE}assets/fruits/${id}.png`); r.timeoutInterval = 10; fm.writeImage(path, await r.loadImage()); }
    return fm.readImage(path);
  } catch (e) { return null; }
}
function fmt(n) { return n == null ? "–" : Math.round(n).toLocaleString("ko-KR"); }
function arrow(v) { return v == null ? "–" : (v > 0 ? "▲" : v < 0 ? "▼" : "") + Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0) + "%"; }
function tone(v) { return v == null || v === 0 ? SUB : v > 0 ? UP : DOWN; }
function day(s) { return s ? `${+s.slice(5, 7)}.${+s.slice(8)}` : ""; }

function lockWidget(fam, items, data) {
  const w = new ListWidget();
  const a = items[0];
  if (fam === "accessoryInline") {
    w.addText(a ? `${clean(a)} ${fmt(won(a))}원 ${a.nt ? "거래 없음" : "전년" + arrow(a.py)}` : "과수 시세 자료 없음");
    return w;
  }
  const put = (st, t, size, bold, dim) => { const x = st.addText(t); x.font = bold ? Font.boldSystemFont(size) : Font.semiboldSystemFont(size); x.lineLimit = 1; x.minimumScaleFactor = .6; if (dim) x.textOpacity = .75; return x; };
  if (fam === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    for (const [t, f] of [[a ? fruit(a) : "과수", 12], [a ? (won(a) / 10000).toFixed(1) + "만" : "–", 18], [a ? (a.nt ? "거래 없음" : arrow(a.py)) : "", a && a.nt ? 10 : 12]]) { const r = s.addStack(); r.addSpacer(); put(r, t, f, true); r.addSpacer(); }
    return w;
  }
  // 네모 칸. 잠금화면은 한 가지 색이라 크기와 굵기로 구분. 하나면 값을 가장 크게, 여럿이면 세 줄
  if (items.length === 1) {
    const h = w.addStack(); h.centerAlignContent(); put(h, clean(a), 15, true); h.addSpacer(); put(h, data.sample ? "예시" : day(data.updated), 12, false, true);
    const p = w.addStack(); p.bottomAlignContent(); put(p, fmt(won(a)), 30, true); p.addSpacer(3); put(p, unit(a), 12, false, true); p.addSpacer();
    const r = w.addStack(); if (a.nt) { put(r, "거래 없음 · 마지막 값", 14, true); r.addSpacer(); return w; }
    put(r, "전년" + arrow(a.py), 14, true); r.addSpacer(8); put(r, "평년" + arrow(a.pn), 14, true); r.addSpacer();
    return w;
  }
  for (const x of items.slice(0, 3)) {
    const r = w.addStack(); r.centerAlignContent();
    put(r, x.v ? clean(x) : fruit(x), 15, false); r.addSpacer(); put(r, fmt(won(x)), 17, true); r.addSpacer(5);
    const c = r.addStack(); c.size = new Size(44, 0); c.addSpacer(); put(c, x.nt ? "거래 없음" : arrow(x.py), x.nt ? 11 : 14, true);
  }
  return w;
}
function fruit(x) { return ({ apple: "사과", pear: "배", grape: "포도", peach: "복숭아", mandarin: "감귤", sweetpers: "단감" })[x.id] || x.short; }

// 품목 하나: 이름, 큰 값, 전년·평년, 최근 12주 그래프
function oneWidget(fam, x, data) {
  const w = new ListWidget(), small = fam === "small", large = fam === "large" || fam === "extraLarge";
  w.backgroundImage = back(x, small ? 158 : 338, large ? 354 : 158, large ? 170 : 44);
  w.setPadding(small ? 12 : 14, 0, 0, 0);
  const row = () => { const r = w.addStack(); r.setPadding(0, 14, 0, small ? 10 : 14); r.centerAlignContent(); return r; };
  const put = (st, t, size, bold, color) => { const q = st.addText(t); q.font = bold ? Font.boldSystemFont(size) : Font.mediumSystemFont(size); q.textColor = color; q.lineLimit = 1; q.minimumScaleFactor = .6; return q; };
  const h = row(), l = h.addStack(); l.layoutVertically();
  put(l, clean(x), small ? 15 : 19, true, WHITE); put(l, `${x.nt ? "거래 없음" : unit(x)} · ${data.sample ? "예시" : day(data.updated)}${data.stale ? " 저장본" : ""}`, small ? 10 : 13, false, SOFT);
  h.addSpacer();
  const f = small ? 38 : large ? 72 : 50; if (pics[x.id]) h.addImage(pics[x.id]).imageSize = new Size(f, f);
  const b = row(); put(b, fmt(won(x)), small ? 30 : large ? 52 : 38, true, WHITE); b.addSpacer();
  if (small || large) w.addSpacer(3);
  const r = small || large ? row() : b, c = r.addStack();
  c.backgroundColor = WHITE; c.cornerRadius = 8; c.setPadding(2, 7, 2, 7); put(c, "전년 " + arrow(x.py), small ? 11 : 14, true, tone(x.py));
  r.addSpacer(6); put(r, "평년 " + arrow(x.pn), small ? 11 : 14, true, WHITE); if (r !== b) r.addSpacer();
  w.addSpacer();
  return w;
}
// 품목 색 바탕에 최근 12주 그래프를 바닥까지 그린 그림. 휴대폰마다 위젯 크기가 달라 바탕으로 깔아야 꽉 참
function back(x, W, H, h) {
  const c = new DrawContext(), k = COLORS[x.id] || COLORS.apple, n = 48, at = (s, i) => parseInt(s.slice(i, i + 2), 16);
  c.size = new Size(W, H); c.opaque = true; c.respectScreenScale = true;
  for (let i = 0; i < n; i++) {
    c.setFillColor(new Color("#" + [1, 3, 5].map(j => Math.round(at(k[0], j) + (at(k[1], j) - at(k[0], j)) * i / (n - 1)).toString(16).padStart(2, "0")).join("")));
    c.fillRect(new Rect(0, H * i / n, W, H - H * i / n));
  }
  if (x.w && x.w.filter(v => v > 0).length > 1) c.drawImageInRect(spark(x.w, WHITE, W, h, true), new Rect(0, H - h, W, h));
  return c.getImage();
}
// 여러 품목: 한 줄에 하나씩
function homeWidget(fam, items, data) {
  const w = new ListWidget(); w.backgroundColor = BG; w.setPadding(12, 12, 10, 12);
  const large = fam === "large" || fam === "extraLarge", list = items.slice(0, 6);
  const h = w.addStack(); h.centerAlignContent();
  const t = h.addText("KREI ARGUS"); t.font = Font.boldSystemFont(13); t.textColor = TEXT;
  h.addSpacer(); sub(h, asof(data) + " · 전년비", 10);
  w.addSpacer(large ? 8 : 5);
  if (large) { for (const x of list) { line(w, x); w.addSpacer(5); } return w; }
  const g = w.addStack(); g.spacing = 6;
  for (const c of [0, 1]) { const col = g.addStack(); col.layoutVertically(); col.spacing = 4; for (const x of list.filter((_, i) => i % 2 === c)) cell(col, x); }
  w.addSpacer();   return w;
}
function line(w, x) {
  const r = w.addStack(); r.centerAlignContent(); r.spacing = 8; r.url = link(x); tint(r, x, 14, 5);
  if (pics[x.id]) r.addImage(pics[x.id]).imageSize = new Size(36, 36);
  const a = r.addStack(); a.layoutVertically(); a.size = new Size(86, 0);
  const n = a.addText(clean(x)); n.font = Font.semiboldSystemFont(14); n.textColor = TEXT; n.lineLimit = 1; n.minimumScaleFactor = .6;
  sub(a, x.nt ? "거래 없음" : unit(x), 10);
  r.addSpacer();
  if (x.w && x.w.filter(v => v > 0).length > 1) r.addImage(spark(x.w, tone(x.py), 64, 26)).imageSize = new Size(64, 26);
  const b = r.addStack(); b.layoutVertically(); b.size = new Size(72, 0);
  const p = b.addStack(); p.addSpacer(); const pt = p.addText(fmt(won(x))); pt.font = Font.boldSystemFont(17); pt.textColor = TEXT;
  const y = b.addStack(); y.addSpacer(); const c = y.addStack(); c.backgroundColor = x.py ? tone(x.py) : new Color("#6b7684"); c.cornerRadius = 7; c.setPadding(1, 6, 1, 6); const yt = c.addText(arrow(x.py)); yt.font = Font.boldSystemFont(12); yt.textColor = WHITE;
}
function cell(col, x) {
  const r = col.addStack(); r.centerAlignContent(); r.spacing = 5; r.url = link(x); tint(r, x, 9, 2);
  if (pics[x.id]) r.addImage(pics[x.id]).imageSize = new Size(26, 26);
  const l = r.addStack(); l.layoutVertically();
  const a = l.addStack(), n = a.addText(clean(x)); n.font = Font.mediumSystemFont(11); n.textColor = SUB; n.lineLimit = 1; n.minimumScaleFactor = .6;
  const b = l.addStack(); b.centerAlignContent(); const p = b.addText(fmt(won(x))); p.font = Font.boldSystemFont(15); p.textColor = TEXT; p.lineLimit = 1; p.minimumScaleFactor = .7;
  b.addSpacer(); const y = b.addText(x.nt ? "거래 없음" : arrow(x.py)); y.font = Font.semiboldSystemFont(11); y.textColor = tone(x.py); y.lineLimit = 1;
}
function clean(x) { return x.short.replace("·거래 없음", ""); }
function tint(r, x, radius, pad) { const k = COLORS[x.id]; if (k) r.backgroundColor = Color.dynamic(new Color(k[2]), new Color(k[3])); r.cornerRadius = radius; r.setPadding(pad, 7, pad, 8); }
function sub(s, t, f) { const q = s.addText(t); q.font = Font.systemFont(f); q.textColor = SUB; q.lineLimit = 1; return q; }
function asof(d) { return d.sample ? "예시 숫자" : `${day(d.updated)}까지${d.stale ? " · 저장본" : ""}`; }
function spark(v, color, W = 64, H = 26, area = false) {
  v = v.filter(x => x > 0); const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  if (v.length < 2) return ctx.getImage();
  const lo = Math.min(...v), hi = Math.max(...v);
  // area: 왼쪽 끝부터 바닥까지 채우고 끝점을 표시
  const l = area ? 0 : 4, e = area ? 16 : 4, pts = v.map((y, i) => new Point(i * (W - l - e) / (v.length - 1) + l, H - 5 - (hi > lo ? (y - lo) / (hi - lo) : .5) * (H - 12)));
  const curve = (p) => pts.forEach((q, i) => { const o = pts[i - 1], m = o && (o.x + q.x) / 2; if (o) p.addCurve(q, new Point(m, o.y), new Point(m, q.y)); });
  if (area) { const f = new Path(); f.move(new Point(pts[0].x, H)); f.addLine(pts[0]); curve(f); f.addLine(new Point(pts.at(-1).x, H)); f.closeSubpath();
    ctx.addPath(f); ctx.setFillColor(new Color("#ffffff", .2)); ctx.fillPath(); }
  const path = new Path(); path.move(pts[0]); curve(path);
  ctx.addPath(path); ctx.setStrokeColor(color); ctx.setLineWidth(area ? 3 : 2.2); ctx.strokePath();
  if (area) { const z = pts.at(-1); ctx.setFillColor(new Color("#ffffff", .35)); ctx.fillEllipse(new Rect(z.x - 7, z.y - 7, 14, 14)); ctx.setFillColor(color); ctx.fillEllipse(new Rect(z.x - 4, z.y - 4, 8, 8)); }
  return ctx.getImage();
}
function SAMPLE() {
  const m = (id, short, b, box, py, pn) => ({ id, short, name: short, v: "", b, p: b / box, box, u: box + "kg", py, pn, w: [] });
  return { sample: true, updated: null, items: [m("apple", "사과", 65620, 10, -10.4, -3.8), m("pear", "배", 84915, 15, 11.5, 27.5), m("grape", "포도", 38794, 2, 23.1, 30.4),
    m("peach", "복숭아", 39852, 4, 28.3, 37.2), m("mandarin", "감귤", 20375, 5, 1.7, 6.8), m("sweetpers", "단감", 38840, 10, 12.9, 10.3)] };
}
