/**
 * GenRank.com API v2 응답 → 이 서비스가 쓰는 요약 구조.
 * 주간 스냅샷 스크립트(scripts/sync-week.mjs)와 실시간 서버 계층(src/lib/genrank.ts)이
 * 같은 함수를 쓰므로 두 경로의 집계 기준이 달라질 수 없다. 외부 의존성 없음.
 */

export const CATEGORY_KEY = "places-campsites";
export const API_BASE = "https://www.genrank.com/api/v2";
export const RANKING_LIMIT = 80;

/** 화면(/method)에도 그대로 공개하는 언급 판정식 */
export const MENTION_PATTERNS = {
  star: /별빛|별자리|별\s*보기|별\s*구경|은하수|밤하늘|별이\s*잘|별을\s*보/,
  lightPollution: /광공해|광해|빛공해|가로등|보틀|bortle/i,
  moon: /보름달|초승달|그믐달|상현달|하현달|월령|달빛|음력/,
  weather: /구름|운량|미세먼지|날씨|맑은\s*날/,
};

/**
 * 상호 속 단어는 언급으로 세지 않는다. 실제 답변에서 확인된 오탐:
 * "별빛숲캠핑바베큐", "별자리 캠핑랜드", "달빛동물원&오토캠핑장".
 */
export const BRAND_PATTERN =
  /(?:별빛|별자리|은하수|밤하늘|달빛|구름)[가-힣&]*\s?[가-힣&]*(?:캠핑장|캠핑랜드|캠핑바베큐|캠프장|글램핑장|글램핑|펜션|리조트|동물원|카라반|야영장|오름)/g;

/** 글자 수를 유지한 채 상호를 가려서 줄 번호·위치가 어긋나지 않게 한다 */
function maskBrands(text, entities) {
  const blank = (s) => "□".repeat(s.length);
  let out = text;
  for (const e of entities) if (e.name && e.name.length >= 3) out = out.split(e.name).join(blank(e.name));
  return out.replace(BRAND_PATTERN, blank);
}

const MAX_QUOTE = 140;
const MAX_EXCERPT = 220;

/** @param {string} s */
export const normalizeName = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[\s\-·&()_]/g, "");

/** .env 값에 섞이기 쉬운 BOM·따옴표·Bearer 접두어 제거 */
export function cleanApiKey(raw) {
  if (!raw) return null;
  const key = String(raw)
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  return key || null;
}

function tagText(text) {
  return {
    star: MENTION_PATTERNS.star.test(text),
    lightPollution: MENTION_PATTERNS.lightPollution.test(text),
    moon: MENTION_PATTERNS.moon.test(text),
    weather: MENTION_PATTERNS.weather.test(text),
  };
}

/** 마크다운 기호·각주 링크만 걷어낸다. 단어는 바꾸지 않는다. */
function stripMarkdown(s) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^[\s>#*\-•|]+/, "")
    .replace(/\s*\|\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${cut.slice(0, sp > max * 0.6 ? sp : cut.length).trimEnd()}…`;
}

/** 일치 지점이 반드시 포함되도록 문장 단위로 자른다 */
function quoteAround(line, pattern) {
  const clean = stripMarkdown(line);
  const sentences = clean.split(/(?<=[.!?。])\s+/);
  const hit = sentences.find((s) => pattern.test(s)) ?? clean;
  if (hit.length <= MAX_QUOTE) return hit;
  const at = Math.max(0, hit.search(pattern));
  const start = Math.max(0, Math.min(at - 60, hit.length - (MAX_QUOTE - 2)));
  const body = hit.slice(start, start + MAX_QUOTE - 2).trim();
  return `${start > 0 ? "…" : ""}${body}${start + MAX_QUOTE - 2 < hit.length ? "…" : ""}`;
}

/** 우리 32곳 ↔ GenRank 이름의 정확 일치 색인 (부분 일치는 쓰지 않는다) */
function buildSiteIndex(campsites) {
  const index = new Map();
  for (const site of campsites) {
    for (const name of [site.name, ...site.aliases]) {
      const k = normalizeName(name);
      if (!index.has(k)) index.set(k, site);
    }
  }
  return index;
}

/**
 * 인용문이 가리키는 캠핑장: 인용 줄 안의 이름이 우선이고, 없으면 같은 항목의 바로 위 줄까지만 본다.
 * 표의 행은 위 행이 다른 캠핑장이므로 거슬러 올라가지 않는다. 확신할 수 없으면 null.
 */
function subjectOf(lines, lineIdx, entities, campsites) {
  const candidates = [
    ...entities.map((e) => ({ name: e.name, slug: e.slug, keys: [normalizeName(e.name)] })),
    ...campsites.map((s) => ({
      name: s.name,
      slug: null,
      keys: [s.name, ...s.aliases].map(normalizeName).filter((k) => k.length >= 4),
    })),
  ];
  const isRow = lines[lineIdx].trim().startsWith("|");
  for (let i = lineIdx; i >= 0 && i >= lineIdx - (isRow ? 0 : 4); i--) {
    if (i < lineIdx && !lines[i].trim()) break;
    const flat = normalizeName(lines[i]);
    let best = null;
    let bestAt = -1;
    for (const c of candidates) {
      for (const k of c.keys) {
        const at = k.length >= 3 ? flat.lastIndexOf(k) : -1;
        if (at > bestAt) {
          best = c;
          bestAt = at;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

export function assertRankings(r) {
  if (!r || !Array.isArray(r.rankings) || r.rankings.length === 0 || !r.week_start) {
    throw new Error("GenRank rankings 응답 형식이 예상과 다릅니다");
  }
}

export function assertResults(r) {
  if (!r || !Array.isArray(r.results) || r.results.length === 0) {
    throw new Error("GenRank questions/results 응답 형식이 예상과 다릅니다");
  }
}

/** 가장 최근에 완료된 전국 측정 주차 */
export function latestWeek(runs) {
  const done = (runs?.runs ?? [])
    .filter((r) => r.status === "completed" && r.week_start && (r.scope ?? "national") === "national")
    .map((r) => r.week_start)
    .sort();
  if (!done.length) throw new Error("완료된 GenRank 측정 회차가 없습니다");
  return done[done.length - 1];
}

export function buildSnapshot({ campsites, rankings, results, generatedAt }) {
  assertRankings(rankings);
  assertResults(results);

  const siteIndex = buildSiteIndex(campsites);
  const siteOf = (name) => siteIndex.get(normalizeName(name)) ?? null;

  /* 1. 순위 ↔ 캠핑장 32곳. 공식 이름이 별칭보다, 상위 순위가 하위보다 우선 */
  const sites = {};
  for (const site of campsites) {
    const names = [site.name, ...site.aliases].map(normalizeName);
    const hits = rankings.rankings
      .map((r) => ({ r, p: names.indexOf(normalizeName(r.name)) }))
      .filter((h) => h.p >= 0)
      .sort((a, b) => a.p - b.p || a.r.rank - b.r.rank);
    const r = hits[0]?.r;
    sites[site.slug] = {
      genrankRank: r?.rank ?? null,
      previousRank: r?.previous_rank ?? null,
      rankDelta: r && r.previous_rank != null ? r.previous_rank - r.rank : null,
      genrankScore: r?.score ?? null,
      genrankSlug: r?.slug ?? null,
      genrankId: r?.id ?? null,
      genrankName: r?.name ?? null,
      answerMentions: 0,
    };
  }

  /* 2. AI 답변 원문 대조 */
  const totals = { questions: 0, responses: 0, models: 0, star: 0, lightPollution: 0, moon: 0, weather: 0 };
  const brandOnly = { star: 0, lightPollution: 0, moon: 0, weather: 0 };
  const allModels = new Set();
  const quotes = [];
  const questions = [];

  for (const res of results.results) {
    const q = res.question;
    const modelName = new Map((res.models ?? []).map((m) => [m.model_id, m.name]));
    const mentions = { star: 0, lightPollution: 0, moon: 0, weather: 0 };
    const entityCount = new Map();
    const responses = [];

    for (const a of res.responses ?? []) {
      const text = String(a.response_text ?? "");
      if (!text.trim()) continue;
      const entities = a.entities ?? [];
      const masked = maskBrands(text, entities);
      const tags = tagText(masked);
      const rawTags = tagText(text);
      for (const k of Object.keys(mentions)) {
        if (tags[k]) mentions[k] += 1;
        else if (rawTags[k]) brandOnly[k] += 1;
      }
      allModels.add(a.model_id);
      const name = modelName.get(a.model_id) ?? a.model_id;

      const seenSites = new Set();
      for (const e of new Map(entities.map((x) => [x.slug, x])).values()) {
        const site = siteOf(e.name);
        const cur = entityCount.get(e.slug) ?? {
          name: e.name,
          genrankSlug: e.slug,
          count: 0,
          campsiteSlug: site?.slug ?? null,
        };
        cur.count += 1;
        entityCount.set(e.slug, cur);
        if (site) {
          seenSites.add(site.slug);
          const s = sites[site.slug];
          if (!s.genrankSlug) {
            s.genrankSlug = e.slug;
            s.genrankId = e.id ?? null;
            s.genrankName = e.name;
          }
        }
      }
      for (const slug of seenSites) sites[slug].answerMentions += 1;

      if (tags.star) {
        const lines = text.split("\n");
        const idx = masked.split("\n").findIndex((l) => MENTION_PATTERNS.star.test(l));
        if (idx >= 0) {
          const subject = subjectOf(lines, idx, entities, campsites);
          const own = subject ? siteOf(subject.name) : null;
          quotes.push({
            modelId: a.model_id,
            modelName: name,
            questionSlug: q.slug,
            questionText: q.text,
            excerpt: quoteAround(lines[idx], MENTION_PATTERNS.star),
            campsiteSlug: own?.slug ?? null,
            campsiteName: own?.name ?? subject?.name ?? null,
            subjectGenrankSlug: subject?.slug ?? (own ? sites[own.slug].genrankSlug : null),
            hasLightPollutionMention: tags.lightPollution,
            hasMoonMention: tags.moon,
          });
        }
      }

      responses.push({
        modelId: a.model_id,
        modelName: name,
        measuredAt: a.measured_at ?? null,
        excerpt: clip(stripMarkdown(text.replace(/\n+/g, " ")), MAX_EXCERPT),
        length: text.length,
        entityCount: new Set(entities.map((e) => e.slug)).size,
        tags,
      });
    }

    totals.questions += 1;
    totals.responses += responses.length;
    for (const k of Object.keys(mentions)) totals[k] += mentions[k];
    questions.push({
      slug: q.slug,
      text: q.text,
      weekStart: res.week_start ?? rankings.week_start,
      modelCount: new Set(responses.map((r) => r.modelId)).size,
      responseCount: responses.length,
      mentions,
      topEntities: [...entityCount.values()]
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"))
        .slice(0, 12),
      responses,
    });
  }
  totals.models = allModels.size;

  return {
    generatedAt,
    weekStart: rankings.week_start,
    previousWeek: rankings.previous_week ?? null,
    categoryKey: CATEGORY_KEY,
    totalRanked: rankings.total ?? rankings.rankings.length,
    rankingLimit: rankings.rankings.length,
    sites,
    totals,
    brandOnly,
    quotes,
    questions,
  };
}
