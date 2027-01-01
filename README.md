# 텐트 열면, 별 몇 개 (`tent-stars`)

> 아이에게 별을 보여 주려고 주말 캠핑장 예약 버튼을 누르기 직전인 부모가 그날 밤 22시에 보일 별을 미리 세어 보고, 도착한 밤에는 같은 창을 하늘에 맞춰 별을 찾으며, 달·구름·GenRank 순위가 바뀌는 다음 주에 다시 여는 웹 도구입니다.

- **배포**: https://tent-stars.vercel.app · **출처: GenRank.com** ([`places-campsites`](https://www.genrank.com/ko-kr/c/places-campsites), `2026-12-27` 주간 실시간 연동)
- **핵심 발견**: 보름달 지리산 달궁(`2027-01-22`, `약 382개`)보다 달 없는 연곡해변(`2027-01-07`, `#1`, `약 991개`)에서 별이 **2.6배** 많고, `#5` 노을(`약 122개`)과 `#2` 고사포(`약 1,986개`)는 같은 밤 **16배** 차이 납니다. 자라섬(`#3`)은 2016→2025 인공 밤빛 `+70%`로 **약 411개**가 사라졌고, GenRank AI 답변 42건 중 별 언급 4건·광공해 0건·달빛 0건이었습니다.

## 1. 실행 방법
```bash
git clone https://github.com/jj805080504/tent-stars.git && cd tent-stars && npm install
# .env.local (미커밋): GENRANK_API_KEY=<키>, NEXT_PUBLIC_SITE_URL=http://localhost:3000
npm run sync:week && npm test && npm run build && npm run start
```

## 2. GenRank API v2 실시간 연동 · 핵심 결과 결합 (`src/lib/genrank.ts`, `TentWindow.tsx`)
- `GET https://www.genrank.com/api/v2/runs?language=ko` (`cachedByRun`, 15분 주기 주차 확인, `429 Retry-After` 백오프)
- `GET https://www.genrank.com/api/v2/categories/places-campsites/rankings?language=ko&limit=80` (상위 80곳 순위·전주 순위)
- `GET https://www.genrank.com/api/v2/questions/results?language=ko&slugs=travel-parks-best-general-2,campsites-best-general,campsites-best-general-2,campsites-best-general-3,campsites-best-general-4,campsites-best-general-5,campsites-best-general-6`
- **핵심 교차 산출**: 실시간 GenRank 순위·점수와 그날 밤 별 순위를 첫 화면에서 대비합니다 (`GenRank AI 추천 #1 (64.3점) · 이 밤 별 32곳 중 22위 → 상위권 별 대안 #2 고사포 야영장 2.0배↑ [바꿔 열기]`).
- **`[옆 텐트 랜턴]` 암순응 체험**: 켜면 한계등급을 1.2등급(가정값) 낮춰 연곡해변 별이 `약 995개 → 236개`로 줄어듭니다.
- **다시 여는 이유 3가지**: 주말 달·구름 변화, 매주 일요일 기준 GenRank 순위 변동(`찜해두기` 대조), `.ics` 출발 3일 전 알림.
- 모든 행·대안·인용문 옆에 `출처: GenRank.com`, `weekStart`, `/ko-kr/e/{slug}`, `/ko-kr/q/{slug}`, `/ko-kr/c/places-campsites` 원문 링크를 달았고, 결과 아래에 **32곳 예약 ↗ · 캘린더 `.ics` · 가족 공유 · `1080×1350` 별표 PNG · 찜해두기**를 이어 두었습니다.

## 3. 빈 결과 · 느린 응답 · API 오류 화면 (`Ribbon.tsx`, `CampsiteLedger.tsx`, `error.tsx`, `loading.tsx`)
- 라이브 확인: [빈 결과](https://tent-stars.vercel.app/?state=empty#ledger) · [느린 응답](https://tent-stars.vercel.app/?state=slow) · [API 오류](https://tent-stars.vercel.app/?state=error)
```tsx
{state && <p className="notice" role="status">{messages[state]}</p>}
{filtered.length === 0 && <div className="empty"><p>{messages.empty}</p><button onClick={reset}>전체 32곳으로 되돌리기</button></div>}
```
- `empty`: `"선택한 조건에 맞는 캠핑장이 없습니다..."` / `slow`: `"GenRank.com 실시간 응답이 지연되어 직전 주간 측정 스냅샷으로 먼저 열었습니다..."` / `error`: `"실시간 순위를 잠시 불러오지 못했습니다..."`

## 4. 모바일 글꼴·간격·6종 폭 검증 (`tokens.css`, `responsive.css`, `docs/phone-check.md`)
```css
/* tokens.css: 광목 텐트 + 인쇄 성도 팔레트(그라데이션·이모지 배제, 하늘 단색 #10161C→#6B6A5E) */
:root { --canvas:#d9cdb4; --paper:#ede5d4; --ink:#23282b; --seam:#a8977a; --brass:#b08a3e; --rope-red:#b5392b;
  --serif:var(--font-serif-kr),serif; --sans:"Pretendard",sans-serif; --text-s:0.8125rem; --text-xl:1.625rem; --gutter:16px; }
/* responsive.css */
.btn, .range, .site-head li a { min-block-size:44px; font-variant-numeric:tabular-nums; }
@media (max-width:699.98px) { .stack, .stack tr, .stack th, .stack td { display:block; } .stack tbody tr { padding:10px 12px; border:1.5px solid var(--ink); } .stack td.n::before { content:attr(data-label); } }
@media (prefers-reduced-motion:no-preference) { .zip-nudge { animation:zip-nudge 1s ease-in-out 0.4s 1; } }
```
- `320/360/375/390/412/430px` 전 경로 가로 넘침 **`0px`**. `375×812` 첫 화면 배치: 헤더(`0..48`), 제목·출처(`56..126`), 텐트 창(`130..502`), 별 개수·지퍼·캠핑장·날짜·`2016/2025`(`502..792`).
- **`375×812` 글꼴·여백 규격**(CSS 계산값): 제목 Noto Serif KR 700 18.6px/1.35 · 본문 Pretendard/시스템 고딕 15px/1.6 · 별 개수 24px tabular-nums · 상단 바 48px · 좌우 여백 16px · 터치 타깃 44px · 명암비 `#23282B`/`#D9CDB4` 9.46:1
- ![모바일 375px](docs/screenshots/mobile-375-initial.png) ![데스크톱 1280px](docs/screenshots/desktop-1280-initial.png)

## 5. 51개 페이지별 `generateMetadata` · 동적 OG · 과학 출처 (`docs/pages-report.md`)
```ts
// src/app/campsites/[slug]/page.tsx (32곳 SSG/ISR) — 각 캠핑장 고유 제목·설명·OG
export async function generateMetadata({ params }) {
  return pageMeta({ title: `${c.name} 별 보기: 밤 22시 별 개수와 달 일정`, description: `${c.areaKo} ${c.name}, ${date} 22시 별 약 ${stars}개...`, path: `/campsites/${slug}`, og: { type: "campsite", slug } });
}
// src/app/questions/[slug]/page.tsx (7개 질문): title="“${q.text}” AI 답변 속 별·달·광공해 언급", og=/api/og?type=question&slug=...
// src/app/regions/[slug]/page.tsx (10개 권역), / (WebApplication+Dataset JSON-LD), /sitemap.xml (51 URL), /robots.txt
```
- **과학 출처**: David Lorenz(2025) NASA/NOAA VIIRS DNB 밤하늘 밝기 모델(750m, 청색 LED 한계 `/method` 명시), Hipparcos/Yale 7,906항성·IAU 32별자리, Meeus·Krisciunas-Schaefer 식, Open-Meteo 7일 예보, 테스트 `15/15` 통과.
