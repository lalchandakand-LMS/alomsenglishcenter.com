import type { ReactNode } from 'react';

export interface AdminModuleDashboardStat {
  label: string;
  value: string | number;
  detail: string;
}

export interface AdminModuleDashboardAction {
  label: string;
  onClick: () => void;
}

export function AdminModuleDashboard({
  title,
  description,
  stats,
  actions,
}: {
  title: string;
  description: string;
  stats: AdminModuleDashboardStat[];
  actions: AdminModuleDashboardAction[];
}) {
  return (
    <section className="space-y-5" data-testid="admin-module-dashboard">
      <header className="rounded-3xl border border-orange-400/20 bg-gradient-to-br from-slate-950/95 via-slate-900/90 to-orange-950/30 p-5 text-white shadow-xl sm:p-7">
        <p className="text-[10px] font-black uppercase tracking-[.22em] text-orange-300">AEC · Module Workspace</p>
        <h2 className="mt-2 text-2xl font-black sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">{description}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <article key={stat.label} className="rounded-2xl border border-slate-400/15 bg-slate-950/70 p-4 shadow-lg">
            <p className="text-xs font-bold text-slate-400">{stat.label}</p>
            <p className="mt-2 text-3xl font-black tabular-nums text-orange-300">{typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}</p>
            <p className="mt-1 text-[11px] text-slate-500">{stat.detail}</p>
          </article>
        ))}
      </div>
      <section className="rounded-2xl border border-slate-400/15 bg-slate-950/60 p-4 sm:p-5">
        <h3 className="text-sm font-black text-white">Quick actions</h3>
        <p className="mt-1 text-xs text-slate-400">Open the relevant management screen without searching through unrelated modules.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((action) => (
            <button key={action.label} type="button" onClick={action.onClick} className="rounded-xl border border-orange-300/25 bg-orange-500/10 px-4 py-2.5 text-xs font-extrabold text-orange-100 transition hover:bg-orange-500/20">
              {action.label}
            </button>
          ))}
        </div>
      </section>
    </section>
  );
}
