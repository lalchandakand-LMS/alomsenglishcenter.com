import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Code, CreditCard, GraduationCap, Image, MousePointer2, PauseCircle, Save, ShieldCheck, Smartphone, UserPlus, Video } from 'lucide-react';
import type { MobileAppControlSettings, SiteSettings } from '../types/lms';
import { ImagePickerField } from './ImagePickerField';
import { AdminVisualEffectsPanel } from './AdminVisualEffectsPanel';

interface AdminAppControlTabProps {
  draft: SiteSettings;
  onSaveSettings: (override?: SiteSettings) => Promise<boolean>;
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
  { key: 'maintenanceMode', titleBn: 'Maintenance Mode', titleEn: 'Maintenance Mode', descriptionBn: 'চালু করলে Public Website ও App সাময়িকভাবে maintenance page দেখাবে। Admin access চালু থাকবে।', descriptionEn: 'Show a maintenance page on the public website and app while keeping Admin access.', icon: PauseCircle },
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
  const [messageBn, setMessageBn] = useState(draft.appSettings?.maintenanceMessageBn || 'ওয়েবসাইট ও অ্যাপ সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  const [messageEn, setMessageEn] = useState(draft.appSettings?.maintenanceMessageEn || 'The website and app are temporarily under maintenance. Please try again shortly.');
  const [protectContextMenu, setProtectContextMenu] = useState(draft.securitySettings?.protectContextMenu ?? true);
  const [blockDevToolsShortcuts, setBlockDevToolsShortcuts] = useState(draft.securitySettings?.blockDevToolsShortcuts ?? true);
  const [customAdminPath, setCustomAdminPath] = useState(draft.securitySettings?.customAdminPath || '');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setValues({ ...defaults, ...appDefaults, ...(draft.appSettings || {}) });
    setMessageBn(draft.appSettings?.maintenanceMessageBn || 'ওয়েবসাইট ও অ্যাপ সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    setMessageEn(draft.appSettings?.maintenanceMessageEn || 'The website and app are temporarily under maintenance. Please try again shortly.');
    setProtectContextMenu(draft.securitySettings?.protectContextMenu ?? true);
    setBlockDevToolsShortcuts(draft.securitySettings?.blockDevToolsShortcuts ?? true);
    setCustomAdminPath(draft.securitySettings?.customAdminPath || '');
  }, [draft.appSettings, draft.securitySettings]);

  const isBn = lang === 'bn';
  const normalizedAdminPath = customAdminPath.trim().toLowerCase();
  const reservedAdminPaths = new Set(['admin', 'admin-secret', 'api', 'uploads', 'courses', 'course', 'teachers', 'teacher', 'store', 'register', 'login', 'robots-txt', 'sitemap-xml', 'guardian', 'classroom', 'branch-manager', 'programs', 'free-lessons', 'verify-cert', 'live-classes', 'my-learning', 'home', 'about', 'contact', 'admission', 'portal-control-x', 'setup', 'install', 'health', 'favicon', 'manifest', 'sw', 'registersw']);
  const customAdminPathValid = !normalizedAdminPath || (
    normalizedAdminPath.length >= 6 && normalizedAdminPath.length <= 48 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedAdminPath) &&
    !reservedAdminPaths.has(normalizedAdminPath)
  );
  const update = (key: keyof typeof defaults, value: boolean) => setValues((current) => ({ ...current, [key]: value }));

  const updateText = (key: keyof MobileAppControlSettings, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setValidationError('');
    const appName = String(values.appName || '').trim();
    const colorKeys = ['primaryColor', 'accentColor', 'splashBackgroundColor'] as const;
    if (appName.length < 2 || appName.length > 80) {
      setValidationError(isBn ? 'App Name ২ থেকে ৮০ অক্ষরের মধ্যে দিন।' : 'App Name must be between 2 and 80 characters.');
      return;
    }
    if (colorKeys.some((key) => !/^#[0-9a-fA-F]{6}$/.test(String(values[key] || '')))) {
      setValidationError(isBn ? 'সব রং #RRGGBB ফরম্যাটে দিন।' : 'Enter all colors in #RRGGBB format.');
      return;
    }
    if (!safeAssetUrl(String(values.logoUrl || '')) || !safeAssetUrl(String(values.launcherIconUrl || '')) || !safeAssetUrl(String(values.splashLogoUrl || ''))) {
      setValidationError(isBn ? 'ছবির URL অবশ্যই https:// অথবা /uploads/ দিয়ে শুরু হতে হবে।' : 'Image URLs must start with https:// or a site-relative / path.');
      return;
    }
    if (!customAdminPathValid) {
      setValidationError(isBn ? 'Admin URL ৬–৪৮ অক্ষরের হতে হবে; শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও একক hyphen ব্যবহার করুন।' : 'Admin URL must be 6–48 characters using lowercase letters, numbers and single hyphens.');
      return;
    }
    const saved = await onSaveSettings({
      ...draft,
      appSettings: {
        ...(draft.appSettings || {}),
        ...values,
        appName,
        maintenanceMessageBn: messageBn.trim(),
        maintenanceMessageEn: messageEn.trim(),
      },
      securitySettings: { ...(draft.securitySettings || { hideAdminNavLink: true, requirePinAndOtp: true, adminContactEmail: '' }), protectContextMenu, blockDevToolsShortcuts, customAdminPath: normalizedAdminPath },
    });
    if (saved) {
      const nextPath = normalizedAdminPath ? '/' + normalizedAdminPath : '/admin-secret';
      window.location.assign(window.location.origin + nextPath);
    }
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
          <div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-orange-300">AEC · Website & App</p><h2 className="text-xl font-black">{isBn ? 'Website & App Controls' : 'Website & App Controls'}</h2></div>
        </div>
        <p className="mt-3 max-w-3xl text-xs leading-6 text-slate-300">{isBn ? 'Website ও Native App-এর maintenance এবং feature access নিয়ন্ত্রণ করুন। একই shared settings-এ পরিবর্তন সংরক্ষিত হবে।' : 'Manage website and native app maintenance and feature availability directly from this Admin panel. Changes are stored in the existing shared settings.'}</p>
      </header>

      <div role="note" className="flex gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs leading-5 text-amber-700 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{isBn ? 'গুরুত্বপূর্ণ: Maintenance Mode চালু করলে Public Website ও Native App maintenance-এ যাবে; Admin access চালু থাকবে। অন্য feature switch-গুলো শুধু Native App-এর জন্য। Website ও App একই Admin account ব্যবহার করে—আলাদা Admin তৈরি হয় না।' : 'Important: Maintenance Mode pauses the public website and app while preserving Admin sign-in and Admin control access. Browser-side protection only discourages casual inspection; it cannot fully hide code delivered to a browser.'}</p>
      </div>

      <AdminVisualEffectsPanel draft={draft} onSaveSettings={onSaveSettings} saving={saving} lang={lang} />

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
        <h3 className="text-sm font-extrabold">{isBn ? 'Maintenance Message' : 'Maintenance Message'}</h3>
        <p className="mt-1 text-[11px] text-slate-500">{isBn ? 'Maintenance Mode চালু থাকলে Public Website ও Native App—দুই জায়গাতেই এই বার্তাটি দেখানো হবে।' : 'This message is shown on the public website and in the native app while Maintenance Mode is enabled.'}</p>
        <label className="mt-4 block text-xs font-bold">{isBn ? 'বাংলা বার্তা' : 'Bangla message'}</label>
        <textarea value={messageBn} onChange={(event) => setMessageBn(event.target.value)} rows={3} maxLength={500} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <label className="mt-3 block text-xs font-bold">English message</label>
        <textarea value={messageEn} onChange={(event) => setMessageEn(event.target.value)} rows={3} maxLength={500} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
      </section>

      <section className="rounded-2xl border border-slate-500/15 bg-white/70 p-4 dark:bg-slate-950/35">
        <div className="mb-3 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-orange-500" /><h3 className="text-sm font-extrabold">{isBn ? 'Website Source Protection' : 'Website Source Protection'}</h3></div>
        <p className="mb-4 text-[11px] leading-5 text-slate-500">{isBn ? 'সাধারণ ভিজিটরের জন্য Right Click ও source-view shortcut নিরুৎসাহিত করবে। এটি নিরাপত্তার বিকল্প নয়—ব্রাউজারে পাঠানো HTML/CSS/JS অভিজ্ঞ ব্যবহারকারী দেখতে পারেন।' : 'Discourages casual visitors from using the context menu and source-view shortcuts. This is not a security boundary—experienced users can still inspect HTML, CSS and JavaScript sent to their browser.'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" role="switch" aria-checked={protectContextMenu} onClick={() => setProtectContextMenu(value => !value)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-3 text-left">
            <span className="flex items-center gap-2 text-xs font-bold"><MousePointer2 className="h-4 w-4 text-orange-500" />{isBn ? 'Right Click বন্ধ' : 'Discourage Right Click'}</span>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${protectContextMenu ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'}`}>{protectContextMenu ? 'ON' : 'OFF'}</span>
          </button>
          <button type="button" role="switch" aria-checked={blockDevToolsShortcuts} onClick={() => setBlockDevToolsShortcuts(value => !value)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-3 text-left">
            <span className="flex items-center gap-2 text-xs font-bold"><Code className="h-4 w-4 text-orange-500" />{isBn ? 'Source Shortcut বাধা' : 'Discourage Source Shortcuts'}</span>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${blockDevToolsShortcuts ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'}`}>{blockDevToolsShortcuts ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-orange-500/25 bg-white/70 p-4 dark:bg-slate-950/35" data-testid="admin-custom-private-url">
        <div className="mb-2 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-orange-500" /><h3 className="text-sm font-extrabold">{isBn ? 'নিজস্ব Private Admin URL' : 'Custom Private Admin URL'}</h3></div>
        <p className="mb-3 text-[11px] leading-5 text-slate-500">{isBn ? 'Admin প্যানেলে প্রবেশের জন্য নিজের URL নাম দিন। ফাঁকা রাখলে /admin-secret fallback ব্যবহার হবে। URL গোপন রাখা অতিরিক্ত সুরক্ষা; Admin Login ও PIN অবশ্যই প্রয়োজন।' : 'Choose a private URL for the Admin panel. Leave blank to use the /admin-secret fallback. A private URL is only an extra discovery barrier; Admin sign-in and PIN are still required.'}</p>
        <label className="block text-xs font-bold">{isBn ? 'Private URL নাম' : 'Private URL name'}</label>
        <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
          <span className="shrink-0 text-xs text-slate-500">{typeof window !== 'undefined' ? window.location.origin : 'https://alomsenglishcenter.com'}/</span>
          <input value={customAdminPath} onChange={(event) => setCustomAdminPath(event.target.value.toLowerCase().replace(/^\/+/, ''))} maxLength={48} autoComplete="off" spellCheck={false} placeholder="my-private-admin" className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" aria-invalid={!customAdminPathValid} />
        </div>
        <p className={`mt-2 text-[10px] ${customAdminPathValid ? 'text-slate-500' : 'text-rose-500'}`}>{customAdminPathValid ? (isBn ? '৬–৪৮ অক্ষর · a-z, 0-9 ও single hyphen' : '6–48 characters · a-z, 0-9 and single hyphens') : (isBn ? 'URL নামটি সঠিক নয় বা সংরক্ষিত route ব্যবহার করা হয়েছে।' : 'Invalid URL name or reserved route.')}</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[11px] text-slate-500">{isBn ? 'Save করলে Website Admin ও Native App একই server settings থেকে আপডেট পাবে।' : 'Saving updates the shared server settings used by Website Admin and the Native App.'}</p>
          {validationError && <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">{validationError}</p>}
        </div>
        <button type="button" disabled={saving} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-orange-900/15 hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50">
          <Save className="h-4 w-4" />{saving ? (isBn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (isBn ? 'Save Security & Maintenance Settings' : 'Save Settings')}
        </button>
      </div>
    </section>
  );
}
