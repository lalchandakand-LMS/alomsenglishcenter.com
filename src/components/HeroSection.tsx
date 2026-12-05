import {
  ArrowRight,
  Award,
  Baby,
  BookOpen,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Mic,
  PenLine,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { CourseCategory, HeroSliderItem, SiteSettings } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { CosmicStarfieldCanvas } from './CosmicStarfieldCanvas';
import { SunriseAnimation } from './SunriseAnimation';
import { BobbingEnrollButton, SpotlightSurface } from './SpotlightSurface';
import { UI_COPY, type AppLanguage } from '../i18n/translations';
import {
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  isSafeNavigationUrl,
  normalizeHexColor,
  resolveCdnImageUrl,
} from '../utils/lmsLogic';

interface HeroSectionProps {
  settings: SiteSettings;
  onSelectCategory: (category: CourseCategory | string) => void;
  onExploreCourses: () => void;
  onEnrollNow: () => void;
  onNavigateLink?: (linkUrl: string) => void;
  onNavigateCategory?: (categorySlug: string) => void;
  lang: AppLanguage;
}


export function HeroSection({
  settings,
  onSelectCategory,
  onExploreCourses,
  onEnrollNow,
  onNavigateLink,
  onNavigateCategory,
  lang,
}: HeroSectionProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const t = UI_COPY[lang].hero;

  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(settings.themeColors || {}),
  };
  const carouselCfg = {
    ...SEED_SITE_SETTINGS.carouselSettings,
    ...(settings.carouselSettings || {}),
  };

  const primaryAccent = normalizeHexColor(theme.primaryAccent, '#EA580C');
  const bannerFrom = normalizeHexColor(theme.bannerFrom, '#7C2D12');
  const bannerVia = normalizeHexColor(theme.bannerVia, '#C2410C');
  const heroGlowColor = normalizeHexColor(theme.heroGlowColor, '#F59E0B');
  const spotlightColor = normalizeHexColor(theme.spotlightColor, heroGlowColor);
  const spotlightEnabled = theme.spotlightEnabled !== false;
  const colorfulBorderEnabled = theme.colorfulBorderEnabled !== false;
  const heroLightSweepEnabled = theme.heroLightSweepEnabled !== false;
  const pageBg = normalizeHexColor(theme.pageBg, '#000000');
  const animationsEnabled = theme.animationsEnabled !== false;

  const activeSliders: HeroSliderItem[] = (
    settings.heroSliders && settings.heroSliders.length > 0
      ? settings.heroSliders
      : SEED_SITE_SETTINGS.heroSliders || []
  )
    .filter((s) => s.active)
    .sort((a, b) => a.order - b.order);

  useEffect(() => {
    if (activeSliders.length <= 1 || !animationsEnabled || !carouselCfg.autoplay) return;
    const ms = Math.min(15000, Math.max(2000, carouselCfg.intervalMs || 4500));
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeSliders.length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [activeSliders.length, animationsEnabled, carouselCfg.autoplay, carouselCfg.intervalMs]);

  useEffect(() => {
    if (slideIdx >= activeSliders.length) setSlideIdx(0);
  }, [activeSliders.length, slideIdx]);

  const currentSlide = activeSliders[slideIdx];
  const previousSlide = activeSliders.length > 1 ? activeSliders[(slideIdx - 1 + activeSliders.length) % activeSliders.length] : undefined;
  const nextSlide = activeSliders.length > 1 ? activeSliders[(slideIdx + 1) % activeSliders.length] : undefined;
  const sliderImageFit = carouselCfg.imageFit === 'cover' ? 'cover' : 'contain';
  // Keep the main banner uncropped by default; side previews remain optional and desktop-only.
  const configuredAnimationMode: string = carouselCfg.animationType || 'fade';
  const animationMode = configuredAnimationMode === 'slide' ? 'slide' : 'fade';
  const slideTransitionDuration = Math.min(1.6, Math.max(0.55, (carouselCfg.transitionDurationMs ?? 900) / 1000));

  const announcementText =
    lang === 'bn'
      ? settings.announcementTextBn?.trim() || t.defaultAnnouncement
      : settings.announcementText?.trim() || t.defaultAnnouncement;

  const announcementCta =
    lang === 'bn'
      ? settings.announcementCtaBn?.trim() || t.defaultAnnouncementCta
      : settings.announcementCta?.trim() || t.defaultAnnouncementCta;

  const headline =
    lang === 'bn'
      ? settings.heroHeadlineBn?.trim() || t.defaultHeadline
      : settings.heroHeadline?.trim() || t.defaultHeadline;

  const subheadline =
    lang === 'bn'
      ? settings.heroSubheadlineBn?.trim() || t.defaultSubheadline
      : settings.heroSubheadline?.trim() || t.defaultSubheadline;

  const exploreCta =
    lang === 'bn'
      ? settings.heroExploreCtaBn?.trim() || t.exploreCta
      : settings.heroExploreCtaEn?.trim() || t.exploreCta;

  const floatingEnrollLabel =
    lang === 'bn'
      ? settings.floatingEnrollBn?.trim() || 'এখন ভর্তি হোন'
      : settings.floatingEnrollEn?.trim() || 'Enroll Now';
  const showBobbingEnroll = settings.floatingEnrollActive !== false;

  // Keep the reference learning-path row to exactly six cards.
  const savedHeroTracks = settings.heroTracks?.length ? settings.heroTracks : (SEED_SITE_SETTINGS.heroTracks || []);
  const heroTrackCards = [
    { id: 'ht-ielts', category: 'IELTS', titleBn: 'IELTS ৮.০', titleEn: 'IELTS 8.0', badge: 'IELTS', code: 'IELTS 8.0', statusTagBn: 'ভর্তি চলছে', statusTagEn: 'Admission going on', colorFrom: '#38BDF8', colorTo: '#4F46E5', highlighted: true, icon: GraduationCap },
    { id: 'ht-spoken', category: 'Spoken English', titleBn: 'স্পোকেন ইংলিশ', titleEn: 'Spoken English', badge: 'SPOKEN 26', code: 'SPOKEN 26', statusTagBn: 'লাইভ ব্যাচ ওপেন', statusTagEn: 'Live batch open', colorFrom: '#38BDF8', colorTo: '#2563EB', highlighted: true, icon: Mic },
    { id: 'ht-academic', category: 'Academic (SSC/HSC)', titleBn: 'SSC / HSC', titleEn: 'SSC / HSC', badge: 'HSC/SSC 27', code: 'HSC/SSC 27', statusTagBn: 'অনলাইন ব্যাচ ওপেন', statusTagEn: 'Online batch open', colorFrom: '#60A5FA', colorTo: '#3B82F6', highlighted: true, icon: BookOpen },
    { id: 'ht-grammar', category: 'Grammar & Writing', titleBn: 'গ্রামার', titleEn: 'Grammar', badge: 'GRAMMAR PRO', code: 'GRAMMAR', colorFrom: '#FB923C', colorTo: '#EA580C', icon: PenLine },
    { id: 'ht-kids', category: 'Kids English', titleBn: 'কিডস ১–৫', titleEn: "Kids' 1 to 5", badge: 'KIDS 1-5', code: 'KIDS 1-5', colorFrom: '#22C55E', colorTo: '#15803D', icon: Baby },
    { id: 'ht-job', category: 'Job Preparation', titleBn: 'বিসিএস ও চাকরি', titleEn: 'BCS & Job', badge: 'JOB/BCS 26', code: 'JOB/BCS 26', colorFrom: '#10B981', colorTo: '#047857', icon: BriefcaseBusiness },
  ].map((item) => ({ ...savedHeroTracks.find((saved) => saved.id === item.id), ...item }));



  const handleSlideCta = (slide: HeroSliderItem) => {
    if (slide.linkUrl && isSafeNavigationUrl(slide.linkUrl)) {
      if (slide.linkUrl.startsWith('/') && onNavigateLink) {
        onNavigateLink(slide.linkUrl);
        return;
      }
      if (isSafeExternalHttpUrl(slide.linkUrl)) {
        window.location.href = slide.linkUrl;
        return;
      }
    }
    if (slide.targetCategory && onNavigateCategory) {
      onNavigateCategory(slide.targetCategory);
      return;
    }
    if (slide.targetCategory) onSelectCategory(slide.targetCategory);
    onExploreCourses();
  };

  return (
    <section style={{ backgroundColor: pageBg }} className="relative overflow-hidden text-white">
      {settings.announcementActive && announcementText && !bannerDismissed && (
        <div
          style={{
            backgroundImage: `linear-gradient(to right, ${bannerFrom}, ${bannerVia}, ${bannerFrom})`,
          }}
          className="border-b border-white/15 relative z-20"
        >
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 sm:py-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pr-9">
            <p className="text-[11px] sm:text-sm font-bold text-white text-center leading-snug">
              {announcementText}
            </p>
            {announcementCta && (
              <button
                type="button"
                onClick={onExploreCourses}
                style={{ backgroundColor: primaryAccent }}
                className={`${animationsEnabled ? 'aec-light-sweep' : ''} px-3 py-0.5 sm:px-3.5 sm:py-1 hover:opacity-90 text-white text-[11px] sm:text-xs font-extrabold rounded-md transition-opacity whitespace-nowrap shrink-0 cursor-pointer shadow-sm`}
              >
                {announcementCta}
              </button>
            )}
            <span className="hidden md:inline text-xs font-mono font-bold text-slate-950 bg-amber-400 px-2.5 py-1 rounded">
              {t.codeLabel} {settings.featuredCouponCode || 'ALOM20'}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close banner"
            onClick={() => setBannerDismissed(true)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-emerald-100 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.2}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        style={{ backgroundColor: pageBg }}
        className="relative pt-7 pb-14 sm:pt-10 sm:pb-16 overflow-hidden"
        data-testid="hero-spotlight-section"
      >
        <CosmicStarfieldCanvas variant="hero" enabled={animationsEnabled} starCount={settings.heroStarCount ?? SEED_SITE_SETTINGS.heroStarCount ?? 90} />
        <div className="aec-hero-eclipse-arc" aria-hidden="true" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 text-center">
          <SunriseAnimation settings={settings} />

          {(() => {
            const typography = {
              enabled: settings.heroTypographyAnimation?.enabled !== false,
              headlineEnabled: settings.heroTypographyAnimation?.headlineEnabled !== false,
              subheadlineEnabled: settings.heroTypographyAnimation?.subheadlineEnabled !== false,
              durationMs: Math.min(1800, Math.max(120, settings.heroTypographyAnimation?.durationMs ?? 620)),
              staggerMs: Math.min(120, Math.max(0, settings.heroTypographyAnimation?.staggerMs ?? 24)),
              riseDistancePx: Math.min(80, Math.max(0, settings.heroTypographyAnimation?.riseDistancePx ?? 22)),
              headlineColorStart: settings.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF',
              headlineColorMiddle: settings.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24',
              headlineColorEnd: settings.heroTypographyAnimation?.headlineColorEnd ?? '#F97316',
              subheadlineColorStart: settings.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE',
              subheadlineColorEnd: settings.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD',
              glowColor: settings.heroTypographyAnimation?.glowColor ?? '#F59E0B',
              glowIntensity: Math.min(100, Math.max(0, settings.heroTypographyAnimation?.glowIntensity ?? 35)),
            };
            const renderLetterRise = (copy: string, active: boolean, className: string, gradient: string, glow: boolean) => {
              const textStyle = {
                display: 'inline',
                backgroundImage: gradient,
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
                WebkitTextFillColor: 'transparent',
                textShadow: glow && typography.glowIntensity > 0
                  ? `0 0 ${Math.round(typography.glowIntensity / 5)}px ${typography.glowColor}`
                  : 'none',
              };
              if (!active || lang !== 'en' || !animationsEnabled || prefersReducedMotion) {
                return <span className={className} style={textStyle}>{copy}</span>;
              }
              return (
                <span className={className} style={textStyle}>
                  <span className="sr-only">{copy}</span>
                  {Array.from(copy).map((character, index) => (
                    <motion.span
                      key={`${index}-${character}`}
                      aria-hidden="true"
                      initial={{ opacity: 0, y: typography.riseDistancePx }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: typography.durationMs / 1000,
                        delay: index * typography.staggerMs / 1000,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{ display: 'inline-block', whiteSpace: character === ' ' ? 'pre' : undefined }}
                    >
                      {character}
                    </motion.span>
                  ))}
                </span>
              );
            };
            return (
              <>
                <h1
                  style={{ color: '#FFFFFF', WebkitTextFillColor: '#FFFFFF' }}
                  className="relative z-10 text-4xl sm:text-5xl lg:text-[60px] font-extrabold tracking-tight leading-[1.15] text-white text-balance max-w-4xl mx-auto drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]"
                >
                  {renderLetterRise(headline, typography.enabled && typography.headlineEnabled, '', `linear-gradient(100deg, ${typography.headlineColorStart} 0%, ${typography.headlineColorMiddle} 52%, ${typography.headlineColorEnd} 100%)`, true)}
                </h1>
                <p className="relative z-10 mt-3 text-sm sm:text-lg font-medium text-slate-200 max-w-2xl mx-auto leading-relaxed">
                  {renderLetterRise(subheadline, typography.enabled && typography.subheadlineEnabled, '', `linear-gradient(100deg, ${typography.subheadlineColorStart} 0%, ${typography.subheadlineColorEnd} 100%)`, false)}
                </p>
              </>
            );
          })()}

          {/* Six requested learning paths sit directly above the promotional slider. */}
          <div data-testid="hero-category-cards" className="relative z-20 mx-auto mt-8 grid w-full max-w-[1160px] grid-cols-2 gap-x-4 gap-y-5 text-center sm:grid-cols-3 lg:grid-cols-6">
            {heroTrackCards.map((track, index) => {
              const TrackIcon = track.icon;
              const isFeatured = Boolean(track.highlighted);
              return (
                <div key={track.id} className="relative flex min-w-0 flex-col items-center pt-5 text-center">
                  <span className="aec-badge-gentle-bounce absolute left-1/2 top-0 z-30 inline-flex max-w-[calc(100%-8px)] -translate-x-1/2 items-center justify-center gap-1 rounded-full border border-[rgba(255,107,52,.45)] bg-gradient-to-r from-[#7e1107] to-[#b84608] px-2.5 py-1 text-center text-[10px] font-extrabold leading-tight text-amber-50 shadow-[0_4px_14px_rgba(0,0,0,.35)] sm:text-[11px]">
                    <Award className="h-3 w-3 shrink-0 text-amber-300" />
                    <span>{lang === 'bn' ? 'ভর্তি চলছে' : 'Admission Going On'}</span>
                  </span>
                  <motion.button
                    type="button"
                    onClick={() => onNavigateCategory ? onNavigateCategory(track.category) : onSelectCategory(track.category)}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, ease: 'easeOut', delay: (index + 1) * 0.07 }}
                    className={`aec-hero-track-card w-full ${isFeatured ? 'aec-hero-track-card--featured' : ''}`}
                    style={{
                      animationDelay: `${(index + 1) * 70}ms`,
                      background: isFeatured
                        ? 'linear-gradient(#110606, #110606) padding-box, linear-gradient(180deg, #ffbd01 0%, #fe2601 100%) border-box'
                        : 'linear-gradient(#110606, #110606) padding-box, linear-gradient(135deg, rgba(255,255,255,.20), rgba(255,255,255,.20)) border-box',
                    }}
                  >
                    <span className="aec-hero-track-tile" style={{ background: `linear-gradient(145deg, ${track.colorFrom} 0%, ${track.colorTo} 100%)` }}>
                      <span className="aec-hero-track-tile-shine" />
                      <span className="relative z-10 flex w-full items-center justify-center gap-2 text-center">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-white">{track.badge}</span>
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/25 text-white">
                          <TrackIcon className="h-[14px] w-[14px]" />
                        </span>
                      </span>
                      <span className="relative z-10 block text-center text-[24px] font-black leading-none tracking-tight text-white drop-shadow-sm">
                        {track.code}
                      </span>
                    </span>
                    <span className="mt-2 block min-h-[20px] w-full text-center text-[14px] font-semibold leading-tight text-white">
                      {lang === 'bn' ? track.titleBn : track.titleEn}
                    </span>
                  </motion.button>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            {showBobbingEnroll && (
              <BobbingEnrollButton
                label={floatingEnrollLabel}
                onClick={onEnrollNow}
                accentColor={primaryAccent}
                animated={animationsEnabled}
                testId="hero-bobbing-enroll-btn"
              />
            )}

            <motion.button
              type="button"
              whileHover={animationsEnabled ? { scale: 1.04 } : undefined}
              whileTap={animationsEnabled ? { scale: 0.97 } : undefined}
              onClick={onExploreCourses}
              style={{
                backgroundImage: 'linear-gradient(100deg, #149353 0%, #1CAB55 100%)',
                borderColor: '#1CAB55',
              }}
              className="px-6 py-3 hover:brightness-110 border text-white text-xs sm:text-sm font-bold rounded-full inline-flex items-center gap-2 transition-all cursor-pointer shadow-[0_8px_28px_rgba(20,147,83,.28)]"
            >
              <span>{exploreCta}</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>

          {/* Admin-Configured Hero Promotional Carousel (Coverflow / Fade / Slide + Desktop/Mobile Images) */}
          {currentSlide && (
            <div
              data-testid="hero-promo-slider"
              data-animation={animationMode}
              data-image-fit={sliderImageFit}
              className="relative mt-11"
            >
              <div className="relative flex items-center justify-center gap-3 xl:gap-5">
                {carouselCfg.sidePreviewsEnabled !== false && previousSlide && (
                  <motion.button
                    key={`previous-${previousSlide.id}`}
                    type="button"
                    aria-label="Show previous promotional slide"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + activeSliders.length) % activeSliders.length)}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: 18 }}
                    animate={{ opacity: 0.72, x: 0 }}
                    whileHover={prefersReducedMotion ? undefined : { opacity: 1, scale: 1.025 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="hidden xl:flex w-28 2xl:w-36 shrink-0 aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#07111A] shadow-xl cursor-pointer"
                  >
                    {isSafeImageSrc(previousSlide.imageUrl) && <img src={resolveCdnImageUrl(previousSlide.imageUrl, cdnBaseUrl)} alt={lang === 'bn' ? previousSlide.titleBn : previousSlide.titleEn} referrerPolicy="no-referrer" className="w-full h-full object-contain" />}
                  </motion.button>
                )}

                <SpotlightSurface
                  spotlightColor={primaryAccent}
                  intensityAlpha={0.24}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="w-full max-w-3xl min-w-0 flex-1 rounded-2xl sm:rounded-3xl border border-white/20 bg-[#07111A] overflow-hidden shadow-[0_20px_70px_rgba(0,0,0,0.85)] relative"
                >
                  <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentSlide.id}
                    initial={
                      animationMode === 'fade'
                        ? { opacity: 0 }
                        : animationMode === 'slide'
                          ? { opacity: 0.7, x: 24 }
                          : { opacity: 0.85, scale: 0.98 }
                    }
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={animationMode === 'slide' ? { opacity: 0, x: -24 } : { opacity: 0 }}
                    transition={{ duration: slideTransitionDuration, ease: [0.22, 1, 0.36, 1] }}
                    className="relative aspect-[16/9] w-full overflow-hidden bg-[#060E15]"
                  >
                    {/* Desktop Image */}
                    {isSafeImageSrc(currentSlide.imageUrl) && (
                      <img
                        src={resolveCdnImageUrl(currentSlide.imageUrl, cdnBaseUrl)}
                        alt={lang === 'bn' ? currentSlide.titleBn : currentSlide.titleEn}
                        referrerPolicy="no-referrer"
                        className={`${
                          currentSlide.mobileImageUrl && isSafeImageSrc(currentSlide.mobileImageUrl)
                            ? 'hidden md:block'
                            : 'block'
                        } w-full h-full ${sliderImageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                      />
                    )}
                    {/* Mobile-Optimized Image when provided */}
                    {currentSlide.mobileImageUrl && isSafeImageSrc(currentSlide.mobileImageUrl) && (
                      <img
                        src={resolveCdnImageUrl(currentSlide.mobileImageUrl, cdnBaseUrl)}
                        alt={lang === 'bn' ? currentSlide.titleBn : currentSlide.titleEn}
                        referrerPolicy="no-referrer"
                        className={`md:hidden w-full h-full ${sliderImageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                      />
                    )}

                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20"
                    />
                    <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-end text-left">
                      {(lang === 'bn' ? currentSlide.badgeBn : currentSlide.badgeEn) && (
                        <span
                          style={{ backgroundColor: `${primaryAccent}35` }}
                          className="self-start px-3 py-1 rounded-full text-[11px] font-bold text-emerald-200 border border-emerald-400/40 backdrop-blur-sm"
                        >
                          {lang === 'bn' ? currentSlide.badgeBn : currentSlide.badgeEn}
                        </span>
                      )}
                      <h2 className="mt-2.5 text-lg sm:text-2xl lg:text-[26px] font-extrabold text-white leading-snug max-w-2xl">
                        {lang === 'bn' ? currentSlide.titleBn : currentSlide.titleEn}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                        <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 max-w-xl">
                          {lang === 'bn' ? currentSlide.subtitleBn : currentSlide.subtitleEn}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSlideCta(currentSlide)}
                          style={{ backgroundColor: primaryAccent }}
                          className="px-4 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:opacity-95 cursor-pointer shadow-lg shrink-0"
                        >
                          <span>{lang === 'bn' ? currentSlide.ctaBn : currentSlide.ctaEn}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                  </AnimatePresence>
                </SpotlightSurface>

                {carouselCfg.sidePreviewsEnabled !== false && nextSlide && (
                  <motion.button
                    key={`next-${nextSlide.id}`}
                    type="button"
                    aria-label="Show next promotional slide"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % activeSliders.length)}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -18 }}
                    animate={{ opacity: 0.72, x: 0 }}
                    whileHover={prefersReducedMotion ? undefined : { opacity: 1, scale: 1.025 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="hidden xl:flex w-28 2xl:w-36 shrink-0 aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#07111A] shadow-xl cursor-pointer"
                  >
                    {isSafeImageSrc(nextSlide.imageUrl) && <img src={resolveCdnImageUrl(nextSlide.imageUrl, cdnBaseUrl)} alt={lang === 'bn' ? nextSlide.titleBn : nextSlide.titleEn} referrerPolicy="no-referrer" className="w-full h-full object-contain" />}
                  </motion.button>
                )}
              </div>

              {activeSliders.length > 1 && (carouselCfg.showArrows || carouselCfg.showDots) && (
                <div className="mt-4 max-w-3xl mx-auto flex items-center justify-between px-2">
                  {carouselCfg.showArrows ? (
                    <button
                      type="button"
                      aria-label="Previous slider"
                      onClick={() =>
                        setSlideIdx(
                          (prev) => (prev - 1 + activeSliders.length) % activeSliders.length
                        )
                      }
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="w-9" />
                  )}

                  {carouselCfg.showDots && (
                    <div className="flex items-center gap-1.5">
                      {activeSliders.map((sl, i) => (
                        <button
                          key={sl.id}
                          type="button"
                          aria-label={`Slide ${i + 1}`}
                          onClick={() => setSlideIdx(i)}
                          className={`h-2 rounded-full cursor-pointer ${
                            i === slideIdx ? 'w-7 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {carouselCfg.showArrows ? (
                    <button
                      type="button"
                      aria-label="Next slider"
                      onClick={() => setSlideIdx((prev) => (prev + 1) % activeSliders.length)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="w-9" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </SpotlightSurface>
    </section>
  );
}
