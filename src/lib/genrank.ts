import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import campsitesRaw from "@/data/campsites.json";
import snapshotRaw from "@/data/genrank-snapshot.json";
import {
  API_BASE,
  CATEGORY_KEY,
  RANKING_LIMIT,
  assertRankings,
  assertResults,
  buildSnapshot,
  cleanApiKey,
  latestWeek,
  type GenRankSnapshot,
} from "@/lib/genrank-normalize.mjs";

/**
 * cachedByRun: 측정 회차(week_start)가 캐시 키다.
 * 15분마다 /runs 만 가볍게 확인하고, 새 주차가 보이면 그때 순위·답변 원문을 새로 받는다.
 * 메모리(globalThis)와 Next 데이터 캐시 두 겹이라 서버 인스턴스가 바뀌어도 다시 받지 않는다.
 */
const RUN_CHECK_SECONDS = 15 * 60;
const FAILURE_HOLD_MS = 30 * 1000;
const QUOTA_HOLD_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;
const TOTAL_BUDGET_MS = 18_000;
const MAX_RETRY_AFTER_S = 4;

export const committedSnapshot = snapshotRaw as unknown as GenRankSnapshot;

export type FallbackReason = "missing-key" | "timeout" | "quota" | "error";

export interface LiveGenRank {
  snapshot: GenRankSnapshot;
  source: "live" | "snapshot";
  weekStart: string;
  previousWeek: string | null;
  checkedAt: string;
  fallbackReason?: FallbackReason;
}

interface RunCheck {
  weekStart: string;
  checkedAt: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __tentStarsRunCheck: (RunCheck & { until: number }) | undefined;
  // eslint-disable-next-line no-var
  var __tentStarsByRun: Record<string, GenRankSnapshot> | undefined;
  // eslint-disable-next-line no-var
  var __tentStarsFailure: { until: number; reason: FallbackReason } | undefined;
}

function resolveApiKey(): string | null {
  return cleanApiKey(process.env.GENRANK_API_KEY);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithBackoff(path: string, timeoutMs = REQUEST_TIMEOUT_MS, retries = 2): Promise<unknown> {
  const key = resolveApiKey();
  if (!key) throw new Error("missing-key");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        "User-Agent": "TentStars-SSR/1.0 (+https://tent-stars.vercel.app)",
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    const after = Number(res.headers.get("retry-after"));
    // 일일 한도 초과(Retry-After > 30초)는 짧은 재시도로 풀리지 않으므로 대기 없이 즉시 스냅샷으로 전환한다
    if (res.status === 429 && Number.isFinite(after) && after > 30) {
      const err = new Error(`GenRank daily quota (retry-after ${after}s)`);
      err.name = "QuotaError";
      throw err;
    }
    if (!retryable || attempt >= retries) throw new Error(`GenRank HTTP ${res.status}`);
    const wait = Number.isFinite(after) && after > 0 ? after : attempt + 1;
    console.warn(`[genrank] HTTP ${res.status}, ${wait}초 뒤 재시도: ${path.split("?")[0]}`);
    await sleep(Math.min(wait, MAX_RETRY_AFTER_S) * 1000);
  }
}

const checkRun = unstable_cache(
  async (): Promise<RunCheck> => ({
    weekStart: latestWeek(await fetchWithBackoff("/runs?language=ko")),
    checkedAt: new Date().toISOString(),
  }),
  ["genrank-run-check"],
  { revalidate: RUN_CHECK_SECONDS },
);

/** 인자 weekStart 가 곧 캐시 키다. 주차가 바뀌지 않는 한 다시 받지 않는다. */
const loadWeek = unstable_cache(
  async (weekStart: string): Promise<GenRankSnapshot> => {
    const slugs = committedSnapshot.questions.map((q) => encodeURIComponent(q.slug)).join(",");
    const [rankings, results] = await Promise.all([
      fetchWithBackoff(`/categories/${CATEGORY_KEY}/rankings?language=ko&limit=${RANKING_LIMIT}`),
      fetchWithBackoff(`/questions/results?language=ko&slugs=${slugs}`),
    ]);
    assertRankings(rankings);
    assertResults(results);
    const snapshot = buildSnapshot({
      campsites: campsitesRaw.campsites,
      rankings,
      results,
      generatedAt: new Date().toISOString(),
    });
    // 회차는 끝났지만 순위 집계가 아직 이전 주라면, 새 주차 키로 굳히지 않는다
    if (snapshot.weekStart < weekStart) throw new Error("순위 집계 대기 중");
    return snapshot;
  },
  ["genrank-week-v1"],
  { revalidate: 7 * 24 * 3600 },
);

async function loadLive(): Promise<LiveGenRank> {
  const now = Date.now();
  let run = globalThis.__tentStarsRunCheck;
  if (!run || run.until < now) {
    run = { ...(await checkRun()), until: now + RUN_CHECK_SECONDS * 1000 };
    globalThis.__tentStarsRunCheck = run;
  }
  const byRun = (globalThis.__tentStarsByRun ??= {});
  const snapshot = (byRun[run.weekStart] ??= await loadWeek(run.weekStart));
  return {
    snapshot,
    source: "live",
    weekStart: snapshot.weekStart,
    previousWeek: snapshot.previousWeek,
    checkedAt: run.checkedAt,
  };
}

/** 동시에 들어온 요청은 진행 중인 호출 하나를 함께 기다린다 */
let inflight: Promise<LiveGenRank> | undefined;
const loadLiveOnce = () =>
  (inflight ??= loadLive().finally(() => {
    inflight = undefined;
  }));

function fallback(reason: FallbackReason): LiveGenRank {
  return {
    snapshot: committedSnapshot,
    source: "snapshot",
    weekStart: committedSnapshot.weekStart,
    previousWeek: committedSnapshot.previousWeek,
    checkedAt: committedSnapshot.generatedAt,
    fallbackReason: reason,
  };
}

/** 어떤 실패도 화면을 막지 않는다. 실패하면 저장된 스냅샷과 그 이유를 함께 돌려준다. */
export const getLiveGenRankData = cache(async (): Promise<LiveGenRank> => {
  // 정적 빌드 단계에서는 API 일일 한도를 아끼기 위해 커밋된 최신 주간 스냅샷을 사용한다
  if (process.env.NEXT_PHASE === "phase-production-build") return fallback("quota");
  if (!resolveApiKey()) return fallback("missing-key");
  const failed = globalThis.__tentStarsFailure;
  if (failed && failed.until > Date.now()) return fallback(failed.reason);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      loadLiveOnce(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DOMException("budget", "TimeoutError")), TOTAL_BUDGET_MS);
      }),
    ]);
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    const reason: FallbackReason =
      name === "TimeoutError" ? "timeout" : name === "QuotaError" ? "quota" : "error";
    const holdMs = reason === "quota" ? QUOTA_HOLD_MS : FAILURE_HOLD_MS;
    globalThis.__tentStarsFailure = { until: Date.now() + holdMs, reason };
    console.warn(`[genrank] 스냅샷으로 대체: ${e instanceof Error ? e.message : "unknown"}`);
    return fallback(reason);
  } finally {
    clearTimeout(timer);
  }
});
