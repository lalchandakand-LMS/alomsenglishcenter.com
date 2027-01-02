import { useId, useMemo, useState } from 'react';
import type { Course } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { isStoreProductCategory } from '../utils/lmsLogic';

const DONUT_COLORS = ['#22d3ee', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];

export interface CourseDistributionSegment {
  id: string;
  name: string;
  count: number;
  percent: number;
  color: string;
}

export function getCourseDistribution(courses: Course[], lang: AppLanguage): CourseDistributionSegment[] {
  const counts = new Map<string, number>();
  for (const course of courses) {
    if (!course.published || course.trashed || isStoreProductCategory(course.category)) continue;
    const category = course.category?.trim() || (lang === 'bn' ? 'অন্যান্য' : 'Other');
    counts.set(category, (counts.get(category) || 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const visible = (ranked.length > 6 ? ranked.slice(0, 5) : ranked).map(([name, count]) => ({
    id: 'category:' + name, name, count,
  }));
  if (ranked.length > 6) {
    visible.push({
      id: 'group:other',
      name: lang === 'bn' ? 'অন্যান্য বিভাগ' : 'Other categories',
      count: ranked.slice(5).reduce((sum, item) => sum + item[1], 0),
    });
  }
  const total = visible.reduce((sum, item) => sum + item.count, 0);
  return visible.map((item, index) => ({
    ...item,
    percent: total ? Math.round(item.count / total * 100) : 0,
    color: DONUT_COLORS[index],
  }));
}

export function CourseDistributionDonut({ courses, lang, isDark = true }: { courses: Course[]; lang: AppLanguage; isDark?: boolean }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const glowId = 'course-donut-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const segments = useMemo(() => getCourseDistribution(courses, lang), [courses, lang]);
  const total = segments.reduce((sum, item) => sum + item.count, 0);
  const active = segments.find((item) => item.id === (hovered || focused || selected));
  const radius = 49;
  const circumference = 2 * Math.PI * radius;
  const toggle = (id: string) => setSelected((previous) => previous === id ? null : id);
  const format = (number: number) => number.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');
  let offset = 0;

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-col items-center gap-4 sm:flex-row sm:justify-between">
        <div className="relative h-32 w-32 shrink-0" onMouseLeave={() => setHovered(null)}>
          <svg viewBox="0 0 128 128" role="group" aria-label={lang === 'bn' ? 'কোর্সের বিভাগভিত্তিক বণ্টন' : 'Course distribution by category'} className="h-full w-full overflow-visible">
            <defs>
              <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="2" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            <circle cx="64" cy="64" r={radius} fill="none" stroke={isDark ? 'rgba(255,255,255,.07)' : 'rgba(15,23,42,.10)'} strokeWidth="17" />
            {segments.map((segment) => {
              const length = segment.count / total * circumference;
              const segmentOffset = offset;
              offset += length;
              const isActive = active?.id === segment.id;
              const gap = segments.length > 1 ? Math.min(2, length * 0.15) : 0;
              return (
                <circle key={segment.id} cx="64" cy="64" r={radius} fill="none"
                  stroke={segment.color} strokeWidth="17" strokeLinecap="butt"
                  strokeDasharray={`${length - gap} ${circumference}`}
                  strokeDashoffset={-segmentOffset} transform="rotate(-90 64 64)"
                  opacity={active && !isActive ? 0.45 : 1}
                  filter={isActive ? `url(#${glowId})` : undefined}
                  pointerEvents="stroke" className="cursor-pointer transition-opacity duration-150 focus-visible:outline-none"
                  role="button" tabIndex={0}
                  aria-label={`${segment.name}: ${format(segment.count)}, ${segment.percent}%`}
                  aria-pressed={selected === segment.id}
                  onMouseEnter={() => setHovered(segment.id)} onMouseLeave={() => setHovered(null)}
                  onFocus={() => setFocused(segment.id)} onBlur={() => setFocused(null)}
                  onClick={() => toggle(segment.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      toggle(segment.id);
                    }
                  }}
                />
              );
            })}
          </svg>
          <div className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center ${isDark ? 'text-white' : 'text-slate-900'}`} aria-hidden="true">
            <strong className="text-2xl font-black tabular-nums">{active ? format(active.percent) + '%' : format(total)}</strong>
            <span className={`max-w-[76px] break-words text-[9px] font-bold leading-tight ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {lang === 'bn' ? 'কোর্স' : 'Courses'}
            </span>
          </div>
        </div>
        <div className="w-full min-w-0 space-y-1" onMouseLeave={() => setHovered(null)}>
          {segments.map((segment) => {
            const isActive = active?.id === segment.id;
            return (
              <button key={segment.id} type="button" aria-pressed={selected === segment.id}
                onMouseEnter={() => setHovered(segment.id)} onMouseLeave={() => setHovered(null)}
                onFocus={() => setFocused(segment.id)} onBlur={() => setFocused(null)}
                onClick={() => toggle(segment.id)}
                className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-500 ${
                  isActive
                    ? (isDark ? 'border-white/20 bg-white/10 text-white' : 'border-slate-300 bg-slate-100 text-slate-900')
                    : 'border-transparent'
                }`}>
                <span className="flex min-w-0 items-center gap-2 text-xs">
                  <i className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                  <span className="break-words">{segment.name}</span>
                </span>
                <strong className="shrink-0 font-mono text-xs tabular-nums">{format(segment.percent)}%</strong>
              </button>
            );
          })}
          {segments.length === 0 && <p className="py-5 text-center text-xs text-slate-400">{lang === 'bn' ? 'প্রকাশিত কোর্স এখনো নেই।' : 'No published courses yet.'}</p>}
        </div>
      </div>
      {segments.length > 0 && <p className={`rounded-lg px-3 py-2 text-xs ${isDark ? 'bg-white/5 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
        {active
          ? <><strong>{active.name}</strong> · {format(active.count)} {lang === 'bn' ? 'প্রকাশিত কোর্স' : 'published courses'}</>
          : (lang === 'bn' ? 'বিস্তারিত দেখতে বিভাগে মাউস রাখুন বা নির্বাচন করুন।' : 'Hover or select a category to see its course count.')}
      </p>}
    </div>
  );
}
