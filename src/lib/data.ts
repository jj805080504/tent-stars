import "server-only";
import { cache } from "react";
import campsitesRaw from "@/data/campsites.json";
import { getLiveGenRankData, type LiveGenRank } from "@/lib/genrank";
import type { QuestionSummary, SiteRanking, StarQuote } from "@/lib/genrank-normalize.mjs";
import { genrankCategoryUrl, genrankEntityUrl } from "@/lib/genrank-urls";
import { findContrastNights, skyFor, todayKst } from "@/lib/nights";
import { getNextSaturdayKst, type SkyCalculation } from "@/lib/sky";
import type { TentSite } from "@/lib/types";

type RawCampsite = (typeof campsitesRaw.campsites)[number];

export interface EnrichedCampsite extends RawCampsite, SiteRanking {
  genrankUrl: string;
  /** false 면 GenRank 에 개별 항목이 확인되지 않아 카테고리 순위로 연결한다 */
  hasEntityUrl: boolean;
  /** 이번 주 토요일 22:00 KST */
  saturday: SkyCalculation;
}

export interface RegionSummary {
  slug: string;
  name: string;
  campsites: EnrichedCampsite[]; // 어두운 순
  darkest: EnrichedCampsite;
  topRanked: EnrichedCampsite | null;
}

export const RAW_CAMPSITES: RawCampsite[] = campsitesRaw.campsites;

export const REGIONS: { slug: string; name: string }[] = [
  { slug: "gangwon", name: "강원" },
  { slug: "gyeonggi", name: "경기" },
  { slug: "seoul", name: "서울" },
  { slug: "chungnam", name: "충남" },
  { slug: "chungbuk", name: "충북" },
  { slug: "jeonbuk", name: "전북" },
  { slug: "jeonnam", name: "전남" },
  { slug: "gyeongbuk", name: "경북" },
  { slug: "gyeongnam", name: "경남" },
  { slug: "jeju", name: "제주" },
];

export interface Contrast {
  fullSite: EnrichedCampsite;
  darkSite: EnrichedCampsite;
  full: SkyCalculation;
  dark: SkyCalculation;
  /** 같은 어두운 캠핑장을 달 없는 밤에 갔다면 */
  fullSiteOnDarkNight: SkyCalculation;
}

export interface AppData {
  live: LiveGenRank;
  today: string;
  saturday: string;
  campsites: EnrichedCampsite[];
  regions: RegionSummary[];
  questions: QuestionSummary[];
  quotes: StarQuote[];
  contrast: Contrast;
}

const UNRANKED: SiteRanking = {
  genrankRank: null,
  previousRank: null,
  rankDelta: null,
  genrankScore: null,
  genrankSlug: null,
  genrankId: null,
  genrankName: null,
  answerMentions: 0,
};

export const getAppData = cache(async (): Promise<AppData> => {
  const live = await getLiveGenRankData();
  const today = todayKst();
  const saturday = getNextSaturdayKst();

  const campsites: EnrichedCampsite[] = RAW_CAMPSITES.map((c) => {
    const r = live.snapshot.sites[c.slug] ?? UNRANKED;
    return {
      ...c,
      ...r,
      genrankUrl: r.genrankSlug ? genrankEntityUrl(r.genrankSlug) : genrankCategoryUrl(),
      hasEntityUrl: Boolean(r.genrankSlug),
      saturday: skyFor(c, saturday),
    };
  });

  const regions = REGIONS.map(({ slug, name }) => {
    const list = campsites.filter((c) => c.regionSlug === slug).sort((a, b) => b.lp2025.mpsas - a.lp2025.mpsas);
    const ranked = list.filter((c) => c.genrankRank != null).sort((a, b) => a.genrankRank! - b.genrankRank!);
    return { slug, name, campsites: list, darkest: list[0], topRanked: ranked[0] ?? null };
  });

  const fullSite = campsites.find((c) => c.slug === "jirisan-dalgung")!;
  const darkSite = campsites.find((c) => c.slug === "yeongok-solhyanggi")!;
  const pair = findContrastNights(today, fullSite, darkSite);

  return {
    live,
    today,
    saturday,
    campsites,
    regions,
    questions: live.snapshot.questions,
    quotes: live.snapshot.quotes,
    contrast: {
      fullSite,
      darkSite,
      full: skyFor(fullSite, pair.full.dateStr),
      dark: skyFor(darkSite, pair.dark.dateStr),
      fullSiteOnDarkNight: skyFor(fullSite, pair.dark.dateStr),
    },
  };
});

export function toTentSite(c: EnrichedCampsite): TentSite {
  return {
    slug: c.slug,
    name: c.name,
    shortName: c.shortName,
    regionKo: c.regionKo,
    lat: c.lat,
    lon: c.lon,
    lp2025: { mpsas: c.lp2025.mpsas },
    lp2016: { mpsas: c.lp2016.mpsas },
    growthPct: c.artificialGrowthPct,
    rank: c.genrankRank,
    rankDelta: c.rankDelta,
    genrankUrl: c.genrankUrl,
  };
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}
