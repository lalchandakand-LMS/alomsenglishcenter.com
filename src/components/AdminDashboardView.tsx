import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  Download,
  Eye,
  FileCheck2,
  FolderKanban,
  Globe,
  GraduationCap,
  HeartHandshake,
  History,
  IdCard,
  Image as ImageIcon,
  Info,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  List,
  Lock,
  Megaphone,
  MoreHorizontal,
  Palette,
  Plus,
  PlugZap,
  Printer,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  TicketPercent,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  Video,
  Wallet,
  XCircle,
} from 'lucide-react';
import adminHeroArtwork from '../assets/images/hero_aloms_english_1795966049002.jpg';
import { SupportTicketsPanel } from './SupportTicketsPanel';
import { ApiError, apiClient } from '../lib/apiClient';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import type {
  ActivityLog,
  TeacherVerificationAuditEvent,
  AdmissionApplication,
  AdminAnalyticsSummary,
  AppNotification,
  Assignment,
  AssignmentSubmission,
  AppView,
  AttendanceRecord,
  BranchManagerProfile,
  CampusItem,
  CategoryDefinition,
  Coupon,
  Course,
  CourseBatch,
  CourseLevel,
  Enrollment,
  Exam,
  GuardianReport,
  LiveClass,
  Lesson,
  QuizQuestion,
  PaymentGatewayOption,
  PaymentTransaction,
  SiteSettings,
  UserProfile,
  UserRole,
} from '../types/lms';
import {
  computeAdminAnalytics,
  computePaymentSummary,
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  sanitizeSlug,
  isStoreProductCategory,
  getExternalMeetingProvider,
  isSafeExternalHttpUrl,
  STORE_PRODUCT_CATEGORIES,
} from '../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { getDhakaDateKey } from '../utils/dhakaDate';
import { downloadPaymentReceipt, getPaymentReceiptBranding, printPaymentReceipt } from '../utils/paymentReceipt';
import { ImagePickerField } from './ImagePickerField';
import { AdminUpdateCenterTab } from './AdminUpdateCenterTab';
import { AdminAddonManagerTab } from './AdminAddonManagerTab';
import { AdminWebsiteCmsTab } from './AdminWebsiteCmsTab';
import { AdminStoreInventoryPanel } from './AdminStoreInventoryPanel';
import { AdminRefundLedgerTab } from './AdminRefundLedgerTab';
import { AdminAppControlTab } from './AdminAppControlTab';
import { AdminVisualEffectsPanel } from './AdminVisualEffectsPanel';
import { AdminMediaLibraryTab } from './AdminMediaLibraryTab';
import { AdminStudentIdCardsTab } from './AdminStudentIdCardsTab';
import { AdminCertificatesPanel } from './AdminCertificatesPanel';
import { MarketingWorkspace } from './MarketingWorkspace';
import { AdminModuleDashboard } from './AdminModuleDashboard';
import { EMPLOYEE_PERMISSION_PRESETS } from '../utils/employeePermissionPresets';
import { WebLiveClassroom } from './WebLiveClassroom';
import { WebLiveKitClassroom } from './WebLiveKitClassroom';
import { AdminCourseCategoriesTab } from './AdminCourseCategoriesTab';
import { Tilt3DCard } from './Tilt3DCard';
import { CourseDistributionDonut } from './DashboardCharts';
import { LuxuryDhakaClock } from './LuxuryDhakaClock';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';

interface AdminDashboardViewProps {
  onChangeLang: (next: AppLanguage) => void;
  user: UserProfile | null;
  siteSettings: SiteSettings;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onNavigateView: (view: AppView) => void;
  onSettingsSaved: () => Promise<void>;
  onProfileUpdated?: (user: UserProfile) => void;
  onSignOut: () => void;
  lang: AppLanguage;
}

type AdminUserOption = Pick<UserProfile, 'id' | 'uid' | 'email' | 'displayName' | 'role' | 'active' | 'createdAt'>;

type AdminTab =
  | 'analytics'
  | 'course-dashboard'
  | 'payments-dashboard'
  | 'marketing-dashboard'
  | 'trial-bookings'
  | 'admissions-dashboard'
  | 'attendance-dashboard'
  | 'employee-dashboard'
  | 'support'
  | 'live-classes-dashboard'
  | 'visitor-analytics'
  | 'audit-logs'
  | 'guardians'
  | 'trash'
  | 'courses'
  | 'categories'
  | 'store'
  | 'lessons'
  | 'batches'
  | 'live-classes'
  | 'exams'
  | 'assignments'
  | 'attendance'
  | 'payments'
  | 'refunds'
  | 'finance'
  | 'enrollments'
  | 'student-id-cards'
  | 'coupons'
  | 'students'
  | 'teachers'
  | 'users'
  | 'employees'
  | 'marketing'
  | 'branches'
  | 'certificates'
  | 'cms'
  | 'media'
  | 'colors'
  | 'app-control'
  | 'addons'
  | 'updates';


type EmployeeAccount = Awaited<ReturnType<typeof apiClient.getAdminEmployees>>['employees'][number];
type AdminTrialBooking = Awaited<ReturnType<typeof apiClient.getAdminTrialBookings>>['bookings'][number];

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

function AdminEmployeeManagementPanel({ campuses, lang, onNotify }: { campuses: CampusItem[]; lang: AppLanguage; onNotify: (message: string) => void }) {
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

function AdminLiveKitMonitor() {
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof apiClient.getLiveKitAdminStatus>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const next = await apiClient.getLiveKitAdminStatus();
      setSnapshot(next);
      setError(next.error || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'LiveKit status could not be loaded.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const healthy = snapshot?.configured && snapshot.reachable;
  return (
    <section className="xl:col-span-12 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-sm font-extrabold">AEC LiveKit Server Health</h2><p className="text-[11px] text-slate-500 mt-1">Private SFU status · refreshes every 30 seconds</p></div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${healthy ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>{loading ? 'Checking…' : healthy ? 'Server reachable' : snapshot?.configured ? 'Server unreachable' : 'Not configured'}</span>
          <button type="button" onClick={() => void refresh()} className="rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs font-bold">Refresh</button>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      {snapshot && <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ['Active SFU rooms', String(snapshot.activeRooms)],
            ['Connected participants', String(snapshot.connectedParticipants)],
            ['Reported room capacity', String(snapshot.participantCapacity)],
            ['Configured', snapshot.configured ? 'Yes' : 'No'],
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-500/15 bg-white/40 dark:bg-slate-950/20 p-3"><p className="text-[10px] text-slate-500">{label}</p><p className="text-lg font-extrabold tabular-nums">{value}</p></div>)}
        </div>
        {snapshot.classes?.length ? <div className="space-y-2">
          {snapshot.classes.map((item) => <div key={item.classId} className="rounded-xl border border-slate-500/15 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-xs font-bold truncate">{item.title}</p><p className="text-[10px] text-slate-500">{item.connectedParticipants}/{item.maxParticipants || 100} connected · {item.learnerSeatsBooked}/{item.learnerSeatsTotal} learner bookings</p></div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.state === 'connected' && item.capacityVerified ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>{item.state === 'connected' ? (item.capacityVerified ? '100-seat limit verified' : 'Capacity mismatch') : item.state === 'room_not_found' ? 'Room not found' : item.state === 'waiting_for_service' ? 'Waiting for SFU config' : 'Capacity mismatch'}</span>
          </div>)}
        </div> : <p className="text-xs text-slate-500">No active AEC LiveKit classes.</p>}
        {snapshot.sampledAt && <p className="text-[10px] text-slate-500">Last checked: {new Date(snapshot.sampledAt).toLocaleString()}</p>}
      </>}
    </section>
  );
}

function isSafeAdmissionPhotoUrl(value?: string): boolean {
  if (!value) return false;
  try {
    // Uploaded Media Library assets use same-origin /uploads paths.
    const siteOrigin = 'https://alomsenglishcenter.com';
    const parsed = new URL(value, siteOrigin);
    if (parsed.origin === siteOrigin && parsed.pathname.startsWith('/uploads/')) return true;
    return ['http:', 'https:'].includes(parsed.protocol) && Boolean(parsed.hostname) &&
      !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function AdminDashboardView({
  user,
  siteSettings,
  notifications,
  seenNotificationIds,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onSignIn,
  onBackHome,
  onNavigateView,
  onSettingsSaved,
  onChangeLang,
  onProfileUpdated,
  onSignOut,
  lang,
}: AdminDashboardViewProps) {
  const { isDark, panelCls, mutedText } = usePortalTheme();
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [searchQuery, setSearchQuery] = useState('');
  const [pinRequired, setPinRequired] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [analyticsSummary, setAnalyticsSummary] = useState<AdminAnalyticsSummary | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseStats, setCourseStats] = useState<{ totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; categoryCounts: Record<string, number> } | null>(null);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>([]);
  const [liveClassCount, setLiveClassCount] = useState(0);
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState<AssignmentSubmission[]>([]);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [admissionApplications, setAdmissionApplications] = useState<AdmissionApplication[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [branchManagers, setBranchManagers] = useState<BranchManagerProfile[]>([]);
  const [branchManagerCount, setBranchManagerCount] = useState<number | null>(null);
  const [guardianReports, setGuardianReports] = useState<GuardianReport[]>([]);
  const [cmsDraft, setCmsDraft] = useState<SiteSettings>(siteSettings || SEED_SITE_SETTINGS);

  const isAdminUser = Boolean(user && user.role === 'admin');

  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [saveResult, setSaveResult] = useState<'success' | 'error' | null>(null);
  const [saveActionBusy, setSaveActionBusy] = useState(false);
  const pendingAdminAction = useRef<{ run: () => Promise<unknown>; resolve: (value: unknown) => void; reject: (reason: unknown) => void; label: string } | null>(null);
  const adminApi = useMemo(() => {
    const confirmedMethods = new Set([
      'saveAdminSettings', 'saveAdminCourse', 'updateTeacherLesson', 'addTeacherLesson',
      'reorderTeacherLessons', 'updateTeacherCourseModule', 'recordAttendance', 'updateAttendance',
      'updateAssignment', 'createAssignment', 'gradeSubmission', 'updateExamQuestion',
      'addExamQuestion', 'createExam', 'toggleExamActive', 'updateExam', 'updateLiveClass',
      'createLiveClass', 'createCourseBatch', 'updateCourseBatch', 'deleteCourseBatch', 'deleteAdminCourse', 'deleteBranchManager', 'deleteExamQuestion', 'deleteTeacherLesson', 'deleteLiveClass', 'deleteCoupon', 'deleteGuardianReport', 'toggleLiveClass', 'endLiveClassroom', 'verifyPayment',
      'createAdmissionApplication', 'updateAdmissionApplication', 'deleteAdmissionApplication', 'reviewAdmissionApplication', 'grantEnrollment',
      'updateEnrollment', 'updateEnrollmentStatus', 'saveCoupon', 'reviewTeacherVerification',
      'createAdminStudent', 'updateUserRole', 'revokeUserSessions', 'revokeUserSession', 'saveBranchManager', 'updateGuardianReport',
      'addGuardianReport', 'toggleCertificateRevoke', 'updateAdminCertificate', 'updateStoreInventory', 'updateAdminTrialBooking',
    ]);
    return new Proxy(apiClient, {
      get(target, property) {
        const original = Reflect.get(target, property, target);
        if (typeof original !== 'function') return original;
        const method = String(property);
        const bound = original.bind(target);
        if (!confirmedMethods.has(method)) return bound;
        return (...args: unknown[]) => new Promise((resolve, reject) => {
          if (pendingAdminAction.current) {
            reject(new Error('Another admin action is awaiting confirmation.'));
            return;
          }
          pendingAdminAction.current = {
            run: () => Promise.resolve(bound(...args)),
            resolve,
            reject,
            label: method.replace(/([A-Z])/g, ' $1').replace(/^./, (value) => value.toUpperCase()),
          };
          setSaveConfirmOpen(true);
        });
      },
    });
  }, []);
  const confirmAdminAction = async () => {
    const pending = pendingAdminAction.current;
    if (!pending || saveActionBusy) return;
    setSaveActionBusy(true);
    setSaveConfirmOpen(false);
    try {
      const result = await pending.run();
      pending.resolve(result);
      setSaveResult('success');
    } catch (error) {
      pending.reject(error);
      setSaveResult('error');
    } finally {
      pendingAdminAction.current = null;
      setSaveActionBusy(false);
    }
  };
  const cancelAdminAction = () => {
    const pending = pendingAdminAction.current;
    pendingAdminAction.current = null;
    setSaveConfirmOpen(false);
    pending?.reject(new Error('Action cancelled by administrator.'));
  };

  const loadOverview = useCallback(async () => {
    if (!isAdminUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const todayInDhaka = getDhakaDateKey();
      const ov = await adminApi.getAdminOverview(todayInDhaka);
      setPinRequired(false);
      setAnalyticsSummary(ov.analytics);
      setCourses(ov.courses);
      try {
        setCourseStats(await adminApi.getAdminCourseStats());
      } catch {
        // Keep the existing overview-backed category counts as a safe fallback.
        setCourseStats(null);
      }
      setLiveClasses(ov.liveClasses);
      setLiveClassCount(ov.liveClassCount);
      // Assignment data is a secondary admin workspace feed. A temporary failure here
      // must not prevent core dashboard, finance, attendance, and CMS data from loading.
      try {
        const teachingOverview = await adminApi.getTeacherOverview();
        setAssignments(teachingOverview.assignments);
        setAssignmentSubmissions(teachingOverview.submissions);
      } catch {
        setAssignments([]);
        setAssignmentSubmissions([]);
        setFeedback('Admin records loaded, but assignment data could not be refreshed. Use Refresh to try again.');
      }
      const adminExams = await adminApi.getAdminExams();
      setExams(adminExams);
      setPayments(ov.payments);
      setEnrollments(ov.enrollments);
      setAdmissionApplications(ov.admissionApplications || []);
      setAttendance(ov.attendance);
      setLogs(ov.logs);
      setBranchManagers(ov.branchManagers);
      try {
        const branchManagerSummary = await adminApi.getAdminBranchManagers({ page: 1, limit: 1 });
        setBranchManagerCount(branchManagerSummary.total);
      } catch {
        setBranchManagerCount(null);
      }
      setGuardianReports(ov.guardianReports);
      setCmsDraft(ov.settings);
    } catch (err) {
      if (err instanceof ApiError && (err.pinRequired || err.status === 403)) {
        setPinRequired(true);
      } else {
        setFeedback(err instanceof Error ? err.message : 'Unable to load admin data.');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);


  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setPinBusy(true);
    setPinError(null);
    try {
      await adminApi.verifyAdminPin(pinInput.trim());
      setPinInput('');
      setPinRequired(false);
      await loadOverview();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Incorrect Security PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  if (!user) {
    return (
      <section className="min-h-[75vh] bg-[#060914] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#0D1326] border border-white/10 p-8 text-center space-y-4">
          <ShieldCheck className="w-12 h-12 text-amber-400 mx-auto" />
          <h1 className="text-xl font-extrabold">Admin Control Center</h1>
          <p className="text-xs text-slate-300">
            Sign in with an administrator account to access platform controls, payments, CMS, and updates.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Sign In as Administrator
          </button>
        </div>
      </section>
    );
  }

  if (!isAdminUser) {
    return (
      <section className="min-h-[75vh] bg-[#060914] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#0D1326] border border-rose-500/30 p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-rose-400 mx-auto" />
          <h1 className="text-xl font-extrabold">Administrator Role Required</h1>
          <p className="text-xs text-slate-300">
            Your signed-in account ({user.email}) holds the <strong>{user.role}</strong> role and cannot access Admin routes.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
          >
            Return to Website
          </button>
        </div>
      </section>
    );
  }

  if (pinRequired) {
    return (
      <section
        className="min-h-screen bg-[#050814] text-white flex items-center justify-center p-4"
        data-testid="admin-pin-gate"
      >
        <form
          onSubmit={handleUnlockPin}
          className="max-w-md w-full rounded-3xl bg-[#24160F] border border-orange-300/20 p-8 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/15 border border-orange-400/30 text-orange-300 flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">Verify Admin Security PIN</h1>
            <p className="text-xs text-slate-400">
              Enter your private installation Admin Security PIN to unlock platform management.
            </p>
          </div>

          <div>
            <label htmlFor="admin-pin-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Security PIN *
            </label>
            <input
              id="admin-pin-input"
              type="password"
              required
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter Security PIN"
              className="w-full h-11 px-4 rounded-xl bg-[#2B1B11] border border-orange-300/20 text-white font-mono text-sm focus:outline-none focus:border-orange-400"
            />
          </div>

          {pinError && (
            <p className="text-xs font-semibold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3.5 py-2">
              {pinError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="px-4 py-3 rounded-xl border border-white/15 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={pinBusy}
              data-testid="admin-pin-unlock-btn"
              className="flex-1 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
            >
              {pinBusy ? 'Verifying PIN...' : 'Unlock Control Center'}
            </button>
          </div>
        </form>
      </section>
    );
  }

  const pendingPaymentsCount = analyticsSummary?.pendingPaymentCount ?? payments.filter((p) => p.status === 'pending').length;
  const activeCourses = courses.filter((course) => !course.trashed && !isStoreProductCategory(course.category));
  const trashedItemsCount = courseStats?.trashedCount ?? courses.filter((course) => Boolean(course.trashed)).length;
  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: lang === 'bn' ? 'মূল মেনু' : 'Main',
      items: [
        { id: 'analytics', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'visitor-analytics', label: lang === 'bn' ? 'ভিজিটর ও অ্যানালিটিক্স' : 'Visitors & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'কাজভিত্তিক ড্যাশবোর্ড' : 'Module Dashboards',
      items: [
        { id: 'course-dashboard', label: lang === 'bn' ? 'কোর্স ড্যাশবোর্ড' : 'Course Dashboard', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'payments-dashboard', label: lang === 'bn' ? 'পেমেন্ট ড্যাশবোর্ড' : 'Payments Dashboard', icon: <CreditCard className="w-4 h-4" /> },
        { id: 'marketing-dashboard', label: lang === 'bn' ? 'মার্কেটিং ড্যাশবোর্ড' : 'Marketing Dashboard', icon: <Megaphone className="w-4 h-4" /> },
        { id: 'trial-bookings', label: lang === 'bn' ? 'ফ্রি ট্রায়াল বুকিং' : 'Free Trial Bookings', icon: <CalendarCheck className="w-4 h-4" /> },
        { id: 'admissions-dashboard', label: lang === 'bn' ? 'ভর্তি ড্যাশবোর্ড' : 'Admissions Dashboard', icon: <UserPlus className="w-4 h-4" /> },
        { id: 'attendance-dashboard', label: lang === 'bn' ? 'উপস্থিতি ড্যাশবোর্ড' : 'Attendance Dashboard', icon: <CalendarCheck className="w-4 h-4" /> },
        { id: 'employee-dashboard', label: lang === 'bn' ? 'কর্মী ড্যাশবোর্ড' : 'Employee Dashboard', icon: <UsersRound className="w-4 h-4" /> },
        { id: 'support', label: lang === 'bn' ? 'সাপোর্ট টিকিট' : 'Support Tickets', icon: <HeartHandshake className="w-4 h-4" /> },
        { id: 'live-classes-dashboard', label: lang === 'bn' ? 'লাইভ ক্লাস ও পরীক্ষা ড্যাশবোর্ড' : 'Live Classes & Exams Dashboard', icon: <Video className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'একাডেমিক' : 'Academic',
      items: [
        { id: 'courses', label: lang === 'bn' ? 'কোর্স' : 'Courses', icon: <BookOpen className="w-4 h-4" />, badge: courseStats?.totalCourses ?? activeCourses.length },
        { id: 'categories', label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories', icon: <FolderKanban className="w-4 h-4" />, badge: (cmsDraft.categories || []).length },
        { id: 'lessons', label: lang === 'bn' ? 'মডিউল ও লেকচার' : 'Modules & Lectures', icon: <Layers className="w-4 h-4" /> },
        { id: 'batches', label: lang === 'bn' ? 'ব্যাচ' : 'Batches', icon: <UsersRound className="w-4 h-4" /> },
        { id: 'live-classes', label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live Classes', icon: <Video className="w-4 h-4" />, badge: liveClassCount },
        { id: 'exams', label: lang === 'bn' ? 'পরীক্ষা ও প্রশ্নব্যাংক' : 'Exams & Question Bank', icon: <ClipboardList className="w-4 h-4" />, badge: exams.length },
        { id: 'assignments', label: lang === 'bn' ? 'অ্যাসাইনমেন্ট' : 'Assignments', icon: <FileCheck2 className="w-4 h-4" /> },
        { id: 'attendance', label: lang === 'bn' ? 'উপস্থিতি' : 'Attendance', icon: <CalendarCheck className="w-4 h-4" />, badge: analyticsSummary?.totalAttendanceRecords ?? attendance.length },
        { id: 'certificates', label: lang === 'bn' ? 'সার্টিফিকেট' : 'Certificates', icon: <Award className="w-4 h-4" /> },
        { id: 'store', label: lang === 'bn' ? 'বুক স্টোর' : 'Book Store', icon: <ShoppingBag className="w-4 h-4" />, badge: courseStats?.storeProductsCount ?? 0 },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'ভর্তি ও হিসাব' : 'Admissions & Finance',
      items: [
        { id: 'enrollments', label: lang === 'bn' ? 'ভর্তি (এনরোলমেন্ট)' : 'Enrollments', icon: <UserPlus className="w-4 h-4" /> },
        { id: 'payments', label: lang === 'bn' ? 'পেমেন্ট' : 'Payments', icon: <CreditCard className="w-4 h-4" />, badge: pendingPaymentsCount },
        { id: 'refunds', label: lang === 'bn' ? 'রিফান্ড ব্যবস্থাপনা' : 'Refund Management', icon: <RefreshCw className="w-4 h-4" /> },
        { id: 'coupons', label: lang === 'bn' ? 'কুপন ও ছাড়' : 'Coupons & Discounts', icon: <TicketPercent className="w-4 h-4" /> },
        { id: 'finance', label: lang === 'bn' ? 'রিপোর্ট ও আয়' : 'Reports & Income', icon: <Wallet className="w-4 h-4" /> },
        { id: 'student-id-cards', label: lang === 'bn' ? 'আইডি কার্ড' : 'ID Cards', icon: <IdCard className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'ব্যবহারকারী ও ক্যাম্পাস' : 'People & Campuses',
      items: [
        { id: 'students', label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students', icon: <Users className="w-4 h-4" /> },
        { id: 'teachers', label: lang === 'bn' ? 'শিক্ষক' : 'Teachers', icon: <GraduationCap className="w-4 h-4" /> },
        { id: 'guardians', label: lang === 'bn' ? 'অভিভাবক' : 'Guardians', icon: <HeartHandshake className="w-4 h-4" /> },
        { id: 'branches', label: lang === 'bn' ? 'ক্যাম্পাস / শাখা' : 'Campuses / Branches', icon: <Building2 className="w-4 h-4" /> },
        { id: 'users', label: lang === 'bn' ? 'রোল ও পারমিশন' : 'Roles & Permissions', icon: <ShieldCheck className="w-4 h-4" />, badge: analyticsSummary?.totalUserCount ?? 0 },
        { id: 'employees', label: lang === 'bn' ? 'কর্মচারী ব্যবস্থাপনা' : 'Employee Management', icon: <UsersRound className="w-4 h-4" /> },
        { id: 'marketing', label: lang === 'bn' ? 'SEO ও প্রমোশন' : 'SEO & Promotion', icon: <Megaphone className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'ওয়েবসাইট ও সিস্টেম' : 'Website & System',
      items: [
        { id: 'cms', label: lang === 'bn' ? 'ওয়েবসাইট ও স্লাইডার' : 'Website & Slider', icon: <Globe className="w-4 h-4" /> },
        { id: 'media', label: lang === 'bn' ? 'মিডিয়া লাইব্রেরি' : 'Media Library', icon: <ImageIcon className="w-4 h-4" /> },
        { id: 'app-control', label: lang === 'bn' ? 'সেটিংস' : 'Settings', icon: <Settings className="w-4 h-4" /> },
        { id: 'addons', label: lang === 'bn' ? 'Addon Manager' : 'Addon Manager', icon: <PlugZap className="w-4 h-4" /> },
        { id: 'updates', label: lang === 'bn' ? 'ব্যাকআপ ও রিস্টোর' : 'Backup & Restore', icon: <DatabaseBackup className="w-4 h-4" /> },
        { id: 'audit-logs', label: lang === 'bn' ? 'অডিট লগ' : 'Audit Logs', icon: <History className="w-4 h-4" /> },
        { id: 'trash', label: lang === 'bn' ? 'ট্র্যাশ' : 'Trash', icon: <Trash2 className="w-4 h-4" />, badge: trashedItemsCount, badgeTone: 'danger' },
      ],
    },
  ];

  const handleSaveSettings = async (override?: Partial<SiteSettings>): Promise<boolean> => {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const saved = await adminApi.saveAdminSettings(override || cmsDraft);
      setCmsDraft(saved);
      await onSettingsSaved();
      setFeedback('Platform CMS, Carousel, SEO & Configuration settings saved.');
      return true;
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save settings.');
      return false;
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSecuritySettings = async (override?: Partial<SiteSettings>): Promise<boolean> => {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const saved = await adminApi.saveAdminSettings(override || cmsDraft);
      setCmsDraft(saved);
      await onSettingsSaved();
      setFeedback('Security & Maintenance settings saved.');
      return true;
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save settings.');
      return false;
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="aec-admin-reference-theme aec-admin-neon-canvas aec-neon-canvas relative min-h-0 w-full min-w-0">
      <div className="relative z-10 w-full min-w-0">
      <PortalWorkspaceShell
      role={user.role}
      roleTitle={siteSettings.brandName || "Alom's English Center"}
      roleSubtitle="Master Control Center"
      user={user}
      userDisplayName={user.displayName || user.email}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings.brandName}
      logoUrl={siteSettings.seoMeta?.logoUrl || siteSettings.logoUrl}
      glassSettings={cmsDraft.themeColors}
      lang={lang}
       onChangeLang={onChangeLang}
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as AdminTab)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={onBackHome}
      onProfileUpdated={onProfileUpdated}
      onSignOut={onSignOut}
      headerActions={
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          aria-label={lang === 'bn' ? 'ড্যাশবোর্ড রিফ্রেশ করুন' : 'Refresh dashboard'}
          title={lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
          data-testid="admin-refresh-btn"
          className="h-9 w-9 rounded-xl border border-sky-400/20 bg-slate-900/70 text-sky-100 hover:border-sky-400/50 hover:bg-slate-900 disabled:opacity-50 inline-flex items-center justify-center transition-colors"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      }
    >

      {saveConfirmOpen && <div className="fixed inset-0 z-[230] grid place-items-center overflow-y-auto bg-[#020617]/85 p-4 backdrop-blur-md" onClick={cancelAdminAction} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelAdminAction(); } }}>
        <div role="dialog" aria-modal="true" aria-labelledby="admin-save-confirm-title" className="relative w-full max-w-[460px] overflow-hidden rounded-[28px] border border-orange-300/25 bg-gradient-to-b from-slate-900 via-slate-950 to-[#080d1d] p-7 text-white shadow-[0_30px_100px_rgba(0,0,0,.7),0_0_55px_rgba(249,115,22,.16)]" onClick={(event) => event.stopPropagation()}>
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-orange-500/15 blur-3xl" />
          <div className="relative flex items-center justify-between"><span className="rounded-full border border-orange-300/25 bg-orange-400/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[.2em] text-orange-200">Secure Admin Action</span><span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">AEC Control Center</span></div>
          <div className="relative mx-auto mt-6 grid h-20 w-20 place-items-center rounded-[26px] border border-orange-300/30 bg-gradient-to-br from-orange-400/25 to-amber-500/5 text-orange-300 shadow-[0_0_35px_rgba(249,115,22,.2)]"><ShieldCheck className="h-9 w-9" /></div>
          <h3 id="admin-save-confirm-title" className="relative mt-5 text-center text-2xl font-black">Are you sure?</h3>
          <p className="relative mt-2 text-center text-sm leading-6 text-slate-300">Confirm before applying this change to your website or LMS.</p>
          <div className="relative mt-5 rounded-2xl border border-cyan-300/15 bg-cyan-300/[.06] p-4"><p className="text-[10px] font-black uppercase tracking-widest text-cyan-200">Action to confirm</p><p className="mt-1 text-sm font-extrabold text-white">{pendingAdminAction.current?.label || 'Save changes'}</p></div>
          <div className="relative mt-6 grid grid-cols-2 gap-3"><button type="button" autoFocus onClick={cancelAdminAction} className="rounded-xl border border-white/15 bg-white/[.04] px-4 py-3 text-sm font-bold text-slate-200 hover:bg-white/10">No, Go Back</button><button type="button" onClick={() => void confirmAdminAction()} disabled={saveActionBusy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-4 py-3 text-sm font-black text-white shadow-lg shadow-orange-950/40 disabled:opacity-60"><ShieldCheck className="h-4 w-4" /> Yes, Confirm</button></div>
          <p className="relative mt-4 text-center text-[10px] text-slate-500">Your unsaved form data will remain available if you go back.</p>
        </div>
      </div>}
      {saveResult && <div className="fixed inset-0 z-[231] grid place-items-center bg-[#020617]/85 p-4 backdrop-blur-md" onClick={() => setSaveResult(null)}>
        <div role="alertdialog" aria-modal="true" aria-labelledby="admin-save-result-title" className="relative w-full max-w-[400px] rounded-[28px] border border-white/15 bg-gradient-to-b from-slate-900 to-slate-950 p-7 text-center text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className={`mx-auto mb-5 grid h-20 w-20 place-items-center rounded-[26px] border ${saveResult === 'success' ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-300' : 'border-rose-300/25 bg-rose-400/10 text-rose-300'}`}>{saveResult === 'success' ? <CheckCircle2 className="h-10 w-10" /> : <XCircle className="h-10 w-10" />}</div>
          <span className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest ${saveResult === 'success' ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200' : 'border-rose-300/20 bg-rose-300/10 text-rose-200'}`}>{saveResult === 'success' ? 'Completed successfully' : 'Action failed'}</span>
          <h3 id="admin-save-result-title" className="mt-4 text-2xl font-black">{saveResult === 'success' ? 'Successfully Saved!' : 'Could Not Save'}</h3>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-300">{saveResult === 'success' ? 'Your admin changes have been saved successfully.' : 'The action was not completed. Please review the message on the page and try again.'}</p>
          <button type="button" autoFocus onClick={() => setSaveResult(null)} className={`mt-6 w-full rounded-xl px-5 py-3 text-sm font-black text-white ${saveResult === 'success' ? 'bg-gradient-to-r from-emerald-600 to-teal-500' : 'bg-gradient-to-r from-rose-600 to-red-500'}`}>Continue</button>
        </div>
      </div>}
      {feedback && (
        <div
          data-testid="admin-feedback-banner"
          className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-3 text-xs font-bold text-emerald-300 flex items-center justify-between"
        >
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'addons' ? (
        <AdminAddonManagerTab lang={lang} />
      ) : activeTab === 'visitor-analytics' ? (
        <AdminVisitorAnalyticsPanel lang={lang} panelCls={panelCls} mutedText={mutedText} isDark={isDark} />
      ) : activeTab === 'categories' ? (
        <AdminCourseCategoriesTab draft={cmsDraft} setDraft={setCmsDraft} courses={courses} courseStats={courseStats} saving={savingSettings} onSave={() => handleSaveSettings(cmsDraft)} lang={lang} />
      ) : activeTab === 'media' ? (
        <AdminMediaLibraryTab />
      ) : activeTab === 'cms' || activeTab === 'colors' ? (
        <AdminWebsiteCmsTab
          draft={cmsDraft}
          published={siteSettings}
          setDraft={setCmsDraft}
          mode={activeTab}
          onSaveSettings={handleSaveSettings}
          saving={savingSettings}
          lang={lang}
        />
      ) : activeTab === 'app-control' ? (
        <div className="space-y-6">
          <AdminAppControlTab draft={cmsDraft} onSaveSettings={handleSaveSecuritySettings} saving={savingSettings} lang={lang} />
          <AdminVisualEffectsPanel draft={cmsDraft} onSaveSettings={handleSaveSettings} saving={savingSettings} lang={lang} />
        </div>
      ) : activeTab === 'student-id-cards' ? (
        <AdminStudentIdCardsTab />
      ) : activeTab === 'updates' ? (
        <AdminUpdateCenterTab
          lang={lang}
          onSettingsReloaded={async () => {
            await loadOverview();
            await onSettingsSaved();
          }}
        />
      ) : (
        <AdminOperationsPanels
          currentAdminUid={user?.uid || ''}
          currentAdminName={user?.displayName || 'Admin'}
          adminApi={adminApi}
          siteSettings={cmsDraft}
          analyticsSummary={analyticsSummary}
          adminHeroImage={cmsDraft.themeColors?.adminDashboardCampusImage || cmsDraft.themeColors?.adminDashboardHeroImage}
          tab={activeTab}
          onSelectTab={(nextTab) => setActiveTab(nextTab as AdminTab)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          courses={courses}
          courseStats={courseStats}
          liveClasses={liveClasses}
          liveClassCount={liveClassCount}
          exams={exams}
          assignments={assignments}
          assignmentSubmissions={assignmentSubmissions}
          attendance={attendance}
          payments={payments}
          paymentGateways={cmsDraft.paymentGateways || []}
          onPaymentGatewaysChange={(paymentGateways) => setCmsDraft((prev) => ({ ...prev, paymentGateways }))}
          onSavePaymentSettings={async () => { await handleSaveSettings(cmsDraft); }}
          enrollments={enrollments}
          admissionApplications={admissionApplications}
          logs={logs}
          branchManagers={branchManagers}
          branchManagerCount={branchManagerCount}
          campuses={cmsDraft.campuses || []}
          categories={cmsDraft.categories || []}
          guardianReports={guardianReports}
          onReload={async () => {
            await loadOverview();
            await onSettingsSaved();
          }}
          onNotify={setFeedback}
          lang={lang}
        />
      )}
      </PortalWorkspaceShell>
      </div>
    </div>
  );
}

function AdminVisitorAnalyticsSummary({ lang, panelCls, mutedText, onDetails }: { lang: AppLanguage; panelCls: string; mutedText: string; onDetails: () => void }) {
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

function AdminVisitorAnalyticsPanel({ lang, panelCls, mutedText, isDark }: { lang: AppLanguage; panelCls: string; mutedText: string; isDark: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminVisitorAnalytics>> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 30>(7);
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
          const width = data?.totalViews ? Math.max(2, page.views / Math.max(1, ...pages.map((item) => item.views)) * 100) : 0;
          return <div key={page.path} className="space-y-1.5"><div className="flex items-center gap-2.5"><span className={'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-[10px] font-black ' + (index === 0 ? 'border-amber-400/40 bg-amber-400/15 text-amber-300' : 'border-slate-500/20 bg-slate-500/10 text-slate-400')}>#{index + 1}</span><div className="min-w-0 flex-1"><p className={'truncate text-[11px] font-extrabold ' + (isDark ? 'text-slate-100' : 'text-slate-900')}>{pageLabels[page.path] || page.path}</p><p className={'truncate font-mono text-[9px] ' + mutedText}>{page.path}</p></div><div className="shrink-0 text-right"><p className={'text-xs font-black tabular-nums ' + (isDark ? 'text-white' : 'text-slate-900')}>{page.views.toLocaleString()}</p><p className="text-[9px] text-slate-500">{percent}%</p></div></div><div className="ml-8 h-1.5 overflow-hidden rounded-full bg-slate-500/15"><div className={'h-full rounded-full bg-gradient-to-r ' + pageColors[index % pageColors.length] + ' shadow-[0_0_10px_rgba(34,211,238,.18)] transition-all duration-700'} style={{ width: width + '%' }} /></div></div>;
        })}</div> : <p className={'py-8 text-center text-xs ' + mutedText}>{loading ? 'Loading visitor data…' : 'No public page views recorded yet.'}</p>}
      </div>
      <div className={'min-w-0 rounded-2xl border border-slate-500/15 p-4 ' + (isDark ? 'bg-slate-950/[.18]' : 'bg-white/70')}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-xs font-extrabold">{lang === 'bn' ? 'ভিজিট ট্রেন্ড' : 'Visitor trend'}</h4><p className="mt-1 text-[9px] text-slate-500">{lang === 'bn' ? 'শেষ ' + (range === 7 ? '৭' : '৩০') + ' দিনের পেজ ভিউ' : 'Page views · last ' + range + ' days'}</p></div><div className="flex items-center gap-3 text-[9px]"><span className="flex items-center gap-1 text-orange-300"><i className="h-1.5 w-1.5 rounded-full bg-orange-400" />{lang === 'bn' ? 'পেজ ভিউ' : 'Views'}</span><span className="flex items-center gap-1 text-cyan-300"><i className="h-1.5 w-1.5 rounded-full bg-cyan-400" />{lang === 'bn' ? 'ইউনিক' : 'Unique'}</span></div></div>
        <div className="relative"><svg viewBox="0 0 590 212" role="img" aria-label={lang === 'bn' ? 'দৈনিক পেজ ভিউ চার্ট' : 'Daily page views chart'} className="h-[220px] w-full overflow-visible">
          <defs><linearGradient id="aecVisitorArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#F97316" stopOpacity=".32" /><stop offset="100%" stopColor="#F97316" stopOpacity="0" /></linearGradient><filter id="aecVisitorGlow"><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
          {[0, 1, 2, 3].map((step) => { const value = chartMax - (chartMax / 3) * step; const y = 24 + step * 46; return <g key={step}><line x1="42" x2="562" y1={y} y2={y} stroke="currentColor" opacity=".12" strokeDasharray="3 5" /><text x="32" y={y + 3} textAnchor="end" fill="currentColor" opacity=".5" fontSize="9">{Math.round(value)}</text></g>; })}
          <polygon points={areaPoints} fill="url(#aecVisitorArea)" /><polyline points={linePoints} fill="none" stroke="#FB923C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter="url(#aecVisitorGlow)" />
          {chartDays.map((day, index) => <g key={day.key}><circle cx={chartX(index)} cy={chartY(day.views)} r={index === chartDays.length - 1 ? 5 : 2.5} fill={index === chartDays.length - 1 ? '#22D3EE' : '#FB923C'} stroke="#0B1220" strokeWidth="1.5"><title>{formatDay(day.date, true)}: {day.views} views · {day.visitors} unique</title></circle></g>)}
          {chartDays.filter((_, index) => range === 7 || index % 5 === 0 || index === chartDays.length - 1).map((day) => { const index = chartDays.findIndex((item) => item.key === day.key); return <text key={day.key} x={chartX(index)} y="198" textAnchor="middle" fill="currentColor" opacity=".58" fontSize="9">{formatDay(day.date)}</text>; })}
        </svg><div className="mt-1 flex items-center justify-between rounded-xl border border-cyan-400/15 bg-cyan-400/[.04] px-3 py-2 text-[10px]"><span className="font-bold text-cyan-300">{formatDay(chartDays[chartDays.length - 1].date, true)}</span><span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{chartDays[chartDays.length - 1].views} views · {chartDays[chartDays.length - 1].visitors} unique</span></div></div>
      </div>
    </div>
  </section>;
}

type AdminAnalyticsRange = '7d' | '30d' | '3m' | '12m';

function AdminAnalyticsOverviewPanel({ lang, panelCls, mutedText }: { lang: AppLanguage; panelCls: string; mutedText: string }) {
  const [range, setRange] = useState<AdminAnalyticsRange>('30d');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof apiClient.getAdminAnalyticsOverview>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async (selectedRange: AdminAnalyticsRange) => {
    setLoading(true);
    setError('');
    try {
      setData(await apiClient.getAdminAnalyticsOverview(selectedRange));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analytics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(range); }, [range, refresh]);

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
    { key: 'students' as const, label: lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'New Students', color: '#22D3EE' },
    { key: 'enrollments' as const, label: lang === 'bn' ? 'ভর্তি' : 'Enrollments', color: '#FBBF24' },
    { key: 'revenue' as const, label: lang === 'bn' ? 'যাচাইকৃত আয়' : 'Verified Revenue', color: '#E879F9' },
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
          <svg viewBox="0 0 640 244" role="img" aria-label={lang === 'bn' ? 'নতুন শিক্ষার্থী, ভর্তি এবং যাচাইকৃত আয়ের সময়ভিত্তিক চার্ট' : 'Time-series chart of new students, enrollments and verified revenue'} className={`h-56 w-full overflow-visible transition-opacity ${loading ? 'opacity-50' : 'opacity-100'}`} onMouseLeave={() => setHoverIndex(null)}>
            {[46, 96, 146, 196].map((y) => <line key={y} x1="36" y1={y} x2="604" y2={y} stroke="currentColor" opacity=".12" strokeDasharray="4 5" />)}
            {hoverIndex !== null && trend[hoverIndex] && <line x1={xFor(hoverIndex)} y1="38" x2={xFor(hoverIndex)} y2="202" stroke="#f8fafc" strokeOpacity=".72" strokeDasharray="4 5" strokeWidth="1.5" pointerEvents="none" />}
            <defs><filter id="aec-neon-line-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter><linearGradient id="aec-analytics-area-cyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22D3EE" stopOpacity=".18" /><stop offset="100%" stopColor="#22D3EE" stopOpacity="0" /></linearGradient></defs>
            {series.map((item) => <g key={item.key}><path d={pathFor(item.key) + ` L ${xFor(Math.max(0, trend.length - 1))} 202 L ${xFor(0)} 202 Z`} fill={item.key === 'students' ? 'url(#aec-analytics-area-cyan)' : item.color} opacity={item.key === 'students' ? 1 : .045} /><path d={pathFor(item.key)} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter="url(#aec-neon-line-glow)" /></g>)}
            {trend.map((item, index) => <g key={item.bucket} onMouseEnter={() => setHoverIndex(index)} onFocus={() => setHoverIndex(index)} onBlur={() => setHoverIndex(null)} tabIndex={0} role="button" aria-label={formatBucket(item.bucket)}>
              {series.map((line) => <circle key={line.key} cx={xFor(index)} cy={yFor(valueFor(line.key, index), line.key)} r={hoverIndex === index ? 5.5 : 3.5} fill="#0B1530" stroke={line.color} strokeWidth="2.5"><title>{line.label}: {line.key === 'revenue' ? formatLocalizedBdt(valueFor(line.key, index), lang) : valueFor(line.key, index).toLocaleString()} · {formatBucket(item.bucket)}</title></circle>)}
              {(index === 0 || index === trend.length - 1 || index % Math.max(1, Math.ceil(trend.length / 6)) === 0) && <text x={xFor(index)} y="229" textAnchor="middle" fill={hoverIndex === index ? "#f8fafc" : "currentColor"} opacity={hoverIndex === index ? 1 : .7} fontSize="10">{formatBucket(item.bucket)}</text>}
            </g>)}
          </svg>
          {hoverIndex !== null && trend[hoverIndex] && <div className="pointer-events-none absolute right-2 top-2 z-10 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-2 text-[10px] text-white shadow-xl backdrop-blur-md"><p className="mb-1 font-bold text-slate-300">{formatBucket(trend[hoverIndex].bucket)}</p><p className="font-bold text-cyan-300">{lang === 'bn' ? 'শিক্ষার্থী' : 'Students'}: {trend[hoverIndex].students.toLocaleString()}</p><p className="font-bold text-orange-300">{lang === 'bn' ? 'ভর্তি' : 'Enrollments'}: {trend[hoverIndex].enrollments.toLocaleString()}</p><p className="font-bold text-fuchsia-300">{lang === 'bn' ? 'যাচাইকৃত আয়' : 'Verified Revenue'}: {formatLocalizedBdt(trend[hoverIndex].revenue, lang)}</p></div>}
          {totals.students === 0 && totals.enrollments === 0 && totals.revenue === 0 && <p className={`text-center text-[10px] ${mutedText}`}>{lang === 'bn' ? 'নির্বাচিত সময়ে এখনো কোনো কার্যক্রম রেকর্ড হয়নি।' : 'No activity has been recorded in this period yet.'}</p>}
        </>}
        {error && !data && <p className={`py-10 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'ডেটা পাওয়া যায়নি। আবার চেষ্টা করুন।' : 'Analytics data unavailable. Please retry.'}</p>}
      </div>
      <p className={`mt-3 text-[10px] leading-5 ${mutedText}`}>{lang === 'bn' ? 'চার্টের প্রতিটি লাইন নিজস্ব স্কেলে স্বাভাবিকীকৃত; সঠিক সংখ্যা ও BDT পরিমাণ উপরের মোট এবং hover tooltip-এ দেখুন। নতুন শিক্ষার্থী = নিবন্ধনের তারিখ; ভর্তি = ভর্তি রেকর্ডের তারিখ; যাচাইকৃত আয় = Admin-অনুমোদিত পেমেন্ট। Pending ও rejected পেমেন্ট আয় নয়।' : 'Each series is independently normalized for visual comparison; use the totals and hover tooltip for exact counts and BDT values. New students use account creation dates; enrollments use enrollment dates; verified revenue includes only Admin-approved payments. Pending and rejected payments are excluded.'}</p>
      {data?.sampledAt && <p className={`mt-1 text-right text-[9px] ${mutedText}`}>{lang === 'bn' ? 'সর্বশেষ আপডেট: ' : 'Updated: '}{new Date(data.sampledAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}</p>}
    </section>
  );
}

function AdminOperationsPanels({
  currentAdminUid,
  currentAdminName,
  adminApi,
  siteSettings,
  analyticsSummary,
  adminHeroImage,
  tab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  courses,
  courseStats,
  liveClasses,
  liveClassCount,
  exams,
  assignments,
  assignmentSubmissions,
  attendance,
  payments,
  paymentGateways,
  onPaymentGatewaysChange,
  onSavePaymentSettings,
  enrollments,
  admissionApplications,
  logs,
  branchManagers,
  branchManagerCount,
  campuses,
  categories,
  guardianReports,
  onReload,
  onNotify,
  lang,
}: {
  currentAdminUid: string;
  currentAdminName: string;
  adminApi: typeof apiClient;
  siteSettings: SiteSettings;
  analyticsSummary: AdminAnalyticsSummary | null;
  adminHeroImage?: string;
  tab: Exclude<AdminTab, 'cms' | 'media' | 'colors' | 'app-control' | 'updates' | 'categories' | 'student-id-cards'>;
  onSelectTab: (tab: AdminTab) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  courses: Course[];
  courseStats: { totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; categoryCounts: Record<string, number> } | null;
  liveClasses: LiveClass[];
  liveClassCount: number;
  exams: Exam[];
  assignments: Assignment[];
  assignmentSubmissions: AssignmentSubmission[];
  attendance: AttendanceRecord[];
  payments: PaymentTransaction[];
  paymentGateways: PaymentGatewayOption[];
  onPaymentGatewaysChange: (gateways: PaymentGatewayOption[]) => void;
  onSavePaymentSettings: () => Promise<void>;
  enrollments: Enrollment[];
  admissionApplications: AdmissionApplication[];
  logs: ActivityLog[];
  branchManagers: BranchManagerProfile[];
  branchManagerCount: number | null;
  campuses: CampusItem[];
  categories: CategoryDefinition[];
  guardianReports: GuardianReport[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
  lang: AppLanguage;
}) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [marketingSnapshot, setMarketingSnapshot] = useState({ campaignCount: 0, activeCouponCount: 0, todayVisitors: 0, trialBookingCount: 0, loading: false, error: '' });
  const [trialBookings, setTrialBookings] = useState<AdminTrialBooking[]>([]);
  const [trialDirectoryPage, setTrialDirectoryPage] = useState(1);
  const [trialDirectorySearch, setTrialDirectorySearch] = useState('');
  const [trialDirectoryStatus, setTrialDirectoryStatus] = useState<'all' | 'pending' | 'contacted' | 'scheduled' | 'completed' | 'cancelled'>('all');
  const [trialDirectory, setTrialDirectory] = useState({ bookings: [] as AdminTrialBooking[], total: 0, totalPages: 1, loading: false, error: '' });
  const [trialNoteDrafts, setTrialNoteDrafts] = useState<Record<string, string>>({});
  const [employeeRetryKey, setEmployeeRetryKey] = useState(0);
  const [employeeSnapshot, setEmployeeSnapshot] = useState({ pendingTeachers: 0, activeEmployees: 0, inactiveEmployees: 0, roleCounts: [] as Array<{ role: string; count: number }>, branchManagerTotal: null as number | null, loading: false, error: '' });
  useEffect(() => {
    if (tab !== 'employee-dashboard') return;
    let active = true;
    setEmployeeSnapshot((current) => ({ ...current, loading: true, error: '' }));
    Promise.all([
      adminApi.getAdminUsers({ page: 1, limit: 100, role: 'teacher' }),
      adminApi.getAdminEmployees(),
      adminApi.getAdminBranchManagers({ page: 1, limit: 1 }),
    ]).then(([teachers, employeeResult, managers]) => {
      if (!active) return;
      const roleCounts = new Map<string, number>();
      employeeResult.employees.forEach((entry) => {
        const role = entry.jobTitle?.trim() || 'Other';
        roleCounts.set(role, (roleCounts.get(role) || 0) + 1);
      });
      setEmployeeSnapshot({
        pendingTeachers: teachers.users.filter((teacher) => teacher.teacherVerificationStatus === 'pending').length,
        activeEmployees: employeeResult.employees.filter((entry) => entry.user.active).length,
        inactiveEmployees: employeeResult.employees.filter((entry) => !entry.user.active).length,
        roleCounts: [...roleCounts.entries()].map(([role, count]) => ({ role, count })).sort((a, b) => b.count - a.count),
        branchManagerTotal: managers.total,
        loading: false,
        error: '',
      });
    }).catch((error) => {
      if (!active) return;
      setEmployeeSnapshot((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Unable to load employee summary.' }));
    });
    return () => { active = false; };
  }, [adminApi, employeeRetryKey, tab]);
  useEffect(() => {
    if (tab !== 'marketing-dashboard') return;
    let active = true;
    setMarketingSnapshot((current) => ({ ...current, loading: true, error: '' }));
    Promise.all([
      adminApi.getAdminMarketing(),
      adminApi.getAdminCoupons({ page: 1, limit: 1, status: 'active' }),
      adminApi.getAdminVisitorAnalytics(),
      adminApi.getAdminTrialBookings({ page: 1, limit: 5 }),
    ]).then(([marketing, coupons, visitors, trials]) => {
      if (!active) return;
      setTrialBookings(trials.bookings as typeof trialBookings);
      setMarketingSnapshot({
        campaignCount: marketing.campaigns.length,
        activeCouponCount: coupons.total,
        todayVisitors: visitors.todayUniqueVisitors,
        trialBookingCount: trials.total,
        loading: false,
        error: '',
      });
    }).catch((error) => {
      if (!active) return;
      setMarketingSnapshot((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Unable to load marketing summary.' }));
    });
    return () => { active = false; };
  }, [adminApi, tab]);
  useEffect(() => {
    if (tab !== 'trial-bookings') return;
    let active = true;
    setTrialDirectory((current) => ({ ...current, loading: true, error: '' }));
    adminApi.getAdminTrialBookings({
      page: trialDirectoryPage, limit: 20, search: trialDirectorySearch, status: trialDirectoryStatus,
    }).then((result) => {
      if (!active) return;
      setTrialDirectory({ bookings: result.bookings, total: result.total, totalPages: result.totalPages, loading: false, error: '' });
    }).catch((error) => {
      if (!active) return;
      setTrialDirectory((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Unable to load trial bookings.' }));
    });
    return () => { active = false; };
  }, [adminApi, tab, trialDirectoryPage, trialDirectorySearch, trialDirectoryStatus]);
  const [attendanceStudentEmail, setAttendanceStudentEmail] = useState('');
  const [attendanceCourseId, setAttendanceCourseId] = useState('');
  const [attendanceStudentCourseIds, setAttendanceStudentCourseIds] = useState<string[]>([]);
  const [attendanceStudentCoursesLoading, setAttendanceStudentCoursesLoading] = useState(false);
  const [attendanceStudentCoursesError, setAttendanceStudentCoursesError] = useState<string | null>(null);
  const [attendanceEntryMode, setAttendanceEntryMode] = useState<'single' | 'bulk'>('single');
  const [bulkCourseId, setBulkCourseId] = useState('');
  const [bulkSessionDate, setBulkSessionDate] = useState(() => getDhakaDateKey());
  const [bulkAttendanceMode, setBulkAttendanceMode] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [bulkRoster, setBulkRoster] = useState<Array<{ uid: string; email: string; displayName: string; branchName: string }>>([]);
  const [bulkAttendanceStatuses, setBulkAttendanceStatuses] = useState<Record<string, 'present' | 'late' | 'absent' | 'excused' | ''>>({});
  const bulkRosterRequestRef = useRef(0);
  const [bulkRosterTotal, setBulkRosterTotal] = useState(0);
  const [bulkRosterPage, setBulkRosterPage] = useState(1);
  const [bulkRosterTotalPages, setBulkRosterTotalPages] = useState(1);
  const [bulkRosterSearch, setBulkRosterSearch] = useState('');
  const [bulkRosterHasMore, setBulkRosterHasMore] = useState(false);
  const [bulkRosterLoading, setBulkRosterLoading] = useState(false);
  const [bulkRosterError, setBulkRosterError] = useState<string | null>(null);
  const [bulkAttendanceSaving, setBulkAttendanceSaving] = useState(false);
  const [bulkAttendanceMessage, setBulkAttendanceMessage] = useState<string | null>(null);
  const loadBulkAttendanceRoster = useCallback(async (courseId: string, page = 1, search = '') => {
    const requestId = ++bulkRosterRequestRef.current;
    setBulkCourseId(courseId); setBulkRosterPage(page); setBulkRoster([]); setBulkAttendanceStatuses({});
    setBulkRosterTotal(0); setBulkRosterTotalPages(1); setBulkRosterHasMore(false);
    setBulkRosterError(null); setBulkAttendanceMessage(null);
    if (!courseId) { setBulkRosterLoading(false); return; }
    setBulkRosterLoading(true);
    try {
      const result = await adminApi.getAdminAttendanceRoster(courseId, { page, limit: 100, search });
      if (requestId !== bulkRosterRequestRef.current) return;
      setBulkRoster(result.students); setBulkRosterTotal(result.total); setBulkRosterPage(result.page);
      setBulkRosterTotalPages(result.totalPages); setBulkRosterHasMore(result.hasMore);
    } catch (error) {
      if (requestId === bulkRosterRequestRef.current) setBulkRosterError(error instanceof Error ? error.message : 'Unable to load enrolled students.');
    } finally {
      if (requestId === bulkRosterRequestRef.current) setBulkRosterLoading(false);
    }
  }, [adminApi]);
  const saveBulkAttendance = async () => {
    const course = courses.find((item) => item.id === bulkCourseId && !item.trashed);
    if (!course) { setBulkRosterError('Select a course first.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bulkSessionDate) || Number.isNaN(new Date(bulkSessionDate + 'T00:00:00.000Z').getTime())) { setBulkRosterError('Choose a valid session date.'); return; }
    const selected = bulkRoster.filter((student) => Boolean(bulkAttendanceStatuses[student.uid]));
    if (!selected.length) { setBulkRosterError('Choose a status for at least one student.'); return; }
    setBulkAttendanceSaving(true); setBulkRosterError(null); setBulkAttendanceMessage(null);
    let saved = 0; const failed: string[] = [];
    try {
      for (let offset = 0; offset < selected.length; offset += 8) {
        const chunk = selected.slice(offset, offset + 8);
        const results = await Promise.allSettled(chunk.map((student) => adminApi.recordAttendance({ studentEmail: student.email, courseTitle: course.title, sessionDate: bulkSessionDate, mode: bulkAttendanceMode, status: bulkAttendanceStatuses[student.uid] as 'present' | 'late' | 'absent' | 'excused' })));
        results.forEach((result, index) => { if (result.status === 'fulfilled') saved += 1; else failed.push(chunk[index].displayName || chunk[index].email); });
      }
      setBulkAttendanceMessage('Saved ' + saved + ' of ' + selected.length + ' attendance records.' + (failed.length ? ' Failed: ' + failed.join(', ') + '.' : ''));
      if (saved > 0) await onReload();
      if (failed.length === 0) setBulkAttendanceStatuses({});
    } catch (error) { setBulkRosterError(error instanceof Error ? error.message : 'Unable to save class attendance.'); }
    finally { setBulkAttendanceSaving(false); }
  };
  const [courseOptionSearch, setCourseOptionSearch] = useState('');
  const [courseOptions, setBatchCourseOptions] = useState<Array<{ id: string; title: string; category: string; published: boolean }> | null>(null);
  const [courseOptionsLoading, setBatchCourseOptionsLoading] = useState(false);
  useEffect(() => {
    if (!['assignments', 'batches', 'lessons', 'live-classes', 'enrollments'].includes(tab)) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setBatchCourseOptionsLoading(true);
      try {
        const result = await adminApi.getAdminCourseOptions({ search: courseOptionSearch, limit: 50 });
        if (active) setBatchCourseOptions(result.courses);
      } catch {
        if (active) setBatchCourseOptions(null);
      } finally {
        if (active) setBatchCourseOptionsLoading(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [adminApi, courseOptionSearch, tab]);
  const [userOptionSearch, setUserOptionSearch] = useState('');
  const [studentOptions, setStudentOptions] = useState<AdminUserOption[] | null>(null);
  const [teacherOptions, setTeacherOptions] = useState<AdminUserOption[] | null>(null);
  const [userOptionsLoading, setUserOptionsLoading] = useState(false);
  const [userOptionsError, setUserOptionsError] = useState<string | null>(null);
  const [userOptionsRefreshKey, setUserOptionsRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setUserOptionsLoading(true);
      try {
        const [studentsResult, teachersResult] = await Promise.allSettled([
          adminApi.getAdminUserOptions({ role: 'student', search: userOptionSearch, limit: 100 }),
          adminApi.getAdminUserOptions({ role: 'teacher', activeOnly: true, search: userOptionSearch, limit: 100 }),
        ]);
        if (active) {
          const errors: string[] = [];
          if (studentsResult.status === 'fulfilled') {
            setStudentOptions(studentsResult.value.users.map((item) => ({ ...item, id: item.uid, role: item.role as AdminUserOption['role'], createdAt: '' })));
          } else {
            errors.push(studentsResult.reason instanceof Error ? `Students: ${studentsResult.reason.message}` : 'Students: unable to load.');
          }
          if (teachersResult.status === 'fulfilled') {
            setTeacherOptions(teachersResult.value.users.map((item) => ({ ...item, id: item.uid, role: item.role as AdminUserOption['role'], createdAt: '' })));
          } else {
            errors.push(teachersResult.reason instanceof Error ? `Teachers: ${teachersResult.reason.message}` : 'Teachers: unable to load.');
          }
          setUserOptionsError(errors.length ? errors.join(' · ') : null);
        }
      } catch (error) {
        if (active) {
          setUserOptionsError(error instanceof Error ? error.message : 'Unable to load student/teacher options. Please retry.');
        }
      } finally {
        if (active) setUserOptionsLoading(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [adminApi, userOptionSearch, userOptionsRefreshKey]);
  const selectedAttendanceStudentId = (studentOptions ?? []).find(
    (item) => item.email.toLowerCase() === attendanceStudentEmail.toLowerCase()
  )?.uid || '';
  useEffect(() => {
    if (tab !== 'attendance' || !selectedAttendanceStudentId) {
      setAttendanceStudentCourseIds([]);
      setAttendanceStudentCoursesError(null);
      setAttendanceStudentCoursesLoading(false);
      return;
    }
    let cancelled = false;
    setAttendanceStudentCoursesLoading(true);
    setAttendanceStudentCoursesError(null);
    setAttendanceStudentCourseIds([]);
    void adminApi.getAdminAttendanceStudentCourses(selectedAttendanceStudentId)
      .then((result) => { if (!cancelled) setAttendanceStudentCourseIds(result.courseIds); })
      .catch((error) => { if (!cancelled) setAttendanceStudentCoursesError(error instanceof Error ? error.message : 'Unable to load this student’s enrolled courses.'); })
      .finally(() => { if (!cancelled) setAttendanceStudentCoursesLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, selectedAttendanceStudentId]);

  const [systemHealth, setSystemHealth] = useState<Awaited<ReturnType<typeof apiClient.getHealth>> | null>(null);
  const [systemHealthError, setSystemHealthError] = useState(false);
  const [backupStatus, setBackupStatus] = useState<Awaited<ReturnType<typeof apiClient.getUpdateCenterStatus>> | null>(null);
  const [backupStatusError, setBackupStatusError] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());
  const [auditLogs, setAuditLogs] = useState<ActivityLog[]>([]);
  const [auditLogPage, setAuditLogPage] = useState(1);
  const [auditLogTotal, setAuditLogTotal] = useState(0);
  const [auditLogPages, setAuditLogPages] = useState(1);
  const [auditLogLoading, setAuditLogLoading] = useState(false);
  const [auditLogError, setAuditLogError] = useState<string | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>(attendance);
  const [attendanceSummary, setAttendanceSummary] = useState({ total: 0, present: 0, late: 0, absent: 0, excused: 0, online: 0, offline: 0, hybrid: 0 });
  const [attendancePage, setAttendancePage] = useState(1);
  const [attendanceTotal, setAttendanceTotal] = useState(0);
  const [attendancePages, setAttendancePages] = useState(1);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceModeFilter, setAttendanceModeFilter] = useState<'all' | 'online' | 'offline' | 'hybrid'>('all');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'all' | 'present' | 'late' | 'absent' | 'excused'>('all');
  const [attendanceCourseFilter, setAttendanceCourseFilter] = useState('all');
  const [enrollmentRows, setEnrollmentRows] = useState<Enrollment[]>(enrollments);
  const [enrollmentPage, setEnrollmentPage] = useState(1);
  const [enrollmentTotal, setEnrollmentTotal] = useState(0);
  const [enrollmentPages, setEnrollmentPages] = useState(1);
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);
  const [enrollmentSearch, setEnrollmentSearch] = useState('');
  const [courseBatchOptions, setCourseBatchOptions] = useState<Record<string, CourseBatch[]>>({});
  const loadCourseBatchOptions = useCallback(async (courseId: string) => {
    if (!courseId) return;
    try {
      const collected: CourseBatch[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await adminApi.getAdminBatches({ page, limit: 100, courseId });
        collected.push(...result.batches);
        totalPages = Math.max(1, result.totalPages);
        page += 1;
      } while (page <= totalPages);
      setCourseBatchOptions((current) => ({ ...current, [courseId]: collected.filter((batch) => batch.active) }));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to load course batches.');
    }
  }, [adminApi, onNotify]);
  useEffect(() => {
    if (tab !== 'audit-logs') return;
    let cancelled = false;
    setAuditLogLoading(true);
    setAuditLogError(null);
    void adminApi.getAdminActivityLogs({ page: auditLogPage, limit: 25 })
      .then((result) => {
        if (cancelled) return;
        setAuditLogs(result.logs);
        setAuditLogTotal(result.total);
        setAuditLogPages(Math.max(1, result.totalPages));
      })
      .catch((error) => {
        if (!cancelled) setAuditLogError(error instanceof Error ? error.message : 'Unable to load audit logs.');
      })
      .finally(() => { if (!cancelled) setAuditLogLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, auditLogPage]);
  useEffect(() => {
    if (tab !== 'attendance') return;
    let cancelled = false;
    setAttendanceLoading(true);
    setAttendanceError(null);
    void adminApi.getAdminAttendance({ page: attendancePage, limit: 25, search: attendanceSearch, mode: attendanceModeFilter, status: attendanceStatusFilter, courseTitle: attendanceCourseFilter })
      .then((result) => {
        if (cancelled) return;
        setAttendanceRows(result.attendance);
        setAttendanceTotal(result.total);
        setAttendanceSummary(result.summary);
        setAttendancePages(Math.max(1, result.totalPages));
      })
      .catch((error) => {
        if (!cancelled) setAttendanceError(error instanceof Error ? error.message : 'Unable to load attendance records.');
      })
      .finally(() => { if (!cancelled) setAttendanceLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, attendancePage, attendanceSearch, attendanceModeFilter, attendanceStatusFilter, attendanceCourseFilter, attendance]);


  const [branchManagerRows, setBranchManagerRows] = useState<BranchManagerProfile[]>(branchManagers);
  const [branchManagerPage, setBranchManagerPage] = useState(1);
  const [branchManagerPages, setBranchManagerPages] = useState(1);
  const [branchManagerTotal, setBranchManagerTotal] = useState(branchManagers.length);
  const [branchManagerSearch, setBranchManagerSearch] = useState('');
  const [branchManagerLoading, setBranchManagerLoading] = useState(false);
  const [branchManagerError, setBranchManagerError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'branches') return;
    let cancelled = false;
    setBranchManagerLoading(true);
    setBranchManagerError(null);
    void adminApi.getAdminBranchManagers({ page: branchManagerPage, limit: 25, search: branchManagerSearch })
      .then((result) => {
        if (cancelled) return;
        setBranchManagerRows(result.branchManagers);
        setBranchManagerTotal(result.total);
        setBranchManagerPages(Math.max(1, result.totalPages));
      })
      .catch((error) => {
        if (!cancelled) setBranchManagerError(error instanceof Error ? error.message : 'Unable to load branch managers.');
      })
      .finally(() => { if (!cancelled) setBranchManagerLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, branchManagerPage, branchManagerSearch, branchManagers]);

  const [guardianReportRows, setGuardianReportRows] = useState<GuardianReport[]>(guardianReports);
  const [guardianReportPage, setGuardianReportPage] = useState(1);
  const [guardianReportPages, setGuardianReportPages] = useState(1);
  const [guardianReportTotal, setGuardianReportTotal] = useState(guardianReports.length);
  const [guardianReportSearch, setGuardianReportSearch] = useState('');
  const [guardianReportLoading, setGuardianReportLoading] = useState(false);
  const [guardianReportError, setGuardianReportError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'guardians') return;
    let cancelled = false;
    setGuardianReportLoading(true);
    setGuardianReportError(null);
    void adminApi.getAdminGuardianReports({ page: guardianReportPage, limit: 25, search: guardianReportSearch })
      .then((result) => {
        if (cancelled) return;
        setGuardianReportRows(result.guardianReports);
        setGuardianReportTotal(result.total);
        setGuardianReportPages(Math.max(1, result.totalPages));
      })
      .catch((error) => {
        if (!cancelled) setGuardianReportError(error instanceof Error ? error.message : 'Unable to load guardian reports.');
      })
      .finally(() => { if (!cancelled) setGuardianReportLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, guardianReportPage, guardianReportSearch, guardianReports]);

  useEffect(() => {
    if (tab !== 'enrollments') return;
    let cancelled = false;
    setEnrollmentLoading(true);
    setEnrollmentError(null);
    void adminApi.getAdminEnrollments({ page: enrollmentPage, limit: 25, search: enrollmentSearch })
      .then((result) => {
        if (cancelled) return;
        setEnrollmentRows(result.enrollments);
        setEnrollmentTotal(result.total);
        setEnrollmentPages(Math.max(1, result.totalPages));
      })
      .catch((error) => {
        if (!cancelled) setEnrollmentError(error instanceof Error ? error.message : 'Unable to load enrollments.');
      })
      .finally(() => { if (!cancelled) setEnrollmentLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, enrollmentPage, enrollmentSearch, enrollments]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    const refreshSystemHealth = async () => {
      try {
        const status = await adminApi.getHealth();
        if (active) {
          setSystemHealth(status);
          setSystemHealthError(false);
        }
      } catch {
        if (active) setSystemHealthError(true);
      }
    };
    const refreshBackupStatus = async () => {
      try {
        const status = await adminApi.getUpdateCenterStatus();
        if (active) {
          setBackupStatus(status);
          setBackupStatusError(false);
        }
      } catch {
        if (active) setBackupStatusError(true);
      }
    };
    void refreshSystemHealth();
    void refreshBackupStatus();
    const interval = window.setInterval(() => {
      void refreshSystemHealth();
      void refreshBackupStatus();
    }, 60000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);
  const q = searchQuery.trim().toLowerCase();
  const [liveClassDirectory, setLiveClassDirectory] = useState<LiveClass[]>([]);
  const [liveClassPage, setLiveClassPage] = useState(1);
  const [liveClassTotal, setLiveClassTotal] = useState(0);
  const [liveClassPages, setLiveClassPages] = useState(1);
  const [liveClassLoading, setLiveClassLoading] = useState(false);
  useEffect(() => {
    if (tab !== 'live-classes') return;
    let cancelled = false;
    setLiveClassLoading(true);
    void adminApi.getAdminLiveClasses({ page: liveClassPage, limit: 25, search: q })
      .then((result) => {
        if (cancelled) return;
        const lastPage = Math.max(1, result.totalPages);
        if (liveClassPage > lastPage) { setLiveClassPage(lastPage); return; }
        setLiveClassDirectory(result.liveClasses);
        setLiveClassTotal(result.total);
        setLiveClassPages(lastPage);
      })
      .catch((error) => { if (!cancelled) onNotify(error instanceof Error ? error.message : 'Unable to load live classes.'); })
      .finally(() => { if (!cancelled) setLiveClassLoading(false); });
    return () => { cancelled = true; };
  }, [adminApi, tab, liveClassPage, q, liveClasses, onNotify]);
  const [userDirectory, setUserDirectory] = useState<UserProfile[]>([]);
  const [userDirectoryPage, setUserDirectoryPage] = useState(1);
  const [userDirectoryTotal, setUserDirectoryTotal] = useState(0);
  const [userDirectoryPages, setUserDirectoryPages] = useState(0);
  const [userDirectoryLoading, setUserDirectoryLoading] = useState(false);
  const [userDirectoryRefresh, setUserDirectoryRefresh] = useState(0);
  const [admissionDirectory, setAdmissionDirectory] = useState<AdmissionApplication[]>([]);
  const [admissionDirectoryPage, setAdmissionDirectoryPage] = useState(1);
  const [admissionDirectoryTotal, setAdmissionDirectoryTotal] = useState(0);
  const [admissionDirectoryPages, setAdmissionDirectoryPages] = useState(0);
  const [admissionDirectoryLoading, setAdmissionDirectoryLoading] = useState(false);

  const admissionDirectorySearchRef = useRef(q);
  useEffect(() => {
    if (tab !== 'enrollments') return;
    if (admissionDirectoryPage !== 1 && q !== admissionDirectorySearchRef.current) {
      setAdmissionDirectoryPage(1);
      admissionDirectorySearchRef.current = q;
      return;
    }
    admissionDirectorySearchRef.current = q;
    let active = true;
    setAdmissionDirectoryLoading(true);
    void adminApi.getAdminAdmissionApplications({ page: admissionDirectoryPage, limit: 25, search: q })
      .then((result) => {
        if (!active) return;
        const lastPage = Math.max(1, result.totalPages);
        if (admissionDirectoryPage > lastPage) {
          setAdmissionDirectoryPage(lastPage);
          return;
        }
        setAdmissionDirectory(result.applications);
        setAdmissionDirectoryTotal(result.total);
        setAdmissionDirectoryPages(result.totalPages);
      })
      .catch((error) => {
        if (active) onNotify(error instanceof Error ? error.message : 'Unable to load admission applications.');
      })
      .finally(() => { if (active) setAdmissionDirectoryLoading(false); });
    return () => { active = false; };
  }, [tab, admissionDirectoryPage, admissionApplications, q, adminApi, onNotify]);

  const userDirectorySearchRef = useRef(q);
  const userDirectoryRole = tab === 'students' ? 'student' : tab === 'teachers' ? 'teacher' : tab === 'guardians' ? 'guardian' : 'other';
  useEffect(() => {
    if (!['students', 'teachers', 'guardians', 'users'].includes(tab)) return;
    if (userDirectoryPage !== 1 && q !== userDirectorySearchRef.current) {
      setUserDirectoryPage(1);
      userDirectorySearchRef.current = q;
      return;
    }
    userDirectorySearchRef.current = q;
    let active = true;
    setUserDirectoryLoading(true);
    void adminApi.getAdminUsers({ page: userDirectoryPage, limit: 25, role: userDirectoryRole, search: q })
      .then((result) => {
        if (!active) return;
        const lastPage = Math.max(1, result.totalPages);
        if (userDirectoryPage > lastPage) {
          setUserDirectoryPage(lastPage);
          return;
        }
        setUserDirectory(result.users);
        setUserDirectoryTotal(result.total);
        setUserDirectoryPages(result.totalPages);
      })
      .catch((error) => {
        if (active) onNotify(error instanceof Error ? error.message : 'Unable to load user directory.');
      })
      .finally(() => { if (active) setUserDirectoryLoading(false); });
    return () => { active = false; };
  }, [tab, userDirectoryPage, userDirectoryRole, q, userDirectoryRefresh, adminApi, onNotify]);

  const [editingLiveClass, setEditingLiveClass] = useState<LiveClass | null>(null);
  const [activeLiveRoom, setActiveLiveRoom] = useState<LiveClass | null>(null);
  const [liveClassMode, setLiveClassMode] = useState<'external' | 'p2p' | 'livekit'>('p2p');
  const [externalMeetingProvider, setExternalMeetingProvider] = useState<'zoom' | 'google_meet' | 'other'>('google_meet');
  const [liveCourseId, setLiveCourseId] = useState(courses[0]?.id || '');
  const [liveBatchId, setLiveBatchId] = useState('');
  useEffect(() => { if (liveCourseId) void loadCourseBatchOptions(liveCourseId); }, [liveCourseId, loadCourseBatchOptions]);
  const [liveInstructorId, setLiveInstructorId] = useState('');
  const [assignmentCourseId, setAssignmentCourseId] = useState(courses[0]?.id || '');
  const [assignmentLessonId, setAssignmentLessonId] = useState('');
  const [assignmentLessons, setAssignmentLessons] = useState<Lesson[]>([]);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [verificationHistory, setVerificationHistory] = useState<Record<string, TeacherVerificationAuditEvent[]>>({});
  const [verificationHistoryLoading, setVerificationHistoryLoading] = useState<string | null>(null);
  const [verificationHistoryHasMore, setVerificationHistoryHasMore] = useState<Record<string, boolean>>({});
  const [verificationHistoryOpen, setVerificationHistoryOpen] = useState<string | null>(null);
  const [deviceSessions, setDeviceSessions] = useState<Record<string, Array<{
    id: string; deviceLabel: string; userAgent: string; createdAt: string; lastSeenAt: string;
    expiresAt: string; revokedAt: string | null; active: boolean;
  }>>>({});
  const [deviceSessionsOpen, setDeviceSessionsOpen] = useState<string | null>(null);
  const [deviceSessionsLoading, setDeviceSessionsLoading] = useState<string | null>(null);
  useEffect(() => {
    if (!assignmentCourseId) { setAssignmentLessons([]); return; }
    adminApi.getCourseLessons(assignmentCourseId)
      .then((result) => setAssignmentLessons(result.lessons))
      .catch(() => setAssignmentLessons([]));
  }, [assignmentCourseId]);
  const [userEditForm, setUserEditForm] = useState({ displayName: '', phone: '' });
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [newStudent, setNewStudent] = useState<{ displayName: string; email: string; phone: string; password: string; branchId: string; role: 'student' | 'teacher' | 'branch_manager' }>({ displayName: '', email: '', phone: '', password: '', branchId: 'online', role: 'student' });
  const [creatingStudent, setCreatingStudent] = useState(false);

  // Course Editor State
  const [courseEditorOpen, setCourseEditorOpen] = useState(false);
  const [courseStatusFilter, setCourseStatusFilter] = useState<'all' | 'published' | 'draft' | 'trash'>('all');
  const [courseCategoryFilter, setCourseCategoryFilter] = useState('all');
  const [courseSort, setCourseSort] = useState<'enrolled' | 'price' | 'newest'>('enrolled');
  const [courseView, setCourseView] = useState<'table' | 'grid'>('table');
  const [openCourseMenuId, setOpenCourseMenuId] = useState<string | null>(null);
  const [courseDirectory, setCourseDirectory] = useState<Course[]>([]);
  const [courseDirectoryPage, setCourseDirectoryPage] = useState(1);
  const [courseDirectoryTotal, setCourseDirectoryTotal] = useState(0);
  const [courseDirectoryPages, setCourseDirectoryPages] = useState(0);
  const [courseDirectoryCategories, setCourseDirectoryCategories] = useState<string[]>([]);
  const [courseDirectoryLoading, setCourseDirectoryLoading] = useState(false);
  const [batchDirectory, setBatchDirectory] = useState<CourseBatch[]>([]);
  const [batchDirectoryPage, setBatchDirectoryPage] = useState(1);
  const [batchDirectoryTotal, setBatchDirectoryTotal] = useState(0);
  const [batchDirectoryPages, setBatchDirectoryPages] = useState(0);
  const [batchDirectorySearch, setBatchDirectorySearch] = useState('');
  const [batchDirectoryLoading, setBatchDirectoryLoading] = useState(false);

  const [courseForm, setCourseForm] = useState({
    id: '',
    title: '',
    titleBn: '',
    subtitle: '',
    description: '',
    learningOutcomes: [] as string[],
    requirements: [] as string[],
    targetAudience: [] as string[],
    seoTitle: '',
    seoDescription: '',
    category: 'IELTS',
    level: 'Intermediate' as CourseLevel,
    instructorName: 'Zahangir Alom',
    priceBdt: 1500,
    originalPriceBdt: 2500,
    stockQuantity: 0,
    lowStockThreshold: 5,
    durationLabel: '12 Weeks',
    thumbnailUrl: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
    published: true,
  });
  useEffect(() => {
    setCourseDirectoryPage(1);
  }, [q, courseStatusFilter, courseCategoryFilter, courseSort]);

  useEffect(() => {
    if (tab !== 'courses') return;
    let active = true;
    setCourseDirectoryLoading(true);
    void adminApi.getAdminCourses({
      page: courseDirectoryPage, limit: 25,
      status: courseStatusFilter === 'trash' ? 'trash' : courseStatusFilter,
      category: courseCategoryFilter, search: q,
      sort: courseSort,
    }).then((result) => {
      if (!active) return;
      const lastPage = Math.max(1, result.totalPages);
      if (courseDirectoryPage > lastPage) {
        setCourseDirectoryPage(lastPage);
        return;
      }
      setCourseDirectory(result.courses);
      setCourseDirectoryTotal(result.total);
      setCourseDirectoryPages(result.totalPages);
      setCourseDirectoryCategories(result.categories);
    }).catch((error) => {
      if (active) onNotify(error instanceof Error ? error.message : 'Unable to load course directory.');
    }).finally(() => { if (active) setCourseDirectoryLoading(false); });
    return () => { active = false; };
  // The overview course snapshot is also the refresh signal after course CRUD actions.
  }, [tab, courseDirectoryPage, courseStatusFilter, courseCategoryFilter, courseSort, q, courses, adminApi, onNotify]);

  useEffect(() => {
    if (tab !== 'batches') return;
    let active = true;
    setBatchDirectoryLoading(true);
    void adminApi.getAdminBatches({ page: batchDirectoryPage, limit: 25, search: batchDirectorySearch })
      .then((result) => {
        if (!active) return;
        const lastPage = Math.max(1, result.totalPages);
        if (batchDirectoryPage > lastPage) {
          setBatchDirectoryPage(lastPage);
          return;
        }
        setBatchDirectory(result.batches);
        setBatchDirectoryTotal(result.total);
        setBatchDirectoryPages(result.totalPages);
      }).catch((error) => {
        if (active) onNotify(error instanceof Error ? error.message : 'Unable to load course batches.');
      }).finally(() => { if (active) setBatchDirectoryLoading(false); });
    return () => { active = false; };
  }, [tab, batchDirectoryPage, batchDirectorySearch, adminApi, onNotify]);

  useEffect(() => {
    if (!courseForm.id) {
      setCourseForm((current) => ({ ...current, category: tab === 'store' ? 'Book Store' : 'IELTS' }));
    }
  }, [tab, courseForm.id]);

  // Admin lecture studio (admins can manage every course).
  const [lessonCourseId, setLessonCourseId] = useState(courses.find((course) => !course.trashed)?.id || '');
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([]);
  useEffect(() => { if (lessonCourseId) void loadCourseBatchOptions(lessonCourseId); }, [lessonCourseId, loadCourseBatchOptions]);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonQuizQuestions, setLessonQuizQuestions] = useState<QuizQuestion[]>([]);
  const [lessonQuizDraft, setLessonQuizDraft] = useState({ question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' });
  const [draggedLessonId, setDraggedLessonId] = useState<string | null>(null);
  const [lessonDraft, setLessonDraft] = useState({
    title: '', batchId: '', moduleTitle: 'Module 1', durationMinutes: 15, videoUrl: '',
    notesMarkdown: '', attachmentUrl: '', thumbnailUrl: '', isFreePreview: false, published: true,
  });
  useEffect(() => {
    if (!lessonCourseId && courses.length > 0) {
      setLessonCourseId(courses.find((course) => !course.trashed)?.id || '');
    }
  }, [courses, lessonCourseId]);
  useEffect(() => {
    if (!lessonCourseId) { setCourseLessons([]); return; }
    adminApi.getCourseLessons(lessonCourseId).then((result) => setCourseLessons(result.lessons)).catch((error) => onNotify(error instanceof Error ? error.message : 'Unable to load course lectures.'));
  }, [lessonCourseId, onNotify]);

  // Payment Filter
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  useEffect(() => {
    if (editingAssignment?.courseId) {
      setAssignmentCourseId(editingAssignment.courseId);
      setAssignmentLessonId(editingAssignment.lessonId || '');
    } else {
      setAssignmentLessonId('');
    }
  }, [editingAssignment?.courseId, editingAssignment?.lessonId]);
  const [editingAttendanceId, setEditingAttendanceId] = useState<string | null>(null);
  const [attendanceEditForm, setAttendanceEditForm] = useState({ sessionDate: '', mode: 'online' as 'online' | 'offline' | 'hybrid', status: 'present' as 'present' | 'late' | 'absent' | 'excused', teacherId: '', notes: '' });
  const [payFilter, setPayFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [paymentHistory, setPaymentHistory] = useState<PaymentTransaction[]>([]);
  const [paymentHistoryPage, setPaymentHistoryPage] = useState(1);
  const [paymentHistoryTotal, setPaymentHistoryTotal] = useState(0);
  const [paymentHistoryTotalPages, setPaymentHistoryTotalPages] = useState(0);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null);
  const [paymentHistoryTotals, setPaymentHistoryTotals] = useState({
    verifiedBdt: 0, pendingBdt: 0, rejectedBdt: 0,
    verifiedCount: 0, pendingCount: 0, rejectedCount: 0,
  });
  const [paymentHistoryRefreshKey, setPaymentHistoryRefreshKey] = useState(0);

  useEffect(() => {
    if (tab !== 'payments' && tab !== 'finance') return;
    let cancelled = false;
    setPaymentHistoryLoading(true);
    setPaymentHistoryError(null);
    const isFinanceReport = tab === 'finance';
    adminApi.getAdminPayments({
      page: isFinanceReport ? 1 : paymentHistoryPage,
      limit: isFinanceReport ? 1 : 25,
      status: isFinanceReport ? 'all' : payFilter,
      search: isFinanceReport ? '' : searchQuery.trim(),
    }).then((result) => {
      if (cancelled) return;
      if (!isFinanceReport) {
        setPaymentHistory(result.payments);
        setPaymentHistoryTotal(result.total);
        setPaymentHistoryTotalPages(result.totalPages);
      }
      setPaymentHistoryTotals(result.totals);
    }).catch((error) => {
      if (cancelled) return;
      setPaymentHistoryError(error instanceof Error ? error.message : 'Unable to load complete payment history.');
    }).finally(() => {
      if (!cancelled) setPaymentHistoryLoading(false);
    });
    return () => { cancelled = true; };
  }, [tab, adminApi, paymentHistoryPage, payFilter, searchQuery, paymentHistoryRefreshKey]);

  useEffect(() => { setPaymentHistoryPage(1); }, [payFilter, searchQuery]);

  const [examEditor, setExamEditor] = useState<Exam | null>(null);
  const [examForm, setExamForm] = useState({ title: '', titleBn: '', description: '', durationMinutes: 30, passMarkPercent: 40 });
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [pendingDeleteQuestionId, setPendingDeleteQuestionId] = useState<string | null>(null);
  const [questionForm, setQuestionForm] = useState({ prompt: '', options: ['', '', '', '', '', ''], correctIndex: 0, explanation: '', marks: 1 });


  // Enrollment Grant
  const [editingEnrollmentId, setEditingEnrollmentId] = useState<string | null>(null);
  const [enrollmentEditForm, setEnrollmentEditForm] = useState({ userId: '', courseId: '', batchId: '', status: 'active' as 'active' | 'suspended' | 'completed' });
  useEffect(() => { if (enrollmentEditForm.courseId) void loadCourseBatchOptions(enrollmentEditForm.courseId); }, [enrollmentEditForm.courseId, loadCourseBatchOptions]);
  const [grantUser, setGrantUser] = useState('');
  const [grantCourseId, setGrantCourseId] = useState(courses[0]?.id || '');
  const [admissionDraft, setAdmissionDraft] = useState({
    applicantName: '', phone: '', email: '', schoolName: '', className: '', rollNumber: '',
    photoUrl: '', guardianName: '', guardianPhone: '', guardianRelation: '', address: '',
    quota: '', branchId: '', courseId: courses.find((course) => !course.trashed)?.id || '',
  });
  const [admissionPhotoUploading, setAdmissionPhotoUploading] = useState(false);
  const [editingAdmissionId, setEditingAdmissionId] = useState<string | null>(null);


  // Coupon Form
  const [couponRows, setCouponRows] = useState<Coupon[]>([]);
  const [couponPage, setCouponPage] = useState(1);
  const [couponSearch, setCouponSearch] = useState('');
  const [couponStatus, setCouponStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [couponTotal, setCouponTotal] = useState(0);
  const [couponPages, setCouponPages] = useState(1);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const loadCoupons = useCallback(async () => {
    setCouponLoading(true); setCouponError(null);
    try {
      const result = await adminApi.getAdminCoupons({ page: couponPage, limit: 25, search: couponSearch, status: couponStatus });
      setCouponRows(result.coupons); setCouponTotal(result.total); setCouponPages(Math.max(1, result.totalPages));
    } catch (err) { setCouponError(err instanceof Error ? err.message : 'Unable to load coupons.'); }
    finally { setCouponLoading(false); }
  }, [adminApi, couponPage, couponSearch, couponStatus]);
  useEffect(() => { if (tab === 'coupons') void loadCoupons(); }, [tab, loadCoupons]);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(20);
  const [couponExpires, setCouponExpires] = useState('');
  const [couponActive, setCouponActive] = useState(true);

  // Branch Manager Form
  const [bmForm, setBmForm] = useState<{ id?: string; name: string; email: string; branchName: string; city: string; phone: string }>({
    name: '', email: '', branchName: 'Uttara Campus', city: 'Dhaka', phone: '',
  });

  // Guardian Report Form
  const [grForm, setGrForm] = useState({
    id: '',
    guardianEmail: '',
    studentEmail: '',
    reportPeriod: 'Live Student Progress',
    summaryNote: '',
  });

  const analytics = computeAdminAnalytics(courses, enrollments);
  const paySummary = computePaymentSummary(payments);

  const resetLessonDraft = () => {
    setEditingLessonId(null);
    setLessonDraft({ title: '', batchId: '', moduleTitle: 'Module 1', durationMinutes: 15, videoUrl: '', notesMarkdown: '', attachmentUrl: '', thumbnailUrl: '', isFreePreview: false, published: true });
    setLessonQuizQuestions([]);
    setLessonQuizDraft({ question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' });
  };
  const refreshCourseLessons = async () => {
    if (!lessonCourseId) return;
    const result = await adminApi.getCourseLessons(lessonCourseId);
    setCourseLessons(result.lessons);
  };
  const saveAdminLesson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lessonCourseId) return;
    try {
      const payload = { ...lessonDraft, quizQuestions: lessonQuizQuestions };
      if (editingLessonId) await adminApi.updateTeacherLesson(editingLessonId, payload);
      else await adminApi.addTeacherLesson(lessonCourseId, payload);
      resetLessonDraft();
      await refreshCourseLessons();
      onNotify('Lecture saved successfully.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to save lecture.');
    }
  };
  const deleteAdminLesson = async (lessonId: string) => {
    
    try {
      await adminApi.deleteTeacherLesson(lessonId);
      await refreshCourseLessons();
      onNotify('Lecture deleted.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to delete lecture.');
    }
  };
  const persistLessonOrder = async (next: Lesson[]) => {
    try {
      await adminApi.reorderTeacherLessons(lessonCourseId, next.map((lesson) => lesson.id));
      setCourseLessons(next);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to reorder lectures.');
      await refreshCourseLessons();
    }
  };
  const moveAdminLesson = async (index: number, direction: -1 | 1) => {
    const next = [...courseLessons];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await persistLessonOrder(next);
  };
  const dropAdminLesson = async (targetId: string) => {
    if (!draggedLessonId || draggedLessonId === targetId) return;
    const next = [...courseLessons];
    const from = next.findIndex((lesson) => lesson.id === draggedLessonId);
    const to = next.findIndex((lesson) => lesson.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDraggedLessonId(null);
    await persistLessonOrder(next);
  };
  const renameAdminModule = async (moduleTitle: string) => {
    const nextTitle = window.prompt('Rename module / chapter', moduleTitle)?.trim();
    if (!nextTitle || nextTitle === moduleTitle) return;
    try {
      await adminApi.updateTeacherCourseModule(lessonCourseId, moduleTitle, nextTitle);
      await refreshCourseLessons();
      onNotify('Module renamed successfully.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to rename module.');
    }
  };
  const moveAdminModuleLessons = async (moduleTitle: string) => {
    const targetTitle = window.prompt('Move these lectures into which module? (Use an existing or new module name)', 'General')?.trim();
    if (!targetTitle || targetTitle === moduleTitle) return;
    try {
      await adminApi.updateTeacherCourseModule(lessonCourseId, moduleTitle, targetTitle);
      await refreshCourseLessons();
      onNotify(`Moved lectures from “${moduleTitle}” into “${targetTitle}”. No lessons were deleted.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to move module lectures.');
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const slug = courseForm.id.trim() || sanitizeSlug(courseForm.title);
      await adminApi.saveAdminCourse({ ...courseForm, id: slug });
      onNotify(`Course "${courseForm.title}" saved successfully.`);
      setCourseForm({
        id: '',
        title: '',
        titleBn: '',
        subtitle: '',
        description: '',
        learningOutcomes: [],
        requirements: [],
        targetAudience: [],
        seoTitle: '',
        seoDescription: '',
        category: tab === 'store' ? 'Book Store' : 'IELTS',
        level: 'Intermediate',
        instructorName: 'Zahangir Alom',
        priceBdt: 1500,
        originalPriceBdt: 2500,
        stockQuantity: 0,
        lowStockThreshold: 5,
        durationLabel: '12 Weeks',
        thumbnailUrl: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
        published: true,
      });
      setCourseEditorOpen(false);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save course.');
    }
  };

  if (activeLiveRoom) {
    const onClose = () => { setActiveLiveRoom(null); void onReload(); };
    if (activeLiveRoom.classMode === 'livekit') return <WebLiveKitClassroom liveClass={activeLiveRoom} userRole="admin" canEnd onClose={onClose} />;
    return <WebLiveClassroom liveClass={activeLiveRoom} onClose={onClose} />;
  }

  if (tab === 'attendance') {
    const students = (studentOptions ?? []).sort((a, b) => Number(b.active) - Number(a.active) || a.displayName.localeCompare(b.displayName));
    const selectedStudent = students.find((item) => item.email.toLowerCase() === attendanceStudentEmail.toLowerCase());
    const enrolledCourseIds = new Set(attendanceStudentCourseIds);
    const eligibleCourses = courses.filter((course) => !course.trashed && enrolledCourseIds.has(course.id));
    return (
      <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7" data-testid="attendance-kpi-stats">
        {[
          { label: 'Total records', value: attendanceSummary.total, tone: 'text-sky-500', detail: 'All recorded sessions' },
          { label: 'Attendance rate', value: Math.max(0, attendanceSummary.total - attendanceSummary.excused) ? Math.round(((attendanceSummary.present + attendanceSummary.late) / Math.max(1, attendanceSummary.total - attendanceSummary.excused)) * 100) + '%' : '0%', tone: 'text-cyan-500', detail: 'Present + Late; excludes excused' },
          { label: 'Present', value: attendanceSummary.present, tone: 'text-emerald-500', detail: 'On-time attendance' },
          { label: 'Late', value: attendanceSummary.late, tone: 'text-amber-500', detail: 'Late arrivals' },
          { label: 'Absent', value: attendanceSummary.absent, tone: 'text-rose-500', detail: 'Not attended' },
          { label: 'Excused', value: attendanceSummary.excused, tone: 'text-sky-500', detail: 'Approved leave / excused' },
          { label: 'Online / Offline / Hybrid', value: attendanceSummary.online + ' / ' + attendanceSummary.offline + ' / ' + attendanceSummary.hybrid, tone: 'text-violet-500', detail: 'Session modes' },
        ].map((stat) => <article key={stat.label} className={`rounded-xl border border-slate-500/15 p-3 ${panelCls}`}><p className={`text-[10px] font-semibold ${mutedText}`}>{stat.label}</p><p className={`mt-1 text-2xl font-black tabular-nums ${stat.tone}`}>{stat.value}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{stat.detail}</p></article>)}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-12 flex flex-wrap gap-2">
          <button type="button" onClick={() => setAttendanceEntryMode('single')} className={`rounded-lg px-4 py-2 text-xs font-bold ${attendanceEntryMode === 'single' ? 'bg-blue-600 text-white' : 'border border-slate-500/20 text-slate-500'}`}>Single Student</button>
          <button type="button" onClick={() => setAttendanceEntryMode('bulk')} className={`rounded-lg px-4 py-2 text-xs font-bold ${attendanceEntryMode === 'bulk' ? 'bg-emerald-600 text-white' : 'border border-slate-500/20 text-slate-500'}`}>Bulk Session</button>
        </div>
        <form onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const studentEmail = String(data.get('studentEmail') || '');
          const courseId = String(data.get('courseId') || '');
          const course = eligibleCourses.find((item) => item.id === courseId);
          if (!course) { onNotify('Select a course in which this student is actively enrolled.'); return; }
          try {
            await adminApi.recordAttendance({
              studentEmail,
              courseTitle: course.title,
              sessionDate: String(data.get('sessionDate') || ''),
              mode: String(data.get('mode') || 'online') as 'online' | 'offline' | 'hybrid',
              status: String(data.get('status') || 'present') as 'present' | 'late' | 'absent' | 'excused',
              teacherId: String(data.get('teacherId') || ''),
              notes: String(data.get('notes') || ''),
            });
            onNotify('Attendance saved successfully.');
            form.reset();
            setAttendanceStudentEmail('');
            setAttendanceCourseId('');
            await onReload();
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to save attendance.');
          }
        }} className={`${attendanceEntryMode === 'single' ? '' : 'hidden'} xl:col-span-4 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div><h2 className="text-sm font-extrabold">Record Attendance</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Record a student's attendance for a course session.</p></div>
          {userOptionsError && <p role="alert" className="text-[11px] text-rose-500">{userOptionsError}</p>}
          <input aria-label="Search attendance students" value={userOptionSearch} onChange={(event) => setUserOptionSearch(event.target.value)} placeholder="Search student name, email or phone…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls}`} />
          <button type="button" onClick={() => setUserOptionsRefreshKey((key) => key + 1)} disabled={userOptionsLoading} className="text-xs font-bold text-blue-500 disabled:opacity-50">{userOptionsLoading ? 'Loading options…' : 'Refresh student/teacher options'}</button>
          <select name="studentEmail" required value={attendanceStudentEmail} onChange={(event) => { setAttendanceStudentEmail(event.target.value); setAttendanceCourseId(''); }} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}><option value="" disabled>{userOptionsLoading ? 'Loading students…' : 'Select student'}</option>{students.map((student) => <option key={student.uid} value={student.email}>{student.displayName} · {student.email}{student.active ? '' : ' · Inactive account'}</option>)}</select>
          <select name="courseId" required value={attendanceCourseId} onChange={(event) => setAttendanceCourseId(event.target.value)} disabled={!selectedStudent || attendanceStudentCoursesLoading || eligibleCourses.length === 0} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}><option value="" disabled>{!selectedStudent ? 'Select student first' : attendanceStudentCoursesLoading ? 'Loading enrolled courses…' : eligibleCourses.length ? 'Select enrolled course' : 'No active course enrollment'}</option>{eligibleCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select>
          {attendanceStudentCoursesError && <p role="alert" className="text-[11px] text-rose-500">{attendanceStudentCoursesError}</p>}
          {selectedStudent && !attendanceStudentCoursesLoading && !attendanceStudentCoursesError && eligibleCourses.length === 0 && <p className={`text-[11px] ${mutedText}`}>This student has no active or completed course enrollment, so attendance cannot be recorded until a course is assigned.</p>}
          <label className={`block text-[11px] ${mutedText}`}>Session date<input name="sessionDate" type="date" required defaultValue={getDhakaDateKey()} className={`mt-1 w-full h-10 px-3 rounded-lg border ${inputCls}`} /></label>
          <div className="grid grid-cols-2 gap-2"><label className={`text-[11px] ${mutedText}`}>Mode<select name="mode" className={`mt-1 w-full h-10 px-2 rounded-lg border ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label><label className={`text-[11px] ${mutedText}`}>Status<select name="status" className={`mt-1 w-full h-10 px-2 rounded-lg border ${inputCls}`}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></label></div>
          <label className={`block text-[11px] ${mutedText}`}>Teacher<select name="teacherId" defaultValue="" className={`mt-1 w-full h-10 px-3 rounded-lg border ${inputCls}`}><option value="">Course instructor</option>{(teacherOptions || []).filter((teacher) => teacher.active).map((teacher) => <option key={teacher.uid} value={teacher.uid}>{teacher.displayName}</option>)}</select></label>
          <label className={`block text-[11px] ${mutedText}`}>Notes<textarea name="notes" maxLength={1000} rows={2} placeholder="Optional attendance note…" className={`mt-1 w-full px-3 py-2 rounded-lg border ${inputCls}`} /></label>
          <button type="submit" disabled={!selectedStudent || eligibleCourses.length === 0} className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer">Save Attendance</button>
          {studentOptions !== null && students.length === 0 && !userOptionsLoading && !userOptionsError && <p className={`text-[11px] ${mutedText}`}>No registered student accounts are available. Create a student account first.</p>}
        </form>
        <section className={`${attendanceEntryMode === 'bulk' ? '' : 'hidden'} xl:col-span-4 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div><h2 className="text-sm font-extrabold">Bulk Class Attendance</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Load real enrolled students for one course and mark the class session together.</p></div>
          <label className={`block text-[11px] ${mutedText}`}>Course<select value={bulkCourseId} onChange={(event) => { setBulkRosterSearch(''); void loadBulkAttendanceRoster(event.target.value, 1, ''); }} className={`mt-1 w-full h-10 px-3 rounded-lg border ${inputCls}`}><option value="">Select course</option>{courses.filter((course) => !course.trashed).map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          <input aria-label="Search enrolled students for bulk attendance" value={bulkRosterSearch} onChange={(event) => { const search = event.target.value; setBulkRosterSearch(search); void loadBulkAttendanceRoster(bulkCourseId, 1, search); }} disabled={!bulkCourseId} placeholder="Search enrolled student name, email or branch…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls} disabled:opacity-50`} />
          <div className="grid grid-cols-2 gap-2"><label className={`text-[11px] ${mutedText}`}>Session date<input type="date" value={bulkSessionDate} onChange={(event) => setBulkSessionDate(event.target.value)} className={`mt-1 w-full h-10 px-2 rounded-lg border ${inputCls}`} /></label><label className={`text-[11px] ${mutedText}`}>Mode<select value={bulkAttendanceMode} onChange={(event) => setBulkAttendanceMode(event.target.value as 'online' | 'offline' | 'hybrid')} className={`mt-1 w-full h-10 px-2 rounded-lg border ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label></div>
          <div className="flex flex-wrap items-center justify-between gap-2"><p className={`text-xs font-bold ${mutedText}`}>{bulkRosterTotal} matching students · Page {bulkRosterPage} of {bulkRosterTotalPages}</p><div className="flex items-center gap-2"><button type="button" disabled={bulkRosterLoading || bulkRosterPage <= 1 || bulkAttendanceSaving} onClick={() => void loadBulkAttendanceRoster(bulkCourseId, bulkRosterPage - 1, bulkRosterSearch)} className="rounded border px-2 py-1 text-[10px] font-bold disabled:opacity-40">Previous</button><button type="button" disabled={bulkRosterLoading || !bulkRosterHasMore || bulkAttendanceSaving} onClick={() => void loadBulkAttendanceRoster(bulkCourseId, bulkRosterPage + 1, bulkRosterSearch)} className="rounded border px-2 py-1 text-[10px] font-bold disabled:opacity-40">Next</button><button type="button" disabled={!bulkRoster.length || bulkAttendanceSaving} onClick={() => setBulkAttendanceStatuses(Object.fromEntries(bulkRoster.map((student) => [student.uid, 'present'])))} className="text-xs font-bold text-emerald-500 disabled:opacity-40">Mark page Present</button></div></div>
          <p className={`text-[10px] ${mutedText}`}>Mark and save attendance one page at a time. Changing page or search clears the unsaved selections on the current page.</p>
          {bulkRosterLoading && <p className={`text-xs ${mutedText}`}>Loading enrolled students…</p>}
          {bulkRosterError && <p role="alert" className="text-xs text-rose-500">{bulkRosterError}</p>}
          {bulkAttendanceMessage && <p role="status" className="text-xs text-emerald-500">{bulkAttendanceMessage}</p>}
          <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">{bulkRoster.map((student) => <div key={student.uid} className={`flex items-center gap-2 rounded-lg border border-slate-500/15 p-2 ${subPanelCls}`}><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{student.displayName}</p><p className={`truncate text-[10px] ${mutedText}`}>{student.email} · {student.branchName}</p></div><select aria-label={`Attendance status for ${student.displayName}`} value={bulkAttendanceStatuses[student.uid] || ''} onChange={(event) => setBulkAttendanceStatuses((current) => ({ ...current, [student.uid]: event.target.value as 'present' | 'late' | 'absent' | 'excused' | '' }))} className={`h-8 w-24 rounded-lg border px-1 text-[11px] ${inputCls}`}><option value="">Skip</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></div>)}</div>
          <button type="button" disabled={bulkAttendanceSaving || bulkRosterLoading || !bulkSessionDate || !bulkRoster.length || !bulkRoster.some((student) => Boolean(bulkAttendanceStatuses[student.uid]))} onClick={() => void saveBulkAttendance()} className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold">{bulkAttendanceSaving ? 'Saving class attendance…' : 'Save ' + bulkRoster.filter((student) => Boolean(bulkAttendanceStatuses[student.uid])).length + ' selected records'}</button>
        </section>
        <section className={`xl:col-span-8 rounded-2xl p-5 space-y-3 ${panelCls}`}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">Attendance Records ({attendanceTotal})</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Search and filter the complete attendance register.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={attendanceLoading || attendanceTotal === 0} onClick={async () => { try { const exported: AttendanceRecord[] = []; let page = 1; let totalPages = 1; do { const result = await adminApi.getAdminAttendance({ page, limit: 100, search: attendanceSearch, mode: attendanceModeFilter, status: attendanceStatusFilter, courseTitle: attendanceCourseFilter }); exported.push(...result.attendance); totalPages = Math.max(1, result.totalPages); page += 1; } while (page <= totalPages); const quote = (value: unknown) => { const raw = String(value ?? ''); const safe = /^[=+@-]/.test(raw) ? "'" + raw : raw; return '"' + safe.replace(/"/g, '""') + '"'; }; const columns: Array<keyof AttendanceRecord> = ['studentName', 'studentEmail', 'courseTitle', 'branchName', 'sessionDate', 'mode', 'status', 'teacherName', 'notes', 'recordedBy']; const csv = '\uFEFF' + [columns.join(','), ...exported.map((item) => columns.map((key) => quote(item[key])).join(','))].join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' })); const link = document.createElement('a'); link.href = url; link.download = 'aec-attendance-records.csv'; document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); onNotify(`Exported ${exported.length} attendance records.`); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to export attendance records.'); } }} className="text-xs font-bold text-emerald-500 disabled:opacity-50">Export CSV</button><button type="button" onClick={() => { setAttendanceSearch(''); setAttendanceModeFilter('all'); setAttendanceStatusFilter('all'); setAttendanceCourseFilter('all'); setAttendancePage(1); }} className="text-xs font-bold text-slate-400">Clear filters</button><button type="button" onClick={() => void onReload()} className="text-xs font-bold text-blue-500">Refresh</button></div></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2"><input aria-label="Search attendance records" value={attendanceSearch} onChange={(event) => { setAttendanceSearch(event.target.value); setAttendancePage(1); }} placeholder="Search student, email, course or branch…" className={`h-9 px-3 rounded-lg border text-xs ${inputCls}`} /><select aria-label="Filter attendance course" value={attendanceCourseFilter} onChange={(event) => { setAttendanceCourseFilter(event.target.value); setAttendancePage(1); }} className={`h-9 px-3 rounded-lg border text-xs ${inputCls}`}><option value="all">All courses</option>{courses.filter((course) => !course.trashed).map((course) => <option key={course.id} value={course.title}>{course.title}</option>)}</select><select aria-label="Filter attendance mode" value={attendanceModeFilter} onChange={(event) => { setAttendanceModeFilter(event.target.value as typeof attendanceModeFilter); setAttendancePage(1); }} className={`h-9 px-3 rounded-lg border text-xs ${inputCls}`}><option value="all">All modes</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select><select aria-label="Filter attendance status" value={attendanceStatusFilter} onChange={(event) => { setAttendanceStatusFilter(event.target.value as typeof attendanceStatusFilter); setAttendancePage(1); }} className={`h-9 px-3 rounded-lg border text-xs ${inputCls}`}><option value="all">All statuses</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className={`${mutedText} border-b border-slate-500/20`}><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Course</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Mode</th><th className="py-2 pr-3">Teacher / Notes</th><th className="py-2">Status</th></tr></thead><tbody>{attendanceRows.map((item) => <tr key={item.id} className="border-b border-slate-500/10"><td className="py-2 pr-3 font-semibold">{item.studentName}</td><td className="py-2 pr-3">{item.courseTitle}</td><td className="py-2 pr-3">{editingAttendanceId === item.id ? <input aria-label="Attendance date" type="date" value={attendanceEditForm.sessionDate} onChange={(event) => setAttendanceEditForm({ ...attendanceEditForm, sessionDate: event.target.value })} className={`h-8 px-2 rounded border ${inputCls}`} /> : item.sessionDate}</td><td className="py-2 pr-3 capitalize">{editingAttendanceId === item.id ? <select aria-label="Attendance mode" value={attendanceEditForm.mode} onChange={(event) => setAttendanceEditForm({ ...attendanceEditForm, mode: event.target.value as "online" | "offline" | "hybrid" })} className={`h-8 px-2 rounded border ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select> : item.mode}</td><td className="py-2 pr-3">{editingAttendanceId === item.id ? <div className="min-w-40 space-y-1"><select aria-label="Attendance teacher" value={attendanceEditForm.teacherId} onChange={(event) => setAttendanceEditForm({ ...attendanceEditForm, teacherId: event.target.value })} className={`h-8 w-full rounded border ${inputCls}`}><option value="">No teacher assigned</option>{(teacherOptions || []).filter((teacher) => teacher.active).map((teacher) => <option key={teacher.uid} value={teacher.uid}>{teacher.displayName}</option>)}</select><textarea aria-label="Attendance notes" value={attendanceEditForm.notes} maxLength={1000} onChange={(event) => setAttendanceEditForm({ ...attendanceEditForm, notes: event.target.value })} rows={2} className={`w-full rounded border px-2 py-1 ${inputCls}`} /></div> : <div><div>{item.teacherName || '—'}</div>{item.notes && <p className={`max-w-48 truncate text-[10px] ${mutedText}`} title={item.notes}>{item.notes}</p>}</div>}</td><td className="py-2 capitalize">{editingAttendanceId === item.id ? <div className="flex items-center gap-2"><select aria-label="Attendance status" value={attendanceEditForm.status} onChange={(event) => setAttendanceEditForm({ ...attendanceEditForm, status: event.target.value as "present" | "late" | "absent" | "excused" })} className={`h-8 px-2 rounded border ${inputCls}`}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select><button type="button" onClick={async () => { try { await adminApi.updateAttendance(item.id, attendanceEditForm); setEditingAttendanceId(null); onNotify("Attendance record updated."); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : "Unable to update attendance."); } }} className="text-emerald-500 font-bold">Save</button><button type="button" onClick={() => setEditingAttendanceId(null)} className="text-slate-400 font-bold">Cancel</button></div> : <div className="flex items-center gap-2"><span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold capitalize ${item.status === 'present' ? 'bg-emerald-500/12 text-emerald-500' : item.status === 'late' ? 'bg-amber-500/12 text-amber-500' : 'bg-rose-500/12 text-rose-500'}`}>{item.status}</span><button type="button" onClick={() => { setEditingAttendanceId(item.id); setAttendanceEditForm({ sessionDate: item.sessionDate, mode: item.mode, status: item.status, teacherId: item.teacherId || '', notes: item.notes || '' }); }} className="text-sky-500 font-bold">Edit</button></div>}</td></tr>)}</tbody></table></div>
          {attendanceRows.length === 0 && !attendanceLoading && <p className={`text-center py-6 text-xs ${mutedText}`}>No attendance records yet.</p>}
          {attendanceError && <p role="alert" className="text-xs text-rose-500">{attendanceError}</p>}
          {attendanceLoading && <p className={`text-center py-4 text-xs ${mutedText}`}>Loading attendance records…</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/10 pt-3"><p className={`text-xs ${mutedText}`}>Page {attendancePage} of {attendancePages}</p><div className="flex gap-2"><button type="button" disabled={attendanceLoading || attendancePage <= 1} onClick={() => setAttendancePage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button><button type="button" disabled={attendanceLoading || attendancePage >= attendancePages} onClick={() => setAttendancePage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button></div></div>
        </section>
      </div>
      </>
    );
  }

  if (tab === 'assignments') {
    const assignmentSelectableCourses = [...(courseOptions ?? courses.filter((course) => !course.trashed))];
    const selectedAssignmentCourse = courses.find((course) => course.id === editingAssignment?.courseId && !course.trashed);
    if (selectedAssignmentCourse && !assignmentSelectableCourses.some((course) => course.id === selectedAssignmentCourse.id)) assignmentSelectableCourses.unshift(selectedAssignmentCourse);
    const pendingSubmissions = assignmentSubmissions.filter((item) => item.status === 'submitted');
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form key={editingAssignment?.id || 'new-assignment'} onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const payload = {
            courseId: String(data.get('courseId') || ''),
            lessonId: String(data.get('lessonId') || '') || null,
            title: String(data.get('title') || '').trim(),
            instructions: String(data.get('instructions') || '').trim(),
            dueDate: String(data.get('dueDate') || '') || undefined,
            maxMarks: Number(data.get('maxMarks') || 100),
          };
          try {
            if (editingAssignment) {
              await adminApi.updateAssignment(editingAssignment.id, payload);
              setEditingAssignment(null);
              onNotify('Assignment updated successfully.');
            } else {
              await adminApi.createAssignment({
                ...payload,
              });
              form.reset();
              onNotify('Assignment created successfully.');
            }
            await onReload();
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to create assignment.');
          }
        }} className={`xl:col-span-5 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div><h2 className="text-sm font-extrabold">{editingAssignment ? "Edit Assignment" : "Create Assignment"}</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Publish a course-linked task with a deadline and maximum marks.</p></div>
          <input aria-label="Search courses for assignment" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls}`} />
          <select name="courseId" required defaultValue={editingAssignment?.courseId || ''} onChange={(event) => { setAssignmentCourseId(event.target.value); setAssignmentLessonId(''); }} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            <option value="" disabled>{courseOptionsLoading ? 'Loading courses…' : 'Select course'}</option>
            {assignmentSelectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <select name="lessonId" value={assignmentLessonId} onChange={(event) => setAssignmentLessonId(event.target.value)} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            <option value="">Attach to whole course (optional)</option>
            {assignmentLessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.moduleTitle || 'Module'} · {lesson.title}</option>)}
          </select>
          <input name="title" required minLength={3} maxLength={160} defaultValue={editingAssignment?.title || ""} placeholder="Assignment title" className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
          <textarea name="instructions" required minLength={5} rows={4} defaultValue={editingAssignment?.instructions || ""} placeholder="Instructions for students" className={`w-full p-3 rounded-lg border ${inputCls}`} />
          <div className="grid grid-cols-2 gap-2">
            <label className={`text-[11px] ${mutedText}`}>Due date<input name="dueDate" type="date" defaultValue={editingAssignment?.dueDate || ""} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label>
            <label className={`text-[11px] ${mutedText}`}>Maximum marks<input name="maxMarks" type="number" min="1" max="1000" defaultValue={editingAssignment?.maxMarks || 100} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label>
          </div>
          <button type="submit" disabled={assignmentSelectableCourses.length === 0 || courseOptionsLoading} className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer">{editingAssignment ? "Update Assignment" : "Create Assignment"}</button>
          {editingAssignment && <button type="button" onClick={() => setEditingAssignment(null)} className="w-full h-9 rounded-lg border border-slate-500/30 font-bold">Cancel Edit</button>}
        </form>
        <section className={`xl:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div><h2 className="text-sm font-extrabold">Assignments ({assignments.length})</h2><p className={`text-[11px] mt-1 ${mutedText}`}>{pendingSubmissions.length} submission(s) awaiting grading.</p></div>
          <div className="space-y-2">
            {assignments.map((assignment) => <div key={assignment.id} className={`rounded-xl border p-3 ${subPanelCls}`}><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold">{assignment.title}</p><p className={`text-[11px] ${mutedText}`}>{assignment.courseTitle || courses.find((course) => course.id === assignment.courseId)?.title || assignment.courseId} · Due {assignment.dueDate || 'No deadline'} · {assignment.maxMarks} marks</p></div><button type="button" onClick={() => setEditingAssignment(assignment)} className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">Edit</button></div></div>)}
            {assignments.length === 0 && <p className={`rounded-xl border border-dashed p-5 text-center text-xs ${mutedText}`}>No assignments created yet.</p>}
          </div>
          <div className="border-t border-slate-500/20 pt-3 space-y-2"><h3 className="text-xs font-extrabold">Student Submissions</h3>
            {assignmentSubmissions.map((submission) => <form key={submission.id} onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); try { await adminApi.gradeSubmission(submission.id, Number(data.get('grade')), String(data.get('feedback') || '')); onNotify('Submission graded successfully.'); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to grade submission.'); } }} className={`rounded-xl border p-3 space-y-2 ${subPanelCls}`}>
              <div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs font-bold">{submission.assignmentTitle || 'Assignment'} · {submission.studentName || submission.studentEmail || 'Student'}</p><p className={`text-[11px] ${mutedText}`}>{submission.submittedAt} · {submission.status}</p></div>{submission.attachmentUrl && <a href={submission.attachmentUrl} target="_blank" rel="noreferrer" className="text-xs text-blue-500 underline">View attachment</a>}</div>
              <p className="text-xs whitespace-pre-wrap break-words">{submission.submissionText}</p>
              <div className="grid grid-cols-[100px_1fr_auto] gap-2"><input name="grade" type="number" min="0" max={assignments.find((item) => item.id === submission.assignmentId)?.maxMarks || 100} defaultValue={submission.grade ?? ''} required placeholder="Marks" className={`h-9 px-2 rounded-lg border ${inputCls}`} /><input name="feedback" defaultValue={submission.feedback || ''} placeholder="Teacher feedback" className={`h-9 px-2 rounded-lg border ${inputCls}`} /><button type="submit" className="px-3 rounded-lg bg-blue-600 text-white text-xs font-bold">Save grade</button></div>
            </form>)}
            {assignmentSubmissions.length === 0 && <p className={`text-xs ${mutedText}`}>No student submissions yet.</p>}
          </div>
        </section>
      </div>
    );
  }

  if (tab === 'exams') {
    const examSelectableCourses = courseOptions ?? courses.filter((course) => !course.trashed);
    const reloadExamEditor = async (examId: string) => {
      const result = await adminApi.getExamRunner(examId);
      setExamEditor(result.exam);
    };
    const openExamEditor = async (exam: Exam) => {
      try {
        const result = await adminApi.getExamRunner(exam.id);
        setExamEditor(result.exam);
        setExamForm({
          title: result.exam.title,
          titleBn: result.exam.titleBn || '',
          description: result.exam.description || '',
          durationMinutes: result.exam.durationMinutes,
          passMarkPercent: result.exam.passMarkPercent,
        });
        setEditingQuestionId(null);
        setPendingDeleteQuestionId(null);
        setQuestionForm({ prompt: '', options: ['', '', '', '', '', ''], correctIndex: 0, explanation: '', marks: 1 });
      } catch (error) {
        onNotify(error instanceof Error ? error.message : 'Unable to load exam editor.');
      }
    };
    const saveExamQuestion = async (event: React.FormEvent) => {
      event.preventDefault();
      if (!examEditor) return;
      const trimmedOptions = questionForm.options.map((option) => option.trim());
      const lastFilledOption = trimmedOptions.reduce((last, option, index) => option ? index : last, -1);
      const options = trimmedOptions.slice(0, lastFilledOption + 1);
      if (options.length < 2 || options.some((option) => !option) || questionForm.correctIndex >= options.length) {
        onNotify('Enter at least two options and select a valid correct answer.');
        return;
      }
      try {
        const payload = {
          prompt: questionForm.prompt.trim(),
          options,
          correctIndex: questionForm.correctIndex,
          explanation: questionForm.explanation.trim(),
          marks: questionForm.marks,
        };
        if (editingQuestionId) {
          await adminApi.updateExamQuestion(examEditor.id, editingQuestionId, payload);
          onNotify('Question updated successfully.');
        } else {
          await adminApi.addExamQuestion(examEditor.id, payload);
          onNotify('Question added successfully.');
        }
        await reloadExamEditor(examEditor.id);
        setEditingQuestionId(null);
        setQuestionForm({ prompt: '', options: ['', '', '', ''], correctIndex: 0, explanation: '', marks: 1 });
      } catch (error) {
        onNotify(error instanceof Error ? error.message : 'Unable to save question.');
      }
    };
    const confirmDeleteQuestion = async (questionId: string) => {
      if (!examEditor) return;
      try {
        await adminApi.deleteExamQuestion(examEditor.id, questionId);
        await reloadExamEditor(examEditor.id);
        setPendingDeleteQuestionId(null);
        if (editingQuestionId === questionId) setEditingQuestionId(null);
        onNotify('Question deleted successfully.');
      } catch (error) {
        onNotify(error instanceof Error ? error.message : 'Unable to delete question.');
      }
    };
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const courseId = String(data.get('courseId') || '');
          const options = [0, 1, 2, 3].map((i) => String(data.get(`option${i}`) || '').trim());
          try {
            await adminApi.createExam({
              courseId,
              title: String(data.get('title') || '').trim(),
              titleBn: String(data.get('titleBn') || '').trim(),
              description: String(data.get('description') || '').trim(),
              durationMinutes: Number(data.get('durationMinutes') || 30),
              passMarkPercent: Number(data.get('passMarkPercent') || 40),
              questions: [{
                prompt: String(data.get('prompt') || '').trim(),
                options,
                correctIndex: Number(data.get('correctIndex') || 0),
                marks: Number(data.get('marks') || 1),
              }],
            });
            form.reset();
            onNotify('Exam and first question created successfully.');
            await onReload();
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to create exam.');
          }
        }} className={`xl:col-span-5 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div>
            <h2 className="text-sm font-extrabold">Create Exam</h2>
            <p className={`text-[11px] mt-1 ${mutedText}`}>Create a course-linked exam with an initial multiple-choice question.</p>
          </div>
          <input aria-label="Search courses for exam" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls}`} />
          <select name="courseId" required defaultValue="" className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            <option value="" disabled>{courseOptionsLoading ? 'Loading courses…' : 'Select course'}</option>
            {examSelectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <input name="title" required minLength={3} maxLength={160} placeholder="Exam title" className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
          <input name="titleBn" placeholder="পরীক্ষার বাংলা নাম (optional)" className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
          <textarea name="description" rows={2} placeholder="Exam instructions / description" className={`w-full p-3 rounded-lg border ${inputCls}`} />
          <div className="grid grid-cols-2 gap-2">
            <label className={`text-[11px] ${mutedText}`}>Duration (minutes)<input name="durationMinutes" type="number" min="1" max="600" defaultValue="30" className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label>
            <label className={`text-[11px] ${mutedText}`}>Pass mark (%)<input name="passMarkPercent" type="number" min="0" max="100" defaultValue="40" className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label>
          </div>
          <div className="border-t border-slate-500/20 pt-3 space-y-2">
            <p className="text-xs font-bold">First MCQ Question</p>
            <textarea name="prompt" required minLength={3} rows={2} placeholder="Write the question..." className={`w-full p-3 rounded-lg border ${inputCls}`} />
            {[0,1,2,3].map((i) => <input key={i} name={`option${i}`} required placeholder={`Option ${String.fromCharCode(65+i)}`} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />)}
            <div className="grid grid-cols-2 gap-2">
              <label className={`text-[11px] ${mutedText}`}>Correct answer<select name="correctIndex" className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`}>{[0,1,2,3].map(i=><option key={i} value={i}>Option {String.fromCharCode(65+i)}</option>)}</select></label>
              <label className={`text-[11px] ${mutedText}`}>Marks<input name="marks" type="number" min="1" max="100" defaultValue="1" className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label>
            </div>
          </div>
          <button type="submit" disabled={examSelectableCourses.length === 0 || courseOptionsLoading} className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer">Create Exam</button>
        </form>
        <section className={`xl:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div><h2 className="text-sm font-extrabold">Course Exams ({exams.length})</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Edit exam settings and manage its question bank. At least one question is kept in every exam.</p></div>
            <button type="button" onClick={() => void onReload()} className="text-xs font-bold text-blue-500">Refresh</button>
          </div>
          <div className="space-y-2">
            {exams.map((exam) => (
              <div key={exam.id} className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}>
                <div className="min-w-0"><p className="text-xs font-bold">{exam.title}</p><p className={`text-[11px] ${mutedText}`}>{courses.find((course) => course.id === exam.courseId)?.title || exam.courseId} · {exam.questionCount ?? exam.questions?.length ?? 0} questions · {exam.durationMinutes} min · Pass {exam.passMarkPercent}%</p></div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void openExamEditor(exam)} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-500/15 text-sky-600">Edit / Questions</button>
                  <button type="button" onClick={async () => { try { await adminApi.toggleExamActive(exam.id); onNotify(`Exam "${exam.title}" status updated.`); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to update exam.'); } }} className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${exam.active ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'}`}>{exam.active ? 'Published · Disable' : 'Disabled · Enable'}</button>
                </div>
              </div>
            ))}
            {exams.length === 0 && <p className={`rounded-xl border border-dashed p-6 text-center text-xs ${mutedText}`}>No course exams found. Select a course to create the first exam.</p>}
          </div>
          {examEditor && (
            <div className={`mt-5 rounded-2xl border p-4 space-y-4 ${subPanelCls}`}>
              <div className="flex items-center justify-between gap-2">
                <div><h3 className="text-sm font-extrabold">Edit Exam · {examEditor.title}</h3><p className={`text-[11px] ${mutedText}`}>{examEditor.questions?.length || 0} saved questions</p></div>
                <button type="button" onClick={() => setExamEditor(null)} className="p-2 rounded-lg hover:bg-white/10" aria-label="Close exam editor"><XCircle className="w-4 h-4" /></button>
              </div>
              <form onSubmit={async (event) => {
                event.preventDefault();
                try {
                  await adminApi.updateExam(examEditor.id, examForm);
                  await reloadExamEditor(examEditor.id);
                  onNotify('Exam details updated successfully.');
                } catch (error) {
                  onNotify(error instanceof Error ? error.message : 'Unable to update exam details.');
                }
              }} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold space-y-1"><span>Exam Title</span><input required minLength={3} maxLength={160} value={examForm.title} onChange={(e) => setExamForm({ ...examForm, title: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                <label className="text-xs font-semibold space-y-1"><span>বাংলা নাম</span><input value={examForm.titleBn} onChange={(e) => setExamForm({ ...examForm, titleBn: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                <label className="text-xs font-semibold space-y-1 sm:col-span-2"><span>Description / Instructions</span><textarea rows={2} value={examForm.description} onChange={(e) => setExamForm({ ...examForm, description: e.target.value })} className={`w-full p-3 rounded-lg border ${inputCls}`} /></label>
                <label className="text-xs font-semibold space-y-1"><span>Duration (minutes)</span><input type="number" min="1" max="600" value={examForm.durationMinutes} onChange={(e) => setExamForm({ ...examForm, durationMinutes: Number(e.target.value) })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                <label className="text-xs font-semibold space-y-1"><span>Pass mark (%)</span><input type="number" min="0" max="100" value={examForm.passMarkPercent} onChange={(e) => setExamForm({ ...examForm, passMarkPercent: Number(e.target.value) })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                <div className="sm:col-span-2 flex justify-end"><button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">Save Exam Details</button></div>
              </form>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <form onSubmit={saveExamQuestion} className="space-y-2">
                  <h4 className="text-xs font-extrabold">{editingQuestionId ? 'Edit Question' : 'Add Question'}</h4>
                  <textarea required minLength={3} rows={3} value={questionForm.prompt} onChange={(e) => setQuestionForm({ ...questionForm, prompt: e.target.value })} placeholder="Write the question..." className={`w-full p-3 rounded-lg border ${inputCls}`} />
                  {questionForm.options.map((option, index) => (
                    <input key={index} value={option} onChange={(e) => setQuestionForm({ ...questionForm, options: questionForm.options.map((value, i) => i === index ? e.target.value : value) })} placeholder={`Option ${String.fromCharCode(65 + index)}`} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
                  ))}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs font-semibold space-y-1"><span>Correct Answer</span><select value={questionForm.correctIndex} onChange={(e) => setQuestionForm({ ...questionForm, correctIndex: Number(e.target.value) })} className={`w-full h-9 px-2 rounded-lg border ${inputCls}`}>{questionForm.options.map((option, index) => <option key={index} value={index}>Option {String.fromCharCode(65 + index)}{option.trim() ? ` · ${option.trim().slice(0, 22)}` : ''}</option>)}</select></label>
                    <label className="text-xs font-semibold space-y-1"><span>Marks</span><input type="number" min="1" max="100" value={questionForm.marks} onChange={(e) => setQuestionForm({ ...questionForm, marks: Number(e.target.value) })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                  </div>
                  <textarea rows={2} value={questionForm.explanation} onChange={(e) => setQuestionForm({ ...questionForm, explanation: e.target.value })} placeholder="Answer explanation (optional)" className={`w-full p-3 rounded-lg border ${inputCls}`} />
                  <div className="flex gap-2"><button type="submit" className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold">{editingQuestionId ? 'Update Question' : 'Add Question'}</button>{editingQuestionId && <button type="button" onClick={() => { setEditingQuestionId(null); setQuestionForm({ prompt: '', options: ['', '', '', ''], correctIndex: 0, explanation: '', marks: 1 }); }} className="px-3 rounded-lg border text-xs">Cancel</button>}</div>
                </form>
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold">Question Bank ({examEditor.questions?.length || 0})</h4>
                  {(examEditor.questions || []).map((question, index) => (
                    <div key={question.id} className="rounded-xl border p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold">{index + 1}. {question.prompt}</p><span className="text-[10px] font-bold text-emerald-600">Correct: {String.fromCharCode(65 + question.correctIndex)} · {question.marks} mark(s)</span></div>
                      <div className="grid grid-cols-2 gap-1">{question.options.map((option, optionIndex) => <p key={optionIndex} className={`text-[10px] rounded px-2 py-1 ${optionIndex === question.correctIndex ? 'bg-emerald-500/10 text-emerald-600 font-bold' : mutedText}`}>{String.fromCharCode(65 + optionIndex)}. {option}</p>)}</div>
                      {question.explanation && <p className={`text-[10px] ${mutedText}`}>Explanation: {question.explanation}</p>}
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => { setEditingQuestionId(question.id); setQuestionForm({ prompt: question.prompt, options: [...question.options, '', '', '', '', '', ''].slice(0, 6), correctIndex: question.correctIndex, explanation: question.explanation || '', marks: question.marks }); setPendingDeleteQuestionId(null); }} className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 text-[10px] font-bold">Edit</button>
                        {pendingDeleteQuestionId === question.id ? <><button type="button" onClick={() => void confirmDeleteQuestion(question.id)} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold">Confirm Delete</button><button type="button" onClick={() => setPendingDeleteQuestionId(null)} className="px-2.5 py-1 rounded-lg border text-[10px]">Cancel</button></> : <button type="button" onClick={() => setPendingDeleteQuestionId(question.id)} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-600 text-[10px] font-bold">Delete</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (tab === 'live-classes') {
    const liveSelectableCourses = [...(courseOptions ?? courses.filter((course) => !course.trashed))];
    const selectedLiveCourse = courses.find((course) => course.id === liveCourseId && !course.trashed);
    if (selectedLiveCourse && !liveSelectableCourses.some((course) => course.id === selectedLiveCourse.id)) liveSelectableCourses.unshift(selectedLiveCourse);
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <AdminLiveKitMonitor />
        <form key={editingLiveClass?.id || 'new-live-class'} onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const scheduledInput = String(data.get('scheduledIso') || '');
          const scheduledIso = scheduledInput ? new Date(scheduledInput).toISOString() : '';
          try {
            const payload = {
              title: String(data.get('title') || '').trim(),
              instructorId: String(data.get('instructorId') || ''),
              track: String(data.get('track') || '').trim(),
              branchName: String(data.get('branchName') || '').trim(),
              scheduledIso,
              scheduledAtLabel: scheduledIso ? new Date(scheduledIso).toLocaleString() : '',
              durationMinutes: Number(data.get('durationMinutes') || 60),
              seatsTotal: liveClassMode === 'p2p' ? 6 : liveClassMode === 'livekit' ? 99 : Number(data.get('seatsTotal') || 30),
              classMode: liveClassMode,
              courseId: liveClassMode === 'p2p' || liveClassMode === 'livekit' ? liveCourseId : undefined,
              batchId: liveClassMode === 'p2p' || liveClassMode === 'livekit' ? liveBatchId : undefined,
              meetingLink: liveClassMode === 'external' ? String(data.get('meetingLink') || '').trim() : undefined,
            };
            if (editingLiveClass) {
              await adminApi.updateLiveClass(editingLiveClass.id, payload);
              onNotify('Live class updated successfully.');
              setEditingLiveClass(null);
            } else {
              await adminApi.createLiveClass(payload);
              onNotify('Live class created successfully.');
            }
            form.reset();
            setExternalMeetingProvider('google_meet');
            await onReload();
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to create live class.');
          }
        }} className={`xl:col-span-5 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div>
            <h2 className="text-sm font-extrabold">{editingLiveClass ? 'Edit Live Class' : 'Create Live Class'}</h2>
            <p className={`text-[11px] mt-1 ${mutedText}`}>Schedule a session and publish its meeting link for enrolled learners.</p>
          </div>
          <label className="block text-xs font-semibold">Class title</label>
          <input name="title" required maxLength={160} defaultValue={editingLiveClass?.title || ''} placeholder="e.g. IELTS Speaking Practice" className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              {userOptionsError && <p role="alert" className="text-[11px] text-rose-500">{userOptionsError}</p>}
              <input aria-label="Search live class teachers" value={userOptionSearch} onChange={(event) => setUserOptionSearch(event.target.value)} placeholder="Search teachers…" className={`h-9 w-full px-3 rounded-lg border text-xs ${inputCls}`} />
              <select name="instructorId" required defaultValue={editingLiveClass?.instructorId || liveInstructorId} onChange={(event) => { setLiveInstructorId(event.target.value); setLiveCourseId(''); setLiveBatchId(''); }} className={`h-10 w-full px-3 rounded-lg border ${inputCls}`}>
                <option value="">{userOptionsLoading ? 'Loading teachers…' : 'Assign active teacher'}</option>
                {(teacherOptions ?? []).map((person) => <option key={person.uid} value={person.uid}>{person.displayName} · {person.email}</option>)}
              </select>
            </div>
            <input name="track" defaultValue={editingLiveClass?.track || ''} placeholder="Course / track" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            <input name="branchName" defaultValue={editingLiveClass?.branchName || ''} placeholder="Branch (or Online)" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            <input name="scheduledIso" type="datetime-local" required defaultValue={editingLiveClass?.scheduledIso ? new Date(new Date(editingLiveClass.scheduledIso).getTime() - new Date(editingLiveClass.scheduledIso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} aria-label="Schedule date and time" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            <input name="durationMinutes" type="number" min="15" max="240" defaultValue={editingLiveClass?.durationMinutes || 60} aria-label="Duration in minutes" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            {liveClassMode === 'external' ? (
              <input name="seatsTotal" type="number" min="1" max="10000" defaultValue={editingLiveClass?.seatsTotal || 30} aria-label="Total seats" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            ) : (
              <p className={`col-span-full rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2 text-[11px] ${mutedText}`}>
                {liveClassMode === 'livekit' ? 'LiveKit SFU target: 100 total participants, including the teacher (99 learner seats). Production capacity is not verified until the AEC SFU server and load tests are complete.' : 'Small P2P room: maximum 6 total participants.'}
              </p>
            )}
          </div>
          <label className="block text-xs font-semibold">Classroom type</label>
          <select value={liveClassMode} onChange={(event) => setLiveClassMode(event.target.value as 'external' | 'p2p' | 'livekit')} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            <option value="p2p">AEC Small Classroom · 6 participants</option>
            <option value="livekit">AEC LiveKit SFU · target 100 (server setup and load test required)</option>
            <option value="external">External meeting link</option>
          </select>
          {liveClassMode === 'p2p' || liveClassMode === 'livekit' ? (
            <>
              <label className="block text-xs font-semibold">Course</label>
              <input aria-label="Search courses for live class" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls}`} />
              <select value={liveCourseId} onChange={(event) => { setLiveCourseId(event.target.value); setLiveBatchId(''); }} required className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
                <option value="">{courseOptionsLoading ? 'Loading courses…' : 'Select course'}</option>
                {liveSelectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
              <label className="block text-xs font-semibold">Active batch</label>
              <select value={liveBatchId} onChange={(event) => setLiveBatchId(event.target.value)} required className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
                <option value="">Select batch</option>
                {(courseBatchOptions[liveCourseId] || []).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
              </select>
              {courseBatchOptions[liveCourseId]?.length === 0 && <p className="text-[11px] text-amber-500">Create an active course batch before scheduling an AEC classroom.</p>}
            </>
          ) : (
            <>
              <label className="block text-xs font-semibold">Meeting platform</label>
              <select value={externalMeetingProvider} onChange={(event) => setExternalMeetingProvider(event.target.value as 'zoom' | 'google_meet' | 'other')} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
                <option value="zoom">Zoom</option>
                <option value="google_meet">Google Meet</option>
                <option value="other">Other meeting link</option>
              </select>
              <label className="block text-xs font-semibold">Meeting invitation URL</label>
              <input name="meetingLink" type="url" defaultValue={editingLiveClass?.meetingLink || ''} required placeholder={externalMeetingProvider === 'zoom' ? 'https://zoom.us/j/...' : externalMeetingProvider === 'google_meet' ? 'https://meet.google.com/...' : 'https://...'} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
              <p className={`text-[11px] leading-5 ${mutedText}`}>Create the meeting in Zoom or Google Meet, then paste its invitation link here. Students and teachers will join from the LMS class card; the meeting host controls (waiting room, mute, recording and participant limits) remain in that provider.</p>
            </>
          )}
          <button type="submit" className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">{editingLiveClass ? 'Update Live Class' : 'Create Live Class'}</button>
          {editingLiveClass && <button type="button" onClick={() => setEditingLiveClass(null)} className="w-full h-9 rounded-lg border border-slate-500/30 font-bold">Cancel Edit</button>}
        </form>
        <section className={`xl:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold">Scheduled Live Classes ({liveClassTotal})</h2>
              <p className={`text-[11px] mt-1 ${mutedText}`}>Enable or disable published sessions. Refresh after changes to sync dashboard counts.</p>
            </div>
            <button type="button" onClick={() => void onReload()} className="text-xs font-bold text-blue-500">Refresh</button>
          </div>
          <input value={searchQuery} onChange={(event) => { onSearchChange(event.target.value); setLiveClassPage(1); }} placeholder="Search title, teacher, track or branch…" aria-label="Search live classes" className={`h-10 w-full rounded-lg border px-3 text-xs ${inputCls}`} />
          {liveClassLoading ? <p className={`py-6 text-center text-xs ${mutedText}`}>Loading live classes…</p> : <div className="space-y-2">
            {liveClassDirectory.filter((item) => !item.trashed).map((item) => (
              <div key={item.id} className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}>
                <div className="min-w-0">
                  <p className="text-xs font-bold">{item.title}</p>
                  <p className={`text-[11px] ${mutedText}`}>{item.instructorName} · {item.track} · {item.scheduledAtLabel}</p>
                  <p className={`text-[11px] ${mutedText}`}>{item.seatsBooked}/{item.seatsTotal} seats booked · {item.durationMinutes} min</p>
                </div>
                {item.classMode === 'external' && isSafeExternalHttpUrl(item.meetingLink) && (
                  <a href={item.meetingLink} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold">Open {getExternalMeetingProvider(item.meetingLink) === 'zoom' ? 'Zoom host room' : getExternalMeetingProvider(item.meetingLink) === 'google_meet' ? 'Google Meet' : 'meeting'}</a>
                )}
                {(item.classMode === 'p2p' || item.classMode === 'livekit') && (
                  <button type="button" onClick={async () => {
                    try {
                      const started = await adminApi.startLiveClassroom(item.id, item.classMode === 'livekit' ? 'livekit' : 'p2p');
                      setActiveLiveRoom({ ...item, active: true, classMode: started.mode });
                      await onReload();
                    } catch (error) {
                      onNotify(error instanceof Error ? error.message : 'Unable to start AEC classroom.');
                    }
                  }} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-extrabold hover:bg-orange-500">
                    {item.active ? (item.classMode === 'livekit' ? 'Enter AEC LiveKit' : 'Enter AEC Classroom') : (item.classMode === 'livekit' ? 'Start LiveKit SFU (capacity unverified)' : 'Start AEC Classroom')}
                  </button>
                )}
                <button type="button" onClick={() => { setEditingLiveClass(item); setLiveClassMode(item.classMode || 'external'); setExternalMeetingProvider(getExternalMeetingProvider(item.meetingLink)); setLiveCourseId(item.courseId || courses[0]?.id || ''); setLiveBatchId(item.batchId || ''); setLiveInstructorId(item.instructorId || ''); }} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold">Edit</button>
                {(
                  <button type="button" onClick={async () => {
                    try {
                      if ((item.classMode === 'p2p' || item.classMode === 'livekit') && item.active) await adminApi.endLiveClassroom(item.id);
                      else await adminApi.toggleLiveClass(item.id);
                      onNotify(`Live class "${item.title}" ${item.active ? 'disabled' : 'enabled'}.`);
                      await onReload();
                    } catch (error) {
                      onNotify(error instanceof Error ? error.message : 'Unable to update live class.');
                    }
                  }} className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${item.active ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'}`}>
                    {item.active ? 'Published · Disable' : 'Disabled · Enable'}
                  </button>
                )}
                <button type="button" onClick={async () => {
                  try {
                    await adminApi.deleteLiveClass(item.id);
                    onNotify('Live class deleted.');
                    if (editingLiveClass?.id === item.id) setEditingLiveClass(null);
                    await onReload();
                  } catch (error) {
                    onNotify(error instanceof Error ? error.message : 'Cannot delete a class with bookings or classroom history. Pause it first.');
                  }
                }} className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">Delete</button>
              </div>
            ))}
            {liveClassDirectory.length === 0 && <p className={`rounded-xl border border-dashed p-6 text-center text-xs ${mutedText}`}>No matching live classes found.</p>}
          </div>}
          <div className="flex items-center justify-between gap-2 border-t border-slate-500/15 pt-3">
            <p className={`text-[11px] ${mutedText}`}>Page {liveClassPage} of {liveClassPages} · {liveClassTotal} classes</p>
            <div className="flex gap-2">
              <button type="button" disabled={liveClassPage <= 1 || liveClassLoading} onClick={() => setLiveClassPage((page) => Math.max(1, page - 1))} className="rounded-lg border px-3 py-1.5 text-xs font-bold disabled:opacity-40">Previous</button>
              <button type="button" disabled={liveClassPage >= liveClassPages || liveClassLoading} onClick={() => setLiveClassPage((page) => Math.min(liveClassPages, page + 1))} className="rounded-lg border px-3 py-1.5 text-xs font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (tab === 'batches') {
    const activeCourses = courses.filter((course) => !course.trashed);
    const selectableCourses = courseOptions ?? activeCourses;
    return (
      <div className="space-y-5">
        <form onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          try {
            await adminApi.createCourseBatch({
              courseId: String(data.get('courseId') || ''),
              name: String(data.get('name') || '').trim(),
              startsAt: String(data.get('startsAt') || ''),
              endsAt: String(data.get('endsAt') || ''),
            });
            form.reset();
            onNotify('Course batch created. Assign enrolled students from the Enrollments panel.');
            await onReload();
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to create course batch.');
          }
        }} className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div><h2 className="text-sm font-extrabold">Create Course Batch</h2><p className={`text-[11px] mt-1 ${mutedText}`}>Create separate Morning, Evening, Weekend or custom batches under a course.</p></div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
            <div className="space-y-1">
              <input aria-label="Search courses for batch" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`h-9 w-full px-3 rounded-lg border text-xs ${inputCls}`} />
              <select name="courseId" required defaultValue="" className={`h-10 w-full px-3 rounded-lg border ${inputCls}`}><option value="" disabled>{courseOptionsLoading ? 'Loading courses…' : 'Select course'}</option>{selectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select>
            </div>
            <input name="name" required minLength={2} maxLength={120} placeholder="e.g. Morning Batch" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            <input name="startsAt" type="date" aria-label="Batch start date" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
            <input name="endsAt" type="date" aria-label="Batch end date" className={`h-10 px-3 rounded-lg border ${inputCls}`} />
          </div>
          <button type="submit" disabled={selectableCourses.length === 0 || courseOptionsLoading} className="h-10 px-5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-50">Create Batch</button>
        </form>
        <section className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-extrabold">Course Batches ({batchDirectoryTotal})</h2><p className={`mt-1 text-[11px] ${mutedText}`}>Search and manage batches in pages of 25.</p></div><div className="flex items-center gap-2"><input aria-label="Search batches" value={batchDirectorySearch} onChange={(event) => { setBatchDirectorySearch(event.target.value); setBatchDirectoryPage(1); }} placeholder="Search batches…" className={`h-9 w-40 rounded-lg border px-3 text-xs ${inputCls}`}/><button type="button" onClick={() => void onReload()} className="text-xs font-bold text-sky-500">Refresh</button></div></div>
          {batchDirectoryLoading ? <p className={`text-xs ${mutedText}`}>Loading batches…</p> : batchDirectory.length === 0 ? <p className={`text-xs ${mutedText}`}>No batches found. Create the first batch above or adjust your search.</p> : batchDirectory.map((batch) => {
            const course = courses.find((item) => item.id === batch.courseId);
            const enrolledCount = batch.enrolledCount ?? 0;
            return <div key={batch.id} className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}>
              <div><p className="text-xs font-bold">{batch.name} · {course?.title || batch.courseId}</p><p className={`text-[11px] ${mutedText}`}>{batch.startsAt || 'Start date not set'} – {batch.endsAt || 'End date not set'} · {enrolledCount} assigned student(s)</p></div>
              <button type="button" onClick={async () => { try { await adminApi.updateCourseBatch(batch.id, { active: !batch.active }); onNotify(`Batch ${batch.name} ${batch.active ? 'paused' : 'activated'}.`); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to update batch.'); } }} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${batch.active ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-500/15 text-slate-500'}`}>{batch.active ? 'Active · Pause' : 'Paused · Activate'}</button>
              <button type="button" onClick={async () => {
                
                try {
                  await adminApi.deleteCourseBatch(batch.id);
                  onNotify(`Batch ${batch.name} deleted.`);
                  await onReload();
                } catch (error) {
                  onNotify(error instanceof Error ? error.message : 'Unable to delete batch. Reassign linked students, lessons or live classes first.');
                }
              }} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/15 text-rose-600">Delete</button>
            </div>;
          })}
          <div className={`flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/10 pt-3`}>
            <p className={`text-xs ${mutedText}`}>{batchDirectoryTotal ? `Showing ${(batchDirectoryPage - 1) * 25 + 1}–${Math.min(batchDirectoryPage * 25, batchDirectoryTotal)} of ${batchDirectoryTotal} batches` : '0 batches'}</p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={batchDirectoryLoading || batchDirectoryPage <= 1} onClick={() => setBatchDirectoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
              <span className={`text-xs tabular-nums ${mutedText}`}>Page {batchDirectoryPage} / {Math.max(1, batchDirectoryPages)}</span>
              <button type="button" disabled={batchDirectoryLoading || batchDirectoryPage >= batchDirectoryPages} onClick={() => setBatchDirectoryPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </section>
        <p className={`text-[11px] ${mutedText}`}>To assign a student, open Enrollments → Edit, select the course and its batch, then Save Changes. Batch-only lectures are visible only to students assigned to that batch.</p>
      </div>
    );
  }

  if (tab === 'lessons') {
    const lessonSelectableCourses = [...(courseOptions ?? courses.filter((course) => !course.trashed))];
    const selectedLessonCourse = courses.find((course) => course.id === lessonCourseId && !course.trashed);
    if (selectedLessonCourse && !lessonSelectableCourses.some((course) => course.id === selectedLessonCourse.id)) lessonSelectableCourses.unshift(selectedLessonCourse);
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form onSubmit={saveAdminLesson} className={`xl:col-span-5 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <h2 className="text-sm font-extrabold">{editingLessonId ? 'Edit Lecture' : 'Add Module / Lecture'}</h2>
          <label className="block text-xs font-semibold">Course</label>
          <input aria-label="Search courses for lessons" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`w-full h-9 px-3 rounded-lg border text-xs ${inputCls}`} />
          <select value={lessonCourseId} onChange={(event) => { setLessonCourseId(event.target.value); resetLessonDraft(); }} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            {lessonSelectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <label className="block text-xs font-semibold">Batch access</label>
          <select value={lessonDraft.batchId} onChange={(event) => setLessonDraft({ ...lessonDraft, batchId: event.target.value })} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}>
            <option value="">All enrolled students in this course</option>
            {(courseBatchOptions[lessonCourseId] || []).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
          </select>
          <input required minLength={2} placeholder="Lecture title" value={lessonDraft.title} onChange={(event) => setLessonDraft({ ...lessonDraft, title: event.target.value })} className={`w-full h-10 px-3 rounded-lg border ${inputCls}`} />
          <div className="grid grid-cols-3 gap-2">
            <input required placeholder="Module / Chapter" value={lessonDraft.moduleTitle} onChange={(event) => setLessonDraft({ ...lessonDraft, moduleTitle: event.target.value })} className={`col-span-2 h-10 px-3 rounded-lg border ${inputCls}`} />
            <input type="number" min={1} max={1440} value={lessonDraft.durationMinutes} onChange={(event) => setLessonDraft({ ...lessonDraft, durationMinutes: Number(event.target.value) })} className={`h-10 px-2 rounded-lg border ${inputCls}`} />
          </div>
          <input type="url" placeholder="YouTube Unlisted / Vimeo / MP4 URL" value={lessonDraft.videoUrl} onChange={(event) => setLessonDraft({ ...lessonDraft, videoUrl: event.target.value })} className={`w-full h-10 px-3 rounded-lg border font-mono ${inputCls}`} />
          <textarea rows={4} placeholder="Lecture notes (Markdown)" value={lessonDraft.notesMarkdown} onChange={(event) => setLessonDraft({ ...lessonDraft, notesMarkdown: event.target.value })} className={`w-full p-3 rounded-lg border ${inputCls}`} />
          <input type="url" placeholder="PDF / Notes attachment URL" value={lessonDraft.attachmentUrl} onChange={(event) => setLessonDraft({ ...lessonDraft, attachmentUrl: event.target.value })} className={`w-full h-10 px-3 rounded-lg border font-mono ${inputCls}`} />
          <div className={`rounded-xl border p-3 space-y-3 ${subPanelCls}`}>
            <div className="flex items-center justify-between"><h3 className="text-xs font-extrabold">Lesson Quiz ({lessonQuizQuestions.length})</h3><span className={`text-[10px] ${mutedText}`}>Optional · saved with this lecture</span></div>
            {lessonQuizQuestions.map((question, index) => <div key={question.id} className="rounded-lg border border-slate-500/20 p-2 space-y-1"><div className="flex items-start justify-between gap-2"><p className="text-xs font-semibold">{index + 1}. {question.question}</p><button type="button" onClick={() => setLessonQuizQuestions((items) => items.filter((item) => item.id !== question.id))} className="text-rose-400 text-[10px]">Remove</button></div><p className={`text-[10px] ${mutedText}`}>{question.options.map((option, optionIndex) => `${optionIndex === question.correctIndex ? '✓ ' : ''}${option}`).join(' · ')}</p></div>)}
            <input value={lessonQuizDraft.question} onChange={(event) => setLessonQuizDraft({ ...lessonQuizDraft, question: event.target.value })} placeholder="Quiz question" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{lessonQuizDraft.options.map((option, index) => <input key={index} value={option} onChange={(event) => setLessonQuizDraft((draft) => ({ ...draft, options: draft.options.map((value, optionIndex) => optionIndex === index ? event.target.value : value) }))} placeholder={`Option ${index + 1}`} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />)}</div>
            <div className="grid grid-cols-2 gap-2"><label className={`text-[10px] ${mutedText}`}>Correct answer<select value={lessonQuizDraft.correctIndex} onChange={(event) => setLessonQuizDraft({ ...lessonQuizDraft, correctIndex: Number(event.target.value) })} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`}>{lessonQuizDraft.options.map((option, index) => <option key={index} value={index}>Option {index + 1}</option>)}</select></label><input value={lessonQuizDraft.explanation} onChange={(event) => setLessonQuizDraft({ ...lessonQuizDraft, explanation: event.target.value })} placeholder="Explanation (optional)" className={`self-end w-full h-9 px-3 rounded-lg border ${inputCls}`} /></div>
            <button type="button" disabled={!lessonQuizDraft.question.trim() || lessonQuizDraft.options.filter((option) => option.trim()).length < 2} onClick={() => { const options = lessonQuizDraft.options.map((option) => option.trim()).filter(Boolean); setLessonQuizQuestions((items) => [...items, { id: `lesson-quiz-${Date.now()}-${items.length}`, question: lessonQuizDraft.question.trim(), options, correctIndex: Math.min(lessonQuizDraft.correctIndex, options.length - 1), explanation: lessonQuizDraft.explanation.trim() }]); setLessonQuizDraft({ question: '', options: ['', '', '', ''], correctIndex: 0, explanation: '' }); }} className="px-3 py-2 rounded-lg bg-sky-500/15 text-sky-300 text-[11px] font-bold disabled:opacity-40">Add quiz question</button>
          </div>
          <ImagePickerField label="Lecture Thumbnail" value={lessonDraft.thumbnailUrl} onChange={(url) => setLessonDraft({ ...lessonDraft, thumbnailUrl: url })} isDark={isDark} folder="lectures" />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={lessonDraft.isFreePreview} onChange={(event) => setLessonDraft({ ...lessonDraft, isFreePreview: event.target.checked })} /> Free Preview</label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={lessonDraft.published} onChange={(event) => setLessonDraft({ ...lessonDraft, published: event.target.checked })} /> Publish to students (unchecked = Draft)</label>
          <div className="flex gap-2">
            <button type="submit" disabled={!lessonCourseId} className="flex-1 py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold">{editingLessonId ? 'Update Lecture' : 'Add Lecture'}</button>
            {editingLessonId && <button type="button" onClick={resetLessonDraft} className="px-4 rounded-xl border">Cancel</button>}
          </div>
        </form>
        <section className={`xl:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-extrabold">Course Curriculum ({courseLessons.length})</h2><button type="button" onClick={() => void refreshCourseLessons()} className="text-xs font-bold text-sky-400">Refresh</button></div>
          {courseLessons.length === 0 ? <p className={`text-xs ${mutedText}`}>No lectures yet. Create a module and add its first lecture.</p> : courseLessons.map((lesson, index) => {
            const moduleTitle = lesson.moduleTitle || 'Module 1';
            const showModule = index === 0 || moduleTitle !== (courseLessons[index - 1].moduleTitle || 'Module 1');
            return <div key={lesson.id}>
              {showModule && <div className="mt-3 mb-2 flex items-center justify-between rounded-lg bg-sky-500/10 px-3 py-2"><div><p className="text-xs font-extrabold">{moduleTitle}</p><p className={`text-[10px] ${mutedText}`}>{courseLessons.filter((item) => (item.moduleTitle || 'Module 1') === moduleTitle).length} lecture(s)</p></div><div className="flex items-center gap-3"><button type="button" onClick={() => void renameAdminModule(moduleTitle)} className="text-[10px] font-bold text-sky-400">Rename</button><button type="button" onClick={() => void moveAdminModuleLessons(moduleTitle)} className="text-[10px] font-bold text-amber-400">Move / remove group</button></div></div>}
              <div draggable onDragStart={() => setDraggedLessonId(lesson.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => void dropAdminLesson(lesson.id)} onDragEnd={() => setDraggedLessonId(null)} className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${subPanelCls} ${draggedLessonId === lesson.id ? 'opacity-40' : ''}`}>
                <div className="min-w-0"><p className="text-xs font-bold">☷ {lesson.title}</p><p className={`text-[11px] ${mutedText}`}>{lesson.durationMinutes} min · {lesson.published === false ? 'Draft' : 'Published'} · {lesson.quizQuestions?.length || 0} quiz question(s) · {lesson.batchId ? (courseBatchOptions[lessonCourseId]?.find((batch) => batch.id === lesson.batchId)?.name || 'Batch restricted') : 'All enrolled batches'}</p></div>
                <div className="flex items-center gap-1"><button type="button" disabled={index===0} onClick={() => void moveAdminLesson(index,-1)} className="px-2 py-1 rounded bg-white/10 disabled:opacity-30">↑</button><button type="button" disabled={index===courseLessons.length-1} onClick={() => void moveAdminLesson(index,1)} className="px-2 py-1 rounded bg-white/10 disabled:opacity-30">↓</button><button type="button" onClick={() => { setEditingLessonId(lesson.id); setLessonDraft({ title: lesson.title, batchId: lesson.batchId || '', moduleTitle: lesson.moduleTitle || 'Module 1', durationMinutes: lesson.durationMinutes, videoUrl: lesson.videoUrl || '', notesMarkdown: lesson.notesMarkdown || '', attachmentUrl: lesson.attachmentUrl || '', thumbnailUrl: lesson.thumbnailUrl || '', isFreePreview: Boolean(lesson.isFreePreview), published: lesson.published !== false }); setLessonQuizQuestions(lesson.quizQuestions || []); }} className="px-2 py-1 rounded bg-sky-500/15 text-sky-300">Edit</button><button type="button" onClick={() => void deleteAdminLesson(lesson.id)} className="px-2 py-1 rounded bg-rose-500/15 text-rose-300">Delete</button></div>
              </div>
            </div>;
          })}
        </section>
      </div>
    );
  }

  if (tab === 'course-dashboard') {
    const lowStockProducts = courseStats?.lowStockProducts ?? courses.filter((item) => isStoreProductCategory(item.category) && item.stockQuantity != null && item.stockQuantity <= (item.lowStockThreshold ?? 5) && !item.trashed).map((item) => ({ id: item.id, title: item.title, stockQuantity: item.stockQuantity || 0, lowStockThreshold: item.lowStockThreshold ?? 5 })).slice(0, 10);
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'কোর্স মডিউল ড্যাশবোর্ড' : 'Course Module Dashboard'}
      description={lang === 'bn' ? 'কোর্স, ক্যাটাগরি, লেকচার, ব্যাচ ও একাডেমিক কার্যক্রম এক জায়গা থেকে পর্যবেক্ষণ করুন।' : 'Monitor courses, categories, lessons, batches and academic activity from one workspace.'}
      stats={[
        { label: lang === 'bn' ? 'মোট কোর্স' : 'Total courses', value: courseStats?.totalCourses ?? courses.length, detail: lang === 'bn' ? 'ট্র্যাশে থাকা কোর্স বাদে সার্ভার গণনা' : 'Server-reported course count' },
        { label: lang === 'bn' ? 'প্রকাশিত কোর্স' : 'Published courses', value: courseStats?.publishedCount ?? courses.filter((item) => item.published && !item.trashed).length, detail: lang === 'bn' ? 'শিক্ষার্থীদের জন্য দৃশ্যমান' : 'Visible to learners' },
        { label: lang === 'bn' ? 'খসড়া কোর্স' : 'Draft courses', value: courseStats?.draftCount ?? courses.filter((item) => !item.published && !item.trashed).length, detail: lang === 'bn' ? 'এখনো প্রকাশিত হয়নি' : 'Not published yet' },
        { label: lang === 'bn' ? 'ট্র্যাশে' : 'Trashed courses', value: courseStats?.trashedCount ?? courses.filter((item) => item.trashed).length, detail: lang === 'bn' ? 'পুনরুদ্ধার বা স্থায়ীভাবে মুছুন' : 'Restore or permanently remove' },
        { label: lang === 'bn' ? 'কম স্টকের বই' : 'Low-stock books', value: courseStats?.lowStockCount ?? courses.filter((item) => isStoreProductCategory(item.category) && item.stockQuantity != null && item.stockQuantity <= (item.lowStockThreshold ?? 5) && !item.trashed).length, detail: lang === 'bn' ? 'স্টক থ্রেশহোল্ডের সমান বা কম' : 'At or below configured stock threshold' },
        { label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories', value: categories.length, detail: lang === 'bn' ? 'কোর্স সাজানোর বিভাগ' : 'Course organization groups' },
        { label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live classes', value: liveClassCount, detail: lang === 'bn' ? 'সক্রিয় লাইভ ক্লাসের সার্ভার গণনা' : 'Server count of active live classes' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'কোর্স পরিচালনা' : 'Manage courses', onClick: () => onSelectTab('courses') },
        { label: lang === 'bn' ? 'ক্যাটাগরি পরিচালনা' : 'Manage categories', onClick: () => onSelectTab('categories') },
        { label: lang === 'bn' ? 'মডিউল ও লেকচার' : 'Modules & lectures', onClick: () => onSelectTab('lessons') },
        { label: lang === 'bn' ? 'ব্যাচ' : 'Batches', onClick: () => onSelectTab('batches') },
        { label: lang === 'bn' ? 'নতুন কোর্স তৈরি' : '+ Create new course', onClick: () => onSelectTab('courses') },
        { label: lang === 'bn' ? 'পরীক্ষা' : 'Exams', onClick: () => onSelectTab('exams') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}>
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-black">{lang === 'bn' ? 'কোর্সের বিভাগভিত্তিক বণ্টন' : 'Course distribution'}</h3><button type="button" onClick={() => onSelectTab('courses')} className="text-xs font-bold text-orange-500">{lang === 'bn' ? 'সব কোর্স' : 'All courses'} →</button></div>
          <CourseDistributionDonut courses={courses} lang={lang} isDark={isDark} />
        </section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}>
          <h3 className="mb-3 text-sm font-black">{lang === 'bn' ? 'জনপ্রিয় কোর্স' : 'Top courses'}</h3>
          <div className="space-y-2">{[...courses].filter((item) => item.published && !item.trashed).sort((a,b) => (b.enrolledCount || 0) - (a.enrolledCount || 0)).slice(0,5).map((course) => <div key={course.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-500/15 px-3 py-2"><span className="min-w-0 truncate text-xs font-bold">{course.title}</span><strong className="shrink-0 text-xs text-orange-500">{(course.enrolledCount || 0).toLocaleString()}</strong></div>)}</div>
        </section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black">{lang === 'bn' ? 'কম স্টকের বই — পুনরায় স্টক করুন' : 'Low-stock inventory alerts'}</h3>
            <button type="button" onClick={() => onSelectTab('courses')} className="text-xs font-bold text-orange-500">{lang === 'bn' ? 'স্টক পরিচালনা' : 'Manage stock'} →</button>
          </div>
          {lowStockProducts.length ? <div className="space-y-2">{lowStockProducts.map((product) => <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-500/5 px-3 py-2">
            <div className="min-w-0"><p className="truncate text-xs font-bold">{product.title}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{lang === 'bn' ? 'সতর্কতা সীমা' : 'Alert threshold'}: {product.lowStockThreshold}</p></div>
            <strong className="shrink-0 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-black text-rose-500">{product.stockQuantity} {lang === 'bn' ? 'টি বাকি' : 'left'}</strong>
          </div>)}</div> : <p className={`rounded-xl border border-dashed border-emerald-400/25 bg-emerald-500/5 p-5 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'সব পণ্যের স্টক নিরাপদ সীমায় আছে।' : 'All tracked products are above their low-stock thresholds.'}</p>}
        </section>
      </AdminModuleDashboard>;
  }
  if (tab === 'payments-dashboard') {
    const verifiedPayments = payments.filter((item) => item.status === 'verified');
    const verifiedRevenue = verifiedPayments.reduce((total, item) => total + Number(item.amountBdt || 0), 0);
    const todayKey = getDhakaDateKey();
    const todayRevenue = analyticsSummary?.verifiedRevenueTodayBdt
      ?? verifiedPayments.filter((item) => getDhakaDateKey(new Date(item.createdAt)) === todayKey).reduce((total, item) => total + Number(item.amountBdt || 0), 0);
    const pendingPayments = payments.filter((item) => item.status === 'pending');
    const rejectedPayments = payments.filter((item) => item.status === 'rejected');
    const rejectedPaymentCount = analyticsSummary?.rejectedPaymentCount ?? rejectedPayments.length;
    const pendingAmount = analyticsSummary?.pendingRevenueBdt ?? pendingPayments.reduce((total, item) => total + Number(item.amountBdt || 0), 0);
    const paymentGatewayBreakdown = analyticsSummary?.paymentGatewayBreakdown
      ?? Object.entries(payments.reduce<Record<string, { count: number; amountBdt: number }>>((acc, item) => {
        const gateway = item.gateway || 'Other';
        const current = acc[gateway] || { count: 0, amountBdt: 0 };
        acc[gateway] = { count: current.count + 1, amountBdt: current.amountBdt + Number(item.amountBdt || 0) };
        return acc;
      }, {})).map(([gateway, value]) => ({ gateway, ...value }));
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'পেমেন্ট মডিউল ড্যাশবোর্ড' : 'Payments Module Dashboard'}
      description={lang === 'bn' ? 'লেনদেন যাচাই, বকেয়া পর্যবেক্ষণ, আয় ও রসিদ ব্যবস্থাপনার কেন্দ্রীয় জায়গা।' : 'A central workspace for transaction verification, pending dues, revenue and receipts.'}
      stats={[
        { label: lang === 'bn' ? 'মোট লেনদেন' : 'Total transactions', value: analyticsSummary?.totalPaymentTransactions ?? payments.length, detail: lang === 'bn' ? 'সব লেনদেনের সার্ভার গণনা' : 'Server count across all transactions' },
        { label: lang === 'bn' ? 'অপেক্ষমাণ পেমেন্ট' : 'Pending payments', value: analyticsSummary?.pendingPaymentCount ?? pendingPayments.length, detail: lang === 'bn' ? 'যাচাই প্রয়োজন' : 'Require verification' },
        { label: lang === 'bn' ? 'অপেক্ষমাণ অর্থ' : 'Pending amount', value: formatLocalizedBdt(pendingAmount, lang), detail: lang === 'bn' ? 'সার্ভারের সব অপেক্ষমাণ লেনদেনের যোগফল' : 'Server total across all pending transactions' },
        { label: lang === 'bn' ? 'যাচাইকৃত' : 'Verified', value: analyticsSummary?.verifiedPaymentCount ?? verifiedPayments.length, detail: lang === 'bn' ? 'অনুমোদিত পেমেন্ট' : 'Approved transactions' },
        { label: lang === 'bn' ? 'যাচাইকৃত আয়' : 'Verified revenue', value: '৳' + (analyticsSummary?.verifiedRevenueBdt ?? verifiedRevenue).toLocaleString(), detail: lang === 'bn' ? 'সব যাচাইকৃত পেমেন্টের যোগফল' : 'Verified revenue across all transactions' },
        { label: lang === 'bn' ? 'আজকের আয়' : "Today's revenue", value: formatLocalizedBdt(todayRevenue, lang), detail: lang === 'bn' ? 'সার্ভারের সম্পূর্ণ আজকের হিসাব' : 'Server total for all verified payments created today' },
        { label: lang === 'bn' ? 'বাতিল পেমেন্ট' : 'Rejected payments', value: rejectedPaymentCount, detail: lang === 'bn' ? 'সার্ভারের সব বাতিল লেনদেন' : 'Server count across all rejected transactions' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'পেমেন্ট যাচাই' : 'Review payments', onClick: () => onSelectTab('payments') },
        { label: lang === 'bn' ? 'আয় ও রিপোর্ট' : 'Income & reports', onClick: () => onSelectTab('finance') },
        { label: lang === 'bn' ? 'কুপন ও ছাড়' : 'Coupons & discounts', onClick: () => onSelectTab('coupons') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}>
          <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-black">{lang === 'bn' ? 'সাম্প্রতিক অপেক্ষমাণ পেমেন্ট' : 'Latest pending payments'}</h3><button type="button" onClick={() => onSelectTab('payments')} className="text-xs font-bold text-orange-500">{lang === 'bn' ? 'সব দেখুন' : 'View all'} →</button></div>
          <div className="space-y-2">{payments.filter((item) => item.status === 'pending').sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,5).map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 p-3"><div className="min-w-0"><p className="truncate text-xs font-bold">{payment.studentName || payment.studentEmail}</p><p className={`text-[10px] ${mutedText}`}>{payment.txId} · {formatLocalizedBdt(payment.amountBdt, lang)}</p></div><div className="flex gap-1"><button type="button" onClick={async () => { try { await adminApi.verifyPayment(payment.id, 'verified'); onNotify(lang === 'bn' ? 'পেমেন্ট অনুমোদিত হয়েছে।' : 'Payment verified.'); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to verify payment.'); } }} className="rounded-lg bg-emerald-500/15 px-2 py-1.5 text-[10px] font-bold text-emerald-600">{lang === 'bn' ? 'অনুমোদন' : 'Approve'}</button><button type="button" onClick={async () => {  try { await adminApi.verifyPayment(payment.id, 'rejected'); onNotify(lang === 'bn' ? 'পেমেন্ট বাতিল করা হয়েছে।' : 'Payment rejected.'); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to reject payment.'); } }} className="rounded-lg bg-rose-500/15 px-2 py-1.5 text-[10px] font-bold text-rose-600">{lang === 'bn' ? 'বাতিল' : 'Reject'}</button></div></div>)}
          {payments.filter((item) => item.status === 'pending').length === 0 && <p className={`py-5 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'অপেক্ষমাণ পেমেন্ট নেই।' : 'No pending payments.'}</p>}</div>
        </section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang === 'bn' ? 'গেটওয়ে অনুযায়ী পেমেন্ট' : 'Payment gateway breakdown'}</h3><div className="space-y-2">{paymentGatewayBreakdown.map((item)=><div key={item.gateway} className="flex items-center justify-between rounded-lg bg-slate-500/5 px-3 py-2 text-xs"><div><span className="font-bold">{item.gateway}</span><span className={`ml-2 ${mutedText}`}>{item.count.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} {lang === 'bn' ? 'টি লেনদেন' : 'transactions'}</span></div><strong>{formatLocalizedBdt(item.amountBdt,lang)}</strong></div>)}</div></section>
      </AdminModuleDashboard>;
  }
  if (tab === 'trial-bookings') {
    return (
      <section className={`space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-xl font-black">{lang === 'bn' ? 'ফ্রি ট্রায়াল বুকিং' : 'Free Trial Bookings'}</h2><p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'সকল ট্রায়াল অনুরোধ খুঁজুন, অবস্থা ও নোট পরিচালনা করুন।' : 'Search all trial requests and manage their status and notes.'}</p></div>
          <span className={`rounded-full border px-3 py-1.5 text-xs font-bold ${subPanelCls}`}>{trialDirectory.total.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')} {lang === 'bn' ? 'টি বুকিং' : 'bookings'}</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
          <input aria-label={lang === 'bn' ? 'ট্রায়াল বুকিং খুঁজুন' : 'Search trial bookings'} value={trialDirectorySearch} onChange={(event) => { setTrialDirectorySearch(event.target.value); setTrialDirectoryPage(1); }} placeholder={lang === 'bn' ? 'নাম, ফোন, কোর্স বা শাখা দিয়ে খুঁজুন…' : 'Search name, phone, course or branch…'} className={`h-10 rounded-xl border px-3 text-sm ${inputCls}`} />
          <select aria-label={lang === 'bn' ? 'বুকিংয়ের অবস্থা ফিল্টার' : 'Filter trial booking status'} value={trialDirectoryStatus} onChange={(event) => { setTrialDirectoryStatus(event.target.value as typeof trialDirectoryStatus); setTrialDirectoryPage(1); }} className={`h-10 rounded-xl border px-3 text-sm ${inputCls}`}>
            <option value="all">{lang === 'bn' ? 'সব অবস্থা' : 'All statuses'}</option><option value="pending">{lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}</option><option value="contacted">{lang === 'bn' ? 'যোগাযোগ করা হয়েছে' : 'Contacted'}</option><option value="scheduled">{lang === 'bn' ? 'সময়সূচি হয়েছে' : 'Scheduled'}</option><option value="completed">{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</option><option value="cancelled">{lang === 'bn' ? 'বাতিল' : 'Cancelled'}</option>
          </select>
        </div>
        {trialDirectory.error && <p role="alert" className="text-xs text-rose-500">{trialDirectory.error}</p>}
        <div className="overflow-x-auto rounded-xl border border-slate-500/15">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-slate-500/5"><tr><th className="px-3 py-3">{lang === 'bn' ? 'শিক্ষার্থী' : 'Student'}</th><th className="px-3 py-3">{lang === 'bn' ? 'কোর্স / শাখা' : 'Course / Branch'}</th><th className="px-3 py-3">{lang === 'bn' ? 'আবেদনের তারিখ' : 'Requested'}</th><th className="px-3 py-3">{lang === 'bn' ? 'অ্যাডমিন নোট' : 'Admin note'}</th><th className="px-3 py-3">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th></tr></thead>
            <tbody>{trialDirectory.bookings.map((booking) => (
              <tr key={booking.id} className="border-t border-slate-500/10 align-top">
                <td className="px-3 py-3"><p className="font-bold">{booking.studentName}</p><p className={`mt-1 ${mutedText}`}>{booking.phone}</p></td>
                <td className="px-3 py-3"><p className="font-semibold">{booking.track}</p><p className={`mt-1 ${mutedText}`}>{booking.branch}</p></td>
                <td className={`px-3 py-3 whitespace-nowrap ${mutedText}`}>{new Date(booking.createdAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka' })}</td>
                <td className="px-3 py-3"><div className="flex items-center gap-2"><input aria-label={lang === 'bn' ? booking.studentName + ' অ্যাডমিন নোট' : booking.studentName + ' admin note'} value={trialNoteDrafts[booking.id] ?? booking.adminNote} maxLength={1000} onChange={(event) => setTrialNoteDrafts((current) => ({ ...current, [booking.id]: event.target.value }))} className={`h-8 w-48 rounded-lg border px-2 text-[11px] ${inputCls}`} /><button type="button" disabled={(trialNoteDrafts[booking.id] ?? booking.adminNote) === booking.adminNote} onClick={async () => {
                  const adminNote = (trialNoteDrafts[booking.id] ?? booking.adminNote).trim();
                  try {
                    await adminApi.updateAdminTrialBooking(booking.id, { status: booking.status, adminNote });
                    setTrialDirectory((current) => ({ ...current, bookings: current.bookings.map((item) => item.id === booking.id ? { ...item, adminNote } : item) }));
                    setTrialNoteDrafts((current) => ({ ...current, [booking.id]: adminNote }));
                    onNotify(lang === 'bn' ? 'অ্যাডমিন নোট সংরক্ষিত হয়েছে।' : 'Admin note saved.');
                  } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to save admin note.'); }
                }} className="text-[10px] font-bold text-emerald-500 disabled:opacity-40">{lang === 'bn' ? 'সংরক্ষণ' : 'Save'}</button></div></td>
                <td className="px-3 py-3"><select aria-label={lang === 'bn' ? booking.studentName + ' বুকিংয়ের অবস্থা' : booking.studentName + ' booking status'} value={booking.status} onChange={async (event) => {
                  const status = event.target.value as typeof booking.status;
                  try {
                    await adminApi.updateAdminTrialBooking(booking.id, { status, adminNote: booking.adminNote });
                    setTrialDirectory((current) => ({ ...current, bookings: current.bookings.map((item) => item.id === booking.id ? { ...item, status } : item) }));
                    onNotify(lang === 'bn' ? 'বুকিংয়ের অবস্থা আপডেট হয়েছে।' : 'Booking status updated.');
                  } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to update booking status.'); }
                }} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`}>
                  <option value="pending">{lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}</option><option value="contacted">{lang === 'bn' ? 'যোগাযোগ করা হয়েছে' : 'Contacted'}</option><option value="scheduled">{lang === 'bn' ? 'সময়সূচি হয়েছে' : 'Scheduled'}</option><option value="completed">{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</option><option value="cancelled">{lang === 'bn' ? 'বাতিল' : 'Cancelled'}</option>
                </select></td>
              </tr>
            ))}</tbody>
          </table>
          {trialDirectory.loading && <p className={`p-5 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading trial bookings…'}</p>}
          {!trialDirectory.loading && trialDirectory.bookings.length === 0 && <p className={`p-5 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'কোনো বুকিং পাওয়া যায়নি।' : 'No trial bookings found.'}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'পৃষ্ঠা' : 'Page'} {trialDirectoryPage} {lang === 'bn' ? 'এর' : 'of'} {trialDirectory.totalPages}</p><div className="flex gap-2"><button type="button" disabled={trialDirectory.loading || trialDirectoryPage <= 1} onClick={() => setTrialDirectoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">{lang === 'bn' ? 'আগের পৃষ্ঠা' : 'Previous'}</button><button type="button" disabled={trialDirectory.loading || trialDirectoryPage >= trialDirectory.totalPages} onClick={() => setTrialDirectoryPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">{lang === 'bn' ? 'পরের পৃষ্ঠা' : 'Next'}</button></div></div>
      </section>
    );
  }
  if (tab === 'marketing-dashboard') {
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'মার্কেটিং মডিউল ড্যাশবোর্ড' : 'Marketing Module Dashboard'}
      description={lang === 'bn' ? 'SEO, প্রচারণার পরিকল্পনা, ক্যাম্পেইন ও অনুমোদনের কাজ এক জায়গায় পরিচালনা করুন।' : 'Manage SEO, promotion planning, campaigns and approvals in one workspace.'}
      stats={[
        { label: lang === 'bn' ? 'ক্যাম্পেইন' : 'Campaigns', value: marketingSnapshot.loading ? '…' : marketingSnapshot.campaignCount, detail: lang === 'bn' ? 'মার্কেটিং API থেকে' : 'Loaded from marketing API' },
        { label: lang === 'bn' ? 'কোর্স' : 'Courses', value: courseStats?.totalCourses ?? courses.length, detail: lang === 'bn' ? 'প্রমোশনের জন্য কোর্স ক্যাটালগ' : 'Courses available to promote' },
        { label: lang === 'bn' ? 'ভর্তি আবেদন' : 'Admission enquiries', value: analyticsSummary?.totalAdmissionApplications ?? admissionApplications.length, detail: lang === 'bn' ? 'ফলো-আপের সম্ভাব্য লিড' : 'Potential follow-up leads' },
        { label: lang === 'bn' ? 'সক্রিয় কুপন' : 'Active coupons', value: marketingSnapshot.loading ? '…' : marketingSnapshot.activeCouponCount, detail: lang === 'bn' ? 'কুপন API থেকে' : 'Active coupon records' },
        { label: lang === 'bn' ? 'আজকের ভিজিটর' : "Today's visitors", value: marketingSnapshot.loading ? '…' : marketingSnapshot.todayVisitors, detail: lang === 'bn' ? 'ইউনিক ভিজিটর' : 'Unique visitors today' },
        { label: lang === 'bn' ? 'ফ্রি ট্রায়াল বুকিং' : 'Free trial bookings', value: marketingSnapshot.loading ? '…' : marketingSnapshot.trialBookingCount, detail: lang === 'bn' ? 'ডেটাবেজে সংরক্ষিত সব বুকিং' : 'All persisted trial booking requests' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'SEO ও ক্যাম্পেইন' : 'SEO & campaigns', onClick: () => onSelectTab('marketing') },
        { label: lang === 'bn' ? 'কোর্স ক্যাটালগ' : 'Course catalogue', onClick: () => onSelectTab('courses') },
        { label: lang === 'bn' ? 'ভর্তি আবেদন' : 'Admission enquiries', onClick: () => onSelectTab('enrollments') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang === 'bn' ? 'সাম্প্রতিক লিড / ভর্তি আবেদন' : 'Recent leads & enquiries'}</h3>{admissionApplications.slice(0,5).map((item)=><div key={item.id} className="flex items-center justify-between gap-3 border-b border-slate-500/10 py-2 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-bold">{item.applicantName}</p><p className={`text-[10px] ${mutedText}`}>{item.phone}</p></div><span className="rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-600">{item.status}</span></div>)}{admissionApplications.length===0 && <p className={`py-4 text-xs ${mutedText}`}>{lang === 'bn' ? 'এখনো কোনো লিড নেই।' : 'No leads recorded yet.'}</p>}</section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}>
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-black">{lang === 'bn' ? 'ফ্রি ট্রায়াল বুকিং' : 'Free trial bookings'}</h3><div className="flex items-center gap-2"><span className={`text-[10px] ${mutedText}`}>{marketingSnapshot.trialBookingCount} {lang === 'bn' ? 'টি মোট' : 'total'}</span><button type="button" onClick={() => onSelectTab('trial-bookings')} className="text-[10px] font-bold text-orange-500">{lang === 'bn' ? 'সব দেখুন' : 'View all'}</button></div></div>
          {trialBookings.length ? <div className="space-y-2">{trialBookings.map((booking) => (
            <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-500/10 py-2 last:border-0">
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{booking.studentName} · {booking.phone}</p><p className={`mt-0.5 text-[10px] ${mutedText}`}>{booking.track} · {booking.branch}</p><p className={`mt-0.5 text-[10px] ${mutedText}`}>{new Date(booking.createdAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka' })}</p></div>
              <select aria-label={lang === 'bn' ? booking.studentName + ' বুকিংয়ের অবস্থা' : booking.studentName + ' booking status'} value={booking.status} onChange={async (event) => {
                const status = event.target.value as typeof booking.status;
                try {
                  await adminApi.updateAdminTrialBooking(booking.id, { status, adminNote: booking.adminNote });
                  const refreshed = await adminApi.getAdminTrialBookings({ page: 1, limit: 5 });
                  setTrialBookings(refreshed.bookings as typeof trialBookings);
                  onNotify(lang === 'bn' ? 'ট্রায়াল বুকিংয়ের অবস্থা আপডেট হয়েছে।' : 'Trial booking status updated.');
                } catch (error) {
                  onNotify(error instanceof Error ? error.message : 'Unable to update trial booking.');
                }
              }} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`}>
                <option value="pending">{lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}</option><option value="contacted">{lang === 'bn' ? 'যোগাযোগ করা হয়েছে' : 'Contacted'}</option><option value="scheduled">{lang === 'bn' ? 'সময়সূচি হয়েছে' : 'Scheduled'}</option><option value="completed">{lang === 'bn' ? 'সম্পন্ন' : 'Completed'}</option><option value="cancelled">{lang === 'bn' ? 'বাতিল' : 'Cancelled'}</option>
              </select>
            </div>
          ))}</div> : <p className={`py-4 text-xs ${mutedText}`}>{lang === 'bn' ? 'এখনো কোনো ট্রায়াল বুকিং নেই।' : 'No free trial bookings yet.'}</p>}
        </section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang === 'bn' ? 'মার্কেটিং শর্টকাট' : 'Marketing shortcuts'}</h3><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>onSelectTab('coupons')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang === 'bn'?'কুপন পরিচালনা':'Manage coupons'}</button><button type="button" onClick={()=>onSelectTab('visitor-analytics')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang === 'bn'?'ভিজিটর অ্যানালিটিক্স':'Visitors & Analytics'}</button></div></section>
      </AdminModuleDashboard>;
  }
  if (tab === 'admissions-dashboard') {
    const totalApplications = analyticsSummary?.totalAdmissionApplications ?? admissionApplications.length;
    const approvedApplications = analyticsSummary?.approvedAdmissionApplications ?? admissionApplications.filter((item) => item.status === 'approved').length;
    const rejectedApplications = analyticsSummary?.rejectedAdmissionApplications ?? admissionApplications.filter((item) => item.status === 'rejected').length;
    const conversionRate = totalApplications ? Math.round(approvedApplications / totalApplications * 100) : 0;
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'ভর্তি মডিউল ড্যাশবোর্ড' : 'Admissions Module Dashboard'}
      description={lang === 'bn' ? 'ভর্তি আবেদন, এনরোলমেন্ট ও শিক্ষার্থী রূপান্তরের অগ্রগতি পর্যবেক্ষণ করুন।' : 'Track admission applications, enrollments and student conversion progress.'}
      stats={[
        { label: lang === 'bn' ? 'মোট আবেদন' : 'Applications', value: analyticsSummary?.totalAdmissionApplications ?? admissionApplications.length, detail: lang === 'bn' ? 'সব সংরক্ষিত ভর্তি আবেদন' : 'All recorded admission applications' },
        { label: lang === 'bn' ? 'অপেক্ষমাণ আবেদন' : 'Pending applications', value: analyticsSummary?.pendingAdmissionApplications ?? admissionApplications.filter((item) => item.status === 'pending').length, detail: lang === 'bn' ? 'পর্যালোচনা প্রয়োজন' : 'Awaiting review' },
        { label: lang === 'bn' ? 'অনুমোদিত' : 'Approved', value: approvedApplications, detail: lang === 'bn' ? 'সার্ভারের সব অনুমোদিত আবেদন' : 'Server count of approved applications' },
        { label: lang === 'bn' ? 'বাতিল' : 'Rejected', value: rejectedApplications, detail: lang === 'bn' ? 'সার্ভারের সব বাতিল আবেদন' : 'Server count of rejected applications' },
        { label: lang === 'bn' ? 'রূপান্তর হার' : 'Conversion rate', value: conversionRate + '%', detail: lang === 'bn' ? 'সার্ভারের মোট আবেদনের মধ্যে অনুমোদিত' : 'Approved out of all server-recorded applications' },
        { label: lang === 'bn' ? 'সক্রিয় এনরোলমেন্ট' : 'Active enrollments', value: analyticsSummary?.activeEnrollments ?? enrollments.length, detail: lang === 'bn' ? 'সক্রিয় কোর্স ভর্তি' : 'Active course enrollments' },
        { label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students', value: analyticsSummary?.studentCount ?? 0, detail: lang === 'bn' ? 'নিবন্ধিত শিক্ষার্থী' : 'Registered student accounts' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'ভর্তি ও এনরোলমেন্ট' : 'Admissions & enrollments', onClick: () => onSelectTab('enrollments') },
        { label: lang === 'bn' ? 'শিক্ষার্থী তালিকা' : 'Student records', onClick: () => onSelectTab('students') },
        { label: lang === 'bn' ? 'পেমেন্ট' : 'Payments', onClick: () => onSelectTab('payments') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-black">{lang === 'bn'?'সর্বশেষ অপেক্ষমাণ আবেদন':'Latest pending applications'}</h3><button type="button" onClick={()=>onSelectTab('enrollments')} className="text-xs font-bold text-orange-500">{lang==='bn'?'সব দেখুন':'View all'} →</button></div>{admissionApplications.filter(x=>x.status==='pending').sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,5).map((item)=><div key={item.id} className="flex items-center justify-between gap-3 border-b border-slate-500/10 py-2 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-bold">{item.applicantName}</p><p className={`text-[10px] ${mutedText}`}>{item.phone} · {new Date(item.createdAt).toLocaleDateString(lang==='bn'?'bn-BD':'en-US')}</p></div><span className="rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-600">{lang==='bn'?'অপেক্ষমাণ':'Pending'}</span></div>)}{admissionApplications.filter(x=>x.status==='pending').length===0 && <p className={`py-4 text-xs ${mutedText}`}>{lang==='bn'?'অপেক্ষমাণ আবেদন নেই।':'No pending applications.'}</p>}</section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang==='bn'?'ভর্তি দ্রুত কাজ':'Admission actions'}</h3><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>onSelectTab('student-id-cards')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang==='bn'?'আইডি কার্ড':'ID Cards'}</button><button type="button" onClick={()=>onSelectTab('enrollments')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang==='bn'?'আবেদন পর্যালোচনা':'Review applications'}</button></div></section>
      </AdminModuleDashboard>;
  }
  if (tab === 'attendance-dashboard') {
    const todayKey = getDhakaDateKey();
    const todayAttendance = attendance.filter((item) => item.sessionDate === todayKey);
    const todayTotal = analyticsSummary?.attendanceTotalToday ?? todayAttendance.length;
    const todayPresent = analyticsSummary?.attendancePresentToday ?? todayAttendance.filter((item) => item.status === 'present').length;
    const todayLate = analyticsSummary?.attendanceLateToday ?? todayAttendance.filter((item) => item.status === 'late').length;
    const todayAbsent = analyticsSummary?.attendanceAbsentToday ?? todayAttendance.filter((item) => item.status === 'absent').length;
    const todayExcused = analyticsSummary?.attendanceExcusedToday ?? todayAttendance.filter((item) => item.status === 'excused').length;
    const attendanceEligibleTotal = Math.max(0, todayTotal - todayExcused);
    const attendanceRate = attendanceEligibleTotal ? Math.round((todayPresent + todayLate) / attendanceEligibleTotal * 100) : 0;
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'উপস্থিতি মডিউল ড্যাশবোর্ড' : 'Attendance Module Dashboard'}
      description={lang === 'bn' ? 'শিক্ষার্থী ও ক্লাসের উপস্থিতির রেকর্ড এবং দৈনিক কার্যক্রম পর্যবেক্ষণ করুন।' : 'Monitor student and class attendance records and daily activity.'}
      stats={[
        { label: lang === 'bn' ? 'আজকের রেকর্ড' : "Today's records", value: todayTotal, detail: lang === 'bn' ? 'সার্ভারের আজকের গণনা' : 'Server-reported records today' },
        { label: lang === 'bn' ? 'আজকের উপস্থিতির হার' : "Today's attendance rate", value: attendanceRate + '%', detail: lang === 'bn' ? 'দেরিসহ উপস্থিত; এক্সকিউজড বাদ' : 'Present plus late; excused records excluded' },
        { label: lang === 'bn' ? 'উপস্থিত' : 'Present', value: todayPresent, detail: lang === 'bn' ? 'সময়ে উপস্থিত' : 'On-time attendance' },
        { label: lang === 'bn' ? 'দেরি' : 'Late', value: todayLate, detail: lang === 'bn' ? 'দেরিতে উপস্থিত' : 'Arrived late' },
        { label: lang === 'bn' ? 'অনুপস্থিত' : 'Absent', value: todayAbsent, detail: lang === 'bn' ? 'অনুপস্থিতির রেকর্ড' : 'Absent records' },
        { label: lang === 'bn' ? 'ছুটি / এক্সকিউজড' : 'Excused', value: todayExcused, detail: lang === 'bn' ? 'অনুমোদিত ছুটি' : 'Approved excused records' },
        { label: lang === 'bn' ? 'সর্বমোট রেকর্ড' : 'All-time records', value: analyticsSummary?.totalAttendanceRecords ?? attendance.length, detail: lang === 'bn' ? 'সার্ভার গণনা' : 'Server-reported total records' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'উপস্থিতি পরিচালনা' : 'Manage attendance', onClick: () => onSelectTab('attendance') },
        { label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live classes', onClick: () => onSelectTab('live-classes') },
        { label: lang === 'bn' ? 'রিপোর্ট' : 'Reports', onClick: () => onSelectTab('analytics') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-black">{lang==='bn'?'আজকের উপস্থিতির সামারি':'Today attendance summary'}</h3><button type="button" onClick={()=>onSelectTab('attendance')} className="text-xs font-bold text-orange-500">{lang==='bn'?'উপস্থিতি নিন':'Take attendance'} →</button></div>{todayAttendance.slice(0,8).map(item=><div key={item.id} className="flex items-center justify-between gap-3 border-b border-slate-500/10 py-2 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-bold">{item.studentName}</p><p className={`text-[10px] ${mutedText}`}>{item.courseTitle} · {item.mode}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.status==='present'?'bg-emerald-500/10 text-emerald-600':item.status==='late'?'bg-amber-500/10 text-amber-600':item.status==='absent'?'bg-rose-500/10 text-rose-600':'bg-sky-500/10 text-sky-600'}`}>{item.status}</span></div>)}{todayAttendance.length===0 && <p className={`py-4 text-xs ${mutedText}`}>{lang==='bn'?'আজকের উপস্থিতির রেকর্ড নেই।':'No attendance records for today.'}</p>}</section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang==='bn'?'সর্বমোট রেকর্ড—মোড অনুযায়ী':'All-time records by mode'}</h3>{(['online','offline','hybrid'] as const).map(mode=><div key={mode} className="flex justify-between border-b border-slate-500/10 py-2 text-xs"><span>{mode==='online'?'Online':mode==='offline'?'Offline':'Hybrid'}</span><strong>{mode==='online'?(analyticsSummary?.attendanceOnlineRecords ?? attendance.filter(x=>x.mode===mode).length):mode==='offline'?(analyticsSummary?.attendanceOfflineRecords ?? attendance.filter(x=>x.mode===mode).length):(analyticsSummary?.attendanceHybridRecords ?? attendance.filter(x=>x.mode===mode).length)}</strong></div>)}</section>
      </AdminModuleDashboard>;
  }
  if (tab === 'live-classes-dashboard') {
    const todayKey = getDhakaDateKey();
    const todayLiveClasses = liveClasses.filter((item) => item.active && item.scheduledIso && getDhakaDateKey(new Date(item.scheduledIso)) === todayKey);
    const pendingGradingCount = assignmentSubmissions.filter((item) => item.status === 'submitted').length;
    const upcomingExamCount = exams.filter((item) => item.active).length;
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'লাইভ ক্লাস ও পরীক্ষা ড্যাশবোর্ড' : 'Live Classes & Exams Dashboard'}
      description={lang === 'bn' ? 'লাইভ ক্লাস, পরীক্ষা, অ্যাসাইনমেন্ট ও উপস্থিতির কাজ এক জায়গা থেকে পর্যবেক্ষণ করুন।' : 'Monitor live classes, exams, assignments and attendance from one focused workspace.'}
      stats={[
        { label: lang === 'bn' ? 'আজকের লাইভ ক্লাস' : "Today's live classes", value: analyticsSummary?.todayLiveClassCount ?? todayLiveClasses.length, detail: lang === 'bn' ? 'সার্ভারের আজকের পূর্ণ গণনা' : 'Complete server count for today' },
        { label: lang === 'bn' ? 'গ্রেডিং অপেক্ষমাণ' : 'Pending grading', value: pendingGradingCount, detail: lang === 'bn' ? 'জমা পড়েছে, মূল্যায়ন হয়নি' : 'Submitted work awaiting review' },
        { label: lang === 'bn' ? 'সক্রিয় পরীক্ষা' : 'Active exams', value: upcomingExamCount, detail: lang === 'bn' ? 'সক্রিয় পরীক্ষার সংখ্যা' : 'Active exams available' },
        { label: lang === 'bn' ? 'মোট অ্যাসাইনমেন্ট' : 'Assignments', value: assignments.length, detail: lang === 'bn' ? 'শিক্ষার্থীদের কাজ' : 'Student coursework' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'লাইভ ক্লাস পরিচালনা' : 'Manage live classes', onClick: () => onSelectTab('live-classes') },
        { label: lang === 'bn' ? 'পরীক্ষা ও প্রশ্নব্যাংক' : 'Exams & question bank', onClick: () => onSelectTab('exams') },
        { label: lang === 'bn' ? 'অ্যাসাইনমেন্ট' : 'Assignments', onClick: () => onSelectTab('assignments') },
        { label: lang === 'bn' ? 'উপস্থিতি' : 'Attendance', onClick: () => onSelectTab('attendance') },
        { label: lang === 'bn' ? 'কোর্স ড্যাশবোর্ড' : 'Course dashboard', onClick: () => onSelectTab('course-dashboard') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang==='bn'?'আজকের লাইভ ক্লাস':'Today’s live classes'}</h3>{todayLiveClasses.map(item=><div key={item.id} className="flex items-center justify-between gap-3 border-b border-slate-500/10 py-2 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-bold">{item.title}</p><p className={`text-[10px] ${mutedText}`}>{item.scheduledAtLabel} · {item.instructorName}</p></div><button type="button" onClick={()=>onSelectTab('live-classes')} className="rounded-lg bg-orange-500/10 px-2 py-1 text-[10px] font-bold text-orange-600">{lang==='bn'?'খুলুন':'Open'}</button></div>)}{todayLiveClasses.length===0 && <p className={`py-4 text-xs ${mutedText}`}>{lang==='bn'?'আজ কোনো লাইভ ক্লাস নির্ধারিত নেই।':'No live classes scheduled today.'}</p>}</section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang==='bn'?'গ্রেডিং অপেক্ষমাণ':'Pending grading'}</h3>{assignmentSubmissions.filter(item=>item.status==='submitted').slice(0,5).map(item=><div key={item.id} className="border-b border-slate-500/10 py-2 last:border-0"><p className="text-xs font-bold">{item.studentName || item.studentEmail || 'Student'}</p><p className={`text-[10px] ${mutedText}`}>{item.assignmentTitle || item.assignmentId}</p></div>)}{assignmentSubmissions.filter(item=>item.status==='submitted').length===0 && <p className={`py-4 text-xs ${mutedText}`}>{lang==='bn'?'গ্রেডিংয়ের অপেক্ষায় কাজ নেই।':'No submissions awaiting grading.'}</p>}</section>
      </AdminModuleDashboard>;
  }
  if (tab === 'employee-dashboard') {
    return <AdminModuleDashboard
      isDark={isDark}
      lang={lang}
      title={lang === 'bn' ? 'কর্মী মডিউল ড্যাশবোর্ড' : 'Employee Module Dashboard'}
      description={lang === 'bn' ? 'একজন Admin-এর অধীনে শিক্ষক, ম্যানেজার, মার্কেটিং অফিসার ও অ্যাকাউন্টেন্টদের অ্যাক্সেস পরিচালনা করুন।' : 'Manage teacher, manager, marketing officer and accountant access under the single Admin account.'}
      stats={[
        { label: lang === 'bn' ? 'শিক্ষক' : 'Teachers', value: analyticsSummary?.teacherCount ?? 0, detail: lang === 'bn' ? 'শিক্ষক অ্যাকাউন্ট' : 'Teacher accounts' },
        { label: lang === 'bn' ? 'কর্মচারী' : 'Employees', value: analyticsSummary?.employeeCount ?? 0, detail: lang === 'bn' ? 'কর্মচারী অ্যাকাউন্ট' : 'Employee accounts' },
        { label: lang === 'bn' ? 'শাখা ম্যানেজার' : 'Branch managers', value: employeeSnapshot.branchManagerTotal ?? branchManagerCount ?? '—', detail: employeeSnapshot.error ? (lang === 'bn' ? 'তথ্য লোড হয়নি — আবার চেষ্টা করুন' : 'Could not load — retry') : (lang === 'bn' ? 'সার্ভার থেকে পাওয়া মোট ম্যানেজার' : 'Server-reported branch manager total') },
        { label: lang === 'bn' ? 'ক্যাম্পাস / শাখা' : 'Campuses / branches', value: campuses.length, detail: lang === 'bn' ? 'প্রতিষ্ঠানের শাখা' : 'Institution branches' },
      ]}
      actions={[
        { label: lang === 'bn' ? 'কর্মচারী ও অনুমতি' : 'Employees & permissions', onClick: () => onSelectTab('employees') },
        { label: lang === 'bn' ? 'শিক্ষক' : 'Teachers', onClick: () => onSelectTab('teachers') },
        { label: lang === 'bn' ? 'শাখা' : 'Branches', onClick: () => onSelectTab('branches') },
      ]}
      >
        <section className={`rounded-2xl border p-4 ${panelCls}`}><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-black">{lang==='bn'?'কর্মী সারাংশ':'Staff overview'}</h3><button type="button" onClick={()=>setEmployeeRetryKey((key)=>key+1)} className="rounded-lg border border-orange-400/30 px-2.5 py-1.5 text-[10px] font-bold text-orange-600">{lang==='bn'?'আবার চেষ্টা':'Retry'}</button></div><div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang==='bn'?'যাচাই অপেক্ষমাণ শিক্ষক (প্রথম ১০০)':'Pending teacher verification (first 100)'}</p><strong className="text-xl text-orange-500">{employeeSnapshot.loading?'…':employeeSnapshot.pendingTeachers}</strong></div><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang==='bn'?'সক্রিয় কর্মী':'Active employees'}</p><strong className="text-xl text-emerald-600">{employeeSnapshot.loading?'…':employeeSnapshot.activeEmployees}</strong></div><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang==='bn'?'নিষ্ক্রিয় কর্মী':'Inactive employees'}</p><strong className="text-xl text-rose-600">{employeeSnapshot.loading?'…':employeeSnapshot.inactiveEmployees}</strong></div><div className="rounded-xl bg-slate-500/5 p-3"><p className={`text-[10px] ${mutedText}`}>{lang==='bn'?'শাখা ম্যানেজার':'Branch managers'}</p><strong className="text-xl text-orange-500">{employeeSnapshot.branchManagerTotal ?? branchManagerCount ?? '—'}</strong></div></div>{employeeSnapshot.error && <p className="mt-2 text-xs text-rose-500">{employeeSnapshot.error}</p>}<div className="mt-3 space-y-1">{employeeSnapshot.roleCounts.slice(0,4).map(item=><div key={item.role} className="flex justify-between border-b border-slate-500/10 py-1.5 text-xs"><span>{item.role}</span><strong>{item.count}</strong></div>)}</div></section>
        <section className={`rounded-2xl border p-4 ${panelCls}`}><h3 className="mb-3 text-sm font-black">{lang==='bn'?'কর্মী ব্যবস্থাপনা':'Staff management'}</h3><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>onSelectTab('employees')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang==='bn'?'রোল ও অনুমতি':'Roles & permissions'}</button><button type="button" onClick={()=>onSelectTab('guardians')} className="rounded-lg border border-orange-400/30 px-3 py-2 text-xs font-bold">{lang==='bn'?'অভিভাবক':'Guardians'}</button></div></section>
      </AdminModuleDashboard>;
  }

  if (tab === 'support') return <SupportTicketsPanel mode="admin" lang={lang} onNotify={onNotify} />;

  if (tab === 'analytics') {
    const studentCount = analyticsSummary?.studentCount ?? 0;
    const teacherCount = analyticsSummary?.teacherCount ?? 0;
      const trendMonths = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - (5 - index));
      return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` };
    });
    const countByMonth = (items: Array<{ createdAt?: string }>) => trendMonths.map(({ key }) =>
      items.filter((item) => item.createdAt?.slice(0, 7) === key).length
    );
    const studentTrend = analyticsSummary?.userRegistrationsByMonth?.map((item) => item.studentCount)
      ?? trendMonths.map(() => 0);
    const teacherTrend = analyticsSummary?.userRegistrationsByMonth?.map((item) => item.teacherCount)
      ?? trendMonths.map(() => 0);
    const courseTrend = countByMonth(courses.filter((course) => course.published && !course.trashed && !isStoreProductCategory(course.category)));
    const revenueTrend = analyticsSummary?.verifiedRevenueByMonth?.map((item) => item.revenueBdt)
      ?? trendMonths.map(() => 0);
    const trendLabel = (values: number[]) => {
      const previous = values[values.length - 2] || 0;
      const current = values[values.length - 1] || 0;
      if (previous === 0) return current > 0 ? (lang === 'bn' ? 'নতুন কার্যক্রম' : 'New activity') : (lang === 'bn' ? 'তথ্য নেই' : 'No activity');
      const change = Math.round(((current - previous) / previous) * 100);
      return `${change > 0 ? '+' : ''}${change}% ${lang === 'bn' ? 'গত মাসের তুলনায়' : 'vs last month'}`;
    };
    const sparklinePoints = (values: number[]) => {
      const max = Math.max(1, ...values);
      return values.map((value, index) => `${index * 24 + 2},${27 - (value / max) * 23}`).join(' ');
    };
    const statCards = [
      { id: 'students' as AdminTab, label: lang === 'bn' ? 'মোট শিক্ষার্থী' : 'Total Students', value: studentCount.toLocaleString(), hint: lang === 'bn' ? 'নিবন্ধিত শিক্ষার্থী' : 'Total registered students', trend: trendLabel(studentTrend), points: sparklinePoints(studentTrend), icon: <Users className="w-6 h-6" /> },
      { id: 'teachers' as AdminTab, label: lang === 'bn' ? 'মোট শিক্ষক' : 'Total Teachers', value: teacherCount.toLocaleString(), hint: lang === 'bn' ? 'সক্রিয় শিক্ষক' : 'Active teachers', trend: trendLabel(teacherTrend), points: sparklinePoints(teacherTrend), icon: <GraduationCap className="w-6 h-6" /> },
      { id: 'courses' as AdminTab, label: lang === 'bn' ? 'মোট কোর্স' : 'Total Courses', value: (analyticsSummary?.publishedCoursesCount ?? analytics.publishedCoursesCount).toLocaleString(), hint: lang === 'bn' ? 'প্রকাশিত কোর্স' : 'Published learning programmes', trend: trendLabel(courseTrend), points: sparklinePoints(courseTrend), icon: <BookOpen className="w-6 h-6" /> },
      { id: 'finance' as AdminTab, label: lang === 'bn' ? 'মোট আয়' : 'Total Revenue', value: formatLocalizedBdt(analyticsSummary?.verifiedRevenueBdt ?? 0, lang), hint: lang === 'bn' ? 'যাচাইকৃত পেমেন্ট' : 'Verified payments only', trend: trendLabel(revenueTrend), points: sparklinePoints(revenueTrend), icon: <Wallet className="w-6 h-6" /> },
    ];
    return (
      <div className="w-full min-w-0 space-y-4" data-testid="admin-analytics-dashboard">
        <section className="aec-admin-reference-hero relative isolate overflow-hidden rounded-3xl border border-orange-300/35 bg-gradient-to-r from-[#06122d] via-[#102b59] to-[#030c1f] p-0 shadow-2xl shadow-blue-950/35 backdrop-blur-xl">
          <div className="aec-admin-orb pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-orange-400/20 blur-3xl" />
          <div className="aec-admin-orb aec-admin-orb-blue pointer-events-none absolute bottom-0 left-1/3 h-40 w-72 rounded-full bg-blue-400/25 blur-3xl" />
          <div className="aec-admin-hero-layout relative grid min-h-[190px] items-center gap-3 px-4 py-4 sm:px-5 md:grid-cols-12 lg:gap-2 lg:px-0 lg:py-0">
            <div className="relative z-10 px-2 py-3 sm:px-4 md:col-span-5 lg:pl-7">
              <p className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-orange-200">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,.95)]" />
                Alom's English Center · LMS
              </p>
              <h2 className="mt-2 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl"><span className="aec-admin-wave-hand mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/25 bg-amber-400/10 align-middle text-2xl shadow-[0_0_24px_rgba(251,191,36,.2)]" aria-hidden="true">👋</span>
                {lang === 'bn' ? 'স্বাগতম, অ্যাডমিন!' : 'Welcome Back,'}
                <span className="mt-1 block text-3xl font-black text-[#FF9A18] sm:text-4xl">{currentAdminName || 'Admin'}!</span>
              </h2>
              <p className="mt-2 text-xs font-semibold text-blue-100 sm:text-sm">
                {lang === 'bn' ? 'আপনার ইংরেজি শিক্ষা কেন্দ্র পরিচালনা করুন।' : 'Manage your English Center with excellence.'}
              </p>
            </div>
            <div className="relative z-10 mx-auto w-full max-w-[270px] md:col-span-3">
              <LuxuryDhakaClock now={clockNow} lang={lang} />
              <p className={`mt-2 inline-flex items-center gap-1.5 text-[10px] font-bold ${systemHealth?.ok ? 'text-emerald-300' : systemHealthError ? 'text-rose-300' : 'text-amber-200'}`}><i className={`h-2 w-2 rounded-full ${systemHealth?.ok ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.95)]' : systemHealthError ? 'bg-rose-400' : 'bg-amber-300 animate-pulse'}`} />{systemHealth?.ok ? (lang === 'bn' ? 'সিস্টেম অনলাইন' : 'Live Online') : systemHealthError ? (lang === 'bn' ? 'সার্ভার স্ট্যাটাস পাওয়া যায়নি' : 'Server status unavailable') : (lang === 'bn' ? 'সার্ভার পরীক্ষা হচ্ছে…' : 'Checking server…')}</p>
            </div>
            <div className="aec-admin-hero-photo relative h-36 self-stretch overflow-hidden rounded-xl sm:h-44 md:col-span-4 lg:h-full lg:rounded-none">
              <img src={adminHeroImage || adminHeroArtwork} alt={lang === 'bn' ? 'Alom’s English Center ভবন' : "Alom's English Center campus"} className="aec-admin-building h-full w-full object-cover object-center" loading="eager" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06122d]/45 via-transparent to-transparent" />
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Institute statistics">
          {statCards.map((card, index) => {
            const cardTones = ['blue', 'green', 'purple', 'orange'];
            return (
              <Tilt3DCard key={card.label} className="h-full" maxTilt={9}>
                <button
                type="button"
                onClick={() => onSelectTab(card.id)}
                aria-label={`${card.label}: ${card.value}. ${lang === 'bn' ? 'বিস্তারিত দেখুন' : 'Open details'}`}
                data-tone={cardTones[index]}
                className={`aec-admin-stat-card aec-admin-stat-card--${cardTones[index]} animate-fade-up relative isolate h-full w-full overflow-hidden rounded-2xl border border-white/35 p-5 text-left text-white shadow-xl transition hover:-translate-y-1 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300`} style={{ animationDelay: `${index * 75}ms` }}
              >
                <div className="aec-admin-stat-wave" aria-hidden="true" />
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white shadow-[0_0_24px_rgba(255,255,255,.24)]">{card.icon}</span>
                  <span className="text-[10px] font-extrabold tracking-wide text-white/80">{lang === 'bn' ? 'AEC LMS' : 'LIVE OVERVIEW'}</span>
                </div>
                <p className="relative z-10 mt-3 text-3xl font-black tabular-nums drop-shadow-sm sm:text-4xl">{card.value}</p>
                <p className="relative z-10 mt-1 text-sm font-extrabold text-white">{card.label}</p>
                <div className="relative z-10 mt-2 flex items-end justify-between gap-2">
                  <div><p className="text-[10px] font-semibold text-white/75">{card.hint}</p><p className="mt-1 text-[10px] font-bold text-white/90">{card.trend}</p></div>
                  <svg viewBox="0 0 124 30" role="img" aria-label={lang === 'bn' ? 'গত ছয় মাসের প্রবণতা' : 'Six-month activity sparkline'} className="h-8 w-24 shrink-0 overflow-visible"><polyline points={card.points} fill="none" stroke="rgba(255,255,255,.95)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <span className="absolute right-3 top-3 text-sm text-white/80" aria-hidden="true">↗</span>
                </button>
              </Tilt3DCard>
            );
          })}
        </section>

        <AdminVisitorAnalyticsSummary lang={lang} panelCls={panelCls} mutedText={mutedText} onDetails={() => onSelectTab('visitor-analytics')} />

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-5"><AdminAnalyticsOverviewPanel lang={lang} panelCls={panelCls} mutedText={mutedText} /></div>
          <div className={`aec-admin-glass-panel glow-panel min-w-0 rounded-2xl p-5 sm:p-6 ${panelCls} xl:col-span-4`}>
            <div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold">{lang === 'bn' ? 'কোর্সের বিভাগ' : 'Course Distribution'}</h3><p className={`mt-1 text-[10px] ${mutedText}`}>{lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী প্রকাশিত কোর্স' : 'Published courses by category'}</p></div><span className="font-mono text-[9px] tracking-wider text-cyan-300">LIVE TRACKS</span></div>
            <CourseDistributionDonut courses={courses} lang={lang} isDark={isDark} />
          </div>

          <div className={`aec-admin-glass-panel glow-panel min-w-0 rounded-2xl p-5 sm:p-6 ${panelCls} xl:col-span-3`}>
            <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-extrabold">{lang === 'bn' ? 'সাম্প্রতিক কার্যক্রম' : 'Recent Activities'}</h3><button type="button" onClick={() => onSelectTab('audit-logs')} className="text-[10px] font-bold text-blue-400">{lang === 'bn' ? 'সব দেখুন' : 'View All'} →</button></div>
            <div className="space-y-3">
              {logs.slice(0, 5).map((log, index) => <div key={log.id} className="flex gap-2.5 border-b border-white/10 pb-2 last:border-0"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${['bg-emerald-500','bg-blue-500','bg-violet-500','bg-orange-500','bg-cyan-500'][index]}`}><Activity className="h-3.5 w-3.5 text-white" /></span><div className="min-w-0"><p className="text-[10px] font-bold">{log.summary}</p><p className={`mt-0.5 truncate text-[9px] ${mutedText}`}>{log.actorEmail}</p></div></div>)}
              {logs.length === 0 && <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'সাম্প্রতিক কোনো কার্যক্রম নেই।' : 'No recent activities recorded.'}</p>}
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" aria-label="Quick actions">
          {[
            { id: 'courses' as AdminTab, label: lang === 'bn' ? 'কোর্স যোগ' : 'Add Course', detail: lang === 'bn' ? 'নতুন কোর্স তৈরি' : 'Create new course', icon: <BookOpen className="h-5 w-5" />, tone: 'blue' },
            { id: 'students' as AdminTab, label: lang === 'bn' ? 'শিক্ষার্থী যোগ' : 'Add Student', detail: lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'Register new student', icon: <Users className="h-5 w-5" />, tone: 'green' },
            { id: 'live-classes' as AdminTab, label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Start Live Class', detail: lang === 'bn' ? 'ক্লাস শুরু করুন' : 'Go live now', icon: <Activity className="h-5 w-5" />, tone: 'purple' },
            { id: 'exams' as AdminTab, label: lang === 'bn' ? 'পরীক্ষা তৈরি' : 'Create Exam', detail: lang === 'bn' ? 'নতুন পরীক্ষা' : 'Build new exam', icon: <ClipboardList className="h-5 w-5" />, tone: 'orange' },
            { id: 'analytics' as AdminTab, label: lang === 'bn' ? 'রিপোর্ট দেখুন' : 'View Reports', detail: lang === 'bn' ? 'অ্যানালিটিক্স দেখুন' : 'Check analytics', icon: <BarChart3 className="h-5 w-5" />, tone: 'cyan' },
          ].map((action) => (
            <Tilt3DCard key={action.id} maxTilt={10} className="h-full"><button type="button" onClick={() => { if (action.id === 'students') { setAddStudentOpen(true); onSelectTab('students'); } else { onSelectTab(action.id); } }} className={`aec-admin-quick-action aec-admin-quick-action--${action.tone} flex min-h-[68px] items-center gap-3 rounded-xl border border-white/20 px-3 py-2 text-left text-white shadow-lg transition hover:-translate-y-1`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-[0_0_18px_rgba(255,255,255,.18)]">{action.icon}</span>
              <span className="min-w-0"><span className="block truncate text-xs font-black">{action.label}</span><span className="mt-0.5 block truncate text-[9px] text-white/75">{action.detail}</span></span>
            </button></Tilt3DCard>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className={`aec-admin-glass-panel rounded-2xl p-5 ${panelCls} xl:col-span-6`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-extrabold">{lang === 'bn' ? 'জনপ্রিয় কোর্স' : 'Top Courses'}</h3><button type="button" onClick={() => onSelectTab('courses')} className="text-[10px] font-bold text-cyan-300">View All →</button></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {[...courses].filter((course) => course.published && !course.trashed && !isStoreProductCategory(course.category)).sort((left, right) => (right.enrolledCount || 0) - (left.enrolledCount || 0)).slice(0, 6).map((course, index) => (
                <button key={course.id} type="button" onClick={() => onSelectTab('courses')} className="aec-admin-course-tile min-w-0 overflow-hidden rounded-xl border border-blue-300/20 bg-white/5 text-left transition hover:-translate-y-0.5 hover:border-cyan-300/60 hover:shadow-[0_0_18px_rgba(34,211,238,.22)]">
                  <div className="relative aspect-[4/3] overflow-hidden bg-blue-950/60">
                    {course.thumbnailUrl ? <img src={course.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full items-center justify-center"><BookOpen className="h-7 w-7 text-cyan-300" /></div>}
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-gradient-to-r from-orange-400 to-amber-500 px-1.5 py-0.5 text-[9px] font-black text-white">#{index + 1}</span>
                  </div>
                  <div className="p-2"><p className="truncate text-[10px] font-extrabold">{course.title}</p><p className="mt-1 text-[9px] text-emerald-300">{(course.enrolledCount || 0).toLocaleString()} {lang === 'bn' ? 'শিক্ষার্থী' : 'Students'}</p></div>
                </button>
              ))}
            </div>
            {courses.filter((course) => course.published && !course.trashed && !isStoreProductCategory(course.category)).length === 0 && <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'প্রকাশিত কোর্স নেই।' : 'No published courses yet.'}</p>}
          </div>

          <div className={`aec-admin-glass-panel rounded-2xl p-5 ${panelCls} xl:col-span-3`}>
            <h3 className="mb-3 text-sm font-extrabold">{lang === 'bn' ? 'সিস্টেমের অবস্থা' : 'System Health'}</h3>
            <div className="mb-4 flex items-center gap-3">
              <div role="img" aria-label={systemHealth?.ok ? (lang === 'bn' ? 'সার্ভার স্বাস্থ্য পরীক্ষা সফল' : 'Server health check passed') : systemHealthError ? (lang === 'bn' ? 'সার্ভার স্বাস্থ্য পরীক্ষা ব্যর্থ' : 'Server health check failed') : (lang === 'bn' ? 'সার্ভার পরীক্ষা চলছে' : 'Checking server health')} className="aec-admin-health-gauge relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg viewBox="0 0 112 112" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true"><defs><linearGradient id="aec-health-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#22D3EE" /><stop offset="100%" stopColor="#34D399" /></linearGradient></defs><circle cx="56" cy="56" r="46" fill="none" stroke="rgba(148,163,184,.18)" strokeWidth="10" /><circle cx="56" cy="56" r="46" fill="none" stroke={systemHealth?.ok ? 'url(#aec-health-ring)' : '#F59E0B'} strokeWidth="10" strokeLinecap="round" strokeDasharray={systemHealth?.ok ? '289 289' : systemHealthError ? '72 289' : '0 289'} /></svg>
                <span className={`relative text-center text-lg font-black ${systemHealth?.ok ? 'text-emerald-300' : systemHealthError ? 'text-amber-300' : 'text-slate-300'}`}>{systemHealth?.ok ? 'OK' : systemHealthError ? '!' : '…'}<small className="block text-[8px] font-bold uppercase tracking-wider text-slate-400">API CHECK</small></span>
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-[10px] font-semibold">
                <p className={systemHealth?.ok ? 'text-emerald-300' : 'text-amber-300'}>Server: {systemHealth?.ok ? 'Online' : systemHealthError ? 'Check failed' : 'Checking'}</p>
                <p className="text-cyan-200">Database: {systemHealth?.ok ? systemHealth.dbClient : 'Unconfirmed'}</p>
                <p className={backupStatusError ? 'text-amber-300' : backupStatus?.backups?.length ? 'text-emerald-300' : 'text-amber-300'}>
                  Backup: {backupStatusError
                    ? (lang === 'bn' ? 'অবস্থা পাওয়া যায়নি' : 'Status unavailable')
                    : !backupStatus
                      ? (lang === 'bn' ? 'যাচাই হচ্ছে…' : 'Checking…')
                      : backupStatus.backups.length
                        ? (lang === 'bn' ? `সর্বশেষ: ${new Date(backupStatus.backups[0].createdAt).toLocaleDateString('bn-BD')}` : `Latest: ${new Date(backupStatus.backups[0].createdAt).toLocaleDateString()}`)
                        : (lang === 'bn' ? 'কোনো ব্যাকআপ নেই' : 'No backup found')}
                </p>
                <p className="text-violet-200">
                  Security: {lang === 'bn' ? `অডিট রেকর্ড: ${logs.length}` : `Audit entries: ${logs.length}`}
                </p>
              </div>
            </div>
            <div className="aec-admin-equalizer mb-3" aria-hidden="true">{Array.from({ length: 20 }, (_, index) => <i key={index} style={{ animationDelay: `${(index % 6) * 0.18}s`, height: `${8 + ((index * 7) % 18)}px` }} />)}</div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onSelectTab('updates')} className="rounded-lg border border-cyan-300/25 bg-cyan-400/10 px-2 py-2 text-[10px] font-bold text-cyan-200 hover:bg-cyan-400/20">{lang === 'bn' ? 'ব্যাকআপ খুলুন →' : 'Backup & Restore →'}</button>
              <button type="button" onClick={() => onSelectTab('audit-logs')} className="rounded-lg border border-violet-300/25 bg-violet-400/10 px-2 py-2 text-[10px] font-bold text-violet-200 hover:bg-violet-400/20">{lang === 'bn' ? 'অডিট লগ খুলুন →' : 'Audit Logs →'}</button>
            </div>
          </div>

          <div className={`aec-admin-glass-panel rounded-2xl p-5 ${panelCls} xl:col-span-3`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-extrabold">{lang === 'bn' ? 'আসন্ন ক্লাস' : 'Upcoming Classes'}</h3><button type="button" onClick={() => onSelectTab('live-classes')} className="text-[10px] font-bold text-cyan-300">View All →</button></div>
            <div className="space-y-3">
              {(() => {
                const upcomingClasses = [...liveClasses].filter((item) => {
                  const scheduledTime = Date.parse(item.scheduledIso);
                  return !item.trashed && Number.isFinite(scheduledTime) && scheduledTime >= Date.now();
                }).sort((left, right) => Date.parse(left.scheduledIso) - Date.parse(right.scheduledIso)).slice(0, 3);
                return upcomingClasses.length ? upcomingClasses.map((item) => <div key={item.id} className="flex items-center gap-2 rounded-xl border border-blue-300/15 bg-blue-950/40 p-2.5"><span className="rounded-lg bg-blue-500/20 px-2 py-2 text-center text-[9px] font-black text-cyan-200">{new Date(item.scheduledIso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'short', day: 'numeric' })}</span><div className="min-w-0 flex-1"><p className="truncate text-[10px] font-extrabold text-white">{item.title}</p><p className="truncate text-[9px] text-blue-100/65">{item.instructorName} · {item.scheduledAtLabel}</p></div><span className="rounded-full bg-emerald-400/15 px-2 py-1 text-[9px] font-bold text-emerald-300">{item.seatsBooked}/{item.seatsTotal}</span><button type="button" onClick={() => onSelectTab('live-classes')} className="shrink-0 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-2 py-1.5 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20">{lang === 'bn' ? 'ম্যানেজ' : 'Manage'}</button></div>) : <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'কোনো আসন্ন ক্লাস নির্ধারিত নেই।' : 'No upcoming classes scheduled.'}</p>;
              })()}
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (tab === 'courses' || tab === 'store' || tab === 'trash') {
    const visibleCourses = tab === 'courses' ? courseDirectory : courses.filter((c) => {
      const belongsToTab = tab === 'trash' ? true : isStoreProductCategory(c.category);
      const matchesSearch = !q || c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q) || c.instructorName.toLowerCase().includes(q);
      const matchesStatus = tab === 'trash' ? Boolean(c.trashed) : courseStatusFilter === 'all' || (courseStatusFilter === 'trash' ? Boolean(c.trashed) : !c.trashed && (courseStatusFilter === 'published' ? c.published : !c.published));
      const matchesCategory = courseCategoryFilter === 'all' || c.category === courseCategoryFilter;
      return belongsToTab && matchesSearch && matchesStatus && matchesCategory;
    }).sort((a, b) => courseSort === 'price' ? a.priceBdt - b.priceBdt : courseSort === 'newest' ? String(b.createdAt || '').localeCompare(String(a.createdAt || '')) : (b.enrolledCount || 0) - (a.enrolledCount || 0));
    const activeCourses = courses.filter((c) => !c.trashed && (tab === 'store' ? isStoreProductCategory(c.category) : !isStoreProductCategory(c.category)));
    const publishedCount = tab === 'courses'
      ? (courseStats?.publishedCount ?? activeCourses.filter((c) => c.published).length)
      : activeCourses.filter((c) => c.published).length;
    const draftCount = tab === 'courses'
      ? (courseStats?.draftCount ?? activeCourses.filter((c) => !c.published).length)
      : activeCourses.filter((c) => !c.published).length;
        return (
      <div className="space-y-5" data-testid={tab === 'store' ? 'admin-store-workspace' : 'admin-course-workspace'}>
        <section className="overflow-hidden rounded-2xl border border-slate-700/30 bg-gradient-to-br from-[#101a32] via-[#142342] to-[#1c2d4d] p-5 text-white shadow-xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-orange-300/25 bg-orange-400/15 text-orange-300"><BookOpen className="h-6 w-6" /></div>
              <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-200/80">{tab === 'store' ? 'AEC DIGITAL STORE' : 'AEC LEARNING MANAGEMENT'}</p><h2 className="mt-1 text-xl font-black sm:text-2xl">{tab === 'store' ? 'Book Store Management' : 'Course Management'}</h2><p className="mt-1 text-xs text-slate-300">{tab === 'store' ? 'Manage books, digital resources and inventory.' : 'Create, organize and publish your learning programmes.'}</p></div>
            </div>
            <button type="button" onClick={() => { setCourseForm((current) => ({ ...current, id: '' })); setCourseEditorOpen((open) => !open); }} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-orange-950/30 transition hover:bg-orange-400"><Plus className="h-4 w-4" />{courseEditorOpen ? 'Close Editor' : tab === 'store' ? 'Add New Book' : 'Create New Course'}</button>
          </div>
        </section>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: 'Total Courses', value: tab === 'courses' ? (courseStats?.totalCourses ?? activeCourses.length) : activeCourses.length, note: 'Active catalogue', icon: <BookOpen className="h-4 w-4" />, tone: 'text-sky-600 bg-sky-500/10' },
            { label: 'Published', value: publishedCount, note: 'Visible to learners', icon: <Globe className="h-4 w-4" />, tone: 'text-emerald-600 bg-emerald-500/10' },
            { label: 'Drafts', value: draftCount, note: 'Not yet published', icon: <ClipboardList className="h-4 w-4" />, tone: 'text-amber-600 bg-amber-500/10' },
            { label: 'Total Enrollments', value: enrollments.filter((item) => activeCourses.some((course) => course.id === item.courseId) && ['active','completed'].includes(item.status || 'active')).length, note: 'Active and completed', icon: <Users className="h-4 w-4" />, tone: 'text-violet-600 bg-violet-500/10' },
          ].map((metric) => <article key={metric.label} className={`rounded-2xl border p-3 shadow-sm sm:p-4 ${isDark ? 'border-white/10 bg-slate-900/65' : 'border-slate-200 bg-white'}`}><div className="flex items-center justify-between gap-2"><span className={`text-[11px] font-semibold ${mutedText}`}>{metric.label}</span><span className={`rounded-xl p-2 ${metric.tone}`}>{metric.icon}</span></div><p className={`mt-2 text-2xl font-black tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{metric.value.toLocaleString('en-US')}</p></article>)}
        </div>
        <section className={`space-y-3 rounded-2xl border p-3 ${isDark ? 'border-white/10 bg-slate-900/45' : 'border-slate-200 bg-white'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{tab === 'store' ? 'Catalogue' : 'All Courses'} <span className="ml-1 text-xs font-semibold text-slate-500">{tab === 'courses' ? courseDirectoryTotal : visibleCourses.length}</span></h3><p className={`mt-1 text-[10px] ${mutedText}`}>Search, filter and sort your catalogue.</p></div><div className="flex items-center gap-1 rounded-xl border border-slate-500/20 p-1"><button type="button" onClick={() => setCourseView('table')} aria-pressed={courseView === 'table'} className={`rounded-lg p-2 ${courseView === 'table' ? 'bg-orange-500 text-white' : mutedText}`} title="Table view"><List className="h-4 w-4"/></button><button type="button" onClick={() => setCourseView('grid')} aria-pressed={courseView === 'grid'} className={`rounded-lg p-2 ${courseView === 'grid' ? 'bg-orange-500 text-white' : mutedText}`} title="Grid view"><LayoutGrid className="h-4 w-4"/></button></div></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_repeat(3,minmax(130px,1fr))]">
            <label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input aria-label="Search courses" value={searchQuery} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search course, category, instructor..." className={`h-10 w-full rounded-xl border pl-9 pr-3 text-xs ${inputCls}`}/></label>
            <select aria-label="Filter courses by category" value={courseCategoryFilter} onChange={(event) => setCourseCategoryFilter(event.target.value)} className={`h-10 rounded-xl border px-3 text-xs ${inputCls}`}><option value="all">All categories</option>{(tab === 'courses' ? courseDirectoryCategories : [...new Set(activeCourses.map((course) => course.category))]).sort().map((category) => <option key={category} value={category}>{category}</option>)}</select>
            <select aria-label="Filter courses by status" value={courseStatusFilter} onChange={(event) => setCourseStatusFilter(event.target.value as typeof courseStatusFilter)} className={`h-10 rounded-xl border px-3 text-xs ${inputCls}`}><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="trash">Trash</option></select>
            <select aria-label="Sort courses" value={courseSort} onChange={(event) => setCourseSort(event.target.value as typeof courseSort)} className={`h-10 rounded-xl border px-3 text-xs ${inputCls}`}><option value="enrolled">Most Enrolled</option><option value="price">Price: Low to High</option><option value="newest">Newest</option></select>
          </div>
        </section>
        {courseEditorOpen && <form onSubmit={handleSaveCourse} className={`rounded-2xl p-6 space-y-4 text-xs ${panelCls}`}>
          <h3 className="text-base font-extrabold inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>{courseForm.id ? `Edit ${tab === 'store' ? 'Book' : 'Course'} (${courseForm.id})` : tab === 'store' ? 'Add a Book / PDF' : 'Create New Course'}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tab === 'store' ? 'Book Title (EN) *' : 'Course Title (EN) *'}</label>
              <input
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tab === 'store' ? 'Book Title (BN)' : 'Course Title (BN)'}</label>
              <input
                value={courseForm.titleBn}
                onChange={(e) => setCourseForm({ ...courseForm, titleBn: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Category *</label>
              <select
                value={courseForm.category}
                onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {[...new Set([
                  ...COURSE_CATEGORIES,
                  ...categories.filter((category) => category.active !== false).map((category) => category.slug),
                  'Admission',
                  'Job Preparation',
                  ...STORE_PRODUCT_CATEGORIES,
                ])].map((categoryValue) => {
                  const category = categories.find((item) => item.slug === categoryValue);
                  return (
                    <option key={categoryValue} value={categoryValue}>
                      {category ? (lang === 'bn' ? category.nameBn : category.nameEn) : categoryValue}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Level</label>
              <select
                value={courseForm.level}
                onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value as CourseLevel })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {COURSE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">{tab === 'store' ? 'Short Description *' : 'Subtitle / Summary *'}</label>
              <input
                required
                value={courseForm.subtitle}
                onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Price (BDT) *</label>
              <input
                type="number"
                min={0}
                value={courseForm.priceBdt}
                onChange={(e) => setCourseForm({ ...courseForm, priceBdt: Number(e.target.value) })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tab === 'store' ? 'Author / Publisher *' : 'Instructor Name *'}</label>
              <input
                required
                value={courseForm.instructorName}
                onChange={(e) => setCourseForm({ ...courseForm, instructorName: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Original Price (BDT)</label>
              <input
                type="number"
                min={0}
                value={courseForm.originalPriceBdt}
                onChange={(e) => setCourseForm({ ...courseForm, originalPriceBdt: Number(e.target.value) })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            {tab === 'store' && (
              <>
                <div>
                  <label className="block font-semibold mb-1">Opening Stock Quantity</label>
                  {courseForm.id ? (
                    <p className={`rounded-lg border px-3 py-2 text-xs ${subPanelCls}`}>Stock is managed with the Stock In / Stock Out controls below. Current quantity: {courses.find((item) => item.id === courseForm.id)?.stockQuantity ?? 'Not initialized'}.</p>
                  ) : (
                    <input type="number" min={0} step={1} value={courseForm.stockQuantity} onChange={(e) => setCourseForm({ ...courseForm, stockQuantity: Math.max(0, Math.floor(Number(e.target.value))) })} className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} />
                  )}
                  <p className={`mt-1 text-[10px] ${mutedText}`}>Enter the actual physical quantity when creating a new product. Existing stock is never overwritten by product edits.</p>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Low Stock Alert At</label>
                  <input type="number" min={0} step={1} value={courseForm.lowStockThreshold} onChange={(e) => setCourseForm({ ...courseForm, lowStockThreshold: Math.max(0, Math.floor(Number(e.target.value))) })} className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} />
                </div>
              </>
            )}
          </div>

          {tab !== 'store' && <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <label className="block font-semibold">Full Course Description
              <textarea rows={5} value={courseForm.description} onChange={(event) => setCourseForm({ ...courseForm, description: event.target.value })} placeholder="Describe the course, teaching approach and included resources..." className={`mt-1 w-full p-3 rounded-lg border ${inputCls}`} />
            </label>
            <div className="space-y-3">
              <label className="block font-semibold">Learning Outcomes (one per line)
                <textarea rows={3} value={courseForm.learningOutcomes.join('\n')} onChange={(event) => setCourseForm({ ...courseForm, learningOutcomes: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} placeholder="What students will be able to do..." className={`mt-1 w-full p-3 rounded-lg border ${inputCls}`} />
              </label>
              <label className="block font-semibold">Requirements (one per line)
                <textarea rows={3} value={courseForm.requirements.join('\n')} onChange={(event) => setCourseForm({ ...courseForm, requirements: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} placeholder="What students need before starting..." className={`mt-1 w-full p-3 rounded-lg border ${inputCls}`} />
              </label>
              <label className="block font-semibold">Target Audience (one per line)
                <textarea rows={3} value={courseForm.targetAudience.join('\n')} onChange={(event) => setCourseForm({ ...courseForm, targetAudience: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} placeholder="Who should take this course..." className={`mt-1 w-full p-3 rounded-lg border ${inputCls}`} />
              </label>
            </div>
            <label className="block font-semibold">SEO Title
              <input maxLength={255} value={courseForm.seoTitle} onChange={(event) => setCourseForm({ ...courseForm, seoTitle: event.target.value })} placeholder="Search result title (defaults to course title)" className={`mt-1 w-full h-10 px-3 rounded-lg border ${inputCls}`} />
            </label>
            <label className="block font-semibold">SEO Description (max 320 characters)
              <textarea maxLength={320} rows={3} value={courseForm.seoDescription} onChange={(event) => setCourseForm({ ...courseForm, seoDescription: event.target.value })} placeholder="Search and social description..." className={`mt-1 w-full p-3 rounded-lg border ${inputCls}`} />
            </label>
          </div>}
          <ImagePickerField
            label={tab === 'store' ? 'Book Cover Image' : 'Course Thumbnail'}
            value={courseForm.thumbnailUrl}
            onChange={(url) => setCourseForm({ ...courseForm, thumbnailUrl: url })}
            isDark={isDark}
            folder={tab === 'store' ? 'book-store' : 'courses'}
          />

          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={courseForm.published}
                onChange={(e) => setCourseForm({ ...courseForm, published: e.target.checked })}
                className="accent-emerald-500"
              />
              <span>Published immediately on storefront</span>
            </label>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white font-extrabold cursor-pointer"
            >
              {tab === 'store' ? 'Save Book' : 'Save Course'}
            </button>
          </div>
        </form>}
        {courseView === 'table' ? (
          <div className={`overflow-x-auto rounded-2xl border ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
            <table className="w-full min-w-[850px] text-left">
              <thead className={isDark ? 'bg-slate-950/70 text-slate-400' : 'bg-slate-50 text-slate-500'}><tr className="text-[10px] uppercase tracking-wider"><th className="px-4 py-3">Course</th><th className="px-3 py-3">Students</th><th className="px-3 py-3">Price</th><th className="px-3 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-500/10">
                {visibleCourses.map((c) => {
                  const enrolled = enrollments.filter((item) => item.courseId === c.id && ['active','completed'].includes(item.status || 'active')).length || c.enrolledCount || 0;
                  return <tr key={c.id} className={isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/80'}>
                    <td className="px-4 py-3"><div className="flex min-w-0 items-center gap-3"><div className="h-[54px] w-24 shrink-0 overflow-hidden rounded-lg bg-slate-800/10">{c.thumbnailUrl ? <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy"/> : <div className="flex h-full items-center justify-center"><BookOpen className="h-5 w-5 text-slate-400"/></div>}</div><div className="min-w-0"><p className="max-w-[320px] truncate text-xs font-extrabold">{c.title}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{c.category} · {c.level}</p></div></div></td>
                    <td className="px-3 py-3 text-xs font-semibold tabular-nums">{enrolled.toLocaleString('en-US')}</td>
                    <td className="px-3 py-3"><p className="text-xs font-extrabold tabular-nums">{c.priceBdt > 0 ? `৳${c.priceBdt.toLocaleString('en-US')}` : 'Free'}</p>{c.originalPriceBdt > c.priceBdt && <p className={`mt-0.5 text-[10px] line-through tabular-nums ${mutedText}`}>৳{c.originalPriceBdt.toLocaleString('en-US')}</p>}</td>
                    <td className="px-3 py-3"><button type="button" disabled={Boolean(c.trashed)} onClick={async () => { try { await adminApi.saveAdminCourse({ ...c, published: !c.published }); onNotify(`${c.title} ${c.published ? 'moved to drafts' : 'published'}.`); await onReload(); } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to update course status.'); } }} className={`rounded-full px-2.5 py-1 text-[10px] font-bold disabled:opacity-40 ${c.published ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>{c.trashed ? 'Trashed' : c.published ? 'Published' : 'Draft'}</button></td>
                    <td className="px-4 py-3"><div className="flex items-center justify-end gap-1.5"><button type="button" onClick={() => { setCourseEditorOpen(true); setCourseForm({ id:c.id,title:c.title,titleBn:c.titleBn||'',subtitle:c.subtitle,description:c.description||'',learningOutcomes:c.learningOutcomes||[],requirements:c.requirements||[],targetAudience:c.targetAudience||[],seoTitle:c.seoTitle||'',seoDescription:c.seoDescription||'',category:c.category,level:c.level,instructorName:c.instructorName,priceBdt:c.priceBdt,originalPriceBdt:c.originalPriceBdt||c.priceBdt,stockQuantity:c.stockQuantity??0,lowStockThreshold:c.lowStockThreshold??5,durationLabel:c.durationLabel||'12 Weeks',thumbnailUrl:c.thumbnailUrl||'',published:c.published }); }} className="rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-[10px] font-bold text-sky-500">Edit</button><button type="button" onClick={() => { setLessonCourseId(c.id); onSelectTab('lessons'); }} className="rounded-lg bg-violet-500/15 px-2.5 py-1.5 text-[10px] font-bold text-violet-500">Lessons</button><div className="relative"><button type="button" aria-label={`More actions for ${c.title}`} aria-expanded={openCourseMenuId===c.id} onClick={() => setOpenCourseMenuId(openCourseMenuId===c.id ? null : c.id)} className="rounded-lg border border-slate-500/20 p-1.5"><MoreHorizontal className="h-4 w-4"/></button>{openCourseMenuId===c.id && <div className={`absolute right-0 top-9 z-30 w-48 rounded-xl border p-1.5 shadow-xl ${isDark ? 'border-white/15 bg-slate-950' : 'border-slate-200 bg-white'}`}><button type="button" onClick={() => { setOpenCourseMenuId(null); if(c.published) window.open(`/course/${encodeURIComponent(c.id)}`,'_blank','noopener,noreferrer'); else onNotify('Publish this course before opening its student preview.'); }} className="block w-full rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-500/10">Student Preview</button><button type="button" onClick={async () => { setOpenCourseMenuId(null); try { const copyId=`${sanitizeSlug(c.title)}-copy-${Date.now()}`; await adminApi.saveAdminCourse({ ...c, id:copyId, title:`${c.title} (Copy)`, published:false, trashed:false, enrolledCount:0 }); onNotify('Draft copy created.'); await onReload(); } catch(error) { onNotify(error instanceof Error ? error.message : 'Unable to duplicate course.'); } }} className="block w-full rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-500/10">Duplicate as Draft</button>{!c.trashed && <button type="button" onClick={async () => { setOpenCourseMenuId(null); try { await adminApi.saveAdminCourse({ ...c, published:false }); onNotify('Course unpublished.'); await onReload(); } catch(error) { onNotify(error instanceof Error ? error.message : 'Unable to unpublish course.'); } }} className="block w-full rounded-lg px-3 py-2 text-left text-[11px] hover:bg-slate-500/10">Unpublish</button>}<button type="button" onClick={async () => { setOpenCourseMenuId(null); if(enrolled>0 && !c.trashed) { onNotify(`This course has ${enrolled.toLocaleString('en-US')} enrolled students. Unpublish it first; direct trash is blocked for student safety.`); return; }  try { await adminApi.deleteAdminCourse(c.id,Boolean(c.trashed)); onNotify(c.trashed ? 'Course permanently deleted.' : 'Course moved to Trash.'); await onReload(); } catch(error) { onNotify(error instanceof Error ? error.message : 'Unable to move course to Trash.'); } }} className="block w-full rounded-lg px-3 py-2 text-left text-[11px] text-rose-500 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40">Move to Trash</button></div>}</div></div></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleCourses.map((c) => {
              const enrolled = enrollments.filter((item) => item.courseId === c.id && ['active','completed'].includes(item.status || 'active')).length || c.enrolledCount || 0;
              return <article key={c.id} className={`overflow-hidden rounded-2xl border shadow-sm ${isDark ? 'border-white/10 bg-slate-900/65' : 'border-slate-200 bg-white'}`}>
                <div className="relative aspect-video bg-slate-800/10">{c.thumbnailUrl ? <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy"/> : <div className="flex h-full items-center justify-center"><BookOpen className="h-8 w-8 text-slate-400"/></div>}<span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${c.published ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>{c.trashed ? 'Trashed' : c.published ? 'Published' : 'Draft'}</span></div>
                <div className="space-y-2 p-4"><h3 className="line-clamp-2 min-h-10 text-sm font-extrabold">{c.title}</h3><p className={`text-[11px] ${mutedText}`}>{c.category} · {c.level} · {enrolled.toLocaleString('en-US')} students</p><p className="text-sm font-black tabular-nums text-orange-500">{c.priceBdt > 0 ? `৳${c.priceBdt.toLocaleString('en-US')}` : 'Free'} {c.originalPriceBdt > c.priceBdt && <span className={`ml-2 text-[10px] font-medium line-through ${mutedText}`}>৳{c.originalPriceBdt.toLocaleString('en-US')}</span>}</p><div className="flex flex-wrap gap-2 border-t border-slate-500/10 pt-3"><button type="button" onClick={() => { setCourseEditorOpen(true); setCourseForm((current) => ({ ...current, id:c.id,title:c.title,titleBn:c.titleBn||'',subtitle:c.subtitle,description:c.description||'',category:c.category,level:c.level,instructorName:c.instructorName,priceBdt:c.priceBdt,originalPriceBdt:c.originalPriceBdt||c.priceBdt,thumbnailUrl:c.thumbnailUrl||'',published:c.published })); }} className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-[10px] font-bold text-sky-500">Edit Course</button><button type="button" onClick={() => { setLessonCourseId(c.id); onSelectTab('lessons'); }} className="rounded-lg bg-violet-500/15 px-3 py-1.5 text-[10px] font-bold text-violet-500">Lessons</button><button type="button" onClick={() => setOpenCourseMenuId(openCourseMenuId===c.id?null:c.id)} className="rounded-lg border border-slate-500/20 px-2 py-1.5"><MoreHorizontal className="h-4 w-4"/></button>{openCourseMenuId===c.id && <div className="flex flex-wrap gap-2"><button type="button" onClick={async () => { try { await adminApi.saveAdminCourse({ ...c, published:false }); onNotify('Course unpublished.'); await onReload(); } catch(error) { onNotify(error instanceof Error ? error.message : 'Unable to unpublish course.'); } setOpenCourseMenuId(null); }} className="text-[10px] font-bold text-amber-500">Unpublish</button><button type="button" onClick={async () => { if(enrolled>0){onNotify('Unpublish this course before moving it to Trash.');return;}  try { await adminApi.deleteAdminCourse(c.id,false); await onReload(); } catch(error){onNotify(error instanceof Error?error.message:'Unable to move course.');} setOpenCourseMenuId(null); }} className="text-[10px] font-bold text-rose-500 disabled:opacity-40">Move to Trash</button></div>}</div>
                </div>
              </article>;
            })}
          </div>
        )}
        {tab === 'courses' && <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-3 ${panelCls}`}>
          <p className={`text-xs ${mutedText}`}>{courseDirectoryLoading ? 'Loading courses…' : `Showing ${courseDirectory.length ? ((courseDirectoryPage - 1) * 25 + 1) : 0}–${Math.min(courseDirectoryPage * 25, courseDirectoryTotal)} of ${courseDirectoryTotal} courses`}</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={courseDirectoryLoading || courseDirectoryPage <= 1} onClick={() => setCourseDirectoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
            <span className={`text-xs tabular-nums ${mutedText}`}>Page {courseDirectoryPage} / {Math.max(1, courseDirectoryPages)}</span>
            <button type="button" disabled={courseDirectoryLoading || courseDirectoryPage >= courseDirectoryPages} onClick={() => setCourseDirectoryPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
          </div>
        </div>}
        {visibleCourses.length === 0 && <div className={`col-span-full rounded-2xl border border-dashed p-10 text-center ${mutedText}`}><BookOpen className="mx-auto mb-3 h-8 w-8 opacity-50" /><p className="text-sm font-bold">No matching {tab === 'store' ? 'books' : 'courses'} found</p><p className="mt-1 text-xs">Try another search or status filter, or create a new item.</p></div>}
        {tab === 'store' && <AdminStoreInventoryPanel courses={visibleCourses} adminApi={adminApi} onNotify={onNotify} onReload={onReload} />}
      </div>
    );
  }

  if (tab === 'audit-logs') {
    return (
      <section className={`rounded-2xl border p-5 sm:p-6 ${panelCls}`} data-testid="admin-audit-logs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-base font-extrabold">{lang === 'bn' ? 'অডিট লগ' : 'Audit Logs'}</h2><p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'অ্যাডমিন কার্যক্রমের রেকর্ড' : 'Recorded administrator activity'}</p></div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-[10px] font-bold tabular-nums">{auditLogTotal} {lang === 'bn' ? 'রেকর্ড' : 'records'}</span>
        </div>
        {auditLogError && <p role="alert" className="mb-3 rounded-lg border border-rose-300/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{auditLogError}</p>}
        {auditLogLoading ? <p className={`rounded-xl border border-dashed border-white/15 p-8 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading audit records…'}</p> : auditLogs.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400"><th className="px-3 py-3">{lang === 'bn' ? 'কার্যক্রম' : 'Activity'}</th><th className="px-3 py-3">{lang === 'bn' ? 'অ্যাক্টর' : 'Actor'}</th><th className="px-3 py-3">{lang === 'bn' ? 'সময়' : 'Time'}</th></tr></thead><tbody>{auditLogs.map((log) => <tr key={log.id} className="border-b border-white/5 last:border-0"><td className="px-3 py-3 font-semibold">{log.summary}</td><td className={`px-3 py-3 ${mutedText}`}>{log.actorEmail || '—'}</td><td className={`px-3 py-3 tabular-nums ${mutedText}`}>{log.createdAt || '—'}</td></tr>)}</tbody></table></div> : <p className={`rounded-xl border border-dashed border-white/15 p-8 text-center text-xs ${mutedText}`}>{lang === 'bn' ? 'এখনো কোনো অডিট রেকর্ড নেই।' : 'No audit records yet.'}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? `পৃষ্ঠা ${auditLogPage} / ${auditLogPages}` : `Page ${auditLogPage} of ${auditLogPages}`}</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={auditLogLoading || auditLogPage <= 1} onClick={() => setAuditLogPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">{lang === 'bn' ? 'আগের পৃষ্ঠা' : 'Previous'}</button>
            <button type="button" disabled={auditLogLoading || auditLogPage >= auditLogPages} onClick={() => setAuditLogPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">{lang === 'bn' ? 'পরের পৃষ্ঠা' : 'Next'}</button>
          </div>
        </div>
      </section>
    );
  }

  if (tab === 'finance') {
    const financeTotals = paymentHistoryTotals;
    const exportCsv = async () => {
      try {
        await apiClient.downloadAdminPaymentsCsv({ status: 'all', search: '' });
        setPaymentHistoryError(null);
      } catch (error) {
        setPaymentHistoryError(error instanceof Error ? error.message : 'Unable to export full payment history.');
      }
    };
    const activeEnrollmentCount = analyticsSummary
      ? analyticsSummary.activeEnrollments + analyticsSummary.completedEnrollments
      : enrollments.filter((item) => item.status === 'active' || item.status === 'completed').length;
    const enrollmentCountDetail = analyticsSummary
      ? `${analyticsSummary.activeEnrollments} active · ${analyticsSummary.completedEnrollments} completed`
      : `${enrollments.length} loaded records`;
    const cards = [
      { label: 'Verified Collections', value: formatLocalizedBdt(financeTotals.verifiedBdt, lang), count: `${financeTotals.verifiedCount} transactions`, tone: 'text-emerald-600 bg-emerald-50' },
      { label: 'Pending Collections', value: formatLocalizedBdt(financeTotals.pendingBdt, lang), count: `${financeTotals.pendingCount} awaiting review`, tone: 'text-amber-600 bg-amber-50' },
      { label: 'Rejected Payments', value: String(financeTotals.rejectedCount), count: formatLocalizedBdt(financeTotals.rejectedBdt, lang), tone: 'text-rose-600 bg-rose-50' },
      { label: 'Active Enrollments', value: String(activeEnrollmentCount), count: enrollmentCountDetail, tone: 'text-blue-600 bg-blue-50' },
    ];
    return (
      <section className={`space-y-5 ${panelCls}`} data-testid="admin-finance-reports">
        {paymentHistoryError && <p role="alert" className="rounded-xl border border-rose-300/40 bg-rose-500/10 p-3 text-xs text-rose-600">{paymentHistoryError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-lg font-extrabold">Finance Reports</h3><p className={`mt-1 text-xs ${mutedText}`}>Payment and enrollment totals calculated from recorded LMS transactions.</p></div>
          <button type="button" onClick={() => void exportCsv()} disabled={paymentHistoryLoading} className="rounded-xl bg-[#1CAB55] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">Export full transaction history CSV</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => <article key={card.label} className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm`}><p className="text-xs font-semibold text-slate-500">{card.label}</p><p className="mt-2 text-xl font-extrabold text-slate-900">{card.value}</p><p className={`mt-2 inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${card.tone}`}>{card.count}</p></article>)}
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3"><h4 className="text-sm font-extrabold text-slate-800">Recent Financial Transactions</h4><p className="mt-1 text-[11px] text-slate-500">The summary cards use complete database totals. This table shows recent transactions from the dashboard overview.</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{['Transaction','Student','Course','Gateway','Amount','Status','Date'].map((heading) => <th key={heading} className="px-4 py-3 font-bold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{[...payments].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12).map((payment) => <tr key={payment.id}><td className="px-4 py-3 font-mono text-slate-600">{payment.txId}</td><td className="px-4 py-3"><p className="font-bold text-slate-800">{payment.studentName}</p><p className="text-[10px] text-slate-500">{payment.studentEmail}</p></td><td className="px-4 py-3 text-slate-600">{payment.courseTitle}</td><td className="px-4 py-3 capitalize text-slate-600">{payment.gateway}</td><td className="px-4 py-3 font-bold text-slate-800">{formatLocalizedBdt(payment.amountBdt, lang)}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${payment.status === 'verified' ? 'bg-emerald-50 text-emerald-700' : payment.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>{payment.status}</span></td><td className="px-4 py-3 text-slate-500">{new Date(payment.createdAt).toLocaleDateString()}</td></tr>)}{payments.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No payment transactions recorded yet.</td></tr>}</tbody></table></div>
        </div>
      </section>
    );
  }

  if (tab === 'refunds') return <AdminRefundLedgerTab lang={lang} />;

  if (tab === 'payments') {
    const visible = paymentHistory;
    return (
      <div className="space-y-5">
        <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="payment-gateway-settings">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-base font-extrabold">Payment Gateway Settings</h3><p className={`mt-1 text-xs ${mutedText}`}>Manage the payment methods and public payment instructions from one place.</p></div>
            <div className="flex gap-2">
              <button type="button" onClick={() => onPaymentGatewaysChange([...paymentGateways, { id: `gw-${Date.now()}`, label: 'New Gateway', enabled: true, accountInfo: '', instructionsEn: '', instructionsBn: '' }])} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Add Gateway</button>
              <button type="button" onClick={() => void onSavePaymentSettings()} className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white">Save Payment Settings</button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {paymentGateways.map((gateway) => (
              <article key={gateway.id} className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={gateway.enabled} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, enabled: event.target.checked } : item))} className="accent-emerald-500" />Enabled</label>
                  <button type="button" onClick={() => onPaymentGatewaysChange(paymentGateways.filter((item) => item.id !== gateway.id))} className="text-xs font-bold text-rose-400 hover:underline">Remove</button>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <input aria-label="Gateway key" value={gateway.id} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, id: event.target.value } : item))} placeholder="Gateway key (bkash / nagad / rocket)" className={`h-9 rounded-lg border px-3 text-xs ${inputCls}`} />
                  <input aria-label="Gateway name" value={gateway.label} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, label: event.target.value } : item))} placeholder="Gateway display name" className={`h-9 rounded-lg border px-3 text-xs ${inputCls}`} />
                  <input aria-label="Merchant account or payment number" value={gateway.accountInfo} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, accountInfo: event.target.value } : item))} placeholder="Merchant account / payment number" className={`h-9 rounded-lg border px-3 text-xs ${inputCls}`} />
                  <textarea aria-label="Payment instructions in Bangla" rows={2} value={gateway.instructionsBn} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, instructionsBn: event.target.value } : item))} placeholder="বাংলায় পেমেন্ট নির্দেশনা" className={`rounded-lg border px-3 py-2 text-xs ${inputCls}`} />
                  <textarea aria-label="Payment instructions in English" rows={2} value={gateway.instructionsEn} onChange={(event) => onPaymentGatewaysChange(paymentGateways.map((item) => item.id === gateway.id ? { ...item, instructionsEn: event.target.value } : item))} placeholder="Payment instructions in English" className={`rounded-lg border px-3 py-2 text-xs ${inputCls}`} />
                </div>
              </article>
            ))}
            {paymentGateways.length === 0 && <p className={`rounded-xl border border-dashed p-5 text-xs ${mutedText}`}>No payment methods configured. Add bKash, Nagad, Rocket or another payment method.</p>}
          </div>
          <p className={`text-[11px] ${mutedText}`}>API secrets and live merchant credentials must be stored server-side, never in public website settings.</p>
        </section>
        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-base font-extrabold">Complete Payment History ({paymentHistoryTotal})</h3><p className={`mt-1 text-[11px] ${mutedText}`}>Verified: {formatLocalizedBdt(paymentHistoryTotals.verifiedBdt, lang)} · Pending: {formatLocalizedBdt(paymentHistoryTotals.pendingBdt, lang)} · Rejected: {formatLocalizedBdt(paymentHistoryTotals.rejectedBdt, lang)}</p></div>
            <button type="button" onClick={() => void apiClient.downloadAdminPaymentsCsv({ status: payFilter, search: searchQuery.trim() }).catch((error) => onNotify(error instanceof Error ? error.message : 'Unable to export payment history.'))} disabled={paymentHistoryTotal === 0} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Export all matching CSV</button>
          <div className="flex gap-1.5">
            {(['all', 'pending', 'verified', 'rejected'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => { setPayFilter(f); setPaymentHistoryPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                  payFilter === f ? 'bg-[#1CAB55] text-white' : subPanelCls
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {paymentHistoryError && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-400">{paymentHistoryError}</p>}
        {paymentHistoryLoading && <p className={`text-xs ${mutedText}`}>Loading payment history…</p>}
        <div className="space-y-2.5">
          {visible.map((p) => (
            <div
              key={p.id}
              className={`rounded-xl border p-4 text-xs flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
            >
              <div>
                <p className="font-bold">
                  {p.studentName} ({p.studentEmail}) · {p.courseTitle}
                </p>
                <p className={`text-[11px] font-mono mt-0.5 ${mutedText}`}>
                  TrxID: {p.txId} · Gateway: {p.gateway.toUpperCase()} · Amount: {formatLocalizedBdt(p.amountBdt, lang)}
                  {p.couponCode ? ` · Coupon: ${p.couponCode}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => printPaymentReceipt(p, getPaymentReceiptBranding(p, siteSettings))} className="px-2.5 py-1.5 rounded-lg border border-sky-400/30 text-sky-300 font-bold cursor-pointer inline-flex items-center gap-1" aria-label={`Print receipt ${p.txId}`}>
                  <Printer className="w-3.5 h-3.5" /><span>Print / Save PDF</span>
                </button>
                <button type="button" onClick={() => downloadPaymentReceipt(p, getPaymentReceiptBranding(p, siteSettings))} className="px-2.5 py-1.5 rounded-lg border border-orange-400/30 text-orange-300 font-bold cursor-pointer inline-flex items-center gap-1" aria-label={`Download receipt ${p.txId}`}>
                  <Download className="w-3.5 h-3.5" /><span>Download HTML</span>
                </button>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                    p.status === 'verified'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : p.status === 'rejected'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {p.status}
                </span>
                {p.status !== 'verified' && (
                  <button
                    type="button"
                    data-testid={`verify-payment-${p.id}`}
                    onClick={async () => {
                      try {
                        await adminApi.verifyPayment(p.id, 'verified');
                        setPaymentHistoryRefreshKey((key) => key + 1);
                        onNotify(`Payment ${p.txId} verified & enrollment unlocked.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to verify payment.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verify</span>
                  </button>
                )}
                {p.status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={async () => {
                      
                      try {
                        await adminApi.verifyPayment(p.id, 'rejected');
                        setPaymentHistoryRefreshKey((key) => key + 1);
                        onNotify(`Payment ${p.txId} marked rejected.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to reject payment.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p className={`text-xs ${mutedText}`}>Showing {paymentHistoryTotal === 0 ? 0 : (paymentHistoryPage - 1) * 25 + 1}–{Math.min(paymentHistoryPage * 25, paymentHistoryTotal)} of {paymentHistoryTotal} payments</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={paymentHistoryPage <= 1 || paymentHistoryLoading} onClick={() => setPaymentHistoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
            <span className="text-xs tabular-nums">{paymentHistoryPage} / {Math.max(1, paymentHistoryTotalPages)}</span>
            <button type="button" disabled={paymentHistoryPage >= paymentHistoryTotalPages || paymentHistoryLoading} onClick={() => setPaymentHistoryPage((page) => Math.min(paymentHistoryTotalPages, page + 1))} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  if (tab === 'enrollments') {
    const enrollmentSelectableCourses = [...(courseOptions ?? courses.filter((course) => !course.trashed))];
    for (const selectedId of [admissionDraft.courseId, grantCourseId, enrollmentEditForm.courseId]) {
      const selectedCourse = courses.find((course) => course.id === selectedId && !course.trashed);
      if (selectedCourse && !enrollmentSelectableCourses.some((course) => course.id === selectedCourse.id)) enrollmentSelectableCourses.unshift(selectedCourse);
    }
    return (
      <div className="space-y-6 text-xs">
        <form onSubmit={async (event) => {
          event.preventDefault();
          try {
            if (admissionPhotoUploading) throw new Error('Wait for the student photo upload to finish.');
            if (editingAdmissionId) {
              await adminApi.updateAdmissionApplication(editingAdmissionId, admissionDraft);
              onNotify('Admission application updated.');
            } else {
              await adminApi.createAdmissionApplication(admissionDraft);
              onNotify('Admission application saved as Pending review.');
            }
            setEditingAdmissionId(null);
            setAdmissionDraft({ applicantName: '', phone: '', email: '', schoolName: '', className: '', rollNumber: '', photoUrl: '', guardianName: '', guardianPhone: '', guardianRelation: '', address: '', quota: '', branchId: '', courseId: courses.find((course) => !course.trashed)?.id || '' });
            await onReload();
          } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to save admission application.'); }
        }} className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h3 className="text-sm font-extrabold">{editingAdmissionId ? 'Edit Admission Application' : 'New Admission Application'}</h3>
          <p className={mutedText}>Record an application here. Approval links it to an existing Student account and the selected course enrollment.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {([
              ['applicantName','Student full name'],['phone','Student phone'],['email','Student account email'],
              ['schoolName','School / Institution'],['className','Class / Grade'],['rollNumber','Roll number'],
              ['guardianName','Guardian name'],['guardianPhone','Guardian phone'],
              ['guardianRelation','Guardian relation'],['quota','Quota / Scholarship'],['address','Full address'],
            ] as Array<[keyof typeof admissionDraft,string]>).map(([key,label]) => (
              <input key={key} required={key === 'applicantName' || key === 'phone'} type={key === 'email' ? 'email' : 'text'}
                value={admissionDraft[key]} onChange={(event) => setAdmissionDraft((prev) => ({ ...prev, [key]: event.target.value }))}
                placeholder={label} aria-label={label} className={`h-9 px-3 rounded-lg border ${inputCls}`} />
            ))}
            <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-dashed border-orange-400/40 bg-orange-500/5 p-3 space-y-2">
              <label className="block text-xs font-bold text-orange-300">Student photo · PNG, JPG or WEBP · Max 5 MB</label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Upload student admission photo"
                  disabled={admissionPhotoUploading}
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                      onNotify('Choose a PNG, JPG or WEBP image.');
                      return;
                    }
                    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
                      onNotify('Student photo must be between 1 byte and 5 MB.');
                      return;
                    }
                    setAdmissionPhotoUploading(true);
                    try {
                      const dataUrl = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unable to read the selected image.'));
                        reader.onerror = () => reject(new Error('Unable to read the selected image.'));
                        reader.readAsDataURL(file);
                      });
                      const uploaded = await adminApi.uploadMedia({ dataUrl, filename: file.name, folder: 'admissions' });
                      setAdmissionDraft((prev) => ({ ...prev, photoUrl: uploaded.url }));
                      onNotify('Student photo uploaded to the Media Library.');
                    } catch (error) {
                      onNotify(error instanceof Error ? error.message : 'Unable to upload student photo.');
                    } finally {
                      setAdmissionPhotoUploading(false);
                    }
                  }}
                  className="block max-w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-orange-500 file:px-3 file:py-2 file:font-bold file:text-white"
                />
                {admissionPhotoUploading && <span className="text-xs text-orange-300">Uploading photo…</span>}
                {admissionDraft.photoUrl && (
                  <a href={admissionDraft.photoUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="text-xs text-sky-400 underline">Preview uploaded photo</a>
                )}
              </div>
              <input
                value={admissionDraft.photoUrl}
                onChange={(event) => setAdmissionDraft((prev) => ({ ...prev, photoUrl: event.target.value }))}
                placeholder="Or paste an existing photo URL"
                aria-label="Student photo URL"
                className={`h-9 w-full px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div className="space-y-1">
              <input aria-label="Search courses for admission" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`h-9 w-full px-3 rounded-lg border text-xs ${inputCls}`} />
              <select value={admissionDraft.courseId} onChange={(event) => setAdmissionDraft((prev) => ({ ...prev, courseId: event.target.value }))} className={`h-9 w-full px-3 rounded-lg border ${inputCls}`}>
                <option value="">Select course for admission</option>
                {enrollmentSelectableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
            </div>
            <select value={admissionDraft.branchId} onChange={(event) => setAdmissionDraft((prev) => ({ ...prev, branchId: event.target.value }))} className={`h-9 px-3 rounded-lg border ${inputCls}`}>
              <option value="">Online / No branch</option>
              {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.nameEn}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={admissionPhotoUploading} className="h-9 px-4 rounded-lg bg-orange-500 text-white font-bold disabled:opacity-50">{editingAdmissionId ? 'Update Application' : 'Save Application'}</button>
            {editingAdmissionId && <button type="button" onClick={() => { setEditingAdmissionId(null); setAdmissionDraft({ applicantName: '', phone: '', email: '', schoolName: '', className: '', rollNumber: '', photoUrl: '', guardianName: '', guardianPhone: '', guardianRelation: '', address: '', quota: '', branchId: '', courseId: courses.find((course) => !course.trashed)?.id || '' }); }} className="h-9 px-4 rounded-lg border border-slate-500/30 font-bold">Cancel Edit</button>}
          </div>
        </form>
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold">Admission Applications ({admissionDirectoryTotal})</h3>
              <p className={mutedText}>{admissionDirectoryLoading ? 'Loading applications…' : `Showing ${admissionDirectory.length} of ${admissionDirectoryTotal} applications`}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={admissionDirectoryPage <= 1 || admissionDirectoryLoading} onClick={() => setAdmissionDirectoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <span className={mutedText}>Page {admissionDirectoryPages === 0 ? 0 : admissionDirectoryPage} / {admissionDirectoryPages}</span>
              <button type="button" disabled={admissionDirectoryPage >= admissionDirectoryPages || admissionDirectoryLoading} onClick={() => setAdmissionDirectoryPage((page) => Math.min(admissionDirectoryPages, page + 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
          {!admissionDirectoryLoading && admissionDirectory.length === 0 && <p className={mutedText}>No admission applications found.</p>}
          {admissionDirectory.map((application) => (
            <div key={application.id} className={`rounded-xl border p-3 flex flex-wrap items-start justify-between gap-3 ${subPanelCls}`}>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-bold">{application.applicantName} · {application.phone}</p>
                <p className={mutedText}>{application.email || 'No email'} · {application.schoolName || 'School not provided'} · Class {application.className || '—'} · Roll {application.rollNumber || '—'}</p>
                <p className={mutedText}>Guardian: {application.guardianName || '—'} ({application.guardianPhone || '—'}) · Quota: {application.quota || '—'}</p>
                <p className={mutedText}>Course: {courses.find((course) => course.id === application.courseId)?.title || 'Not selected'} · Status: <strong>{application.status}</strong></p>
                {isSafeAdmissionPhotoUrl(application.photoUrl) && <a href={application.photoUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="text-sky-400 underline">View student photo</a>}
                {application.reviewNote && <p className={mutedText}>Review note: {application.reviewNote}</p>}
              </div>
              {application.status !== 'approved' && <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => {
                  setEditingAdmissionId(application.id);
                  setAdmissionDraft({
                    applicantName: application.applicantName || '', phone: application.phone || '', email: application.email || '',
                    schoolName: application.schoolName || '', className: application.className || '', rollNumber: application.rollNumber || '',
                    photoUrl: application.photoUrl || '', guardianName: application.guardianName || '', guardianPhone: application.guardianPhone || '',
                    guardianRelation: application.guardianRelation || '', address: application.address || '', quota: application.quota || '',
                    branchId: application.branchId || '', courseId: application.courseId || '',
                  });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold">Edit</button>
                <button type="button" onClick={async () => {
                  
                  try {
                    await adminApi.deleteAdmissionApplication(application.id);
                    if (editingAdmissionId === application.id) setEditingAdmissionId(null);
                    onNotify('Admission application deleted.');
                    await onReload();
                  } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to delete admission application.'); }
                }} className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-bold">Delete</button>
              </div>}
              {application.status === 'pending' && <div className="flex gap-2">
                <button type="button" onClick={async () => {
                  const userId = window.prompt('Enter existing Student UID or email to link this application. Leave blank to use the applicant email.', application.email || '');
                  if (userId === null) return;
                  const reviewNote = window.prompt('Optional approval note:', '') || '';
                  try {
                    await adminApi.reviewAdmissionApplication(application.id, { status: 'approved', userId: userId.trim() || application.email || '', reviewNote });
                    onNotify('Application approved and linked to the existing course enrollment.');
                    await onReload();
                  } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to approve application.'); }
                }} className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">Approve</button>
                <button type="button" onClick={async () => {
                  
                  const reviewNote = window.prompt('Reason for rejection:', '') || '';
                  try {
                    await adminApi.reviewAdmissionApplication(application.id, { status: 'rejected', reviewNote });
                    onNotify('Admission application rejected.');
                    await onReload();
                  } catch (error) { onNotify(error instanceof Error ? error.message : 'Unable to reject application.'); }
                }} className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold">Reject</button>
              </div>}
            </div>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await adminApi.grantEnrollment(grantUser, grantCourseId);
              onNotify(`Granted enrollment access to ${grantUser}.`);
              setGrantUser('');
              await onReload();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to grant enrollment.');
            }
          }}
          className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
        >
          <h3 className="text-sm font-extrabold">Grant Direct Course Access</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={grantUser}
              onChange={(e) => setGrantUser(e.target.value)}
              placeholder="Student email or UID"
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <div className="space-y-1">
              <input aria-label="Search courses for direct enrollment" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`h-9 w-full px-3 rounded-lg border text-xs ${inputCls}`} />
              <select
                value={grantCourseId}
                onChange={(e) => setGrantCourseId(e.target.value)}
                className={`h-9 w-full px-3 rounded-lg border ${inputCls}`}
              >
                {enrollmentSelectableCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer"
            >
              Grant Access
            </button>
          </div>
        </form>

        <div className={`rounded-2xl p-6 space-y-2.5 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold">Student Enrollments ({enrollmentTotal})</h3>
            <input value={enrollmentSearch} onChange={(event) => { setEnrollmentSearch(event.target.value); setEnrollmentPage(1); }} placeholder="Search student, email, course, status or transaction" aria-label="Search student enrollments" className={`h-9 min-w-0 flex-1 rounded-lg border px-3 sm:max-w-sm ${inputCls}`} />
          </div>
          {enrollmentError && <p role="alert" className="text-xs text-rose-500">{enrollmentError}</p>}
          {enrollmentLoading && <p className={`py-3 text-center text-xs ${mutedText}`}>Loading enrollments…</p>}
          {enrollmentRows.map((enr) => {
            const studentName = enr.studentName || enr.userId;
            const studentEmail = enr.studentEmail || '';
            const crs = courses.find((c) => c.id === enr.courseId);
            return (
              <div
                key={enr.id}
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {studentName} ({studentEmail}) → {crs?.title || enr.courseId}
                  </p>
                  <p className={`text-[11px] font-mono ${mutedText}`}>
                    Progress: {enr.progressPercent}% · Status: {enr.status} · Batch: {enr.batchName || 'Not assigned'}
                  </p>
                  {editingEnrollmentId === enr.id && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                      <div className="space-y-1">
                        {userOptionsError && <p role="alert" className="text-[11px] text-rose-500">{userOptionsError}</p>}
                        <input aria-label="Search students for enrollment" value={userOptionSearch} onChange={(event) => setUserOptionSearch(event.target.value)} placeholder="Search student name, email or phone…" className={`h-9 w-full rounded-lg border px-2 text-xs ${inputCls}`} />
                        <select value={enrollmentEditForm.userId} onChange={(event) => setEnrollmentEditForm({ ...enrollmentEditForm, userId: event.target.value })} className={`h-9 w-full px-2 rounded-lg border ${inputCls}`}>
                          {(studentOptions ?? []).map((item) => <option key={item.uid} value={item.uid}>{item.displayName} · {item.email}</option>)}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <input aria-label="Search courses for enrollment" value={courseOptionSearch} onChange={(event) => setCourseOptionSearch(event.target.value)} placeholder="Search courses…" className={`h-9 w-full rounded-lg border px-2 text-xs ${inputCls}`} />
                        <select value={enrollmentEditForm.courseId} onChange={(event) => setEnrollmentEditForm({ ...enrollmentEditForm, courseId: event.target.value, batchId: '' })} className={`h-9 w-full px-2 rounded-lg border ${inputCls}`}>
                          {enrollmentSelectableCourses.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                      </div>
                      <select value={enrollmentEditForm.batchId} onChange={(event) => setEnrollmentEditForm({ ...enrollmentEditForm, batchId: event.target.value })} className={`h-9 px-2 rounded-lg border ${inputCls}`}>
                        <option value="">No batch assigned</option>
                        {(courseBatchOptions[enrollmentEditForm.courseId] || []).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
                      </select>
                      <select value={enrollmentEditForm.status} onChange={(event) => setEnrollmentEditForm({ ...enrollmentEditForm, status: event.target.value as 'active' | 'suspended' | 'completed' })} className={`h-9 px-2 rounded-lg border ${inputCls}`}>
                        <option value="active">Active</option><option value="suspended">Suspended</option><option value="completed">Completed</option>
                      </select>
                      <div className="flex gap-2 sm:col-span-3">
                        <button type="button" onClick={async () => {
                          try {
                            await adminApi.updateEnrollment(enr.id, enrollmentEditForm);
                            setEditingEnrollmentId(null);
                            onNotify('Enrollment details updated.');
                            await onReload();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to update enrollment.');
                          }
                        }} className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">Save Changes</button>
                        <button type="button" onClick={() => setEditingEnrollmentId(null)} className="px-3 py-1.5 rounded-lg bg-white/10 font-bold">Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => {
                  setEditingEnrollmentId(enr.id);
                  setEnrollmentEditForm({ userId: enr.userId, courseId: enr.courseId, batchId: enr.batchId || '', status: enr.status === 'completed' ? 'completed' : enr.status === 'suspended' ? 'suspended' : 'active' });
                }} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold">Edit</button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = enr.status === 'suspended' ? 'active' : 'suspended';
                    try {
                      await adminApi.updateEnrollmentStatus(enr.id, nextStatus);
                      onNotify(`Enrollment ${enr.id} updated to ${nextStatus}.`);
                      await onReload();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update enrollment.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-bold cursor-pointer"
                >
                  {enr.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                </button>
                </div>
              </div>
            );
          })}
          {!enrollmentLoading && enrollmentRows.length === 0 && <p className={`py-6 text-center text-xs ${mutedText}`}>No matching enrollments found.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/10 pt-3">
            <p className={`text-xs ${mutedText}`}>Page {enrollmentPage} of {enrollmentPages}</p>
            <div className="flex gap-2">
              <button type="button" disabled={enrollmentLoading || enrollmentPage <= 1} onClick={() => setEnrollmentPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
              <button type="button" disabled={enrollmentLoading || enrollmentPage >= enrollmentPages} onClick={() => setEnrollmentPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'coupons') {
    return (
      <div className="space-y-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await adminApi.saveCoupon({
                code: couponCode.trim().toUpperCase(),
                discountPercent: couponDiscount,
                expiresAt: couponExpires || undefined,
                active: couponActive,
              });
              onNotify(`Coupon ${couponCode.toUpperCase()} (${couponDiscount}% OFF) saved.`);
              setCouponCode('');
              setCouponActive(true);
              await loadCoupons();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to save coupon.');
            }
          }}
          className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
        >
          <h3 className="text-sm font-extrabold">Create or Update Promo Coupon</h3>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              required
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. WINTER25)"
              className={`h-9 px-3 rounded-lg border font-mono uppercase ${inputCls}`}
            />
            <input
              type="number"
              min={1}
              max={100}
              value={couponDiscount}
              onChange={(e) => setCouponDiscount(Number(e.target.value))}
              className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <input
              type="date"
              value={couponExpires}
              onChange={(e) => setCouponExpires(e.target.value)}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <select value={couponActive ? "active" : "inactive"} onChange={(e) => setCouponActive(e.target.value === "active")} className={`h-9 px-3 rounded-lg border ${inputCls}`}>
              <option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer"
            >
              Save Coupon
            </button>
          </div>
        </form>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold">Coupons ({couponTotal})</h3>
            <div className="flex flex-wrap gap-2">
              <input value={couponSearch} onChange={(e) => { setCouponSearch(e.target.value); setCouponPage(1); }} placeholder="Search coupon code" className={`h-9 min-w-40 px-3 rounded-lg border ${inputCls}`} />
              <select value={couponStatus} onChange={(e) => { setCouponStatus(e.target.value as typeof couponStatus); setCouponPage(1); }} className={`h-9 px-3 rounded-lg border ${inputCls}`}>
                <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          {couponLoading && <p className={mutedText}>Loading coupons…</p>}
          {couponError && <p className="text-rose-400">{couponError}</p>}
          {!couponLoading && !couponError && couponRows.map((cpn) => (
            <div
              key={cpn.id}
              className={`rounded-xl border p-3 flex items-center justify-between ${subPanelCls}`}
            >
              <div>
                <p className="font-extrabold font-mono text-emerald-400">
                  {cpn.code} — {cpn.discountPercent}% OFF
                </p>
                <p className={`text-[11px] ${mutedText}`}>
                  {cpn.expiresAt ? `Expires: ${cpn.expiresAt}` : 'No expiry'} · {cpn.active ? 'Active' : 'Inactive'}
                </p>
              </div>
              <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setCouponCode(cpn.code); setCouponDiscount(cpn.discountPercent); setCouponExpires(cpn.expiresAt || ''); setCouponActive(cpn.active); }} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold">Edit</button>
              <button
                type="button"
                onClick={async () => {
                  
                  try {
                    await adminApi.deleteCoupon(cpn.id);
                    onNotify(`Deleted coupon ${cpn.code}.`);
                    await loadCoupons();
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to delete coupon.');
                  }
                }}
                className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              </div>
            </div>
          ))}
          {!couponLoading && !couponError && couponRows.length === 0 && <p className={`py-6 text-center ${mutedText}`}>No matching coupons found.</p>}
          <div className="flex items-center justify-between gap-3 border-t border-slate-500/10 pt-3">
            <p className={mutedText}>Page {couponPage} of {couponPages}</p>
            <div className="flex gap-2">
              <button type="button" disabled={couponLoading || couponPage <= 1} onClick={() => setCouponPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/20 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <button type="button" disabled={couponLoading || couponPage >= couponPages} onClick={() => setCouponPage((page) => page + 1)} className="rounded-lg border border-slate-500/20 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'employees') return <AdminEmployeeManagementPanel campuses={campuses} lang={lang} onNotify={onNotify} />;
  if (tab === 'marketing') return <MarketingWorkspace mode="admin" lang={lang} />;

  if (tab === 'students' || tab === 'teachers' || tab === 'guardians' || tab === 'users') {
    const filtered = userDirectory;
    return (
      <div className={`rounded-2xl p-6 space-y-3 text-xs ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-extrabold">{tab === 'students' ? 'Student List' : tab === 'teachers' ? 'Teacher List' : 'Other User Accounts & Role Assignment'} ({userDirectoryTotal})</h3><p className={mutedText}>{tab === 'students' ? 'Only student accounts are shown here.' : tab === 'teachers' ? 'Only accounts assigned the Teacher role are shown here, including verification status.' : 'Admins, guardians and branch managers are shown here. Students and teachers have their own lists.'}</p></div>
          <div className="flex items-center gap-2">
            {tab === 'teachers' && <button type="button" onClick={() => { void onReload(); setUserDirectoryRefresh((value) => value + 1); }} className="rounded-xl border border-slate-400/25 px-3 py-2.5 text-xs font-bold">↻ Refresh</button>}
            {(tab === 'students' || tab === 'teachers') && <button type="button" onClick={() => { setNewStudent((current) => ({ ...current, role: tab === 'teachers' ? 'teacher' : 'student' })); setAddStudentOpen((open) => !open); }} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-orange-950/20">{addStudentOpen ? 'Close' : tab === 'teachers' ? '+ Add Teacher' : '+ Add Account'}</button>}
          </div>
        </div>
        {(tab === 'students' || tab === 'teachers') && addStudentOpen && <form className={`grid grid-cols-1 gap-3 rounded-2xl border border-orange-400/25 bg-orange-500/5 p-4 sm:grid-cols-2 xl:grid-cols-3 ${subPanelCls}`} onSubmit={async (event) => {
          event.preventDefault();
          setCreatingStudent(true);
          try {
            const created = await adminApi.createAdminStudent(newStudent);
            setUserDirectoryRefresh((value) => value + 1);
            setNewStudent({ displayName: '', email: '', phone: '', password: '', branchId: 'online', role: tab === 'teachers' ? 'teacher' : 'student' });
            setAddStudentOpen(false);
            onNotify(`${created.role === 'teacher' ? 'Teacher' : 'Student'} account created for ${created.displayName}. Share the temporary password securely.`);
          } catch (error) {
            onNotify(error instanceof Error ? error.message : 'Unable to create student account.');
          } finally { setCreatingStudent(false); }
        }}>
          <label className="space-y-1"><span className="block font-bold">{newStudent.role === 'teacher' ? 'Teacher full name *' : 'Student full name *'}</span><input required minLength={2} maxLength={100} value={newStudent.displayName} onChange={(event) => setNewStudent((current) => ({ ...current, displayName: event.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <label className="space-y-1"><span className="block font-bold">Account role *</span><select required value={newStudent.role} onChange={(event) => setNewStudent((current) => ({ ...current, role: event.target.value as 'student' | 'teacher' | 'branch_manager', branchId: event.target.value === 'branch_manager' && current.branchId === 'online' ? (campuses[0]?.id || '') : current.branchId }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="student">Student — self registration allowed</option><option value="teacher">Teacher — Admin created</option><option value="branch_manager">Branch Manager — Admin created</option></select></label>
          <label className="space-y-1"><span className="block font-bold">Email address *</span><input required type="email" maxLength={191} value={newStudent.email} onChange={(event) => setNewStudent((current) => ({ ...current, email: event.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <label className="space-y-1"><span className="block font-bold">Mobile number</span><input type="tel" value={newStudent.phone} onChange={(event) => setNewStudent((current) => ({ ...current, phone: event.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <label className="space-y-1"><span className="block font-bold">Initial password * (min 8 characters)</span><input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={newStudent.password} onChange={(event) => setNewStudent((current) => ({ ...current, password: event.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <label className="space-y-1"><span className="block font-bold">Branch</span><select value={newStudent.branchId} onChange={(event) => setNewStudent((current) => ({ ...current, branchId: event.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="online" disabled={newStudent.role === 'branch_manager'}>Online</option>{campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.nameEn}</option>)}</select></label>
          <div className="flex items-end gap-2"><button type="submit" disabled={creatingStudent} className="h-10 rounded-lg bg-orange-600 px-4 font-extrabold text-white disabled:opacity-50">{creatingStudent ? 'Creating…' : `Create ${newStudent.role === 'branch_manager' ? 'Branch Manager' : newStudent.role === 'teacher' ? 'Teacher' : 'Student'} Account`}</button><button type="button" onClick={() => setAddStudentOpen(false)} className="h-10 rounded-lg border border-slate-500/30 px-4 font-bold">Cancel</button></div>
          <p className={`sm:col-span-2 xl:col-span-3 text-[10px] ${mutedText}`}>Student accounts may self-register. Teacher and Branch Manager accounts can only be created here by Admin; Branch Manager accounts are restricted to the selected campus. Share initial passwords privately.</p>
        </form>}
        <div className="space-y-2">
          {userDirectoryLoading && <p className={mutedText}>Loading accounts…</p>}
          {tab === 'teachers' && !userDirectoryLoading && userDirectoryTotal === 0 && (
            <div className={`rounded-xl border border-dashed p-5 text-center ${subPanelCls}`}>
              <p className="font-extrabold">No teacher accounts found in this list.</p>
              <p className={`mt-1 ${mutedText}`}>Check “Other User Accounts & Role Assignment” and confirm the account’s role is set to Teacher, then return here and press Refresh.</p>
            </div>
          )}
          {filtered.map((u) => (
            <div
              key={u.uid}
              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {u.displayName} ({u.email})
                </p>
                <p className={`text-[11px] font-mono ${mutedText}`}>
                  UID: {u.uid} · Branch: {u.branchId || 'online'} · Status: {u.active ? 'Active' : 'Suspended'}
                </p>
                {u.role === 'teacher' && (
                  <div className={`mt-2 rounded-xl border p-3 space-y-2 ${subPanelCls}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">Teacher verification:</span>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-extrabold ${u.teacherVerificationStatus === 'approved' ? 'bg-emerald-500/15 text-emerald-400' : u.teacherVerificationStatus === 'pending' ? 'bg-amber-500/15 text-amber-400' : u.teacherVerificationStatus === 'rejected' ? 'bg-rose-500/15 text-rose-400' : 'bg-white/10 text-slate-400'}`}>
                        {(u.teacherVerificationStatus || 'not_submitted').replace('_', ' ').toUpperCase()}
                      </span>
                      {u.teacherDocumentUrl?.startsWith('https://') && (
                        <a href={u.teacherDocumentUrl} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline font-bold">View submitted document</a>
                      )}
                    </div>
                    {u.teacherVerificationNote && <p className={mutedText}>Review note: {u.teacherVerificationNote}</p>}
                    <button
                      type="button"
                      onClick={async () => {
                        if (verificationHistoryOpen === u.uid) {
                          setVerificationHistoryOpen(null);
                          return;
                        }
                        setVerificationHistoryOpen(u.uid);
                        setVerificationHistoryLoading(u.uid);
                        try {
                          const result = await adminApi.getTeacherVerificationHistory(u.uid, 50, 0);
                          setVerificationHistory((current) => ({ ...current, [u.uid]: result.events }));
                          setVerificationHistoryHasMore((current) => ({ ...current, [u.uid]: result.hasMore }));
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to load verification history.');
                        } finally {
                          setVerificationHistoryLoading(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-500/15 text-orange-300 font-bold"
                    >
                      {verificationHistoryOpen === u.uid ? 'Hide History' : 'View Verification History'}
                    </button>
                    {verificationHistoryOpen === u.uid && (
                      <div className="rounded-xl border border-orange-400/20 p-3 space-y-2">
                        <p className="font-bold">Submission &amp; Review History</p>
                        {verificationHistoryLoading === u.uid ? (
                          <p className={mutedText}>Loading history…</p>
                        ) : (verificationHistory[u.uid] || []).length === 0 ? (
                          <p className={mutedText}>No recorded verification events found.</p>
                        ) : (
                          (verificationHistory[u.uid] || []).map((event) => (
                            <div key={event.id} className="rounded-lg bg-black/10 p-2.5 space-y-1">
                              <p className="font-bold">
                                {event.actionType === 'teacher_verification_submitted' ? 'Document submitted' : 'Admin decision'}
                                {' · '}{event.actionType === 'teacher_verification_reviewed' && event.summary.includes(' rejected:') ? 'Rejected' : event.actionType === 'teacher_verification_reviewed' ? 'Approved' : 'Pending review'}
                              </p>
                              <p className={mutedText}>{new Date(event.createdAt).toLocaleString()} · {event.actorRole} · {event.actorEmail}</p>
                              {event.actionType === 'teacher_verification_submitted' && event.summary.match(/https:\/\/\S+/)?.[0] ? (
                                <a href={event.summary.match(/https:\/\/\S+/)![0]} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline font-bold break-all">
                                  Open submitted document
                                </a>
                              ) : (
                                <p className="whitespace-pre-wrap break-words">{event.summary}</p>
                              )}
                            </div>
                          ))
                        )}
                        {verificationHistoryHasMore[u.uid] && (
                          <button
                            type="button"
                            disabled={verificationHistoryLoading === u.uid}
                            onClick={async () => {
                              setVerificationHistoryLoading(u.uid);
                              try {
                                const currentEvents = verificationHistory[u.uid] || [];
                                const result = await adminApi.getTeacherVerificationHistory(u.uid, 50, currentEvents.length);
                                setVerificationHistory((current) => ({ ...current, [u.uid]: [...currentEvents, ...result.events] }));
                                setVerificationHistoryHasMore((current) => ({ ...current, [u.uid]: result.hasMore }));
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Unable to load older verification events.');
                              } finally {
                                setVerificationHistoryLoading(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/10 font-bold disabled:opacity-50"
                          >
                            {verificationHistoryLoading === u.uid ? 'Loading…' : 'Load Older History'}
                          </button>
                        )}
                      </div>
                    )}
                    {u.teacherVerificationStatus === 'pending' && (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={async () => {
                          
                          try { await adminApi.reviewTeacherVerification(u.uid, 'approved'); onNotify('Teacher verification approved.'); await onReload();
                            setUserDirectoryRefresh((value) => value + 1); }
                          catch (err) { onNotify(err instanceof Error ? err.message : 'Unable to approve teacher verification.'); }
                        }} className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">Approve</button>
                        <button type="button" onClick={async () => {
                          const note = window.prompt('Reason for rejecting this teacher verification:')?.trim();
                          if (!note) return;
                          try { await adminApi.reviewTeacherVerification(u.uid, 'rejected', note); onNotify('Teacher verification rejected.'); await onReload();
                            setUserDirectoryRefresh((value) => value + 1); }
                          catch (err) { onNotify(err instanceof Error ? err.message : 'Unable to reject teacher verification.'); }
                        }} className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold">Reject</button>
                      </div>
                    )}
                    {u.teacherVerifiedAt && <p className={`text-[10px] ${mutedText}`}>Reviewed by {u.teacherVerifiedBy || 'Admin'} · {new Date(u.teacherVerifiedAt).toLocaleString()}</p>}
                  </div>
                )}
                {editingUserId === u.uid && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={userEditForm.displayName}
                      onChange={(event) => setUserEditForm({ ...userEditForm, displayName: event.target.value })}
                      aria-label="User display name"
                      placeholder="Full name"
                      className={`h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                    <input
                      value={userEditForm.phone}
                      onChange={(event) => setUserEditForm({ ...userEditForm, phone: event.target.value })}
                      aria-label="User phone"
                      placeholder="Phone number"
                      className={`h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                    <div className="flex gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminApi.updateUserRole(u.uid, userEditForm);
                            setEditingUserId(null);
                            onNotify(`Updated profile for ${u.email}.`);
                            await onReload();
                            setUserDirectoryRefresh((value) => value + 1);
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to update user profile.');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold"
                      >
                        Save Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUserId(null)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingUserId(u.uid);
                    setUserEditForm({ displayName: u.displayName, phone: u.phone || '' });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold cursor-pointer"
                >
                  Edit Profile
                </button>
                {u.uid !== currentAdminUid && (
                  <button
                    type="button"
                    onClick={async () => {
                      
                      try {
                        await adminApi.revokeUserSessions(u.uid);
                        onNotify(`All active sessions for ${u.email} were revoked.`);
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to revoke user sessions.');
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-bold"
                    title="Sign this user out on all devices"
                  >
                    Revoke All Sessions
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    if (deviceSessionsOpen === u.uid) { setDeviceSessionsOpen(null); return; }
                    setDeviceSessionsOpen(u.uid);
                    setDeviceSessionsLoading(u.uid);
                    try {
                      const result = await adminApi.getUserSessions(u.uid);
                      setDeviceSessions((prev) => ({ ...prev, [u.uid]: result.sessions }));
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to load device sessions.');
                    } finally {
                      setDeviceSessionsLoading(null);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-violet-500/15 text-violet-300 font-bold"
                >
                  {deviceSessionsOpen === u.uid ? 'Hide Devices' : 'View Devices'}
                </button>
                <select
                  aria-label={`Branch for ${u.email}`}
                  value={u.branchId || 'online'}
                  onChange={async (e) => {
                    try {
                      await adminApi.updateUserRole(u.uid, { branchId: e.target.value });
                      onNotify(`Updated ${u.email} branch to ${e.target.value}.`);
                      await onReload();
                            setUserDirectoryRefresh((value) => value + 1);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update user branch.');
                    }
                  }}
                  className={`h-8 px-2.5 rounded-lg border ${inputCls}`}
                >
                  <option value="online">Online</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Role for ${u.email}`}
                  value={u.role}
                  onChange={async (e) => {
                    const nextRole = e.target.value as UserRole;
                    
                    try {
                      await adminApi.updateUserRole(u.uid, { role: nextRole });
                      onNotify(`Updated ${u.email} role to ${e.target.value}.`);
                      await onReload();
                            setUserDirectoryRefresh((value) => value + 1);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update user role.');
                    }
                  }}
                  className={`h-8 px-2.5 rounded-lg border ${inputCls}`}
                >
                  {(['student', 'teacher', 'guardian', 'branch_manager', 'admin'] as UserRole[]).map(
                    (r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const action = u.active ? 'suspend' : 'reactivate';
                    
                    try {
                      await adminApi.updateUserRole(u.uid, { active: !u.active });
                      onNotify(`${u.email} ${u.active ? 'suspended' : 'reactivated'}.`);
                      await onReload();
                            setUserDirectoryRefresh((value) => value + 1);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update user status.');
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-bold cursor-pointer"
                >
                  {u.active ? 'Suspend' : 'Activate'}
                </button>
              </div>
              {deviceSessionsOpen === u.uid && (
                <div className={`mt-3 rounded-xl border p-3 space-y-2 ${isDark ? 'border-white/10 bg-slate-950/30' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold">Signed-in devices · {deviceSessions[u.uid]?.filter((session) => session.active).length || 0} active</p>
                    <button type="button" onClick={async () => {
                      setDeviceSessionsLoading(u.uid);
                      try { const result = await adminApi.getUserSessions(u.uid); setDeviceSessions((prev) => ({ ...prev, [u.uid]: result.sessions })); }
                      catch (err) { onNotify(err instanceof Error ? err.message : 'Unable to refresh device sessions.'); }
                      finally { setDeviceSessionsLoading(null); }
                    }} className="text-[11px] font-bold text-sky-400">Refresh</button>
                  </div>
                  {deviceSessionsLoading === u.uid ? <p className={mutedText}>Loading device sessions…</p>
                    : (deviceSessions[u.uid] || []).length === 0 ? <p className={mutedText}>No tracked device sessions yet. Sessions created before this feature are not individually listed.</p>
                    : (deviceSessions[u.uid] || []).map((session) => (
                      <div key={session.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-500/10 pt-2">
                        <div className="min-w-0">
                          <p className="font-bold">{session.deviceLabel} <span className={session.active ? 'text-emerald-400' : 'text-slate-500'}>· {session.active ? 'Active' : session.revokedAt ? 'Revoked' : 'Expired / signed out'}</span></p>
                          <p className={`text-[10px] ${mutedText}`}>Last seen: {new Date(session.lastSeenAt).toLocaleString()} · Created: {new Date(session.createdAt).toLocaleString()}</p>
                        </div>
                        {session.active && (
                          <button type="button" onClick={async () => {
                            
                            try {
                              await adminApi.revokeUserSession(u.uid, session.id);
                              const result = await adminApi.getUserSessions(u.uid);
                              setDeviceSessions((prev) => ({ ...prev, [u.uid]: result.sessions }));
                              onNotify(`Device session revoked for ${u.email}.`);
                            } catch (err) { onNotify(err instanceof Error ? err.message : 'Unable to revoke this device.'); }
                          }} className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-bold">Revoke device</button>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/15 pt-3">
            <p className={mutedText}>Showing {userDirectoryTotal === 0 ? 0 : (userDirectoryPage - 1) * 25 + 1}–{Math.min(userDirectoryPage * 25, userDirectoryTotal)} of {userDirectoryTotal} accounts</p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={userDirectoryPage <= 1 || userDirectoryLoading} onClick={() => setUserDirectoryPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <span className={mutedText}>Page {userDirectoryPages === 0 ? 0 : userDirectoryPage} / {userDirectoryPages}</span>
              <button type="button" disabled={userDirectoryPage >= userDirectoryPages || userDirectoryLoading} onClick={() => setUserDirectoryPage((page) => Math.min(userDirectoryPages, page + 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'branches') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <h3 className="text-sm font-extrabold">Branch Managers Directory</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await adminApi.saveBranchManager(bmForm);
                onNotify(`Branch Manager ${bmForm.name} saved.`);
                setBmForm({ name: '', email: '', branchName: 'Uttara Campus', city: 'Dhaka', phone: '' });
                await onReload();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to save branch manager.');
              }
            }}
            className="grid grid-cols-2 gap-2"
          >
            <input
              required
              placeholder="Manager Name"
              value={bmForm.name}
              onChange={(e) => setBmForm({ ...bmForm, name: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              type="email"
              placeholder="Manager Email"
              value={bmForm.email}
              onChange={(e) => setBmForm({ ...bmForm, email: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              placeholder="Branch Name"
              value={bmForm.branchName}
              onChange={(e) => setBmForm({ ...bmForm, branchName: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Phone"
              value={bmForm.phone}
              onChange={(e) => setBmForm({ ...bmForm, phone: e.target.value })}
              className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <button
              type="submit"
              className="col-span-2 h-9 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer"
            >
              {bmForm.id ? 'Update Branch Manager' : 'Add Branch Manager'}
            </button>
            {bmForm.id && <button type="button" onClick={() => setBmForm({ name: '', email: '', branchName: 'Uttara Campus', city: 'Dhaka', phone: '' })} className="col-span-2 h-9 rounded-lg border border-slate-500/30 font-bold">Cancel Edit</button>}
          </form>


          <div className="flex flex-wrap items-center gap-2">
            <input value={branchManagerSearch} onChange={(event) => { setBranchManagerSearch(event.target.value); setBranchManagerPage(1); }} placeholder="Search manager, email, branch, city or phone..." className={`h-9 min-w-0 flex-1 rounded-lg border px-3 ${inputCls}`} />
            <span className={mutedText}>{branchManagerTotal} managers</span>
          </div>
          {branchManagerError && <p className="text-rose-400">{branchManagerError}</p>}
          {branchManagerLoading && <p className={mutedText}>Loading branch managers...</p>}
          <div className="space-y-2">
            {branchManagerRows.map((bm) => (
              <div key={bm.id} className={`rounded-xl border p-3 flex justify-between items-center ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{bm.name} · {bm.branchName}</p>
                  <p className={`text-[11px] ${mutedText}`}>{bm.email} · {bm.phone}</p>
                </div>
                <div className="flex items-center gap-2">
                <button type="button" onClick={() => setBmForm({ id: bm.id, name: bm.name, email: bm.email, branchName: bm.branchName, city: bm.city || 'Dhaka', phone: bm.phone || '' })} className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 font-bold">Edit</button>
                <button
                  type="button"
                  onClick={async () => {
                    
                    try {
                      await adminApi.deleteBranchManager(bm.id);
                      onNotify(`Removed branch manager ${bm.name}.`);
                      await onReload();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to delete branch manager.');
                    }
                  }}
                  className="p-1.5 rounded bg-rose-500/20 text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-500/10 pt-3">
            <span className={mutedText}>Page {branchManagerTotal === 0 ? 0 : branchManagerPage} / {branchManagerPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={branchManagerPage <= 1 || branchManagerLoading} onClick={() => setBranchManagerPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <button type="button" disabled={branchManagerPage >= branchManagerPages || branchManagerLoading} onClick={() => setBranchManagerPage((page) => Math.min(branchManagerPages, page + 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>

        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <h3 className="text-sm font-extrabold">Publish Guardian Progress Report</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (grForm.id) {
                  await adminApi.updateGuardianReport(grForm.id, grForm);
                  onNotify(`Guardian progress report for ${grForm.studentEmail} updated.`);
                } else {
                  await adminApi.addGuardianReport(grForm);
                  onNotify(`Linked live progress report for ${grForm.studentEmail}.`);
                }
                setGrForm({
                  id: '',
                  guardianEmail: '',
                  studentEmail: '',
                  reportPeriod: 'Live Student Progress',
                  summaryNote: '',
                });
                await onReload();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to publish guardian report.');
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                required
                type="email"
                placeholder="Registered Guardian Email"
                value={grForm.guardianEmail}
                onChange={(e) => setGrForm({ ...grForm, guardianEmail: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                required
                type="email"
                placeholder="Registered Student Email"
                value={grForm.studentEmail}
                onChange={(e) => setGrForm({ ...grForm, studentEmail: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <p className={`text-[11px] ${mutedText}`}>Attendance and exam averages are calculated from the student's saved records, not manually entered percentages.</p>
            <textarea
              rows={2}
              placeholder="Academic progress summary..."
              value={grForm.summaryNote}
              onChange={(e) => setGrForm({ ...grForm, summaryNote: e.target.value })}
              className={`w-full p-2.5 rounded-lg border ${inputCls}`}
            />
            <button
              type="submit"
              className="w-full h-9 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer"
            >
              {grForm.id ? 'Update Guardian Report' : `Publish Guardian Report (${guardianReportTotal} total)`}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
            <input value={guardianReportSearch} onChange={(event) => { setGuardianReportSearch(event.target.value); setGuardianReportPage(1); }} placeholder="Search guardian, student or report..." className={`h-9 min-w-0 flex-1 rounded-lg border px-3 ${inputCls}`} />
            <span className={mutedText}>{guardianReportTotal} reports</span>
          </div>
          {guardianReportError && <p className="text-rose-400">{guardianReportError}</p>}
          {guardianReportLoading && <p className={mutedText}>Loading guardian reports...</p>}
          {guardianReportRows.length > 0 && (
            <div className="space-y-2 max-h-96 overflow-y-auto pt-2">
              {guardianReportRows.map((gr) => (
                <div key={gr.id} className={`rounded-xl border p-3 ${subPanelCls}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {gr.studentName} · Guardian: {gr.guardianEmail}
                      </p>
                      <p className={`text-[11px] font-mono ${mutedText}`}>
                        Attendance: {gr.attendancePercent}% · Exam Avg: {gr.examAverage}% · {gr.reportPeriod}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => setGrForm({
                          id: gr.id,
                          guardianEmail: gr.guardianEmail,
                          studentEmail: gr.studentEmail || '',
                          reportPeriod: gr.reportPeriod,
                          summaryNote: gr.summaryNote || '',
                        })}
                        className="px-2 py-1 rounded-lg bg-orange-500/15 text-orange-300 font-bold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          
                          try {
                            await adminApi.deleteGuardianReport(gr.id);
                            onNotify('Guardian report deleted.');
                            await onReload();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to delete guardian report.');
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-2">
            <button type="button" disabled={guardianReportPage <= 1 || guardianReportLoading} onClick={() => setGuardianReportPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Previous</button>
            <span className={mutedText}>Page {guardianReportTotal === 0 ? 0 : guardianReportPage} / {guardianReportPages}</span>
            <button type="button" disabled={guardianReportPage >= guardianReportPages || guardianReportLoading} onClick={() => setGuardianReportPage((page) => Math.min(guardianReportPages, page + 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 font-bold disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'certificates') {
    return <AdminCertificatesPanel adminApi={adminApi} onNotify={onNotify} />;
  }

  return <div className={`rounded-2xl p-6 ${panelCls}`}>Select an Admin workspace.</div>;
}
