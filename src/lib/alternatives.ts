import { skyFor, type SkySite } from "@/lib/nights";

export const ALT_RANK_LIMIT = 30;
export const ALT_MIN_RATIO = 1.35;

/** GenRank 상위권을 순위 순으로 훑어, 같은 밤 별이 1.35배 이상 많은 첫 캠핑장을 고른다 */
export function findRankedAlternative<T extends SkySite & { slug: string; rank: number | null }>(
  sites: T[],
  current: { slug: string | null; mpsas: number; stars: number },
  date: string,
  year: 2025 | 2016,
): { site: T; stars: number; ratio: number } | null {
  const mpsasOf = (s: SkySite) => (year === 2016 ? s.lp2016 : s.lp2025).mpsas;
  const ranked = sites
    // 하늘이 더 밝은 곳은 1.35배가 될 수 없으므로 별을 세기 전에 거른다
    .filter((s) => s.rank != null && s.rank <= ALT_RANK_LIMIT && s.slug !== current.slug && mpsasOf(s) > current.mpsas)
    .sort((a, b) => a.rank! - b.rank!);
  for (const site of ranked) {
    const stars = skyFor(site, date, year).visibleStarsAllSky;
    if (stars >= current.stars * ALT_MIN_RATIO) return { site, stars, ratio: stars / Math.max(1, current.stars) };
  }
  return null;
}
