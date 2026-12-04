import type { SiteSettings, SunriseScene } from '../types/lms';

interface SunriseAnimationProps {
  settings: SiteSettings;
}

export function SunriseAnimation({ settings }: SunriseAnimationProps) {
  const scenes = settings.sunriseScenes || [];
  const scene = scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active)
    || scenes.find((item) => item.active);
  if (!scene) return null;

  const sunSize = Math.max(24, Math.min(360, scene.sunSize || 118));
  const duration = Math.max(1, Math.min(60, scene.durationSeconds || 7));
  const delay = Math.max(0, Math.min(30, scene.delaySeconds || 0));
  const distance = Math.max(0, Math.min(500, scene.sunRiseDistance || 150));
  const glow = Math.max(0, Math.min(100, scene.glowIntensity || 0));
  const horizon = Math.max(5, Math.min(80, scene.horizonHeight || 22));
  const animationName = `aec-sunrise-${scene.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <section
      aria-label="Sunrise animation"
      className="aec-sunrise-live relative isolate w-full overflow-hidden"
      data-testid="homepage-sunrise-animation"
      style={{
        height: 'clamp(150px, 24vw, 290px)',
        background: `linear-gradient(180deg, ${scene.skyTopColor} 0%, ${scene.skyBottomColor} 100%)`,
        backgroundSize: '200% 200%',
        animation: 'aec-sunrise-sky 18s ease-in-out infinite',
      }}
    >
      <style>{`
        @keyframes ${animationName} {
          from { transform: translate(-50%, ${distance}px); opacity: .12; }
          to { transform: translate(-50%, 0); opacity: 1; }
        }
        @keyframes aec-sunrise-sky { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
        @media (prefers-reduced-motion: reduce) {
          [data-sunrise-motion="${scene.id}"] { animation: none !important; transform: translate(-50%, 0) !important; opacity: 1 !important; }
        }
      `}</style>
      <div
        aria-hidden="true"
        className="absolute rounded-full"
        data-sunrise-motion={scene.id}
        style={{
          width: sunSize,
          height: sunSize,
          left: `${Math.max(5, Math.min(95, scene.sunPositionX || 50))}%`,
          bottom: `calc(${horizon}% - ${Math.round(sunSize * 0.48)}px)`,
          background: `radial-gradient(circle at 35% 30%, #FFF7D6 0%, ${scene.glowColor} 48%, #F97316 100%)`,
          boxShadow: `0 0 ${Math.round(sunSize * glow / 55)}px ${Math.round(sunSize * glow / 100)}px ${scene.glowColor}88, 0 0 ${Math.round(sunSize * glow / 25)}px ${scene.glowColor}55`,
          animation: `${animationName} ${duration}s ${scene.easing || 'ease-out'} ${delay}s infinite both`,
          opacity: 0,
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0"
        style={{
          height: `${horizon}%`,
          background: `linear-gradient(180deg, ${scene.horizonColor}00 0%, ${scene.horizonColor} 58%)`,
        }}
      />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-white/20" />
    </section>
  );
}

export function getActiveSunriseScene(settings: SiteSettings): SunriseScene | undefined {
  const scenes = settings.sunriseScenes || [];
  return scenes.find((item) => item.id === settings.activeSunriseSceneId && item.active)
    || scenes.find((item) => item.active);
}
