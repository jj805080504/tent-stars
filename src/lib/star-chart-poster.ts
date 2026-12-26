"use client";

import { num, rankChange } from "@/lib/format";
import { formatDateKo } from "@/lib/nights";
import { CANVAS_DEEP, INK, PAPER, ROPE_RED, SEAM, paintFabric, paintMoon, paintSky, stitch } from "@/lib/sky-paint";
import { aperturePath, countInAperture, TENT, type SkyWindow } from "@/lib/tent-geometry";

export interface PosterInput {
  sky: SkyWindow;
  placeName: string;
  year: 2025 | 2016;
  viewAz: number;
  viewName: string;
  lines: boolean;
  lost: boolean;
  cloudPct: number | null;
  rank: number | null;
  rankDelta: number | null;
  isCampsite: boolean;
  weekStart: string;
  siteHost: string;
}

const MUTED = "#4C5254";

/** 「그날 밤 별표」 1080×1350 */
export function drawPoster(canvas: HTMLCanvasElement, p: PosterInput) {
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const css = getComputedStyle(document.documentElement);
  const serif = `${css.getPropertyValue("--font-serif-kr").trim() || "serif"}, serif`;
  const sans = getComputedStyle(document.body).fontFamily;
  const { calc } = p.sky;

  paintFabric(ctx, 1080, 1350, 6);
  const hem = new Path2D();
  hem.rect(24, 24, 1032, 1302);
  stitch(ctx, hem, 2.5);
  ctx.fillStyle = PAPER;
  ctx.fillRect(48, 48, 984, 1254);
  ctx.strokeStyle = SEAM;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, 984, 1254);

  const text = (s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = "left", max?: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(s, x, y, max);
  };

  text(p.placeName, 88, 122, `700 46px ${serif}`, INK, "left", 904);
  text(
    `${calc.dateStr.slice(0, 4)}년 ${formatDateKo(calc.dateStr)} 밤 22시 · ${p.viewName}쪽 하늘${p.year === 2016 ? " · 2016년 밝기 기준" : ""}`,
    88, 168, `500 27px ${sans}`, MUTED,
  );

  // 하늘
  const k = 2.62;
  ctx.save();
  ctx.translate(540 - TENT.cx * k, 196 - TENT.apexY * k + 4);
  ctx.scale(k, k);
  const door = new Path2D(aperturePath(1));
  ctx.save();
  ctx.clip(door);
  paintSky(ctx, p.sky, { viewAz: p.viewAz, open: 1, lines: p.lines, lost: p.lost, cloudPct: p.cloudPct, fontFamily: sans });
  ctx.restore();
  ctx.strokeStyle = CANVAS_DEEP;
  ctx.lineWidth = 5;
  ctx.stroke(door);
  stitch(ctx, door, 0.9, INK);
  ctx.restore();

  // 수치
  const y0 = 1090;
  const inWindow = countInAperture(p.sky, p.viewAz, 1);
  text(`온 하늘 약 ${num(calc.visibleStarsAllSky)}개`, 88, y0, `700 54px ${serif}`);
  const lost = p.lost && calc.lostSince2016 > 0;
  text(
    `이 창 안 약 ${num(inWindow.visible)}개 · 한계등급 ${calc.limitingMag.toFixed(1)}등성`,
    88, y0 + 44, `500 26px ${sans}`, MUTED, "left", 560,
  );
  if (lost) {
    ctx.save();
    ctx.strokeStyle = ROPE_RED;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(98, y0 + 73, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text(`2016년 이후 사라진 별 약 ${num(calc.lostSince2016)}개`, 116, y0 + 82, `600 26px ${sans}`, ROPE_RED);
  }

  paintMoon(ctx, 720, y0 - 6, 34, calc.moon.phaseFraction, INK);
  text(calc.moon.phaseNameKo, 772, y0 - 14, `600 25px ${serif}`, INK, "left", 220);
  text(
    `월령 ${calc.moon.ageDays.toFixed(1)} · 밝기 ${calc.moon.illuminationPct}%`,
    772, y0 + 18, `500 22px ${sans}`, MUTED, "left", 220,
  );
  text(
    `월출 ${calc.moon.moonriseKst ?? "없음"} · 월몰 ${calc.moon.moonsetKst ?? "없음"}`,
    686, y0 + 62, `500 23px ${sans}`, MUTED, "left", 306,
  );
  if (p.cloudPct != null) text(`22시 구름 예보 ${p.cloudPct}%`, 686, y0 + 94, `500 23px ${sans}`, MUTED);

  const rule = new Path2D("M88 1196H992");
  stitch(ctx, rule, 1.6);
  if (p.isCampsite) {
    text(
      `GenRank.com 캠핑장 순위 ${p.rank == null ? "상위 80위 밖" : `#${p.rank} (${rankChange(p.rank, p.rankDelta)})`} · ${p.weekStart} 주간`,
      88, 1230, `600 22px ${sans}`, INK, "left", 904,
    );
  } else {
    text("직접 입력한 좌표 · GenRank 순위 대상 아님", 88, 1230, `600 22px ${sans}`);
  }
  text(
    "밤하늘 밝기 모델 David Lorenz 2025 (NASA/NOAA VIIRS) · 별 Hipparcos/Yale · 순위 GenRank.com",
    88, 1260, `500 19px ${sans}`, MUTED, "left", 904,
  );
  const displayHost = /localhost|127\.0\.0\.1/.test(p.siteHost) ? "tent-stars.vercel.app" : p.siteHost;
  text(`맑은 하늘·고도 10° 이상·암순응 맨눈·직접 조명 없음 가정 · ${displayHost}`, 88, 1286, `500 19px ${sans}`, MUTED, "left", 904);
}

export async function downloadPoster(p: PosterInput, filename: string): Promise<void> {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  drawPoster(canvas, p);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("png");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
