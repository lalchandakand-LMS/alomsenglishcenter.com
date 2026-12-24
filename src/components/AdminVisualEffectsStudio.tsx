import { useState, type CSSProperties } from 'react';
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
  sectionOptions = [],
}: {
  settings?: Partial<VisualEffectsSettings>;
  sectionOptions?: Array<{ value: string; label: string }>;
  onChange: (patch: Partial<VisualEffectsSettings>) => void;
  lang: AppLanguage;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
}) {
  const bn = lang === 'bn';
  const [selectedSection, setSelectedSection] = useState('branches');
  const value = { ...DEFAULT_VISUAL_EFFECTS, ...(settings || {}) };
  const builtInSections = [
    { value: 'hero-slider', label: bn ? 'হিরো স্লাইডার' : 'Hero slider' },
    { value: 'branches', label: bn ? 'ক্যাম্পাস / ব্রাঞ্চ' : 'Branches & campuses' },
    { value: 'catalog', label: bn ? 'কোর্স ক্যাটালগ' : 'Course catalog' },
    { value: 'online', label: bn ? 'অনলাইন প্রোগ্রাম' : 'Online programs' },
    { value: 'offline', label: bn ? 'অফলাইন প্রোগ্রাম' : 'Offline programs' },
    { value: 'resources', label: bn ? 'লার্নিং রিসোর্স' : 'Learning resources' },
    { value: 'teachers', label: bn ? 'শিক্ষক পরিচিতি' : 'Teachers' },
    { value: 'stats', label: bn ? 'পরিসংখ্যান' : 'Statistics' },
    { value: 'testimonials', label: bn ? 'শিক্ষার্থীদের মতামত' : 'Testimonials' },
    { value: 'photoStoryCarousel', label: bn ? 'ফটো স্টোরি' : 'Photo story carousel' },
    { value: 'notices', label: bn ? 'ক্যাম্পাস নোটিশ' : 'Campus notices' },
    { value: 'faq', label: bn ? 'সাধারণ জিজ্ঞাসা' : 'FAQ' },
    { value: 'admission', label: bn ? 'ভর্তি ব্যানার' : 'Admission banner' },
    { value: 'app-showcase', label: bn ? 'মোবাইল অ্যাপ' : 'Mobile app showcase' },
    { value: 'store', label: bn ? 'বুক স্টোর' : 'Book store' },
    { value: 'footer', label: bn ? 'ফুটার' : 'Footer' },
  ];
  const sectionChoices = [...builtInSections, ...sectionOptions.filter((item) => item.value.startsWith('custom:'))];
  const activeSection = sectionChoices.some((item) => item.value === selectedSection) ? selectedSection : sectionChoices[0].value;
  const sectionOverride = value.homepageSectionOverrides?.[activeSection] || {};
  const updateSection = (patch: Partial<NonNullable<VisualEffectsSettings['homepageSectionOverrides']>[string]>) => {
    onChange({
      homepageSectionOverrides: {
        ...(value.homepageSectionOverrides || {}),
        [activeSection]: { ...sectionOverride, ...patch },
      },
    });
  };
  const resetSection = () => {
    const next = { ...(value.homepageSectionOverrides || {}) };
    delete next[activeSection];
    onChange({ homepageSectionOverrides: next });
  };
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

      <section data-testid="homepage-section-effects-editor" className={`rounded-2xl border p-4 space-y-4 ${subPanelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold">{bn ? 'প্রতিটি Homepage Section-এর আলাদা ইফেক্ট' : 'Individual Homepage Section Effects'}</h4>
            <p className={`mt-1 text-[11px] ${mutedText}`}>{bn ? 'একটি Section-এর পরিবর্তন অন্য Section-এ প্রভাব ফেলবে না।' : 'Overrides apply only to the selected section; other sections remain unchanged.'}</p>
          </div>
          <button type="button" onClick={resetSection} className={`rounded-lg border px-3 py-2 text-[11px] font-bold ${inputCls}`}>{bn ? 'গ্লোবাল ডিফল্টে রিসেট' : 'Reset to global defaults'}</button>
        </div>
        <label className="block space-y-1 text-xs font-semibold">
          <span>{bn ? 'Homepage Section নির্বাচন করুন' : 'Select homepage section'}</span>
          <select aria-label="Homepage section effects target" value={activeSection} onChange={(event) => setSelectedSection(event.target.value)} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}>
            {sectionChoices.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {([
            ['enabled', bn ? 'এই Section-এর ইফেক্ট চালু' : 'Enable this section effects', sectionOverride.enabled !== false],
            ['borderEnabled', bn ? 'Custom Border চালু' : 'Custom border', sectionOverride.borderEnabled !== false],
            ['lightSweepEnabled', bn ? 'Light Sweep চালু' : 'Light Sweep', sectionOverride.lightSweepEnabled !== false],
            ['hoverGlowEnabled', bn ? 'Hover Glow চালু' : 'Hover glow', sectionOverride.hoverGlowEnabled !== false],
            ['pulseEnabled', bn ? 'Pulse Animation' : 'Pulse animation', sectionOverride.pulseEnabled ?? value.pulseEnabled],
          ] as Array<[string, string, boolean]>).map(([key, label, checked]) => (
            <label key={key} className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border p-3 text-xs font-semibold ${panelCls}`}>
              <span>{label}</span>
              <input type="checkbox" aria-label={label} checked={checked} onChange={(event) => updateSection({ [key]: event.target.checked })} className="h-4 w-4 accent-orange-500" />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Border Style' : 'Border style'}</span><select aria-label="Section border style" value={sectionOverride.borderStyle || value.borderStyle} onChange={(event) => updateSection({ borderStyle: event.target.value as VisualEffectsSettings['borderStyle'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="glow">Glow</option><option value="gradient">Gradient</option><option value="solid">Solid</option></select></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Sweep Style' : 'Sweep style'}</span><select aria-label="Section sweep style" value={sectionOverride.sweepStyle || value.sweepStyle} onChange={(event) => updateSection({ sweepStyle: event.target.value as VisualEffectsSettings['sweepStyle'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="beam">Beam</option><option value="soft">Soft</option><option value="line">Line</option></select></label>
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs font-semibold"><span>{bn ? 'Border Color' : 'Border color'}</span><input aria-label="Section border color" type="color" value={safeHex(sectionOverride.borderColor, borderColor)} onChange={(event) => updateSection({ borderColor: event.target.value.toUpperCase() })} className="h-9 w-12 rounded bg-transparent" /></label>
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs font-semibold"><span>{bn ? 'Glow Color' : 'Glow color'}</span><input aria-label="Section glow color" type="color" value={safeHex(sectionOverride.glowColor, glowColor)} onChange={(event) => updateSection({ glowColor: event.target.value.toUpperCase() })} className="h-9 w-12 rounded bg-transparent" /></label>
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs font-semibold"><span>{bn ? 'Sweep Color' : 'Sweep color'}</span><input aria-label="Section sweep color" type="color" value={safeHex(sectionOverride.sweepColor, sweepColor)} onChange={(event) => updateSection({ sweepColor: event.target.value.toUpperCase() })} className="h-9 w-12 rounded bg-transparent" /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'সব পাশের বর্ডার' : 'Base border width'} · {(sectionOverride.borderWidth ?? value.borderWidth).toFixed(1)}px</span><input aria-label="Section border width" type="range" min="0" max="8" step="0.5" value={sectionOverride.borderWidth ?? value.borderWidth} onChange={(event) => updateSection({ borderWidth: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
          {([
            ['borderTopWidth', bn ? 'উপরের বর্ডার' : 'Top border', sectionOverride.borderTopWidth],
            ['borderRightWidth', bn ? 'ডান পাশের বর্ডার' : 'Right border', sectionOverride.borderRightWidth],
            ['borderBottomWidth', bn ? 'নিচের বর্ডার' : 'Bottom border', sectionOverride.borderBottomWidth],
            ['borderLeftWidth', bn ? 'বাম পাশের বর্ডার' : 'Left border', sectionOverride.borderLeftWidth],
          ] as Array<['borderTopWidth' | 'borderRightWidth' | 'borderBottomWidth' | 'borderLeftWidth', string, number | undefined]>).map(([key, label, sideWidth]) => {
            const width = sideWidth ?? sectionOverride.borderWidth ?? value.borderWidth;
            return <label key={key} className="space-y-1 text-xs font-semibold"><span>{label} · {width.toFixed(1)}px</span><input aria-label={`Section ${label.toLowerCase()} width`} type="range" min="0" max="8" step="0.5" value={width} onChange={(event) => updateSection({ [key]: Number(event.target.value) })} className="w-full accent-orange-500" /></label>;
          })}
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Speed' : 'Animation speed'} · {((sectionOverride.speedMs ?? value.speedMs) / 1000).toFixed(1)}s</span><input aria-label="Section animation speed" type="range" min="1800" max="12000" step="100" value={sectionOverride.speedMs ?? value.speedMs} onChange={(event) => updateSection({ speedMs: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Intensity' : 'Intensity'} · {sectionOverride.intensity ?? value.intensity}%</span><input aria-label="Section effect intensity" type="range" min="0" max="100" step="1" value={sectionOverride.intensity ?? value.intensity} onChange={(event) => updateSection({ intensity: Number(event.target.value) })} className="w-full accent-orange-500" /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Light Direction' : 'Light direction'}</span><select aria-label="Section light direction" value={sectionOverride.direction || value.direction} onChange={(event) => updateSection({ direction: event.target.value as 'ltr' | 'rtl' })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="ltr">{bn ? 'বাম থেকে ডানে' : 'Left to right'}</option><option value="rtl">{bn ? 'ডান থেকে বামে' : 'Right to left'}</option></select></label>
        </div>
      </section>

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
