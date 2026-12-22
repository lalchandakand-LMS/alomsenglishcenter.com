import type { CSSProperties } from 'react';
import type { AppLanguage } from '../i18n/translations';
import type { VisualEffectsSettings } from '../types/lms';

const DEFAULT_VISUAL_EFFECTS: VisualEffectsSettings = {
  enabled: true,
  homepageEnabled: true,
  adminEnabled: true,
  crudEnabled: true,
  lightSweepEnabled: true,
  borderGlowEnabled: true,
  hoverGlowEnabled: true,
  pulseEnabled: false,
  desktopEnabled: true,
  mobileEnabled: true,
  homepageCardsEnabled: true,
  homepageSectionsEnabled: true,
  adminCardsEnabled: true,
  crudFormsEnabled: true,
  crudTablesEnabled: true,
  crudButtonsEnabled: true,
  crudFieldsEnabled: true,
  sweepStyle: 'beam',
  borderStyle: 'glow',
  sweepColor: '#FF9B45',
  borderColor: '#FB923C',
  glowColor: '#F97316',
  intensity: 65,
  speedMs: 6400,
  staggerMs: 720,
  borderWidth: 1.5,
  direction: 'ltr',
};

type BooleanSettingKey =
  | 'enabled' | 'homepageEnabled' | 'adminEnabled' | 'crudEnabled'
  | 'lightSweepEnabled' | 'borderGlowEnabled' | 'hoverGlowEnabled' | 'pulseEnabled'
  | 'desktopEnabled' | 'mobileEnabled' | 'homepageCardsEnabled' | 'homepageSectionsEnabled'
  | 'adminCardsEnabled' | 'crudFormsEnabled' | 'crudTablesEnabled' | 'crudButtonsEnabled' | 'crudFieldsEnabled';

function safeHex(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export function AdminVisualEffectsStudio({
  settings,
  onChange,
  lang,
  panelCls,
  subPanelCls,
  inputCls,
  mutedText,
}: {
  settings?: Partial<VisualEffectsSettings>;
  onChange: (patch: Partial<VisualEffectsSettings>) => void;
  lang: AppLanguage;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
}) {
  const bn = lang === 'bn';
  const value = { ...DEFAULT_VISUAL_EFFECTS, ...(settings || {}) };
  const switches: Array<{ key: BooleanSettingKey; en: string; bn: string; group: string }> = [
    { key: 'enabled', en: 'Enable visual effects globally', bn: 'সব ভিজ্যুয়াল ইফেক্ট চালু করুন', group: 'global' },
    { key: 'homepageEnabled', en: 'Homepage effects', bn: 'হোমপেজ ইফেক্ট', group: 'global' },
    { key: 'adminEnabled', en: 'Admin workspace effects', bn: 'অ্যাডমিন ওয়ার্কস্পেস ইফেক্ট', group: 'global' },
    { key: 'crudEnabled', en: 'Admin CRUD effects', bn: 'অ্যাডমিন CRUD ইফেক্ট', group: 'global' },
    { key: 'lightSweepEnabled', en: 'Light Sweep', bn: 'লাইট সুইপ', group: 'effects' },
    { key: 'borderGlowEnabled', en: 'Animated border glow', bn: 'অ্যানিমেটেড বর্ডার গ্লো', group: 'effects' },
    { key: 'hoverGlowEnabled', en: 'Hover glow', bn: 'হোভার গ্লো', group: 'effects' },
    { key: 'pulseEnabled', en: 'Pulse animation', bn: 'পালস অ্যানিমেশন', group: 'effects' },
    { key: 'desktopEnabled', en: 'Desktop effects', bn: 'ডেস্কটপ ইফেক্ট', group: 'devices' },
    { key: 'mobileEnabled', en: 'Mobile effects', bn: 'মোবাইল ইফেক্ট', group: 'devices' },
    { key: 'homepageCardsEnabled', en: 'Homepage cards', bn: 'হোমপেজ কার্ড', group: 'scope' },
    { key: 'homepageSectionsEnabled', en: 'Homepage sections', bn: 'হোমপেজ সেকশন', group: 'scope' },
    { key: 'adminCardsEnabled', en: 'Admin dashboard cards', bn: 'অ্যাডমিন ড্যাশবোর্ড কার্ড', group: 'scope' },
    { key: 'crudFormsEnabled', en: 'CRUD forms', bn: 'CRUD ফর্ম', group: 'scope' },
    { key: 'crudTablesEnabled', en: 'CRUD tables', bn: 'CRUD টেবিল', group: 'scope' },
    { key: 'crudButtonsEnabled', en: 'CRUD buttons', bn: 'CRUD বাটন', group: 'scope' },
    { key: 'crudFieldsEnabled', en: 'CRUD fields', bn: 'CRUD ইনপুট ফিল্ড', group: 'scope' },
  ];
  const groups = [
    { id: 'global', en: 'Master switches', bn: 'মূল নিয়ন্ত্রণ' },
    { id: 'effects', en: 'Effect types', bn: 'ইফেক্টের ধরন' },
    { id: 'scope', en: 'Individual surfaces', bn: 'আলাদা অংশের নিয়ন্ত্রণ' },
    { id: 'devices', en: 'Device targeting', bn: 'ডিভাইসভিত্তিক নিয়ন্ত্রণ' },
  ];
  const sweepColor = safeHex(value.sweepColor, DEFAULT_VISUAL_EFFECTS.sweepColor);
  const borderColor = safeHex(value.borderColor, DEFAULT_VISUAL_EFFECTS.borderColor);
  const glowColor = safeHex(value.glowColor, DEFAULT_VISUAL_EFFECTS.glowColor);
  const previewStyle = {
    '--aec-card-sweep-speed': `${value.speedMs / 1000}s`,
    '--aec-card-sweep-brightness': String(value.intensity / 100),
    '--aec-card-sweep-color': sweepColor,
    '--aec-card-sweep-width': value.sweepStyle === 'line' ? '18%' : value.sweepStyle === 'soft' ? '46%' : '34%',
    '--aec-card-sweep-blur': value.sweepStyle === 'line' ? '1px' : value.sweepStyle === 'soft' ? '9px' : '5px',
    borderColor,
    borderWidth: `${value.borderWidth}px`,
    boxShadow: `0 0 18px ${glowColor}33, inset 0 0 0 1px ${borderColor}44`,
  } as CSSProperties;

  return (
    <section className={`rounded-2xl border p-5 space-y-5 ${panelCls}`} data-testid="admin-visual-effects-studio">
      <div>
        <h3 className="text-base font-extrabold">{bn ? 'ভিজ্যুয়াল ইফেক্ট স্টুডিও · নিয়ন্ত্রণ প্যানেল' : 'Visual Effects Studio'}</h3>
        <p className={`mt-1 text-xs ${mutedText}`}>{bn ? 'হোমপেজ, অ্যাডমিন ড্যাশবোর্ড এবং CRUD-এর লাইট সুইপ, বর্ডার, গ্লো ও মোশন আলাদাভাবে নিয়ন্ত্রণ করুন। পরিবর্তনগুলো Save Theme Settings দিয়ে সংরক্ষণ হবে।' : 'Control Light Sweep, borders, glow and motion independently across the homepage, Admin dashboard and CRUD. Changes are saved with Save Theme Settings.'}</p>
      </div>

      {groups.map((group) => (
        <div key={group.id} className="space-y-2">
          <h4 className={`text-xs font-extrabold uppercase tracking-wide ${mutedText}`}>{bn ? group.bn : group.en}</h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {switches.filter((item) => item.group === group.id).map((item) => (
              <label key={item.key} className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border p-3 text-xs font-semibold ${subPanelCls}`}>
                <span>{bn ? item.bn : item.en}</span>
                <input type="checkbox" checked={value[item.key]} onChange={(event) => onChange({ [item.key]: event.target.checked })} className="h-4 w-4 shrink-0 accent-orange-500" />
              </label>
            ))}
          </div>
        </div>
      ))}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'সুইপের ধরন' : 'Sweep style'}</span><select aria-label="Visual sweep style" value={value.sweepStyle} onChange={(event) => onChange({ sweepStyle: event.target.value as VisualEffectsSettings['sweepStyle'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="beam">{bn ? 'বিম' : 'Beam'}</option><option value="soft">{bn ? 'সফট' : 'Soft'}</option><option value="line">{bn ? 'লাইন' : 'Line'}</option></select></label>
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'বর্ডারের ধরন' : 'Border style'}</span><select aria-label="Visual border style" value={value.borderStyle} onChange={(event) => onChange({ borderStyle: event.target.value as VisualEffectsSettings['borderStyle'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="glow">{bn ? 'গ্লো' : 'Glow'}</option><option value="gradient">{bn ? 'গ্রেডিয়েন্ট' : 'Gradient'}</option><option value="solid">{bn ? 'সলিড' : 'Solid'}</option></select></label>
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'আলোর দিক' : 'Light direction'}</span><select aria-label="Visual light direction" value={value.direction} onChange={(event) => onChange({ direction: event.target.value as VisualEffectsSettings['direction'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="ltr">{bn ? 'বাম থেকে ডানে' : 'Left to right'}</option><option value="rtl">{bn ? 'ডান থেকে বামে' : 'Right to left'}</option></select></label>
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'বর্ডারের পুরুত্ব' : 'Border width'} · {value.borderWidth.toFixed(1)}px</span><input aria-label="Visual border width" type="range" min="1" max="4" step="0.5" value={value.borderWidth} onChange={(event) => onChange({ borderWidth: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs font-semibold"><span>{bn ? 'সুইপের রং' : 'Sweep color'}</span><input aria-label="Visual sweep color" type="color" value={sweepColor} onChange={(event) => onChange({ sweepColor: event.target.value.toUpperCase() })} className="h-9 w-12 cursor-pointer rounded bg-transparent" /></label>
        <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs font-semibold"><span>{bn ? 'বর্ডারের রং' : 'Border color'}</span><input aria-label="Visual border color" type="color" value={borderColor} onChange={(event) => onChange({ borderColor: event.target.value.toUpperCase() })} className="h-9 w-12 cursor-pointer rounded bg-transparent" /></label>
        <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs font-semibold"><span>{bn ? 'গ্লোর রং' : 'Glow color'}</span><input aria-label="Visual glow color" type="color" value={glowColor} onChange={(event) => onChange({ glowColor: event.target.value.toUpperCase() })} className="h-9 w-12 cursor-pointer rounded bg-transparent" /></label>
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'তীব্রতা' : 'Intensity'} · {value.intensity}%</span><input aria-label="Visual effects intensity" type="range" min="0" max="100" step="1" value={value.intensity} onChange={(event) => onChange({ intensity: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'অ্যানিমেশনের গতি' : 'Animation speed'} · {(value.speedMs / 1000).toFixed(1)}s</span><input aria-label="Visual effects speed" type="range" min="1800" max="12000" step="100" value={value.speedMs} onChange={(event) => onChange({ speedMs: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
        <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'কার্ডের মাঝে বিরতি' : 'Card stagger delay'} · {value.staggerMs}ms</span><input aria-label="Visual effects stagger" type="range" min="150" max="2400" step="50" value={value.staggerMs} onChange={(event) => onChange({ staggerMs: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
      </div>

      <div className={`rounded-xl border p-4 ${subPanelCls}`}>
        <div className="mb-3 flex items-center justify-between gap-2"><span className="text-xs font-bold">{bn ? 'ইফেক্টের নমুনা' : 'Effect preview'}</span><span className={`text-[10px] ${mutedText}`}>{value.enabled ? (bn ? 'চালু' : 'Enabled') : (bn ? 'বন্ধ' : 'Disabled')}</span></div>
        <div data-testid="visual-effects-preview" className="aec-admin-light-sweep-preview relative mx-auto flex h-24 max-w-xl items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-800 to-slate-950 text-sm font-extrabold text-white shadow-xl" style={previewStyle}>
          <span className="relative z-10">Alom’s English Center · Visual Effects</span>
        </div>
      </div>
    </section>
  );
}
