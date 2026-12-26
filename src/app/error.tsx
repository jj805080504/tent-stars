"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="title" role="alert">
      <h1>이 화면을 열지 못했습니다</h1>
      <p>잠시 뒤 다시 열어 보세요. 계속 열리지 않으면 첫 화면에서 캠핑장을 다시 골라 주세요.</p>
      <div className="chips">
        <button type="button" className="btn strong" onClick={reset}>
          다시 열기
        </button>
        <Link className="btn" href="/">
          첫 화면으로
        </Link>
      </div>
    </div>
  );
}
