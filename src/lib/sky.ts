/**
 * Pure Astronomical Engine for 《텐트 열면, 별 몇 개》
 * - Jean Meeus low-precision solar/lunar ephemeris (accurate to ~0.3° for Moon Alt/Az & ~1% illumination)
 * - Exact KST Moonrise & Moonset scanner across the evening/night
 * - Krisciunas & Schaefer (1991) simplified moonlight skyglow model (adds lunar scattering only when Moon is above horizon!)
 * - Naked-eye limiting magnitude (NELM) via Crumey / Schaefer conversion from total zenith MPSAS
 * - Real Alt/Az projection of 7,906 Hipparcos/Yale stars (mag <= 6.5) + 32 Korean-named IAU constellations
 */
import starsRaw from "@/data/stars-65.json";
import constRaw from "@/data/constellations.json";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export type RawStar = [number, number, number, number]; // [ra_deg, dec_deg, mag, bv]
export const STAR_CATALOG: RawStar[] = starsRaw.stars as RawStar[];

export interface ConstellationData {
  id: string;
  name_ko: string;
  ra: number;
  dec: number;
  lines: [number, number][][];
}
export const CONSTELLATIONS: ConstellationData[] = constRaw.constellations as ConstellationData[];

export interface MoonInfo {
  phaseFraction: number; // 0 = New Moon, 0.5 = Full Moon, 1 = New Moon
  illuminationPct: number; // 0..100
  ageDays: number; // 0..29.53
  phaseNameKo: string;
  altitudeDeg: number;
  azimuthDeg: number;
  isUp: boolean;
  moonriseKst: string | null; // "HH:MM"
  moonsetKst: string | null; // "HH:MM"
}

export interface SkyCalculation {
  dateStr: string; // YYYY-MM-DD (KST evening date)
  hourKst: number; // default 22
  baseMpsas: number; // VIIRS zenith sky brightness without moon
  effectiveMpsas: number; // combined with moonlight if Moon is up
  limitingMag: number; // naked-eye limiting magnitude (NELM)
  skyHex: string; // single flat sky color derived from effectiveMpsas (#10161C -> #6B6A5E)
  visibleStarsAllSky: number; // count above 10° horizon across whole sky dome
  lostSince2016: number; // additional stars visible under 2016 brightness (0 if year=2016)
  moon: MoonInfo;
  sunAltitudeDeg: number;
  visibleConstellations: { id: string; name_ko: string; alt: number; az: number }[];
}

export interface ProjectedStar {
  az: number; // 0..360 deg (0=N, 90=E, 180=S, 270=W)
  alt: number; // 0..90 deg
  mag: number;
  bv: number;
  visibleNow: boolean;
  wasVisible2016Only: boolean;
}

export function dateKstToUtcDate(dateStr: string, hourKst = 22, minuteKst = 0): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  // KST = UTC+9
  const utcMs = Date.UTC(y, (m || 1) - 1, d || 1, hourKst - 9, minuteKst, 0);
  return new Date(utcMs);
}

export function julianDate(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Local Sidereal Time in degrees (0..360) */
export function localSiderealTimeDeg(jd: number, lonDeg: number): number {
  const d = jd - 2451545.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return (((gmst + lonDeg) % 360) + 360) % 360;
}

/** Convert equatorial (RA deg, Dec deg) to horizontal (Alt deg, Az deg where 0=N, 90=E, 180=S, 270=W) */
export function eqToHoriz(
  raDeg: number,
  decDeg: number,
  latDeg: number,
  lstDeg: number
): { alt: number; az: number } {
  const ha = (lstDeg - raDeg) * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const y = -Math.sin(ha) * Math.cos(dec);
  const x = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha);
  const az = ((Math.atan2(y, x) * RAD2DEG) + 360) % 360;
  return { alt: alt * RAD2DEG, az };
}

/** Low-precision Solar equatorial position (Meeus Ch. 25, ~0.01° accuracy) */
export function sunPosition(jd: number): { ra: number; dec: number; lonEcl: number } {
  const d = jd - 2451545.0;
  const g = ((357.529 + 0.98560028 * d) % 360 + 360) % 360;
  const q = ((280.459 + 0.98564736 * d) % 360 + 360) % 360;
  const L = ((q + 1.915 * Math.sin(g * DEG2RAD) + 0.02 * Math.sin(2 * g * DEG2RAD)) % 360 + 360) % 360;
  const e = 23.439 - 0.00000036 * d;
  const ra = ((Math.atan2(Math.cos(e * DEG2RAD) * Math.sin(L * DEG2RAD), Math.cos(L * DEG2RAD)) * RAD2DEG) + 360) % 360;
  const dec = Math.asin(Math.sin(e * DEG2RAD) * Math.sin(L * DEG2RAD)) * RAD2DEG;
  return { ra, dec, lonEcl: L };
}

/** Low-precision Lunar equatorial position & phase (Meeus Ch. 47 simplified, ~0.3° accuracy) */
export function moonPosition(jd: number): {
  ra: number;
  dec: number;
  phaseFraction: number;
  illuminationPct: number;
  ageDays: number;
} {
  const d = jd - 2451545.0;
  const L = ((218.316 + 13.176396 * d) % 360 + 360) % 360; // mean longitude
  const M = ((134.963 + 13.064993 * d) % 360 + 360) % 360; // mean anomaly
  const F = ((93.272 + 13.22935 * d) % 360 + 360) % 360; // mean distance
  const sun = sunPosition(jd);
  const D = ((L - sun.lonEcl) % 360 + 360) % 360; // mean elongation

  const lonEcl =
    L +
    6.289 * Math.sin(M * DEG2RAD) +
    1.274 * Math.sin((2 * D - M) * DEG2RAD) +
    0.658 * Math.sin(2 * D * DEG2RAD);
  const latEcl = 5.128 * Math.sin(F * DEG2RAD);
  const eps = (23.439 - 0.00000036 * d) * DEG2RAD;

  const lam = lonEcl * DEG2RAD;
  const bet = latEcl * DEG2RAD;
  const sinDec = Math.sin(bet) * Math.cos(eps) + Math.cos(bet) * Math.sin(eps) * Math.sin(lam);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD2DEG;
  const y = Math.sin(lam) * Math.cos(eps) - Math.tan(bet) * Math.sin(eps);
  const x = Math.cos(lam);
  const ra = ((Math.atan2(y, x) * RAD2DEG) + 360) % 360;

  const elongDeg = ((lonEcl - sun.lonEcl) % 360 + 360) % 360;
  const phaseFraction = elongDeg / 360;
  const illuminationPct = Math.round(((1 - Math.cos(elongDeg * DEG2RAD)) / 2) * 100);
  const ageDays = Math.round(phaseFraction * 29.530588 * 10) / 10;

  return { ra, dec, phaseFraction, illuminationPct, ageDays };
}

export function getMoonPhaseNameKo(phaseFraction: number): string {
  if (phaseFraction < 0.04 || phaseFraction > 0.96) return "그믐·삭 (달 없는 밤)";
  if (phaseFraction < 0.21) return "초승달";
  if (phaseFraction < 0.29) return "상현달";
  if (phaseFraction < 0.46) return "차오르는 달";
  if (phaseFraction < 0.54) return "보름달";
  if (phaseFraction < 0.71) return "기우는 달";
  if (phaseFraction < 0.79) return "하현달";
  return "그믐달";
}

/** Find KST moonrise & moonset times for a given camping night (12:00 KST -> next day 12:00 KST) */
export function computeMoonRiseSet(dateStr: string, lat: number, lon: number): {
  moonriseKst: string | null;
  moonsetKst: string | null;
} {
  let moonriseKst: string | null = null;
  let moonsetKst: string | null = null;
  let prevAlt: number | null = null;

  // Scan every 10 minutes from 12:00 KST on dateStr to 12:00 KST next day
  for (let m = 0; m <= 24 * 60; m += 10) {
    const totalMin = 12 * 60 + m;
    const h = Math.floor(totalMin / 60);
    const min = totalMin % 60;
    const d = dateKstToUtcDate(dateStr, h, min);
    const jd = julianDate(d);
    const lst = localSiderealTimeDeg(jd, lon);
    const mp = moonPosition(jd);
    const { alt } = eqToHoriz(mp.ra, mp.dec, lat, lst);
    if (prevAlt !== null) {
      const displayH = h % 24;
      const label = `${String(displayH).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      if (prevAlt <= 0 && alt > 0 && !moonriseKst) {
        moonriseKst = label;
      }
      if (prevAlt >= 0 && alt < 0 && !moonsetKst) {
        moonsetKst = label;
      }
    }
    prevAlt = alt;
  }
  return { moonriseKst, moonsetKst };
}

/**
 * Combine base VIIRS zenith sky brightness (mag/arcsec^2) with Krisciunas & Schaefer (1991)
 * lunar skyglow model when the Moon is above the horizon.
 */
export function combineMpsasWithMoon(baseMpsas: number, moonAltDeg: number, phaseFraction: number): number {
  if (moonAltDeg <= 0) return baseMpsas;
  // Convert base MPSAS to linear nanoLamberts: B_nL = 34.08 * exp(20.7233 - 0.92104 * mpsas)
  const bBase = 34.08 * Math.exp(20.7233 - 0.92104 * baseMpsas);

  // Lunar phase angle alpha in degrees (0 = full moon, 180 = new moon)
  const alphaDeg = Math.abs(phaseFraction - 0.5) * 360;
  // Krisciunas & Schaefer (1991) lunar illuminance I* (foot-candles proxy)
  const iStar = Math.pow(10, -0.4 * (3.84 + 0.026 * alphaDeg + 4e-9 * Math.pow(alphaDeg, 4)));
  const zMoonRad = (90 - Math.max(1, moonAltDeg)) * DEG2RAD;
  const xMoon = 1 / Math.sqrt(1 - 0.96 * Math.pow(Math.sin(zMoonRad), 2));
  const kExt = 0.22; // typical Korean sea-level / inland atmospheric extinction
  // Typical zenith scattering angle ~45-60 deg -> f(rho) ~ 10^5.36 * 1.15
  const fRho = 100000 * 2.2;
  const bMoon = Math.max(0, fRho * iStar * Math.pow(10, -0.4 * kExt * xMoon) * (1 - Math.pow(10, -0.4 * kExt)));

  const bTotal = bBase + bMoon;
  const mTotal = (20.7233 - Math.log(bTotal / 34.08)) / 0.92104;
  return Math.round(Math.min(baseMpsas, Math.max(15.5, mTotal)) * 100) / 100;
}

/**
 * Standard naked-eye limiting magnitude (NELM) from zenith sky brightness (MPSAS).
 * Calibration: 22.0 -> 6.6, 21.0 -> 6.0, 20.0 -> 5.3, 19.0 -> 4.6, 17.6 -> 3.6.
 */
export function mpsasToLimitingMag(mpsas: number): number {
  const clamped = Math.max(15.5, Math.min(22.0, mpsas));
  // Smooth empirical formula matching Schaefer/Crumey Bortle benchmarks
  const nelm = 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - clamped / 5) + 1);
  return Math.round(Math.max(1.5, Math.min(6.6, nelm)) * 100) / 100;
}

/** Single flat printed sky colour interpolated purely from effectiveMpsas (#10161C dark -> #6B6A5E urban) */
export function mpsasToFlatSkyHex(mpsas: number): string {
  // t = 0 at dark 21.5+, t = 1 at bright 17.4
  const t = Math.max(0, Math.min(1, (21.5 - mpsas) / (21.5 - 17.4)));
  const r = Math.round(0x10 + (0x6b - 0x10) * t);
  const g = Math.round(0x16 + (0x6a - 0x16) * t);
  const b = Math.round(0x1c + (0x5e - 0x1c) * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

/** 가까운 불빛에 암순응이 깨진 눈: 한계등급을 penalty 만큼 낮춘다 (최저 1.5등성) */
const withGlare = (limitingMag: number, penalty = 0) =>
  penalty > 0 ? Math.round(Math.max(1.5, limitingMag - penalty) * 100) / 100 : limitingMag;

export function calculateNightSky(params: {
  lat: number;
  lon: number;
  dateStr: string;
  hourKst?: number;
  mpsas2025: number;
  mpsas2016: number;
  year?: 2025 | 2016;
  glarePenaltyMag?: number;
}): SkyCalculation {
  const hourKst = params.hourKst ?? 22;
  const year = params.year ?? 2025;
  const baseMpsas = year === 2025 ? params.mpsas2025 : params.mpsas2016;
  const utc = dateKstToUtcDate(params.dateStr, hourKst, 0);
  const jd = julianDate(utc);
  const lst = localSiderealTimeDeg(jd, params.lon);

  const sp = sunPosition(jd);
  const sunH = eqToHoriz(sp.ra, sp.dec, params.lat, lst);

  const mp = moonPosition(jd);
  const moonH = eqToHoriz(mp.ra, mp.dec, params.lat, lst);
  const { moonriseKst, moonsetKst } = computeMoonRiseSet(params.dateStr, params.lat, params.lon);

  const effectiveMpsas = combineMpsasWithMoon(baseMpsas, moonH.alt, mp.phaseFraction);
  const limitingMag = withGlare(mpsasToLimitingMag(effectiveMpsas), params.glarePenaltyMag);

  // Also compute 2016 comparison under same lunar conditions so 2016->2025 star loss is fair!
  const effective2016 = combineMpsasWithMoon(params.mpsas2016, moonH.alt, mp.phaseFraction);
  const nelm2016 = withGlare(mpsasToLimitingMag(effective2016), params.glarePenaltyMag);

  let visibleNow = 0;
  let visible2016Only = 0;

  // Count real Hipparcos/Yale stars above 10° horizon (trees/mountains block lower 10°)
  for (let i = 0; i < STAR_CATALOG.length; i++) {
    const [ra, dec, mag] = STAR_CATALOG[i];
    if (mag > Math.max(limitingMag, nelm2016)) break; // catalog is sorted brightest first!
    const { alt } = eqToHoriz(ra, dec, params.lat, lst);
    if (alt < 10) continue;
    // Slight atmospheric extinction near horizon (~0.25 mag at 15°)
    const horizonPenalty = alt < 30 ? ((30 - alt) / 20) * 0.35 : 0;
    const effMag = mag + horizonPenalty;
    if (effMag <= limitingMag) {
      visibleNow += 1;
    } else if (year === 2025 && effMag <= nelm2016) {
      visible2016Only += 1;
    }
  }

  const visibleConstellations = CONSTELLATIONS.map((c) => {
    const h = eqToHoriz(c.ra, c.dec, params.lat, lst);
    return { id: c.id, name_ko: c.name_ko, alt: Math.round(h.alt), az: Math.round(h.az) };
  })
    .filter((c) => c.alt >= 20)
    .sort((a, b) => b.alt - a.alt);

  return {
    dateStr: params.dateStr,
    hourKst,
    baseMpsas,
    effectiveMpsas,
    limitingMag,
    skyHex: mpsasToFlatSkyHex(effectiveMpsas),
    visibleStarsAllSky: visibleNow,
    lostSince2016: visible2016Only,
    moon: {
      phaseFraction: mp.phaseFraction,
      illuminationPct: mp.illuminationPct,
      ageDays: mp.ageDays,
      phaseNameKo: getMoonPhaseNameKo(mp.phaseFraction),
      altitudeDeg: Math.round(moonH.alt * 10) / 10,
      azimuthDeg: Math.round(moonH.az),
      isUp: moonH.alt > 0,
      moonriseKst,
      moonsetKst,
    },
    sunAltitudeDeg: Math.round(sunH.alt * 10) / 10,
    visibleConstellations,
  };
}

/** Project stars & constellations for rendering inside the interactive tent window */
export function projectSkyWindow(params: {
  lat: number;
  lon: number;
  dateStr: string;
  hourKst?: number;
  mpsas2025: number;
  mpsas2016: number;
  year: 2025 | 2016;
  maxStars?: number;
  glarePenaltyMag?: number;
}): {
  stars: ProjectedStar[];
  constellationLines: { id: string; name_ko: string; segments: { az1: number; alt1: number; az2: number; alt2: number }[]; labelAz: number; labelAlt: number }[];
  calc: SkyCalculation;
} {
  const calc = calculateNightSky(params);
  const utc = dateKstToUtcDate(params.dateStr, params.hourKst ?? 22, 0);
  const jd = julianDate(utc);
  const lst = localSiderealTimeDeg(jd, params.lon);
  const effective2016 = combineMpsasWithMoon(params.mpsas2016, calc.moon.altitudeDeg, calc.moon.phaseFraction);
  const nelm2016 = withGlare(mpsasToLimitingMag(effective2016), params.glarePenaltyMag);
  const maxMag = Math.max(calc.limitingMag, params.year === 2025 ? nelm2016 : calc.limitingMag);
  const cap = params.maxStars ?? 1200;

  const stars: ProjectedStar[] = [];
  for (let i = 0; i < STAR_CATALOG.length && stars.length < cap; i++) {
    const [ra, dec, mag, bv] = STAR_CATALOG[i];
    if (mag > maxMag) break;
    const { alt, az } = eqToHoriz(ra, dec, params.lat, lst);
    if (alt < 10) continue;
    const horizonPenalty = alt < 30 ? ((30 - alt) / 20) * 0.35 : 0;
    const effMag = mag + horizonPenalty;
    const visibleNow = effMag <= calc.limitingMag;
    const wasVisible2016Only = !visibleNow && params.year === 2025 && effMag <= nelm2016;
    if (!visibleNow && !wasVisible2016Only) continue;
    stars.push({ az, alt, mag, bv, visibleNow, wasVisible2016Only });
  }

  const constellationLines = CONSTELLATIONS.map((c) => {
    const center = eqToHoriz(c.ra, c.dec, params.lat, lst);
    const segments: { az1: number; alt1: number; az2: number; alt2: number }[] = [];
    for (const seg of c.lines) {
      for (let i = 0; i < seg.length - 1; i++) {
        const p1 = eqToHoriz(seg[i][0], seg[i][1], params.lat, lst);
        const p2 = eqToHoriz(seg[i + 1][0], seg[i + 1][1], params.lat, lst);
        if (p1.alt >= 12 && p2.alt >= 12) {
          segments.push({ az1: p1.az, alt1: p1.alt, az2: p2.az, alt2: p2.alt });
        }
      }
    }
    return {
      id: c.id,
      name_ko: c.name_ko,
      segments,
      labelAz: center.az,
      labelAlt: center.alt,
    };
  }).filter((c) => c.segments.length > 0 && c.labelAlt >= 15);

  return { stars, constellationLines, calc };
}

/** Generate upcoming 30 nights starting from today KST (default 2026-12-27 if server/build) */
export function getUpcomingDates(startDateStr: string, count = 30): string[] {
  const [y, m, d] = startDateStr.split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}

export function getNextSaturdayKst(baseDate = new Date()): string {
  // Convert to KST YYYY-MM-DD
  const kst = new Date(baseDate.getTime() + 9 * 3600 * 1000);
  const dow = kst.getUTCDay(); // 0=Sun..6=Sat
  const daysToSat = dow === 6 ? 0 : (6 - dow + 7) % 7;
  const sat = new Date(kst.getTime() + daysToSat * 86400000);
  return sat.toISOString().slice(0, 10);
}
