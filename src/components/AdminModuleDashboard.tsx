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
      <header className="relative isolate overflow-hidden rounded-3xl border border-orange-400/35 bg-gradient-to-br from-slate-950/95 via-slate-900/95 to-orange-950/45 p-5 text-white shadow-[0_18px_55px_rgba(249,115,22,0.14)] sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-1/3 -top-24 -z-10 h-48 rotate-[-12deg] bg-[linear-gradient(90deg,transparent,rgba(251,146,60,0.10),rgba(253,224,71,0.28),rgba(251,146,60,0.10),transparent)] blur-xl aec-module-light-sweep motion-safe:animate-[aec-module-sweep_7s_ease-in-out_infinite]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 h-56 w-56 rounded-full bg-orange-500/20 blur-3xl motion-safe:animate-pulse" />
        <p className="text-[10px] font-black uppercase tracking-[.22em] text-orange-300">AEC · Module Workspace</p>
        <h2 className="mt-2 text-2xl font-black drop-shadow-[0_0_18px_rgba(251,146,60,0.25)] sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">{description}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <article
            key={stat.label}
            className="group relative isolate overflow-hidden rounded-2xl border border-orange-300/20 bg-slate-950/75 p-4 shadow-[0_8px_28px_rgba(2,6,23,0.35)] transition duration-300 hover:-translate-y-1 hover:border-orange-300/65 hover:shadow-[0_12px_34px_rgba(249,115,22,0.20),0_0_18px_rgba(251,146,60,0.12)]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -inset-px -z-10 rounded-[inherit] bg-[radial-gradient(240px_circle_at_50%_0%,rgba(249,115,22,0.18),transparent_72%)] opacity-70 transition-opacity duration-300 group-hover:opacity-100" />
            <div aria-hidden="true" className="pointer-events-none absolute -left-1/2 top-0 h-full w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-amber-200/10 to-transparent opacity-0 transition-all duration-700 group-hover:left-[130%] group-hover:opacity-100" />
            <div className="relative">
              <p className="text-xs font-bold text-slate-400">{stat.label}</p>
              <p className="mt-2 text-3xl font-black tabular-nums text-orange-300 drop-shadow-[0_0_12px_rgba(253,186,116,0.28)]">{typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}</p>
              <p className="mt-1 text-[11px] text-slate-500">{stat.detail}</p>
            </div>
            <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-orange-300/55 to-transparent opacity-60" />
          </article>
        ))}
      </div>
      <section className="relative overflow-hidden rounded-2xl border border-orange-300/20 bg-slate-950/65 p-4 shadow-[0_10px_32px_rgba(2,6,23,0.25)] sm:p-5">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative">
          <h3 className="text-sm font-black text-white">Quick actions</h3>
          <p className="mt-1 text-xs text-slate-400">Open the relevant management screen without searching through unrelated modules.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="rounded-xl border border-orange-300/35 bg-gradient-to-r from-orange-500/15 to-amber-400/10 px-4 py-2.5 text-xs font-extrabold text-orange-100 shadow-[0_0_0_rgba(249,115,22,0)] transition duration-200 hover:-translate-y-0.5 hover:border-amber-200/75 hover:bg-orange-500/25 hover:shadow-[0_0_22px_rgba(249,115,22,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 active:translate-y-0"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      <style>{`
        @keyframes aec-module-sweep {
          0%, 100% { transform: translateX(-18%) rotate(-12deg); opacity: .35; }
          50% { transform: translateX(42%) rotate(-12deg); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .aec-module-light-sweep { animation: none !important; }
        }
      `}</style>
    </section>
  );
}
