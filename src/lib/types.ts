import type { ReservationInfo } from "@/lib/reservations";

/** 텐트 창(클라이언트)에 넘기는 최소 캠핑장 정보 */
export interface TentSite {
  slug: string;
  name: string;
  shortName: string;
  regionKo: string;
  lat: number;
  lon: number;
  lp2025: { mpsas: number };
  lp2016: { mpsas: number };
  growthPct: number;
  rank: number | null;
  /** GenRank 실시간 추천 점수 */
  score: number | null;
  rankDelta: number | null;
  genrankUrl: string;
  /** 이번 주 GenRank AI 답변 중 이 캠핑장이 나온 답변 수 */
  answerMentions: number;
  reservation: ReservationInfo;
}

export interface CustomPlace {
  lat: number;
  lon: number;
  mpsas2025: number;
  mpsas2016: number;
  inKoreaBounds: boolean;
}

/** 페이지 곳곳의 "텐트에서 열기" 버튼이 텐트 창에 보내는 신호 */
export const TENT_GO = "tent:go";
export interface TentGo {
  site: string;
  date?: string;
}
