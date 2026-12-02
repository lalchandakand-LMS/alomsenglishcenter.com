import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

interface StarSpec {
  id: number;
  leftPct: number;
  topPct: number;
  sizePx: number;
  baseOpacity: number;
  durationSec: number;
  delaySec: number;
  driftX: number;
  driftY: number;
  tint: string;
}

const STAR_TINTS = ['#FFFFFF', '#FFFFFF', '#BAE6FD', '#FEF3C7', '#A7F3D0'];

function buildStarField(count: number): StarSpec[] {
  const stars: StarSpec[] = [];
  for (let i = 0; i < count; i += 1) {
    const seed = (i * 9301 + 49297) % 233280;
    const r1 = seed / 233280;
    const r2 = ((i * 7331 + 19417) % 233280) / 233280;
    const r3 = ((i * 5297 + 31873) % 233280) / 233280;
    stars.push({
      id: i,
      leftPct: Math.round(r1 * 1000) / 10,
      topPct: Math.round(r2 * 1000) / 10,
      sizePx: i % 9 === 0 ? 3.5 : i % 4 === 0 ? 2.5 : 1.5,
      baseOpacity: 0.25 + r3 * 0.65,
      durationSec: 2.2 + (i % 7) * 0.7,
      delaySec: (i % 5) * 0.45,
      driftX: ((i % 3) - 1) * 5,
      driftY: (((i + 1) % 3) - 1) * 4,
      tint: STAR_TINTS[i % STAR_TINTS.length],
    });
  }
  return stars;
}

const HERO_STARS = buildStarField(36);

export function CosmicStarfieldCanvas({
  variant = 'hero',
  enabled = true,
}: {
  variant?: 'hero' | 'section';
  enabled?: boolean;
}) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  if (!enabled) return null;

  const stars = variant === 'hero' ? HERO_STARS : HERO_STARS.slice(0, 18);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      {stars.map((star) => (
        <motion.span
          key={star.id}
          style={{
            left: `${star.leftPct}%`,
            top: `${star.topPct}%`,
            width: `${star.sizePx}px`,
            height: `${star.sizePx}px`,
            backgroundColor: star.tint,
            boxShadow: star.sizePx >= 3 ? `0 0 8px ${star.tint}` : undefined,
          }}
          className="absolute rounded-full"
          initial={{ opacity: star.baseOpacity, scale: 0.9 }}
          animate={
            reducedMotion
              ? { opacity: star.baseOpacity }
              : {
                  opacity: [
                    star.baseOpacity * 0.3,
                    Math.min(1, star.baseOpacity + 0.35),
                    star.baseOpacity * 0.3,
                  ],
                  scale: [0.85, 1.35, 0.85],
                  x: [0, star.driftX, 0],
                  y: [0, star.driftY, 0],
                }
          }
          transition={{
            duration: star.durationSec,
            delay: star.delaySec,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}

      {!reducedMotion && variant === 'hero' && (
        <motion.div
          initial={{ x: '-15%', y: '10%', opacity: 0 }}
          animate={{
            x: ['-15%', '120%'],
            y: ['12%', '46%'],
            opacity: [0, 0.85, 0],
          }}
          transition={{
            duration: 4.5,
            repeat: Infinity,
            repeatDelay: 7,
            ease: 'easeOut',
          }}
          className="absolute w-32 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white rotate-[14deg]"
        />
      )}
    </div>
  );
}

export function CornerSparkles({
  color = 'emerald',
  size = 24,
}: {
  color?: string;
  size?: number;
}) {
  const isHex = color.startsWith('#');
  const tint = isHex
    ? 'opacity-70'
    : color === 'amber'
      ? 'text-amber-300/70'
      : color === 'sky'
        ? 'text-sky-300/70'
        : 'text-emerald-300/70';
  const inlineColor = isHex ? { color } : undefined;
  const primarySize = Math.max(16, Math.round(size * 0.65));
  const secondarySize = Math.max(12, Math.round(size * 0.42));

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      <svg
        width={primarySize}
        height={primarySize}
        style={inlineColor}
        className={`absolute top-5 right-7 ${tint} aec-star-twinkle`}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
      </svg>
      <svg
        width={secondarySize}
        height={secondarySize}
        style={{ ...inlineColor, animationDelay: '1.3s' }}
        className={`absolute bottom-7 left-7 ${tint} aec-star-twinkle`}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
      </svg>
    </div>
  );
}

export interface HeroRisingSunProps {
  enabled: boolean;
  coreColor: string;
  horizonColor: string;
  speedSec: number;
  intensityPercent: number;
  opacityScale: number;
  sizePx: number;
  animated: boolean;
  compact?: boolean;
}

export function HeroRisingSunLayer({
  enabled,
  coreColor,
  horizonColor,
  speedSec,
  intensityPercent,
  opacityScale,
  sizePx,
  animated,
  compact = false,
}: HeroRisingSunProps) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  if (!enabled) {
    return (
      <div
        aria-hidden="true"
        data-testid={compact ? 'hero-rising-sun-preview' : 'hero-rising-sun'}
        data-sun-enabled="false"
        data-sun-speed={String(speedSec)}
        data-sun-color={coreColor}
        data-sun-horizon={horizonColor}
        data-sun-intensity={String(intensityPercent)}
        className="hidden"
      />
    );
  }

  const effectiveSize = compact ? Math.round(sizePx * 0.34) : sizePx;
  const effectiveSpeed = compact ? Math.max(6, Math.round(speedSec * 0.45)) : speedSec;
  const shouldAnimate = animated && !reducedMotion;

  return (
    <div
      aria-hidden="true"
      data-testid={compact ? 'hero-rising-sun-preview' : 'hero-rising-sun'}
      data-sun-enabled="true"
      data-sun-speed={String(speedSec)}
      data-sun-color={coreColor}
      data-sun-horizon={horizonColor}
      data-sun-intensity={String(intensityPercent)}
      data-sun-size={String(sizePx)}
      style={{ opacity: opacityScale }}
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Wide atmospheric horizon dome */}
      <div
        className={shouldAnimate ? 'aec-horizon-arc absolute left-1/2 bottom-[-16%] w-[155%] h-[78%] rounded-[100%] blur-2xl' : 'absolute left-1/2 -translate-x-1/2 bottom-[-16%] w-[155%] h-[78%] rounded-[100%] blur-2xl'}
        style={{
          background: `radial-gradient(64% 88% at 50% 94%, ${horizonColor}75 0%, ${coreColor}44 32%, ${horizonColor}1a 56%, transparent 78%)`,
        }}
      />

      {/* Slowly rising luminous solar disc + soft rotating corona rays */}
      <div
        className="aec-hero-sun-disc absolute left-1/2"
        style={{
          bottom: compact ? '-16%' : '-48px',
          width: `${effectiveSize}px`,
          height: `${effectiveSize}px`,
          transform: shouldAnimate ? undefined : 'translate3d(-50%, 8%, 0)',
          animation: shouldAnimate
            ? `aec-hero-sun-rise ${effectiveSpeed}s ease-in-out infinite`
            : undefined,
          willChange: shouldAnimate ? 'transform, opacity' : undefined,
        }}
      >
        {/* Outer corona halo */}
        <div
          className="absolute -inset-16 rounded-full blur-3xl"
          style={{
            background: `radial-gradient(circle, ${coreColor}aa 0%, ${horizonColor}55 46%, transparent 76%)`,
          }}
        />

        {/* Rotating subtle solar rays */}
        <div
          className="aec-hero-sun-rays absolute left-1/2 top-1/2 rounded-full blur-md"
          style={{
            width: `${Math.round(effectiveSize * 1.5)}px`,
            height: `${Math.round(effectiveSize * 1.5)}px`,
            marginTop: `${-Math.round((effectiveSize * 1.5) / 2)}px`,
            transform: shouldAnimate ? undefined : 'translate3d(-50%, 0, 0)',
            background: `conic-gradient(from 0deg, transparent 0deg, ${coreColor}38 16deg, transparent 36deg, ${horizonColor}2c 62deg, transparent 90deg, ${coreColor}38 124deg, transparent 156deg, ${horizonColor}2a 192deg, transparent 228deg, ${coreColor}38 268deg, transparent 304deg, ${horizonColor}2a 332deg, transparent 360deg)`,
            animation: shouldAnimate
              ? `aec-hero-sun-rays ${Math.max(24, effectiveSpeed * 2.2)}s linear infinite`
              : undefined,
            maskImage: 'radial-gradient(circle, rgba(0,0,0,0.95) 28%, transparent 74%)',
            WebkitMaskImage: 'radial-gradient(circle, rgba(0,0,0,0.95) 28%, transparent 74%)',
          }}
        />

        {/* Core glowing solar sphere */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(circle at 50% 38%, #FFFBEB 0%, ${coreColor}F5 38%, ${horizonColor}D4 74%, ${horizonColor}1c 100%)`,
            boxShadow: `0 0 ${Math.round(effectiveSize * 0.3)}px ${coreColor}99, 0 0 ${Math.round(effectiveSize * 0.6)}px ${horizonColor}66`,
          }}
        />
      </div>

      {/* Bottom horizon curve & seamless dark blend */}
      <div
        className="absolute inset-x-0 bottom-0 h-16 sm:h-20"
        style={{
          background: `linear-gradient(to top, rgba(0,0,0,0.92) 0%, ${horizonColor}22 48%, transparent 100%)`,
        }}
      />
      <div
        className="absolute inset-x-[4%] bottom-0 h-[1.5px] opacity-75"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${horizonColor}bb 22%, ${coreColor}ff 50%, ${horizonColor}bb 78%, transparent 100%)`,
        }}
      />
    </div>
  );
}

