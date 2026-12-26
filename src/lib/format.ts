export const SITE_NAME = "텐트 열면, 별 몇 개";

export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^\uFEFF/, "").trim().replace(/^["']|["']$/g, "");
  return (/^https?:\/\//.test(raw) ? raw : "https://tent-stars.vercel.app").replace(/\/+$/, "");
}

export const num = (n: number) => n.toLocaleString("ko-KR");
export const stars = (n: number) => `약 ${num(n)}개`;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0");

/** 받침에 맞는 조사 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.replace(/[^가-힣]+$/g, "").slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  return `${word}${code >= 0 && code % 28 !== 0 ? withFinal : withoutFinal}`;
}

export function rankChange(rank: number | null, delta: number | null): string {
  if (rank == null) return "상위 80위 밖";
  if (delta == null) return "이번 주 새로 진입";
  if (delta === 0) return "지난주와 같음";
  return delta > 0 ? `지난주보다 ${delta}계단 ↑` : `지난주보다 ${-delta}계단 ↓`;
}

const AZ = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
export const azName = (az: number) => AZ[Math.round((((az % 360) + 360) % 360) / 45) % 8];
