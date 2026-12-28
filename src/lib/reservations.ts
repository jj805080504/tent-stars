/** 캠핑장별 공식 예약처. 운영 기관은 campsites.json 의 coordSource 로 가린다. */
export interface ReservationInfo {
  url: string;
  label: string;
}

export const GOCAMPING_HOME = "https://www.gocamping.or.kr/";

export function getReservationInfo(campsite: {
  slug: string;
  name: string;
  areaKo: string;
  coordSource?: string;
}): ReservationInfo {
  const operator = campsite.coordSource ?? "";
  if (operator.includes("국립공원공단")) {
    return { url: "https://reservation.knps.or.kr/", label: "국립공원 예약 ↗" };
  }
  if (operator.startsWith("서울특별시")) {
    return { url: "https://yeyak.seoul.go.kr/", label: "서울 공공예약 ↗" };
  }
  // "(국제밤하늘공원 인근)" 같은 덧붙임은 검색어에서 뺀다. 넣으면 상호가 일치하지 않는다
  const keyword = campsite.name.replace(/\s*\(.*?\)/g, "").trim();
  return {
    url: `${GOCAMPING_HOME}bsite/camp/info/list.do?searchKrwd=${encodeURIComponent(keyword)}`,
    label: "고캠핑 예약·정보 ↗",
  };
}
