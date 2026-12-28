import { GenRankLink, weekLabel } from "@/components/ui";
import type { LiveGenRank } from "@/lib/genrank";
import { genrankCategoryUrl } from "@/lib/genrank-urls";
import { messages } from "@/lib/messages";

const kst = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

/** 측정 주차와 실시간·스냅샷 여부. preview 는 ?state= 로 문구만 확인할 때 */
export default function Ribbon({ live, preview }: { live: LiveGenRank; preview?: "slow" | "error" }) {
  const state =
    preview ?? (live.fallbackReason === "timeout" ? "slow" : live.fallbackReason === "error" ? "error" : null);
  return (
    <div className="ribbon">
      <p>
        <b>출처: GenRank.com</b> · {weekLabel(live)} · {kst(live.checkedAt)} 확인 ·{" "}
        <GenRankLink href={genrankCategoryUrl()} about="캠핑장 순위" />
      </p>
      {state && (
        <p className="notice" role="status">
          {preview && <b>문구 미리보기 · </b>}
          {messages[state]}
        </p>
      )}
    </div>
  );
}
