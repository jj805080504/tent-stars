/** 텐트 창과 PNG 별표가 함께 쓰는 하늘 그리기. 논리 좌표계(tent-geometry) 기준, 단색만 사용. */
import { groundPath, inAperture, moonPath, projectPoint, starRadius, TENT, type SkyWindow } from "@/lib/tent-geometry";

export const INK = "#23282B";
export const CANVAS = "#D9CDB4";
export const CANVAS_DEEP = "#CBBBA0";
export const PAPER = "#EDE5D4";
export const SEAM = "#A8977A";
export const BRASS = "#B08A3E";
export const ROPE_RED = "#B5392B";
const LANTERN = "#E0A030";

export interface SkyPaintOptions {
  viewAz: number;
  open: number;
  lines: boolean;
  lost: boolean;
  cloudPct: number | null;
  lantern?: boolean;
  fontFamily: string;
}

/** 호출하는 쪽에서 열린 틈으로 clip 한 뒤 부른다 */
export function paintSky(ctx: CanvasRenderingContext2D, sky: SkyWindow, o: SkyPaintOptions) {
  const { W, H } = TENT;
  ctx.fillStyle = sky.calc.skyHex;
  ctx.fillRect(0, 0, W, H);

  if (o.lines) {
    ctx.strokeStyle = "rgba(237,229,212,0.42)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const c of sky.constellationLines) {
      for (const s of c.segments) {
        const a = projectPoint(s.alt1, s.az1, o.viewAz);
        const b = projectPoint(s.alt2, s.az2, o.viewAz);
        if (!a.ok || !b.ok) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();
  }

  if (o.lost) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 0.55;
    ctx.setLineDash([1.15, 0.85]);
    for (const s of sky.stars) {
      if (!s.wasVisible2016Only) continue;
      const p = projectPoint(s.alt, s.az, o.viewAz);
      if (!p.ok) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  ctx.fillStyle = PAPER;
  ctx.beginPath();
  for (const s of sky.stars) {
    if (!s.visibleNow) continue;
    const p = projectPoint(s.alt, s.az, o.viewAz);
    if (!p.ok) continue;
    const r = starRadius(s.mag);
    ctx.moveTo(p.x + r, p.y);
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  }
  ctx.fill();

  const { moon } = sky.calc;
  if (moon.isUp) {
    const p = projectPoint(moon.altitudeDeg, moon.azimuthDeg, o.viewAz);
    if (p.ok) paintMoon(ctx, p.x, p.y, 10, moon.phaseFraction, sky.calc.skyHex);
  }

  if (o.cloudPct != null && o.cloudPct >= 15) {
    // 구름 15% 이상일 때만 트레이싱지 빗금을 얹고, 운량에 비례해 간격·농도를 키운다
    const ratio = (o.cloudPct - 15) / 85;
    const gap = 24 - 18 * ratio;
    const alpha = 0.2 + 0.35 * ratio;
    ctx.strokeStyle = `rgba(237,229,212,${alpha.toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -H; x < W; x += gap) {
      ctx.moveTo(x, H);
      ctx.lineTo(x + H, 0);
    }
    ctx.stroke();
  }

  ctx.fillStyle = INK;
  const ground = new Path2D(groundPath(o.viewAz));
  ctx.fill(ground);
  if (o.lantern) paintLantern(ctx, ground);

  if (o.lines) {
    ctx.font = `600 9.5px ${o.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const placed: [number, number, number][] = [];
    for (const c of sky.constellationLines) {
      const p = projectPoint(c.labelAlt, c.labelAz, o.viewAz);
      const name = c.name_ko.replace(/\s*\(.*\)/, "");
      const w = ctx.measureText(name).width / 2 + 3;
      // 이름이 틈에 온전히 들어오고 다른 이름과 겹치지 않을 때만
      if (!p.ok || !inAperture(p.x - w, p.y - 6, o.open) || !inAperture(p.x + w, p.y - 6, o.open)) continue;
      if (placed.some(([x, y, pw]) => Math.abs(x - p.x) < w + pw && Math.abs(y - p.y) < 13)) continue;
      placed.push([p.x, p.y, w]);
      ctx.strokeStyle = sky.calc.skyHex;
      ctx.lineWidth = 3;
      ctx.strokeText(name, p.x, p.y);
      ctx.fillStyle = PAPER;
      ctx.fillText(name, p.x, p.y);
    }
  }
}

/** 옆 텐트 랜턴: 불빛이 닿은 능선과 등 하나. 번짐 없이 단색으로만 */
function paintLantern(ctx: CanvasRenderingContext2D, ground: Path2D) {
  const x = TENT.cx + 48;
  const y = TENT.baseY - 21;
  ctx.strokeStyle = LANTERN;
  ctx.lineWidth = 2;
  ctx.stroke(ground);
  ctx.fillStyle = LANTERN;
  ctx.fillRect(x - 7, y - 4, 14, 2.5);
  ctx.fillRect(x - 5, y, 10, 12);
  ctx.fillRect(x - 7, y + 13.5, 14, 3);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, y - 4, 5, Math.PI, 0);
  ctx.stroke();
}

export function paintMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, phase: number, dark: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.fillStyle = ROPE_RED;
  ctx.fill(new Path2D(moonPath(phase, r)));
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = r * 0.09;
  ctx.stroke();
  ctx.restore();
}

/** 바느질 땀 */
export function stitch(ctx: CanvasRenderingContext2D, path: Path2D, width = 1, color = SEAM) {
  ctx.save();
  ctx.setLineDash([5, 3.5]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke(path);
  ctx.restore();
}

/** 광목천: 날실·씨실 교차 무늬 */
export function paintFabric(ctx: CanvasRenderingContext2D, w: number, h: number, step = 3) {
  ctx.fillStyle = CANVAS;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(168,151,122,0.2)";
  ctx.lineWidth = step * 0.16;
  ctx.beginPath();
  for (let x = step / 2; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = step / 2; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
}
