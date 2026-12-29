"""과일 관련 최신 뉴스를 받아 data/news.json 에 저장합니다.

기본: 구글 뉴스 RSS(한국어) — 키가 필요 없습니다.
선택: GitHub Secrets에 NAVER_CLIENT_ID, NAVER_CLIENT_SECRET 이 있으면 네이버 뉴스 검색 API도 함께 씁니다.
품목마다 시세·출하와 관련된 검색어 몇 개로 최신순 기사를 받아, 제목이 겹치는 것은 하나만 남깁니다.
표준 라이브러리만 씁니다.
"""
from __future__ import annotations

import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from status import config, record  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "news.json"
KST = dt.timezone(dt.timedelta(hours=9))
URL = "https://openapi.naver.com/v1/search/news.json"

# 품목별 검색어. 제목이나 요약에 must 단어 중 하나가 있어야 남깁니다 (동음이의어 '배' 걸러내기).
TOPICS = {
    "apple": {"q": ["사과 가격", "사과 출하", "사과 작황"], "must": ["사과"]},
    "pear": {"q": ["배 가격 과일", "신고배", "배 출하 과수"], "must": ["신고배", "나주배", "배값", "배 가격", "배 출하", "배 작황", "배 농가", "배 재배", "배 수출", "배 과원", "사과·배", "사과와 배", "과일 배", "·배·", "배·"]},
    "grape": {"q": ["포도 가격", "샤인머스캣 가격"], "must": ["포도", "샤인머스캣", "캠벨"]},
    "peach": {"q": ["복숭아 가격", "복숭아 출하"], "must": ["복숭아"]},
    "mandarin": {"q": ["감귤 가격", "만감류 가격"], "must": ["감귤", "귤", "한라봉", "레드향", "천혜향", "만감"]},
    "sweetpers": {"q": ["단감 가격", "단감 출하"], "must": ["단감", "감 가격"]},
}
KEEP_DAYS = 30
# 쇼핑몰 상품, 번역 기사, 블로그는 뺍니다.
BLOCK_SRC = re.compile(r"toss\.im|vietnam\.vn|blog|cafe|coupang|11st|gmarket|auction|ssg\.com|kurly", re.I)
BLOCK_TITLE = re.compile(r"\d+\s*(kg|g|ml)\s*,|\d+\s*박스|\d+\s*개입|블로그", re.I)


# 과일 이름이 다른 뜻으로도 쓰이는 품목: 농업·과일 쪽 낱말이 함께 있어야 하고, 다른 뜻으로 쓴 기사는 뺍니다.
AGRI = ["과일", "과수", "농가", "농업", "농민", "농협", "재배", "수확", "출하", "작황", "가격", "값", "시세", "경매", "도매", "산지",
        "품종", "수출", "수입", "과원", "생산", "저장", "병해", "화상병", "냉해", "우박", "판로", "직거래", "소비", "유통", "선별",
        "공판장", "가락시장", "명절", "선물", "묘목", "전정", "개화", "착과", "열과", "농촌", "농식품", "농산물", "특산"]
AMBIG = {
    # 사과(謝過): 사과문·사과 편지·논란에 사과 같은 기사
    "apple": {"neg": re.compile(r"사과\s*(문|편지|성명|요구|드립|드린|드려|했|하며|하고|합니|하겠|할\s*것|받)|"
                                r"(논란|의혹|잘못|실수|사태|발언|물의|갑질|파문|막말|해명|피해자|국민|유족|팬|고객|시청자)(에|에게|께|들에게)?\s*(공식\s*)?사과|"
                                r"공식\s*사과|대국민\s*사과|사과\s*방송"),
              "ctx": AGRI + ["사과연구", "사과원", "사과밭", "사과나무", "사과즙", "햇사과", "부사", "홍로", "감홍", "시나노", "후지",
                             "청송", "영주", "충주", "문경", "안동", "밀양", "거창", "장수", "예산", "포천"]},
    "grape": {"neg": re.compile(r"포도(호텔|뮤지엄|당|막|청|나무\s*의자)|포도알\s*(캠페인|스티커)"),
              "ctx": AGRI + ["샤인머스캣", "캠벨", "거봉", "청포도", "포도원", "포도밭"]},
    # 감(느낌·줄임말): '단감' 이 없는 기사만 해당
    "sweetpers": {"neg": re.compile(r"(?!)"), "ctx": AGRI + ["단감", "부유", "차랑", "태추", "곶감", "홍시"]},
}


def ok(row: dict, must: list[str], fid: str | None = None) -> bool:
    text = row["t"] + " " + row.get("d", "")
    if not (any(m in text for m in must) and not BLOCK_SRC.search(row.get("s", "") + " " + (row.get("u") or ""))
            and not BLOCK_TITLE.search(row["t"])):
        return False
    a = AMBIG.get(fid or "")
    if a and (a["neg"].search(text) or not any(w in text for w in a["ctx"])):
        return False
    return True
PER_FRUIT = 12
SIMILAR = 0.35  # 제목이 이만큼 겹치면 같은 소식으로 봄


def clean(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def words(title: str) -> set[str]:
    """제목을 비교용 두 글자 조각으로 (띄어쓰기·조사가 달라도 겹치도록)"""
    return {w[i:i + 2] for w in re.findall(r"[가-힣A-Za-z0-9]+", title) for i in range(len(w) - 1)}


def drop_similar(rows: list[dict], fid: str) -> list[dict]:
    """같은 행사·보도자료를 여러 매체가 쓴 기사는 가장 최근 것 하나만. rows는 최신순"""
    common = set().union(*(words(m) for m in TOPICS[fid]["must"]))
    keep = []
    for r in rows:
        w, at = words(r["t"]) - common, dt.datetime.fromisoformat(r["at"])
        if not any(len(w & w2) >= SIMILAR * min(len(w), len(w2)) and len(w & w2) >= 4 and abs((at2 - at).days) <= 4 for w2, at2 in keep_words(keep, common)):
            keep.append(r)
    return keep


def keep_words(rows, common):
    return [(words(r["t"]) - common, dt.datetime.fromisoformat(r["at"])) for r in rows]


def search(q: str, cid: str, sec: str) -> list[dict]:
    url = URL + "?" + urllib.parse.urlencode({"query": q, "display": 30, "sort": "date"})
    req = urllib.request.Request(url, headers={"X-Naver-Client-Id": cid, "X-Naver-Client-Secret": sec, "User-Agent": "fruit-dashboard/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8")).get("items", [])


GNEWS = "https://news.google.com/rss/search"


def google(q: str) -> list[dict]:
    """구글 뉴스 RSS를 네이버 결과와 같은 모양으로 바꿔 돌려줍니다."""
    url = GNEWS + "?" + urllib.parse.urlencode({"q": q + " when:14d", "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (fruit-dashboard)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return parse_rss(r.read())


def parse_rss(raw: bytes) -> list[dict]:
    out = []
    for it in ET.fromstring(raw).iter("item"):
        src = it.find("source")
        name = (src.text or "").strip() if src is not None else ""
        title = it.findtext("title") or ""
        if name and title.endswith(" - " + name):
            title = title[: -len(name) - 3]
        out.append({"title": title, "description": "", "pubDate": it.findtext("pubDate"),
                    "originallink": it.findtext("link"), "link": it.findtext("link"), "press": name})
    return out


def google_real_url(link: str) -> str | None:
    """구글 뉴스 중계 주소(news.google.com/rss/articles/…)를 원래 기사 주소로 바꿉니다. 실패하면 None."""
    m = re.search(r"/articles/([^?/]+)", link or "")
    if not m or "news.google.com" not in link:
        return None
    aid = m.group(1)
    try:
        req = urllib.request.Request(f"https://news.google.com/articles/{aid}?hl=ko&gl=KR&ceid=KR:ko", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            page = r.read().decode("utf-8", "replace")
        sg = re.search(r'data-n-a-sg="([^"]+)"', page)
        ts = re.search(r'data-n-a-ts="([^"]+)"', page)
        if not sg or not ts:
            return None
        inner = json.dumps(["garturlreq", [["X", "X", ["X", "X"], None, None, 1, 1, "KR:ko", None, 1, None, None, None, None, None, 0, 1],
                                           "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0], aid, int(ts.group(1)), sg.group(1)])
        body = urllib.parse.urlencode({"f.req": json.dumps([[["Fbv4je", inner]]])}).encode()
        req = urllib.request.Request("https://news.google.com/_/DotsSplashUi/data/batchexecute", data=body,
                                     headers={"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            txt = r.read().decode("utf-8", "replace")
        data = json.loads(txt.split("\n\n", 1)[1])
        url = json.loads(data[0][2])[1]
        return url if url.startswith("http") else None
    except Exception as e:  # 바꾸지 못하면 앱이 제목 검색 링크로 대신 엽니다
        print("구글 주소 변환 실패:", e)
        return None


def source_of(link: str) -> str:
    host = urllib.parse.urlparse(link).hostname or ""
    return re.sub(r"^(www|m|news)\.", "", host)


def main():
    conf = config().get("news", {})
    if conf.get("enabled") is False:
        print("관리자 설정에서 뉴스 수집이 꺼져 있습니다.")
        record("news", True, "꺼짐(관리자 설정)", enabled=False)
        return
    for fid, kws in (conf.get("keywords") or {}).items():
        if fid in TOPICS and kws:
            TOPICS[fid]["q"] = [k for k in kws if k.strip()][:5]
    global KEEP_DAYS
    KEEP_DAYS = int(conf.get("keep_days", KEEP_DAYS))
    cid, sec = os.environ.get("NAVER_CLIENT_ID", "").strip(), os.environ.get("NAVER_CLIENT_SECRET", "").strip()
    engines = [("구글 뉴스", google)]
    if cid and sec:
        engines.append(("네이버", lambda q: search(q, cid, sec)))
    else:
        print("네이버 키가 없어 구글 뉴스 RSS만 씁니다.")
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"items": {}}
    cutoff = dt.datetime.now(KST) - dt.timedelta(days=KEEP_DAYS)
    out, fails, fixes, waits = {}, [], [0], [0]
    for fid, t in TOPICS.items():
        seen, rows = set(), []
        for it in old.get("items", {}).get(fid, []):
            if not ok(it, t["must"], fid):
                continue
            rows.append(it)
            seen.add(re.sub(r"\W", "", it["t"])[:30])
        for q, (ename, fn) in [(q, e) for q in t["q"] for e in engines]:
            try:
                time.sleep(2)  # 잇달아 부르면 구글이 막음(429)
                try:
                    got = fn(q)
                except (urllib.error.URLError, TimeoutError) as e:  # 요청 과다(429)·서버 일시 오류(5xx)·끊김은 쉬었다가 다시. 한 번 실행에 최대 10번
                    code = getattr(e, "code", None)
                    if (code and code != 429 and code < 500) or waits[0] >= 10:
                        raise
                    waits[0] += 1
                    time.sleep(30)
                    got = fn(q)
            except Exception as e:  # 한 검색어가 실패해도 나머지는 계속
                print(f"{fid} '{q}' {ename} 실패: {e}")
                fails.append(f"{ename} {q}: {e}")
                continue
            for it in got:
                title, desc = clean(it.get("title")), clean(it.get("description"))
                key = re.sub(r"\W", "", title)[:30]
                if key in seen:
                    continue
                seen.add(key)
                d = email.utils.parsedate_to_datetime(it["pubDate"]).astimezone(KST)
                link = it.get("originallink") or it.get("link")
                row = {"t": title, "d": desc[:160], "u": link, "n": it.get("link"), "s": it.get("press") or source_of(link), "at": d.isoformat(timespec="minutes")}
                if ok(row, t["must"], fid):
                    rows.append(row)
        rows = [r for r in rows if dt.datetime.fromisoformat(r["at"]) >= cutoff]
        rows.sort(key=lambda r: r["at"], reverse=True)
        out[fid] = drop_similar(rows, fid)[:PER_FRUIT]
        for r in out[fid]:  # 보여 줄 기사만 원래 주소로 바꿈 (구글 요청을 줄임)
            if "news.google.com" in (r.get("u") or "") and fixes[0] < 80:
                fixes[0] += 1
                r["u"] = google_real_url(r["u"]) or r["u"]
        print(f"{fid}: {len(out[fid])}건")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    n = sum(len(v) for v in out.values())
    record("news", not fails or n > 0, f"기사 {n}건" + (f", 실패 {len(fails)}: {fails[-1]}" if fails else ""), enabled=True, items=n)
    OUT.write_text(json.dumps({"fetched_at": dt.datetime.now(KST).isoformat(timespec="minutes"), "source": " + ".join(e[0] for e in engines), "items": out}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
