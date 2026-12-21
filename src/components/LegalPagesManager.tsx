import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { LegalPage, SiteSettings } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { confirmAction } from '../utils/confirmDialog';

interface Props {
  draft?: SiteSettings;
  settings?: SiteSettings;
  setDraft?: Dispatch<SetStateAction<SiteSettings>>;
  lang: AppLanguage;
  slug?: string;
}

const DEFAULT_PAGES: LegalPage[] = [
  { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', contentBn: 'এই নীতিতে Alom\'s English Center ওয়েবসাইট ও LMS ব্যবহারের সময় ব্যক্তিগত তথ্য কীভাবে ব্যবহৃত হতে পারে তা ব্যাখ্যা করা হয়েছে।\n\nতথ্যের ধরন\nঅ্যাকাউন্ট ও যোগাযোগের তথ্য, ভর্তি ও কোর্স-সংক্রান্ত তথ্য, শেখার অগ্রগতি, উপস্থিতি, সহায়তা-অনুরোধ এবং পেমেন্ট লেনদেনের রেফারেন্স/স্ট্যাটাস সেবা পরিচালনার জন্য প্রক্রিয়াকরণ করা হতে পারে।\n\nব্যবহারের উদ্দেশ্য\nঅ্যাকাউন্ট পরিচালনা, ক্লাস ও শিক্ষাসেবা প্রদান, পেমেন্ট মিলিয়ে দেখা, নিরাপত্তা, সহায়তা এবং সেবার মান উন্নয়নে প্রয়োজনীয় তথ্য ব্যবহার করা হয়।\n\nনিরাপত্তা ও যোগাযোগ\nতথ্য সুরক্ষায় যুক্তিসঙ্গত প্রযুক্তিগত ও সাংগঠনিক ব্যবস্থা নেওয়া হয়। তথ্য-সংক্রান্ত অনুরোধে support@alomsenglishcenter.com-এ যোগাযোগ করুন।', contentEn: 'We may process account and contact details, enrolment and course information, learning progress, attendance, support requests, and payment transaction references or status to operate the learning service. Information is used to manage accounts, deliver classes, reconcile payments, maintain security, and provide support. Contact support@alomsenglishcenter.com for privacy-related requests.', metaTitle: 'Privacy Policy | Alom’s English Center', metaDescription: 'Learn how Alom’s English Center handles account, learning, attendance and payment information.', published: true, showInFooter: true, order: 1 },
  { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms & Conditions', contentBn: 'Alom’s English Center-এর ওয়েবসাইট, LMS, কোর্স ও শিক্ষাসেবা ব্যবহারের মাধ্যমে আপনি প্রযোজ্য নিয়ম মেনে চলতে সম্মত হচ্ছেন।\n\nঅ্যাকাউন্টের নিরাপত্তা\nআপনার লগইন তথ্য গোপন রাখুন এবং অ্যাকাউন্টে অননুমোদিত প্রবেশের সন্দেহ হলে আমাদের জানান।\n\nশিক্ষাসেবা\nকোর্স, ক্লাস, মূল্য ও সময়সূচি সংশ্লিষ্ট কোর্সের প্রকাশিত বিবরণ অনুযায়ী পরিচালিত হবে।', contentEn: 'By using Alom’s English Center website, LMS, courses and learning services, you agree to follow the applicable rules. Keep your login credentials secure and notify us if you suspect unauthorized access. Courses, classes, prices and schedules are governed by the published details for each course.', metaTitle: 'Terms & Conditions | Alom’s English Center', metaDescription: 'Terms for using Alom’s English Center website, LMS and learning services.', published: true, showInFooter: true, order: 2 },
  { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', contentBn: 'কোর্সের ফি ফেরত বা সমন্বয়ের অনুরোধ সংশ্লিষ্ট কোর্সের শর্ত, ক্লাস/সেবা গ্রহণের অবস্থা এবং প্রযোজ্য আইন অনুযায়ী পর্যালোচনা করা হবে।\n\nঅনুরোধ জমা\nরিফান্ড বা পেমেন্ট সমন্বয়ের অনুরোধে শিক্ষার্থীর নাম, নিবন্ধিত মোবাইল/ইমেইল, কোর্স এবং লেনদেনের রেফারেন্স দিয়ে support@alomsenglishcenter.com-এ যোগাযোগ করুন।\n\nপ্রতিটি অনুরোধ যাচাই করে সিদ্ধান্ত জানানো হবে। অনুমোদিত রিফান্ড মূল পেমেন্ট চ্যানেল ও সংশ্লিষ্ট পেমেন্ট সেবাদাতার প্রক্রিয়া অনুযায়ী সম্পন্ন হতে পারে।', contentEn: 'For a refund or payment adjustment request, email support@alomsenglishcenter.com with the learner’s name, registered mobile/email, course and transaction reference. Requests are reviewed individually. Approved refunds may be processed through the original payment channel, subject to the payment provider’s procedures. Specific written course terms and applicable law take precedence.', metaTitle: 'Refund Policy | Alom’s English Center', metaDescription: 'Read the refund and payment adjustment policy for Alom’s English Center courses.', published: true, showInFooter: true, order: 3 },
];

export function LegalPagesManager({ draft, setDraft, lang, slug, settings }: Props) {
  const pages = draft?.legalPages !== undefined ? draft.legalPages : (settings?.legalPages !== undefined ? settings.legalPages : DEFAULT_PAGES);
  const [selectedId, setSelectedId] = useState(pages[0]?.id || '');
  const selected = pages.find((page) => page.id === selectedId) || pages[0];
  const update = (patch: Partial<LegalPage>) => {
    if (!setDraft || !selected) return;
    setDraft((current) => ({ ...current, legalPages: pages.map((page) => page.id === selected.id ? { ...page, ...patch } : page) }));
  };
  if (!draft || !setDraft) {
    const page = pages.find((item) => (item.slug === slug || item.id === slug) && item.published);
    if (!page) return <main className="min-h-[55vh] bg-[#050814] px-5 py-20 text-center text-white"><h1 className="text-2xl font-bold">{lang === 'bn' ? 'পেজটি পাওয়া যায়নি' : 'Page not found'}</h1><a className="mt-5 inline-block text-orange-300" href="/">← {lang === 'bn' ? 'হোমে ফিরুন' : 'Back to home'}</a></main>;
    const title = lang === 'bn' ? page.titleBn : page.titleEn;
    const content = lang === 'bn' ? page.contentBn : page.contentEn;
    return <main className="min-h-[65vh] bg-[#050814] px-4 py-12 text-slate-100"><article className="mx-auto max-w-4xl rounded-3xl border border-orange-300/20 bg-[#0b1830] p-6 shadow-2xl sm:p-10"><a href="/" className="text-sm text-orange-300">← {lang === 'bn' ? 'হোমে ফিরুন' : 'Back to home'}</a><h1 className="mt-5 text-3xl font-black text-white">{title}</h1><div className="mt-8 whitespace-pre-wrap break-words text-sm leading-8 text-slate-200">{content}</div><p className="mt-8 border-t border-white/10 pt-5 text-sm text-slate-400">support@alomsenglishcenter.com</p></article></main>;
  }
  const change = (field: keyof LegalPage, value: string | boolean) => update({ [field]: value } as Partial<LegalPage>);
  const addPage = () => {
    const next: LegalPage = { id: 'page-' + Date.now(), slug: 'new-page', titleBn: 'নতুন পেজ', titleEn: 'New Page', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', published: false, showInFooter: false, order: pages.length + 1 };
    setDraft((current) => ({ ...current, legalPages: [...pages, next] }));
    setSelectedId(next.id);
  };
  const removePage = async () => {
    if (!selected || !(await confirmAction(lang === 'bn' ? 'এই পেজটি মুছে ফেলবেন?' : 'Delete this page?', { title: lang === 'bn' ? 'পেজ মুছে ফেলুন' : 'Delete page' }))) return;
    const next = pages.filter((page) => page.id !== selected.id);
    setDraft((current) => ({ ...current, legalPages: next }));
    setSelectedId(next[0]?.id || '');
  };
  if (!selected) return <section className="rounded-2xl border border-white/10 p-5 text-white"><button onClick={addPage} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold">+ Add page</button></section>;
  const field = (label: string, key: keyof LegalPage, multiline = false) => {
    const value = String(selected[key] ?? '');
    return <label className="block space-y-1.5 text-xs font-semibold"><span>{label}</span>{multiline ? <textarea rows={7} value={value} onChange={(event) => change(key, event.target.value)} className="w-full rounded-xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white" /> : <input value={value} onChange={(event) => change(key, event.target.value)} className="h-10 w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 text-sm text-white" />}</label>;
  };
  return <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/50 p-4 text-white sm:p-6" data-testid="admin-legal-pages">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-extrabold">Legal &amp; Information Pages</h3><p className="mt-1 text-xs text-slate-400">Manage bilingual public pages. Content is displayed as plain text, not executable HTML.</p></div><button type="button" onClick={addPage} className="rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold">+ Add page</button></div>
    <div className="flex flex-wrap gap-2">{pages.map((page) => <button key={page.id} type="button" onClick={() => setSelectedId(page.id)} className={'rounded-lg border px-3 py-2 text-xs font-bold ' + (page.id === selected.id ? 'border-orange-400 bg-orange-500/15 text-orange-200' : 'border-white/10 text-slate-300')}>{page.titleEn || page.slug}</button>)}</div>
    <div className="grid gap-3 md:grid-cols-2">{field('Page title (Bangla)', 'titleBn')}{field('Page title (English)', 'titleEn')}{field('URL slug (lowercase, hyphenated)', 'slug')}{field('Meta title', 'metaTitle')}{field('Meta description', 'metaDescription')}</div>
    <div className="grid gap-3 lg:grid-cols-2">{field('Bangla content', 'contentBn', true)}{field('English content', 'contentEn', true)}</div>
    <div className="flex flex-wrap items-center gap-5 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={selected.published} onChange={(event) => change('published', event.target.checked)} /> Published</label><label className="flex items-center gap-2"><input type="checkbox" checked={selected.showInFooter} onChange={(event) => change('showInFooter', event.target.checked)} /> Show in footer</label><button type="button" onClick={removePage} className="ml-auto rounded-lg border border-rose-400/30 px-3 py-2 font-bold text-rose-300">Delete page</button></div>
    <p className="text-[11px] text-slate-400">Save or publish changes using the CMS “Publish Live” control above. Only published pages are visible publicly.</p>
  </section>;
}
