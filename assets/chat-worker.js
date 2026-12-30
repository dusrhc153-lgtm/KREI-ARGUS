/* 아르고스에게 물어보기: 질문을 알아듣고 사이트에 저장된 자료에서 답을 찾는 부분 (화면은 assets/chat.js)
   - 외부 AI나 서버를 부르지 않습니다. 가격 계산은 화면과 같은 assets/calc.js를 그대로 써서 숫자가 같습니다.
   - 화면과 따로 도는 워커라서 여기서 등급·단위를 바꿔도 보고 있는 화면은 바뀌지 않습니다.
   - 알아듣지 못한 말이나 자료가 없는 기간은 짐작하지 않고 그렇다고 답합니다.
   순서: parse(질문 → 품목·품종·기간·등급·항목) → answer(자료 찾기) → {t 제목, s 설명, big, pills, rows, spark, n 덧붙임, go 화면 링크, ask 이어서 물을 말} */
importScripts("calc.js");

const ROOT = "../";
const NAME = Object.fromEntries(FRUITS.map(f => [f[0], f[1]])), IDS = FRUITS.map(f => f[0]), GRADES = ["특", "상", "보통", "하"];
const getJSON = u => fetch(ROOT + u, { cache: "no-cache" }).then(r => { if (!r.ok) throw Error(`${u} ${r.status}`); return r.json(); });

/* ── 말 만들기 ── */
const ALIAS = { "후지": "부사(후지)", "쓰가루": "아오리(쓰가루)", "온주": "온주(조생)" }; // index.html의 ALIAS와 같게
const vn = k => ALIAS[k] || k;
const fmt = (v, d = 0) => v == null || !isFinite(v) ? "–" : v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });
const ton = kg => kg == null ? "–" : fmt(kg / 1000, kg < 1e4 ? 1 : 0) + "톤";
const md = n => `${+ds(n).slice(5, 7)}월 ${+ds(n).slice(8)}일`, ymd = n => `${ds(n).slice(0, 4)}년 ${md(n)}`;
const wd = n => "일월화수목금토"[new Date(n * DAY).getUTCDay()];
const spanTxt = (a, b) => a === b ? `${ymd(a)}(${wd(a)})` : `${ymd(a)} ~ ${ds(a).slice(0, 4) === ds(b).slice(0, 4) ? md(b) : ymd(b)}`;
const itemName = (id, v) => NAME[id] + (v ? " " + vn(v) : " 전체");
// 받침에 맞춰 은/는을 붙임. 괄호 안은 읽지 않음
const eunOf = w => { const c = w.replace(/\([^)]*\)$/, "").trim().charCodeAt(w.replace(/\([^)]*\)$/, "").trim().length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? "은" : "는"; };
const eun = w => w + eunOf(w), quote = L => `'${L.join("', '")}'${eunOf(L.at(-1))}`;

/* ── 자료 받기 ── */
let checked = 0;
const homes = {}, inflight = {}, BK = {};
const kst = () => Math.floor((Date.now() + 9 * 36e5) / DAY);
function clearAll() {
  store = {}; HOME = null; LASTD = "";
  for (const o of [cache, VC, MR, BK, homes, inflight, WX]) for (const k in o) delete o[k];
}
// 자료 목록(meta)과 기준 연도. 10분이 지나면 새 자료가 올라왔는지 다시 확인
async function open(grade) {
  if (!meta || Date.now() - checked > 6e5) {
    const [m, y] = await Promise.all([getJSON("data/price/meta.json"), getJSON("config/view.json").then(j => j.base_year, () => null)]);
    const was = BASEY; setBase(y); checked = Date.now();
    if (meta?.fetched_at !== m.fetched_at || was !== BASEY) clearAll();
    meta = m;
  }
  await useGrade(meta.grades.includes(grade) ? grade : meta.grade_default);
}
// 등급마다 홈 요약이 따로 있음. 요약이 가격 파일이나 기준 연도와 맞지 않으면 쓰지 않고 품목 자료로 직접 계산
async function useGrade(g) {
  st.gsel = g;
  const h = await (homes[g] ??= getJSON(`data/price/_home-${GRADES.indexOf(g)}.json`).catch(() => null));
  const dataY = Math.max(...meta.fruits.map(f => +f.last.slice(0, 4))), ok = h && h.g === g && h.at === meta.fetched_at && h.y === Math.min(BASEY || 9999, dataY);
  HOME = ok ? h : null;
  if (ok) { if (h.lastd > LASTD) LASTD = h.lastd; } else await ensure(IDS);
}
const ensure = ids => Promise.all(ids.filter(id => !store[id]).map(id => inflight[id] ??= getJSON(`data/price/${id}.json`).then(j => setFruit(id, j)).finally(() => delete inflight[id])));

/* ── 질문 알아듣기 ── */
// 흔히 쓰는 다른 이름 → [품목, 자료의 품종 이름]
const SAY = {
  "부사": ["apple", "후지"], "아오리": ["apple", "쓰가루"], "스가루": ["apple", "쓰가루"], "시나노 골드": ["apple", "시나노골드"], "시나노 스위트": ["apple", "시나노스위트"], "로얄 부사": ["apple", "로얄부사"],
  "신고배": ["pear", "신고"], "샤인머스켓": ["grape", "샤인머스캣"], "샤인 머스캣": ["grape", "샤인머스캣"], "샤인 머스켓": ["grape", "샤인머스캣"], "샤인": ["grape", "샤인머스캣"], "샤머": ["grape", "샤인머스캣"],
  "캠벨": ["grape", "캠벨얼리"], "캠밸": ["grape", "캠벨얼리"], "머루포도": ["grape", "MBA"], "머루": ["grape", "MBA"], "엠비에이": ["grape", "MBA"], "m b a": ["grape", "MBA"], "데라웨어": ["grape", "델라웨어"], "천도복숭아": ["peach", "천도"],
  "엘바트": ["peach", "엘버트"], "래드골드": ["peach", "레드골드"], "유명": ["peach", "유명백도"], "엘로드림": ["peach", "옐로드림"], "후레버탑": ["peach", "플레이버탑"], "프레버탑": ["peach", "천도"],
  "천중도백도": ["peach", "천중도"], "천일": ["peach", "천일도"], "차돌이": ["peach", "차돌"], "성백": ["peach", "성백도"],
  "노지감귤": ["mandarin", "온주"], "노지 감귤": ["mandarin", "온주"], "노지귤": ["mandarin", "온주"], "노지": ["mandarin", "온주"], "조생": ["mandarin", "온주"], "하우스감귤": ["mandarin", "하우스"], "하우스귤": ["mandarin", "하우스"], "월동온주": ["mandarin", "비가림"], "월동": ["mandarin", "비가림"],
};
// 보통 말로도 쓰여 품목을 함께 말했을 때만 품종으로 보는 이름
const COMMON = ["유명", "천일", "신선", "올인", "수입", "기타", "조생", "월동", "노지", "하우스"];
const FRUIT_RE = [["sweetpers", /단감|(?<=\s)감(?=\s|은|이|도|의|값)/], ["mandarin", /감귤|밀감|귤/], ["apple", /사과/], ["peach", /복숭아/], ["grape", /포도/],
  ["pear", /(?<=\s)배(?=\s|는|가|를|의|도|만|랑|와|하고|값|시세|거래|반입|물량|품종)/]];
const JOSA = "(?:이랑|랑|으로|로|에서|에는|에|까지|부터|보다|하고|처럼|이나|나|은|는|이|가|을|를|의|도|만|과|와|요|야)";
const TAIL = `(?=\\s|${JOSA}|사과|배|복숭아|포도|감귤|귤|단감|품종|값|가격|시세|물량|반입|거래)`;
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 질문에서 뜻을 다 뽑고 남은 말 가운데 신경 쓰지 않아도 되는 말
const FILLER = {
  test: w => /^(알려|보여|얼마|어때|어떠|어떻|어땠|궁금|말해|찾아|검색|가르|무엇|무슨|어느|어떤|언제|누구|그럼|그러면|그리고|혹시|근데|가락시장|서울|도매|경매|경락|시장|평균|정도|기준|있[어나는던습을었]\S{0,3}$|없[어나는던습을었]\S{0,3}$|했[어나는던습을]|됐[어나는던습을]|나와|나오|나온|들어|들었|왔[어나는던습을]|주세|비교|차이|비해|대비|같은|기간|동안|현황|상황|자료|데이터|정보|숫자|상자|박스|등급|품종|품목|과일|종류|전체|모두|모든|전부|기록|순위|순서|부터|아르고스|안녕|많[이은았]|적[은었]|높[은았]|낮[은았]|올랐|올라|오른|내렸|내려|내린|떨어|상승|하락|증가|감소|늘었|늘어|줄었|줄어|가장|제일|시점|명절|연휴|무렵|즈음|당시|지역|지점|관측|합계|며칠|각각|한번|제발|부탁|괜찮|비싸|비싼|비쌌|저렴|더웠|더운|더위|추웠|추운|추위|내역|요약|간단|자세|인가|입니까|이야|건가|했나|했니)/.test(w)
    || new RegExp(`^(?:뭐|뭔|몇|좀|가락|있|없|했|하|해|해줘|해주세요|되|돼|된|될|됐|왔|온|주|줘|줄|때|날|대|및|또|더|다시|별|거|것|야|요|쯤|총|값|싸|싼|쌌|이|그|저|원|네|응|아|자|맞|순|건|게|걸|이번|간|기록|사이|중|내|안)(?:${JOSA})?$`).test(w),
};

function names() { // [이름, 품목, 품종, 가격표에 있는지] 긴 이름부터
  const out = [], add = (n, id, v, priced) => { if (n.length > 1) out.push([n.toLowerCase(), id, v, priced]); };
  for (const [n, [id, v]] of Object.entries(SAY)) add(n, id, v, true);
  for (const id of IDS) {
    const priced = new Set(HOME ? Object.keys(HOME.fruits[id]?.def || {}) : []);
    for (const r of store[id] ? allRows(id) : []) for (const k in r[3] || {}) priced.add(k);
    for (const k of priced) if (k) add(k, id, k, true);
    const rest = new Set(); for (const r of store[id]?.vol || []) for (const k in r[2]) if (!priced.has(k)) rest.add(k);
    for (const k of rest) add(k, id, k, false);
  }
  return out.sort((a, b) => b[0].length - a[0].length || b[3] - a[3]);
}

const NTH = { 첫: 1, 한: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4, 다섯: 5, 일: 1, 이: 2, 삼: 3, 사: 4 };
const num = x => NTH[x] || +x;
const yy = x => x == null ? null : +x < 100 ? 2000 + +x : +x;

function parse(text, wx = false) {
  let q = ` ${text.normalize("NFC").toLowerCase().replace(/[?!,;:'"“”‘’()[\]·…]/g, " ").replace(/\.(?!\d)/g, " ").replace(/[∼〜–—]/g, "~").replace(/\s+/g, " ").trim()} `;
  const cut = r => { const m = q.match(r); if (m) q = q.slice(0, m.index) + " " + q.slice(m.index + m[0].length); return m; };
  const all = r => { const a = []; for (let m; (m = cut(r));) a.push(m); return a; };
  const o = { fruits: [], items: [], years: [], months: [], grades: [], cmp: [] };
  const Y = baseY(), year = y => { if (!o.years.includes(y)) o.years.push(y); };

  if (!wx) {
    o.perkg = !!cut(/(?<=\s)1?\s*(?:kg|㎏|키로|킬로)\s*당/);
    o.units = all(/(\d+(?:\.\d+)?)\s*(?:kg|㎏|키로|킬로)(?:그램)?(?:\s*당)?/).map(m => +m[1]);
  }
  // "작년보다", "전년 대비": 기간이 아니라 견주는 말
  const VS = "(?:대비|보다|에\\s*비해|(?:이랑|랑|과|와|하고)\\s*비교|비(?=\\s|는|가))";
  for (const m of all(new RegExp(`(전년|작년|지난\\s*해|평년)\\s*(?:동기|동월|같은\\s*(?:기간|주|달|날|시기))?\\s*${VS}`))) o.cmp.push(m[1] === "평년" ? "평년" : "전년");
  if (cut(new RegExp(`(?:전주|지난\\s*주|저번\\s*주)\\s*${VS}`))) { o.cmp.push("앞"); o.cu = "week"; }
  if (cut(new RegExp(`(?:전월|지난\\s*달|저번\\s*달)\\s*${VS}`))) { o.cmp.push("앞"); o.cu = "month"; }
  if (cut(new RegExp(`(?:전일|어제)\\s*${VS}`))) { o.cmp.push("앞"); o.cu = "day"; }
  for (const m of all(/전년(?!도)|평년/)) o.cmp.push(m[0]);

  for (const x of all(/(\d+)\s*년\s*전/)) year(Y - x[1]); // 명절의 "전"보다 먼저

  // 명절
  const h = cut(/추석|한가위|(?<=[\s년해])(?:설날|구정|설)(?=\s|때|에|전|앞|뒤|후|기간|명절|연휴|대목|의|은|이|과|하고)/);
  if (h) {
    o.hol = /추석|한가위/.test(h[0]) ? "추석" : "설";
    const m = cut(/(\d+|한|두|세|네|일|이|삼|사)\s*(주|일)(?:일)?\s*(전|앞|뒤|후)/) || cut(/(?<=\s)(전|앞|직전)\s*(\d+|한|두|세|네)\s*(주|일)/);
    if (m) { const [n, u, d] = /^\D*$/.test(m[1]) && !NTH[m[1]] ? [m[2], m[3], "전"] : [m[1], m[2], m[3]]; o.side = [/전|앞/.test(d) ? "b" : "a", Math.min(60, num(n) * (u === "주" ? 7 : 1))]; }
    else if (cut(/(?<=\s)(?:직전|전|앞|대목)(?=\s|에)/)) o.side = ["b", null];
    else if (cut(/(?<=\s)(?:이후|직후|뒤|후|지나고)(?=\s|에)/)) o.side = ["a", null];
    cut(/때|기간|명절|연휴/);
  }

  // 년산
  for (const m of all(/((?:20)?\d\d)\s*년\s*산/)) { o.crop = true; year(yy(m[1])); }
  // 날짜와 날짜 구간
  const D = "(?:(?:(20\\d\\d|\\d\\d)\\s*년\\s*|(20\\d\\d)[-./])?(\\d{1,2})\\s*(?:월\\s*|[-./])(\\d{1,2})(?!\\d|\\s*월)(?:\\s*일)?)", TO = "\\s*(?:부터|에서|~|-)\\s*";
  let m;
  if ((m = cut(new RegExp(D + TO + "(?:" + D + "|(\\d{1,2})\\s*일)(?:\\s*까지)?")))) {
    if (m[1] || m[2]) year(yy(m[1] || m[2]));
    o.w = { k: "range", a: [+m[3], +m[4]], b: m[9] ? [+m[3], +m[9]] : [+m[7], +m[8]] };
    if (m[5] || m[6]) o.y2 = yy(m[5] || m[6]);
  } else {
    const d = all(new RegExp(D + (wx ? "" : "(?!\\s*(?:kg|배))")));
    if (d.length) { o.w = { k: "day", list: d.map(x => ({ y: yy(x[1] || x[2]), m: +x[3], d: +x[4] })) }; }
  }
  if (!o.w && (m = cut(/(\d{1,2})\s*월?\s*(?:부터|에서|~|-)\s*(\d{1,2})\s*월(?:\s*까지)?/))) o.w = { k: "range", a: [+m[1], 1], b: [+m[2], 0] };
  if (!o.w && (m = cut(/(\d{1,2})\s*월\s*(첫|둘|셋|넷|다섯|[1-5])\s*(?:번?째)?\s*주(?:차)?/))) o.w = { k: "week", m: +m[1], n: num(m[2]) };
  if (!o.w && (m = cut(/(\d{1,2})\s*월\s*(상순|초순|초|중순|하순|말)/))) o.w = { k: "dekad", m: +m[1], i: /상|초/.test(m[2]) ? 0 : m[2] === "중순" ? 1 : 2 };
  if (!o.w && (m = cut(/(20\d\d)[-./](\d{1,2})(?!\d)/))) { year(+m[1]); o.months.push(+m[2]); }
  if (!o.w) o.months.push(...all(/(\d{1,2})\s*월/).map(x => +x[1]));
  if (!o.w && !o.months.length && wx && (m = cut(/봄|여름|가을|겨울/))) o.w = { 봄: { k: "range", a: [3, 1], b: [5, 0] }, 여름: { k: "range", a: [6, 1], b: [8, 0] }, 가을: { k: "range", a: [9, 1], b: [11, 0] }, 겨울: { k: "range", a: [12, 1], b: [2, 0] } }[m[0]];

  // 최근 몇 일·주·달 (표로 보여 줌)
  if ((m = cut(/(?:최근|지난)\s*(\d+)\s*(일|주|개월|달)(?:간|동안|치)?/))) o.trend = { u: { 일: "day", 주: "week" }[m[2]] || "month", n: Math.min(60, +m[1]) };
  if ((m = cut(/최근\s*(\d+)\s*년(?:간|동안|치)?/))) for (let i = 0; i < Math.min(10, +m[1]); i++) year(Y - i);
  // 연도
  if ((m = cut(/(20\d\d|\d\d)\s*년?\s*(?:부터|에서|~|-)\s*(20\d\d|\d\d)\s*년(?:\s*까지)?/) || cut(/(20\d\d)\s*(?:부터|~|-)\s*(20\d\d)/))) for (let y = yy(m[1]); y <= yy(m[2]) && o.years.length < 15; y++) year(y);
  if (cut(/재작년|지지난\s*해/)) year(Y - 2);
  if (cut(/작년|지난\s*해|전년도/)) year(Y - 1);
  if (cut(/올\s*해|금년/)) year(Y);
  for (const x of all(/(20\d\d)\s*(?:년도?)?(?!\d)|(?<!\d)(\d\d)\s*년도?/)) year(yy(x[1] || x[2]));
  if (cut(/연도별|년도별|해마다|매년|연별/)) for (let i = 0; i < 5; i++) year(Y - i);

  // 지금을 기준으로 한 기간
  const rel = (u, k) => { o.rel ??= []; o.rel.push({ u, k }); };
  if (cut(/오늘|금일/)) rel("day", 0);
  if (cut(/그저께|엊그제|그제/)) rel("day", 2);
  if (cut(/어제/)) rel("day", 1);
  if (cut(/이번\s*주|금주/)) rel("week", 0);
  if (cut(/지지난\s*주|저저번\s*주/)) rel("week", 2);
  if (cut(wx ? /지난\s*주|저번\s*주/ : /지난\s*주|저번\s*주|전주/)) rel("week", 1);
  if (cut(/이번\s*달|이달|금월|당월/)) rel("month", 0);
  if (cut(/지난\s*달|저번\s*달|전월/)) rel("month", 1);
  for (const x of all(/(\d+)\s*(일|주일|주|개월|달)\s*전/)) rel({ 일: "day", 주: "week", 주일: "week" }[x[2]] || "month", +x[1]);

  // 묶음
  if (cut(/일별|날짜별|매일/)) o.per = "day"; else if (cut(/주별|주차별|매주/)) o.per = "week"; else if (cut(/월별|매월|매달/)) o.per = "month";
  if (cut(/추이|추세|흐름|변화|동향|그래프|차트/)) o.per ??= "";
  if (cut(/주간/)) o.cu ??= "week"; if (cut(/월간/)) o.cu ??= "month"; if (cut(/일간/)) o.cu ??= "day";
  if (cut(/이맘\s*때|요즘|요새|최근|현재|지금/)) o.now = true;

  if (wx) { o.rest = q; return o; }

  // 등급
  if (cut(/등급별/)) o.grades = [...meta.grades];
  else o.grades = [...all(new RegExp(`(?<=\\s)(특|상|보통|하)\\s*(?:등급|품)|(?<=\\s)(특|상|보통)(?=\\s|${JOSA}\\s)`)).map(x => x[1] || x[2])];

  // 품종 → 품목. 이름이 겹치면(후지 등) 함께 말한 품목 것으로
  const said = FRUIT_RE.filter(([, r]) => r.test(q)).map(x => x[0]);
  const hits = [];
  for (const [n, id, v, priced] of names()) {
    if ((!priced || COMMON.includes(n)) && !said.includes(id)) continue;
    const r = n.length > 2 ? new RegExp(re(n)) : new RegExp(`(?<=\\s)${re(n)}${TAIL}`), at = q.search(r);
    if (at < 0) continue;
    const same = names().filter(x => x[0] === n), pick = same.find(x => said.includes(x[1])) || same.find(x => x[3]) || same[0];
    hits.push([at, pick[1], pick[2]]);
    q = q.replace(r, x => "\u0001".repeat(x.length)); // 말한 순서를 지키려고 길이는 그대로 둠
  }
  for (const [id, r] of FRUIT_RE) {
    const at = q.search(r); if (at < 0) continue;
    q = q.replace(r, x => "\u0001".repeat(x.length));
    if (!hits.some(x => x[1] === id)) hits.push([at, id, null]);
    o.fruits.push(id);
  }
  q = q.replace(/\u0001+/g, " ");
  for (const [, id, v] of hits.sort((a, b) => a[0] - b[0])) if (!o.items.some(x => x.id === id && x.v === v)) o.items.push({ id, v });

  // 무엇을: 가격·반입량, 가장 높은·낮은, 많이 오른·내린
  if (cut(/얼마나\s*(?:들어|나왔|나와|반입|출하|거래|많)\S*/)) o.vol = true;
  if (cut(/반입량|거래량|물량|출하량|반입|출하|거래|몇\s*톤|톤/)) o.vol = true;
  const most = "(?:가장|제일|최고로|역대)\\s*(?:많이\\s*)?";
  if (/역대|지금까지/.test(q)) o.ever = true;
  if (cut(new RegExp(`(?:${most}|많이\\s*)(?:오른|올랐|올라|상승|뛴|뛰)\\S*`)) || (!o.items.some(x => x.v) && cut(/(?:오른|상승한)\s*(?=품목|품종|과일|거|것)/))) o.move = 1;
  else if (cut(new RegExp(`(?:${most}|많이\\s*)(?:내린|내렸|내려|떨어|하락|빠진)\\S*`)) || (!o.items.some(x => x.v) && cut(/(?:내린|떨어진|하락한)\s*(?=품목|품종|과일|거|것)/))) o.move = -1;
  else if (cut(new RegExp(`최고\\s*가격|최고가|최고치|고점|${most}(?:비싼|비싸|비쌌|비쌀|높)\\S*`))) o.ext = 1;
  else if (cut(new RegExp(`최저\\s*가격|최저가|최저치|저점|${most}(?:싼|싸|쌌|쌀|저렴|낮)\\S*`))) o.ext = -1;
  else if (o.vol && cut(/(?:가장|제일|역대)\s*(?:많|적)\S*/)) o.ext = /적/.test(text) ? -1 : 1;
  cut(/역대|지금까지/);
  if (cut(/가격|시세|단가|경락가|얼마\S*/) || /(?<=\s)(값|비싸|비싼|싸|싼|올랐|올라|내렸|내려|떨어졌|상승|하락)/.test(q)) o.price = true;
  if (cut(/품종/)) o.byVar = true;
  if (/(?<=\s)(전체|모든|모두|전부|과일|품목|전\s*품목)/.test(q)) o.whole = true;
  // 남은 말: 뜻을 모르는 것만 추림
  o.unknown = q.split(/\s+/).filter(w => w && !/^[\d~\-./%&+]+$/.test(w) && !FILLER.test(w) && !new RegExp(`^${JOSA}+$`).test(w)).map(w => w.length > 2 ? w.replace(new RegExp(`${JOSA}$`), "") : w);
  o.timed = !!(o.w || o.months.length || o.years.length || o.rel || o.hol || o.trend || o.per != null || o.now);
  return o;
}

/* ── 기간 정하기: 화면과 같은 일·주·월이면 {u,s}, 나머지는 {span:[첫날,끝날], back:k년 전 같은 구간} ── */
const valid = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
const at = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
const eom = (y, m) => at(y, m + 1, 0);
const yearsBack = (n, k) => { const [y, m, d] = ds(n).split("-").map(Number); return Math.min(at(y - k, m, d), eom(y - k, m)); };
const shiftY = ([a, b]) => k => [yearsBack(a, k), b === eom(+ds(b).slice(0, 4), +ds(b).slice(5, 7)) ? eom(+ds(b).slice(0, 4) - k, +ds(b).slice(5, 7)) : yearsBack(b, k)];
class Say extends Error {} // 답 대신 할 말

function periods(o, T, L) {
  const Y = baseY(), out = [], ys = o.years.slice().sort((a, b) => b - a);
  const latest = f => f(Y) <= T ? Y : Y - 1; // 연도를 말하지 않으면 가장 최근에 지난 것
  const push = p => { if (!out.some(x => x.y === p.y && x.u === p.u && x.s === p.s && String(x.span) === String(p.span))) out.push(p); };
  const span = (a, b, name) => { const e = a <= L ? Math.min(b, L) : b, r = [a, e]; push({ span: r, back: shiftY(r), name, cut: e < b }); };
  if (o.w?.k === "day") for (const x of o.w.list) {
    if (!valid(x.m, x.d)) throw new Say(`${x.m}월 ${x.d}일은 없는 날짜입니다.`);
    for (const y of x.y ? [x.y] : ys.length ? ys : [latest(y => at(y, x.m, x.d))]) { const s = at(y, x.m, x.d); if (+ds(s).slice(8) !== x.d) throw new Say(`${y}년 ${x.m}월 ${x.d}일은 없는 날짜입니다.`); push({ u: "day", s }); }
  } else if (o.w) {
    const w = o.w, m0 = w.m || w.a[0];
    if (!valid(m0, 1) || (w.b && !valid(w.b[0], w.b[1] || 1))) throw new Say("달은 1월부터 12월까지로 물어봐 주세요.");
    for (const y of ys.length ? ys : [latest(y => at(y, m0, w.a?.[1] || 1))]) {
      if (w.k === "week") { // 그 달의 몇 번째 주: 목요일이 그 달에 있는 주부터 셈
        let s = bucketStart(at(y, w.m, 1), "week"); if (s + 3 < at(y, w.m, 1)) s += 7;
        s += 7 * (w.n - 1); if (s + 3 > eom(y, w.m)) throw new Say(`${y}년 ${w.m}월에는 ${w.n}번째 주가 없습니다.`);
        push({ u: "week", s });
      } else if (w.k === "dekad") span(at(y, w.m, 1 + 10 * w.i), w.i === 2 ? eom(y, w.m) : at(y, w.m, 10 * (w.i + 1)), `${y}년 ${w.m}월 ${["상순", "중순", "하순"][w.i]}`);
      else {
        const a = at(y, ...w.a), y2 = o.y2 || (w.b[0] < w.a[0] ? y + 1 : y), b = w.b[1] ? at(y2, ...w.b) : eom(y2, w.b[0]);
        if (b < a) throw new Say("기간의 끝이 시작보다 앞섭니다. 날짜를 확인해 주세요.");
        span(a, b, w.b[1] ? "" : `${y}년 ${w.a[0]}월 ~ ${y2 > y ? y2 + "년 " : ""}${w.b[0]}월`);
      }
    }
  } else if (o.months.length) {
    for (const m of o.months) { if (!valid(m, 1)) throw new Say(`${m}월은 없는 달입니다.`); for (const y of ys.length ? ys : [latest(y => at(y, m, 1))]) push({ u: "month", s: at(y, m, 1) }); }
  } else if (o.rel || (o.now && !o.trend && o.per == null)) {
    for (const r of o.rel || [{ u: o.cu || "week", k: 0 }]) {
      let s = r.u === "month" ? at(+ds(T).slice(0, 4), +ds(T).slice(5, 7) - r.k, 1) : bucketStart(T - r.k * (r.u === "week" ? 7 : 1), r.u);
      for (const y of ys.length ? ys : [Y]) { const k = Y - y; push({ u: r.u, s: !k ? s : r.u === "week" ? bucketStart(shift(s, s + 6, "week", k)[0], "week") : yearsBack(s, k), asked: !k && { day: ["오늘", "어제"], week: ["이번 주", "지난주"], month: ["이번 달", "지난달"] }[r.u][r.k] }); }
    }
  } else if (ys.length) for (const y of ys) push({ y });
  return out;
}

/* ── 가격·반입량 찾기 ── */
const novol = (id, a, b) => (store[id].novol || []).some(d => d >= ds(a) && d <= ds(b));
// 가격동향 화면과 같은 기간별 목록. all: 품목 전체 반입량용
function bk(id, v, u, all = false) { return BK[[id, v, u, all, st.gsel, unitTxt(id, v)]] ??= buckets(id, v, u, 1e4, all); }
const upto = p => p.u ? bucketEnd(p.s, p.u) : p.span[1];
const when = (p, e) => p.sub ? `${p.name} (${p.sub})` : p.name ? `${p.name}${p.cut ? ` (${md(p.span[1])}까지)` : ""}` : !p.u ? spanTxt(...p.span) : p.u === "day" ? spanTxt(p.s, p.s) : p.u === "month" ? `${ds(p.s).slice(0, 4)}년 ${+ds(p.s).slice(5, 7)}월${e != null && e < bucketEnd(p.s, "month") ? ` (${+ds(e).slice(8)}일까지)` : ""}` : spanTxt(p.s, p.s + 6);

// 물량은 장이 선 날의 80% 이상을 받은 기간만 답함(비교 화면과 같은 기준). 일부만 받은 달의 합계를 그달 물량으로 보이지 않게
const volOk = (id, a, b) => volOf(id, "", a, b).full;
function vols(id, b, u) { const f = k => volOk(id, ...shift(b.s, b.e, u, k)), ok = volOk(id, b.s, b.e); return { v: ok ? b.v : null, vy: f(1) ? b.vy : null, vn: [1, 2, 3, 4, 5].filter(f).length >= 3 ? b.vn : null, vx: ok && b.vx, days: ok ? 0 : volOf(id, "", b.s, b.e).days }; }

/* 품목·품종 하나, 기간 하나의 값. 가격은 원/kg, 반입량은 kg. 없으면 null
   vol: 품목 전체 반입량(가격을 모르는 날도 물량은 셈) */
function look(id, v, p, vol = false) {
  const box = boxOf(id, v), u = unitTxt(id, v) || box + "kg";
  if (p.u) {
    const L = bk(id, v, p.u, vol && !v), i = L.findIndex(b => b.s === p.s), b = L[i], bf = nextTo(L[i - 1], b, p.u);
    if (b) return { box, u, a: b.s, b: b.e, p: b.p, py: b.py, pn: b.pn, prev: bf?.p ?? null, ...vols(id, b, p.u), vprev: b.partial || !bf ? null : vols(id, bf, p.u).v, partial: b.partial, nt: b.nt, hy: b.hy, hvy: b.hvy, carry: b.nt ? 0 : carried(id, v, b.s, b.e), w: L.slice(Math.max(0, i - 25), i + 1).map(x => x.p) };
    // 가격표에 없는 품종은 물량만
    const e = Math.min(bucketEnd(p.s, p.u), lastDay()), q = e >= p.s ? volOf(id, v, p.s, e) : null;
    return q?.kg ? { box, u, a: p.s, b: e, p: null, v: q.full ? q.kg : null, days: q.full ? 0 : q.days, partial: e < bucketEnd(p.s, p.u) } : null;
  }
  const f = k => { const [a, b] = p.back(k); return p.ok && !p.ok(k) ? null : dayAvg(id, v, a, b); }, g = k => { if (p.ok && !p.ok(k)) return null; const [a, e] = p.back(k), cut = p.span[1] - volEnd(p.span[1]), q = volOf(id, v, a, e - cut); return q.full && evenVol(id, p.span[0], p.span[1] - cut, a, e - cut) ? q.kg : null; };
  const [a, b] = p.span, pr = dayAvg(id, v, a, b), q = volOf(id, v, a, b), five = [1, 2, 3, 4, 5];
  if (pr == null && !q.kg) return null;
  return { box, u, a, b, p: pr, py: f(1), pn: norm3(five.map(f)), prev: null, v: q.full ? q.kg : null, vy: g(1), vn: norm3(five.map(g)), partial: p.cut, days: q.kg && !q.full ? q.days : 0, carry: carried(id, v, a, b) };
}
// 연도나 년산 하나 → 구간. ref: 함께 견주는 해 가운데 가장 늦은 해(진행 중이면 모두 같은 날짜까지, 비교 화면과 같음)
function yearP(id, v, y, crop, ref) {
  const sm = crop ? cropM(id, v) : 1, r = yrSpan(ref, sm), L = lastDay(), sp = r(y), full = dn(`${y + 1}-${p2(sm)}-01`) - 1;
  return { span: sp, back: k => r(y - k), ok: k => cropFull(id, y - k, sm), name: `${y}년${crop ? "산" : ""}`, sub: crop ? spanTxt(...sp) : "", cut: sp[1] < full, year: y, crop, sm, bad: sp[0] > L || !cropFull(id, y, sm) };
}
const NOTE = {
  unit: () => `서울 가락시장 공사 가격표 ${st.gsel} 등급`,
  avg: p => p.u === "day" ? "" : "거래일 가격의 단순 평균",
};
const setOf = (id, v, extra = {}) => ({ vsel: { [id]: v }, usel: { [id + "|" + v]: unitTxt(id, v) }, gsel: st.gsel, ...extra });
// 물은 때가 든 년산으로. to가 있으면(기간별 표) 그 날짜 사이로
const goPrice = (id, v, p, vol) => {
  const s = p.s ?? p.span?.[0] ?? lastDay(), y = cropY(s, cropM(id, v)), a = Math.max(s, daily(id, "", true).n0);
  const tr = p.to || !trendYears(id, v, !!vol).includes(y) ? { k: "date", a: ds(a), b: ds(Math.min(p.to ?? upto(p), lastDay())) } : { k: "crop", y };
  return { t: `${vol ? "반입량" : "가격동향"} 화면에서 보기`, h: `index.html#${vol ? "volume" : "fruit"}-${id}`, set: setOf(id, v, { unit: p.u || "week", tr }) };
};
// 물은 해를 비교 화면에서도 골라 두어 같은 기간으로 계산되게 함
const goYears = (id, v, crop, vol, ys) => ({ t: "연도별 그래프로 보기", h: "index.html#compare", set: { ...setOf(id, v), yv: { f: id, fs: [id] }, yr: ys.length === 1 && ys[0] === cropY(lastDay(), crop ? cropM(id, v) : 1) ? { on: false } : { on: true, ys, n: true }, crop: !!crop, cmp: { p: !vol, v: !!vol, b: vol ? "py" : "pn", u: st.cmpU, r: { k: "all" } } } });
const P = (a, b) => a == null || b == null || !b ? { x: "–" } : { pct: pct(a, b) };

function notesOf(id, v, r) {
  const n = [];
  if (r.nt) n.push(`이 기간에는 ${r.u} 거래가 없습니다. 공사가 이어 올린 마지막 값입니다.`);
  else if (r.carry) n.push(`${r.u} 거래가 없는 날에 공사가 이어 올린 마지막 값이 ${r.carry}일 들어 있습니다.`);
  if (!v && r.p != null) n.push("'전체' 가격은 공사 값이 아니라 품종별 물량으로 가중해 계산한 값입니다.");
  if (r.p == null && !v && !r.volOnly) n.push("'전체' 가격은 거래된 품종의 물량을 모두 알 때만 낼 수 있어 반입량만 찾았습니다. 품종을 말하면 가격을 찾습니다.");
  if (r.p == null && v) n.push(`${eun(vn(v))} 이 기간 공사 가격표에 없어 반입량만 찾았습니다.`);
  if (r.days) n.push(`반입량은 ${r.days}일치만 모여 있어 뺐습니다.`);
  else if (r.v == null) n.push(novol(id, r.a, r.b) ? "이 기간 반입량은 아직 받지 않았습니다." : "이 기간에는 경매 물량이 없습니다.");
  return n;
}

// 품목·품종 하나에 기간 하나: 큰 숫자 하나로 답함
function card(id, v, p, o, lead) {
  const r = look(id, v, p, o.vol && !o.price); if (!r) return null;
  const word = { day: "거래일", week: "주", month: "달" }[p.u], asked = o.vol && !o.price, volFirst = r.p == null || asked, n = notesOf(id, v, asked ? { ...r, p: v ? r.p : null, nt: 0, carry: 0, volOnly: true } : r);
  const base = { t: itemName(id, v) + (volFirst ? " 반입량" : ` ${r.u}`), s: when(p, r.b) + (p.u === "week" && r.partial ? ` · 진행 중(${md(r.b)}까지)` : ""), n: lead ? [lead, ...n] : n };
  if (volFirst) {
    if (r.v == null) return { ...base, p: r.days || novol(id, r.a, r.b) ? `${when(p, r.b)}의 반입량은 ${r.days ? `${r.days}일치만 모여 있어 답하지 않습니다` : "아직 받지 않았습니다"}.` : `${when(p, r.b)}에는 경매 물량이 없습니다.`, n: lead ? [lead] : [] };
    return { ...base, big: [fmt(r.v / 1000, 1), "톤"], pills: [r.vprev != null && [`앞 ${word}`, pct(r.v, r.vprev)], ["전년", pct(r.v, r.vy)], ["평년", pct(r.v, r.vn)], r.v != null && r.hvy != null && ["추석 맞춤 전년", r.hvy]].filter(Boolean),
      d: [`전년 ${ton(r.vy)} · 평년 ${ton(r.vn)}`, "모든 등급과 무게 단위를 합친 가락시장 경매 물량", r.vx && "연초에는 휴장 뒤 첫 장 날짜가 해마다 달라 전년과 비교하지 않았습니다"].filter(Boolean), go: [goPrice(id, v, p, true)] };
  }
  const w = x => x == null ? "–" : fmt(o.perkg ? x : x * r.box) + "원";
  return { ...base, big: [o.perkg ? fmt(r.p) : fmt(r.p * r.box), `원/${o.perkg ? "kg" : r.u}`],
    pills: [p.u && [`앞 ${word}`, pct(r.p, r.prev)], ["전년", pct(r.p, r.py)], ["평년", pct(r.p, r.pn)], r.hy != null && ["추석 맞춤 전년", r.hy]].filter(Boolean),
    d: [`전년 ${w(r.py)} · 평년 ${w(r.pn)}${o.perkg ? "" : ` · kg당 ${fmt(r.p)}원`}`, r.v != null ? `반입량 ${ton(r.v)}${r.vy != null ? ` · 전년 ${ton(r.vy)}` : ""} (모든 등급·단위)` : "", [NOTE.unit(), NOTE.avg(p)].filter(Boolean).join(" · ")].filter(Boolean),
    spark: r.w?.length > 3 ? r.w : null, go: [p.year ? goYears(id, v, p.crop, false, [p.year]) : goPrice(id, v, p)] };
}
const cellP = r => r?.p == null ? { x: "–" } : { x: fmt(r.p * r.box), s: "원/" + r.u };
const HEAD = first => [first, "가격", "전년비", "평년비", "반입량"];
const rowOf = (name, r, sub) => [{ x: name, s: sub }, cellP(r), P(r?.p, r?.py), P(r?.p, r?.pn), { x: ton(r?.v) }];

/* ── 답 찾기 ── */
const EX = ["이번 주 후지 가격", "작년 추석 배 가격", "샤인머스캣 월별 추이", "이번 주 사과 반입량", "가장 많이 오른 품목", "어제 안동 최저기온"];
const LINKS = {
  auction: { t: "경매 결과 보기", h: "index.html#auction" }, data: { t: "자료 내려받기", h: "index.html#data" }, about: { t: "계산 방법 보기", h: "index.html#about" },
  color: { t: "사과 실측 분석 보기", h: "color.html" }, fore: { t: "가격 전망 모형 화면", h: "forecast.html" }, hol: { t: "명절 비교 화면", h: "index.html#holiday" }, weather: { t: "기상 화면에서 보기", h: "weather.html" },
};

function helpAnswer(q, o) {
  const bare = !o.items.length && !o.timed, ask = /뭐|뭔|무엇|뜻|의미|기준|계산|어떻게|설명|방식/;
  if (bare && /^\s*(안녕|하이|반가|hello|hi\b)/i.test(q)) return { p: "안녕하세요, 아르고스입니다. 가락시장 과일 가격과 반입량, 기상 자료에서 찾아 답해 드립니다.", ask: EX };
  if (bare && /고마|감사|수고|잘했/.test(q)) return { p: "언제든 물어보세요." };
  if (bare && /너는?\s*누구|넌\s*누구|이름이?\s*뭐|정체/.test(q)) return { p: "KREI ARGUS의 자료 찾기 도우미입니다. 이 사이트에 저장된 자료만 찾아 답하고, 외부 AI는 쓰지 않습니다.", ask: EX };
  if (bare && /도움|사용법|뭘\s*할|무엇을\s*할|할\s*수\s*있|뭐\s*물어|질문\s*예|어떤\s*질문/.test(q)) return { p: "품목이나 품종에 기간을 붙여 물어보세요. 일·주·월·순·연도·년산·명절, 등급(특·상·보통·하)과 무게(5kg 등)를 알아듣습니다. 반입량, 전년비·평년비, 최고가·최저가, 지역 기온과 강수량도 찾습니다.", ask: EX };
  if (/평년/.test(q) && ask.test(q) && !o.items.length) return { t: "평년", p: "지난 5년의 같은 기간 값 가운데 가장 높은 해와 가장 낮은 해를 뺀 평균입니다. 5년이 안 되면 있는 해의 평균이고, 3년이 안 되면 표시하지 않습니다.", go: [LINKS.about] };
  if (/전년/.test(q) && ask.test(q) && !o.items.length) return { t: "전년", p: "일별은 1년 전 같은 때 앞뒤 3일 평균(반입량은 같은 요일 3주 평균), 주별은 52주 전 같은 주, 월별은 1년 전 같은 달입니다. 진행 중인 기간은 같은 날 수만큼만 비교합니다. 설 무렵은 지난 설에 날짜를 맞춥니다.", go: [LINKS.about] };
  if (/년산/.test(q) && ask.test(q) && !o.items.length && !o.years.length) return { t: "년산", p: `새로 딴 과일이 나오기 시작하는 달부터 이듬해 그 전달까지를 한 해로 묶은 것입니다. 시작 달은 ${IDS.map(id => `${NAME[id]} ${CROP[id].all}월`).join(", ")}이고, 후지·신고는 9월처럼 품종마다 다르기도 합니다.`, go: [LINKS.about] };
  if (/(자료|데이터|시세|업데이트|갱신|수집).*(언제|몇\s*시|며칠|최신|까지\s*(있|야))|언제.*(갱신|업데이트|수집)/.test(q) && !o.items.length && !o.years.length) return { t: "자료 상태", p: `가격과 반입량은 ${ymd(lastDay())}까지 있습니다. 마지막 수집은 ${(meta.collected_at || meta.fetched_at).replace("T", " ").slice(0, 16)}이고, 자료는 ${meta.fruits.map(f => f.first).sort()[0].slice(0, 4)}년부터입니다.`, go: [LINKS.about] };
  if (bare && (o.price || o.vol) && ask.test(q) && !o.move && !o.ext && !/얼마|어때/.test(q)) return { t: o.vol ? "반입량 기준" : "가격 기준", p: o.vol ? "모든 등급과 무게 단위를 합친 가락시장 경매 물량입니다." : "서울시농수산식품공사가 발표하는 등급별 평균가입니다. 주·월 값은 농업관측 월보처럼 거래일 가격을 단순 평균합니다.", go: [LINKS.about] };
  if (/착색률|착색도|착색\s*지도|종경|횡경|과중|실측/.test(q)) return { p: "사과 착색률과 종경·횡경·과중은 사과 실측 분석 화면에서 지역을 골라 볼 수 있습니다.", go: [LINKS.color] };
  if (/엑셀|csv|다운로드|내려\s*받/i.test(q)) return { p: "가격과 반입량은 자료 화면에서 품목과 기간을 골라 엑셀용 파일로 받을 수 있습니다.", go: [LINKS.data] };
  if (/산지|법인|출하자|원산지/.test(q)) return { p: "산지별·법인별 경락가는 여기서 찾지 못합니다. 경매 결과 화면에서 한 건씩 볼 수 있습니다.", go: [LINKS.auction] };
  return null;
}

async function newsAnswer(o) {
  const j = await getJSON("data/news.json").catch(() => null), id = o.items[0]?.id;
  const L = Object.entries(j?.items || {}).filter(([k]) => !id || k === id).flatMap(([, x]) => x).sort((a, b) => a.at < b.at ? 1 : -1).filter((x, i, a) => a.findIndex(y => y.t === x.t) === i).slice(0, 4);
  if (!L.length) return { p: `${id ? NAME[id] + " " : ""}뉴스가 아직 없습니다.` };
  return { t: `${id ? NAME[id] : "과일"} 최신 뉴스`, news: L.map(x => ({ t: x.t, s: `${x.s} · ${+x.at.slice(5, 7)}월 ${+x.at.slice(8, 10)}일`, h: /news\.google\.com/.test(x.u || "") || !/^https?:\/\//.test(x.u || "") ? "https://search.naver.com/search.naver?where=news&sort=1&query=" + encodeURIComponent(x.t) : x.u })) };
}

async function answer(text, ctx) {
  const L = lastDay(), past = BASEY && BASEY < +ds(kst()).slice(0, 4), T = past ? L : Math.max(kst(), L);
  let o = parse(text);
  const wx = /기온|날씨|강수|강우|일조|일사|습도|풍속|바람|서리|폭염|기상|온도|추웠|추운|더웠|더운|생육도일|비\s*(?:가\s*)?(?:왔|온|내렸|얼마)/.test(text);
  if (/언제|며칠|날짜|몇\s*일/.test(text) && o.hol && !o.items.length && !o.ext) {
    const y = o.years.length ? o.years : /내년/.test(text) ? [baseY() + 1] : null, d = y ? HOL[o.hol].find(x => +x.slice(0, 4) === y[0]) : HOL[o.hol].find(x => dn(x) >= T);
    return { a: d ? { t: `${d.slice(0, 4)}년 ${o.hol}`, p: `${spanTxt(dn(d), dn(d))}입니다.${dn(d) > T ? ` ${dn(d) - T}일 남았습니다.` : ""}`, go: [LINKS.hol] } : { p: `${y?.[0] || ""}년 ${o.hol} 날짜는 자료에 없습니다.` }, ctx };
  }
  const h = helpAnswer(text, o); if (h) return { a: h, ctx };
  if (/뉴스|기사|소식/.test(text)) return { a: await newsAnswer(o), ctx };
  if (/예측|전망|예상|예보|내일|모레|다음\s*(?:주|달)|내년|내후년|앞으로|향후|(?:오를|내릴|떨어질|올라갈|내려갈|비싸질|싸질)\s*(?:까|것|거|수)/.test(text))
    return { a: { p: `앞날의 ${wx ? "날씨는" : "가격은"} 답하지 않습니다. 저장된 실제 자료만 찾아 드립니다.${wx ? "" : " 가격 전망 모형 화면은 준비 중입니다."}`, ask: o.items.length ? [`이번 주 ${sayName(o.items[0])} 가격`, `${sayName(o.items[0])} 최근 추이`] : EX.slice(0, 3) }, ctx };
  if (wx || (ctx?.wx && !o.items.length && !o.price && !o.vol && (o.timed || o.unknown.length))) return weather(text, ctx, T);

  // 품목 파일에만 있는 이름(가격표에 없는 품종)까지 알아보려고 한 번 더 읽음
  if (o.unknown.length && o.fruits.length) { await ensure(o.fruits); o = parse(text); }
  // "그럼 배는?", "작년은?": 앞 질문에서 이어받음. 모르는 말이 섞였으면 이어받지 않음
  const last = ctx?.o, used = o.items.length || o.timed || o.price || o.vol || o.grades.length || o.units.length || o.move || o.ext || o.byVar || o.cmp.length || o.perkg;
  if (!used || (!o.items.length && o.unknown.length && !(o.hol || o.move || o.whole))) {
    const w = o.unknown[0];
    return { a: { p: w ? `${w.length < 12 ? quote([w]) + " " : "무슨 말인지 "}제가 가진 자료에서 찾지 못했습니다. 답할 수 있는 품목은 ${Object.values(NAME).join(", ")}입니다.` : "무엇을 찾을지 알아듣지 못했습니다. 이렇게 물어봐 주세요.", ask: EX }, ctx };
  }
  if (o.unknown.length && !o.timed && !o.price && !o.vol && !o.ext && !o.move && !o.byVar && !o.cmp.length && !o.grades.length)
    return { a: { p: `'${o.unknown[0]}'에 대한 자료는 없습니다. ${sayName(o.items[0])}에 대해서는 가격과 반입량을 찾을 수 있습니다.`, ask: [`이번 주 ${sayName(o.items[0])} 가격`, `작년 ${sayName(o.items[0])} 가격`, `${sayName(o.items[0])} 월별 추이`] }, ctx };
  const alone = !o.items.length;
  if (alone && last?.items?.length && !o.whole && !o.move) {
    o.items = last.items; o.fruits = last.items.map(x => x.id);
    if (!o.grades.length) o.grades = last.grades; if (!o.units.length) o.units = last.units;
    if (!o.price && !o.vol) { o.price = last.price; o.vol = last.vol; if (o.timed) o.ext ??= last.ext; }
    if (o.years.length && !o.w && !o.months.length && !o.rel && !o.hol && !o.crop) {
      const no = !last.w && !last.months?.length && !last.years?.length && !last.hol && last.per == null && !last.trend && !last.ext; // 기간을 말하지 않은 질문 뒤면 지금과 같은 때의 작년
      Object.assign(o, { w: last.w, months: last.months || [], rel: last.rel, now: last.now || (no && !last.rel), hol: last.hol, side: last.side, cu: o.cu || last.cu });
    } // "작년은?" → 같은 달·명절의 작년
    if (!o.timed) carryTime(o, last);
  } else if (!alone && last && !o.timed && !o.price && !o.vol && !o.ext && !o.byVar && !o.cmp.length) { carryTime(o, last); o.price = last.price; o.vol = last.vol; }

  if (o.grades.length === 1) await useGrade(o.grades[0]);
  const a = await priceAnswer(o, T, L);
  if (o.unknown.length) (a.n ??= []).unshift(`${quote(o.unknown)} 알아듣지 못해 빼고 찾았습니다.`);
  const { items, grades, units, price, vol, w, months, years, rel, now, hol, side, crop, trend, per, cu, ext } = o;
  return { a, ctx: { o: { items, grades, units, price, vol, w, months, years, rel, now, hol, side, crop, trend, per, cu, ext } } };
}
const carryTime = (o, last) => { for (const k of ["w", "months", "years", "rel", "now", "hol", "side", "crop", "trend", "per", "cu"]) if (last[k] != null) o[k] = last[k]; };
const sayName = x => x.v ? (x.v === "후지" ? "후지" : `${NAME[x.id]} ${x.v}`) : NAME[x.id];

async function priceAnswer(o, T, L) {
  const volOnly = o.vol && !o.price, first = Math.min(...meta.fruits.map(f => dn(f.first)));
  let ps = periods(o, T, L), lead = "";
  // 아직 오지 않았거나 자료가 시작되기 전인 기간
  for (const p of o.hol ? [] : ps) {
    const a = p.y ? dn(`${p.y}-01-01`) : p.u ? p.s : p.span[0], b = p.y ? dn(`${p.y}-12-31`) : upto(p);
    if (a > T) throw new Say(`${p.y ? p.y + "년" : when(p)}은 아직 오지 않은 기간입니다. 자료는 ${ymd(L)}까지 있습니다.`);
    if (b < first) throw new Say(`${p.y ? p.y + "년" : when(p)} 자료는 없습니다. 가락시장 자료는 ${ymd(first)}부터 있습니다.`);
  }
  if (o.items.length) await ensure([...new Set(o.items.map(x => x.id))]);
  if (o.move || (!o.items.length && !o.hol)) return overview(o, ps, T, L);
  if (!o.items.length) throw new Say(`어느 품목의 ${o.hol} 자료를 찾을까요? 예를 들어 '${o.hol} 배 가격'처럼 물어봐 주세요.`);
  // 품종을 말하지 않았으면 가격은 대표 품종(최근 물량이 가장 많은 것), 반입량은 품목 전체
  const items = o.items.map(({ id, v }) => ({ id, v: v ?? (volOnly || (o.whole && !o.byVar) ? "" : mainVar(id)), auto: v == null }));
  // 무게 단위
  for (const { id, v } of items) {
    const have = unitsWith(id, v); if (!o.units.length || volOnly) continue;
    const t = have.find(x => x.kg === o.units[0]);
    if (!t) throw new Say(`${itemName(id, v)} ${o.units[0]}kg 가격 자료는 없습니다. 있는 단위는 ${have.map(x => x.u).join(", ") || "없음"}입니다.`);
    setUnit(id, v, t.u);
  }
  const one = items[0], auto = !volOnly && items.find(x => x.auto && x.v);
  if (o.byVar && items.length === 1) return varieties(one.id, o, ps, L);
  if (o.hol) return holiday(items, o);
  if (o.ext && items.length === 1) return extreme(one, o, ps, volOnly, L);
  const tail = [];
  if (auto && items.length === 1) tail.push(`품종을 말하지 않아 최근 물량이 가장 많은 ${vn(auto.v)} 가격입니다.`);
  // 등급별
  if (o.grades.length > 1 && !volOnly) {
    const p = pick(ps, one, L), rows = [], g0 = st.gsel, q = p.y ? yearP(one.id, one.v, p.y, o.crop, p.y) : p; let r;
    for (const g of o.grades) { st.gsel = g; r = look(one.id, one.v, q); rows.push([{ x: g }, cellP(r), P(r?.p, r?.py), P(r?.p, r?.pn)]); }
    st.gsel = g0;
    return { t: `${itemName(one.id, one.v)} 등급별 가격`, s: when(q, r?.b), rows: { h: ["등급", "가격", "전년비", "평년비"], r: rows }, n: tail, go: [goPrice(one.id, one.v, q)] };
  }
  if ((o.per != null || o.trend) && items.length === 1) return trend(one, o, ps, volOnly, tail, L);
  if (!ps.length) ps = items.length === 1 ? [pick(ps, one, L, o.cu)] : [{ u: o.cu || "week", s: bucketStart(L, o.cu || "week") }];
  const ref = Math.max(...ps.filter(p => p.y).map(p => p.y)), res = (x, p) => p.y ? yearP(x.id, x.v, p.y, o.crop, ref) : p;

  if (items.length === 1 && ps.length === 1) {
    let p = res(one, ps[0]);
    if (p.bad) throw new Say(p.span[0] > L ? `${p.name}은 아직 출하 전입니다.` : `${p.name}은 앞부분 자료가 없어 답할 수 없습니다. 자료는 ${ymd(first)}부터 있습니다.`);
    const end = p.auto && bucketEnd(p.s, p.u) < L ? `이번 ${p.u === "month" ? "달" : "주"} 공사 가격표에는 ${vn(one.v) || NAME[one.id]} ${unitTxt(one.id, one.v)} 값이 없어, 마지막으로 값이 나온 ${p.u === "month" ? "달" : "주"}입니다.` : "";
    let a = card(one.id, one.v, p, o, volOnly || p.u === "day" ? "" : end);
    if (!a && p.u) { // 휴장일이거나 아직 거래가 없는 기간: 가까운 앞 거래를 그렇다고 밝히고 보여 줌
      const near = bk(one.id, one.v, p.u, volOnly && !one.v).filter(b => b.s < p.s).at(-1), gap = near ? p.s - near.s : 1e9;
      const no = `${p.asked ? `${p.asked}(${p.u === "day" ? md(p.s) : p.u === "week" ? md(p.s) + "부터" : when(p)})${eunOf(p.asked)}` : eun(when(p))} ${p.s > L ? "아직 자료가 없습니다" : p.u === "day" ? "거래 자료가 없습니다(휴장일이거나 거래 없음)" : "거래 자료가 없습니다"}.`;
      if (gap <= { day: 10, week: 21, month: 31 }[p.u]) { p = { u: p.u, s: near.s }; a = card(one.id, one.v, p, o, `${no} 가장 가까운 앞 ${{ day: "거래일", week: "주", month: "달" }[p.u]} 값입니다.`); }
      else return { p: `${itemName(one.id, one.v)}: ${no}${near ? ` 그 전 마지막 거래는 ${spanTxt(near.s, Math.min(near.e, L))}입니다.` : ""}`, ask: near ? [`${ymd(near.e)} ${sayName(one)} 가격`] : [`${NAME[one.id]} 품종별 가격`] };
    }
    if (!a) return { p: `${itemName(one.id, one.v)}: ${when(p)}에는 거래 자료가 없습니다.`, ask: [`${NAME[one.id]} 품종별 가격`] };
    a.n.push(...tail);
    a.ask = next(one, p, volOnly);
    return a;
  }
  // 품목이 여럿이거나 기간이 여럿이면 표
  const many = items.length > 1, rows = [], skipped = []; let q0, carry = false, nt = false;
  for (const x of items) for (const p0 of ps) {
    const p = res(x, p0), r = p.bad ? null : look(x.id, x.v, p, volOnly); q0 = p;
    if (p.bad) { skipped.push(p.name); continue; }
    carry ||= !!r?.carry; nt ||= !!r?.nt;
    const name = many ? itemName(x.id, x.v) : when(p, r?.b), sub = many && ps.length > 1 ? when(p, r?.b) : r?.nt ? "거래 없음 · 마지막 값" : "";
    rows.push(volOnly ? [{ x: name, s: sub }, { x: ton(r?.v) }, P(r?.v, r?.vy), P(r?.v, r?.vn)] : rowOf(name, r, sub));
  }
  if (!rows.length) throw new Say(`${skipped.join(", ")}은 앞부분 자료가 없거나 아직 출하 전이라 답할 수 없습니다.`);
  const cut = ps.find(p => p.y) && res(one, { y: ref }).cut;
  return { t: many ? (volOnly ? "반입량 비교" : "가격 비교") : itemName(one.id, one.v) + (volOnly ? " 반입량" : ""), s: [many && ps.length === 1 ? when(q0) : "", volOnly ? "모든 등급·단위 합계" : NOTE.unit()].filter(Boolean).join(" · "),
    rows: { h: volOnly ? [many ? "품목" : "기간", "반입량", "전년비", "평년비"] : HEAD(many ? "품목" : "기간"), r: rows },
    n: [cut && `${ref}년${o.crop ? "산" : ""}이 진행 중이라 모든 해를 같은 날짜(${md(L)})까지만 비교했습니다.`, nt && "'거래 없음'은 공사가 이어 올린 마지막 값입니다.", carry && "거래가 없는 날에 공사가 이어 올린 마지막 값이 들어 있는 기간이 있습니다.", skipped.length && `${skipped.join(", ")}은 앞부분 자료가 없어 뺐습니다.`, many && items.some(x => x.auto && x.v) && "품종을 말하지 않은 품목은 최근 물량이 가장 많은 품종입니다.", ...(many ? [] : tail)].filter(Boolean),
    go: [ps[0].y ? goYears(one.id, one.v, o.crop, volOnly, ps.map(p => p.y)) : goPrice(one.id, one.v, q0, volOnly)] };
}
// 기간을 말하지 않았을 때: 그 품종의 가장 최근 주
const pick = (ps, x, L, u = "week") => { if (ps.length) return ps[0]; const b = bk(x.id, x.v, u, !x.v).at(-1); return { u, s: b ? b.s : bucketStart(L, u), auto: true }; };
function next(x, p, vol) {
  const n = sayName(x), out = [];
  if (p.u !== "month") out.push(`${n} 월별 추이`);
  const k = vol ? "반입량" : "가격", y = p.u && +ds(p.s).slice(0, 4);
  out.push(p.u === "month" ? `${y - 1}년 ${+ds(p.s).slice(5, 7)}월 ${n} ${k}` : p.u && p.s >= lastDay() - 7 ? `작년 이맘때 ${n} ${k}` : `${n} 연도별 ${k}`);
  out.push(vol ? `${n} 가격` : x.v ? `${NAME[x.id]} 품종별 가격` : `${n} 반입량`);
  return out;
}

// 기간별 표와 작은 그래프
function trend(x, o, ps, vol, tail, L) {
  const { id, v } = x, y = ps.length && ps[0].y ? yearP(id, v, ps[0].y, o.crop, ps[0].y) : null, r = y ? y.span : ps.length ? [ps[0].u ? ps[0].s : ps[0].span[0], upto(ps[0])] : null;
  const u = o.trend?.u || o.per || (r ? (r[1] - r[0] > 100 ? "month" : r[1] - r[0] > 27 ? "week" : "day") : "week"), all = bk(id, v, u, vol && !v);
  const list = (r ? all.filter(b => b.e >= r[0] && b.s <= r[1]) : all.slice(-(o.trend?.n || { day: 14, week: 12, month: 12 }[u]))), box = boxOf(id, v), ut = unitTxt(id, v);
  if (!list.length) return { p: `${itemName(id, v)}: 그 기간에는 거래 자료가 없습니다.` };
  const shown = list.slice(-31).map(b => ({ ...b, ...vols(id, b, u) })), lab = b => u === "month" ? `${ds(b.s).slice(2, 4)}년 ${+ds(b.s).slice(5, 7)}월` : `${ds(b.s).slice(2).replaceAll("-", ".")}${u === "week" ? "~" : `(${wd(b.s)})`}`;
  return { t: `${itemName(id, v)} ${{ day: "일별", week: "주별", month: "월별" }[u]} ${vol ? "반입량" : `가격 ${ut}`}`, s: `${spanTxt(shown[0].s, Math.min(shown.at(-1).e, L))} · ${vol ? "모든 등급·단위 합계" : NOTE.unit()}`,
    spark: shown.map(b => vol ? b.v : b.p).filter(z => z != null),
    rows: { h: vol ? ["기간", "반입량", "전년비", "평년비"] : ["기간", "가격(원)", "전년비", "평년비", "반입량"], r: shown.slice().reverse().map(b => vol ? [{ x: lab(b) }, { x: ton(b.v) }, P(b.v, b.vy), P(b.v, b.vn)] : [{ x: lab(b), s: b.nt ? "거래 없음" : b.partial ? "진행 중" : "" }, { x: fmt(b.p * box) }, P(b.p, b.py), P(b.p, b.pn), { x: ton(b.v) }]) },
    n: [shown.some(b => b.nt) && !vol && "'거래 없음'은 공사가 이어 올린 마지막 값입니다.", shown.some(b => b.v == null) && "반입량이 –인 기간은 물량 자료를 아직 다 받지 않았습니다.", list.length > 31 && "가장 최근 31개만 보여 드립니다.", ...tail].filter(Boolean), go: [goPrice(id, v, { u, s: shown[0].s, to: shown.at(-1).e }, vol)] };
}

// 품종별
function varieties(id, o, ps, L) {
  let p = ps[0] || { u: o.cu || "week", s: bucketStart(bk(id, "", o.cu || "week", true).at(-1)?.s ?? L, o.cu || "week") };
  const list = [];
  for (const v of store[id] ? [...new Set([...varsOf(id), ...allRows(id).flatMap(r => Object.keys(r[3] || {}))])] : []) {
    const q = p.y ? yearP(id, v, p.y, o.crop, p.y) : p; if (q.bad) continue;
    const r = look(id, v, q); if (r && r.p != null && !r.nt && v !== "기타") list.push([v, r, q]);
  }
  if (!list.length) return { p: `${NAME[id]}: ${p.y ? p.y + "년" : when(p)}에는 품종별 거래 자료가 없습니다.` };
  const key = o.ext ? x => x[1].p : x => x[1].v ?? -1;
  list.sort((a, b) => (key(b) - key(a)) * (o.ext || 1));
  const top = list.slice(0, 10), q = list[0][2];
  return { t: `${NAME[id]} 품종별 ${o.vol && !o.price ? "반입량과 가격" : "가격"}`, s: `${when(q, list[0][1].b)} · ${NOTE.unit()}`, rows: { h: o.ext ? ["품종", "원/kg", "가격", "전년비"] : HEAD("품종"), r: top.map(([v, r]) => o.ext ? [{ x: vn(v), s: r.carry ? `거래 없는 날 ${r.carry}일 포함` : "" }, { x: fmt(r.p) }, cellP(r), P(r.p, r.py)] : rowOf(vn(v), r, r.carry ? `거래 없는 날 ${r.carry}일 포함` : "")) },
    n: [o.ext ? "무게 단위가 달라 1kg 가격으로 견줬습니다." : "반입량이 많은 순서입니다.", top.some(x => x[1].carry) && "'거래 없는 날'은 공사가 마지막 값을 그대로 이어 올린 날입니다.", list.length > 10 && `${list.length}개 품종 가운데 10개입니다.`].filter(Boolean), go: [{ t: "품종별 그래프로 보기", h: "index.html#variety", set: { vc: { f: id }, gsel: st.gsel } }] };
}

// 품목 전체 훑기, 많이 오른·내린 순
async function overview(o, ps, T, L) {
  const fid = o.items[0]?.id, u = ps[0]?.u || o.cu || "week", home = b => HOME && !store[b]; let p = ps[0] || { u, s: bucketStart(L, u) }, lead = "";
  if (o.ext && !o.whole && !o.byVar && !fid) throw new Say("어느 품목인지 함께 물어봐 주세요. 예: '올해 후지 최고가'");
  if (o.vol && !o.price && !o.move && !o.ext && !fid) return priceAnswer({ ...o, items: IDS.map(id => ({ id, v: null })) }, T, L); // 품목별 전체 반입량
  if (p.y || !p.u) await ensure(IDS);
  else {
    if (p.s > bucketStart(L, u)) { lead = `${p.asked || when(p)}${eunOf(p.asked || when(p))} 아직 자료가 없어 가장 최근 값입니다.`; p = { u, s: bucketStart(L, u) }; }
    if (o.cmp.includes("앞") || p.s !== bucketStart(L, u)) await ensure(IDS);
  }
  const prev = o.cmp.includes("앞"), get = (id, v) => {
    if (p.u && home(id)) { const f = HOME.fruits[id], R = f?.[{ week: "recs", day: "day", month: "month" }[u]]?.[v], b = R?.[st.usel?.[id + "|" + v]] || R?.[f.def[v]]; return b && b.s === p.s ? { ...b, b: b.e } : null; }
    const q = p.y ? yearP(id, v, p.y, o.crop, p.y) : p; return q.bad ? null : look(id, v, q);
  };
  const cand = fid ? varsOf(fid).filter(v => !VCSKIP.includes(v)).map(v => [fid, v]) : o.byVar ? IDS.flatMap(id => (store[id] ? varsOf(id) : HOME.fruits[id]?.vars || []).filter(v => !VCSKIP.includes(v)).map(v => [id, v])) : IDS.map(id => [id, mainVar(id)]);
  let list = cand.map(([id, v]) => ({ id, v, r: get(id, v) }));
  const none = list.filter(x => !x.r || x.r.nt); list = list.filter(x => x.r && !x.r.nt);
  if (!list.length) return { p: `${p.y ? p.y + "년" : when(p)}에는 거래 자료가 없습니다.`, ask: EX.slice(0, 3) };
  const chg = x => pct(x.r.p, prev ? x.r.prev : o.cmp.includes("평년") ? x.r.pn : x.r.py), q = p.y ? yearP(list[0].id, list[0].v, p.y, o.crop, p.y) : p, unit = { day: "거래일", week: "주", month: "달" }[p.u];
  if (o.move) list = list.filter(x => chg(x) != null).sort((a, b) => (chg(b) - chg(a)) * o.move).slice(0, 8);
  else if (o.ext) list.sort((a, b) => (b.r.p - a.r.p) * o.ext).splice(10);
  if (!list.length) return { p: "견줄 지난해 자료가 없습니다." };
  const by = prev ? `앞 ${unit}` : o.cmp.includes("평년") ? "평년" : "전년", nm = x => fid ? vn(x.v) : itemName(x.id, x.v);
  const say = o.move ? (chg(list[0]) * o.move > 0 ? `${by} 같은 기간보다 가장 많이 ${o.move > 0 ? "오른" : "내린"} 것은 ${nm(list[0])}입니다.`.replace(/^앞 (\S+) 같은 기간보다/, "앞 $1보다") : `${by}보다 ${o.move > 0 ? "오른" : "내린"} 것이 없습니다.`) : "";
  return { t: o.move ? `가격이 많이 ${o.move > 0 ? "오른" : "내린"} 순서` : fid ? `${NAME[fid]} 시세` : o.vol && !o.price ? "품목별 대표 품종 반입량" : "품목별 시세", s: `${when(q, list[0].r.b)} · ${NOTE.unit()}`, p: say,
    rows: prev ? { h: ["품목", "가격", `앞 ${unit}`, "전년비"], r: list.map(x => [{ x: nm(x) }, cellP(x.r), P(x.r.p, x.r.prev), P(x.r.p, x.r.py)]) } : { h: HEAD(fid ? "품종" : "품목"), r: list.map(x => rowOf(nm(x), x.r)) },
    n: [lead, !fid && !o.byVar && "품목마다 최근 물량이 가장 많은 품종입니다.", o.ext && "무게 단위가 달라 1kg 가격 순서로 놓았습니다.", !fid && !o.byVar && none.length && `${none.map(x => NAME[x.id]).join(", ")}: 이 기간 거래가 없습니다.`].filter(Boolean),
    go: [{ t: "홈에서 보기", h: "index.html#home", set: { gsel: st.gsel, ...(p.u ? { unit: p.u } : {}) } }], ask: fid ? [] : list.slice(0, 2).map(x => `${sayName(x)} 추이`) };
}

// 명절 앞뒤: 명절 비교 화면과 같은 계산(holYears·holCmp)
function holiday(items, o) {
  const H = { b: 14, a: 14, ...st.hol }, B = o.side?.[0] === "b" ? o.side[1] || H.b : H.b, A = o.side?.[0] === "a" ? o.side[1] || H.a : H.a, sd = o.side?.[0], rows = [], miss = []; let one, carry = false;
  for (const { id, v } of items) {
    const list = holYears(id, v, o.hol, B, A), ys = o.years.length ? o.years.slice().sort((a, b) => b - a) : [Math.max(...list.map(x => x.y))];
    for (const y of ys) {
      const r = list.find(x => x.y === y); if (!r) { miss.push([y, id, v]); continue; }
      const [a, b] = sd === "b" ? [-B, Math.min(-1, r.cap)] : sd === "a" ? [1, r.cap] : [-B, r.cap], avg = x => x ? holAvg(x, a, b) : null, p = avg(r), q = r.vol(a, b), pq = list.find(x => x.y === y - 1)?.vol(a, b);
      if (p == null) { miss.push([y, id, v]); continue; }
      const c = carried(id, v, r.d + a, r.d + b); carry ||= c > 0;
      one = { id, v, y, r, a, b, box: boxOf(id, v), u: unitTxt(id, v), p, py: avg(list.find(x => x.y === y - 1)), pn: holPrev(list, y, avg), v0: q.full ? q.kg : null, vy: pq?.full ? pq.kg : null, c, days: q.kg && !q.full ? q.days : 0 };
      rows.push(rowOf(items.length > 1 ? itemName(id, v) : `${y}년 ${o.hol}`, { ...one, v: one.v0 }, items.length > 1 && ys.length > 1 ? `${y}년` : items.length > 1 ? "" : md(r.d)));
    }
  }
  const m0 = miss[0] && (d => d && dn(d) - B > lastDay() ? `${miss[0][0]}년 ${eun(o.hol)} ${ymd(dn(d))}이라 아직 자료가 없습니다.` : `${miss[0][0] > 0 ? miss[0][0] + "년 " : ""}${o.hol} 무렵 ${itemName(miss[0][1], miss[0][2])} 거래 자료가 없습니다.`)(HOL[o.hol].find(x => +x.slice(0, 4) === miss[0][0]));
  const x0 = items[0], go = { t: "명절 비교 화면에서 보기", h: "index.html#holiday", set: { gsel: st.gsel, usel: { [x0.id + "|" + x0.v]: unitTxt(x0.id, x0.v) }, hol: { n: o.hol, f: x0.id, v: { [x0.id]: x0.v }, b: sd === "a" ? 0 : B, a: sd === "b" ? 0 : A } } };
  if (!rows.length) return { p: m0, ask: [`${o.hol} ${NAME[x0.id]} 가격`, `${NAME[x0.id]} 품종별 가격`].filter(q => o.years.length || !q.startsWith(o.hol)) };
  const win = sd === "b" ? `${o.hol} 앞 ${B}일` : sd === "a" ? `${o.hol} 뒤 ${A}일` : `${o.hol} 앞 ${B}일 ~ 뒤 ${A}일`, auto = items.length === 1 && o.items[0].v == null && x0.v ? `품종을 말하지 않아 최근 물량이 가장 많은 ${vn(x0.v)} 가격입니다.` : "";
  const n = [m0, auto, carry && (rows.length === 1 ? `${one.u} 거래가 없는 날에 공사가 이어 올린 마지막 값이 ${one.c}일 들어 있습니다.` : "거래가 없는 날에 공사가 이어 올린 마지막 값이 들어 있는 해가 있습니다.")].filter(Boolean);
  if (rows.length > 1) return { t: items.length > 1 ? `${o.hol} 가격 비교` : `${itemName(x0.id, x0.v)} ${o.hol} 가격`, s: `${win} 평균 · ${NOTE.unit()}`, rows: { h: HEAD(items.length > 1 ? "품목" : "명절"), r: rows }, n, go: [go] };
  const w = x => x == null ? "–" : fmt(x * one.box) + "원", tonnes = o.vol && !o.price;
  if (tonnes && one.v0 === 0) return { t: `${itemName(one.id, one.v)} 반입량`, p: `${one.y}년 ${win}에는 거래가 없었습니다.`, go: [go] };
  if (tonnes && one.v0 == null) return { t: `${itemName(one.id, one.v)} 반입량`, p: `${one.y}년 ${win}의 반입량은 ${one.days ? one.days + "일치만 모여 있어" : "자료가 없어"} 답하지 않습니다.`, go: [go] };
  return { t: `${itemName(one.id, one.v)}${tonnes ? " 반입량" : " " + one.u}`, s: `${one.y}년 ${o.hol}(${md(one.r.d)}) · ${spanTxt(one.r.d + one.a, one.r.d + one.b)}`, big: tonnes ? [fmt(one.v0 / 1000, 1), "톤"] : [fmt(one.p * one.box), "원/" + one.u],
    pills: tonnes ? [[`전년 ${o.hol}`, pct(one.v0, one.vy)]] : [[`전년 ${o.hol}`, pct(one.p, one.py)], ["평년", pct(one.p, one.pn)]],
    d: tonnes ? [win + " 합계"] : [`전년 ${o.hol} ${w(one.py)} · 평년 ${w(one.pn)}`, one.v0 != null ? `반입량 ${ton(one.v0)} (모든 등급·단위)` : "", `${win}의 거래일 단순 평균 · ${NOTE.unit()}`].filter(Boolean), n, go: [go], ask: [...(sd ? [] : [`${sayName(x0)} ${o.hol} 1주 전 가격`]), `최근 5년 ${o.hol} ${sayName(x0)} 가격`] };
}

// 가장 높은·낮은 날. 거래 없이 이어 올린 값은 뺌
function extreme({ id, v }, o, ps, vol, L) {
  const D = daily(id, v), r = o.ever ? [D.n0, L] : !ps.length ? yrSpan(baseY())(baseY()) : ps[0].y ? yearP(id, v, ps[0].y, o.crop, ps[0].y).span : [ps[0].u ? ps[0].s : ps[0].span[0], Math.min(upto(ps[0]), L)];
  const from = ds(r[0]), to = ds(r[1]), nov = new Set(store[id].novol || []), box = boxOf(id, v), u = unitTxt(id, v);
  const L0 = vol ? (store[id].vol || []).filter(x => x[0] >= from && x[0] <= to).map(x => [x[0], v ? x[2]?.[v] || 0 : x[1]]).filter(x => x[1] > 0)
    : rowsOf(id, v).filter(x => x[0] >= from && x[0] <= to).map(x => { const c = v ? x[3]?.[v] : hasAll(x) ? [x[1], x[2]] : null; return c && !(c[2] && !nov.has(x[0])) ? [x[0], c[1] / c[0], nov.has(x[0]) ? null : c[0]] : null; }).filter(Boolean);
  if (!L0.length) return { p: `${itemName(id, v)}: ${spanTxt(...r)}에는 거래 자료가 없습니다.` };
  const top = L0.slice().sort((a, b) => (b[1] - a[1]) * o.ext || (a[0] < b[0] ? 1 : -1)).slice(0, 5), f = x => vol ? ton(x) : fmt(x * box) + "원", hi = o.ext > 0;
  return { t: `${itemName(id, v)} ${vol ? (hi ? "거래가 가장 많은 날" : "거래가 가장 적은 날") : hi ? "최고가" : "최저가"}`, s: spanTxt(...r), big: vol ? [fmt(top[0][1] / 1000, 1), "톤"] : [fmt(top[0][1] * box), "원/" + u], p: `${spanTxt(dn(top[0][0]), dn(top[0][0]))}입니다.`,
    rows: { h: vol ? ["날짜", "반입량"] : ["날짜", `가격(${u})`, `${u} 물량`], r: top.map(x => { return [{ x: ymd(dn(x[0])) }, { x: f(x[1]) }, ...(vol ? [] : [{ x: ton(x[2]) }])]; }) },
    n: [vol && !volOk(id, r[0], r[1]) && `이 기간은 물량 자료를 다 받지 못해, 받은 ${L0.length}일 가운데서 찾았습니다.`, vol ? "모든 등급과 무게 단위를 합친 물량입니다." : `${NOTE.unit()} 하루 가격이고, 거래가 없는 날 이어 올린 값은 뺐습니다.`, !vol && top.some(x => nov.has(x[0])) && "물량이 –인 날은 물량 자료를 아직 받지 않아 실제로 거래됐는지 확인하지 못했습니다.", !vol && o.items[0].v == null && v && `품종을 말하지 않아 최근 물량이 가장 많은 ${vn(v)} 가격입니다.`].filter(Boolean), go: [goPrice(id, v, { u: "day", s: Math.max(r[0], L - 364) })] };
}

/* ── 기상: 기상 화면(weather.html)과 같은 계산. 강수·일조·일사는 합계, 나머지는 평균 ── */
const WX = {};
const WI = {
  tavg: ["평균기온", "℃", "mean"], tmax: ["최고기온", "℃", "mean"], tmin: ["최저기온", "℃", "mean"], rain: ["강수량", "mm", "sum"], sunshine: ["일조시간", "시간", "sum", 1], solar: ["일사량", "MJ/㎡", "sum", 1],
  rh: ["평균습도", "%", "mean"], ws: ["평균풍속", "m/s", "mean"], gdd5: ["생육도일(5℃)", "℃·일", "sum"], frost: ["서리 위험일(최저 0℃ 이하)", "일", "sum"], hot: ["폭염일(최고 33℃ 이상)", "일", "sum"],
};
const WSAY = [["frost", /서리\S*/], ["hot", /폭염\S*/], ["gdd5", /생육도일/], ["tmin", /최저\s*(?:기온|온도)/], ["tmax", /최고\s*(?:기온|온도)/], ["tavg", /평균\s*(?:기온|온도)/], ["rain", /강수량?|강우량?|비\s*(?:가\s*)?(?:왔|온|내렸|얼마)\S*/], ["sunshine", /일조\S*/], ["solar", /일사\S*/], ["rh", /습도/], ["ws", /풍속|바람/]];
const wxRow = c => { c.gdd5 = c.tavg == null ? null : Math.max(0, c.tavg - 5); c.frost = c.tmin == null ? null : +(c.tmin <= 0); c.hot = c.tmax == null ? null : +(c.tmax >= 33); return c; };
// year_files_from 앞은 <지점>.csv 한 파일, 그 뒤는 <연도>/<지점>.csv (weather.html readRows와 같음)
const wxRows = key => WX[key] ??= (async () => {
  const S = WX.st ??= await getJSON("data/weather/stations.json"), [net, id] = key.split(":"), m = S[net]?.[id] || {}, from = S.year_files_from || 9999, y0 = +(m.first || "0").slice(0, 4), y1 = +(m.last || "0").slice(0, 4), urls = [];
  if (y0 < from) urls.push(`${id}.csv`);
  for (let y = Math.max(y0, from); y <= y1; y++) urls.push(`${y}/${id}.csv`);
  const parts = await Promise.all(urls.map(async u => {
    const r = await fetch(`${ROOT}data/weather/${net}/${u}`, { cache: "no-cache" }); if (r.status === 404) return null; if (!r.ok) throw Error(key);
    const [head, ...L] = (await r.text()).trim().split(/\r?\n/).map(l => l.split(","));
    return L.map(c => { const o = {}; head.forEach((h, i) => { o[h] = !i ? c[0] : c[i] === "" || c[i] === undefined ? null : +c[i]; }); return wxRow(o); });
  }));
  if (parts.every(p => !p)) throw Error(key);
  return parts.flatMap(p => p || []);
})().catch(e => { delete WX[key]; throw e; });
const wxVal = (rows, it, [a, b]) => { const f = ds(a), t = ds(b), x = rows.filter(r => r.date >= f && r.date <= t && r[it] != null).map(r => r[it]), s = x.reduce((p, c) => p + c, 0); return { n: x.length, v: x.length ? WI[it][2] === "sum" ? s : s / x.length : null }; };
function wxNorm(rows, it, [a, b]) { // 자료가 80% 이상 있는 지난 해들의 평균
  const x = [], need = (b - a + 1) * .8; for (let k = 1; k <= 30 && yearsBack(a, k) >= dn(rows[0].date) - 366; k++) { const r = wxVal(rows, it, [yearsBack(a, k), yearsBack(b, k)]); if (r.n >= need && r.v != null) x.push(r.v); }
  return x.length ? [x.reduce((p, c) => p + c, 0) / x.length, x.length] : [null, 0];
}
async function weather(text, ctx, T) {
  const S = WX.st ??= await getJSON("data/weather/stations.json"), o = parse(text, true), last = ctx?.wx;
  let q = o.rest; const its = [];
  for (const [k, r] of WSAY) if (r.test(q)) { its.push(k); q = q.replace(r, " "); }
  const cold = /추웠|추운|추위/.test(q), heat = /더웠|더운|더위/.test(q); let ext = /(가장|제일|최고로|역대)/.test(q) || (/언제/.test(q) && its.length) ? (cold || /낮|적/.test(q) || (its[0] === "tmin" && !/높/.test(q)) ? -1 : 1) : 0;
  if (!its.length && !ext && !cold && !heat && last?.ext && !/날씨|기상/.test(text)) ext = last.ext;
  if (!its.length && (cold || heat)) its.push(cold ? "tmin" : "tmax");
  if (!its.length && /기온|온도/.test(q)) its.push("tavg", "tmax", "tmin");
  q = q.replace(/기온|온도|날씨|기상\S*/g, " ");
  // 지점: 종관을 먼저, 없으면 방재
  const clean = n => n.replace(/\(.*$|\s*\*$/g, "").trim(), find = w => { for (const net of ["asos", "aws"]) { const L = Object.entries(S[net]).filter(([id]) => net !== "asos" || +id >= 90).map(([id, m]) => [net + ":" + id, clean(m.name), m]); const x = L.find(x => x[1] === w) || L.find(x => x[1].replace(/[시군]$/, "") === w.replace(/[시군]$/, "") && w.length > 1); if (x) return x; } return null; };
  const sts = [], bad = [];
  for (const w of q.split(/\s+/)) { if (!w || /^[\d~\-./%]+$/.test(w)) continue; const s = find(w) || (w.length > 2 && find(w.replace(new RegExp(`${JOSA}$`), ""))); if (s) { if (!sts.some(x => x[0] === s[0])) sts.push(s); } else if (!FILLER.test(w) && !new RegExp(`^${JOSA}+$`).test(w)) bad.push(w); }
  if (bad.length && !sts.length) return { a: { p: `'${bad[0]}' 관측 지점을 찾지 못했습니다. 시·군 이름으로 물어봐 주세요.`, ask: ["어제 안동 최저기온", "지난달 청송 강수량", "올해 4월 나주 서리"] }, ctx };
  if (!sts.length && last) sts.push(...last.sts);
  if (!sts.length) return { a: { p: "어느 지역인지 함께 물어봐 주세요. 종관·방재 관측 지점 이름을 알아듣습니다.", ask: ["어제 안동 최저기온", "지난달 청송 강수량", "작년 여름 의성 폭염일"] }, ctx };
  const items = its.length ? its : last?.its?.length && !sts.length ? last.its : last && !/날씨|기상/.test(text) && last.its?.length ? last.its : ["tavg", "tmax", "tmin", "rain", "sunshine"];
  const L = Math.min(BASEY ? dn(BASEY + "-12-31") : 1e9, Math.max(...sts.map(s => dn(s[2].last))));
  const hasT = o.w || o.months.length || o.years.length || o.rel || o.now; if (!hasT && last) carryTime(o, last.o); else if (last && o.years.length && !o.w && !o.months.length && !o.rel) Object.assign(o, { w: last.o.w, months: last.o.months, rel: last.o.rel });
  let ps = o.trend ? [{ span: [L - (o.trend.u === "day" ? o.trend.n : o.trend.u === "week" ? 7 * o.trend.n : 30 * o.trend.n) + 1, L] }] : periods(o, T, L), lead = "";
  if (!ps.length) ps = [ext ? { y: +ds(L).slice(0, 4) } : { u: "day", s: L }];
  const p = ps[0], y0 = p.y && [at(p.y, 1, 1), at(p.y, 12, 31)]; let r = y0 || (p.u ? [p.s, bucketEnd(p.s, p.u)] : p.span);
  if (r[0] > L) { if (r[0] > T) throw new Say("아직 오지 않은 날의 날씨는 답하지 않습니다. 저장된 관측 자료만 찾아 드립니다."); lead = `${p.asked || md(r[0])} 관측 자료는 아직 없어 가장 최근 날짜입니다.`; r = [L, L]; }
  const cutOff = r[1] > L; if (cutOff) r = [r[0], L];
  const label = (p.y && !lead ? `${p.y}년${cutOff ? ` (${md(L)}까지)` : ""}` : p.name && !lead ? p.name : spanTxt(...r)), f1 = (v, it) => v == null ? "–" : fmt(v, /frost|hot/.test(it) && Number.isInteger(v) ? 0 : 1), data = await Promise.all(sts.map(s => wxRows(s[0])));
  const net = s => s[0].startsWith("asos") ? "종관" : "방재", ctx2 = { wx: { sts, its: items, ext, o: { w: o.w, months: o.months, years: o.years, rel: o.rel, now: o.now, trend: o.trend } } }, n = [lead, bad.length && `${quote(bad)} 알아듣지 못해 빼고 찾았습니다.`, ps.length > 1 && `여러 기간 가운데 ${label}만 찾았습니다.`].filter(Boolean);
  const go = [LINKS.weather];
  if (ext) {
    const it = items[0], sum = WI[it][2] === "sum", all = data[0].filter(x => x.date >= ds(r[0]) && x.date <= ds(r[1]) && x[it] != null).sort((a, b) => (b[it] - a[it]) * ext || (a.date < b.date ? 1 : -1)).slice(0, 5);
    if (!all.length || /frost|hot|gdd5/.test(it)) return { a: { p: `${sts[0][1]}: ${label} ${WI[it][0]}${all.length ? "은 날짜별 순위를 내지 않습니다." : " 자료가 없습니다."}`, go }, ctx: ctx2 };
    return { a: { t: `${sts[0][1]} ${WI[it][0]} 가장 ${ext > 0 ? (sum ? "많은" : "높은") : sum ? "적은" : "낮은"} 날`, s: `${label} · ${net(sts[0])} 관측`, big: [f1(all[0][it], it), WI[it][1]], p: `${spanTxt(dn(all[0].date), dn(all[0].date))}입니다.`, rows: { h: ["날짜", WI[it][0]], r: all.map(x => [{ x: ymd(dn(x.date)) }, { x: f1(x[it], it) + WI[it][1] }]) }, n, go }, ctx: ctx2 };
  }
  const rows = [], prev = [yearsBack(r[0], 1), yearsBack(r[1], 1)]; let short = false;
  sts.forEach((s, i) => { for (const it of items) { if (WI[it][3] && !s[0].startsWith("asos")) continue; const c = wxVal(data[i], it, r), y = wxVal(data[i], it, prev), [nv, ny] = wxNorm(data[i], it, r); if (c.n && c.n < r[1] - r[0] + 1) short = true; rows.push([{ x: sts.length > 1 ? s[1] : WI[it][0], s: sts.length > 1 ? WI[it][0] : "" }, { x: f1(c.v, it), s: c.v == null ? "" : WI[it][1] }, { x: f1(y.v, it) }, { x: f1(nv, it), s: ny ? ny + "년 평균" : "" }]); } });
  const none = !rows.some(x => x[1].x !== "–");
  if (none) return { a: { p: `${sts.map(s => s[1]).join(", ")}: ${label}의 ${items.map(i => WI[i][0]).join(", ")} 자료가 없습니다.`, n, go }, ctx: ctx2 };
  return { a: { t: `${sts.map(s => s[1]).join(", ")} 관측 자료`, s: `${label} · ${[...new Set(sts.map(net))].join("·")} 관측`, rows: { h: ["항목", "값", "전년", "평년"], r: rows }, n: [...n, r[0] !== r[1] && "기온·습도·풍속은 하루 값의 평균, 나머지는 합계입니다.", short && "관측이 빠진 날이 있습니다."].filter(Boolean), go, ask: sts.length === 1 && r[0] === r[1] ? [`지난달 ${sts[0][1]} 날씨`, `올해 ${sts[0][1]} 가장 추웠던 날`] : [] }, ctx: ctx2 };
}

/* ── 화면에서 온 질문 받기. set: 보는 사람이 화면에서 고른 등급·무게 단위·명절 기간 ── */
async function ask({ q, ctx, set }) {
  try {
    await open(set?.gsel);
    st.usel = { ...set?.usel }; st.cmpU = set?.cmpU || "week"; st.hol = { b: set?.hol?.b ?? 14, a: set?.hol?.a ?? 14 };
    const r = await answer(q, ctx);
    return r;
  } catch (e) {
    if (e instanceof Say) return { a: { p: e.message }, ctx };
    console.error(e);
    return { a: { p: e instanceof TypeError && !/fetch|network|load/i.test(e.message) ? "이 질문은 처리하지 못했습니다. 조금 다르게 물어봐 주세요." : "자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 물어봐 주세요.", err: true }, ctx };
  }
}
let queue = Promise.resolve(); // 등급·단위를 함께 쓰므로 한 번에 하나씩
onmessage = e => { queue = queue.then(() => ask(e.data)).then(r => postMessage({ id: e.data.id, ...r })); };
