import type { ReactNode } from 'react';

export interface AdminModuleDashboardStat {
  label: string;
  value: string | number;
  detail: string;
  onClick: () => void;
}

export interface AdminModuleDashboardAction {
  label: string;
  onClick: () => void;
}

const statAccents = [
  { dark: 'from-orange-400/20 via-amber-300/5', light: 'from-orange-100/90 via-amber-50/20', line: 'via-orange-400/80', number: 'text-orange-300' },
  { dark: 'from-cyan-400/20 via-sky-300/5', light: 'from-cyan-100/90 via-sky-50/20', line: 'via-cyan-400/80', number: 'text-cyan-300' },
  { dark: 'from-violet-400/20 via-fuchsia-300/5', light: 'from-violet-100/90 via-fuchsia-50/20', line: 'via-violet-400/80', number: 'text-violet-300' },
  { dark: 'from-emerald-400/20 via-teal-300/5', light: 'from-emerald-100/90 via-teal-50/20', line: 'via-emerald-400/80', number: 'text-emerald-300' },
];

export function AdminModuleDashboard({
  title,
  description,
  stats,
  actions,
  isDark = true,
  lang = 'en',
  children,
}: {
  title: string;
  description: string;
  stats: AdminModuleDashboardStat[];
  actions: AdminModuleDashboardAction[];
  isDark?: boolean;
  lang?: 'bn' | 'en';
  children?: ReactNode;
}) {
  const bn = lang === 'bn';
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const card = isDark
    ? 'border-white/10 bg-slate-950/70 text-white shadow-[0_12px_34px_rgba(2,6,23,.34)]'
    : 'border-slate-200/90 bg-white/90 text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,.06)]';
  const surface = isDark
    ? 'border-white/10 bg-slate-950/65 text-white shadow-[0_14px_36px_rgba(2,6,23,.24)]'
    : 'border-slate-200 bg-white/90 text-slate-900 shadow-sm';
  const action = isDark
    ? 'border-orange-300/25 bg-white/[.045] text-orange-100 hover:border-orange-200/70 hover:bg-orange-500/15 focus-visible:ring-offset-slate-950'
    : 'border-orange-200 bg-orange-50/80 text-orange-900 hover:border-orange-400 hover:bg-orange-100 focus-visible:ring-offset-white';

  return (
    <section className="aec-premium-module-dashboard space-y-5 sm:space-y-6" data-testid="admin-module-dashboard">
      <header className={`relative isolate overflow-hidden rounded-[1.65rem] border p-5 shadow-[0_22px_60px_rgba(249,115,22,.12)] sm:p-7 lg:p-8 ${isDark ? 'border-orange-300/20 bg-[linear-gradient(118deg,#080f22_0%,#111d38_52%,#271707_100%)] text-white' : 'border-orange-200/80 bg-[linear-gradient(118deg,#fff_0%,#fff7ed_56%,#ffedd5_100%)] text-slate-900'}`}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-30 [background-image:linear-gradient(rgba(255,255,255,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.08)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:linear-gradient(90deg,black,transparent)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 -z-10 h-72 w-72 rounded-full bg-orange-500/20 blur-[85px] motion-safe:animate-pulse" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-1/3 -z-10 h-56 w-56 rounded-full bg-cyan-400/10 blur-[75px]" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[.22em] ${isDark ? 'text-orange-300' : 'text-orange-700'}`}>
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50 motion-reduce:animate-none" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
            AEC · {bn ? 'মডিউল ওয়ার্কস্পেস' : 'Premium Admin Workspace'}
          </p>
          <span className={`rounded-full border px-3 py-1.5 text-[9px] font-extrabold tracking-[.14em] ${isDark ? 'border-white/15 bg-white/[.06] text-slate-300' : 'border-orange-200 bg-white/70 text-orange-800'}`}>{bn ? 'পরিচালনা কেন্দ্র' : 'CONTROL CENTER'}</span>
        </div>
        <h2 className="mt-4 max-w-4xl text-2xl font-black leading-tight tracking-tight sm:text-3xl lg:text-[2.1rem]">{title}</h2>
        <p className={`mt-2 max-w-3xl text-xs leading-6 sm:text-sm ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{description}</p>
        <div className={`mt-5 h-px w-full max-w-2xl bg-gradient-to-r ${isDark ? 'from-orange-300/70 via-white/20' : 'from-orange-400/70 via-orange-200'} to-transparent`} />
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={bn ? 'মূল সূচক' : 'Key performance indicators'}>
        {stats.map((stat, index) => {
          const accent = statAccents[index % statAccents.length];
          return (
            <button key={stat.label} type="button" onClick={stat.onClick} aria-label={`${stat.label}: ${stat.value}. ${stat.detail}`} title={bn ? `${stat.label} — বিস্তারিত খুলুন` : `Open ${stat.label}`} data-testid="admin-module-dashboard-stat" className={`group relative isolate min-w-0 cursor-pointer overflow-hidden rounded-2xl border p-4 text-left transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(249,115,22,.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 focus-visible:ring-offset-2 ${isDark ? 'focus-visible:ring-offset-slate-950' : 'focus-visible:ring-offset-white'} ${card}`}>
              <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br ${isDark ? accent.dark : accent.light} to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-100`} />
              <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 -z-10 h-28 w-28 rounded-full bg-orange-400/10 blur-3xl transition-transform duration-500 group-hover:scale-150" />
              <div className="flex items-start justify-between gap-2">
                <p className={`min-h-8 text-[11px] font-extrabold leading-5 ${muted}`}>{stat.label}</p>
                <span className="flex shrink-0 items-center gap-2"><span className={`rounded-lg border px-2 py-1 font-mono text-[9px] font-bold tabular-nums ${isDark ? 'border-white/10 bg-white/[.05] text-slate-500' : 'border-slate-200 bg-white/80 text-slate-400'}`}>{String(index + 1).padStart(2, '0')}</span><span aria-hidden="true" className={`text-sm font-black transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${isDark ? 'text-orange-300' : 'text-orange-600'}`}>↗</span></span>
              </div>
              <p className={`mt-2 break-words text-3xl font-black leading-none tracking-tight tabular-nums sm:text-[2.15rem] ${isDark ? accent.number + ' drop-shadow-[0_0_16px_rgba(251,146,60,.16)]' : 'text-slate-900'}`}>{typeof stat.value === 'number' ? stat.value.toLocaleString(bn ? 'bn-BD' : 'en-US') : stat.value}</p>
              <p className={`mt-2 min-h-8 text-[10px] leading-4 ${muted}`}>{stat.detail}</p>
              <div aria-hidden="true" className="mt-3 h-[3px] overflow-hidden rounded-full bg-slate-500/10"><div className={`h-full w-1/3 rounded-full bg-gradient-to-r from-transparent ${accent.line} to-transparent transition-all duration-700 group-hover:w-full`} /></div>
            </button>
          );
        })}
      </div>

      <section className={`relative isolate overflow-hidden rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 -z-10 h-44 w-44 rounded-full bg-orange-400/10 blur-3xl" />
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{bn ? 'দ্রুত কাজ' : 'Quick actions'}</h3>
            <p className={`mt-1 text-[11px] leading-5 ${muted}`}>{bn ? 'প্রয়োজনীয় ব্যবস্থাপনা অংশে সরাসরি যান।' : 'Jump straight into the tools you use most.'}</p>
          </div>
          <span className={`text-[9px] font-black uppercase tracking-[.16em] ${isDark ? 'text-orange-300/80' : 'text-orange-700/80'}`}>{bn ? 'দ্রুত প্রবেশ' : 'QUICK ACCESS'}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((item, index) => (
            <button key={item.label} type="button" onClick={item.onClick} className={`group/action inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-extrabold shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 active:translate-y-0 ${action}`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-black transition-colors ${isDark ? 'bg-orange-400/15 text-orange-200 group-hover/action:bg-orange-300/25' : 'bg-orange-200/70 text-orange-800 group-hover/action:bg-orange-200'}`}>{String(index + 1).padStart(2, '0')}</span>
              {item.label}
              <span aria-hidden="true" className="text-orange-400 transition-transform group-hover/action:translate-x-0.5">↗</span>
            </button>
          ))}
        </div>
      </section>
      {children && <div className="grid gap-4 xl:grid-cols-2">{children}</div>}
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          .aec-premium-module-dashboard *,
          .aec-premium-module-dashboard *::before,
          .aec-premium-module-dashboard *::after {
            animation-duration: .01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
          }
        }
      `}</style>
    </section>
  );
}
