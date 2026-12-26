import { NextResponse } from "next/server";
import { committedSnapshot, getLiveGenRankData } from "@/lib/genrank";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const live = await getLiveGenRankData();
  const sites = Object.values(live.snapshot.sites);
  return NextResponse.json(
    {
      ok: true,
      source: live.source,
      weekStart: live.weekStart,
      previousWeek: live.previousWeek,
      snapshotWeek: committedSnapshot.weekStart,
      isUpToDate: live.source === "live",
      campsiteCount: sites.length,
      liveRankedCount: sites.filter((s) => s.genrankRank != null).length,
      totalQuestions: live.snapshot.totals.questions,
      totalResponses: live.snapshot.totals.responses,
      checkedAt: live.checkedAt,
      ...(live.fallbackReason ? { fallbackReason: live.fallbackReason } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
