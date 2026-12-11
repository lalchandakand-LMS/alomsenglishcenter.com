import type { SunriseScene } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';

export interface SunriseMotionConfig {
  sunSizePx: number;
  riseDistancePx: number;
  durationSeconds: number;
  delaySeconds: number;
  sunPositionX: number;
  glowIntensity: number;
  horizonHeight: number;
  easing: SunriseScene['easing'];
}

/** Shared, bounded motion settings for the live sunrise and its Admin preview. */
export function getSunriseMotionConfig(scene: SunriseScene): SunriseMotionConfig {
  const clamp = (value: number, min: number, max: number, fallback: number) =>
    Math.max(min, Math.min(max, Number.isFinite(value) ? value : fallback));

  return {
    sunSizePx: clamp(Math.round(clamp(scene.sunSize, 24, 300, 118) * 1.55), 120, 280, 183),
    riseDistancePx: clamp(Math.round(scene.sunRiseDistance), 0, 500, 130),
    durationSeconds: clamp(scene.durationSeconds, 1, 30, 12),
    delaySeconds: clamp(scene.delaySeconds, 0, 10, 0),
    sunPositionX: clamp(scene.sunPositionX, 5, 95, 50),
    glowIntensity: clamp(scene.glowIntensity, 0, 100, 0),
    horizonHeight: clamp(scene.horizonHeight, 5, 70, 22),
    easing: (['ease-out', 'ease-in-out', 'linear'] as const).includes(scene.easing) ? scene.easing : 'ease-in-out',
  };
}


/**
 * Resolve the homepage sunrise scene. An omitted setting uses the bundled default,
 * while an explicitly empty or fully disabled list means the Admin turned it off.
 */
export function selectActiveSunriseScene(
  scenes?: SunriseScene[],
  activeSceneId?: string
): SunriseScene | undefined {
  const availableScenes = scenes ?? SEED_SITE_SETTINGS.sunriseScenes ?? [];
  return (
    availableScenes.find((scene) => scene.id === activeSceneId && scene.active) ||
    availableScenes.find((scene) => scene.active)
  );
}
