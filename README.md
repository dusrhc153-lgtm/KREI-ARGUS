# KREI ARGUS — 과일관측 통합정보시스템 (Fruit Outlook Intelligence System)

가락시장 과일 시세(사과·배·포도·복숭아·감귤·단감)와 기상청 관측자료를 매일 자동으로 모아 휴대폰에서 보는 웹앱입니다.

| 경로 | 내용 |
|---|---|
| `index.html` | 시세 앱. 화면은 주소 끝으로 나뉨: `#home` 홈, `#fruit-apple` 등 품목별 가격동향, `#volume-apple` 등 품목별 반입량(두 화면은 같은 틀 `v-price`를 쓰고 `TM`만 다름. 기간은 연산이나 날짜(일 단위)로 고르고(`st.tr`), 물량이 나오는 달만 보임: 최근 5년 물량의 0.4%가 안 되는 달은 `assets/calc.js`의 `seasonOf`가 뺌), `#compare` 품목별 비교(연도 포함): 6개 품목의 최근 12일(주·개월) 가격·반입량 전년비(평년비) 표에서 누른 품목을 아래에 연도별(1~12월)로 겹쳐 봄, `#variety` 품종별 비교: 한 품목의 품종들을 한 해에 겹쳐 봄('전체'는 모든 품종을 합친 반입량). 비교 메뉴의 세 화면 모두 가격과 반입량을 함께 또는 하나만 봄(`st.cmp`). 자주 바꾸지 않는 선택(기간·무게·등급·연도·년산)은 '조건' 한 줄로 접혀 있고, 지금 고른 값이 그 줄에 보임(펼친 상태는 `st.opt`). 품종은 물량이 많은 3개와 고른 것만 보이고 나머지는 '더보기'에서 이름으로 찾음(`varPick`). 품목별·품종별은 일·주·월 단위와 볼 기간(한 해·최근 30일·90일·날짜 직접 선택)을 고르고, 지난해들은 같은 월·일끼리 비교함. '동기 비교'를 켜면 견줄 연도를 여러 개 고름(`st.sy`, 품목 하나일 때는 `st.yr`). 두 화면의 '년산으로 보기'는 한 해를 출하 시작 달부터 묶음(시작 달은 `assets/calc.js`의 `CROP`), `#holiday` 비교 메뉴 안의 명절 비교: 설·추석 앞뒤 기간을 기준 연도·전년·평년으로 비교(명절 날짜는 `assets/calc.js`의 `HOL`, 2035년까지). 두 화면 모두 연도를 직접 고를 수 있고 개수 제한 없음(예전 `#years` 주소는 `#compare`로 열림), `#data` 자료 내려받기(CSV), `#auction` 경매 결과, `#about` 자료 상태·계산 방법·설치 안내. 자료(`data/price/`)가 없으면 예시 데이터로 보임 |
| `forecast.html` | 가격 예측 화면 자리 (준비 중) |
| `weather.html` | 기상 화면 (기상 담당) |
| `color.html`, `assets/colormap.js` | 사과 착색률 지도(전국 → 시·군)와 시·군 TOP 10. 누구나 볼 수 있음. 자료는 `data/color/map.json` |
| `assets/theme.js` | 화면 색상(파랑·빨강·초록)과 바탕(기기 설정대로·밝게·짙은 회색). 보는 사람이 `#about` 설정에서 고르면 그 기기에만 저장. 색 값은 `assets/nav.css` 위쪽. 아르고스 눈을 빠르게 5번 누를 때마다 파랑 → (화남) 빨강 → (기쁨) 초록 → (눈물) 파랑으로 바뀜(`assets/argus.js`의 `MOODS`) |
| `assets/calc.js` | 시세 계산(주·월 묶기, 전년·평년, 반입량). 화면과 홈 요약 만들기가 함께 씀 |
| `assets/chat.js`, `assets/chat.css`, `assets/chat-worker.js` | 아르고스에게 물어보기(모든 화면 오른쪽 아래). 외부 AI·서버·인증키 없이 브라우저 안에서 저장된 자료만 찾아 답함. 가격 계산은 화면과 같은 `calc.js`를 씀. 탭을 새로 열고 처음 누르면 큰 아르고스가 튀어 와 창을 엶(`chat.js`의 `hop`). 알아듣는 다른 이름은 `chat-worker.js`의 `SAY`, 질문 읽기는 `parse` |
| `config/view.json` | 기준 연도(화면의 올해). `"auto"`는 자료의 가장 최근 연도, `2025`처럼 적으면 그해 12월 31일까지의 자료로 전년·평년·그래프 연도 이름을 계산. 관리자 메뉴에서 바꾸면 `.github/workflows/view-year.yml`이 요약(`_home-*`, `_sum-*`)과 위젯을 다시 만듦 |
| `assets/nav.js`, `assets/nav.css` | 공통 디자인(색·글꼴·카드)과 이동 메뉴(PC 위쪽 탭, 휴대폰 아래 탭 바) |
| `assets/fruits/*.jpg` | 품목 사진 (Fruits-360, MIT) |
| `manifest.webmanifest`, `sw.js`, `assets/icon-*.png` | 홈 화면 설치·오프라인 |
| `collect/price/fetch.py`, `fruits.json` | 가락시장 시세 수집 (표준 라이브러리만) |
| `data/price/<품목>.json` | 날짜별 `[날짜, 총kg, 총금액, {품종: [kg, 금액]}]` |
| `data/price/_home-<0~3>.json` | 홈 화면용 요약(등급 특·상·보통·하 순). `to_price.py`가 끝에 `collect/home/build.mjs`(Node)로 만듦. 홈은 이 파일만 받고, 시세는 누른 품목 파일만 받음. 요약이 없거나 `meta.json`보다 오래되면 품목 파일로 직접 계산 |
| `data/price/_sum-<0~3>.json` | 비교 화면용 요약. 품종·단위를 고르지 않았으면 품목 파일 대신 이것만 받음 |
| `data/price/_names.json` | 실제 응답에 나온 과일 품목·품종 이름 (설정 점검용) |
| `collect/news/fetch_news.py` | 과일 뉴스 수집 (구글 뉴스 RSS, 키 불필요. 네이버 키가 있으면 함께 사용) → `data/news.json` |
| `.github/workflows/price.yml` | 매일 07:00·14:00(KST) 수집 후 커밋 |
| `collect/weather/fetch_weather.py` | 기상청 ASOS·AWS 일자료 전 지점 수집 (표준 라이브러리만) |
| `data/weather/{asos,aws}/<지점번호>.csv`, `{asos,aws}/<연도>/<지점번호>.csv`, `stations.json` | 지점별 일자료(2025년까지 한 파일, 2026년부터 해마다 한 파일. 매일 올해 파일만 바뀜), 지점 목록 |
| `.github/workflows/weather.yml` | 매일 10:30·16:30(KST) 기상 수집 후 커밋 |
| `assets/vendor/` | 그래프(Chart.js)·엑셀(SheetJS) 라이브러리 |

## 처음 설정 (한 번만)

1. **인증키**: [공공데이터포털 aT 전국 공영도매시장 정산정보](https://www.data.go.kr/data/15141809/openapi.do) → 활용신청 (자동 승인). 마이페이지에서 일반 인증키(Encoding)를 복사합니다.
2. **저장소 Secrets**: GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret → 이름 `DATA_GO_KR_KEY`, 값에 인증키.
2-1. **과일 뉴스**는 키 없이 구글 뉴스 RSS로 받습니다. (선택) 네이버도 쓰려면: [네이버 개발자센터](https://developers.naver.com/apps/#/register) → Application 등록 → 사용 API "검색" → 받은 Client ID와 Client Secret을 Secrets `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`으로 넣습니다. 키가 없으면 앱은 네이버 뉴스 검색 링크만 보여 줍니다.
3. **지난 자료 채우기**: 매일 자동으로 이어집니다. 직접 하려면 관리자 메뉴 → 수집 실행 → 지난 자료 채우기(`garak-grade-backfill.yml`, `garak-backfill.yml` 실행). 공사 자료는 2021-01-01부터 있고, 받은 날은 건너뜁니다.
4. **웹 공개**: Settings → Pages → Source "Deploy from a branch", Branch `main` / `/ (root)`.
5. **휴대폰 설치**: Pages 주소를 열고 iPhone은 공유 → 홈 화면에 추가, Android(크롬)는 메뉴 → 홈 화면에 추가.

## 계산 방법

- 가격 = 공사 품목별 등급별 가격의 평균가. 주·월은 농업관측 월보처럼 거래일 가격의 단순 평균이고(`assets/calc.js`의 `sum`), 품종 전체는 그날 품종별 반입량으로 가중 평균합니다. 품종 이름은 `to_price.py`의 `canon`과 `index.html`의 `gvCanon`에서 똑같이 맞춥니다(감귤 조생 = 가격표의 온주).
- 반입량 = 공사 경매 결과의 모든 등급·포장 단위 합(톤).
- 오늘 반입량: 오전(13시 전)에 받은 그날 반입량은 일부만 올라온 값이라 계산에서 빼고, 견주는 해도 하루 앞까지만 셉니다(`calc.js`의 `volPart`·`volEnd`).
- 전년: 일별은 364일 전 앞뒤 3일의 하루 평균(반입량은 요일 차이가 커서 같은 요일 3주의 평균, `volNear`), 주별은 52주 전 같은 주, 월별은 1년 전 같은 달. 진행 중인 주·달은 같은 날 수만큼만 비교합니다.
- 평년: 지난 5년 같은 기간 값 중 가장 높은 해와 낮은 해를 뺀 3년 평균 (5년이 안 되면 있는 해의 평균).
- 경매 회사마다 다르게 적는 품종 이름은 `config/variety.json`의 규칙으로 묶습니다(원자료는 그대로). 새 표기가 나오면 이 파일에 더하세요.
- 수입 과일(이름에 "수입")은 뺍니다. 품목·품종 이름이 바뀌면 `collect/price/fruits.json`의 `match`를 고치세요.

## 로컬에서 보기

```
python -m http.server 8765
```
→ http://localhost:8765 (자료가 없으면 노란 띠와 함께 예시 데이터로 보입니다)

## 기상 화면 (weather.html)

### 처음 설정
1. **인증키**: [기상청 API허브](https://apihub.kma.go.kr) 가입 → 아래 API 활용신청 → 마이페이지의 인증키(authKey) 복사
   - 지상관측 › 종관기상관측(ASOS) › 일자료 기간조회 (`kma_sfcdd3`)
   - 지상관측 › 방재기상관측(AWS) › 일자료 (`sfc_aws_day`), 매시자료 (`awsh`, AWS 평균기온·습도·풍속 계산용)
2. **Secrets**: 이름 `KMA_API_KEY`, 값에 인증키.
3. **접속 확인**: Actions → "기상 자료 수집" → Run workflow → probe 체크 후 실행. 로그에 지점 줄 수가 나오면 정상입니다.
4. **지난 자료 채우기**: 같은 화면에서 start에 `2015-01-01` 같은 날짜를 넣고 실행. 한 번에 관측망별 `max_days`(기본 40일)씩 받고, 시작일은 저장되어 매일 두 번 실행될 때마다 과거로 계속 채워 갑니다. 빨리 채우려면 max_days를 늘려 여러 번 실행하세요. AWS는 하루에 약 29회(일자료 5 + 매시 24), ASOS는 31일에 1회 호출합니다.

### 쓰는 법
- 지점: 종관(ASOS)·방재(AWS) 전 지점 중 검색해서 최대 8곳.
- 항목: 평균·최고·최저기온, 강수량, 일조시간, 일사량, 습도, 풍속, 이슬점·지면·초상온도, 기압, 증발량, 운량 + 생육도일(5·10℃), 서리 위험일, 폭염일. 일조·일사 등 일부는 종관만 있습니다.
- 묶음: 일·주·순(상중하순)·월·연. 기온 등은 평균, 강수·일조·일사·생육도일은 합계.
- 요약: 이번 기간 vs 전년 같은 기간 vs 평년(보유 자료 중 같은 기간, 최대 30년, 자료 80% 이상인 해 평균).
- 즐겨찾기: 이름을 붙여 브라우저에 저장. 다른 기기로는 "링크로 복사"나 즐겨찾기 파일 내보내기/가져오기.
- 엑셀: 자료·기간 요약·조회 조건 세 시트로 내려받기.

### 자료 형식
- ASOS 열: date, tavg, tmax, tmin, rain, sunshine, solar, rh, rh_min, ws, ws_max, ws_ins, td, ts, tg_min, pa, evap, cloud, rain_dur
- AWS 열: date, tavg, tmax, tmin, rain, rh, ws, ws_max, ws_ins (tavg·rh·ws 는 매시 18시간 이상일 때 평균)
- 최근 3일은 매번 다시 받아 기상청 자료 정정을 반영합니다.

## 관리자 메뉴 (`#admin`, 설정 화면 아래쪽)

- **운영 안내서**: 메뉴 맨 위. 내용은 `assets/admin.js`의 `GUIDE`에서 고칩니다. 저장소가 공개이니 비밀번호·인증키·토큰 값은 적지 않습니다.
- **관리자 비밀번호**: 메뉴를 열 때 묻습니다(`assets/lock.js`). 비밀번호 설정·변경은 GitHub 토큰으로 연결한 뒤 이 메뉴에서 합니다. 비밀번호는 저장하지 않고 `config/lock.json`에 임의 값과 확인용 암호문만 둡니다. 메뉴 잠금은 화면을 가리는 것이고, 설정을 바꾸는 권한은 GitHub 토큰이 지킵니다.
- **비밀번호를 잊으면**: 잠금 화면의 "비밀번호를 잊었어요" → GitHub 토큰으로 연결 → 새로 설정. 예전 비밀번호로 잠근 앱 파일은 다시 올려야 합니다.
- **비밀번호로 열면 볼 수 있는 것**: 자료원별 연결 상태, 마지막 수집 결과(`data/status.json`). 비밀 값은 들어 있지 않습니다.
- **GitHub 토큰으로 연결하면 할 수 있는 것**: 기준 연도 바꾸기, 인증키 저장·교체·삭제, 자료원 켜기·끄기, 뉴스 검색어·보관 일수 바꾸기(`config/sources.json`에 커밋), 지금 수집·지난 자료 채우기 실행, 최근 실행 기록 보기.
- **인증키 보안**: 키는 브라우저에서 저장소 공개키로 암호화(libsodium sealed box 호환, `assets/sealbox.js` + tweetnacl)된 뒤 GitHub Secrets로만 갑니다. 앱 파일·저장소·브라우저에 남지 않고, 저장 후에는 다시 읽을 수 없습니다.
- **토큰**: Fine-grained 토큰, 이 저장소 하나만, 권한 Actions·Contents·Secrets 읽기·쓰기. 기본은 탭을 닫으면 잊고, "이 기기에서 기억"을 고르면 그 기기에만 남습니다. 공용 PC에서는 기억하지 마세요.

## iPhone 잠금화면 위젯
매일 수집이 끝나면 `collect/widget/summary.py`가 `data/widget.json`(품목·품종별 이번 주 가격, 전년·평년 대비)을 만듭니다.
iPhone에서는 무료 앱 Scriptable에 `widget/krei-widget.js`를 붙여 넣고 잠금화면·홈 화면에 Scriptable 위젯을 추가합니다.
위젯 Parameter에 `사과, 배 신고, 홍로`처럼 쉼표로 적으면 그 품목만 나옵니다. 앱의 **설정 → 잠금화면 설정**에서 스크립트와 설정값을 복사할 수 있습니다.
실제 자료가 아직 없으면 위젯은 "예시" 숫자를 보여 줍니다.

## 갤럭시(안드로이드) 잠금화면: 매일 아침 시세 알림
1. 관리자 메뉴 → **휴대폰 알림** → **알림 준비** (처음 한 번. 알림용 키 `VAPID_PRIVATE_KEY`가 Secrets에 들어가고 공개키는 `config/sources.json`에 저장)
2. 휴대폰 크롬/삼성 인터넷에서 앱 홈 → **잠금화면** → **매일 시세 알림** 켜기. 보낼 시간(07시·14시), 내용(전년·평년·반입량), 품목·품종을 스위치로 켜고 끕니다 (아이폰 위젯 설정값도 같은 스위치에서)
   - 그 휴대폰에 관리자 토큰이 있으면 바로 등록, 없으면 나오는 코드를 PC 관리자 메뉴에 붙여 넣기 (Secrets `PUSH_SUB_1`~`PUSH_SUB_8`, 최대 8대)
3. 매일 07:00·14:00(KST) 수집 뒤 그 시간을 켜 둔 기기에만 `collect/push/send.py`가 `data/widget.json`(아이폰 위젯과 같은 요약)에서 기기별 품목을 뽑아 보냅니다. 관리자 메뉴 **지금 알림 보내기**로 바로 시험할 수 있습니다.

## AI 분석 탭
착색률 지도(`color.html`, 공개), 가격 예측(`forecast.html`, 준비 중), 앱 내려받기(`apps.html`, 관리자 비밀번호)를 한 탭에 모았습니다. 안쪽 메뉴는 `assets/nav.js`의 `AI` 목록에서 정합니다.

## 착색률 지도 (color.html)
- PC 프로그램 AI-ACES의 지도 부분만 옮긴 화면입니다. 관리자 메뉴 → **착색률 지도**에서 프로그램이 만든 `착색률_결과.xlsx`를 올리면 바뀝니다(이전 결과를 대신함).
- 엑셀은 브라우저에서만 읽고 시·도, 시·군별 평균과 사진 수, 촬영 기간, 품종만 `data/color/map.json`에 커밋합니다. 사진 파일 이름·주소·좌표·사진별 값은 올리지 않습니다. 저장소가 공개라 엑셀 원본을 직접 넣으면 안 됩니다.
- 계산은 프로그램과 같습니다: 시·도와 시·군은 사진 평균, 전국은 시·도 평균의 평균, TOP 10은 사진 5장 이상인 시·군.
- 지도 경계는 `assets/vendor/korea-map.json` (@svg-maps/south-korea, CC-BY-4.0).

## 앱 내려받기 (apps.html)
- 관리자 비밀번호를 넣어야 열리고, 탭을 닫으면 다시 잠깁니다. 앱 목록은 `config/apps.json`.
- 파일은 비밀번호로 만든 열쇠(PBKDF2-SHA256 60만 회 → AES-256-GCM)로 암호화한 `downloads/<앱>/<파일이름>.<열쇠 번호>.enc`만 저장소에 둡니다. 주소를 직접 열어도 암호문입니다.
- 새 버전은 관리자 메뉴 → **앱 배포**에서 앱·버전·바뀐 점·파일(50MB까지)을 넣고 올리기. `downloads/`에 직접 넣거나 GitHub Releases에 올린 파일은 잠기지 않으니 쓰지 마세요.
- 한계: 저장소가 공개라 앱 이름·설명·바뀐 점과 암호문은 누구나 볼 수 있고, 비밀번호 설정 전에 올렸던 파일은 저장소 기록에 그대로 남습니다.
