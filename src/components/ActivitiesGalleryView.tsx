import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarDays, Images } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import type { SiteSettings } from '../types/lms';
import { isSafeExternalHttpUrl, isSafeImageSrc, resolveCdnImageUrl } from '../utils/lmsLogic';

interface ActivitiesGalleryViewProps {
  settings: SiteSettings;
  lang: AppLanguage;
  onBack: () => void;
}

const CATEGORY_LABELS = [
  'All',
  'Student Achievements',
  'Class Activities',
  'Learning Moments',
  'Events',
  'Announcements',
] as const;

export function ActivitiesGalleryView({ settings, lang, onBack }: ActivitiesGalleryViewProps) {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const config = settings.photoStoryCarousel;
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const updates = useMemo(() => (config?.images || [])
    .filter((item) => item.active && isSafeImageSrc(item.url))
    .slice()
    .sort((a, b) => Number(b.featured === true) - Number(a.featured === true)
      || (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0)), [config?.images]);
  const visibleUpdates = activeCategory === 'All'
    ? updates
    : updates.filter((item) => (item.category || 'Learning Moments') === activeCategory);
  const availableCategories = CATEGORY_LABELS.filter((category) => category === 'All'
    || updates.some((item) => (item.category || 'Learning Moments') === category));
  const formatDate = (value?: string) => {
    if (!value || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return '';
    const date = new Date(value + 'T00:00:00');
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <div className="relative min-h-[70vh] overflow-hidden bg-[#050914] px-4 py-10 text-white sm:px-6 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_12%_0%,rgba(249,115,22,.16),transparent_38%),radial-gradient(ellipse_at_90%_22%,rgba(14,165,233,.12),transparent_34%)]" />
      <div className="relative mx-auto max-w-7xl">
        <button type="button" onClick={onBack} className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" /> {lang === 'bn' ? 'হোমপেজে ফিরে যান' : 'Back to homepage'}
        </button>
        <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-orange-300/20 bg-orange-400/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.18em] text-orange-200">
              <Images className="h-3.5 w-3.5" /> {lang === 'bn' ? 'আমাদের কার্যক্রম' : 'Our activities'}
            </span>
            <h1 className="text-3xl font-black leading-tight sm:text-4xl lg:text-5xl">{lang === 'bn' ? 'কার্যক্রম ও অর্জনের গল্প' : 'Activities & Achievements'}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">{lang === 'bn' ? 'শিক্ষার্থীদের সাফল্য, ক্লাসের মুহূর্ত ও আমাদের প্রতিষ্ঠানের সাম্প্রতিক আয়োজন এক জায়গায়।' : 'Student achievements, classroom moments and recent updates from our learning community.'}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-slate-300 backdrop-blur-xl">
            <span className="font-black text-white">{updates.length.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</span> {lang === 'bn' ? 'টি প্রকাশিত আপডেট' : 'published updates'}
          </div>
        </div>

        <div className="mb-7 flex flex-wrap gap-2" role="group" aria-label={lang === 'bn' ? 'ক্যাটাগরি ফিল্টার' : 'Category filters'}>
          {availableCategories.map((category) => (
            <button key={category} type="button" onClick={() => setActiveCategory(category)} aria-pressed={activeCategory === category}
              className={`rounded-full border px-4 py-2 text-xs font-bold transition ${activeCategory === category ? 'border-orange-300/50 bg-orange-500/20 text-orange-100 shadow-lg shadow-orange-950/20' : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:bg-white/[0.08]'}`}>
              {category === 'All' ? (lang === 'bn' ? 'সবগুলো' : 'All updates') : category}
            </button>
          ))}
        </div>

        {visibleUpdates.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleUpdates.map((item) => (
              <article key={item.id} className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] shadow-[0_18px_50px_rgba(0,0,0,.24)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-orange-300/30 hover:shadow-orange-950/20">
                <div className="relative overflow-hidden bg-slate-900">
                  <img src={resolveCdnImageUrl(item.url, cdnBaseUrl)} alt={lang === 'bn' ? item.altBn : item.altEn} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.035]" />
                  {item.featured && <span className="absolute left-3 top-3 rounded-full border border-amber-200/30 bg-amber-400/20 px-3 py-1 text-[10px] font-extrabold text-amber-100 backdrop-blur-md">{lang === 'bn' ? 'বিশেষ আপডেট' : 'Featured'}</span>}
                </div>
                <div className="p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-orange-300/20 bg-orange-400/10 px-2.5 py-1 text-[10px] font-bold text-orange-200">{item.category || 'Learning Moments'}</span>
                    {formatDate(item.publishedAt) && <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-400"><CalendarDays className="h-3 w-3" />{formatDate(item.publishedAt)}</span>}
                  </div>
                  <p className="min-h-12 whitespace-pre-line text-sm font-semibold leading-6 text-slate-100">{(lang === 'bn' ? item.captionBn : item.captionEn) || (lang === 'bn' ? item.altBn : item.altEn)}</p>
                  {item.sourceUrl && isSafeExternalHttpUrl(item.sourceUrl) && (
                    <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold text-sky-300 transition hover:text-sky-200">
                      {lang === 'bn' ? 'মূল Facebook পোস্ট দেখুন' : 'View original Facebook post'} <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-16 text-center">
            <Images className="mx-auto h-10 w-10 text-slate-500" />
            <h2 className="mt-4 text-lg font-extrabold">{lang === 'bn' ? 'এখনো কোনো আপডেট প্রকাশ করা হয়নি' : 'No updates published yet'}</h2>
            <p className="mt-2 text-sm text-slate-400">{lang === 'bn' ? 'নতুন কার্যক্রম ও অর্জনের ছবি শিগগিরই এখানে দেখা যাবে।' : 'New activity and achievement photos will appear here soon.'}</p>
          </div>
        )}
      </div>
    </div>
  );
}
