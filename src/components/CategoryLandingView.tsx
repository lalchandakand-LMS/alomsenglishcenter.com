import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, BookOpen, CheckCircle2, Clock3, FileText, GraduationCap, Headphones, MessageCircle, Phone, Radio, Search, Sparkles, Star, Users, Video } from 'lucide-react';
import type { Course, CourseBatch, Enrollment, SiteSettings } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { filterCourses, isSafeImageSrc, normalizeHexColor, resolveCdnImageUrl } from '../utils/lmsLogic';
import { getVisibleHeroSlides } from '../utils/heroSliderSchedule';

interface CategoryLandingViewProps {
  categorySlug: string;
  courses: Course[];
  courseBatches: CourseBatch[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  query: string;
  onQueryChange: (query: string) => void;
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  onNavigateCategory: (slug: string) => void;
  lang: AppLanguage;
}

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Advanced', 'All Levels'] as const;
const DEFAULT_FEATURES = [
  { titleBn: 'লাইভ ইন্টারঅ্যাকটিভ ক্লাস', titleEn: 'Live Interactive Classes', descBn: 'শিক্ষকের সঙ্গে সরাসরি ক্লাস, প্রশ্নোত্তর ও গাইডলাইন।', descEn: 'Join live sessions, ask questions and get guided feedback.', Icon: Radio },
  { titleBn: 'রেকর্ডেড ভিডিও লেসন', titleEn: 'Recorded Video Lessons', descBn: 'নিজের সুবিধামতো সময়ে বারবার পাঠ দেখুন।', descEn: 'Revisit structured lessons whenever you need.', Icon: Video },
  { titleBn: 'IELTS মক টেস্ট', titleEn: 'IELTS Mock Tests', descBn: 'পরীক্ষার পরিবেশে নিজের প্রস্তুতি যাচাই করুন।', descEn: 'Practice with timed tests in an exam-like format.', Icon: FileText },
  { titleBn: 'দক্ষ মেন্টর', titleEn: 'Expert Mentors', descBn: 'অভিজ্ঞ শিক্ষকের কাছ থেকে প্রয়োজনীয় পরামর্শ নিন।', descEn: 'Get guidance and feedback from experienced teachers.', Icon: GraduationCap },
  { titleBn: 'স্পিকিং প্র্যাকটিস', titleEn: 'Speaking Practice', descBn: 'নিয়মিত অনুশীলনে আত্মবিশ্বাস ও fluency বাড়ান।', descEn: 'Build confidence and fluency through regular practice.', Icon: Headphones },
  { titleBn: 'প্রগ্রেস ট্র্যাকিং', titleEn: 'Progress Tracking', descBn: 'আপনার শেখার অগ্রগতি পর্যবেক্ষণ করুন।', descEn: 'Track your learning progress and preparation.', Icon: CheckCircle2 },
  { titleBn: 'স্টাডি রিসোর্স', titleEn: 'Study Resources', descBn: 'নোট, worksheet ও practice materials পান।', descEn: 'Access notes, worksheets and practice materials.', Icon: BookOpen },
  { titleBn: 'সার্টিফিকেট', titleEn: 'Course Certificate', descBn: 'কোর্সের শর্ত পূরণ করে সার্টিফিকেট অর্জন করুন।', descEn: 'Earn a certificate after meeting course requirements.', Icon: Award },
];
function categorySeoSlug(value: string): string { return value.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

const DEFAULT_FAQS = [
  { qBn: 'IELTS কোর্সে ভর্তি হতে কি আগে থেকে ইংরেজি জানা প্রয়োজন?', qEn: 'Do I need prior English knowledge to join IELTS preparation?', aBn: 'আপনার বর্তমান দক্ষতা অনুযায়ী উপযুক্ত লেভেলের কোর্স বেছে নিতে পারবেন। প্রয়োজনে ভর্তি হওয়ার আগে আমাদের সঙ্গে কথা বলুন।', aEn: 'Choose a course level that matches your current ability. Contact our team if you need help selecting a batch.' },
  { qBn: 'অনলাইন ও অফলাইন—দুই ধরনের ক্লাস কি আছে?', qEn: 'Are both online and offline classes available?', aBn: 'চলমান ব্যাচ ও শাখাভিত্তিক ক্লাসের তথ্য জানতে যোগাযোগ করুন।', aEn: 'Contact our team for current batch and branch availability.' },
  { qBn: 'কোর্সে কি মক টেস্ট ও স্পিকিং প্র্যাকটিস থাকবে?', qEn: 'Are mock tests and speaking practice included?', aBn: 'প্রতিটি কোর্সের বিস্তারিত অংশে অন্তর্ভুক্ত ক্লাস, পরীক্ষা ও অনুশীলনের তথ্য দেওয়া আছে।', aEn: 'Check each course detail for its included lessons, tests and practice activities.' },
  { qBn: 'কোর্সে ভর্তি হওয়ার নিয়ম কী?', qEn: 'How can I enroll in a course?', aBn: 'পছন্দের কোর্সের বিস্তারিত খুলে ভর্তি প্রক্রিয়া অনুসরণ করুন। প্রয়োজনে হটলাইনে যোগাযোগ করুন।', aEn: 'Open your preferred course and follow the enrollment steps. Call our hotline for assistance.' },
];

function safeImage(src: string | undefined, cdnBaseUrl?: string): string {
  if (!src || !isSafeImageSrc(src)) return '';
  return resolveCdnImageUrl(src, cdnBaseUrl);
}

export function CategoryLandingView({ categorySlug, courses, courseBatches, enrollments, settings, query, onQueryChange: setQuery, onBack, onOpenCourse, onNavigateCategory, lang }: CategoryLandingViewProps) {
  const [selectedLevel, setSelectedLevel] = useState<(typeof LEVELS)[number]>('All');
  const [selectedBatchKey, setSelectedBatchKey] = useState('All');
  const [selectedMonthKey, setSelectedMonthKey] = useState('All');
  useEffect(() => {
    setSelectedBatchKey('All');
    setSelectedMonthKey('All');
  }, [categorySlug, query, selectedLevel]);
  const categories = (settings.categories || SEED_SITE_SETTINGS.categories || []).filter((item) => item.active).sort((a, b) => a.order - b.order);
  const activeCategory = categories.find((item) => item.slug === categorySlug || categorySeoSlug(item.slug) === categorySlug);
  const allCourses = categorySlug === 'all';
  const title = allCourses ? (lang === 'bn' ? 'সকল কোর্স ও ব্যাচ' : 'All Courses & Batches') : ((lang === 'bn' ? activeCategory?.nameBn : activeCategory?.nameEn) || categorySlug);
  const isIelts = categorySlug.toLowerCase() === 'ielts' || title.toLowerCase().includes('ielts');
  const accentFrom = normalizeHexColor(activeCategory?.colorFrom, '#F97316');
  const accentTo = normalizeHexColor(activeCategory?.colorTo, '#0F766E');
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const enrollmentMap = useMemo(() => new Map(enrollments.map((item) => [item.courseId, item])), [enrollments]);
  const publishedCategoryCourses = courses.filter((course) =>
    course.published && !course.trashed && (allCourses || course.category === (activeCategory?.slug || categorySlug))
  );
  const categoryCourses = filterCourses(publishedCategoryCourses, { level: selectedLevel, searchQuery: query });
  const categoryCourseIds = new Set(categoryCourses.map((course) => course.id));
  const categoryBatches = courseBatches.filter((batch) => batch.active && categoryCourseIds.has(batch.courseId));
  const monthKeyFor = (value?: string) => {
    const match = value?.match(/^(\d{4})-(\d{2})/);
    return match ? `${match[1]}-${match[2]}` : '';
  };
  const monthLabelFor = (key: string) => {
    const [year, month] = key.split('-').map(Number);
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, month - 1, 1));
  };
const monthKeysForBatch = (batch: CourseBatch) => {
    const startKey = monthKeyFor(batch.startsAt);
    if (!startKey) return [];
    const requestedEndKey = monthKeyFor(batch.endsAt);
    const endKey = requestedEndKey && requestedEndKey >= startKey ? requestedEndKey : startKey;
    const [startYear, startMonth] = startKey.split('-').map(Number);
    const [endYear, endMonth] = endKey.split('-').map(Number);
    const cursor = new Date(startYear, startMonth - 1, 1);
    const finalMonth = new Date(endYear, endMonth - 1, 1);
    const keys: string[] = [];
    while (cursor <= finalMonth && keys.length < 60) {
      keys.push(String(cursor.getFullYear()) + '-' + String(cursor.getMonth() + 1).padStart(2, '0'));
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return keys;
  };
  const batchLabel = (name: string) => name.replace(/\bphase\s*(\d+)\b/i, 'Batch $1').trim();
  const categoryBatchGroups = categoryBatches.reduce<Array<{ key: string; label: string }>>((groups, batch) => {
    const label = batchLabel(batch.name);
    const key = label.toLocaleLowerCase();
    if (!groups.some((group) => group.key === key)) groups.push({ key, label });
    return groups;
  }, []);
  const categoryMonthOptions = Array.from(new Set(categoryBatches
    .filter((batch) => selectedBatchKey === 'All' || batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)
    .flatMap((batch) => monthKeysForBatch(batch)))).sort();
  const visibleCourses = categoryCourses.filter((course) => {
    const matchingBatches = categoryBatches.filter((batch) => batch.courseId === course.id);
    if (selectedBatchKey !== 'All' && !matchingBatches.some((batch) => batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)) return false;
    if (selectedMonthKey !== 'All' && !matchingBatches.some((batch) =>
      monthKeysForBatch(batch).includes(selectedMonthKey) &&
      (selectedBatchKey === 'All' || batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)
    )) return false;
    return true;
  });
  const description = allCourses
    ? (lang === 'bn' ? 'আপনার লক্ষ্য অনুযায়ী কোর্স বেছে নিন এবং শেখা শুরু করুন।' : 'Choose the course that matches your goals and start learning.')
    : isIelts
      ? (lang === 'bn' ? 'IELTS Academic ও General Training প্রস্তুতির জন্য সাজানো লেসন, মক টেস্ট, স্পিকিং প্র্যাকটিস ও অভিজ্ঞ মেন্টর—সব এক জায়গায়।' : 'Structured lessons, mock tests, speaking practice and expert guidance for IELTS Academic and General Training.')
      : (lang === 'bn' ? title + ' বিভাগের সকল প্রকাশিত কোর্স, ব্যাচ ও শেখার উপকরণ এক জায়গায়।' : 'Explore published ' + title + ' courses, batches and learning resources in one place.');
  const promo = getVisibleHeroSlides(settings.heroSliders)[0];
  const teachers = (settings.teachers || []).filter((teacher) => teacher.active);
  const relevantTeachers = isIelts ? teachers.filter((teacher) => /ielts|english|speaking|writing/i.test([teacher.specialty, teacher.specialtyBn, teacher.subjects, teacher.subjectsBn, teacher.title, teacher.titleBn].filter(Boolean).join(' '))) : teachers;
  const displayTeachers = relevantTeachers.length ? relevantTeachers : teachers;
  const testimonials = (settings.testimonials || []).filter((item) => item.active !== false);
  const faqItems = (settings.faqItems || []).filter((item) => item.active).sort((a, b) => a.order - b.order);
  const displayedFaqs = faqItems.length ? faqItems : DEFAULT_FAQS;
  const storyImages = Array.from(new Set(testimonials.map((item) => safeImage(item.imageUrl, cdnBaseUrl)).filter(Boolean))).slice(0, 6);
  const onlineFeatures = (settings.onlineFeatures || []).filter(Boolean);
  const features = onlineFeatures.length ? onlineFeatures.slice(0, 8).map((feature, index) => ({
    id: feature.id, title: lang === 'bn' ? feature.titleBn : feature.titleEn,
    description: lang === 'bn' ? feature.descBn : feature.descEn,
    Icon: DEFAULT_FEATURES[index % DEFAULT_FEATURES.length].Icon,
  })) : DEFAULT_FEATURES.map((feature, index) => ({
    id: 'default-' + index, title: lang === 'bn' ? feature.titleBn : feature.titleEn,
    description: lang === 'bn' ? feature.descBn : feature.descEn, Icon: feature.Icon,
  }));

  return (
    <main className="aec-category-landing-dark min-h-screen bg-[#05070B] text-slate-100" data-testid="category-landing-page">
      <style>{`
        .aec-category-landing-dark { background:#05070b !important; color:#f8fafc !important; }
        .aec-category-landing-dark [class~="bg-white"],
        .aec-category-landing-dark [class~="bg-white/95"],
        .aec-category-landing-dark [class~="bg-white/90"],
        .aec-category-landing-dark [class~="bg-slate-50"],
        .aec-category-landing-dark [class~="bg-slate-100"],
        .aec-category-landing-dark [class~="bg-slate-200"],
        .aec-category-landing-dark [class*="from-white"],
        .aec-category-landing-dark [class*="bg-[#E8F5FB]"],
        .aec-category-landing-dark [class*="bg-[#EAF5FB]"],
        .aec-category-landing-dark [class*="bg-[#FFFBEB]"],
        .aec-category-landing-dark [class*="bg-[#FDF3F2]"],
        .aec-category-landing-dark [class*="bg-[#EFF6FA]"],
        .aec-category-landing-dark [class*="bg-[#ECF7ED]"],
        .aec-category-landing-dark [class*="bg-[#F5F3FF]"],
        .aec-category-landing-dark [class*="bg-[#EEF6F4]"],
        .aec-category-landing-dark [class*="bg-[#F2F1FE]"],
        .aec-category-landing-dark [class*="bg-[#F4F6F8]"],
        .aec-category-landing-dark [class*="bg-[#EFF6FA]"],
        .aec-category-landing-dark [class*="to-slate-50"] {
          background:linear-gradient(145deg,rgba(255,255,255,.075),rgba(255,255,255,.025) 58%,rgba(0,0,0,.22)),rgba(12,10,14,.92) !important;
          border-color:rgba(255,255,255,.15) !important;
          color:#f8fafc !important;
          box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 12px 30px rgba(0,0,0,.25);
        }
        .aec-category-landing-dark [class~="text-slate-900"],
        .aec-category-landing-dark [class~="text-slate-800"],
        .aec-category-landing-dark [class~="text-slate-700"] { color:#f1f5f9 !important; }
        .aec-category-landing-dark [class~="text-slate-600"],
        .aec-category-landing-dark [class~="text-slate-500"] { color:#aab6c7 !important; }
        .aec-category-landing-dark [class~="border-slate-100"],
        .aec-category-landing-dark [class~="border-slate-200"],
        .aec-category-landing-dark [class~="border-slate-300"] { border-color:rgba(255,255,255,.14) !important; }
        .aec-category-landing-dark input,
        .aec-category-landing-dark select { background:rgba(255,255,255,.06) !important; border-color:rgba(255,255,255,.18) !important; color:#f8fafc !important; }
        .aec-category-landing-dark input::placeholder { color:#94a3b8 !important; }
        .aec-category-landing-dark footer { background:#08090d !important; border-color:rgba(255,255,255,.12) !important; }
      `}</style>
      {promo && <div className="bg-gradient-to-r from-[#68121B] via-[#9A1C2B] to-[#123B35] text-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6"><div className="min-w-0"><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-200">{lang === 'bn' ? promo.badgeBn : promo.badgeEn}</p><p className="truncate text-sm font-extrabold sm:text-base">{lang === 'bn' ? promo.titleBn : promo.titleEn}</p></div>{promo.linkUrl && /^\/(?!\/)|^https:\/\//i.test(promo.linkUrl) && <a href={promo.linkUrl} className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500">{lang === 'bn' ? promo.ctaBn : promo.ctaEn}</a>}</div></div>}

      <section className="relative overflow-hidden bg-gradient-to-br from-[#061323] via-[#091D31] to-[#020A13] px-4 py-9 text-white sm:py-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl opacity-20" style={{ background: accentFrom }} />
        <div className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full blur-3xl opacity-15" style={{ background: accentTo }} />
        <div className="relative mx-auto max-w-7xl">
          <button type="button" onClick={onBack} className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"><ArrowLeft className="h-4 w-4" />{lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}</button>
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold tracking-[0.16em] text-emerald-300"><Sparkles className="h-3.5 w-3.5" />{settings.brandName || "Alom's English Center"}</span>
            <p className="mt-5 text-xs font-black uppercase tracking-[0.28em] text-amber-300">{isIelts ? 'IELTS PREPARATION PROGRAM' : 'LEARNING PROGRAM'}</p>
            <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl" style={{ backgroundImage: 'linear-gradient(100deg,#fff,' + accentFrom + ',' + accentTo + ')', backgroundClip: 'text', color: 'transparent' }}>{title}</h1>
            <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-300 sm:text-base">{description}</p>
            <div className="mt-7 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => onNavigateCategory('all')} className={'rounded-full px-4 py-2 text-xs font-extrabold transition ' + (allCourses ? 'bg-emerald-500 text-white' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10')}>{lang === 'bn' ? 'সব কোর্স' : 'All Courses'}</button>
              {categories.map((category) => <button key={category.id} type="button" onClick={() => onNavigateCategory(category.slug)} className={'rounded-full px-4 py-2 text-xs font-extrabold transition ' + (category.slug === categorySlug ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-950/40' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10')}>{lang === 'bn' ? category.nameBn : category.nameEn}</button>)}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        <section aria-labelledby="category-courses-heading" className="space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-[11px] font-black uppercase tracking-[0.18em]" style={{ color: accentFrom }}>{lang === 'bn' ? 'আপনার শেখার পথ' : 'YOUR LEARNING PATH'}</p><h2 id="category-courses-heading" className="mt-1 text-2xl font-black sm:text-3xl">{isIelts ? (lang === 'bn' ? 'IELTS প্রস্তুতির কোর্স ও ব্যাচ' : 'IELTS Courses & Batches') : (allCourses ? (lang === 'bn' ? 'প্রকাশিত কোর্সসমূহ' : 'Published Courses') : (lang === 'bn' ? title + ' কোর্সসমূহ' : title + ' Courses'))}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{lang === 'bn' ? 'আপনার লক্ষ্য ও বর্তমান দক্ষতা অনুযায়ী উপযুক্ত কোর্সটি বেছে নিন।' : 'Choose a course that matches your goals and current skill level.'}</p></div>
            <label className="relative block w-full lg:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={lang === 'bn' ? 'কোর্স খুঁজুন...' : 'Search courses...'} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15" /></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">{LEVELS.map((level) => <button key={level} type="button" onClick={() => setSelectedLevel(level)} className={'rounded-full px-4 py-2 text-xs font-extrabold transition ' + (selectedLevel === level ? 'bg-[#111827] text-white shadow-md' : 'border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700')}>{level === 'All' ? (lang === 'bn' ? 'যেকোনো লেভেল' : 'Any level') : level === 'Beginner' ? (lang === 'bn' ? 'বেসিক' : 'Beginner') : level === 'Intermediate' ? (lang === 'bn' ? 'মধ্যম' : 'Intermediate') : level === 'Advanced' ? (lang === 'bn' ? 'অ্যাডভান্সড' : 'Advanced') : (lang === 'bn' ? 'সকল লেভেল' : 'All Levels')}</button>)}<span className="ml-auto text-xs font-bold text-slate-500">{visibleCourses.length} {lang === 'bn' ? 'টি কোর্স' : 'courses'}</span></div>
          {categoryBatches.length > 0 && <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4" data-testid="category-batch-month-filters">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => { setSelectedBatchKey('All'); setSelectedMonthKey('All'); }} aria-pressed={selectedBatchKey === 'All'} className={'rounded-full px-4 py-2 text-xs font-extrabold transition ' + (selectedBatchKey === 'All' ? 'bg-emerald-600 text-white' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10')}>{lang === 'bn' ? 'সব ব্যাচ' : 'All Batches'}</button>
              {categoryBatchGroups.map((batch) => <button key={batch.key} type="button" onClick={() => { setSelectedBatchKey(batch.key); setSelectedMonthKey('All'); }} aria-pressed={selectedBatchKey === batch.key} className={'rounded-full px-4 py-2 text-xs font-extrabold transition ' + (selectedBatchKey === batch.key ? 'bg-emerald-600 text-white' : 'border border-white/20 bg-white/5 text-slate-200 hover:bg-white/10')}>{batch.label}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="category-month-filter" className="text-xs font-semibold text-slate-300">{lang === 'bn' ? 'মাস অনুযায়ী কোর্স' : 'Courses by month'}</label>
              <select id="category-month-filter" value={selectedMonthKey} onChange={(event) => setSelectedMonthKey(event.target.value)} className="min-w-44 rounded-xl border border-white/20 bg-[#111827] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-400">
                <option value="All">{lang === 'bn' ? 'সব মাস' : 'All months'}</option>
                {categoryMonthOptions.map((key) => <option key={key} value={key}>{monthLabelFor(key)}</option>)}
              </select>
              {(selectedBatchKey !== 'All' || selectedMonthKey !== 'All') && <button type="button" onClick={() => { setSelectedBatchKey('All'); setSelectedMonthKey('All'); }} className="rounded-lg px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-white/10">{lang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}</button>}
            </div>
          </div>}
          <div className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-3 shadow-sm sm:p-5">
            {visibleCourses.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{visibleCourses.map((course) => {
              const enrollment = enrollmentMap.get(course.id);
              const thumbnail = safeImage(course.thumbnailUrl, cdnBaseUrl);
              return <article key={course.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-emerald-300 hover:shadow-md"><button type="button" onClick={() => onOpenCourse(course)} className="block w-full text-left">
                <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">{thumbnail ? <img src={thumbnail} alt={lang === 'bn' ? course.titleBn || course.title : course.title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50"><BookOpen className="h-10 w-10 text-emerald-600" /></div>}<span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[10px] font-extrabold text-slate-800 shadow">{course.level}</span></div>
                <div className="space-y-2 p-4"><h3 className="line-clamp-2 min-h-11 text-base font-extrabold text-slate-900">{lang === 'bn' ? course.titleBn || course.title : course.title}</h3><p className="line-clamp-2 min-h-10 text-xs leading-5 text-slate-500">{lang === 'bn' ? course.subtitleBn || course.subtitle : course.subtitle}</p><div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{course.enrolledCount || 0} {lang === 'bn' ? 'শিক্ষার্থী' : 'learners'}</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{course.durationLabel || (lang === 'bn' ? 'নিজস্ব গতিতে' : 'Self-paced')}</span>{typeof course.rating === 'number' && <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{course.rating.toFixed(1)}</span>}</div><div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3"><div><p className="text-sm font-black text-emerald-700">{course.priceBdt === 0 ? (lang === 'bn' ? 'ফ্রি' : 'Free') : formatLocalizedBdt(course.priceBdt, lang)}</p>{course.originalPriceBdt && course.originalPriceBdt > course.priceBdt && <p className="text-[10px] text-slate-400 line-through">{formatLocalizedBdt(course.originalPriceBdt, lang)}</p>}</div><span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white">{enrollment ? (lang === 'bn' ? 'শেখা চালিয়ে যান' : 'Continue') : (lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View Details')} <ArrowRight className="h-3.5 w-3.5" /></span></div></div>
              </button></article>;
            })}</div> : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <BookOpen className="mx-auto mb-3 h-9 w-9 text-slate-400" />
                <h3 className="text-base font-extrabold text-slate-800">
                  {publishedCategoryCourses.length > 0
                    ? (lang === 'bn' ? 'কোনো কোর্স মেলেনি' : 'No matching courses')
                    : (lang === 'bn' ? 'এখনো কোনো কোর্স প্রকাশ করা হয়নি' : 'No courses published yet')}
                </h3>
                {publishedCategoryCourses.length > 0 && <>
                  <p className="mt-1 text-sm text-slate-500">{lang === 'bn' ? 'সার্চ বা ফিল্টার পরিবর্তন করুন।' : 'Try changing your search or filters.'}</p>
                  <button type="button" onClick={() => {
                    setQuery('');
                    setSelectedLevel('All');
                    setSelectedBatchKey('All');
                    setSelectedMonthKey('All');
                  }} className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                    {lang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}
                  </button>
                </>}
              </div>
            )}
          </div>
        </section>

        {displayTeachers.length > 0 && <section className="space-y-4" aria-labelledby="category-teachers-heading"><div className="flex items-end justify-between gap-3"><div><p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-700">{lang === 'bn' ? 'অভিজ্ঞ গাইড' : 'MEET YOUR MENTORS'}</p><h2 id="category-teachers-heading" className="mt-1 text-2xl font-black">{lang === 'bn' ? 'আপনার মেন্টর ও শিক্ষকবৃন্দ' : 'Meet Your Teachers & Mentors'}</h2></div><span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 sm:inline-flex"><GraduationCap className="mr-1.5 h-4 w-4" />{displayTeachers.length} {lang === 'bn' ? 'জন শিক্ষক' : 'teachers'}</span></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{displayTeachers.slice(0, 8).map((teacher) => {
          const photo = safeImage(teacher.imageUrl, cdnBaseUrl);
          return <article key={teacher.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">{photo ? <img src={photo} alt={teacher.name} loading="lazy" className="h-12 w-12 shrink-0 rounded-full object-cover" /> : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><GraduationCap className="h-5 w-5" /></div>}<div className="min-w-0"><p className="truncate text-xs font-extrabold text-slate-900">{lang === 'bn' ? teacher.nameBn || teacher.name : teacher.name}</p><p className="mt-0.5 line-clamp-2 text-[10px] leading-4 text-slate-500">{lang === 'bn' ? teacher.specialtyBn || teacher.titleBn || teacher.specialty : teacher.specialty || teacher.title}</p><p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-600"><Star className="h-3 w-3 fill-current" />{teacher.rating.toFixed(1)}</p></div></article>;
        })}</div></section>}

        <section className="rounded-3xl border border-sky-100 bg-[#E8F5FB] px-5 py-8 sm:px-8 sm:py-10" aria-labelledby="category-features-heading"><div className="mx-auto mb-7 max-w-2xl text-center"><p className="text-[11px] font-black uppercase tracking-[0.18em] text-sky-700">{lang === 'bn' ? 'শেখার অভিজ্ঞতা' : 'THE AEC LEARNING EXPERIENCE'}</p><h2 id="category-features-heading" className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">{lang === 'bn' ? title + ' কোর্সের সুবিধাসমূহ' : title + ' Course Features'}</h2></div><div className="grid grid-cols-1 gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{features.map(({ id, title: featureTitle, description, Icon }) => <article key={id} className="space-y-2"><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm"><Icon className="h-5 w-5" /></span><h3 className="text-sm font-extrabold text-slate-900">{featureTitle}</h3><p className="text-xs leading-6 text-slate-600">{description}</p></article>)}</div></section>

        {testimonials.length > 0 && <section className="overflow-hidden rounded-3xl bg-[#050B15] px-5 py-9 text-white sm:px-8" aria-labelledby="category-stories-heading"><div className="mx-auto mb-7 max-w-2xl text-center"><div className="mb-2 flex justify-center gap-1 text-amber-400">{[0,1,2,3,4].map((n) => <Star key={n} className="h-4 w-4 fill-current" />)}</div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">{lang === 'bn' ? 'শিক্ষার্থীদের অভিজ্ঞতা' : 'STUDENT EXPERIENCES'}</p><h2 id="category-stories-heading" className="mt-2 text-2xl font-black sm:text-3xl">{lang === 'bn' ? 'আমাদের শিক্ষার্থীরা যা বলছেন' : 'What Our Learners Say'}</h2></div><div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{testimonials.slice(0, 6).map((item) => {
          const photo = safeImage(item.imageUrl, cdnBaseUrl);
          return <article key={item.id} className="rounded-2xl border border-white/15 bg-gradient-to-br from-[#172239] to-[#0C1424] p-4 shadow-lg">{photo && <img src={photo} alt={lang === 'bn' ? item.nameBn : item.nameEn} loading="lazy" className="mb-4 h-36 w-full rounded-xl object-cover" />}<p className="text-sm leading-7 text-slate-200">“{lang === 'bn' ? item.quoteBn : item.quoteEn}”</p><div className="mt-4 border-t border-white/10 pt-3"><p className="text-xs font-extrabold text-white">{lang === 'bn' ? item.nameBn : item.nameEn}</p><p className="mt-1 text-[10px] text-emerald-300">{lang === 'bn' ? item.roleBn : item.roleEn}</p></div></article>;
        })}</div></section>}

        {storyImages.length > 0 && <section className="space-y-4"><div className="text-center"><p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700">{lang === 'bn' ? 'আমাদের কমিউনিটি' : 'OUR LEARNING COMMUNITY'}</p><h2 className="mt-1 text-2xl font-black">{lang === 'bn' ? 'শিক্ষার্থীদের গল্প ও মুহূর্ত' : 'Learner Stories & Moments'}</h2></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{storyImages.map((src) => <img key={src} src={src} alt={lang === 'bn' ? 'AEC শিক্ষার্থীর গল্প' : 'AEC learner story'} loading="lazy" className="h-36 w-full rounded-xl object-cover shadow-sm sm:h-44" />)}</div></section>}

        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_0.9fr]" aria-labelledby="category-faq-heading"><div className="space-y-3"><div className="mb-4"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-700">{lang === 'bn' ? 'আপনার প্রশ্নের উত্তর' : 'NEED TO KNOW?'}</p><h2 id="category-faq-heading" className="mt-1 text-2xl font-black">{lang === 'bn' ? 'সাধারণ জিজ্ঞাসা' : 'Frequently Asked Questions'}</h2></div>{displayedFaqs.slice(0, 10).map((faq, index) => <details key={'id' in faq ? faq.id : 'default-faq-' + index} className="group rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"><summary className="cursor-pointer list-none text-sm font-bold text-slate-800 marker:hidden">{'questionBn' in faq ? (lang === 'bn' ? faq.questionBn : faq.questionEn) : (lang === 'bn' ? faq.qBn : faq.qEn)}<span className="float-right ml-3 text-emerald-700 transition group-open:rotate-45">＋</span></summary><p className="pt-3 text-xs leading-6 text-slate-600">{'answerBn' in faq ? (lang === 'bn' ? faq.answerBn : faq.answerEn) : (lang === 'bn' ? faq.aBn : faq.aEn)}</p></details>)}</div>
          <aside className="flex flex-col items-center justify-center rounded-3xl border border-sky-100 bg-[#EAF5FB] px-6 py-9 text-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-emerald-700 shadow-sm"><Phone className="h-6 w-6" /></span><p className="mt-4 text-xs font-bold text-slate-500">{lang === 'bn' ? 'ভর্তি বা কোর্স সম্পর্কে জানতে চান?' : 'Need help choosing a course?'}</p><h3 className="mt-2 text-xl font-black text-slate-900">{lang === 'bn' ? 'আমাদের টিমের সঙ্গে কথা বলুন' : 'Talk to Our Support Team'}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{lang === 'bn' ? 'আপনার লক্ষ্য অনুযায়ী সঠিক IELTS ব্যাচ বেছে নিতে আমরা সাহায্য করব।' : 'We can help you choose the right IELTS batch for your goals.'}</p><a href={settings.hotline ? 'tel:' + settings.hotline.replace(/[^+\d]/g, '') : 'tel:16910'} className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-700"><MessageCircle className="h-4 w-4" />{settings.hotline || '16910'}</a></aside>
        </section>
      </section>

      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500"><p className="font-extrabold text-slate-800">{settings.brandName || "Alom's English Center"}</p><p className="mt-1">{lang === 'bn' ? settings.brandTaglineBn || 'ইংরেজি শেখা হোক আনন্দে!' : settings.brandTaglineEn || 'English Courses, Spoken English & Grammar'}</p><p className="mt-3">© {new Date().getFullYear()} {settings.brandName || "Alom's English Center"}. {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}</p></footer>
    </main>
  );
}
