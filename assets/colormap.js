/* 착색률 지도의 지역·등급 기준과, AI-ACES 엑셀을 시·도, 시·군 집계로 바꾸는 계산.
   지도 화면(color.html)과 관리자 메뉴(assets/admin.js)가 함께 씁니다.
   시·도 집계만 공개 파일에 두고, 시·군 집계(places)는 관리자 비밀번호로 잠가 올립니다(assets/lock.js)
   (사진 파일 이름·주소·좌표·사진별 값은 결과에 넣지 마세요). */
{
  // 이름은 2026년 12월 정식 명칭(전남광주통합특별시는 2026-07-01 출범). '|'는 지도에서 줄을 바꾸는 곳.
  // 끝의 이름들은 AI-ACES 엑셀에 적혀 나오는 예전·줄인 이름으로, 지우면 그 엑셀을 못 읽습니다
  const REGIONS = [
    ["gyeonggi", "경기도", 180, 125, "경기"], ["gangwon", "강원|특별자치도", 290, 80, "강원도 강원"],
    ["chungbuk", "충청북도", 245, 240, "충북"], ["chungnam", "충청남도", 135, 235, "충남"],
    ["gyeongbuk", "경상북도", 335, 250, "경북"], ["gyeongnam", "경상남도", 295, 395, "경남"],
    ["jeonbuk", "전북|특별자치도", 175, 335, "전북 전라북도"], ["jeonnam", "전남광주|통합특별시", 175, 425, "전남 전라남도 광주특별시"],
    ["jeju", "제주특별자치도", 110, 592, "제주도 제주"],
  ].map(([id, label, x, y, old]) => ({ id, name: label.replace("|", ""), lines: label.split("|"), x, y, old: old.split(" ") }));
  // 농촌진흥청 후지 색판지 기준 (AI-ACES와 같은 값과 색)
  const GRADES = [
    { id: "G1", name: "진한 적색", min: 78, color: "#b25357" }, { id: "G2", name: "적색", min: 56, color: "#b26661" },
    { id: "G3", name: "황적색", min: 33, color: "#af7969" }, { id: "G4", name: "연황색", min: 12, color: "#a68c70" },
    { id: "G5", name: "연갈색", min: 0, color: "#9d9d77" },
  ];
  const TRUST = 5; // 사진이 이보다 적은 시·군은 순위에서 뺌 (AI-ACES와 같음)
  const grade = p => GRADES.find(g => p >= g.min) || GRADES[4];
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const round = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
  const norm = s => String(s ?? "").replace(/[\s·ㆍ・.]/g, "");
  // 읍·면이나 자세한 주소가 섞여 있으면 버리고 시·군·구 이름만 남깁니다
  const cityName = s => { const t = String(s ?? "").trim().replace(/\s+/g, " "); return /^[가-힣]{1,8}(시|군|구)( [가-힣]{1,5}구)?$/.test(t) ? t : ""; };
  const day = v => {
    const m = /^(\d{4})[-./:](\d{1,2})[-./:](\d{1,2})/.exec(String(v ?? "").trim());
    return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
  };

  // sheets: [[시트 이름, [[칸, …], …]], …] → 지도 자료
  function aggregate(sheets) {
    let head, body;
    for (const [, rows] of sheets) {
      const i = rows.slice(0, 10).findIndex(r => { const h = r.map(norm); return h.includes("파일") && h.includes("지역") && h.includes("시군") && h.some(x => x.startsWith("평균착색률")); });
      if (i >= 0) { head = rows[i].map(norm); body = rows.slice(i + 1); break; }
    }
    if (!head) throw new Error("AI-ACES 결과 엑셀이 아닙니다. 프로그램이 만든 '착색률_결과.xlsx'를 골라 주세요");
    const col = name => head.findIndex(h => h.startsWith(name));
    const C = { status: col("상태"), date: col("촬영일"), count: col("사과수"), avg: col("평균착색률"), region: col("지역"), city: col("시군") };
    const byName = Object.fromEntries(REGIONS.flatMap(r => [r.name, ...r.old].map(n => [n, r.id])));
    const regions = {}, places = {}, dates = [];
    let photos = 0, apples = 0, unknown = 0;
    for (const r of body) {
      const raw = r[C.avg], avg = raw === "" || raw == null ? NaN : Number(raw);
      if ((C.status >= 0 && r[C.status] !== "성공") || !(avg >= 0 && avg <= 100)) continue;
      const id = byName[norm(r[C.region])];
      if (!id) { unknown++; continue; }
      photos++; apples += Number(r[C.count]) || 0;
      const d = day(r[C.date]); if (d) dates.push(d);
      (regions[id] ??= []).push(avg);
      const name = cityName(r[C.city]);
      // 시·도가 다른 같은 이름(강원·경남 고성군)은 따로 셉니다
      (places[id + "|" + name] ??= []).push(avg);
    }
    if (!photos) throw new Error("위치를 아는 성공 사진이 없습니다. 프로그램에서 '위치·날씨 채우기'를 한 뒤 다시 내보내 주세요");
    const info = {};
    for (const [name, rows] of sheets) if (norm(name) === "요약") for (const r of rows) info[norm(r[0])] = r[1];
    dates.sort();
    const variety = String(info["품종"] ?? "").trim();
    return {
      v: 1, variety: /^[가-힣() ]{1,12}$/.test(variety) ? variety : "",
      from: dates[0] || "", to: dates.at(-1) || "", photos, apples, unknown,
      regions: Object.fromEntries(Object.entries(regions).map(([id, a]) => [id, { n: a.length, avg: round(mean(a), 1) }])),
      places: Object.entries(places).map(([k, a]) => { const [region, name] = k.split("|"); return { region, name, n: a.length, avg: round(mean(a), 1) }; })
        .sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name, "ko")),
    };
  }
  const national = data => { const a = Object.values(data?.regions || {}).map(r => r.avg); return a.length ? round(mean(a), 1) : null; };
  // 사진이 5장 이상인 시·군이 하나도 없을 때만 적은 곳을 참고용으로 보여 줍니다
  function top(data) {
    const all = (data?.places || []).filter(p => p.name).sort((a, b) => b.avg - a.avg || b.n - a.n), trust = all.filter(p => p.n >= TRUST);
    return { list: (trust.length ? trust : all).slice(0, 10), total: trust.length, ref: !trust.length };
  }
  /* 저장 모양: { v, sets: [{ variety, year, … }] }. 착색률(data/color/map.json)과 크기·무게(data/size/apple.json)가
     같은 품종·연도 이름표를 써서 화면에서 함께 고릅니다. 예전 착색률 파일(묶음 하나)도 읽습니다 */
  const sets = data => !data ? [] : data.sets || (data.regions ? [{ year: +(data.to || data.updated || "").slice(0, 4), ...data }] : []);
  const findSet = (data, variety, year) => sets(data).find(s => s.variety === variety && s.year === year) || null;
  // 같은 품종·연도는 바꾸고 나머지는 그대로 둡니다
  const putSet = (data, set) => ({ v: 2, sets: [...sets(data).filter(s => s.variety !== set.variety || s.year !== set.year), set].sort((a, b) => b.year - a.year || a.variety.localeCompare(b.variety, "ko")) });
  const cleanVariety = s => { const t = String(s ?? "").trim().replace(/\s+/g, " "); return /^[가-힣A-Za-z0-9() ]{1,12}$/.test(t) ? t : ""; };
  window.FDColor = { sets, findSet, putSet, cleanVariety, REGIONS, GRADES, TRUST, grade, aggregate, national, top, norm };
}
