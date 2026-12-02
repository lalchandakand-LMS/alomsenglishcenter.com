import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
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
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  AppView,
  BranchManagerProfile,
  Course,
  Enrollment,
  FeatureIconKey,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { apiClient } from '../lib/apiClient';
import { SpotlightSurface } from './SpotlightSurface';
import { PWAInstallButton } from './PWAInstallButton';
import {
  filterActiveStorefrontBranches,
  getAcademicTimelineSteps,
  getVisiblePortalLinksForUser,
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  normalizeHexColor,
  parseBookStoreMetadata,
  resolveCdnImageUrl,
  type StoreBookGroup,
} from '../utils/lmsLogic';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';

export type LandingViewId =
  | 'landing-class'
  | 'landing-ssc'
  | 'landing-hsc'
  | 'landing-english'
  | 'landing-skills'
  | 'landing-free'
  | 'landing-store'
  | 'landing-instructors'
  | 'landing-join-teacher'
  | 'landing-affiliate';

interface ProgramLandingProps {
  view: LandingViewId;
  courses: Course[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  user?: UserProfile | null;
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  onNavigateView: (view: AppView) => void;
  lang: AppLanguage;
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

function renderFeatureIcon(key: FeatureIconKey) {
  switch (key) {
    case 'radio':
      return Radio;
    case 'video':
      return Video;
    case 'sparkles':
      return Sparkles;
    case 'book':
      return BookOpen;
    case 'file':
      return FileText;
    case 'message':
      return MessageCircle;
    case 'trophy':
      return Trophy;
    case 'users':
    default:
      return Users;
  }
}

function getFeatureColorThemeClasses(colorTheme: string): { iconBg: string; spot: string } {
  switch (colorTheme) {
    case 'rose':
      return { iconBg: 'bg-rose-50 text-rose-600', spot: '#F43F5E' };
    case 'blue':
      return { iconBg: 'bg-blue-50 text-blue-600', spot: '#3B82F6' };
    case 'purple':
      return { iconBg: 'bg-purple-50 text-purple-600', spot: '#8B5CF6' };
    case 'amber':
      return { iconBg: 'bg-amber-50 text-amber-600', spot: '#F59E0B' };
    case 'indigo':
      return { iconBg: 'bg-indigo-50 text-indigo-600', spot: '#6366F1' };
    case 'teal':
      return { iconBg: 'bg-teal-50 text-teal-600', spot: '#14B8A6' };
    case 'orange':
      return { iconBg: 'bg-orange-50 text-orange-600', spot: '#F97316' };
    case 'sky':
    default:
      return { iconBg: 'bg-sky-50 text-sky-600', spot: '#0EA5E9' };
  }
}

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
      <SpotlightSurface
        spotlightColor="#10B981"
        intensityAlpha={0.22}
        className="bg-[#0B1221] text-white border border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5"
      >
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
            <SpotlightSurface
              key={item.id}
              spotlightColor="#1CAB55"
              intensityAlpha={0.22}
              className="rounded-xl"
            >
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectLanding(item.view);
                }}
                className="w-full p-4 rounded-xl bg-white/[0.04] hover:bg-emerald-500/15 border border-white/15 hover:border-emerald-400/50 text-center transition-colors cursor-pointer"
              >
                <GraduationCap className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
                <p className="text-xs font-extrabold text-white">
                  {lang === 'bn' ? item.labelBn : item.labelEn}
                </p>
              </button>
            </SpotlightSurface>
          ))}
        </div>
      </SpotlightSurface>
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
      <div
        className={`bg-gradient-to-br from-slate-100 to-emerald-50 flex flex-col items-center justify-center p-3 text-center ${
          className || ''
        }`}
      >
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
  spotlightEnabled,
  colorfulBorderEnabled,
  animationsEnabled,
  spotlightColor,
}: {
  title: string;
  accentContainerClass: string;
  books: BookShelfItem[];
  courses: Course[];
  cdnBaseUrl?: string;
  lang: AppLanguage;
  onOpenCourse: (course: Course) => void;
  onSeeAll: () => void;
  spotlightEnabled: boolean;
  colorfulBorderEnabled: boolean;
  animationsEnabled: boolean;
  spotlightColor: string;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  if (books.length === 0) return null;

  const scrollRail = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight">{title}</h2>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs sm:text-sm font-bold text-slate-700 hover:text-[#1CAB55] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{lang === 'bn' ? 'সব দেখুন' : 'See All'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.14}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        className={`relative rounded-2xl p-4 sm:p-6 border ${accentContainerClass}`}
      >
        <button
          type="button"
          onClick={() => scrollRail(-1)}
          aria-label={`Scroll ${title} left`}
          className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md hover:shadow-lg items-center justify-center text-slate-700 hover:text-slate-900 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div ref={railRef} className="flex gap-4 overflow-x-auto pb-1 snap-x snap-mandatory scroll-smooth">
          {books.map((bk) => {
            const target = bk.courseId
              ? courses.find((course) => course.id === bk.courseId)
              : courses.find((course) => course.category === bk.linkedCategory) || courses[0];
            return (
              <motion.div
                key={bk.id}
                whileHover={animationsEnabled ? { y: -4 } : undefined}
                transition={{ duration: 0.16 }}
                className="w-56 sm:w-64 shrink-0 snap-start"
              >
                <SpotlightSurface
                  spotlightColor={spotlightColor}
                  intensityAlpha={0.22}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="h-full rounded-xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition-all"
                >
                  <article
                    onClick={() => target && onOpenCourse(target)}
                    className="h-full flex flex-col justify-between p-3.5 cursor-pointer group"
                  >
                    <div>
                      <div className="aspect-square bg-[#F4F6F8] rounded-lg overflow-hidden p-3 flex items-center justify-center mb-3">
                        <SafeBookThumb
                          src={resolveCdnImageUrl(bk.img, cdnBaseUrl)}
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
                        className="px-3 py-1.5 rounded-lg bg-[#1CAB55] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>{lang === 'bn' ? 'অর্ডার' : 'Order'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </article>
                </SpotlightSurface>
              </motion.div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollRail(1)}
          aria-label={`Scroll ${title} right`}
          className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-white border border-slate-200 shadow-md hover:shadow-lg items-center justify-center text-slate-700 hover:text-slate-900 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </SpotlightSurface>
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
  spotlightEnabled,
  colorfulBorderEnabled,
  animationsEnabled,
  spotlightColor,
}: {
  course: Course;
  isEnrolled: boolean;
  progressPercent: number;
  cdnBaseUrl?: string;
  lang: AppLanguage;
  onOpenCourse: (course: Course) => void;
  spotlightEnabled: boolean;
  colorfulBorderEnabled: boolean;
  animationsEnabled: boolean;
  spotlightColor: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const title = lang === 'bn' && course.titleBn ? course.titleBn : course.title;
  const thumb = resolveCdnImageUrl(
    course.thumbnailUrl || '/src/assets/images/course_grammar_writing_1795966049746.jpg',
    cdnBaseUrl
  );
  const lessonCount = course.lessonCount || course.syllabusSummary?.length || 0;

  return (
    <motion.div
      whileHover={animationsEnabled ? { y: -4 } : undefined}
      transition={{ duration: 0.16 }}
    >
      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.22}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        className="rounded-2xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition-all"
      >
        <article className="p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-stretch">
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
      </SpotlightSurface>
    </motion.div>
  );
}

export function ProgramLandingViews({
  view,
  courses,
  enrollments,
  settings,
  branchManagers,
  user = null,
  onBack,
  onOpenCourse,
  onNavigateView,
  lang,
}: ProgramLandingProps) {
  const [selectedGrade, setSelectedGrade] = useState('Class 8');
  const [sscCycle, setSscCycle] = useState<'SSC 27' | 'SSC 28' | 'SSC 29'>('SSC 27');
  const [hscCycle, setHscCycle] = useState<'HSC 26' | 'HSC 27' | 'HSC 28'>('HSC 27');
  const [hscGroup, setHscGroup] = useState<'All' | 'Science' | 'Business Studies' | 'Humanities'>('All');
  const [englishMode, setEnglishMode] = useState<'Online' | 'Offline'>('Online');
  const [skillFilter, setSkillFilter] = useState<string>('All');
  const [storeGroupFilter, setStoreGroupFilter] = useState<'All' | StoreBookGroup>('All');
  const [storeHeroIndex, setStoreHeroIndex] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [expandedTestimonialId, setExpandedTestimonialId] = useState<string | null>(null);
  const [meritIdx, setMeritIdx] = useState(0);
  const [testimonialPage, setTestimonialPage] = useState(0);
  const [instructorSearch, setInstructorSearch] = useState('');
  const [instructorSpecialty, setInstructorSpecialty] = useState('All');
  const [activeStoryModal, setActiveStoryModal] = useState<{
    name: string;
    role: string;
    quote: string;
    img: string;
  } | null>(null);

  // Join as Teacher state
  const [teacherForm, setTeacherForm] = useState({
    displayName: '',
    email: '',
    password: '',
    phone: '',
    branchId: '',
    qualification: '',
    experience: '',
    portfolioUrl: '',
    bio: '',
  });
  const [teacherBusy, setTeacherBusy] = useState(false);
  const [teacherError, setTeacherError] = useState('');
  const [teacherResult, setTeacherResult] = useState<{ message: string; email: string } | null>(null);

  // Affiliate Registration state
  const [affForm, setAffForm] = useState({
    displayName: '',
    email: '',
    password: '',
    phone: '',
    payoutMethod: 'bKash',
    payoutAccount: '',
    preferredCode: '',
    portfolioUrl: '',
    bio: '',
  });
  const [affBusy, setAffBusy] = useState(false);
  const [affError, setAffError] = useState('');
  const [affResult, setAffResult] = useState<{
    message: string;
    referralCode?: string;
    email: string;
  } | null>(null);

  const mentorRailRef = useRef<HTMLDivElement | null>(null);
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;

  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(settings.themeColors || {}),
  };
  const primaryAccent = normalizeHexColor(theme.primaryAccent, '#1CAB55');
  const spotlightColor = normalizeHexColor(theme.spotlightColor, '#EC4899');
  const spotlightEnabled = theme.spotlightEnabled !== false;
  const colorfulBorderEnabled = theme.colorfulBorderEnabled !== false;
  const animationsEnabled = theme.animationsEnabled !== false;

  const activeBranches = filterActiveStorefrontBranches(
    settings.campuses || SEED_SITE_SETTINGS.campuses!,
    branchManagers
  );
  const enrolledMap = new Map(enrollments.map((e) => [e.courseId, e]));
  const activeTeachers = (settings.teachers || SEED_SITE_SETTINGS.teachers || []).filter((t) => t.active);
  const activeTestimonials = (settings.testimonials || SEED_SITE_SETTINGS.testimonials || []).filter(
    (t) => t.quoteBn || t.quoteEn
  );

  useEffect(() => {
    if (!teacherForm.branchId && activeBranches.length > 0) {
      setTeacherForm((prev) => ({ ...prev, branchId: activeBranches[0].id }));
    }
  }, [activeBranches, teacherForm.branchId]);

  const adminStoreBooks: BookShelfItem[] = courses
    .filter((course) => !course.trashed && course.published && course.category === 'Book Store')
    .map((course) => {
      const meta = parseBookStoreMetadata(course);
      const isPdf = meta.format === 'PDF Guide';
      return {
        id: course.id,
        courseId: course.id,
        group: meta.group,
        formatBn: isPdf ? 'PDF গাইড' : 'প্রিন্টেড বুক',
        formatEn: meta.format,
        titleBn: course.titleBn || course.title,
        titleEn: course.title,
        priceBdt: course.priceBdt,
        priceTextBn: formatLocalizedBdt(course.priceBdt, 'bn'),
        priceTextEn: formatLocalizedBdt(course.priceBdt, 'en'),
        deliveryNoteBn: meta.deliveryNoteBn,
        deliveryNoteEn: meta.deliveryNoteEn,
        img: course.thumbnailUrl || '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
        linkedCategory: 'Book Store',
      };
    });
  const storefrontBooks = adminStoreBooks.length > 0 ? adminStoreBooks : STORE_SHELF_BOOKS;

  const landingNavTabs: Array<{ id: LandingViewId; labelBn: string; labelEn: string }> = [
    { id: 'landing-class', labelBn: 'ক্লাস ৫–১২', labelEn: 'Class 5–12' },
    { id: 'landing-ssc', labelBn: 'এসএসসি (SSC)', labelEn: 'SSC' },
    { id: 'landing-hsc', labelBn: 'এইচএসসি (HSC)', labelEn: 'HSC' },
    { id: 'landing-english', labelBn: 'ইংরেজি', labelEn: 'English' },
    { id: 'landing-skills', labelBn: 'স্কিলস', labelEn: 'Skills' },
    { id: 'landing-free', labelBn: 'ফ্রি কোর্স', labelEn: 'Free' },
    { id: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Store' },
    { id: 'landing-instructors', labelBn: 'মেন্টর প্যানেল', labelEn: 'Instructors' },
    { id: 'landing-join-teacher', labelBn: 'শিক্ষক হিসেবে যোগ দিন', labelEn: 'Join as Teacher' },
    { id: 'landing-affiliate', labelBn: 'অ্যাফিলিয়েট', labelEn: 'Affiliate' },
  ];

  const matchCourses = (predicate: (c: Course) => boolean) => {
    const matched = courses.filter((c) => !c.trashed && c.published && predicate(c));
    return matched.length > 0 ? matched : courses.filter((c) => !c.trashed && c.published).slice(0, 6);
  };

  const hscCourses = courses.filter((course) => {
    if (course.trashed || !course.published) return false;
    if (!['Academic (SSC/HSC)', 'Grammar & Writing', 'Admission'].includes(course.category)) return false;
    if (hscGroup === 'All') return true;
    const searchable = `${course.title} ${course.titleBn || ''} ${course.subtitle} ${course.subtitleBn || ''}`.toLowerCase();
    const groupTerms: Record<Exclude<typeof hscGroup, 'All'>, string[]> = {
      Science: ['science', 'physics', 'chemistry', 'biology', 'বিজ্ঞান', 'পদার্থ', 'রসায়ন', 'রসায়ন', 'জীববিজ্ঞান'],
      'Business Studies': ['business', 'commerce', 'accounting', 'finance', 'ব্যবসায়', 'ব্যবসায়', 'হিসাববিজ্ঞান', 'ফিন্যান্স'],
      Humanities: ['humanities', 'arts', 'history', 'civics', 'মানবিক', 'ইতিহাস', 'পৌরনীতি', 'সমাজবিজ্ঞান'],
    };
    return groupTerms[hscGroup].some((term) => searchable.includes(term));
  });

  const activePromoSlides = (settings.heroSliders || [])
    .filter((slide) => slide.active)
    .sort((a, b) => a.order - b.order);

  const storeCmsSlides = (settings.storePromoSlides || []).filter((s) => s.active);
  const storeHeroSlides = [
    ...(storeCmsSlides.length > 0
      ? storeCmsSlides.map((s, idx) => ({
          id: s.id,
          badgeBn: s.badgeBn,
          badgeEn: s.badgeEn,
          titleBn: s.titleBn,
          titleEn: s.titleEn,
          subtitleBn: s.subtitleBn,
          subtitleEn: s.subtitleEn,
          books:
            idx % 2 === 1 && storefrontBooks.slice(2, 7).length >= 3
              ? storefrontBooks.slice(2, 7)
              : storefrontBooks.slice(0, 5),
        }))
      : [
          {
            id: 'store-slide-1',
            badgeBn: `${settings.brandName || "আলম'স"} স্টোর`,
            badgeEn: `${settings.brandName || "Alom's"} Store`,
            titleBn: 'সেরা শিক্ষার্থীদের প্রয়োজনীয় উপকরণ',
            titleEn: 'Essential Masterbooks & Study Guides',
            subtitleBn: 'HSC, SSC, Class 6–8 ও IELTS-এর বোর্ড স্ট্যান্ডার্ড প্রিন্টেড মাস্টারবুক এবং প্রশ্নব্যাংক',
            subtitleEn: 'Board-standard printed masterbooks, grammar compendiums, and practice test packs',
            books: storefrontBooks.slice(0, 5),
          },
        ]),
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
            books:
              storefrontBooks.slice(2, 7).length >= 3
                ? storefrontBooks.slice(2, 7)
                : storefrontBooks.slice(0, 5),
          },
        ]
      : []),
  ];

  const currentStoreSlide = storeHeroSlides[storeHeroIndex % storeHeroSlides.length];

  const carouselAutoplay = settings.carouselSettings?.autoplay !== false;
  const carouselInterval = Math.max(2500, Number(settings.carouselSettings?.intervalMs || 4800));

  useEffect(() => {
    if (!carouselAutoplay || !animationsEnabled) return;
    const timer = window.setInterval(() => {
      if (view === 'landing-store' && storeHeroSlides.length > 1) {
        setStoreHeroIndex((prev) => (prev + 1) % storeHeroSlides.length);
      }
      if (activeTestimonials.length > 3) {
        setTestimonialPage((prev) => (prev + 1) % activeTestimonials.length);
      }
    }, carouselInterval);
    return () => window.clearInterval(timer);
  }, [
    carouselAutoplay,
    animationsEnabled,
    carouselInterval,
    view,
    storeHeroSlides.length,
    activeTestimonials.length,
  ]);

  const cmsFaqs = (settings.faqItems || [])
    .filter((f) => f.active)
    .sort((a, b) => a.order - b.order);

  const fallbackAcademicFaqs = [
    {
      id: 'faq-fallback-1',
      questionBn: 'কোর্সটিতে অনলাইনে লাইভ ক্লাস ও রেকর্ডেড ক্লাস কীভাবে চলবে?',
      questionEn: 'How do live interactive classes and recorded backups work?',
      answerBn: 'রুটিন অনুযায়ী প্রতিদিন লাইভ ক্লাস হয় এবং প্রতিটি ক্লাসের রেকর্ড ও PDF লেকচার শিট আজীবনের জন্য আপনার ড্যাশবোর্ডে সংরক্ষিত থাকে।',
      answerEn: 'Live sessions run on schedule, and full recordings plus PDF lecture sheets remain accessible in your Student Workspace.',
    },
    {
      id: 'faq-fallback-2',
      questionBn: 'সাপ্তাহিক পরীক্ষা ও মডেল টেস্টের ফলাফল অভিভাবক কি দেখতে পারবেন?',
      questionEn: 'Can parents track attendance and weekly exam results?',
      answerBn: 'হ্যাঁ, আমাদের ডেডিকেটেড Guardian Panel থেকে অভিভাবক শিক্ষার্থীর উপস্থিতি ও পরীক্ষার নম্বর সরাসরি দেখতে পারবেন।',
      answerEn: 'Yes, parents can sign in to the Guardian Portal to check attendance rates, exam scores, and counselor remarks.',
    },
    {
      id: 'faq-fallback-3',
      questionBn: 'অফলাইন ব্রাঞ্চে ভর্তি হলে কি অনলাইন ড্যাশবোর্ডও পাওয়া যাবে?',
      questionEn: 'Do offline campus students receive LMS dashboard access?',
      answerBn: 'অবশ্যই। আমাদের Uttara, Dhanmondi, Mirpur ও Motijheel শাখার সকল অফলাইন শিক্ষার্থী অনলাইন প্র্যাকটিস ও রেকর্ডেড আর্কাইভ ফ্রি পান।',
      answerEn: 'Yes, every campus student automatically unlocks online recorded archives, quizzes, and attendance tracking.',
    },
    {
      id: 'faq-fallback-4',
      questionBn: 'কোর্স শেষে ভেরিফায়েড সার্টিফিকেট কীভাবে পাওয়া যাবে?',
      questionEn: 'How is the course completion certificate verified?',
      answerBn: 'সব লেসন ও নির্ধারিত পরীক্ষা সম্পন্ন করলে অটোমেটিক ইউনিক Certificate ID তৈরি হয় যা ওয়েবসাইটের Verify Certificate পেজে যাচাইযোগ্য।',
      answerEn: 'Once lessons and assessments reach 100%, a unique Certificate ID is issued and publicly verifiable on the Verify page.',
    },
  ];
  const resolvedFaqs = cmsFaqs.length > 0 ? cmsFaqs : fallbackAcademicFaqs;

  const resolveTimelineSteps = (program: 'hsc' | 'ssc', cycle: string) => {
    const cmsList = program === 'hsc' ? settings.academicTimelines?.hsc : settings.academicTimelines?.ssc;
    if (cmsList && cmsList.length > 0) {
      return cmsList.map((s) => ({
        monthLabel: lang === 'bn' ? s.monthLabelBn : s.monthLabelEn,
        title: lang === 'bn' ? s.titleBn : s.titleEn,
        subtitle: lang === 'bn' ? s.subtitleBn : s.subtitleEn,
      }));
    }
    return getAcademicTimelineSteps(program, cycle, lang);
  };

  const handleTeacherApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherError('');
    setTeacherBusy(true);
    try {
      const res = await apiClient.registerTeacherApplication({
        displayName: teacherForm.displayName.trim(),
        email: teacherForm.email.trim(),
        password: teacherForm.password,
        phone: teacherForm.phone.trim(),
        branchId: teacherForm.branchId || undefined,
        qualification: teacherForm.qualification.trim(),
        experience: teacherForm.experience.trim(),
        portfolioUrl: teacherForm.portfolioUrl.trim(),
        bio: teacherForm.bio.trim(),
      });
      setTeacherResult({
        message: res.message,
        email: teacherForm.email.trim(),
      });
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'Unable to submit application');
    } finally {
      setTeacherBusy(false);
    }
  };

  const handleAffiliateApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setAffError('');
    setAffBusy(true);
    try {
      const res = await apiClient.registerAffiliateAccount({
        displayName: affForm.displayName.trim(),
        email: affForm.email.trim(),
        password: affForm.password,
        phone: affForm.phone.trim(),
        payoutMethod: affForm.payoutMethod,
        payoutAccount: affForm.payoutAccount.trim(),
        preferredCode: affForm.preferredCode.trim(),
        portfolioUrl: affForm.portfolioUrl.trim(),
        bio: affForm.bio.trim(),
      });
      setAffResult({
        message: res.message,
        referralCode: res.referralCode,
        email: affForm.email.trim(),
      });
    } catch (err) {
      setAffError(err instanceof Error ? err.message : 'Unable to register affiliate account');
    } finally {
      setAffBusy(false);
    }
  };

  const renderCombinedAcademicContainer = ({
    heading,
    communityLabel,
    containerTintClass,
    timelineTestId,
    steps,
    courseList,
    emptyTestId,
    emptyText,
  }: {
    heading: string;
    communityLabel: string;
    containerTintClass: string;
    timelineTestId?: string;
    steps?: Array<{ monthLabel: string; title: string; subtitle: string }>;
    courseList: Course[];
    emptyTestId?: string;
    emptyText?: string;
  }) => (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{heading}</h2>
        <button
          type="button"
          onClick={() => onNavigateView('live-classes')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
        >
          <Facebook className="w-3.5 h-3.5" />
          <span>{communityLabel}</span>
        </button>
      </div>

      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.14}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        className={`rounded-3xl border p-4 sm:p-7 space-y-6 ${containerTintClass}`}
      >
        {steps && steps.length > 0 && (
          <div className="space-y-3" data-testid={timelineTestId}>
            <div className="hidden md:grid grid-cols-4 gap-3 relative px-4">
              <div className="absolute left-8 right-8 top-3 h-0.5 bg-indigo-200" aria-hidden="true" />
              {steps.map((step) => (
                <div key={step.monthLabel} className="relative z-10 flex flex-col items-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-200 text-[11px] font-bold text-slate-700 shadow-xs">
                    {step.monthLabel}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {steps.map((step, idx) => (
                <motion.div
                  key={step.title}
                  initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                  whileHover={animationsEnabled ? { y: -3 } : undefined}
                >
                  <SpotlightSurface
                    spotlightColor="#6366F1"
                    intensityAlpha={0.2}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="h-full rounded-xl bg-white border border-indigo-100 shadow-xs overflow-hidden flex flex-col"
                  >
                    <div className="bg-[#5664D2] text-white px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold truncate">{step.title}</span>
                      <span className="text-[10px] font-mono opacity-80 shrink-0">0{idx + 1}</span>
                    </div>
                    <div className="p-3 text-xs text-slate-600 leading-relaxed flex-1">
                      <span className="md:hidden inline-block text-[10px] font-bold text-indigo-600 mb-1">
                        {step.monthLabel} ·{' '}
                      </span>
                      {step.subtitle}
                    </div>
                  </SpotlightSurface>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {courseList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courseList.map((course) => {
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
                  spotlightEnabled={spotlightEnabled}
                  colorfulBorderEnabled={colorfulBorderEnabled}
                  animationsEnabled={animationsEnabled}
                  spotlightColor={spotlightColor}
                />
              );
            })}
          </div>
        ) : (
          <div
            className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
            data-testid={emptyTestId}
          >
            {emptyText}
          </div>
        )}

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
                  onClick={() => mentorRailRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll mentors right"
                  onClick={() => mentorRailRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div ref={mentorRailRef} className="flex gap-3 overflow-x-auto pb-1 scroll-smooth">
              {activeTeachers.map((teacher) => (
                <SpotlightSurface
                  key={teacher.id}
                  spotlightColor={primaryAccent}
                  intensityAlpha={0.2}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="min-w-[225px] sm:min-w-[245px] shrink-0 rounded-xl bg-white border border-slate-200/80 p-3 flex items-center gap-3 shadow-xs"
                >
                  {(() => {
                    const avatarSrc = resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl);
                    return avatarSrc && isSafeImageSrc(avatarSrc) ? (
                      <img
                        src={avatarSrc}
                        alt={teacher.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover shrink-0 border border-emerald-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0 border border-emerald-200">
                        {(teacher.name || 'M').trim().slice(0, 2).toUpperCase()}
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{teacher.name}</p>
                    <p className="text-[11px] font-semibold text-[#1CAB55] truncate">{teacher.specialty}</p>
                    <p className="text-[10px] text-slate-500 truncate">{teacher.title}</p>
                  </div>
                </SpotlightSurface>
              ))}
            </div>
          </div>
        )}
      </SpotlightSurface>
    </section>
  );

  const renderAcademicExtendedSections = (cycleTitle: string) => {
    const cmsFeatures = (settings.landingFeatureCards || []).filter((f) => f.active);
    const featureItems =
      cmsFeatures.length > 0
        ? cmsFeatures.map((f) => {
            const themePair = getFeatureColorThemeClasses(f.colorTheme);
            return {
              id: f.id,
              icon: renderFeatureIcon(f.iconKey),
              iconBg: themePair.iconBg,
              spot: themePair.spot,
              titleBn: f.titleBn,
              titleEn: f.titleEn,
              descBn: f.descBn,
              descEn: f.descEn,
            };
          })
        : [
            {
              id: 'f1',
              icon: Radio,
              iconBg: 'bg-rose-50 text-rose-600',
              spot: '#F43F5E',
              titleBn: 'লাইভ ইন্টারঅ্যাক্টিভ ক্লাস',
              titleEn: 'Live Interactive Classes',
              descBn: 'রুটিন অনুযায়ী অভিজ্ঞ মেন্টরদের সরাসরি ক্লাস ও তাৎক্ষণিক প্রশ্নোত্তর।',
              descEn: 'Scheduled live lessons with direct mentor Q&A.',
            },
            {
              id: 'f2',
              icon: Video,
              iconBg: 'bg-blue-50 text-blue-600',
              spot: '#3B82F6',
              titleBn: 'রেকর্ডেড ও আর্কাইভ ক্লাস',
              titleEn: 'Recorded & Archive Classes',
              descBn: 'যেকোনো সময় রিভিশনের জন্য হাই-ডেফিনিশন রেকর্ডেড লাইব্রেরি।',
              descEn: 'Full HD recorded playback available 24/7.',
            },
            {
              id: 'f3',
              icon: Sparkles,
              iconBg: 'bg-purple-50 text-purple-600',
              spot: '#8B5CF6',
              titleBn: 'স্টাডি কোচ ও ডাউট সলভ',
              titleEn: '24/7 Study Coach & Doubt Solve',
              descBn: 'গ্রামার, প্যাসেজ বা IELTS ডাউট মুহূর্তেই সমাধানের গাইড।',
              descEn: 'Instant explanation engine for English doubts.',
            },
            {
              id: 'f4',
              icon: BookOpen,
              iconBg: 'bg-amber-50 text-amber-600',
              spot: '#F59E0B',
              titleBn: 'সাবজেক্টভিত্তিক মাস্টারবুক',
              titleEn: 'Subject-wise Masterbook',
              descBn: 'বোর্ড প্রশ্ন বিশ্লেষণ ও পূর্ণাঙ্গ ফ্রি হ্যান্ডরাইটিং শিট।',
              descEn: 'Comprehensive lecture sheets & board Q-banks.',
            },
            {
              id: 'f5',
              icon: FileText,
              iconBg: 'bg-indigo-50 text-indigo-600',
              spot: '#6366F1',
              titleBn: 'কমপ্লিট এক্সাম সিস্টেম',
              titleEn: 'Complete Exam System',
              descBn: 'CQ, MCQ ও টাইমারযুক্ত অনলাইন মডেল টেস্ট ও অটো রেজাল্ট।',
              descEn: 'Timed exams with automated scoring and breakdown.',
            },
            {
              id: 'f6',
              icon: MessageCircle,
              iconBg: 'bg-teal-50 text-teal-600',
              spot: '#14B8A6',
              titleBn: 'নিয়মিত Q&A সেশন',
              titleEn: 'Regular Q&A Session',
              descBn: 'অধ্যায়ভিত্তিক সলভ ক্লাসে দুর্বলতা দূর করার নিশ্চয়তা।',
              descEn: 'Dedicated review workshops per chapter.',
            },
            {
              id: 'f7',
              icon: Trophy,
              iconBg: 'bg-orange-50 text-orange-600',
              spot: '#F97316',
              titleBn: 'পারফরম্যান্স ট্র্যাকিং ও পুরস্কার',
              titleEn: 'Performance Tracking & Rewards',
              descBn: 'উপস্থিতি, অ্যাসাইনমেন্ট ও মেধাতালিকা রিয়েল-টাইম মনিটরিং।',
              descEn: 'Track completion milestones and progress badges.',
            },
            {
              id: 'f8',
              icon: Users,
              iconBg: 'bg-sky-50 text-sky-600',
              spot: '#0EA5E9',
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

    const cmsMerits = (settings.landingMeritGallery || []).filter((m) => m.active);
    const meritPhotos =
      cmsMerits.length > 0
        ? cmsMerits.map((m) => ({
            url: m.url,
            caption: lang === 'bn' ? m.captionBn : m.captionEn,
          }))
        : (settings.mediaLibrary || []).filter((asset) => /achievement|merit|success/i.test(asset.folder))
            .length > 0
          ? (settings.mediaLibrary || [])
              .filter((asset) => /achievement|merit|success/i.test(asset.folder))
              .slice(0, 8)
              .map((asset) => ({ url: asset.url, caption: asset.name }))
          : [
              {
                url: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
                caption:
                  lang === 'bn'
                    ? 'GPA-5 কৃতি সংবর্ধনা — ঢাকা ক্যাম্পাস'
                    : 'GPA-5 Merit Award Ceremony — Dhaka',
              },
              {
                url: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
                caption:
                  lang === 'bn'
                    ? 'IELTS Band 8.0+ ও বিশ্ববিদ্যালয় র‍্যাংক হোল্ডার'
                    : 'IELTS 8.0+ & University Admission Toppers',
              },
              {
                url: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
                caption:
                  lang === 'bn'
                    ? 'সেরা শিক্ষার্থী বৃত্তি ও সার্টিফিকেট প্রদান'
                    : 'National Scholarship & Certificate Ceremony',
              },
              {
                url: '/src/assets/images/slider_ielts_live_masterclass_1796016673495.jpg',
                caption:
                  lang === 'bn'
                    ? 'লাইভ ব্যাচ অরিয়েন্টেশন ও মেন্টর সেশন'
                    : 'Live Batch Orientation & Mentor Session',
              },
            ];

    const meritHeading = settings.landingMeritHeading;
    const footerCfg = settings.footerConfig || SEED_SITE_SETTINGS.footerConfig!;

    return (
      <>
        {/* 8-Card Bento Features Grid with Luminous Border Light Effect */}
        <section className="py-6 space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {lang === 'bn' ? `${cycleTitle} কোর্সের বিশেষ সুবিধাসমূহ` : 'Course Features'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featureItems.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.id}
                  initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.28, delay: idx * 0.04 }}
                  whileHover={animationsEnabled ? { y: -4 } : undefined}
                >
                  <SpotlightSurface
                    spotlightColor={feat.spot}
                    intensityAlpha={0.22}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="h-full rounded-2xl bg-[#131419] text-white border border-white/10 p-5 space-y-3 shadow-lg"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${feat.iconBg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-extrabold text-white">
                      {lang === 'bn' ? feat.titleBn : feat.titleEn}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {lang === 'bn' ? feat.descBn : feat.descEn}
                    </p>
                  </SpotlightSurface>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Dark High-Contrast Testimonials Band with Luminous Border Effects & Carousel */}
        {activeTestimonials.length > 0 && (
          <SpotlightSurface
            spotlightColor="#F59E0B"
            intensityAlpha={0.18}
            enabled={spotlightEnabled}
            colorfulBorder={colorfulBorderEnabled}
            className="rounded-3xl bg-[#0D0E12] text-white p-6 sm:p-10 space-y-7 shadow-xl border border-white/10"
            data-testid="academic-student-testimonials"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  {lang === 'bn' ? 'অভিভাবক ও শিক্ষার্থীরা যা বলছেন' : 'What Guardians & Students Say'}
                </h2>
              </div>

              {activeTestimonials.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous testimonial carousel"
                    onClick={() =>
                      setTestimonialPage((prev) => (prev - 1 + activeTestimonials.length) % activeTestimonials.length)
                    }
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next testimonial carousel"
                    onClick={() => setTestimonialPage((prev) => (prev + 1) % activeTestimonials.length)}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {activeTestimonials.slice(0, 4).map((item, idx) => {
                const name = lang === 'bn' ? item.nameBn : item.nameEn;
                const role = lang === 'bn' ? item.roleBn : item.roleEn;
                const quote = lang === 'bn' ? item.quoteBn : item.quoteEn;
                const img = resolveCdnImageUrl(storyThumbnails[idx % storyThumbnails.length], cdnBaseUrl);
                return (
                  <SpotlightSurface
                    key={`${item.id}-video`}
                    spotlightColor={idx % 2 === 0 ? '#EC4899' : '#38BDF8'}
                    intensityAlpha={0.24}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="rounded-2xl bg-slate-900 border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveStoryModal({ name, role, quote, img })}
                      className="w-full group relative aspect-[3/4] rounded-2xl overflow-hidden text-left cursor-pointer"
                    >
                      {img && isSafeImageSrc(img) ? (
                        <img
                          src={img}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-800 to-emerald-950" />
                      )}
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
                  </SpotlightSurface>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Array.from({ length: Math.min(3, activeTestimonials.length) }, (_, offset) => {
                const item = activeTestimonials[(testimonialPage + offset) % activeTestimonials.length];
                const isExpanded = expandedTestimonialId === item.id;
                const quote = lang === 'bn' ? item.quoteBn : item.quoteEn;
                return (
                  <motion.div
                    key={`${item.id}-${testimonialPage}`}
                    initial={animationsEnabled ? { opacity: 0, x: 14 } : false}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: offset * 0.04 }}
                  >
                    <SpotlightSurface
                      spotlightColor={offset % 2 === 0 ? '#10B981' : '#EC4899'}
                      intensityAlpha={0.24}
                      enabled={spotlightEnabled}
                      colorfulBorder={colorfulBorderEnabled}
                      className="h-full rounded-2xl bg-[#16171C] border border-white/10 p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <p
                          className={`text-xs sm:text-sm text-slate-200 leading-relaxed ${
                            isExpanded ? '' : 'line-clamp-4'
                          }`}
                        >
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
                    </SpotlightSurface>
                  </motion.div>
                );
              })}
            </div>
          </SpotlightSurface>
        )}

        {/* Merit Reception & Achievement Showcase Carousel */}
        <section className="py-6 space-y-6" data-testid="academic-achievement-gallery">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-amber-600 text-xs font-bold">
                <Award className="w-5 h-5" />
                <span>
                  {meritHeading
                    ? lang === 'bn'
                      ? meritHeading.eyebrowBn
                      : meritHeading.eyebrowEn
                    : lang === 'bn'
                      ? 'কৃতি শিক্ষার্থী সংবর্ধনা ২০২৫–২৬'
                      : 'Merit Reception 2025–26'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
                {meritHeading
                  ? lang === 'bn'
                    ? meritHeading.titleBn
                    : meritHeading.titleEn
                  : lang === 'bn'
                    ? 'সারাদেশ থেকে আমাদের ৯৫০+ শিক্ষার্থী বোর্ড ও এডমিশন পরীক্ষায় শীর্ষ স্থান অর্জন করেছে'
                    : 'Over 950+ Students Achieved GPA-5 & Top University Ranks Nationwide'}
              </h2>
            </div>

            {meritPhotos.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous merit photo"
                  onClick={() => setMeritIdx((prev) => (prev - 1 + meritPhotos.length) % meritPhotos.length)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 inline-flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next merit photo"
                  onClick={() => setMeritIdx((prev) => (prev + 1) % meritPhotos.length)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 inline-flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {(meritPhotos.length > 4
              ? [0, 1, 2, 3].map((offset) => meritPhotos[(meritIdx + offset) % meritPhotos.length])
              : meritPhotos
            ).map((item, idx) => (
              <motion.div
                key={`${item.url}-${idx}-${meritIdx}`}
                whileHover={animationsEnabled ? { y: -4 } : undefined}
              >
                <SpotlightSurface
                  spotlightColor="#F59E0B"
                  intensityAlpha={0.22}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="h-full rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs group"
                >
                  <figure className="h-full flex flex-col">
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      {(() => {
                        const gallerySrc = resolveCdnImageUrl(item.url, cdnBaseUrl);
                        return gallerySrc && isSafeImageSrc(gallerySrc) ? (
                          <img
                            src={gallerySrc}
                            alt={item.caption}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-200 flex items-center justify-center text-slate-400 text-[11px] font-semibold">
                            {item.caption}
                          </div>
                        );
                      })()}
                    </div>
                    <figcaption className="px-3 py-2.5 text-xs font-bold text-slate-700 truncate">
                      {item.caption}
                    </figcaption>
                  </figure>
                </SpotlightSurface>
              </motion.div>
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
            {resolvedFaqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <SpotlightSurface
                  key={faq.id}
                  spotlightColor="#10B981"
                  intensityAlpha={0.16}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="rounded-xl bg-white border border-slate-200 shadow-2xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-5 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span>{lang === 'bn' ? faq.questionBn : faq.questionEn}</span>
                    {isOpen ? (
                      <Minus className="w-4 h-4 shrink-0 text-[#1CAB55]" />
                    ) : (
                      <Plus className="w-4 h-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="px-4 sm:px-5 pb-4 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                      {lang === 'bn' ? faq.answerBn : faq.answerEn}
                    </p>
                  )}
                </SpotlightSurface>
              );
            })}
          </div>

          <SpotlightSurface
            spotlightColor="#0EA5E9"
            intensityAlpha={0.22}
            enabled={spotlightEnabled}
            colorfulBorder={colorfulBorderEnabled}
            className="lg:col-span-4 rounded-2xl bg-[#EEF2F6] border border-slate-200/80 p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-white shadow-xs text-sky-600 flex items-center justify-center">
              <Phone className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900">
                {lang === 'bn'
                  ? footerCfg.advisorTitleBn || 'আর কোনো প্রশ্ন আছে?'
                  : footerCfg.advisorTitleEn || 'Have More Questions?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                {lang === 'bn'
                  ? footerCfg.advisorDescBn ||
                    'সপ্তাহের যেকোনো দিন আমাদের স্টুডেন্ট অ্যাডভাইজারদের সাথে কথা বলে সঠিক ব্যাচ বেছে নিন।'
                  : footerCfg.advisorDescEn ||
                    'Speak with an academic advisor 7 days a week for batch guidance.'}
              </p>
            </div>
            <a
              href={`tel:${(settings.hotline || '16910').replace(/\s+/g, '')}`}
              className="w-full py-2.5 px-5 rounded-xl bg-[#1CAB55] hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? `কল করুন ${settings.hotline || '16910'}`
                  : `Call ${settings.hotline || '16910'}`}
              </span>
            </a>
          </SpotlightSurface>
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

  const hscStreams: Array<{
    id: 'All' | 'Science' | 'Business Studies' | 'Humanities';
    labelBn: string;
    labelEn: string;
  }> = [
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

  const cmsHeroEntry =
    view in (settings.landingHeroConfig || {})
      ? settings.landingHeroConfig?.[view as keyof NonNullable<SiteSettings['landingHeroConfig']>]
      : undefined;

  const teacherSpecialties = ['All', ...Array.from(new Set(activeTeachers.map((t) => t.specialty)))];
  const filteredInstructors = activeTeachers.filter((t) => {
    const matchesSpec = instructorSpecialty === 'All' || t.specialty === instructorSpecialty;
    const q = instructorSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.specialty.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q);
    return matchesSpec && matchesQ;
  });

  const footerCfg = settings.footerConfig || SEED_SITE_SETTINGS.footerConfig!;
  const visiblePortals = getVisiblePortalLinksForUser(user || null);
  const companyLinks = (footerCfg.companyLinks || []).filter((l) => l.active);
  const othersLinks = (footerCfg.othersLinks || []).filter((l) => l.active);

  return (
    <div className="min-h-screen bg-white text-slate-900" data-testid={`landing-page-${view}`}>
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

      {/* STORE HERO CAROUSEL BANNER */}
      {view === 'landing-store' && currentStoreSlide && (
        <section className="bg-[#06080E] text-white border-b border-slate-800" data-testid="landing-promo-banner">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 relative">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {lang === 'bn' ? currentStoreSlide.badgeBn : currentStoreSlide.badgeEn}
              </p>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
                {lang === 'bn' ? currentStoreSlide.titleBn : currentStoreSlide.titleEn}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                {lang === 'bn' ? currentStoreSlide.subtitleBn : currentStoreSlide.subtitleEn}
              </p>
            </div>

            <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4 max-w-5xl mx-auto items-end">
              {currentStoreSlide.books.map((bk, idx) => {
                const target = bk.courseId
                  ? courses.find((c) => c.id === bk.courseId)
                  : courses.find((c) => c.category === bk.linkedCategory) || courses[0];
                const isCenter = idx === 2;
                return (
                  <SpotlightSurface
                    key={bk.id}
                    spotlightColor={isCenter ? '#1CAB55' : '#EC4899'}
                    intensityAlpha={0.26}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className={`rounded-xl bg-[#131419] border border-white/15 transition-all ${
                      isCenter ? 'sm:-translate-y-2 ring-1 ring-emerald-400/40' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => target && onOpenCourse(target)}
                      className="w-full p-2.5 text-left cursor-pointer"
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
                  </SpotlightSurface>
                );
              })}
            </div>

            {storeHeroSlides.length > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label="Previous store slide"
                  onClick={() =>
                    setStoreHeroIndex((prev) => (prev - 1 + storeHeroSlides.length) % storeHeroSlides.length)
                  }
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2">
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
                <button
                  type="button"
                  aria-label="Next store slide"
                  onClick={() => setStoreHeroIndex((prev) => (prev + 1) % storeHeroSlides.length)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* CATEGORY & DEDICATED LANDING TOP DARK HEADER */}
      {view !== 'landing-store' && (
        <section className="bg-gradient-to-b from-[#070B14] to-[#0E1629] text-white py-8 sm:py-11 px-4">
          <div className="max-w-5xl mx-auto text-center space-y-4">
            {activePromoSlides[0] && view === 'landing-hsc' && (
              <SpotlightSurface
                spotlightColor="#EC4899"
                intensityAlpha={0.22}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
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
                {activePromoSlides[0].linkUrl &&
                  /^\/(?!\/)|^https:\/\//i.test(activePromoSlides[0].linkUrl) && (
                    <a
                      href={activePromoSlides[0].linkUrl}
                      className="px-3.5 py-1.5 rounded-lg bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold shrink-0"
                    >
                      {lang === 'bn' ? activePromoSlides[0].ctaBn : activePromoSlides[0].ctaEn}
                    </a>
                  )}
              </SpotlightSurface>
            )}

            {cmsHeroEntry?.badgeEn && (
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
                {lang === 'bn' ? cmsHeroEntry.badgeBn : cmsHeroEntry.badgeEn}
              </span>
            )}

            <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
              {cmsHeroEntry
                ? lang === 'bn'
                  ? cmsHeroEntry.titleBn
                  : cmsHeroEntry.titleEn
                : view === 'landing-instructors'
                  ? lang === 'bn'
                    ? 'অভিজ্ঞ মেন্টর প্যানেল ও ইনস্ট্রাক্টর ডিরেক্টরি'
                    : 'Expert Mentor Panel & Faculty Directory'
                  : view === 'landing-join-teacher'
                    ? lang === 'bn'
                      ? "আলম'স ইংলিশ সেন্টারে শিক্ষক হিসেবে যোগ দিন"
                      : "Teach at Alom's English Center — Join Our Faculty"
                    : view === 'landing-affiliate'
                      ? lang === 'bn'
                        ? 'অ্যাফিলিয়েট পার্টনার প্রোগ্রাম — শেয়ার করুন ও আয় করুন'
                        : 'Affiliate Partner Program — Refer & Earn 15%'
                      : view === 'landing-hsc'
                        ? 'HSC'
                        : view === 'landing-ssc'
                          ? 'SSC'
                          : view === 'landing-class'
                            ? lang === 'bn'
                              ? 'ক্লাস ৫–১২ একাডেমিক প্রোগ্রাম'
                              : 'Class 5–12 Academic Program'
                            : view === 'landing-english'
                              ? lang === 'bn'
                                ? 'ইংরেজি (অনলাইন ও অফলাইন ক্যাম্পাস)'
                                : 'English Center — Online & Offline'
                              : view === 'landing-skills'
                                ? lang === 'bn'
                                  ? 'স্কিলস ও ক্যারিয়ার ডেভেলপমেন্ট'
                                  : 'Skills & Career Readiness'
                                : lang === 'bn'
                                  ? 'ফ্রি কোর্স ও স্টাডি রিসোর্স'
                                  : 'Free Courses & Demo Lessons'}
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
              {cmsHeroEntry
                ? lang === 'bn'
                  ? cmsHeroEntry.subBn
                  : cmsHeroEntry.subEn
                : view === 'landing-instructors'
                  ? lang === 'bn'
                    ? 'IELTS ব্যান্ড ৮.৫+, স্পোকেন ইংলিশ ও ঢাকা বিশ্ববিদ্যালয়ের অভিজ্ঞ মেন্টরদের সাথে পরিচিত হোন।'
                    : 'Meet our IELTS 8.5+ mentors, Spoken English coaches, and Dhaka University academic faculty.'
                  : view === 'landing-join-teacher'
                    ? lang === 'bn'
                      ? 'আপনার পাঠদানের অভিজ্ঞতা দিয়ে হাজারো শিক্ষার্থীকে গড়ে তুলুন। আবেদন করলে এডমিন রিভিউয়ের পর টিচার প্যানেল চালু হবে।'
                      : 'Empower thousands of learners. Submit your teacher application for Admin review to unlock your dedicated Teacher Studio.'
                    : view === 'landing-affiliate'
                      ? lang === 'bn'
                        ? 'আপনার ইউনিক রেফারেল লিংক ও কোড শেয়ার করে প্রতিটি কোর্স ভর্তিতে ১৫% কমিশন পান (শিক্ষার্থী পাবেন ১০% ডিসকাউন্ট)।'
                        : 'Earn 15% commission per verified enrollment while your followers enjoy an instant 10% referral discount.'
                      : view === 'landing-hsc'
                        ? lang === 'bn'
                          ? 'HSC ইংরেজি ও পূর্ণাঙ্গ বোর্ড প্রস্তুতি — সাইন্স, কমার্স ও মানবিক'
                          : 'Complete HSC English & Board Preparation — Science, Business Studies & Humanities'
                        : view === 'landing-ssc'
                          ? lang === 'bn'
                            ? 'SSC বাংলা ও ইংরেজি ভার্সন পূর্ণাঙ্গ লাইভ ব্যাচ ও মডেল টেস্ট'
                            : 'SSC Live Batches, Recorded Revision & Model Tests'
                          : view === 'landing-class'
                            ? lang === 'bn'
                              ? 'প্রতিদিন লাইভ ক্লাস, লেকচার নোট, সাপ্তাহিক পরীক্ষা ও অভিভাবক রিপোর্ট'
                              : 'Daily live classes, practice books, weekly tests, and guardian updates'
                            : view === 'landing-english'
                              ? lang === 'bn'
                                ? 'স্পোকেন ইংলিশ, IELTS Band 8.0, গ্রামার ও কিডস ফনিক্স'
                                : 'Spoken English, IELTS Band 8.0, Academic Grammar & Kids Phonics'
                              : view === 'landing-skills'
                                ? lang === 'bn'
                                  ? 'ক্যারিয়ার, IELTS ও জব প্রিপারেশন স্কিল ব্যাচ'
                                  : 'Career, IELTS, and Job Preparation skill batches'
                                : lang === 'bn'
                                  ? '১০০% ফ্রি ডেমো লেসন, লাইভ সেমিনার ও ডায়াগনস্টিক কুইজ'
                                  : '100% free demo lessons, live seminars, and diagnostic quizzes'}
            </p>

            {/* Centered Switcher Bar inside Dark Banner */}
            {view === 'landing-hsc' && (
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/10 border border-white/15">
                {(['HSC 26', 'HSC 27', 'HSC 28'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setHscCycle(c)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      hscCycle === c
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {view === 'landing-ssc' && (
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/10 border border-white/15">
                {(['SSC 27', 'SSC 28', 'SSC 29'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSscCycle(c)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      sscCycle === c
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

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

            {view === 'landing-instructors' && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateView('landing-join-teacher')}
                  className="px-5 py-2.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'শিক্ষক হিসেবে আবেদন করুন' : 'Join as a Teacher'}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* MAIN CONTENT CONTAINER */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {/* INSTRUCTORS DIRECTORY PAGE */}
        {view === 'landing-instructors' && (
          <section className="space-y-6" data-testid="instructors-directory-section">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {teacherSpecialties.map((spec) => (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => setInstructorSpecialty(spec)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      instructorSpecialty === spec
                        ? 'bg-[#111827] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {spec === 'All' ? (lang === 'bn' ? 'সকল বিভাগ' : 'All Specialties') : spec}
                  </button>
                ))}
              </div>
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={instructorSearch}
                  onChange={(e) => setInstructorSearch(e.target.value)}
                  placeholder={lang === 'bn' ? 'মেন্টরের নাম বা বিষয় খুঁজুন...' : 'Search mentor or subject...'}
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#1CAB55]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredInstructors.map((teacher, idx) => {
                const mentorCourses = courses
                  .filter(
                    (c) =>
                      !c.trashed &&
                      c.published &&
                      c.instructorName.toLowerCase().includes(teacher.name.split(' ')[0].toLowerCase())
                  )
                  .slice(0, 2);

                return (
                  <motion.div
                    key={teacher.id}
                    initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.3, delay: idx * 0.04 }}
                    whileHover={animationsEnabled ? { y: -4 } : undefined}
                  >
                    <SpotlightSurface
                      spotlightColor={idx % 2 === 0 ? '#10B981' : '#EC4899'}
                      intensityAlpha={0.24}
                      enabled={spotlightEnabled}
                      colorfulBorder={colorfulBorderEnabled}
                      className="h-full rounded-2xl bg-[#111319] text-white border border-white/10 p-6 flex flex-col justify-between gap-4 shadow-xl"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center gap-4">
                          {(() => {
                            const avatarSrc = resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl);
                            return avatarSrc && isSafeImageSrc(avatarSrc) ? (
                              <img
                                src={avatarSrc}
                                alt={teacher.name}
                                referrerPolicy="no-referrer"
                                className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-400/50 shadow-md shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white text-lg font-extrabold flex items-center justify-center border-2 border-emerald-400/50 shadow-md shrink-0">
                                {(teacher.name || 'M').trim().slice(0, 2).toUpperCase()}
                              </div>
                            );
                          })()}
                          <div className="min-w-0">
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              {teacher.specialty}
                            </span>
                            <h3 className="mt-1 text-base font-extrabold text-white truncate">{teacher.name}</h3>
                            <p className="text-xs text-slate-400 line-clamp-2">{teacher.title}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs bg-white/[0.04] rounded-xl px-3.5 py-2.5 border border-white/10">
                          <span className="text-amber-300 font-bold flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 fill-amber-300" />
                            {teacher.rating.toFixed(1)}
                          </span>
                          <span className="text-slate-300 font-mono">
                            {toLocalizedDigits(teacher.studentsCount.toLocaleString('en-US'), lang)}+{' '}
                            {lang === 'bn' ? 'শিক্ষার্থী' : 'students'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/10 space-y-2">
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          {lang === 'bn' ? 'মেন্টরের ব্যাচসমূহ' : 'Courses by Mentor'}
                        </p>
                        {mentorCourses.length > 0 ? (
                          <div className="space-y-1.5">
                            {mentorCourses.map((mc) => (
                              <button
                                key={mc.id}
                                type="button"
                                onClick={() => onOpenCourse(mc)}
                                className="w-full px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-emerald-500/20 border border-white/10 text-left text-xs font-semibold text-white flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="truncate">{lang === 'bn' && mc.titleBn ? mc.titleBn : mc.title}</span>
                                <ArrowRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={onBack}
                            className="w-full px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-emerald-500/20 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-between cursor-pointer"
                          >
                            <span>{lang === 'bn' ? 'সকল ব্যাচ দেখুন' : 'Browse All Batches'}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                          </button>
                        )}
                      </div>
                    </SpotlightSurface>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {/* JOIN AS A TEACHER LANDING PAGE */}
        {view === 'landing-join-teacher' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" data-testid="join-teacher-section">
            <div className="lg:col-span-5 space-y-4">
              <SpotlightSurface
                spotlightColor="#10B981"
                intensityAlpha={0.22}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-[#111319] text-white border border-white/10 p-6 space-y-4"
              >
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                  {lang === 'bn' ? 'টিচার ফ্যাকাল্টি প্রোগ্রাম' : 'Faculty Onboarding'}
                </span>
                <h2 className="text-xl font-extrabold">
                  {lang === 'bn'
                    ? 'একজন শিক্ষক প্যানেলে কী কী সুবিধা পাবেন?'
                    : 'What Can Teachers Do Inside Teacher Studio?'}
                </h2>
                <ul className="space-y-3 text-xs text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <BookOpen className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'নিজস্ব কোর্স তৈরি ও প্রকাশ, সিলেবাস আপডেট এবং ইউটিউব আনলিস্টেড ভিডিও লেসন আপলোড'
                        : 'Create & manage courses, syllabus lessons, and Unlisted YouTube video playback'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <FileText className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'কোর্সভিত্তিক মাস্টারবুক ও লেকচার PDF নোট আপলোড ও এডিট'
                        : 'Upload & maintain Course Masterbooks and downloadable PDF lecture sheets'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Radio className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'লাইভ ক্লাস শিডিউল, Go Live স্ট্যাটাস এবং শিক্ষার্থীদের উপস্থিতি (Attendance CSV)'
                        : 'Schedule live sessions, control live status, and record bulk student attendance + CSV export'}
                    </span>
                  </li>
                </ul>
              </SpotlightSurface>
            </div>

            <div className="lg:col-span-7">
              <SpotlightSurface
                spotlightColor="#EC4899"
                intensityAlpha={0.2}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xl"
              >
                {teacherResult ? (
                  <div className="py-8 text-center space-y-4" data-testid="teacher-application-success">
                    <CheckCircle2 className="w-12 h-12 text-[#1CAB55] mx-auto" />
                    <h3 className="text-xl font-extrabold text-slate-900">
                      {lang === 'bn'
                        ? 'শিক্ষক হিসেবে আবেদন গৃহীত হয়েছে!'
                        : 'Teacher Application Submitted!'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                      {teacherResult.message} ({teacherResult.email})
                    </p>
                    <button
                      type="button"
                      onClick={() => setTeacherResult(null)}
                      className="px-5 py-2.5 rounded-xl bg-[#111827] text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'নতুন আবেদন' : 'Submit Another'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleTeacherApply} className="space-y-4 text-xs">
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {lang === 'bn' ? 'টিচার রেজিস্ট্রেশন ও আবেদন ফর্ম' : 'Teacher Registration & Application'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পূর্ণ নাম *' : 'Full Name *'}
                        </label>
                        <input
                          required
                          value={teacherForm.displayName}
                          onChange={(e) => setTeacherForm({ ...teacherForm, displayName: e.target.value })}
                          placeholder="Mahmudul Hasan"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                        </label>
                        <input
                          required
                          value={teacherForm.phone}
                          onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                          placeholder="017XXXXXXXX"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Email *</label>
                        <input
                          required
                          type="email"
                          value={teacherForm.email}
                          onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                          placeholder="mentor@example.com"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *' : 'Password (min 6 chars) *'}
                        </label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={teacherForm.password}
                          onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পছন্দের সক্রিয় ব্রাঞ্চ' : 'Preferred Active Branch'}
                        </label>
                        <select
                          value={teacherForm.branchId}
                          onChange={(e) => setTeacherForm({ ...teacherForm, branchId: e.target.value })}
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        >
                          {activeBranches.map((br) => (
                            <option key={br.id} value={br.id}>
                              {lang === 'bn' ? br.nameBn : br.nameEn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'শিক্ষাগত যোগ্যতা / বিষয় *' : 'Qualification & Subject *'}
                        </label>
                        <input
                          required
                          value={teacherForm.qualification}
                          onChange={(e) => setTeacherForm({ ...teacherForm, qualification: e.target.value })}
                          placeholder="MA in English (DU), IELTS 8.5"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'অভিজ্ঞতা (বছর)' : 'Teaching Experience'}
                        </label>
                        <input
                          value={teacherForm.experience}
                          onChange={(e) => setTeacherForm({ ...teacherForm, experience: e.target.value })}
                          placeholder="5 years HSC & IELTS"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'ডেমো ক্লাস / পোর্টফোলিও লিংক' : 'Demo Class / CV Link'}
                        </label>
                        <input
                          value={teacherForm.portfolioUrl}
                          onChange={(e) => setTeacherForm({ ...teacherForm, portfolioUrl: e.target.value })}
                          placeholder="https://youtube.com/..."
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {lang === 'bn' ? 'সংক্ষিপ্ত পরিচিতি ও বিশেষ দক্ষতা' : 'Short Bio & Teaching Approach'}
                      </label>
                      <textarea
                        rows={3}
                        value={teacherForm.bio}
                        onChange={(e) => setTeacherForm({ ...teacherForm, bio: e.target.value })}
                        className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                      />
                    </div>
                    {teacherError && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {teacherError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={teacherBusy}
                      className="w-full py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer shadow-md"
                    >
                      {teacherBusy
                        ? lang === 'bn'
                          ? 'আবেদন পাঠানো হচ্ছে...'
                          : 'Submitting Application...'
                        : lang === 'bn'
                          ? 'শিক্ষক আবেদন জমা দিন'
                          : 'Submit Teacher Application'}
                    </button>
                  </form>
                )}
              </SpotlightSurface>
            </div>
          </section>
        )}

        {/* AFFILIATE REGISTRATION LANDING PAGE */}
        {view === 'landing-affiliate' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" data-testid="affiliate-register-section">
            <div className="lg:col-span-5 space-y-4">
              <SpotlightSurface
                spotlightColor="#F59E0B"
                intensityAlpha={0.24}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-[#111319] text-white border border-white/10 p-6 space-y-4"
              >
                <span className="inline-block px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                  {lang === 'bn' ? '১৫% রেফারেল কমিশন' : '15% Partner Commission'}
                </span>
                <h2 className="text-xl font-extrabold">
                  {lang === 'bn' ? 'কেন আমাদের অ্যাফিলিয়েট হবেন?' : 'Why Join Our Affiliate Network?'}
                </h2>
                <div className="space-y-3 text-xs text-slate-300">
                  <div className="flex items-start gap-2.5">
                    <DollarSign className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'প্রতিটি ভেরিফায়েড কোর্স বিক্রিতে ১৫% পর্যন্ত কমিশন (বিকাশ/নগদ/রকেট পে-আউট)'
                        : 'Earn 15% commission on every verified enrollment via bKash, Nagad, Rocket or Bank'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Share2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'আপনার ইউনিক `?ref=` লিংক ও প্রোমো কোড দিলে শিক্ষার্থীও পাবেন ১০% ডিসকাউন্ট'
                        : 'Your unique `?ref=` tracking link & promo code gives students 10% instant discount'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Briefcase className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'bn'
                        ? 'ডেডিকেটেড অ্যাফিলিয়েট পোর্টাল থেকে রিয়েল-টাইম আর্নিং ও রেফারেল ট্র্যাকিং'
                        : 'Track clicks, verified enrollments, and earned commissions inside Affiliate Portal'}
                    </span>
                  </div>
                </div>
              </SpotlightSurface>
            </div>

            <div className="lg:col-span-7">
              <SpotlightSurface
                spotlightColor="#10B981"
                intensityAlpha={0.22}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xl"
              >
                {affResult ? (
                  <div className="py-8 text-center space-y-4" data-testid="affiliate-application-success">
                    <CheckCircle2 className="w-12 h-12 text-[#1CAB55] mx-auto" />
                    <h3 className="text-xl font-extrabold text-slate-900">
                      {lang === 'bn'
                        ? 'অ্যাফিলিয়েট রেজিস্ট্রেশন সম্পন্ন হয়েছে!'
                        : 'Affiliate Application Received!'}
                    </h3>
                    {affResult.referralCode && (
                      <p className="inline-block px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 font-mono text-sm font-extrabold text-emerald-700">
                        Referral Code: {affResult.referralCode}
                      </p>
                    )}
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                      {affResult.message} ({affResult.email})
                    </p>
                    <button
                      type="button"
                      onClick={() => setAffResult(null)}
                      className="px-5 py-2.5 rounded-xl bg-[#111827] text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'আরেকটি আবেদন' : 'Register Another Partner'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleAffiliateApply} className="space-y-4 text-xs">
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {lang === 'bn' ? 'অ্যাফিলিয়েট পার্টনার রেজিস্ট্রেশন' : 'Affiliate Partner Sign Up'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পূর্ণ নাম *' : 'Full Name *'}
                        </label>
                        <input
                          required
                          value={affForm.displayName}
                          onChange={(e) => setAffForm({ ...affForm, displayName: e.target.value })}
                          placeholder="Tariqul Islam"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                        </label>
                        <input
                          required
                          value={affForm.phone}
                          onChange={(e) => setAffForm({ ...affForm, phone: e.target.value })}
                          placeholder="018XXXXXXXX"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Email *</label>
                        <input
                          required
                          type="email"
                          value={affForm.email}
                          onChange={(e) => setAffForm({ ...affForm, email: e.target.value })}
                          placeholder="partner@example.com"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *' : 'Password (min 6 chars) *'}
                        </label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={affForm.password}
                          onChange={(e) => setAffForm({ ...affForm, password: e.target.value })}
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পে-আউট মাধ্যম' : 'Payout Method'}
                        </label>
                        <select
                          value={affForm.payoutMethod}
                          onChange={(e) => setAffForm({ ...affForm, payoutMethod: e.target.value })}
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        >
                          <option value="bKash">bKash</option>
                          <option value="Nagad">Nagad</option>
                          <option value="Rocket">Rocket</option>
                          <option value="Bank">Bank Transfer</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পেমেন্ট নম্বর / একাউন্ট *' : 'Payout Account Number *'}
                        </label>
                        <input
                          required
                          value={affForm.payoutAccount}
                          onChange={(e) => setAffForm({ ...affForm, payoutAccount: e.target.value })}
                          placeholder="017XXXXXXXX"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'পছন্দের রেফারেল কোড (ঐচ্ছিক)' : 'Preferred Referral Code'}
                        </label>
                        <input
                          value={affForm.preferredCode}
                          onChange={(e) => setAffForm({ ...affForm, preferredCode: e.target.value.toUpperCase() })}
                          placeholder="ALOM-PARTNER"
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          {lang === 'bn' ? 'ফেসবুক পেজ / ইউটিউব লিংক' : 'Social / Channel URL'}
                        </label>
                        <input
                          value={affForm.portfolioUrl}
                          onChange={(e) => setAffForm({ ...affForm, portfolioUrl: e.target.value })}
                          placeholder="https://facebook.com/..."
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {lang === 'bn' ? 'প্রচারণার মাধ্যম' : 'How will you promote courses?'}
                      </label>
                      <textarea
                        rows={2}
                        value={affForm.bio}
                        onChange={(e) => setAffForm({ ...affForm, bio: e.target.value })}
                        className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900"
                      />
                    </div>
                    {affError && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {affError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={affBusy}
                      className="w-full py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer shadow-md"
                    >
                      {affBusy
                        ? lang === 'bn'
                          ? 'রেজিস্ট্রেশন হচ্ছে...'
                          : 'Submitting...'
                        : lang === 'bn'
                          ? 'অ্যাফিলিয়েট আবেদন জমা দিন'
                          : 'Register as Affiliate'}
                    </button>
                  </form>
                )}
              </SpotlightSurface>
            </div>
          </section>
        )}

        {/* STORE BOOK SHELVES */}
        {view === 'landing-store' && (
          <>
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
                books={storefrontBooks.filter((b) => b.group === 'HSC')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('HSC')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#3B82F6"
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'SSC') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'এসএসসি’র সকল বই' : 'All SSC Books & Guides'}
                accentContainerClass="bg-[#FDF3F2] border-rose-200/70"
                books={storefrontBooks.filter((b) => b.group === 'SSC')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('SSC')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#F43F5E"
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 8') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'অষ্টম শ্রেণি’র সকল বই' : 'All Class 8 Books'}
                accentContainerClass="bg-[#ECF7ED] border-emerald-200/70"
                books={storefrontBooks.filter((b) => b.group === 'Class 8')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 8')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#10B981"
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 7') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? '৭ম শ্রেণি’র সকল বই' : 'All Class 7 Books'}
                accentContainerClass="bg-[#F5F3FF] border-violet-200/70"
                books={storefrontBooks.filter((b) => b.group === 'Class 7')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 7')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#8B5CF6"
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 6') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? '৬ষ্ঠ শ্রেণি’র সকল বই' : 'All Class 6 Books'}
                accentContainerClass="bg-[#FFFBEB] border-amber-200/70"
                books={storefrontBooks.filter((b) => b.group === 'Class 6')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 6')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#F59E0B"
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'English') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'IELTS ও ইংরেজি স্টাডি বুকস' : 'English & IELTS Study Books'}
                accentContainerClass="bg-[#EEF6F4] border-teal-200/70"
                books={storefrontBooks.filter((b) => b.group === 'English')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('English')}
                spotlightEnabled={spotlightEnabled}
                colorfulBorderEnabled={colorfulBorderEnabled}
                animationsEnabled={animationsEnabled}
                spotlightColor="#14B8A6"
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
              heading: `${hscCycle} (${hscGroup}) — ${lang === 'bn' ? 'চলমান ব্যাচসমূহ' : 'Academic Batches'}`,
              communityLabel: lang === 'bn' ? `${hscCycle} স্টুডেন্ট গ্রুপ` : `${hscCycle} Students Community`,
              containerTintClass: 'bg-[#F2F1FE] border-indigo-200/70',
              timelineTestId: 'hsc-timeline-roadmap',
              steps: resolveTimelineSteps('hsc', hscCycle),
              courseList: hscCourses,
              emptyTestId: 'hsc-empty-filter',
              emptyText:
                lang === 'bn'
                  ? 'এই বিভাগে এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি। Admin Panel থেকে সংশ্লিষ্ট বিষয়ের কোর্স প্রকাশ করুন।'
                  : 'No published courses are currently assigned to this group. Publish a matching subject course from the Admin Panel.',
            })}

            {renderAcademicExtendedSections(hscCycle)}
          </>
        )}

        {/* SSC LANDING PAGE */}
        {view === 'landing-ssc' && (
          <>
            {renderCombinedAcademicContainer({
              heading: `${sscCycle} — ${lang === 'bn' ? 'অনলাইন ও অফলাইন ব্যাচ' : 'SSC Academic Batches'}`,
              communityLabel: lang === 'bn' ? `${sscCycle} স্টুডেন্ট কমিউনিটি` : `${sscCycle} Students Group`,
              containerTintClass: 'bg-[#EFF6FA] border-sky-200/70',
              timelineTestId: 'ssc-timeline-roadmap',
              steps: resolveTimelineSteps('ssc', sscCycle),
              courseList: matchCourses(
                (c) => c.category === 'Academic (SSC/HSC)' || c.category === 'Grammar & Writing'
              ),
            })}

            {renderAcademicExtendedSections(sscCycle)}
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
                  <SpotlightSurface
                    key={br.id}
                    spotlightColor="#1CAB55"
                    intensityAlpha={0.2}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 text-xs space-y-1.5"
                  >
                    <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#1CAB55] shrink-0" />
                      <span>{lang === 'bn' ? br.nameBn : br.nameEn}</span>
                    </p>
                    <p className="text-slate-600 leading-relaxed">
                      {lang === 'bn' ? br.addressBn : br.addressEn}
                    </p>
                    {br.phone && <p className="font-mono text-[11px] text-slate-500">{br.phone}</p>}
                  </SpotlightSurface>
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
              heading: `${
                skillFilter === 'All'
                  ? lang === 'bn'
                    ? 'সকল স্কিলস ও IELTS কোর্স'
                    : 'All Skills & IELTS Batches'
                  : skillFilter
              }`,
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
        <SpotlightSurface
          spotlightColor="#1CAB55"
          intensityAlpha={0.18}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4"
        >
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
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton variant="banner" lang={lang} />
            <button
              type="button"
              onClick={() => onNavigateView('live-classes')}
              className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'লাইভ ক্লাস রুটিন দেখুন →' : 'View Live Schedule →'}
            </button>
          </div>
        </SpotlightSurface>
      </div>

      {/* Footer Synced with Admin CMS & Role-Scoped Portals */}
      <footer className="bg-[#F8FAFC] border-t border-slate-200 text-slate-600 py-12 mt-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={logoUrl && logoUrl.trim() ? logoUrl : '/aec-logo.png'}
                alt={brandName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-white"
              />
              <span className="text-base font-extrabold text-slate-900">{brandName}</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {lang === 'bn' ? copy.footerTaglineBn : copy.footerTaglineEn}
            </p>
            {footerCfg.showAppButtons && (
              <div className="flex flex-wrap gap-2 pt-1">
                {isSafeExternalHttpUrl(footerCfg.playStoreUrl) && (
                  <a
                    href={footerCfg.playStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px]"
                  >
                    Google Play
                  </a>
                )}
                {isSafeExternalHttpUrl(footerCfg.appStoreUrl) && (
                  <a
                    href={footerCfg.appStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px]"
                  >
                    App Store
                  </a>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="text-sm font-extrabold text-slate-900 mb-3">
              {lang === 'bn' ? footerCfg.companyTitleBn : footerCfg.companyTitleEn}
            </p>
            <ul className="space-y-2">
              {companyLinks.map((lnk) => (
                <li key={lnk.id}>
                  {lnk.targetView ? (
                    <button
                      type="button"
                      onClick={() => onNavigateView(lnk.targetView!)}
                      className="hover:text-[#1CAB55] font-medium cursor-pointer text-left"
                    >
                      {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                    </button>
                  ) : (
                    <a
                      href={isSafeExternalHttpUrl(lnk.href) ? lnk.href : '#'}
                      target={isSafeExternalHttpUrl(lnk.href) ? '_blank' : undefined}
                      rel="noopener noreferrer"
                      className="hover:text-[#1CAB55] font-medium"
                    >
                      {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-extrabold text-slate-900 mb-3">
              {lang === 'bn' ? footerCfg.othersTitleBn : footerCfg.othersTitleEn}
            </p>
            <ul className="space-y-2">
              {othersLinks.map((lnk) => (
                <li key={lnk.id}>
                  {lnk.targetView ? (
                    <button
                      type="button"
                      onClick={() => onNavigateView(lnk.targetView!)}
                      className="hover:text-[#1CAB55] font-medium cursor-pointer text-left"
                    >
                      {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                    </button>
                  ) : (
                    <a
                      href={isSafeExternalHttpUrl(lnk.href) ? lnk.href : '#'}
                      target={isSafeExternalHttpUrl(lnk.href) ? '_blank' : undefined}
                      rel="noopener noreferrer"
                      className="hover:text-[#1CAB55] font-medium"
                    >
                      {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                    </a>
                  )}
                </li>
              ))}
              {visiblePortals.map((p) => (
                <li key={p.view}>
                  <button
                    type="button"
                    onClick={() => onNavigateView(p.view)}
                    className="hover:text-[#1CAB55] font-bold text-emerald-700 cursor-pointer text-left"
                  >
                    {lang === 'bn' ? p.labelBn : p.labelEn}
                  </button>
                </li>
              ))}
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
            {footerCfg.outsidePhone && (
              <p className="font-mono text-slate-500">Outside BD: {footerCfg.outsidePhone}</p>
            )}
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
              {activeStoryModal.img && isSafeImageSrc(activeStoryModal.img) ? (
                <img
                  src={activeStoryModal.img}
                  alt={activeStoryModal.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-800 to-emerald-950" />
              )}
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
