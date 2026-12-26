/** 날짜 고르기: 오늘(KST), 달 없는 토요일, 삭·망에 가까운 밤 */
import { calculateNightSky, getUpcomingDates, type SkyCalculation } from "@/lib/sky";

export interface SkySite {
  lat: number;
  lon: number;
  lp2025: { mpsas: number };
  lp2016: { mpsas: number };
}

export function todayKst(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function isDateStr(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const DOW = ["일", "월", "화", "수", "목", "금", "토"];

export function dowKo(dateStr: string): string {
  return DOW[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];
}

/** 2027-01-08 → "1월 8일(금)" */
export function formatDateKo(dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${m}월 ${d}일(${dowKo(dateStr)})`;
}

export function skyFor(site: SkySite, dateStr: string, year: 2025 | 2016 = 2025): SkyCalculation {
  return calculateNightSky({
    lat: site.lat,
    lon: site.lon,
    dateStr,
    year,
    mpsas2025: site.lp2025.mpsas,
    mpsas2016: site.lp2016.mpsas,
  });
}

/** 삭에서 떨어진 정도 0(삭) ~ 0.5(망) */
const fromNew = (c: SkyCalculation) => Math.min(c.moon.phaseFraction, 1 - c.moon.phaseFraction);

/** 앞으로 30밤 중 22시에 달이 없고 삭에 가장 가까운 밤 */
export function pickDarkest(nights: SkyCalculation[]): SkyCalculation {
  const moonless = nights.filter((c) => !c.moon.isUp);
  return [...(moonless.length ? moonless : nights)].sort((a, b) => fromNew(a) - fromNew(b))[0];
}

/** 앞으로 30밤 중 22시에 달이 떠 있고 망에 가장 가까운 밤 */
export function pickFullMoon(nights: SkyCalculation[]): SkyCalculation {
  const up = nights.filter((c) => c.moon.isUp);
  return [...(up.length ? up : nights)].sort((a, b) => fromNew(b) - fromNew(a))[0];
}

/** 오늘부터 처음 오는, 22시에 달이 없는 토요일 */
export function nextMoonlessSaturday(site: SkySite, from: string): SkyCalculation {
  const saturdays = getUpcomingDates(from, 63).filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 6);
  for (const d of saturdays) {
    const c = skyFor(site, d);
    if (!c.moon.isUp) return c;
  }
  return skyFor(site, saturdays[0]);
}

export function findContrastNights(from: string, fullSite: SkySite, darkSite: SkySite) {
  const dates = getUpcomingDates(from, 30);
  return {
    full: pickFullMoon(dates.map((d) => skyFor(fullSite, d))),
    dark: pickDarkest(dates.map((d) => skyFor(darkSite, d))),
  };
}
