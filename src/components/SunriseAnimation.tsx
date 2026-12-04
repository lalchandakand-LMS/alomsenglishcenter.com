import type { SiteSettings, SunriseScene } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';

interface SunriseAnimationProps {
  settings: SiteSettings;
}

/**
 * Renders a slow, restrained sunrise inside the existing dark hero.
 * The scene is layered behind hero copy and above the starfield background.
 */
export function SunriseAnimation({ settings }: SunriseAnimationProps) {
  const scenes = settings.sunriseScenes ?? [];
  const scene =
    scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active) ||
    scenes.find((item) => item.active) ||
    SEED_SITE_SETTINGS.sunriseScenes?.find((item) => item.active);

  if (!scene) return null;

  const sunSize = Math.max(120, Math.min(420, Math.round((scene.sunSize || 118) * 1.55)));
  // Keep the movement deliberately slow, even when an older scene uses a short duration.
  const duration = Math.max(14, Math.min(90, (scene.durationSeconds || 7) * 2.2));
  const delay = Math.max(0, Math.min(30, scene.delaySeconds || 0));
  // A shorter travel distance prevents the sun from climbing too far above the headline.
  const distance = Math.max(80, Math.min(170, Math.round((scene.sunRiseDistance || 130) * 0.65)));
  const glow = Math.max(0, Math.min(100, scene.glowIntensity || 0));
  const animationName = `aec-sunrise-${scene.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const sunX = Math.max(5, Math.min(95, scene.sunPositionX || 50));
  const horizonHeight = Math.max(8, Math.min(80, scene.horizonHeight || 22));
  const repeatCount = scene.repeatMode === 'loop' ? 'infinite' : '1';

  return (
    <div
      aria-label="Sunrise animation"
      role="img"
      className="aec-sunrise-live pointer-events-none absolute inset-x-0 top-0 z-0 mx-auto w-full overflow-visible"
      style={{ height: 'clamp(250px, 28vw, 320px)' }}
      data-testid="homepage-sunrise-animation"
    >
      <style>{`
        @keyframes ${animationName} {
          0% {
            transform: translate(-50%, ${distance}px);
            opacity: .02;
          }
          72% { opacity: 1; }
          100% {
            transform: translate(-50%, 24px);
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-sunrise-motion="${scene.id}"] {
            animation: none !important;
            transform: translate(-50%, 24px) !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      {/* Warm atmospheric bloom blends into the existing starfield. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0"
        style={{
          height: '100%',
          background: `radial-gradient(ellipse at ${sunX}% 100%, ${scene.glowColor}48 0%, ${scene.glowColor}20 23%, rgba(190, 35, 55, .13) 43%, transparent 74%)`,
          opacity: Math.max(0.08, glow / 100),
          filter: 'blur(8px)',
          mixBlendMode: 'screen',
        }}
      />

      {/* Curved planetary horizon: a glowing arc, not a separate sky image. */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 rounded-[50%] border-t"
        style={{
          width: 'min(132vw, 1700px)',
          height: 340,
          bottom: -245,
          transform: 'translateX(-50%)',
          borderColor: `${scene.horizonColor}CC`,
          background: `radial-gradient(ellipse at 50% 0%, ${scene.glowColor}22 0%, rgba(124, 28, 48, .12) 28%, transparent 68%)`,
          boxShadow: `0 -12px ${horizonHeight * 2}px ${scene.glowColor}38, 0 -2px 14px ${scene.glowColor}55`,
        }}
      />

      {/* Sun rises gently and remains behind all hero text and category cards. */}
      <div
        aria-hidden="true"
        className="absolute rounded-full"
        data-sunrise-motion={scene.id}
        style={{
          width: sunSize,
          height: sunSize,
          left: `${sunX}%`,
          bottom: '15%',
          background: `radial-gradient(circle at 35% 28%, #FFFDF2 0%, #FFE6A3 16%, ${scene.glowColor} 48%, #F05A43 78%, #B9233D 100%)`,
          boxShadow: `0 0 ${Math.round(sunSize * glow / 28)}px ${Math.round(sunSize * glow / 65)}px ${scene.glowColor}99, 0 0 ${Math.round(sunSize * glow / 12)}px ${scene.glowColor}55, 0 18px 70px rgba(239, 68, 68, .28)`,
          animation: `${animationName} ${duration}s ${scene.easing || 'ease-out'} ${delay}s ${repeatCount}`,
          animationFillMode: 'both',
          opacity: 0,
          willChange: 'transform, opacity',
          mixBlendMode: 'screen',
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-[35px] h-px"
        style={{
          background: `linear-gradient(90deg, transparent 4%, ${scene.horizonColor}44 24%, ${scene.glowColor}CC 50%, ${scene.horizonColor}44 76%, transparent 96%)`,
          boxShadow: `0 0 16px ${scene.glowColor}66`,
        }}
      />
    </div>
  );
}

export function getActiveSunriseScene(settings: SiteSettings): SunriseScene | undefined {
  const scenes = settings.sunriseScenes?.length
    ? settings.sunriseScenes
    : SEED_SITE_SETTINGS.sunriseScenes ?? [];
  return (
    scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active) ||
    scenes.find((item) => item.active)
  );
}
