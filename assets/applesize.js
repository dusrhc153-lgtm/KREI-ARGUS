/* 사과 크기·무게 실측(종경·횡경·과중): 엑셀을 시군구 평균으로 바꾸고, 화면에 보일 지역 값을 고릅니다.
   사과 실측 분석 화면(color.html)과 관리자 메뉴(assets/admin.js)가 함께 씁니다. colormap.js를 먼저 불러야 합니다.
   엑셀에는 번지까지 있는 주소가 들어 있습니다. 저장소가 공개라 농가 위치가 드러나지 않도록 주소는 결과에 넣지 마세요.
   누구나 보는 파일에는 시·도 평균(regions)만 두고, 시군구 평균(places)은 관리자 비밀번호로 잠가 올립니다(assets/lock.js).
   착색률(사진)과는 측정 방식이 다르므로 둘을 섞어 계산하지 않습니다. */
{
  const { REGIONS, norm, sets, findSet } = window.FDColor;
  // min~max: 사과 한 개로 볼 수 있는 평균값의 범위. 벗어나면 합계를 평균으로 잘못 올린 것으로 봅니다
  const FIELDS = [
    { k: "h", name: "종경", unit: "mm", digits: 1, min: 40, max: 120 },
    { k: "w", name: "횡경", unit: "mm", digits: 1, min: 40, max: 130 },
    { k: "g", name: "과중", unit: "g", digits: 0, min: 60, max: 800 },
  ];
  const FIRST = 2025;
  const METRO = { 서울: "gyeonggi", 인천: "gyeonggi", 세종: "chungnam", 대전: "chungnam", 대구: "gyeongbuk", 부산: "gyeongnam", 울산: "gyeongnam", 광주: "jeonnam" };
  const byName = Object.fromEntries(REGIONS.flatMap(r => [r.name, ...r.old].map(n => [n, r.id])));
  const number = v => typeof v === "number" ? v : /\d/.test(v ?? "") ? Number(String(v).replace(/[,\s]/g, "")) : NaN; // #DIV/0! 같은 오류 칸도 NaN
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const round = x => Math.round(x * 1e4) / 1e4; // 소수 둘째 자리에서 미리 자르면 화면의 첫째 자리가 두 번 반올림되어 엑셀과 0.1 어긋남

  // "경상남도 거창군 …" → { region: "gyeongnam", name: "거창군" }. 읍·면 아래는 버립니다
  function placeOf(address) {
    const [sido = "", a = "", b = ""] = String(address ?? "").trim().split(/\s+/);
    const metro = /^(서울|인천|세종|대전|대구|부산|울산|광주)(특별시|광역시|특별자치시|시)?$/.exec(sido)?.[1];
    const region = metro ? METRO[metro] : byName[norm(sido)];
    if (!region) return null;
    if (metro === "세종") return { region, name: "세종특별자치시" };
    // "전남광주통합특별시 광주광역시 북구"처럼 한 번 더 적힌 광역시는 건너뜁니다
    const city = /^[가-힣]+(특별시|광역시)$/.test(a) ? b : a;
    if (!/^[가-힣]{1,8}(시|군|구)$/.test(city)) return null;
    return { region, name: metro && city.endsWith("구") ? `${metro} ${city}` : city };
  }

  /* sheets: [[시트 이름, [[칸, …], …]], …], each: 주소마다 잰 개수(모두 같을 때만, 없으면 0)
     읽는 형식: "필지주소, 종경(mm), 횡경(mm), 과중(g)" 평균표, 피벗의 "평균 : 종경(mm)" 또는 "합계 : 종경(mm)" + 개수 열 */
  function aggregate(sheets, each) {
    let head, body, top;
    for (const [, rows] of sheets) {
      const i = rows.slice(0, 20).findIndex(r => FIELDS.every(f => r.some(c => norm(c).includes(f.name))));
      if (i >= 0) { head = rows[i].map(norm); body = rows.slice(i + 1); top = i + 2; break; }
    }
    if (!head) throw new Error("종경, 횡경, 과중 열이 있는 표를 찾지 못했습니다. 첫 줄에 '필지주소, 종경(mm), 횡경(mm), 과중(g)'이 있는지 확인해 주세요");
    // 평균 열과 합계 열이 함께 있으면 평균 열을 씁니다. '개수 : 종경'은 값이 아니라 개수입니다
    const isCount = h => /^개수|^(사과|조사|측정)?(개수|과수)(\(개\))?$/.test(h), cnt = head.findIndex(isCount);
    const cols = FIELDS.map(f => { const all = head.map((h, i) => [h, i]).filter(([h]) => h.includes(f.name) && !isCount(h)); return (all.find(([h]) => h.startsWith("평균")) || all[0])?.[1] ?? -1; });
    if (cols.includes(-1)) throw new Error("종경, 횡경, 과중의 평균이나 합계 열이 모두 있어야 합니다");
    const at = Math.max(0, head.findIndex(h => /주소|레이블/.test(h))), rows = [], unknown = [], blank = [], part = [], same = [], seen = {};
    body.forEach((r, i) => {
      const label = String(r[at] ?? "").trim(), v = cols.map(c => { const x = number(r[c]); return x > 0 ? x : NaN; });
      if (!label || /^(총합계|합계|총계|평균)$/.test(norm(label))) return;
      if (v.every(Number.isNaN)) return blank.push(top + i);
      const p = placeOf(label);
      if (!p) return unknown.push(top + i);
      if (v.some(Number.isNaN)) part.push(top + i);
      else if (seen[v]) same.push(`${seen[v]}·${top + i}`); else seen[v] = top + i;
      rows.push({ ...p, line: top + i, v, n: cnt >= 0 ? number(r[cnt]) : each || 0 });
    });
    if (!rows.length) throw new Error("시·도와 시·군·구를 읽을 수 있는 주소가 없습니다");
    const one = v => FIELDS.every((f, i) => Number.isNaN(v[i]) || (v[i] >= f.min && v[i] <= f.max));
    // 이미 사과 한 개 크기면 평균으로 보고 나누지 않습니다. 큰 값은 개수로 나눈 합계일 때만 받고, 개수를 짐작하지 않습니다
    const sum = !rows.every(r => one(r.v));
    if (sum && cols.some(c => head[c].startsWith("평균"))) {
      const r = rows.find(r => !one(r.v));
      throw new Error(`엑셀 ${r.line}번째 줄 값(종경 ${r.v[0]}mm, 과중 ${r.v[2]}g)은 사과 한 개의 평균으로 볼 수 없습니다. 표를 확인해 주세요`);
    }
    if (sum && rows.some(r => !(r.n > 0))) {
      const r = rows.find(r => !one(r.v));
      throw new Error(`사과 한 개의 평균이 아니라 여러 개를 더한 합계로 보입니다(${r.line}번째 줄 종경 ${r.v[0]}mm, 과중 ${r.v[2]}g). 피벗 테이블의 '값 필드 설정'에서 합계를 평균으로 바꿔 다시 올리거나, 주소마다 잰 개수를 넣어 주세요`);
    }
    const places = {};
    for (const r of rows) {
      const v = sum ? r.v.map(x => x / r.n) : r.v;
      if (!one(v)) throw new Error(`개수로 나눈 값이 사과 크기가 아닙니다(${r.line}번째 줄 종경 ${v[0].toFixed(1)}mm, 과중 ${v[2].toFixed(0)}g). 잰 개수를 확인해 주세요`);
      (places[r.region + "|" + r.name] ??= []).push(v);
    }
    return {
      unknown, blank, part, same, divided: sum,
      places: Object.entries(places).map(([k, a]) => {
        const [region, name] = k.split("|");
        // 값이 빈 칸이 있으면 그 항목만 뺀 필지 수를 n에 따로 적습니다
        const col = FIELDS.map((f, i) => a.map(v => v[i]).filter(x => !Number.isNaN(x))), n = Object.fromEntries(FIELDS.flatMap((f, i) => col[i].length < a.length ? [[f.k, col[i].length]] : []));
        return { region, name, sites: a.length, ...Object.fromEntries(FIELDS.map((f, i) => [f.k, col[i].length ? round(mean(col[i])) : null])), ...(Object.keys(n).length ? { n } : {}) };
      }).sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name, "ko")),
    };
  }
  const sorted = places => places.sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name, "ko"));
  // 같은 품종·연도에 이미 있는 시군구는 새 값으로 바꾸고 나머지는 둡니다. all이면 그 품종·연도를 통째로 바꿉니다
  function merge(old, places, all) {
    const has = new Set(places.map(p => p.region + "|" + p.name));
    return [...(all ? [] : (old || []).filter(p => !has.has(p.region + "|" + p.name))), ...places].sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name, "ko"));
  }
  // 조사한 필지 하나를 같은 비중으로 평균합니다. 값이 빈 필지는 그 항목에서만 뺍니다
  function avg(list) {
    const sites = list.reduce((s, p) => s + p.sites, 0), out = { sites, n: {} };
    if (!sites) return null;
    for (const { k } of FIELDS) {
      const cnt = p => p.n?.[k] ?? p.sites, n = list.reduce((s, p) => s + cnt(p), 0);
      out.n[k] = n; out[k] = n ? list.reduce((s, p) => s + (p[k] ?? 0) * cnt(p), 0) / n : null;
    }
    return out;
  }
  // 공개할 시·도 평균. 시군구 이름과 값은 남기지 않습니다
  const regions = places => REGIONS.map(r => r.id).flatMap(region => {
    const a = avg(places.filter(p => p.region === region)); if (!a) return [];
    const n = Object.fromEntries(Object.entries(a.n).filter(([, v]) => v < a.sites));
    return [{ region, sites: a.sites, ...Object.fromEntries(FIELDS.map(f => [f.k, a[f.k] == null ? null : round(a[f.k])])), ...(Object.keys(n).length ? { n } : {}) }];
  });
  /* 고른 지역의 값. 시군구 자료(cities, 잠금을 풀었을 때만 있음)가 있으면 그 값, 없으면 같은 시·도 평균.
     전년은 같은 품종의 같은 범위끼리만 견줍니다(올해가 시군구 값이면 전년도 그 시군구 값만). */
  function pick(data, cities, variety, year, region, city) {
    const of = y => findSet(data, variety, y)?.regions || [], inR = y => of(y).filter(p => !region || p.region === region);
    const own = y => (findSet(cities, variety, y)?.places || []).filter(p => p.region === region && p.name === city), exact = !!city && own(year).length > 0;
    const get = y => avg(exact ? own(y) : inR(y));
    return { level: exact ? "city" : region ? "region" : "all", now: get(year), prev: get(year - 1), base: avg(of(year)) };
  }
  const places = data => sets(data).flatMap(s => s.places || []);
  window.FDSize = { FIELDS, FIRST, placeOf, aggregate, merge, regions, pick, places };
}
