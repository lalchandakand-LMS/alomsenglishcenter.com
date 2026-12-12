import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, CreditCard, GraduationCap, Image, PauseCircle, Save, Smartphone, UserPlus, Video } from 'lucide-react';
import type { MobileAppControlSettings, SiteSettings } from '../types/lms';
import { ImagePickerField } from './ImagePickerField';

interface AdminAppControlTabProps {
  draft: SiteSettings;
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  saving: boolean;
  lang: 'bn' | 'en';
}

const defaults: Required<Pick<MobileAppControlSettings,
  'appEnabled' | 'maintenanceMode' | 'studentRegistrationEnabled' | 'courseCatalogEnabled' |
  'liveClassesEnabled' | 'paymentsEnabled' | 'teacherPortalEnabled'>> = {
  appEnabled: true,
  maintenanceMode: false,
  studentRegistrationEnabled: true,
  courseCatalogEnabled: true,
  liveClassesEnabled: true,
  paymentsEnabled: true,
  teacherPortalEnabled: true,
};

const controls: Array<{ key: keyof typeof defaults; titleBn: string; titleEn: string; descriptionBn: string; descriptionEn: string; icon: typeof Smartphone; }> = [
  { key: 'appEnabled', titleBn: 'Student App Access', titleEn: 'Student App Access', descriptionBn: 'শিক্ষার্থীদের Native App ব্যবহার চালু বা বন্ধ করুন।', descriptionEn: 'Allow or block student access to the native app.', icon: Smartphone },
  { key: 'maintenanceMode', titleBn: 'Maintenance Mode', titleEn: 'Maintenance Mode', descriptionBn: 'চালু করলে শিক্ষার্থীদের App সাময়িকভাবে বন্ধ থাকবে। Admin access চালু থাকবে।', descriptionEn: 'Temporarily pause student app access while keeping Admin access.', icon: PauseCircle },
  { key: 'studentRegistrationEnabled', titleBn: 'Student Registration', titleEn: 'Student Registration', descriptionBn: 'Native App থেকে নতুন student account registration নিয়ন্ত্রণ করুন।', descriptionEn: 'Control new student registrations from the native app.', icon: UserPlus },
  { key: 'courseCatalogEnabled', titleBn: 'Course Catalog', titleEn: 'Course Catalog', descriptionBn: 'App-এ course catalog ও enrollment availability নিয়ন্ত্রণ করুন।', descriptionEn: 'Control course catalog and enrollment availability in the app.', icon: BookOpen },
  { key: 'liveClassesEnabled', titleBn: 'Live Classes', titleEn: 'Live Classes', descriptionBn: 'Native App-এর live class feature চালু বা বন্ধ করুন।', descriptionEn: 'Enable or disable live classes in the native app.', icon: Video },
  { key: 'paymentsEnabled', titleBn: 'Course Checkout', titleEn: 'Course Checkout', descriptionBn: 'App থেকে course checkout/payment submission নিয়ন্ত্রণ করুন।', descriptionEn: 'Control course checkout and payment submission in the app.', icon: CreditCard },
  { key: 'teacherPortalEnabled', titleBn: 'Teacher Portal', titleEn: 'Teacher Portal', descriptionBn: 'Native App-এর Teacher Portal access নিয়ন্ত্রণ করুন।', descriptionEn: 'Control Teacher Portal access in the native app.', icon: GraduationCap },
];

const appDefaults: Required<Pick<MobileAppControlSettings,
  'appName' | 'appTaglineBn' | 'appTaglineEn' | 'primaryColor' | 'accentColor' |
  'splashBackgroundColor' | 'splashEnabled' | 'splashTextBn' | 'splashTextEn'>> = {
  appName: "Alom's English Center",
  appTaglineBn: 'শিখুন • অনুশীলন করুন • এগিয়ে যান',
  appTaglineEn: 'Learn. Practice. Achieve.',
  primaryColor: '#c45a12',
  accentColor: '#ff7900',
  splashBackgroundColor: '#FF7900',
  splashEnabled: true,
  splashTextBn: 'শিখুন • অনুশীলন করুন • এগিয়ে যান',
  splashTextEn: 'Learn. Practice. Achieve.',
};

function safeAssetUrl(value: string): boolean {
  return !value.trim() || value.trim().startsWith('/') || /^https:\/\//i.test(value.trim());
}

export function AdminAppControlTab({ draft, onSaveSettings, saving, lang }: AdminAppControlTabProps) {
  const [values, setValues] = useState<MobileAppControlSettings>({ ...defaults, ...appDefaults, ...(draft.appSettings || {}) });
  const [messageBn, setMessageBn] = useState(draft.appSettings?.maintenanceMessageBn || 'অ্যাপটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  const [messageEn, setMessageEn] = useState(draft.appSettings?.maintenanceMessageEn || 'The app is temporarily under maintenance. Please try again shortly.');

  useEffect(() => {
    setValues({ ...defaults, ...appDefaults, ...(draft.appSettings || {}) });
    setMessageBn(draft.appSettings?.maintenanceMessageBn || 'অ্যাপটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    setMessageEn(draft.appSettings?.maintenanceMessageEn || 'The app is temporarily under maintenance. Please try again shortly.');
  }, [draft.appSettings]);

  const isBn = lang === 'bn';
  const update = (key: keyof typeof defaults, value: boolean) => setValues((current) => ({ ...current, [key]: value }));
  const updateText = (key: keyof MobileAppControlSettings, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));
  const save = () => {
    const appName = String(values.appName || '').trim();
    const colorKeys = ['primaryColor', 'accentColor', 'splashBackgroundColor'] as const;
    if (appName.length < 2 || appName.length > 80) {
      window.alert(isBn ? 'App Name ২ থেকে ৮০ অক্ষরের মধ্যে দিন।' : 'App Name must be between 2 and 80 characters.');
      return;
    }
    if (colorKeys.some((key) => !/^#[0-9a-fA-F]{6}$/.test(String(values[key] || '')))) {
      window.alert(isBn ? 'সব রং #RRGGBB ফরম্যাটে দিন।' : 'Enter all colors in #RRGGBB format.');
      return;
    }
    if (!safeAssetUrl(String(values.logoUrl || '')) || !safeAssetUrl(String(values.launcherIconUrl || '')) || !safeAssetUrl(String(values.splashLogoUrl || ''))) {
      window.alert(isBn ? 'ছবির URL অবশ্যই https:// অথবা /uploads/ দিয়ে শুরু হতে হবে।' : 'Image URLs must start with https:// or a site-relative / path.');
      return;
    }
    void onSaveSettings({
      ...draft,
      appSettings: {
        ...(draft.appSettings || {}),
        ...values,
        appName,
        maintenanceMessageBn: messageBn.trim(),
        maintenanceMessageEn: messageEn.trim(),
      },
    });
  };

  const textField = (key: keyof MobileAppControlSettings, label: string, placeholder = '') => (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
      <input value={String(values[key] ?? '')} onChange={(event) => updateText(key, event.target.value)} placeholder={placeholder}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
    </label>
  );

  return (
    <section className="space-y-5">
      <header className="rounded-2xl border border-orange-400/25 bg-gradient-to-br from-[#24160f] via-[#101827] to-[#080d19] p-5 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-orange-300/30 bg-orange-500/15 p-3 text-orange-300"><Smartphone className="h-6 w-6" /></div>
          <div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-300">AEC · Native App</p><h2 className="text-xl font-black">App Control Center</h2></div>
        </div>
        <p className="mt-3 max-w-3xl text-xs leading-6 text-slate-300">{isBn ? 'Website Admin থেকেই Native Mobile App-এর branding, appearance, access এবং maintenance নিয়ন্ত্রণ করুন। আলাদা Mobile Admin প্রয়োজন নেই।' : 'Manage native app branding, appearance, access and maintenance directly from Website Admin. No separate Mobile Admin is needed.'}</p>
      </header>

      <div role="note" className="flex gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs leading-5 text-amber-700 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{isBn ? 'এই সেটিংস Native App-এর জন্য। Website-এর registration, course, live class বা payment বন্ধ করবে না। Website ও App একই Admin account এবং server settings ব্যবহার করে।' : 'These controls apply to the Native App only. They do not disable website registration, courses, live classes or payments. Website and App use the same Admin account and server settings.'}</p>
      </div>

      <section className="rounded-2xl border border-orange-500/20 bg-white/70 p-4 shadow-sm dark:bg-slate-950/35">
        <div className="mb-4 flex items-center gap-2"><Image className="h-5 w-5 text-orange-600" /><div><h3 className="text-sm font-black">{isBn ? 'App Branding ও পরিচিতি' : 'App Branding & Identity'}</h3><p className="text-[11px] text-slate-500">{isBn ? 'এখান থেকেই Website Media Library থেকে ছবি বেছে নিন অথবা নতুন ছবি আপলোড করুন।' : 'Choose an existing image or upload a new one directly from the Website Media Library.'}</p></div></div>
        <div className="grid gap-3 md:grid-cols-2">
          {textField('appName', isBn ? 'App Name' : 'App Name')}
          {textField('appTaglineBn', 'বাংলা Tagline')}
          {textField('appTaglineEn', 'English Tagline')}
          <ImagePickerField label={isBn ? 'App Logo' : 'App Logo'} value={String(values.logoUrl || '')} onChange={(url) => updateText('logoUrl', url)} isDark={false} folder="site-branding" />
          <ImagePickerField label={isBn ? 'Launcher Icon' : 'Launcher Icon'} value={String(values.launcherIconUrl || '')} onChange={(url) => updateText('launcherIconUrl', url)} isDark={false} compactIconMode folder="site-branding" />
          {textField('primaryColor', isBn ? 'Primary Color (#RRGGBB)' : 'Primary Color (#RRGGBB)')}
          {textField('accentColor', isBn ? 'Accent Color (#RRGGBB)' : 'Accent Color (#RRGGBB)')}
        </div>
        <p className="mt-3 text-[11px] leading-5 text-slate-500">{isBn ? 'Logo ও রং App-এর runtime branding-এ ব্যবহৃত হবে। Launcher icon পরিবর্তন হলে নতুন Android/iOS build ও store release প্রয়োজন হবে।' : 'Logo and colors are runtime branding settings. Launcher icon changes require a new Android/iOS build and store release.'}</p>
      </section>

      <section className="rounded-2xl border border-slate-500/15 bg-white/70 p-4 shadow-sm dark:bg-slate-950/35">
        <h3 className="mb-3 text-sm font-black">{isBn ? 'Splash Screen' : 'Splash Screen'}</h3>
        <label className="mb-4 flex items-center gap-3 text-xs font-bold">
          <input type="checkbox" checked={values.splashEnabled !== false} onChange={(event) => updateText('splashEnabled', event.target.checked)} className="h-4 w-4 accent-orange-600" />
          {isBn ? 'Splash Screen চালু রাখুন' : 'Enable Splash Screen'}
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          <ImagePickerField label={isBn ? 'Splash Screen Logo' : 'Splash Screen Logo'} value={String(values.splashLogoUrl || '')} onChange={(url) => updateText('splashLogoUrl', url)} isDark={false} folder="site-branding" />
          {textField('splashBackgroundColor', isBn ? 'Background Color (#RRGGBB)' : 'Background Color (#RRGGBB)')}
          {textField('splashTextBn', 'Splash Text (বাংলা)')}
          {textField('splashTextEn', 'Splash Text (English)')}
        </div>
      </section>

      <div className="grid gap-3 xl:grid-cols-2">
        {controls.map((item) => {
          const Icon = item.icon;
          const checked = Boolean(values[item.key]);
          return (
            <article key={item.key} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-500/15 bg-white/70 p-4 shadow-sm dark:bg-slate-950/35">
              <div className="flex min-w-0 items-start gap-3">
                <span className="rounded-xl bg-orange-500/10 p-2.5 text-orange-600 dark:text-orange-300"><Icon className="h-5 w-5" /></span>
                <div className="min-w-0"><h3 className="text-sm font-extrabold">{isBn ? item.titleBn : item.titleEn}</h3><p className="mt-1 text-[11px] leading-5 text-slate-500">{isBn ? item.descriptionBn : item.descriptionEn}</p></div>
              </div>
              <button type="button" role="switch" aria-checked={checked} aria-label={item.titleEn} onClick={() => update(item.key, !checked)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-orange-600' : 'bg-slate-400'}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-500/15 bg-white/70 p-4 dark:bg-slate-950/35">
        <h3 className="text-sm font-extrabold">Maintenance Message</h3>
        <p className="mt-1 text-[11px] text-slate-500">{isBn ? 'Maintenance Mode চালু থাকলে Native App-এ এই বার্তাটি দেখানো হবে।' : 'This message is shown in the native app while Maintenance Mode is enabled.'}</p>
        <label className="mt-4 block text-xs font-bold">বাংলা বার্তা</label>
        <textarea value={messageBn} onChange={(event) => setMessageBn(event.target.value)} rows={3} maxLength={500} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <label className="mt-3 block text-xs font-bold">English message</label>
        <textarea value={messageEn} onChange={(event) => setMessageEn(event.target.value)} rows={3} maxLength={500} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4">
        <p className="text-[11px] text-slate-500">{isBn ? 'Save করলে Website Admin ও Native App একই server settings থেকে আপডেট পাবে।' : 'Saving updates the shared server settings used by Website Admin and the Native App.'}</p>
        <button type="button" disabled={saving} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-orange-900/15 hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50">
          <Save className="h-4 w-4" />{saving ? (isBn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (isBn ? 'Save App Settings' : 'Save App Settings')}
        </button>
      </div>
    </section>
  );
}
