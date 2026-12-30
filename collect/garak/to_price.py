"""공사(서울 가락시장) 법인별 경락 자료(data/garak/<품목>/<YYYY-MM>.json)를 앱이 읽는 가격 파일로 바꿉니다.

data/price/<품목>.json
  units: [{u: "10kg", kg: 10, rows: [[날짜, 중량kg, 금액원, {품종: [kg, 금액]}], ...]}, ...]  포장 단위(단량)별로 따로, 합치지 않음
  box_kg/unit: 거래가 가장 많은 단위
  volgap: [[첫날, 끝날], ...] 경매 자료(반입량)를 아직 받지 못한 기간. 거래량 합계가 온전한지 볼 때 씀
data/price/meta.json
data/price/_home-<등급 번호>.json: 홈 화면용 요약, _sum-<등급 번호>.json: 거래량·비교 화면용 요약 (collect/home/build.mjs)
앱의 대시보드·차트·전년/평년 비교·아이폰 위젯·잠금화면 알림이 모두 이 파일을 씁니다.
"""
import datetime as dt
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "garak"
OUT = ROOT / "data" / "price"
KST = dt.timezone(dt.timedelta(hours=9))
FRUITS = [("apple", "사과", 10), ("pear", "배", 15), ("grape", "포도", 2), ("peach", "복숭아", 4.5), ("mandarin", "감귤", 5), ("sweetpers", "단감", 10)]
# 법인마다 다르게 적는 품종 이름을 묶는 규칙. 화면(index.html의 gvCanon)도 같은 파일을 읽음
VARIETY = json.loads((ROOT / "config" / "variety.json").read_text(encoding="utf-8"))
SAME = {f: {old: new for new, olds in r["표기"].items() for old in olds} for f, r in VARIETY.items() if f != "설명"}


def canon(name, fruit):
    """가격표와 경매 결과의 품종 이름을 같은 이름으로. 규칙은 config/variety.json, 계산 순서는 index.html의 gvCanon과 같게 두세요."""
    x = re.sub(rf"\(?{fruit}\)?", "", str(name or "")).replace(" ", "")
    for pat, nm in VARIETY[fruit]["포함"]:  # 감귤의 극조생처럼 먼저 갈라야 하는 것은 위에 둠
        if re.search(pat, x):
            return nm
    x = re.sub(r"\(.*?(\)|$)", "", x) or x.replace("(", "").replace(")", "")  # 닫는 괄호가 잘린 이름도 있음
    x = re.sub(r"기타$", "", x).strip() or "기타"
    return SAME[fruit].get(x, x)


def unit_kg(u):
    m = re.match(r"([\d.]+)\s*(kg|g)", str(u or "").strip().lower())
    if not m:
        return None
    v = float(m.group(1))
    return v / 1000 if m.group(2) == "g" else v


def unit_label(u):
    """'10kg', '10 KG', '10.0kg' 를 같은 '10kg' 로 맞춥니다. 중량이 아닌 단위는 그대로 둡니다."""
    k = unit_kg(u)
    if k is None:
        return str(u or "").strip() or None
    return f"{round(k, 1):g}kg"  # 10.01kg 같은 입력 오차는 10kg 로


def grades():
    """config/sources.json 의 garak_official.grades (예: ["상"]) 로 시작하는 등급만 씁니다."""
    try:
        g = json.loads((ROOT / "config" / "sources.json").read_text("utf-8")).get("garak_official", {}).get("grades")
    except Exception:
        g = None
    return g or ["상"]  # "all" 이면 모든 등급


GORDER = ["특", "상", "보통", "4등", "5등", "등외", "없음"]


def gshort(ddd):
    """'특(1등)'→'특', '상(2등)'→'상', '보통(3등)'→'보통', '9등(등외)'→'등외', '없음'→'없음'"""
    x = str(ddd or "").strip()
    if "등외" in x:
        return "등외"
    return re.sub(r"\(.*$", "", x).strip() or "없음"


GSRC = ROOT / "data" / "gprice"
GRADE4 = ["특", "상", "보통", "하"]


def home_summary():
    """홈 화면용 작은 요약(_home-*.json). 실패해도 가격 파일은 그대로 쓰고, 홈은 품목 파일로 직접 계산합니다."""
    try:
        subprocess.run(["node", str(ROOT / "collect" / "home" / "build.mjs")], check=True, timeout=300)
    except Exception as e:
        print(f"홈 요약을 만들지 못했습니다(가격 파일은 저장됨): {e}")


def sun(d):
    """순(旬): 1~10일 상순 1, 11~20일 중순 2, 21일~ 하순 3"""
    x = int(d[8:10])
    return 1 if x <= 10 else 2 if x <= 20 else 3


def standard_prices(obs, vol, okv, recent):
    """공사 표준가격: 해당 품목의 직전 5개년 같은 달·같은 순의 물량 가중 평균가격.
    품종·포장 단위·등급마다 (품종 ''는 모든 품종). 가중치는 그날 그 품목의 전체 반입량(그 품종·단위 거래가 있는 날만).
    5개년 모두 값이 있고, 반입량을 아는 날이 80% 이상일 때만 냅니다.
    돌려주는 모양: {단위: {등급: {품종: {"YYYY-MM-순": 원/상자}}}}"""
    today = dt.datetime.now(KST).date()
    want = set()  # 최근 1년 안에 가격이 있는 (연, 월, 순)
    for dd in obs.values():
        for d in dd:
            if d >= (today - dt.timedelta(days=400)).isoformat():
                want.add((int(d[:4]), d[5:7], sun(d)))
    pool = {}  # (단위, 등급, 품종 또는 '') -> (월, 순) -> 연 -> [(가격, 물량 또는 None)]
    for (v, u, g), dd in obs.items():
        for d, p in dd.items():
            ok = d in okv or d >= recent
            w = vol.get(d, {}).get((v, u), 0) if ok else None  # 0: 거래 없음, None: 모름
            if w == 0:
                continue
            if w:  # 가중치는 그날 그 품목 전체 반입량: 품종·단위 반입량보다 공사 값에 더 가깝게 맞음 (포도 샤인 2kg 12월 하순 ±0.6%)
                w = sum(vol.get(d, {}).values())
            for vv in (v, ""):
                pool.setdefault((u, g, vv), {}).setdefault((d[5:7], sun(d)), {}).setdefault(int(d[:4]), []).append((p, w))
    out = {}
    for (u, g, vv), bym in pool.items():
        for (Y, m, sn) in sorted(want):  # 순서가 매번 달라지면 자료가 같아도 파일이 바뀐 것으로 저장됨
            ys = bym.get((m, sn), {})
            prev = [ys.get(y) for y in range(Y - 5, Y)]
            if not all(prev):
                continue
            pts = [x for xs in prev for x in xs]
            known = [(p, w) for p, w in pts if w]
            if len(known) < 0.8 * len(pts):
                continue
            tw = sum(w for _, w in known)
            if tw <= 0:
                continue
            out.setdefault(u, {}).setdefault(g, {}).setdefault(vv, {})[f"{Y}-{m}-{sn}"] = round(sum(p * w for p, w in known) / tw)
    return out


def collected_at():
    """공사 가격을 마지막으로 받은 시각 (이 파일을 다시 만든 시각인 fetched_at과 다름)"""
    try:
        s = json.loads((ROOT / "data" / "status.json").read_text("utf-8"))
        return s.get("garak_grade", {}).get("last_ok")
    except Exception:
        return None


def main():
    """가격: 공사 '품목별등급별가격'(data36) 품종·단위·등급별 평균가 그대로.
    거래량(반입량): 공사 경매 자료(data12) 모든 등급 합 (공사 화면의 반입물량과 같은 값).
    공사가 준 값은 빼거나 고치지 않습니다 (거래가 없는 날 마지막 값이 이어져 나오는 것도 그대로. 농업관측 월보와 같음).
    rows: [날짜, kg, 금액, {품종: [kg, 금액, 1?]}, 1?] 에서 kg = 그 품종·단위 반입량, 금액 = 평균가 ÷ 단위kg × kg
    → 품종 하나는 공사 평균가와 똑같고, '전체'는 품종 평균가를 반입량으로 가중한 값.
    품종의 셋째 값 1: 그날 반입량이 없거나 몰라 kg가 한 상자 무게로 채운 자리(평균가를 적기 위한 것, 물량이 아님).
    다섯째 값 1: 반입량을 모르는 품종이 있어 '전체' 가격을 낼 수 없는 날 (화면은 비워 둠)."""
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"fetched_at": dt.datetime.now(KST).isoformat(timespec="minutes"), "collected_at": collected_at(), "market": "서울 가락시장",
            "source": "서울시농수산식품공사 오픈데이터: 품목별등급별가격(도매시장법인거래) + 경매결과(반입량)",
            "grades": GRADE4, "grade_default": "상", "fruits": []}
    total, docs = 0, []
    # 최근에 한 품목이라도 경매 자료를 받은 날. 이날 자료가 없는 품목은 거래가 없었던 것 (매일 수집은 모든 품목을 함께 받음)
    since = (dt.datetime.now(KST).date() - dt.timedelta(days=10)).isoformat()
    got = {d for fid, *_ in FRUITS for f in sorted((SRC / fid).glob("20*.json"))[-2:] for d, rs in json.loads(f.read_text("utf-8")).items() if rs and d >= since}
    for fid, name, box in FRUITS:
        gp = {}
        for f in sorted((GSRC / fid).glob("20*.json")) if (GSRC / fid).exists() else []:
            gp.update(json.loads(f.read_text("utf-8")))
        dv2 = SRC / fid / "_done_v2.json"
        okv = set(json.loads(dv2.read_text("utf-8"))) if dv2.exists() else set()
        recent = (dt.datetime.now(KST).date() - dt.timedelta(days=10)).isoformat()
        vol = {}  # 날짜 -> (품종, 단위) -> kg  (모든 등급)
        for f in sorted((SRC / fid).glob("20*.json")) if (SRC / fid).exists() else []:
            for d, rs in json.loads(f.read_text("utf-8")).items():
                t = vol.setdefault(d, {})
                for r in rs:
                    k = (canon(r[0], name), unit_label(r[5]))
                    t[k] = t.get(k, 0.0) + float(r[8] or 0)
        by = {}  # 단위 -> 등급 -> 날짜 -> [kg, 금액, {품종: [kg, 금액]}]
        novol = set()
        seen, obs = {}, {}
        for d in sorted(gp):
            known = bool(vol.get(d)) or d in okv or d in got  # 그날 경매 자료를 받았는지
            if not known:
                novol.add(d)
            for var, u, g, av, mx, mn in gp[d]:
                # 앞 거래일과 똑같은 값: 거래가 없어 이어진 것일 수 있음 ('전체' 가격에서 반입량 0으로 볼지 정할 때만 씀)
                key, val = (var, u, g), (av, mx, mn)
                same = seen.get(key) == val
                seen[key] = val
                u = unit_label(u)
                uk = unit_kg(u) or 1
                v = canon(var, name)
                if g not in GRADE4 or not av:
                    continue
                obs.setdefault((v, u, g), {})[d] = av
                w = vol.get(d, {}).get((v, u))
                t = by.setdefault(u, {}).setdefault(g, {}).setdefault(d, [0.0, 0.0, {}, False])
                fill = not known or not w
                if fill:
                    w = uk
                    if not known or not same:  # 거래가 없었던 것이 아니라 반입량을 모름
                        t[3] = True
                a = av / uk * w
                if not (fill and known):  # 거래가 없던 품종은 '전체'에 넣지 않음
                    t[0] += w
                    t[1] += a
                x = t[2].setdefault(v, [0.0, 0.0, fill])
                x[0] += w
                x[1] += a
        units = []
        lastd = max((d for gg in by.values() for dd in gg.values() for d in dd), default="")
        cut = (dt.date.fromisoformat(lastd) - dt.timedelta(days=120)).isoformat() if lastd else ""
        pack = lambda dd: [[d, round(t[0], 1), round(t[1]), {k: [round(v[0], 1), round(v[1])] + [1] * v[2] for k, v in sorted(t[2].items(), key=lambda x: -x[1][0])}] + [1] * t[3]
                           for d, t in sorted(dd.items())]
        for u, gg in by.items():
            g = {k: pack(gg[k]) for k in GRADE4 if k in gg}
            ref = g.get("상") or next(iter(g.values()))
            units.append({"u": u, "kg": unit_kg(u), "days": len({r[0] for rs in g.values() for r in rs}),
                          "kg_total": round(sum(r[1] for r in ref)), "_recent": sum(r[1] for r in ref if r[0] >= cut), "g": g})
        units.sort(key=lambda x: (-x["_recent"], -x["kg_total"]))
        for x in units:
            x.pop("_recent")
        main = units[0] if units else {"u": f"{box:g}kg", "kg": box, "g": {}}
        # 전체 물량: 그날 경매된 모든 등급·모든 포장 단위 합 (공사 '반입량'과 같은 기준)
        vrows = []
        for d in sorted(vol):
            if d not in okv and d < recent:
                continue  # 아직 전체 물량 기준으로 다시 받지 않은 날 (예전엔 '상'만 또는 값 거른 자료)
            tv, tu = {}, {}
            for (v, u), kg in vol[d].items():
                tv[v] = tv.get(v, 0.0) + kg
                tu[u] = tu.get(u, 0.0) + kg
            tot = sum(tv.values())
            if tot > 0:
                vrows.append([d, round(tot, 1), {k: round(x, 1) for k, x in sorted(tv.items(), key=lambda a: -a[1])},
                              {k: round(x, 1) for k, x in sorted(tu.items(), key=lambda a: -a[1])}])
        # 가격은 있는데 반입량을 아직 받지 못한 날을 이어진 기간으로 묶음
        gap, prev_miss = [], False
        for d in sorted(gp):
            miss = d not in okv and not (d >= recent and (d in vol or d in got))
            if miss and prev_miss:
                gap[-1][1] = d
            elif miss:
                gap.append([d, d])
            prev_miss = miss
        std = standard_prices(obs, vol, okv, recent)
        doc = {"id": fid, "name": name, "unit": main["u"], "box_kg": main["kg"], "units": units,
               "novol": sorted(novol), "volgap": gap, "vol": vrows, "std": std}
        docs.append(doc)
        alld = sorted(gp)
        meta["fruits"].append({"id": fid, "name": name, "unit": main["u"], "box_kg": main["kg"], "units": [x["u"] for x in units],
                               "grades": [k for k in GRADE4 if any(k in x["g"] for x in units)],
                               "days": len(alld), "first": alld[0] if alld else None, "last": alld[-1] if alld else None})
        total += len(alld)
        print(f"{fid}: 가격 {len(alld)}일, 반입량을 모르는 날 {len(novol)}일, 단위 " + ", ".join(f"{x['u']}" for x in units[:6]))
    if total:
        for doc in docs:
            (OUT / f"{doc['id']}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf-8")
        (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), "utf-8")
        home_summary()
    else:
        print("등급별 가격(data/gprice)이 아직 없어 가격 파일을 바꾸지 않습니다.")


if __name__ == "__main__":
    main()
