import { useMemo, useState } from 'react';
import type { AppLanguage } from '../i18n/translations';

type CourseItem = { id: string; category: string; published: boolean; trashed?: boolean };
type Props = { courses: CourseItem[]; lang: AppLanguage; panelCls: string; mutedText: string };

const COLORS = ['#22d3ee', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];
const RADIUS = 51.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function CourseDistributionChart({ courses, lang, panelCls, mutedText }: Props) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const grouped = useMemo(() => {
    const counts = new Map<string, number>();
    courses.forEach((course) => {
      const name = course.category?.trim() || (lang === 'bn' ? 'অন্যান্য' : 'Other');
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (sorted.length <= 6) return sorted;
    const visible = sorted.slice(0, 5);
    const remaining = sorted.slice(5).reduce((sum, item) => sum + item[1], 0);
    return [...visible, [lang === 'bn' ? 'অন্যান্য' : 'Other', remaining] as [string, number]];
  }, [courses, lang]);
  const total = grouped.reduce((sum, item) => sum + item[1], 0);
  const segments = useMemo(() => {
    let offset = 0;
    return grouped.map(([name, count], index) => {
      const length = total ? count / total * CIRCUMFERENCE : 0;
      const segment = { name, count, percent: total ? count / total * 100 : 0, color: COLORS[index], offset, length };
      offset += length;
      return segment;
    });
  }, [grouped, total]);
  const active = segments.find((item) => item.name === activeCategory);

  return (
    <section className={`aec-admin-glass-panel glow-panel relative min-w-0 overflow-hidden rounded-2xl p-5 sm:p-6 ${panelCls}`} data-testid="admin-course-distribution">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold">{lang === 'bn' ? 'কোর্সের বিভাগ' : 'Course Distribution'}</h3>
        <span className={`text-[9px] font-mono tabular-nums ${mutedText}`}>{total.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} {lang === 'bn' ? 'টি' : 'total'}</span>
      </div>
      <p className={`text-[10px] ${mutedText}`}>{lang === 'bn' ? 'প্রকাশিত কোর্সের ক্যাটাগরি অনুযায়ী বণ্টন' : 'Published courses grouped by category'}</p>

      {total > 0 ? <div className="my-4 flex min-w-0 flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center sm:gap-3">
        <div className="relative h-[184px] w-[184px] shrink-0" onPointerLeave={() => setActiveCategory(null)}>
          <svg viewBox="0 0 128 128" className="h-full w-full overflow-visible" role="img" aria-label={lang === 'bn' ? 'কোর্স ক্যাটাগরির ডোনাট চার্ট' : 'Course category donut chart'}>
            <defs><filter id="donutGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.8" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
            <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="rgba(148,163,184,.12)" strokeWidth="17" />
            {segments.map((segment) => {
              const isActive = activeCategory === segment.name;
              const dash = Math.max(0, segment.length - 2);
              return <circle key={segment.name} cx="64" cy="64" r={RADIUS} fill="none" stroke={segment.color}
                strokeWidth={isActive ? 19.5 : 17} strokeLinecap="butt"
                strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`} strokeDashoffset={-segment.offset}
                transform="rotate(-90 64 64)" opacity={activeCategory && !isActive ? .35 : 1}
                filter={isActive ? 'url(#donutGlow)' : undefined}
                className="cursor-pointer transition-all duration-200"
                onPointerEnter={() => setActiveCategory(segment.name)}
                onFocus={() => setActiveCategory(segment.name)} tabIndex={0}
                role="button" aria-label={`${segment.name}: ${segment.percent.toFixed(1)}%`} />
            })}
          </svg>
          <div className="pointer-events-none absolute inset-[27px] flex flex-col items-center justify-center rounded-full bg-[#071326] text-center shadow-[inset_0_0_22px_rgba(15,23,42,.9)]">
            {active ? <>
              <strong className="max-w-full truncate px-2 text-2xl font-black font-mono tabular-nums text-white drop-shadow-[0_0_12px_rgba(255,255,255,.35)]">{active.percent.toFixed(1)}%</strong>
              <span className="mt-1 max-w-full truncate px-2 text-[9px] font-bold" style={{ color: active.color }}>{active.name}</span>
            </> : <>
              <strong className="text-3xl font-black font-mono tabular-nums text-white drop-shadow-[0_0_12px_rgba(255,255,255,.35)]">{total.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</strong>
              <span className="mt-1 text-[9px] font-bold text-slate-300">{lang === 'bn' ? 'কোর্স' : 'Courses'}</span>
            </>}
          </div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:min-w-[130px]">
          {segments.map((segment) => {
            const isActive = activeCategory === segment.name;
            return <button key={segment.name} type="button" onPointerEnter={() => setActiveCategory(segment.name)} onPointerLeave={() => setActiveCategory(null)}
              onFocus={() => setActiveCategory(segment.name)} onBlur={() => setActiveCategory(null)}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-all ${isActive ? 'bg-white/10 opacity-100' : activeCategory ? 'opacity-35' : 'opacity-100'}`}
              aria-pressed={isActive}>
              <span className="inline-flex min-w-0 flex-1 items-center gap-2">
                <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: segment.color, boxShadow: `0 0 8px ${segment.color}` }} />
                <span className="truncate text-[10px] font-semibold">{segment.name}</span>
              </span>
              <strong className="shrink-0 font-mono text-[10px] tabular-nums text-white">{Math.round(segment.percent)}%</strong>
            </button>;
          })}
        </div>
      </div> : <div className={`flex min-h-[184px] items-center justify-center text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'এখনো কোনো প্রকাশিত কোর্স নেই।' : 'No published courses yet.'}</div>}
      <p className={`mt-1 text-[9px] ${mutedText}`}>{lang === 'bn' ? 'শুধু প্রকাশিত ও ট্র্যাশে না থাকা কোর্স অন্তর্ভুক্ত।' : 'Only published courses outside the trash are included.'}</p>
    </section>
  );
}
