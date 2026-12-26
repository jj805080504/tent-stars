"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import TentJump from "@/components/TentJump";
import { num, rankChange, signed } from "@/lib/format";
import { messages } from "@/lib/messages";

export interface LedgerRow {
  slug: string;
  name: string;
  regionKo: string;
  areaKo: string;
  stars: number;
  mpsas: number;
  bortle: number;
  ratio: number;
  growthPct: number;
  rank: number | null;
  rankDelta: number | null;
  genrankUrl: string;
}

const VIEWS = [
  { key: "all", label: "전체 32곳" },
  { key: "dark", label: "별 잘 보이는 순" },
  { key: "rank", label: "GenRank 인기 순" },
  { key: "growth", label: "10년 빛 공해 급증" },
] as const;
type View = (typeof VIEWS)[number]["key"];

const GROWTH_CUT = 50;

export default function CampsiteLedger({
  rows,
  caption,
  previewEmpty = false,
}: {
  rows: LedgerRow[];
  caption: string;
  previewEmpty?: boolean;
}) {
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState(previewEmpty ? "없는 캠핑장" : "");

  const shown = useMemo(() => {
    const q = query.replace(/\s/g, "");
    const hit = rows.filter((r) => `${r.name}${r.regionKo}${r.areaKo}`.replace(/\s/g, "").includes(q));
    if (view === "dark") return hit.sort((a, b) => b.stars - a.stars);
    if (view === "rank") return hit.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    if (view === "growth") return hit.filter((r) => r.growthPct >= GROWTH_CUT).sort((a, b) => b.growthPct - a.growthPct);
    return hit;
  }, [rows, view, query]);

  return (
    <div className="ledger">
      <div className="ledger-tools">
        <div className="chips" role="group" aria-label="캠핑장 보기 방식">
          {VIEWS.map((v) => (
            <button key={v.key} type="button" className="btn" aria-pressed={view === v.key} onClick={() => setView(v.key)}>
              {v.label}
            </button>
          ))}
        </div>
        <label className="search">
          <span>이름·지역 찾기</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="예: 지리산, 가평" />
        </label>
      </div>
      <p className="muted" role="status">
        {shown.length}곳{view === "growth" ? ` · 2016→2025 인공 밤빛 +${GROWTH_CUT}% 이상` : ""}
      </p>
      {shown.length === 0 ? (
        <div className="empty">
          <p>{messages.empty}</p>
          <button
            type="button"
            className="btn strong"
            onClick={() => {
              setView("all");
              setQuery("");
            }}
          >
            전체 32곳으로 되돌리기
          </button>
        </div>
      ) : (
        <table className="sheet stack" role="table">
          <caption>{caption}</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">캠핑장</th>
              <th scope="col" role="columnheader" className="n">토요일 밤 별</th>
              <th scope="col" role="columnheader" className="n">인공 밤빛</th>
              <th scope="col" role="columnheader" className="n">GenRank 순위</th>
              <th scope="col" role="columnheader">열기</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {shown.map((r) => (
              <tr key={r.slug} role="row">
                <th scope="row" role="rowheader">
                  <Link href={`/campsites/${r.slug}`}>{r.name}</Link>
                  <small>
                    {r.regionKo} {r.areaKo}
                  </small>
                </th>
                <td role="cell" className="n" data-label="토요일 밤 별">
                  <b>약 {num(r.stars)}개</b>
                  <small>
                    {r.mpsas.toFixed(2)} mpsas · 보틀 {r.bortle}
                  </small>
                </td>
                <td role="cell" className="n" data-label="인공 밤빛">
                  <span className={r.growthPct >= GROWTH_CUT ? "red" : undefined}>{signed(r.growthPct)}%</span>
                  <small>자연 밤하늘의 {r.ratio.toFixed(1)}배</small>
                </td>
                <td role="cell" className="n" data-label="GenRank 순위">
                  {r.rank ? `#${r.rank}` : "80위 밖"}
                  {r.rank && <small>{rankChange(r.rank, r.rankDelta)}</small>}
                </td>
                <td role="cell" className="go">
                  <TentJump site={r.slug} className="link-btn">
                    텐트에서 열기
                  </TentJump>
                  <a className="gr" href={r.genrankUrl} target="_blank" rel="noopener noreferrer">
                    GenRank ↗<span className="vh"> {r.name} (새 창)</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
