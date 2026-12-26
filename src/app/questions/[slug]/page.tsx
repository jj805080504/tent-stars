import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Ribbon from "@/components/Ribbon";
import { Breadcrumbs, GenRankLink, QuoteList } from "@/components/ui";
import { getAppData } from "@/lib/data";
import { stars } from "@/lib/format";
import { committedSnapshot } from "@/lib/genrank";
import { genrankEntityUrl, genrankQuestionUrl } from "@/lib/genrank-urls";
import { STAR_CAVEAT } from "@/lib/messages";
import { pageMeta } from "@/lib/meta";
import { formatDateKo } from "@/lib/nights";

export const revalidate = 900;
export const dynamicParams = false;

interface Props {
  params: Promise<{ slug: string }>;
}

export const generateStaticParams = () => committedSnapshot.questions.map(({ slug }) => ({ slug }));

/** 실시간 응답에서 질문이 빠졌으면 저장된 주차의 값을 그 주차 표기와 함께 쓴다 */
async function load(slug: string) {
  const data = await getAppData();
  const q = [...data.questions, ...committedSnapshot.questions].find((x) => x.slug === slug);
  return { data, q };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { q } = await load(slug);
  if (!q) return {};
  return pageMeta({
    title: `“${q.text}” AI 답변 속 별·달·광공해 언급`,
    description: `GenRank ${q.weekStart} 주간, “${q.text}”에 대한 AI 답변 ${q.responseCount}개 중 별 언급 ${q.mentions.star}개, 광공해 ${q.mentions.lightPollution}개, 달 ${q.mentions.moon}개, 날씨 ${q.mentions.weather}개. 모델별 결과와 등장한 캠핑장의 별 개수.`,
    path: `/questions/${slug}`,
    og: { type: "question", slug },
  });
}

const TAGS = [
  ["star", "별"],
  ["lightPollution", "광공해"],
  ["moon", "달"],
  ["weather", "날씨"],
] as const;

export default async function QuestionPage({ params }: Props) {
  const { slug } = await params;
  const { data, q } = await load(slug);
  if (!q) notFound();
  const { live, saturday, campsites, questions, quotes } = data;
  const ownQuotes = quotes.filter((x) => x.questionSlug === slug);
  const siteOf = (s: string | null) => campsites.find((c) => c.slug === s);
  const matched = q.topEntities.filter((e) => e.campsiteSlug).length;

  return (
    <>
      <Breadcrumbs trail={[{ name: q.text, path: `/questions/${slug}` }]} />
      <div className="title">
        <h1>“{q.text}”</h1>
        <p>
          {q.weekStart} 주간에 AI 모델 {q.modelCount}개가 이 질문에 내놓은 답변 {q.responseCount}개 가운데 별을 언급한 답변은{" "}
          <b>{q.mentions.star}개</b>, 광공해는 {q.mentions.lightPollution}개, 달은 {q.mentions.moon}개, 날씨는{" "}
          {q.mentions.weather}개입니다.
        </p>
        <Ribbon live={live} />
        <p className="links">
          <GenRankLink href={genrankQuestionUrl(slug)} about={`질문 ${q.text}`}>
            GenRank 원문 ↗
          </GenRankLink>
        </p>
      </div>

      <section className="section" aria-labelledby="audit-h">
        <h2 id="audit-h">모델별 언급</h2>
        <table className="sheet tight">
          <caption>
            답변 원문에 해당 낱말이 있는지만 셉니다. 캠핑장 상호에 든 낱말은 뺍니다. <Link href="/method#mentions">판정식</Link>
          </caption>
          <thead>
            <tr>
              <th scope="col">모델</th>
              {TAGS.map(([k, label]) => (
                <th key={k} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {q.responses.map((r, i) => (
              <tr key={`${r.modelId}-${i}`}>
                <th scope="row">{r.modelName}</th>
                {TAGS.map(([k]) => (
                  <td key={k}>{r.tags[k] ? <b className="red">있음</b> : "없음"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {ownQuotes.length > 0 && (
        <section className="section" aria-labelledby="quote-h">
          <h2 id="quote-h">별을 언급한 문장</h2>
          <QuoteList quotes={ownQuotes} />
        </section>
      )}

      <section className="section" aria-labelledby="site-h">
        <h2 id="site-h">답변에 자주 나온 캠핑장의 밤</h2>
        <p className="prose">
          {matched > 0
            ? `많이 등장한 ${q.topEntities.length}곳 중 ${matched}곳은 별 개수를 계산해 둔 32곳에 듭니다.`
            : `많이 등장한 ${q.topEntities.length}곳 중 별 개수를 계산해 둔 32곳에 드는 곳은 없습니다. 좌표를 알면 텐트 창에서 직접 계산할 수 있습니다.`}
        </p>
        <table className="sheet tight">
          <caption>
            별은 {formatDateKo(saturday)} 22시(KST), {STAR_CAVEAT}.
          </caption>
          <thead>
            <tr>
              <th scope="col">이름</th>
              <th scope="col" className="n">답변</th>
              <th scope="col" className="n">22시 별</th>
              <th scope="col">원문</th>
            </tr>
          </thead>
          <tbody>
            {q.topEntities.map((e) => {
              const c = siteOf(e.campsiteSlug);
              return (
                <tr key={e.genrankSlug}>
                  <th scope="row">{c ? <Link href={`/campsites/${c.slug}`}>{c.name}</Link> : e.name}</th>
                  <td className="n">{e.count}개</td>
                  <td className="n">{c ? <b>{stars(c.saturday.visibleStarsAllSky)}</b> : "32곳 밖"}</td>
                  <td>
                    <GenRankLink href={genrankEntityUrl(e.genrankSlug)} about={e.name} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="section" aria-labelledby="more-h">
        <h2 id="more-h">다른 질문</h2>
        <ul className="plain">
          {questions
            .filter((x) => x.slug !== slug)
            .map((x) => (
              <li key={x.slug}>
                <Link href={`/questions/${x.slug}`}>{x.text}</Link>
              </li>
            ))}
        </ul>
      </section>
    </>
  );
}
