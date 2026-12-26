import type { MetadataRoute } from "next";
import { RAW_CAMPSITES, REGIONS } from "@/lib/data";
import { siteUrl } from "@/lib/format";
import { committedSnapshot } from "@/lib/genrank";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/method",
    ...RAW_CAMPSITES.map((c) => `/campsites/${c.slug}`),
    ...REGIONS.map((r) => `/regions/${r.slug}`),
    ...committedSnapshot.questions.map((q) => `/questions/${q.slug}`),
  ].map((path) => ({ url: `${siteUrl()}${path}`, lastModified: committedSnapshot.weekStart }));
}
