import { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Code, CreditCard, GraduationCap, MousePointer2, PauseCircle, Save, ShieldCheck, Smartphone, UserPlus, Video } from 'lucide-react';
import type { MobileAppControlSettings, SiteSettings } from '../types/lms';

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

export function AdminAppControlTab({ draft, onSaveSettings, saving, lang }: AdminAppControlTabProps) {
  const [values, setValues] = useState<MobileAppControlSettings>({ ...defaults, ...(draft.appSettings || {}) });
  const [messageBn, setMessageBn] = useState(draft.appSettings?.maintenanceMessageBn || 'ওয়েবসাইট ও অ্যাপ সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  const [messageEn, setMessageEn] = useState(draft.appSettings?.maintenanceMessageEn || 'The website and app are temporarily under maintenance. Please try again shortly.');
  const [protectContextMenu, setProtectContextMenu] = useState(draft.securitySettings?.protectContextMenu ?? true);
  const [blockDevToolsShortcuts, setBlockDevToolsShortcuts] = useState(draft.securitySettings?.blockDevToolsShortcuts ?? true);
  const [customAdminPath, setCustomAdminPath] = useState(draft.securitySettings?.customAdminPath || '');

  useEffect(() => {
    setValues({ ...defaults, ...(draft.appSettings || {}) });
    setMessageBn(draft.appSettings?.maintenanceMessageBn || 'ওয়েবসাইট ও অ্যাপ সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    setMessageEn(draft.appSettings?.maintenanceMessageEn || 'The website and app are temporarily under maintenance. Please try again shortly.');
    setProtectContextMenu(draft.securitySettings?.protectContextMenu ?? true);
    setBlockDevToolsShortcuts(draft.securitySettings?.blockDevToolsShortcuts ?? true);
    setCustomAdminPath(draft.securitySettings?.customAdminPath || '');
  }, [draft.appSettings, draft.securitySettings]);

  const isBn = lang === 'bn';
  const normalizedAdminPath = customAdminPath.trim().toLowerCase();
  const reservedAdminPaths = new Set(['admin', 'api', 'uploads', 'courses', 'course', 'teachers', 'teacher', 'store', 'register', 'login', 'robots-txt', 'sitemap-xml', 'guardian', 'classroom', 'branch-manager']);
  const customAdminPathValid = !normalizedAdminPath || (
    normalizedAdminPath.length >= 6 && normalizedAdminPath.length <= 48 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedAdminPath) &&
    !reservedAdminPaths.has(normalizedAdminPath)
  );
  const update = (key: keyof typeof defaults, value: boolean) => setValues((current) => ({ ...current, [key]: value }));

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

      <section className="rounded-2xl border border-orange-500/20 bg-white/70 p-4 dark:bg-slate-950/35">
        <div className="mb-3 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-orange-500" /><h3 className="text-sm font-extrabold">{isBn ? 'নিজস্ব Admin URL' : 'Custom Admin URL'}</h3></div>
        <p className="mb-3 text-[11px] leading-5 text-slate-500">{isBn ? 'নিজের পছন্দমতো একটি URL নাম দিন। ফাঁকা রাখলে সার্ভারের private route ব্যবহার হবে। এটি অতিরিক্ত গোপনীয়তার স্তর—Admin login ও PIN নিরাপত্তা অপরিবর্তিত থাকবে।' : 'Choose a private URL name for the Admin entry. Leave blank to use the server fallback route. This is an extra discovery barrier; Admin login and PIN security remain required.'}</p>
        <label className="block text-xs font-bold" htmlFor="aec-custom-admin-path">{isBn ? 'URL নাম (শুধু a-z, 0-9 ও hyphen)' : 'URL name (a-z, 0-9 and hyphens only)'}</label>
        <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
          <span className="shrink-0 text-xs text-slate-500">{typeof window !== 'undefined' ? window.location.origin : 'https://alomsenglishcenter.com'}/</span>
          <input id="aec-custom-admin-path" value={customAdminPath} onChange={(event) => setCustomAdminPath(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 48))} minLength={6} maxLength={48} placeholder="my-private-admin-portal" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-slate-900 outline-none dark:text-white" />
        </div>
        <p className={`mt-2 text-[10px] ${customAdminPathValid ? 'text-slate-500' : 'font-semibold text-rose-600 dark:text-rose-400'}`}>{customAdminPathValid ? (isBn ? 'কমপক্ষে ৬ অক্ষর। শুধু ছোট হাতের a-z, 0-9 ও একক hyphen ব্যবহার করুন। ফাঁকা রাখলে server fallback URL থাকবে।' : 'Use 6–48 lowercase letters, numbers and single hyphens. Leave blank to use the server fallback URL.') : (isBn ? 'URL নামটি সঠিক নয়। ৬–৪৮ অক্ষর দিন; শুরু/শেষে বা পরপর hyphen নয় এবং সংরক্ষিত নাম ব্যবহার করা যাবে না।' : 'Invalid URL name. Use 6–48 characters, no leading/trailing or repeated hyphens, and avoid reserved names.')}</p>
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4">
        <p className="text-[11px] text-slate-500">{isBn ? 'Save করলে Website Admin ও Native App একই server settings থেকে আপডেট পাবে।' : 'Saving updates the shared server settings used by Website Admin and the Native App.'}</p>
        <button type="button" disabled={saving || !customAdminPathValid} onClick={async () => {
          const saved = await onSaveSettings({ ...draft, appSettings: { ...(draft.appSettings || {}), ...values, maintenanceMessageBn: messageBn.trim(), maintenanceMessageEn: messageEn.trim() }, securitySettings: { ...(draft.securitySettings || { hideAdminNavLink: true, requirePinAndOtp: true, adminContactEmail: '' }), protectContextMenu, blockDevToolsShortcuts, customAdminPath: customAdminPath.trim() } });
          if (saved && customAdminPath.trim()) {
            window.location.assign(`${window.location.origin}/${customAdminPath.trim()}`);
          }
        }} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-orange-900/15 hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50">
          <Save className="h-4 w-4" />{saving ? (isBn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (isBn ? 'Save Security & Maintenance Settings' : 'Save Settings')}
        </button>
      </div>
    </section>
  );
}
