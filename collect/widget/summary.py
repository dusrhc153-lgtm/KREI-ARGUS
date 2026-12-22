"""아이폰 위젯(Scriptable)이 읽는 작은 요약 파일 data/widget.json 을 만듭니다.

홈 요약(data/price/_home-*.json)이 있으면 그 값을 그대로 써서 앱과 같은 숫자가 나옵니다.
없으면 앱 화면과 같은 방식으로 직접 계산합니다.
- 이번 주: 월요일부터 마지막 거래일까지, 가격 = 거래일 평균가의 단순 평균(농업관측 월보와 같음)
- 전년: 364일 전 같은 구간
- 평년: 1~5년 전 같은 구간 중 최고·최저를 뺀 3개 평균(5년이 안 되면 단순 평균)
"""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "price"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "data" / "widget.json"
ALIAS = {"후지": "부사(후지)", "쓰가루": "아오리(쓰가루)", "온주": "온주(조생)"}
D = dt.date.fromisoformat


def series(rows, variety):
    out = {}
    for r in rows:
        if variety:
            v = (r[3] or {}).get(variety) if len(r) > 3 else None
            if v and v[0] > 0:
                out[D(r[0])] = (v[0], v[1])
        elif r[1] > 0:
            out[D(r[0])] = (r[1], r[2])
    return out


def price(s, a, b):
    kg = tot = 0.0
    n = 0
    d = a
    while d <= b:
        if d in s:
            kg += s[d][0]
            tot += s[d][1] / s[d][0]
            n += 1
        d += dt.timedelta(days=1)
    return (tot / n if n else None), kg


def normal(xs):
    xs = sorted(x for x in xs if x)
    if not xs:
        return None
    if len(xs) >= 5:
        xs = xs[1:-1]
    return sum(xs) / len(xs)


def pct(a, b):
    return round((a / b - 1) * 100, 1) if a and b else None


def summarize(s):
    if not s:
        return None
    last = max(s)
    start = last - dt.timedelta(days=last.weekday())
    p, kg = price(s, start, last)
    prev = [price(s, start - dt.timedelta(days=364 * k), last - dt.timedelta(days=364 * k))[0] for k in range(1, 6)]
    weeks = []  # 최근 12주 가격(작은 추이선)
    for k in range(11, -1, -1):
        a = start - dt.timedelta(days=7 * k)
        weeks.append(round(price(s, a, min(a + dt.timedelta(days=6), last))[0] or 0))
    return {"p": round(p), "py": pct(p, prev[0]), "pn": pct(p, normal(prev)), "t": round(kg / 1000, 1),
            "from": start.isoformat(), "to": last.isoformat(), "w": weeks}


def from_home(meta):
    """앱 홈과 같은 값: 품종마다 거래가 가장 많은 포장 단위의 이번 주 가격. 요약이 없거나 오래됐으면 None"""
    for p in sorted(SRC.glob("_home-*.json")):
        h = json.loads(p.read_text("utf-8"))
        if h.get("g") == meta.get("grade_default") and h.get("at") == meta.get("fetched_at"):
            break
    else:
        return None
    day = lambda n: (dt.date(1970, 1, 1) + dt.timedelta(days=n)).isoformat()
    items = []
    for f in meta["fruits"]:
        x = h["fruits"].get(f["id"]) or {}
        for v in [""] + x.get("vars", [])[:8]:
            r = x.get("recs", {}).get(v, {}).get(x.get("def", {}).get(v))
            if not r:
                continue
            items.append({"id": f["id"], "v": v, "name": f["name"] + (" " + ALIAS.get(v, v) if v else ""), "short": ALIAS.get(v, v) if v else f["name"],
                          "box": r["box"], "p": round(r["p"]), "py": pct(r["p"], r["py"]), "pn": pct(r["p"], r["pn"]),
                          "t": round(r["v"] / 1000, 1) if r["v"] else None, "from": day(r["s"]), "to": day(r["e"]), "w": r["w"][-12:]})
    return items


def main():
    meta = json.loads((SRC / "meta.json").read_text("utf-8")) if (SRC / "meta.json").exists() else {}
    items = from_home(meta)
    last = max((x["to"] for x in items), default=None) if items else None
    done = bool(items)
    items = items or []
    for f in [] if done else meta.get("fruits", []):
        p = SRC / f"{f['id']}.json"
        if not p.exists():
            continue
        rows = json.loads(p.read_text("utf-8")).get("rows", [])
        if not rows:
            continue
        tot = {}
        for r in rows[-400:]:
            for k, v in ((r[3] if len(r) > 3 else None) or {}).items():
                tot[k] = tot.get(k, 0) + v[0]
        for v in [""] + sorted(tot, key=tot.get, reverse=True)[:8]:
            sm = summarize(series(rows, v))
            if not sm:
                continue
            name = f["name"] + (" " + ALIAS.get(v, v) if v else "")
            items.append({"id": f["id"], "v": v, "name": name, "short": ALIAS.get(v, v) if v else f["name"], "box": f.get("box_kg"), **sm})
            last = max(last or sm["to"], sm["to"])
    if not items:
        print("가격 자료가 없어 위젯 요약을 만들지 않습니다.")
        return
    OUT.write_text(json.dumps({"updated": last, "made": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="minutes"),
                               "market": "가락시장", "items": items}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"위젯 요약 {len(items)}개 → {OUT}")


if __name__ == "__main__":
    main()
