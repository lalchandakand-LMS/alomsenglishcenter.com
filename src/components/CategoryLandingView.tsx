import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Search, Sparkles } from 'lucide-react';
import type { Course, Enrollment, SiteSettings } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { isSafeImageSrc, normalizeHexColor, resolveCdnImageUrl } from '../utils/lmsLogic';

interface CategoryLandingViewProps {
  categorySlug: string;
  courses: Course[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  onNavigateCategory: (slug: string) => void;
  lang: AppLanguage;
}

export function CategoryLandingView({
  categorySlug,
  courses,
  enrollments,
  settings,
  onBack,
  onOpenCourse,
  onNavigateCategory,
  lang,
}: CategoryLandingViewProps) {
  const [query, setQuery] = useState('');
  const categories = (settings.categories || SEED_SITE_SETTINGS.categories || [])
    .filter((item) => item.active)
    .sort((a, b) => a.order - b.order);
  const activeCategory = categories.find((item) => item.slug === categorySlug);
  const allCourses = categorySlug === 'all';
  const accentFrom = normalizeHexColor(activeCategory?.colorFrom, '#E11D48');
  const accentTo = normalizeHexColor(activeCategory?.colorTo, '#312E81');
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const enrollmentMap = useMemo(() => new Map(enrollments.map((item) => [item.courseId, item])), [enrollments]);
  const visibleCourses = courses.filter((course) => {
    if (!course.published || course.trashed) return false;
    if (!allCourses && course.category !== categorySlug) return false;
    const searchable = [course.title, course.titleBn, course.subtitle, course.subtitleBn, course.instructorName]
      .filter(Boolean).join(' ').toLocaleLowerCase();
    return searchable.includes(query.trim().toLocaleLowerCase());
  });
  const title = allCourses
    ? (lang === 'bn' ? 'সকল কোর্স ও ব্যাচ' : 'All Courses & Batches')
    : (lang === 'bn' ? activeCategory?.nameBn : activeCategory?.nameEn) || (lang === 'bn' ? 'কোর্স ক্যাটাগরি' : 'Course Category');
  const description = allCourses
    ? (lang === 'bn' ? 'আপনার লক্ষ্য অনুযায়ী কোর্স বেছে নিন এবং শেখা শুরু করুন।' : 'Choose the course that matches your goals and start learning.')
    : (lang === 'bn'
      ? `${title} বিভাগের সকল প্রকাশিত কোর্স, ব্যাচ ও শেখার উপকরণ এক জায়গায়।`
      : `Explore published ${title} courses, batches and learning resources in one place.`);
  const promo = (settings.heroSliders || []).filter((slide) => slide.active).sort((a, b) => a.order - b.order)[0];

  return (
    <main className="min-h-screen bg-[#F7F9FC] text-slate-900" data-testid="category-landing-page">
      {promo && (
        <div className="bg-gradient-to-r from-[#5B1018] via-[#7F1725] to-[#123B35] text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-200">{lang === 'bn' ? promo.badgeBn : promo.badgeEn}</p>
              <p className="truncate text-sm font-extrabold sm:text-base">{lang === 'bn' ? promo.titleBn : promo.titleEn}</p>
            </div>
            {promo.linkUrl && /^\/(?!\/)|^https:\/\//i.test(promo.linkUrl) && (
              <a href={promo.linkUrl} className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500">
                {lang === 'bn' ? promo.ctaBn : promo.ctaEn}
              </a>
            )}
          </div>
        </div>
      )}

      <section className="bg-gradient-to-b from-[#061323] to-[#0A1D35] px-4 py-9 text-white sm:py-12">
        <div className="mx-auto max-w-7xl">
          <button type="button" onClick={onBack} className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" /> {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
          </button>
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold tracking-[0.16em] text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" /> {settings.brandName || "Alom's English Center"}
            </span>
            <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl" style={{ backgroundImage: `linear-gradient(100deg,#fff,${accentFrom},${accentTo})`, backgroundClip: 'text', color: 'transparent' }}>{title}</h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-300">{description}</p>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => onNavigateCategory('all')} className={`rounded-lg px-4 py-2 text-xs font-bold transition ${allCourses ? 'bg-white text-slate-950' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10'}`}>{lang === 'bn' ? 'সব কোর্স' : 'All Courses'}</button>
            {categories.map((category) => (
              <button key={category.id} type="button" onClick={() => onNavigateCategory(category.slug)} className={`rounded-lg px-4 py-2 text-xs font-bold transition ${category.slug === categorySlug ? 'bg-white text-slate-950' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10'}`}>
                {lang === 'bn' ? category.nameBn : category.nameEn}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.15em]" style={{ color: accentFrom }}>{lang === 'bn' ? 'আপনার শেখার পথ' : 'YOUR LEARNING PATH'}</p>
            <h2 className="mt-1 text-xl font-black sm:text-2xl">{allCourses ? (lang === 'bn' ? 'প্রকাশিত কোর্সসমূহ' : 'Published Courses') : (lang === 'bn' ? `${title} কোর্সসমূহ` : `${title} Courses`)}</h2>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={lang === 'bn' ? 'কোর্স খুঁজুন...' : 'Search courses...'} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15" />
          </label>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5" style={{ backgroundImage: `linear-gradient(135deg,${accentFrom}0D,${accentTo}0A)` }}>
          {visibleCourses.length ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleCourses.map((course) => {
                const enrollment = enrollmentMap.get(course.id);
                const thumbnail = course.thumbnailUrl && isSafeImageSrc(course.thumbnailUrl) ? resolveCdnImageUrl(course.thumbnailUrl, cdnBaseUrl) : '';
                return (
                  <article key={course.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-xl">
                    <button type="button" onClick={() => onOpenCourse(course)} className="block w-full text-left">
                      <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                        {thumbnail ? <img src={thumbnail} alt={course.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50"><BookOpen className="h-10 w-10 text-emerald-600" /></div>}
                        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[10px] font-extrabold text-slate-800 shadow">{course.category}</span>
                      </div>
                      <div className="space-y-2 p-4">
                        <h3 className="line-clamp-2 min-h-11 text-base font-extrabold text-slate-900">{lang === 'bn' ? course.titleBn || course.title : course.title}</h3>
                        <p className="line-clamp-2 min-h-10 text-xs leading-5 text-slate-500">{lang === 'bn' ? course.subtitleBn || course.subtitle : course.subtitle}</p>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                          <div>
                            <p className="text-sm font-black text-emerald-700">{course.priceBdt === 0 ? (lang === 'bn' ? 'ফ্রি' : 'Free') : formatLocalizedBdt(course.priceBdt, lang)}</p>
                            {course.originalPriceBdt && course.originalPriceBdt > course.priceBdt && <p className="text-[10px] text-slate-400 line-through">{formatLocalizedBdt(course.originalPriceBdt, lang)}</p>}
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white">{enrollment ? (lang === 'bn' ? 'শেখা চালিয়ে যান' : 'Continue') : (lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View Details')} <ArrowRight className="h-3.5 w-3.5" /></span>
                        </div>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <BookOpen className="mx-auto mb-3 h-9 w-9 text-slate-400" />
              <h3 className="text-base font-extrabold text-slate-800">{lang === 'bn' ? 'এখনো কোনো কোর্স প্রকাশ করা হয়নি' : 'No courses published yet'}</h3>
              <p className="mt-1 text-sm text-slate-500">{lang === 'bn' ? 'অন্য ক্যাটাগরি দেখুন অথবা Admin Panel থেকে কোর্স প্রকাশ করুন।' : 'Try another category or publish a course from the Admin Panel.'}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-[#071626] px-5 py-5 text-xs font-semibold text-slate-200">
          <span className="text-emerald-300">✓ {lang === 'bn' ? 'লাইভ ও রেকর্ডেড ক্লাস' : 'Live & recorded lessons'}</span>
          <span className="text-sky-300">✓ {lang === 'bn' ? 'টাইমড পরীক্ষা ও কুইজ' : 'Timed exams & quizzes'}</span>
          <span className="text-amber-300">✓ {lang === 'bn' ? 'ভেরিফায়েড সার্টিফিকেট' : 'Verified certificates'}</span>
        </div>
      </section>
    </main>
  );
}
