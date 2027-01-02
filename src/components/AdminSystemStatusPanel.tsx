import { Database, FileClock, HardDrive, Server } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import type { apiClient } from '../lib/apiClient';

type Props = {
  lang: AppLanguage;
  isDark: boolean;
  panelCls: string;
  health: Awaited<ReturnType<typeof apiClient.getHealth>> | null;
  healthError: boolean;
  backup: Awaited<ReturnType<typeof apiClient.getUpdateCenterStatus>> | null;
  backupError: boolean;
  auditCount: number;
  onBackup: () => void;
  onAudit: () => void;
};

export function AdminSystemStatusPanel({ lang, isDark, panelCls, health, healthError, backup, backupError, auditCount, onBackup, onAudit }: Props) {
  const bn = lang === 'bn';
  const locale = bn ? 'bn-BD' : 'en-US';
  const state = health?.ok ? 'online' : healthError || health ? 'unavailable' : 'checking';
  const stateText = state === 'online' ? (bn ? 'অনলাইন' : 'Online') : state === 'checking' ? (bn ? 'যাচাই হচ্ছে' : 'Checking') : (bn ? 'পাওয়া যায়নি' : 'Unavailable');
  const created = backup?.backups?.[0]?.createdAt;
  const date = created ? new Date(created) : null;
  const backupText = backupError ? (bn ? 'অবস্থা পাওয়া যায়নি' : 'Status unavailable')
    : !backup ? (bn ? 'যাচাই হচ্ছে' : 'Checking')
      : date && Number.isFinite(date.getTime()) ? date.toLocaleString(locale, { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' })
        : (bn ? 'ব্যাকআপ পাওয়া যায়নি' : 'No backup found');
  const items = [
    { Icon: Server, name: bn ? 'সার্ভার' : 'Server', value: stateText, tone: state === 'online' ? 'good' : 'pending' },
    { Icon: Database, name: bn ? 'ডেটাবেস' : 'Database', value: health?.ok ? health.dbClient : (bn ? 'নিশ্চিত নয়' : 'Unconfirmed'), tone: 'neutral' },
    { Icon: HardDrive, name: bn ? 'সর্বশেষ ব্যাকআপ' : 'Latest backup', value: backupText, tone: backup?.backups?.length && !backupError ? 'good' : 'pending' },
    { Icon: FileClock, name: bn ? 'অডিট রেকর্ড' : 'Audit entries', value: auditCount.toLocaleString(locale), tone: 'neutral' },
  ];
  const tones: Record<string, string> = isDark
    ? { good: 'text-emerald-300 bg-emerald-400/10', pending: 'text-amber-300 bg-amber-400/10', neutral: 'text-sky-300 bg-sky-400/10' }
    : { good: 'text-emerald-800 bg-emerald-50', pending: 'text-amber-800 bg-amber-50', neutral: 'text-sky-800 bg-sky-50' };
  return <section className={`aec-admin-glass-panel min-w-0 rounded-2xl p-5 ${panelCls} xl:col-span-3`}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-extrabold">{bn ? 'সিস্টেমের অবস্থা' : 'System Health'}</h3>
      <span role="status" className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${tones[state === 'online' ? 'good' : 'pending']}`}>
        <i aria-hidden="true" className="h-2 w-2 rounded-full bg-current" /> API · {stateText}
      </span>
    </div>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
      {items.map(({ Icon, name, value, tone }) => <div key={name} className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-500/20 p-2.5" title={`${name}: ${value}`}>
        <span className={`shrink-0 rounded-lg p-2 ${tones[tone]}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0"><p className="text-xs font-semibold opacity-80">{name}</p><p className="break-words text-sm font-bold">{value}</p></div>
      </div>)}
    </div>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" onClick={onBackup} className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-2 text-xs font-bold">{bn ? 'ব্যাকআপ খুলুন' : 'Backup'} →</button>
      <button type="button" onClick={onAudit} className="rounded-lg border border-violet-500/35 bg-violet-500/10 px-2 py-2 text-xs font-bold">{bn ? 'অডিট লগ খুলুন' : 'Audit logs'} →</button>
    </div>
  </section>;
}
