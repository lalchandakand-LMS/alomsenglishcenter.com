import { useState } from 'react';
import { ArrowRight, BookOpen, Star } from 'lucide-react';
import { motion } from 'motion/react';
import type { Course, CourseCategory } from '../types/lms';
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
  const rawThumb =
    course.thumbnailUrl || DEFAULT_THUMBNAIL_BY_CATEGORY[course.category] || '';
  const resolvedThumb = resolveCdnImageUrl(rawThumb, cdnBaseUrl);
  const showImage = Boolean(resolvedThumb) && !imgError;
  const localized = getLocalizedCourseFields(course, lang);
  const t = UI_COPY[lang].catalog;
  const lessonCount = course.lessonCount || course.syllabusSummary?.length || 0;

  return (
    <motion.article
      whileHover={animationsEnabled ? { y: -3 } : undefined}
      transition={{ duration: 0.16 }}
    >
      <SpotlightSurface
        spotlightColor={spotlightColor}
        intensityAlpha={0.26}
        enabled={spotlightEnabled}
        colorfulBorder={colorfulBorderEnabled}
        className="aec-course-card group bg-white border border-slate-200 hover:border-emerald-500/50 rounded-2xl p-3 transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-28 sm:w-32 aspect-[16/10] shrink-0 rounded-xl bg-[#070B09] overflow-hidden relative">
            {showImage ? (
              <img
                src={resolvedThumb}
                alt={localized.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#111827] to-[#4C0519] p-2.5 flex flex-col justify-between text-white">
                <span className="text-[10px] font-semibold text-amber-300 truncate">
                  {getCategoryLabel(course.category, lang)}
                </span>
                <BookOpen className="w-4 h-4 text-emerald-400 self-end" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-white leading-snug line-clamp-2 group-hover:text-emerald-300 transition-colors">
                {localized.title}
              </h3>
              <p className="mt-1 text-xs text-slate-400 truncate">
                {localized.instructorName} · {toLocalizedDigits(lessonCount, lang)} {t.lessonsUnit}
              </p>
            </div>

            {isEnrolled ? (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1CAB55]"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                  {toLocalizedDigits(progressPercent, lang)}%
                </span>
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">
                    {course.priceBdt === 0 ? t.freeLabel : formatLocalizedBdt(course.priceBdt, lang)}
                  </span>
                  {course.originalPriceBdt && course.originalPriceBdt > course.priceBdt && (
                    <span className="text-[11px] text-slate-500 line-through font-mono tabular-nums">
                      {formatLocalizedBdt(course.originalPriceBdt, lang)}
                    </span>
                  )}
                </div>
                {course.rating && (
                  <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] text-amber-300 font-mono">
                    <Star className="w-3 h-3 fill-amber-300" />
                    {toLocalizedDigits(course.rating.toFixed(1), lang)}
                  </span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenCourse(course)}
            aria-label={`${isEnrolled ? t.continueCourse : t.viewCurriculum}: ${localized.title}`}
            className="w-9 h-9 rounded-full bg-white/[0.06] group-hover:bg-[#1CAB55] text-slate-300 group-hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </SpotlightSurface>
    </motion.article>
  );
}
