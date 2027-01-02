import { useState, type ReactNode } from 'react';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { Tilt3DCard } from './Tilt3DCard';

type Props = {
  label: string; value: string; hint: string; trend: string; icon: ReactNode;
  values: number[]; months: string[]; revenue?: boolean; lang: AppLanguage;
  tone: string; index: number; onOpen: () => void;
};

export function AdminStatCard({ label, value, hint, trend, icon, values, months, revenue, lang, tone, index, onOpen }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const current = active ?? Math.max(0, values.length - 1);
  const max = Math.max(1, ...values);
  const x = (i: number) => values.length <= 1 ? 62 : 3 + i * 118 / (values.length - 1);
  const monthLabel = (key: string | undefined) => {
    const date = key ? new Date(`${key}-01T12:00:00Z`) : null;
    return date && Number.isFinite(date.getTime()) ? date.toLocaleDateString(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
  };
  const formatted = (n: number) => revenue ? formatLocalizedBdt(n, lang) : n.toLocaleString(locale);
  const detail = `${monthLabel(months[current])}: ${formatted(values[current] ?? 0)}`;
  return <Tilt3DCard className="h-full" maxTilt={9}>
    <button type="button" onClick={onOpen} data-tone={tone}
      aria-label={`${label}: ${value}. ${lang === 'bn' ? 'বিস্তারিত দেখুন' : 'Open details'}`}
      aria-description={detail} onBlur={() => setActive(null)}
      onKeyDown={(event) => {
        const next = event.key === 'ArrowLeft' ? Math.max(0, current - 1) : event.key === 'ArrowRight' ? Math.min(values.length - 1, current + 1)
          : event.key === 'Home' ? 0 : event.key === 'End' ? values.length - 1 : null;
        if (next !== null && values.length) { event.preventDefault(); setActive(next); }
      }}
      className={`aec-admin-stat-card aec-admin-stat-card--${tone} animate-fade-up relative isolate h-full w-full overflow-hidden rounded-2xl border border-white/35 p-5 text-left text-white shadow-xl transition hover:-translate-y-1 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300`}
      style={{ animationDelay: `${index * 75}ms` }}>
      <span className="aec-admin-stat-wave" aria-hidden="true" />
      <span className="relative z-10 flex items-center justify-between gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white">{icon}</span>
        <span className="text-[10px] font-extrabold tracking-wide text-white/80">{lang === 'bn' ? 'AEC LMS' : 'LIVE OVERVIEW'}</span>
      </span>
      <span className="relative z-10 mt-3 block text-3xl font-black tabular-nums sm:text-4xl">{value}</span>
      <span className="relative z-10 mt-1 block text-sm font-extrabold text-white">{label}</span>
      <span className="relative z-10 mt-2 flex items-end justify-between gap-2">
        <span><span className="block text-[10px] font-semibold text-white/75">{hint}</span><span className="mt-1 block text-[10px] font-bold text-white/90">{trend}</span></span>
        <svg viewBox="0 0 124 30" aria-hidden="true" className="h-8 w-24 shrink-0 overflow-visible" onPointerLeave={() => setActive(null)}>
          <polyline points={values.map((v, i) => `${x(i)},${27 - v / max * 23}`).join(' ')} fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {values.map((v, i) => <g key={i}>
            {active === i && <circle cx={x(i)} cy={27 - v / max * 23} r="3.5" fill="white" />}
            <rect x={i === 0 ? 0 : (x(i - 1) + x(i)) / 2} y="0" width={(i === values.length - 1 ? 124 : (x(i) + x(i + 1)) / 2) - (i === 0 ? 0 : (x(i - 1) + x(i)) / 2)} height="30" fill="transparent" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
          </g>)}
        </svg>
      </span>
      <span className="relative z-10 mt-2 block text-[10px] font-semibold text-white/90" aria-live="polite">{detail}</span>
      <span className="absolute right-3 top-3 text-sm text-white/80" aria-hidden="true">↗</span>
    </button>
  </Tilt3DCard>;
}
