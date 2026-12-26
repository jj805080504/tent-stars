/**
 * 텐트 창의 논리 좌표계(360×372). 화면 크기와 무관하므로
 * 서버 첫 렌더와 모든 기기에서 "텐트 창 안 별 개수"가 똑같이 나온다.
 */
import type { projectSkyWindow } from "@/lib/sky";

export type SkyWindow = ReturnType<typeof projectSkyWindow>;

export const TENT = { W: 360, H: 372, cx: 180, apexY: 36, baseY: 352, half: 164 } as const;
const DOOR_H = TENT.baseY - TENT.apexY;
const RAD = Math.PI / 180;

/* 고도 44°를 중심으로 한 평사도법: 별자리 모양이 일그러지지 않는다.
   문 아래 변이 고도 10°, 꼭대기가 약 82°, 좌우 폭이 약 110°. */
const ALT0 = 44 * RAD;
const SCALE = 243;
const CENTER_Y = 204;
export const MIN_ALT = 10;

export function projectPoint(alt: number, az: number, viewAz: number): { x: number; y: number; ok: boolean } {
  const a = alt * RAD;
  const d = (az - viewAz) * RAD;
  const cosC = Math.sin(ALT0) * Math.sin(a) + Math.cos(ALT0) * Math.cos(a) * Math.cos(d);
  if (cosC < -0.4) return { x: 0, y: 0, ok: false };
  const k = (2 / (1 + cosC)) * SCALE;
  return {
    x: TENT.cx + k * Math.cos(a) * Math.sin(d),
    y: CENTER_Y - k * (Math.cos(ALT0) * Math.sin(a) - Math.sin(ALT0) * Math.cos(a) * Math.cos(d)),
    ok: true,
  };
}

/** 지퍼 0~1 → 손잡이 높이 비율. 처음에 조금만 당겨도 하늘이 보이도록 완만하게 */
const pullRatio = (open: number) => Math.pow(open, 0.7);
export const pullY = (open: number) => TENT.baseY - pullRatio(open) * DOOR_H;
export const openFromPullY = (y: number) =>
  Math.pow(Math.max(0, Math.min(1, (TENT.baseY - y) / DOOR_H)), 1 / 0.7);

const spread = (open: number) => TENT.half * Math.pow(Math.sin((open * Math.PI) / 2), 0.6);

/** 높이 y 에서 열린 틈의 반폭. 틈 밖이면 -1 */
export function apertureHalf(y: number, open: number): number {
  if (open <= 0) return -1;
  const v = (TENT.baseY - y) / (pullRatio(open) * DOOR_H);
  if (v < 0 || v > 1) return -1;
  return spread(open) * Math.pow(1 - v, 0.55);
}

export const inAperture = (x: number, y: number, open: number) => Math.abs(x - TENT.cx) <= apertureHalf(y, open);

/** 열린 틈의 오른쪽 가장자리 점들 (아래 → 손잡이) */
export function apertureEdge(open: number, steps = 40): [number, number][] {
  const h = pullRatio(open) * DOOR_H;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const v = 1 - Math.pow(1 - i / steps, 1.8); // 꼭대기 곡선 쪽을 촘촘히
    return [spread(open) * Math.pow(1 - v, 0.55), TENT.baseY - v * h];
  });
}

export function aperturePath(open: number): string {
  if (open <= 0) return "";
  const e = apertureEdge(open);
  const f = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  const right = e.map(([dx, y]) => f(TENT.cx + dx, y));
  const left = [...e].reverse().map(([dx, y]) => f(TENT.cx - dx, y));
  return `M${right.join("L")}L${left.join("L")}Z`;
}

/** 고도 10° 아래(산·나무) */
export function groundPath(viewAz: number): string {
  const pts: string[] = [];
  for (let d = -100; d <= 100; d += 5) {
    const p = projectPoint(MIN_ALT, viewAz + d, viewAz);
    pts.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  return `M-400 900L${pts.join("L")}L760 900Z`;
}

export function countInAperture(sky: SkyWindow, viewAz: number, open: number): { visible: number; lost: number } {
  let visible = 0;
  let lost = 0;
  for (const s of sky.stars) {
    const p = projectPoint(s.alt, s.az, viewAz);
    if (!p.ok || !inAperture(p.x, p.y, open)) continue;
    if (s.visibleNow) visible += 1;
    else if (s.wasVisible2016Only) lost += 1;
  }
  return { visible, lost };
}

export const starRadius = (mag: number) => Math.max(0.5, 2.9 - 0.45 * mag);

/** 원점 기준 달의 밝은 면. 북반구 기준 차오를 때 오른쪽, 기울 때 왼쪽이 밝다. */
export function moonPath(phase: number, r: number): string {
  const waxing = phase < 0.5;
  const k = Math.cos(phase * 2 * Math.PI);
  const crescent = k > 0;
  const rx = Math.max(0.01, r * Math.abs(k));
  const outer = waxing ? 1 : 0;
  const inner = crescent === waxing ? 0 : 1;
  return `M0 ${-r}A${r} ${r} 0 0 ${outer} 0 ${r}A${rx} ${r} 0 0 ${inner} 0 ${-r}Z`;
}
