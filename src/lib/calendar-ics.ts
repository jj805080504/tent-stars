/** 고른 밤(22:00~23:30 KST)을 RFC 5545 캘린더 파일로 만든다 */
const HOST = "tent-stars.vercel.app";

export interface CampingIcsInput {
  /** null 이면 직접 입력한 좌표 */
  slug: string | null;
  coords?: { lat: number; lon: number };
  siteName: string;
  /** YYYY-MM-DD (KST) */
  date: string;
  stars: number;
  moonPhase: string;
  rank: number | null;
  weekStart: string;
}

const ALARM_TEXT = "출발 3일 전 — 텐트 열면, 별 몇 개에서 최신 구름 예보와 이번 주 GenRank 순위를 다시 확인하세요";

const escapeText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** 한 줄은 UTF-8 75바이트까지. 글자 중간을 자르지 않고 접는다 */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "";
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    if (bytes + size > 75) {
      out += "\r\n ";
      bytes = 1;
    }
    out += ch;
    bytes += size;
  }
  return out;
}

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const startOf = (date: string) => new Date(`${date}T22:00:00+09:00`);

/** 3일 전 알림 시각이 아직 지나지 않았는지 */
export const reminderAhead = (date: string, now = new Date()) =>
  startOf(date).getTime() - 3 * 86_400_000 > now.getTime();

export function buildCampingIcs(input: CampingIcsInput, now = new Date()): string {
  const { slug, coords, siteName, date, stars, moonPhase, rank, weekStart } = input;
  const start = startOf(date);
  const end = new Date(start.getTime() + 90 * 60_000);
  const count = stars.toLocaleString("ko-KR");
  const lat = (coords?.lat ?? 0).toFixed(4);
  const lon = (coords?.lon ?? 0).toFixed(4);
  const where = slug ? `site=${encodeURIComponent(slug)}` : `lat=${lat}&lon=${lon}`;
  const url = `https://${HOST}/?${where}&date=${date}`;
  const description = [
    `${date} 밤 22시 · ${siteName}`,
    `맨눈으로 보일 별 약 ${count}개 (맑은 하늘 기준)`,
    `달: ${moonPhase}`,
    ...(slug ? [`GenRank 캠핑장 순위 ${rank == null ? "상위 80위 밖" : `#${rank}`} (${weekStart} 주간)`] : []),
    `다시 확인하기: ${url}`,
  ].join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//tent-stars//Camping Night//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${slug ?? `${lat}_${lon}`}-${date}@${HOST}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${escapeText(`[별 보기] ${siteName} (약 ${count}개)`)}`,
    `LOCATION:${escapeText(siteName)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-P3D",
    `DESCRIPTION:${escapeText(ALARM_TEXT)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function downloadCampingIcs(input: CampingIcsInput): void {
  const href = URL.createObjectURL(new Blob([buildCampingIcs(input)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = href;
  a.download = `별보기-${input.slug ?? "내좌표"}-${input.date}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
