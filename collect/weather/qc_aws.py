"""방재(AWS) 기온 품질 표시 → data/weather/aws_qc.json

기상청 API허브의 방재 자료는 품질검사 전 자료라 센서 오류가 섞여 있음 (2026-12 검수).
원자료 CSV 는 그대로 두고, 화면·엑셀이 빈칸으로 보여 줄 값만 이 파일에 적는다.

판정 (기온 tavg·tmax·tmin 만, 강수는 실제 폭우일 수 있어 손대지 않음)
 1. 있을 수 없는 값: 최저 -35℃ 미만·33℃ 초과, 최고 45℃ 초과·-30℃ 미만,
    6~9월 최저 -3℃ 미만, 최저가 그날 평균보다 20℃ 넘게 낮음 (둘레에 견줄 지점이 없는 섬·산간용)
 2. 주변 지점과 비교: 25km 안 지점(없으면 40km 안 가까운 5곳) 중 고도 차 300m 이내인 3곳 이상의
    같은 날 값을 고도 차(100m 당 0.65℃)로 맞춘 중앙값보다 최고 10℃, 최저 12℃, 평균 8℃ 넘게 벗어나면 표시
 3. 평균이 그날 최저-1℃~최고+1℃ 밖일 때: 평균이 주변과 3℃ 안으로 맞으면 평균은 살리고
    주변과 5℃ 넘게 어긋나는 최고·최저를 표시, 아니면 평균을 표시

python collect/weather/qc_aws.py
"""
import datetime as dt
import json
import os
import sys
from statistics import median

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_weather import read_station  # noqa: E402  (연도별 파일을 이어 읽음)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, 'data', 'weather')
FIELDS = ('tavg', 'tmax', 'tmin')
SPATIAL = {'tmax': 10.0, 'tmin': 12.0, 'tavg': 8.0}
LAPSE = 0.0065
MAX_DH = 300


def neighbours(meta):
    ids = [s for s, m in meta.items() if 'lat' in m and 'lon' in m]
    out = {}
    for s in ids:
        a = meta[s]
        ds = []
        for t in ids:
            if t == s:
                continue
            b = meta[t]
            d = ((a['lon'] - b['lon']) * 88.8) ** 2 + ((a['lat'] - b['lat']) * 111.0) ** 2
            ds.append((d ** 0.5, t))
        ds.sort()
        near = [t for d, t in ds if d <= 25][:8]
        if len(near) < 3:
            near = [t for d, t in ds if d <= 40][:5]
        out[s] = near
    return out


def load(stns):
    vals = {}
    for s in stns:
        rec = {}
        for d, r in read_station('aws', s).items():
            v = []
            for k in FIELDS:
                try:
                    v.append(float(r[k]))
                except (KeyError, ValueError):
                    v.append(None)
            rec[d] = v
        if not rec:
            continue
        vals[s] = rec
    return vals


def run():
    meta = json.load(open(os.path.join(DATA, 'stations.json'), encoding='utf-8')).get('aws', {})
    nb = neighbours(meta)
    vals = load(meta.keys())
    ht = {s: float(m.get('ht') or 0) for s, m in meta.items()}
    flags, counts = {}, {'impossible': 0, 'spatial': 0, 'avg_range': 0, 'minmax_range': 0}

    def flag(s, d, k, why):
        f = flags.setdefault(s, {}).setdefault(d, [])
        if k not in f:
            f.append(k)
            counts[why] += 1

    for s, rec in vals.items():
        # 고도 차가 300m 넘는 지점은 빼고 비교 (산 정상은 밤에 골짜기보다 따뜻한 역전이 흔해 보정이 안 맞음)
        near = [t for t in nb.get(s, []) if t in vals and abs(ht.get(t, 0) - ht.get(s, 0)) <= MAX_DH]
        for d, v in rec.items():
            bad = set()
            med = {}
            for i, k in enumerate(FIELDS):
                x = v[i]
                if x is None:
                    continue
                if (k == 'tmin' and (x < -35 or x > 33)) or (k == 'tmax' and (x > 45 or x < -30)) \
                        or (k == 'tmin' and (('06' <= d[5:7] <= '09' and x < -3) or (v[0] is not None and v[0] - x > 20))):
                    flag(s, d, k, 'impossible')
                    bad.add(k)
                    continue
                xs = []
                for t in near:
                    y = vals[t].get(d)
                    if y and y[i] is not None:
                        xs.append(y[i] + (ht.get(t, 0) - ht.get(s, 0)) * LAPSE)
                if len(xs) >= 3:
                    med[k] = median(xs)
                    if abs(x - med[k]) > SPATIAL[k]:
                        flag(s, d, k, 'spatial')
                        bad.add(k)
            ta, tx, tn = (None if k in bad else v[i] for i, k in enumerate(FIELDS))
            if ta is not None and tx is not None and tn is not None and (ta < tn - 1 or ta > tx + 1):
                if 'tavg' in med and abs(ta - med['tavg']) <= 3:
                    hit = False
                    for k, x in (('tmax', tx), ('tmin', tn)):
                        if k in med and abs(x - med[k]) > 5:
                            flag(s, d, k, 'minmax_range')
                            hit = True
                    if not hit:
                        flag(s, d, 'tavg', 'avg_range')
                else:
                    flag(s, d, 'tavg', 'avg_range')

    total = sum(len(v) for f in flags.values() for v in f.values())
    out = {
        'updated': dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec='minutes'),
        'rules': '방재 기온: 있을 수 없는 값(최저 -35℃ 미만·33℃ 초과, 최고 45℃ 초과, 6~9월 최저 -3℃ 미만, 최저가 평균보다 20℃ 넘게 낮음), 주변 지점(고도 보정) 중앙값과 '
                 '최고 10℃·최저 12℃·평균 8℃ 넘게 차이, 평균이 그날 최저~최고 밖. 원자료는 그대로 보관',
        'counts': dict(counts, total=total),
        'flags': {s: {d: ','.join(v) for d, v in sorted(f.items())} for s, f in sorted(flags.items())},
    }
    with open(os.path.join(DATA, 'aws_qc.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'방재 품질 표시: {total}값 {counts}')
    return out


if __name__ == '__main__':
    run()
