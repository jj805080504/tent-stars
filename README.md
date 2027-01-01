# 텐트 열면, 별 몇 개 (`tent-stars`)

> 아이에게 별을 보여 주려고 주말 캠핑장 예약 버튼을 누르기 직전인 부모가 그날 밤 22시에 보일 별을 미리 세어 보고, 도착한 밤에는 같은 창을 하늘에 맞춰 별을 찾으며, 달·구름·GenRank 순위가 바뀌는 다음 주에 다시 여는 웹 도구입니다.

- **배포**: https://tent-stars.vercel.app · **출처: GenRank.com** ([`places-campsites`](https://www.genrank.com/ko-kr/c/places-campsites), `2026-12-27` 주간 실시간 연동)
- **핵심 발견**: 보름달 지리산 달궁(`1/22`, `약 382개`)보다 달 없는 연곡해변(`1/7`, `#1`, `약 991개`)에서 별이 **2.6배** 많고, `#5` 노을(`122개`)과 `#2` 고사포(`1,986개`)는 **16배** 차이 납니다. 자라섬(`#3`)은 2016→2025 인공 밤빛 `+70%`로 **약 411개**가 사라졌고, `[옆 텐트 랜턴]`을 켜면 연곡해변 별이 `995 → 236개`(76%↓)로 줄어듭니다. AI 답변 42건 중 별 4·광공해 0·달빛 0건.

## 1. 실행 방법
```bash
git clone https://github.com/jj805080504/tent-stars.git && cd tent-stars && npm install
# .env.local (미커밋): GENRANK_API_KEY=<키>, NEXT_PUBLIC_SITE_URL=http://localhost:3000
npm run sync:week && npm test && npm run build && npm run start
```

## 2. GenRank API v2 실시간 연동 · 핵심 결과 결합 (`src/lib/genrank.ts`, `TentWindow.tsx`)
- `GET https://www.genrank.com/api/v2/runs?language=ko` (`cachedByRun`, 15분 캐시, `429 Retry-After` 백오프)
- `GET https://www.genrank.com/api/v2/categories/places-campsites/rankings?language=ko&limit=80`
- `GET https://www.genrank.com/api/v2/questions/results?language=ko&slugs=travel-parks-best-general-2,campsites-best-general,campsites-best-general-2,campsites-best-general-3,campsites-best-general-4,campsites-best-general-5,campsites-best-general-6`
- **핵심 교차 산출**: 텐트 첫 화면에서 **`GenRank AI 추천 #1 (64.3점) · 이 밤 별 32곳 중 22위 → 상위권 별 대안 #2 고사포 (약 1,986개 · 2.0배↑) [바꿔 열기]`**를 직접 계산합니다. 모든 행·대안·인용문 옆에 `출처: GenRank.com`, `weekStart`, `/ko-kr/e/{slug}`, `/ko-kr/q/{slug}`, `/ko-kr/c/places-campsites` 링크를 달고, 결과 아래에 **32곳 공식 예약 ↗ · 캘린더 `.ics`(출발 3일 전 구름·순위 재확인 알림) · 가족 공유 · `1080×1350` 별표 PNG · 찜해두기**를 이었습니다.

## 3. 빈 결과 · 느린 응답 · API 오류 화면 (`Ribbon.tsx`, `CampsiteLedger.tsx`)
- 확인: [빈 결과](https://tent-stars.vercel.app/?state=empty#ledger) · [느린 응답](https://tent-stars.vercel.app/?state=slow) · [API 오류](https://tent-stars.vercel.app/?state=error)
```tsx
{state && <p className="notice" role="status">{messages[state]}</p>} // Ribbon.tsx (지연·오류)
{filtered.length === 0 && <div className="empty"><p>{messages.empty}</p><button onClick={reset}>전체 32곳으로 되돌리기</button></div>}
```

## 4. 모바일 글꼴·간격·6종 폭 검증 (`tokens.css`, `responsive.css`)
```css
:root { --canvas:#d9cdb4; --paper:#ede5d4; --ink:#23282b; --seam:#a8977a; --brass:#b08a3e; --rope-red:#b5392b; --serif:var(--font-serif-kr),serif; --gutter:16px; }
.btn, .range, .site-head li a { min-block-size:44px; font-variant-numeric:tabular-nums; }
@media (max-width:699.98px) { .stack, .stack tr, .stack th, .stack td { display:block; } .stack tbody tr { padding:10px 12px; border:1.5px solid var(--ink); } .stack td.n::before { content:attr(data-label); } }
@media (prefers-reduced-motion:no-preference) { .zip-nudge { animation:zip-nudge 1s ease-in-out 0.4s 1; } }
```
- **375×812 규격**: 제목 `Noto Serif KR 700 18.6px` · 본문 `15px/1.6` · 별 개수 `24px tabular-nums` · 터치 `44×44px` · 명암비 `9.46:1` · 헤더(`0..48`), 텐트(`130..502`), 조작부(`502..792`). `320~430px` 6종 넘침 **`0px`**.
- ![모바일 375px](docs/screenshots/mobile-375-initial.png) ![데스크톱 1280px](docs/screenshots/desktop-1280-initial.png)

## 5. 51개 페이지별 `generateMetadata` · 동적 OG · 과학 출처 (`docs/pages-report.md`)
```ts
// campsites/[slug]/page.tsx (32곳), questions/[slug]/page.tsx (7곳), regions/[slug]/page.tsx (10곳)
export async function generateMetadata({ params }) {
  return pageMeta({ title: `${c.name} 별 보기: 밤 22시 별 개수와 달 일정`, description: `${c.areaKo} ${c.name}, ${date} 22시 별 약 ${stars}개...`, path: `/campsites/${slug}`, og: { type: "campsite", slug } });
}
```
- `/` (`WebApplication`+`Dataset` JSON-LD), `/sitemap.xml` (51 URL), `/robots.txt`, `/api/og` (`1200×630`).
- 출처: David Lorenz(2025) NASA/NOAA VIIRS DNB 모델(750m), Hipparcos/Yale 7,906항성·32별자리, Meeus·Krisciunas-Schaefer 식, Open-Meteo 7일 예보, 테스트 `15/15` 통과.
