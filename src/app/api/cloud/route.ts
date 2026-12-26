import { NextResponse, type NextRequest } from "next/server";
import { messages } from "@/lib/messages";
import { fetchNightClouds, type CloudForecast } from "@/lib/weather";

export async function GET(req: NextRequest) {
  const rawLat = req.nextUrl.searchParams.get("lat");
  const rawLon = req.nextUrl.searchParams.get("lon");
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  // 이 서비스의 격자 범위 밖 요청은 외부 API 로 넘기지 않는다
  if (!rawLat || !rawLon || !(lat >= 33 && lat <= 38.8) || !(lon >= 124.5 && lon <= 129.95)) {
    return NextResponse.json<CloudForecast>(
      { available: false, days: {}, message: messages.outOfKorea },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const days = await fetchNightClouds(lat, lon);
  if (!days) {
    return NextResponse.json<CloudForecast>(
      { available: false, days: {}, message: messages.cloudUnavailable },
      { headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  }
  return NextResponse.json<CloudForecast>(
    { available: true, days },
    { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } },
  );
}
