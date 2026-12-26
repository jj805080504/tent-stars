import "server-only";

export interface CloudNight {
  cloudPct: number;
  tempC: number | null;
}

export interface CloudForecast {
  available: boolean;
  days: Record<string, CloudNight>;
  message?: string;
}

/** Open-Meteo 7일 예보에서 매일 22:00 KST 구름량·기온만 뽑는다. 실패하면 null. */
export async function fetchNightClouds(lat: number, lon: number): Promise<Record<string, CloudNight> | null> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
    "&hourly=cloud_cover,temperature_2m&timezone=Asia%2FSeoul&forecast_days=7";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 1800 } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      hourly?: { time?: string[]; cloud_cover?: (number | null)[]; temperature_2m?: (number | null)[] };
    };
    const { time, cloud_cover: cloud, temperature_2m: temp } = data.hourly ?? {};
    if (!time || !cloud) return null;
    const days: Record<string, CloudNight> = {};
    time.forEach((t, i) => {
      const pct = cloud[i];
      if (t.endsWith("T22:00") && typeof pct === "number") {
        days[t.slice(0, 10)] = { cloudPct: Math.round(pct), tempC: temp?.[i] ?? null };
      }
    });
    return Object.keys(days).length ? days : null;
  } catch {
    return null;
  }
}
