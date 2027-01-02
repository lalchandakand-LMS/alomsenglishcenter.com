import { useCallback, useEffect, useId, useState } from 'react';
import { Eye, Info, RefreshCw, TrendingUp, UserCheck, Users } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { getDhakaDateKey } from '../utils/dhakaDate';
import type { AppLanguage } from '../i18n/translations';
import { ChartPointTargets } from './ChartPointTargets';

export function AdminVisitorAnalyticsPanel({ lang, panelCls, mutedText, isDark }: { lang: AppLanguage; panelCls: string; mutedText: string; isDark: boolean }) {
  const chartId = useId().replace(/:/g, '');
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminVisitorAnalytics>> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 30>(7);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [activePage, setActivePage] = useState<string | null>(null);
  const [pinnedPage, setPinnedPage] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await apiClient.getAdminVisitorAnalytics()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Visitor statistics could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const todayKey = getDhakaDateKey();
  const [todayYear, todayMonth, todayDay] = todayKey.split('-').map(Number);
  const dailyByDate = new Map((data?.daily || []).map((day) => [day.date, day]));
  const chartDays = Array.from({ length: range }, (_, index) => {
    // Build dates at 06:00 UTC (12:00 in Dhaka) so the calendar key is stable across device timezones.
    const date = new Date(Date.UTC(todayYear, todayMonth - 1, todayDay - (range - 1 - index), 6));
    const key = getDhakaDateKey(date);
    return { date, key, views: dailyByDate.get(key)?.views || 0, visitors: dailyByDate.get(key)?.visitors || 0 };
  });
  const chartMax = Math.max(10, Math.ceil(Math.max(...chartDays.map((day) => day.views), 0) / 10) * 10);
  const chartX = (index: number) => 42 + (index / Math.max(1, chartDays.length - 1)) * 520;
  const chartY = (value: number) => 174 - (value / chartMax) * 138;
  const linePoints = chartDays.map((day, index) => chartX(index) + ',' + chartY(day.views)).join(' ');
  const areaPoints = '42,174 ' + linePoints + ' ' + chartX(chartDays.length - 1) + ',174';
  const formatDay = (date: Date, includeMonth = false) => date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { ...(includeMonth ? { day: '2-digit', month: 'short' } : { day: '2-digit' }), timeZone: 'Asia/Dhaka' });
  const pageLabels: Record<string, string> = {
    '/': lang === 'bn' ? 'হোমপেজ' : 'Homepage',
    '/courses': lang === 'bn' ? 'কোর্সসমূহ' : 'Courses',
    '/teachers': lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Teachers',
    '/store': lang === 'bn' ? 'বুক স্টোর' : 'Book Store',
    '/programs/skills': lang === 'bn' ? 'স্কিল প্রোগ্রাম' : 'Skills Program',
  };
  const pageColors = ['from-orange-400 to-amber-300', 'from-cyan-400 to-blue-500', 'from-violet-400 to-fuchsia-500', 'from-emerald-400 to-teal-500', 'from-sky-400 to-indigo-500'];
  const average = data?.uniqueVisitors ? (data.totalViews / data.uniqueVisitors).toFixed(1) : '0.0';
  const cards = [
    { label: lang === 'bn' ? 'মোট পেজ ভিউ' : 'Total page views', value: data?.totalViews ?? 0, detail: (lang === 'bn' ? 'গড়ে ' : 'Avg. ') + average + (lang === 'bn' ? ' ভিউ / ভিজিটর' : ' views / visitor'), Icon: Eye, tone: 'cyan' },
    { label: lang === 'bn' ? 'মোট ইউনিক ভিজিটর' : 'Total unique visitors', value: data?.uniqueVisitors ?? 0, detail: lang === 'bn' ? 'পাবলিক পেজ' : 'Public pages', Icon: Users, tone: 'emerald' },
    { label: lang === 'bn' ? 'আজকের ভিজিট' : "Today's visits", value: data?.todayViews ?? 0, detail: lang === 'bn' ? 'আজ সক্রিয়' : 'Active today', Icon: TrendingUp, tone: 'orange' },
    { label: lang === 'bn' ? 'আজকের ইউনিক ভিজিটর' : "Today's unique visitors", value: data?.todayUniqueVisitors ?? 0, detail: lang === 'bn' ? 'নতুন ও রিটার্ন' : 'New & returning', Icon: UserCheck, tone: 'violet' },
  ];
  const tones: Record<string, string> = {
    cyan: isDark ? 'border-cyan-400/25 bg-cyan-400/[.06] text-cyan-300 shadow-cyan-500/10' : 'border-cyan-300 bg-cyan-50 text-cyan-800 shadow-cyan-100',
    emerald: isDark ? 'border-emerald-400/25 bg-emerald-400/[.06] text-emerald-300 shadow-emerald-500/10' : 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-emerald-100',
    orange: isDark ? 'border-orange-400/25 bg-orange-400/[.06] text-orange-300 shadow-orange-500/10' : 'border-orange-300 bg-orange-50 text-orange-800 shadow-orange-100',
    violet: isDark ? 'border-violet-400/25 bg-violet-400/[.06] text-violet-300 shadow-violet-500/10' : 'border-violet-300 bg-violet-50 text-violet-800 shadow-violet-100',
  };
  const pages = [...(data?.popularPages || [])].sort((a, b) => b.views - a.views).slice(0, 5);
  const selectedDay = chartDays[activeDay ?? chartDays.length - 1] ?? chartDays[chartDays.length - 1];
  const selectedPage = pages.find((page) => page.path === (activePage ?? pinnedPage));
  const number = (value: number) => value.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');
  return <section className={'aec-admin-glass-panel rounded-2xl border border-orange-400/20 p-5 sm:p-6 ' + panelCls} data-testid="admin-visitor-analytics">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-orange-400/30 bg-orange-400/10 text-orange-300 shadow-[0_0_22px_rgba(249,115,22,.18)]"><Eye className="h-5 w-5" /></span>
        <div><div className="flex items-center gap-2"><h3 className="text-sm font-extrabold">{lang === 'bn' ? 'ওয়েবসাইট ও পোস্ট ভিজিটর' : 'Website & Post Visitors'}</h3><span className="group relative"><Info className="h-3.5 w-3.5 cursor-help text-slate-400" /><span className="pointer-events-none absolute left-1/2 top-6 z-20 hidden w-64 -translate-x-1/2 rounded-lg border border-slate-500/20 bg-slate-950 p-2 text-[10px] font-normal text-slate-200 shadow-xl group-hover:block">{lang === 'bn' ? 'এই ফিচার চালুর পর থেকে নতুন ভিজিট গণনা হচ্ছে; আগের ভিজিটের তথ্য নেই।' : 'Tracking starts after deployment; historical visits are not available.'}</span></span></div>
        <p className={'mt-1 text-[10px] ' + mutedText}>{lang === 'bn' ? 'পাবলিক পেজের ভিজিট · Admin ও Student প্যানেল বাদ' : 'Public page traffic · Admin and student portals excluded'}</p></div>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex rounded-xl border border-slate-500/20 bg-slate-950/20 p-1">{[7, 30].map((days) => <button key={days} type="button" onClick={() => setRange(days as 7 | 30)} aria-pressed={range === days} className={'rounded-lg px-3 py-1.5 text-[10px] font-extrabold transition ' + (range === days ? 'bg-orange-500 text-white shadow-[0_0_14px_rgba(249,115,22,.3)]' : 'text-slate-400 hover:text-white')}>{lang === 'bn' ? (days === 7 ? '৭ দিন' : '৩০ দিন') : days + ' days'}</button>)}</div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="flex items-center gap-1.5 rounded-xl border border-orange-400/30 px-3 py-2 text-[10px] font-bold text-orange-300 transition hover:bg-orange-400/10 disabled:opacity-50"><RefreshCw className={'h-3.5 w-3.5 ' + (loading ? 'animate-spin' : '')} />{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</button>
      </div>
    </div>
    {error && <p role="alert" className="mb-3 rounded-lg bg-rose-500/10 p-3 text-xs text-rose-400">{error}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{cards.map(({ label, value, detail, Icon, tone }) => <div key={label} className={'rounded-2xl border p-3.5 shadow-lg backdrop-blur-xl transition hover:-translate-y-0.5 ' + tones[tone]}><div className="flex items-start justify-between gap-2"><p className="text-[10px] font-bold text-slate-400">{label}</p><span className="rounded-xl border border-current/20 bg-slate-950/20 p-2"><Icon className="h-4 w-4" /></span></div><p className={'mt-2 text-2xl font-black tabular-nums ' + (isDark ? 'text-white' : 'text-slate-900')}>{loading && !data ? '…' : Number(value).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p><p className="mt-1 text-[10px] font-medium opacity-80">{detail}</p></div>)}</div>
    <div className="mt-5 grid gap-4 xl:grid-cols-[.92fr_1.08fr]">
      <div className={'min-w-0 rounded-2xl border border-slate-500/15 p-4 ' + (isDark ? 'bg-slate-950/[.18]' : 'bg-white/70')}>
        <div className="mb-3 flex items-center justify-between gap-2"><h4 className="text-xs font-extrabold">{lang === 'bn' ? 'জনপ্রিয় পোস্ট / পেজ' : 'Popular posts & pages'}</h4><span className="text-[9px] text-slate-500">{lang === 'bn' ? 'শীর্ষ ৫' : 'TOP 5'}</span></div>
        {pages.length ? <div className="space-y-3">{pages.map((page, index) => {
          const percent = data?.totalViews ? Math.round((page.views / data.totalViews) * 100) : 0;
          const width = data?.totalViews ? Math.min(100, page.views / data.totalViews * 100) : 0;
          const label = pageLabels[page.path] || page.path;
          const selected = (activePage ?? pinnedPage) === page.path;
          return <button key={page.path} type="button" aria-pressed={pinnedPage === page.path}
            aria-label={`${label}: ${number(page.views)} (${percent}%)`}
            onPointerEnter={() => setActivePage(page.path)} onPointerLeave={() => setActivePage(null)}
            onFocus={() => setActivePage(page.path)} onBlur={() => setActivePage(null)}
            onClick={() => setPinnedPage(pinnedPage === page.path ? null : page.path)}
            className={`block w-full space-y-1.5 rounded-lg p-1.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 ${selected ? 'bg-slate-500/10' : ''}`}>
            <span className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-500/20 bg-slate-500/10 text-[10px] font-black">#{index + 1}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-extrabold">{label}</span><span className={`block truncate font-mono text-[10px] ${mutedText}`}>{page.path}</span></span>
              <span className="shrink-0 text-right"><span className="block text-xs font-black tabular-nums">{number(page.views)}</span><span className={`text-[10px] ${mutedText}`}>{percent}%</span></span>
            </span>
            <span className="ml-8 block h-2 overflow-hidden rounded-full bg-slate-500/15"><span className={`block h-full rounded-full bg-gradient-to-r ${pageColors[index % pageColors.length]}`} style={{ width: width + '%' }} /></span>
          </button>;
        })}</div> : <p className={'py-8 text-center text-xs ' + mutedText}>{loading ? (lang === 'bn' ? 'ডেটা লোড হচ্ছে…' : 'Loading visitor data…') : (lang === 'bn' ? 'এখনো কোনো পাবলিক পেজ ভিউ নেই।' : 'No public page views recorded yet.')}</p>}
        {selectedPage && <p className={`mt-3 rounded-lg bg-slate-500/10 p-2 text-xs ${mutedText}`} aria-live="polite">{pageLabels[selectedPage.path] || selectedPage.path} · {number(selectedPage.views)} {lang === 'bn' ? 'ভিউ' : 'views'} · {data?.totalViews ? Math.round(selectedPage.views / data.totalViews * 100) : 0}%</p>}
      </div>
      <div className={'min-w-0 rounded-2xl border border-slate-500/15 p-4 ' + (isDark ? 'bg-slate-950/[.18]' : 'bg-white/70')}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-xs font-extrabold">{lang === 'bn' ? 'ভিজিট ট্রেন্ড' : 'Visitor trend'}</h4><p className="mt-1 text-[9px] text-slate-500">{lang === 'bn' ? 'শেষ ' + (range === 7 ? '৭' : '৩০') + ' দিনের পেজ ভিউ' : 'Page views · last ' + range + ' days'}</p></div><div className="flex items-center gap-3 text-[9px]"><span className="flex items-center gap-1 text-orange-300"><i className="h-1.5 w-1.5 rounded-full bg-orange-400" />{lang === 'bn' ? 'পেজ ভিউ' : 'Views'}</span><span className="flex items-center gap-1 text-cyan-300"><i className="h-1.5 w-1.5 rounded-full bg-cyan-400" />{lang === 'bn' ? 'ইউনিক' : 'Unique'}</span></div></div>
        <div className="relative"><svg viewBox="0 0 590 212" role="group" aria-label={lang === 'bn' ? 'দৈনিক পেজ ভিউ চার্ট' : 'Daily page views chart'} className="h-[220px] w-full overflow-visible" onMouseLeave={() => setActiveDay(null)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setActiveDay(null); }}>
          <defs><linearGradient id={`${chartId}-area`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#F97316" stopOpacity=".32" /><stop offset="100%" stopColor="#F97316" stopOpacity="0" /></linearGradient><filter id={`${chartId}-glow`}><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
          {[0, 1, 2, 3].map((step) => { const value = chartMax - (chartMax / 3) * step; const y = 24 + step * 46; return <g key={step}><line x1="42" x2="562" y1={y} y2={y} stroke="currentColor" opacity=".12" strokeDasharray="3 5" /><text x="32" y={y + 3} textAnchor="end" fill="currentColor" opacity=".5" fontSize="9">{Math.round(value)}</text></g>; })}
          <polygon points={areaPoints} fill={`url(#${chartId}-area)`} /><polyline points={linePoints} fill="none" stroke="#FB923C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${chartId}-glow)`} />
          {chartDays.map((day, index) => <g key={day.key}><circle cx={chartX(index)} cy={chartY(day.views)} r={index === chartDays.length - 1 ? 5 : 2.5} fill={index === chartDays.length - 1 ? '#22D3EE' : '#FB923C'} stroke="#0B1220" strokeWidth="1.5"><title>{formatDay(day.date, true)}: {day.views} views · {day.visitors} unique</title></circle></g>)}
          {chartDays.filter((_, index) => range === 7 || index % 5 === 0 || index === chartDays.length - 1).map((day) => { const index = chartDays.findIndex((item) => item.key === day.key); return <text key={day.key} x={chartX(index)} y="198" textAnchor="middle" fill="currentColor" opacity=".58" fontSize="9">{formatDay(day.date)}</text>; })}
          {activeDay !== null && chartDays[activeDay] && <line x1={chartX(activeDay)} x2={chartX(activeDay)} y1="24" y2="174" stroke="currentColor" strokeDasharray="4 4" opacity=".5" pointerEvents="none" />}
          <ChartPointTargets positions={chartDays.map((_, index) => chartX(index))} left={42} right={562} top={20} bottom={178} onActivate={setActiveDay}
            labels={chartDays.map((day) => `${formatDay(day.date, true)} · ${number(day.views)} ${lang === 'bn' ? 'ভিউ' : 'views'} · ${number(day.visitors)} ${lang === 'bn' ? 'ইউনিক' : 'unique'}`)} />
        </svg><div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/[.04] px-3 py-2 text-xs" aria-live="polite"><span className={'font-bold ' + (isDark ? 'text-cyan-300' : 'text-cyan-800')}>{formatDay(selectedDay.date, true)}</span><span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{number(selectedDay.views)} {lang === 'bn' ? 'ভিউ' : 'views'} · {number(selectedDay.visitors)} {lang === 'bn' ? 'ইউনিক' : 'unique'}</span></div></div>
      </div>
    </div>
  </section>;
}

