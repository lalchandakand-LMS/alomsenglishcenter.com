import { useState } from 'react';
import { ArrowRight, BookOpen, Star } from 'lucide-react';
import { motion } from 'motion/react';
import type { Course } from '../types/lms';
import { SpotlightSurface } from './SpotlightSurface';
import { resolveCdnImageUrl } from '../utils/lmsLogic';
import {
  formatLocalizedBdt,
  getCategoryLabel,
  getLocalizedCourseFields,
  toLocalizedDigits,
  UI_COPY,
  type AppLanguage,
} from '../i18n/translations';

const DEFAULT_THUMBNAIL_BY_CATEGORY: Record<string, string> = {
  IELTS: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
  'Spoken English': '/src/assets/images/course_spoken_english_1795966048554.jpg',
  'Grammar & Writing': '/src/assets/images/course_grammar_writing_1795966049746.jpg',
  'Academic (SSC/HSC)': '/src/assets/images/course_grammar_writing_1795966049746.jpg',
  'Kids English': '/src/assets/images/course_kids_english_1795966049784.jpg',
  'Business English': '/src/assets/images/hero_aloms_english_1795966049002.jpg',
  Admission: '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
  'Job Preparation': '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
  'Skills & Freelancing': '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
  'Book Store': '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
};

interface CourseCardProps {
  course: Course;
  isEnrolled: boolean;
  progressPercent?: number;
  onOpenCourse: (course: Course) => void;
  lang: AppLanguage;
  cdnBaseUrl?: string;
  spotlightColor?: string;
  spotlightEnabled?: boolean;
  colorfulBorderEnabled?: boolean;
  animationsEnabled?: boolean;
}

export function CourseCard({
  course,
  isEnrolled,
  progressPercent = 0,
  onOpenCourse,
  lang,
  cdnBaseUrl,
  spotlightColor = '#1CAB55',
  spotlightEnabled = true,
  colorfulBorderEnabled = true,
  animationsEnabled = true,
}: CourseCardProps) {
  const [imgError, setImgError] = useState(false);
  const rawThumb = course.thumbnailUrl || DEFAULT_THUMBNAIL_BY_CATEGORY[course.category] || '';
  const resolvedThumb = resolveCdnImageUrl(rawThumb, cdnBaseUrl);
  const showImage = Boolean(resolvedThumb) && !imgError;
  const localized = getLocalizedCourseFields(course, lang);
  const t = UI_COPY[lang].catalog;
  const lessonCount = course.lessonCount || course.syllabusSummary?.length || 0;
  const categoryLabel = getCategoryLabel(course.category, lang);
  const hasDiscount = Boolean(course.originalPriceBdt && course.originalPriceBdt > course.priceBdt);
  const discountPercent = hasDiscount ? Math.round(((course.originalPriceBdt! - course.priceBdt) / course.originalPriceBdt!) * 100) : 0;
  const isStoreProduct = course.category === 'Book Store';
  const storeOutOfStock = isStoreProduct && (course.stockQuantity === null || course.stockQuantity === undefined || course.stockQuantity < 1);

  return (
    <motion.article
      className="h-full"
      whileHover={animationsEnabled ? { y: -6, scale: 1.012 } : undefined}
      whileTap={animationsEnabled ? { scale: 0.99 } : undefined}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    >
      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.3}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        className="aec-course-card aec-glass-card group relative flex h-full flex-col overflow-hidden rounded-[34px] border border-white/15 bg-[linear-gradient(145deg,rgba(19,34,45,.92),rgba(8,10,18,.94))] p-0 shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_18px_50px_rgba(0,0,0,.42)] backdrop-blur-2xl transition-all duration-500 hover:border-amber-300/55 hover:shadow-[0_0_0_1px_rgba(251,191,36,.2),0_22px_60px_rgba(251,100,50,.12)]"
      >
        <div className="aec-course-art relative aspect-[16/9] overflow-hidden rounded-t-[34px] bg-[#101827]">
          {showImage ? (
            <img
              src={resolvedThumb}
              alt={localized.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_24%_20%,rgba(251,146,60,.34),transparent_34%),linear-gradient(135deg,#101827,#24152a_55%,#102c35)]">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-orange-200 shadow-2xl backdrop-blur">
                <BookOpen className="h-8 w-8" />
              </div>
            </div>
          )}
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#050811] via-black/10 to-black/10" />
          <div className="absolute left-4 top-4 flex max-w-[70%] items-center gap-2">
            <span className="max-w-full whitespace-normal break-words rounded-full border border-white/20 bg-black/45 px-3 py-1 text-[10px] font-extrabold text-white shadow-lg backdrop-blur-md">
              {categoryLabel}
            </span>
          </div>
          {isStoreProduct && (
            <span className={`absolute left-4 top-12 rounded-full border px-3 py-1 text-[10px] font-extrabold backdrop-blur-md ${storeOutOfStock ? 'border-rose-300/40 bg-rose-500/25 text-rose-100' : course.stockQuantity! <= (course.lowStockThreshold ?? 5) ? 'border-amber-300/40 bg-amber-500/25 text-amber-100' : 'border-emerald-300/40 bg-emerald-500/25 text-emerald-100'}`}>
              {storeOutOfStock ? (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock') : (lang === 'bn' ? `স্টক: ${toLocalizedDigits(course.stockQuantity!, lang)}` : `Stock: ${course.stockQuantity}`)}
            </span>
          )}
          {isEnrolled && (
            <span className="absolute right-4 top-4 rounded-full border border-emerald-300/30 bg-emerald-500/20 px-3 py-1 text-[10px] font-extrabold text-emerald-100 backdrop-blur-md">
              {lang === 'bn' ? 'আপনার কোর্স' : 'Enrolled'}
            </span>
          )}
          {!isEnrolled && hasDiscount && (
            <span className="absolute right-4 top-4 rounded-full border border-orange-300/30 bg-orange-500/20 px-3 py-1 text-[10px] font-extrabold text-orange-100 backdrop-blur-md">
              {lang === 'bn' ? `${toLocalizedDigits(discountPercent, lang)}% ছাড়` : `${discountPercent}% OFF`}
            </span>
          )}
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-orange-200/90">
                {lang === 'bn' ? 'আলম’স ইংলিশ সেন্টার' : "ALOM'S ENGLISH CENTER"}
              </p>
              {course.rating ? (
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-amber-200">
                  <Star className="h-3.5 w-3.5 fill-amber-300" />
                  {toLocalizedDigits(course.rating.toFixed(1), lang)}
                </span>
              ) : null}
            </div>
            <span className="shrink-0 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-semibold text-white/90 backdrop-blur">
              {toLocalizedDigits(lessonCount, lang)} {t.lessonsUnit}
            </span>
          </div>
        </div>

        <div className="relative flex flex-1 flex-col p-4 sm:p-5 before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/35 before:to-transparent">
          <div className="min-w-0">
            <h3 className="break-words [overflow-wrap:anywhere] text-base font-extrabold leading-snug text-white transition-colors group-hover:text-orange-200 sm:text-lg">
              {localized.title}
            </h3>
            <p className="mt-2 break-words [overflow-wrap:anywhere] text-xs font-medium text-slate-400">
              {localized.instructorName}
            </p>
          </div>

          {isEnrolled ? (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-emerald-200">{lang === 'bn' ? 'শেখা চলছে' : 'Learning progress'}</span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  {toLocalizedDigits(progressPercent, lang)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-[width] duration-700" style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
              </div>
            </div>
          ) : (
            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-500">{lang === 'bn' ? 'কোর্স ফি' : 'Course fee'}</p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <span className="text-lg font-black text-emerald-300 tabular-nums">
                    {course.priceBdt === 0 ? t.freeLabel : formatLocalizedBdt(course.priceBdt, lang)}
                  </span>
                  {hasDiscount && (
                    <span className="text-xs text-slate-500 line-through tabular-nums">
                      {formatLocalizedBdt(course.originalPriceBdt!, lang)}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">{lang === 'bn' ? 'একবার ভর্তি' : 'One-time access'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenCourse(course)}
            aria-label={`${isEnrolled ? t.continueCourse : t.viewCurriculum}: ${localized.title}`}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2.5 text-xs font-extrabold text-white transition-all hover:border-orange-300/35 hover:bg-orange-500/15 hover:text-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300"
          >
            <span>{isEnrolled ? t.continueCourse : t.viewCurriculum}</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </SpotlightSurface>
    </motion.article>
  );
}
