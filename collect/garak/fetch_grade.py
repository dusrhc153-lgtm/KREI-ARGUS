"""공사 '품목별등급별가격(도매시장법인거래)' (dataid=data36): 품종·단위·등급(특/상/보통/하)별 평균 경락가.

공사 가격정보 화면(예: 포도 샤인머스캣 2kg 특·상·보통·하)과 같은 숫자입니다.
data/gprice/<품목>/<YYYY>.json  {날짜: [[품종, 단위, 등급, 평균가, 최고가, 최저가], ...]}
하루에 품목당 1번만 부르므로 지난 10년도 빨리 채울 수 있습니다.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_garak as fg  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from status import config, record  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "gprice"
FRUITS = {"apple": "사과", "pear": "배", "grape": "포도", "peach": "복숭아", "mandarin": "감귤", "sweetpers": "단감"}
DATAID = os.environ.get("GARAK_GRADE_DATAID") or "data36"
# 감귤로 찾으면 안 나오는 만감류: 공사 가격정보에 '만감 한라봉'처럼 따로 있음 (품목당 하루 1번 더 호출)
EXTRA = {"mandarin": ["한라봉", "레드향", "천혜향", "황금향"]}


def num(x):
    x = re.sub(r"[^\d.\-]", "", str(x or ""))
    try:
        return round(float(x)) if x else None
    except ValueError:
        return None


def unit(u):
    m = re.search(r"([\d.]+)\s*(kg|g)", str(u or ""), re.I)
    if not m:
        return re.sub(r"\s+", "", str(u or "")) or None
    v = float(m.group(1)) / (1000 if m.group(2).lower() == "g" else 1)
    return f"{round(v, 1):g}kg"


def prev_day(d):
    p = d - dt.timedelta(days=1)
    return p - dt.timedelta(days=1) if p.weekday() == 6 else p  # 일요일 제외


def day(gid, gpw, d, name, extra=False):
    q = {"id": gid, "passwd": gpw, "dataid": DATAID, "pagesize": 500, "pageidx": 1, "portal.templet": "false",
         "s_date": d.strftime("%Y%m%d"), "s_date_p": prev_day(d).strftime("%Y%m%d"), "s_date_p7": (d - dt.timedelta(days=7)).strftime("%Y%m%d"),
         "s_pum_nm": "2", "p_pos_gubun": "1", "s_pummok": name}
    txt = fg.get_url(q, gpw)
    if "데이터가 없습니다" in txt or "LIST_COUNT: 0" in txt:
        return []
    try:
        rows = json.loads(txt).get("resultData") or []
    except json.JSONDecodeError:
        raise RuntimeError("JSON이 아닌 응답: " + re.sub(r"\s+", " ", txt)[:150].replace(gpw, "***"))
    out = []
    for r in rows:
        pn = str(r.get("PUM_NM") or "").strip()
        if extra:
            if name not in pn:
                continue
        elif not (pn == name or pn.startswith(name + " ")):
            continue  # '배'로 찾으면 '배추'도 나올 수 있음
        av = num(r.get("AV_P"))
        if not av:
            continue
        out.append([name if extra else (pn[len(name):].strip() or name), unit(r.get("U_NAME")), str(r.get("G_NAME") or "").strip(), av, num(r.get("MA_P")), num(r.get("MI_P"))])
    return out


def main():
    gid, gpw = os.environ.get("GARAK_ID", "").strip(), os.environ.get("GARAK_PW", "").strip()
    if not gid or not gpw:
        print("GARAK_ID / GARAK_PW 가 없습니다.")
        return
    today = dt.datetime.now(fg.KST).date()
    frm, to = os.environ.get("GARAK_FROM"), os.environ.get("GARAK_TO")
    backfill = bool(frm)
    start = dt.date.fromisoformat(frm) if frm else today - dt.timedelta(days=int(os.environ.get("GARAK_DAYS") or config().get("garak_official", {}).get("recent_days", 7)))
    end = dt.date.fromisoformat(to) if to else today
    only = [x for x in (os.environ.get("GARAK_FRUITS") or "").split(",") if x]
    fruits = {k: v for k, v in FRUITS.items() if not only or k in only}
    t0, budget = time.monotonic(), float(os.environ.get("GARAK_MAX_MIN") or 300)
    dates = [end - dt.timedelta(days=i) for i in range((end - start).days + 1)]  # 최근부터
    n, fails, stop = 0, [], None
    for d in dates:
        if stop or (time.monotonic() - t0) / 60 > budget:
            break
        if d.weekday() == 6:
            continue  # 일요일은 경매 없음
        jobs = [(fid, name, False) for fid, name in fruits.items()] + [(fid, x, True) for fid in fruits for x in EXTRA.get(fid, [])]
        for fid, name, extra in jobs:
            yp = OUT / fid / f"{d.year}.json"
            dp = OUT / fid / (f"_done_{name}.json" if extra else "_done.json")
            done = set(json.loads(dp.read_text("utf-8"))) if dp.exists() else set()
            if backfill and d.isoformat() in done:
                continue
            try:
                rows = day(gid, gpw, d, name, extra)
            except fg.LimitHit as e:
                stop = str(e)
                print(f"멈춤 ({d} {fid} {name}): {stop}")
                if fg.LIMIT_FLAG:
                    Path(fg.LIMIT_FLAG).write_text(stop, encoding="utf-8")
                break
            except RuntimeError as e:
                fails.append(f"{d} {fid} {name}: {e}")
                print(fails[-1])
                continue
            yp.parent.mkdir(parents=True, exist_ok=True)
            y = json.loads(yp.read_text("utf-8")) if yp.exists() else {}
            xs = set(EXTRA.get(fid, []))
            # 이번 호출이 맡은 품종 줄만 바꿈 (감귤 기본 호출 ↔ 만감류 호출)
            keep = [r for r in y.get(d.isoformat(), []) if (r[0] != name if extra else r[0] in xs)]
            if rows or keep:
                y[d.isoformat()] = keep + rows
            else:
                y.pop(d.isoformat(), None)
            yp.write_text(json.dumps(dict(sorted(y.items())), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            if d < today - dt.timedelta(days=3):
                done.add(d.isoformat())
                dp.write_text(json.dumps(sorted(done)), encoding="utf-8")
            n += len(rows)
            print(f"{d} {fid} {name}: {len(rows)}줄")
    print(f"이번 실행 호출 {fg.calls}회")
    record("garak_grade", not fails or n > 0, f"등급별 가격 {n}줄, 호출 {fg.calls}회" + (f", 실패 {len(fails)}" if fails else ""), enabled=True, rows=n)


if __name__ == "__main__":
    main()
