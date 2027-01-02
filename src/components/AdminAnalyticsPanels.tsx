import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChartPointTargets } from './ChartPointTargets';
import { apiClient } from '../lib/apiClient';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';

export function AdminVisitorAnalyticsSummary({ lang, panelCls, mutedText, onDetails }: { lang: AppLanguage; panelCls: string; mutedText: string; onDetails: () => void }) {
  const [summary, setSummary] = useState<{ todayUniqueVisitors: number; totalViews: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiClient.getAdminVisitorAnalytics();
      setSummary({ todayUniqueVisitors: data.todayUniqueVisitors, totalViews: data.totalViews });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load visitor summary.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${panelCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-sm font-black">{lang === 'bn' ? 'ভিজিটর অ্যানালিটিক্স সারাংশ' : 'Visitor analytics summary'}</h3><p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'মূল ড্যাশবোর্ডে সংক্ষিপ্ত পরিসংখ্যান; বিস্তারিত আলাদা পৃষ্ঠায়।' : 'A compact overview here; detailed analytics lives on its own page.'}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-xl border border-slate-500/25 px-3 py-2 text-xs font-bold disabled:opacity-50">{loading ? (lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading…') : (lang === 'bn' ? 'রিফ্রেশ' : 'Refresh')}</button>
          <button type="button" onClick={onDetails} className="rounded-xl border border-orange-400/35 bg-orange-500/10 px-3 py-2 text-xs font-bold text-orange-600">{lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View details'} →</button>
        </div>
      </div>
      {error ? <p role="alert" className="mt-3 text-xs text-rose-500">{error}</p> : loading && !summary ? <p className={`mt-4 py-3 text-xs ${mutedText}`}>{lang === 'bn' ? 'ভিজিটর ডেটা লোড হচ্ছে…' : 'Loading visitor data…'}</p> : summary && <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang === 'bn' ? 'আজকের ইউনিক ভিজিটর' : 'Unique visitors today'}</p><strong className="mt-1 block text-2xl font-black text-orange-500">{summary.todayUniqueVisitors.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</strong></div><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang === 'bn' ? 'মোট পেজ ভিউ' : 'Total page views'}</p><strong className="mt-1 block text-2xl font-black text-orange-500">{summary.totalViews.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</strong></div></div>}
    </section>
  );
}


type AdminAnalyticsRange = '7d' | '30d' | '3m' | '12m';

export function AdminAnalyticsOverviewPanel({ lang, panelCls, mutedText, isDark }: { lang: AppLanguage; panelCls: string; mutedText: string; isDark: boolean }) {
  const chartId = useId().replace(/:/g, '');
  const [range, setRange] = useState<AdminAnalyticsRange>('30d');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminAnalyticsOverview>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const refresh = useCallback(async (selectedRange: AdminAnalyticsRange) => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    setHoverIndex(null);
    try {
      const result = await apiClient.getAdminAnalyticsOverview(selectedRange);
      if (id === requestId.current) setData(result);
    } catch (err) {
      if (id === requestId.current) setError(err instanceof Error ? err.message : 'Analytics could not be loaded.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);
  useEffect(() => { setData(null); void refresh(range); return () => { requestId.current++; }; }, [range, refresh]);

  const trend = data?.trend || [];
  const maxFor = (key: 'students' | 'enrollments' | 'revenue') => Math.max(1, ...trend.map((item) => item[key]));
  const xFor = (index: number) => trend.length <= 1 ? 320 : 42 + (index / (trend.length - 1)) * 556;
  const yFor = (value: number, key: 'students' | 'enrollments' | 'revenue') => 196 - (value / maxFor(key)) * 150;
  const valueFor = (key: 'students' | 'enrollments' | 'revenue', index: number) => trend[index][key];
  const pathFor = (key: 'students' | 'enrollments' | 'revenue') => {
    const points = trend.map((_, index) => ({ x: xFor(index), y: yFor(valueFor(key, index), key) }));
    if (!points.length) return '';
    return points.reduce((path, point, index) => {
      if (index === 0) return `M ${point.x} ${point.y}`;
      const previous = points[index - 1];
      const midX = (previous.x + point.x) / 2;
      return `${path} C ${midX} ${previous.y}, ${midX} ${point.y}, ${point.x} ${point.y}`;
    }, '');
  };
  const formatBucket = (bucket: string) => {
    const date = new Date(bucket.length === 7 ? `${bucket}-01T12:00:00Z` : `${bucket}T12:00:00Z`);
    return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', bucket.length === 7
      ? { month: 'short', year: '2-digit' }
      : { day: 'numeric', month: 'short' });
  };
  const totals = {
    students: trend.reduce((sum, item) => sum + item.students, 0),
    enrollments: trend.reduce((sum, item) => sum + item.enrollments, 0),
    revenue: trend.reduce((sum, item) => sum + item.revenue, 0),
  };
  const rangeLabels: Record<AdminAnalyticsRange, string> = {
    '7d': '7D',
    '30d': '30D',
    '3m': '3M',
    '12m': '1Y',
  };
  const series = [
    { key: 'students' as const, label: lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'New Students', color: isDark ? '#22D3EE' : '#087A91' },
    { key: 'enrollments' as const, label: lang === 'bn' ? 'ভর্তি' : 'Enrollments', color: isDark ? '#FBBF24' : '#A65B08' },
    { key: 'revenue' as const, label: lang === 'bn' ? 'যাচাইকৃত আয়' : 'Verified Revenue', color: isDark ? '#E879F9' : '#A323AE' },
  ];
  return (
    <section className={`aec-admin-glass-panel rounded-2xl p-5 sm:p-6 ${panelCls}`} data-testid="admin-analytics-overview">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold">{lang === 'bn' ? 'অ্যানালিটিক্স ওভারভিউ' : 'Analytics Overview'}</h3>
          <p className={`mt-1 text-[10px] ${mutedText}`}>{lang === 'bn' ? 'শিক্ষার্থী, ভর্তি এবং যাচাইকৃত আয়—সরাসরি ডেটাবেস থেকে' : 'Students, enrollments and verified revenue · live database trends'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-sky-400/15 bg-slate-950/35 p-1" role="group" aria-label={lang === 'bn' ? 'অ্যানালিটিক্স সময়সীমা' : 'Analytics date range'}>
            {(Object.keys(rangeLabels) as AdminAnalyticsRange[]).map((key) => <button key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)} className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${range === key ? 'bg-gradient-to-r from-orange-600 to-amber-400 text-white shadow-[0_0_14px_rgba(249,115,22,.28)]' : 'text-slate-400 hover:text-white hover:bg-sky-400/10'}`}>{rangeLabels[key]}</button>)}
          </div>
          <button type="button" onClick={() => void refresh(range)} disabled={loading} className="rounded-lg border border-orange-400/30 px-3 py-2 text-[10px] font-bold text-orange-500 disabled:opacity-50">
            {loading ? (lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading…') : (lang === 'bn' ? 'রিফ্রেশ' : 'Refresh')}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mb-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-500">{error}</p>}
      <div className="mb-4 grid grid-cols-3 gap-2">
        {series.map((item) => <div key={item.key} className="min-w-0 rounded-xl border border-white/10 bg-slate-950/25 p-3">
          <p className={`truncate text-[10px] font-semibold ${mutedText}`}>{item.label}</p>
          <p className="mt-1 text-xl font-black tabular-nums" style={{ color: item.color }}>{item.key === 'revenue' ? formatLocalizedBdt(totals[item.key], lang) : totals[item.key].toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p>
        </div>)}
      </div>
      <div className="relative">
        {loading && !data && <p className={`py-16 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'অ্যানালিটিক্স ডেটা লোড হচ্ছে…' : 'Loading analytics data…'}</p>}
        {data && trend.length > 0 && <>
          <div className="mb-2 flex flex-wrap gap-x-5 gap-y-2 text-[10px] font-semibold">
            {series.map((item) => <span key={item.key} className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span>)}
          </div>
          <svg viewBox="0 0 640 244" role="group" aria-label={lang === 'bn' ? 'নতুন শিক্ষার্থী, ভর্তি এবং যাচাইকৃত আয়ের সময়ভিত্তিক চার্ট' : 'Time-series chart of new students, enrollments and verified revenue'} className={`h-56 w-full overflow-visible transition-opacity ${loading ? 'opacity-50' : 'opacity-100'}`} onMouseLeave={() => setHoverIndex(null)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHoverIndex(null); }}>
            {[46, 96, 146, 196].map((y) => <line key={y} x1="36" y1={y} x2="604" y2={y} stroke="currentColor" opacity=".12" strokeDasharray="4 5" />)}
            {hoverIndex !== null && trend[hoverIndex] && <line x1={xFor(hoverIndex)} y1="38" x2={xFor(hoverIndex)} y2="202" stroke="#f8fafc" strokeOpacity=".72" strokeDasharray="4 5" strokeWidth="1.5" pointerEvents="none" />}
            <defs><filter id={`${chartId}-glow`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter><linearGradient id={`${chartId}-area`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22D3EE" stopOpacity=".18" /><stop offset="100%" stopColor="#22D3EE" stopOpacity="0" /></linearGradient></defs>
            {series.map((item) => <g key={item.key}><path d={pathFor(item.key) + ` L ${xFor(Math.max(0, trend.length - 1))} 202 L ${xFor(0)} 202 Z`} fill={item.key === 'students' ? `url(#${chartId}-area)` : item.color} opacity={item.key === 'students' ? 1 : .045} /><path d={pathFor(item.key)} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${chartId}-glow)`} /></g>)}
            {trend.map((item, index) => <g key={item.bucket}>
              {series.map((line) => <circle key={line.key} cx={xFor(index)} cy={yFor(valueFor(line.key, index), line.key)} r={hoverIndex === index ? 5.5 : 3.5} fill="#0B1530" stroke={line.color} strokeWidth="2.5"><title>{line.label}: {line.key === 'revenue' ? formatLocalizedBdt(valueFor(line.key, index), lang) : valueFor(line.key, index).toLocaleString()} · {formatBucket(item.bucket)}</title></circle>)}
              {(index === 0 || index === trend.length - 1 || index % Math.max(1, Math.ceil(trend.length / 6)) === 0) && <text x={xFor(index)} y="229" textAnchor="middle" fill={hoverIndex === index ? "#f8fafc" : "currentColor"} opacity={hoverIndex === index ? 1 : .7} fontSize="10">{formatBucket(item.bucket)}</text>}
            </g>)}
            <ChartPointTargets positions={trend.map((_, index) => xFor(index))} left={36} right={604} top={30} bottom={207} onActivate={setHoverIndex}
              labels={trend.map((item) => `${formatBucket(item.bucket)} · ${series[0].label}: ${item.students.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} · ${series[1].label}: ${item.enrollments.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} · ${series[2].label}: ${formatLocalizedBdt(item.revenue, lang)}`)} />
          </svg>
          {hoverIndex !== null && trend[hoverIndex] && <div className={`pointer-events-none absolute right-2 top-2 z-10 rounded-xl border px-3 py-2 text-xs shadow-xl ${isDark ? 'border-white/15 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-900'}`}>
            <p className="mb-1 font-bold">{formatBucket(trend[hoverIndex].bucket)}</p>
            {series.map((item) => <p key={item.key} className="font-bold" style={{ color: item.color }}>{item.label}: {item.key === 'revenue' ? formatLocalizedBdt(trend[hoverIndex][item.key], lang) : trend[hoverIndex][item.key].toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p>)}
          </div>}
          {totals.students === 0 && totals.enrollments === 0 && totals.revenue === 0 && <p className={`text-center text-[10px] ${mutedText}`}>{lang === 'bn' ? 'নির্বাচিত সময়ে এখনো কোনো কার্যক্রম রেকর্ড হয়নি।' : 'No activity has been recorded in this period yet.'}</p>}
        </>}
        {error && !data && <p className={`py-10 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'ডেটা পাওয়া যায়নি। আবার চেষ্টা করুন।' : 'Analytics data unavailable. Please retry.'}</p>}
      </div>
      <p className={`mt-3 text-[10px] leading-5 ${mutedText}`}>{lang === 'bn' ? 'চার্টের প্রতিটি লাইন নিজস্ব স্কেলে স্বাভাবিকীকৃত; সঠিক সংখ্যা ও BDT পরিমাণ উপরের মোট এবং hover tooltip-এ দেখুন। নতুন শিক্ষার্থী = নিবন্ধনের তারিখ; ভর্তি = ভর্তি রেকর্ডের তারিখ; যাচাইকৃত আয় = Admin-অনুমোদিত পেমেন্ট। Pending ও rejected পেমেন্ট আয় নয়।' : 'Each series is independently normalized for visual comparison; use the totals and hover tooltip for exact counts and BDT values. New students use account creation dates; enrollments use enrollment dates; verified revenue includes only Admin-approved payments. Pending and rejected payments are excluded.'}</p>
      {data?.sampledAt && <p className={`mt-1 text-right text-[9px] ${mutedText}`}>{lang === 'bn' ? 'সর্বশেষ আপডেট: ' : 'Updated: '}{new Date(data.sampledAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p>}
    </section>
  );
}
