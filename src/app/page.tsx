import type { Metadata } from "next";
import Link from "next/link";
import CampsiteLedger, { type LedgerRow } from "@/components/CampsiteLedger";
import Ribbon from "@/components/Ribbon";
import TentJump from "@/components/TentJump";
import TentWindow from "@/components/TentWindow";
import { GenRankLink, JsonLd, QuoteList } from "@/components/ui";
import { getAppData, RAW_CAMPSITES, toTentSite } from "@/lib/data";
import { josa, num, SITE_NAME, siteUrl, stars } from "@/lib/format";
import { genrankCategoryUrl, genrankQuestionUrl } from "@/lib/genrank-urls";
import { sampleKoreaLightPollution } from "@/lib/light-pollution";
import { LP_CREDIT, STAR_CAVEAT } from "@/lib/messages";
import { pageMeta } from "@/lib/meta";
import { formatDateKo, isDateStr } from "@/lib/nights";
import type { CustomPlace } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Search = Record<string, string | string[] | undefined>;
interface Props {
  searchParams: Promise<Search>;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function customPlace(sp: Search): CustomPlace | null {
  const [rawLat, rawLon] = [one(sp.lat), one(sp.lon)];
  if (!rawLat?.trim() || !rawLon?.trim()) return null;
  const [lat, lon] = [Number(rawLat), Number(rawLon)];
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  const now = sampleKoreaLightPollution(lat, lon, 2025);
  return {
    lat,
    lon,
    mpsas2025: now.mpsas,
    mpsas2016: sampleKoreaLightPollution(lat, lon, 2016).mpsas,
    inKoreaBounds: now.inKoreaBounds,
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  // 공유된 "이 밤 링크"는 그 캠핑장·그날 밤 카드를 보여 준다
  const slug = one(sp.site);
  const date = one(sp.date);
  const og = RAW_CAMPSITES.some((c) => c.slug === slug)
    ? { type: "campsite", slug: slug!, ...(isDateStr(date) ? { date } : {}) }
    : { type: "home" };
  const title = `${SITE_NAME} | 캠핑장 32곳의 밤 22시 별 개수`;
  return {
    ...pageMeta({
      title,
      description:
        "캠핑장을 예약하기 전에 그날 밤 22시에 맨눈으로 보일 별이 약 몇 개인지 확인하세요. 달 위상, 위성 관측 기반 밤하늘 밝기, 구름 예보, GenRank 캠핑장 순위를 한 창에 모았습니다.",
      path: "/",
      og,
    }),
    title: { absolute: title },
  };
}

export default async function Home({ searchParams }: Props) {
  const sp = await searchParams;
  const data = await getAppData();
  const { live, today, saturday, campsites, regions, questions, quotes, contrast } = data;
  const { totals } = live.snapshot;
  const state = one(sp.state);
  const askedSite = one(sp.site);
  const askedDate = one(sp.date);
  const base = siteUrl();

  const rows: LedgerRow[] = campsites.map((c) => ({
    slug: c.slug,
    name: c.name,
    regionKo: c.regionKo,
    areaKo: c.areaKo,
    stars: c.saturday.visibleStarsAllSky,
    mpsas: c.lp2025.mpsas,
    bortle: c.lp2025.bortle,
    ratio: c.lp2025.ratio,
    growthPct: c.artificialGrowthPct,
    rank: c.genrankRank,
    rankDelta: c.rankDelta,
    genrankUrl: c.genrankUrl,
  }));

  const pair = [
    { site: contrast.fullSite, sky: contrast.full },
    { site: contrast.darkSite, sky: contrast.dark },
  ];

  return (
    <>
      <div className="hook">
        <h1>그날 밤 22시, 텐트를 열면 별이 몇 개?</h1>
        <Ribbon live={live} preview={state === "slow" || state === "error" ? state : undefined} />
      </div>

      <TentWindow
        sites={campsites.map(toTentSite)}
        initialSite={campsites.some((c) => c.slug === askedSite) ? askedSite! : contrast.darkSite.slug}
        initialDate={isDateStr(askedDate) ? askedDate : saturday}
        initialYear={one(sp.year) === "2016" ? 2016 : 2025}
        initialCloud={one(sp.cloud) !== "0"}
        initialCustom={customPlace(sp)}
        today={today}
        weekStart={live.weekStart}
        answers={{ total: totals.responses, lightPollution: totals.lightPollution }}
      />

      <section className="section" aria-labelledby="contrast-h">
        <p className="prose" style={{ marginBlockEnd: "12px" }}>
          <strong>누가 언제 쓰나요:</strong> 아이에게 별을 보여 주려고 주말 캠핑장 예약 버튼을 누르기 직전인 부모가 그날 밤
          22시에 보일 별을 미리 세어 보고, 도착한 밤 22시에는 같은 창을 하늘에 맞춰 별을 찾으며, 달·구름·GenRank 순위가 바뀌는
          다음 주에 다시 엽니다.
        </p>
        <h2 id="contrast-h">더 어두운 캠핑장도 보름달 밤에는 별이 줄어듭니다</h2>
        <div className="contrast">
          {pair.map(({ site, sky }) => (
            <div key={site.slug}>
              <h3>
                {sky.moon.phaseNameKo.replace(/\s*\(.*\)/, "")} · {site.shortName}
              </h3>
              <p className="big">{stars(sky.visibleStarsAllSky)}</p>
              <p>
                {sky.dateStr} 밤 22시 · 달 밝기 {sky.moon.illuminationPct}%
                {sky.moon.isUp ? `, 고도 ${Math.round(sky.moon.altitudeDeg)}°` : ", 지평선 아래"}
              </p>
              <p className="muted">
                달빛을 뺀 천정 밝기 {sky.baseMpsas.toFixed(2)} mpsas → 22시 {sky.effectiveMpsas.toFixed(2)} mpsas ·{" "}
                <GenRankLink href={site.genrankUrl} about={site.name} />
              </p>
              <TentJump site={site.slug} date={sky.dateStr} className="btn strong">
                이 밤을 텐트에서 열기
              </TentJump>
            </div>
          ))}
        </div>
        <p className="prose">
          mpsas는 값이 클수록 어두운 하늘입니다. 달이 없는 {formatDateKo(contrast.dark.dateStr)}에는{" "}
          {contrast.fullSite.shortName}에서도 {stars(contrast.fullSiteOnDarkNight.visibleStarsAllSky)}가 보일 것으로
          계산됩니다. {STAR_CAVEAT}입니다.
        </p>
      </section>

      <section className="section" id="ledger" aria-labelledby="ledger-h">
        <h2 id="ledger-h">캠핑장 32곳, 이번 주 토요일 밤</h2>
        <CampsiteLedger
          rows={rows}
          caption={`${formatDateKo(saturday)} 22시, 구름 없는 하늘 기준. 순위는 GenRank ${live.weekStart} 주간.`}
          previewEmpty={state === "empty"}
        />
      </section>

      <section className="section" id="quotes" aria-labelledby="quotes-h">
        <h2 id="quotes-h">
          AI 답변 {totals.responses}개 중 별 이야기는 {totals.star}개
        </h2>
        <p className="prose">
          GenRank가 {live.weekStart} 주간에 캠핑장 질문 {totals.questions}개를 AI 모델 {totals.models}개에 물은 결과입니다.
          광공해 언급은 {totals.lightPollution}개, 달 언급은 {totals.moon}개, 날씨 언급은 {totals.weather}개였습니다.
          캠핑장 상호에 든 ‘별빛’ 같은 말은 세지 않았습니다.
        </p>
        {quotes.length > 0 && <QuoteList quotes={quotes} />}
        <h3>질문별로 보기</h3>
        <ul className="plain">
          {questions.map((q) => (
            <li key={q.slug}>
              <Link href={`/questions/${q.slug}`}>{q.text}</Link>
              <small>
                답변 {q.responseCount}개 · 별 {q.mentions.star} · 광공해 {q.mentions.lightPollution} · 달 {q.mentions.moon} ·
                날씨 {q.mentions.weather} · <GenRankLink href={genrankQuestionUrl(q.slug)} about={`질문 ${q.text}`} />
              </small>
            </li>
          ))}
        </ul>
      </section>

      <section className="section" id="regions" aria-labelledby="regions-h">
        <h2 id="regions-h">지역 10곳에서 가장 어두운 캠핑장</h2>
        <ul className="strip">
          {regions.map((r) => (
            <li key={r.slug}>
              <Link href={`/regions/${r.slug}`}>
                <b>{r.name}</b> {r.campsites.length}곳
                <small>
                  {r.darkest.shortName} · 토요일 {stars(r.darkest.saturday.visibleStarsAllSky)}
                </small>
              </Link>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/method">별 개수를 세는 방법과 한계</Link>
        </p>
      </section>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebApplication",
              "@id": `${base}/#app`,
              name: SITE_NAME,
              url: `${base}/`,
              inLanguage: "ko",
              applicationCategory: "TravelApplication",
              operatingSystem: "Web",
              isAccessibleForFree: true,
              description: "캠핑장과 날짜를 고르면 밤 22시에 맨눈으로 보일 별 개수를 계산해 텐트 창으로 보여 줍니다.",
              offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
            },
            {
              "@type": "Dataset",
              "@id": `${base}/#dataset`,
              name: `한국 캠핑장 ${num(campsites.length)}곳의 밤하늘 밝기·별 개수·GenRank 순위`,
              description: `캠핑장별 천정 밤하늘 밝기(2016·2025), ${josa("인공 밤빛", "과", "와")} 그 증감률, 22시 맨눈 별 개수, GenRank ${live.weekStart} 주간 순위를 담은 표. 밤하늘 밝기는 ${LP_CREDIT}.`,
              url: `${base}/`,
              inLanguage: "ko",
              isAccessibleForFree: true,
              dateModified: live.weekStart,
              temporalCoverage: `${live.weekStart}/P7D`,
              spatialCoverage: { "@type": "Place", name: "대한민국" },
              creator: { "@type": "Organization", name: SITE_NAME, url: `${base}/` },
              isBasedOn: [genrankCategoryUrl(), "https://djlorenz.github.io/astronomy/lp/"],
              variableMeasured: ["천정 밤하늘 밝기(mpsas)", "인공 밤빛 비율", "22시 맨눈 별 개수", "GenRank 순위"],
            },
          ],
        }}
      />
    </>
  );
}
