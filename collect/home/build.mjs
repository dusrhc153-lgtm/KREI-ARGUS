/* 홈 화면이 읽는 작은 요약 data/price/_home-<등급 번호>.json 과 거래량·비교 화면이 읽는 _sum-<등급 번호>.json 을 만듭니다. (collect/garak/to_price.py 가 끝에 부름)
   화면과 똑같은 계산(assets/calc.js)을 그대로 돌려서, 홈은 품목별 큰 파일을 받지 않아도 같은 숫자를 보여 줍니다.
   형식: {at: meta.json의 fetched_at, g: 등급, y: 기준 연도, last: 마지막 날(날짜 번호), lastd,
          fruits: {품목: {u0: 기본 단위, vars: [최근 거래 많은 순 품종], vol: 관측 카드 반입량 전년 대비, recs: {품종: {단위: 이번 주 값}}, day·month: recs와 같은 모양의 일별·월별 값, def: {품종: 기본 단위}}}} */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const read = p => readFileSync(new URL(p, root), "utf8");
const ctx = vm.createContext({});
vm.runInContext(read("assets/calc.js"), ctx, { filename: "calc.js" });
let view = {};
try { view = JSON.parse(read("config/view.json")); } catch { /* 없으면 자동 */ }
ctx.baseYear = view.base_year;
vm.runInContext("setBase(baseYear)", ctx);
ctx.meta0 = JSON.parse(read("data/price/meta.json"));
ctx.docs = Object.fromEntries(ctx.meta0.fruits.map(f => [f.id, JSON.parse(read(`data/price/${f.id}.json`))]));

const out = vm.runInContext(`{
  const R = (x, d) => x == null || !isFinite(x) ? null : +x.toFixed(d);
  meta = meta0; // 덜 모인 날의 거래량을 빼는 기준(collected_at)
  for (const id in docs) setFruit(id, docs[id]);
  meta0.grades.map(g => {
    st.gsel = g; st.usel = {};
    const fruits = {};
    for (const id in docs) {
      const per = { week: {}, day: {}, month: {} }, def = {}, names = new Set([""]);
      for (const r of allRows(id)) for (const k in r[3] || {}) names.add(k);
      for (const v of names) {
        const us = unitsWith(id, v);
        if (!us.length) continue;
        def[v] = unitTxt(id, v);
        for (const u in per) per[u][v] = {};
        for (const t of us) {
          setUnit(id, v, t.u);
          for (const u in per) {
            const r = lastRec(id, v, u);
            if (r) per[u][v][t.u] = { ...r, p: R(r.p, 6), py: R(r.py, 6), pn: R(r.pn, 6), v: R(r.v, 1), vy: R(r.vy, 1), vb: R(r.vb, 1), w: r.w.map(x => R(x, 0)) };
          }
        }
        delete st.usel[id + "|" + v];
      }
      const vol = briefVol(id);
      if (vol) for (const x of vol.vs) x.v = R(x.v, 3);
      fruits[id] = { u0: unitsOf(id)[0]?.u || "", main: mainVar(id), vars: varsOf(id), vol, def, recs: per.week, day: per.day, month: per.month };
    }
    return JSON.stringify({ at: meta0.fetched_at, g, y: baseY(), last: lastDay(), lastd: LASTD, fruits });
  });
}`, ctx, { filename: "build.js" });

// 거래량·비교 화면용: 기본 단위의 대표 품종 가격(cmp)과 전체 거래량(cmpv)만. 품종이나 단위를 골랐으면 화면이 그 품목 파일을 받아 계산합니다
const sums = vm.runInContext(`{
  const R = (x, d) => x == null || !isFinite(x) ? null : +x.toFixed(d);
  const slim = b => b && { s: b.s, e: b.e, partial: b.partial, p: R(b.p, 6), py: R(b.py, 6), pn: R(b.pn, 6), v: R(b.v, 1), vy: R(b.vy, 1), vn: R(b.vn, 1), vd: b.vd, vx: b.vx, vk: R(b.vk, 1) ?? undefined, hvy: R(b.hvy, 3) ?? undefined };
  meta0.grades.map(g => {
    st.gsel = g; st.usel = {};
    const cmp = {}, cmpv = {}, vol = {};
    for (const id in docs) {
      const mv = mainVar(id); cmp[id] = { v: mv }; cmpv[id] = {}; vol[id] = {};
      for (const u of ["day", "week", "month"]) { cmp[id][u] = cmpSum(id, mv, u).map(slim); cmpv[id][u] = cmpSum(id, "", u, true).map(slim); }
      for (const u of ["day", "week", "month"]) {
        const x = volSum(id, u), top = l => l.slice(0, 6).map(([k, v]) => [k, R(v, 1)]);
        vol[id][u] = x && { bs: x.bs.map(b => { const { p, py, pn, ...r } = slim(b); return r; }), byU: top(x.byU), byV: top(x.byV) };
      }
    }
    return JSON.stringify({ at: meta0.fetched_at, g, y: baseY(), days: cmpDays(), cmp, cmpv, vol });
  });
}`, ctx, { filename: "build-sum.js" });
sums.forEach((t, i) => writeFileSync(new URL(`data/price/_sum-${i}.json`, root), t));

out.forEach((t, i) => writeFileSync(new URL(`data/price/_home-${i}.json`, root), t));
console.log(`홈 요약 ${out.length}개(등급별) → ${fileURLToPath(new URL("data/price/", root))}, 가장 큰 파일 ${Math.max(...out.map(t => Buffer.byteLength(t))) >> 10}KB`);
