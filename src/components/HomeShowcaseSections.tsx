import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Award,
  Briefcase,
  BookOpen,
  Building2,
  CheckCircle2,
  FileText,
  X,
  GraduationCap,
  MapPin,
  PlayCircle,
  Radio,
  Smartphone,
  Video,
  ClipboardCheck,
  Mic,
  PenLine,
  Sparkles,
  Headphones,
} from 'lucide-react';
import type {
  AppView,
  BranchManagerProfile,
  Course,
  CourseCategory,
  Enrollment,
  SiteSettings,
  StudyResourceTab,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { apiClient } from '../lib/apiClient';
import { AnimatedCounter } from './AnimatedCounter';
import { CourseCard } from './CourseCard';
import { BobbingEnrollButton, SpotlightSurface } from './SpotlightSurface';
import { CornerSparkles, CosmicStarfieldCanvas } from './CosmicStarfieldCanvas';
import { PWAInstallButton } from './PWAInstallButton';
import { STUDIO_IMAGE_PRESETS } from './ImagePickerField';
import { toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import {
  filterActiveStorefrontBranches,
  isSafeImageSrc,
  isSafeExternalHttpUrl,
  normalizeHexColor,
  resolveCdnImageUrl,
  STUDY_RESOURCE_TABS,
} from '../utils/lmsLogic';

interface HomeShowcaseSectionsProps {
  courses: Course[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  selectedCategory: CourseCategory | string;
  onSelectCategory: (cat: CourseCategory | string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCourse: (course: Course) => void;
  onExploreCourses: () => void;
  onOpenEnrollCatalog: () => void;
  onNavigateView?: (view: AppView) => void;
  onNavigateCategory?: (categorySlug: string) => void;
  trialModalOpen?: boolean;
  onOpenTrialModal?: () => void;
  onCloseTrialModal?: () => void;
  lang: AppLanguage;
}

function noticeBelongsToActiveCampus(branchName: string | undefined, campuses: SiteSettings['campuses']): boolean {
  if (!branchName?.trim()) return true;
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[\s\-–—]+/g, ' ');
  const target = normalize(branchName);
  return (campuses || []).some((campus) => {
    const names = [campus.nameBn, campus.nameEn].filter(Boolean).map(normalize);
    return names.some((name) => name === target || name.includes(target) || target.includes(name));
  });
}

function sanitizeRetiredCampusCopy(value: string | undefined, campuses: SiteSettings['campuses'], lang: AppLanguage): string {
  if (!value) return '';
  const retiredBranchPattern = /উত্তরা|পান্থপথ|মিরপুর\s*[-–]?\s*১০|uttara|panthapath|mirpur\s*[-–]?\s*10/i;
  if (!retiredBranchPattern.test(value)) return value;
  const activeNames = (campuses || []).map((campus) => `${campus.nameBn} ${campus.nameEn}`).join(' ');
  if (retiredBranchPattern.test(activeNames)) return value;
  return lang === 'bn'
    ? 'সারাদেশ থেকে অনলাইন লাইভ ক্লাসে যুক্ত হোন, অথবা সরাসরি ক্লাসের জন্য বর্তমানে চালু থাকা ক্যাম্পাস বেছে নিন।'
    : 'Join live online classes nationwide or choose a currently active campus for in-person learning.';
}

function CategoryTileIcon({ icon }: { icon: string }) {
  const className = 'h-6 w-6 sm:h-7 sm:w-7';
  switch (icon.toLowerCase()) {
    case 'graduation': return <GraduationCap className={className} />;
    case 'mic': return <Mic className={className} />;
    case 'pen': return <PenLine className={className} />;
    case 'book': return <BookOpen className={className} />;
    case 'sparkles': return <Sparkles className={className} />;
    case 'headphones': return <Headphones className={className} />;
    case 'award': return <Award className={className} />;
    case 'briefcase': return <Briefcase className={className} />;
    default: return <FileText className={className} />;
  }
}

function getNoticeGradient(idx: number): string {
  switch (idx % 4) {
    case 0:
      return 'from-[#2A0E0E] via-[#4C1313] to-[#240B0B] border-rose-400/20';
    case 1:
      return 'from-[#0D1A3B] via-[#13295C] to-[#0A132C] border-sky-400/20';
    case 2:
      return 'from-[#0B2E22] via-[#124B38] to-[#092018] border-emerald-400/20';
    default:
      return 'from-[#2E1E0B] via-[#4D3212] to-[#231708] border-amber-400/20';
  }
}

export function HomeShowcaseSections({
  courses,
  enrollments,
  settings,
  branchManagers,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenCourse,
  onExploreCourses,
  onOpenEnrollCatalog,
  onNavigateView,
  onNavigateCategory,
  trialModalOpen: controlledTrialOpen,
  onOpenTrialModal,
  onCloseTrialModal,
  lang,
}: HomeShowcaseSectionsProps) {
  const prefersReducedMotion = useReducedMotion();
  const [resourceTab, setResourceTab] = useState<StudyResourceTab>('IELTS Mock Tests');
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [testimonialDirection, setTestimonialDirection] = useState(1);
  const [internalTrialOpen, setInternalTrialOpen] = useState(false);
  const trialModalOpen =
    controlledTrialOpen !== undefined ? controlledTrialOpen : internalTrialOpen;
  const openTrial = () => {
    if (onOpenTrialModal) onOpenTrialModal();
    else setInternalTrialOpen(true);
  };
  const closeTrial = () => {
    if (onCloseTrialModal) onCloseTrialModal();
    else setInternalTrialOpen(false);
  };

  const [trialForm, setTrialForm] = useState({
    name: '',
    phone: '',
    track: 'IELTS Mastery',
    branch: '',
  });
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialSubmitted, setTrialSubmitted] = useState(false);

  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const resolvePhotoStoryImageUrl = (url: string) => {
    const preset = STUDIO_IMAGE_PRESETS.find((item) => item.sourcePath === url);
    return preset?.url || resolveCdnImageUrl(url, cdnBaseUrl);
  };

  const defaultHomeSectionOrder = [
    'branches', 'catalog', 'exams', 'online', 'offline', 'resources', 'teachers',
    'stats', 'testimonials', 'photoStoryCarousel', 'notices', 'faq', 'admission', 'app-showcase', 'store', 'footer',
    ...(settings.customHomepageSections || []).map((section) => `custom:${section.id}`),
  ];
  const homeSectionOrder = [...(settings.homeSectionOrder || defaultHomeSectionOrder)]
    .filter((key, index, list) => (defaultHomeSectionOrder.includes(key) || key.startsWith('custom:')) && list.indexOf(key) === index);
  (settings.customHomepageSections || []).forEach((section) => { const key = `custom:${section.id}`; if (!homeSectionOrder.includes(key)) homeSectionOrder.push(key); });
  defaultHomeSectionOrder.forEach((key) => {
    if (!homeSectionOrder.includes(key)) homeSectionOrder.push(key);
  });
  const sectionOrderStyle = (key: string) => ({
    order: homeSectionOrder.indexOf(key) < 0 ? defaultHomeSectionOrder.indexOf(key) : homeSectionOrder.indexOf(key),
  });


  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(settings.themeColors || {}),
  };
  const primaryAccent = normalizeHexColor(theme.primaryAccent, '#1CAB55');
  const pageBg = '#000000';
  const centersBg = normalizeHexColor(theme.centersBg, '#070B12');
  const centersGlow = normalizeHexColor(theme.centersGlow, '#10B981');
  const catalogBg = normalizeHexColor(theme.catalogBg, '#060E09');
  const catalogGlow = normalizeHexColor(theme.catalogGlow, '#059669');
  const onlineBg = normalizeHexColor(theme.onlineSectionBg, '#071936');
  const onlineAccent = normalizeHexColor(theme.onlineAccent, '#38BDF8');
  const offlineBg = normalizeHexColor(theme.offlineSectionBg, '#08121B');
  const offlineAccent = normalizeHexColor(theme.offlineAccent, '#38BDF8');
  const spotlightColor = normalizeHexColor(theme.spotlightColor, primaryAccent);
  const spotlightEnabled = theme.spotlightEnabled !== false;
  const colorfulBorderEnabled = theme.colorfulBorderEnabled !== false;
  const animationsEnabled = theme.animationsEnabled !== false;
  const cardLightSweepSpeed = Math.min(12, Math.max(1.2, Number(theme.cardLightSweepSpeedSeconds ?? 3.4)));
  const cardLightSweepBrightness = Math.min(100, Math.max(10, Number(theme.cardLightSweepBrightness ?? 82))) / 100;
  const cardLightSweepColor = normalizeHexColor(theme.cardLightSweepColor, '#FFFFFF');
  const cardLightSweepStyle = theme.cardLightSweepStyle || 'bright';
  const cardLightSweepWidth = cardLightSweepStyle === 'line' ? '18%' : cardLightSweepStyle === 'soft' ? '46%' : '34%';
  const cardLightSweepBlur = cardLightSweepStyle === 'line' ? '1px' : cardLightSweepStyle === 'soft' ? '9px' : '5px';
  const classroomLightSweepEnabled = animationsEnabled && theme.classroomLightSweepEnabled !== false;
  const revealMotion = animationsEnabled && !prefersReducedMotion
    ? {
        initial: { opacity: 0, y: 26 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.12 },
        transition: { duration: 0.62, ease: [0.22, 1, 0.36, 1] as const },
      }
    : {};

  const copy = {
    ...SEED_SITE_SETTINGS.sectionCopy!,
    ...(settings.sectionCopy || {}),
  };
  const stats = {
    ...SEED_SITE_SETTINGS.statsCounters!,
    ...(settings.statsCounters || {}),
  };

  const campuses = filterActiveStorefrontBranches(
    settings.campuses || [],
    branchManagers
  );
  const visibleNotices = (settings.notices || []).filter((notice) =>
    notice.active && noticeBelongsToActiveCampus(notice.branchName, campuses)
  );
  const safeCenterSubBn = sanitizeRetiredCampusCopy(copy.centerSubBn, campuses, 'bn');
  const safeCenterSubEn = sanitizeRetiredCampusCopy(copy.centerSubEn, campuses, 'en');
  useEffect(() => {
    if (campuses.length && !campuses.some((campus) => campus.nameEn === trialForm.branch)) {
      setTrialForm((previous) => ({ ...previous, branch: campuses[0].nameEn }));
    }
  }, [campuses, trialForm.branch]);
  const offlinePrograms = settings.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms!;
  const onlineFeatures = [...(settings.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? [])].filter((item) => item.active !== false).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const offlineHighlights = [...(settings.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? [])].filter((item) => item.active !== false).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const studyResources = [...(settings.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? [])].filter((item) => item.active !== false).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const photoStory = { ...SEED_SITE_SETTINGS.photoStoryCarousel!, ...(settings.photoStoryCarousel || {}) };
  const photoStoryImages = (photoStory.images || []).filter((photo) => photo.active && isSafeImageSrc(photo.url));
  // Only explicitly featured, active images belong in the homepage editorial strip.
  // The full active gallery remains available from the Activities page.
  const homepagePhotoStoryImages = photoStoryImages
    .filter((photo) => photo.featured === true)
    .slice(0, 6);
  const admissionBanner = {
    ...SEED_SITE_SETTINGS.admissionBanner!,
    ...(settings.admissionBanner || {}),
  };
  const safeAdmissionBanner = {
    ...admissionBanner,
    subBn: sanitizeRetiredCampusCopy(admissionBanner.subBn, campuses, 'bn'),
    subEn: sanitizeRetiredCampusCopy(admissionBanner.subEn, campuses, 'en'),
  };
  const testimonials = settings.testimonials || [];
  const visibleTestimonials = testimonials.filter(
    (item) => item.active !== false && (item.quoteBn || item.quoteEn)
  );
  useEffect(() => {
    if (visibleTestimonials.length < 2 || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const timer = window.setInterval(() => {
      setTestimonialDirection(1);
      setActiveTestimonial((current) => (current + 1) % visibleTestimonials.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [visibleTestimonials.length]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.aec-home-effects');
    if (!root) return;

    // Give each card its own animation phase instead of synchronizing every
    // homepage highlight into one section-wide flash.
    const selector = [
      '.aec-glass-card',
      '.aec-program-card',
      '.aec-course-card',
      '.aec-notice-update-card',
      '.aec-magic-bento-card',
      '.aec-classroom-feature-card',
    ].join(', ');

    const staggerCardSweeps = () => {
      root.querySelectorAll<HTMLElement>(selector).forEach((card, index) => {
        const phase = String(index % 9);
        if (card.style.getPropertyValue('--aec-home-card-index') !== phase) {
          card.style.setProperty('--aec-home-card-index', phase);
        }
      });
    };

    staggerCardSweeps();
    const observer = new MutationObserver(staggerCardSweeps);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const dynamicCategories = (settings.categories || SEED_SITE_SETTINGS.categories!)
    .filter((c) => c.active)
    .sort((a, b) => a.order - b.order);

  const publishedCourses = courses.filter((c) => c.published && !c.trashed);
  const filteredCourses = publishedCourses.filter((course) => {
    const matchesCategory = selectedCategory === 'All' || course.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      course.title.toLowerCase().includes(q) ||
      (course.titleBn || '').toLowerCase().includes(q) ||
      course.subtitle.toLowerCase().includes(q) ||
      course.instructorName.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const enrolledMap = new Map(enrollments.map((e) => [e.courseId, e]));
  const visibleResources = studyResources.filter((r) => r.tab === resourceTab);

  const handleTrialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trialForm.name.trim() || !trialForm.phone.trim()) return;
    setTrialBusy(true);
    try {
      await apiClient.bookTrial(trialForm);
      setTrialSubmitted(true);
      window.setTimeout(() => {
        setTrialSubmitted(false);
        setTrialForm({
          name: '',
          phone: '',
          track: 'IELTS Mastery',
          branch: campuses[0]?.nameEn || 'Uttara Campus',
        });
        closeTrial();
      }, 2200);
    } finally {
      setTrialBusy(false);
    }
  };

  return (
    <div
      style={{
        backgroundColor: pageBg,
        '--aec-hover-glow': spotlightColor,
        '--aec-card-sweep-speed': `${cardLightSweepSpeed}s`,
        '--aec-card-sweep-brightness': String(cardLightSweepBrightness),
        '--aec-card-sweep-color': cardLightSweepColor,
        '--aec-card-sweep-width': cardLightSweepWidth,
        '--aec-card-sweep-blur': cardLightSweepBlur,
      } as CSSProperties}
      className="aec-home-effects relative isolate flex flex-col text-white"
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const card = (event.target as HTMLElement).closest<HTMLElement>('.aec-glass-card, .aec-program-card, .aec-course-card, .aec-custom-home-section, .aec-notice-update-card');
        if (!card || !event.currentTarget.contains(card)) return;
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        card.style.setProperty('--aec-home-card-tilt-x', `${((0.5 - py) * 14).toFixed(2)}deg`);
        card.style.setProperty('--aec-home-card-tilt-y', `${((px - 0.5) * 16).toFixed(2)}deg`);
        card.style.setProperty('--aec-home-card-pointer-x', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--aec-home-card-pointer-y', `${(py * 100).toFixed(1)}%`);
      }}
      onPointerLeave={(event) => {
        event.currentTarget.querySelectorAll<HTMLElement>('.aec-glass-card, .aec-program-card, .aec-course-card, .aec-custom-home-section, .aec-notice-update-card').forEach((card) => {
          card.style.setProperty('--aec-home-card-tilt-x', '0deg');
          card.style.setProperty('--aec-home-card-tilt-y', '0deg');
        });
      }}
      data-aec-motion={animationsEnabled ? 'true' : 'false'}
      data-aec-classroom-sweep={classroomLightSweepEnabled ? 'true' : 'false'}
      data-aec-card-lift={animationsEnabled && theme.cardHoverLiftEnabled !== false ? 'true' : 'false'}
      data-aec-card-scale={animationsEnabled && theme.hoverScaleEnabled !== false ? 'true' : 'false'}
      data-aec-border-glow={theme.sectionBorderGlowEnabled !== false && colorfulBorderEnabled ? 'true' : 'false'}
    >
      <style>{`
        /* AEC existing homepage visual refresh: preserve section order and live CMS data. */
        /* Shared Glass Surface language for every existing homepage module. */
        .aec-home-effects .aec-glass-panel {
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
        }
        .aec-home-effects .aec-gradient-heading {
          background: linear-gradient(90deg,#ef7c7c 0%,#f6bebf 50.5%,#ecd79f 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          -webkit-text-fill-color: transparent;
        }
        /* Classroom heading animation is intentionally hover-triggered, never automatic. */
        .aec-home-effects .aec-classroom-heading-hover {
          background-size: 200% 100%;
          background-position: 0% 50%;
          transition: filter 220ms ease;
        }
        @keyframes aec-classroom-heading-hover-shimmer {
          from { background-position: 0% 50%; filter: drop-shadow(0 0 0 rgba(251,146,60,0)); }
          to { background-position: 100% 50%; filter: drop-shadow(0 0 12px rgba(251,146,60,.42)); }
        }
        @media (hover: hover) and (prefers-reduced-motion: no-preference) {
          .aec-home-effects .aec-classroom-heading-hover:hover {
            animation: aec-classroom-heading-hover-shimmer 900ms ease-in-out infinite alternate;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-classroom-heading-hover { animation: none !important; transition: none; }
        }
        .aec-home-effects section > div[class*="rounded-"] {
          border: 1px solid rgba(255,255,255,.12);
          background-color: rgba(12,10,14,.90);
          background-image: linear-gradient(145deg,rgba(255,255,255,.055),rgba(255,255,255,.012) 52%,rgba(0,0,0,.18));
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.13), inset 0 0 24px rgba(255,255,255,.08), 0 18px 52px rgba(0,0,0,.32);
        }
        /* Keep every homepage content surface dark, including legacy light utility classes. */
        .aec-home-effects section [class~="bg-white"]:not(button),
        .aec-home-effects section [class~="bg-slate-50"],
        .aec-home-effects section [class~="bg-gray-50"],
        .aec-home-effects section [class~="bg-slate-100"] {
          background-color: rgba(12,10,14,.94) !important;
          border-color: rgba(255,255,255,.14) !important;
          color: #f8fafc !important;
        }
        .aec-home-effects section [class~="text-slate-900"],
        .aec-home-effects section [class~="text-gray-900"],
        .aec-home-effects section [class~="text-slate-800"] { color: #f1f5f9 !important; }
        .aec-home-effects section [class~="text-slate-600"],
        .aec-home-effects section [class~="text-slate-500"] { color: #aab6c7 !important; }
        .aec-home-effects .aec-glass-card {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          border-color: rgba(255,255,255,.16);
          background-color: rgba(12,10,14,.90);
          background-image: linear-gradient(145deg,rgba(255,255,255,.065),rgba(255,255,255,.018) 54%,rgba(0,0,0,.16));
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 20px rgba(255,255,255,.065), 0 12px 30px rgba(0,0,0,.28);
        }
        .aec-home-effects .aec-glass-card,
        .aec-home-effects .aec-program-card {
          border-width: 3px;
          border-style: solid;
          border-color: rgba(255,255,255,.42);
          position: relative;
          isolation: isolate;
          overflow: hidden;
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.15), inset 0 0 24px rgba(255,255,255,.10), 0 12px 30px rgba(0,0,0,.28);
        }
        .aec-home-effects .aec-glass-sweep::after {
          content: "";
          position: absolute;
          z-index: 0;
          top: -35%;
          bottom: -35%;
          left: -55%;
          width: 26%;
          pointer-events: none;
          background: linear-gradient(90deg,transparent,rgba(255,214,168,.10),rgba(255,255,255,.58),rgba(125,211,252,.16),transparent);
          filter: blur(1.5px);
          transform: rotate(23.47deg);
          animation: aec-glass-card-sweep 7.2s cubic-bezier(.4,0,.2,1) infinite;
        }
        /* Campus notices and batch updates share the Admin-controlled homepage sweep settings. */
        @keyframes aec-notice-update-sweep {
          0%, 8% { transform: translate3d(-180%, 0, 0) skewX(-18deg); opacity: 0; }
          22% { opacity: .82; }
          58% { opacity: .82; }
          100% { transform: translate3d(520%, 0, 0) skewX(-18deg); opacity: 0; }
        }
        .aec-home-effects .aec-notice-update-card {
          position: relative;
          isolation: isolate;
          overflow: hidden;
        }
        .aec-home-effects .aec-notice-update-card::after {
          content: "";
          position: absolute;
          z-index: 0;
          top: -35%;
          bottom: -35%;
          left: -55%;
          width: var(--aec-card-sweep-width, 34%);
          pointer-events: none;
          background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--aec-card-sweep-color, #FFFFFF) 8%, transparent) 22%, var(--aec-card-sweep-color, #FFFFFF) 50%, color-mix(in srgb, var(--aec-card-sweep-color, #FFFFFF) 12%, transparent) 78%, transparent 100%);
          filter: blur(var(--aec-card-sweep-blur, 5px)) brightness(calc(var(--aec-card-sweep-brightness, .82) * 1.15));
          transform: translate3d(-180%, 0, 0) skewX(-18deg);
          animation: none;
          opacity: 0;
        }
        .aec-home-effects .aec-notice-update-card > * {
          position: relative;
          z-index: 1;
        }
        .aec-home-effects[data-aec-classroom-sweep="true"] .aec-notice-update-card::after {
          animation: aec-notice-update-sweep var(--aec-card-sweep-speed, 3.4s) ease-in-out infinite;
          opacity: 1;
        }
        .aec-home-effects[data-aec-classroom-sweep="false"] .aec-notice-update-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-notice-update-card::after {
          animation: none !important;
          opacity: 0 !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-notice-update-card::after { animation: none !important; opacity: 0 !important; }
        }
        .aec-home-effects .aec-program-card--featured {
          border: 3px solid transparent;
          background: linear-gradient(#110606,#110606) padding-box, linear-gradient(180deg,#ffbd01 0%,#fe2601 100%) border-box;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 20px rgba(255,255,255,.08), 0 3px 0 #fe2601, 0 14px 32px rgba(0,0,0,.3);
        }
        .aec-home-effects .aec-program-card:not(.aec-program-card--featured) {
          background-color: rgba(17,6,6,.72);
          border-color: rgba(255,255,255,.48);
        }

        /* Visible always-on warm neon for the offline programme/category cards. */
        @keyframes aec-program-card-neon-breathe {
          0%, 100% {
            box-shadow: inset 0 1px 0 rgba(255,255,255,.18),
              inset 0 0 22px rgba(255,145,48,.10),
              0 12px 30px rgba(0,0,0,.34),
              0 0 10px rgba(255,112,24,.24),
              0 0 22px rgba(255,184,45,.12);
          }
          50% {
            box-shadow: inset 0 1px 0 rgba(255,255,255,.26),
              inset 0 0 30px rgba(255,145,48,.18),
              0 14px 34px rgba(0,0,0,.38),
              0 0 20px rgba(255,92,24,.46),
              0 0 38px rgba(255,184,45,.24);
          }
        }
        @keyframes aec-program-card-light-pass {
          0% { transform: translate3d(-180%,0,0) skewX(-20deg); opacity: 0; }
          18% { opacity: .96; }
          52% { opacity: .82; }
          100% { transform: translate3d(460%,0,0) skewX(-20deg); opacity: 0; }
        }
        .aec-home-effects[data-aec-motion="true"] .aec-program-card {
          animation: aec-program-card-neon-breathe 3.6s ease-in-out infinite;
          will-change: box-shadow;
        }
        .aec-home-effects .aec-program-card__light-sweep {
          position: absolute;
          z-index: 30;
          top: -38%;
          bottom: -38%;
          left: -42%;
          width: 38%;
          display: block;
          pointer-events: none;
          opacity: .96;
          transform: translate3d(-180%,0,0) skewX(-20deg);
          background: linear-gradient(90deg,
            transparent 0%,
            rgba(255,126,48,.22) 16%,
            rgba(255,255,255,.92) 43%,
            #FFFFFF 50%,
            rgba(255,255,255,.88) 57%,
            rgba(125,211,252,.28) 82%,
            transparent 100%);
          filter: blur(1px) brightness(1.35);
          mix-blend-mode: screen;
          animation: aec-program-card-light-pass 5.2s cubic-bezier(.4,0,.2,1) infinite;
          will-change: transform, opacity;
        }
        .aec-home-effects .aec-program-card--featured {
          border-color: rgba(255,205,92,.98);
          box-shadow: inset 0 2px 0 rgba(255,255,255,.30), inset 0 -2px 0 rgba(120,45,0,.38), inset 0 0 22px rgba(255,142,28,.16),
            0 0 14px rgba(255,130,24,.48), 0 0 32px rgba(255,190,45,.24), 0 16px 32px rgba(0,0,0,.38);
        }
        .aec-home-effects .aec-program-card:not(.aec-program-card--featured) {
          border-color: rgba(255,145,72,.72);
          box-shadow: inset 0 2px 0 rgba(255,255,255,.24), inset 0 -2px 0 rgba(0,0,0,.26), 0 14px 30px rgba(0,0,0,.38), 0 0 0 1px rgba(255,145,72,.16);
        }
        .aec-home-effects .aec-program-card:hover {
          border-color: rgba(255,194,82,.98);
          box-shadow: inset 0 0 26px rgba(255,145,48,.20),
            0 0 18px rgba(255,112,24,.58), 0 0 42px rgba(255,184,45,.30),
            0 18px 38px rgba(0,0,0,.42);
          filter: brightness(1.08) saturate(1.12);
        }
        .aec-home-effects[data-aec-motion="false"] .aec-program-card {
          animation: none !important;
        }
        .aec-home-effects[data-aec-motion="false"] .aec-program-card__light-sweep {
          animation: aec-program-card-light-pass 5.2s cubic-bezier(.4,0,.2,1) infinite;
          opacity: .96;
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-program-card { animation: none !important; }
          .aec-home-effects .aec-program-card__light-sweep {
            animation: none !important;
            opacity: 0 !important;
          }
        }
        .aec-home-effects[data-aec-motion="true"] .aec-magic-bento-card {
          transition: transform 260ms ease, box-shadow 260ms ease, border-color 260ms ease;
        }
        .aec-home-effects[data-aec-motion="true"][data-aec-card-lift="true"] section .aec-magic-bento-card:hover {
          transform: translateY(-4px);
        }
        .aec-home-effects[data-aec-motion="false"] .aec-magic-bento-card { transition: none; }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-magic-bento-card { transition: none; }
          .aec-home-effects .aec-magic-bento-card:hover { transform: none !important; }
        }
        .aec-home-effects .aec-glass-card:hover,
        .aec-home-effects .aec-program-card:hover {
          box-shadow: inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 24px rgba(255,255,255,.13), 0 18px 38px rgba(0,0,0,.4);
        }
        /* Always-on neon edge for the three cards in the online classroom benefits section. */
        .aec-home-effects .aec-classroom-feature-card {
          border-color: rgba(56,189,248,.38);
          animation: aec-classroom-feature-glow 3.2s ease-in-out infinite;
        }
        .aec-home-effects .aec-classroom-feature-card::after {
          background: linear-gradient(90deg,transparent,rgba(125,211,252,.42),rgba(255,255,255,.78),rgba(125,211,252,.42),transparent);
          width: 42%;
          animation-duration: 3.4s;
        }
        .aec-home-effects .aec-classroom-feature-card:hover {
          border-color: rgba(125,211,252,.85);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 28px rgba(56,189,248,.16), 0 0 22px rgba(56,189,248,.24), 0 18px 38px rgba(0,0,0,.4);
        }
        @keyframes aec-classroom-feature-glow {
          0%,100% { box-shadow: inset 0 1px 0 rgba(255,255,255,.12), inset 0 0 18px rgba(56,189,248,.045), 0 12px 30px rgba(0,0,0,.28), 0 0 8px rgba(56,189,248,.10); }
          50% { box-shadow: inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 26px rgba(56,189,248,.12), 0 14px 34px rgba(0,0,0,.3), 0 0 20px rgba(56,189,248,.26); }
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-classroom-feature-card { animation: none !important; }
        }
        /* Match the bright, diagonal light sweep used by the six hero cards above
           the promotional slider on the cards immediately below that slider. */
        @media (prefers-reduced-motion: no-preference) {
          .aec-home-effects[data-aec-classroom-sweep="true"] .aec-classroom-feature-card.aec-glass-sweep::after {
            z-index: 20;
            top: -35%;
            bottom: -35%;
            left: -55%;
            width: var(--aec-card-sweep-width, 34%);
            background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--aec-card-sweep-color, #FFFFFF) 5%, transparent) 20%, var(--aec-card-sweep-color, #FFFFFF) 50%, color-mix(in srgb, var(--aec-card-sweep-color, #FFFFFF) 8%, transparent) 80%, transparent 100%);
            filter: blur(var(--aec-card-sweep-blur, 5px)) brightness(calc(var(--aec-card-sweep-brightness, .82) * 1.2));
            transform: translate3d(-180%, 0, 0) skewX(-18deg);
            animation: aec-hero-card-sweep var(--aec-card-sweep-speed, 3.4s) ease-in-out infinite !important;
            animation-delay: calc(var(--aec-home-card-index, 0) * .72s) !important;
            opacity: 1;
          }
          .aec-home-effects[data-aec-classroom-sweep="false"] .aec-classroom-feature-card.aec-glass-sweep::after {
            animation: none !important;
            opacity: 0 !important;
          }
        }
        /* Keep the moving highlight restrained: Hero has its own sweep.
           Only primary homepage calls-to-action receive a subtle highlight.
           Glass panels and course cards use their static borders/hover styling. */
        @keyframes aec-home-surface-light-sweep {
          0%, 16% { transform: translate3d(-180%,0,0) skewX(-20deg); opacity: 0; }
          28% { opacity: .38; }
          58% { opacity: .38; }
          76%, 100% { transform: translate3d(480%,0,0) skewX(-20deg); opacity: 0; }
        }
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-orange"],
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-emerald"],
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-gradient"],
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] a[class*="bg-orange"],
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] a[class*="bg-gradient"] {
          position: relative;
          isolation: isolate;
          overflow: hidden;
        }
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-orange"]::after,
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-emerald"]::after,
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] button[class*="bg-gradient"]::after,
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] a[class*="bg-orange"]::after,
        .aec-home-effects[data-aec-motion="true"] [data-aec-home-section] a[class*="bg-gradient"]::after {
          content: "";
          position: absolute;
          z-index: 2;
          inset: -35% auto -35% -55%;
          width: 34%;
          pointer-events: none;
          transform: skewX(-20deg);
          background: linear-gradient(90deg, transparent, rgba(255,255,255,.42), transparent);
          filter: blur(2px);
          animation: aec-home-surface-light-sweep 8.5s ease-in-out infinite;
        }
        .aec-home-effects[data-aec-motion="false"] [data-aec-home-section] button::after,
        .aec-home-effects[data-aec-motion="false"] [data-aec-home-section] a::after {
          animation: none !important;
          opacity: 0 !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects [data-aec-home-section] button::after,
          .aec-home-effects [data-aec-home-section] a::after {
            animation: none !important;
            opacity: 0 !important;
          }
        }
        @keyframes aec-glass-card-sweep {
          0% { transform: translateX(0) rotate(23.47deg); opacity: 0; }
          18% { opacity: .48; }
          42% { opacity: .32; }
          100% { transform: translateX(520%) rotate(23.47deg); opacity: 0; }
        }

        .aec-home-effects { background: #000000 !important; min-height: 100%; position: relative; isolation: isolate; }
        .aec-home-effects > section, .aec-home-effects > footer { position: relative; z-index: 1; }
        .aec-home-effects [data-aec-home-section="catalog"] h2 { background-image: linear-gradient(90deg,#5affa4,#9bddff,#ffd452); }
        .aec-home-effects [data-aec-home-section="online"] h2 { background-image: linear-gradient(90deg,#ffffff,#30a5ff); }
        .aec-home-effects [data-aec-home-section="offline"] h2 { background-image: linear-gradient(90deg,#ffffff,#ff3030); }
        .aec-home-effects [data-aec-home-section="resources"] h2 { background-image: linear-gradient(90deg,#2effe6,#3f8afb); }
        .aec-home-effects [data-aec-home-section="teachers"] h2 { background-image: linear-gradient(90deg,#c4b5fd,#60a5fa,#ffffff); }
        .aec-home-effects [data-aec-home-section="stats"] h2 { background-image: linear-gradient(90deg,#ff9f2e,#fbc63f,#ffffff); }
        .aec-home-effects [data-aec-home-section="testimonials"] h2 { background-image: linear-gradient(90deg,#2effe6,#3f8afb,#ffffff); }
        .aec-home-effects [data-aec-home-section="notices"] h2 { background-image: linear-gradient(90deg,#fbbf24,#fb923c,#ffffff); }
        .aec-home-effects [data-aec-home-section="admission"] h2 { background-image: linear-gradient(90deg,#ffab2e,#fb3f3f,#ffffff); }
        .aec-home-effects [data-aec-home-section="store"] h2 { background-image: linear-gradient(90deg,#ffab2e,#fb3f3f,#ffffff); }
        .aec-home-effects footer > div:first-child {
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 28px;
          padding: 2rem;
          background: linear-gradient(145deg,rgba(255,255,255,.055),rgba(255,255,255,.012) 55%,rgba(0,0,0,.2)),rgba(12,10,14,.92);
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 24px rgba(255,255,255,.06), 0 18px 50px rgba(0,0,0,.34);
        }
        .aec-home-effects[data-aec-motion="false"] .aec-glass-sweep::after { animation: none; opacity: 0; }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-glass-sweep::after { animation: none; opacity: 0; }
        }
        .aec-home-effects section h2 {
          display: block;
          max-width: 100%;
          padding: 0;
          border: 0;
          border-radius: 0;
          background: linear-gradient(90deg,#ef7c7c 0%,#f6bebf 50.5%,#ecd79f 100%);
          background-clip: text;
          -webkit-background-clip: text;
          color: transparent;
          -webkit-text-fill-color: transparent;
          box-shadow: none;
          text-shadow: 0 0 24px rgba(251,146,60,.12);
        }
        .aec-home-effects section .rounded-3xl {
          border-radius: 30px;
          -webkit-backdrop-filter: blur(14.5px) saturate(120%);
          backdrop-filter: blur(14.5px) saturate(120%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 18px 60px rgba(0,0,0,.34);
        }
        .aec-home-effects section .rounded-2xl {
          border-radius: 22px;
        }
        .aec-home-effects footer { background: #000000 !important; }
        .aec-home-effects[data-aec-motion="true"] section .rounded-2xl,
        .aec-home-effects[data-aec-motion="true"] section .rounded-3xl {
          transition: transform 260ms ease, box-shadow 260ms ease, border-color 260ms ease, filter 260ms ease;
        }
        .aec-home-effects[data-aec-motion="false"] section .rounded-2xl,
        .aec-home-effects[data-aec-motion="false"] section .rounded-3xl { transition: none; }
        .aec-home-effects[data-aec-card-lift="true"][data-aec-card-scale="true"] section .rounded-2xl:hover,
        .aec-home-effects[data-aec-card-lift="true"][data-aec-card-scale="true"] section .rounded-3xl:hover {
          transform: translateY(-5px) scale(1.012);
        }
        .aec-home-effects[data-aec-card-lift="true"][data-aec-card-scale="false"] section .rounded-2xl:hover,
        .aec-home-effects[data-aec-card-lift="true"][data-aec-card-scale="false"] section .rounded-3xl:hover { transform: translateY(-5px); }
        .aec-home-effects[data-aec-card-lift="false"][data-aec-card-scale="true"] section .rounded-2xl:hover,
        .aec-home-effects[data-aec-card-lift="false"][data-aec-card-scale="true"] section .rounded-3xl:hover { transform: scale(1.012); }
        .aec-home-effects[data-aec-border-glow="true"] section .rounded-2xl:hover,
        .aec-home-effects[data-aec-border-glow="true"] section .rounded-3xl:hover {
          border-color: var(--aec-hover-glow, rgba(56,189,248,.65));
          box-shadow: inset 0 1px 0 rgba(255,255,255,.14), 0 0 0 1px var(--aec-hover-glow, rgba(56,189,248,.65)), 0 12px 36px color-mix(in srgb, var(--aec-hover-glow, #38BDF8) 22%, transparent);
          filter: saturate(1.12);
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects section .rounded-2xl,
          .aec-home-effects section .rounded-3xl { transition: none; }
          .aec-home-effects[data-aec-card-lift="true"] section .rounded-2xl:hover,
          .aec-home-effects[data-aec-card-lift="true"] section .rounded-3xl:hover,
          .aec-home-effects[data-aec-card-scale="true"] section .rounded-2xl:hover,
          .aec-home-effects[data-aec-card-scale="true"] section .rounded-3xl:hover { transform: none; }
        }

        /* Unified reference-matched glass cards for every remaining homepage section. */
        @keyframes aec-home-shared-card-sweep {
          0%, 8% { transform: translate3d(-125%,0,0) skewX(-22deg); opacity: 0; }
          14% { opacity: .92; }
          34% { transform: translate3d(420%,0,0) skewX(-22deg); opacity: .92; }
          38%, 100% { transform: translate3d(420%,0,0) skewX(-22deg); opacity: 0; }
        }
        .aec-home-effects .aec-glass-card,
        .aec-home-effects .aec-program-card,
        .aec-home-effects .aec-course-card,
        .aec-home-effects .aec-notice-update-card,
        .aec-home-effects .aec-custom-home-section {
          position: relative;
          isolation: isolate;
          overflow: hidden !important;
          box-sizing: border-box;
          border: 1.5px solid transparent !important;
          border-radius: 36px !important;
          background-color: rgba(12,22,48,.58) !important;
          -webkit-backdrop-filter: blur(18px) saturate(180%) !important;
          backdrop-filter: blur(18px) saturate(180%) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.26), inset 0 0 22px rgba(255,255,255,.07), 0 18px 34px rgba(0,0,0,.42) !important;
          transform-style: preserve-3d;
          transition: transform 380ms cubic-bezier(.16,1,.3,1), box-shadow 380ms cubic-bezier(.16,1,.3,1), filter 380ms cubic-bezier(.16,1,.3,1) !important;
        }
        .aec-home-effects .aec-glass-card::before,
        .aec-home-effects .aec-program-card::before,
        .aec-home-effects .aec-course-card::before,
        .aec-home-effects .aec-notice-update-card::before,
        .aec-home-effects .aec-custom-home-section::before {
          content: "";
          position: absolute;
          z-index: 24;
          inset: 0;
          padding: 1.5px;
          border-radius: inherit;
          pointer-events: none;
          background: linear-gradient(145deg,rgba(255,255,255,.88) 0%,rgba(255,255,255,.42) 24%,rgba(255,255,255,.12) 54%,rgba(255,255,255,.58) 82%,rgba(255,255,255,.78) 100%);
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          mask-composite: exclude;
        }
        .aec-home-effects .aec-program-card--featured::before {
          background: linear-gradient(145deg,#fff0d5 0%,#ffb36b 22%,#e54a43 56%,#ff8b52 78%,#fff0d5 100%);
        }
        .aec-home-effects .aec-glass-card::after,
        .aec-home-effects .aec-program-card::after,
        .aec-home-effects .aec-course-card::after,
        .aec-home-effects .aec-notice-update-card::after,
        .aec-home-effects .aec-magic-bento-card::after,
        .aec-home-effects .aec-classroom-feature-card::after {
          content: "";
          position: absolute;
          z-index: 12;
          top: -32%;
          bottom: -32%;
          left: -46%;
          width: var(--aec-card-sweep-width, 46%);
          pointer-events: none;
          background: linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--aec-card-sweep-color,#FFFFFF) 8%,transparent) 16%,color-mix(in srgb,var(--aec-card-sweep-color,#FFFFFF) 24%,transparent) 34%,var(--aec-card-sweep-color,#FFFFFF) 50%,color-mix(in srgb,var(--aec-card-sweep-color,#FFFFFF) 26%,transparent) 66%,color-mix(in srgb,var(--aec-card-sweep-color,#FFFFFF) 8%,transparent) 84%,transparent 100%);
          filter: blur(var(--aec-card-sweep-blur,3.2px)) brightness(calc(var(--aec-card-sweep-brightness,.82) * 1.2));
          transform: translate3d(-125%,0,0) skewX(-22deg);
          animation: aec-home-shared-card-sweep var(--aec-card-sweep-speed,6.4s) cubic-bezier(.35,0,.25,1) infinite;
          animation-delay: calc(var(--aec-home-card-index,0) * .72s);
          will-change: transform,opacity;
        }
        .aec-home-effects .aec-program-card__light-sweep { display: none !important; }
        .aec-home-effects[data-aec-motion="true"] .aec-program-card { animation: none !important; }
        .aec-home-effects .aec-glass-card:hover,
        .aec-home-effects .aec-program-card:hover,
        .aec-home-effects .aec-course-card:hover,
        .aec-home-effects .aec-notice-update-card:hover,
        .aec-home-effects .aec-custom-home-section:hover {
          transform: perspective(1150px) rotateX(var(--aec-home-card-tilt-x,0deg)) rotateY(var(--aec-home-card-tilt-y,0deg)) translateY(-6px) scale(1.02) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.34), inset 0 0 26px rgba(255,255,255,.10), 0 24px 42px rgba(0,0,0,.52), 0 0 22px rgba(255,255,255,.08) !important;
          filter: brightness(1.045) saturate(1.04);
        }
        .aec-home-effects .aec-glass-card:hover::after,
        .aec-home-effects .aec-program-card:hover::after,
        .aec-home-effects .aec-course-card:hover::after,
        .aec-home-effects .aec-notice-update-card:hover::after,
        .aec-home-effects .aec-custom-home-section:hover::after,
        .aec-home-effects .aec-magic-bento-card:hover::after,
        .aec-home-effects .aec-classroom-feature-card:hover::after { animation-duration: 3.2s; }
        .aec-home-effects .aec-glass-card h3,
        .aec-home-effects .aec-program-card h3,
        .aec-home-effects .aec-course-card h3,
        .aec-home-effects .aec-custom-home-section h3 { font-family: "Plus Jakarta Sans","Hind Siliguri",sans-serif; }
        .aec-home-effects[data-aec-motion="false"] .aec-glass-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-program-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-course-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-notice-update-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-custom-home-section::after,
        .aec-home-effects[data-aec-motion="false"] .aec-magic-bento-card::after,
        .aec-home-effects[data-aec-motion="false"] .aec-classroom-feature-card::after { animation: none !important; opacity: 0 !important; }
        @media (max-width: 639px) {
          .aec-home-effects .aec-glass-card,
          .aec-home-effects .aec-program-card,
          .aec-home-effects .aec-course-card,
          .aec-home-effects .aec-notice-update-card,
          .aec-home-effects .aec-custom-home-section { border-radius: 28px !important; }
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-home-effects .aec-glass-card,
          .aec-home-effects .aec-program-card,
          .aec-home-effects .aec-course-card,
          .aec-home-effects .aec-notice-update-card,
          .aec-home-effects .aec-custom-home-section,
          .aec-home-effects .aec-glass-card:hover,
          .aec-home-effects .aec-program-card:hover,
          .aec-home-effects .aec-course-card:hover,
          .aec-home-effects .aec-notice-update-card:hover,
          .aec-home-effects .aec-custom-home-section:hover { transform: none !important; transition: none !important; }
          .aec-home-effects .aec-glass-card::after,
          .aec-home-effects .aec-program-card::after,
          .aec-home-effects .aec-course-card::after,
          .aec-home-effects .aec-notice-update-card::after,
          .aec-home-effects .aec-custom-home-section::after { animation: none !important; opacity: 0 !important; }
        }

        /* Match every homepage card to the exact top-card frame with translucent glass-tone outer rims. */
        .aec-home-effects .aec-glass-card,
        .aec-home-effects .aec-program-card,
        .aec-home-effects .aec-course-card,
        .aec-home-effects .aec-notice-update-card,
        .aec-home-effects .aec-custom-home-section,
        .aec-home-effects .aec-glass-panel,
        .aec-home-effects .aec-magic-bento-card,
        .aec-home-effects .aec-classroom-feature-card,
        .aec-home-effects section [class*="rounded-2xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea),
        .aec-home-effects section [class*="rounded-3xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea),
        .aec-home-effects section [class*="rounded-[48px]"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea) {
          position: relative;
          isolation: isolate;
          box-sizing: border-box;
          border: 0 !important;
          border-radius: 36px !important;
          background-color: rgba(8,4,4,.44) !important;
          background-image:
            radial-gradient(ellipse 90% 42% at 24% 8%,rgba(255,255,255,.08) 0%,transparent 66%),
            radial-gradient(ellipse 92% 58% at 68% 100%,rgba(255,84,14,.30) 0%,transparent 74%),
            linear-gradient(155deg,rgba(16,8,8,.34) 0%,rgba(8,4,4,.44) 52%,rgba(30,11,5,.50) 100%) !important;
          -webkit-backdrop-filter: blur(18px) saturate(180%) !important;
          backdrop-filter: blur(18px) saturate(180%) !important;
          box-shadow: 10px 24px 48px rgba(0,0,0,.78),0 0 18px rgba(186,230,253,.13),inset 0 1px 0 rgba(255,255,255,.24),inset 0 0 18px rgba(186,230,253,.09) !important;
          transform-style: preserve-3d;
        }
        .aec-home-effects .aec-glass-card::before,
        .aec-home-effects .aec-program-card::before,
        .aec-home-effects .aec-course-card::before,
        .aec-home-effects .aec-notice-update-card::before,
        .aec-home-effects .aec-custom-home-section::before,
        .aec-home-effects .aec-glass-panel::before,
        .aec-home-effects .aec-magic-bento-card::before,
        .aec-home-effects .aec-classroom-feature-card::before,
        .aec-home-effects section [class*="rounded-2xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea)::before,
        .aec-home-effects section [class*="rounded-3xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea)::before,
        .aec-home-effects section [class*="rounded-[48px]"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea)::before {
          content: "";
          position: absolute;
          z-index: 24;
          inset: 0;
          padding: 1.5px;
          border-radius: 36px;
          pointer-events: none;
          background: linear-gradient(142deg,rgba(255,255,255,.92) 0%,rgba(220,244,255,.72) 18%,rgba(125,211,252,.62) 38%,rgba(255,255,255,.30) 58%,rgba(186,230,253,.68) 78%,rgba(255,255,255,.84) 100%);
          -webkit-mask: linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask: linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);
          mask-composite: exclude;
        }
        .aec-home-effects .aec-glass-card:hover,
        .aec-home-effects .aec-program-card:hover,
        .aec-home-effects .aec-course-card:hover,
        .aec-home-effects .aec-notice-update-card:hover,
        .aec-home-effects .aec-custom-home-section:hover,
        .aec-home-effects .aec-glass-panel:hover,
        .aec-home-effects .aec-magic-bento-card:hover,
        .aec-home-effects .aec-classroom-feature-card:hover,
        .aec-home-effects section [class*="rounded-2xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea):hover,
        .aec-home-effects section [class*="rounded-3xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea):hover,
        .aec-home-effects section [class*="rounded-[48px]"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea):hover {
          box-shadow: 12px 30px 58px rgba(0,0,0,.86),0 0 26px rgba(125,211,252,.24),0 0 14px rgba(255,255,255,.16),inset 0 1px 0 rgba(255,255,255,.34) !important;
        }
        .aec-home-effects .aec-program-card--featured::before {
          background: linear-gradient(142deg,rgba(255,255,255,.92) 0%,rgba(220,244,255,.72) 18%,rgba(125,211,252,.62) 38%,rgba(255,255,255,.30) 58%,rgba(186,230,253,.68) 78%,rgba(255,255,255,.84) 100%) !important;
        }
        @media (max-width: 639px) {
          .aec-home-effects .aec-glass-card,
          .aec-home-effects .aec-program-card,
          .aec-home-effects .aec-course-card,
          .aec-home-effects .aec-notice-update-card,
          .aec-home-effects .aec-custom-home-section,
          .aec-home-effects .aec-glass-panel,
          .aec-home-effects .aec-magic-bento-card,
          .aec-home-effects .aec-classroom-feature-card,
          .aec-home-effects section [class*="rounded-2xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea),
          .aec-home-effects section [class*="rounded-3xl"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea),
          .aec-home-effects section [class*="rounded-[48px]"][class*="border"]:not(button):not(img):not(input):not(select):not(textarea) {
            border-radius: 36px !important;
          }
        }
      `}</style>
      <CosmicStarfieldCanvas variant="section" enabled={animationsEnabled} starCount={settings.heroStarCount ?? SEED_SITE_SETTINGS.heroStarCount ?? 90} />
      {/* SECTION 3: OFFLINE CENTRES & PROGRAMMES — existing CMS branches and programme data */}
      <motion.section {...revealMotion} data-aec-home-section="branches" style={sectionOrderStyle('branches')} hidden={settings.homeSectionVisibility?.branches === false} className="w-full max-w-[1160px] mx-auto px-5 sm:px-6 py-8 sm:py-10">
        <SpotlightSurface
          spotlightColor={centersGlow}
          intensityAlpha={0.22}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          style={{
            backgroundImage: 'radial-gradient(ellipse 80% 55% at 50% 100%, rgba(178,24,24,0.36), rgba(14,7,7,0.96) 72%), #080404',
            border: '1px solid rgba(255,255,255,0.10)',
            boxShadow: 'inset 0 0 24px rgba(255,255,255,0.20), 0 24px 70px rgba(0,0,0,0.38)',
          }}
          className="aec-glass-panel relative overflow-hidden rounded-[34px] sm:rounded-[48px] p-5 py-10 sm:px-10 sm:py-14"
        >
          <CornerSparkles color="emerald" />
          <div className="relative z-10 mx-auto max-w-3xl text-center">
            <h2 className="aec-gradient-heading aec-classroom-heading-hover text-2xl sm:text-[42px] font-bold leading-[1.18] tracking-tight">
              {lang === 'bn' ? copy.centerHeadingBn : (copy.centerHeadingEn || 'The new joy of learning English in the classroom')}
            </h2>
            <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-300">
              {lang === 'bn' ? safeCenterSubBn : safeCenterSubEn}
            </p>
          </div>

          <div className="relative z-10 mx-auto mt-8 grid max-w-4xl grid-cols-1 justify-center gap-3 sm:grid-cols-2">
            {campuses.map((camp, idx) => {
              const branchName = lang === 'bn' ? camp.nameBn : camp.nameEn;
              const branchAddress = lang === 'bn' ? camp.addressBn : camp.addressEn;
              const selected = trialForm.branch === camp.nameEn;
              return (
                <SpotlightSurface
                  key={camp.id}
                  spotlightColor={spotlightColor}
                  spotlightRadius={260}
                  intensityAlpha={0.22}
                  borderGlowAlpha="E6"
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="min-w-0 rounded-2xl"
                >
                <button
                  type="button"
                  onClick={() => setTrialForm((prev) => ({ ...prev, branch: camp.nameEn }))}
                  aria-pressed={selected}
                  className={`aec-glass-card aec-glass-sweep aec-classroom-feature-card aec-magic-bento-card min-w-0 h-full w-full rounded-2xl border p-4 text-left transition-all duration-300 hover:scale-[1.03] ${selected ? 'border-[#1CAB55] bg-white/10 shadow-[inset_0_0_24px_rgba(255,255,255,0.12),0_0_24px_rgba(28,171,85,0.16)]' : 'border-white/[0.15] bg-white/[0.04] hover:border-white/35'}`}
                  style={{ '--aec-home-card-index': idx } as CSSProperties}
                >
                  {camp.imageUrl && isSafeImageSrc(camp.imageUrl) && (
                    <span className="relative z-10 mb-3 block aspect-[16/9] overflow-hidden rounded-xl border border-white/10 bg-black/30">
                      <img src={resolveCdnImageUrl(camp.imageUrl, cdnBaseUrl)} alt={branchName} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                    </span>
                  )}
                  <span className="relative z-10 flex items-center gap-2 text-sm sm:text-base font-bold text-white">
                    <MapPin className={`h-4 w-4 shrink-0 ${selected ? 'text-[#1CAB55]' : 'text-rose-300'}`} />
                    <span className="truncate">{branchName}</span>
                  </span>
                  <span className="relative z-10 mt-2 block line-clamp-3 text-xs leading-relaxed text-slate-300">{branchAddress}</span>
                  {selected && <span className="relative z-10 mt-2 inline-flex rounded-full border border-[#1CAB55]/50 bg-[#1CAB55]/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">{lang === 'bn' ? 'নির্বাচিত' : 'SELECTED'}</span>}
                </button>
                </SpotlightSurface>
              );
            })}
          </div>

          <div className="relative z-10 mt-8 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {offlinePrograms.filter((prog) => prog.active !== false).map((prog, idx) => (
              <SpotlightSurface
                key={prog.id}
                spotlightColor={spotlightColor}
                spotlightRadius={240}
                intensityAlpha={0.2}
                borderGlowAlpha="E6"
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="min-w-0 rounded-[28px] sm:rounded-[34px]"
              >
              <button
                type="button"
                onClick={() => {
                  setTrialForm((prev) => ({ ...prev, track: prog.category }));
                  openTrial();
                }}
                className={`aec-program-card aec-glass-sweep relative flex h-[215px] w-full min-w-0 flex-col rounded-[28px] sm:rounded-[34px] p-3 text-left transition-all duration-300 hover:scale-105 ${prog.highlighted ? 'aec-program-card--featured' : 'border border-white/20'}`}
                style={{ '--aec-home-card-index': campuses.length + idx } as CSSProperties}
              >
                <span className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-[20px] p-3" style={{ textAlign: prog.textAlign || 'center', background: `linear-gradient(135deg,${prog.colorFrom || ['#EF4444','#3B82F6','#DC2626','#EA580C','#991B1B','#1E293B'][idx % 6]},${prog.colorTo || ['#B91C1C','#1D4ED8','#991B1B','#9A3412','#450A0A','#0F172A'][idx % 6]})` }}>
                  {prog.imageUrl && isSafeImageSrc(prog.imageUrl) && <img src={resolveCdnImageUrl(prog.imageUrl, cdnBaseUrl)} alt="" aria-hidden="true" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full" style={{ objectFit: prog.imageFit || 'cover', opacity: Math.max(0, Math.min(100, prog.imageOpacity ?? 35)) / 100 }} />}
                  <span className="absolute inset-0 bg-black/10" />
                  <span className="relative z-10 inline-flex w-fit max-w-full items-center rounded-full border border-white/25 bg-black/50 px-3 py-1 font-black uppercase tracking-[.14em] shadow-sm backdrop-blur-md" style={{ color: prog.badgeTextColor || '#FFFFFF', fontSize: `${Math.max(12, Math.min(16, prog.badgeFontSize ?? 13))}px`, lineHeight: 1.3 }}>{prog.category}</span>
                  <span className="relative z-10 mt-2 leading-snug [text-wrap:balance] drop-shadow-[0_1px_3px_rgba(0,0,0,.8)]" style={{ color: prog.audienceColor || 'rgba(255,255,255,.96)', fontSize: `${Math.max(14, Math.min(24, prog.audienceFontSize ?? 16))}px`, fontWeight: Math.max(600, Math.min(900, (lang === 'bn' ? prog.audienceFontWeightBn : prog.audienceFontWeightEn) ?? 750)) }}>{lang === 'bn' ? prog.audienceBn : prog.audienceEn}</span>
                </span>
                <span className="mt-2 line-clamp-2 break-words [text-wrap:balance]" style={{ color: prog.titleColor || '#FFFFFF', fontSize: `${Math.max(14, Math.min(24, prog.titleFontSize ?? 17))}px`, fontWeight: Math.max(700, Math.min(900, (lang === 'bn' ? prog.titleFontWeightBn : prog.titleFontWeightEn) ?? prog.titleFontWeight ?? 850)), lineHeight: lang === 'bn' ? 1.42 : 1.22, letterSpacing: lang === 'bn' ? '0' : '-.025em', textAlign: prog.textAlign || 'left' }}>{lang === 'bn' ? prog.titleBn : prog.titleEn}</span>
                <span className="mt-1 line-clamp-2 font-semibold leading-relaxed" style={{ color: prog.audienceColor || '#CBD5E1', fontSize: `${Math.max(10, Math.min(16, prog.audienceFontSize ?? 12))}px`, lineHeight: lang === 'bn' ? 1.55 : 1.4, textAlign: prog.textAlign || 'left' }}>{lang === 'bn' ? prog.audienceBn : prog.audienceEn}</span>
                <span className="aec-program-card__light-sweep" aria-hidden="true" />
              </button>
              </SpotlightSurface>
            ))}
          </div>

          <div className="relative z-10 mt-8 flex justify-center">
            <button
              type="button"
              onClick={openTrial}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#149353] px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-950/30 transition-all duration-300 hover:scale-[1.03] hover:bg-[#1CAB55] hover:shadow-[0_12px_32px_rgba(28,171,85,0.32)]"
            >
              {lang === 'bn' ? copy.centerCtaBn : (copy.centerCtaEn || 'Join free classes at offline centers')}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </SpotlightSurface>
      </motion.section>

      {/* SECTION 3: COURSE CATALOG WITH LIVE SEARCH & TRACK FILTERS */}
      <motion.section {...revealMotion} style={{ ...sectionOrderStyle('catalog'), display: settings.homeSectionVisibilityEdited?.includes('catalog') && settings.homeSectionVisibility?.catalog === false ? 'none' : 'block' }} hidden={settings.homeSectionVisibilityEdited?.includes('catalog') && settings.homeSectionVisibility?.catalog === false} id="course-catalog" data-aec-home-section="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SpotlightSurface
          spotlightColor={catalogGlow}
          intensityAlpha={0.22}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          style={{
            backgroundColor: catalogBg,
            backgroundImage: `radial-gradient(circle at 12% 15%, ${catalogGlow}45, transparent 48%), radial-gradient(circle at 90% 90%, rgba(16,185,129,0.12), transparent 50%)`,
          }}
          className="relative rounded-[48px] border border-emerald-300/20 bg-[rgba(4,24,22,0.90)] p-6 sm:p-10 shadow-2xl overflow-hidden backdrop-blur-2xl"
        >
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {lang === 'bn' ? copy.catalogHeadingBn : copy.catalogHeadingEn}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-300">
              {lang === 'bn' ? copy.catalogSubBn : copy.catalogSubEn}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4" aria-label={lang === 'bn' ? 'কোর্স ক্যাটাগরি' : 'Course categories'}>
            {dynamicCategories.map((category, index) => {
              const courseCount = publishedCourses.filter((course) => course.category === category.slug).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(category.slug);
                    onExploreCourses();
                  }}
                  aria-label={lang === 'bn'
                    ? `${category.nameBn}, ${courseCount.toLocaleString('bn-BD')}টি কোর্স দেখুন`
                    : `View ${courseCount} courses in ${category.nameEn}`}
                  className="aec-category-tile group relative flex min-h-[104px] min-w-0 items-center gap-3 rounded-[22px] border border-white/70 bg-[#FFF9EF] p-3 text-left text-slate-900 shadow-[0_8px_22px_rgba(0,0,0,.22),inset_0_1px_0_rgba(255,255,255,.95)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_14px_28px_rgba(0,0,0,.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:min-h-[118px] sm:gap-4 sm:p-4"
                  style={{ borderColor: `${category.colorFrom}55` }}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-white shadow-[0_5px_12px_rgba(0,0,0,.18)] sm:h-14 sm:w-14 sm:rounded-[18px]"
                    style={{ background: `linear-gradient(145deg, ${category.colorFrom}, ${category.colorTo})` }}
                  >
                    <CategoryTileIcon icon={category.icon} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[13px] font-extrabold leading-snug tracking-[-.02em] sm:text-[15px]">
                      {lang === 'bn' ? category.nameBn : category.nameEn}
                    </span>
                    <span className="mt-1.5 inline-flex max-w-full items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold leading-none text-emerald-800 sm:text-[11px]">
                      {courseCount.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} {lang === 'bn' ? 'টি কোর্স' : courseCount === 1 ? 'course' : 'courses'}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex justify-end">
            <div className="relative w-full lg:w-72">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'কোর্স বা শিক্ষক খুঁজুন...' : 'Search courses or instructors...'
                }
                aria-label="Filter catalog courses"
                className="w-full h-10 px-4 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="aec-home-course-grid mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourses.map((course) => {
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
                  spotlightColor={spotlightColor}
                  spotlightEnabled={spotlightEnabled}
                  colorfulBorderEnabled={colorfulBorderEnabled}
                  animationsEnabled={animationsEnabled}
                />
              );
            })}
          </div>

          {filteredCourses.length === 0 && (
            <p className="mt-8 text-center text-sm text-slate-400">
              {lang === 'bn'
                ? 'দুঃখিত, এই ক্যাটাগরি বা সার্চে কোনো কোর্স পাওয়া যায়নি।'
                : 'No courses matched your current filter.'}
            </p>
          )}
        </SpotlightSurface>
      </motion.section>

      {/* SECTION 4: ONLINE LEARNING BENEFITS */}
      <motion.section {...revealMotion} data-aec-home-section="online" style={{ ...sectionOrderStyle('online'), backgroundColor: 'transparent', backgroundImage: 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.12), transparent 72%)' }} hidden={settings.homeSectionVisibility?.online === false} className="!bg-transparent max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/20 shadow-[0_24px_70px_rgba(0,0,0,0.42)]" style={{ backgroundColor: 'rgba(8, 25, 43, 0.48)', backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.13), rgba(56,189,248,0.055) 42%, rgba(5,12,24,0.38))', WebkitBackdropFilter: 'blur(22px) saturate(165%)', backdropFilter: 'blur(22px) saturate(165%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 34px rgba(255,255,255,0.055), 0 24px 70px rgba(0,0,0,0.42)' }}>
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-sky-400/15 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-cyan-300/10 blur-3xl" />
          <div
            style={{
              backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.09), rgba(8,25,43,0.12))',
              borderBottom: '1px solid rgba(255,255,255,0.14)',
              WebkitBackdropFilter: 'blur(16px) saturate(150%)',
              backdropFilter: 'blur(16px) saturate(150%)',
            }}
            className="relative p-6 sm:p-10 text-center"
          >
            <h2
              style={{ color: onlineAccent }}
              className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            >
              {lang === 'bn' ? copy.onlineHeadingBn : copy.onlineHeadingEn}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 max-w-2xl mx-auto">
              {lang === 'bn' ? copy.onlineSubBn : copy.onlineSubEn}
            </p>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            {onlineFeatures.map((feat, idx) => (
              <SpotlightSurface
                key={feat.id}
                spotlightColor="#DD2675"
                spotlightRadius={300}
                borderGlowAlpha="E6"
                intensityAlpha={0.2}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="aec-glass-card aec-glass-sweep aec-classroom-feature-card aec-magic-bento-card rounded-2xl bg-[#0D131D] border border-white/10 p-5 flex flex-col justify-between gap-4"
              >
                <div
                  aria-hidden="true"
                  className={`relative mb-1 flex h-28 items-center justify-center overflow-hidden rounded-xl border border-white/10 ${idx % 3 === 0 ? 'bg-gradient-to-br from-sky-500/20 via-blue-950 to-[#0b111d]' : idx % 3 === 1 ? 'bg-gradient-to-br from-violet-500/20 via-indigo-950 to-[#0b111d]' : 'bg-gradient-to-br from-emerald-500/20 via-teal-950 to-[#0b111d]'}`}
                >
                  <span className="absolute -right-5 -top-10 h-36 w-36 rounded-full border border-white/10" />
                  <span className="absolute -bottom-14 -left-5 h-32 w-32 rounded-full border border-white/10" />
                  <span className="absolute inset-x-8 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                  <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white shadow-[0_12px_36px_rgba(0,0,0,0.32)] backdrop-blur-md">
                    {idx % 3 === 0 ? <Radio className="h-8 w-8" /> : idx % 3 === 1 ? <PlayCircle className="h-8 w-8" /> : <Award className="h-8 w-8" />}
                  </span>
                  {feat.imageUrl && isSafeImageSrc(feat.imageUrl) && (
                    <>
                      <img
                        src={resolveCdnImageUrl(feat.imageUrl, cdnBaseUrl)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(event) => { event.currentTarget.style.display = 'none'; }}
                        className="absolute inset-0 z-10 h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 z-10 bg-gradient-to-t from-[#07111f]/75 via-[#07111f]/15 to-transparent pointer-events-none" />
                    </>
                  )}
                  <span className="absolute bottom-3 right-3 rounded-full border border-white/15 bg-black/30 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white/80 backdrop-blur">
                    {feat.metricBadge}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                      {feat.tag} · {feat.metricBadge}
                    </span>
                    <h3 className="mt-2 text-sm font-bold text-white leading-snug">
                      {lang === 'bn' ? feat.titleBn : feat.titleEn}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                      {lang === 'bn' ? feat.descBn : feat.descEn}
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/20 text-sky-300 flex items-center justify-center shrink-0">
                    {idx % 3 === 0 ? (
                      <Radio className="w-4 h-4" />
                    ) : idx % 3 === 1 ? (
                      <PlayCircle className="w-4 h-4" />
                    ) : (
                      <Award className="w-4 h-4" />
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onExploreCourses}
                  className="self-start text-xs font-bold text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{lang === 'bn' ? feat.ctaBn : feat.ctaEn}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </SpotlightSurface>
            ))}
          </div>
        </div>
      </motion.section>

      {/* SECTION 5: OFFLINE CAMPUS LEARNING EXPERIENCE */}
      <motion.section {...revealMotion} data-aec-home-section="offline" style={sectionOrderStyle('offline')} hidden={settings.homeSectionVisibility?.offline === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-white/10 bg-[#0A0708] overflow-hidden shadow-2xl">
          <div
            style={{
              backgroundImage: `linear-gradient(135deg, ${offlineBg}, #0A0708 75%)`,
            }}
            className="p-6 sm:p-10 text-center"
          >
            <h2
              style={{ color: offlineAccent }}
              className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            >
              {lang === 'bn' ? copy.offlineHeadingBn : copy.offlineHeadingEn}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 max-w-2xl mx-auto">
              {lang === 'bn' ? copy.offlineSubBn : copy.offlineSubEn}
            </p>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-5">
            {offlineHighlights.map((item) => (
              <SpotlightSurface
                key={item.id}
                spotlightColor="#DD2675"
                spotlightRadius={300}
                borderGlowAlpha="E6"
                intensityAlpha={0.22}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="aec-glass-card aec-magic-bento-card rounded-2xl bg-[#130C0E] border border-white/10 overflow-hidden flex flex-col justify-between"
              >
                {item.imageUrl && isSafeImageSrc(item.imageUrl) && (
                  <div className="aspect-[16/9] bg-black overflow-hidden">
                    <img
                      src={resolveCdnImageUrl(item.imageUrl, cdnBaseUrl)}
                      alt={lang === 'bn' ? item.titleBn : item.titleEn}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 flex-1">
                  <h3 className="text-base font-bold text-white">
                    {lang === 'bn' ? item.titleBn : item.titleEn}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                    {lang === 'bn' ? item.descBn : item.descEn}
                  </p>
                </div>
              </SpotlightSurface>
            ))}
          </div>
        </div>
      </motion.section>

      {/* EXAM HUB: public exam-category directory; actual attempts remain inside enrolled classrooms. */}
      <motion.section {...revealMotion} data-aec-home-section="exams" style={sectionOrderStyle('exams')} hidden={settings.homeSectionVisibility?.exams === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-white/10 bg-[#080B14] p-4 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-orange-300/20 bg-orange-400/10 px-3 py-1 text-[11px] font-bold text-orange-200">
                <ClipboardCheck className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'পরীক্ষা ও অনুশীলন' : 'ASSESSMENT & PRACTICE'}
              </span>
              <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {lang === 'bn' ? 'আপনার প্রস্তুতি যাচাই করুন' : 'Test Your Preparation'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                {lang === 'bn' ? 'প্রতিটি পরীক্ষার ধরন অনুযায়ী অনুশীলন ও প্রস্তুতি নিন।' : 'Explore practice formats and prepare with a clear study path.'}
              </p>
            </div>
            <span className="text-xs text-slate-400">
              {lang === 'bn' ? 'পরীক্ষা দিতে কোর্সে ভর্তি হয়ে Classroom-এ প্রবেশ করুন' : 'Enroll in a course and open its Classroom to take an exam.'}
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[
              { id: 'preliminary', titleBn: 'প্রিলিমিনারি', titleEn: 'Preliminary', descBn: 'বেসিক জ্ঞান ও প্রাথমিক প্রস্তুতি যাচাই।', descEn: 'Check fundamentals and foundational readiness.', tagBn: 'প্রাথমিক বাছাই', tagEn: 'FOUNDATION', Icon: ClipboardCheck, tone: 'from-orange-500/20 to-amber-500/5', border: 'border-orange-300/25', icon: 'text-orange-200' },
              { id: 'written', titleBn: 'লিখিত পরীক্ষা', titleEn: 'Written Exam', descBn: 'লিখিত উত্তর ও বিষয়ভিত্তিক দক্ষতার অনুশীলন।', descEn: 'Practice written responses and subject knowledge.', tagBn: 'বর্ণনামূলক', tagEn: 'DESCRIPTIVE', Icon: FileText, tone: 'from-cyan-500/20 to-sky-500/5', border: 'border-cyan-300/25', icon: 'text-cyan-200' },
              { id: 'mcq', titleBn: 'এমসিকিউ পরীক্ষা', titleEn: 'MCQ Test', descBn: 'সময় ধরে বহুনির্বাচনি প্রশ্ন সমাধান করুন।', descEn: 'Solve multiple-choice questions under time limits.', tagBn: 'দ্রুত অনুশীলন', tagEn: 'TIMED PRACTICE', Icon: CheckCircle2, tone: 'from-emerald-500/20 to-teal-500/5', border: 'border-emerald-300/25', icon: 'text-emerald-200' },
              { id: 'model', titleBn: 'মডেল টেস্ট', titleEn: 'Model Test', descBn: 'পূর্ণাঙ্গ পরীক্ষার আদলে নিজের প্রস্তুতি যাচাই।', descEn: 'Evaluate readiness in a full exam-style practice.', tagBn: 'পূর্ণাঙ্গ পরীক্ষা', tagEn: 'FULL MOCK', Icon: Award, tone: 'from-violet-500/20 to-purple-500/5', border: 'border-violet-300/25', icon: 'text-violet-200' },
              { id: 'module', titleBn: 'মডিউল টেস্ট', titleEn: 'Module Test', descBn: 'প্রতিটি অধ্যায় বা মডিউল শেষে মূল্যায়ন।', descEn: 'Review learning after each module or topic.', tagBn: 'অধ্যায়ভিত্তিক', tagEn: 'BY MODULE', Icon: BookOpen, tone: 'from-pink-500/20 to-rose-500/5', border: 'border-pink-300/25', icon: 'text-pink-200' },
              { id: 'previous', titleBn: 'বিগত প্রশ্ন', titleEn: 'Previous Questions', descBn: 'আগের প্রশ্নের ধরন বুঝে লক্ষ্যভিত্তিক অনুশীলন।', descEn: 'Practice with question patterns from previous papers.', tagBn: 'প্রশ্নব্যাংক', tagEn: 'QUESTION BANK', Icon: GraduationCap, tone: 'from-sky-500/20 to-indigo-500/5', border: 'border-sky-300/25', icon: 'text-sky-200' },
            ].map((item) => (
              <button key={item.id} type="button" onClick={onExploreCourses}
                className={`group relative min-w-0 overflow-hidden rounded-2xl border ${item.border} bg-gradient-to-br ${item.tone} p-3.5 sm:p-5 text-left transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_36px_rgba(0,0,0,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300`}
                aria-label={lang === 'bn' ? `${item.titleBn} — কোর্স দেখুন` : `${item.titleEn} — Explore courses`}>
                <div className="flex items-start justify-between gap-2">
                  <span className={`flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/20 ${item.icon}`}>
                    <item.Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                  </span>
                  <span className="rounded-full border border-white/10 bg-black/20 px-2 py-1 text-[8px] sm:text-[9px] font-extrabold tracking-wider text-slate-300">{lang === 'bn' ? item.tagBn : item.tagEn}</span>
                </div>
                <h3 className="mt-3 text-sm sm:text-base font-extrabold leading-6 text-white break-words">{lang === 'bn' ? item.titleBn : item.titleEn}</h3>
                <p className="mt-1.5 min-h-[3rem] text-[11px] sm:text-xs leading-5 text-slate-300">{lang === 'bn' ? item.descBn : item.descEn}</p>
                <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-orange-200 group-hover:text-orange-100">
                  {lang === 'bn' ? 'কোর্স দেখুন' : 'Explore courses'} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      {/* SECTION 6: STUDY RESOURCE HUB & FREE PDFs */}
      <motion.section {...revealMotion} data-aec-home-section="resources" style={sectionOrderStyle('resources')} hidden={settings.homeSectionVisibility?.resources === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-white/10 bg-[#080B14] p-4 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {lang === 'bn' ? copy.resourcesHeadingBn : copy.resourcesHeadingEn}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                {lang === 'bn' ? copy.resourcesSubBn : copy.resourcesSubEn}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STUDY_RESOURCE_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setResourceTab(tab)}
                  style={
                    resourceTab === tab
                      ? { backgroundColor: primaryAccent, borderColor: primaryAccent }
                      : undefined
                  }
                  className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer ${
                    resourceTab === tab
                      ? 'text-white'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lang === 'bn'
                    ? ({
                        'IELTS Mock Tests': 'IELTS মক টেস্ট',
                        'Spoken Phrasebooks': 'স্পোকেন ইংলিশ',
                        'HSC/SSC Notes': 'SSC–HSC নোটস',
                        'Kids Worksheets': 'শিশুদের ওয়ার্কশিট',
                      }[tab] || tab)
                    : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {visibleResources.map((res) => (
              <article
                key={res.id}
                className="aec-glass-card rounded-2xl border border-white/10 bg-[#0E1322]/90 p-4 sm:p-5 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-300/20 text-orange-200 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-flex px-2 py-1 rounded-md bg-white/[0.06] text-slate-300 text-[10px] font-semibold tracking-wide">
                    {res.metaBadge}
                  </span>
                  <h3 className="mt-2 text-[15px] sm:text-base font-bold text-white leading-7 break-words">
                    {lang === 'bn' ? res.titleBn : res.titleEn}
                  </h3>
                  <p className="mt-1.5 text-[13px] text-slate-300 leading-6">
                    {lang === 'bn' ? res.descBn : res.descEn}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory(res.category);
                      onExploreCourses();
                    }}
                    aria-label={lang === 'bn' ? res.ctaBn : res.ctaEn}
                    className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-orange-300 hover:text-orange-200 cursor-pointer"
                  >
                    {lang === 'bn' ? res.ctaBn : res.ctaEn}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </motion.section>

      {/* SECTION 7: FACULTY MENTOR SHOWCASE */}
      {(settings.teachers || []).filter((t) => t.active).length > 0 && (
        <motion.section {...revealMotion} data-aec-home-section="teachers" id="home-teachers" style={sectionOrderStyle('teachers')} hidden={settings.homeSectionVisibility?.teachers === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 scroll-mt-28">
          <div className="rounded-3xl border border-white/10 bg-[#0A0D18] p-6 sm:p-10">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {lang === 'bn' ? copy.teachersHeadingBn : copy.teachersHeadingEn}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                {lang === 'bn' ? copy.teachersSubBn : copy.teachersSubEn}
              </p>
            </div>
            <div className="mx-auto mt-7 grid max-w-5xl grid-cols-[repeat(auto-fit,minmax(min(100%,230px),260px))] justify-center gap-4">
              {(settings.teachers || [])
                .filter((t) => t.active)
                .map((teacher) => (
                  <div
                    key={teacher.id}
                    className="aec-glass-card rounded-2xl bg-[#101628] border border-white/10 p-5 text-center space-y-2.5"
                  >
                    <img
                      src={resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl)}
                      alt={teacher.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-emerald-400/50"
                    />
                    <p className="text-sm font-extrabold text-white">{teacher.name}</p>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {teacher.specialty.split(/[;,|•]/).map((subject) => subject.trim()).filter(Boolean).slice(0, 3).map((subject) => (
                        <span key={subject} className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">{subject}</span>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">{teacher.title}</p>
                  </div>
                ))}
            </div>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigateView?.('landing-teachers')}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-400/10 px-5 py-2.5 text-xs font-extrabold text-emerald-300 transition hover:border-emerald-300 hover:bg-emerald-400/20"
              >
                {lang === 'bn' ? 'সকল শিক্ষক দেখুন' : 'Meet All Teachers'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.section>
      )}

      {/* SECTION 8: IMPACT ANIMATED COUNTERS */}
      <motion.section {...revealMotion} data-aec-home-section="stats" style={sectionOrderStyle('stats')} hidden={settings.homeSectionVisibility?.stats === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-[#081226] via-[#0A1830] to-[#081226] p-6 sm:p-10">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {lang === 'bn' ? copy.proofEyebrowBn : copy.proofEyebrowEn}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold">
              {lang === 'bn' ? copy.proofHeadingBn : copy.proofHeadingEn}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
              {lang === 'bn' ? copy.proofSubBn : copy.proofSubEn}
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-center">
            <div className="aec-glass-card rounded-2xl bg-white/[0.04] border border-white/10 p-5">
              <p className="text-3xl font-extrabold font-mono text-emerald-400">
                <AnimatedCounter
                  value={stats.activeLearners}
                  suffix="+"
                  enabled={animationsEnabled}
                  lang={lang}
                />
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-300">
                {lang === 'bn' ? copy.statsLearnersLabelBn : copy.statsLearnersLabelEn}
              </p>
            </div>
            <div className="aec-glass-card rounded-2xl bg-white/[0.04] border border-white/10 p-5">
              <p className="text-3xl font-extrabold font-mono text-amber-400">
                {toLocalizedDigits(stats.ratingScore.toFixed(1), lang)} / {toLocalizedDigits(5, lang)}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-300">
                {lang === 'bn' ? copy.statsRatingLabelBn : copy.statsRatingLabelEn}
              </p>
            </div>
            <div className="aec-glass-card rounded-2xl bg-white/[0.04] border border-white/10 p-5">
              <p className="text-3xl font-extrabold font-mono text-sky-400">
                <AnimatedCounter
                  value={stats.successRatePercent}
                  suffix="%"
                  enabled={animationsEnabled}
                  lang={lang}
                />
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-300">
                {lang === 'bn' ? copy.statsSuccessLabelBn : copy.statsSuccessLabelEn}
              </p>
            </div>
            <div className="aec-glass-card rounded-2xl bg-white/[0.04] border border-white/10 p-5">
              <p className="text-3xl font-extrabold font-mono text-rose-400">
                <AnimatedCounter
                  value={stats.campusBranches}
                  suffix="+"
                  enabled={animationsEnabled}
                  lang={lang}
                />
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-300">
                {lang === 'bn' ? copy.statsCampusLabelBn : copy.statsCampusLabelEn}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* SECTION 9: STUDENT & GUARDIAN TESTIMONIAL CAROUSEL */}
      {visibleTestimonials.length > 0 && (
        <motion.section {...revealMotion} data-aec-home-section="testimonials" style={sectionOrderStyle('testimonials')} hidden={settings.homeSectionVisibility?.testimonials === false} className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 overflow-hidden">
          <div className="relative rounded-[2rem] border border-orange-300/20 bg-gradient-to-br from-[#21130D] via-[#101827] to-[#10131E] p-6 sm:p-10 shadow-2xl overflow-hidden">
            <div className="absolute -top-24 -right-16 w-64 h-64 rounded-full bg-orange-500/15 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-amber-400/10 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-7">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-orange-300/30 bg-orange-400/10 px-3 py-1 text-[11px] font-bold tracking-wide text-orange-200">
                  <Award className="w-3.5 h-3.5" />
                  {lang === 'bn' ? 'সাফল্যের গল্প' : 'SUCCESS STORIES'}
                </span>
                <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold text-white">
                  {lang === 'bn' ? copy.testimonialsHeadingBn : copy.testimonialsHeadingEn}
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-slate-300">
                  {lang === 'bn' ? copy.testimonialsSubBn : copy.testimonialsSubEn}
                </p>
              </div>
              {visibleTestimonials.length > 1 && (
                <div className="flex items-center gap-2 self-end">
                  <button type="button" aria-label="Previous testimonial" onClick={() => { setTestimonialDirection(-1); setActiveTestimonial((activeTestimonial - 1 + visibleTestimonials.length) % visibleTestimonials.length); }} className="w-10 h-10 rounded-full border border-white/15 bg-white/5 hover:bg-orange-500 text-white flex items-center justify-center transition-colors">
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button type="button" aria-label="Next testimonial" onClick={() => { setTestimonialDirection(1); setActiveTestimonial((activeTestimonial + 1) % visibleTestimonials.length); }} className="w-10 h-10 rounded-full border border-white/15 bg-white/5 hover:bg-orange-500 text-white flex items-center justify-center transition-colors">
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              {visibleTestimonials[activeTestimonial] && (() => {
                const item = visibleTestimonials[activeTestimonial];
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, x: testimonialDirection * 72 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: testimonialDirection * -72 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    className="aec-glass-card relative z-10 mx-auto max-w-4xl rounded-3xl border border-white/10 bg-white/[0.06] backdrop-blur-sm p-6 sm:p-9 shadow-xl"
                  >
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 sm:gap-7">
                      {item.imageUrl && isSafeImageSrc(item.imageUrl) ? (
                        <img src={resolveCdnImageUrl(item.imageUrl, cdnBaseUrl)} alt={lang === 'bn' ? item.nameBn : item.nameEn} loading="lazy" referrerPolicy="no-referrer" className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-2 border-orange-300/50 shadow-lg shrink-0" />
                      ) : (
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-300 text-white text-3xl font-black flex items-center justify-center border-2 border-orange-200/40 shrink-0">
                          {(lang === 'bn' ? item.nameBn : item.nameEn).trim().charAt(0) || 'A'}
                        </div>
                      )}
                      <div className="min-w-0 text-center sm:text-left">
                        <div className="text-4xl leading-none font-serif text-orange-300">“</div>
                        <p className="mt-1 text-base sm:text-lg leading-relaxed text-white">
                          {lang === 'bn' ? item.quoteBn : item.quoteEn}
                        </p>
                        <div className="mt-5 pt-4 border-t border-white/10">
                          <p className="text-base font-extrabold text-white">{lang === 'bn' ? item.nameBn : item.nameEn}</p>
                          <p className="mt-1 text-xs font-semibold text-orange-300">{lang === 'bn' ? item.roleBn : item.roleEn}</p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
            {visibleTestimonials.length > 1 && (
              <div className="relative z-10 mt-6 flex justify-center items-center gap-2" aria-label="Choose testimonial">
                {visibleTestimonials.map((item, index) => (
                  <button key={item.id} type="button" aria-label={`Show testimonial ${index + 1}`} aria-current={index === activeTestimonial ? 'true' : undefined} onClick={() => { setTestimonialDirection(index > activeTestimonial ? 1 : -1); setActiveTestimonial(index); }} className={`h-2.5 rounded-full transition-all ${index === activeTestimonial ? 'w-8 bg-orange-400' : 'w-2.5 bg-white/30 hover:bg-white/60'}`} />
                ))}
              </div>
            )}
          </div>
        </motion.section>
      )}

      {/* SECTION 10: NOTICE BOARD */}
      {visibleNotices.length > 0 && (
        <motion.section {...revealMotion} data-aec-home-section="notices" style={sectionOrderStyle('notices')} hidden={settings.homeSectionVisibility?.notices === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <div className="rounded-3xl border border-white/10 bg-[#080B13] p-6 sm:p-8">
            <h2 className="text-xl font-extrabold mb-4">
              {lang === 'bn' ? copy.noticesHeadingBn : copy.noticesHeadingEn}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleNotices.slice(0, 6)
                .map((notice, idx) => (
                  <div
                    key={notice.id}
                    className={`aec-glass-card aec-notice-update-card rounded-2xl border bg-gradient-to-br p-4 text-xs ${getNoticeGradient(idx)}`}
                  >
                    <p className="text-[10px] font-mono text-amber-300">
                      {notice.branchName || 'All Campuses'} · {notice.dateLabel}
                    </p>
                    <h3 className="mt-1.5 text-sm font-bold text-white">
                      {lang === 'bn' ? notice.titleBn : notice.titleEn}
                    </h3>
                    <p className="mt-1 text-slate-300 leading-relaxed">
                      {lang === 'bn' ? notice.bodyBn : notice.bodyEn}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </motion.section>
      )}

      {/* FAQ: bilingual answers managed from Admin > Website CMS > FAQ. */}
      {(settings.faqItems || []).some((item) => item.active) && (
        <motion.section {...revealMotion} data-aec-home-section="faq" style={sectionOrderStyle('faq')} hidden={settings.homeSectionVisibility?.faq === false} className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-7">
          <div className="rounded-3xl border border-white/10 bg-slate-950/70 p-6 sm:p-9">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">{lang === 'bn' ? 'সাধারণ জিজ্ঞাসা' : 'Frequently Asked Questions'}</h2>
            <div className="mt-5 grid gap-3">
              {(settings.faqItems || []).filter((item) => item.active).slice().sort((a, b) => a.order - b.order).map((item) => (
                <details key={item.id} className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <summary className="cursor-pointer list-none font-bold text-white">{lang === 'bn' ? item.questionBn : item.questionEn}</summary>
                  <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-300">{lang === 'bn' ? item.answerBn : item.answerEn}</p>
                </details>
              ))}
            </div>
          </div>
        </motion.section>
      )}

      {/* SECTION 11: ADMISSION CTA BANNER + PWA INSTALL */}
      {safeAdmissionBanner.enabled !== false && Boolean(safeAdmissionBanner.headlineEn?.trim()) && (
        <motion.section {...revealMotion} data-aec-home-section="admission" style={sectionOrderStyle('admission')} hidden={settings.homeSectionVisibility?.admission === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <div className="rounded-3xl bg-gradient-to-r from-[#0B2D1F] via-[#0B1730] to-[#261115] border border-emerald-400/20 p-6 sm:p-10 flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="max-w-xl">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-bold text-emerald-300 mb-3">
                {lang === 'bn' ? safeAdmissionBanner.badgeBn : safeAdmissionBanner.badgeEn}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {lang === 'bn' ? safeAdmissionBanner.headlineBn : safeAdmissionBanner.headlineEn}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200">
                {lang === 'bn' ? safeAdmissionBanner.subBn : safeAdmissionBanner.subEn}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <BobbingEnrollButton
                  label={lang === 'bn' ? safeAdmissionBanner.ctaBn : safeAdmissionBanner.ctaEn}
                  onClick={onOpenEnrollCatalog}
                  accentColor={primaryAccent}
                  animated={animationsEnabled}
                />
              </div>
            </div>
            {safeAdmissionBanner.imageUrl && isSafeImageSrc(safeAdmissionBanner.imageUrl) && (
              <img
                src={resolveCdnImageUrl(safeAdmissionBanner.imageUrl, cdnBaseUrl)}
                alt={lang === 'bn' ? safeAdmissionBanner.headlineBn : safeAdmissionBanner.headlineEn}
                referrerPolicy="no-referrer"
                className="w-full lg:w-80 aspect-[16/10] rounded-2xl object-cover border border-white/15 shadow-2xl"
              />
            )}
          </div>
        </motion.section>
      )}

      {/* Dedicated mobile learning app showcase, inspired by modern EdTech app sections. */}
      {settings.appSettings?.appEnabled !== false && settings.homeSectionVisibility?.['app-showcase'] !== false && (
        <motion.section
          {...revealMotion}
          data-testid="home-mobile-app-showcase"
          data-aec-home-section="app-showcase"
          style={sectionOrderStyle('app-showcase')}
          className="relative mx-auto w-full max-w-7xl overflow-hidden px-4 py-7 sm:px-6 sm:py-10"
        >
          <div className="relative isolate overflow-hidden rounded-[2rem] border border-orange-300/20 bg-[linear-gradient(115deg,#17100d_0%,#101827_48%,#081b20_100%)] p-5 shadow-[0_24px_80px_rgba(0,0,0,.38)] sm:p-8 lg:p-10">
            <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr]">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full border border-orange-300/30 bg-orange-400/10 px-3 py-1 text-[11px] font-extrabold tracking-wide text-orange-200">
                  <Smartphone className="h-3.5 w-3.5" />
                  {lang === 'bn' ? 'AEC LEARNING APP' : 'AEC LEARNING APP'}
                </span>
                <h2 className="mt-4 max-w-2xl text-2xl font-black leading-tight text-white sm:text-3xl lg:text-4xl">
                  {lang === 'bn' ? 'আপনার শেখার ক্লাস থাকুক সবসময় হাতের মুঠোয়' : 'Keep your learning journey right in your pocket'}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-7 text-slate-300 sm:text-base">
                  {lang === 'bn'
                    ? 'লাইভ ক্লাস, রেকর্ডেড লেসন, কুইজ ও শেখার অগ্রগতি—এক জায়গায়। মোবাইল বা কম্পিউটারে অ্যাপ ইনস্টল করে সহজে ফিরে আসুন আপনার ক্লাসে।'
                    : 'Live classes, recorded lessons, practice quizzes and learning progress in one place. Install the app on your phone or computer and get back to class faster.'}
                </p>
                <div className="mt-6 grid max-w-xl grid-cols-2 gap-3">
                  {[
                    { icon: Radio, bn: 'লাইভ ক্লাস', en: 'Live classes' },
                    { icon: Video, bn: 'রেকর্ডেড লেসন', en: 'Recorded lessons' },
                    { icon: ClipboardCheck, bn: 'কুইজ ও প্র্যাকটিস', en: 'Quizzes & practice' },
                    { icon: Smartphone, bn: 'হোম স্ক্রিন থেকে দ্রুত ক্লাসে প্রবেশ', en: 'Quick access from your home screen' },
                  ].map((feature) => (
                    <div key={feature.en} className="flex min-h-[66px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.055] px-3 py-3 backdrop-blur-md">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-300/20 bg-orange-400/10 text-orange-200"><feature.icon className="h-4 w-4" /></span>
                      <span className="text-xs font-bold leading-5 text-slate-100 sm:text-sm">{lang === 'bn' ? feature.bn : feature.en}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="relative mx-auto w-full max-w-[390px]">
                <div aria-hidden="true" className="absolute inset-x-8 -inset-y-5 rounded-[3rem] bg-gradient-to-br from-orange-500/20 via-transparent to-cyan-400/20 blur-2xl" />
                <div className="relative mx-auto max-w-[310px] rounded-[2.6rem] border border-white/20 bg-[#080d17] p-2 shadow-[0_28px_80px_rgba(0,0,0,.6)] ring-1 ring-white/10">
                  <div className="overflow-hidden rounded-[2.1rem] border border-white/10 bg-[radial-gradient(ellipse_at_top,#26334b_0%,#111827_50%,#090d16_100%)] px-4 pb-5 pt-7">
                    <div className="mx-auto mb-5 h-1.5 w-16 rounded-full bg-white/20" />
                    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-amber-500 text-slate-950"><GraduationCap className="h-6 w-6" /></div>
                      <div className="min-w-0"><p className="truncate text-sm font-extrabold text-white">{settings.appSettings?.appName || settings.brandName || "Alom's English Center"}</p><p className="mt-0.5 text-[10px] text-slate-300">{lang === 'bn' ? (settings.appSettings?.appTaglineBn || 'শিখুন, অনুশীলন করুন, এগিয়ে যান') : (settings.appSettings?.appTaglineEn || 'Learn, practise and progress')}</p></div>
                    </div>
                    <div className="mt-4 rounded-2xl border border-orange-300/20 bg-gradient-to-br from-orange-500/20 to-amber-400/5 p-4">
                      <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-orange-200">{lang === 'bn' ? 'অ্যাপ প্রিভিউ' : 'APP PREVIEW'}</span><span className="text-[10px] font-bold text-cyan-200">LEARNING</span></div>
                      <p className="mt-3 text-base font-extrabold text-white">{lang === 'bn' ? 'Spoken English Practice' : 'Spoken English Practice'}</p>
                      <p className="mt-1 text-[10px] text-slate-300">{lang === 'bn' ? 'আপনার শেখার ড্যাশবোর্ডের একটি নমুনা' : 'A preview of your learning dashboard'}</p>
                      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-2/3 rounded-full bg-gradient-to-r from-orange-400 to-amber-300" /></div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3"><BookOpen className="h-4 w-4 text-cyan-300" /><p className="mt-2 text-[10px] font-bold text-white">{lang === 'bn' ? 'আমার কোর্স' : 'My courses'}</p></div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3"><ClipboardCheck className="h-4 w-4 text-orange-300" /><p className="mt-2 text-[10px] font-bold text-white">{lang === 'bn' ? 'প্র্যাকটিস' : 'Practice'}</p></div>
                    </div>
                    <p className="mt-4 text-center text-[9px] font-semibold tracking-wide text-slate-400">ALOM'S ENGLISH CENTER · LEARN EVERY DAY</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="relative mt-7 border-t border-white/10 pt-5 sm:mt-8 sm:flex sm:items-center sm:justify-between">
              <p className="mb-4 text-xs leading-6 text-slate-300 sm:mb-0">{lang === 'bn' ? 'Android, iPhone ও ডেস্কটপে সমর্থিত ব্রাউজার থেকে ইনস্টল করুন।' : 'Install from a supported browser on Android, iPhone or desktop.'}</p>
              <div className="sm:min-w-[320px]"><PWAInstallButton variant="banner" lang={lang} /></div>
            </div>
          </div>
        </motion.section>
      )}

      {/* Editorial learning-journey strip — selected highlights only, not the complete Admin gallery. */}
      {photoStory.enabled && homepagePhotoStoryImages.length > 0 && (
        <motion.section
          {...revealMotion}
          data-testid="home-photo-story-carousel"
          data-aec-home-section="photoStoryCarousel"
          style={sectionOrderStyle('photoStoryCarousel')}
          hidden={settings.homeSectionVisibility?.photoStoryCarousel === false}
          className="w-full overflow-hidden bg-black py-10 sm:py-16"
        >
          <div className="mx-auto mb-7 flex max-w-6xl items-center justify-center gap-3 px-4 text-center sm:mb-9">
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-white/25"><GraduationCap className="h-5 w-5" /></span>
            <h2 className="max-w-4xl text-2xl font-bold leading-[1.2] sm:text-3xl lg:text-[40px]" style={{ backgroundImage: 'linear-gradient(261.87deg, #1587d8 2.84%, #fb3ff4 22.41%, #ffffff 81%)', backgroundClip: 'text', WebkitBackgroundClip: 'text', color: 'transparent' }}>
              {lang === 'bn' ? photoStory.headingBn : photoStory.headingEn}
            </h2>
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-white/25"><GraduationCap className="h-5 w-5" /></span>
          </div>

          <div className="space-y-4">
            {[homepagePhotoStoryImages, [...homepagePhotoStoryImages].reverse()].map((rowImages, rowIndex) => (
              <div key={rowIndex} className="group relative overflow-hidden">
                <motion.div
                  className="flex w-max gap-4 px-2"
                  animate={prefersReducedMotion || !animationsEnabled ? undefined : { x: ['0%', '-50%'] }}
                  transition={prefersReducedMotion || !animationsEnabled ? undefined : { duration: Math.max(24, Number(photoStory.speedSeconds || 5) * 7), repeat: Infinity, ease: 'linear' }}
                >
                  {[...rowImages, ...rowImages].map((photo, index) => (
                    <article key={`${rowIndex}-${photo.id}-${index}`} className="relative w-[min(76vw,340px)] shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#0e0e12] shadow-[0_18px_48px_rgba(0,0,0,.42)] sm:w-[360px]">
                      <img
                        src={resolvePhotoStoryImageUrl(photo.url)}
                        alt={lang === 'bn' ? photo.altBn : photo.altEn}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="block aspect-[16/10] w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]"
                      />
                      {(photo.captionBn || photo.captionEn || photo.category) && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-4 pt-10">
                          {photo.category && <span className="mb-1 inline-flex rounded-full border border-orange-300/30 bg-orange-500/15 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-orange-100">{photo.category}</span>}
                          {(lang === 'bn' ? photo.captionBn : photo.captionEn) && <p className="line-clamp-2 text-sm font-bold leading-6 text-white">{lang === 'bn' ? photo.captionBn : photo.captionEn}</p>}
                        </div>
                      )}
                    </article>
                  ))}
                </motion.div>
              </div>
            ))}
          </div>

          <div className="mt-7 flex justify-center px-4">
            <button type="button" onClick={() => onNavigateView?.('activities')} className="inline-flex items-center gap-2 rounded-full border border-orange-300/30 bg-orange-500/10 px-5 py-2.5 text-xs font-extrabold text-orange-100 shadow-lg shadow-orange-950/20 transition hover:border-orange-200/50 hover:bg-orange-500/20">
              {lang === 'bn' ? 'সব কার্যক্রম ও অর্জন দেখুন' : 'Explore all activities & achievements'} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.section>
      )}

      {(settings.customHomepageSections || []).filter(section => section.active).slice().sort((a, b) => homeSectionOrder.indexOf(`custom:${a.id}`) - homeSectionOrder.indexOf(`custom:${b.id}`)).map((section) => (
        <motion.section {...revealMotion} key={section.id} data-aec-home-section={`custom:${section.id}`} style={sectionOrderStyle(`custom:${section.id}`)} className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5">
          <div className={`aec-custom-home-section rounded-3xl border p-6 sm:p-9 shadow-xl ${section.glowEnabled === false ? "" : "aec-custom-home-section--glow"} ${section.hoverLightEnabled === false ? "" : "aec-custom-home-section--hover"}`} style={{ backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(section.backgroundColor || "") ? section.backgroundColor : "#10243A", borderColor: /^#[0-9A-Fa-f]{6}$/.test(section.borderColor || "") ? section.borderColor : "#34D399", "--aec-section-border": /^#[0-9A-Fa-f]{6}$/.test(section.borderColor || "") ? section.borderColor : "#34D399" } as CSSProperties}>
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl sm:text-3xl font-extrabold">{lang === "bn" ? section.titleBn : section.titleEn}</h2>
                {(lang === "bn" ? section.descriptionBn : section.descriptionEn) && <p className="mt-3 text-sm leading-7 text-slate-200 whitespace-pre-line">{lang === "bn" ? section.descriptionBn : section.descriptionEn}</p>}
              </div>
              {section.imageUrl && isSafeImageSrc(section.imageUrl) && <img src={resolveCdnImageUrl(section.imageUrl, cdnBaseUrl)} alt={lang === "bn" ? section.titleBn : section.titleEn} loading="lazy" referrerPolicy="no-referrer" className="w-full md:w-72 aspect-[16/10] rounded-2xl object-cover border border-white/10" />}
            </div>
          </div>
        </motion.section>
      ))}

      {/* SECTION 12: BOOK STORE — dedicated entry to the full storefront. */}
      <motion.section {...revealMotion}
        data-testid="home-book-store"
        data-aec-home-section="store"
        style={sectionOrderStyle('store')}
        hidden={settings.homeSectionVisibility?.store === false}
        className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-7 sm:py-10"
      >
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-[#090D17] p-6 sm:p-9 shadow-[0_22px_70px_rgba(0,0,0,0.38)]">
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] [background-size:34px_34px]" />
          <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-orange-300/25 bg-orange-400/10 px-3 py-1 text-[11px] font-extrabold tracking-wide text-orange-200">
                <BookOpen className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'AEC BOOK STORE' : 'AEC BOOK STORE'}
              </span>
              <h2 className="mt-3 text-2xl font-black leading-tight text-white sm:text-3xl">
                {lang === 'bn' ? copy.storeHeadingBn : copy.storeHeadingEn}
              </h2>
              <p className="mt-2 text-sm leading-7 text-slate-300">
                {lang === 'bn'
                  ? copy.storeSubBn
                  : copy.storeSubEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView?.('landing-store')}
              className="relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-6 py-3 text-sm font-extrabold text-[#170b04] shadow-lg shadow-orange-950/30 transition hover:-translate-y-1 hover:shadow-orange-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-orange-300"
            >
              {lang === 'bn' ? copy.storeCtaBn : copy.storeCtaEn}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.section>

      {/* FREE TRIAL BOOKING MODAL */}
      {trialModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[#0B1221] border border-white/15 rounded-2xl max-w-md w-full p-6 text-white space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-extrabold">
                {lang === 'bn' ? 'ফ্রি ডেমো ক্লাস বুক করুন' : 'Book a Free Trial Class'}
              </h3>
              <button
                type="button"
                aria-label="Close trial modal"
                onClick={closeTrial}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {trialSubmitted ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-emerald-300">
                  {lang === 'bn'
                    ? 'ফ্রি ক্লাস রেজিস্ট্রেশন সম্পন্ন হয়েছে!'
                    : 'Free Trial Registration Confirmed!'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleTrialSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}
                  </label>
                  <input
                    required
                    value={trialForm.name}
                    onChange={(e) => setTrialForm({ ...trialForm, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                  </label>
                  <input
                    required
                    type="tel"
                    value={trialForm.phone}
                    onChange={(e) => setTrialForm({ ...trialForm, phone: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/15 text-white font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">Track</label>
                    <select
                      value={trialForm.track}
                      onChange={(e) => setTrialForm({ ...trialForm, track: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/15 text-white"
                    >
                      <option value="IELTS Mastery">IELTS Mastery</option>
                      <option value="Spoken English">Spoken English</option>
                      <option value="HSC/SSC Academic">HSC/SSC Academic</option>
                      <option value="Kids English">Kids English</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Campus</label>
                    <select
                      required
                      value={trialForm.branch}
                      onChange={(e) => setTrialForm({ ...trialForm, branch: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/15 text-white"
                    >
                      <option value="" disabled>{lang === 'bn' ? 'ক্যাম্পাস নির্বাচন করুন' : 'Select a campus'}</option>
                      {campuses.map((c) => (
                        <option key={c.id} value={c.nameEn}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={trialBusy}
                  className="w-full py-2.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  {trialBusy
                    ? lang === 'bn'
                      ? 'জমা হচ্ছে...'
                      : 'Submitting...'
                    : lang === 'bn'
                      ? 'ফ্রি ক্লাস কনফার্ম করুন'
                      : 'Confirm Free Trial'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
