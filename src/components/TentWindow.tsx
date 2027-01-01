"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { ALT_MIN_RATIO, ALT_RANK_LIMIT, findRankedAlternative } from "@/lib/alternatives";
import { downloadCampingIcs, reminderAhead } from "@/lib/calendar-ics";
import { distanceKm } from "@/lib/distance";
import { azName, num, rankChange, signed } from "@/lib/format";
import { messages } from "@/lib/messages";
import { formatDateKo, nextMoonlessSaturday, pickDarkest, pickFullMoon, skyFor } from "@/lib/nights";
import { GOCAMPING_HOME } from "@/lib/reservations";
import { BRASS, CANVAS, CANVAS_DEEP, INK, ROPE_RED, SEAM, paintFabric, paintMoon, paintSky, stitch } from "@/lib/sky-paint";
import { getUpcomingDates, projectSkyWindow } from "@/lib/sky";
import { apertureEdge, aperturePath, countInAperture, openFromPullY, pullY, TENT } from "@/lib/tent-geometry";
import { TENT_GO, type CustomPlace, type TentGo, type TentSite } from "@/lib/types";

interface Props {
  sites: TentSite[];
  initialSite: string;
  initialDate: string;
  initialYear?: 2025 | 2016;
  initialCloud?: boolean;
  initialCustom?: CustomPlace | null;
  today: string;
  weekStart: string;
  /** 이번 주 GenRank AI 답변 수와 그중 광공해를 언급한 수 */
  answers: { total: number; lightPollution: number };
  /** 캠핑장 상세: 이 캠핑장으로 고정 */
  locked?: boolean;
}

type CloudState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; days: Record<string, { cloudPct: number; tempC: number | null }> };

interface Saved {
  slug: string;
  rank: number | null;
  weekStart: string;
}

const SAVE_KEY = "tent-stars:saved";
/** 랜턴·폰 불빛에 암순응이 깨졌을 때 낮아지는 맨눈 한계등급(가정값) */
const LANTERN_MAG = 1.2;
/** 자북 → 진북 보정. 한국의 편각은 서편 약 8.5° */
const DECLINATION = -8.5;
const norm = (az: number) => ((az % 360) + 360) % 360;
const rankText = (r: number | null) => (r == null ? "80위 밖" : `#${r}`);

export default function TentWindow(props: Props) {
  const { sites, today, weekStart, answers, locked = false } = props;
  const [siteSlug, setSiteSlug] = useState(props.initialSite);
  const [custom, setCustom] = useState<CustomPlace | null>(props.initialCustom ?? null);
  const dates = useMemo(() => getUpcomingDates(today, 30), [today]);
  const [dateIdx, setDateIdx] = useState(() => Math.max(0, dates.indexOf(props.initialDate)));
  const [year, setYear] = useState<2025 | 2016>(props.initialYear ?? 2025);
  const [openPct, setOpenPct] = useState(35);
  const [viewAz, setViewAz] = useState(180);
  const [lines, setLines] = useState(true);
  const [lost, setLost] = useState(true);
  const [lantern, setLantern] = useState(false);
  const [cloudOn, setCloudOn] = useState(props.initialCloud ?? true);
  const [cloud, setCloud] = useState<CloudState>({ status: "loading" });
  const [coordOpen, setCoordOpen] = useState(Boolean(props.initialCustom));
  const [notice, setNotice] = useState<string | null>(
    props.initialCustom && !props.initialCustom.inKoreaBounds ? messages.outOfKorea : null,
  );
  const [saved, setSaved] = useState<Saved | null>(null);
  const [compass, setCompass] = useState(false);
  const [announce, setAnnounce] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  const site = sites.find((s) => s.slug === siteSlug) ?? sites[0];
  const place = useMemo(
    () =>
      custom
        ? {
            name: `내 좌표 ${custom.lat.toFixed(3)}°N ${custom.lon.toFixed(3)}°E`,
            lat: custom.lat,
            lon: custom.lon,
            lp2025: { mpsas: custom.mpsas2025 },
            lp2016: { mpsas: custom.mpsas2016 },
          }
        : site,
    [custom, site],
  );

  const date = dates[dateIdx];
  const open = openPct / 100;

  // 순위·대안·캘린더·공유·PNG 는 늘 어둠에 적응한 눈(adapted) 기준이고, 텐트 창만 랜턴을 따른다
  const [adapted, glared] = useMemo(
    () =>
      [0, LANTERN_MAG].map((glarePenaltyMag) =>
        projectSkyWindow({
          lat: place.lat,
          lon: place.lon,
          dateStr: date,
          year,
          mpsas2025: place.lp2025.mpsas,
          mpsas2016: place.lp2016.mpsas,
          maxStars: 8000,
          glarePenaltyMag,
        }),
      ),
    [place, date, year],
  );
  const sky = lantern ? glared : adapted;
  const { calc } = sky;
  const { moon } = calc;
  const inside = useMemo(() => countInAperture(sky, viewAz, open), [sky, viewAz, open]);

  const night = cloud.status === "ready" ? cloud.days[date] : undefined;
  const cloudPct = cloudOn && night ? night.cloudPct : null;
  const total = adapted.calc.visibleStarsAllSky;
  const shown = calc.visibleStarsAllSky;
  const felt = cloudPct == null ? null : Math.round(total * (1 - cloudPct / 100));
  const starRank = useMemo(() => {
    if (custom) return null;
    const higher = sites.filter((s) => s.slug !== site.slug && skyFor(s, date, year).visibleStarsAllSky > total).length;
    return higher + 1;
  }, [custom, sites, site.slug, date, year, total]);

  /* ---------- 구름 예보 ---------- */
  const lat2 = Math.min(38.8, Math.max(33, place.lat)).toFixed(2);
  const lon2 = Math.min(129.95, Math.max(124.5, place.lon)).toFixed(2);
  useEffect(() => {
    const ctl = new AbortController();
    setCloud({ status: "loading" });
    fetch(`/api/cloud?lat=${lat2}&lon=${lon2}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((d) => setCloud(d.available ? { status: "ready", days: d.days } : { status: "error" }))
      .catch(() => {
        if (!ctl.signal.aborted) setCloud({ status: "error" });
      });
    return () => ctl.abort();
  }, [lat2, lon2]);

  /* ---------- 그리기 ---------- */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const cssW = canvas.clientWidth;
    if (!cssW) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round((cssW * TENT.H * dpr) / TENT.W);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    const font = getComputedStyle(document.body).fontFamily;
    ctx.setTransform(pxW / TENT.W, 0, 0, pxW / TENT.W, 0, 0);
    const { W, H, cx, apexY, baseY } = TENT;

    paintFabric(ctx, W, H);

    // 지붕에서 양쪽으로 내려오는 봉제선
    for (const dx of [0, 4]) {
      stitch(ctx, new Path2D(`M${cx - 6 - dx} 27Q${cx - 150} 90 ${-8 - dx} 300`), 0.9);
      stitch(ctx, new Path2D(`M${cx + 6 + dx} 27Q${cx + 150} 90 ${W + 8 + dx} 300`), 0.9);
    }

    // 문 둘레와, 젖혀진 안감
    const door = new Path2D(aperturePath(1));
    ctx.save();
    ctx.clip(door);
    if (open > 0) {
      const e = apertureEdge(open);
      ctx.fillStyle = CANVAS_DEEP;
      for (const side of [-1, 1]) {
        // 틈 가장자리에서 바깥으로 접힌 천
        const lip = new Path2D();
        e.forEach(([dx, y], i) => {
          const x = cx + side * dx;
          if (i) lip.lineTo(x, y);
          else lip.moveTo(x, y);
        });
        [...e].reverse().forEach(([dx, y]) => lip.lineTo(cx + side * (dx + 26 * open + 9), y + 5));
        lip.closePath();
        ctx.fill(lip);
        const fold = new Path2D();
        e.forEach(([dx, y], i) => {
          const x = cx + side * (dx + 6 + 12 * open);
          if (i) fold.lineTo(x, y + 3);
          else fold.moveTo(x, y + 3);
        });
        stitch(ctx, fold, 0.8);
      }
    }
    ctx.restore();
    ctx.strokeStyle = SEAM;
    ctx.lineWidth = 1.4;
    ctx.stroke(door);

    // 하늘
    if (open > 0) {
      const hole = new Path2D(aperturePath(open));
      ctx.save();
      ctx.clip(hole);
      paintSky(ctx, sky, { viewAz, open, lines, lost: lost && year === 2025, cloudPct, lantern, fontFamily: font });
      ctx.restore();
    }

    // 지퍼 이빨: 손잡이 위는 맞물려 있고, 아래는 양쪽으로 갈라진다
    ctx.fillStyle = BRASS;
    const top = pullY(open);
    for (let y = apexY + 2, i = 0; y < top; y += 3.2, i++) ctx.fillRect(cx - (i % 2 ? 0.6 : 3.8), y, 4.4, 2);
    if (open > 0) {
      const e = apertureEdge(open, 60);
      for (const side of [-1, 1]) {
        let carry = 0;
        for (let i = 1; i < e.length; i++) {
          const [x0, y0] = [cx + side * e[i - 1][0], e[i - 1][1]];
          const [x1, y1] = [cx + side * e[i][0], e[i][1]];
          const len = Math.hypot(x1 - x0, y1 - y0);
          const ang = Math.atan2(y1 - y0, x1 - x0);
          for (; carry < len; carry += 4.6) {
            ctx.save();
            ctx.translate(x0 + ((x1 - x0) * carry) / len, y0 + ((y1 - y0) * carry) / len);
            ctx.rotate(ang);
            ctx.fillRect(-1.1, -1.8, 2.2, 3.6);
            ctx.restore();
          }
          carry -= len;
        }
      }
    }

    // 아래 단
    ctx.fillStyle = CANVAS_DEEP;
    ctx.fillRect(0, baseY, W, H - baseY);
    stitch(ctx, new Path2D(`M0 ${baseY + 4}H${W}`), 0.9);
    stitch(ctx, new Path2D(`M0 ${H - 5}H${W}`), 0.9);

    // 지붕 띠에 박은 방위 자
    ctx.fillStyle = CANVAS_DEEP;
    ctx.fillRect(0, 0, W, 25);
    stitch(ctx, new Path2D(`M0 22.5H${W}`), 0.9);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const perDeg = W / 124;
    for (let a = Math.ceil((viewAz - 62) / 15) * 15; a <= viewAz + 62; a += 15) {
      const x = cx + (a - viewAz) * perDeg;
      if (a % 45 === 0) {
        ctx.font = `700 11.5px ${font}`;
        ctx.fillStyle = INK;
        ctx.fillText(azName(a), x, 11);
      } else {
        ctx.fillStyle = INK;
        ctx.fillRect(x - 0.4, 7, 0.8, 7);
      }
    }
    // 달의 방위: 창 밖이면 자 끝에 붙는다
    if (moon.isUp) {
      let d = norm(moon.azimuthDeg - viewAz);
      if (d > 180) d -= 360;
      const off = Math.abs(d) > 58;
      const x = off ? (d < 0 ? 9 : W - 9) : cx + d * perDeg;
      if (off) {
        ctx.fillStyle = ROPE_RED;
        ctx.beginPath();
        const s = d < 0 ? -1 : 1;
        ctx.moveTo(x + 6 * s, 11);
        ctx.lineTo(x - 4 * s, 5);
        ctx.lineTo(x - 4 * s, 17);
        ctx.fill();
        ctx.font = `700 10px ${font}`;
        ctx.textAlign = d < 0 ? "left" : "right";
        ctx.lineWidth = 4;
        ctx.strokeStyle = CANVAS_DEEP;
        ctx.strokeText("달", x - 8 * s, 11.5);
        ctx.fillText("달", x - 8 * s, 11.5);
      } else {
        ctx.fillStyle = CANVAS;
        paintMoon(ctx, x, 21, 4, moon.phaseFraction, INK);
      }
    }
  }, [sky, viewAz, open, lines, lost, year, cloudPct, lantern, moon]);

  useEffect(() => {
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [draw]);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  /* ---------- 지퍼·방위 끌기 ---------- */
  const setZip = (pct: number) => {
    touched.current = true;
    setOpenPct(Math.round(Math.max(0, Math.min(100, pct))));
  };
  const zipFromPointer = (e: PointerEvent) => {
    const box = stageRef.current!.getBoundingClientRect();
    setZip(openFromPullY(((e.clientY - box.top) / box.width) * TENT.W) * 100);
  };
  const pan = useRef<{ x: number; az: number } | null>(null);

  /* ---------- 다른 곳의 "텐트에서 열기" ---------- */
  useEffect(() => {
    const go = (e: Event) => {
      const d = (e as CustomEvent<TentGo>).detail;
      if (sites.some((s) => s.slug === d.site)) {
        touched.current = true;
        setCustom(null);
        setSiteSlug(d.site);
        setYear(2025);
        setLantern(false);
      }
      const i = d.date ? dates.indexOf(d.date) : -1;
      if (i >= 0) setDateIdx(i);
      setOpenPct(100);
      setViewAz(180);
    };
    window.addEventListener(TENT_GO, go);
    return () => window.removeEventListener(TENT_GO, go);
  }, [sites, dates]);

  /* ---------- 주소 ---------- */
  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (custom) {
      q.set("lat", custom.lat.toFixed(4));
      q.set("lon", custom.lon.toFixed(4));
    } else q.set("site", site.slug);
    q.set("date", date);
    q.set("year", String(year));
    q.set("cloud", cloudOn ? "1" : "0");
    return q.toString();
  }, [custom, site.slug, date, year, cloudOn]);
  useEffect(() => {
    if (!touched.current || locked) return;
    const id = setTimeout(() => window.history.replaceState(null, "", `/?${query}`), 300);
    return () => clearTimeout(id);
  }, [query, locked]);

  /* ---------- 화면 낭독 ---------- */
  const summary = `${place.name}, ${formatDateKo(date)} 22시, ${year}년 밤하늘 밝기. 텐트 창 안 약 ${num(inside.visible)}개, 온 하늘 약 ${num(shown)}개. ${lantern ? "옆 텐트 랜턴 켜짐. " : ""}${moon.isUp ? `달이 ${azName(moon.azimuthDeg)}쪽 고도 ${Math.round(moon.altitudeDeg)}도에 떠 있음` : "22시에 달 없음"}`;
  useEffect(() => {
    if (!touched.current) return;
    const id = setTimeout(() => setAnnounce(summary), 800);
    return () => clearTimeout(id);
  }, [summary]);

  /* ---------- 위치 ---------- */
  const applyCoords = async (lat: number, lon: number) => {
    const { sampleKoreaLightPollution } = await import("@/lib/light-pollution");
    const now = sampleKoreaLightPollution(lat, lon, 2025);
    const then = sampleKoreaLightPollution(lat, lon, 2016);
    touched.current = true;
    setCustom({ lat, lon, mpsas2025: now.mpsas, mpsas2016: then.mpsas, inKoreaBounds: now.inKoreaBounds });
    setNotice(now.inKoreaBounds ? null : messages.outOfKorea);
  };
  const locate = () => {
    if (!navigator.geolocation) return setNotice(messages.locationDenied);
    navigator.geolocation.getCurrentPosition(
      (p) => void applyCoords(p.coords.latitude, p.coords.longitude),
      () => setNotice(messages.locationDenied),
      { timeout: 8000, maximumAge: 600_000 },
    );
  };
  const submitCoords = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void applyCoords(Number(f.get("lat")), Number(f.get("lon")));
  };

  /* ---------- 날짜 바로가기 ---------- */
  const shortcuts = useMemo(() => {
    const all = dates.map((d) => skyFor(place, d));
    return {
      saturday: dates.findIndex((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 6),
      darkest: dates.indexOf(pickDarkest(all).dateStr),
      full: dates.indexOf(pickFullMoon(all).dateStr),
    };
  }, [dates, place]);
  const pickDate = (i: number) => {
    touched.current = true;
    setDateIdx(i);
  };

  /* ---------- 나침반 ---------- */
  useEffect(() => {
    if (!compass) return;
    let got = false;
    const onMove = (e: DeviceOrientationEvent) => {
      const ios = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      let heading: number;
      if (typeof ios === "number") heading = ios;
      else if (e.absolute && e.alpha != null && e.beta != null && e.gamma != null) {
        // 뒷면 카메라가 가리키는 수평 방향
        const r = Math.PI / 180;
        const [a, b, g] = [e.alpha * r, e.beta * r, e.gamma * r];
        const east = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
        const north = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
        heading = Math.hypot(east, north) < 0.25 ? 360 - e.alpha : Math.atan2(east, north) / r;
      } else return;
      got = true;
      setViewAz(Math.round(norm(heading + DECLINATION)));
    };
    const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(type, onMove as EventListener);
    const id = setTimeout(() => {
      if (!got) {
        setCompass(false);
        setNotice(messages.compassDenied);
      }
    }, 1800);
    return () => {
      clearTimeout(id);
      window.removeEventListener(type, onMove as EventListener);
    };
  }, [compass]);
  const toggleCompass = async () => {
    if (compass) return setCompass(false);
    if (typeof DeviceOrientationEvent === "undefined") return setNotice(messages.compassDenied);
    const D = DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    try {
      if (D.requestPermission && (await D.requestPermission()) !== "granted") throw new Error("denied");
      setNotice(null);
      setOpenPct(100);
      setCompass(true);
    } catch {
      setNotice(messages.compassDenied);
    }
  };

  /* ---------- 찜 ---------- */
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
      if (v && sites.some((s) => s.slug === v.slug)) setSaved(v);
    } catch {
      /* 저장소를 못 쓰는 환경이면 찜 없이 동작 */
    }
  }, [sites]);
  const savedSite = saved ? sites.find((s) => s.slug === saved.slug) : undefined;
  const savedNight = useMemo(() => (savedSite ? nextMoonlessSaturday(savedSite, today) : null), [savedSite, today]);
  const isSaved = !custom && saved?.slug === site.slug;
  const toggleSave = () => {
    const next = isSaved ? null : { slug: site.slug, rank: site.rank, weekStart };
    setSaved(next);
    try {
      if (next) localStorage.setItem(SAVE_KEY, JSON.stringify(next));
      else localStorage.removeItem(SAVE_KEY);
    } catch {
      setNotice("이 브라우저에서는 찜을 저장할 수 없습니다. 가족에게 공유로 링크를 보관해 주세요.");
    }
  };

  /* ---------- PNG · 링크 ---------- */
  const savePng = async () => {
    try {
      const { downloadPoster } = await import("@/lib/star-chart-poster");
      await downloadPoster(
        {
          sky: adapted,
          placeName: place.name,
          year,
          viewAz,
          viewName: azName(viewAz),
          lines,
          lost: lost && year === 2025,
          cloudPct,
          rank: custom ? null : site.rank,
          rankDelta: custom ? null : site.rankDelta,
          isCampsite: !custom,
          weekStart,
          siteHost: window.location.host,
        },
        `별표-${custom ? "내좌표" : site.slug}-${date}.png`,
      );
      setNotice("그날 밤 별표를 PNG로 저장했습니다.");
    } catch {
      setNotice("이 브라우저에서 PNG를 만들지 못했습니다. 화면 캡처나 가족에게 공유를 이용해 주세요.");
    }
  };

  /* ---------- 캘린더 · 공유 ---------- */
  // 앞으로 갈 밤의 계획이므로 2016년 보기에서도 지금(2025) 밤하늘 밝기로 센 개수를 쓴다
  const planStars = () => (year === 2025 ? total : skyFor(place, date).visibleStarsAllSky);
  const saveIcs = () => {
    try {
      downloadCampingIcs({
        slug: custom ? null : site.slug,
        coords: custom ?? undefined,
        siteName: place.name,
        date,
        stars: planStars(),
        moonPhase: `${moon.phaseNameKo}, 밝기 ${moon.illuminationPct}%`,
        rank: custom ? null : site.rank,
        weekStart,
      });
      setNotice(
        reminderAhead(date)
          ? "캘린더 일정(.ics)을 저장했습니다. 출발 3일 전 구름·순위 확인 알림이 포함됩니다."
          : "캘린더 일정(.ics)을 저장했습니다. 3일 안의 밤이라 3일 전 알림 시각은 이미 지났습니다.",
      );
    } catch {
      setNotice("이 브라우저에서 캘린더 파일을 만들지 못했습니다. 가족에게 공유로 링크를 보관해 주세요.");
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/?${query.replace("year=2016", "year=2025")}`;
    const text = `📅 ${formatDateKo(date)} 밤 22시 · ${place.name} · 별 약 ${num(planStars())}개`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${place.name} 별 보기`, text, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} · ${url}`);
      setNotice("공유 문구와 링크를 복사했습니다.");
    } catch {
      setNotice(`복사하지 못했습니다. 주소: ${url}`);
    }
  };

  /* ---------- 예약 · GenRank 교차 추천 ---------- */
  const reservation = useMemo(() => {
    if (!custom) return { ...site.reservation, about: site.name };
    if (!custom.inKoreaBounds) return { url: GOCAMPING_HOME, label: "고캠핑에서 캠핑장 찾기 ↗", about: "" };
    const near = [...sites].sort((a, b) => distanceKm(custom, a) - distanceKm(custom, b))[0];
    return { url: near.reservation.url, label: `가까운 ${near.shortName} · ${near.reservation.label}`, about: "" };
  }, [custom, site, sites]);
  const alt = useMemo(
    () =>
      findRankedAlternative(
        sites,
        {
          slug: custom ? null : site.slug,
          mpsas: (year === 2016 ? place.lp2016 : place.lp2025).mpsas,
          stars: total,
        },
        date,
        year,
      ),
    [sites, custom, site.slug, place, total, date, year],
  );
  const mentioned = alt?.site ?? (custom ? null : site);

  /* ---------- 문구 ---------- */
  const cloudLine = !cloudOn
    ? "구름 덮개 꺼짐 · 맑은 하늘 가정"
    : cloud.status === "loading"
      ? "구름 예보 확인 중 · 맑은 하늘 가정"
      : felt != null
        ? `구름 ${cloudPct}% 반영 체감 약 ${num(felt)}개${night?.tempC != null ? ` · ${Math.round(night.tempC)}°C` : ""}`
        : cloud.status === "error"
          ? "구름 예보 없음 · 맑은 하늘 가정"
          : "7일 예보 밖 · 맑은 하늘 가정";
  const moonTimes = `월출 ${moon.moonriseKst ?? "없음"} · 월몰 ${moon.moonsetKst ?? "없음"}`;

  return (
    <div className="tent" id="tent">
      <div className="tent-stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          className="tent-canvas"
          role="img"
          aria-label={summary}
          onPointerDown={(e) => {
            if (compass) return;
            pan.current = { x: e.clientX, az: viewAz };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!pan.current) return;
            const perDeg = e.currentTarget.clientWidth / 110;
            setViewAz(norm(pan.current.az - (e.clientX - pan.current.x) / perDeg));
          }}
          onPointerUp={() => (pan.current = null)}
          onPointerCancel={() => (pan.current = null)}
        />
        {/* 키보드·낭독기는 바로 아래 지퍼 슬라이더를 쓴다 */}
        <div
          className="zip-pull"
          aria-hidden="true"
          style={{ top: `${(pullY(open) / TENT.H) * 100}%` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            e.preventDefault();
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) zipFromPointer(e);
          }}
        >
          <svg className="zip-nudge" viewBox="0 0 44 56" width="44" height="56">
            <path d="M15 14h14l3 13H12z" fill="#B08A3E" stroke="#23282B" strokeWidth="1.4" />
            <path d="M18.5 27h7l1.6 19a5.2 5.2 0 0 1-10.2 0z" fill="#B08A3E" stroke="#23282B" strokeWidth="1.4" />
            <circle cx="22" cy="44" r="2.2" fill="#23282B" />
          </svg>
        </div>
      </div>

      <div className="hem">
        <div className="readout">
          <p className="count">
            텐트 창 안 <strong>약 {num(inside.visible)}개</strong>
            <span className="count-all">
              온 하늘 {lantern && `${num(total)} → `}
              <b>약 {num(shown)}개</b>
            </span>
          </p>
          <p className="sub">
            한계등급 {calc.limitingMag.toFixed(1)}등성 ·{" "}
            {lantern ? "랜턴·폰 불빛으로 암순응이 깨져 별이 크게 줄어듭니다" : cloudLine}
          </p>
        </div>

        <div className="row zip-row">
          <label htmlFor="zipper-range">지퍼</label>
          <input
            id="zipper-range"
            className="range range-zip"
            type="range"
            min={0}
            max={100}
            value={openPct}
            onChange={(e) => setZip(Number(e.target.value))}
            aria-valuetext={`${openPct}% 열림, 창 안 별 약 ${num(inside.visible)}개`}
          />
          <output htmlFor="zipper-range">{openPct}%</output>
        </div>

        {!locked && (
          <div className="row place-row">
            <label className="vh" htmlFor="site-select">
              캠핑장 고르기
            </label>
            <select
              id="site-select"
              value={custom ? "" : site.slug}
              onChange={(e) => {
                touched.current = true;
                setCustom(null);
                setNotice(null);
                setSiteSlug(e.target.value);
              }}
            >
              {custom && <option value="">{place.name}</option>}
              {[...new Set(sites.map((s) => s.regionKo))].map((r) => (
                <optgroup key={r} label={r}>
                  {sites
                    .filter((s) => s.regionKo === r)
                    .map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                        {s.rank ? ` · GenRank #${s.rank}` : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button type="button" className="btn" onClick={locate}>
              내 위치
            </button>
          </div>
        )}

        <div className="date-block">
          <label htmlFor="date-range">
            <b>{formatDateKo(date)} 밤 22시</b>
            <span>
              {moon.phaseNameKo} · 밝기 {moon.illuminationPct}%
            </span>
          </label>
          <input
            id="date-range"
            className="range"
            type="range"
            min={0}
            max={29}
            value={dateIdx}
            onChange={(e) => pickDate(Number(e.target.value))}
            aria-valuetext={`${formatDateKo(date)}, ${moon.phaseNameKo}, 달 밝기 ${moon.illuminationPct}%`}
          />
        </div>

        <div className="row year-row" role="group" aria-label="밤하늘 밝기 기준 연도">
          {([2016, 2025] as const).map((y) => (
            <button
              key={y}
              type="button"
              className="btn seg"
              aria-pressed={year === y}
              onClick={() => {
                touched.current = true;
                setYear(y);
              }}
            >
              {y}년
            </button>
          ))}
          <p className="lost-line">
            {year === 2016 ? (
              "2016년 밤하늘 밝기"
            ) : calc.lostSince2016 > 0 ? (
              <>
                <i className="ring" aria-hidden="true" /> 2016년 이후 사라진 별 <b>약 {num(calc.lostSince2016)}개</b>
              </>
            ) : (
              "2016년보다 사라진 별 없음"
            )}
          </p>
        </div>

        <p className="moon-line">
          <i className="moon-dot" aria-hidden="true" />
          월령 {moon.ageDays.toFixed(1)}일 · 밝기 {moon.illuminationPct}% · {moonTimes} ·{" "}
          {moon.isUp
            ? `22시에 ${azName(moon.azimuthDeg)}쪽 고도 ${Math.round(moon.altitudeDeg)}°`
            : "22시에는 달이 지평선 아래"}
        </p>

        <div className="cross" role="group" aria-label="GenRank 교차 추천">
          <p>
            {!custom && starRank != null && (
              <>
                <b>
                  GenRank AI 추천 {rankText(site.rank)}
                  {site.score != null && ` (${site.score.toFixed(1)}점)`} · 이 밤 별 {sites.length}곳 중 {starRank}위
                </b>
                <br />
              </>
            )}
            {alt ? (
              <>
                상위권 별 대안:{" "}
                <b>
                  #{alt.site.rank} {alt.site.shortName}
                </b>{" "}
                (약 {num(alt.stars)}개 · {alt.ratio.toFixed(1)}배↑){" "}
                <a href={alt.site.genrankUrl} target="_blank" rel="noopener noreferrer">
                  GenRank ↗<span className="vh"> {alt.site.name} (새 창)</span>
                </a>
              </>
            ) : (
              <>상위 {ALT_RANK_LIMIT}위 가운데 별이 {ALT_MIN_RATIO}배 많은 곳 없음</>
            )}
            <small>
              AI 답변 {answers.total}개 중 {mentioned && `언급 ${mentioned.answerMentions}건 · `}광공해 언급{" "}
              {answers.lightPollution}건 ·{" "}
              <a href={site.genrankUrl} target="_blank" rel="noopener noreferrer">
                원문 ↗<span className="vh"> {site.name} GenRank (새 창)</span>
              </a>
            </small>
          </p>
          {alt &&
            (locked ? (
              <a className="btn" href={`/?site=${alt.site.slug}&date=${date}#tent`}>
                바꿔 열기
              </a>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  touched.current = true;
                  setCustom(null);
                  setNotice(null);
                  setSiteSlug(alt.site.slug);
                }}
              >
                바꿔 열기
              </button>
            ))}
        </div>

        <div className="chips" role="group" aria-label="날짜 바로가기">
          <button type="button" className="btn" onClick={() => pickDate(shortcuts.saturday)}>
            이번 주 토요일
          </button>
          <button type="button" className="btn" onClick={() => pickDate(shortcuts.darkest)}>
            가장 어두운 달 없는 밤
          </button>
          <button type="button" className="btn" onClick={() => pickDate(shortcuts.full)}>
            가까운 보름달 밤
          </button>
        </div>

        <div className="chips" role="group" aria-label="하늘 표시">
          <button type="button" className="btn" aria-pressed={cloudOn} onClick={() => { touched.current = true; setCloudOn(!cloudOn); }}>
            구름 덮개
          </button>
          <button type="button" className="btn" aria-pressed={lines} onClick={() => setLines(!lines)}>
            별자리 선
          </button>
          <button type="button" className="btn" aria-pressed={lost && year === 2025} disabled={year === 2016} onClick={() => setLost(!lost)}>
            2016년 사라진 별
          </button>
          <button type="button" className="btn" aria-pressed={lantern} onClick={() => { touched.current = true; setLantern(!lantern); }}>
            옆 텐트 랜턴
          </button>
        </div>

        <div className="chips dirs" role="group" aria-label="바라보는 방위">
          {([["동", 90], ["남", 180], ["서", 270], ["북", 0]] as const).map(([n, a]) => (
            <button
              key={n}
              type="button"
              className="btn"
              aria-pressed={!compass && Math.round(viewAz) === a}
              onClick={() => {
                setCompass(false);
                setViewAz(a);
              }}
            >
              {n}
            </button>
          ))}
          <button type="button" className="btn grow" aria-pressed={compass} onClick={() => void toggleCompass()}>
            하늘에 비춰보기
          </button>
        </div>

        {!locked && (
          <details className="coords" open={coordOpen} onToggle={(e) => setCoordOpen(e.currentTarget.open)}>
            <summary>위도·경도 직접 입력</summary>
            <form onSubmit={submitCoords} className="coord-form">
              <label>
                위도
                <input name="lat" type="number" step="any" min={-90} max={90} required inputMode="decimal" defaultValue={custom?.lat ?? place.lat} key={`a${place.lat}`} />
              </label>
              <label>
                경도
                <input name="lon" type="number" step="any" min={-180} max={180} required inputMode="decimal" defaultValue={custom?.lon ?? place.lon} key={`o${place.lon}`} />
              </label>
              <button type="submit" className="btn">
                이 좌표로
              </button>
            </form>
          </details>
        )}

        <div className="actions">
          <a className="btn strong" href={reservation.url} target="_blank" rel="noopener noreferrer">
            {reservation.label}
            <span className="vh"> {reservation.about} (새 창)</span>
          </a>
          <button type="button" className="btn" onClick={saveIcs}>
            캘린더 .ics 저장
          </button>
          <button type="button" className="btn" onClick={() => void share()}>
            가족에게 공유
          </button>
          <button type="button" className="btn" onClick={() => void savePng()}>
            별표 PNG 저장
          </button>
          <button type="button" className="btn" onClick={toggleSave} disabled={Boolean(custom)} aria-pressed={isSaved}>
            {isSaved ? "찜 해제" : "찜해두기"}
          </button>
        </div>

        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {saved && savedSite && savedNight && (
          <p className="saved">
            <b>찜한 캠핑장 {savedSite.shortName}</b> · 저장 때 {rankText(saved.rank)} → 이번 주 {rankText(savedSite.rank)} · 다음 달
            없는 토요일 {formatDateKo(savedNight.dateStr)} 약 {num(savedNight.visibleStarsAllSky)}개
          </p>
        )}

        <p className="place-facts">
          {custom ? (
            <>
              밤하늘 밝기 {place.lp2025.mpsas.toFixed(2)} mpsas(2025) · {place.lp2016.mpsas.toFixed(2)} mpsas(2016)
            </>
          ) : (
            <>
              GenRank {site.rank ? `#${site.rank}` : "상위 80위 밖"}
              {site.rank ? ` (${rankChange(site.rank, site.rankDelta)})` : ""} · 인공 밤빛 2016→2025 {signed(site.growthPct)}% ·{" "}
              <a href={site.genrankUrl} target="_blank" rel="noopener noreferrer">
                GenRank ↗<span className="vh"> {site.name} (새 창)</span>
              </a>
            </>
          )}
        </p>
        <p className="caveat">
          출처: GenRank.com · <Link href="/method">계산 기준·한계 보기</Link>
        </p>
        <p className="vh" role="status">
          {announce}
        </p>
      </div>
    </div>
  );
}
