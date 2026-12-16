import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getVisibleHeroSlides } from '../utils/heroSliderSchedule';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Facebook,
  FileText,
  GraduationCap,
  HelpCircle,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Play,
  PlayCircle,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  AppView,
  BranchManagerProfile,
  Course,
  CourseBatch,
  Enrollment,
  SiteSettings,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import {
  filterActiveStorefrontBranches,
  isSafeImageSrc,
  resolveCdnImageUrl,
} from '../utils/lmsLogic';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import courseAdmissionJobPrep from '../assets/images/course_admission_job_prep_1796016685757.jpg';
import courseGrammarWriting from '../assets/images/course_grammar_writing_1795966049746.jpg';
import courseIeltsMastery from '../assets/images/course_ielts_mastery_1795966048880.jpg';
import courseKidsEnglish from '../assets/images/course_kids_english_1795966049784.jpg';
import courseSpokenEnglish from '../assets/images/course_spoken_english_1795966048554.jpg';
import heroAlomsEnglish from '../assets/images/hero_aloms_english_1795966049002.jpg';
import smartEnglishClassroom from '../assets/images/smart_english_classroom_1795970288741.jpg';
import studyNotesMocktest from '../assets/images/study_notes_mocktest_1795970288489.jpg';

interface ProgramLandingProps {
  view:
    | 'landing-class'
    | 'landing-ssc'
    | 'landing-hsc'
    | 'landing-english'
    | 'landing-skills'
    | 'landing-free'
    | 'landing-store';
  courses: Course[];
  courseBatches: CourseBatch[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  onNavigateView: (view: AppView) => void;
  lang: AppLanguage;
}

type StoreBookGroup = 'HSC' | 'SSC' | 'Class 8' | 'Class 7' | 'Class 6' | 'English';

const STORE_IMAGE_ASSETS: Record<string, string> = {
  '/src/assets/images/course_admission_job_prep_1796016685757.jpg': courseAdmissionJobPrep,
  '/src/assets/images/course_grammar_writing_1795966049746.jpg': courseGrammarWriting,
  '/src/assets/images/course_ielts_mastery_1795966048880.jpg': courseIeltsMastery,
  '/src/assets/images/course_kids_english_1795966049784.jpg': courseKidsEnglish,
  '/src/assets/images/course_spoken_english_1795966048554.jpg': courseSpokenEnglish,
  '/src/assets/images/hero_aloms_english_1795966049002.jpg': heroAlomsEnglish,
  '/src/assets/images/smart_english_classroom_1795970288741.jpg': smartEnglishClassroom,
  '/src/assets/images/study_notes_mocktest_1795970288489.jpg': studyNotesMocktest,
};

function resolveStoreImage(src: string): string {
  return STORE_IMAGE_ASSETS[src] || src;
}

interface BookShelfItem {
  id: string;
  group: StoreBookGroup;
  formatBn: string;
  formatEn: string;
  titleBn: string;
  titleEn: string;
  priceBdt: number;
  priceTextBn: string;
  priceTextEn: string;
  deliveryNoteBn: string;
  deliveryNoteEn: string;
  img: string;
  linkedCategory: string;
  courseId?: string;
}

const STORE_SHELF_BOOKS: BookShelfItem[] = [
  {
    id: 'bk-hsc-master',
    group: 'HSC',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'HSC 26 FAM: ইংরেজি ১ম ও ২য় পত্র মাস্টারবুক বান্ডেল',
    titleEn: 'HSC 26 Complete English 1st & 2nd Paper Masterbook Bundle',
    priceBdt: 3780,
    priceTextBn: '৳ ৩৭৮০',
    priceTextEn: '৳ 3780',
    deliveryNoteBn: 'ফ্রি হোম ডেলিভারি',
    deliveryNoteEn: 'Free Home Delivery',
    img: '/src/assets/images/course_grammar_writing_1795966049746.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-hsc-bei',
    group: 'HSC',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'HSC 27 BEI: ইংরেজি গ্রামার ও রাইটিং মাস্টারবুক',
    titleEn: 'HSC 27 English Grammar, Passage & Writing Compendium',
    priceBdt: 2990,
    priceTextBn: '৳ ২৯৯০',
    priceTextEn: '৳ 2990',
    deliveryNoteBn: 'প্রিন্টেড সংস্করণ',
    deliveryNoteEn: 'Printed Edition',
    img: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-hsc-admission',
    group: 'HSC',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'HSC + Varsity A/B/C Unit ইংলিশ মাস্টারবুক ও প্রশ্নব্যাংক',
    titleEn: 'HSC + University Admission English Masterbook & Q-Bank',
    priceBdt: 4270,
    priceTextBn: '৳ ৪২৭০',
    priceTextEn: '৳ 4270',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
    linkedCategory: 'Admission',
  },
  {
    id: 'bk-ssc-eng',
    group: 'SSC',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'SSC মাস্টারবুক (ইংরেজি ২য় পত্র ও ফ্রি হ্যান্ডরাইটিং)',
    titleEn: 'SSC Masterbook (English Grammar & Freehand Writing)',
    priceBdt: 160,
    priceTextBn: '৳ ১৬০ থেকে শুরু',
    priceTextEn: 'From ৳ 160',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Fast Delivery',
    img: '/src/assets/images/course_spoken_english_1795966048554.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-ssc-1st',
    group: 'SSC',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'SSC মাস্টারবুক (ইংরেজি ১ম পত্র ও সিন-আনসিন)',
    titleEn: 'SSC Masterbook (Seen/Unseen Comprehension & Vocabulary)',
    priceBdt: 280,
    priceTextBn: '৳ ২৮০ থেকে শুরু',
    priceTextEn: 'From ৳ 280',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-ssc-pdf',
    group: 'SSC',
    formatBn: 'PDF গাইড',
    formatEn: 'PDF Guide',
    titleBn: 'SSC বোর্ড প্রশ্ন বিশ্লেষণ ও সাজেশন লেকচার শিট (PDF)',
    titleEn: 'SSC Board Question Analysis & Revision Sheet (PDF)',
    priceBdt: 130,
    priceTextBn: '৳ ১৩০',
    priceTextEn: '৳ 130',
    deliveryNoteBn: 'ইনস্ট্যান্ট PDF',
    deliveryNoteEn: 'Instant PDF',
    img: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-c8-eng',
    group: 'Class 8',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: '৮ম শ্রেণি — ইংরেজি ও স্পোকেন ফাউন্ডেশন মাস্টারবুক',
    titleEn: 'Class 8 — English Grammar & Spoken Foundation Book',
    priceBdt: 350,
    priceTextBn: '৳ ৩৫০',
    priceTextEn: '৳ 350',
    deliveryNoteBn: 'প্রিন্টেড বুক',
    deliveryNoteEn: 'Printed Book',
    img: '/src/assets/images/course_kids_english_1795966049784.jpg',
    linkedCategory: 'Kids English',
  },
  {
    id: 'bk-c7-eng',
    group: 'Class 7',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: '৭ম শ্রেণি — ফাউন্ডেশন গ্রামার ও ভোকাবুলারি ওয়ার্কবুক',
    titleEn: 'Class 7 — Foundation Grammar & Vocabulary Workbook',
    priceBdt: 300,
    priceTextBn: '৳ ৩০০',
    priceTextEn: '৳ 300',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
    linkedCategory: 'Kids English',
  },
  {
    id: 'bk-c6-eng',
    group: 'Class 6',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: '৬ষ্ঠ শ্রেণি — বেসিক ইংরেজি ও ফনিক্স রাইটিং গাইড',
    titleEn: 'Class 6 — Basic English & Phonics Writing Guide',
    priceBdt: 250,
    priceTextBn: '৳ ২৫০',
    priceTextEn: '৳ 250',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/course_kids_english_1795966049784.jpg',
    linkedCategory: 'Kids English',
  },
  {
    id: 'bk-ielts-8',
    group: 'English',
    formatBn: 'প্রিন্টেড বুক',
    formatEn: 'Printed Book',
    titleBn: 'IELTS Band 8.0 কমপ্লিট স্ট্র্যাটেজি ও মডেল টেস্ট বুক',
    titleEn: 'IELTS Band 8.0 Complete Strategy & Practice Book',
    priceBdt: 490,
    priceTextBn: '৳ ৪৯০',
    priceTextEn: '৳ 490',
    deliveryNoteBn: 'অডিও QR সহ',
    deliveryNoteEn: 'Includes Audio QR',
    img: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
    linkedCategory: 'IELTS',
  },
];

export function ClassBatchSelectorModal({
  open,
  onClose,
  onSelectLanding,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  onSelectLanding: (view: AppView) => void;
  lang: AppLanguage;
}) {
  if (!open) return null;
  const classes = [
    { id: 'c6', labelBn: '৬ষ্ঠ শ্রেণি', labelEn: 'Class 6', view: 'landing-class' as AppView },
    { id: 'c7', labelBn: '৭ম শ্রেণি', labelEn: 'Class 7', view: 'landing-class' as AppView },
    { id: 'c8', labelBn: '৮ম শ্রেণি', labelEn: 'Class 8', view: 'landing-class' as AppView },
    { id: 'c9', labelBn: '৯ম / SSC', labelEn: 'Class 9 / SSC', view: 'landing-ssc' as AppView },
    { id: 'c10', labelBn: '১০ম / SSC', labelEn: 'Class 10 / SSC', view: 'landing-ssc' as AppView },
    { id: 'hsc', labelBn: 'HSC একাডেমিক', labelEn: 'HSC Academic', view: 'landing-hsc' as AppView },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="class-batch-selector-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#0B1221] text-white border border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {lang === 'bn' ? 'একাডেমিক ব্যাচ নির্বাচন' : 'Academic Batch Selector'}
            </p>
            <h2 className="text-lg font-extrabold">
              {lang === 'bn' ? 'আপনার শ্রেণি বা প্রোগ্রাম বেছে নিন' : 'Choose Your Class or Program'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close selector"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {classes.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onClose();
                onSelectLanding(item.view);
              }}
              className="p-4 rounded-xl bg-white/[0.04] hover:bg-emerald-500/15 border border-white/15 hover:border-emerald-400/50 text-center transition-colors cursor-pointer"
            >
              <GraduationCap className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
              <p className="text-xs font-extrabold text-white">
                {lang === 'bn' ? item.labelBn : item.labelEn}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SafeBookThumb({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div className={`bg-gradient-to-br from-slate-100 to-emerald-50 flex flex-col items-center justify-center p-3 text-center ${className || ''}`}>
        <BookOpen className="w-7 h-7 text-emerald-600 mb-1" />
        <span className="text-[11px] font-semibold text-slate-600 line-clamp-2">{alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function HorizontalBookShelf({
  title,
  accentContainerClass,
  books,
  courses,
  cdnBaseUrl,
  lang,
  onOpenCourse,
  onSeeAll,
}: {
  title: string;
  accentContainerClass: string;
  books: BookShelfItem[];
  courses: Course[];
  cdnBaseUrl?: string;
  lang: AppLanguage;
  onOpenCourse: (course: Course) => void;
  onSeeAll: () => void;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  if (books.length === 0) return null;

  const scrollRail = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          {title}
        </h2>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs sm:text-sm font-bold text-slate-700 hover:text-[#1CAB55] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{lang === 'bn' ? 'সব দেখুন' : 'See All'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className={`relative rounded-2xl p-4 sm:p-6 border ${accentContainerClass}`}>
        <button
          type="button"
          onClick={() => scrollRail(-1)}
          aria-label={`Scroll ${title} left`}
          className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md hover:shadow-lg items-center justify-center text-slate-700 hover:text-slate-900 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={railRef}
          className="flex gap-4 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth"
        >
          {books.map((bk) => {
            const target = bk.courseId
              ? courses.find((course) => course.id === bk.courseId)
              : courses.find((course) => !course.trashed && course.published && course.category === 'Book Store' && course.category === bk.linkedCategory);
            return (
              <article
                key={bk.id}
                onClick={() => target && onOpenCourse(target)}
                aria-disabled={!target}
                className={`w-56 sm:w-64 shrink-0 snap-start rounded-xl bg-white border border-slate-200/90 shadow-sm transition-all overflow-hidden flex flex-col justify-between p-3.5 group ${target ? "cursor-pointer hover:shadow-md hover:border-emerald-300" : "cursor-default opacity-90"}`}
              >
                <div className="relative">
                  {target && (() => {
                    const out = target.stockQuantity === null || target.stockQuantity === undefined || target.stockQuantity < 1;
                    const low = !out && target.stockQuantity! <= (target.lowStockThreshold ?? 5);
                    return <span className={`absolute left-1 top-1 z-10 rounded-full px-2 py-1 text-[10px] font-extrabold ${out ? 'bg-rose-600 text-white' : low ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white'}`}>{out ? (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock') : (lang === 'bn' ? `স্টক ${toLocalizedDigits(target.stockQuantity!, lang)}` : `Stock ${target.stockQuantity}`)}</span>;
                  })()}
                  {target && target.originalPriceBdt && target.originalPriceBdt > target.priceBdt && <span className="absolute right-1 top-1 z-10 rounded-full bg-orange-600 px-2 py-1 text-[10px] font-extrabold text-white">{lang === 'bn' ? `${toLocalizedDigits(Math.round(((target.originalPriceBdt - target.priceBdt) / target.originalPriceBdt) * 100), lang)}% ছাড়` : `${Math.round(((target.originalPriceBdt - target.priceBdt) / target.originalPriceBdt) * 100)}% OFF`}</span>}
                  <div className="aspect-square bg-[#F4F6F8] rounded-lg overflow-hidden p-3 flex items-center justify-center mb-3">
                    <SafeBookThumb
                      src={resolveCdnImageUrl(resolveStoreImage(bk.img), cdnBaseUrl)}
                      alt={lang === 'bn' ? bk.titleBn : bk.titleEn}
                      className="w-full h-full object-cover rounded-md group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <p className="text-[11px] font-medium text-slate-500">
                    {lang === 'bn' ? bk.formatBn : bk.formatEn}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-[#1CAB55] transition-colors">
                    {lang === 'bn' ? bk.titleBn : bk.titleEn}
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {lang === 'bn' ? bk.deliveryNoteBn : bk.deliveryNoteEn}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold font-mono text-[#1CAB55] tabular-nums">
                    {lang === 'bn' ? bk.priceTextBn : bk.priceTextEn}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (target) onOpenCourse(target);
                    }}
                    disabled={!target || target.stockQuantity === null || target.stockQuantity === undefined || target.stockQuantity < 1}
                    className="px-3 py-1.5 rounded-lg bg-[#1CAB55] hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{!target ? (lang === 'bn' ? 'প্রকাশের অপেক্ষায়' : 'Awaiting publication') : target.stockQuantity === null || target.stockQuantity === undefined || target.stockQuantity < 1 ? (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock') : (lang === 'bn' ? 'অর্ডার' : 'Order')}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollRail(1)}
          aria-label={`Scroll ${title} right`}
          className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md hover:shadow-lg items-center justify-center text-slate-700 hover:text-slate-900 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}

function LightBatchCard({
  course,
  isEnrolled,
  progressPercent,
  cdnBaseUrl,
  lang,
  onOpenCourse,
}: {
  course: Course;
  isEnrolled: boolean;
  progressPercent: number;
  cdnBaseUrl?: string;
  lang: AppLanguage;
  onOpenCourse: (course: Course) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const title = lang === 'bn' && course.titleBn ? course.titleBn : course.title;
  const thumb = resolveCdnImageUrl(
    resolveStoreImage(course.thumbnailUrl || '/src/assets/images/course_grammar_writing_1795966049746.jpg'),
    cdnBaseUrl
  );
  const lessonCount = course.lessonCount || course.syllabusSummary?.length || 0;

  return (
    <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition-all p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-stretch">
      <div className="w-full sm:w-36 aspect-[16/10] sm:aspect-square rounded-xl overflow-hidden bg-slate-100 shrink-0 relative">
        {!imgFailed && thumb ? (
          <img
            src={thumb}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-emerald-50 to-sky-100 flex items-center justify-center p-3">
            <BookOpen className="w-7 h-7 text-emerald-700" />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-slate-500">
            {course.category} · {course.level}
          </p>
          <h3 className="mt-1 text-sm sm:text-base font-extrabold text-slate-900 line-clamp-2 leading-snug">
            {title}
          </h3>
          <div className="mt-2 space-y-1 text-xs text-slate-600">
            <p className="flex items-center gap-1.5 truncate">
              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{course.instructorName}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {course.durationLabel} · {toLocalizedDigits(lessonCount, lang)}{' '}
                {lang === 'bn' ? 'লেসন' : 'lessons'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {isEnrolled ? (
            <div className="flex items-center gap-2 flex-1">
              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#1CAB55]" style={{ width: `${progressPercent}%` }} />
              </div>
              <span className="text-xs font-bold font-mono text-[#1CAB55] tabular-nums">
                {toLocalizedDigits(progressPercent, lang)}%
              </span>
            </div>
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-extrabold font-mono text-[#1CAB55] tabular-nums">
                {course.priceBdt === 0
                  ? lang === 'bn'
                    ? 'ফ্রি'
                    : 'Free'
                  : formatLocalizedBdt(course.priceBdt, lang)}
              </span>
              {course.originalPriceBdt && course.originalPriceBdt > course.priceBdt && (
                <span className="text-[11px] text-slate-400 line-through font-mono tabular-nums">
                  {formatLocalizedBdt(course.originalPriceBdt, lang)}
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenCourse(course)}
            className="px-4 py-2 rounded-lg bg-[#1CAB55] hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isEnrolled
              ? lang === 'bn'
                ? 'ক্লাস চালিয়ে যান'
                : 'Continue Learning'
              : lang === 'bn'
                ? 'বিস্তারিত দেখুন'
                : 'View Details'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function ProgramLandingViews({
  view,
  courses,
  courseBatches,
  enrollments,
  settings,
  branchManagers,
  onBack,
  onOpenCourse,
  onNavigateView,
  lang,
}: ProgramLandingProps) {
  const [selectedGrade, setSelectedGrade] = useState('Class 8');
  const [selectedBatchKey, setSelectedBatchKey] = useState('All');
  const [selectedMonthKey, setSelectedMonthKey] = useState('All');
  const [hscGroup, setHscGroup] = useState<'All' | 'Science' | 'Business Studies' | 'Humanities'>('All');
  const [englishMode, setEnglishMode] = useState<'Online' | 'Offline'>('Online');
  const [skillFilter, setSkillFilter] = useState<string>('All');
  const [categoryCourseSearchQuery, setCategoryCourseSearchQuery] = useState('');
  const [storeGroupFilter, setStoreGroupFilter] = useState<'All' | StoreBookGroup>('All');
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [storeFormatFilter, setStoreFormatFilter] = useState<'All' | 'Printed' | 'PDF'>('All');
  const [storeSortOrder, setStoreSortOrder] = useState<'featured' | 'price-low' | 'price-high'>('featured');
  const [storeHeroIndex, setStoreHeroIndex] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [expandedTestimonialId, setExpandedTestimonialId] = useState<string | null>(null);
  const [activeStoryModal, setActiveStoryModal] = useState<{
    name: string;
    role: string;
    quote: string;
    img: string;
  } | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setSelectedBatchKey('All');
    setSelectedMonthKey('All');
  }, [view]);

  const mentorRailRef = useRef<HTMLDivElement | null>(null);
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const activeBranches = filterActiveStorefrontBranches(
    settings.campuses || SEED_SITE_SETTINGS.campuses!,
    branchManagers
  );
  const enrolledMap = new Map(enrollments.map((e) => [e.courseId, e]));
  const activeTeachers = (settings.teachers || SEED_SITE_SETTINGS.teachers || []).filter((t) => t.active);
  const activeTestimonials = (settings.testimonials || SEED_SITE_SETTINGS.testimonials || []).filter(
    (t) => t.active !== false && (t.quoteBn || t.quoteEn)
  );

  // Published Book Store courses are the editable catalogue source.
  const adminStoreBooks: BookShelfItem[] = courses
    .filter((course) => !course.trashed && course.published && course.category === 'Book Store')
    .map((course) => {
      const title = `${course.title} ${course.titleBn || ''}`.toLowerCase();
      const group: StoreBookGroup = title.includes('hsc')
        ? 'HSC'
        : title.includes('ssc')
          ? 'SSC'
          : title.includes('class 8') || title.includes('৮ম') || title.includes('অষ্টম')
            ? 'Class 8'
            : title.includes('class 7') || title.includes('৭ম') || title.includes('সপ্তম')
              ? 'Class 7'
              : title.includes('class 6') || title.includes('৬ষ্ঠ') || title.includes('ষষ্ঠ')
                ? 'Class 6'
                : 'English';
      const isPdf = title.includes('pdf');
      return {
        id: course.id,
        courseId: course.id,
        group,
        formatBn: isPdf ? 'PDF গাইড' : 'প্রিন্টেড বুক',
        formatEn: isPdf ? 'PDF Guide' : 'Printed Book',
        titleBn: course.titleBn || course.title,
        titleEn: course.title,
        priceBdt: course.priceBdt,
        priceTextBn: formatLocalizedBdt(course.priceBdt, 'bn'),
        priceTextEn: formatLocalizedBdt(course.priceBdt, 'en'),
        deliveryNoteBn: isPdf ? 'ইনস্ট্যান্ট PDF' : 'প্রিন্টেড বুক',
        deliveryNoteEn: isPdf ? 'Instant PDF' : 'Printed Book',
        img: resolveStoreImage(course.thumbnailUrl || '/src/assets/images/study_notes_mocktest_1795970288489.jpg'),
        linkedCategory: 'Book Store',
      };
    });
  const storefrontBooks = adminStoreBooks.length > 0 ? adminStoreBooks : STORE_SHELF_BOOKS;
  const visibleStoreBooks = useMemo(() => {
    const query = storeSearchQuery.trim().toLocaleLowerCase();
    const filtered = storefrontBooks.filter((book) => {
      if (storeGroupFilter !== 'All' && book.group !== storeGroupFilter) return false;
      const isPdf = book.formatEn.toLowerCase().includes('pdf');
      if (storeFormatFilter === 'PDF' && !isPdf) return false;
      if (storeFormatFilter === 'Printed' && isPdf) return false;
      const searchable = [book.titleBn, book.titleEn, book.group, book.formatBn, book.formatEn].join(' ').toLocaleLowerCase();
      if (query && !searchable.includes(query)) return false;
      return true;
    });
    if (storeSortOrder === 'price-low') return [...filtered].sort((a, b) => a.priceBdt - b.priceBdt);
    if (storeSortOrder === 'price-high') return [...filtered].sort((a, b) => b.priceBdt - a.priceBdt);
    return filtered;
  }, [storefrontBooks, storeGroupFilter, storeSearchQuery, storeFormatFilter, storeSortOrder]);

  const landingNavTabs: Array<{ id: ProgramLandingProps['view']; labelBn: string; labelEn: string }> = [
    { id: 'landing-class', labelBn: 'ক্লাস ৫–১২', labelEn: 'Class 5–12' },
    { id: 'landing-ssc', labelBn: 'এসএসসি (SSC)', labelEn: 'SSC' },
    { id: 'landing-hsc', labelBn: 'এইচএসসি (HSC)', labelEn: 'HSC' },
    { id: 'landing-english', labelBn: 'ইংরেজি', labelEn: 'English' },
    { id: 'landing-skills', labelBn: 'স্কিলস', labelEn: 'Skills' },
    { id: 'landing-free', labelBn: 'ফ্রি কোর্স', labelEn: 'Free' },
    { id: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Store' },
  ];

  const matchesCategorySearch = (course: Course) => {
    const query = categoryCourseSearchQuery.trim().toLocaleLowerCase();
    if (!query) return true;
    return [course.title, course.titleBn, course.subtitle, course.subtitleBn, course.category, course.instructorName]
      .filter(Boolean).join(' ').toLocaleLowerCase().includes(query);
  };
  const matchCourses = (predicate: (c: Course) => boolean) =>
    courses.filter((course) => !course.trashed && course.published && predicate(course) && matchesCategorySearch(course));

  // Preserve strict HSC group filtering
  const hscCourses = courses.filter((course) => {
    if (course.trashed || !course.published) return false;
    if (!['Academic (SSC/HSC)', 'Grammar & Writing', 'Admission'].includes(course.category)) return false;
    if (!matchesCategorySearch(course)) return false;
    if (hscGroup === 'All') return true;
    const searchable = `${course.title} ${course.titleBn || ''} ${course.subtitle} ${course.subtitleBn || ''}`.toLowerCase();
    const groupTerms: Record<Exclude<typeof hscGroup, 'All'>, string[]> = {
      Science: ['science', 'physics', 'chemistry', 'biology', 'বিজ্ঞান', 'পদার্থ', 'রসায়ন', 'রসায়ন', 'জীববিজ্ঞান'],
      'Business Studies': ['business', 'commerce', 'accounting', 'finance', 'ব্যবসায়', 'ব্যবসায়', 'হিসাববিজ্ঞান', 'ফিন্যান্স'],
      Humanities: ['humanities', 'arts', 'history', 'civics', 'মানবিক', 'ইতিহাস', 'পৌরনীতি', 'সমাজবিজ্ঞান'],
    };
    return groupTerms[hscGroup].some((term) => searchable.includes(term));
  });

  const activePromoSlides = getVisibleHeroSlides(settings.heroSliders);

  const storeConfig = {
    ...SEED_SITE_SETTINGS.storefrontSettings!,
    ...(settings.storefrontSettings || {}),
  };
  const storeHeroSlides = [
    {
      id: 'store-slide-1',
      badgeBn: storeConfig.heroBadgeBn,
      badgeEn: storeConfig.heroBadgeEn,
      titleBn: storeConfig.heroTitleBn,
      titleEn: storeConfig.heroTitleEn,
      subtitleBn: storeConfig.heroSubtitleBn,
      subtitleEn: storeConfig.heroSubtitleEn,
      imageUrl: storeConfig.heroImageUrl,
      books: storeConfig.showHeroBooks ? storefrontBooks.slice(0, 5) : [],
    },
    ...(activePromoSlides.length > 0
      ? [
          {
            id: activePromoSlides[0].id,
            badgeBn: activePromoSlides[0].badgeBn || 'এক্সক্লুসিভ অফার',
            badgeEn: activePromoSlides[0].badgeEn || 'Featured Release',
            titleBn: activePromoSlides[0].titleBn,
            titleEn: activePromoSlides[0].titleEn,
            subtitleBn: activePromoSlides[0].subtitleBn,
            subtitleEn: activePromoSlides[0].subtitleEn,
            books: storefrontBooks.slice(2, 7).length >= 3 ? storefrontBooks.slice(2, 7) : storefrontBooks.slice(0, 5),
          },
        ]
      : []),
  ];

  const currentStoreSlide = storeHeroSlides[storeHeroIndex % storeHeroSlides.length];

  useEffect(() => {
    const carousel = settings.carouselSettings;
    if (view !== 'landing-store' || !carousel?.autoplay || storeHeroSlides.length < 2) return;
    const interval = Math.max(2500, Math.min(20000, carousel.intervalMs || 6500));
    const timer = window.setInterval(() => {
      setStoreHeroIndex((current) => (current + 1) % storeHeroSlides.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [view, settings.carouselSettings?.autoplay, settings.carouselSettings?.intervalMs, storeHeroSlides.length]);

  const landingPageDefaults: Record<ProgramLandingProps['view'], { titleBn: string; titleEn: string; descriptionBn: string; descriptionEn: string }> = {
    'landing-class': { titleBn: 'ক্লাস ৫–১২ একাডেমিক প্রোগ্রাম', titleEn: 'Class 5–12 Academic Program', descriptionBn: 'প্রতিদিন লাইভ ক্লাস, লেকচার নোট, সাপ্তাহিক পরীক্ষা ও অভিভাবক রিপোর্ট', descriptionEn: 'Daily live classes, practice books, weekly tests, and guardian updates' },
    'landing-ssc': { titleBn: 'এসএসসি পূর্ণাঙ্গ প্রস্তুতি', titleEn: 'SSC Complete Preparation', descriptionBn: 'SSC বাংলা ও ইংরেজি ভার্সন পূর্ণাঙ্গ লাইভ ব্যাচ ও মডেল টেস্ট', descriptionEn: 'SSC Live Batches, Recorded Revision & Model Tests' },
    'landing-hsc': { titleBn: 'এইচএসসি পূর্ণাঙ্গ প্রস্তুতি', titleEn: 'HSC Complete Preparation', descriptionBn: 'HSC ইংরেজি ও পূর্ণাঙ্গ বোর্ড প্রস্তুতি — সাইন্স, কমার্স ও মানবিক', descriptionEn: 'Complete HSC English & Board Preparation — Science, Business Studies & Humanities' },
    'landing-english': { titleBn: 'ইংরেজি (অনলাইন ও অফলাইন ক্যাম্পাস)', titleEn: 'English Center — Online & Offline', descriptionBn: 'স্পোকেন ইংলিশ, IELTS Band 8.0, গ্রামার ও কিডস ফনিক্স', descriptionEn: 'Spoken English, IELTS Band 8.0, Academic Grammar & Kids Phonics' },
    'landing-skills': { titleBn: 'স্কিলস ও ক্যারিয়ার ডেভেলপমেন্ট', titleEn: 'Skills & Career Readiness', descriptionBn: 'ক্যারিয়ার, IELTS ও জব প্রিপারেশন স্কিল ব্যাচ', descriptionEn: 'Career, IELTS, and Job Preparation skill batches' },
    'landing-free': { titleBn: 'ফ্রি কোর্স ও স্টাডি রিসোর্স', titleEn: 'Free Courses & Demo Lessons', descriptionBn: '১০০% ফ্রি ডেমো লেসন, লাইভ সেমিনার ও ডায়াগনস্টিক কুইজ', descriptionEn: '100% free demo lessons, live seminars, and diagnostic quizzes' },
    'landing-store': { titleBn: 'বুক স্টোর', titleEn: 'Book Store', descriptionBn: 'HSC, SSC, Class 6–8 ও IELTS-এর বই, গাইড ও প্রশ্নব্যাংক', descriptionEn: 'Books, guides and question banks for HSC, SSC, Class 6–8 and IELTS' },
  };
  const landingCopy = settings.landingPageCopy?.[view];
  const landingTitle = lang === 'bn'
    ? (landingCopy?.titleBn || landingPageDefaults[view].titleBn)
    : (landingCopy?.titleEn || landingPageDefaults[view].titleEn);
  const landingDescription = lang === 'bn'
    ? (landingCopy?.descriptionBn || landingPageDefaults[view].descriptionBn)
    : (landingCopy?.descriptionEn || landingPageDefaults[view].descriptionEn);
  const storeHeroTitle = currentStoreSlide?.id === 'store-slide-1'
    ? landingTitle
    : lang === 'bn'
      ? currentStoreSlide?.titleBn || landingTitle
      : currentStoreSlide?.titleEn || landingTitle;

  const academicFaqs = [
    {
      qBn: 'কোর্সটিতে অনলাইনে লাইভ ক্লাস ও রেকর্ডেড ক্লাস কীভাবে চলবে?',
      qEn: 'How do live interactive classes and recorded backups work?',
      aBn: 'রুটিন অনুযায়ী প্রতিদিন লাইভ ক্লাস হয় এবং প্রতিটি ক্লাসের রেকর্ড ও PDF লেকচার শিট আজীবনের জন্য আপনার ড্যাশবোর্ডে সংরক্ষিত থাকে।',
      aEn: 'Live sessions run on schedule, and full recordings plus PDF lecture sheets remain accessible in your Student Workspace.',
    },
    {
      qBn: 'সাপ্তাহিক পরীক্ষা ও মডেল টেস্টের ফলাফল অভিভাবক কি দেখতে পারবেন?',
      qEn: 'Can parents track attendance and weekly exam results?',
      aBn: 'হ্যাঁ, আমাদের ডেডিকেটেড Guardian Panel থেকে অভিভাবক শিক্ষার্থীর উপস্থিতি ও পরীক্ষার নম্বর সরাসরি দেখতে পারবেন।',
      aEn: 'Yes, parents can sign in to the Guardian Portal to check attendance rates, exam scores, and counselor remarks.',
    },
    {
      qBn: 'অফলাইন ব্রাঞ্চে ভর্তি হলে কি অনলাইন ড্যাশবোর্ডও পাওয়া যাবে?',
      qEn: 'Do offline campus students receive LMS dashboard access?',
      aBn: 'অবশ্যই। আমাদের Uttara, Dhanmondi, Mirpur ও Motijheel শাখার সকল অফলাইন শিক্ষার্থী অনলাইন প্র্যাকটিস ও রেকর্ডেড আর্কাইভ ফ্রি পান।',
      aEn: 'Yes, every campus student automatically unlocks online recorded archives, quizzes, and attendance tracking.',
    },
    {
      qBn: 'কোর্স শেষে ভেরিফায়েড সার্টিফিকেট কীভাবে পাওয়া যাবে?',
      qEn: 'How is the course completion certificate verified?',
      aBn: 'সব লেসন ও নির্ধারিত পরীক্ষা সম্পন্ন করলে অটোমেটিক ইউনিক Certificate ID তৈরি হয় যা ওয়েবসাইটের Verify Certificate পেজে যাচাইযোগ্য।',
      aEn: 'Once lessons and assessments reach 100%, a unique Certificate ID is issued and publicly verifiable on the Verify page.',
    },
  ];

  const renderCombinedAcademicContainer = ({
    heading,
    communityLabel,
    containerTintClass,
    timelineTestId,
    courseList,
    emptyTestId,
    emptyText,
  }: {
    heading: string;
    communityLabel: string;
    containerTintClass: string;
    timelineTestId?: string;
    courseList: Course[];
    emptyTestId?: string;
    emptyText?: string;
  }) => {
    const courseIds = new Set(courseList.map((course) => course.id));
    const pageBatches = courseBatches.filter((batch) => batch.active && courseIds.has(batch.courseId));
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
    const pageBatchGroups = pageBatches.reduce<Array<{ key: string; label: string }>>((groups, batch) => {
      const label = batchLabel(batch.name);
      const key = label.toLocaleLowerCase();
      if (!groups.some((group) => group.key === key)) groups.push({ key, label });
      return groups;
    }, []);
    const monthOptions = Array.from(new Set(pageBatches
      .filter((batch) => selectedBatchKey === 'All' || batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)
      .flatMap((batch) => monthKeysForBatch(batch)))).sort();
    const visibleCourseList = courseList.filter((course) => {
      const matchingBatches = pageBatches.filter((batch) => batch.courseId === course.id);
      if (selectedBatchKey !== 'All' && !matchingBatches.some((batch) => batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)) return false;
      if (selectedMonthKey !== 'All' && !matchingBatches.some((batch) =>
        monthKeysForBatch(batch).includes(selectedMonthKey) &&
        (selectedBatchKey === 'All' || batchLabel(batch.name).toLocaleLowerCase() === selectedBatchKey)
      )) return false;
      return true;
    });
    return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          {heading}
        </h2>
        <button
          type="button"
          onClick={() => onNavigateView('live-classes')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
        >
          <Facebook className="w-3.5 h-3.5" />
          <span>{communityLabel}</span>
        </button>
      </div>

      <div className={`rounded-3xl border p-4 sm:p-7 space-y-6 ${containerTintClass}`}>
        {/* Real batch and month filters, sourced from active course batches */}
        {pageBatches.length > 0 && (
          <div className="space-y-3" data-testid={timelineTestId || 'landing-batch-month-filters'}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => { setSelectedBatchKey('All'); setSelectedMonthKey('All'); }}
                aria-pressed={selectedBatchKey === 'All'}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${selectedBatchKey === 'All' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {lang === 'bn' ? 'সব ব্যাচ' : 'All Batches'}
              </button>
              {pageBatchGroups.map((batch) => (
                <button
                  key={batch.key}
                  type="button"
                  onClick={() => { setSelectedBatchKey(batch.key); setSelectedMonthKey('All'); }}
                  aria-pressed={selectedBatchKey === batch.key}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${selectedBatchKey === batch.key ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  {batch.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="landing-month-filter" className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'মাস অনুযায়ী কোর্স' : 'Courses by month'}
              </label>
              <select
                id="landing-month-filter"
                value={selectedMonthKey}
                onChange={(event) => setSelectedMonthKey(event.target.value)}
                className="min-w-44 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="All">{lang === 'bn' ? 'সব মাস' : 'All months'}</option>
                {monthOptions.map((key) => <option key={key} value={key}>{monthLabelFor(key)}</option>)}
              </select>
              {(selectedBatchKey !== 'All' || selectedMonthKey !== 'All') && (
                <button
                  type="button"
                  onClick={() => { setSelectedBatchKey('All'); setSelectedMonthKey('All'); }}
                  className="rounded-lg px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                >
                  {lang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Batch-filtered course cards */}
        {visibleCourseList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleCourseList.map((course) => {
              const enr = enrolledMap.get(course.id);
              return (
                <LightBatchCard
                  key={course.id}
                  course={course}
                  isEnrolled={Boolean(enr)}
                  progressPercent={enr?.progressPercent || 0}
                  cdnBaseUrl={cdnBaseUrl}
                  lang={lang}
                  onOpenCourse={onOpenCourse}
                />
              );
            })}
          </div>
        ) : (
          <div
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
            data-testid={emptyTestId}
          >
            {courseList.length > 0
              ? (lang === 'bn' ? 'এই ব্যাচ বা মাসে কোনো কোর্স পাওয়া যায়নি। ফিল্টার পরিবর্তন করুন।' : 'No courses match this batch or month. Change the filters to see more courses.')
              : (emptyText || (lang === 'bn' ? 'এই বিভাগে এখনো কোনো প্রকাশিত কোর্স নেই।' : 'No published courses are available yet.'))}
          </div>
        )}

        {/* Faculty / Mentors Horizontal Row inside the same container */}
        {activeTeachers.length > 0 && (
          <div className="relative pt-1">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-bold text-slate-600">
                {lang === 'bn' ? 'কোর্স মেন্টর ও শিক্ষকমণ্ডলী' : 'Batch Mentors & Faculty'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Scroll mentors left"
                  onClick={() => mentorRailRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll mentors right"
                  onClick={() => mentorRailRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div ref={mentorRailRef} className="flex gap-3 overflow-x-auto pb-1 scroll-smooth">
              {activeTeachers.map((teacher) => (
                <div
                  key={teacher.id}
                  className="min-w-[220px] sm:min-w-[240px] shrink-0 rounded-xl bg-white border border-slate-200/80 p-3 flex items-center gap-3 shadow-xs"
                >
                  <img
                    src={resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl)}
                    alt={teacher.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover shrink-0 border border-emerald-200"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{teacher.name}</p>
                    <p className="text-[11px] font-semibold text-[#1CAB55] truncate">
                      {teacher.specialty}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{teacher.title}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
    );
  };

  const renderAcademicExtendedSections = (cycleTitle: string) => {
    const featureItems = [
      {
        icon: Radio,
        iconBg: 'bg-rose-50 text-rose-600',
        titleBn: 'লাইভ ইন্টারঅ্যাক্টিভ ক্লাস',
        titleEn: 'Live Interactive Classes',
        descBn: 'রুটিন অনুযায়ী অভিজ্ঞ মেন্টরদের সরাসরি ক্লাস ও তাৎক্ষণিক প্রশ্নোত্তর।',
        descEn: 'Scheduled live lessons with direct mentor Q&A.',
      },
      {
        icon: Video,
        iconBg: 'bg-blue-50 text-blue-600',
        titleBn: 'রেকর্ডেড ও আর্কাইভ ক্লাস',
        titleEn: 'Recorded & Archive Classes',
        descBn: 'যেকোনো সময় রিভিশনের জন্য হাই-ডেফিনিশন রেকর্ডেড লাইব্রেরি।',
        descEn: 'Full HD recorded playback available 24/7.',
      },
      {
        icon: Sparkles,
        iconBg: 'bg-purple-50 text-purple-600',
        titleBn: 'স্টাডি কোচ ও ডাউট সলভ',
        titleEn: '24/7 Study Coach & Doubt Solve',
        descBn: 'গ্রামার, প্যাসেজ বা IELTS ডাউট মুহূর্তেই সমাধানের গাইড।',
        descEn: 'Instant explanation engine for English doubts.',
      },
      {
        icon: BookOpen,
        iconBg: 'bg-amber-50 text-amber-600',
        titleBn: 'সাবজেক্টভিত্তিক মাস্টারবুক',
        titleEn: 'Subject-wise Masterbook',
        descBn: 'বোর্ড প্রশ্ন বিশ্লেষণ ও পূর্ণাঙ্গ ফ্রি হ্যান্ডরাইটিং শিট।',
        descEn: 'Comprehensive lecture sheets & board Q-banks.',
      },
      {
        icon: FileText,
        iconBg: 'bg-indigo-50 text-indigo-600',
        titleBn: 'কমপ্লিট এক্সাম সিস্টেম',
        titleEn: 'Complete Exam System',
        descBn: 'CQ, MCQ ও টাইমারযুক্ত অনলাইন মডেল টেস্ট ও অটো রেজাল্ট।',
        descEn: 'Timed exams with automated scoring and breakdown.',
      },
      {
        icon: MessageCircle,
        iconBg: 'bg-teal-50 text-teal-600',
        titleBn: 'নিয়মিত Q&A সেশন',
        titleEn: 'Regular Q&A Session',
        descBn: 'অধ্যায়ভিত্তিক সলভ ক্লাসে দুর্বলতা দূর করার নিশ্চয়তা।',
        descEn: 'Dedicated review workshops per chapter.',
      },
      {
        icon: Trophy,
        iconBg: 'bg-orange-50 text-orange-600',
        titleBn: 'পারফরম্যান্স ট্র্যাকিং ও পুরস্কার',
        titleEn: 'Performance Tracking & Rewards',
        descBn: 'উপস্থিতি, অ্যাসাইনমেন্ট ও মেধাতালিকা রিয়েল-টাইম মনিটরিং।',
        descEn: 'Track completion milestones and progress badges.',
      },
      {
        icon: Users,
        iconBg: 'bg-sky-50 text-sky-600',
        titleBn: 'অভিভাবক ও ব্রাঞ্চ রিপোর্ট',
        titleEn: 'Guardian & Campus Community',
        descBn: 'সাপ্তাহিক রিপোর্ট ও অফলাইন ক্যাম্পাস পরীক্ষার সমন্বয়।',
        descEn: 'Integrated guardian updates across online and campus.',
      },
    ];

    const storyThumbnails = [
      '/src/assets/images/smart_english_classroom_1795970288741.jpg',
      '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
      '/src/assets/images/course_spoken_english_1795966048554.jpg',
      '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
    ];

    const meritPhotos = [
      {
        url: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
        captionBn: 'GPA-5 কৃতি সংবর্ধনা — ঢাকা ক্যাম্পাস',
        captionEn: 'GPA-5 Merit Award Ceremony — Dhaka',
      },
      {
        url: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
        captionBn: 'IELTS Band 8.0+ ও বিশ্ববিদ্যালয় র‍্যাংক হোল্ডার',
        captionEn: 'IELTS 8.0+ & University Admission Toppers',
      },
      {
        url: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
        captionBn: 'সেরা শিক্ষার্থী বৃত্তি ও সার্টিফিকেট প্রদান',
        captionEn: 'National Scholarship & Certificate Ceremony',
      },
      {
        url: '/src/assets/images/slider_ielts_live_masterclass_1796016673495.jpg',
        captionBn: 'লাইভ ব্যাচ অরিয়েন্টেশন ও মেন্টর সেশন',
        captionEn: 'Live Batch Orientation & Mentor Session',
      },
    ];

    const mediaAchievementAssets = (settings.mediaLibrary || []).filter((asset) =>
      /achievement|merit|success/i.test(asset.folder)
    );

    return (
      <>
        {/* 8-Card Course Features Grid on Clean White Canvas */}
        <section className="py-6 space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {lang === 'bn' ? `${cycleTitle} কোর্সের বিশেষ সুবিধাসমূহ` : 'Course Features'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featureItems.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.titleEn} className="space-y-2.5 p-2">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${feat.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {lang === 'bn' ? feat.titleBn : feat.titleEn}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'bn' ? feat.descBn : feat.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dark High-Contrast Testimonials Band (matching screenshot 2) */}
        {activeTestimonials.length > 0 && (
          <section
            className="rounded-3xl bg-[#151518] text-white p-6 sm:p-10 space-y-7 shadow-xl"
            data-testid="academic-student-testimonials"
          >
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-amber-400" />
                ))}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                {lang === 'bn' ? 'অভিভাবক ও শিক্ষার্থীরা যা বলছেন' : 'What Guardians & Students Say'}
              </h2>
            </div>

            {/* Row 1: Video Highlight Story Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {activeTestimonials.slice(0, 4).map((item, idx) => {
                const name = lang === 'bn' ? item.nameBn : item.nameEn;
                const role = lang === 'bn' ? item.roleBn : item.roleEn;
                const quote = lang === 'bn' ? item.quoteBn : item.quoteEn;
                const img = resolveCdnImageUrl(storyThumbnails[idx % storyThumbnails.length], cdnBaseUrl);
                return (
                  <button
                    key={`${item.id}-video`}
                    type="button"
                    onClick={() => setActiveStoryModal({ name, role, quote, img })}
                    className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border border-white/10 text-left cursor-pointer"
                  >
                    <img
                      src={img}
                      alt={name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-4 h-4 fill-slate-900 ml-0.5" />
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-3 right-3">
                      <p className="text-xs font-extrabold text-white truncate">{name}</p>
                      <p className="text-[11px] text-slate-300 truncate">{role}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Row 2: Quote Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeTestimonials.slice(0, 6).map((item) => {
                const isExpanded = expandedTestimonialId === item.id;
                const quote = lang === 'bn' ? item.quoteBn : item.quoteEn;
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-[#202024] border border-white/10 p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <p className={`text-xs sm:text-sm text-slate-200 leading-relaxed ${isExpanded ? '' : 'line-clamp-4'}`}>
                        “{quote}”
                      </p>
                      {quote.length > 110 && (
                        <button
                          type="button"
                          onClick={() => setExpandedTestimonialId(isExpanded ? null : item.id)}
                          className="mt-2 text-xs font-bold text-[#1CAB55] hover:underline cursor-pointer"
                        >
                          {isExpanded
                            ? lang === 'bn'
                              ? 'সংক্ষেপে দেখুন'
                              : 'Show less'
                            : lang === 'bn'
                              ? 'আরও দেখুন'
                              : 'Read more'}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3 pt-3 border-t border-white/10">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {(lang === 'bn' ? item.nameBn : item.nameEn).slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate">
                          {lang === 'bn' ? item.nameBn : item.nameEn}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {lang === 'bn' ? item.roleBn : item.roleEn}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Merit Reception & Achievement Showcase */}
        <section className="py-6 space-y-6" data-testid="academic-achievement-gallery">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-2 text-amber-600 text-xs font-bold">
              <Award className="w-5 h-5" />
              <span>{lang === 'bn' ? 'কৃতি শিক্ষার্থী সংবর্ধনা ২০২৫–২৬' : 'Merit Reception 2025–26'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
              {lang === 'bn'
                ? 'সারাদেশ থেকে আমাদের ৯৫০+ শিক্ষার্থী বোর্ড ও এডমিশন পরীক্ষায় শীর্ষ স্থান অর্জন করেছে'
                : 'Over 950+ Students Achieved GPA-5 & Top University Ranks Nationwide'}
            </h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {(mediaAchievementAssets.length > 0
              ? mediaAchievementAssets.slice(0, 8).map((asset) => ({
                  url: asset.url,
                  caption: asset.name,
                }))
              : meritPhotos.map((p) => ({
                  url: p.url,
                  caption: lang === 'bn' ? p.captionBn : p.captionEn,
                }))
            ).map((item, idx) => (
              <figure
                key={`${item.url}-${idx}`}
                className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs group"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  <img
                    src={resolveCdnImageUrl(item.url, cdnBaseUrl)}
                    alt={item.caption}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <figcaption className="px-3 py-2.5 text-xs font-bold text-slate-700 truncate">
                  {item.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* FAQ Accordion + Student Advisor Support Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-2">
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2 mb-3">
              <HelpCircle className="w-5 h-5 text-[#1CAB55]" />
              <span>{lang === 'bn' ? 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)' : 'Frequently Asked Questions'}</span>
            </h2>
            {academicFaqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.qEn}
                  className="rounded-xl bg-white border border-slate-200 shadow-2xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-5 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{lang === 'bn' ? faq.qBn : faq.qEn}</span>
                    {isOpen ? (
                      <Minus className="w-4 h-4 shrink-0 text-[#1CAB55]" />
                    ) : (
                      <Plus className="w-4 h-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="px-4 sm:px-5 pb-4 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                      {lang === 'bn' ? faq.aBn : faq.aEn}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-4 rounded-2xl bg-[#EEF2F6] border border-slate-200/80 p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-white shadow-xs text-sky-600 flex items-center justify-center">
              <Phone className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900">
                {lang === 'bn' ? 'আর কোনো প্রশ্ন আছে?' : 'Have More Questions?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                {lang === 'bn'
                  ? 'সপ্তাহের যেকোনো দিন আমাদের স্টুডেন্ট অ্যাডভাইজারদের সাথে কথা বলে সঠিক ব্যাচ বেছে নিন।'
                  : 'Speak with an academic advisor 7 days a week for batch guidance.'}
              </p>
            </div>
            <a
              href={`tel:${(settings.hotline || '16910').replace(/\s+/g, '')}`}
              className="w-full py-2.5 px-5 rounded-xl bg-[#1CAB55] hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>{lang === 'bn' ? `কল করুন ${settings.hotline || '16910'}` : `Call ${settings.hotline || '16910'}`}</span>
            </a>
          </div>
        </section>
      </>
    );
  };

  const brandName = settings.brandName?.trim() || "Alom's English Center";
  const rawLogoUrl = settings.seoMeta?.logoUrl;
  const logoUrl = rawLogoUrl && isSafeImageSrc(rawLogoUrl) ? rawLogoUrl : '/aec-logo.png';
  const copy = {
    ...SEED_SITE_SETTINGS.sectionCopy!,
    ...(settings.sectionCopy || {}),
  };

  const hscStreams: Array<{ id: 'All' | 'Science' | 'Business Studies' | 'Humanities'; labelBn: string; labelEn: string }> = [
    { id: 'All', labelBn: 'সকল বিভাগ', labelEn: 'All' },
    { id: 'Science', labelBn: 'বিজ্ঞান (Science)', labelEn: 'Science' },
    { id: 'Business Studies', labelBn: 'ব্যবসায় শিক্ষা (Business Studies)', labelEn: 'Business Studies' },
    { id: 'Humanities', labelBn: 'মানবিক (Humanities)', labelEn: 'Humanities' },
  ];

  const storeFilterTabs: Array<{ id: 'All' | StoreBookGroup; bn: string; en: string }> = [
    { id: 'All', bn: 'সব', en: 'All' },
    { id: 'HSC', bn: 'এইচএসসি', en: 'HSC' },
    { id: 'SSC', bn: 'এসএসসি', en: 'SSC' },
    { id: 'Class 8', bn: 'অষ্টম শ্রেণি', en: 'Class 8' },
    { id: 'Class 7', bn: '৭ম শ্রেণি', en: 'Class 7' },
    { id: 'Class 6', bn: '৬ষ্ঠ শ্রেণি', en: 'Class 6' },
    { id: 'English', bn: 'IELTS ও ইংরেজি', en: 'English & IELTS' },
  ];

  return (
    <div className="aec-english-learning-dark min-h-screen bg-[#05070B] text-slate-100" data-testid={`landing-page-${view}`}>
      <style>{`
          .aec-english-learning-dark { background: #05070b !important; color: #f8fafc !important; }
          .aec-english-learning-dark > .bg-\\[\\#F8FAFC\\],
          .aec-english-learning-dark .bg-\\[\\#F8FAFC\\],
          .aec-english-learning-dark .bg-\\[\\#EFF6FA\\],
          .aec-english-learning-dark .bg-\\[\\#EEF2F6\\],
          .aec-english-learning-dark .bg-\\[\\#E8F5FB\\],
          .aec-english-learning-dark .bg-\\[\\#EAF5FB\\],
          .aec-english-learning-dark .bg-\\[\\#F5F3FF\\],
          .aec-english-learning-dark .bg-\\[\\#FDF3F2\\],
          .aec-english-learning-dark .bg-\\[\\#ECF7ED\\],
          .aec-english-learning-dark .bg-\\[\\#FFFBEB\\],
          .aec-english-learning-dark .bg-\\[\\#EEF6F4\\],
          .aec-english-learning-dark .bg-\\[\\#F2F1FE\\],
          .aec-english-learning-dark .bg-\\[\\#F4F6F8\\],
          .aec-english-learning-dark .bg-slate-50,
          .aec-english-learning-dark .bg-slate-100,
          .aec-english-learning-dark .bg-white {
            background: linear-gradient(145deg,rgba(255,255,255,.075),rgba(255,255,255,.025) 58%,rgba(0,0,0,.22)),rgba(12,10,14,.72) !important;
            border-color: rgba(255,255,255,.16) !important;
            color: #f8fafc !important;
            -webkit-backdrop-filter: blur(14.5px) saturate(135%);
            backdrop-filter: blur(14.5px) saturate(135%);
            box-shadow: inset 0 1px 0 rgba(255,255,255,.12), inset 0 0 18px rgba(255,255,255,.045), 0 10px 28px rgba(0,0,0,.24);
          }
          .aec-english-learning-dark button.bg-white {
            background: #1CAB55 !important;
            border-color: rgba(134,239,172,.45) !important;
            color: #fff !important;
          }
          .aec-english-learning-dark [class~="text-slate-900"],
          .aec-english-learning-dark [class~="text-slate-800"],
          .aec-english-learning-dark [class~="text-slate-700"] { color: #f1f5f9 !important; }
          .aec-english-learning-dark [class~="text-slate-600"],
          .aec-english-learning-dark [class~="text-slate-500"] { color: #aab6c7 !important; }
          .aec-english-learning-dark [class~="border-slate-200"],
          .aec-english-learning-dark [class~="border-slate-300"],
          .aec-english-learning-dark [class~="border-indigo-100"],
          .aec-english-learning-dark [class~="border-indigo-200"] { border-color: rgba(255,255,255,.14) !important; }
          .aec-english-learning-dark footer { background: #08090d !important; border-color: rgba(255,255,255,.12) !important; color: #aab6c7 !important; }
          .aec-english-learning-dark footer p { color: inherit !important; }
          .aec-english-learning-dark input,
          .aec-english-learning-dark select { background: rgba(255,255,255,.06) !important; border-color: rgba(255,255,255,.18) !important; color: #f8fafc !important; }
          .aec-english-learning-dark input::placeholder { color: #94a3b8 !important; }
          .aec-english-learning-dark option { background: #111827; color: #f8fafc; }
        `}</style>
      {/* Sub-navigation Strip */}
      <div className="bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'bn' ? 'হোম পেজ' : 'Back Home'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {landingNavTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigateView(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  view === tab.id
                    ? 'bg-[#1CAB55] text-white shadow-2xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {lang === 'bn' ? tab.labelBn : tab.labelEn}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* STORE HERO CAROUSEL BANNER (Screenshot 1 Top Section) */}
      {view === 'landing-store' && currentStoreSlide && (
        <section className="mx-4 mt-5 rounded-3xl bg-[#06080E] text-white border border-white/15 relative overflow-hidden shadow-[0_18px_55px_rgba(0,0,0,.28)]" data-testid="landing-promo-banner">
          {currentStoreSlide.imageUrl && <img src={resolveCdnImageUrl(currentStoreSlide.imageUrl, cdnBaseUrl)} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover opacity-20" />}
          <motion.div key={currentStoreSlide.id} initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: prefersReducedMotion ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }} className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 relative">
            <div className="text-center max-w-2xl mx-auto space-y-2 relative z-10">
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {lang === 'bn' ? currentStoreSlide.badgeBn : currentStoreSlide.badgeEn}
              </p>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
              {storeHeroTitle}
            </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                {lang === 'bn' ? currentStoreSlide.subtitleBn : currentStoreSlide.subtitleEn}
              </p>
            </div>

            {storeConfig.showHeroBooks && <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 max-w-5xl mx-auto items-end relative z-10">
              {currentStoreSlide.books.map((bk, idx) => {
                const target = bk.courseId
                  ? courses.find((c) => c.id === bk.courseId)
                  : courses.find((c) => !c.trashed && c.published && c.category === 'Book Store' && c.category === bk.linkedCategory);
                const isCenter = idx === 2;
                return (
                  <button
                    key={bk.id}
                    type="button"
                    disabled={!target}
                    onClick={() => target && onOpenCourse(target)}
                    className={`rounded-xl bg-white/5 border border-white/15 p-2.5 text-left hover:border-emerald-400/60 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer ${
                      isCenter ? 'sm:-translate-y-2 ring-1 ring-emerald-400/40 bg-white/10' : ''
                    }`}
                  >
                    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-900 mb-2">
                      <SafeBookThumb
                        src={resolveCdnImageUrl(bk.img, cdnBaseUrl)}
                        alt={lang === 'bn' ? bk.titleBn : bk.titleEn}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="text-[11px] font-bold text-white line-clamp-1">
                      {lang === 'bn' ? bk.titleBn : bk.titleEn}
                    </p>
                    <p className="text-[11px] font-mono font-bold text-emerald-400 mt-0.5 tabular-nums">
                      {lang === 'bn' ? bk.priceTextBn : bk.priceTextEn}
                    </p>
                  </button>
                );
              })}
            </div>}

            {storeHeroSlides.length > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2">
                {storeHeroSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setStoreHeroIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === storeHeroIndex % storeHeroSlides.length
                        ? 'w-6 bg-[#1CAB55]'
                        : 'w-2 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </motion.div>
        </section>
      )}

      {/* CATEGORY COMPACT DARK TOP HEADER (Screenshot 2 Top Section) */}
      {view !== 'landing-store' && (
        <section className="mx-4 mt-5 rounded-3xl border border-white/15 bg-gradient-to-b from-[#070B14] to-[#0E1629] text-white py-8 sm:py-10 px-4 shadow-[0_18px_55px_rgba(0,0,0,.25)] overflow-hidden">
          <div className="max-w-5xl mx-auto text-center space-y-4">
            {activePromoSlides[0] && view === 'landing-hsc' && (
              <div
                className="rounded-2xl bg-gradient-to-r from-rose-950/90 via-[#1A1025] to-emerald-950/80 border border-white/15 px-4 py-3 mb-2 flex flex-wrap items-center justify-between gap-3 text-left"
                data-testid="landing-promo-banner"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-amber-300">
                    {lang === 'bn' ? activePromoSlides[0].badgeBn : activePromoSlides[0].badgeEn}
                  </p>
                  <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {lang === 'bn' ? activePromoSlides[0].titleBn : activePromoSlides[0].titleEn}
                  </p>
                </div>
                {activePromoSlides[0].linkUrl && /^\/(?!\/)|^https:\/\//i.test(activePromoSlides[0].linkUrl) && (
                  <a
                    href={activePromoSlides[0].linkUrl}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold shrink-0"
                  >
                    {lang === 'bn' ? activePromoSlides[0].ctaBn : activePromoSlides[0].ctaEn}
                  </a>
                )}
              </div>
            )}

            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">{landingTitle}</h1>

            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
              {landingDescription}
            </p>

            {/* Centered Switcher Bar inside Dark Banner */}
            {view === 'landing-class' && (
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/10 border border-white/15">
                {['Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setSelectedGrade(grade)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      selectedGrade === grade
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {grade}
                  </button>
                ))}
              </div>
            )}

            {view === 'landing-english' && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/15">
                {(['Online', 'Offline'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEnglishMode(mode)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      englishMode === mode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {mode === 'Online'
                      ? lang === 'bn'
                        ? 'অনলাইন লাইভ ও রেকর্ডেড'
                        : 'Online Learning'
                      : lang === 'bn'
                        ? 'অফলাইন ব্রাঞ্চ ক্যাম্পাস'
                        : 'Offline Campuses'}
                  </button>
                ))}
              </div>
            )}

            {view === 'landing-skills' && (
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/10 border border-white/15">
                {['All', 'IELTS', 'Spoken English', 'Business English', 'Job Preparation'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSkillFilter(tab)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      skillFilter === tab
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* MAIN GLASS CONTENT CONTAINER */}
      <div className="aec-landing-content max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8 sm:space-y-10">
        {view !== 'landing-store' && (
          <label className="relative block max-w-xl" data-testid="category-course-search">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input type="search" value={categoryCourseSearchQuery} onChange={(event) => setCategoryCourseSearchQuery(event.target.value)} placeholder={lang === 'bn' ? 'এই বিভাগের কোর্স খুঁজুন...' : 'Search courses in this category...'} aria-label={lang === 'bn' ? 'বিভাগের কোর্স খুঁজুন' : 'Search category courses'} className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15" />
          </label>
        )}
        {/* STORE BOOK SHELVES */}
        {view === 'landing-store' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(220px,1fr)_auto_auto] gap-3 items-center">
              <label className="relative block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="search" value={storeSearchQuery} onChange={(event) => setStoreSearchQuery(event.target.value)} placeholder={lang === 'bn' ? 'বই, গাইড বা বিষয় খুঁজুন...' : 'Search books, guides or subjects...'} aria-label={lang === 'bn' ? 'বই খুঁজুন' : 'Search books'} className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15" />
              </label>
              <select value={storeFormatFilter} onChange={(event) => setStoreFormatFilter(event.target.value as typeof storeFormatFilter)} aria-label={lang === 'bn' ? 'বইয়ের ধরন' : 'Book format'} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
                <option value="All">{lang === 'bn' ? 'সব ধরন' : 'All formats'}</option>
                <option value="Printed">{lang === 'bn' ? 'প্রিন্টেড বই' : 'Printed books'}</option>
                <option value="PDF">{lang === 'bn' ? 'PDF গাইড' : 'PDF guides'}</option>
              </select>
              <select value={storeSortOrder} onChange={(event) => setStoreSortOrder(event.target.value as typeof storeSortOrder)} aria-label={lang === 'bn' ? 'দাম অনুযায়ী সাজান' : 'Sort by price'} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
                <option value="featured">{lang === 'bn' ? 'প্রস্তাবিত ক্রম' : 'Featured order'}</option>
                <option value="price-low">{lang === 'bn' ? 'কম দাম আগে' : 'Price: low to high'}</option>
                <option value="price-high">{lang === 'bn' ? 'বেশি দাম আগে' : 'Price: high to low'}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-[#F8FAFC] border border-slate-200 w-fit">
              {storeFilterTabs.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setStoreGroupFilter(g.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    storeGroupFilter === g.id
                      ? 'bg-[#111827] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {lang === 'bn' ? g.bn : g.en}
                </button>
              ))}
            </div>

            {(storeGroupFilter === 'All' || storeGroupFilter === 'HSC') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'এইচএসসি’র সকল বই' : 'All HSC Books & Bundles'}
                accentContainerClass="bg-[#EFF6FA] border-sky-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'HSC')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('HSC')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'SSC') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'এসএসসি’র সকল বই' : 'All SSC Books & Guides'}
                accentContainerClass="bg-[#FDF3F2] border-rose-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'SSC')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('SSC')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 8') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'অষ্টম শ্রেণি’র সকল বই' : 'All Class 8 Books'}
                accentContainerClass="bg-[#ECF7ED] border-emerald-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'Class 8')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 8')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 7') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? '৭ম শ্রেণি’র সকল বই' : 'All Class 7 Books'}
                accentContainerClass="bg-[#F5F3FF] border-violet-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'Class 7')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 7')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 6') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? '৬ষ্ঠ শ্রেণি’র সকল বই' : 'All Class 6 Books'}
                accentContainerClass="bg-[#FFFBEB] border-amber-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'Class 6')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 6')}
              />
            )}

            {visibleStoreBooks.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center" data-testid="store-empty-results">
                <BookOpen className="w-9 h-9 text-slate-400 mx-auto mb-3" />
                <h2 className="text-base font-extrabold text-slate-800">{lang === 'bn' ? 'কোনো বই পাওয়া যায়নি' : 'No books found'}</h2>
                <p className="mt-1 text-sm text-slate-500">{lang === 'bn' ? 'অন্য শব্দ দিয়ে খুঁজুন অথবা ফিল্টার পরিবর্তন করুন।' : 'Try another search term or change the filters.'}</p>
                <button type="button" onClick={() => { setStoreSearchQuery(''); setStoreFormatFilter('All'); setStoreGroupFilter('All'); setStoreSortOrder('featured'); }} className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700">{lang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}</button>
              </div>
            )}
            {(storeGroupFilter === 'All' || storeGroupFilter === 'English') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'IELTS ও ইংরেজি স্টাডি বুকস' : 'English & IELTS Study Books'}
                accentContainerClass="bg-[#EEF6F4] border-teal-200/70"
                books={visibleStoreBooks.filter((b) => b.group === 'English')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('English')}
              />
            )}
          </>
        )}

        {/* HSC LANDING PAGE */}
        {view === 'landing-hsc' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {hscStreams.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setHscGroup(g.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    hscGroup === g.id
                      ? 'bg-[#111827] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'bn' ? g.labelBn : g.labelEn}
                </button>
              ))}
            </div>

            {renderCombinedAcademicContainer({
              heading: `${lang === 'bn' ? 'এইচএসসি কোর্সসমূহ' : 'HSC Courses'} — ${hscGroup}`,
              communityLabel: lang === 'bn' ? 'HSC স্টুডেন্ট গ্রুপ' : 'HSC Students Community',
              containerTintClass: 'bg-[#F2F1FE] border-indigo-200/70',
              timelineTestId: 'hsc-batch-month-filters',
              courseList: hscCourses,
              emptyTestId: 'hsc-empty-filter',
              emptyText:
                lang === 'bn'
                  ? 'এই বিভাগে এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি। Admin Panel থেকে সংশ্লিষ্ট বিষয়ের কোর্স প্রকাশ করুন।'
                  : 'No published courses are currently assigned to this group. Publish a matching subject course from the Admin Panel.',
            })}

            {renderAcademicExtendedSections('HSC')}
          </>
        )}

        {/* SSC LANDING PAGE */}
        {view === 'landing-ssc' && (
          <>
            {renderCombinedAcademicContainer({
              heading: lang === 'bn' ? 'এসএসসি কোর্সসমূহ' : 'SSC Courses',
              communityLabel: lang === 'bn' ? 'SSC স্টুডেন্ট কমিউনিটি' : 'SSC Students Group',
              containerTintClass: 'bg-[#EFF6FA] border-sky-200/70',
              timelineTestId: 'ssc-batch-month-filters',
              courseList: matchCourses(
                (c) => c.category === 'Academic (SSC/HSC)' || c.category === 'Grammar & Writing'
              ),
            })}

            {renderAcademicExtendedSections('SSC')}
          </>
        )}

        {/* CLASS 5-12 LANDING PAGE */}
        {view === 'landing-class' && (
          <>
            {renderCombinedAcademicContainer({
              heading: `${selectedGrade} — ${lang === 'bn' ? 'উপলব্ধ কোর্সসমূহ' : 'Academic Courses'}`,
              communityLabel: lang === 'bn' ? 'স্কুল ব্যাচ কমিউনিটি' : 'School Batch Community',
              containerTintClass: 'bg-[#ECF7ED] border-emerald-200/70',
              courseList: matchCourses(
                (c) =>
                  c.category === 'Academic (SSC/HSC)' ||
                  c.category === 'Kids English' ||
                  c.category === 'Grammar & Writing'
              ),
            })}

            {renderAcademicExtendedSections(selectedGrade)}
          </>
        )}

        {/* ENGLISH ONLINE/OFFLINE LANDING PAGE */}
        {view === 'landing-english' && (
          <>
            {englishMode === 'Offline' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {activeBranches.map((br) => (
                  <div
                    key={br.id}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 text-xs space-y-1.5"
                  >
                    <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#1CAB55] shrink-0" />
                      <span>{lang === 'bn' ? br.nameBn : br.nameEn}</span>
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                      {lang === 'bn' ? br.addressBn : br.addressEn}
                    </p>
                    {br.phone && (
                      <p className="font-mono text-[11px] text-slate-500">{br.phone}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {renderCombinedAcademicContainer({
              heading:
                englishMode === 'Online'
                  ? lang === 'bn'
                    ? 'অনলাইন IELTS, স্পোকেন ও গ্রামার ব্যাচ'
                    : 'Online IELTS, Spoken & Grammar Batches'
                  : lang === 'bn'
                    ? 'অফলাইন ব্রাঞ্চ ও ক্যাম্পাস ব্যাচসমূহ'
                    : 'Offline Campus English Batches',
              communityLabel: lang === 'bn' ? 'ইংরেজি লার্নিং কমিউনিটি' : 'English Learning Club',
              containerTintClass: 'bg-[#EFF6FA] border-sky-200/70',
              courseList: matchCourses(
                (c) =>
                  c.category === 'IELTS' ||
                  c.category === 'Spoken English' ||
                  c.category === 'Grammar & Writing' ||
                  c.category === 'Kids English'
              ),
            })}

            {renderAcademicExtendedSections(lang === 'bn' ? 'ইংরেজি' : 'English')}
          </>
        )}

        {/* SKILLS LANDING PAGE */}
        {view === 'landing-skills' && (
          <>
            {renderCombinedAcademicContainer({
              heading: `${skillFilter === 'All' ? (lang === 'bn' ? 'সকল স্কিলস ও IELTS কোর্স' : 'All Skills & IELTS Batches') : skillFilter}`,
              communityLabel: lang === 'bn' ? 'ক্যারিয়ার ও IELTS ক্লাব' : 'Career & IELTS Club',
              containerTintClass: 'bg-[#F5F3FF] border-violet-200/70',
              courseList: matchCourses((c) => skillFilter === 'All' || c.category === skillFilter),
            })}

            {renderAcademicExtendedSections(skillFilter === 'All' ? 'Skills' : skillFilter)}
          </>
        )}

        {/* FREE COURSES LANDING PAGE */}
        {view === 'landing-free' && (
          <>
            {renderCombinedAcademicContainer({
              heading: lang === 'bn' ? '১০০% ফ্রি ক্লাস ও ডেমো মডিউল' : '100% Free Classes & Preview Modules',
              communityLabel: lang === 'bn' ? 'ফ্রি স্টাডি গ্রুপ' : 'Free Learners Group',
              containerTintClass: 'bg-[#ECF7ED] border-emerald-200/70',
              courseList: matchCourses(
                (c) => c.priceBdt === 0 || (c.syllabusSummary || []).some((s) => s.isFreePreview)
              ),
            })}

            {renderAcademicExtendedSections(lang === 'bn' ? 'ফ্রি' : 'Free')}
          </>
        )}

        {/* Trust & Schedule Callout Bar */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <PlayCircle className="w-4 h-4 text-[#1CAB55]" />
              {lang === 'bn' ? 'রেকর্ডেড ও লাইভ ক্লাস' : 'Recorded & Live'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              {lang === 'bn' ? 'ভেরিফায়েড সার্টিফিকেট' : 'Verified Certificate'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {lang === 'bn' ? 'বোর্ড ও IELTS মেন্টর' : 'Expert Mentors'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-amber-600" />
              {lang === 'bn' ? 'কোর্সভিত্তিক মাস্টারবুক ও PDF' : 'Masterbooks & PDFs'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('live-classes')}
            className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            {lang === 'bn' ? 'লাইভ ক্লাস রুটিন দেখুন →' : 'View Live Schedule →'}
          </button>
        </div>
      </div>

      {/* Clean Light Footer (matching Reference Screenshots) */}
      <footer className="bg-[#F8FAFC] border-t border-slate-200 text-slate-600 py-12 mt-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={logoUrl}
                alt={brandName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-white"
              />
              <span className="text-base font-extrabold text-slate-900">{brandName}</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {lang === 'bn' ? copy.footerTaglineBn : copy.footerTaglineEn}
            </p>
          </div>

          <div>
            <p className="text-sm font-extrabold text-slate-900 mb-3">
              {lang === 'bn' ? 'প্রোগ্রাম ও বুক স্টোর' : 'Programs & Store'}
            </p>
            <ul className="space-y-2">
              {(['landing-hsc', 'landing-ssc', 'landing-class', 'landing-english', 'landing-store'] as AppView[]).map(
                (v) => (
                  <li key={v}>
                    <button
                      type="button"
                      onClick={() => onNavigateView(v)}
                      className="hover:text-[#1CAB55] font-medium cursor-pointer"
                    >
                      {v === 'landing-hsc'
                        ? 'HSC Batches'
                        : v === 'landing-ssc'
                          ? 'SSC Batches'
                          : v === 'landing-class'
                            ? 'Class 5–12'
                            : v === 'landing-english'
                              ? 'English Online & Offline'
                              : 'Book Store'}
                    </button>
                  </li>
                )
              )}
            </ul>
          </div>

          <div>
            <p className="text-sm font-extrabold text-slate-900 mb-3">
              {lang === 'bn' ? 'অন্যান্য ও পোর্টাল' : 'LMS Portals'}
            </p>
            <ul className="space-y-2">
              {(['my-learning', 'live-classes', 'teacher', 'guardian', 'verify-cert'] as AppView[]).map(
                (v) => (
                  <li key={v}>
                    <button
                      type="button"
                      onClick={() => onNavigateView(v)}
                      className="hover:text-[#1CAB55] font-medium cursor-pointer"
                    >
                      {v === 'my-learning'
                        ? 'Student Panel'
                        : v === 'live-classes'
                          ? 'Live Classes'
                          : v === 'teacher'
                            ? 'Teacher Panel'
                            : v === 'guardian'
                              ? 'Guardian Portal'
                              : 'Verify Certificate'}
                    </button>
                  </li>
                )
              )}
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-extrabold text-slate-900 mb-3">
              {lang === 'bn' ? 'যোগাযোগ ও ক্যাম্পাস' : 'Keep Up With Us'}
            </p>
            <p className="font-semibold text-slate-900">
              {lang === 'bn' ? 'কল করুন:' : 'Call Us:'}{' '}
              <span className="font-mono text-[#1CAB55]">{settings.hotline || '16910'}</span>
            </p>
            <p className="text-slate-600">{settings.supportEmail}</p>
            <div className="pt-1 space-y-1 text-[11px] text-slate-500">
              {activeBranches.slice(0, 2).map((c) => (
                <p key={c.id}>
                  <span className="font-semibold text-slate-700">
                    {lang === 'bn' ? c.nameBn : c.nameEn}:
                  </span>{' '}
                  {lang === 'bn' ? c.addressBn : c.addressEn}
                </p>
              ))}
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-slate-200 text-center text-[11px] text-slate-500">
          {lang === 'bn' ? copy.footerCopyrightBn : copy.footerCopyrightEn}
        </div>
      </footer>

      {/* Story Quote Modal for Testimonial Video Preview */}
      {activeStoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white text-slate-900 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="relative h-48 bg-slate-900">
              <img
                src={activeStoryModal.img}
                alt={activeStoryModal.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                aria-label="Close story"
                onClick={() => setActiveStoryModal(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{activeStoryModal.name}</h3>
                <p className="text-xs font-semibold text-[#1CAB55]">{activeStoryModal.role}</p>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">“{activeStoryModal.quote}”</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
