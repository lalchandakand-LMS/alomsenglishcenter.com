import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';

type AnalyticsRange = '7d' | '30d' | '3m' | '1y';
type TrendPoint = { bucket: string; students: number; enrollments: number; revenue: number };
type Props = { lang: AppLanguage; panelCls: string; mutedText: string };

const SERIES = [
  { key: 'students' as const, labelEn: 'Students', labelBn: 'শিক্ষার্থী', color: '#22d3ee', area: 'areaBlue' },
  { key: 'enrollments' as const, labelEn: 'Enrollments', labelBn: 'ভর্তি', color: '#fbbf24', area: 'areaOrange' },
  { key: 'revenue' as const, labelEn: 'Revenue', labelBn: 'আয়', color: '#e879f9', area: 'areaPurple' },
];

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midpoint = (current.x + next.x) / 2;
    path += ` C ${midpoint} ${current.y}, ${midpoint} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

function formatBucket(bucket: string, lang: AppLanguage): string {
  const date = new Date(bucket.length === 7 ? `${bucket}-01T12:00:00Z` : `${bucket}T12:00:00Z`);
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', bucket.length === 7
    ? { month: 'short', year: '2-digit' }
    : { day: 'numeric', month: 'short' });
}

function formatRevenue(value: number, lang: AppLanguage): string {
  return `৳${Math.round(value).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}`;
}

export function DashboardCharts({ lang, panelCls, mutedText }: Props) {
  const [range, setRange] = useState<AnalyticsRange>('3m');
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [sampledAt, setSampledAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const refresh = useCallback(async (selectedRange: AnalyticsRange) => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.getAdminAnalyticsOverview(selectedRange);
      setTrend(response.trend);
      setSampledAt(response.sampledAt);
      setActiveIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analytics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(range); }, [range, refresh]);

  const maxValue = Math.max(5000, ...trend.flatMap((item) => [item.students, item.enrollments, item.revenue]));
  const axisMax = Math.max(20000, Math.ceil(maxValue / 5000) * 5000);
  const xFor = (index: number) => trend.length <= 1 ? 340 : 48 + (index / (trend.length - 1)) * 570;
  const yFor = (value: number) => 208 - (value / axisMax) * 164;
  const pointsFor = (key: keyof Omit<TrendPoint, 'bucket'>) => trend.map((item, index) => ({ x: xFor(index), y: yFor(item[key]) }));
  const totals = useMemo(() => ({
    students: trend.reduce((sum, item) => sum + item.students, 0),
    enrollments: trend.reduce((sum, item) => sum + item.enrollments, 0),
    revenue: trend.reduce((sum, item) => sum + item.revenue, 0),
  }), [trend]);
  const labels: Record<AnalyticsRange, string> = { '7d': '7D', '30d': '30D', '3m': '3M', '1y': '1Y' };
  const activePoint = activeIndex === null ? null : trend[activeIndex];

  return (
    <section className={`aec-admin-glass-panel glow-panel relative overflow-hidden rounded-2xl p-5 sm:p-6 ${panelCls}`} data-testid="admin-analytics-overview">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold">{lang === 'bn' ? 'অ্যানালিটিক্স ওভারভিউ' : 'Analytics Overview'}</h3>
          <p className={`mt-1 text-[10px] ${mutedText}`}>{lang === 'bn' ? 'শিক্ষার্থী, ভর্তি ও যাচাইকৃত পেমেন্টের আয় · সরাসরি ডেটাবেস থেকে' : 'Students, enrollments & verified payment revenue · live database data'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-slate-950/55 p-1" role="group" aria-label="Analytics date range">
            {(Object.keys(labels) as AnalyticsRange[]).map((key) => (
              <button key={key} type="button" onClick={() => setRange(key)} aria-pressed={range === key}
                className={`rounded-lg px-3 py-2 text-[10px] font-black transition-all ${range === key ? 'bg-gradient-to-r from-orange-500 to-amber-400 text-white shadow-[0_0_18px_rgba(251,146,60,.4)]' : 'text-slate-300 hover:bg-white/10'}`}>
                {labels[key]}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void refresh(range)} disabled={loading} className="rounded-lg border border-orange-400/30 px-3 py-2 text-[10px] font-bold text-orange-300 disabled:opacity-50">
            {loading ? '…' : (lang === 'bn' ? 'রিফ্রেশ' : 'Refresh')}
          </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        {SERIES.map((item) => <div key={item.key} className="min-w-0 rounded-xl border border-white/10 bg-slate-950/35 p-3">
          <p className={`truncate text-[10px] font-semibold ${mutedText}`}>{lang === 'bn' ? item.labelBn : item.labelEn}</p>
          <p className="mt-1 truncate text-lg font-black tabular-nums sm:text-xl" style={{ color: item.color }}>
            {item.key === 'revenue' ? formatRevenue(totals.revenue, lang) : totals[item.key].toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}
          </p>
        </div>)}
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</p>}
      {loading && trend.length === 0 ? <p className={`py-16 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'অ্যানালিটিক্স ডেটা লোড হচ্ছে…' : 'Loading analytics data…'}</p>
        : trend.length > 0 ? <>
          <div className="mb-2 flex flex-wrap gap-x-5 gap-y-2 text-[10px] font-semibold">
            {SERIES.map((item) => <span key={item.key} className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color, boxShadow: `0 0 10px ${item.color}` }} />{lang === 'bn' ? item.labelBn : item.labelEn}</span>)}
          </div>
          <div className="relative">
            {activePoint && <div className="pointer-events-none absolute right-2 top-1 z-10 min-w-[170px] rounded-xl border border-sky-400/45 bg-slate-950/90 p-3 text-[10px] text-white shadow-[0_0_28px_rgba(56,189,248,.2)] backdrop-blur-xl">
              <p className="mb-2 font-extrabold text-sky-200">{formatBucket(activePoint.bucket, lang)}</p>
              {SERIES.map((item) => <div key={item.key} className="flex items-center justify-between gap-4 py-0.5"><span style={{ color: item.color }}>{lang === 'bn' ? item.labelBn : item.labelEn}</span><strong className="font-mono tabular-nums">{item.key === 'revenue' ? formatRevenue(activePoint.revenue, lang) : activePoint[item.key].toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</strong></div>)}
            </div>}
            <svg viewBox="0 0 640 254" role="img" aria-label={lang === 'bn' ? 'শিক্ষার্থী, ভর্তি এবং যাচাইকৃত আয়ের সময়ভিত্তিক চার্ট' : 'Smooth analytics chart for students, enrollments and verified revenue'}
              className={`h-64 w-full touch-pan-y overflow-visible transition-opacity ${loading ? 'opacity-50' : 'opacity-100'}`}
              onPointerMove={(event) => {
                if (!trend.length) return;
                const bounds = event.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
                setActiveIndex(Math.min(trend.length - 1, Math.round(ratio * (trend.length - 1))));
              }}
              onPointerLeave={() => setActiveIndex(null)}>
              <defs>
                <filter id="neonLineGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
                <linearGradient id="areaBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22d3ee" stopOpacity=".28" /><stop offset="100%" stopColor="#22d3ee" stopOpacity="0" /></linearGradient>
                <linearGradient id="areaOrange" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fbbf24" stopOpacity=".24" /><stop offset="100%" stopColor="#fbbf24" stopOpacity="0" /></linearGradient>
                <linearGradient id="areaPurple" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e879f9" stopOpacity=".24" /><stop offset="100%" stopColor="#e879f9" stopOpacity="0" /></linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((tick) => {
                const value = axisMax * (tick / 4);
                const y = 208 - (tick / 4) * 164;
                return <g key={tick}><line x1="42" y1={y} x2="620" y2={y} stroke="currentColor" opacity=".16" strokeDasharray="4 6" /><text x="34" y={y + 3} textAnchor="end" fill="currentColor" opacity=".65" fontSize="9" className="font-mono">{value >= 1000 ? `${value / 1000}K` : value}</text></g>;
              })}
              {SERIES.map((item) => {
                const points = pointsFor(item.key);
                const linePath = buildSmoothPath(points);
                const first = points[0];
                const last = points[points.length - 1];
                const areaPath = points.length ? `${linePath} L ${last.x} 208 L ${first.x} 208 Z` : '';
                return <g key={item.key}>
                  <path d={areaPath} fill={`url(#${item.area})`} />
                  <path d={linePath} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter="url(#neonLineGlow)" />
                  {points.map((point, index) => <circle key={trend[index].bucket} cx={point.x} cy={point.y} r={activeIndex === index ? 6.5 : 3.5} fill="#071225" stroke={item.color} strokeWidth={activeIndex === index ? 3 : 2} filter={activeIndex === index ? 'url(#neonLineGlow)' : undefined} />)}
                </g>;
              })}
              {activeIndex !== null && <line x1={xFor(activeIndex)} y1="36" x2={xFor(activeIndex)} y2="208" stroke="#ffffff" strokeOpacity=".7" strokeDasharray="4 5" strokeWidth="1.2" />}
              {trend.map((item, index) => (index === 0 || index === trend.length - 1 || index % Math.max(1, Math.ceil(trend.length / 6)) === 0)
                ? <text key={item.bucket} x={xFor(index)} y="239" textAnchor="middle" fill="currentColor" opacity=".7" fontSize="9">{formatBucket(item.bucket, lang)}</text> : null)}
            </svg>
          </div>
          {totals.students === 0 && totals.enrollments === 0 && totals.revenue === 0 && <p className={`text-center text-[10px] ${mutedText}`}>{lang === 'bn' ? 'নির্বাচিত সময়ে কোনো কার্যক্রম বা যাচাইকৃত পেমেন্ট রেকর্ড হয়নি।' : 'No student, enrollment or verified payment activity was recorded in this period.'}</p>}
        </> : <p className={`py-12 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'এই সময়ে কোনো অ্যানালিটিক্স ডেটা নেই।' : 'No analytics data is available for this period.'}</p>}
      {sampledAt && <p className={`mt-3 text-right text-[9px] ${mutedText}`}>{lang === 'bn' ? 'সর্বশেষ আপডেট: ' : 'Updated: '}{new Date(sampledAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p>}
      <p className={`mt-1 text-[10px] leading-5 ${mutedText}`}>{lang === 'bn' ? 'আয় শুধুমাত্র verified payment_transactions থেকে গণনা করা হয়; pending বা বাতিল পেমেন্ট অন্তর্ভুক্ত নয়।' : 'Revenue includes verified payment transactions only; pending and rejected payments are excluded.'}</p>
    </section>
  );
}
