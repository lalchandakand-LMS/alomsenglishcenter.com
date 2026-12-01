import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  Radio,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  AppView,
  BranchManagerProfile,
  Course,
  Enrollment,
  SiteSettings,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import {
  filterActiveStorefrontBranches,
  getAcademicTimelineSteps,
  resolveCdnImageUrl,
} from '../utils/lmsLogic';
import { CourseCard } from './CourseCard';
import type { AppLanguage } from '../i18n/translations';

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
  enrollments: Enrollment[];
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  onNavigateView: (view: AppView) => void;
  lang: AppLanguage;
}

interface BookShelfItem {
  id: string;
  group: 'HSC' | 'SSC' | 'Class 8' | 'English';
  format: 'Printed Book' | 'PDF Guide';
  titleBn: string;
  titleEn: string;
  priceBdt: number;
  priceText: string;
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
    format: 'Printed Book',
    titleBn: 'HSC 26 FAM: ইংরেজি ১ম ও ২য় পত্র মাস্টারবুক বান্ডেল',
    titleEn: 'HSC 26 Complete English 1st & 2nd Paper Masterbook Bundle',
    priceBdt: 3780,
    priceText: '৳ 3780',
    deliveryNoteBn: 'ফ্রি হোম ডেলিভারি',
    deliveryNoteEn: 'Free Home Delivery',
    img: '/src/assets/images/course_grammar_writing_1795966049746.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-hsc-bei',
    group: 'HSC',
    format: 'Printed Book',
    titleBn: 'HSC 27 BEI: ইংরেজি গ্রামার ও রাইটিং মাস্টারবুক',
    titleEn: 'HSC 27 English Grammar, Passage & Writing Compendium',
    priceBdt: 2990,
    priceText: '৳ 2990',
    deliveryNoteBn: 'প্রিন্টেড বুক',
    deliveryNoteEn: 'Printed Edition',
    img: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-hsc-admission',
    group: 'HSC',
    format: 'Printed Book',
    titleBn: 'HSC + Varsity A/B/C Unit ইংলিশ মাস্টারবুক ও প্রশ্নব্যাংক',
    titleEn: 'HSC + University Admission English Masterbook & Q-Bank',
    priceBdt: 4270,
    priceText: '৳ 4270',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
    linkedCategory: 'Admission',
  },
  {
    id: 'bk-ssc-eng',
    group: 'SSC',
    format: 'Printed Book',
    titleBn: 'SSC মাস্টারবুক (ইংরেজি ২য় পত্র ও ফ্রি হ্যান্ডরাইটিং)',
    titleEn: 'SSC Masterbook (English Grammar & Freehand Writing)',
    priceBdt: 160,
    priceText: '৳ 160 থেকে শুরু',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Fast Delivery',
    img: '/src/assets/images/course_spoken_english_1795966048554.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-ssc-1st',
    group: 'SSC',
    format: 'Printed Book',
    titleBn: 'SSC মাস্টারবুক (ইংরেজি ১ম পত্র ও সিন-আনসিন)',
    titleEn: 'SSC Masterbook (Seen/Unseen Comprehension & Vocabulary)',
    priceBdt: 280,
    priceText: '৳ 280 থেকে শুরু',
    deliveryNoteBn: 'ফ্রি ডেলিভারি',
    deliveryNoteEn: 'Free Delivery',
    img: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-ssc-pdf',
    group: 'SSC',
    format: 'PDF Guide',
    titleBn: 'SSC বোর্ড প্রশ্ন বিশ্লেষণ ও সাজেশন লেকচার শিট (PDF)',
    titleEn: 'SSC Board Question Analysis & Revision Sheet (PDF)',
    priceBdt: 130,
    priceText: '৳ 130',
    deliveryNoteBn: 'ইনস্ট্যান্ট PDF',
    deliveryNoteEn: 'Instant PDF',
    img: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
    linkedCategory: 'Academic (SSC/HSC)',
  },
  {
    id: 'bk-c8-eng',
    group: 'Class 8',
    format: 'Printed Book',
    titleBn: '৮ম শ্রেণি — ইংরেজি ও স্পোকেন ফাউন্ডেশন মাস্টারবুক',
    titleEn: 'Class 8 — English Grammar & Spoken Foundation Book',
    priceBdt: 350,
    priceText: '৳ 350',
    deliveryNoteBn: 'প্রিন্টেড বুক',
    deliveryNoteEn: 'Printed Book',
    img: '/src/assets/images/course_kids_english_1795966049784.jpg',
    linkedCategory: 'Kids English',
  },
  {
    id: 'bk-ielts-8',
    group: 'English',
    format: 'Printed Book',
    titleBn: 'IELTS Band 8.0 কমপ্লিট স্ট্র্যাটেজি ও মডেল টেস্ট বুক',
    titleEn: 'IELTS Band 8.0 Complete Strategy & Practice Book',
    priceBdt: 490,
    priceText: '৳ 490',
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

function HorizontalBookShelf({
  title,
  accentBg,
  books,
  courses,
  cdnBaseUrl,
  lang,
  onOpenCourse,
  onSeeAll,
}: {
  title: string;
  accentBg: string;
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
    <section className={`rounded-3xl border border-white/10 ${accentBg} p-5 sm:p-7 space-y-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg sm:text-xl font-extrabold text-white">{title}</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollRail(-1)}
            aria-label={`Scroll ${title} left`}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollRail(1)}
            aria-label={`Scroll ${title} right`}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-bold text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer ml-1"
          >
            <span>{lang === 'bn' ? 'সব দেখুন' : 'See All'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
      >
        {books.map((bk) => {
          const target = bk.courseId
            ? courses.find((course) => course.id === bk.courseId)
            : courses.find((course) => course.category === bk.linkedCategory);
          return (
            <article
              key={bk.id}
              className="w-64 sm:w-72 shrink-0 snap-start rounded-2xl bg-[#0B1221]/95 border border-white/10 hover:border-emerald-400/40 overflow-hidden flex flex-col justify-between shadow-lg"
            >
              <div>
                <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
                  <img
                    src={resolveCdnImageUrl(bk.img, cdnBaseUrl)}
                    alt={lang === 'bn' ? bk.titleBn : bk.titleEn}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-1.5">
                  <span className="inline-block px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                    {bk.format}
                  </span>
                  <h3 className="text-sm font-extrabold text-white line-clamp-2 leading-snug">
                    {lang === 'bn' ? bk.titleBn : bk.titleEn}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'bn' ? bk.deliveryNoteBn : bk.deliveryNoteEn}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between">
                <span className="text-base font-extrabold font-mono text-emerald-400">
                  {bk.priceText}
                </span>
                <button
                  type="button"
                  onClick={() => target && onOpenCourse(target)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'অর্ডার করুন' : 'Order'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function ProgramLandingViews({
  view,
  courses,
  enrollments,
  settings,
  branchManagers,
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
  const [storeGroupFilter, setStoreGroupFilter] = useState<'All' | 'HSC' | 'SSC' | 'Class 8' | 'English'>('All');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const activeBranches = filterActiveStorefrontBranches(
    settings.campuses || SEED_SITE_SETTINGS.campuses!,
    branchManagers
  );
  const enrolledMap = new Map(enrollments.map((e) => [e.courseId, e]));
  // Published Book Store courses are the editable catalogue source. The legacy
  // shelf is retained only as a visual fallback until products are added in Admin.
  const adminStoreBooks: BookShelfItem[] = courses
    .filter((course) => !course.trashed && course.published && course.category === 'Book Store')
    .map((course) => {
      const title = `${course.title} ${course.titleBn || ''}`.toLowerCase();
      const group: BookShelfItem['group'] = title.includes('hsc')
        ? 'HSC'
        : title.includes('ssc')
          ? 'SSC'
          : title.includes('class 8') || title.includes('৮ম') || title.includes('অষ্টম')
            ? 'Class 8'
            : 'English';
      return {
        id: course.id,
        courseId: course.id,
        group,
        format: title.includes('pdf') ? 'PDF Guide' : 'Printed Book',
        titleBn: course.titleBn || course.title,
        titleEn: course.title,
        priceBdt: course.priceBdt,
        priceText: `৳ ${course.priceBdt.toLocaleString('en-BD')}`,
        deliveryNoteBn: title.includes('pdf') ? 'ইনস্ট্যান্ট PDF' : 'প্রিন্টেড বুক',
        deliveryNoteEn: title.includes('pdf') ? 'Instant PDF' : 'Printed Book',
        img: course.thumbnailUrl || '/src/assets/images/hero_aloms_english_1795966049002.jpg',
        linkedCategory: 'Book Store',
      };
    });
  const storefrontBooks = adminStoreBooks.length > 0 ? adminStoreBooks : STORE_SHELF_BOOKS;

  const landingNavTabs: Array<{ id: ProgramLandingProps['view']; labelBn: string; labelEn: string }> = [
    { id: 'landing-class', labelBn: 'ক্লাস ৫–১২', labelEn: 'Class 5–12' },
    { id: 'landing-ssc', labelBn: 'এসএসসি (SSC)', labelEn: 'SSC' },
    { id: 'landing-hsc', labelBn: 'এইচএসসি (HSC)', labelEn: 'HSC' },
    { id: 'landing-english', labelBn: 'ইংরেজি (অনলাইন/অফলাইন)', labelEn: 'English' },
    { id: 'landing-skills', labelBn: 'স্কিলস ও ক্যারিয়ার', labelEn: 'Skills' },
    { id: 'landing-free', labelBn: 'ফ্রি কোর্স', labelEn: 'Free' },
    { id: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Book Store' },
  ];

  const matchCourses = (predicate: (c: Course) => boolean) => {
    const matched = courses.filter((c) => !c.trashed && c.published && predicate(c));
    return matched.length > 0 ? matched : courses.filter((c) => !c.trashed && c.published).slice(0, 6);
  };

  // HSC group tabs must filter the actual course catalogue, not just change the heading.
  // Course records currently have no dedicated academic-group field, so use explicit
  // subject keywords and never silently show unrelated courses for a selected group.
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

  const renderCourseGrid = (list: Course[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {list.map((course) => {
        const enr = enrolledMap.get(course.id);
        return (
          <CourseCard
            key={course.id}
            course={course}
            isEnrolled={Boolean(enr)}
            progressPercent={enr?.progressPercent || 0}
            onOpenCourse={onOpenCourse}
            lang={lang}
            cdnBaseUrl={cdnBaseUrl}
          />
        );
      })}
    </div>
  );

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

  const renderAcademicExtendedSections = (cycleTitle: string) => (
    <>
      {/* 8-Card Course Features Grid matching Category Reference Screenshot */}
      <section className="rounded-3xl bg-[#0A1020] border border-white/10 p-6 sm:p-10 space-y-6">
        <h2 className="text-2xl font-extrabold text-center text-white">
          {lang === 'bn' ? `${cycleTitle} কোর্সের বিশেষ সুবিধাসমূহ` : `${cycleTitle} Course Features`}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {[
            { titleBn: 'লাইভ ইন্টারঅ্যাক্টিভ ক্লাস', titleEn: 'Live Interactive Classes', descBn: 'রুটিন অনুযায়ী অভিজ্ঞ মেন্টরদের সরাসরি ক্লাস ও তাৎক্ষণিক প্রশ্নোত্তর।', descEn: 'Scheduled live lessons with direct mentor Q&A.' },
            { titleBn: 'রেকর্ডেড ও আর্কাইভ ক্লাস', titleEn: 'Recorded Archive Classes', descBn: 'যেকোনো সময় রিভিশনের জন্য হাই-ডেফিনিশন রেকর্ডেড লাইব্রেরি।', descEn: 'Full HD recorded playback available 24/7.' },
            { titleBn: 'স্টাডি কোচ ও ডাউট সলভ', titleEn: '24/7 Study Coach & Doubt Solve', descBn: 'গ্রামার, প্যাসেজ বা IELTS ডাউট মুহূর্তেই সমাধানের গাইড।', descEn: 'Instant explanation engine for English doubts.' },
            { titleBn: 'সাবজেক্টভিত্তিক মাস্টারবুক', titleEn: 'Subject-wise Masterbook', descBn: 'বোর্ড প্রশ্ন বিশ্লেষণ ও পূর্ণাঙ্গ ফ্রি হ্যান্ডরাইটিং শিট।', descEn: 'Comprehensive lecture sheets & board Q-banks.' },
            { titleBn: 'কমপ্লিট এক্সাম সিস্টেম', titleEn: 'Complete Timed Exam System', descBn: 'CQ, MCQ ও টাইমারযুক্ত অনলাইন মডেল টেস্ট ও অটো রেজাল্ট।', descEn: 'Timed exams with automated scoring and breakdown.' },
            { titleBn: 'নিয়মিত Q&A সেশন', titleEn: 'Regular Q&A Problem Solving', descBn: 'অধ্যায়ভিত্তিক সলভ ক্লাসে দুর্বলতা দূর করার নিশ্চয়তা।', descEn: 'Dedicated review workshops per chapter.' },
            { titleBn: 'পারফরম্যান্স ট্র্যাকিং', titleEn: 'Performance Tracking & Rewards', descBn: 'উপস্থিতি, অ্যাসাইনমেন্ট ও মেধাতালিকা রিয়েল-টাইম মনিটরিং।', descEn: 'Track completion milestones and progress badges.' },
            { titleBn: 'অভিভাবক ও ব্রাঞ্চ রিপোর্ট', titleEn: 'Guardian & Campus Sync', descBn: 'সাপ্তাহিক রিপোর্ট ও অফলাইন ক্যাম্পাস পরীক্ষার সমন্বয়।', descEn: 'Integrated guardian updates across online and campus.' },
          ].map((feat) => (
            <div key={feat.titleEn} className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <p className="font-bold text-white">{lang === 'bn' ? feat.titleBn : feat.titleEn}</p>
              <p className="text-slate-400 leading-relaxed">{lang === 'bn' ? feat.descBn : feat.descEn}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Merit Reception Achievement Strip */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0F241A] via-[#0B1221] to-[#24160A] border border-amber-400/20 p-6 sm:p-10 text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold">
          <Trophy className="w-4 h-4" />
          <span>{lang === 'bn' ? 'কৃতি শিক্ষার্থী সংবর্ধনা ২০২৫–২৬' : 'Merit Reception & Board Toppers'}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
          {lang === 'bn'
            ? 'সারাদেশ থেকে আমাদের ৯৫০+ শিক্ষার্থী বোর্ড ও এডমিশন পরীক্ষায় শীর্ষ স্থান অর্জন করেছে'
            : 'Over 950+ Students Achieved GPA-5 & Top University Ranks Nationwide'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-black/40">
            <img src={resolveCdnImageUrl('/src/assets/images/smart_english_classroom_1795970288741.jpg', cdnBaseUrl)} alt="Merit Reception" className="w-full h-36 object-cover" />
            <p className="p-3 text-xs font-bold text-emerald-300">
              {lang === 'bn' ? 'GPA-5 কৃতি সংবর্ধনা — ঢাকা ক্যাম্পাস' : 'GPA-5 Merit Award Ceremony — Dhaka'}
            </p>
          </div>
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-black/40">
            <img src={resolveCdnImageUrl('/src/assets/images/teacher_mentor_studio_1795970287988.jpg', cdnBaseUrl)} alt="Board Toppers" className="w-full h-36 object-cover" />
            <p className="p-3 text-xs font-bold text-amber-300">
              {lang === 'bn' ? 'IELTS Band 8.0+ ও বিশ্ববিদ্যালয় র‍্যাংক হোল্ডার' : 'IELTS 8.0+ & University Admission Toppers'}
            </p>
          </div>
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-black/40">
            <img src={resolveCdnImageUrl('/src/assets/images/hero_aloms_english_1795966049002.jpg', cdnBaseUrl)} alt="Scholarship Gala" className="w-full h-36 object-cover" />
            <p className="p-3 text-xs font-bold text-sky-300">
              {lang === 'bn' ? 'সেরা শিক্ষার্থী বৃত্তি ও সার্টিফিকেট প্রদান' : 'National Scholarship & Certificate Ceremony'}
            </p>
          </div>
        </div>
      </section>

      {/* Admin-managed student stories, matching the testimonial section in the reference. */}
      {(settings.testimonials || []).length > 0 && (
        <section className="rounded-3xl bg-[#0A1020] border border-white/10 p-6 sm:p-8 space-y-5" data-testid="academic-student-testimonials">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {lang === 'bn' ? 'শিক্ষার্থীদের অভিজ্ঞতা' : 'Student Stories'}
            </p>
            <h2 className="text-2xl font-extrabold text-white">
              {lang === 'bn' ? 'আমাদের শিক্ষার্থীরা যা বলছে' : 'What Our Students Say'}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(settings.testimonials || []).slice(0, 6).map((item) => (
              <article key={item.id} className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 space-y-3">
                <p className="text-sm text-slate-200 leading-relaxed">“{lang === 'bn' ? item.quoteBn : item.quoteEn}”</p>
                <div className="border-t border-white/10 pt-3">
                  <p className="text-xs font-extrabold text-white">{lang === 'bn' ? item.nameBn : item.nameEn}</p>
                  <p className="text-[11px] text-emerald-400">{lang === 'bn' ? item.roleBn : item.roleEn}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Achievement gallery can be maintained through the existing Media Library. */}
      {(settings.mediaLibrary || []).some((asset) => /achievement|merit|success/i.test(asset.folder)) && (
        <section className="rounded-3xl bg-[#0B1221] border border-white/10 p-6 sm:p-8 space-y-5" data-testid="academic-achievement-gallery">
          <h2 className="text-xl font-extrabold text-center text-white">
            {lang === 'bn' ? 'সাফল্যের মুহূর্ত ও সংবর্ধনা' : 'Achievements & Merit Moments'}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(settings.mediaLibrary || [])
              .filter((asset) => /achievement|merit|success/i.test(asset.folder))
              .slice(0, 8)
              .map((asset) => (
                <figure key={asset.id} className="rounded-xl overflow-hidden border border-white/10 bg-black/30">
                  <img src={resolveCdnImageUrl(asset.url, cdnBaseUrl)} alt={asset.name} className="w-full aspect-[4/3] object-cover" loading="lazy" />
                  <figcaption className="px-3 py-2 text-[11px] text-slate-300 truncate">{asset.name}</figcaption>
                </figure>
              ))}
          </div>
        </section>
      )}

      {/* FAQ Accordion + Student Advisor CTA Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-3xl bg-[#0A1020] border border-white/10 p-6 space-y-3">
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2 mb-3">
            <HelpCircle className="w-5 h-5 text-emerald-400" />
            <span>{lang === 'bn' ? 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)' : 'Frequently Asked Questions'}</span>
          </h2>
          {academicFaqs.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={faq.qEn} className="rounded-xl bg-white/[0.04] border border-white/10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white cursor-pointer"
                >
                  <span>{lang === 'bn' ? faq.qBn : faq.qEn}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-emerald-400' : ''}`} />
                </button>
                {isOpen && (
                  <p className="px-4 pb-4 text-xs text-slate-300 leading-relaxed">
                    {lang === 'bn' ? faq.aBn : faq.aEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-4 rounded-3xl bg-gradient-to-br from-[#0F243D] to-[#0B1221] border border-sky-400/20 p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center mx-auto">
            <MessageCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold text-white">
            {lang === 'bn' ? 'আর কোনো প্রশ্ন আছে?' : 'Have More Questions?'}
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'bn'
              ? 'সপ্তাহের যেকোনো দিন আমাদের স্টুডেন্ট অ্যাডভাইজারদের সাথে কথা বলে সঠিক ব্যাচ বেছে নিন।'
              : 'Speak with an academic advisor 7 days a week for batch guidance.'}
          </p>
          <a
            href={`tel:${(settings.hotline || '16910').replace(/\s+/g, '')}`}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2"
          >
            <Phone className="w-4 h-4" />
            <span>{lang === 'bn' ? `কল করুন: ${settings.hotline || '16910'}` : `Call ${settings.hotline || '16910'}`}</span>
          </a>
        </div>
      </section>
    </>
  );

  return (
    <div className="min-h-screen bg-[#050811] text-white pb-16" data-testid={`landing-page-${view}`}>
      <div className="bg-[#090F1E] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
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
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  view === tab.id
                    ? 'bg-[#1CAB55] text-white'
                    : 'bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {lang === 'bn' ? tab.labelBn : tab.labelEn}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-10">
        {(view === 'landing-hsc' || view === 'landing-store') &&
          (settings.heroSliders || [])
            .filter((slide) => slide.active)
            .sort((a, b) => a.order - b.order)
            .slice(0, 1)
            .map((slide) => (
              <section key={slide.id} className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0B1221] min-h-40 sm:min-h-56" data-testid="landing-promo-banner">
                <img
                  src={resolveCdnImageUrl(slide.imageUrl, cdnBaseUrl)}
                  alt={lang === 'bn' ? slide.titleBn : slide.titleEn}
                  className="absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/80 to-transparent" />
                <div className="relative z-10 max-w-2xl p-6 sm:p-9 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    {lang === 'bn' ? slide.badgeBn : slide.badgeEn}
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-white">
                    {lang === 'bn' ? slide.titleBn : slide.titleEn}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200">
                    {lang === 'bn' ? slide.subtitleBn : slide.subtitleEn}
                  </p>
                  {slide.linkUrl && /^\/(?!\/)|^https:\/\//i.test(slide.linkUrl) && (
                    <a href={slide.linkUrl} className="inline-flex rounded-xl bg-[#1CAB55] px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-600 transition-colors">
                      {lang === 'bn' ? slide.ctaBn : slide.ctaEn}
                    </a>
                  )}
                </div>
              </section>
            ))}
        {view === 'landing-hsc' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#0F1F44] via-[#0B1221] to-[#060913] border border-sky-400/20 p-6 sm:p-10">
              <span className="inline-block px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 text-xs font-bold">
                {lang === 'bn' ? 'এইচএসসি (HSC) একাডেমিক ও অ্যাডমিশন প্রোগ্রাম' : 'HSC Academic Program'}
              </span>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold text-white">
                {lang === 'bn'
                  ? 'HSC ইংরেজি ও পূর্ণাঙ্গ বোর্ড প্রস্তুতি — সাইন্স, কমার্স ও মানবিক'
                  : 'Complete HSC English & Board Preparation — Science, Commerce & Humanities'}
              </h1>
              <div className="mt-5 flex flex-wrap gap-2">
                {(['HSC 26', 'HSC 27', 'HSC 28'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setHscCycle(c)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                      hscCycle === c
                        ? 'bg-[#1CAB55] text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {c}
                  </button>
                ))}
                {(['All', 'Science', 'Business Studies', 'Humanities'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setHscGroup(g)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      hscGroup === g
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/15 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3" data-testid="hsc-timeline-roadmap">
                {getAcademicTimelineSteps('hsc', hscCycle, lang).map((step, idx) => (
                  <div key={step.title} className="rounded-xl bg-white/[0.06] border border-sky-400/20 p-4 relative">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                        {step.monthLabel}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-400">0{idx + 1}</span>
                    </div>
                    <p className="text-xs font-extrabold text-white">{step.title}</p>
                    <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">{step.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-xl font-extrabold">
                {hscCycle} ({hscGroup}) — {lang === 'bn' ? 'চলমান ব্যাচসমূহ' : 'Recommended Courses'}
              </h2>
              {hscCourses.length > 0 ? (
                renderCourseGrid(hscCourses)
              ) : (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center text-sm text-slate-300" data-testid="hsc-empty-filter">
                  {lang === 'bn'
                    ? 'এই বিভাগে এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি। Admin Panel থেকে সংশ্লিষ্ট বিষয়ের কোর্স প্রকাশ করুন।'
                    : 'No published courses are currently assigned to this group. Publish a matching subject course from the Admin Panel.'}
                </div>
              )}
            </div>

            {renderAcademicExtendedSections(hscCycle)}
          </>
        )}

        {view === 'landing-ssc' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#0A291C] via-[#0B1221] to-[#060913] border border-emerald-400/20 p-6 sm:p-10">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                {lang === 'bn' ? 'এসএসসি (SSC) ২০২৭–২০২৯ একাডেমিক ব্যাচ' : 'SSC Board Preparation'}
              </span>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'SSC বাংলা ও ইংরেজি ভার্সন পূর্ণাঙ্গ লাইভ ব্যাচ ও মডেল টেস্ট'
                  : 'SSC Live Batches, Recorded Revision & Model Tests'}
              </h1>
              <div className="mt-5 flex flex-wrap gap-2">
                {(['SSC 27', 'SSC 28', 'SSC 29'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSscCycle(c)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                      sscCycle === c ? 'bg-[#1CAB55] text-white' : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3" data-testid="ssc-timeline-roadmap">
                {getAcademicTimelineSteps('ssc', sscCycle, lang).map((step, idx) => (
                  <div key={step.title} className="rounded-xl bg-white/[0.06] border border-emerald-400/20 p-4">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        {step.monthLabel}
                      </span>
                      <span className="text-[10px] font-mono text-amber-300">0{idx + 1}</span>
                    </div>
                    <p className="text-xs font-extrabold text-white">{step.title}</p>
                    <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">{step.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold">
                {sscCycle} — {lang === 'bn' ? 'অনলাইন ও অফলাইন ব্যাচ' : 'SSC Courses'}
              </h2>
              {renderCourseGrid(
                matchCourses(
                  (c) => c.category === 'Academic (SSC/HSC)' || c.category === 'Grammar & Writing'
                )
              )}
            </div>

            {renderAcademicExtendedSections(sscCycle)}
          </>
        )}

        {view === 'landing-class' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#1C1438] via-[#0B1221] to-[#060913] border border-violet-400/20 p-6 sm:p-10">
              <h1 className="text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'ষষ্ঠ থেকে দশম শ্রেণি (Class 5–12) স্কুল একাডেমিক প্রোগ্রাম'
                  : 'Class 5–12 School Academic Live Batches'}
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                {lang === 'bn'
                  ? 'প্রতিদিন লাইভ ক্লাস, লেকচার নোট, সাপ্তাহিক পরীক্ষা এবং অভিভাবক মিটিং ও SMS আপডেট।'
                  : 'Daily live classes, practice books, weekly tests, and parents progress tracking.'}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setSelectedGrade(grade)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      selectedGrade === grade
                        ? 'bg-[#1CAB55] text-white'
                        : 'bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {grade}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold">
                {selectedGrade} — {lang === 'bn' ? 'উপলব্ধ কোর্সসমূহ' : 'Courses'}
              </h2>
              {renderCourseGrid(
                matchCourses(
                  (c) =>
                    c.category === 'Academic (SSC/HSC)' ||
                    c.category === 'Kids English' ||
                    c.category === 'Grammar & Writing'
                )
              )}
            </div>
          </>
        )}

        {view === 'landing-english' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#2B0E17] via-[#0B1221] to-[#060913] border border-rose-400/25 p-6 sm:p-10">
              <h1 className="text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'ইংরেজি শেখার কমপ্লিট প্ল্যাটফর্ম — অনলাইন ও অফলাইন ক্যাম্পাস'
                  : 'English Center — Spoken, IELTS, Grammar & Kids Phonics'}
              </h1>
              <div className="mt-5 inline-flex p-1 rounded-xl bg-white/10 border border-white/15">
                {(['Online', 'Offline'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEnglishMode(mode)}
                    className={`px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer ${
                      englishMode === mode ? 'bg-[#1CAB55] text-white' : 'text-slate-300'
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

              {englishMode === 'Offline' && (
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {activeBranches.map((br) => (
                    <div
                      key={br.id}
                      className="rounded-xl bg-white/[0.06] border border-white/15 p-4 text-xs"
                    >
                      <p className="font-extrabold text-amber-300 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? br.nameBn : br.nameEn}</span>
                      </p>
                      <p className="mt-1 text-slate-300">
                        {lang === 'bn' ? br.addressBn : br.addressEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {renderCourseGrid(
              matchCourses(
                (c) =>
                  c.category === 'IELTS' ||
                  c.category === 'Spoken English' ||
                  c.category === 'Grammar & Writing' ||
                  c.category === 'Kids English'
              )
            )}
          </>
        )}

        {view === 'landing-skills' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#0F243D] via-[#0B1221] to-[#060913] border border-sky-400/20 p-6 sm:p-10">
              <h1 className="text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'ক্যারিয়ার ও স্কিল ডেভেলপমেন্ট কোর্সসমূহ'
                  : 'Skills, IELTS & Career Readiness Courses'}
              </h1>
              <div className="mt-5 flex flex-wrap gap-2">
                {['All', 'IELTS', 'Spoken English', 'Business English', 'Job Preparation'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSkillFilter(tab)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      skillFilter === tab ? 'bg-[#1CAB55] text-white' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
            {renderCourseGrid(
              matchCourses((c) => skillFilter === 'All' || c.category === skillFilter)
            )}
          </>
        )}

        {view === 'landing-free' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#0A2E20] via-[#0B1221] to-[#060913] border border-emerald-400/25 p-6 sm:p-10">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                {lang === 'bn' ? '১০০% ফ্রি ডেমো ও স্টাডি রিসোর্স' : '100% Free Classes & Preview'}
              </span>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'ফ্রি ভিডিও লেসন, লাইভ ক্লাস ও মক টেস্ট'
                  : 'Free Courses, Demo Lessons & Live Seminars'}
              </h1>
            </div>
            {renderCourseGrid(
              matchCourses(
                (c) => c.priceBdt === 0 || (c.syllabusSummary || []).some((s) => s.isFreePreview)
              )
            )}
          </>
        )}

        {view === 'landing-store' && (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#1C1408] via-[#0B1221] to-[#060913] border border-amber-400/25 p-6 sm:p-10 space-y-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold">
                <ShoppingBag className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'অফিসিয়াল বুক স্টোর ও মাস্টারবুক' : 'Official Book Store & Masterbooks'}
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold">
                {lang === 'bn'
                  ? 'সেরা শিক্ষার্থীদের প্রয়োজনীয় প্রিন্টেড মাস্টারবুক ও PDF শিট'
                  : 'Masterbook Bundles & Study Guides for HSC, SSC & IELTS'}
              </h1>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'All', bn: 'সব', en: 'All Books' },
                    { id: 'HSC', bn: 'এইচএসসি', en: 'HSC' },
                    { id: 'SSC', bn: 'এসএসসি', en: 'SSC' },
                    { id: 'Class 8', bn: 'অষ্টম শ্রেণি', en: 'Class 8' },
                    { id: 'English', bn: 'IELTS ও ইংরেজি', en: 'English & IELTS' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setStoreGroupFilter(g.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                      storeGroupFilter === g.id
                        ? 'bg-[#1CAB55] text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'bn' ? g.bn : g.en}
                  </button>
                ))}
              </div>
            </div>

            {(storeGroupFilter === 'All' || storeGroupFilter === 'HSC') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'এইচএসসি’র সকল বই' : 'All HSC Books & Bundles'}
                accentBg="bg-[#0B1526]"
                books={storefrontBooks.filter((b) => b.group === 'HSC')}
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
                accentBg="bg-[#1B0D12]"
                books={storefrontBooks.filter((b) => b.group === 'SSC')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('SSC')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'Class 8') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'অষ্টম শ্রেণির সকল বই' : 'All Class 8 Books'}
                accentBg="bg-[#091D15]"
                books={storefrontBooks.filter((b) => b.group === 'Class 8')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('Class 8')}
              />
            )}

            {(storeGroupFilter === 'All' || storeGroupFilter === 'English') && (
              <HorizontalBookShelf
                title={lang === 'bn' ? 'IELTS ও ইংরেজি স্টাডি বুকস' : 'English & IELTS Study Books'}
                accentBg="bg-[#102019]"
                books={storefrontBooks.filter((b) => b.group === 'English')}
                courses={courses}
                cdnBaseUrl={cdnBaseUrl}
                lang={lang}
                onOpenCourse={onOpenCourse}
                onSeeAll={() => setStoreGroupFilter('English')}
              />
            )}
          </>
        )}

        {(settings.teachers || SEED_SITE_SETTINGS.teachers || []).filter((t) => t.active).length > 0 && (
          <div className="rounded-2xl bg-[#0B1221] border border-white/10 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-white">
              {lang === 'bn' ? 'এই প্রোগ্রামের অভিজ্ঞ মেন্টরবৃন্দ' : 'Program Mentors & Faculty'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(settings.teachers || SEED_SITE_SETTINGS.teachers || [])
                .filter((t) => t.active)
                .slice(0, 4)
                .map((teacher) => (
                  <div
                    key={teacher.id}
                    className="flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-3"
                  >
                    <img
                      src={resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl)}
                      alt={teacher.name}
                      className="w-12 h-12 rounded-full object-cover shrink-0 border border-emerald-400/40"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">{teacher.name}</p>
                      <p className="text-[10px] text-emerald-400 truncate">{teacher.specialty}</p>
                      <p className="text-[10px] text-slate-400 truncate">{teacher.title}</p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <PlayCircle className="w-4 h-4 text-emerald-400" />
              {lang === 'bn' ? 'রেকর্ডেড ও লাইভ ক্লাস' : 'Recorded & Live'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              {lang === 'bn' ? 'ভেরিফায়েড সার্টিফিকেট' : 'Verified Certificate'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Radio className="w-4 h-4 text-rose-400" />
              {lang === 'bn' ? '২৪/৭ অনলাইন সাপোর্ট' : '24/7 Support'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-amber-400" />
              {lang === 'bn' ? 'গার্ডিয়ান ও টিচার প্যানেল' : 'Teacher & Guardian Panels'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-400" />
              {lang === 'bn' ? 'বোর্ড ও IELTS মেন্টর' : 'Expert Mentors'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-sky-400" />
              {lang === 'bn' ? 'কোর্সভিত্তিক লেকচার শিট' : 'PDF Lecture Sheets'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView('live-classes')}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer"
          >
            {lang === 'bn' ? 'লাইভ ক্লাস রুটিন দেখুন →' : 'View Live Schedule →'}
          </button>
        </div>
      </div>
    </div>
  );
}
