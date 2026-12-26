import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Ribbon from "@/components/Ribbon";
import TentJump from "@/components/TentJump";
import { Breadcrumbs, GenRankLink } from "@/components/ui";
import { getAppData, REGIONS } from "@/lib/data";
import { rankChange, signed, stars } from "@/lib/format";
import { LP_CREDIT, STAR_CAVEAT } from "@/lib/messages";
import { pageMeta } from "@/lib/meta";
import { formatDateKo } from "@/lib/nights";

export const revalidate = 900;
export const dynamicParams = false;

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = () => REGIONS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { regions, saturday } = await getAppData();
  const r = regions.find((x) => x.slug === slug);
  if (!r) return {};
  return pageMeta({
    title: `${r.name} 캠핑장 별 보기: 어두운 순 ${r.campsites.length}곳`,
    description: `${r.name} 캠핑장 ${r.campsites.length}곳의 밤하늘 밝기와 GenRank 순위. 가장 어두운 ${r.darkest.name}에서는 ${formatDateKo(saturday)} 22시 맑은 하늘이면 별 ${stars(r.darkest.saturday.visibleStarsAllSky)}가 보일 것으로 계산됩니다.`,
    path: `/regions/${slug}`,
    og: { type: "region", slug },
  });
}

export default async function RegionPage({ params }: Props) {
  const { slug } = await params;
  const { live, saturday, regions } = await getAppData();
  const r = regions.find((x) => x.slug === slug);
  if (!r) notFound();
  const { darkest, topRanked } = r;

  return (
    <>
      <Breadcrumbs trail={[{ name: `${r.name} 캠핑장`, path: `/regions/${slug}` }]} />
      <div className="title">
        <h1>{r.name} 캠핑장의 밤하늘</h1>
        <p>
          {r.campsites.length > 1
            ? `${r.name} ${r.campsites.length}곳 가운데 천정이 가장 어두운 곳은 `
            : `${r.name}에서 살펴본 곳은 `}
          <b>{darkest.name}</b>({darkest.lp2025.mpsas.toFixed(2)} mpsas)입니다.{" "}
          {!topRanked
            ? "이 지역에는 이번 주 GenRank 상위 80위에 든 곳이 없습니다."
            : topRanked.slug === darkest.slug
              ? `GenRank 순위도 #${topRanked.genrankRank}로 이 지역에서 가장 높습니다.`
              : `GenRank 순위가 가장 높은 곳은 ${topRanked.name}(#${topRanked.genrankRank}, ${topRanked.lp2025.mpsas.toFixed(2)} mpsas)입니다.`}
        </p>
        <Ribbon live={live} />
      </div>

      <table className="sheet stack" role="table">
        <caption>
          어두운 순. 별은 {formatDateKo(saturday)} 22시, {STAR_CAVEAT}.
        </caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">캠핑장</th>
            <th scope="col" role="columnheader" className="n">밤하늘 밝기</th>
            <th scope="col" role="columnheader" className="n">토요일 밤 별</th>
            <th scope="col" role="columnheader" className="n">인공 밤빛 2016→2025</th>
            <th scope="col" role="columnheader" className="n">GenRank 순위</th>
            <th scope="col" role="columnheader">열기</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {r.campsites.map((c) => (
            <tr key={c.slug} role="row">
              <th scope="row" role="rowheader">
                <Link href={`/campsites/${c.slug}`}>{c.name}</Link>
                <small>{c.areaKo}</small>
              </th>
              <td role="cell" className="n" data-label="밤하늘 밝기">
                <span>{c.lp2025.mpsas.toFixed(2)} mpsas</span>
                <small>추정 보틀 {c.lp2025.bortle}</small>
              </td>
              <td role="cell" className="n" data-label="토요일 밤 별">
                <b>{stars(c.saturday.visibleStarsAllSky)}</b>
              </td>
              <td role="cell" className="n" data-label="인공 밤빛 2016→2025">
                <span className={c.artificialGrowthPct >= 50 ? "red" : undefined}>{signed(c.artificialGrowthPct)}%</span>
                <small>자연 밤하늘의 {c.lp2025.ratio.toFixed(1)}배</small>
              </td>
              <td role="cell" className="n" data-label="GenRank 순위">
                <span>{c.genrankRank ? `#${c.genrankRank}` : "80위 밖"}</span>
                {c.genrankRank && <small>{rankChange(c.genrankRank, c.rankDelta)}</small>}
              </td>
              <td role="cell" className="go">
                <TentJump site={c.slug} className="link-btn">
                  텐트에서 열기
                </TentJump>
                <GenRankLink href={c.genrankUrl} about={c.name} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">밤하늘 밝기: {LP_CREDIT}</p>

      <section className="section" aria-labelledby="other-h">
        <h2 id="other-h">다른 지역</h2>
        <p className="links">
          {regions
            .filter((x) => x.slug !== slug)
            .map((x) => (
              <Link key={x.slug} href={`/regions/${x.slug}`}>
                {x.name} {x.campsites.length}곳
              </Link>
            ))}
        </p>
      </section>
    </>
  );
}
