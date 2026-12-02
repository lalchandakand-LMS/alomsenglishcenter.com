import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  MapPin,
  PlayCircle,
  Radio,
  X,
} from 'lucide-react';
import type {
  AppView,
  BranchManagerProfile,
  Course,
  CourseCategory,
  Enrollment,
  SiteSettings,
  StudyResourceTab,
  UserProfile,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { apiClient } from '../lib/apiClient';
import { AnimatedCounter } from './AnimatedCounter';
import { CourseCard } from './CourseCard';
import { BobbingEnrollButton, SpotlightSurface } from './SpotlightSurface';
import { CornerSparkles } from './CosmicStarfieldCanvas';
import { PWAInstallButton } from './PWAInstallButton';
import { toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import {
  filterActiveStorefrontBranches,
  getVisiblePortalLinksForUser,
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  normalizeHexColor,
  resolveCdnImageUrl,
  STUDY_RESOURCE_TABS,
} from '../utils/lmsLogic';

interface HomeShowcaseSectionsProps {
  courses: Course[];
  enrollments: Enrollment[];
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  user?: UserProfile | null;
  selectedCategory: CourseCategory | string;
  onSelectCategory: (cat: CourseCategory | string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCourse: (course: Course) => void;
  onExploreCourses: () => void;
  onOpenEnrollCatalog: () => void;
  onNavigateView?: (view: AppView) => void;
  trialModalOpen?: boolean;
  onOpenTrialModal?: () => void;
  onCloseTrialModal?: () => void;
  lang: AppLanguage;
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
  user = null,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenCourse,
  onExploreCourses,
  onOpenEnrollCatalog,
  onNavigateView,
  trialModalOpen: controlledTrialOpen,
  onOpenTrialModal,
  onCloseTrialModal,
  lang,
}: HomeShowcaseSectionsProps) {
  const [resourceTab, setResourceTab] = useState<StudyResourceTab>('IELTS Mock Tests');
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
    branch: 'Uttara Campus',
  });
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialSubmitted, setTrialSubmitted] = useState(false);

  const [highlightPage, setHighlightPage] = useState(0);
  const [mentorIdx, setMentorIdx] = useState(0);
  const [testimonialIdx, setTestimonialIdx] = useState(0);

  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;

  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(settings.themeColors || {}),
  };
  const primaryAccent = normalizeHexColor(theme.primaryAccent, '#1CAB55');
  const pageBg = normalizeHexColor(theme.pageBg, '#000000');
  const centersBg = normalizeHexColor(theme.centersBg, '#070B12');
  const centersGlow = normalizeHexColor(theme.centersGlow, '#10B981');
  const catalogBg = normalizeHexColor(theme.catalogBg, '#060E09');
  const catalogGlow = normalizeHexColor(theme.catalogGlow, '#059669');
  const onlineBg = normalizeHexColor(theme.onlineSectionBg, '#071936');
  const onlineAccent = normalizeHexColor(theme.onlineAccent, '#38BDF8');
  const offlineBg = normalizeHexColor(theme.offlineSectionBg, '#08121B');
  const offlineAccent = normalizeHexColor(theme.offlineAccent, '#38BDF8');
  const footerBg = normalizeHexColor(theme.footerBg, '#000000');
  const spotlightColor = normalizeHexColor(theme.spotlightColor, primaryAccent);
  const spotlightEnabled = theme.spotlightEnabled !== false;
  const colorfulBorderEnabled = theme.colorfulBorderEnabled !== false;
  const animationsEnabled = theme.animationsEnabled !== false;

  const copy = {
    ...SEED_SITE_SETTINGS.sectionCopy!,
    ...(settings.sectionCopy || {}),
  };
  const stats = {
    ...SEED_SITE_SETTINGS.statsCounters!,
    ...(settings.statsCounters || {}),
  };

  const campuses = filterActiveStorefrontBranches(
    settings.campuses || SEED_SITE_SETTINGS.campuses!,
    branchManagers
  );
  const offlinePrograms = settings.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms!;
  const onlineFeatures = settings.onlineFeatures || SEED_SITE_SETTINGS.onlineFeatures!;
  const offlineHighlights = settings.offlineHighlights || SEED_SITE_SETTINGS.offlineHighlights!;
  const studyResources = settings.studyResources || SEED_SITE_SETTINGS.studyResources!;
  const admissionBanner = {
    ...SEED_SITE_SETTINGS.admissionBanner!,
    ...(settings.admissionBanner || {}),
  };
  const testimonials = settings.testimonials || SEED_SITE_SETTINGS.testimonials!;
  const activeTeachers = (settings.teachers || SEED_SITE_SETTINGS.teachers || []).filter((t) => t.active);
  const carouselAutoplay = settings.carouselSettings?.autoplay !== false;
  const carouselInterval = Math.max(2500, Number(settings.carouselSettings?.intervalMs || 4500));

  useEffect(() => {
    if (!carouselAutoplay || !animationsEnabled) return;
    const timer = window.setInterval(() => {
      if (testimonials.length > 1) {
        setTestimonialIdx((prev) => (prev + 1) % testimonials.length);
      }
      if (activeTeachers.length > 4) {
        setMentorIdx((prev) => (prev + 1) % activeTeachers.length);
      }
    }, carouselInterval);
    return () => window.clearInterval(timer);
  }, [carouselAutoplay, animationsEnabled, carouselInterval, testimonials.length, activeTeachers.length]);

  const dynamicCategories = (settings.categories || SEED_SITE_SETTINGS.categories!)
    .filter((c) => c.active)
    .sort((a, b) => a.order - b.order);

  const categoryFilterList: Array<{ slug: CourseCategory | string; label: string }> = [
    { slug: 'All', label: lang === 'bn' ? 'সকল কোর্স' : 'All Courses' },
    ...dynamicCategories.map((c) => ({
      slug: c.slug,
      label: lang === 'bn' ? c.nameBn : c.nameEn,
    })),
  ];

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
    <div style={{ backgroundColor: pageBg }} className="text-white">
      {/* SECTION 2: OFFLINE BRANCHES & PROGRAMS */}
      <section hidden={settings.homeSectionVisibility?.branches === false} className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6">
        <SpotlightSurface
          spotlightColor={centersGlow}
          intensityAlpha={0.22}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          style={{
            backgroundColor: centersBg,
            backgroundImage: `radial-gradient(circle at 88% 82%, ${centersGlow}80, transparent 52%), radial-gradient(circle at 10% 10%, rgba(255,255,255,0.03), transparent 40%)`,
          }}
          className="relative rounded-3xl border border-white/10 p-6 sm:p-10 overflow-hidden shadow-2xl"
        >
          <CornerSparkles color="emerald" />
          <div className="relative z-10 text-center max-w-3xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {lang === 'bn' ? copy.centerHeadingBn : copy.centerHeadingEn}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-300">
              {lang === 'bn' ? copy.centerSubBn : copy.centerSubEn}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {campuses.map((camp) => (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => {
                    setTrialForm((prev) => ({
                      ...prev,
                      branch: lang === 'bn' ? camp.nameBn : camp.nameEn,
                    }));
                    openTrial();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>{lang === 'bn' ? camp.nameBn : camp.nameEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="relative z-10 mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            {offlinePrograms.map((prog, idx) => (
              <SpotlightSurface
                key={prog.id}
                spotlightColor={primaryAccent}
                intensityAlpha={0.22}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-[#110C0E]/90 border border-white/10 p-5 flex items-center justify-between gap-4 hover:border-rose-400/40 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500/20 to-amber-500/20 border border-white/10 flex items-center justify-center shrink-0">
                    {idx % 3 === 0 ? (
                      <Building2 className="w-6 h-6 text-emerald-400" />
                    ) : idx % 3 === 1 ? (
                      <GraduationCap className="w-6 h-6 text-amber-400" />
                    ) : (
                      <Briefcase className="w-6 h-6 text-rose-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      {prog.category}
                    </span>
                    <h3 className="text-sm font-bold text-white leading-snug mt-0.5">
                      {lang === 'bn' ? prog.titleBn : prog.titleEn}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {lang === 'bn' ? prog.audienceBn : prog.audienceEn}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openTrial}
                  aria-label={lang === 'bn' ? prog.titleBn : prog.titleEn}
                  className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-[#1CAB55] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </SpotlightSurface>
            ))}
          </div>

          <div className="relative z-10 mt-7 flex justify-center">
            <BobbingEnrollButton
              label={lang === 'bn' ? copy.centerCtaBn : copy.centerCtaEn}
              onClick={openTrial}
              accentColor={primaryAccent}
              animated={animationsEnabled}
              testId="book-free-trial-btn"
            />
          </div>
        </SpotlightSurface>
      </section>

      {/* SECTION 3: COURSE CATALOG WITH LIVE SEARCH & TRACK FILTERS */}
      <section hidden={settings.homeSectionVisibility?.catalog === false} id="course-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SpotlightSurface
          spotlightColor={catalogGlow}
          intensityAlpha={0.22}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          style={{
            backgroundColor: catalogBg,
            backgroundImage: `radial-gradient(circle at 12% 15%, ${catalogGlow}45, transparent 48%), radial-gradient(circle at 90% 90%, rgba(16,185,129,0.12), transparent 50%)`,
          }}
          className="relative rounded-3xl border border-white/10 p-6 sm:p-10 shadow-2xl overflow-hidden"
        >
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {lang === 'bn' ? copy.catalogHeadingBn : copy.catalogHeadingEn}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-300">
              {lang === 'bn' ? copy.catalogSubBn : copy.catalogSubEn}
            </p>
          </div>

          <div className="mt-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
              {categoryFilterList.map((cat) => {
                const active = selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => onSelectCategory(cat.slug)}
                    style={
                      active
                        ? { backgroundColor: primaryAccent, borderColor: primaryAccent }
                        : undefined
                    }
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'bg-white/[0.04] border-white/15 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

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

          <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
      </section>

      {/* SECTION 4: ONLINE LEARNING BENEFITS */}
      <section hidden={settings.homeSectionVisibility?.online === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-white/10 bg-[#070B12] overflow-hidden shadow-2xl">
          <div
            style={{
              backgroundImage: `linear-gradient(135deg, ${onlineBg}, #070B12 75%)`,
            }}
            className="p-6 sm:p-10 text-center"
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
                spotlightColor={onlineAccent}
                intensityAlpha={0.2}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-[#0D131D] border border-white/10 p-5 flex flex-col justify-between gap-4"
              >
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
      </section>

      {/* SECTION 5: OFFLINE CAMPUS LEARNING EXPERIENCE (Animated + Carousel + Spotlight) */}
      <section hidden={settings.homeSectionVisibility?.offline === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SpotlightSurface
          spotlightColor={offlineAccent}
          intensityAlpha={0.16}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          className="rounded-3xl border border-white/10 bg-[#0A0708] overflow-hidden shadow-2xl relative"
        >
          <CornerSparkles color={offlineAccent} size={42} />
          <div
            style={{
              backgroundImage: `linear-gradient(135deg, ${offlineBg}, #0A0708 75%)`,
            }}
            className="p-6 sm:p-10 text-center relative"
          >
            <motion.h2
              initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              style={{ color: offlineAccent }}
              className="text-2xl sm:text-3xl font-extrabold tracking-tight"
            >
              {lang === 'bn' ? copy.offlineHeadingBn : copy.offlineHeadingEn}
            </motion.h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-200 max-w-2xl mx-auto">
              {lang === 'bn' ? copy.offlineSubBn : copy.offlineSubEn}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {(offlineHighlights.length > 3
                ? [0, 1, 2].map((offset) => offlineHighlights[(highlightPage + offset) % offlineHighlights.length])
                : offlineHighlights
              ).map((item, idx) => (
                <motion.div
                  key={`${item.id}-${highlightPage}`}
                  initial={animationsEnabled ? { opacity: 0, y: 14 } : false}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.35, delay: idx * 0.06 }}
                  whileHover={animationsEnabled ? { y: -4 } : undefined}
                >
                  <SpotlightSurface
                    spotlightColor={offlineAccent}
                    intensityAlpha={0.24}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="h-full rounded-2xl bg-[#130C0E] border border-white/10 overflow-hidden flex flex-col justify-between hover:border-sky-400/50 transition-colors"
                  >
                    {item.imageUrl && isSafeImageSrc(item.imageUrl) && (
                      <div className="aspect-[16/9] bg-black overflow-hidden group">
                        <img
                          src={resolveCdnImageUrl(item.imageUrl, cdnBaseUrl)}
                          alt={lang === 'bn' ? item.titleBn : item.titleEn}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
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
                </motion.div>
              ))}
            </div>
            {offlineHighlights.length > 1 && (
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label="Previous highlight slide"
                  onClick={() =>
                    setHighlightPage(
                      (prev) => (prev - 1 + offlineHighlights.length) % offlineHighlights.length
                    )
                  }
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {offlineHighlights.map((h, i) => (
                    <button
                      key={h.id}
                      type="button"
                      aria-label={`Highlight ${i + 1}`}
                      onClick={() => setHighlightPage(i)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        highlightPage % offlineHighlights.length === i
                          ? 'w-6 bg-sky-400'
                          : 'w-1.5 bg-white/30'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Next highlight slide"
                  onClick={() => setHighlightPage((prev) => (prev + 1) % offlineHighlights.length)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </SpotlightSurface>
      </section>

      {/* SECTION 6: STUDY RESOURCE HUB & FREE PDFs (Animated + Spotlight + Hover Glow) */}
      <section hidden={settings.homeSectionVisibility?.resources === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SpotlightSurface
          spotlightColor={spotlightColor}
          intensityAlpha={0.14}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          className="rounded-3xl border border-white/10 bg-[#080B14] p-6 sm:p-10 relative overflow-hidden"
        >
          <CornerSparkles color="#34D399" size={44} />
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {lang === 'bn' ? copy.resourcesHeadingBn : copy.resourcesHeadingEn}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                {lang === 'bn' ? copy.resourcesSubBn : copy.resourcesSubEn}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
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
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all duration-200 cursor-pointer ${
                    resourceTab === tab
                      ? 'text-white shadow-lg shadow-emerald-500/20'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10 hover:border-emerald-400/40'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <motion.div
            key={resourceTab}
            initial={animationsEnabled ? { opacity: 0, y: 10 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {visibleResources.map((res, idx) => (
              <motion.div
                key={res.id}
                initial={animationsEnabled ? { opacity: 0, y: 10 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05 }}
                whileHover={animationsEnabled ? { y: -3 } : undefined}
              >
                <SpotlightSurface
                  spotlightColor="#34D399"
                  intensityAlpha={0.22}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="h-full rounded-2xl bg-[#0E1322] border border-white/10 p-5 flex items-start justify-between gap-3 transition-all duration-200 hover:border-emerald-400/50"
                >
                  <div className="min-w-0 flex gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/20 text-emerald-300 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                        {res.metaBadge}
                      </span>
                      <h3 className="mt-1.5 text-sm font-bold text-white leading-snug">
                        {lang === 'bn' ? res.titleBn : res.titleEn}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {lang === 'bn' ? res.descBn : res.descEn}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory(res.category);
                      onExploreCourses();
                    }}
                    aria-label={lang === 'bn' ? res.titleBn : res.titleEn}
                    className="p-2 rounded-lg bg-white/10 hover:bg-[#1CAB55] text-white shrink-0 transition-colors cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </SpotlightSurface>
              </motion.div>
            ))}
          </motion.div>
        </SpotlightSurface>
      </section>

      {/* SECTION 7: FACULTY MENTOR SHOWCASE (Carousel + Spotlight + Instructors Landing CTA) */}
      {activeTeachers.length > 0 && (
        <section hidden={settings.homeSectionVisibility?.teachers === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <SpotlightSurface
            spotlightColor="#38BDF8"
            intensityAlpha={0.16}
            enabled={spotlightEnabled}
            colorfulBorder={colorfulBorderEnabled}
            className="rounded-3xl border border-white/10 bg-[#0A0D18] p-6 sm:p-10 relative overflow-hidden"
          >
            <CornerSparkles color="#38BDF8" size={44} />
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">
                  {lang === 'bn' ? copy.teachersHeadingBn : copy.teachersHeadingEn}
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                  {lang === 'bn' ? copy.teachersSubBn : copy.teachersSubEn}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeTeachers.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous instructor"
                      onClick={() =>
                        setMentorIdx((prev) => (prev - 1 + activeTeachers.length) % activeTeachers.length)
                      }
                      className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next instructor"
                      onClick={() => setMentorIdx((prev) => (prev + 1) % activeTeachers.length)}
                      className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
                {onNavigateView && (
                  <button
                    type="button"
                    onClick={() => onNavigateView('landing-instructors')}
                    className="h-9 px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-xs font-extrabold text-sky-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{lang === 'bn' ? 'সকল মেন্টর' : 'All Instructors'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(activeTeachers.length > 4
                ? [0, 1, 2, 3].map((offset) => activeTeachers[(mentorIdx + offset) % activeTeachers.length])
                : activeTeachers
              ).map((teacher, idx) => (
                <motion.div
                  key={`${teacher.id}-${mentorIdx}`}
                  initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                  whileHover={animationsEnabled ? { y: -5, scale: 1.02 } : undefined}
                >
                  <SpotlightSurface
                    spotlightColor={idx % 2 === 0 ? '#10B981' : '#38BDF8'}
                    intensityAlpha={0.24}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="h-full rounded-2xl bg-[#101628] border border-white/10 p-5 text-center space-y-2.5 transition-all duration-300 hover:border-emerald-400/50"
                  >
                    {(() => {
                      const avatarSrc = resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl);
                      return avatarSrc && isSafeImageSrc(avatarSrc) ? (
                        <img
                          src={avatarSrc}
                          alt={teacher.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-emerald-400/50 shadow-lg"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500 to-sky-600 text-white text-xl font-extrabold flex items-center justify-center mx-auto border-2 border-emerald-400/50 shadow-lg">
                          {(teacher.name || 'M').trim().slice(0, 2).toUpperCase()}
                        </div>
                      );
                    })()}
                    <p className="text-sm font-extrabold text-white">{teacher.name}</p>
                    <p className="text-xs font-semibold text-emerald-400">{teacher.specialty}</p>
                    <p className="text-[11px] text-slate-400">{teacher.title}</p>
                    <p className="text-[10px] font-mono text-amber-300">
                      ★ {teacher.rating.toFixed(1)} · {toLocalizedDigits(teacher.studentsCount.toLocaleString('en-US'), lang)}+ {lang === 'bn' ? 'শিক্ষার্থী' : 'students'}
                    </p>
                  </SpotlightSurface>
                </motion.div>
              ))}
            </div>
          </SpotlightSurface>
        </section>
      )}

      {/* SECTION 8: IMPACT ANIMATED COUNTERS (Real Counting for All 4 Metrics) */}
      <section hidden={settings.homeSectionVisibility?.stats === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SpotlightSurface
          spotlightColor="#F59E0B"
          intensityAlpha={0.16}
          enabled={spotlightEnabled}
          colorfulBorder={colorfulBorderEnabled}
          className="rounded-3xl border border-white/10 bg-gradient-to-r from-[#081226] via-[#0A1830] to-[#081226] p-6 sm:p-10 relative overflow-hidden"
        >
          <CornerSparkles color="#F59E0B" size={44} />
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
            <motion.div whileHover={animationsEnabled ? { y: -4 } : undefined}>
              <SpotlightSurface
                spotlightColor="#10B981"
                intensityAlpha={0.24}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5"
              >
                <p className="text-3xl font-extrabold font-mono text-emerald-400 tabular-nums">
                  <AnimatedCounter
                    value={stats.activeLearners}
                    suffix="+"
                    enabled={animationsEnabled}
                    lang={lang}
                  />
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-300">
                  {lang === 'bn' ? 'অ্যাক্টিভ শিক্ষার্থী' : 'Active Learners'}
                </p>
              </SpotlightSurface>
            </motion.div>
            <motion.div whileHover={animationsEnabled ? { y: -4 } : undefined}>
              <SpotlightSurface
                spotlightColor="#F59E0B"
                intensityAlpha={0.24}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5"
              >
                <p className="text-3xl font-extrabold font-mono text-amber-400 tabular-nums">
                  <AnimatedCounter
                    value={stats.ratingScore}
                    decimals={1}
                    enabled={animationsEnabled}
                    lang={lang}
                  />{' '}
                  / {toLocalizedDigits(5, lang)}
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-300">
                  {lang === 'bn' ? 'গড় শিক্ষার্থী রেটিং' : 'Average Rating'}
                </p>
              </SpotlightSurface>
            </motion.div>
            <motion.div whileHover={animationsEnabled ? { y: -4 } : undefined}>
              <SpotlightSurface
                spotlightColor="#38BDF8"
                intensityAlpha={0.24}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5"
              >
                <p className="text-3xl font-extrabold font-mono text-sky-400 tabular-nums">
                  <AnimatedCounter
                    value={stats.successRatePercent}
                    suffix="%"
                    enabled={animationsEnabled}
                    lang={lang}
                  />
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-300">
                  {lang === 'bn' ? 'সাফল্য ও বোর্ড A+ হার' : 'Success & Mastery Rate'}
                </p>
              </SpotlightSurface>
            </motion.div>
            <motion.div whileHover={animationsEnabled ? { y: -4 } : undefined}>
              <SpotlightSurface
                spotlightColor="#F43F5E"
                intensityAlpha={0.24}
                enabled={spotlightEnabled}
                colorfulBorder={colorfulBorderEnabled}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5"
              >
                <p className="text-3xl font-extrabold font-mono text-rose-400 tabular-nums">
                  <AnimatedCounter
                    value={stats.campusBranches}
                    suffix="+"
                    enabled={animationsEnabled}
                    lang={lang}
                  />
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-300">
                  {lang === 'bn' ? 'স্মার্ট ক্যাম্পাস ও লাইভ স্টুডিও' : 'Campuses & Live Studios'}
                </p>
              </SpotlightSurface>
            </motion.div>
          </div>
        </SpotlightSurface>
      </section>

      {/* SECTION 9: STUDENT & GUARDIAN TESTIMONIALS CAROUSEL */}
      {testimonials.length > 0 && (
        <section hidden={settings.homeSectionVisibility?.testimonials === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <h2 className="text-2xl font-extrabold">
              {lang === 'bn' ? 'শিক্ষার্থী ও অভিভাবকদের মতামত' : 'Student & Guardian Stories'}
            </h2>
            {testimonials.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={() =>
                    setTestimonialIdx((prev) => (prev - 1 + testimonials.length) % testimonials.length)
                  }
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {testimonials.map((t, i) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-label={`Story ${i + 1}`}
                      onClick={() => setTestimonialIdx(i)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        testimonialIdx === i ? 'w-6 bg-emerald-400' : 'w-1.5 bg-white/30'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={() => setTestimonialIdx((prev) => (prev + 1) % testimonials.length)}
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 inline-flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: Math.min(4, testimonials.length) }, (_, offset) => {
              const item = testimonials[(testimonialIdx + offset) % testimonials.length];
              return (
                <motion.div
                  key={`${item.id}-${testimonialIdx}`}
                  initial={animationsEnabled ? { opacity: 0, x: 18 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: offset * 0.04 }}
                  whileHover={animationsEnabled ? { y: -4 } : undefined}
                >
                  <SpotlightSurface
                    spotlightColor={offset % 2 === 0 ? '#10B981' : '#8B5CF6'}
                    intensityAlpha={0.22}
                    enabled={spotlightEnabled}
                    colorfulBorder={colorfulBorderEnabled}
                    className="h-full rounded-2xl bg-[#0D1221] border border-white/10 p-5 flex flex-col justify-between transition-all duration-300 hover:border-emerald-400/45"
                  >
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      &ldquo;{lang === 'bn' ? item.quoteBn : item.quoteEn}&rdquo;
                    </p>
                    <div className="mt-4 pt-3 border-t border-white/10">
                      <p className="text-xs font-bold text-white">
                        {lang === 'bn' ? item.nameBn : item.nameEn}
                      </p>
                      <p className="text-[11px] text-emerald-400">
                        {lang === 'bn' ? item.roleBn : item.roleEn}
                      </p>
                    </div>
                  </SpotlightSurface>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 10: NOTICE BOARD */}
      {(settings.notices || SEED_SITE_SETTINGS.notices || []).filter((n) => n.active).length > 0 && (
        <section hidden={settings.homeSectionVisibility?.notices === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <SpotlightSurface
            spotlightColor="#F59E0B"
            intensityAlpha={0.14}
            enabled={spotlightEnabled}
            colorfulBorder={colorfulBorderEnabled}
            className="rounded-3xl border border-white/10 bg-[#080B13] p-6 sm:p-8 relative overflow-hidden"
          >
            <CornerSparkles color="#F59E0B" size={40} />
            <h2 className="text-xl font-extrabold mb-4">
              {lang === 'bn' ? 'ক্যাম্পাস নোটিশ ও ব্যাচ আপডেট' : 'Campus Notice Board'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(settings.notices || SEED_SITE_SETTINGS.notices || [])
                .filter((n) => n.active)
                .slice(0, 6)
                .map((notice, idx) => (
                  <motion.div
                    key={notice.id}
                    whileHover={animationsEnabled ? { y: -3 } : undefined}
                  >
                    <SpotlightSurface
                      spotlightColor="#F59E0B"
                      intensityAlpha={0.2}
                      enabled={spotlightEnabled}
                      colorfulBorder={colorfulBorderEnabled}
                      className={`h-full rounded-2xl border bg-gradient-to-br p-4 text-xs transition-all duration-200 ${getNoticeGradient(idx)}`}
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
                    </SpotlightSurface>
                  </motion.div>
                ))}
            </div>
          </SpotlightSurface>
        </section>
      )}

      {/* SECTION 11: ADMISSION CTA BANNER + PWA INSTALL */}
      {admissionBanner.headlineEn && (
        <section hidden={settings.homeSectionVisibility?.admission === false} className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <SpotlightSurface
            spotlightColor={primaryAccent}
            intensityAlpha={0.22}
            enabled={spotlightEnabled}
            colorfulBorder={colorfulBorderEnabled}
            className="rounded-3xl bg-gradient-to-r from-[#0B2D1F] via-[#0B1730] to-[#261115] border border-emerald-400/25 p-6 sm:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 relative overflow-hidden"
          >
            <CornerSparkles color={primaryAccent} size={46} />
            <motion.div
              initial={animationsEnabled ? { opacity: 0, y: 12 } : false}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4 }}
              className="max-w-xl"
            >
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-bold text-emerald-300 mb-3">
                {lang === 'bn' ? admissionBanner.badgeBn : admissionBanner.badgeEn}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {lang === 'bn' ? admissionBanner.headlineBn : admissionBanner.headlineEn}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200">
                {lang === 'bn' ? admissionBanner.subBn : admissionBanner.subEn}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <BobbingEnrollButton
                  label={lang === 'bn' ? admissionBanner.ctaBn : admissionBanner.ctaEn}
                  onClick={onOpenEnrollCatalog}
                  accentColor={primaryAccent}
                  animated={animationsEnabled}
                />
                <PWAInstallButton variant="banner" lang={lang} />
              </div>
            </motion.div>
            {admissionBanner.imageUrl && isSafeImageSrc(admissionBanner.imageUrl) && (
              <motion.img
                whileHover={animationsEnabled ? { scale: 1.03 } : undefined}
                src={resolveCdnImageUrl(admissionBanner.imageUrl, cdnBaseUrl)}
                alt={lang === 'bn' ? admissionBanner.headlineBn : admissionBanner.headlineEn}
                referrerPolicy="no-referrer"
                className="w-full lg:w-80 aspect-[16/10] rounded-2xl object-cover border border-white/15 shadow-2xl"
              />
            )}
          </SpotlightSurface>
        </section>
      )}

      {/* SECTION 12: FOOTER (Admin CRUD Enabled & Role-Scoped Portals) */}
      {(() => {
        const footerCfg = settings.footerConfig || SEED_SITE_SETTINGS.footerConfig!;
        const companyLinks = (footerCfg.companyLinks || []).filter((l) => l.active);
        const othersLinks = (footerCfg.othersLinks || []).filter((l) => l.active);
        const visiblePortals = getVisiblePortalLinksForUser(user);
        const socials = footerCfg.socialLinks || {};

        return (
          <footer
            hidden={settings.homeSectionVisibility?.footer === false}
            style={{ backgroundColor: footerBg }}
            className="mt-10 border-t border-white/10 text-slate-300 py-12"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
              <div>
                <p className="text-base font-extrabold text-white">{settings.brandName}</p>
                <p className="mt-2 text-slate-400 leading-relaxed">
                  {lang === 'bn' ? copy.footerTaglineBn : copy.footerTaglineEn}
                </p>
                <p className="mt-3 font-mono text-emerald-400 font-bold">
                  Hotline: {settings.hotline}
                </p>
                {footerCfg.outsidePhone && (
                  <p className="mt-1 font-mono text-slate-400">Outside BD: {footerCfg.outsidePhone}</p>
                )}
                <p className="mt-1 text-slate-400">{settings.supportEmail}</p>
                {footerCfg.partnershipEmail && (
                  <p className="mt-1 text-slate-400">{footerCfg.partnershipEmail}</p>
                )}
                {footerCfg.showAppButtons && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {isSafeExternalHttpUrl(footerCfg.playStoreUrl) ? (
                      <a
                        href={footerCfg.playStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold text-white hover:border-emerald-400"
                      >
                        Google Play
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateView?.('landing-store')}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold text-white hover:border-emerald-400 cursor-pointer"
                      >
                        Google Play
                      </button>
                    )}
                    {isSafeExternalHttpUrl(footerCfg.appStoreUrl) ? (
                      <a
                        href={footerCfg.appStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold text-white hover:border-emerald-400"
                      >
                        App Store
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateView?.('landing-hsc')}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold text-white hover:border-emerald-400 cursor-pointer"
                      >
                        App Store
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <p className="text-sm font-bold text-white mb-3">
                  {lang === 'bn' ? footerCfg.companyTitleBn : footerCfg.companyTitleEn}
                </p>
                <ul className="space-y-2">
                  {companyLinks.map((lnk) => (
                    <li key={lnk.id}>
                      {lnk.targetView ? (
                        <button
                          type="button"
                          onClick={() => onNavigateView?.(lnk.targetView!)}
                          className="hover:text-emerald-400 cursor-pointer text-left"
                        >
                          {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                        </button>
                      ) : (
                        <a
                          href={isSafeExternalHttpUrl(lnk.href) ? lnk.href : '#course-catalog'}
                          target={isSafeExternalHttpUrl(lnk.href) ? '_blank' : undefined}
                          rel="noopener noreferrer"
                          className="hover:text-emerald-400"
                        >
                          {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-sm font-bold text-white mb-3">
                  {lang === 'bn' ? footerCfg.othersTitleBn : footerCfg.othersTitleEn}
                </p>
                <ul className="space-y-2">
                  {othersLinks.map((lnk) => (
                    <li key={lnk.id}>
                      {lnk.targetView ? (
                        <button
                          type="button"
                          onClick={() => onNavigateView?.(lnk.targetView!)}
                          className="hover:text-emerald-400 cursor-pointer text-left"
                        >
                          {lang === 'bn' ? lnk.labelBn : lnk.labelEn}
                        </button>
                      ) : (
                        <a
                          href={isSafeExternalHttpUrl(lnk.href) ? lnk.href : '#course-catalog'}
                          target={isSafeExternalHttpUrl(lnk.href) ? '_blank' : undefined}
                          rel="noopener noreferrer"
                          className="hover:text-emerald-400"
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
                        onClick={() => onNavigateView?.(p.view)}
                        className="text-emerald-400 hover:underline font-semibold cursor-pointer text-left"
                      >
                        {lang === 'bn' ? p.labelBn : p.labelEn}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-sm font-bold text-white mb-3">
                  {lang === 'bn' ? 'ক্যাম্পাস ও সোশ্যাল লিংক' : 'Campuses & Social'}
                </p>
                <div className="space-y-2 text-slate-400">
                  {campuses.slice(0, 4).map((c) => (
                    <p key={c.id}>
                      <span className="text-white font-semibold">
                        {lang === 'bn' ? c.nameBn : c.nameEn}:
                      </span>{' '}
                      {lang === 'bn' ? c.addressBn : c.addressEn}
                    </p>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    { key: 'facebook', label: 'FB', href: socials.facebook },
                    { key: 'youtube', label: 'YT', href: socials.youtube },
                    { key: 'instagram', label: 'IG', href: socials.instagram },
                    { key: 'linkedin', label: 'IN', href: socials.linkedin },
                    { key: 'tiktok', label: 'TT', href: socials.tiktok },
                  ]
                    .filter((s) => isSafeExternalHttpUrl(s.href))
                    .map((s) => (
                      <a
                        key={s.key}
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-emerald-600 text-white font-bold text-[10px]"
                      >
                        {s.label}
                      </a>
                    ))}
                </div>
              </div>
            </div>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-white/10 text-center text-[11px] text-slate-500">
              {lang === 'bn' ? copy.footerCopyrightBn : copy.footerCopyrightEn}
            </div>
          </footer>
        );
      })()}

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
                      value={trialForm.branch}
                      onChange={(e) => setTrialForm({ ...trialForm, branch: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-black/50 border border-white/15 text-white"
                    >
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
