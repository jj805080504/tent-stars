import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "없는 주소",
  description: "요청한 주소의 캠핑장, 지역 또는 질문을 찾지 못했습니다.",
};

export default function NotFound() {
  return (
    <div className="title">
      <h1>이 주소에는 텐트가 없습니다</h1>
      <p>주소가 바뀌었거나 잘못 입력되었습니다. 캠핑장 32곳은 첫 화면의 표에서 찾을 수 있습니다.</p>
      <p>
        <Link className="btn strong" href="/#ledger">
          캠핑장 표 보기
        </Link>
      </p>
    </div>
  );
}
