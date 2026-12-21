"""공사 공공데이터 dataid 찾기 (품목별등급별가격 등). 아이디·비밀번호는 출력하지 않습니다."""
import os, re, urllib.parse, urllib.request

URL = "http://www.garak.co.kr/homepage/publicdata/dataJsonOpen.do"
pairs = [(n, os.environ.get(n + "_ID", "").strip(), os.environ.get(n + "_PW", "").strip()) for n in ("GARAK", "GARAK2")]
for n, i, p in pairs:
    print(f"{n}_ID: {'있음' if i else '없음'}, {n}_PW: {'있음' if p else '없음'}")
ids = [x.strip() for x in (os.environ.get("DATAIDS") or "").split(",") if x.strip()] or [f"data{k}" for k in range(1, 61)]
E = os.environ.get
q0 = {"pagesize": int(E("PAGESIZE") or 20), "pageidx": 1, "portal.templet": "false", "s_date": E("S_DATE") or "20261219",
      "s_date_p": E("S_DATE_P") or "20261218", "s_date_p7": E("S_DATE_P7") or "20261212",
      "s_pum_nm": "2", "p_pos_gubun": "1", "s_pummok": E("PUMMOK") or "포도", "date": E("S_DATE") or "20261219"}
FULL = int(E("FULL") or 1500)
for n, i, p in pairs:
    if not i or not p:
        continue
    for d in ids:
        q = dict(q0, id=i, passwd=p, dataid=d)
        try:
            with urllib.request.urlopen(urllib.request.Request(URL + "?" + urllib.parse.urlencode(q), headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as r:
                t = r.read().decode("utf-8", "replace")
        except Exception as e:
            t = "ERR " + type(e).__name__
        t = re.sub(r"\s+", " ", t).replace(p, "***").replace(i, "***")
        bad = any(k in t for k in ("권한", "ApiErrorMsg", "인증", "존재하지", "ERROR"))
        print(f"{n} {d}: {'X' if bad else 'O'} {t[:260 if bad else FULL]}")
