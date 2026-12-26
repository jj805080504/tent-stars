/**
 * GenRank.com 주간 측정값을 내려받아 src/data/genrank-snapshot.json 을 갱신한다.
 * 실행: node scripts/sync-week.mjs   (GENRANK_API_KEY 환경변수 또는 .env.local)
 * 키 값은 어떤 경우에도 출력하지 않는다.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  API_BASE,
  CATEGORY_KEY,
  RANKING_LIMIT,
  buildSnapshot,
  cleanApiKey,
  latestWeek,
} from "../src/lib/genrank-normalize.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/data/genrank-snapshot.json");
const TIMEOUT_MS = 12_000;
const MAX_RETRIES = 2;

function readKey() {
  const fromEnv = cleanApiKey(process.env.GENRANK_API_KEY);
  if (fromEnv) return fromEnv;
  const file = join(ROOT, ".env.local");
  if (!existsSync(file)) return null;
  const line = readFileSync(file, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .find((l) => /^\s*GENRANK_API_KEY\s*=/.test(l));
  return line ? cleanApiKey(line.slice(line.indexOf("=") + 1)) : null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, key) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return await res.json();
      lastError = new Error(`HTTP ${res.status} ${path.split("?")[0]}`);
      if (res.status !== 429 && res.status < 500) throw Object.assign(lastError, { fatal: true });
      if (attempt < MAX_RETRIES) {
        const after = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 65) * 1000 : 2000 * (attempt + 1));
      }
    } catch (e) {
      if (e.fatal) throw e;
      lastError = e;
      if (attempt < MAX_RETRIES) await sleep(1500 * (attempt + 1));
    }
  }
  throw lastError;
}

async function main() {
  const key = readKey();
  if (!key) throw new Error("GENRANK_API_KEY 가 없습니다 (환경변수 또는 .env.local)");

  const { campsites } = JSON.parse(readFileSync(join(ROOT, "src/data/campsites.json"), "utf8"));

  const week = latestWeek(await get("/runs?language=ko", key));
  const rankings = await get(`/categories/${CATEGORY_KEY}/rankings?language=ko&limit=${RANKING_LIMIT}`, key);
  const { questions } = await get(`/categories/${CATEGORY_KEY}/questions?language=ko&limit=100`, key);
  if (!questions?.length) throw new Error("활성 질문이 없습니다");
  const slugs = questions.map((q) => encodeURIComponent(q.slug)).join(",");
  const results = await get(`/questions/results?language=ko&slugs=${slugs}`, key);

  const snapshot = buildSnapshot({ campsites, rankings, results, generatedAt: new Date().toISOString() });

  // 내용이 같으면 generatedAt 만 바뀐 커밋을 만들지 않는다
  if (existsSync(OUT)) {
    const prev = JSON.parse(readFileSync(OUT, "utf8"));
    if (JSON.stringify({ ...prev, generatedAt: "" }) === JSON.stringify({ ...snapshot, generatedAt: "" })) {
      console.log(`변경 없음 · week_start ${snapshot.weekStart}`);
      return;
    }
  }
  writeFileSync(OUT, `${JSON.stringify(snapshot, null, 1)}\n`, "utf8");

  const matched = Object.values(snapshot.sites).filter((s) => s.genrankRank != null).length;
  const t = snapshot.totals;
  console.log(`최신 회차 ${week} · 순위 주차 ${snapshot.weekStart} · 직전 ${snapshot.previousWeek}`);
  console.log(`순위 일치 ${matched}/${campsites.length}곳 (상위 ${snapshot.rankingLimit} / 전체 ${snapshot.totalRanked})`);
  console.log(`질문 ${t.questions} · 답변 ${t.responses} · 모델 ${t.models}`);
  console.log(`언급: 별 ${t.star} · 광공해 ${t.lightPollution} · 달 ${t.moon} · 날씨 ${t.weather}`);
  console.log(`상호라서 제외: 별 ${snapshot.brandOnly.star} · 달 ${snapshot.brandOnly.moon}`);
  for (const q of snapshot.quotes) console.log(`  [${q.modelName}] ${q.campsiteName ?? "-"}: ${q.excerpt}`);
}

main().catch((e) => {
  console.error(`동기화 실패: ${e.message}`);
  process.exitCode = 1;
});
