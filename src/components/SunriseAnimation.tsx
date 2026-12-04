import type { SiteSettings, SunriseScene } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';

interface SunriseAnimationProps {
  settings: SiteSettings;
}

/**
 * Renders the configured sun as a transparent overlay INSIDE the existing dark
 * hero. It deliberately does not create a sky panel or alter the hero background.
 */
export function SunriseAnimation({ settings }: SunriseAnimationProps) {
  const scenes = settings.sunriseScenes ?? SEED_SITE_SETTINGS.sunriseScenes ?? [];
  const scene =
    scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active) ||
    scenes.find((item) => item.active);
  if (!scene) return null;

  const sunSize = Math.max(24, Math.min(360, scene.sunSize || 118));
  const duration = Math.max(1, Math.min(60, scene.durationSeconds || 7));
  const delay = Math.max(0, Math.min(30, scene.delaySeconds || 0));
  const distance = Math.max(0, Math.min(500, scene.sunRiseDistance || 150));
  const glow = Math.max(0, Math.min(100, scene.glowIntensity || 0));
  const animationName = `aec-sunrise-${scene.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const sunX = Math.max(5, Math.min(95, scene.sunPositionX || 50));

  return (
    <div
      aria-label="Sunrise animation"
      role="img"
      className="aec-sunrise-live pointer-events-none relative z-0 mx-auto w-full overflow-hidden"
      style={{ height: `${Math.max(150, sunSize + 24)}px` }}
      data-testid="homepage-sunrise-animation"
    >
      <style>{`
        @keyframes ${animationName} {
          0% { transform: translate(-50%, ${distance}px); opacity: .04; }
          72% { opacity: 1; }
          100% { transform: translate(-50%, 0); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-sunrise-motion="${scene.id}"] {
            animation: none !important;
            transform: translate(-50%, 0) !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      {/* Soft atmospheric glow stays transparent so the original dark background shows through. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0"
        style={{
          height: '58%',
          background: `radial-gradient(ellipse at ${sunX}% 100%, ${scene.glowColor}30 0%, ${scene.glowColor}12 24%, transparent 68%)`,
          opacity: Math.max(0.08, glow / 100),
        }}
      />

      <div
        aria-hidden="true"
        className="absolute rounded-full"
        data-sunrise-motion={scene.id}
        style={{
          width: sunSize,
          height: sunSize,
          left: `${sunX}%`,
          bottom: 0,
          background: `radial-gradient(circle at 35% 28%, #FFFCEB 0%, #FFE9A6 20%, ${scene.glowColor} 58%, #F97316 100%)`,
          boxShadow: `0 0 ${Math.round(sunSize * glow / 45)}px ${Math.round(sunSize * glow / 90)}px ${scene.glowColor}88, 0 0 ${Math.round(sunSize * glow / 18)}px ${scene.glowColor}44`,
          animation: `${animationName} ${duration}s ${scene.easing || 'ease-out'} ${delay}s infinite both`,
          opacity: 0,
          willChange: 'transform, opacity',
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${scene.horizonColor}88, transparent)` }}
      />
    </div>
  );
}

export function getActiveSunriseScene(settings: SiteSettings): SunriseScene | undefined {
  const scenes = settings.sunriseScenes || [];
  return (
    scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active) ||
    scenes.find((item) => item.active)
  );
}
