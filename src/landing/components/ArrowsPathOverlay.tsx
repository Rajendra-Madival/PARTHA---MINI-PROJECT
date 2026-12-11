import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { COPY, type StoryWaypointScene } from '../content/copy';

gsap.registerPlugin(ScrollTrigger);

interface ArrowsPathOverlayProps {
  containerRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
  hasShot?: boolean;
  onActiveStopsChange: (litStops: boolean[]) => void;
  onActiveSceneChange?: (sceneId: StoryWaypointScene['id'] | null) => void;
  onLotusBloomChange?: (progress: number) => void;
}

interface LightBandRect {
  y: number;
  height: number;
}

interface PathGeometry {
  d: string;
  width: number;
  height: number;
  isMobile: boolean;
  arrowLength: number;
  lightBands: LightBandRect[];
  launchPt: { x: number; y: number } | null;
  stopDocYs: number[];
  endX: number;
  endY: number;
  endAngle: number;
}

function buildBowAndCurvePath(
  origin: { x: number; y: number },
  launchPt: { x: number; y: number },
  stops: Array<{ x: number; y: number }>,
  isMobile: boolean,
): string {
  if (stops.length === 0) return '';

  // Segment 0: straight bow shot forward into the open sky
  let d = `M ${origin.x.toFixed(1)} ${origin.y.toFixed(1)} L ${launchPt.x.toFixed(1)} ${launchPt.y.toFixed(1)}`;

  if (isMobile) {
    // Graceful wide parabolic arc on narrow screens so the arrow never kinks into a sharp bend
    const firstStop = stops[0];
    const dy1 = Math.max(180, firstStop.y - launchPt.y);
    const leadX = Math.min(22, Math.max(12, firstStop.x < launchPt.x ? 22 : 16));
    const c1x = launchPt.x + leadX;
    const c1y = launchPt.y;
    const midX = Math.round((launchPt.x + firstStop.x) * 0.56);
    const midY = Math.round(launchPt.y + dy1 * 0.48);
    const c2x = Math.round(launchPt.x - leadX * 0.35);
    const c2y = Math.round(launchPt.y + dy1 * 0.22);
    // Exact C1 reflection across `mid` so Segment 1a -> 1b is completely seamless
    const c3x = Math.max(firstStop.x, midX - (c2x - midX));
    const c3y = midY + (midY - c2y);
    const c4x = firstStop.x;
    const c4y = Math.round(firstStop.y - dy1 * 0.14);

    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
    d += ` C ${c3x.toFixed(1)} ${c3y.toFixed(1)}, ${c4x.toFixed(1)} ${c4y.toFixed(1)}, ${firstStop.x.toFixed(1)} ${firstStop.y.toFixed(1)}`;

    for (let i = 1; i < stops.length; i += 1) {
      d += ` L ${stops[i].x.toFixed(1)} ${stops[i].y.toFixed(1)}`;
    }
    return d;
  }

  // Segment 1 (desktop): C1-smooth, broad sweeping curve from the straight sky shot down to Stop 1
  const dx0 = launchPt.x - origin.x;
  const dy0 = launchPt.y - origin.y;
  const len0 = Math.hypot(dx0, dy0) || 1;
  const ux = dx0 / len0;
  const uy = dy0 / len0;
  const tangentLead = Math.min(72, len0 * 0.18);

  const firstStop = stops[0];
  const dy1 = firstStop.y - launchPt.y;
  const c1x = launchPt.x + ux * tangentLead;
  const c1y = launchPt.y + uy * tangentLead;
  const c2x = firstStop.x + (launchPt.x - firstStop.x) * 0.14;
  const c2y = firstStop.y - dy1 * 0.52;
  d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${firstStop.x.toFixed(1)} ${firstStop.y.toFixed(1)}`;

  for (let i = 1; i < stops.length; i += 1) {
    const prev = stops[i - 1];
    const curr = stops[i];
    const dy = curr.y - prev.y;
    const sc1x = prev.x;
    const sc1y = prev.y + dy * 0.45;
    const sc2x = curr.x;
    const sc2y = curr.y - dy * 0.45;
    d += ` C ${sc1x.toFixed(1)} ${sc1y.toFixed(1)}, ${sc2x.toFixed(1)} ${sc2y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  return d;
}

function findClosestProgress(
  pathEl: SVGPathElement,
  totalLength: number,
  target: { x: number; y: number },
): number {
  if (totalLength <= 0 || typeof pathEl.getPointAtLength !== 'function') return 1;
  const samples = 180;
  let bestDist = Infinity;
  let bestT = 0;

  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const pt = pathEl.getPointAtLength(totalLength * t);
    const dx = pt.x - target.x;
    const dy = pt.y - target.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      bestT = t;
    }
  }
  return bestT;
}

function computeScrollMappedProgress(
  scrollY: number,
  stopScrollYs: number[],
  thresholds: number[],
  launchProgress: number,
  shotProgress: number,
  scrollEngaged: boolean,
): number {
  const s0 = Math.max(120, stopScrollYs[0] ?? 700);
  const t0 = thresholds[0] ?? 0.28;
  const handoffY = Math.max(60, Math.round(s0 * 0.2));
  const pHandoff = launchProgress + (t0 - launchProgress) * 0.2;

  if (scrollY <= 1) {
    return scrollEngaged ? 0 : shotProgress;
  }

  if (scrollY < s0) {
    if (!scrollEngaged && shotProgress > 0 && scrollY <= handoffY) {
      return shotProgress + (pHandoff - shotProgress) * (scrollY / handoffY);
    }
    if (scrollY <= handoffY) {
      return (scrollY / handoffY) * pHandoff;
    }
    const u = (scrollY - handoffY) / (s0 - handoffY);
    return pHandoff + (t0 - pHandoff) * u;
  }

  for (let i = 0; i < 4; i += 1) {
    const startY = stopScrollYs[i] ?? s0;
    const endY = Math.max(startY + 1, stopScrollYs[i + 1] ?? startY + 600);
    if (scrollY <= endY) {
      const u = (scrollY - startY) / (endY - startY);
      const pStart = thresholds[i] ?? 0;
      const pEnd = thresholds[i + 1] ?? 1;
      return pStart + (pEnd - pStart) * u;
    }
  }

  return 1;
}

/**
 * Keeps Dawn Lake's lotus closed while entering the upper sky, starts blooming ~125px before Stop 4,
 * reaches full bloom right at Stop 4, and closes smoothly if the user scrolls back up.
 */
export function computeLotusBloomProgress(
  progress: number,
  stop4Threshold: number,
  totalLength: number,
): number {
  if (totalLength <= 0) return 0;
  const leadFraction = Math.min(0.042, 125 / totalLength);
  const start = Math.max(0, stop4Threshold - leadFraction);
  const end = Math.min(1, Math.max(start + 1e-4, stop4Threshold));
  return Math.min(1, Math.max(0, (progress - start) / (end - start)));
}

export interface CurvedArrowPose {
  shaftD: string;
  headTransform: string;
  tailTransform: string;
}

/**
 * Samples points along the SVG path behind `drawnDist` so the arrow shaft bends smoothly
 * around curves while keeping its arrowhead at `drawnDist` and its nock at Rama's hand.
 */
export function computeCurvedArrowGeometry(
  pathEl: { getPointAtLength: (distance: number) => { x: number; y: number } } | null,
  totalLength: number,
  drawnDist: number,
  arrowLength: number,
  fallback: { x: number; y: number; angle: number },
): CurvedArrowPose {
  const shaftBackDist = Math.max(24, arrowLength - 4);
  const shaftFrontDist = 14;

  if (!pathEl || totalLength <= 0 || typeof pathEl.getPointAtLength !== 'function') {
    const rad = (fallback.angle * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const tailX = fallback.x - ux * shaftBackDist;
    const tailY = fallback.y - uy * shaftBackDist;
    const baseX = fallback.x - ux * shaftFrontDist;
    const baseY = fallback.y - uy * shaftFrontDist;
    return {
      shaftD: `M ${tailX.toFixed(1)} ${tailY.toFixed(1)} L ${baseX.toFixed(1)} ${baseY.toFixed(1)}`,
      headTransform: `translate(${fallback.x.toFixed(1)}, ${fallback.y.toFixed(1)}) rotate(${fallback.angle.toFixed(2)})`,
      tailTransform: `translate(${tailX.toFixed(1)}, ${tailY.toFixed(1)}) rotate(${fallback.angle.toFixed(2)})`,
    };
  }

  const headDist = Math.min(totalLength, Math.max(0, drawnDist));
  const p0 = pathEl.getPointAtLength(0);
  const pAhead = pathEl.getPointAtLength(Math.min(totalLength, 4));
  const leadLen = Math.hypot(pAhead.x - p0.x, pAhead.y - p0.y) || 1;
  const ux0 = (pAhead.x - p0.x) / leadLen;
  const uy0 = (pAhead.y - p0.y) / leadLen;

  const sampleAt = (s: number) => {
    if (s >= 0) {
      return pathEl.getPointAtLength(Math.min(totalLength, s));
    }
    return {
      x: p0.x + ux0 * s,
      y: p0.y + uy0 * s,
    };
  };

  const tipPt = sampleAt(headDist);
  const headBasePt = sampleAt(headDist - shaftFrontDist);
  const headDeg = (Math.atan2(tipPt.y - headBasePt.y, tipPt.x - headBasePt.x) * 180) / Math.PI;

  const samples = 8;
  const sBack = headDist - shaftBackDist;
  const sFront = headDist - shaftFrontDist;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const s = sBack + ((sFront - sBack) * i) / samples;
    pts.push(sampleAt(s));
  }

  const shaftD = pts
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const tailPt = pts[0];
  const tailNext = pts[1] ?? headBasePt;
  const tailDeg = (Math.atan2(tailNext.y - tailPt.y, tailNext.x - tailPt.x) * 180) / Math.PI;

  return {
    shaftD,
    headTransform: `translate(${tipPt.x.toFixed(1)}, ${tipPt.y.toFixed(1)}) rotate(${headDeg.toFixed(2)})`,
    tailTransform: `translate(${tailPt.x.toFixed(1)}, ${tailPt.y.toFixed(1)}) rotate(${tailDeg.toFixed(2)})`,
  };
}

export function ArrowsPathOverlay({
  containerRef,
  reducedMotion,
  hasShot = false,
  onActiveStopsChange,
  onActiveSceneChange,
  onLotusBloomChange,
}: ArrowsPathOverlayProps) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const brownEdgeRef = useRef<SVGPathElement | null>(null);
  const tipRef = useRef<SVGGElement | null>(null);
  const arrowShaftEdgeRef = useRef<SVGPathElement | null>(null);
  const arrowShaftGoldRef = useRef<SVGPathElement | null>(null);
  const arrowTailRef = useRef<SVGPathElement | null>(null);
  const arrowHeadRef = useRef<SVGPathElement | null>(null);
  const glowId = useId();
  const lightClipId = useId();

  const [geometry, setGeometry] = useState<PathGeometry>({
    d: '',
    width: 1440,
    height: 4000,
    isMobile: false,
    arrowLength: 56,
    lightBands: [],
    launchPt: null,
    stopDocYs: [1080, 1800, 2490, 3060, 3400],
    endX: 0,
    endY: 0,
    endAngle: 90,
  });

  const metricsRef = useRef<{
    totalLength: number;
    arrowLength: number;
    thresholds: number[];
    stopScrollYs: number[];
    launchProgress: number;
    endX: number;
    endY: number;
    endAngle: number;
    reducedMotion: boolean;
  }>({
    totalLength: 0,
    arrowLength: 56,
    thresholds: [0.28, 0.48, 0.68, 0.85, 1],
    stopScrollYs: [700, 1420, 2110, 2680, 3100],
    launchProgress: 0.1,
    endX: 0,
    endY: 0,
    endAngle: 90,
    reducedMotion,
  });

  const shotProgressRef = useRef<number>(0);
  const scrollEngagedRef = useRef<boolean>(false);
  const prevScrollYRef = useRef<number>(0);
  const shotTweenRef = useRef<gsap.core.Tween | null>(null);

  const lastLitMaskRef = useRef<string>('');
  const lastActiveSceneRef = useRef<StoryWaypointScene['id'] | null>(null);
  const onActiveStopsChangeRef = useRef(onActiveStopsChange);
  onActiveStopsChangeRef.current = onActiveStopsChange;
  const onActiveSceneChangeRef = useRef(onActiveSceneChange);
  onActiveSceneChangeRef.current = onActiveSceneChange;
  const onLotusBloomChangeRef = useRef(onLotusBloomChange);
  onLotusBloomChangeRef.current = onLotusBloomChange;

  const updateLitStops = useCallback(
    (progress: number, thresholds: number[], launchProgress: number, isReduced: boolean) => {
      const next = isReduced
        ? thresholds.map(() => true)
        : thresholds.map((t) => progress >= Math.max(0.02, t - 0.03));
      const mask = next.map((b) => (b ? '1' : '0')).join('');
      if (mask !== lastLitMaskRef.current) {
        lastLitMaskRef.current = mask;
        onActiveStopsChangeRef.current(next);
      }

      if (isReduced) return;

      let activeScene: StoryWaypointScene['id'] | null = null;
      for (let i = 0; i < 4; i += 1) {
        const t = thresholds[i] ?? 1;
        const enter =
          i === 0
            ? Math.max(launchProgress + 0.02, t - 0.05)
            : (thresholds[i - 1] + t) * 0.5 + 0.015;
        const leave = (t + (thresholds[i + 1] ?? 1)) * 0.5 - 0.015;
        if (progress >= enter && progress <= leave) {
          activeScene = COPY.waypoints[i].id;
          break;
        }
      }

      if (activeScene !== lastActiveSceneRef.current) {
        lastActiveSceneRef.current = activeScene;
        onActiveSceneChangeRef.current?.(activeScene);
      }
    },
    [],
  );

  const syncVisuals = useCallback(() => {
    const pathEl = pathRef.current;
    const brownEl = brownEdgeRef.current;
    const tipEl = tipRef.current;
    const {
      totalLength,
      arrowLength,
      thresholds,
      stopScrollYs,
      launchProgress,
      endX,
      endY,
      endAngle,
      reducedMotion: isReduced,
    } = metricsRef.current;

    if (!pathEl) return;

    const applyDash = (offset: number) => {
      pathEl.style.strokeDasharray = `${totalLength}`;
      pathEl.style.strokeDashoffset = `${offset}`;
      if (brownEl) {
        brownEl.style.strokeDasharray = `${totalLength}`;
        brownEl.style.strokeDashoffset = `${offset}`;
      }
    };

    const renderArrow = (drawnDist: number) => {
      const pose = computeCurvedArrowGeometry(pathEl, totalLength, drawnDist, arrowLength, {
        x: endX,
        y: endY,
        angle: endAngle,
      });
      arrowShaftEdgeRef.current?.setAttribute('d', pose.shaftD);
      arrowShaftGoldRef.current?.setAttribute('d', pose.shaftD);
      arrowHeadRef.current?.setAttribute('transform', pose.headTransform);
      arrowTailRef.current?.setAttribute('transform', pose.tailTransform);
      if (tipEl) {
        tipEl.setAttribute('opacity', '1');
      }
    };

    if (isReduced) {
      applyDash(0);
      renderArrow(totalLength);
      updateLitStops(1, thresholds, launchProgress, true);
      onLotusBloomChangeRef.current?.(1);
      return;
    }

    const scrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    const s0 = Math.max(120, stopScrollYs[0] ?? 700);
    const scrollingUp = scrollY < prevScrollYRef.current - 2;
    prevScrollYRef.current = scrollY;

    if (scrollY >= s0 * 0.2 || (scrollingUp && scrollY > 0)) {
      scrollEngagedRef.current = true;
      shotTweenRef.current?.kill();
    }

    const effective = Math.min(
      1,
      Math.max(
        0,
        computeScrollMappedProgress(
          scrollY,
          stopScrollYs,
          thresholds,
          launchProgress,
          shotProgressRef.current,
          scrollEngagedRef.current,
        ),
      ),
    );

    const drawn = totalLength * effective;
    applyDash(Math.max(0, totalLength - drawn));
    renderArrow(drawn);

    updateLitStops(effective, thresholds, launchProgress, false);
    onLotusBloomChangeRef.current?.(
      computeLotusBloomProgress(effective, thresholds[3] ?? 1, totalLength),
    );
  }, [updateLitStops]);

  const lastWidthRef = useRef<number>(0);
  const recomputePath = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const cRect = container.getBoundingClientRect();
    const originEl = container.querySelector<HTMLElement>('[data-arrow-origin="true"]');
    const stopEls = Array.from(container.querySelectorAll<HTMLElement>('[data-waypoint-stop]'));
    if (!originEl || stopEls.length === 0) return;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const width = Math.max(1, Math.round(cRect.width));
    const height = Math.max(container.scrollHeight, Math.round(cRect.height));
    lastWidthRef.current = width;

    const toPoint = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - cRect.left,
        y: r.top + r.height / 2 - cRect.top,
      };
    };

    const ramaEl = container.querySelector<HTMLImageElement>('[data-prop="rama-ready"]');
    const ramaRect = ramaEl?.getBoundingClientRect();
    const hasRamaRect = Boolean(ramaRect && ramaRect.width > 0 && ramaRect.height > 0);

    const originPt =
      hasRamaRect && ramaRect
        ? {
            x: ramaRect.left + ramaRect.width * (isMobile ? 1.02 : 1.06) - cRect.left,
            y: ramaRect.top + ramaRect.height * (isMobile ? 0.305 : 0.308) - cRect.top,
          }
        : toPoint(originEl);

    const stopPts = stopEls.map(toPoint);

    const measuredArrowLen =
      hasRamaRect && ramaRect
        ? Math.round(originPt.x - (ramaRect.left + ramaRect.width * 0.398 - cRect.left)) + 4
        : 56;
    const arrowLength = Math.min(136, Math.max(52, measuredArrowLen));

    const launchPt = isMobile
      ? {
          x: Math.min(width - 44, originPt.x + 28),
          y: originPt.y,
        }
      : {
          x: Math.min(width - 72, originPt.x + Math.max(280, width * 0.36)),
          y: originPt.y - Math.round(Math.min(20, width * 0.012)),
        };

    const d = buildBowAndCurvePath(originPt, launchPt, stopPts, isMobile);

    const lightSections = Array.from(
      container.querySelectorAll<HTMLElement>('[data-scene][data-section-mode="light"]'),
    );
    const lightBands = lightSections.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        y: Math.max(0, r.top - cRect.top),
        height: r.height,
      };
    });

    const lastPt = stopPts[stopPts.length - 1];
    setGeometry({
      d,
      width,
      height,
      isMobile,
      arrowLength,
      lightBands,
      launchPt,
      stopDocYs: stopPts.map((pt) => pt.y),
      endX: lastPt.x,
      endY: lastPt.y,
      endAngle: 90,
    });
  }, [containerRef]);

  // Measure path length, launchPt progress, and waypoint thresholds whenever `d` updates
  useEffect(() => {
    const pathEl = pathRef.current;
    const container = containerRef.current;
    if (!pathEl || !container || !geometry.d) return;

    const stopEls = Array.from(container.querySelectorAll<HTMLElement>('[data-waypoint-stop]'));
    const cRect = container.getBoundingClientRect();

    let totalLength = 0;
    if (typeof pathEl.getTotalLength === 'function') {
      totalLength = pathEl.getTotalLength();
    }

    const launchProgress =
      totalLength > 0 && geometry.launchPt
        ? Math.max(0.04, findClosestProgress(pathEl, totalLength, geometry.launchPt))
        : 0.1;

    const thresholds =
      totalLength > 0 && stopEls.length > 0
        ? stopEls.map((el) => {
            const r = el.getBoundingClientRect();
            return findClosestProgress(pathEl, totalLength, {
              x: r.left + r.width / 2 - cRect.left,
              y: r.top + r.height / 2 - cRect.top,
            });
          })
        : [0.28, 0.48, 0.68, 0.85, 1];

    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const stopScrollYs = geometry.stopDocYs.map((docY, idx) => {
      if (geometry.isMobile && idx === 4) {
        return Math.max(120, Math.round(docY - vh * 0.68));
      }
      return Math.max(120, Math.round(docY - vh * (idx === 4 ? 0.36 : 0.48)));
    });

    let endX = geometry.endX;
    let endY = geometry.endY;
    let endAngle = 90;
    if (totalLength > 2 && typeof pathEl.getPointAtLength === 'function') {
      const tip = pathEl.getPointAtLength(totalLength);
      const prev = pathEl.getPointAtLength(totalLength - 3);
      endX = tip.x;
      endY = tip.y;
      endAngle = (Math.atan2(tip.y - prev.y, tip.x - prev.x) * 180) / Math.PI;
    }

    metricsRef.current = {
      totalLength,
      arrowLength: geometry.arrowLength,
      thresholds,
      stopScrollYs,
      launchProgress,
      endX,
      endY,
      endAngle,
      reducedMotion,
    };

    syncVisuals();
    ScrollTrigger.refresh();
    container.dataset.scrolltriggerCount = String(ScrollTrigger.getAll().length);
  }, [
    containerRef,
    geometry.arrowLength,
    geometry.d,
    geometry.endX,
    geometry.endY,
    geometry.launchPt,
    geometry.stopDocYs,
    reducedMotion,
    syncVisuals,
  ]);

  // Animate the single arrow straight out from Rama's bow when fired at the top
  useEffect(() => {
    if (reducedMotion || !hasShot || scrollEngagedRef.current) return;

    const target = metricsRef.current.launchProgress || 0.1;
    if (shotProgressRef.current >= target) {
      syncVisuals();
      return;
    }

    const proxy = { p: shotProgressRef.current };
    shotTweenRef.current?.kill();
    shotTweenRef.current = gsap.to(proxy, {
      p: target,
      duration: 0.55,
      ease: 'power2.out',
      onUpdate: () => {
        if (scrollEngagedRef.current) return;
        shotProgressRef.current = proxy.p;
        syncVisuals();
      },
      onComplete: () => {
        if (scrollEngagedRef.current) return;
        shotProgressRef.current = target;
        syncVisuals();
      },
    });

    return () => {
      shotTweenRef.current?.kill();
    };
  }, [hasShot, reducedMotion, syncVisuals]);

  // Sync smoothly on every native scroll, Lenis frame, resize, and ScrollTrigger update
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    recomputePath();
    const rafId = window.requestAnimationFrame(() => {
      recomputePath();
    });

    const ramaImg = container.querySelector<HTMLImageElement>('[data-prop="rama-ready"]');
    const onRamaLoad = () => recomputePath();
    if (ramaImg && !ramaImg.complete) {
      ramaImg.addEventListener('load', onRamaLoad, { once: true });
    }

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const currentWidth = Math.round(container.getBoundingClientRect().width);
        const isPhone = typeof window !== 'undefined' && window.innerWidth < 768;
        // On mobile portrait, vertical scroll collapses/expands the URL bar without changing width;
        // skip recomputing mid-scroll so pinned ScrollTriggers never shift the SVG path.
        if (
          isPhone &&
          lastWidthRef.current > 0 &&
          Math.abs(currentWidth - lastWidthRef.current) < 2 &&
          metricsRef.current.totalLength > 0
        ) {
          return;
        }
        recomputePath();
      }, 150);
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        onResize();
      });
      ro.observe(container);
    }

    if (reducedMotion) {
      return () => {
        window.cancelAnimationFrame(rafId);
        ramaImg?.removeEventListener('load', onRamaLoad);
        window.clearTimeout(resizeTimer);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onResize);
        ro?.disconnect();
      };
    }

    const onScroll = () => {
      syncVisuals();
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const stop5El = container.querySelector<HTMLElement>('[data-waypoint-stop="5"]');
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        id: 'arrows-path-scroll',
        trigger: container,
        start: 'top top',
        endTrigger: stop5El ?? container,
        end: stop5El ? 'center 38%' : 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: () => {
          syncVisuals();
        },
      });
    }, container);

    return () => {
      window.cancelAnimationFrame(rafId);
      ramaImg?.removeEventListener('load', onRamaLoad);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      ctx.revert();
    };
  }, [containerRef, recomputePath, reducedMotion, syncVisuals]);

  const goldWidth = geometry.isMobile ? 4 : 5;
  const edgeWidth = goldWidth + 3; // 1.5px dark-brown casing on each side of gold path in light scenes

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <svg
        role="img"
        aria-label={COPY.pathOverlay.ariaLabel}
        width={geometry.width}
        height={geometry.height}
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        preserveAspectRatio="xMinYMin meet"
        style={{ width: `${geometry.width}px`, height: `${geometry.height}px` }}
        className="block overflow-visible"
      >
        <defs>
          <filter id={glowId} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#F4A21B" floodOpacity="0.65" />
          </filter>
          <clipPath id={lightClipId}>
            {geometry.lightBands.map((band, idx) => (
              <rect
                key={idx}
                x={0}
                y={band.y}
                width={geometry.width}
                height={band.height}
              />
            ))}
          </clipPath>
        </defs>

        {geometry.d && (
          <>
            {/* Visible dotted ahead guide at 35% opacity */}
            <path
              data-arrows-guide="true"
              d={geometry.d}
              fill="none"
              stroke="#C9972C"
              strokeOpacity="0.35"
              strokeWidth={geometry.isMobile ? 3 : 4}
              strokeDasharray="4 10"
              strokeLinecap="round"
            />
            {/* Thin 1.5px dark-brown edge ONLY in light scenes */}
            <path
              ref={brownEdgeRef}
              d={geometry.d}
              fill="none"
              stroke="#4A250E"
              strokeOpacity="0.88"
              strokeWidth={edgeWidth}
              strokeLinecap="round"
              clipPath={geometry.lightBands.length > 0 ? `url(#${lightClipId})` : undefined}
            />
            {/* Drawn warm gold path (5px desktop / 4px phone) with soft glow */}
            <path
              ref={pathRef}
              data-arrows-path="true"
              d={geometry.d}
              fill="none"
              stroke="#F4A21B"
              strokeWidth={goldWidth}
              strokeLinecap="round"
              filter={`url(#${glowId})`}
            />
          </>
        )}

        {/* Single unified glowing golden arrow bending along the path */}
        <g
          ref={tipRef}
          data-arrow-tip="true"
          opacity={0}
          style={{ filter: 'drop-shadow(0 0 8px rgba(244, 162, 27, 0.78))' }}
        >
          <path
            ref={arrowShaftEdgeRef}
            fill="none"
            stroke="#3B1D0A"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />
          <path
            ref={arrowShaftGoldRef}
            fill="none"
            stroke="#F4A21B"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            ref={arrowTailRef}
            d="M -2 -4 L 5 0 L -2 4"
            fill="none"
            stroke="#F4A21B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            ref={arrowHeadRef}
            d="M -20 -8.5 L 0 0 L -20 8.5 L -14 0 Z"
            fill="#F4A21B"
            stroke="#3B1D0A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
