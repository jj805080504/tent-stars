import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getAppData, type EnrichedCampsite } from "@/lib/data";
import { SITE_NAME, stars } from "@/lib/format";
import { formatDateKo, isDateStr } from "@/lib/nights";
import { getUpcomingDates, projectSkyWindow } from "@/lib/sky";
import { groundPath, moonPath, projectPoint, starRadius, TENT } from "@/lib/tent-geometry";

export const runtime = "nodejs";
export const maxDuration = 30;

const SIZE = { width: 1200, height: 630 };
const CANVAS = "#D9CDB4";
const PAPER = "#EDE5D4";
const INK = "#23282B";
const BRASS = "#B08A3E";
const RED = "#B5392B";

interface Card {
  kicker: string;
  title: string;
  big: string;
  note: string;
  site: EnrichedCampsite;
  date: string;
}

async function cardFor(q: URLSearchParams): Promise<Card & { week: string }> {
  const { live, today, saturday, campsites, regions, questions, contrast } = await getAppData();
  const week = `GenRank ${live.weekStart} 주간`;
  const slug = q.get("slug");
  const asked = q.get("date");
  const type = q.get("type");

  if (type === "campsite") {
    const site = campsites.find((c) => c.slug === slug);
    if (site) {
      const date = isDateStr(asked) && getUpcomingDates(today, 30).includes(asked) ? asked : saturday;
      return {
        week,
        site,
        date,
        kicker: `${site.regionKo} ${site.areaKo}`,
        title: site.name,
        big: "", // 아래에서 그날 별 개수로 채운다
        note: `${formatDateKo(date)} 밤 22시 · GenRank ${site.genrankRank ? `#${site.genrankRank}` : "80위 밖"}`,
      };
    }
  }
  if (type === "region") {
    const r = regions.find((x) => x.slug === slug);
    if (r) {
      return {
        week,
        site: r.darkest,
        date: saturday,
        kicker: `${r.name} 캠핑장 ${r.campsites.length}곳`,
        title: `가장 어두운 ${r.darkest.shortName}`,
        big: "",
        note: `${formatDateKo(saturday)} 밤 22시 · ${r.darkest.lp2025.mpsas.toFixed(2)} mpsas`,
      };
    }
  }
  if (type === "question") {
    const x = questions.find((y) => y.slug === slug);
    if (x) {
      return {
        week,
        site: contrast.darkSite,
        date: contrast.dark.dateStr,
        kicker: `AI 답변 ${x.responseCount}개를 읽어 보니`,
        title: x.text,
        big: `별 언급 ${x.mentions.star}개`,
        note: `광공해 ${x.mentions.lightPollution}개 · 달 ${x.mentions.moon}개 · 날씨 ${x.mentions.weather}개`,
      };
    }
  }
  return {
    week,
    site: contrast.darkSite,
    date: contrast.dark.dateStr,
    kicker: "캠핑장 32곳의 밤 22시",
    title: SITE_NAME,
    big: "",
    note: `${formatDateKo(contrast.dark.dateStr)} ${contrast.darkSite.shortName} · 달 없는 밤`,
  };
}

/** 단색 하늘 삼각형과 실제 별 위치. 글자가 없으므로 글꼴과 무관하다. */
function tentSvg(site: EnrichedCampsite, dateStr: string) {
  const sky = projectSkyWindow({
    lat: site.lat,
    lon: site.lon,
    dateStr,
    year: 2025,
    mpsas2025: site.lp2025.mpsas,
    mpsas2016: site.lp2016.mpsas,
    maxStars: 8000,
  });
  const { W, H, cx, apexY, baseY } = TENT;
  const tri = `M${cx} ${apexY}L${W - 12} ${baseY}H12Z`;
  const dots = sky.stars
    .filter((s) => s.visibleNow)
    .map((s) => ({ p: projectPoint(s.alt, s.az, 180), r: starRadius(s.mag) }))
    .filter(({ p }) => p.ok && p.x > 0 && p.x < W && p.y > 0 && p.y < H)
    .map(({ p, r }) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(2)}"/>`)
    .join("");
  const { moon } = sky.calc;
  const m = projectPoint(moon.altitudeDeg, moon.azimuthDeg, 180);
  const moonMark =
    moon.isUp && m.ok
      ? `<g transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})"><path d="${moonPath(moon.phaseFraction, 11)}" fill="${RED}"/></g>`
      : "";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><clipPath id="t"><path d="${tri}"/></clipPath></defs>` +
    `<g clip-path="url(#t)"><path d="M0 0H${W}V${H}H0Z" fill="${sky.calc.skyHex}"/><g fill="${PAPER}">${dots}</g>${moonMark}` +
    `<path d="${groundPath(180)}" fill="${INK}"/></g>` +
    `<path d="${tri}" fill="none" stroke="${BRASS}" stroke-width="5" stroke-dasharray="3 2.4"/></svg>`;
  return { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, count: sky.calc.visibleStarsAllSky };
}

/** 카드에 쓰인 글자만 담은 글꼴. 오프라인이거나 늦으면 기본 글꼴로 그린다. */
async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const chars = [...new Set(text)].sort().join("");
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@700&text=${encodeURIComponent(chars)}`,
      { signal: AbortSignal.timeout(2500), cache: "force-cache" },
    ).then((r) => (r.ok ? r.text() : ""));
    const url = css.match(/src: url\((https:[^)]+)\) format\('(?:truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500), cache: "force-cache" });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const card = await cardFor(req.nextUrl.searchParams);
  const tent = tentSvg(card.site, card.date);
  const big = card.big || `별 ${stars(tent.count)}`;
  const caveat = card.big ? "캠핑장 추천 질문, 답변 원문 집계" : "맑은 하늘 · 맨눈 · 직접 조명 없음 가정";
  const font = await loadFont([card.kicker, card.title, big, card.note, caveat, card.week, SITE_NAME].join(""));

  const picture = (
    <div style={{ width: "100%", height: "100%", display: "flex", background: CANVAS, padding: 28, color: INK }}>
      <div style={{ flex: 1, display: "flex", border: `3px dashed ${BRASS}`, padding: "36px 30px 32px 44px" }}>
        <div style={{ width: 560, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 28 }}>{card.kicker}</div>
            <div
              style={{
                display: "flex",
                marginTop: 10,
                fontSize: card.title.length > 16 ? 46 : 56,
                lineHeight: 1.25,
                wordBreak: "keep-all",
              }}
            >
              {card.title}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 76, color: RED }}>{big}</div>
            <div style={{ display: "flex", marginTop: 8, fontSize: 27 }}>{card.note}</div>
            <div style={{ display: "flex", marginTop: 6, fontSize: 22 }}>{caveat}</div>
            <div style={{ display: "flex", marginTop: 22, fontSize: 22 }}>{`${SITE_NAME} · ${card.week}`}</div>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tent.src} width={484} height={500} alt="" />
      </div>
    </div>
  );

  // ImageResponse 는 본문을 흘려보내며 그리므로, 끝까지 그려 본 뒤에 응답한다
  const render = (withFont: boolean) =>
    new ImageResponse(picture, {
      ...SIZE,
      ...(withFont && font ? { fonts: [{ name: "Noto Serif KR", data: font, weight: 700 as const }] } : {}),
    }).arrayBuffer();
  let png: ArrayBuffer;
  try {
    png = await render(true);
    if (!png.byteLength) throw new Error("empty");
  } catch {
    png = await render(false);
  }
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      // 글꼴을 못 받은 그림은 오래 붙잡아 두지 않는다
      "Cache-Control": font ? "public, max-age=900, s-maxage=3600" : "public, max-age=60",
    },
  });
}
