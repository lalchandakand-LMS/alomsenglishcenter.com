import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/apiClient';
import type { CampusItem } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { EMPLOYEE_PERMISSION_PRESETS } from '../utils/employeePermissionPresets';

type EmployeeAccount = Awaited<ReturnType<typeof apiClient.getAdminEmployees>>['employees'][number];

const EMPLOYEE_PERMISSION_LABELS: Record<string, { bn: string; en: string }> = {
  'students.read': { bn: 'শিক্ষার্থী তালিকা দেখা', en: 'View student records' },
  'students.manage': { bn: 'শিক্ষার্থী তথ্য পরিচালনা', en: 'Manage student records' },
  'admissions.read': { bn: 'ভর্তি আবেদন দেখা', en: 'View admission applications' },
  'admissions.review': { bn: 'ভর্তি আবেদন যাচাই ও সিদ্ধান্ত', en: 'Review admission applications' },
  'payments.read': { bn: 'পেমেন্ট ও লেনদেন দেখা', en: 'View payments and transactions' },
  'payments.export': { bn: 'নিজ শাখার পেমেন্ট রিপোর্ট CSV এক্সপোর্ট', en: 'Export assigned-branch payment CSV' },
  'payments.verify': { bn: 'পেমেন্ট যাচাই ও অনুমোদন', en: 'Verify payments' },
  'attendance.read': { bn: 'উপস্থিতির রেকর্ড দেখা', en: 'View attendance records' },
  'attendance.manage': { bn: 'উপস্থিতি তৈরি ও সম্পাদনা', en: 'Manage attendance' },
  'courses.read': { bn: 'কোর্সের তথ্য দেখা', en: 'View courses' },
  'courses.manage': { bn: 'নিজ শাখার কোর্সের তথ্য সম্পাদনা', en: 'Edit courses in assigned branch' },
  'live_classes.read': { bn: 'লাইভ ক্লাস দেখা', en: 'View live classes' },
  'live_classes.manage': { bn: 'নিজ শাখার লাইভ ক্লাসের সময় ও শিরোনাম সম্পাদনা', en: 'Edit live class title and schedule in assigned branch' },
  'reports.read': { bn: 'রিপোর্ট ও পরিসংখ্যান দেখা', en: 'View reports and analytics' },
  'branches.read': { bn: 'শাখার তথ্য দেখা', en: 'View branch information' },
  'certificates.read': { bn: 'শাখার সার্টিফিকেট দেখা', en: 'View branch certificates' },
  'seo.manage': { bn: 'ওয়েবসাইট SEO পরিচালনা', en: 'Manage website SEO' },
  'marketing.promote': { bn: 'প্রমোশন ও ক্যাম্পেইন পরিচালনা', en: 'Manage promotions and campaigns' },
  'hr.directory.read': { bn: 'নিজ শাখার কর্মী তালিকা দেখা (সীমিত তথ্য)', en: 'View assigned-branch staff directory (limited fields)' },
  'support.tickets.manage': { bn: 'নিজ শাখার Support Ticket পরিচালনা', en: 'Manage support tickets in assigned branch' },
};

function getEmployeePermissionLabel(permission: string, lang: AppLanguage) {
  const known = EMPLOYEE_PERMISSION_LABELS[permission];
  if (known) return lang === 'bn' ? known.bn : known.en;
  const [resource, action] = permission.split('.');
  const resources: Record<string, string> = {
    students: lang === 'bn' ? 'শিক্ষার্থী' : 'Students',
    admissions: lang === 'bn' ? 'ভর্তি' : 'Admissions',
    payments: lang === 'bn' ? 'পেমেন্ট' : 'Payments',
    attendance: lang === 'bn' ? 'উপস্থিতি' : 'Attendance',
    courses: lang === 'bn' ? 'কোর্স' : 'Courses',
    live_classes: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live classes',
    reports: lang === 'bn' ? 'রিপোর্ট' : 'Reports',
    branches: lang === 'bn' ? 'শাখা' : 'Branches',
    hr: lang === 'bn' ? 'কর্মী তালিকা' : 'Staff directory',
    support: lang === 'bn' ? 'সাপোর্ট টিকিট' : 'Support tickets',
  };
  const actions: Record<string, string> = {
    read: lang === 'bn' ? 'দেখা' : 'View',
    manage: lang === 'bn' ? 'পরিচালনা' : 'Manage',
    review: lang === 'bn' ? 'যাচাই' : 'Review',
    verify: lang === 'bn' ? 'যাচাই ও অনুমোদন' : 'Verify',
  };
  return [resources[resource] || resource, actions[action] || action || ''].filter(Boolean).join(' — ');
}

export function AdminEmployeeManagementPanel({ campuses, lang, onNotify }: { campuses: CampusItem[]; lang: AppLanguage; onNotify: (message: string) => void }) {
  const [employees, setEmployees] = useState<EmployeeAccount[]>([]);
  const [auditEvents, setAuditEvents] = useState<Array<{ actorEmail: string; actorRole: string; actionType: string; summary: string; createdAt: string }>>([]);
  const [availablePermissions, setAvailablePermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState('');
  const [form, setForm] = useState({ displayName: '', email: '', phone: '', password: '', jobTitle: '', branchId: '', permissions: [] as string[] });
  const bn = lang === 'bn';
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.getAdminEmployees();
      setEmployees(result.employees);
      setAvailablePermissions(result.availablePermissions);
      try {
        const audit = await apiClient.getAdminEmployeeAudit();
        setAuditEvents(audit.events);
      } catch {
        setAuditEvents([]);
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to load employee accounts.');
    } finally { setLoading(false); }
  }, [onNotify]);
  useEffect(() => { void reload(); }, [reload]);
  const reset = () => {
    setEditingUid(null);
    setSelectedPreset('');
    setForm({ displayName: '', email: '', phone: '', password: '', jobTitle: '', branchId: campuses.find((item) => item.active !== false && !item.suspended)?.id || '', permissions: [] });
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editingUid) {
        await apiClient.updateEmployee(editingUid, { displayName: form.displayName, phone: form.phone, jobTitle: form.jobTitle, branchId: form.branchId, permissions: form.permissions });
        onNotify(bn ? 'কর্মচারীর তথ্য ও অনুমতি আপডেট হয়েছে। পুরোনো সেশন বাতিল হয়েছে।' : 'Employee details and permissions updated. Existing sessions were revoked.');
      } else {
        await apiClient.createEmployee(form);
        onNotify(bn ? 'কর্মচারী অ্যাকাউন্ট তৈরি হয়েছে।' : 'Employee account created.');
      }
      reset();
      await reload();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to save employee account.');
    } finally { setSaving(false); }
  };
  const edit = (employee: EmployeeAccount) => {
    setEditingUid(employee.user.uid);
    setSelectedPreset('');
    setForm({ displayName: employee.user.displayName, email: employee.user.email, phone: employee.user.phone || '', password: '', jobTitle: employee.jobTitle, branchId: employee.user.branchId || '', permissions: [...employee.permissions] });
  };
  const togglePermission = (permission: string) => setForm((current) => ({
    ...current,
    permissions: current.permissions.includes(permission) ? current.permissions.filter((item) => item !== permission) : [...current.permissions, permission],
  }));
  return (
    <section className="space-y-5 rounded-2xl border border-orange-400/20 bg-slate-950/5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-black">{bn ? 'কর্মচারী ব্যবস্থাপনা' : 'Employee Management'}</h2><p className="mt-1 text-xs text-slate-500">{bn ? 'একটি Admin অ্যাকাউন্টের অধীনে সীমিত অনুমতিসহ কর্মচারী তৈরি করুন।' : 'Create staff accounts under the single Admin with explicitly assigned permissions.'}</p></div>
        <span className="rounded-full bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-600">{employees.length} {bn ? 'কর্মচারী' : 'employees'}</span>
      </div>
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-500/15 bg-white/5 p-4 sm:grid-cols-2 xl:grid-cols-3">
        <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'পূর্ণ নাম' : 'Full name'} *</span><input required minLength={2} maxLength={100} value={form.displayName} onChange={(e) => setForm((v) => ({ ...v, displayName: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" /></label>
        <label className="space-y-1"><span className="block text-xs font-bold">Email *</span><input required type="email" disabled={Boolean(editingUid)} value={form.email} onChange={(e) => setForm((v) => ({ ...v, email: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm disabled:opacity-50" /></label>
        <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'মোবাইল' : 'Mobile'}</span><input value={form.phone} onChange={(e) => setForm((v) => ({ ...v, phone: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" /></label>
        {!editingUid && <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'প্রাথমিক পাসওয়ার্ড' : 'Initial password'} *</span><input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={form.password} onChange={(e) => setForm((v) => ({ ...v, password: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" /></label>}
        <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'পদবি / কাজের পরিচয়' : 'Job title'} *</span><input required minLength={2} maxLength={100} placeholder="e.g. Marketing Officer, Accountant, HR" value={form.jobTitle} onChange={(e) => setForm((v) => ({ ...v, jobTitle: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" /></label>
        <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'দায়িত্বের ধরন (ঐচ্ছিক)' : 'Role preset (optional)'}</span><select value={selectedPreset} onChange={(e) => { const preset = EMPLOYEE_PERMISSION_PRESETS.find((item) => item.key === e.target.value); setSelectedPreset(e.target.value); if (preset) setForm((v) => ({ ...v, jobTitle: preset.jobTitle, permissions: preset.permissions.filter((permission) => availablePermissions.includes(permission)) })); }} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm"><option value="">{bn ? 'কোনো preset নয় — নিজে নির্বাচন করুন' : 'No preset — choose manually'}</option>{EMPLOYEE_PERMISSION_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{preset.title}</option>)}</select><span className="block text-[10px] text-slate-500">{bn ? 'Preset নির্বাচন করলে অনুমতির তালিকা বদলে যাবে। সংরক্ষণের আগে সব অনুমতি যাচাই করুন। HR শুধু নিজ শাখার কর্মীর নাম, পদবি ও অ্যাকাউন্টের অবস্থা দেখতে পারবেন; Support Staff-এর জন্য এখনো আলাদা workspace তৈরি হয়নি।' : 'Selecting a preset replaces the permission selection. Review every permission before saving. HR can view only names, job titles and account status for their assigned branch; Support Staff still has no default access.'}</span></label>
        <label className="space-y-1"><span className="block text-xs font-bold">{bn ? 'নির্ধারিত শাখা' : 'Assigned branch'} *</span><select required value={form.branchId} onChange={(e) => setForm((v) => ({ ...v, branchId: e.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm"><option value="">{bn ? 'শাখা নির্বাচন করুন' : 'Select branch'}</option>{campuses.filter((item) => item.active !== false && !item.suspended).map((item) => <option key={item.id} value={item.id}>{bn ? item.nameBn : item.nameEn}</option>)}</select></label>
        <div className="sm:col-span-2 xl:col-span-3"><p className="mb-2 text-xs font-bold">{bn ? 'নির্দিষ্ট অনুমতি নির্বাচন করুন' : 'Select explicit permissions'}</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{availablePermissions.map((permission) => <label key={permission} className="flex min-w-0 items-start gap-2 rounded-lg border border-slate-500/15 p-3 text-xs leading-relaxed transition-colors hover:border-orange-400/40 hover:bg-orange-500/5"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-orange-500" checked={form.permissions.includes(permission)} onChange={() => togglePermission(permission)} /><span className="min-w-0"><span className="block font-bold">{getEmployeePermissionLabel(permission, lang)}</span></span></label>)}</div><p className="mt-2 text-[10px] text-slate-500">{bn ? 'পদবি নিজে থেকে কোনো অনুমতি দেয় না। কোনো অনুমতি না দিলে কর্মচারী শুধু নিজের প্রোফাইল দেখতে পারবে।' : 'Job titles never grant permissions automatically. With no permissions, an employee can only view their own profile.'}</p></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3"><button disabled={saving || !availablePermissions.length} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-50">{saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : editingUid ? (bn ? 'পরিবর্তন সংরক্ষণ' : 'Save changes') : (bn ? 'কর্মচারী তৈরি করুন' : 'Create employee')}</button>{editingUid && <button type="button" onClick={reset} className="rounded-xl border border-slate-500/25 px-4 py-2.5 text-xs font-bold">{bn ? 'বাতিল' : 'Cancel'}</button>}</div>
      </form>
      <div className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-sm font-extrabold">{bn ? 'কর্মচারী তালিকা' : 'Employee accounts'}</h3><button type="button" onClick={() => void reload()} className="rounded-lg border border-slate-500/25 px-3 py-1.5 text-xs font-bold">{bn ? 'রিফ্রেশ' : 'Refresh'}</button></div>
        {loading ? <p className="p-5 text-sm text-slate-500">{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p> : employees.length === 0 ? <p className="rounded-xl border border-dashed border-slate-500/30 p-5 text-sm text-slate-500">{bn ? 'এখনো কোনো কর্মচারী অ্যাকাউন্ট নেই।' : 'No employee accounts have been created yet.'}</p> : employees.map((employee) => <article key={employee.user.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-4"><div className="min-w-0"><p className="truncate text-sm font-extrabold">{employee.user.displayName} <span className="font-normal text-slate-500">· {employee.jobTitle}</span></p><p className="mt-1 truncate text-xs text-slate-500">{employee.user.email} · {employee.user.branchId} · {employee.permissions.length} permissions · {employee.user.active ? (bn ? 'সক্রিয়' : 'Active') : (bn ? 'নিষ্ক্রিয়' : 'Inactive')}</p></div><div className="flex gap-2"><button type="button" onClick={() => edit(employee)} className="rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-bold">{bn ? 'সম্পাদনা' : 'Edit access'}</button><button type="button" onClick={async () => { try { await apiClient.updateEmployee(employee.user.uid, { active: !employee.user.active }); await reload(); onNotify(bn ? 'কর্মচারীর অ্যাকাউন্ট স্ট্যাটাস পরিবর্তন হয়েছে।' : 'Employee account status updated.'); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to update account.'); } }} className="rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-bold">{employee.user.active ? (bn ? 'নিষ্ক্রিয়' : 'Deactivate') : (bn ? 'সক্রিয়' : 'Reactivate')}</button></div></article>)}
      </div>
      <section className="space-y-3 rounded-2xl border border-slate-500/15 bg-white/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="text-sm font-extrabold">{bn ? 'কর্মচারী কার্যক্রমের Audit Log' : 'Employee activity audit log'}</h3><p className="mt-1 text-[11px] text-slate-500">{bn ? 'কর্মচারী তৈরি, অনুমতি পরিবর্তন এবং কর্মচারীদের করা কাজের সর্বশেষ ১০০টি রেকর্ড।' : 'Latest 100 employee account changes and employee-performed actions.'}</p></div>
          <span className="rounded-full border border-slate-500/20 px-3 py-1 text-[10px] font-bold">{auditEvents.length} {bn ? 'রেকর্ড' : 'events'}</span>
        </div>
        {auditEvents.length === 0 ? <p className="rounded-xl border border-dashed border-slate-500/25 p-4 text-xs text-slate-500">{bn ? 'এখনো কোনো কর্মচারী কার্যক্রম পাওয়া যায়নি।' : 'No employee activity has been recorded yet.'}</p> : <div className="max-h-[26rem] space-y-2 overflow-y-auto pr-1">
          {auditEvents.map((event, index) => <article key={event.createdAt + event.actionType + event.actorEmail + index} className="rounded-xl border border-slate-500/15 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-extrabold">{event.actionType.replaceAll('_', ' ')}</p><time className="text-[10px] text-slate-500">{Number.isNaN(Date.parse(event.createdAt)) ? event.createdAt : new Date(event.createdAt).toLocaleString()}</time></div>
            <p className="mt-1 text-[11px] text-slate-500">{event.actorEmail} · {event.actorRole}</p>
            <p className="mt-2 break-words text-xs leading-relaxed">{event.summary}</p>
          </article>)}
        </div>}
      </section>
    </section>
  );
}
