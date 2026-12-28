# 텐트 열면, 별 몇 개 (`tent-stars`)

> **아이에게 별을 보여 주려고 주말 캠핑장 예약 버튼을 누르기 직전인 부모가 그날 밤 22시에 보일 별을 미리 세어 보고, 도착한 밤 22시에는 같은 창을 하늘에 맞춰 별을 찾으며, 달·구름·GenRank 순위가 바뀌는 다음 주에 다시 엽니다.**

- **배포 주소**: https://tent-stars.vercel.app · **출처: GenRank.com** ([캠핑장 및 글램핑 `places-campsites`](https://www.genrank.com/ko-kr/c/places-campsites), `2026-12-27` 주간 실시간 연동)
- **핵심 발견**: 보름달 지리산 달궁(`2027-01-22 22시`, `약 382개`)보다 달 없는 연곡해변(`2027-01-07 22시`, GenRank `#1`, `약 991개`)에서 별이 **2.6배** 더 보입니다. 자라섬(`#3`)은 2016→2025 인공 밤빛 `+70%`로 **약 411개**가 사라졌고, GenRank AI 답변 42건 중 별 언급은 4건·광공해 0건·달빛 0건이었습니다.

## 1. 실행 방법 (로컬 실행)
```bash
git clone https://github.com/jj805080504/tent-stars.git
cd tent-stars
npm install
# .env.local 생성 (키 값은 저장소에 커밋하지 않음)
# GENRANK_API_KEY=<GenRank_API_v2_Key>
# NEXT_PUBLIC_SITE_URL=http://localhost:3000
npm run sync:week   # 선택: src/data/genrank-snapshot.json 최신 주간 동기화
npm test            # 천문·광공해·예약·캘린더·GenRank 대안 추천 14/14 테스트
npm run build && npm run start
```
*(Node.js 22+ 권장. `.env.local`이 없어도 커밋된 직전 주간 스냅샷과 내장 위성 격자로 로컬 실행 가능합니다.)*

## 2. 사용 GenRank.com API v2 경로 및 실시간 연동 (`src/lib/genrank.ts`)
- `GET https://www.genrank.com/api/v2/runs?language=ko` — 최신 완료 주차(`week_start`) 확인 (`cachedByRun`, 15분 캐시, `429 Retry-After` 백오프)
- `GET https://www.genrank.com/api/v2/categories/places-campsites/rankings?language=ko&limit=80` — 상위 80개 캠핑장 실시간 순위·점수·전주 순위
- `GET https://www.genrank.com/api/v2/questions/results?language=ko&slugs=travel-parks-best-general-2,campsites-best-general,campsites-best-general-2,campsites-best-general-3,campsites-best-general-4,campsites-best-general-5,campsites-best-general-6` — 전국 질문 7개 · AI 모델 6개 답변 일괄 조회
- **실시간 검증 (`/api/freshness`)**: `{"ok":true,"source":"live","weekStart":"2026-12-27","campsiteCount":32,"liveRankedCount":24,"totalQuestions":7,"totalResponses":42}` (서울 `icn1` 리전, 캐시 적중 `46ms`)
- **핵심 결과 결합 (`src/lib/alternatives.ts`)**: 실시간 GenRank 상위 30위 순위와 그날 밤 천문 계산을 직접 교차해, 텐트 창 안에서 **`같은 날 GenRank 상위권 별 대안`**(`예: #2 변산반도 고사포 · 2.0배↑ [바꿔 열기]`)과 AI 언급 건수를 즉시 산출합니다. 모든 캠핑장·질문 행에 `/ko-kr/c/`, `/e/`, `/q/` 원문 링크와 `출처: GenRank.com`을 표시합니다.

## 3. 결과 뒤 바로 이어지는 행동 (`src/components/TentWindow.tsx`)
1. **실제 예약 바로가기 ↗** (`src/lib/reservations.ts`): 국립공원(`reservation.knps.or.kr`), 서울시(`yeyak.seoul.go.kr`), 고캠핑(`gocamping.or.kr`) 32곳 전체 공식 예약 연결
2. **캘린더 `.ics` 저장** (`src/lib/calendar-ics.ts`): 해당 날짜 22시 별 보기 일정 + **출발 3일 전 구름·GenRank 순위 재확인 알람(`TRIGGER:-P3D`)** 포함
3. **가족에게 공유 · `1080×1350` 별표 PNG 저장 · 캠핑장 찜해두기**: Web Share/카톡 문구 복사, 인쇄 성도 PNG 다운로드, `localStorage` 주간 순위 변화 재방문 카드

## 4. 빈 결과 · 느린 응답 · API 오류 화면 처리 (`src/lib/messages.ts`, `Ribbon.tsx`, `CampsiteLedger.tsx`)
- **빈 결과 (`/?state=empty` 또는 검색 결과 0건)**: `"선택한 조건에 맞는 캠핑장이 없습니다. 필터를 '전체 32곳'으로 되돌리거나 원하는 좌표를 직접 입력해 보세요."` + `[필터 초기화]` 버튼
- **느린 응답 (`/?state=slow`, 타임아웃)**: `"GenRank.com 실시간 응답이 지연되어 직전 주간 측정 스냅샷으로 먼저 열었습니다. 측정 주차와 원문 링크는 그대로 검증할 수 있습니다."`
- **API 오류 (`/?state=error`)**: `"실시간 순위를 잠시 불러오지 못했습니다. 천문 계산과 위성 광공해 지도는 기기 안에서 정상 작동합니다."`
- 구름 API 불가·위치 권한 거부·나침반 미지원·국내 격자 밖 좌표도 화면 중단 없이 안내 문구만 표시합니다.

## 5. 디자인 시스템 · 6종 모바일 검증 (`docs/phone-check.md`)
광목 면 텐트 원단 위의 인쇄 성도 팔레트(그라데이션·네온·이모지 배제, 하늘은 `effectiveMpsas` 단색 hex `#10161C→#6B6A5E`).

```css
/* src/styles/tokens.css */
:root { --canvas: #d9cdb4; --paper: #ede5d4; --ink: #23282b; --seam: #a8977a; --brass: #b08a3e; --rope-red: #b5392b; }
/* src/styles/responsive.css — 320~430px 적층 표 & 모션 배려 */
@media (max-width: 699.98px) { .stack, .stack tbody, .stack tr, .stack th, .stack td { display: block; } .stack td.n::before { content: attr(data-label); } }
@media (prefers-reduced-motion: no-preference) { .zip-nudge { animation: zip-nudge 1s ease-in-out 0.4s 1; } }
```

| 검증 경로 | 320px | 360px | 375px | 390px | 412px | 430px | 비고 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `/` 및 상세 4종 | 0px | 0px | 0px | 0px | 0px | 0px | `375×812` 첫 화면에 지퍼·별 개수·조작부 완결 |

| 모바일 첫 화면 (`375×812`) | 데스크톱 텐트·예약·대안 추천 (`1280×720`) |
| :---: | :---: |
| ![모바일 375px](docs/screenshots/mobile-375-initial.png) | ![데스크톱 1280px](docs/screenshots/desktop-1280-initial.png) |

## 6. 51개 고유 페이지 · 메타데이터 · 과학 출처 (`docs/pages-report.md`)
- **페이지별 `generateMetadata` + 동적 `/api/og` (`1200×630`)**:
  - `/` (`WebApplication` + `Dataset` JSON-LD, `?site=&date=` 공유 OG)
  - `src/app/campsites/[slug]/page.tsx` (**32곳** SSG/ISR — 캠핑장별 고유 제목·설명·`/api/og?type=campsite&slug=...`·`BreadcrumbList`)
  - `src/app/regions/[slug]/page.tsx` (**10개 권역**), `src/app/questions/[slug]/page.tsx` (**7개 질문** — 모델별 언급 감사), `/method`, `/sitemap.xml` (51 URL), `/robots.txt`
- **외부 데이터**: David Lorenz (2025) NASA/NOAA VIIRS DNB 천정 밤하늘 밝기 모델(750m 격자, 청색 LED 한계 `/method` 명시), Hipparcos/Yale 항성 7,906개 + IAU 별자리 32개, Jean Meeus · Krisciunas-Schaefer 천문식, Open-Meteo 7일 예보, `.github/workflows/week.yml` 주간 동기화.
