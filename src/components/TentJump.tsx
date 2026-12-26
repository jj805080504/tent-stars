"use client";

import type { ReactNode } from "react";
import { TENT_GO, type TentGo } from "@/lib/types";

/** 같은 페이지에 텐트 창이 있으면 그 자리에서 바꾸고, 없으면(또는 JS 전이면) 링크로 이동 */
export default function TentJump({
  site,
  date,
  className,
  children,
}: TentGo & { className?: string; children: ReactNode }) {
  const q = new URLSearchParams({ site, ...(date ? { date } : {}) });
  return (
    <a
      className={className}
      href={`/?${q}#tent`}
      onClick={(e) => {
        const tent = document.getElementById("tent");
        if (!tent || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        window.dispatchEvent(new CustomEvent<TentGo>(TENT_GO, { detail: { site, date } }));
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        tent.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
        document.getElementById("zipper-range")?.focus({ preventScroll: true });
      }}
    >
      {children}
    </a>
  );
}
