import { useMemo, useState } from 'react';
import type { Course } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';

const DONUT_COLORS = ['#22d3ee', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];

export function CourseDistributionDonut({ courses, lang, isDark = true }: { courses: Course[]; lang: AppLanguage; isDark?: boolean }) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const segments = useMemo(() => {
    const counts = new Map<string, number>();
    courses
      .filter((course) => course.published && !course.trashed)
      .forEach((course) => {
        const category = (course.category || 'Other').trim() || 'Other';
        counts.set(category, (counts.get(category) || 0) + 1);
      });
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const visible = ranked.length > 6
      ? [...ranked.slice(0, 5), ['Other', ranked.slice(5).reduce((sum, item) => sum + item[1], 0)] as [string, number]]
      : ranked;
    return visible.map(([name, count], index) => ({ name, count, color: DONUT_COLORS[index] }));
  }, [courses]);
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  const radius = 49;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex min-w-0 flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative h-32 w-32 shrink-0" onMouseLeave={() => setActiveCategory(null)}>
        <svg viewBox="0 0 128 128" role="img" aria-label={lang === 'bn' ? 'কোর্সের বিভাগভিত্তিক বণ্টন' : 'Course distribution by category'} className="h-full w-full overflow-visible">
          <defs><filter id="aec-course-donut-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.8" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
          <circle cx="64" cy="64" r={radius} fill="none" stroke={isDark ? "rgba(255,255,255,.07)" : "rgba(15,23,42,.10)"} strokeWidth="17" />
          {segments.map((segment) => {
            const length = total ? (segment.count / total) * circumference : 0;
            const segmentOffset = offset;
            offset += length;
            const selected = activeCategory === segment.name;
            return (
              <circle
                key={segment.name}
                cx="64" cy="64" r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={17}
                strokeLinecap="butt"
                strokeDasharray={`${Math.max(0, length - 2)} ${circumference}`}
                strokeDashoffset={-segmentOffset}
                transform="rotate(-90 64 64)"
                opacity={activeCategory && !selected ? 0.35 : 1}
                pointerEvents="stroke"
                filter={selected ? 'url(#aec-course-donut-glow)' : undefined}
                className="cursor-pointer transition-opacity duration-150"
                onMouseEnter={() => setActiveCategory(segment.name)}
                onFocus={() => setActiveCategory(segment.name)}
                onBlur={() => setActiveCategory(null)}
                tabIndex={0}
                role="button"
                aria-label={`${segment.name}: ${Math.round(segment.count / total * 100)}%`}
              />
            );
          })}
        </svg>
        <div className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center ${isDark ? "text-white" : "text-slate-900"}`}>
          <strong className="text-2xl font-black tabular-nums">{activeCategory && total ? `${Math.round((segments.find((item) => item.name === activeCategory)?.count || 0) / total * 100)}%` : total}</strong>
          <span className={`max-w-[76px] truncate text-[9px] font-bold ${isDark ? "text-slate-300" : "text-slate-500"}`}>{activeCategory || (lang === 'bn' ? 'কোর্স' : 'Courses')}</span>
        </div>
      </div>
      <div className="w-full min-w-0 space-y-2">
        {segments.map((segment) => {
          const percent = total ? Math.round((segment.count / total) * 100) : 0;
          const selected = activeCategory === segment.name;
          return (
            <button key={segment.name} type="button" onMouseEnter={() => setActiveCategory(segment.name)} onMouseLeave={() => setActiveCategory(null)} onFocus={() => setActiveCategory(segment.name)} onBlur={() => setActiveCategory(null)} className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition ${selected ? 'bg-white/10' : 'hover:bg-white/5'}`}>
              <span className="flex min-w-0 items-center gap-2 text-[10px]">
                <i className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color, boxShadow: `0 0 8px ${segment.color}` }} />
                <span className="truncate">{segment.name}</span>
              </span>
              <strong className="shrink-0 font-mono text-[10px] tabular-nums">{percent}%</strong>
            </button>
          );
        })}
        {segments.length === 0 && <p className="py-5 text-center text-xs text-slate-400">{lang === 'bn' ? 'প্রকাশিত কোর্স এখনো নেই।' : 'No published courses yet.'}</p>}
      </div>
    </div>
  );
}
