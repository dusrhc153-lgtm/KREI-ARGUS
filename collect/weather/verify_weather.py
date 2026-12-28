"""저장된 기상 자료를 기상청 원자료와 표본 대조 (검수용, 호출 약 150건).

python collect/weather/verify_weather.py
 - 종관: 여러 해에서 한 달씩 기간조회 → 모든 지점의 평균·최고·최저기온, 강수 비교
 - 방재: 여러 날 일자료(최고·최저·강수) 비교, 며칠은 매시 자료로 평균기온 다시 계산해 비교
 - 이상해 보인 값은 원자료 줄을 그대로 로그에 남김
결과 요약은 data/weather/verify.json
"""
import csv
import datetime as dt
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import fetch_weather as F  # noqa: E402

random.seed(int(os.environ.get('VERIFY_SEED', '2026')))
log = F.log
_kma = F.kma


def kma(ep, params):
    """검수는 표본이라 한 번 실패하면 건너뜀 (기상청이 느릴 때 오래 붙잡지 않게)"""
    try:
        return _kma(ep, params, tries=2)
    except RuntimeError as e:
        log(f'  건너뜀: {e}')
        return ''


F.kma = kma


def load(net, stn):
    p = os.path.join(F.DATA, net, f'{stn}.csv')
    if not os.path.exists(p):
        return {}
    with open(p, encoding='utf-8') as f:
        return {r['date']: r for r in csv.DictReader(f)}


def cmp(saved, raw, key, tally, where):
    s = saved.get(key, '') if saved else ''
    if raw is None and s == '':
        tally['both_blank'] += 1
        return
    if raw is None or s == '':
        tally['one_blank'] += 1
        if len(tally['examples']) < 12:
            tally['examples'].append(f'{where} {key}: 저장 {s or "빈칸"} / 원자료 {raw}')
        return
    tally['n'] += 1
    if abs(float(s) - raw) > 0.051:
        tally['diff'] += 1
        if len(tally['examples']) < 12:
            tally['examples'].append(f'{where} {key}: 저장 {s} / 원자료 {raw}')


def new_tally():
    return {'n': 0, 'diff': 0, 'one_blank': 0, 'both_blank': 0, 'examples': []}


def main():
    end = dt.datetime.now(F.KST).date() - dt.timedelta(days=2)
    report = {}

    # 종관: 해마다 무작위 한 달
    t = new_tally()
    for y in range(2015, end.year + 1):
        m = random.randint(1, 12 if y < end.year else end.month)
        d1 = dt.date(y, m, 1)
        d2 = min(d1 + dt.timedelta(days=27), end)
        res = F.parse_asos(kma('kma_sfcdd3.php', {'tm1': F.ymd(d1), 'tm2': F.ymd(d2), 'stn': 0, 'disp': 0}))
        for stn, days in res.items():
            saved = load('asos', stn)
            for d, rec in days.items():
                for k in ('tavg', 'tmax', 'tmin', 'rain'):
                    cmp(saved.get(d), rec.get(k), k, t, f'종관 {stn} {d}')
        log(f'종관 {d1}~{d2} 대조 (누적 비교 {t["n"]}값, 다름 {t["diff"]}, 한쪽만 빈칸 {t["one_blank"]})')
    report['asos'] = t

    # 방재 일자료: 무작위 12일
    t = new_tally()
    span = (end - dt.date(2015, 1, 1)).days
    for _ in range(12):
        day = dt.date(2015, 1, 1) + dt.timedelta(days=random.randint(0, span))
        D = F.ymd(day)
        cache = {}
        for col, obs in (('tmax', 'ta_max'), ('tmin', 'ta_min'), ('rain', 'rn_day')):
            lo = 0 if col == 'rain' else -60
            for r in F.rows(kma('sfc_aws_day.php', {'tm1': D, 'tm2': D, 'obs': obs, 'stn': 0, 'disp': 0})):
                if len(r) < 6:
                    continue
                stn = r[1]
                saved = cache.setdefault(stn, load('aws', stn)).get(day.isoformat())
                cmp(saved, F.num(r[5], lo=lo), col, t, f'방재 {stn} {day}')
        log(f'방재 {day} 대조 (누적 비교 {t["n"]}값, 다름 {t["diff"]}, 한쪽만 빈칸 {t["one_blank"]})')
    report['aws_daily'] = t

    # 방재 평균(매시 24번): 무작위 3일
    t = new_tally()
    for _ in range(3):
        day = dt.date(2015, 1, 1) + dt.timedelta(days=random.randint(0, span))
        try:
            out = F.fetch_aws_hourly(day)
        except RuntimeError as e:
            log(f'  건너뜀: {e}')
            continue
        for stn, rec in out.items():
            saved = load('aws', stn).get(day.isoformat())
            for k in ('tavg', 'rh'):
                cmp(saved, rec.get(k), k, t, f'방재평균 {stn} {day}')
        log(f'방재 평균 {day} 대조 (누적 비교 {t["n"]}값, 다름 {t["diff"]}, 한쪽만 빈칸 {t["one_blank"]})')
    report['aws_hourly'] = t

    # 이상해 보인 값: 원자료 줄 그대로
    cases = [('asos', '108', '2022-08-08'), ('asos', '253', '2026-08-17'), ('asos', '283', '2026-12-06'),
             ('aws', '335', '2024-12-06'), ('aws', '457', '2022-06-04'), ('aws', '442', '2015-01-07'),
             ('aws', '871', '2015-07-11')]
    raw = []
    for net, stn, d in cases:
        D = d.replace('-', '')
        if net == 'asos':
            for r in F.rows(kma('kma_sfcdd3.php', {'tm1': D, 'tm2': D, 'stn': stn, 'disp': 0})):
                line = f'종관 {stn} {d}: 평균 {r[10]} 최고 {r[11]} 최저 {r[13]} 강수 {r[38]}'
                raw.append(line)
                log('[원자료]', line)
        else:
            vals = {}
            for col, obs in (('tmax', 'ta_max'), ('tmin', 'ta_min'), ('rain', 'rn_day')):
                for r in F.rows(kma('sfc_aws_day.php', {'tm1': D, 'tm2': D, 'obs': obs, 'stn': stn, 'disp': 0})):
                    if len(r) > 5 and r[1] == stn:
                        vals[col] = r[5]
            line = f'방재 {stn} {d}: 최고 {vals.get("tmax")} 최저 {vals.get("tmin")} 강수 {vals.get("rain")}'
            raw.append(line)
            log('[원자료]', line)
    report['raw_cases'] = raw
    report['calls'] = F.CALLS['n']
    report['at'] = dt.datetime.now(F.KST).isoformat(timespec='minutes')
    F.save_json(os.path.join(F.DATA, 'verify.json'), report)
    for k in ('asos', 'aws_daily', 'aws_hourly'):
        r = report[k]
        log(f'== {k}: 비교 {r["n"]}값, 다름 {r["diff"]}, 한쪽만 빈칸 {r["one_blank"]}')
        for e in r['examples']:
            log('   ', e)
    log(f'호출 {F.CALLS["n"]}건')


if __name__ == '__main__':
    main()
