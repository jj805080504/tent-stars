# 텐트 열면, 별 몇 개 (`tent-stars`)

> **아이에게 별을 보여 주려고 주말 캠핑장 예약 버튼을 누르기 직전인 부모가 그날 밤 22시에 보일 별을 미리 세어 보고, 도착한 밤 22시에는 같은 창을 하늘에 맞춰 별을 찾으며, 달·구름·GenRank 순위가 바뀌는 다음 주에 다시 엽니다.**

- **배포 주소**: https://tent-stars.vercel.app
- **GenRank 기준 부문**: [캠핑장 및 글램핑 (`places-campsites`)](https://www.genrank.com/ko-kr/c/places-campsites) · 실시간 API v2 연동 (`2026-12-27` 주간 기준, `previous_week: 2026-12-20`)
- **검증된 핵심 발견**:
  - **보름달 뜬 지리산 달궁 (`2027-01-22 22:00 KST`, 달 고도 51.6° · 밝기 100%)**: 천정 밝기 `21.00 → 18.79 mpsas`, 맨눈 별 **약 382개**
  - **달 없는 연곡해변 솔향기 (`2027-01-07 22:00 KST`, GenRank `#1`, 달 지평선 아래)**: 천정 밝기 `19.85 mpsas`, 맨눈 별 **약 991개** — **더 어두운 산간 캠핑장이라도 보름달 밤에는 달 없는 바닷가 캠핑장보다 별이 2.6배 적게 보입니다.**
  - **10년 사이 사라진 별 (2016 → 2025)**: 자라섬 캠핑장(GenRank `#3`)은 인공 밤빛 `+70%` 증가로 맨눈 별 **약 1,366개 → 약 955개(사라진 별 약 411개)**, AI가 `"별 보기 체험"`으로 추천한 가평 산바라기 캠핑장은 **약 1,467개 → 약 1,111개(사라진 별 약 356개)**.
  - **GenRank 실시간 AI 답변 대조 (`2026-12-27` 주간)**: 전국 캠핑장 질문 7개 · AI 모델 6개 · 답변 42개 중 실제 밤하늘·별 언급은 **4개**(상호 속 `'별빛·달빛'` 제외), 광공해 수치 언급은 **0개**, 달빛·월령 언급은 **0개**, 날씨 언급은 **3개**.

---

## 1. 첫 화면 경험 — 순위표가 아닌 면 텐트 지퍼 창

대시보드·지도·AI 챗봇을 피하고, 실제 면 텐트 입구에 인쇄 성도를 겹친 **단일 상호작용 창**을 첫 화면에 놓았습니다.

| 모바일 첫 화면 (`375×812`, 지퍼 35%) | 지퍼 100% 개방 (`375×812`) | 보름달 지리산 vs 달 없는 연곡 (`1280×720`) |
| :---: | :---: | :---: |
| ![모바일 첫 화면 375px](docs/screenshots/mobile-375-initial.png) | ![모바일 지퍼 100% 375px](docs/screenshots/mobile-375-open100.png) | ![보름달 지리산 달궁 1280px](docs/screenshots/desktop-1280-fullmoon-jirisan.png) |

1. **0초부터 35% 열린 황동 지퍼**: 설명을 읽지 않아도 첫 화면에서 밤하늘과 별 개수가 바로 보입니다. 지퍼 손잡이를 끌어올리거나 하단 슬라이더·방향키로 `0% → 100%` 열면 텐트 창 안에 들어오는 별 개수가 실시간으로 올라갑니다(`약 50개 → 약 236개`).
2. **2016 ↔ 2025 사라진 별 점선 원(`○`)**: 2025년 화면에서는 10년 사이 인공 밤빛으로 지워진 별을 빈 점선 원으로 표시하고, `2016년`을 누르면 원래 별로 복원됩니다.
3. **실시간 구름 트레이싱지 빗금 & 달 위상**: Open-Meteo 7일 예보 구름량이 `15%` 이상이면 트레이싱지 사선 빗금을 얹고, 달이 떠 있는 밤에는 붉은 로프색 달 위상 원과 `월출·월몰` 시각을 함께 표시합니다.
4. **방위 회전 · 내 위치 전국 격자 · 「그날 밤 별표」 PNG**: 창 안을 좌우로 끌어 동·남·서·북을 둘러보거나 `[하늘에 비춰보기]` 나침반을 켤 수 있고, `[내 위치]`·좌표 입력으로 대한민국 어디서나 1ms 안에 위성 광공해 격자를 계산합니다. `[그날 밤 별표 PNG 저장]`으로 `1080×1350` 인쇄 성도 포스터를 내려받고, `[이 캠핑장 찜해두기]`로 다음 주 GenRank 순위와 다음 달 없는 토요일 별 개수를 비교합니다.

![그날 밤 별표 PNG 포스터](docs/screenshots/poster-1080x1350-yeongok.png)

---

## 2. GenRank.com API v2 실시간 연동 & 데이터 결합

스냅샷에만 의존하지 않고 서버에서 **`cachedByRun` 패턴으로 실시간 GenRank API v2를 직접 조회**하며, 장애·타임아웃 시에만 커밋된 직전 주간 스냅샷으로 안전하게 폴백합니다(`src/lib/genrank.ts`).

### 사용 엔드포인트
- `GET https://www.genrank.com/api/v2/runs?language=ko` — 최신 완료 주차(`week_start`) 감지 (15분 캐시, 5초 타임아웃, `429 Retry-After` 백오프)
- `GET https://www.genrank.com/api/v2/categories/places-campsites/rankings?language=ko&limit=80` — 상위 80개 캠핑장 실시간 순위·점수·전주 순위(`previous_rank`)
- `GET https://www.genrank.com/api/v2/questions/results?language=ko&slugs=travel-parks-best-general-2,campsites-best-general,campsites-best-general-2,campsites-best-general-3,campsites-best-general-4,campsites-best-general-5,campsites-best-general-6` — 전국 캠핑장 7개 질문 · 6개 AI 모델 답변 일괄 조회

### 실시간 검증 응답 (`GET /api/freshness`)
```json
{
  "ok": true,
  "source": "live",
  "weekStart": "2026-12-27",
  "previousWeek": "2026-12-20",
  "snapshotWeek": "2026-12-27",
  "isUpToDate": true,
  "campsiteCount": 32,
  "liveRankedCount": 24,
  "totalQuestions": 7,
  "totalResponses": 42
}
```

### 인라인 GenRank 원문 링크 규칙 (`src/lib/genrank-urls.ts`)
- 부문: `https://www.genrank.com/ko-kr/c/places-campsites`
- 캠핑장 각 행·상세: `https://www.genrank.com/ko-kr/e/{slug}`
- 질문·AI 원문 인용 각 항목: `https://www.genrank.com/ko-kr/q/{slug}`
- 모든 페이지 상단 리본과 표 각 행에 `week_start`와 함께 클릭 가능한 `GenRank ↗` 원문 링크를 직접 달았습니다.

### 결합한 외부 과학 데이터
1. **밤하늘 밝기 모델**: David Lorenz (2025) Light Pollution Atlas — **NASA/NOAA VIIRS DNB Annual v2 위성 관측 기반 천정 밤하늘 밝기 모델(750m 격자)** (`2016` & `2025` 대한민국 전역을 `src/data/korea-lp-grid.json`에 압축 내장). 인공 밤빛 비율(`ratio`)과 전체 하늘 밝기(`1 + ratio`)를 엄격히 구분하며, VIIRS의 청색 LED 미감지 한계를 `/method`에 명시했습니다.
2. **별·별자리 목록**: Hipparcos / Yale Bright Star 기반 `7,906`개 항성(`mag <= 6.5`, `src/data/stars-65.json`) + 한국어 32개 IAU 별자리(`src/data/constellations.json`).
3. **천문 계산 엔진 (`src/lib/sky.ts`)**: Jean Meeus 태양·달 궤도 계산, KST 월출·월몰 스캐너, Krisciunas-Schaefer (1991) 달빛 산란 밝기 합산, Schaefer/Crumey 맨눈 한계등급(NELM). 모든 개수는 **맑은 하늘·고도 10° 이상·암순응 맨눈·캠핑장 직접 조명 없음 가정**의 `약 N개`로 표기합니다.
4. **실시간 구름 예보 (`src/lib/weather.ts`, `/api/cloud`)**: Open-Meteo 7일 시간별 운량·기온(좌표 소수 둘째 자리 반올림, 실패·7일 초과 시 구름 빗금만 생략).

---

## 3. 디자인 시스템 & 6종 모바일 검증

AI 특유의 어두운 네온 그라데이션·유리 효과·카드 격자를 배제하고 **광목 면 텐트 원단 위의 인쇄 성도** 팔레트로 설계했습니다. 하늘색은 `effectiveMpsas`에서 단색 hex(`#10161C → #6B6A5E`) 하나만 계산합니다.

### 디자인 토큰 (`src/styles/tokens.css`)
```css
:root {
  --canvas: #d9cdb4;
  --canvas-deep: #cbbba0;
  --paper: #ede5d4;
  --ink: #23282b;
  --ink-muted: #4c5254;
  --seam: #a8977a;
  --brass: #b08a3e;
  --brass-ink: #6d5218;
  --rope-red: #b5392b;
  --rope-red-ink: #962c20;
  --serif: var(--font-serif-kr), "Apple SD Gothic Neo", serif;
  --sans: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
}
```

### 모바일 반응형 & 접근성 코드 발췌 (`src/styles/responsive.css`)
```css
@media (max-width: 699.98px) {
  .stack, .stack tbody, .stack tr, .stack th, .stack td { display: block; }
  .stack thead { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
  .stack tbody tr { padding: 10px 12px; background: var(--paper); border: 1.5px solid var(--ink); }
  .stack td.n::before { content: attr(data-label); grid-row: 1 / span 2; color: var(--ink-muted); text-align: start; }
}

@media (prefers-reduced-motion: no-preference) {
  .zip-nudge { animation: zip-nudge 1s ease-in-out 0.4s 1; }
}
```
- 네이티브 `<input type="range">` 기반 지퍼·날짜 슬라이더(`Tab` + `ArrowRight` 키보드 조작 및 `aria-valuetext` 검증, `44px` 모바일 터치 타깃, `touch-action: pan-y`로 세로 스크롤 보존).

### 6종 모바일 폭 실측 결과 (`docs/phone-check.md`)
| 경로 | 320px | 360px | 375px | 390px | 412px | 430px | 가로 넘침 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | 0px | 0px | 0px | 0px | 0px | 0px | **통과** |
| `/campsites/jaraseom-camping` | 0px | — | 0px | — | — | — | **통과** |
| `/regions/gangwon` | 0px | — | 0px | — | — | — | **통과** |
| `/questions/campsites-best-general-2` | 0px | — | 0px | — | — | — | **통과** |
| `/method` | 0px | — | 0px | — | — | — | **통과** |

- `375×812` 첫 화면(`y <= 812`) 안에 헤더·제목·텐트 창·별 개수·지퍼 슬라이더·캠핑장 선택·내 위치·날짜 슬라이더·`2016년/2025년` 전환 버튼이 스크롤 없이 모두 들어옵니다.

---

## 4. 51개 고유 SEO 페이지 & 검색 노출 (`docs/pages-report.md`)

- `/` — `WebApplication` + `Dataset` JSON-LD, 공유 쿼리(`?site=&date=`)별 동적 OG 대응
- `/campsites/[slug]` (`32`개 SSG/ISR, `revalidate = 900`) — 캠핑장별 고유 첫 문장·제목·설명·`/api/og?type=campsite&slug=...`·14박 달/별 표·`BreadcrumbList` JSON-LD
- `/regions/[slug]` (`10`개 권역 SSG/ISR) — 강원·경기·서울·충남·충북·전북·전남·경북·경남·제주별 어두움 순위와 GenRank 순위 대조
- `/questions/[slug]` (`7`개 전국 질문 SSG/ISR) — 모델별 별·광공해·달·날씨 언급 여부 감사표와 `GenRank 원문 ↗`
- `/method` — 공식·위성 한계·예외 상태 문구 공개
- `/api/og` (`1200×630` 동적 PNG), `/sitemap.xml` (51개 URL), `/robots.txt` (`/*?lat=*`, `/*?state=*` 크롤링 제외)

![동적 OG 카드 1200x630](docs/screenshots/og-1200x630-jaraseom.png)

---

## 5. 예외 상태·테스트·실행 방법

- **예외 상태 미리보기 지원 (`src/lib/messages.ts`)**:
  - `/?state=empty` — `"선택한 조건에 맞는 캠핑장이 없습니다. 필터를 '전체 32곳'으로 되돌리거나 원하는 좌표를 직접 입력해 보세요."`
  - `/?state=slow` — `"GenRank.com 실시간 응답이 지연되어 직전 주간 측정 스냅샷으로 먼저 열었습니다. 측정 주차와 원문 링크는 그대로 검증할 수 있습니다."`
  - `/?state=error` — `"실시간 순위를 잠시 불러오지 못했습니다. 천문 계산과 위성 광공해 지도는 기기 안에서 정상 작동합니다."`
  - 구름 예보 불가·위치 권한 거부·기기 나침반 미지원·국내 격자 밖 좌표 모두 화면을 깨뜨리지 않고 안내 문구만 표시합니다.
- **자동 검증**:
  - `npm test` (`tests/sky.test.mjs`) — **11/11 통과** (달 위상, 삭·망 시각, 시리우스·북극성 위치, 보름달 지리산 vs 달 없는 연곡 대비, 2016→2025 사라진 별, 위성 격자, 상호 오탐 방지)
  - `npm run build` — **58개 경로 오류 0건**, 콘솔·페이지 오류 **0건**
  - `.github/workflows/week.yml` — 매주 일요일 18:00 UTC 자동 스냅샷 동기화

### 로컬 실행
```bash
npm install
# .env.local 에 GENRANK_API_KEY=... 와 NEXT_PUBLIC_SITE_URL=http://localhost:3000 설정
npm run sync:week
npm test
npm run build
npm run start
```
