# -*- coding: utf-8 -*-
"""
기상청 API허브에서 종관(ASOS)·방재(AWS) 일자료를 전국 전 지점 받아 지점별 CSV로 쌓는다.

  python collect/weather/fetch_weather.py                     # 빠진 날 + 최근 3일 다시 받기
  python collect/weather/fetch_weather.py --start 2015-01-01   # 과거 자료 채우기 (MAX_DAYS 만큼씩)
  python collect/weather/fetch_weather.py --probe              # 접속·자료 모양만 확인 (저장 안 함)

필요: 환경변수 KMA_API_KEY (기상청 API허브 authKey, GitHub Secrets 에 저장)
표준 라이브러리만 사용 (설치할 패키지 없음).

저장
  data/weather/{asos,aws}/<지점번호>.csv          2025년까지 일자료 (date 오름차순, 다시 쓰지 않음)
  data/weather/{asos,aws}/<연도>/<지점번호>.csv   2026년부터 해마다 한 파일. 매일 올해 파일만 바뀌어 저장소가 덜 커짐
  data/weather/stations.json         지점 목록 (번호·이름·위경도·고도·관측망)
  data/weather/done.json             이미 받은 날짜 (관측망별)

API (기상청 API허브, https://apihub.kma.go.kr/api/typ01/url/)
  kma_sfcdd3.php  : ASOS 일자료 기간조회. stn=0 이면 전 지점. 공백 구분 고정 열.
  sfc_aws_day.php : AWS 일자료(요소별). obs=ta_max|ta_min|rn_day|ws_max|ws_ins_max ...
                    줄 모양: YYYYMMDD STN LON LAT HT 값 지점이름
  awsh.php        : AWS 매시 자료. 일평균 기온·습도·풍속은 1~24시 평균(18시간 이상일 때)으로 계산.
"""
import argparse
import csv
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DATA = os.path.join(ROOT, 'data', 'weather')
BASE = 'https://apihub.kma.go.kr/api/typ01/url/'
try:  # 회원 유형에 따라 API허브 호출 주소(도메인)가 다를 수 있어 설정으로 바꿀 수 있게 함
    with open(os.path.join(ROOT, 'config', 'sources.json'), encoding='utf-8') as _f:
        BASE = (json.load(_f).get('weather', {}).get('base_url') or BASE).rstrip('/') + '/'
except (OSError, ValueError):
    pass
KST = dt.timezone(dt.timedelta(hours=9))

# ── ASOS (kma_sfcdd3) 열 번호 → 저장 열 ───────────────────────────
#   0 TM, 1 STN, 2 WS_AVG, 5 WS_MAX, 8 WS_INS, 10 TA_AVG, 11 TA_MAX, 13 TA_MIN, 15 TD_AVG,
#   16 TS_AVG, 17 TG_MIN, 18 HM_AVG, 19 HM_MIN, 22 EV_S, 25 PA_AVG, 31 CA_TOT, 32 SS_DAY,
#   33 SS_DUR, 35 SI_DAY, 38 RN_DAY, 40 RN_DUR
ASOS_COLS = [
    ('tavg', 10), ('tmax', 11), ('tmin', 13), ('rain', 38), ('sunshine', 32), ('solar', 35),
    ('rh', 18), ('rh_min', 19), ('ws', 2), ('ws_max', 5), ('ws_ins', 8), ('td', 15),
    ('ts', 16), ('tg_min', 17), ('pa', 25), ('evap', 22), ('cloud', 31), ('rain_dur', 40),
]
ASOS_FIELDS = ['date'] + [k for k, _ in ASOS_COLS]

# ── AWS ─────────────────────────────────────────────────────────
AWS_DAY_OBS = [('tmax', 'ta_max'), ('tmin', 'ta_min'), ('rain', 'rn_day'),
               ('ws_max', 'ws_max'), ('ws_ins', 'ws_ins_max')]
AWS_HOURLY = [('tavg', 2, -50, 50), ('ws', 4, 0, 70), ('rh', 7, 0, 100)]   # awsh.php 열: TM STN TA WD WS RN_DAY RN_HR1 HM PA PS
AWS_FIELDS = ['date', 'tavg', 'tmax', 'tmin', 'rain', 'rh', 'ws', 'ws_max', 'ws_ins']
MIN_HOURS = 18

# ASOS 지점 이름 (응답에 이름이 없어 기본값으로 둠. AWS 응답 이름이 있으면 그쪽을 씀)
ASOS_NAMES = {'90': '속초', '93': '북춘천', '95': '철원', '98': '동두천', '99': '파주', '100': '대관령', '101': '춘천', '102': '백령도', '104': '북강릉', '105': '강릉', '106': '동해', '108': '서울', '112': '인천', '114': '원주', '115': '울릉도', '119': '수원', '121': '영월', '127': '충주', '129': '서산', '130': '울진', '131': '청주', '133': '대전', '135': '추풍령', '136': '안동', '137': '상주', '138': '포항', '140': '군산', '143': '대구', '146': '전주', '152': '울산', '155': '창원', '156': '광주', '159': '부산', '162': '통영', '165': '목포', '168': '여수', '169': '흑산도', '170': '완도', '172': '고창', '174': '순천', '175': '진도', '177': '홍성', '184': '제주', '185': '고산', '188': '성산', '189': '서귀포', '192': '진주', '201': '강화', '202': '양평', '203': '이천', '211': '인제', '212': '홍천', '216': '태백', '217': '정선군', '221': '제천', '226': '보은', '232': '천안', '235': '보령', '236': '부여', '238': '금산', '239': '세종', '243': '부안', '244': '임실', '245': '정읍', '247': '남원', '248': '장수', '251': '고창군', '252': '영광군', '253': '김해시', '254': '순창군', '255': '북창원', '257': '양산시', '258': '보성군', '259': '강진군', '260': '장흥', '261': '해남', '262': '고흥', '263': '의령군', '264': '함양군', '266': '광양시', '268': '진도군', '271': '봉화', '272': '영주', '273': '문경', '276': '청송군', '277': '영덕', '278': '의성', '279': '구미', '281': '영천', '283': '경주시', '284': '거창', '285': '합천', '288': '밀양', '289': '산청', '294': '거제', '295': '남해'}

CALLS = {'n': 0}
T0 = time.time()
TIME_BUDGET = float(os.environ.get('TIME_BUDGET_MIN', 100)) * 60   # 워크플로 제한(120분) 전에 저장하고 끝냄


def out_of_time():
    return time.time() - T0 > TIME_BUDGET


DAILY_CAP = int(os.environ.get('KMA_DAILY_CAP', 27000))   # 기관회원 하루 30,000건의 90% (2026-12-22 요청)
CAP_MARGIN = 750      # 한 묶음(30일×24시간 ≈ 720건)을 시작해도 한도를 넘지 않게 남겨 두는 여유
CAP = {'prior': 0}                                        # 오늘(한국시간) 앞선 실행들이 쓴 호출 수


def over_cap():
    return CAP['prior'] + CALLS['n'] + CAP_MARGIN > DAILY_CAP
NOTES = []          # 상태에 남길 안내 (예: 활용신청 안 된 API)


class LimitReached(Exception):
    """기상청 '일일 최대 호출 건수 제한'. 잘못이 아니라 한도이므로 멈추고 다음 실행에서 이어 받음."""


class KmaDenied(Exception):
    """API허브가 거부 (인증키 오류·활용신청 안 됨). 메시지에 이유가 들어 있음."""


def denied_note(endpoint, e):
    n = f'{endpoint}: {e}'
    if n not in NOTES:
        NOTES.append(n)
    log('  ' + n)


def log(*a):
    print(*a, flush=True)


# ── 호출 ────────────────────────────────────────────────────────
def kma(endpoint, params, tries=4):
    key = os.environ.get('KMA_API_KEY', '').strip()
    if not key:
        raise SystemExit('인증키 없음: 관리자 메뉴 › API 인증키에서 KMA_API_KEY 를 넣어 주세요')
    url = BASE + endpoint + '?' + urllib.parse.urlencode({**params, 'help': 0, 'authKey': key})
    last = ''
    for i in range(tries):
        if i:
            time.sleep((5, 20, 60)[min(i - 1, 2)])
        CALLS['n'] += 1
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                text = r.read().decode('euc-kr', errors='replace')
            if text.lstrip().startswith('{') or '<html' in text[:300].lower():   # 오류는 JSON 으로 옴 (예: 인증키 오류, 호출 한도)
                try:
                    msg = json.loads(text).get('result', {}).get('message', text[:100])
                except ValueError:
                    msg = '인증키가 틀렸거나 이 API 활용신청이 아직 승인되지 않았습니다'
                if '최대 호출' in str(msg):
                    raise LimitReached(str(msg))
                raise SystemExit(f'{endpoint}: 기상청 API허브 오류 - {msg}')
            return text
        except urllib.error.HTTPError as e:  # 오류 본문에 이유가 옴 (키 오류, 미신청 API, 호출 한도)
            body = ''
            try:
                body = e.read().decode('utf-8', errors='replace')
                body = json.loads(body).get('result', {}).get('message', body)
            except Exception:
                pass
            body = ' '.join(str(body).split())[:160].replace(key, '***')
            last = f'HTTP {e.code} {body}'
            if e.code in (401, 403) and '최대 호출' in body:
                raise LimitReached(body)
            if e.code in (401, 403):
                raise KmaDenied(f'HTTP {e.code} - {body or "인증키가 틀렸거나 이 API 활용신청이 안 되어 있습니다"}')
        except Exception as e:  # 오류 메시지에 키가 든 URL 이 섞일 수 있어 이유만 남김
            last = f'{e.__class__.__name__}: {getattr(e, "reason", "")}'.replace(key, '***')[:120]
    raise RuntimeError(f'{endpoint} 호출 실패 ({tries}번): {last}')


def rows(text):
    return [l.split() for l in text.splitlines() if l.strip() and not l.lstrip().startswith('#')]


# 결측 표시. 기온 항목은 종관·방재 모두 -99.0 이 결측이고 -9.0 은 실제 기온 (2023-01 한 달치로 확인:
# 종관 최저기온 -9.0 18번, -8.9 14번, -9.1 13번). 강수·일조·습도의 -9.0 은 결측이지만 lo=0 으로 걸러짐.
MISSING = {-99.0, -99.9, -999.0, -9999.0}
MISSING_ASOS = MISSING


def num(s, lo=-80.0, hi=None, miss=MISSING):
    try:
        v = float(s)
    except (TypeError, ValueError):
        return None
    # 기상청 결측 표시는 -9, -99, -999 같은 정해진 값 (영하 9도 아래 기온은 진짜 값이라 살려 둠)
    if v in miss or v < lo or (hi is not None and v > hi):
        return None
    return v


def ymd(d):
    return d.strftime('%Y%m%d')


def iso(s8):
    return f'{s8[:4]}-{s8[4:6]}-{s8[6:8]}'


# ── ASOS ────────────────────────────────────────────────────────
def parse_asos(text):
    """→ {stn: {date: {col: val}}}"""
    out = {}
    for t in rows(text):
        if len(t) < 41 or not (t[0].isdigit() and len(t[0]) >= 8):
            continue
        d, stn = iso(t[0][:8]), t[1]
        if not stn.isdigit() or int(stn) < 90:     # 종관 지점번호는 90~299. 0·8·9 같은 행은 기록만 하고 버림
            log(f'  [확인] 종관 응답에 지점번호 {stn} 행이 있어 건너뜀: {" ".join(t)[:160]}')
            continue
        rec = {}
        for k, i in ASOS_COLS:
            lo = 0 if k in ('rain', 'sunshine', 'solar', 'rh', 'rh_min', 'ws', 'ws_max', 'ws_ins',
                            'evap', 'cloud', 'rain_dur') else -60
            rec[k] = num(t[i], lo=lo, miss=MISSING_ASOS)
        # 강수 -9.0 은 '강수 없음'으로 오는 경우가 많음 → 기온이 있으면 0
        if rec['rain'] is None and rec['tmax'] is not None:
            try:
                if float(t[38]) == -9.0:
                    rec['rain'] = 0.0
            except ValueError:
                pass
        out.setdefault(stn, {})[d] = rec
    return out


ASOS_MODE = {'range': True}   # kma_sfcdd3(기간조회) 활용신청이 없으면 kma_sfcdd(하루씩)로 받음


def asos_day(d):
    return parse_asos(kma('kma_sfcdd.php', {'tm': ymd(d), 'stn': 0, 'disp': 0}))


def fetch_asos(d1, d2):
    """d1~d2 전 지점. 한 번에 기간조회, 비면 하루씩."""
    if not ASOS_MODE['range']:
        res = {}
        for d in daterange(d1, d2):
            try:
                day = asos_day(d)
            except RuntimeError as e:      # 하루 실패는 건너뛰고 다음 실행 때 다시 받음
                log(f'  ASOS {d} 실패: {e}')
                continue
            for stn, v in day.items():
                res.setdefault(stn, {}).update(v)
        return res
    try:
        res = parse_asos(kma('kma_sfcdd3.php', {'tm1': ymd(d1), 'tm2': ymd(d2), 'stn': 0, 'disp': 0}))
    except KmaDenied as e:
        log(f'  kma_sfcdd3(기간조회) 사용 불가({e}) → kma_sfcdd(하루씩)로 받습니다')
        ASOS_MODE['range'] = False
        return fetch_asos(d1, d2)
    days = {d for v in res.values() for d in v}
    if d1 != d2 and len(days) < (d2 - d1).days + 1:
        res = {}
        d = d1
        while d <= d2:
            for stn, v in parse_asos(kma('kma_sfcdd3.php', {'tm1': ymd(d), 'tm2': ymd(d), 'stn': 0, 'disp': 0})).items():
                res.setdefault(stn, {}).update(v)
            d += dt.timedelta(days=1)
    return res


# ── AWS ─────────────────────────────────────────────────────────
AWS_NO_HOURLY = {'on': False}


def fetch_aws_day(day, meta, hourly=True):
    """하루 전 지점 → {stn: {col: val}}"""
    D = ymd(day)
    out = {}
    for col, obs in AWS_DAY_OBS:
        for t in rows(kma('sfc_aws_day.php', {'tm1': D, 'tm2': D, 'obs': obs, 'stn': 0, 'disp': 0})):
            if len(t) < 6 or not t[0][:8].isdigit():
                continue
            stn = t[1]
            try:
                meta.setdefault(stn, {}).update(lon=float(t[2]), lat=float(t[3]), ht=float(t[4]))
                if len(t) >= 7:
                    meta[stn]['name'] = ' '.join(t[6:])
            except ValueError:
                pass
            lo = 0 if col in ('rain', 'ws_max', 'ws_ins') else -60
            out.setdefault(stn, {})[col] = num(t[5], lo=lo)
    if hourly and not AWS_NO_HOURLY['on']:
        for stn, rec in fetch_aws_hourly(day).items():
            out.setdefault(stn, {}).update(rec)
    return out


HOURLY_RANGE_DAYS = 25           # awsh 기간조회는 tm2와 상관없이 최근 30일치만 돌려줌 (2026-12 확인)
HOURLY_MODE = {'range': True}   # awsh tm1~tm2 로 하루치를 한 번에 (안 되면 24번 나눠 부름)


def _hourly_mean(texts, day):
    """awsh 응답들 → {stn: {tavg, ws, rh}}. 그날 01시~다음날 00시 정시만, 18시간 이상일 때 평균."""
    base = dt.datetime(day.year, day.month, day.day)
    want = {(base + dt.timedelta(hours=h)).strftime('%Y%m%d%H00') for h in range(1, 25)}
    seen, acc = set(), {}
    for tx in texts:
        for t in rows(tx):
            if len(t) < 8 or t[0][:12] not in want or (t[0][:12], t[1]) in seen:
                continue
            seen.add((t[0][:12], t[1]))
            a = acc.setdefault(t[1], {k: [] for k, *_ in AWS_HOURLY})
            for k, i, lo, hi in AWS_HOURLY:
                v = num(t[i], lo=lo, hi=hi)
                if v is not None:
                    a[k].append(v)
    out = {}
    for stn, a in acc.items():
        out[stn] = {k: (round(sum(xs) / len(xs), 1) if len(xs) >= MIN_HOURS else None) for k, xs in a.items()}
    return out, len({tm for tm, _ in seen})


def fetch_aws_hourly(day):
    """AWS 매시자료(awsh) 1~24시 평균 → {stn: {tavg, ws, rh}}.
    활용신청이 없으면 빈 dict (AWS_NO_HOURLY 켜짐)."""
    if AWS_NO_HOURLY['on']:
        return {}
    D, N = ymd(day), ymd(day + dt.timedelta(days=1))
    try:
        # 기간조회(tm1~)는 최근 약 30일까지만 돌려줌 → 최근 날짜만 한 번에, 그 전은 24번 나눠 받음
        if HOURLY_MODE['range'] and (dt.date.today() - day).days <= HOURLY_RANGE_DAYS:
            out, hours = _hourly_mean([kma('awsh.php', {'tm1': D + '0100', 'tm2': N + '0000', 'stn': 0})], day)
            if hours >= MIN_HOURS:
                return out
            log(f'  awsh 기간조회 결과가 {hours}시간뿐이라 시간별로 나눠 받습니다 ({day})')
        base = dt.datetime(day.year, day.month, day.day)
        tms = [(base + dt.timedelta(hours=h)).strftime('%Y%m%d%H00') for h in range(1, 25)]
        with ThreadPoolExecutor(max_workers=6) as ex:
            texts = list(ex.map(lambda tm: kma('awsh.php', {'tm': tm, 'stn': 0}), tms))
        out, hours = _hourly_mean(texts, day)
        if not out:
            raise RuntimeError('awsh 응답에 자료가 없음')
        return out
    except KmaDenied as e:   # 매시자료 활용신청이 없으면 평균 없이 진행
        denied_note('awsh.php(AWS 평균기온·습도·풍속)', e)
        AWS_NO_HOURLY['on'] = True
        return {}


def fetch_aws_range(d1, d2, meta):
    """AWS 일자료(sfc_aws_day) d1~d2 전 지점, 요소마다 한 번씩 → {date: {stn: {col: val}}}"""
    out = {}
    for col, obs in AWS_DAY_OBS:
        for t in rows(kma('sfc_aws_day.php', {'tm1': ymd(d1), 'tm2': ymd(d2), 'obs': obs, 'stn': 0, 'disp': 0})):
            if len(t) < 6 or not t[0][:8].isdigit():
                continue
            stn = t[1]
            try:
                meta.setdefault(stn, {}).update(lon=float(t[2]), lat=float(t[3]), ht=float(t[4]))
                if len(t) >= 7:
                    meta[stn]['name'] = ' '.join(t[6:])
            except ValueError:
                pass
            lo = 0 if col in ('rain', 'ws_max', 'ws_ins') else -60
            out.setdefault(iso(t[0][:8]), {}).setdefault(stn, {})[col] = num(t[5], lo=lo)
    return out


# ── 저장 ────────────────────────────────────────────────────────
YEAR_FILES_FROM = 2026     # 이 해부터 연도별 파일. 화면은 stations.json 의 year_files_from 을 보고 읽음


def station_path(net, stn, date):
    """그 날짜가 들어가는 파일"""
    y = date[:4]
    return os.path.join(DATA, net, y, f'{stn}.csv') if int(y) >= YEAR_FILES_FROM else os.path.join(DATA, net, f'{stn}.csv')


def year_dirs(net):
    d = os.path.join(DATA, net)
    return sorted(y for y in os.listdir(d) if y.isdigit() and os.path.isdir(os.path.join(d, y))) if os.path.isdir(d) else []


def read_station(net, stn):
    """한 지점의 모든 날짜 → {date: row} (날짜 오름차순)"""
    out = {}
    for p in [os.path.join(DATA, net, f'{stn}.csv')] + [os.path.join(DATA, net, y, f'{stn}.csv') for y in year_dirs(net)]:
        out.update(read_csv(p))
    return out


def read_csv(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return {r['date']: r for r in csv.DictReader(f)}


def merge_station(net, stn, fields, new):
    """new: {date: {col: val}} 를 그 날짜가 들어가는 파일에만 덮어써 병합"""
    parts = {}
    for d, rec in new.items():
        parts.setdefault(station_path(net, stn, d), {})[d] = rec
    for path, recs in parts.items():
        merge_file(path, fields, recs)


def merge_file(path, fields, new):
    old = read_csv(path)
    for d, rec in new.items():
        row = dict(old.get(d, {}), date=d)      # 새 값이 없는 칸은 기존 값을 그대로 둠
        for k in fields[1:]:
            v = rec.get(k)
            if v is not None:
                row[k] = f'{v:.1f}' if isinstance(v, float) else str(v)
            else:
                row.setdefault(k, '')
        if all(row.get(k, '') == '' for k in fields[1:]):
            continue
        old[d] = row
    if not old:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        w.writeheader()
        for d in sorted(old):
            w.writerow({k: old[d].get(k, '') for k in fields})


def cold_days(net, days):
    """지점 자료에서 최저기온이 영하 9도 아래인 날(days 중) → set"""
    out = set()
    for folder in [os.path.join(DATA, net)] + [os.path.join(DATA, net, y) for y in year_dirs(net)]:
        for fn in os.listdir(folder):
            if not fn.endswith('.csv'):
                continue
            for d, r in read_csv(os.path.join(folder, fn)).items():
                if d in days and d not in out and r.get('tmin') not in (None, ''):
                    try:
                        if float(r['tmin']) < -9:
                            out.add(d)
                    except ValueError:
                        pass
    return out


def load_json(path, default):
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    return default


def save_json(path, obj, compact=False):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=None if compact else 1, sort_keys=True)


def daterange(d1, d2):
    d = d1
    while d <= d2:
        yield d
        d += dt.timedelta(days=1)


def consecutive_chunks(days, size):
    """정렬된 날짜 목록 → 연속 구간 [(시작, 끝)] (각 size 일 이하)"""
    out = []
    if not days:
        return out
    s0 = prev = days[0]
    for d in days[1:] + [None]:
        if d is None or (d - prev).days != 1 or (d - s0).days >= size:
            out.append((s0, prev))
            s0 = d
        prev = d
    return out


def hourly_many(day_strs):
    """여러 날의 매시 평균을 병렬로 → [(날짜, {stn: rec})]. 실패한 날은 빠짐."""
    def one(ds):
        try:
            return ds, fetch_aws_hourly(dt.date.fromisoformat(ds))
        except RuntimeError as e:
            log(f'  AWS 평균 {ds} 실패: {e}')
            return ds, None
    with ThreadPoolExecutor(max_workers=4) as ex:
        return [(ds, v) for ds, v in ex.map(one, day_strs) if v]


# ── 메인 ────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--start', help='이 날짜부터 빠진 날을 채움 (YYYY-MM-DD). 없으면 done.json 의 첫 날 또는 30일 전')
    ap.add_argument('--end', help='마지막 날 (기본: 어제)')
    ap.add_argument('--max-days', type=int, default=int(os.environ.get('MAX_DAYS', 6000)),
                    help='한 번 실행에 받을 최대 일수 (관측망별)')
    ap.add_argument('--asos-max-days', type=int, default=int(os.environ.get('ASOS_MAX_DAYS', 5000)),
                    help='종관은 한 달씩 받아 호출이 적어 한 번에 많이 받음')
    ap.add_argument('--refresh', type=int, default=3, help='최근 며칠은 늘 다시 받음 (자료 정정 반영)')
    ap.add_argument('--network', choices=['asos', 'aws', 'all'], default='all')
    ap.add_argument('--no-hourly', action='store_true', help='AWS 일평균(기온·습도·풍속) 계산 생략 → 호출 24회/일 절약')
    ap.add_argument('--hourly-days', type=int, default=int(os.environ.get('HOURLY_DAYS', 5000)),
                    help='이미 받은 AWS 날짜 중 평균값이 빈 날을 한 번에 며칠 채울지')
    ap.add_argument('--probe', action='store_true')
    a = ap.parse_args()

    yesterday = dt.datetime.now(KST).date() - dt.timedelta(days=1)
    end = dt.date.fromisoformat(a.end) if a.end else yesterday

    if a.probe:
        log(f'호출 주소: {BASE}')
        D = ymd(end)
        ok = {}
        def tryrows(ep, params):
            try:
                r = rows(kma(ep, params)); ok[ep] = len(r); return r
            except KmaDenied as e:
                denied_note(ep, e); ok[ep] = None; return []
        # 결측 표시 확인: 도움말에서 결측 설명, 한파일(2023-01-25) 값 분포
        def vals(rs, i):
            out = []
            for t in rs:
                try:
                    out.append(float(t[i]))
                except (IndexError, ValueError):
                    pass
            return out
        try:
            rs = rows(kma('kma_sfcdd3.php', {'tm1': '20230101', 'tm2': '20230131', 'stn': 0, 'disp': 0}))
            for i, nm in ((10, 'TA_AVG'), (11, 'TA_MAX'), (13, 'TA_MIN'), (15, 'TD'), (16, 'TS'), (17, 'TG_MIN'), (18, 'HM_AVG'), (32, 'SS_DAY'), (38, 'RN_DAY')):
                v = vals(rs, i)
                log(f'[결측] ASOS 2023-01 {nm} {len(v)}개: -9.0 {sum(x == -9 for x in v)}, -8.9 {sum(x == -8.9 for x in v)}, -9.1 {sum(x == -9.1 for x in v)}, -99 {sum(x == -99 for x in v)}, -50 미만 {sorted(set(x for x in v if x < -50))[:4]}')
        except Exception as e:
            log(f'[결측] ASOS 한 달 실패: {e}')
        C = '20230125'
        for ep, prm, i in (('kma_sfcdd3.php', {'tm1': C, 'tm2': C}, 13), ('sfc_aws_day.php', {'tm1': C, 'tm2': C, 'obs': 'ta_min'}, 5), ('awsh.php', {'tm': C + '0600'}, 2)):
            try:
                v = vals(rows(kma(ep, {**prm, 'stn': 0, 'disp': 0})), i)
                log(f'[결측] {ep} {C} 기온 {len(v)}개: -9.0 정확히 {sum(x == -9 for x in v)}, -9 미만~-50 {sum(-50 <= x < -9 for x in v)}, -50 미만 {sum(x < -50 for x in v)} ({sorted(set(x for x in v if x < -50))[:5]}), -8.9~-9.1 근처 {sorted(x for x in v if -9.6 < x < -8.4)[:12]}')
            except Exception as e:
                log(f'[결측] {ep} 실패: {e}')
        for ep, prm in (('kma_sfcdd3.php', {'tm1': D, 'tm2': D}), ('kma_sfcdd.php', {'tm': D})):
            r = tryrows(ep, {**prm, 'stn': 0, 'disp': 0})
            log(f'{ep} {D}: {len(r)}줄, 열 {len(r[0]) if r else 0}개')
            for l in r[:2]:
                log('  ', ' '.join(l)[:200])
        for _, obs in AWS_DAY_OBS:
            r = tryrows('sfc_aws_day.php', {'tm1': D, 'tm2': D, 'obs': obs, 'stn': 0, 'disp': 0})
            log(f'AWS {obs}: {len(r)}줄  예: {" ".join(r[0])[:120] if r else "-"}')
        r = tryrows('awsh.php', {'tm': D + '1500', 'stn': 0})
        log(f'AWS 매시 15시: {len(r)}줄  예: {" ".join(r[0])[:120] if r else "-"}')
        # 속도 올리기용 시험: 기간조회·일평균 요소가 되는지
        D7 = ymd(end - dt.timedelta(days=6))
        r = tryrows('sfc_aws_day.php', {'tm1': D7, 'tm2': D, 'obs': 'ta_max', 'stn': 0, 'disp': 0})
        log(f'[시험] AWS 일자료 7일 기간조회: {len(r)}줄, 날짜 {len({t[0][:8] for t in r})}개')
        for obs in ():
            r = tryrows('sfc_aws_day.php', {'tm1': D, 'tm2': D, 'obs': obs, 'stn': 0, 'disp': 0})
            log(f'[시험] AWS 일자료 obs={obs}: {len(r)}줄  예: {" ".join(r[0])[:100] if r else "-"}')
        nd = ymd(end + dt.timedelta(days=1))
        for t1, t2 in ((D + '0100', nd + '0000'),):
            r = tryrows('awsh.php', {'tm1': t1, 'tm2': t2, 'stn': 0})
            ts = sorted({t[0] for t in r})
            log(f'[시험] AWS 매시 기간 {t1}~{t2}: {len(r)}줄, 시각 {len(ts)}개 {ts[:3]} … {ts[-3:]}')
        lab = {'kma_sfcdd3.php': 'ASOS 기간조회', 'kma_sfcdd.php': 'ASOS 일자료', 'sfc_aws_day.php': 'AWS 일자료', 'awsh.php': 'AWS 매시'}
        parts = [f'{lab[k]} {"활용신청 필요" if v is None else f"{v}줄"}' for k, v in ok.items()]
        n_asos = max(ok.get('kma_sfcdd3.php') or 0, ok.get('kma_sfcdd.php') or 0)
        record(n_asos > 0, '접속 확인: ' + ', '.join(parts), enabled=True)
        return

    os.makedirs(os.path.join(DATA, 'asos'), exist_ok=True)
    os.makedirs(os.path.join(DATA, 'aws'), exist_ok=True)
    done_path = os.path.join(DATA, 'done.json')
    st_path = os.path.join(DATA, 'stations.json')
    done = load_json(done_path, {'asos': [], 'aws': []})
    today = dt.datetime.now(KST).date().isoformat()
    # 기상청 한도는 날짜가 아니라 최근 24시간 기준으로 셈 (2026-12-26 확인: 전날 낮 26,659건 + 다음 날 낮 약 3,000건에서 막힘)
    # → 실행마다 [시작 시각, 호출 수] 를 남기고 최근 24시간 합으로 한도를 봄
    now = dt.datetime.now(dt.timezone.utc)
    log24 = [x for x in done.get('calls_log', [])
             if now - dt.datetime.fromisoformat(x[0]) < dt.timedelta(hours=25)]
    c = done.get('calls', {})
    if not log24 and c.get('date') == today:      # 예전 형식에서 넘어올 때
        log24 = [[now.isoformat(timespec='seconds'), c.get('n', 0)]]
    CAP['prior'] = sum(x[1] for x in log24)
    run_stamp = now.isoformat(timespec='seconds')
    log(f'최근 24시간 앞서 쓴 호출 {CAP["prior"]}회 / 한도 {DAILY_CAP}회')

    def save_done():
        done['calls'] = {'date': today, 'n': CAP['prior'] + CALLS['n'], 'window': '최근 24시간'}
        done['calls_log'] = log24 + [[run_stamp, CALLS['n']]]   # log24 는 이번 실행 전 기록
        save_json(done_path, done, compact=True)
    stations = load_json(st_path, {'asos': {}, 'aws': {}})
    meta = {}

    # 한 번만: 예전 수집기가 -9 이하 값을 결측으로 버렸음 → 받은 날 모두 다시 받기 (2026-12-22 수정)
    # 1단계 일자료 전체 재수집(호출 적음), 2단계 영하 9도 아래가 있던 날은 AWS 평균도 다시 계산
    if not a.probe and done.get('fix_neg9') is None:
        done['fix_neg9'] = {'stage': 'daily', 'asos': done.get('asos', []), 'aws': done.get('aws', [])}
        done['asos'], done['aws'] = [], []
        log('[보정] 영하 9도 아래 값이 빠졌던 문제: 받은 날을 모두 다시 받습니다')
    if not a.probe and not done.get('fix_asos_m9'):
        done['fix_asos_m9'] = True              # 종관 -9.0 도 실제 값으로 받기 위해 한 번 더 (약 150건)
        done['asos'] = []
        log('[보정] 종관 기온 -9.0 을 실제 값으로 저장하도록 종관 자료를 다시 받습니다')

    nets = ['asos', 'aws'] if a.network == 'all' else [a.network]
    for net in nets:
        have = set(done.get(net, []))
        if a.start:                       # 채울 시작일은 저장해 두고 매일 실행 때 조금씩 과거로 채움
            done[net + '_start'] = a.start
        if done.get(net + '_start'):
            start = dt.date.fromisoformat(done[net + '_start'])
        elif have:
            start = dt.date.fromisoformat(min(have))
        else:
            start = end - dt.timedelta(days=30)
        recent = {end - dt.timedelta(days=i) for i in range(a.refresh)}
        need = [d for d in daterange(start, end) if d.isoformat() not in have or d in recent]
        # 최근 날짜 먼저, 그다음 과거를 최신→과거 순으로 (끊겨도 최근 자료는 확보)
        need = sorted(need, reverse=True)[:(a.asos_max_days if net == 'asos' else a.max_days)]
        if not need:
            log(f'[{net}] 받을 날짜 없음')
            continue
        log(f'[{net}] {len(need)}일 받기: {min(need)} ~ {max(need)}')

        if net == 'asos':
            # 연속 구간을 최대 31일씩 묶어 기간조회
            need_sorted = sorted(need)
            chunks, s = [], need_sorted[0]
            prev = s
            for d in need_sorted[1:] + [None]:
                if d is None or (d - prev).days != 1 or (d - s).days >= 31:
                    chunks.append((s, prev))
                    s = d
                prev = d
            fetched, fails = set(), 0
            for c1, c2 in sorted(chunks, reverse=True):     # 최근 구간 먼저
                if out_of_time() or (over_cap() and c2 < min(recent)):
                    log('  시간 또는 하루 호출 한도에 닿아 여기까지 저장하고 멈춥니다 (다음 실행 때 이어서)')
                    break
                try:
                    got = fetch_asos(c1, c2)
                except RuntimeError as e:
                    fails += 1
                    log(f'  ASOS {c1}~{c2} 실패: {e}')
                    if fails >= 3:
                        NOTES.append(f'ASOS 연속 실패로 중단: {e}')
                        break
                    continue
                fails = 0
                for stn, v in got.items():       # 구간마다 바로 저장 (중간에 끊겨도 받은 만큼 남음)
                    merge_station('asos', stn, ASOS_FIELDS, v)
                    stations['asos'].setdefault(stn, {})
                fetched |= {d for v in got.values() for d in v}
                done[net] = sorted(have | fetched)
                save_done()
                log(f'  ASOS {c1}~{c2} 저장 (누적 호출 {CALLS["n"]})')
        else:
            got_days, fetched, fails = {}, set(), 0
            hourly_done = set(done.get('aws_hourly', []))

            def flush():
                per_stn = {}
                for dd, v in got_days.items():
                    for stn, rec in v.items():
                        per_stn.setdefault(stn, {})[dd] = rec
                for stn, v in per_stn.items():
                    merge_station('aws', stn, AWS_FIELDS, v)
                fetched.update(dd for dd, v in got_days.items() if len(v) > 50)
                if not AWS_NO_HOURLY['on']:
                    hourly_done.update(dd for dd, v in got_days.items() if sum(1 for r in v.values() if r.get('tavg') is not None) > 50)
                got_days.clear()
                done['aws_hourly'] = sorted(hourly_done)
                done[net] = sorted(have | fetched)
                save_done()

            # 연속 구간을 31일씩 묶어 일자료는 요소별 기간조회(5번), 평균은 하루 1번씩 병렬로
            chunks = consecutive_chunks(sorted(need), 31)
            for c1, c2 in sorted(chunks, reverse=True):     # 최근 구간 먼저 (한도에 닿아도 어제 자료는 받음)
                if out_of_time() or (over_cap() and c2 < min(recent)):
                    log('  시간 또는 하루 호출 한도에 닿아 여기까지 저장하고 멈춥니다 (다음 실행 때 이어서)')
                    break
                try:
                    rng = fetch_aws_range(c1, c2, meta)
                except KmaDenied as e:
                    denied_note('sfc_aws_day.php', e)
                    break
                except RuntimeError as e:
                    fails += 1
                    log(f'  AWS {c1}~{c2} 실패: {e}')
                    if fails >= 3:
                        NOTES.append(f'AWS 연속 실패로 중단: {e}')
                        break
                    continue
                fails = 0
                # 평균(매시 24번 호출)은 최근 날짜만 바로 받고, 과거는 일자료부터 다 채운 뒤 아래에서 최신→과거로
                quick = [ds for ds in sorted(rng) if (dt.date.today() - dt.date.fromisoformat(ds)).days <= HOURLY_RANGE_DAYS]
                if not a.no_hourly and quick:
                    for ds, hv in hourly_many(quick):
                        for stn, rec in hv.items():
                            rng[ds].setdefault(stn, {}).update(rec)
                got_days.update(rng)
                flush()
                log(f'  AWS {c1}~{c2} {len(rng)}일 저장 (누적 호출 {CALLS["n"]})')
            fx = done.get('fix_neg9')
            if fx and fx.get('stage') == 'daily' and set(fx.get('aws', [])) <= set(done.get('aws', [])):
                cold = cold_days('aws', set(fx['aws']))
                hourly_done -= cold
                done['aws_hourly'] = sorted(hourly_done)
                fx.update(stage='done', cold=len(cold))
                fx.pop('asos', None); fx.pop('aws', None)
                save_done()
                log(f'[보정] 영하 9도 아래가 있던 {len(cold)}일은 AWS 평균을 다시 계산합니다')
            # 이미 받은 날 중 평균기온·습도가 비어 있는 날 채우기
            if not a.no_hourly and not AWS_NO_HOURLY['on']:
                todo = sorted(set(done.get('aws', [])) - hourly_done, reverse=True)[:a.hourly_days]
                if todo:
                    log(f'[aws 평균] 비어 있는 {len(todo)}일 채우기: {min(todo)} ~ {max(todo)}')
                for k in range(0, len(todo), 30):
                    if out_of_time() or over_cap() or AWS_NO_HOURLY['on']:
                        break
                    for ds, hv in hourly_many(todo[k:k + 30]):
                        got_days[ds] = hv
                    flush()
                    log(f'  AWS 평균 {min(k + 30, len(todo))}/{len(todo)}일 저장 (누적 호출 {CALLS["n"]})')

    # 지점 정보: AWS 응답의 위경도·이름. ASOS 지점도 같은 번호로 AWS 목록에 있음.
    for stn, m in meta.items():
        stations['aws'].setdefault(stn, {}).update(m)
        stations['aws'][stn].setdefault('name', stn)
    for stn in list(stations['asos']):
        stations['asos'][stn].setdefault('name', ASOS_NAMES.get(stn, stn))
        if stn in stations['aws']:
            stations['asos'][stn].update(stations['aws'][stn])
    # 각 지점 자료 기간
    for net in ('asos', 'aws'):
        for stn in stations[net]:
            ds = list(read_station(net, stn))
            if ds:
                stations[net][stn].update(first=ds[0], last=ds[-1])
    stations['year_files_from'] = YEAR_FILES_FROM
    save_done()
    stations['updated'] = dt.datetime.now(KST).strftime('%Y-%m-%d %H:%M')
    save_json(st_path, stations)
    try:                                   # 방재 기온 센서 오류 표시 (화면·엑셀에서 빈칸으로)
        import qc_aws
        qc_aws.run()
    except Exception as e:                  # 표시가 실패해도 수집은 성공으로
        log(f'방재 품질 표시 실패: {e}')
    log(f'끝. 총 호출 {CALLS["n"]}회')
    last = max((v.get('last', '') for n in ('asos', 'aws') for v in stations[n].values()), default='')
    record(bool(done.get('asos') or done.get('aws')) or not NOTES, f'ASOS {len(done.get("asos", []))}일 · AWS {len(done.get("aws", []))}일 보관, 호출 {CALLS["n"]}회' + (' · 확인 필요: ' + ' / '.join(NOTES) if NOTES else ''),
           enabled=True, data_end=last, data_start=min(done.get('asos', []) or [''])
           )


def record(ok, message, **extra):
    """관리자 화면용 상태 기록 → data/weather/status.json (가격 수집과 파일이 겹치지 않게 따로 둠). 비밀 값은 넣지 않음."""
    try:
        p = os.path.join(DATA, 'status.json')
        e = load_json(p, {})
        now = dt.datetime.now(KST).isoformat(timespec='minutes')
        e.update({'last_run': now, 'ok': ok, 'message': message[:300], **extra})
        if ok:
            e['last_ok'] = now
        os.makedirs(DATA, exist_ok=True)
        save_json(p, e)
    except Exception as ex:  # 상태 기록 실패가 수집을 막지 않게
        log(f'상태 기록 실패: {ex.__class__.__name__}')


def enabled():
    try:
        with open(os.path.join(ROOT, 'config', 'sources.json'), encoding='utf-8') as f:
            return json.load(f).get('weather', {}).get('enabled', True) is not False
    except (OSError, ValueError):
        return True


if __name__ == '__main__':
    if not enabled() and '--probe' not in sys.argv:
        log('기상 수집이 관리자 설정에서 꺼져 있습니다')
        record(True, '꺼짐(관리자 설정)', enabled=False)
        sys.exit(0)
    try:
        main()
    except LimitReached as e:
        log(f'기상청 하루 호출 한도에 닿아 멈춥니다 (받은 만큼은 저장됨, 다음 실행에서 이어 받음): {e}')
        record(True, '기상청 하루 호출 한도에 닿아 멈춤 · 다음 실행에서 이어 받음', enabled=True)
    except SystemExit as e:
        if e.code not in (None, 0):
            log(str(e.code))
            record(False, str(e.code), enabled=True)
            sys.exit(1)
    except Exception as e:
        log(f'오류: {e}')
        record(False, f'오류: {e}'[:200], enabled=True)
        sys.exit(1)
