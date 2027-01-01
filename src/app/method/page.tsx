import type { Metadata } from "next";
import Link from "next/link";
import Ribbon from "@/components/Ribbon";
import { Breadcrumbs, GenRankLink } from "@/components/ui";
import { getAppData } from "@/lib/data";
import { num } from "@/lib/format";
import {
  API_BASE,
  BRAND_PATTERN,
  CATEGORY_KEY,
  MENTION_PATTERNS,
  RANKING_LIMIT,
} from "@/lib/genrank-normalize.mjs";
import { genrankCategoryUrl, genrankQuestionUrl } from "@/lib/genrank-urls";
import { LP_CREDIT, messages, MOMENT, STAR_CAVEAT } from "@/lib/messages";
import { pageMeta } from "@/lib/meta";
import { CONSTELLATIONS, mpsasToLimitingMag, STAR_CATALOG } from "@/lib/sky";

export const revalidate = 900;

export const metadata: Metadata = pageMeta({
  title: "별 개수 계산 방법과 한계",
  description:
    "밤하늘 밝기 모델, 달빛 산란, 맨눈 한계등급, 별 목록, 구름 예보, GenRank API v2 연동까지 별 개수를 계산하는 식과 가정, 오차가 생기는 지점을 모두 공개합니다.",
  path: "/method",
  og: { type: "home" },
});

const MENTION_LABEL = { star: "별", lightPollution: "광공해", moon: "달", weather: "날씨" } as const;

const MESSAGE_LABEL: Record<keyof typeof messages, string> = {
  empty: "조건에 맞는 캠핑장이 없을 때",
  slow: "GenRank 응답이 늦을 때",
  error: "GenRank 응답이 실패했을 때",
  cloudUnavailable: "구름 예보가 없을 때",
  outOfKorea: "국내 격자 밖 좌표일 때",
  locationDenied: "위치를 쓸 수 없을 때",
  compassDenied: "방향 센서를 쓸 수 없을 때",
};

export default async function MethodPage() {
  const { live, questions } = await getAppData();
  const { totals, brandOnly, totalRanked } = live.snapshot;

  return (
    <>
      <Breadcrumbs trail={[{ name: "방법", path: "/method" }]} />
      <div className="title">
        <h1>별 개수를 세는 방법과 한계</h1>
        <p>{MOMENT}</p>
        <Ribbon live={live} />
      </div>

      <section className="prose section" aria-labelledby="assume">
        <h2 id="assume">먼저 알아 둘 가정</h2>
        <p>모든 별 개수는 {STAR_CAVEAT}으로 계산한 어림값이라 ‘약 N개’로 적습니다.</p>
        <ul>
          <li>맑은 하늘: 구름 예보를 켜면 텐트 창에 ‘구름 반영 체감’ 개수를 따로 적습니다.</li>
          <li>지평선: 산과 나무를 감안해 고도 10° 아래의 별은 세지 않습니다. 실제 지형은 반영하지 않습니다.</li>
          <li>눈: 어둠에 20~30분 적응한 맨눈입니다. 휴대전화 화면을 보면 다시 적응해야 합니다.</li>
          <li>
            조명: 기본 개수에는 랜턴, 가로등, 옆 텐트 불빛을 넣지 않았습니다. 텐트 창의 ‘옆 텐트 랜턴’을 켜면 암순응이 깨진 눈으로 보고
            한계등급을 1.2등급 낮춰 다시 셉니다. 1.2는 체험용 가정값이며, 실제로 줄어드는 정도는 불빛의 밝기와 거리에 따라 다릅니다.
            순위·캘린더·공유·PNG에는 반영하지 않습니다.
          </li>
        </ul>
      </section>

      <section className="prose section" aria-labelledby="lp">
        <h2 id="lp">밤하늘 밝기</h2>
        <p>
          {LP_CREDIT}을 씁니다. 하늘에서 직접 잰 값이 아니라, 위성이 본 지상 불빛이 대기에서 퍼지는 정도를 계산한 모델값입니다.{" "}
          <a href="https://djlorenz.github.io/astronomy/lp/">원본 지도</a>
        </p>
        <ul>
          <li>캠핑장 32곳은 좌표별 값을, 직접 입력한 좌표는 약 0.033° 간격으로 줄인 국내 격자에서 가장 가까운 값을 씁니다.</li>
          <li>
            인공 밤빛은 자연 밤하늘 밝기에 대한 인공 불빛의 비율입니다. 밤하늘 전체 밝기는 여기에 자연 밤빛 1을 더한 값입니다.
          </li>
          <li>
            VIIRS DNB 센서는 약 500~900nm 빛을 봅니다. 백색 LED의 푸른 빛은 거의 잡지 못하므로, LED로 바뀐 곳의 밤하늘은 모델보다 더 밝을 수
            있습니다.
          </li>
        </ul>
        <p className="formula">
          <code>mpsas = 22.0 − 2.5 · log10(1 + 인공 밤빛 비율)</code>
        </p>
      </section>

      <section className="prose section" aria-labelledby="moon">
        <h2 id="moon">달과 달빛</h2>
        <p>
          달과 해의 위치는 Jean Meeus의 저정밀 식을 줄여 계산합니다. 달 위치 오차는 약 0.3°이고, 월출·월몰은 낮 12시부터 다음 날 낮 12시까지
          10분 간격으로 찾습니다.
        </p>
        <p>
          달이 떠 있으면 Krisciunas &amp; Schaefer(1991)의 달빛 산란 모델을 단순화해 밤하늘 밝기에 더합니다. 달과의 각거리에 따른 차이는 대표값
          하나로 두었고, 대기 소광 계수는 0.22입니다.
        </p>
        <p className="formula">
          <code>I* = 10^(−0.4 · (3.84 + 0.026·α + 4×10⁻⁹·α⁴))</code>
          <br />
          <code>B달 = f · I* · 10^(−0.4·k·X) · (1 − 10^(−0.4·k)), f = 2.2×10⁵, k = 0.22</code>
          <br />
          <code>X = (1 − 0.96·sin²Z)^(−0.5), α 위상각, Z 달의 천정거리</code>
        </p>
      </section>

      <section className="prose section" aria-labelledby="nelm">
        <h2 id="nelm">맨눈 한계등급과 별 세기</h2>
        <p>
          밤하늘 밝기를 Schaefer·Crumey 계열의 근사식으로 맨눈 한계등급(NELM)으로 바꿉니다. 22.0 mpsas는{" "}
          {mpsasToLimitingMag(22).toFixed(1)}등성, 20.0은 {mpsasToLimitingMag(20).toFixed(1)}등성, 18.0은{" "}
          {mpsasToLimitingMag(18).toFixed(1)}등성입니다.
        </p>
        <p className="formula">
          <code>NELM = 7.93 − 5 · log10(10^(4.316 − mpsas/5) + 1)</code>
        </p>
        <p>
          그다음 Hipparcos/Yale 별 목록(d3-celestial <code>stars.8.json</code>)에서 6.5등급보다 밝고 적위 −55° 이북인 별{" "}
          {num(STAR_CATALOG.length)}개의 22시(KST) 고도를 하나씩 구해, 한계등급보다 밝은 별만 셉니다. 고도 10~30°의 별은 대기를 두껍게 지나므로
          최대 0.35등급 어둡게 봅니다. 별자리 선은 {CONSTELLATIONS.length}개를 그립니다.
        </p>
        <p>
          사라진 별은 같은 날 같은 달 아래에서 2016년 밤하늘 밝기라면 보였을 별과의 차이입니다. 시력, 습도, 미세먼지에 따라 실제 개수는 크게
          달라질 수 있습니다.
        </p>
      </section>

      <section className="prose section" aria-labelledby="cloud">
        <h2 id="cloud">구름 예보와 위치</h2>
        <p>
          Open-Meteo의 7일 예보에서 매일 22시 구름양과 기온을 받습니다. 7일 밖의 날짜는 맑은 하늘로 계산합니다. 구름 반영 체감은 구름이 가린
          비율만큼 별을 덜어 낸 단순한 값입니다.
        </p>
        <p className="formula">
          <code>체감 개수 = 온 하늘 개수 × (1 − 구름양)</code>
        </p>
        <p>
          ‘내 위치’의 별 계산은 기기 안에서 합니다. 구름 예보를 받을 때는 좌표를 소수 둘째 자리(약 1km)로 줄여 이 서비스 서버를 거쳐 Open-Meteo에
          보냅니다. 주소창, ‘가족에게 공유’ 링크, 캘린더 파일에는 좌표가 소수 넷째 자리까지 들어가니, 집 위치라면 공유하기 전에 확인하세요.
        </p>
      </section>

      <section className="prose section" aria-labelledby="genrank">
        <h2 id="genrank">GenRank API v2</h2>
        <p>
          서버에서만 <code>{API_BASE}</code>를 부르며, 쓰는 경로는 세 가지입니다.
        </p>
        <ul>
          <li>
            <code>GET /runs?language=ko</code>: 가장 최근에 끝난 측정 주차
          </li>
          <li>
            <code>
              GET /categories/{CATEGORY_KEY}/rankings?language=ko&amp;limit={RANKING_LIMIT}
            </code>
            : 전체 {num(totalRanked)}곳 중 상위 {RANKING_LIMIT}위
          </li>
          <li>
            <code>GET /questions/results?language=ko&amp;slugs=…</code>: 질문 {questions.length}개의 AI 답변 원문
          </li>
        </ul>
        <p>
          측정 주차를 캐시 키로 쓰는 <code>cachedByRun</code> 방식입니다. 15분마다 주차만 확인하고, 새 주차가 끝났을 때만 순위와 답변을 다시
          받습니다. 9초 안에 받지 못하면 저장된 주간 스냅샷으로 화면을 열고 그 사실을 표시합니다. 캠핑장은 이름이 정확히 같은 경우에만
          연결합니다.
        </p>
        <p className="links">
          <GenRankLink href={genrankCategoryUrl()} about="전체">
            캠핑장 순위 GenRank ↗
          </GenRankLink>
          {questions.map((q) => (
            <GenRankLink key={q.slug} href={genrankQuestionUrl(q.slug)} about="질문 원문">
              {q.text} ↗
            </GenRankLink>
          ))}
        </p>
      </section>

      <section className="prose section" id="mentions" aria-labelledby="mentions-h">
        <h2 id="mentions-h">AI 답변에서 언급을 세는 식</h2>
        <p>
          {live.weekStart} 주간 답변 {totals.responses}개를 아래 정규식으로 검사했습니다. 낱말이 있는지만 볼 뿐, 추천의 질을 평가하지 않습니다.
        </p>
        <dl className="defs">
          {(Object.keys(MENTION_LABEL) as (keyof typeof MENTION_LABEL)[]).map((k) => (
            <div key={k}>
              <dt>
                {MENTION_LABEL[k]}: {totals[k]}개 (상호라서 뺀 답변 {brandOnly[k]}개)
              </dt>
              <dd>
                <code>{MENTION_PATTERNS[k].source}</code>
              </dd>
            </div>
          ))}
          <div>
            <dt>상호로 보고 빼는 식</dt>
            <dd>
              <code>{BRAND_PATTERN.source}</code>
            </dd>
          </div>
        </dl>
      </section>

      <section className="prose section" aria-labelledby="copy">
        <h2 id="copy">상태별 안내 문구</h2>
        <p className="links">
          <Link href="/?state=empty#ledger">빈 결과 화면 확인</Link>
          <Link href="/?state=slow">느린 응답 화면 확인</Link>
          <Link href="/?state=error">API 오류 화면 확인</Link>
        </p>
        <dl className="defs">
          {(Object.keys(messages) as (keyof typeof messages)[]).map((k) => (
            <div key={k}>
              <dt>{MESSAGE_LABEL[k]}</dt>
              <dd>{messages[k]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
