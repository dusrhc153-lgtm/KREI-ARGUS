"""아이폰 위젯(Scriptable)과 갤럭시 위젯 앱(widget/android)이 읽는 작은 요약 파일 data/widget.json 을 만듭니다.

홈 요약(data/price/_home-*.json)의 값을 그대로 써서 앱과 같은 숫자가 나옵니다.
품목 이름만 적은 항목(v가 빈칸)은 홈처럼 대표 품종의 공사 가격입니다. 품종을 섞어 계산한 '전체' 가격은 쓰지 않습니다.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "price"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "data" / "widget.json"
ALIAS = {"후지": "부사(후지)", "쓰가루": "아오리(쓰가루)", "온주": "온주(조생)"}
D = dt.date.fromisoformat


def pct(a, b):
    return round((a / b - 1) * 100, 1) if a and b else None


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
        rows = []
        for v in [""] + x.get("vars", [])[:8]:
            k = v or x.get("main", "")  # 대표 품종
            r = x.get("recs", {}).get(k, {}).get(x.get("def", {}).get(k)) if k else None
            if not r:
                continue
            full = f["name"] + " " + ALIAS.get(k, k)
            # short는 위젯에 보이는 이름. 품목 항목은 어떤 품종인지 함께 적음
            short = ALIAS.get(v, v) if v else re.sub(r"\(.*\)", "", full) + ("·거래 없음" if r.get("nt") else "")
            rows.append({"id": f["id"], "v": v, "name": full if v else f["name"], "short": short, "label": full, "nt": bool(r.get("nt")),
                         "box": r["box"], "u": r.get("u") or f"{r['box']}kg", "b": round(r["p"] * r["box"]), "p": round(r["p"]), "py": pct(r["p"], r["py"]), "pn": pct(r["p"], r["pn"]),
                         "t": round(r["v"] / 1000, 1) if r["v"] else None, "from": day(r["s"]), "to": day(r["e"]), "w": r["w"][-12:]})
        items += sorted(rows, key=lambda q: len(q["name"]))  # 위젯은 이름 일부로도 찾으므로 짧은 이름이 먼저 걸리게
    return items


def main():
    meta = json.loads((SRC / "meta.json").read_text("utf-8")) if (SRC / "meta.json").exists() else {}
    items = from_home(meta)
    if not items:
        print("홈 요약이 없거나 가격 파일과 맞지 않아 위젯 요약을 그대로 둡니다.")
        return
    last = max(x["to"] for x in items)
    OUT.write_text(json.dumps({"updated": last, "made": dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec="minutes"),
                               "market": "가락시장", "items": items}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"위젯 요약 {len(items)}개 → {OUT}")


if __name__ == "__main__":
    main()
