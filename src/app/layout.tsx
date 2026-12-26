import type { Metadata, Viewport } from "next";
import { Noto_Serif_KR } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { SITE_NAME, siteUrl } from "@/lib/format";
import { LP_CREDIT, STAR_CAVEAT } from "@/lib/messages";
import "./globals.css";

const serif = Noto_Serif_KR({ weight: "700", display: "swap", preload: false, variable: "--font-serif-kr" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  applicationName: SITE_NAME,
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#CBBBA0" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={serif.variable}>
      <body>
        <a className="skip" href="#main-content">
          본문으로 건너뛰기
        </a>
        <header className="site-head">
          <Link className="brand" href="/">
            {SITE_NAME}
          </Link>
          <nav aria-label="주요 메뉴">
            <ul>
              <li>
                <Link href="/#ledger">캠핑장</Link>
              </li>
              <li>
                <Link href="/#regions">지역</Link>
              </li>
              <li>
                <Link href="/method">방법</Link>
              </li>
            </ul>
          </nav>
        </header>
        <main id="main-content" className="page" tabIndex={-1}>
          {children}
        </main>
        <footer className="site-foot">
          <p>별 개수는 {STAR_CAVEAT}으로 계산한 어림값입니다.</p>
          <ul>
            <li>
              캠핑장 순위·AI 답변 <a href="https://www.genrank.com">GenRank.com</a>
            </li>
            <li>
              밤하늘 밝기 <a href="https://djlorenz.github.io/astronomy/lp/">{LP_CREDIT}</a>
            </li>
            <li>별 목록 Hipparcos/Yale Bright Star Catalog</li>
            <li>
              구름 예보 <a href="https://open-meteo.com/">Open-Meteo</a> (7일)
            </li>
            <li>
              <Link href="/method">계산식과 한계 전부 보기</Link>
            </li>
          </ul>
        </footer>
      </body>
    </html>
  );
}
