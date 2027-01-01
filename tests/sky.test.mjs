/**
 * 실행: npm.cmd test  (node --test)
 * src/lib/*.ts 원본을 그대로 불러온다. 복사본이나 추가 의존성 없이,
 * 이미 설치된 typescript 로 타입만 지우고 "@/..." 경로와 JSON import 를 이어 준다.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const path = specifier.slice(2);
      const url = new URL(/\.\w+$/.test(path) ? path : `${path}.ts`, SRC).href;
      return { url, shortCircuit: true, format: "module" };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith(SRC.href) && url.endsWith(".json")) {
      return { format: "module", shortCircuit: true, source: `export default ${readFileSync(fileURLToPath(url), "utf8")}` };
    }
    if (url.startsWith(SRC.href) && url.endsWith(".ts")) {
      const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      });
      return { format: "module", shortCircuit: true, source: outputText };
    }
    return next(url, context);
  },
});

const sky = await import("@/lib/sky");
const nights = await import("@/lib/nights");
const lp = await import("@/lib/light-pollution");
const { getReservationInfo } = await import("@/lib/reservations");
const { buildCampingIcs, reminderAhead } = await import("@/lib/calendar-ics");
const { findRankedAlternative } = await import("@/lib/alternatives");
const { buildSnapshot, cleanApiKey, latestWeek } = await import("../src/lib/genrank-normalize.mjs");
const { campsites } = JSON.parse(readFileSync(new URL("data/campsites.json", SRC), "utf8"));

const TODAY = "2026-12-27";
const site = (slug) => campsites.find((c) => c.slug === slug);
const night = (slug, dateStr, year = 2025, glarePenaltyMag) => {
  const s = site(slug);
  return sky.calculateNightSky({
    lat: s.lat, lon: s.lon, dateStr, year, glarePenaltyMag,
    mpsas2025: s.lp2025.mpsas, mpsas2016: s.lp2016.mpsas,
  });
};
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

test("달 위상: 2026-12-27 은 보름을 지난 기우는 달", () => {
  const { moon } = night("yeongok-solhyanggi", TODAY);
  assert.ok(moon.phaseFraction > 0.54 && moon.phaseFraction < 0.71, `phase ${moon.phaseFraction}`);
  assert.ok(moon.illuminationPct >= 75 && moon.illuminationPct <= 95, `illum ${moon.illuminationPct}`);
  assert.match(moon.moonriseKst, /^\d\d:\d\d$/);
  assert.match(moon.moonsetKst, /^\d\d:\d\d$/);
  // 보름 사흘 뒤의 달은 초저녁이 지나 뜨고 다음 날 오전에 진다
  assert.ok(minutes(moon.moonriseKst) > 18 * 60 && minutes(moon.moonriseKst) < 22 * 60, moon.moonriseKst);
  assert.ok(minutes(moon.moonsetKst) > 7 * 60 && minutes(moon.moonsetKst) < 12 * 60, moon.moonsetKst);
});

test("삭 2027-01-08 05:24 KST, 망 2027-01-22 21:17 KST 와 일치", () => {
  // 공표된 합삭·망 시각(UTC 2027-01-07 20:24 / 2027-01-22 12:17)에서 황경차 0° / 180°, 오차 2.5° 이내
  const atNew = sky.moonPosition(sky.julianDate(new Date("2027-01-07T20:24:00Z"))).phaseFraction * 360;
  const atFull = sky.moonPosition(sky.julianDate(new Date("2027-01-22T12:17:00Z"))).phaseFraction * 360;
  assert.ok(Math.min(atNew, 360 - atNew) < 2.5, `new ${atNew}`);
  assert.ok(Math.abs(atFull - 180) < 2.5, `full ${atFull}`);

  const newMoon = night("yeongok-solhyanggi", "2027-01-08").moon;
  assert.ok(newMoon.illuminationPct <= 2);
  assert.equal(newMoon.isUp, false);
  const full = night("jirisan-dalgung", "2027-01-22").moon;
  assert.ok(full.illuminationPct >= 99);
  assert.equal(full.isUp, true);
  assert.equal(full.phaseNameKo, "보름달");
  // 보름달은 해 질 무렵 떠서 해 뜰 무렵 진다
  assert.ok(minutes(full.moonriseKst) > 16 * 60 && minutes(full.moonriseKst) < 19 * 60, full.moonriseKst);
  assert.ok(minutes(full.moonsetKst) > 6 * 60 && minutes(full.moonsetKst) < 9 * 60, full.moonsetKst);
});

test("별 위치: 2027-01-08 22시 KST 시리우스·북극성", () => {
  const s = site("yeongok-solhyanggi");
  const lst = sky.localSiderealTimeDeg(sky.julianDate(sky.dateKstToUtcDate("2027-01-08")), s.lon);
  const polaris = sky.eqToHoriz(37.95, 89.26, s.lat, lst);
  assert.ok(Math.abs(polaris.alt - s.lat) < 1, `Polaris ${polaris.alt}`);
  const sirius = sky.eqToHoriz(101.29, -16.72, s.lat, lst);
  assert.ok(sirius.az > 135 && sirius.az < 185 && sirius.alt > 25, `Sirius ${JSON.stringify(sirius)}`);
});

test("핵심 대비: 보름달 지리산 달궁 < 달 없는 연곡해변", (t) => {
  const pair = nights.findContrastNights(TODAY, site("jirisan-dalgung"), site("yeongok-solhyanggi"));
  assert.equal(pair.full.dateStr, "2027-01-22");
  // 삭은 1월 8일 05:24 이므로 22시 기준으로는 7일 밤(7시간 전)이 8일 밤(17시간 뒤)보다 가깝다
  assert.equal(pair.dark.dateStr, "2027-01-07");
  const full = night("jirisan-dalgung", pair.full.dateStr);
  const dark = night("yeongok-solhyanggi", pair.dark.dateStr);
  for (const [name, c] of [["지리산 달궁 · 보름달", full], ["연곡해변 · 달 없는 밤", dark]]) {
    t.diagnostic(
      `${name} ${c.dateStr} 22:00 KST | 달 고도 ${c.moon.altitudeDeg}° 밝기 ${c.moon.illuminationPct}% | ` +
        `기본 ${c.baseMpsas} → 유효 ${c.effectiveMpsas} mpsas | 한계등급 ${c.limitingMag} | 별 ${c.visibleStarsAllSky}개`,
    );
  }
  assert.equal(full.baseMpsas, 21.0);
  assert.equal(dark.baseMpsas, 19.85);
  assert.ok(full.moon.isUp && full.moon.altitudeDeg > 30);
  assert.ok(!dark.moon.isUp && dark.effectiveMpsas === dark.baseMpsas);
  assert.ok(full.effectiveMpsas < dark.effectiveMpsas);
  assert.ok(full.visibleStarsAllSky < dark.visibleStarsAllSky);
  // 같은 달궁도 달이 없으면 연곡보다 많이 보인다 → 뒤집힌 원인은 달이다
  assert.ok(night("jirisan-dalgung", pair.dark.dateStr).visibleStarsAllSky > dark.visibleStarsAllSky);
});

test("2016 → 2025 사라진 별", (t) => {
  for (const slug of ["jaraseom-camping", "gapyeong-sanbaragi"]) {
    const now = night(slug, "2027-01-08", 2025);
    const then = night(slug, "2027-01-08", 2016);
    t.diagnostic(`${site(slug).name}: 2016 ${then.visibleStarsAllSky}개 → 2025 ${now.visibleStarsAllSky}개 (사라진 별 ${now.lostSince2016})`);
    assert.ok(now.lostSince2016 > 0);
    assert.equal(then.lostSince2016, 0);
    assert.equal(now.visibleStarsAllSky + now.lostSince2016, then.visibleStarsAllSky);
  }
});

test("옆 텐트 랜턴: 한계등급이 1.2 낮아지고 별이 절반 아래로 준다", (t) => {
  for (const date of ["2027-01-02", "2027-01-07"]) {
    const dark = night("yeongok-solhyanggi", date);
    const glare = night("yeongok-solhyanggi", date, 2025, 1.2);
    t.diagnostic(`${date} 한계등급 ${dark.limitingMag} → ${glare.limitingMag} | 별 ${dark.visibleStarsAllSky} → ${glare.visibleStarsAllSky}개`);
    assert.ok(Math.abs(dark.limitingMag - glare.limitingMag - 1.2) < 1e-9);
    assert.ok(glare.visibleStarsAllSky > 0 && glare.visibleStarsAllSky < dark.visibleStarsAllSky * 0.5);
    // 랜턴에 씻긴 별을 2016년 이후 사라진 별로 세지 않는다
    assert.ok(glare.lostSince2016 <= dark.lostSince2016);
    assert.deepEqual(night("yeongok-solhyanggi", date, 2025, 0), dark);
  }
  assert.equal(night("noeul-camping", "2027-01-22", 2025, 9).limitingMag, 1.5);
});

test("투영된 별 개수 = 계산된 별 개수", () => {
  const s = site("yeongyang-darksky");
  const p = sky.projectSkyWindow({
    lat: s.lat, lon: s.lon, dateStr: "2027-01-08", year: 2025,
    mpsas2025: s.lp2025.mpsas, mpsas2016: s.lp2016.mpsas, maxStars: 8000,
  });
  assert.equal(p.stars.filter((x) => x.visibleNow).length, p.calc.visibleStarsAllSky);
});

test("위성 광공해 격자: 산간·도심·국외", () => {
  for (const slug of ["yeongyang-darksky", "jirisan-dalgung", "jirisan-somakgol"]) {
    const s = site(slug);
    const v = lp.sampleKoreaLightPollution(s.lat, s.lon, 2025);
    assert.ok(v.mpsas > 20.8, `${slug} ${v.mpsas}`);
    assert.equal(v.inKoreaBounds, true);
  }
  for (const slug of ["nanji-camping", "noeul-camping"]) {
    const s = site(slug);
    assert.ok(lp.sampleKoreaLightPollution(s.lat, s.lon, 2025).mpsas < 18.0);
  }
  assert.equal(lp.sampleKoreaLightPollution(35.68, 139.69).inKoreaBounds, false);
  assert.equal(lp.sampleKoreaLightPollution(40.71, -74.0).inKoreaBounds, false);
});

test("캠핑장 표의 광공해 값이 격자와 어긋나지 않는다", () => {
  for (const s of campsites) {
    for (const [year, v] of [[2025, s.lp2025], [2016, s.lp2016]]) {
      const g = lp.sampleKoreaLightPollution(s.lat, s.lon, year);
      assert.ok(Math.abs(g.mpsas - v.mpsas) <= 0.35, `${s.slug} ${year}: 표 ${v.mpsas} 격자 ${g.mpsas}`);
    }
  }
});

test("하늘색은 단색 #RRGGBB", () => {
  assert.equal(sky.mpsasToFlatSkyHex(22), "#10161c");
  assert.equal(sky.mpsasToFlatSkyHex(21.5), "#10161c");
  assert.equal(sky.mpsasToFlatSkyHex(17), "#6b6a5e");
  for (let m = 15; m <= 22.5; m += 0.1) assert.match(sky.mpsasToFlatSkyHex(m), /^#[0-9a-f]{6}$/);
});

test("날짜: 이번 주 토요일·30밤", () => {
  assert.equal(sky.getNextSaturdayKst(new Date("2026-12-27T03:00:00Z")), "2027-01-02");
  assert.equal(sky.getNextSaturdayKst(new Date("2027-01-01T15:30:00Z")), "2027-01-02"); // KST 토요일 00:30
  const d = sky.getUpcomingDates(TODAY, 30);
  assert.equal(d.length, 30);
  assert.equal(d[29], "2027-01-25");
});

test("GenRank 집계: 상호 속 '별빛·달빛'은 언급이 아니다", () => {
  const response = (response_text, entities = []) => ({ model_id: "m", response_text, entities });
  const snap = buildSnapshot({
    campsites,
    generatedAt: "t",
    rankings: { week_start: "2026-12-27", previous_week: "2026-12-20", total: 1, rankings: [{ id: "1", slug: "자라섬-캠핑장", name: "자라섬 캠핑장", rank: 3, previous_rank: 4, score: 1 }] },
    results: { results: [{ question: { slug: "q", text: "Q" }, models: [], responses: [
      response("별빛숲캠핑바베큐와 달빛동물원&오토캠핑장이 있어요."),
      response("**자라섬 캠핑장**\n- 가로등이 적어 별을 보기 좋고 조용합니다.", [{ slug: "자라섬-캠핑장", name: "자라섬 캠핑장" }]),
    ] }] },
  });
  assert.equal(snap.totals.star, 1);
  assert.equal(snap.totals.moon, 0);
  assert.equal(snap.totals.lightPollution, 1);
  assert.equal(snap.brandOnly.star, 1);
  assert.equal(snap.quotes[0].campsiteSlug, "jaraseom-camping");
  assert.equal(snap.sites["jaraseom-camping"].rankDelta, 1);
  assert.equal(cleanApiKey('\uFEFF"Bearer abc"'), "abc");
  assert.equal(latestWeek({ runs: [{ status: "running", week_start: "2027-01-03" }, { status: "completed", week_start: "2026-12-27" }] }), "2026-12-27");
});

test("예약 링크: 캠핑장 32곳 모두 https 주소와 한글 이름표", () => {
  assert.equal(campsites.length, 32);
  for (const c of campsites) {
    const { url, label } = getReservationInfo(c);
    assert.equal(new URL(url).protocol, "https:", c.slug);
    assert.match(label, /[가-힣]/, c.slug);
    // 국립공원·서울 시설이 일반 검색으로 새지 않는다
    const expected = c.coordSource.includes("국립공원") ? "reservation.knps.or.kr"
      : c.regionSlug === "seoul" ? "yeyak.seoul.go.kr" : "www.gocamping.or.kr";
    assert.equal(new URL(url).host, expected, c.slug);
  }
  const search = new URL(getReservationInfo(site("yeongyang-darksky")).url).searchParams.get("searchKrwd");
  assert.equal(search, "영양 수비 별빛캠핑장");
});

test("캘린더 .ics: 22:00~23:30 KST, 3일 전 알림, 되돌아오는 링크", () => {
  const ics = buildCampingIcs(
    { slug: "byeonsan-gosapo", siteName: "변산반도 고사포 야영장", date: "2027-01-02", stars: 1986, moonPhase: "그믐달, 밝기 30%", rank: 2, weekStart: TODAY },
    new Date("2026-12-29T00:00:00Z"),
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  const lines = ics.replace(/\r\n /g, "").split("\r\n");
  assert.ok(lines.includes("DTSTART:20270102T130000Z"));
  assert.ok(lines.includes("DTEND:20270102T143000Z"));
  assert.ok(lines.indexOf("BEGIN:VALARM") < lines.indexOf("TRIGGER:-P3D"));
  assert.ok(lines.indexOf("TRIGGER:-P3D") < lines.indexOf("END:VALARM"));
  assert.ok(lines.includes("SUMMARY:[별 보기] 변산반도 고사포 야영장 (약 1\\,986개)"));
  const description = lines.find((l) => l.startsWith("DESCRIPTION:"));
  assert.ok(description.includes("https://tent-stars.vercel.app/?site=byeonsan-gosapo&date=2027-01-02"));
  assert.ok(description.includes("GenRank 캠핑장 순위 #2"));
  assert.equal(reminderAhead("2027-01-02", new Date("2026-12-29T00:00:00Z")), true);
  assert.equal(reminderAhead("2027-01-02", new Date("2026-12-31T00:00:00Z")), false);
});

test("GenRank 교차 추천: 순위가 바뀌면 대안도 바뀐다", () => {
  const date = "2027-01-02";
  const pool = ["yeongok-solhyanggi", "byeonsan-gosapo", "jirisan-dalgung"].map((slug, i) => ({ ...site(slug), rank: i + 1 }));
  const current = {
    slug: "yeongok-solhyanggi",
    mpsas: site("yeongok-solhyanggi").lp2025.mpsas,
    stars: night("yeongok-solhyanggi", date).visibleStarsAllSky,
  };
  const pick = (sites) => findRankedAlternative(sites, current, date, 2025);
  assert.equal(pick(pool).site.slug, "byeonsan-gosapo");
  assert.ok(pick(pool).ratio >= 1.35);
  const swapped = pool.map((s) => ({ ...s, rank: { 1: 1, 2: 3, 3: 2 }[s.rank] }));
  assert.equal(pick(swapped).site.slug, "jirisan-dalgung");
  assert.equal(pick(pool.map((s) => ({ ...s, rank: s.rank + 30 }))), null);
});
