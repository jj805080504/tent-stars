# 페이지·SEO 구성 보고서 (`docs/pages-report.md`)

`sitemap.xml`에 등재된 총 **51개 고유 색인 URL**과 동적 메타데이터·OG·구조화 데이터 구성입니다.

| 경로 패턴 | 페이지 수 | 렌더링 | 고유 `<title>`·`meta description` | 동적 OG (`/api/og`) | 구조화 데이터 (JSON-LD) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `/` | 1 | Dynamic SSR | O (`?site=&date=` 공유 대응) | `?type=home` 또는 `?type=campsite` | `WebApplication`, `Dataset` |
| `/campsites/[slug]` | 32 | SSG + ISR (15m) | 캠핑장별 고유 첫 문장·순위·별 개수 | `?type=campsite&slug=...` | `BreadcrumbList` |
| `/regions/[slug]` | 10 | SSG + ISR (15m) | 권역별 가장 어두운 캠핑장·GenRank | `?type=region&slug=...` | `BreadcrumbList` |
| `/questions/[slug]` | 7 | SSG + ISR (15m) | 질문별 AI 6모델 별·광공해 언급 감사 | `?type=question&slug=...` | `BreadcrumbList` |
| `/method` | 1 | Static + ISR (15m) | 천문 공식·VIIRS 모델 한계·예외 문구 | `?type=home` | — |

- **`robots.txt`**: 기본 경로 전체 허용, `/*?lat=*` 및 `/*?state=*` 쿼리 중복 크롤링 차단, `Sitemap: https://tent-stars.vercel.app/sitemap.xml` 명시.
- **외부 원문 연결**: 모든 캠핑장 행(`/ko-kr/e/{slug}`), 질문 항목(`/ko-kr/q/{slug}`), 부문 링크(`/ko-kr/c/places-campsites`)에 `GenRank ↗` 인라인 링크 부착.
