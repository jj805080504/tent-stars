import Link from "next/link";
import type { ReactNode } from "react";
import type { LiveGenRank } from "@/lib/genrank";
import type { StarQuote } from "@/lib/genrank-normalize.mjs";
import { siteUrl } from "@/lib/format";
import { genrankEntityUrl, genrankQuestionUrl } from "@/lib/genrank-urls";

export function GenRankLink({ href, about, children = "GenRank ↗" }: { href: string; about: string; children?: ReactNode }) {
  return (
    <a className="gr" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="vh"> {about} (새 창)</span>
    </a>
  );
}

export const weekLabel = (live: LiveGenRank) =>
  `${live.source === "live" ? "GenRank 실시간 연동" : "GenRank 저장 스냅샷"} · ${live.weekStart} 주간`;

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export function Breadcrumbs({ trail }: { trail: { name: string; path: string }[] }) {
  const all = [{ name: "텐트 창", path: "/" }, ...trail];
  return (
    <>
      <nav className="crumbs" aria-label="현재 위치">
        <ol>
          {all.map((t, i) => (
            <li key={t.path}>
              {i === all.length - 1 ? <span aria-current="page">{t.name}</span> : <Link href={t.path}>{t.name}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((t, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: t.name,
            item: `${siteUrl()}${t.path}`,
          })),
        }}
      />
    </>
  );
}

export function QuoteList({ quotes }: { quotes: StarQuote[] }) {
  return (
    <ul className="quotes">
      {quotes.map((q) => (
        <li key={`${q.questionSlug}-${q.modelId}`}>
          <blockquote>“{q.excerpt}”</blockquote>
          <p className="quote-meta">
            <b>{q.modelName}</b>
            {q.campsiteName && (
              <>
                {" · "}
                {q.campsiteSlug ? <Link href={`/campsites/${q.campsiteSlug}`}>{q.campsiteName}</Link> : q.campsiteName}
              </>
            )}
            {" · "}
            질문 <Link href={`/questions/${q.questionSlug}`}>{q.questionText}</Link>
          </p>
          <p className="quote-meta">
            같은 답변에 광공해 언급 {q.hasLightPollutionMention ? "있음" : "없음"} · 달 언급 {q.hasMoonMention ? "있음" : "없음"}
            {" · "}
            <GenRankLink href={genrankQuestionUrl(q.questionSlug)} about={`질문 ${q.questionText}`}>
              GenRank 원문 ↗
            </GenRankLink>
            {q.subjectGenrankSlug && (
              <>
                {" · "}
                <GenRankLink href={genrankEntityUrl(q.subjectGenrankSlug)} about={q.campsiteName ?? "캠핑장"}>
                  캠핑장 GenRank ↗
                </GenRankLink>
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
