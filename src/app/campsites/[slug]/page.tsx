import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Ribbon from "@/components/Ribbon";
import TentJump from "@/components/TentJump";
import TentWindow from "@/components/TentWindow";
import { Breadcrumbs, GenRankLink, QuoteList } from "@/components/ui";
import { getAppData, RAW_CAMPSITES, toTentSite } from "@/lib/data";
import { distanceKm } from "@/lib/distance";
import { josa, rankChange, signed, stars } from "@/lib/format";
import { genrankCategoryUrl } from "@/lib/genrank-urls";
import { LP_CREDIT, STAR_CAVEAT } from "@/lib/messages";
import { pageMeta } from "@/lib/meta";
import { formatDateKo, pickDarkest, skyFor } from "@/lib/nights";
import { getReservationInfo } from "@/lib/reservations";
import { getUpcomingDates } from "@/lib/sky";

export const revalidate = 900;
export const dynamicParams = false;

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = () => RAW_CAMPSITES.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { campsites, saturday } = await getAppData();
  const c = campsites.find((x) => x.slug === slug);
  if (!c) return {};
  return pageMeta({
    title: `${c.name} 별 보기: 밤 22시 별 개수와 달 일정`,
    description: `${c.areaKo} ${c.name}, ${formatDateKo(saturday)} 22시 맑은 하늘이면 별 ${stars(c.saturday.visibleStarsAllSky)}. 앞으로 14일의 달과 별, 2016→2025 인공 밤빛 ${signed(c.artificialGrowthPct)}%, GenRank 순위를 확인하세요.`,
    path: `/campsites/${slug}`,
    og: { type: "campsite", slug },
  });
}

export default async function CampsitePage({ params }: Props) {
  const { slug } = await params;
  const { live, today, saturday, campsites, regions, quotes } = await getAppData();
  const c = campsites.find((x) => x.slug === slug);
  if (!c) notFound();

  const darkOrder = campsites.filter((x) => x.lp2025.mpsas > c.lp2025.mpsas).length + 1;
  const nights = getUpcomingDates(today, 14).map((d) => skyFor(c, d));
  const darkest = pickDarkest(getUpcomingDates(today, 30).map((d) => skyFor(c, d)));
  const darkest2016 = skyFor(c, darkest.dateStr, 2016);
  const ownQuotes = quotes.filter((q) => q.campsiteSlug === slug);
  const reservation = getReservationInfo(c);
  const region = regions.find((r) => r.slug === c.regionSlug)!;
  const sameRegion = region.campsites.filter((x) => x.slug !== slug);
  const others = sameRegion.length
    ? sameRegion
    : campsites
        .filter((x) => x.slug !== slug)
        .sort((a, b) => distanceKm(c, a) - distanceKm(c, b))
        .slice(0, 3);

  return (
    <>
      <Breadcrumbs
        trail={[
          { name: `${c.regionKo} 캠핑장`, path: `/regions/${c.regionSlug}` },
          { name: c.name, path: `/campsites/${slug}` },
        ]}
      />
      <div className="title">
        <h1>{c.name}</h1>
        <p>
          {c.areaKo}에 있는 {josa(c.name, "은", "는")} 천정 밤하늘 밝기 {c.lp2025.mpsas.toFixed(2)} mpsas로 32곳 가운데{" "}
          {darkOrder}번째로 어둡고, {formatDateKo(saturday)} 22시에는 맑다면 별이{" "}
          <b>{stars(c.saturday.visibleStarsAllSky)}</b> 보일 것으로 계산됩니다.
        </p>
        <Ribbon live={live} />
      </div>

      <TentWindow
        locked
        sites={campsites.map(toTentSite)}
        initialSite={slug}
        initialDate={saturday}
        today={today}
        weekStart={live.weekStart}
        answers={{ total: live.snapshot.totals.responses, lightPollution: live.snapshot.totals.lightPollution }}
      />

      <section className="section" aria-labelledby="cal-h">
        <h2 id="cal-h">앞으로 14일의 별과 달</h2>
        <table className="sheet tight">
          <caption>매일 22시 기준, {STAR_CAVEAT}. 날짜를 누르면 위 텐트 창이 그 밤으로 바뀝니다. 짙은 줄은 22시에 달이 없는 밤입니다.</caption>
          <thead>
            <tr>
              <th scope="col">밤</th>
              <th scope="col" className="n">별</th>
              <th scope="col">달</th>
              <th scope="col" className="n">월출 / 월몰</th>
            </tr>
          </thead>
          <tbody>
            {nights.map((n) => (
              <tr key={n.dateStr} className={n.moon.isUp ? undefined : "moonless"}>
                <th scope="row">
                  <TentJump site={slug} date={n.dateStr} className="pick">
                    {formatDateKo(n.dateStr)}
                  </TentJump>
                </th>
                <td className="n">
                  <b>{stars(n.visibleStarsAllSky)}</b>
                </td>
                <td>
                  {n.moon.phaseNameKo.replace(/\s*\(.*\)/, "")} {n.moon.illuminationPct}%
                  <small>{n.moon.isUp ? `22시 고도 ${Math.round(n.moon.altitudeDeg)}°` : "22시에 없음"}</small>
                </td>
                <td className="n">
                  {n.moon.moonriseKst ?? "없음"} / {n.moon.moonsetKst ?? "없음"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section" aria-labelledby="lp-h">
        <h2 id="lp-h">2016년과 2025년의 인공 밤빛</h2>
        <table className="sheet tight">
          <caption>
            별 개수는 달 없는 {formatDateKo(darkest.dateStr)} 22시에 두 해의 밤하늘 밝기를 각각 넣은 값입니다.
          </caption>
          <thead>
            <tr>
              <th scope="col">항목</th>
              <th scope="col" className="n">2016</th>
              <th scope="col" className="n">2025</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                인공 밤빛<small>자연 밤하늘 대비</small>
              </th>
              <td className="n">{c.lp2016.ratio.toFixed(2)}배</td>
              <td className="n">{c.lp2025.ratio.toFixed(2)}배</td>
            </tr>
            <tr>
              <th scope="row">
                천정 밤하늘 밝기<small>클수록 어두움</small>
              </th>
              <td className="n">{c.lp2016.mpsas.toFixed(2)} mpsas</td>
              <td className="n">{c.lp2025.mpsas.toFixed(2)} mpsas</td>
            </tr>
            <tr>
              <th scope="row">추정 보틀 등급</th>
              <td className="n">{c.lp2016.bortle}</td>
              <td className="n">{c.lp2025.bortle}</td>
            </tr>
            <tr>
              <th scope="row">온 하늘 별</th>
              <td className="n">{stars(darkest2016.visibleStarsAllSky)}</td>
              <td className="n">{stars(darkest.visibleStarsAllSky)}</td>
            </tr>
          </tbody>
        </table>
        <p className="prose">
          인공 밤빛은 2016년보다 <b>{signed(c.artificialGrowthPct)}%</b>, 자연 밤빛까지 더한 밤하늘 전체 밝기는{" "}
          {signed(c.totalSkyGrowthPct)}% 달라졌습니다. 출처는 {LP_CREDIT}입니다.
        </p>
      </section>

      <section className="section" aria-labelledby="ai-h">
        <h2 id="ai-h">GenRank 순위와 AI 답변</h2>
        <p className="prose">
          {live.weekStart} 주간 GenRank 캠핑장 순위{" "}
          <b>{c.genrankRank ? `#${c.genrankRank}` : "상위 80위 밖"}</b>
          {c.genrankRank ? ` (${rankChange(c.genrankRank, c.rankDelta)})` : ""}. 전국 질문 답변{" "}
          {live.snapshot.totals.responses}개 중 {c.answerMentions}개에 이 캠핑장이 등장했습니다.
        </p>
        {ownQuotes.length > 0 ? (
          <QuoteList quotes={ownQuotes} />
        ) : (
          <p className="prose">이번 주 답변에서 이 캠핑장의 별을 언급한 문장은 찾지 못했습니다.</p>
        )}
        <p className="links">
          {c.hasEntityUrl && (
            <GenRankLink href={c.genrankUrl} about={c.name}>
              이 캠핑장 GenRank ↗
            </GenRankLink>
          )}
          <GenRankLink href={genrankCategoryUrl()} about="전체">
            캠핑장 순위 GenRank ↗
          </GenRankLink>
          <a className="gr" href={reservation.url} target="_blank" rel="noopener noreferrer">
            {reservation.label}
            <span className="vh"> {c.name} (새 창)</span>
          </a>
        </p>
      </section>

      <section className="section" aria-labelledby="alt-h">
        <h2 id="alt-h">{sameRegion.length ? `${c.regionKo}의 다른 캠핑장` : "가까운 다른 지역 캠핑장"}</h2>
        <ul className="plain">
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={`/campsites/${o.slug}`}>{o.name}</Link>
              <small>
                직선 {distanceKm(c, o)}km · 토요일 {stars(o.saturday.visibleStarsAllSky)} · {o.lp2025.mpsas.toFixed(2)} mpsas ·{" "}
                <GenRankLink href={o.genrankUrl} about={o.name} />
              </small>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
