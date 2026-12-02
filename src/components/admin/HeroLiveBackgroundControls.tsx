import { Sparkles, Sun } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { SEED_SITE_SETTINGS } from '../../data/seedCatalog';
import type { SiteSettings } from '../../types/lms';
import { normalizeHeroSunConfig } from '../../utils/lmsLogic';
import { CosmicStarfieldCanvas, HeroRisingSunLayer } from '../CosmicStarfieldCanvas';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface HeroLiveBackgroundControlsProps {
  draft: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  compactLayout?: boolean;
}

const SUN_SPEED_PRESETS = [
  { label: 'Ultra Slow (45s)', value: 45 },
  { label: 'Gentle Rise (28s)', value: 28 },
  { label: 'Steady Dawn (16s)', value: 16 },
] as const;

export function HeroLiveBackgroundControls({
  draft,
  setDraft,
  compactLayout = false,
}: HeroLiveBackgroundControlsProps) {
  const { subPanelCls, inputCls, mutedText } = usePortalTheme();

  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(draft.themeColors || {}),
  };
  const sunCfg = normalizeHeroSunConfig(theme);

  const updateTheme = (patch: Partial<typeof theme>) => {
    setDraft((prev) => ({
      ...prev,
      themeColors: {
        ...SEED_SITE_SETTINGS.themeColors!,
        ...(prev.themeColors || {}),
        ...patch,
      },
    }));
  };

  return (
    <div
      data-testid="admin-hero-live-bg-controls"
      className={`rounded-2xl border p-5 space-y-5 text-xs ${subPanelCls}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold inline-flex items-center gap-2">
            <Sun className="w-4 h-4 text-amber-500" />
            <span>Live Hero Background &amp; Rising Sun Controls</span>
          </h4>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Control the animated starfield and the slow-rising horizon sun behind the storefront hero.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="hero-sun-enabled-toggle"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300/60 dark:border-white/15 cursor-pointer font-semibold"
          >
            <input
              id="hero-sun-enabled-toggle"
              data-testid="hero-sun-enabled-toggle"
              type="checkbox"
              checked={sunCfg.enabled}
              onChange={(e) => updateTheme({ heroSunEnabled: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
            <span>Rising Sun Active</span>
          </label>

          <label
            htmlFor="hero-starfield-enabled-toggle"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300/60 dark:border-white/15 cursor-pointer font-semibold"
          >
            <input
              id="hero-starfield-enabled-toggle"
              data-testid="hero-starfield-enabled-toggle"
              type="checkbox"
              checked={theme.animationsEnabled !== false}
              onChange={(e) => updateTheme({ animationsEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Live Motion
            </span>
          </label>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${compactLayout ? 'lg:grid-cols-12' : 'xl:grid-cols-12'} gap-5 items-stretch`}>
        {/* Live Preview Window */}
        <div
          style={{ backgroundColor: theme.pageBg || '#000000' }}
          className="lg:col-span-5 xl:col-span-5 relative min-h-[190px] rounded-xl overflow-hidden border border-white/15 flex flex-col items-center justify-center px-4 py-6 text-center text-white"
        >
          <CosmicStarfieldCanvas variant="section" enabled={theme.animationsEnabled !== false} />
          <HeroRisingSunLayer {...sunCfg} compact />
          <div className="relative z-10 space-y-1.5">
            <p className="text-[10px] font-medium uppercase tracking-wider text-amber-200/90">
              Live Preview
            </p>
            <p className="text-base font-extrabold text-white drop-shadow">
              {draft.heroHeadlineBn || 'ইংরেজি শেখা হোক আনন্দে!'}
            </p>
            <p className="text-[11px] text-slate-200/90 max-w-[260px] mx-auto line-clamp-2">
              {draft.heroSubheadlineBn ||
                'IELTS, Spoken English ও একাডেমিক ইংরেজির সম্পূর্ণ প্রস্তুতি এক জায়গায়।'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-amber-300/95 pt-1">
              {sunCfg.enabled
                ? `Rise ${sunCfg.speedSec}s · ${sunCfg.intensityPercent}% Glow · ${sunCfg.sizePx}px`
                : 'Rising sun paused / hidden'}
            </p>
          </div>
        </div>

        {/* Sliders, Presets & Colors */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="hero-sun-core-color" className="block font-semibold mb-1.5">
                Sun Core Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="hero-sun-core-color"
                  type="color"
                  value={sunCfg.coreColor}
                  onChange={(e) =>
                    updateTheme({
                      heroSunColor: e.target.value.toUpperCase(),
                      heroGlowColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-9 h-9 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <input
                  aria-label="Sun Core Color Hex"
                  data-testid="hero-sun-color-input"
                  value={sunCfg.coreColor}
                  onChange={(e) => updateTheme({ heroSunColor: e.target.value.toUpperCase() })}
                  className={`flex-1 h-9 px-2.5 rounded-lg border font-mono uppercase ${inputCls}`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="hero-sun-horizon-color" className="block font-semibold mb-1.5">
                Horizon Glow Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="hero-sun-horizon-color"
                  type="color"
                  value={sunCfg.horizonColor}
                  onChange={(e) =>
                    updateTheme({ heroSunHorizonColor: e.target.value.toUpperCase() })
                  }
                  className="w-9 h-9 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <input
                  aria-label="Horizon Glow Color Hex"
                  data-testid="hero-sun-horizon-input"
                  value={sunCfg.horizonColor}
                  onChange={(e) =>
                    updateTheme({ heroSunHorizonColor: e.target.value.toUpperCase() })
                  }
                  className={`flex-1 h-9 px-2.5 rounded-lg border font-mono uppercase ${inputCls}`}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="hero-sun-speed-range" className="font-semibold">
                  Slow Rise Duration
                </label>
                <span className="font-mono tabular-nums font-bold text-amber-500">
                  {sunCfg.speedSec}s cycle
                </span>
              </div>
              <input
                id="hero-sun-speed-range"
                data-testid="hero-sun-speed-range"
                type="range"
                min={8}
                max={90}
                step={2}
                value={sunCfg.speedSec}
                onChange={(e) => updateTheme({ heroSunSpeedSec: Number(e.target.value) })}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SUN_SPEED_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => updateTheme({ heroSunSpeedSec: preset.value })}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      sunCfg.speedSec === preset.value
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'border-slate-300/60 dark:border-white/15 hover:border-amber-400/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="hero-sun-intensity-range" className="font-semibold">
                    Glow Brightness
                  </label>
                  <span className="font-mono tabular-nums font-bold">{sunCfg.intensityPercent}%</span>
                </div>
                <input
                  id="hero-sun-intensity-range"
                  data-testid="hero-sun-intensity-range"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={sunCfg.intensityPercent}
                  onChange={(e) => updateTheme({ heroSunIntensity: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="hero-sun-size-range" className="font-semibold">
                    Sun Disc Size
                  </label>
                  <span className="font-mono tabular-nums font-bold">{sunCfg.sizePx}px</span>
                </div>
                <input
                  id="hero-sun-size-range"
                  data-testid="hero-sun-size-range"
                  type="range"
                  min={160}
                  max={640}
                  step={20}
                  value={sunCfg.sizePx}
                  onChange={(e) => updateTheme({ heroSunSizePx: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
