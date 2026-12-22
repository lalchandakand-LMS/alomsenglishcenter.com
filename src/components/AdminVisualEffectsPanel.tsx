import { useEffect, useState } from 'react';
import { Check, Eye, RotateCcw, Save, Sparkles } from 'lucide-react';
import type { SiteSettings, VisualEffectsSettings } from '../types/lms';

interface AdminVisualEffectsPanelProps {
  draft: SiteSettings;
  onSaveSettings: (override?: SiteSettings) => Promise<boolean>;
  saving: boolean;
  lang: 'bn' | 'en';
}

const defaults: VisualEffectsSettings = {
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
  sweepColor: '#ff9b45',
  borderColor: '#fb923c',
  glowColor: '#f97316',
  intensity: 65,
  speedMs: 6400,
  staggerMs: 720,
  borderWidth: 1.5,
  direction: 'ltr',
  homepageCardsEnabled: true,
  homepageSectionsEnabled: true,
  adminCardsEnabled: true,
  crudFormsEnabled: true,
  crudTablesEnabled: true,
  crudButtonsEnabled: true,
  crudFieldsEnabled: true,
  sweepStyle: 'beam',
  borderStyle: 'glow',
};

const colorKeys = ['sweepColor', 'borderColor', 'glowColor'] as const;

export function AdminVisualEffectsPanel({ draft, onSaveSettings, saving, lang }: AdminVisualEffectsPanelProps) {
  const [values, setValues] = useState<VisualEffectsSettings>({ ...defaults, ...(draft.visualEffects || {}) });
  const [error, setError] = useState('');
  const bn = lang === 'bn';

  useEffect(() => {
    setValues({ ...defaults, ...(draft.visualEffects || {}) });
  }, [draft.visualEffects]);

  const update = <K extends keyof VisualEffectsSettings,>(key: K, value: VisualEffectsSettings[K]) => {
    setValues(current => ({ ...current, [key]: value }));
  };

  const toggleItems: Array<{ key: keyof Pick<VisualEffectsSettings, 'enabled' | 'homepageEnabled' | 'adminEnabled' | 'crudEnabled' | 'lightSweepEnabled' | 'borderGlowEnabled' | 'hoverGlowEnabled' | 'pulseEnabled' | 'desktopEnabled' | 'mobileEnabled' | 'homepageCardsEnabled' | 'homepageSectionsEnabled' | 'adminCardsEnabled' | 'crudFormsEnabled' | 'crudTablesEnabled' | 'crudButtonsEnabled' | 'crudFieldsEnabled'>; bn: string; en: string; noteBn?: string; noteEn?: string }> = [
    { key: 'enabled', bn: 'সব Visual Effects', en: 'All visual effects', noteBn: 'Master switch — বন্ধ করলে সব border ও light animation বন্ধ হবে।', noteEn: 'Master switch — turns off all border and light animations.' },
    { key: 'homepageEnabled', bn: 'Homepage Cards ও Sections', en: 'Homepage cards & sections' },
    { key: 'adminEnabled', bn: 'Admin Panel Effects', en: 'Admin panel effects' },
    { key: 'crudEnabled', bn: 'সব CRUD Form, Table ও Action', en: 'All CRUD forms, tables & actions' },
    { key: 'homepageCardsEnabled', bn: 'Homepage-এর প্রতিটি Card', en: 'Homepage individual cards' },
    { key: 'homepageSectionsEnabled', bn: 'Homepage Section Border', en: 'Homepage section borders' },
    { key: 'adminCardsEnabled', bn: 'Admin Cards ও Modules', en: 'Admin cards & modules' },
    { key: 'crudFormsEnabled', bn: 'CRUD Forms', en: 'CRUD forms' },
    { key: 'crudTablesEnabled', bn: 'CRUD Tables ও Rows', en: 'CRUD tables & rows' },
    { key: 'crudButtonsEnabled', bn: 'CRUD Buttons', en: 'CRUD buttons' },
    { key: 'crudFieldsEnabled', bn: 'CRUD Input / Select Fields', en: 'CRUD input / select fields' },
    { key: 'lightSweepEnabled', bn: 'Moving Light Sweep', en: 'Moving light sweep' },
    { key: 'borderGlowEnabled', bn: 'Animated Border Glow', en: 'Animated border glow' },
    { key: 'hoverGlowEnabled', bn: 'Hover Light / Glow', en: 'Hover light / glow' },
    { key: 'pulseEnabled', bn: 'Slow Pulse Effect', en: 'Slow pulse effect' },
    { key: 'desktopEnabled', bn: 'Desktop Effects', en: 'Desktop effects' },
    { key: 'mobileEnabled', bn: 'Mobile Effects', en: 'Mobile effects' },
  ];

  const save = async () => {
    setError('');
    if (colorKeys.some(key => !/^#[0-9a-f]{6}$/i.test(values[key]))) {
      setError(bn ? 'সব রং সঠিক #RRGGBB ফরম্যাটে দিন।' : 'Enter valid #RRGGBB colors for all effects.');
      return;
    }
    const normalized: VisualEffectsSettings = {
      ...values,
      intensity: Math.max(0, Math.min(100, Math.round(values.intensity))),
      speedMs: Math.max(1800, Math.min(12000, Math.round(values.speedMs))),
      staggerMs: Math.max(150, Math.min(2400, Math.round(values.staggerMs))),
      borderWidth: Math.max(1, Math.min(4, Number(values.borderWidth))),
    };
    const saved = await onSaveSettings({ ...draft, visualEffects: normalized });
    if (!saved) setError(bn ? 'সেটিংস সংরক্ষণ হয়নি। আবার চেষ্টা করুন।' : 'Settings were not saved. Please try again.');
  };

  const reset = () => {
    setValues({ ...defaults });
    setError('');
  };

  const switchClass = (active: boolean) => `relative h-6 w-11 shrink-0 rounded-full transition-colors ${active ? 'bg-orange-600' : 'bg-slate-400'}`;

  return (
    <section className="space-y-5 rounded-2xl border border-orange-500/25 bg-white/70 p-4 shadow-sm dark:bg-slate-950/35 sm:p-5" data-testid="admin-visual-effects-panel">
      <header className="rounded-2xl border border-orange-400/25 bg-gradient-to-br from-[#25160e] via-[#111827] to-[#070d1c] p-5 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <span className="rounded-xl border border-orange-300/30 bg-orange-400/15 p-3 text-orange-200"><Sparkles className="h-6 w-6" /></span>
          <div><p className="text-[10px] font-black uppercase tracking-[.2em] text-orange-300">AEC · VISUAL EFFECTS STUDIO</p><h3 className="text-lg font-black">{bn ? 'Border Animation ও Light Control' : 'Border Animation & Light Control'}</h3></div>
        </div>
        <p className="mt-3 max-w-3xl text-xs leading-6 text-slate-300">{bn ? 'এখান থেকে Homepage ও Admin CRUD-এর effect on/off, border glow, direction এবং card stagger নিয়ন্ত্রণ করুন। Homepage card-এর light color, brightness, speed ও beam style Website & Slider → Colors & Spotlight থেকে নিয়ন্ত্রণ করুন; এই Studio-র color ও speed Admin CRUD effect-এ প্রয়োগ হবে।' : 'Use this studio for homepage/Admin CRUD effect switches, border glow, sweep direction and card stagger. Control homepage card sweep color, brightness, speed and beam style in Website & Slider → Colors & Spotlight; this studio’s color and speed settings apply to Admin CRUD effects.'}</p>
      </header>

      <div className="grid gap-2 sm:grid-cols-2">
        {toggleItems.map(item => {
          const active = Boolean(values[item.key]);
          return (
            <div key={item.key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-500/15 bg-white/60 p-3 dark:bg-slate-900/55">
              <div className="min-w-0"><p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{bn ? item.bn : item.en}</p>{(item.noteBn || item.noteEn) && <p className="mt-1 text-[10px] leading-4 text-slate-500">{bn ? item.noteBn : item.noteEn}</p>}</div>
              <button type="button" role="switch" aria-checked={active} aria-label={bn ? item.bn : item.en} onClick={() => update(item.key, !active)} className={switchClass(active)}>
                <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${active ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          );
        })}
      </div>

      <section className="grid gap-4 rounded-xl border border-slate-500/15 p-4 md:grid-cols-2">
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Light Sweep Color' : 'Light sweep color'}</span><span className="flex items-center gap-3"><input type="color" value={values.sweepColor} onChange={e => update('sweepColor', e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border-0 bg-transparent" /><input value={values.sweepColor} onChange={e => update('sweepColor', e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-900" /></span></label>
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Border Color' : 'Border color'}</span><span className="flex items-center gap-3"><input type="color" value={values.borderColor} onChange={e => update('borderColor', e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border-0 bg-transparent" /><input value={values.borderColor} onChange={e => update('borderColor', e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-900" /></span></label>
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Glow Color' : 'Glow color'}</span><span className="flex items-center gap-3"><input type="color" value={values.glowColor} onChange={e => update('glowColor', e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border-0 bg-transparent" /><input value={values.glowColor} onChange={e => update('glowColor', e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-900" /></span></label>
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Light Direction' : 'Light direction'}</span><select value={values.direction} onChange={e => update('direction', e.target.value as 'ltr' | 'rtl')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"><option value="ltr">{bn ? 'বাম থেকে ডানে' : 'Left to right'}</option><option value="rtl">{bn ? 'ডান থেকে বামে' : 'Right to left'}</option></select></label>
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Light Sweep Style' : 'Light sweep style'}</span><select value={values.sweepStyle || 'beam'} onChange={e => update('sweepStyle', e.target.value as 'beam' | 'soft' | 'line')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"><option value="beam">{bn ? 'Bright Beam' : 'Bright beam'}</option><option value="soft">{bn ? 'Soft Glow' : 'Soft glow'}</option><option value="line">{bn ? 'Thin Light Line' : 'Thin light line'}</option></select></label>
        <label className="space-y-2"><span className="block text-xs font-bold">{bn ? 'Border Animation Style' : 'Border animation style'}</span><select value={values.borderStyle || 'glow'} onChange={e => update('borderStyle', e.target.value as 'glow' | 'gradient' | 'solid')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"><option value="glow">{bn ? 'Neon Glow' : 'Neon glow'}</option><option value="gradient">{bn ? 'Moving Gradient' : 'Moving gradient'}</option><option value="solid">{bn ? 'Static Border' : 'Static border'}</option></select></label>
      </section>

      <section className="grid gap-5 rounded-xl border border-slate-500/15 p-4 md:grid-cols-2">
        <label className="space-y-2"><span className="flex justify-between text-xs font-bold"><span>{bn ? 'Light Intensity' : 'Light intensity'}</span><span className="tabular-nums text-orange-600">{values.intensity}%</span></span><input type="range" min="0" max="100" value={values.intensity} onChange={e => update('intensity', Number(e.target.value))} className="w-full accent-orange-500" /></label>
        <label className="space-y-2"><span className="flex justify-between text-xs font-bold"><span>{bn ? 'Sweep Speed' : 'Sweep speed'}</span><span className="tabular-nums text-orange-600">{(values.speedMs / 1000).toFixed(1)}s</span></span><input type="range" min="1800" max="12000" step="200" value={values.speedMs} onChange={e => update('speedMs', Number(e.target.value))} className="w-full accent-orange-500" /></label>
        <label className="space-y-2"><span className="flex justify-between text-xs font-bold"><span>{bn ? 'প্রতিটি Card-এর Light Gap' : 'Stagger between cards'}</span><span className="tabular-nums text-orange-600">{(values.staggerMs / 1000).toFixed(2)}s</span></span><input type="range" min="150" max="2400" step="50" value={values.staggerMs} onChange={e => update('staggerMs', Number(e.target.value))} className="w-full accent-orange-500" /></label>
        <label className="space-y-2"><span className="flex justify-between text-xs font-bold"><span>{bn ? 'Border Thickness' : 'Border thickness'}</span><span className="tabular-nums text-orange-600">{values.borderWidth.toFixed(1)}px</span></span><input type="range" min="1" max="4" step="0.5" value={values.borderWidth} onChange={e => update('borderWidth', Number(e.target.value))} className="w-full accent-orange-500" /></label>
      </section>

      <div className="rounded-2xl border p-5 transition-all" style={{ borderColor: values.borderColor, borderWidth: values.borderWidth, boxShadow: `0 0 0 1px ${values.borderColor}33, 0 0 ${Math.round(values.intensity / 4)}px ${values.glowColor}55`, background: 'linear-gradient(135deg, rgba(12,22,48,.94), rgba(8,13,28,.96))' }}>
        <div className="flex items-center justify-between gap-3"><p className="text-xs font-black text-white">{bn ? 'Live Preview · Card Border & Light' : 'Live preview · Card border & light'}</p><Eye className="h-4 w-4 text-orange-300" /></div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-all" style={{ width: `${values.intensity}%`, background: `linear-gradient(90deg, ${values.sweepColor}, ${values.borderColor})` }} /></div>
        <p className="mt-3 text-[10px] text-slate-300">{bn ? 'Preview আপনার নির্বাচিত রং ও intensity দেখায়। Save না করা পর্যন্ত live website-এ পরিবর্তন হবে না।' : 'Preview reflects your selected colors and intensity. Changes reach the live site only after saving.'}</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-500/20 bg-orange-500/5 p-4">
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-lg border border-slate-500/25 px-4 py-2.5 text-xs font-bold"><RotateCcw className="h-4 w-4" />{bn ? 'Default ফিরিয়ে আনুন' : 'Reset defaults'}</button>
        <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg disabled:opacity-50"><Save className="h-4 w-4" />{saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'Visual Effects Save করুন' : 'Save visual effects')}</button>
      </div>
      <p className="flex items-center gap-2 text-[10px] text-slate-500"><Check className="h-3.5 w-3.5 text-emerald-500" />{bn ? 'একটি Admin setting থেকেই Homepage ও Admin CRUD-এর animation নিয়ন্ত্রণ হবে।' : 'One Admin setting controls animation across homepage and Admin CRUD.'}</p>
    </section>
  );
}
