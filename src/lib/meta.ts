import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/format";

/** 모든 쪽이 같은 규칙으로 제목·설명·canonical·공유 그림을 갖게 한다 */
export function pageMeta(p: {
  title: string;
  description: string;
  path: string;
  og: Record<string, string>;
}): Metadata {
  const image = {
    url: `/api/og?${new URLSearchParams(p.og)}`,
    width: 1200,
    height: 630,
    alt: `${p.title} 별자리표 카드`,
  };
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: p.path },
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: SITE_NAME,
      title: p.title,
      description: p.description,
      url: p.path,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images: [image] },
  };
}
