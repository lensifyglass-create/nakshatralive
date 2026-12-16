import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEG2RAD, NAKSHATRAS, RASHIS } from '../nakshatraData';
import {
  ALL_CONSTELLATIONS,
  NAKSHATRA_CONSTELLATIONS,
  type ConstellationPattern,
} from '../constellations';

interface StarfieldBackdropProps {
  featuredNakId?: number | null;
  featuredColorMode?: 'gold' | 'live';
  starAnimation?: boolean;
  lowPowerMode?: boolean;
  screenKey?: string;
}

interface ActivePatternSlot {
  pattern: ConstellationPattern;
  isFeatured: boolean;
  cxRatio: number;
  cyRatio: number;
  boxScale: number;
  driftAmpX: number;
  driftAmpY: number;
  driftPeriodMs: number;
  driftPhase: number;
  rotationRad: number;
}

const STAR_HEX: Record<'white' | 'gold' | 'cyan', string> = {
  white: '255, 255, 255',
  gold: '255, 215, 0',
  cyan: '125, 249, 255',
};

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Desktop/Tablet anchor slots distributed cleanly around the edges and midground
const DESKTOP_SLOTS: Array<{
  cx: number;
  cy: number;
  scale: number;
  ampX: number;
  ampY: number;
  period: number;
  rot: number;
}> = [
  { cx: 0.12, cy: 0.18, scale: 165, ampX: 15, ampY: 12, period: 26000, rot: -0.14 },
  { cx: 0.88, cy: 0.19, scale: 175, ampX: 16, ampY: 14, period: 28500, rot: 0.18 },
  { cx: 0.15, cy: 0.56, scale: 160, ampX: 14, ampY: 16, period: 27000, rot: 0.12 },
  { cx: 0.85, cy: 0.54, scale: 165, ampX: 18, ampY: 11, period: 29500, rot: -0.16 },
  { cx: 0.22, cy: 0.86, scale: 155, ampX: 13, ampY: 15, period: 25500, rot: -0.09 },
  { cx: 0.78, cy: 0.85, scale: 160, ampX: 17, ampY: 12, period: 27800, rot: 0.11 },
  { cx: 0.5, cy: 0.72, scale: 150, ampX: 12, ampY: 13, period: 29000, rot: 0.07 },
  { cx: 0.34, cy: 0.34, scale: 140, ampX: 11, ampY: 14, period: 26800, rot: -0.12 },
  { cx: 0.67, cy: 0.36, scale: 145, ampX: 14, ampY: 11, period: 28200, rot: 0.15 },
];

// Mobile (< 640px) anchor slots (max 3 total patterns: 1 featured + 2 ambient)
const MOBILE_AMBIENT_SLOTS: Array<{
  cx: number;
  cy: number;
  scale: number;
  ampX: number;
  ampY: number;
  period: number;
  rot: number;
}> = [
  { cx: 0.18, cy: 0.66, scale: 132, ampX: 12, ampY: 14, period: 26500, rot: -0.12 },
  { cx: 0.82, cy: 0.82, scale: 135, ampX: 13, ampY: 11, period: 28500, rot: 0.14 },
];

export function StarfieldBackdrop({
  featuredNakId = null,
  featuredColorMode = 'live',
  starAnimation = true,
  lowPowerMode = false,
  screenKey = 'default',
}: StarfieldBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawInStartRef = useRef<number>(performance.now());
  const scrollYRef = useRef<number>(typeof window !== 'undefined' ? window.scrollY : 0);

  // Deterministic session seed generated once per app open using Web Crypto (zero Math.random)
  const sessionSeed = useMemo(() => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] & 0x7fffffff) || 1;
    }
    return (Date.now() & 0x7fffffff) || 1;
  }, []);

  // Restart 1.5s progressive line draw-in whenever featured constellation or screen changes
  useEffect(() => {
    drawInStartRef.current = performance.now();
  }, [featuredNakId, featuredColorMode, screenKey]);

  useEffect(() => {
    const onScroll = () => {
      scrollYRef.current = window.scrollY || 0;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const animateEnabled = starAnimation && !prefersReducedMotion;
    const maxTotalStars = 60;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, lowPowerMode ? 1.25 : 2);

    const buildActiveSlots = (vw: number): ActivePatternSlot[] => {
      const isMobile = vw < 640;
      const featuredPattern =
        (featuredNakId
          ? NAKSHATRA_CONSTELLATIONS.find((c) => c.index === featuredNakId)
          : null) || NAKSHATRA_CONSTELLATIONS[0];

      const slots: ActivePatternSlot[] = [
        {
          pattern: featuredPattern,
          isFeatured: true,
          cxRatio: 0.5,
          cyRatio: isMobile ? 0.24 : 0.27,
          boxScale: isMobile ? Math.min(260, vw * 0.72) : Math.min(350, vw * 0.34),
          driftAmpX: 15,
          driftAmpY: 11,
          driftPeriodMs: 27000,
          driftPhase: 0.4,
          rotationRad: 0,
        },
      ];

      let starBudgetUsed = featuredPattern.stars.length;

      const rotatedPool = seededShuffle(
        ALL_CONSTELLATIONS.filter((c) => c.id !== featuredPattern.id),
        sessionSeed
      );

      const ambientAnchors = isMobile ? MOBILE_AMBIENT_SLOTS : DESKTOP_SLOTS;
      const maxPatterns = isMobile ? 3 : 10;

      let anchorIdx = 0;
      for (const candidate of rotatedPool) {
        if (slots.length >= maxPatterns || anchorIdx >= ambientAnchors.length) break;
        if (starBudgetUsed + candidate.stars.length > maxTotalStars) continue;

        const anchor = ambientAnchors[anchorIdx];
        slots.push({
          pattern: candidate,
          isFeatured: false,
          cxRatio: anchor.cx,
          cyRatio: anchor.cy,
          boxScale: anchor.scale,
          driftAmpX: anchor.ampX,
          driftAmpY: anchor.ampY,
          driftPeriodMs: anchor.period,
          driftPhase: (anchorIdx * 1.37 + (sessionSeed % 7) * 0.3) % (Math.PI * 2),
          rotationRad: anchor.rot,
        });
        starBudgetUsed += candidate.stars.length;
        anchorIdx += 1;
      }

      return slots;
    };

    let activeSlots = buildActiveSlots(width);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, lowPowerMode ? 1.25 : 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      activeSlots = buildActiveSlots(width);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastFrameTime = 0;
    const minFrameInterval = lowPowerMode ? 34 : 16; // ~30fps in Low Power Mode, ~60fps standard

    const drawFrame = (nowMs: number) => {
      const elapsedSinceMount = animateEnabled ? nowMs : 2000;
      const speedFactor = lowPowerMode ? 0.5 : 1;
      const t = elapsedSinceMount * speedFactor;

      // 1. Deep Midnight Navy Gradient Background (#050A1F -> #0A1230)
      const bgGrad = ctx.createLinearGradient(0, 0, width * 0.35, height);
      bgGrad.addColorStop(0, '#050A1F');
      bgGrad.addColorStop(0.52, '#070E28');
      bgGrad.addColorStop(1, '#0A1230');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle deep cosmic radial vignette for readability
      const nebula = ctx.createRadialGradient(
        width * 0.5,
        height * 0.24,
        10,
        width * 0.5,
        height * 0.24,
        Math.max(width, height) * 0.52
      );
      if (featuredColorMode === 'gold') {
        nebula.addColorStop(0, 'rgba(255, 215, 0, 0.055)');
        nebula.addColorStop(0.55, 'rgba(125, 249, 255, 0.018)');
        nebula.addColorStop(1, 'rgba(5, 10, 31, 0)');
      } else {
        nebula.addColorStop(0, 'rgba(125, 249, 255, 0.05)');
        nebula.addColorStop(0.55, 'rgba(255, 215, 0, 0.02)');
        nebula.addColorStop(1, 'rgba(5, 10, 31, 0)');
      }
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, width, height);

      // Progressive line draw-in over 1.5s on screen open
      const drawElapsed = animateEnabled ? Math.max(0, nowMs - drawInStartRef.current) : 1500;
      const drawProgress = Math.min(1, drawElapsed / 1500);

      // Scroll parallax: background patterns move vertically 30% slower
      const parallaxShift = ((scrollYRef.current * 0.3) % Math.max(height, 700));

      // 2. Render Constellation Patterns (max opacity capped at <= 0.35)
      for (let sIdx = 0; sIdx < activeSlots.length; sIdx++) {
        const slot = activeSlots[sIdx];
        const { pattern, isFeatured } = slot;

        // 25s–30s slow sinusoidal drift (10-20px)
        const omega = (Math.PI * 2) / slot.driftPeriodMs;
        const driftX = animateEnabled ? Math.sin(t * omega + slot.driftPhase) * slot.driftAmpX : 0;
        const driftY = animateEnabled
          ? Math.cos(t * omega * 0.92 + slot.driftPhase) * slot.driftAmpY
          : 0;

        const baseCx = slot.cxRatio * width + driftX;
        let baseCy = slot.cyRatio * height + driftY;

        if (!isFeatured) {
          baseCy -= parallaxShift;
          if (baseCy < -160) baseCy += height + 260;
        } else {
          // Featured pattern gently follows scroll with mild 18% parallax clamp so it stays near center-top
          baseCy -= Math.min(90, scrollYRef.current * 0.18);
        }

        const cosR = Math.cos(slot.rotationRad);
        const sinR = Math.sin(slot.rotationRad);

        const projected = pattern.stars.map((st) => {
          const lx = (st.x - 0.5) * slot.boxScale;
          const ly = (st.y - 0.5) * slot.boxScale;
          return {
            x: baseCx + (lx * cosR - ly * sinR),
            y: baseCy + (lx * sinR + ly * cosR),
            color: st.color,
            size: st.size,
          };
        });

        // Draw connecting edges progressively over 1.5s
        const totalEdges = pattern.edges.length;
        const scaledEdges = drawProgress * totalEdges;

        ctx.lineCap = 'round';
        ctx.lineWidth = isFeatured ? 1.15 : 0.75;

        for (let eIdx = 0; eIdx < totalEdges; eIdx++) {
          const edgeProg = Math.max(0, Math.min(1, scaledEdges - eIdx));
          if (edgeProg <= 0) continue;

          const [aIdx, bIdx] = pattern.edges[eIdx];
          const pA = projected[aIdx];
          const pB = projected[bIdx];
          if (!pA || !pB) continue;

          const endX = pA.x + (pB.x - pA.x) * edgeProg;
          const endY = pA.y + (pB.y - pA.y) * edgeProg;

          if (isFeatured) {
            ctx.strokeStyle =
              featuredColorMode === 'gold'
                ? 'rgba(255, 215, 0, 0.30)'
                : 'rgba(125, 249, 255, 0.28)';
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
          }

          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }

        // Draw stars with staggered individual twinkle + 3s main-star pulse
        for (let stIdx = 0; stIdx < projected.length; stIdx++) {
          const pt = projected[stIdx];
          const isMain = stIdx === pattern.mainStarIndex;

          const starAlphaCap = isFeatured ? 0.35 : 0.31;
          const twinklePhase = sIdx * 1.9 + stIdx * 2.3;
          const twinkleWave = animateEnabled
            ? 0.72 + 0.28 * Math.sin((t / 1000) * 1.45 + twinklePhase)
            : 0.9;

          let starColorKey = pt.color;
          if (isFeatured && isMain) {
            starColorKey = featuredColorMode === 'gold' ? 'gold' : 'cyan';
          }

          const rgb = STAR_HEX[starColorKey];

          if (isMain) {
            // 3-second soft size & halo pulse on primary star
            const pulse3s = animateEnabled
              ? 0.5 + 0.5 * Math.sin((t / 3000) * Math.PI * 2 + sIdx)
              : 0.5;
            const radius = (isFeatured ? 3.2 : 2.1) + pulse3s * (isFeatured ? 1.5 : 0.9);
            const haloRadius = radius * (isFeatured ? 5.2 : 4.0);

            const halo = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, haloRadius);
            halo.addColorStop(0, `rgba(${rgb}, ${starAlphaCap.toFixed(3)})`);
            halo.addColorStop(0.45, `rgba(${rgb}, ${(starAlphaCap * 0.42).toFixed(3)})`);
            halo.addColorStop(1, `rgba(${rgb}, 0)`);

            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, haloRadius, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(${rgb}, ${starAlphaCap.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const radius = (isFeatured ? 1.7 : 1.15) * (pt.size / 2);
            const alpha = Math.min(starAlphaCap, starAlphaCap * twinkleWave);
            ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 3. Subtle 1-second diagonal shooting star every 12 seconds (disabled in Low Power Mode or Animation OFF)
      if (animateEnabled && !lowPowerMode) {
        const cycleMs = 12000;
        const cycleIdx = Math.floor(nowMs / cycleMs);
        const phaseMs = nowMs % cycleMs;
        if (phaseMs >= 0 && phaseMs <= 1000) {
          const p = phaseMs / 1000;
          const startX = width * (0.18 + ((cycleIdx * 0.29) % 0.58));
          const startY = height * (0.06 + ((cycleIdx * 0.17) % 0.22));
          const travel = Math.min(260, width * 0.36);
          const headX = startX + travel * p;
          const headY = startY + travel * 0.48 * p;
          const tailLen = 58 * Math.sin(p * Math.PI);
          const tailX = headX - tailLen;
          const tailY = headY - tailLen * 0.48;
          const fade = Math.sin(p * Math.PI) * 0.34;

          const meteorGrad = ctx.createLinearGradient(tailX, tailY, headX, headY);
          meteorGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          meteorGrad.addColorStop(0.7, 'rgba(125, 249, 255, 0.22)');
          meteorGrad.addColorStop(1, `rgba(255, 215, 0, ${fade.toFixed(3)})`);

          ctx.strokeStyle = meteorGrad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(headX, headY);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${fade.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(headX, headY, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (!animateEnabled) {
      drawFrame(performance.now());
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const loop = (nowMs: number) => {
      if (nowMs - lastFrameTime >= minFrameInterval) {
        lastFrameTime = nowMs;
        drawFrame(nowMs);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [featuredNakId, featuredColorMode, starAnimation, lowPowerMode, sessionSeed]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}

export function NakshatraWheel({
  liveNakId,
  janmaNakId,
  selectedSectorId,
  onSelectSector,
  siderealMoonDeg,
}: {
  liveNakId: number;
  janmaNakId: number;
  selectedSectorId: number;
  onSelectSector: (id: number) => void;
  siderealMoonDeg: number;
}) {
  const cx = 240;
  const cy = 240;
  const outerR = 224;
  const innerR = 142;
  const labelR = 186;
  const degreeStep = 360 / 27;

  const polarToCartesian = (r: number, angleDeg: number) => {
    const rad = (angleDeg - 90) * DEG2RAD;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeSector = (startAngle: number, endAngle: number) => {
    const p1 = polarToCartesian(outerR, startAngle);
    const p2 = polarToCartesian(outerR, endAngle);
    const p3 = polarToCartesian(innerR, endAngle);
    const p4 = polarToCartesian(innerR, startAngle);
    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  };

  const transitNeedle = polarToCartesian(outerR + 8, siderealMoonDeg);

  return (
    <div className="relative mx-auto flex items-center justify-center w-full max-w-[440px] aspect-square select-none">
      <div
        aria-hidden="true"
        className="absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(255,215,0,0.28)_0%,rgba(212,175,55,0.12)_35%,rgba(0,229,255,0.06)_56%,transparent_75%)] blur-2xl pointer-events-none"
      />

      <svg
        viewBox="0 0 480 480"
        className="w-full h-full animate-slow-orbit overflow-visible"
        role="img"
        aria-label="Circular 27-Sector Nakshatra Orbital Map"
      >
        <defs>
          <radialGradient id="goldSectorGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFD700" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.18" />
          </radialGradient>
          <radialGradient id="cyanSectorGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.14" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r={outerR + 10} fill="none" stroke="rgba(212,175,55,0.2)" strokeWidth="1" strokeDasharray="3 5" />
        <circle cx={cx} cy={cy} r={outerR + 2} fill="none" stroke="rgba(212,175,55,0.3)" strokeWidth="0.75" />
        <circle cx={cx} cy={cy} r={innerR - 6} fill="none" stroke="rgba(0,229,255,0.22)" strokeWidth="1" />

        {NAKSHATRAS.map((nak, idx) => {
          const start = idx * degreeStep;
          const end = (idx + 1) * degreeStep;
          const mid = start + degreeStep / 2;
          const isLive = nak.id === liveNakId;
          const isJanma = nak.id === janmaNakId;
          const isSelected = nak.id === selectedSectorId;

          let fill = 'rgba(11, 18, 38, 0.78)';
          let stroke = 'rgba(212, 175, 55, 0.24)';
          let strokeWidth = 0.85;
          let textFill = 'rgba(245, 242, 235, 0.72)';

          if (isJanma) {
            fill = 'url(#goldSectorGlow)';
            stroke = '#FFD700';
            strokeWidth = 1.7;
            textFill = '#FFD700';
          }
          if (isLive) {
            fill = 'url(#cyanSectorGlow)';
            stroke = '#00E5FF';
            strokeWidth = 1.9;
            textFill = '#00E5FF';
          }
          if (isSelected && !isLive && !isJanma) {
            fill = 'rgba(212, 175, 55, 0.18)';
            stroke = '#D4AF37';
            strokeWidth = 1.4;
            textFill = '#F5F2EB';
          }

          const lp = polarToCartesian(labelR, mid);
          const numP = polarToCartesian(innerR + 14, mid);

          return (
            <g
              key={nak.id}
              onClick={() => onSelectSector(nak.id)}
              className="cursor-pointer transition-opacity duration-200 hover:opacity-100"
            >
              <path
                d={describeSector(start, end)}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
              <text
                x={numP.x}
                y={numP.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="8.5"
                fontWeight="600"
                fill={isLive ? '#00E5FF' : isJanma ? '#FFD700' : 'rgba(212,175,55,0.68)'}
                transform={`rotate(${mid}, ${numP.x}, ${numP.y})`}
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {nak.id}
              </text>
              <text
                x={lp.x}
                y={lp.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="7.8"
                fontWeight={isLive || isJanma ? '700' : '500'}
                fill={textFill}
                transform={`rotate(${mid > 90 && mid < 270 ? mid + 180 : mid}, ${lp.x}, ${lp.y})`}
              >
                {nak.name.length > 10 ? nak.name.slice(0, 9) + '.' : nak.name}
              </text>
            </g>
          );
        })}

        <circle
          cx={transitNeedle.x}
          cy={transitNeedle.y}
          r="5.5"
          fill="#00E5FF"
          stroke="#050A1F"
          strokeWidth="1.5"
        />
      </svg>

      {/* Center Big Luminous Golden Moon */}
      <div className="absolute w-[45%] h-[45%] rounded-full flex items-center justify-center pointer-events-none">
        <div className="relative w-full h-full rounded-full overflow-hidden border border-[#FFD700]/55 shadow-[0_0_65px_rgba(255,215,0,0.5),inset_0_0_26px_rgba(255,215,0,0.3)] bg-[#050A1F]">
          <img
            src="/src/assets/images/golden_lunar_surface_1797062786992.jpg"
            alt="Luminous Golden Moon Surface"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-[1.05] brightness-105 contrast-105 animate-slow-counter-orbit"
          />
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_30%,rgba(255,215,0,0.2),transparent_55%,rgba(5,10,31,0.52)_100%)]" />
        </div>
      </div>
    </div>
  );
}

export function ProgressRing108({
  completed,
  total = 108,
  size = 86,
  strokeWidth = 7,
}: {
  completed: number;
  total?: number;
  size?: number;
  strokeWidth?: number;
}) {
  const pct = Math.min(100, (completed / total) * 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(212, 175, 55, 0.16)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#ringGoldGrad)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
        <defs>
          <linearGradient id="ringGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#FFD700" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono-tech text-xs font-semibold text-[#FFD700] leading-none">
          {Math.round(pct)}%
        </span>
        <span className="font-mono-tech text-[10px] text-[#F5F2EB]/60 mt-1 leading-none">
          {completed}/{total}
        </span>
      </div>
    </div>
  );
}

export function VedicKundliSvg({
  lagnaRashiNum,
  moonRashiNum,
  sunRashiNum,
  transitMoonRashiNum,
}: {
  lagnaRashiNum: number;
  moonRashiNum: number;
  sunRashiNum: number;
  transitMoonRashiNum: number;
}) {
  const houseCoords: Record<number, { x: number; y: number }> = {
    1: { x: 180, y: 84 },
    2: { x: 96, y: 42 },
    3: { x: 42, y: 96 },
    4: { x: 84, y: 180 },
    5: { x: 42, y: 264 },
    6: { x: 96, y: 318 },
    7: { x: 180, y: 276 },
    8: { x: 264, y: 318 },
    9: { x: 318, y: 264 },
    10: { x: 276, y: 180 },
    11: { x: 318, y: 96 },
    12: { x: 264, y: 42 },
  };

  const houses = Array.from({ length: 12 }, (_, idx) => {
    const houseNum = idx + 1;
    const rashiNum = ((lagnaRashiNum - 1 + idx) % 12) + 1;
    const markers: { label: string; color: string }[] = [];
    if (houseNum === 1) markers.push({ label: 'Asc', color: '#D4AF37' });
    if (rashiNum === moonRashiNum) markers.push({ label: 'Mo', color: '#FFD700' });
    if (rashiNum === sunRashiNum) markers.push({ label: 'Su', color: '#F59E0B' });
    if (rashiNum === transitMoonRashiNum) markers.push({ label: 'Tr-Mo', color: '#00E5FF' });
    return { houseNum, rashiNum, markers, ...houseCoords[houseNum] };
  });

  return (
    <svg viewBox="0 0 360 360" className="w-full max-w-[360px] mx-auto" role="img" aria-label="Vedic Diamond Kundli Chart">
      <rect x="8" y="8" width="344" height="344" rx="14" fill="rgba(11,18,38,0.85)" stroke="rgba(212,175,55,0.45)" strokeWidth="1.5" />
      <line x1="8" y1="8" x2="352" y2="352" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
      <line x1="352" y1="8" x2="8" y2="352" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
      <polygon points="180,8 352,180 180,352 8,180" fill="none" stroke="rgba(212,175,55,0.42)" strokeWidth="1.2" />

      {houses.map((h) => (
        <g key={h.houseNum}>
          <text
            x={h.x}
            y={h.y - 11}
            textAnchor="middle"
            fontSize="10"
            fill="rgba(245,242,235,0.45)"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {RASHIS[h.rashiNum - 1].name.slice(0, 3)} ({h.rashiNum})
          </text>
          <text
            x={h.x}
            y={h.y + 8}
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="700"
            fill={h.markers.some((m) => m.label === 'Tr-Mo') ? '#00E5FF' : '#FFD700'}
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {h.markers.map((m) => m.label).join(' · ') || '—'}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function SynastryWheel({
  userNakId,
  partnerNakId,
  userSiderealDeg,
  partnerSiderealDeg,
  liveSiderealDeg,
  userName,
  partnerName,
  overallScore,
  selectedSectorId,
  onSelectSector,
  revealKey,
}: {
  userNakId: number;
  partnerNakId: number;
  userSiderealDeg: number;
  partnerSiderealDeg: number;
  liveSiderealDeg: number;
  userName: string;
  partnerName: string;
  overallScore: number;
  selectedSectorId?: number;
  onSelectSector?: (id: number) => void;
  revealKey?: string;
}) {
  const cx = 180;
  const cy = 180;
  const outerR = 164;
  const innerR = 114;
  const gaugeR = 76;
  const gaugeCircumference = 2 * Math.PI * gaugeR;
  const degreeStep = 360 / 27;

  const [animatedScore, setAnimatedScore] = useState<number>(0);
  const [isRevealing, setIsRevealing] = useState<boolean>(true);
  const triggerKey = revealKey ?? `${userNakId}-${partnerNakId}-${overallScore}`;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setAnimatedScore(overallScore);
      setIsRevealing(false);
      return;
    }

    setIsRevealing(true);
    setAnimatedScore(0);
    let rafId = 0;
    const durationMs = 1100;
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(overallScore * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setAnimatedScore(overallScore);
        window.setTimeout(() => setIsRevealing(false), 350);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerKey, overallScore]);

  const p2c = (r: number, deg: number) => {
    const rad = (deg - 90) * DEG2RAD;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const sectorPath = (start: number, end: number) => {
    const p1 = p2c(outerR, start);
    const p2 = p2c(outerR, end);
    const p3 = p2c(innerR, end);
    const p4 = p2c(innerR, start);
    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${outerR} ${outerR} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} L ${p3.x.toFixed(1)} ${p3.y.toFixed(1)} A ${innerR} ${innerR} 0 0 0 ${p4.x.toFixed(1)} ${p4.y.toFixed(1)} Z`;
  };

  const userPt = p2c(innerR - 6, userSiderealDeg);
  const partnerPt = p2c(innerR - 6, partnerSiderealDeg);
  const livePt = p2c(outerR + 6, liveSiderealDeg);
  const clampedScore = Math.max(0, Math.min(100, animatedScore));
  const gaugeOffset = gaugeCircumference * (1 - clampedScore / 100);
  const displayScoreInt = Math.round(clampedScore);

  return (
    <div className="relative w-full max-w-[340px] mx-auto">
      <div
        key={`halo-${triggerKey}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(255,215,0,0.32)_0%,rgba(212,175,55,0.12)_48%,transparent_74%)] blur-xl animate-gold-halo"
      />

      <svg viewBox="0 0 360 360" className="relative w-full h-auto select-none" role="img" aria-label="27-Nakshatra Dual Synastry Wheel">
        <defs>
          <linearGradient id="synChordGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFD700" />
            <stop offset="100%" stopColor="#00E5FF" />
          </linearGradient>
          <linearGradient id="synScoreGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="50%" stopColor="#FFD700" />
            <stop offset="100%" stopColor="#D4AF37" />
          </linearGradient>
          <radialGradient id="synCenterGoldAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255,215,0,0.28)" />
            <stop offset="65%" stopColor="rgba(212,175,55,0.09)" />
            <stop offset="100%" stopColor="rgba(11,18,38,0)" />
          </radialGradient>
          <filter id="synGoldGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <circle cx={cx} cy={cy} r={outerR + 6} fill="none" stroke="rgba(212,175,55,0.18)" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx={cx} cy={cy} r={innerR - 6} fill="rgba(11,18,38,0.88)" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={gaugeR + 10} fill="url(#synCenterGoldAura)" opacity={isRevealing ? 1 : 0.7} />

        {NAKSHATRAS.map((nak, idx) => {
          const start = idx * degreeStep;
          const end = (idx + 1) * degreeStep;
          const mid = start + degreeStep / 2;
          const isUser = nak.id === userNakId;
          const isPartner = nak.id === partnerNakId;
          const isSelected = selectedSectorId === nak.id;
          const isBoth = isUser && isPartner;

          let fill = 'rgba(11,18,38,0.82)';
          let stroke = 'rgba(212,175,55,0.18)';
          let textFill = 'rgba(245,242,235,0.5)';

          if (isBoth) {
            fill = 'rgba(255,215,0,0.34)';
            stroke = '#FFD700';
            textFill = '#FFD700';
          } else if (isUser) {
            fill = 'rgba(212,175,55,0.28)';
            stroke = '#FFD700';
            textFill = '#FFD700';
          } else if (isPartner) {
            fill = 'rgba(0,229,255,0.24)';
            stroke = '#00E5FF';
            textFill = '#00E5FF';
          } else if (isSelected) {
            fill = 'rgba(245,242,235,0.16)';
            stroke = '#F5F2EB';
            textFill = '#F5F2EB';
          }

          const tp = p2c((outerR + innerR) / 2, mid);
          return (
            <g
              key={nak.id}
              onClick={onSelectSector ? () => onSelectSector(nak.id) : undefined}
              className={onSelectSector ? 'cursor-pointer hover:opacity-90 transition-opacity' : undefined}
              role={onSelectSector ? 'button' : undefined}
              tabIndex={onSelectSector ? 0 : undefined}
              aria-label={onSelectSector ? `${nak.id}. ${nak.name}` : undefined}
              onKeyDown={
                onSelectSector
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSector(nak.id);
                      }
                    }
                  : undefined
              }
            >
              <title>{`${nak.id}. ${nak.name} (${nak.planet})`}</title>
              <path
                d={sectorPath(start, end)}
                fill={fill}
                stroke={isSelected ? '#F5F2EB' : stroke}
                strokeWidth={isSelected ? 2 : isUser || isPartner ? 1.5 : 0.7}
              />
              <text
                x={tp.x}
                y={tp.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="7.5"
                fontWeight={isUser || isPartner || isSelected ? '700' : '500'}
                fill={textFill}
                style={{ fontFamily: 'var(--font-mono)', pointerEvents: 'none' }}
              >
                {nak.id}
              </text>
            </g>
          );
        })}

        <line
          x1={userPt.x}
          y1={userPt.y}
          x2={partnerPt.x}
          y2={partnerPt.y}
          stroke="url(#synChordGrad)"
          strokeWidth="2.2"
          strokeDasharray={userNakId === partnerNakId ? undefined : '4 3'}
          opacity="0.88"
        />

        <circle cx={userPt.x} cy={userPt.y} r="6" fill="#FFD700" stroke="#050A1F" strokeWidth="1.5" />
        <circle cx={partnerPt.x} cy={partnerPt.y} r="6" fill="#00E5FF" stroke="#050A1F" strokeWidth="1.5" />
        <circle cx={livePt.x} cy={livePt.y} r="4.5" fill="#F5F2EB" stroke="#00E5FF" strokeWidth="1.5" />

        {/* Gold Compatibility Score Gauge Ring */}
        <circle
          cx={cx}
          cy={cy}
          r={gaugeR}
          fill="rgba(5,10,31,0.72)"
          stroke="rgba(212,175,55,0.16)"
          strokeWidth="5"
        />
        <circle
          cx={cx}
          cy={cy}
          r={gaugeR}
          fill="none"
          stroke="url(#synScoreGoldGrad)"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={gaugeCircumference}
          strokeDashoffset={gaugeOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
          filter="url(#synGoldGlow)"
        />

        <text x={cx} y={cy - 22} textAnchor="middle" fontSize="9.5" fill="rgba(255,215,0,0.78)" style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.08em' }}>
          TARA SYNC
        </text>
        <text
          x={cx}
          y={cy + 10}
          textAnchor="middle"
          fontSize="33"
          fontWeight="700"
          fill="#FFD700"
          filter={isRevealing ? 'url(#synGoldGlow)' : undefined}
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          {displayScoreInt}%
        </text>
        <text x={cx} y={cy + 31} textAnchor="middle" fontSize="9.5" fill="#00E5FF">
          {userName.slice(0, 10)} ↔ {partnerName.slice(0, 10)}
        </text>
      </svg>
    </div>
  );
}
