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

// Denser star field for the dark hero while keeping the animation lightweight.
const HERO_STARS = buildStarField(300);

export function CosmicStarfieldCanvas({
  variant = 'hero',
  enabled = true,
  starCount,
}: {
  variant?: 'hero' | 'section';
  enabled?: boolean;
  starCount?: number;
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

  const defaultCount = variant === 'hero' ? 90 : 42;
  const requestedCount = Number.isFinite(starCount) ? Number(starCount) : defaultCount;
  const count = Math.max(0, Math.min(HERO_STARS.length, Math.round(requestedCount)));
  const stars = HERO_STARS.slice(0, count);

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

export function CornerSparkles({ color = 'emerald' }: { color?: 'emerald' | 'amber' | 'sky' }) {
  const tint =
    color === 'amber'
      ? 'text-amber-300/70'
      : color === 'sky'
        ? 'text-sky-300/70'
        : 'text-emerald-300/70';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      <svg className={`w-6 h-6 absolute top-5 right-7 ${tint} aec-star-twinkle`} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
      </svg>
      <svg className={`w-4 h-4 absolute bottom-7 left-7 ${tint} aec-star-twinkle`} style={{ animationDelay: '1.3s' }} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
      </svg>
    </div>
  );
}
