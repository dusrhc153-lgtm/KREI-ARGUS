"""공사(서울 가락시장) 법인별 경락 자료(data/garak/<품목>/<YYYY-MM>.json)를 앱이 읽는 가격 파일로 바꿉니다.

data/price/<품목>.json
  units: [{u: "10kg", kg: 10, rows: [[날짜, 중량kg, 금액원, {품종: [kg, 금액]}], ...]}, ...]  포장 단위(단량)별로 따로, 합치지 않음
  rows/box_kg/unit: 거래가 가장 많은 단위 (위젯·알림이 씀)
data/price/meta.json
앱의 대시보드·차트·전년/평년 비교·아이폰 위젯·잠금화면 알림이 모두 이 파일을 씁니다.
"""
import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "garak"
OUT = ROOT / "data" / "price"
KST = dt.timezone(dt.timedelta(hours=9))
FRUITS = [("apple", "사과", 10), ("pear", "배", 15), ("grape", "포도", 2), ("peach", "복숭아", 4.5), ("mandarin", "감귤", 5), ("sweetpers", "단감", 10)]
RULES = [(r"부사|후지", "후지"), (r"아오리|쓰가루", "쓰가루"), (r"미[안얀]마", "미얀마"), (r"샤인", "샤인머스캣"), (r"[캠켐]벨", "캠벨얼리"), (r"거봉", "거봉"),
         (r"신고", "신고"), (r"원황", "원황"), (r"조생", "조생"), (r"한라봉", "한라봉"), (r"레드향", "레드향"), (r"천혜향", "천혜향"), (r"황금향", "황금향"),
         (r"시나노골드", "시나노골드"), (r"홍로", "홍로"), (r"감홍", "감홍"), (r"부유", "부유"), (r"태추", "태추")]


def canon(name, fruit):
    x = re.sub(rf"\(?{fruit}\)?", "", str(name or "")).replace(" ", "")
    for pat, nm in RULES:
        if re.search(pat, x):
            return nm
    x = re.sub(r"\(.*?\)", "", x) or x.replace("(", "").replace(")", "")
    x = re.sub(r"기타$", "", x).strip()
    return x or "기타"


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


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    G = grades()
    allg = G in ("all", ["all"], ["*"])
    meta = {"fetched_at": dt.datetime.now(KST).isoformat(timespec="minutes"), "market": "서울 가락시장",
            "source": "서울시농수산식품공사 오픈데이터 법인별 경락가 (6개 청과법인)", "grades": "all" if allg else G, "fruits": []}
    total = 0
    for fid, name, box in FRUITS:
        days = {}
        for f in sorted((SRC / fid).glob("20*.json")) if (SRC / fid).exists() else []:
            days.update(json.loads(f.read_text("utf-8")))
        by = {}  # 단위 -> 등급 -> 날짜 -> [kg, 금액, {품종: [kg, 금액]}]  ('전체'는 모든 등급 합)
        for d in sorted(days):
            for r in days[d]:
                if not allg and not any(str(r[1]).startswith(g) for g in G):
                    continue
                k, a = float(r[8] or 0), float(r[7] or 0)
                u = unit_label(r[5])
                if k <= 0 or not u:
                    continue
                for gk in ("전체", gshort(r[1])):
                    t = by.setdefault(u, {}).setdefault(gk, {}).setdefault(d, [0.0, 0.0, {}])
                    t[0] += k
                    t[1] += a
                    v = t[2].setdefault(canon(r[0], name), [0.0, 0.0])
                    v[0] += k
                    v[1] += a
        units = []
        lastd = max((d for gg in by.values() for d in gg.get("전체", {})), default="")
        cut = (dt.date.fromisoformat(lastd) - dt.timedelta(days=120)).isoformat() if lastd else ""
        pack = lambda dd: [[d, round(t[0], 1), round(t[1]), {k: [round(v[0], 1), round(v[1])] for k, v in sorted(t[2].items(), key=lambda x: -x[1][0])}]
                           for d, t in sorted(dd.items())]
        for u, gg in by.items():
            g = {gk: pack(dd) for gk, dd in sorted(gg.items(), key=lambda x: (x[0] != "전체", GORDER.index(x[0]) if x[0] in GORDER else 99))}
            if not allg:  # 한 등급만 쓸 때는 '전체'와 그 등급이 같으므로 '전체'만 남김
                g = {"전체": g["전체"]}
            rows = g["전체"]
            recent = sum(r[1] for r in rows if r[0] >= cut)
            units.append({"u": u, "kg": unit_kg(u), "days": len(rows), "kg_total": round(sum(r[1] for r in rows)), "_recent": recent, "g": g})
        # 최근 거래가 많은 단위 순서 (거래가 아주 적은 단위는 뒤로)
        units.sort(key=lambda x: (-x["_recent"], -x["kg_total"]))
        for x in units:
            x.pop("_recent")
        main = units[0] if units else {"u": f"{box:g}kg", "kg": box, "g": {"전체": []}}
        rows = main["g"]["전체"]
        doc = {"id": fid, "name": name, "unit": main["u"], "box_kg": main["kg"], "rows": rows, "units": units}
        (OUT / f"{fid}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf-8")
        alld = sorted({r[0] for x in units for r in x["g"]["전체"]})
        meta["fruits"].append({"id": fid, "name": name, "unit": main["u"], "box_kg": main["kg"], "units": [x["u"] for x in units],
                               "grades": sorted({gk for x in units for gk in x["g"]}, key=lambda k: (k != "전체", GORDER.index(k) if k in GORDER else 99)),
                               "days": len(alld), "first": alld[0] if alld else None, "last": alld[-1] if alld else None})
        total += len(rows)
        print(f"{fid}: " + ", ".join(f"{x['u']} {x['days']}일" for x in units[:6]))
    if total:
        (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
