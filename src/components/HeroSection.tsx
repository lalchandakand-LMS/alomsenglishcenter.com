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
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';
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
  const heroGlowColor = normalizeHexColor(theme.heroGlowColor, '#F59E0B');
  const spotlightColor = normalizeHexColor(theme.spotlightColor, heroGlowColor);
  const spotlightEnabled = theme.spotlightEnabled !== false;
  const colorfulBorderEnabled = theme.colorfulBorderEnabled !== false;
  const heroLightSweepEnabled = theme.heroLightSweepEnabled !== false && !prefersReducedMotion;
  const cardLightSweepSpeed = Math.min(12, Math.max(1.2, Number(theme.cardLightSweepSpeedSeconds ?? 10)));
  const cardLightSweepBrightness = Math.min(100, Math.max(10, Number(theme.cardLightSweepBrightness ?? 82))) / 100;
  const cardLightSweepColor = normalizeHexColor(theme.cardLightSweepColor, '#FFFFFF');
  const cardLightSweepStyle = theme.cardLightSweepStyle || 'bright';
  const cardLightSweepWidth = cardLightSweepStyle === 'line' ? '56%' : cardLightSweepStyle === 'soft' ? '86%' : '72%';
  const cardLightSweepBlur = cardLightSweepStyle === 'line' ? '4px' : cardLightSweepStyle === 'soft' ? '14px' : '10px';
  // Admin-controlled live homepage background palette.
  const backgroundPresets = {
    midnight: { start: '#020617', end: '#000000', glow: '#1D4ED8' },
    aurora: { start: '#031B2B', end: '#020617', glow: '#0D9488' },
    ocean: { start: '#082F49', end: '#020617', glow: '#0284C7' },
    violet: { start: '#1E1045', end: '#050510', glow: '#8B5CF6' },
    custom: { start: '#020617', end: '#000000', glow: '#1D4ED8' },
  } as const;
  const selectedBackground = backgroundPresets[theme.homepageBackgroundPreset || 'midnight'] || backgroundPresets.midnight;
  const backgroundStart = theme.homepageBackgroundStart || selectedBackground.start;
  const backgroundEnd = theme.homepageBackgroundEnd || selectedBackground.end;
  const backgroundGlow = theme.homepageBackgroundGlow || selectedBackground.glow;
  const pageBackgroundStyle = {
    backgroundColor: backgroundEnd,
    backgroundImage: `radial-gradient(ellipse at 50% 8%, ${backgroundGlow}66 0%, transparent 52%), linear-gradient(180deg, ${backgroundStart} 0%, ${backgroundEnd} 100%)`,
  };
  const animationsEnabled = theme.animationsEnabled !== false;

  const todayLocal = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const activeSliders: HeroSliderItem[] = (settings.heroSliders || [])
    .filter((s) => s.active && isSafeImageSrc(s.imageUrl) && (!s.startDate || s.startDate <= todayLocal) && (!s.endDate || s.endDate >= todayLocal))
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
  const slideContentPosition = currentSlide?.contentPosition || 'bottom-left';
  const slideTextAlignment = slideContentPosition.endsWith('right') ? 'right' : slideContentPosition.endsWith('center') || slideContentPosition === 'center' ? 'center' : 'left';
  const slideOverlayOpacity = Math.min(0.9, Math.max(0.15, (currentSlide?.overlayOpacity ?? 58) / 100));
  const slideTitleSize = currentSlide?.titleScale === 'large' ? 'text-xl sm:text-3xl lg:text-[34px]' : currentSlide?.titleScale === 'small' ? 'text-base sm:text-xl lg:text-[22px]' : 'text-lg sm:text-2xl lg:text-[26px]';
  const slideImagePosition = currentSlide?.imagePosition === 'top' ? 'center top' : currentSlide?.imagePosition === 'bottom' ? 'center bottom' : 'center center';
  const previousSlide = activeSliders.length > 1 ? activeSliders[(slideIdx - 1 + activeSliders.length) % activeSliders.length] : undefined;
  const nextSlide = activeSliders.length > 1 ? activeSliders[(slideIdx + 1) % activeSliders.length] : undefined;
  const sliderImageFit = carouselCfg.imageFit === 'contain' ? 'contain' : 'cover';
  // Keep the main banner uncropped by default; side previews remain optional and desktop-only.
  const configuredAnimationMode: string = carouselCfg.animationType || 'fade';
  const animationMode = configuredAnimationMode === 'slide' ? 'slide' : 'fade';
  const slideTransitionDuration = Math.min(1.6, Math.max(0.55, (carouselCfg.transitionDurationMs ?? 900) / 1000));

  const normalizeHeroText = (value: string) =>
    value
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\r\n?/g, '\n')
      // CMS text may arrive HTML-escaped; React renders string entities literally.
      .replace(/&#x([0-9a-f]+);?/gi, (_match, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
      .replace(/&#([0-9]+);?/g, (_match, decimal: string) => String.fromCodePoint(Number.parseInt(decimal, 10)))
      .replace(/&nbsp;/gi, '\u00a0')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');

  const headline = normalizeHeroText(
    lang === 'bn'
      ? settings.heroHeadlineBn?.trim() || t.defaultHeadline
      : settings.heroHeadline?.trim() || t.defaultHeadline
  );

  const subheadline = normalizeHeroText(
    lang === 'bn'
      ? settings.heroSubheadlineBn?.trim() || t.defaultSubheadline
      : settings.heroSubheadline?.trim() || t.defaultSubheadline
  );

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
    { id: 'ht-ielts', category: 'IELTS', titleBn: 'IELTS ৮.০', titleEn: 'IELTS 8.0', badge: 'IELTS', statusTagBn: 'ভর্তি চলছে', statusTagEn: 'Admission going on', colorFrom: '#ffb25a', colorTo: '#fe2601', imageUrl: 'https://images.unsplash.com/photo-1758270703928-6a8597669abc?auto=format&fit=crop&w=900&q=85', highlighted: true, icon: GraduationCap },
    { id: 'ht-spoken', category: 'Spoken English', titleBn: 'স্পোকেন ইংলিশ', titleEn: 'Spoken English', badge: 'SPEAK', statusTagBn: 'লাইভ ব্যাচ ওপেন', statusTagEn: 'Live batch open', colorFrom: '#60A5FA', colorTo: '#1D4ED8', imageUrl: 'https://images.unsplash.com/photo-1758270704021-361c165d68fd?auto=format&fit=crop&w=900&q=85', highlighted: true, icon: Mic },
    { id: 'ht-academic', category: 'Academic (SSC/HSC)', titleBn: 'SSC / HSC', titleEn: 'SSC / HSC', badge: 'A+', statusTagBn: 'অনলাইন ব্যাচ ওপেন', statusTagEn: 'Online batch open', colorFrom: '#FB923C', colorTo: '#EA580C', imageUrl: 'https://images.unsplash.com/photo-1758685733907-42e9651721f5?auto=format&fit=crop&w=900&q=85', highlighted: true, icon: BookOpen },
    { id: 'ht-grammar', category: 'Grammar & Writing', titleBn: 'গ্রামার', titleEn: 'Grammar', badge: 'WRITE', colorFrom: '#38BDF8', colorTo: '#0284C7', imageUrl: 'https://images.unsplash.com/photo-1758270705696-ec9caffc73dd?auto=format&fit=crop&w=900&q=85', icon: PenLine },
    { id: 'ht-kids', category: 'Kids English', titleBn: 'কিডস ১–৫', titleEn: "Kids' 1 to 5", badge: 'KIDS', colorFrom: '#4ADE80', colorTo: '#16A34A', imageUrl: 'https://images.unsplash.com/photo-1780844824566-2fb198a6b93c?auto=format&fit=crop&w=900&q=85', icon: Baby },
    { id: 'ht-job', category: 'Job Preparation', titleBn: 'বিসিএস ও চাকরি', titleEn: 'BCS & Job', badge: 'JOB', colorFrom: '#10B981', colorTo: '#047857', imageUrl: 'https://images.unsplash.com/photo-1744809482817-9a9d4fc280af?auto=format&fit=crop&w=900&q=85', icon: BriefcaseBusiness },
  ].map((item, index) => {
    const saved = savedHeroTracks.find((candidate) => candidate.id === item.id);
    const savedImageUrl = saved?.imageUrl || '';
    // Replace only the six legacy bundled defaults; preserve every Admin-uploaded/custom URL.
    const legacyDefaultPhoto = /photo-(1434030216411-0b793f4b4173|1529390079861-591de354faf5|1503676260728-1c00da094a0b|1455390582262-044cdead277a|1503454537195-1dcabb73ffb9|1523240795612-9a054b0db644)/.test(savedImageUrl);
    return {
      ...item,
      ...saved,
      imageUrl: legacyDefaultPhoto ? item.imageUrl : (savedImageUrl || item.imageUrl),
      icon: item.icon,
      order: saved?.order ?? index + 1,
    };
  })
    .filter((track) => track.active !== false)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));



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
    <section
      style={pageBackgroundStyle}
      className="relative overflow-hidden text-white"
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const card = (event.target as HTMLElement).closest<HTMLElement>('.aec-hero-track-card');
        if (!card) return;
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
        event.currentTarget.querySelectorAll<HTMLElement>('.aec-hero-track-card').forEach((card) => {
          card.style.setProperty('--aec-home-card-tilt-x', '0deg');
          card.style.setProperty('--aec-home-card-tilt-y', '0deg');
        });
      }}
    >
      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.2}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        style={pageBackgroundStyle}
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
              durationMs: Math.min(1800, Math.max(120, settings.heroTypographyAnimation?.durationMs ?? 640)),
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
                whiteSpace: 'pre-line' as const,
                backgroundImage: gradient,
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
                WebkitTextFillColor: 'transparent',
                textShadow: glow && typography.glowIntensity > 0
                  ? `0 0 ${Math.round(typography.glowIntensity / 5)}px ${typography.glowColor}`
                  : 'none',
              };
              if (!active || prefersReducedMotion) {
                return <span className={className} style={textStyle}>{copy}</span>;
              }
              // Bengali letters contain dependent vowel signs and conjuncts. Animate the
              // complete Bengali line as one grapheme-safe unit instead of splitting code points.
              if (lang === 'bn') {
                return (
                  <span className={className} style={textStyle}>
                    <span className="sr-only">{copy}</span>
                    <motion.span
                      aria-hidden="true"
                      initial={{ opacity: 0, y: typography.riseDistancePx }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: typography.durationMs / 1000,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      style={{
                        display: 'inline-block',
                        whiteSpace: 'pre-line',
                        // Paint the animated Bengali text node itself to preserve glyph shaping
                        // and prevent the leading Latin acronym from disappearing.
                        backgroundImage: gradient,
                        backgroundClip: 'text',
                        WebkitBackgroundClip: 'text',
                        color: 'transparent',
                        WebkitTextFillColor: 'transparent',
                        textShadow: textStyle.textShadow,
                      }}
                    >
                      {copy}
                    </motion.span>
                  </span>
                );
              }
              return (
                <span className={className} style={textStyle}>
                  <span className="sr-only">{copy}</span>
                  {Array.from(copy).map((character, index) => character === '\n' ? (
                    <br key={`line-${index}`} />
                  ) : (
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
                  lang={lang}
                  style={{ color: '#FFFFFF', WebkitTextFillColor: '#FFFFFF' }}
                  className="aec-responsive-hero-title relative z-10 text-4xl sm:text-5xl lg:text-[60px] font-extrabold tracking-tight leading-[1.15] text-white text-balance max-w-4xl mx-auto drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]"
                >
                  {renderLetterRise(headline, typography.enabled && typography.headlineEnabled, '', `linear-gradient(100deg, ${typography.headlineColorStart} 0%, ${typography.headlineColorMiddle} 52%, ${typography.headlineColorEnd} 100%)`, true)}
                </h1>
                <p lang={lang} className="aec-responsive-hero-subtitle relative z-10 mt-3 text-sm sm:text-lg font-medium text-slate-200 max-w-2xl mx-auto leading-relaxed">
                  {renderLetterRise(subheadline, typography.enabled && typography.subheadlineEnabled, '', `linear-gradient(100deg, ${typography.subheadlineColorStart} 0%, ${typography.subheadlineColorEnd} 100%)`, false)}
                </p>
              </>
            );
          })()}

          {/* Six requested learning paths sit directly above the promotional slider. */}
          <div data-testid="hero-category-cards" className="relative z-20 mx-auto mt-4 grid w-full max-w-[1220px] grid-cols-2 gap-x-4 gap-y-8 text-center sm:grid-cols-3 lg:grid-cols-6">
            {heroTrackCards.map((track, index) => {
              const TrackIcon = track.icon;
              const isFeatured = Boolean(track.highlighted);
              return (
                <div key={track.id} className="aec-hero-card-stage cards-3d-stage relative mx-auto flex w-full max-w-[186px] min-w-0 flex-col items-center text-center">
                  <motion.div
                    className="w-full"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 28, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1], delay: 0.11 + index * 0.07 }}
                  >
                    <button
                      type="button"
                      onClick={() => onNavigateCategory ? onNavigateCategory(track.category) : onSelectCategory(track.category)}
                      onMouseMove={(event) => {
                        if (prefersReducedMotion) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
                        const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
                        event.currentTarget.style.setProperty('--aec-card-tilt-x', `${(0.5 - py) * 14}deg`);
                        event.currentTarget.style.setProperty('--aec-card-tilt-y', `${(px - 0.5) * 16}deg`);
                        event.currentTarget.style.setProperty('--aec-card-pointer-x', `${px * 100}%`);
                        event.currentTarget.style.setProperty('--aec-card-pointer-y', `${py * 100}%`);
                      }}
                      onMouseLeave={(event) => {
                        event.currentTarget.style.setProperty('--aec-card-tilt-x', '0deg');
                        event.currentTarget.style.setProperty('--aec-card-tilt-y', '0deg');
                      }}
                      className={`aec-hero-track-card card-3d-tilt ${isFeatured ? 'card-frame-active aec-hero-track-card--featured' : 'card-frame-muted'} group w-full ${heroLightSweepEnabled ? '' : 'aec-hero-track-card--no-sweep'}`}
                      style={{
                        '--aec-card-tile-gradient': index < 2
                          ? 'linear-gradient(155deg, rgba(108,226,255,0.96) 0%, rgba(56,174,255,0.9) 50%, rgba(64,114,255,0.94) 100%)'
                          : index === 2
                            ? 'linear-gradient(155deg, rgba(255,212,74,0.96) 0%, rgba(255,162,68,0.92) 50%, rgba(255,108,56,0.94) 100%)'
                            : 'linear-gradient(155deg, rgba(72,240,128,0.95) 0%, rgba(24,198,92,0.9) 52%, rgba(12,162,70,0.94) 100%)',
                        '--aec-card-sweep-speed': `${cardLightSweepSpeed}s`,
                        '--aec-card-sweep-width': cardLightSweepWidth,
                        '--aec-card-sweep-brightness': String(cardLightSweepBrightness),
                        '--aec-card-sweep-color': cardLightSweepColor,
                        '--aec-card-sweep-blur': cardLightSweepBlur,
                        '--aec-home-card-index': index,
                      } as CSSProperties}
                    >
                      <span
                        style={{ transformStyle: 'preserve-3d' }}
                        className={`relative flex w-full flex-col items-center px-[11px] pt-[12px] pb-[20px] ${isFeatured ? 'card-inner-active' : 'card-inner-muted'}`}
                      >
                        <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ borderRadius: 'inherit' }}>
                          {heroLightSweepEnabled && (
                            <>
                              <span style={{ animationDelay: `${(index * 0.72).toFixed(2)}s` }} className="light-sweep-outer" />
                              <span className="aec-hero-track-glare absolute inset-0" />
                            </>
                          )}
                        </span>
                        <span className="card-inner-tile relative block h-[146px] w-full overflow-hidden rounded-[30px]">
                          <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[30px]">
                            <span className="absolute inset-x-[-16%] top-[-22%] h-[58%] rounded-[50%] bg-gradient-to-b from-white/36 via-white/10 to-transparent" />
                            {heroLightSweepEnabled && <span style={{ animationDelay: `${(index * 0.72).toFixed(2)}s` }} className="light-sweep-beam" />}
                          </span>
                          {track.imageUrl && isSafeImageSrc(track.imageUrl) ? (
                            <img
                              src={resolveCdnImageUrl(track.imageUrl, cdnBaseUrl)}
                              alt={lang === 'bn' ? track.titleBn : track.titleEn}
                              loading={index < 3 ? 'eager' : 'lazy'}
                              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.045]"
                            />
                          ) : (
                            <span className="absolute inset-0" style={{ background: `linear-gradient(145deg, ${track.colorFrom} 0%, ${track.colorTo} 100%)` }} />
                          )}
                          <span className="absolute inset-0 bg-gradient-to-t from-[#080d1d]/85 via-[#080d1d]/5 to-transparent" />
                          <span className="absolute left-3 top-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/55 px-2.5 py-1 text-[10px] font-extrabold tracking-[0.08em] text-white shadow-lg backdrop-blur-md">
                            <TrackIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{track.badge}</span>
                          </span>
                        </span>
                        <span className="aec-hero-track-title relative z-10 mt-[22px] block w-full px-2.5 text-center text-[clamp(13px,2.55vw,16px)] font-bold leading-[1.3] tracking-[-0.015em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)] [text-wrap:balance]">
                          {lang === 'bn' ? track.titleBn : track.titleEn}
                        </span>
                      </span>
                    </button>
                  </motion.div>
                  {(track.statusTagBn?.trim() || track.statusTagEn?.trim()) ? (
                  <button
                    type="button"
                    data-testid={`hero-track-admission-${track.id}`}
                    aria-label={lang === 'bn' ? `${track.titleBn} কোর্সে ভর্তি হতে ক্লিক করুন` : `Click to enroll in ${track.titleEn}`}
                    title={lang === 'bn' ? 'ভর্তি হতে ক্লিক করুন' : 'Click to enroll'}
                    onClick={() => onNavigateCategory ? onNavigateCategory(track.category) : onSelectCategory(track.category)}
                    className={`aec-admission-card-badge ${heroLightSweepEnabled ? "" : "aec-admission-card-badge--no-sweep"}`}
                    style={{ "--aec-card-sweep-speed": `${cardLightSweepSpeed}s`, "--aec-card-sweep-brightness": String(cardLightSweepBrightness), "--aec-card-sweep-color": cardLightSweepColor, "--aec-card-sweep-blur": cardLightSweepBlur, "--aec-card-sweep-width": cardLightSweepWidth } as CSSProperties}
                  >
                    <span style={{ animationDelay: `${320 + index * 70}ms` }} className="aec-admission-badge-content badge-glass-glow relative inline-flex h-16 w-[166px] max-w-full items-center justify-center">
                      <svg viewBox="0 0 166 64" width="166" height="64" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
                        <defs>
                          <linearGradient id={`aec-badge-bg-${track.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="rgba(182,4,2,0.92)" />
                            <stop offset="34%" stopColor="rgba(216,36,0,0.92)" />
                            <stop offset="72%" stopColor="rgba(228,92,0,0.92)" />
                            <stop offset="100%" stopColor="rgba(232,118,0,0.95)" />
                          </linearGradient>
                          <linearGradient id={`aec-badge-gloss-${track.id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
                            <stop offset="58%" stopColor="rgba(255,255,255,0.04)" />
                            <stop offset="100%" stopColor="transparent" />
                          </linearGradient>
                          <linearGradient id={`aec-badge-rim-${track.id}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="rgba(255,232,200,0.56)" />
                            <stop offset="50%" stopColor="rgba(255,210,165,0.22)" />
                            <stop offset="100%" stopColor="rgba(255,224,180,0.44)" />
                          </linearGradient>
                          <linearGradient id={`aec-badge-sweep-${track.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                            <stop offset="32%" stopColor="rgba(255,245,224,0.14)" />
                            <stop offset="50%" stopColor="rgba(255,255,255,0.48)" />
                            <stop offset="68%" stopColor="rgba(255,245,224,0.14)" />
                            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                          </linearGradient>
                          <clipPath id={`aec-badge-clip-${track.id}`}>
                            <path d="M27 12H64C71 12 76 1.5 83 1.5C90 1.5 95 12 102 12H139C153.359 12 165 23.641 165 38C165 52.359 153.359 64 139 64H27C12.641 64 1 52.359 1 38C1 23.641 12.641 12 27 12Z" />
                          </clipPath>
                        </defs>
                        <path d="M27 12H64C71 12 76 1.5 83 1.5C90 1.5 95 12 102 12H139C153.359 12 165 23.641 165 38C165 52.359 153.359 64 139 64H27C12.641 64 1 52.359 1 38C1 23.641 12.641 12 27 12Z" fill={`url(#aec-badge-bg-${track.id})`} />
                        <path d="M27 12H64C71 12 76 1.5 83 1.5C90 1.5 95 12 102 12H139C153.359 12 165 23.641 165 38C165 52.359 153.359 64 139 64H27C12.641 64 1 52.359 1 38C1 23.641 12.641 12 27 12Z" fill={`url(#aec-badge-gloss-${track.id})`} />
                        <path d="M27 12H64C71 12 76 1.5 83 1.5C90 1.5 95 12 102 12H139C153.359 12 165 23.641 165 38C165 52.359 153.359 64 139 64H27C12.641 64 1 52.359 1 38C1 23.641 12.641 12 27 12Z" fill="none" stroke={`url(#aec-badge-rim-${track.id})`} strokeWidth="1.2" />
                        <g clipPath={`url(#aec-badge-clip-${track.id})`}>
                          <rect x="0" y="-12" width="56" height="92" fill={`url(#aec-badge-sweep-${track.id})`} style={{ animationDelay: `${(index * 0.72).toFixed(2)}s` }} className="badge-sweep-beam" />
                        </g>
                      </svg>
                      <span className="font-bn relative z-10 mt-[12px] flex h-[52px] flex-col items-center justify-center px-3 text-center text-[13.5px] font-semibold leading-[1.24] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">{lang === 'bn' ? track.statusTagBn?.trim() || 'ভর্তি চলছে' : track.statusTagEn?.trim() || 'Admission Going On'}</span>
                    </span>
                  </button>
                  ) : (
                    <div aria-hidden="true" className="mt-[9px] h-[64px]" />
                  )}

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
              className="aec-hero-cta-glow px-6 py-3 hover:brightness-110 border text-white text-xs sm:text-sm font-bold rounded-full inline-flex items-center gap-2 transition-all cursor-pointer shadow-[0_8px_28px_rgba(20,147,83,.28)]"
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
              className="relative left-1/2 mt-11 w-screen -translate-x-1/2 overflow-hidden bg-transparent py-8 sm:py-10"
            >
              <div className="relative mx-auto flex w-full max-w-[1510px] items-center justify-center gap-3 px-4 sm:gap-5 sm:px-6">
                {carouselCfg.sidePreviewsEnabled !== false && previousSlide && (
                  <motion.button
                    key={`previous-${previousSlide.id}`}
                    type="button"
                    aria-label="Show previous promotional slide"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + activeSliders.length) % activeSliders.length)}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: 18 }}
                    animate={{ opacity: 0.34, x: 0 }}
                    whileHover={prefersReducedMotion ? undefined : { opacity: 0.82, scale: 1.025 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="hidden 2xl:flex w-[176px] shrink-0 aspect-[2/5] items-center justify-center overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.035] shadow-[0_18px_48px_rgba(0,0,0,.28)] cursor-pointer"
                  >
                    {isSafeImageSrc(previousSlide.imageUrl) && <img src={resolveCdnImageUrl(previousSlide.imageUrl, cdnBaseUrl)} alt={lang === 'bn' ? previousSlide.titleBn : previousSlide.titleEn} referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
                  </motion.button>
                )}

                <SpotlightSurface
                  spotlightColor={primaryAccent}
                  intensityAlpha={0.24}
                  enabled={spotlightEnabled}
                  colorfulBorder={colorfulBorderEnabled}
                  className="relative w-full max-w-[1056px] min-w-0 flex-1 overflow-hidden rounded-[22px] sm:rounded-[26px] border border-white/20 bg-[#07111A] shadow-[0_24px_72px_rgba(0,0,0,.52)]"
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
                        } w-full h-full ${carouselCfg.subtleZoomEnabled && animationsEnabled && !prefersReducedMotion ? 'aec-hero-slide-image-zoom' : ''} ${sliderImageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        style={{ objectPosition: slideImagePosition }}
                      />
                    )}
                    {/* Mobile-Optimized Image when provided */}
                    {currentSlide.mobileImageUrl && isSafeImageSrc(currentSlide.mobileImageUrl) && (
                      <img
                        src={resolveCdnImageUrl(currentSlide.mobileImageUrl, cdnBaseUrl)}
                        alt={lang === 'bn' ? currentSlide.titleBn : currentSlide.titleEn}
                        referrerPolicy="no-referrer"
                        className={`md:hidden w-full h-full ${carouselCfg.subtleZoomEnabled && animationsEnabled && !prefersReducedMotion ? 'aec-hero-slide-image-zoom' : ''} ${sliderImageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        style={{ objectPosition: slideImagePosition }}
                      />
                    )}

                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{ background: `linear-gradient(to top, rgba(0,0,0,${slideOverlayOpacity}) 0%, rgba(0,0,0,${slideOverlayOpacity * 0.62}) 58%, rgba(0,0,0,0.08) 100%)` }}
                    />
                    {currentSlide.elements && currentSlide.elements.length > 0 ? (
                      currentSlide.elements.filter((layer) => layer.visible).map((layer) => (
                        <div key={layer.id} style={{ position: 'absolute', left: `${Math.min(100,Math.max(0,layer.x))}%`, top: `${Math.min(100,Math.max(0,layer.y))}%`, width: `${Math.min(100,Math.max(1,layer.width))}%`, height: `${Math.min(100,Math.max(1,layer.height))}%`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', color: layer.color || '#FFFFFF', backgroundColor: layer.backgroundColor || 'transparent', fontSize: `clamp(8px, ${Math.min(96,Math.max(8,layer.fontSize)) / 10}vw, ${Math.min(96,Math.max(8,layer.fontSize))}px)`, fontWeight: layer.type === 'heading' ? 800 : 600, textAlign: 'center', borderRadius: layer.type === 'button' ? 10 : layer.type === 'shape' ? 999 : 0, zIndex: 5 }}>
                          {layer.type === 'image' && layer.imageUrl && isSafeImageSrc(layer.imageUrl) ? <img src={resolveCdnImageUrl(layer.imageUrl, cdnBaseUrl)} alt="" className="h-full w-full object-contain" /> : layer.type === 'button' ? <a href={isSafeNavigationUrl(layer.linkUrl || '') ? layer.linkUrl : undefined} className="flex h-full w-full items-center justify-center px-2">{lang === 'bn' ? layer.textBn : layer.textEn}</a> : layer.type === 'shape' ? null : (lang === 'bn' ? layer.textBn : layer.textEn)}
                        </div>
                      ))
                    ) : (
                    <div className="absolute inset-0 p-5 sm:p-8 flex flex-col" style={{ justifyContent: slideContentPosition.startsWith('top') ? 'flex-start' : slideContentPosition.startsWith('center') ? 'center' : 'flex-end', alignItems: slideContentPosition.endsWith('right') ? 'flex-end' : slideContentPosition.endsWith('center') || slideContentPosition === 'center' ? 'center' : 'flex-start', textAlign: slideTextAlignment }}>
                      {(lang === 'bn' ? currentSlide.badgeBn : currentSlide.badgeEn) && (
                        <span
                          style={{ backgroundColor: currentSlide.badgeBgColor || `${primaryAccent}35` }}
                          className="self-auto px-3 py-1 rounded-full text-[11px] font-bold text-emerald-200 border border-emerald-400/40 backdrop-blur-sm"
                        >
                          {lang === 'bn' ? currentSlide.badgeBn : currentSlide.badgeEn}
                        </span>
                      )}
                      <h2 className={`mt-2.5 ${slideTitleSize} font-extrabold leading-snug max-w-2xl`} style={{ color: currentSlide.titleColor || '#FFFFFF' }}>
                        {lang === 'bn' ? currentSlide.titleBn : currentSlide.titleEn}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-end gap-3" style={{ justifyContent: slideContentPosition === 'center' ? 'center' : slideContentPosition === 'bottom-right' ? 'flex-end' : 'space-between' }}>
                        <p className="text-xs sm:text-sm line-clamp-2 max-w-xl" style={{ color: currentSlide.subtitleColor || '#E2E8F0' }}>
                          {lang === 'bn' ? currentSlide.subtitleBn : currentSlide.subtitleEn}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSlideCta(currentSlide)}
                          style={{ backgroundColor: currentSlide.ctaBgColor || primaryAccent, color: currentSlide.ctaTextColor || '#FFFFFF' }}
                          className="px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 hover:opacity-95 cursor-pointer shadow-lg shrink-0"
                        >
                          <span>{lang === 'bn' ? currentSlide.ctaBn : currentSlide.ctaEn}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    )}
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
                    animate={{ opacity: 0.34, x: 0 }}
                    whileHover={prefersReducedMotion ? undefined : { opacity: 0.82, scale: 1.025 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="hidden 2xl:flex w-[176px] shrink-0 aspect-[2/5] items-center justify-center overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.035] shadow-[0_18px_48px_rgba(0,0,0,.28)] cursor-pointer"
                  >
                    {isSafeImageSrc(nextSlide.imageUrl) && <img src={resolveCdnImageUrl(nextSlide.imageUrl, cdnBaseUrl)} alt={lang === 'bn' ? nextSlide.titleBn : nextSlide.titleEn} referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
                  </motion.button>
                )}
              </div>

              {activeSliders.length > 1 && (carouselCfg.showArrows || carouselCfg.showDots) && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex w-[calc(100%-2rem)] max-w-[1056px] -translate-x-1/2 items-center justify-between px-2 sm:bottom-5 sm:px-6">
                  {carouselCfg.showArrows ? (
                    <button
                      type="button"
                      aria-label="Previous slider"
                      onClick={() =>
                        setSlideIdx(
                          (prev) => (prev - 1 + activeSliders.length) % activeSliders.length
                        )
                      }
                      className="pointer-events-auto w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 border border-white/45 text-white shadow-lg backdrop-blur-md inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="w-9" />
                  )}

                  {carouselCfg.showDots && (
                    <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-2 backdrop-blur-md">
                      {activeSliders.map((sl, i) => (
                        <button
                          key={sl.id}
                          type="button"
                          aria-label={`Slide ${i + 1}`}
                          onClick={() => setSlideIdx(i)}
                          className={`h-2 rounded-full cursor-pointer ${
                            i === slideIdx ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/80'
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
                      className="pointer-events-auto w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 border border-white/45 text-white shadow-lg backdrop-blur-md inline-flex items-center justify-center cursor-pointer transition-colors"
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
