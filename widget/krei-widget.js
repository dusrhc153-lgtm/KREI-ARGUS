// KREI ARGUS 시세 위젯 (Scriptable용) — 위젯 하나에 품목 하나
// 설치: 아이폰에 Scriptable 앱 → + → 이 내용 전체 붙여 넣기 → 이름 "과수 시세"
// 위젯의 Parameter 칸에 품목 하나를 적으면 그 품목만 크게(값, 전년·평년, 그래프) 보입니다. 예) 사과, 배, 샤인머스캣
// 비워 두거나 쉼표로 여러 개를 적으면 목록으로 보입니다.
const SITE = "https://dusrhc153-lgtm.github.io/KREI-ARGUS/";
const URL = SITE + "data/widget.json";
const UP = new Color("#f04452"), DOWN = new Color("#3182f6"), SUB = Color.dynamic(new Color("#6b7684"), new Color("#9aa4b2"));
const TEXT = Color.dynamic(new Color("#191f28"), new Color("#f2f4f6")), BG = Color.dynamic(Color.white(), new Color("#17171c"));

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
    w.addText(a ? `${a.short} ${fmt(won(a))}원 전년${arrow(a.py)}` : "과수 시세 자료 없음");
    return w;
  }
  if (fam === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    for (const [t, f] of [[a ? a.short.slice(0, 3) : "과수", 10], [a ? (won(a) / 10000).toFixed(1) + "만" : "–", 14], [a ? arrow(a.py) : "", 9]]) {
      const r = s.addStack(); r.addSpacer(); const x = r.addText(t); x.font = Font.semiboldSystemFont(f); x.minimumScaleFactor = .6; r.addSpacer();
    }
    return w;
  }
  // accessoryRectangular: 세 줄
  const head = w.addText(`${data.sample ? "예시" : "가락 " + day(data.updated)} · 원 · 전년비`);
  head.font = Font.mediumSystemFont(10); head.textOpacity = .7;
  for (const x of items.slice(0, 3)) {
    const r = w.addStack(); r.centerAlignContent();
    const n = r.addText(x.short); n.font = Font.mediumSystemFont(13); n.lineLimit = 1; n.minimumScaleFactor = .7;
    r.addSpacer(4);
    const p = r.addText(fmt(won(x))); p.font = Font.boldSystemFont(13);
    r.addSpacer(4);
    const c = r.addText(arrow(x.py)); c.font = Font.systemFont(11);
  }
  return w;
}

// 품목 하나: 이름, 큰 값, 전년·평년, 최근 12주 그래프
function oneWidget(fam, x, data) {
  const w = new ListWidget(); w.backgroundColor = BG; w.setPadding(14, 14, 12, 14);
  const small = fam === "small", large = fam === "large" || fam === "extraLarge";
  const h = w.addStack(); h.centerAlignContent(); h.spacing = 6;
  if (pics[x.id]) h.addImage(pics[x.id]).imageSize = new Size(small ? 22 : 28, small ? 22 : 28);
  const n = h.addText(x.short); n.font = Font.boldSystemFont(small ? 14 : 17); n.textColor = TEXT; n.lineLimit = 1; n.minimumScaleFactor = .6;
  h.addSpacer();
  if (!small) sub(h, asof(data), 11);
  w.addSpacer(small ? 4 : 6);
  const b = w.addStack(); b.bottomAlignContent();
  const p = b.addText(fmt(won(x))); p.font = Font.boldSystemFont(small ? 26 : large ? 44 : 34); p.textColor = TEXT; p.lineLimit = 1; p.minimumScaleFactor = .6;
  b.addSpacer(3); sub(b, unit(x), small ? 10 : 13);
  if (!small) { b.addSpacer(); rates(b, x, 13); }
  w.addSpacer(small ? 2 : 6);
  if (small) { rates(w.addStack(), x, 11); w.addSpacer(4); }
  if (x.w && x.w.filter(v => v > 0).length > 1) {
    const s = small ? [128, 32] : large ? [300, 190] : [300, 44], im = w.addImage(spark(x.w, tone(x.py), ...s, true));
    im.imageSize = new Size(...s); im.centerAlignImage();
  }
  w.addSpacer();
  if (small) sub(w, asof(data), 9);
  return w;
}
// 여러 품목: 한 줄에 하나씩
function homeWidget(fam, items, data) {
  const w = new ListWidget(); w.backgroundColor = BG; w.setPadding(12, 14, 12, 14);
  const large = fam === "large" || fam === "extraLarge", list = items.slice(0, 6);
  const h = w.addStack(); h.centerAlignContent();
  const t = h.addText("KREI ARGUS"); t.font = Font.boldSystemFont(13); t.textColor = TEXT;
  h.addSpacer(); sub(h, asof(data), 10);
  w.addSpacer(large ? 8 : 5);
  if (large) { for (const x of list) { w.addSpacer(); line(w, x); } w.addSpacer(); return w; }
  const g = w.addStack(); g.spacing = 16;
  for (const c of [0, 1]) { const col = g.addStack(); col.layoutVertically(); col.spacing = 5; for (const x of list.filter((_, i) => i % 2 === c)) cell(col, x); }
  w.addSpacer(); sub(w, "이번 주 평균 원 · 전년비", 9);
  return w;
}
function line(w, x) {
  const r = w.addStack(); r.centerAlignContent(); r.spacing = 8; r.url = link(x);
  if (pics[x.id]) r.addImage(pics[x.id]).imageSize = new Size(28, 28);
  const a = r.addStack(); a.layoutVertically(); a.size = new Size(92, 0);
  const n = a.addText(x.short); n.font = Font.semiboldSystemFont(14); n.textColor = TEXT; n.lineLimit = 1; n.minimumScaleFactor = .6;
  sub(a, unit(x), 10);
  r.addSpacer();
  if (x.w && x.w.filter(v => v > 0).length > 1) r.addImage(spark(x.w, tone(x.py), 64, 26)).imageSize = new Size(64, 26);
  const b = r.addStack(); b.layoutVertically(); b.size = new Size(84, 0);
  const p = b.addStack(); p.addSpacer(); const pt = p.addText(fmt(won(x))); pt.font = Font.boldSystemFont(17); pt.textColor = TEXT;
  const y = b.addStack(); y.addSpacer(); const yt = y.addText("전년 " + arrow(x.py)); yt.font = Font.semiboldSystemFont(11); yt.textColor = tone(x.py);
}
function cell(col, x) {
  const r = col.addStack(); r.centerAlignContent(); r.spacing = 4; r.url = link(x);
  if (pics[x.id]) r.addImage(pics[x.id]).imageSize = new Size(18, 18);
  const l = r.addStack(); l.layoutVertically();
  const a = l.addStack(), n = a.addText(x.short); n.font = Font.mediumSystemFont(11); n.textColor = SUB; n.lineLimit = 1; n.minimumScaleFactor = .6;
  const b = l.addStack(); b.centerAlignContent(); const p = b.addText(fmt(won(x))); p.font = Font.boldSystemFont(15); p.textColor = TEXT; p.lineLimit = 1; p.minimumScaleFactor = .7;
  b.addSpacer(); const y = b.addText(arrow(x.py)); y.font = Font.semiboldSystemFont(11); y.textColor = tone(x.py); y.lineLimit = 1;
}
function rates(s, x, f) {
  s.spacing = 6;
  for (const [t, v] of [["전년 ", x.py], ["평년 ", x.pn]]) { const q = s.addText(t + arrow(v)); q.font = Font.semiboldSystemFont(f); q.textColor = tone(v); q.lineLimit = 1; q.minimumScaleFactor = .7; }
}
function sub(s, t, f) { const q = s.addText(t); q.font = Font.systemFont(f); q.textColor = SUB; q.lineLimit = 1; return q; }
function asof(d) { return d.sample ? "예시 숫자" : `${day(d.updated)}까지${d.stale ? " · 저장본" : ""}`; }
function spark(v, color, W = 64, H = 26, area = false) {
  v = v.filter(x => x > 0); const ctx = new DrawContext();
  ctx.size = new Size(W, H); ctx.opaque = false; ctx.respectScreenScale = true;
  if (v.length < 2) return ctx.getImage();
  const lo = Math.min(...v), hi = Math.max(...v);
  const pts = v.map((y, i) => new Point(i * (W - 8) / (v.length - 1) + 4, H - 5 - (hi > lo ? (y - lo) / (hi - lo) : .5) * (H - 10)));
  if (area) { const f = new Path(); f.move(new Point(pts[0].x, H)); for (const p of pts) f.addLine(p); f.addLine(new Point(pts.at(-1).x, H)); f.closeSubpath();
    ctx.addPath(f); ctx.setFillColor(new Color("#" + color.hex.replace("#", "").slice(0, 6), .14)); ctx.fillPath(); }
  const path = new Path(); pts.forEach((p, i) => i ? path.addLine(p) : path.move(p));
  ctx.addPath(path); ctx.setStrokeColor(color); ctx.setLineWidth(area ? 3 : 2); ctx.strokePath();
  if (area) { const e = pts.at(-1); ctx.setFillColor(color); ctx.fillEllipse(new Rect(e.x - 4, e.y - 4, 8, 8)); }
  return ctx.getImage();
}
function SAMPLE() {
  const m = (id, short, b, box, py, pn) => ({ id, short, name: short, v: "", b, p: b / box, box, u: box + "kg", py, pn, w: [] });
  return { sample: true, updated: null, items: [m("apple", "사과", 65620, 10, -10.4, -3.8), m("pear", "배", 84915, 15, 11.5, 27.5), m("grape", "포도", 38794, 2, 23.1, 30.4),
    m("peach", "복숭아", 39852, 4, 28.3, 37.2), m("mandarin", "감귤", 20375, 5, 1.7, 6.8), m("sweetpers", "단감", 38840, 10, 12.9, 10.3)] };
}
