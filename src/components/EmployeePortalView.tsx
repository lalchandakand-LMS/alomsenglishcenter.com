import { useEffect, useState, type FormEvent } from 'react';
import {
  Award, BookOpen, Building2, CalendarCheck, FileText, LayoutDashboard,
  LifeBuoy, Megaphone, Users, Video, Wallet, BriefcaseBusiness,
} from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { AppNotification, AppView, SiteSettings, UserProfile } from '../types/lms';
import { MarketingWorkspace } from './MarketingWorkspace';
import { PortalWorkspaceShell } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';
import { confirmAction } from '../utils/confirmDialog';

interface EmployeeProfile {
  user: UserProfile;
  jobTitle: string;
  permissions: string[];
}

interface EmployeePortalViewProps {
  user: UserProfile | null;
  onSignOut: () => void;
  lang: AppLanguage;
  siteSettings?: SiteSettings;
  notifications?: AppNotification[];
  seenNotificationIds?: string[];
  onMarkNotificationSeen?: (id: string) => void;
  onMarkAllNotificationsSeen?: () => void;
  onNavigateView?: (view: AppView) => void;
  onProfileUpdated?: (user: UserProfile) => void;
  onChangeLang?: (next: AppLanguage) => void;
}

const permissionLabels: Record<string, { en: string; bn: string }> = {
  'students.read': { en: 'View students', bn: 'শিক্ষার্থী দেখা' },
  'students.manage': { en: 'Manage students', bn: 'শিক্ষার্থী পরিচালনা' },
  'admissions.read': { en: 'View admissions', bn: 'ভর্তি আবেদন দেখা' },
  'admissions.review': { en: 'Review admissions (reject / reopen)', bn: 'ভর্তি আবেদন যাচাই (বাতিল / পুনরায় চালু)' },
  'payments.read': { en: 'View payments', bn: 'পেমেন্ট দেখা' },
  'payments.export': { en: 'Export assigned-branch payment CSV', bn: 'নিজ শাখার পেমেন্ট CSV এক্সপোর্ট' },
  'payments.verify': { en: 'Verify or reject pending payments', bn: 'অপেক্ষমাণ পেমেন্ট যাচাই / বাতিল' },
  'attendance.read': { en: 'View attendance', bn: 'উপস্থিতি দেখা' },
  'attendance.manage': { en: 'Create and correct attendance records', bn: 'উপস্থিতি তৈরি ও সংশোধন' },
  'courses.read': { en: 'View courses', bn: 'কোর্স দেখা' },
  'courses.manage': { en: 'Edit course details in assigned branch', bn: 'নিজ শাখার কোর্সের তথ্য সম্পাদনা' },
  'live_classes.read': { en: 'View live classes', bn: 'লাইভ ক্লাস দেখা' },
  'live_classes.manage': { en: 'Edit live class title and schedule in assigned branch', bn: 'নিজ শাখার লাইভ ক্লাসের শিরোনাম ও সময় সম্পাদনা' },
  'reports.read': { en: 'View branch reports', bn: 'শাখার রিপোর্ট দেখা' },
  'branches.read': { en: 'View branch details', bn: 'শাখার তথ্য দেখা' },
  'certificates.read': { en: 'View branch certificates', bn: 'শাখার সার্টিফিকেট দেখা' },
  'seo.manage': { en: 'Manage website SEO', bn: 'ওয়েবসাইট SEO পরিচালনা' },
  'marketing.promote': { en: 'Manage promotions and campaigns', bn: 'প্রমোশন ও ক্যাম্পেইন পরিচালনা' },
  'hr.directory.read': { en: 'View assigned-branch staff directory', bn: 'নিজ শাখার কর্মী তালিকা দেখা' },
  'support.tickets.manage': { en: 'Manage assigned-branch support tickets', bn: 'নিজ শাখার Support Ticket পরিচালনা' },
};

export function EmployeePortalView({
  user, onSignOut, lang, siteSettings, notifications = [], seenNotificationIds = [],
  onMarkNotificationSeen = () => {}, onMarkAllNotificationsSeen = () => {},
  onNavigateView, onProfileUpdated, onChangeLang,
}: EmployeePortalViewProps) {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [students, setStudents] = useState<Array<{ uid: string; email: string; displayName: string; phone: string; createdAt: string }>>([]);
  const [studentsError, setStudentsError] = useState('');
  const [studentForm, setStudentForm] = useState({ displayName: '', email: '', phone: '', password: '' });
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<{ uid: string; displayName: string; phone: string } | null>(null);
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const [workspace, setWorkspace] = useState<{
    admissions?: Array<{ id: string; applicantName: string; phone: string; email: string; status: string; createdAt: string }>;
    payments?: Array<{ id: string; transactionId: string; studentName: string; courseTitle: string; amountBdt: number; status: string; createdAt: string }>;
    attendance?: Array<{ id: string; studentName: string; courseTitle: string; sessionDate: string; mode: string; status: string }>;
    courses?: Array<{ id: string; title: string; category: string; level: string; priceBdt: number; published: boolean }>;
    liveClasses?: Array<{ id: string; title: string; instructorName: string; scheduledAt: string; scheduledIso: string; active: boolean }>;
    branch?: { id: string; nameBn: string; nameEn: string; addressBn: string; addressEn: string; city: string; phone: string };
    reports?: { students: number; admissions: number; pendingPayments: number; pendingAmountBdt: number; verifiedPayments: number; verifiedAmountBdt: number; attendanceRecords: number; courses: number; activeLiveClasses: number };
    certificates?: Array<{ certId: string; studentName: string; courseTitle: string; scorePercent: number; issuedAtLabel: string; revoked: boolean }>;
    staffDirectory?: Array<{ uid: string; displayName: string; jobTitle: string; active: boolean }>;
    supportTickets?: Array<{ id: string; studentName: string; subject: string; priority: string; status: string; assignedEmployeeUid: string | null; messages: Array<{ id: string; authorRole: string; body: string; createdAt: string }> }>;
  }>({});
  const [workspaceError, setWorkspaceError] = useState('');
  const [employeeSupportPage, setEmployeeSupportPage] = useState(1);
  const [employeeSupportPagination, setEmployeeSupportPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [workspaceActionBusy, setWorkspaceActionBusy] = useState<string | null>(null);
  const [replyOpenTicketId, setReplyOpenTicketId] = useState<string | null>(null);
  const [supportReplyDrafts, setSupportReplyDrafts] = useState<Record<string, string>>({});
  const [attendanceOptions, setAttendanceOptions] = useState<{ students: Array<{ uid: string; email: string; displayName: string; phone: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>({ students: [], page: 1, limit: 50, total: 0, totalPages: 1, hasMore: false });
  const [attendanceOptionsPage, setAttendanceOptionsPage] = useState(1);
  const [attendanceOptionsSearch, setAttendanceOptionsSearch] = useState('');
  const [attendanceOptionsLoading, setAttendanceOptionsLoading] = useState(false);
  const [attendanceOptionsError, setAttendanceOptionsError] = useState('');
  const [attendanceForm, setAttendanceForm] = useState({
    studentEmail: '',
    courseTitle: '',
    sessionDate: new Date().toISOString().slice(0, 10),
    mode: 'offline' as 'online' | 'offline' | 'hybrid',
    status: 'present' as 'present' | 'late' | 'absent' | 'excused',
  });
  useEffect(() => {
    let active = true;
    apiClient.getEmployeeProfile()
      .then((result) => { if (active) setProfile(result); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Employee profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!profile?.permissions.includes('students.read') && !profile?.permissions.includes('students.manage')) return;
    let active = true;
    apiClient.getEmployeeStudents()
      .then((result) => { if (active) setStudents(result.students); })
      .catch((err) => { if (active) setStudentsError(err instanceof Error ? err.message : 'Students could not be loaded.'); });
    return () => { active = false; };
  }, [profile?.permissions]);
  useEffect(() => {
    if (!profile) return;
    let active = true;
    const permissions = new Set(profile.permissions);
    const tasks: Promise<void>[] = [];
    if (permissions.has('admissions.read') || permissions.has('admissions.review')) tasks.push(apiClient.getEmployeeAdmissions().then((r) => { if (active) setWorkspace((v) => ({ ...v, admissions: r.applications })); }));
    if (permissions.has('payments.read') || permissions.has('payments.verify')) tasks.push(apiClient.getEmployeePayments().then((r) => { if (active) setWorkspace((v) => ({ ...v, payments: r.payments })); }));
    if (permissions.has('attendance.read') || permissions.has('attendance.manage')) tasks.push(apiClient.getEmployeeAttendance().then((r) => { if (active) setWorkspace((v) => ({ ...v, attendance: r.attendance })); }));
    if (permissions.has('courses.read') || permissions.has('courses.manage')) tasks.push(apiClient.getEmployeeCourses().then((r) => { if (active) setWorkspace((v) => ({ ...v, courses: r.courses })); }));
    if (permissions.has('live_classes.read') || permissions.has('live_classes.manage')) tasks.push(apiClient.getEmployeeLiveClasses().then((r) => { if (active) setWorkspace((v) => ({ ...v, liveClasses: r.liveClasses })); }));
    if (permissions.has('branches.read')) tasks.push(apiClient.getEmployeeBranch().then((r) => { if (active) setWorkspace((v) => ({ ...v, branch: r.branch })); }));
    if (permissions.has('reports.read')) tasks.push(apiClient.getEmployeeReports().then((r) => { if (active) setWorkspace((v) => ({ ...v, reports: r })); }));
    if (permissions.has('certificates.read')) tasks.push(apiClient.getEmployeeCertificates().then((r) => { if (active) setWorkspace((v) => ({ ...v, certificates: r.certificates })); }));
    if (permissions.has('hr.directory.read')) tasks.push(apiClient.getEmployeeStaffDirectory().then((r) => { if (active) setWorkspace((v) => ({ ...v, staffDirectory: r.staff })); }));
    if (permissions.has('support.tickets.manage')) tasks.push(apiClient.getEmployeeSupportTickets(employeeSupportPage).then((r) => { if (active) { setWorkspace((v) => ({ ...v, supportTickets: r.tickets })); setEmployeeSupportPagination(r.pagination); } }));
    Promise.all(tasks).catch((err) => { if (active) setWorkspaceError(err instanceof Error ? err.message : 'Some branch information could not be loaded.'); });
    return () => { active = false; };
  }, [profile, employeeSupportPage]);
  useEffect(() => {
    if (!profile?.permissions.includes('attendance.manage')) return;
    let active = true;
    setAttendanceOptionsLoading(true);
    setAttendanceOptionsError('');
    apiClient.getEmployeeAttendanceOptions({ page: attendanceOptionsPage, limit: 50, search: attendanceOptionsSearch })
      .then((result) => {
        if (!active) return;
        setAttendanceOptions(result);
        if (attendanceForm.studentEmail && !result.students.some((student) => student.email === attendanceForm.studentEmail)) {
          setAttendanceForm((current) => ({ ...current, studentEmail: '', courseTitle: '' }));
        }
      })
      .catch((err) => { if (active) setAttendanceOptionsError(err instanceof Error ? err.message : 'Attendance roster could not be loaded.'); })
      .finally(() => { if (active) setAttendanceOptionsLoading(false); });
    return () => { active = false; };
  }, [profile?.permissions, attendanceOptionsPage, attendanceOptionsSearch]);

  const bn = lang === 'bn';
  const selectedAttendanceStudent = attendanceOptions.students.find((student) => student.email === attendanceForm.studentEmail);
  const reviewAdmission = async (id: string, status: 'pending' | 'rejected') => {
    const note = window.prompt(bn ? 'যাচাই নোট (ঐচ্ছিক)' : 'Review note (optional)', '');
    if (note === null) return;
    setWorkspaceActionBusy(id);
    try {
      await apiClient.reviewEmployeeAdmission(id, { status, reviewNote: note });
      setWorkspace((current) => ({ ...current, admissions: current.admissions?.map((item) => item.id === id ? { ...item, status } : item) }));
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Admission review failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };
  const verifyPayment = async (id: string, status: 'verified' | 'rejected') => {
    const confirmed = await confirmAction(bn ? (status === 'verified' ? 'এই পেমেন্টটি যাচাই করবেন?' : 'এই পেমেন্টটি বাতিল করবেন?') : (status === 'verified' ? 'Verify this payment?' : 'Reject this payment?'), { title: bn ? 'পেমেন্ট নিশ্চিত করুন' : 'Confirm payment action', confirmLabel: status === 'verified' ? (bn ? 'যাচাই করুন' : 'Verify') : (bn ? 'বাতিল করুন' : 'Reject') });
    if (!confirmed) return;
    setWorkspaceActionBusy(id);
    try {
      await apiClient.verifyEmployeePayment(id, { status });
      setWorkspace((current) => ({ ...current, payments: current.payments?.map((item) => item.id === id ? { ...item, status } : item) }));
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Payment verification failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };
  const updateSupportTicket = async (id: string, status: 'in_progress' | 'waiting_student' | 'resolved' | 'closed') => {
    setWorkspaceActionBusy(id); setWorkspaceError('');
    try {
      await apiClient.updateEmployeeSupportTicket(id, { status });
      const refreshed = await apiClient.getEmployeeSupportTickets(employeeSupportPage);
      setWorkspace((current) => ({ ...current, supportTickets: refreshed.tickets })); setEmployeeSupportPagination(refreshed.pagination);
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Support ticket update failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };
  const replySupportTicket = async (id: string) => {
    const body = (supportReplyDrafts[id] || '').trim();
    if (body.length < 2 || body.length > 5000) {
      setWorkspaceError(bn ? 'উত্তর কমপক্ষে ২ এবং সর্বোচ্চ ৫০০০ অক্ষরের হতে হবে।' : 'Reply must be between 2 and 5,000 characters.');
      return;
    }
    setWorkspaceActionBusy(id); setWorkspaceError('');
    try {
      await apiClient.replyEmployeeSupportTicket(id, body);
      const refreshed = await apiClient.getEmployeeSupportTickets();
      setWorkspace((current) => ({ ...current, supportTickets: refreshed.tickets }));
      setSupportReplyDrafts((current) => ({ ...current, [id]: '' }));
      setReplyOpenTicketId(null);
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Support ticket reply failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };

  const correctAttendance = async (item: NonNullable<typeof workspace.attendance>[number], status: 'present' | 'late' | 'absent' | 'excused') => {
    if (!(await confirmAction(bn ? 'উপস্থিতির অবস্থা পরিবর্তন করবেন?' : 'Change this attendance status?', { title: bn ? 'উপস্থিতি সংশোধন' : 'Correct attendance' }))) return;
    setWorkspaceActionBusy(item.id);
    try {
      await apiClient.updateEmployeeAttendance(item.id, { sessionDate: item.sessionDate, mode: item.mode as 'online' | 'offline' | 'hybrid', status });
      setWorkspace((current) => ({ ...current, attendance: current.attendance?.map((entry) => entry.id === item.id ? { ...entry, status } : entry) }));
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Attendance update failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };
  const createAttendance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAttendanceStudent || !selectedAttendanceStudent.courses.some((course) => course.title === attendanceForm.courseTitle)) {
      setWorkspaceError(bn ? 'তালিকা থেকে শিক্ষার্থী ও তার ভর্তি থাকা কোর্স নির্বাচন করুন।' : 'Select a student and one of their enrolled courses from the lists.');
      return;
    }
    setWorkspaceActionBusy('new-attendance');
    setWorkspaceError('');
    try {
      const created = await apiClient.createEmployeeAttendance(attendanceForm);
      setWorkspace((current) => ({
        ...current,
        attendance: [created, ...(current.attendance || []).filter((item) => item.id !== created.id)],
      }));
      setAttendanceForm((current) => ({ ...current, studentEmail: '', courseTitle: '' }));
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Attendance could not be recorded.');
    } finally {
      setWorkspaceActionBusy(null);
    }
  };


  const editEmployeeCourse = async (item: NonNullable<typeof workspace.courses>[number]) => {
    const title = window.prompt(bn ? 'কোর্সের নাম' : 'Course title', item.title);
    if (title === null) return;
    const category = window.prompt(bn ? 'ক্যাটাগরি' : 'Category', item.category);
    if (category === null) return;
    const level = window.prompt(bn ? 'লেভেল' : 'Level', item.level);
    if (level === null) return;
    const price = window.prompt(bn ? 'মূল্য (টাকা)' : 'Price (BDT)', String(item.priceBdt));
    if (price === null) return;
    setWorkspaceActionBusy(item.id); setWorkspaceError('');
    try {
      const saved = await apiClient.updateEmployeeCourse(item.id, { title, category, level, priceBdt: Number(price) });
      setWorkspace((current) => ({ ...current, courses: current.courses?.map((course) => course.id === item.id ? { ...course, ...saved } : course) }));
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Course update failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };
  const editEmployeeLiveClass = async (item: NonNullable<typeof workspace.liveClasses>[number]) => {
    const title = window.prompt(bn ? 'লাইভ ক্লাসের নাম' : 'Live class title', item.title);
    if (title === null) return;
    const scheduledIso = window.prompt(bn ? 'তারিখ ও সময় (ISO format, যেমন 2026-12-20T10:00:00.000Z)' : 'Schedule (ISO format, e.g. 2026-12-20T10:00:00.000Z)', item.scheduledIso);
    if (scheduledIso === null) return;
    const parsed = new Date(scheduledIso);
    if (Number.isNaN(parsed.getTime())) { setWorkspaceError(bn ? 'সঠিক তারিখ ও সময় দিন।' : 'Enter a valid date and time.'); return; }
    const scheduledAtLabel = parsed.toLocaleString();
    setWorkspaceActionBusy(item.id); setWorkspaceError('');
    try {
      const saved = await apiClient.updateEmployeeLiveClass(item.id, { title, scheduledAtLabel, scheduledIso: parsed.toISOString() });
      setWorkspace((current) => ({ ...current, liveClasses: current.liveClasses?.map((entry) => entry.id === item.id ? { ...entry, ...saved } : entry) }));
    } catch (err) { setWorkspaceError(err instanceof Error ? err.message : 'Live class update failed.'); }
    finally { setWorkspaceActionBusy(null); }
  };

  const permissionSet = new Set(profile?.permissions || []);
  const navItems = [
    { id: 'overview', label: bn ? 'সারসংক্ষেপ' : 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, visible: true },
    { id: 'students', label: bn ? 'শিক্ষার্থী' : 'Students', icon: <Users className="h-4 w-4" />, visible: permissionSet.has('students.read') || permissionSet.has('students.manage') },
    { id: 'admissions', label: bn ? 'ভর্তি' : 'Admissions', icon: <FileText className="h-4 w-4" />, visible: permissionSet.has('admissions.read') || permissionSet.has('admissions.review') },
    { id: 'payments', label: bn ? 'পেমেন্ট' : 'Payments', icon: <Wallet className="h-4 w-4" />, visible: permissionSet.has('payments.read') || permissionSet.has('payments.verify') || permissionSet.has('payments.export') },
    { id: 'attendance', label: bn ? 'উপস্থিতি' : 'Attendance', icon: <CalendarCheck className="h-4 w-4" />, visible: permissionSet.has('attendance.read') || permissionSet.has('attendance.manage') },
    { id: 'courses', label: bn ? 'কোর্স' : 'Courses', icon: <BookOpen className="h-4 w-4" />, visible: permissionSet.has('courses.read') || permissionSet.has('courses.manage') },
    { id: 'live-classes', label: bn ? 'লাইভ ক্লাস' : 'Live classes', icon: <Video className="h-4 w-4" />, visible: permissionSet.has('live_classes.read') || permissionSet.has('live_classes.manage') },
    { id: 'certificates', label: bn ? 'সার্টিফিকেট' : 'Certificates', icon: <Award className="h-4 w-4" />, visible: permissionSet.has('certificates.read') },
    { id: 'staff', label: bn ? 'কর্মী তালিকা' : 'Staff directory', icon: <BriefcaseBusiness className="h-4 w-4" />, visible: permissionSet.has('hr.directory.read') },
    { id: 'support', label: bn ? 'সাপোর্ট টিকিট' : 'Support tickets', icon: <LifeBuoy className="h-4 w-4" />, visible: permissionSet.has('support.tickets.manage') },
    { id: 'marketing', label: bn ? 'মার্কেটিং' : 'Marketing', icon: <Megaphone className="h-4 w-4" />, visible: permissionSet.has('seo.manage') || permissionSet.has('marketing.promote') },
    { id: 'branch', label: bn ? 'শাখার তথ্য' : 'Branch details', icon: <Building2 className="h-4 w-4" />, visible: permissionSet.has('branches.read') },
  ].filter((item) => item.visible).map(({ visible: _visible, ...item }) => item);
  return (
    <PortalWorkspaceShell
      role="employee"
      roleTitle={profile?.jobTitle || (bn ? 'কর্মচারী' : 'Employee')}
      roleBadgeOverride={profile?.jobTitle || (bn ? 'কর্মচারী' : 'EMPLOYEE')}
      roleSubtitle={user?.email || ''}
      user={profile?.user || user || undefined}
      userDisplayName={profile?.user.displayName || user?.displayName || (bn ? 'কর্মচারী' : 'Employee')}
      userAvatarUrl={profile?.user.avatarUrl || user?.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      glassSettings={siteSettings?.themeColors}
      lang={lang}
      onChangeLang={onChangeLang}
      navGroups={[{ groupLabel: bn ? 'কর্মী ও শাখা' : 'Employee workspace', items: navItems }]}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={() => onNavigateView?.('home')}
      onProfileUpdated={onProfileUpdated}
      onSignOut={onSignOut}
    >
      <div className="space-y-6">
        {loading && <p className="rounded-2xl border border-slate-500/20 p-5 text-sm">{bn ? 'অনুমতি লোড হচ্ছে…' : 'Loading your access…'}</p>}
        {error && <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 text-sm text-red-500">{error}</p>}
        {profile && activeTab === 'overview' && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-extrabold">{bn ? 'আপনার দায়িত্ব ও অনুমতি' : 'Your responsibilities & permissions'}</h2><p className="mt-1 text-xs text-slate-500">{bn ? 'শুধু Admin কর্তৃক নির্ধারিত অনুমতিগুলো দেখানো হচ্ছে।' : 'Only permissions explicitly assigned by the Admin are shown.'}</p></div>
              <span className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-bold text-orange-600">{bn ? 'শাখা' : 'Branch'}: {profile.user.branchId || '—'}</span>
            </div>
            {profile.permissions.length ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profile.permissions.map((permission) => (
                  <div key={permission} className="rounded-xl border border-slate-500/15 bg-slate-500/5 p-4 text-sm font-semibold">
                    <span className="mr-2 text-emerald-500">✓</span>{permissionLabels[permission]?.[lang] || permission}
                  </div>
                ))}
              </div>
            ) : <p className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm">{bn ? 'এখনো কোনো কাজের অনুমতি দেওয়া হয়নি। Admin-এর সঙ্গে যোগাযোগ করুন।' : 'No work permissions have been assigned yet. Please contact the Admin.'}</p>}
          </section>
        )}
        {workspaceError && <p role="alert" className="rounded-xl border border-red-500/30 p-3 text-sm text-red-500">{workspaceError}</p>}
        {activeTab === 'support' && workspace.supportTickets && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'সাপোর্ট টিকিট' : 'Support ticket queue'}</h2>
            <p className="mt-1 text-xs text-slate-500">{bn ? 'শুধু আপনার শাখার অর্পিত অথবা অনির্ধারিত টিকিট দেখানো হয়।' : 'Only tickets from your branch that are assigned to you or unassigned are shown.'}</p>
            <div className="mt-4 space-y-3">
              {workspace.supportTickets.map((ticket) => (
                <article key={ticket.id} className="rounded-xl border border-slate-500/15 p-4">
                  <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{ticket.subject}</p><span className="text-xs text-slate-500">{ticket.priority} · {ticket.status}</span></div>
                  <p className="mt-1 text-xs text-slate-500">{ticket.studentName}</p>
                  <div className="mt-3 rounded-xl border border-slate-500/10 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500">{bn ? 'সম্পূর্ণ কথোপকথন' : 'Full conversation'}</span>
                      <span className="text-[10px] text-slate-500">{ticket.messages.length} {bn ? 'টি বার্তা' : 'messages'}</span>
                    </div>
                    <div className="max-h-80 space-y-2 overflow-y-auto">
                      {ticket.messages.map((message) => (
                        <div key={message.id} className={message.authorRole === 'employee' ? 'ml-3 rounded-xl border border-sky-500/15 bg-sky-500/5 p-3' : 'mr-3 rounded-xl border border-slate-500/10 bg-slate-500/5 p-3'}>
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{message.authorRole === 'employee' ? (bn ? 'কর্মী' : 'Staff') : message.authorRole === 'admin' ? 'Admin' : (bn ? 'শিক্ষার্থী' : 'Student')}</span>
                            <time className="text-[10px] text-slate-500">{new Date(message.createdAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</time>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!ticket.assignedEmployeeUid && <button type="button" disabled={workspaceActionBusy === ticket.id} onClick={() => void updateSupportTicket(ticket.id, 'in_progress')} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{bn ? 'টিকিটটি গ্রহণ করুন' : 'Claim ticket'}</button>}
                    {ticket.assignedEmployeeUid && ticket.status !== 'closed' && ticket.status !== 'resolved' && <button type="button" disabled={workspaceActionBusy === ticket.id} onClick={() => void updateSupportTicket(ticket.id, 'waiting_student')} className="rounded-lg border border-amber-500/30 px-3 py-2 text-xs font-bold text-amber-600 disabled:opacity-50">{bn ? 'শিক্ষার্থীর উত্তরের অপেক্ষা' : 'Waiting for student'}</button>}
                    {ticket.assignedEmployeeUid && ticket.status !== 'closed' && <button type="button" disabled={workspaceActionBusy === ticket.id} onClick={() => { setReplyOpenTicketId((current) => current === ticket.id ? null : ticket.id); setWorkspaceError(''); }} className="rounded-lg border border-sky-500/30 px-3 py-2 text-xs font-bold text-sky-600 disabled:opacity-50">{replyOpenTicketId === ticket.id ? (bn ? 'উত্তর বন্ধ করুন' : 'Cancel reply') : (bn ? 'উত্তর দিন' : 'Reply')}</button>}
                    {ticket.assignedEmployeeUid && ticket.status !== 'resolved' && ticket.status !== 'closed' && <button type="button" disabled={workspaceActionBusy === ticket.id} onClick={() => void updateSupportTicket(ticket.id, 'resolved')} className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-600 disabled:opacity-50">{bn ? 'সমাধান সম্পন্ন' : 'Mark resolved'}</button>}
                    {ticket.assignedEmployeeUid && ticket.status !== 'closed' && <button type="button" disabled={workspaceActionBusy === ticket.id} onClick={() => void updateSupportTicket(ticket.id, 'closed')} className="rounded-lg border border-slate-500/30 px-3 py-2 text-xs font-bold disabled:opacity-50">{bn ? 'বন্ধ করুন' : 'Close'}</button>}
                  </div>
                  {replyOpenTicketId === ticket.id && ticket.assignedEmployeeUid && ticket.status !== 'closed' && (
                    <form className="mt-3 space-y-2 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3" onSubmit={(event) => { event.preventDefault(); void replySupportTicket(ticket.id); }}>
                      <label className="block text-xs font-semibold" htmlFor={`employee-ticket-reply-${ticket.id}`}>{bn ? 'শিক্ষার্থীকে উত্তর' : 'Reply to student'}</label>
                      <textarea id={`employee-ticket-reply-${ticket.id}`} required minLength={2} maxLength={5000} rows={4} value={supportReplyDrafts[ticket.id] || ''} onChange={(event) => setSupportReplyDrafts((current) => ({ ...current, [ticket.id]: event.target.value }))} placeholder={bn ? 'আপনার উত্তর লিখুন…' : 'Write your response…'} className="w-full resize-y rounded-lg border border-slate-500/20 bg-slate-950/40 px-3 py-2 text-sm text-current outline-none focus:border-sky-500" />
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-slate-500">{(supportReplyDrafts[ticket.id] || '').length}/5000</span><button type="submit" disabled={workspaceActionBusy === ticket.id || (supportReplyDrafts[ticket.id] || '').trim().length < 2} className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{workspaceActionBusy === ticket.id ? (bn ? 'পাঠানো হচ্ছে…' : 'Sending…') : (bn ? 'উত্তর পাঠান' : 'Send reply')}</button></div>
                    </form>
                  )}
                </article>
              ))}
              {!workspace.supportTickets.length && <p className="text-sm text-slate-500">{bn ? 'কোনো টিকিট নেই।' : 'No tickets in your queue.'}</p>}
              {employeeSupportPagination.totalPages > 1 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-500/15 pt-3"><button type="button" disabled={employeeSupportPage <= 1} onClick={() => setEmployeeSupportPage((page) => Math.max(1, page - 1))} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">{bn ? 'আগের পৃষ্ঠা' : 'Previous'}</button><span className="text-xs text-slate-500">{bn ? 'পৃষ্ঠা' : 'Page'} {employeeSupportPage}/{employeeSupportPagination.totalPages} · {employeeSupportPagination.total} {bn ? 'টি টিকিট' : 'tickets'}</span><button type="button" disabled={employeeSupportPage >= employeeSupportPagination.totalPages} onClick={() => setEmployeeSupportPage((page) => Math.min(employeeSupportPagination.totalPages, page + 1))} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">{bn ? 'পরের পৃষ্ঠা' : 'Next'}</button></div>}
            </div>
          </section>
        )}
        {activeTab === 'staff' && workspace.staffDirectory && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার কর্মী তালিকা' : 'Branch staff directory'}</h2>
            <p className="mt-1 text-xs text-slate-500">{bn ? 'শুধু নাম, পদবি ও অ্যাকাউন্টের অবস্থা দেখানো হয়। ব্যক্তিগত যোগাযোগের তথ্য বা বেতন এখানে প্রকাশ করা হয় না।' : 'Only names, job titles and account status are shown. Personal contact details and salary information are not exposed.'}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {workspace.staffDirectory.map((staff) => (
                <article key={staff.uid} className="flex items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-3">
                  <div className="min-w-0"><p className="truncate text-sm font-bold">{staff.displayName}</p><p className="mt-1 text-xs text-slate-500">{staff.jobTitle}</p></div>
                  <span className={staff.active ? 'shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600' : 'shrink-0 rounded-full bg-slate-500/10 px-2.5 py-1 text-[11px] font-bold text-slate-500'}>{staff.active ? (bn ? 'সক্রিয়' : 'Active') : (bn ? 'নিষ্ক্রিয়' : 'Inactive')}</span>
                </article>
              ))}
              {!workspace.staffDirectory.length && <p className="text-sm text-slate-500">{bn ? 'এই শাখায় কোনো কর্মী পাওয়া যায়নি।' : 'No staff found in this branch.'}</p>}
            </div>
          </section>
        )}
        {activeTab === 'certificates' && workspace.certificates && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার সার্টিফিকেট' : 'Branch certificates'}</h2>
            <p className="mt-1 text-xs text-slate-500">{bn ? 'শুধু আপনার নির্ধারিত শাখার শিক্ষার্থীদের সার্টিফিকেট দেখানো হচ্ছে। ইস্যু ও বাতিলের ক্ষমতা Admin-এর কাছে থাকে।' : 'Only certificates belonging to students in your assigned branch are shown. Issuing and revoking certificates remain Admin-only.'}</p>
            <div className="mt-4 space-y-2">
              {workspace.certificates.map((certificate) => (
                <article key={certificate.certId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-500/15 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{certificate.studentName} · {certificate.courseTitle}</p>
                    <p className="mt-1 text-xs text-slate-500">{certificate.certId} · {certificate.issuedAtLabel} · {certificate.scorePercent}%</p>
                  </div>
                  <span className={certificate.revoked ? 'rounded-full bg-red-500/10 px-3 py-1 text-xs font-bold text-red-500' : 'rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600'}>{certificate.revoked ? (bn ? 'বাতিল' : 'Revoked') : (bn ? 'বৈধ' : 'Valid')}</span>
                </article>
              ))}
              {!workspace.certificates.length && <p className="text-sm text-slate-500">{bn ? 'এই শাখায় কোনো সার্টিফিকেট পাওয়া যায়নি।' : 'No certificates found for this branch.'}</p>}
            </div>
          </section>
        )}
        {activeTab === 'overview' && workspace.reports && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার সারসংক্ষেপ' : 'Branch overview'}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                [bn ? 'শিক্ষার্থী' : 'Students', workspace.reports.students],
                [bn ? 'ভর্তি আবেদন' : 'Admissions', workspace.reports.admissions],
                [bn ? 'অপেক্ষমাণ পেমেন্ট' : 'Pending payments', workspace.reports.pendingPayments],
                [bn ? 'উপস্থিতি রেকর্ড' : 'Attendance records', workspace.reports.attendanceRecords],
                [bn ? 'সক্রিয় লাইভ ক্লাস' : 'Live classes', workspace.reports.activeLiveClasses],
              ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-slate-500/15 p-3"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-xl font-black">{Number(value).toLocaleString()}</p></div>)}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-slate-500/5 p-3 text-xs">{bn ? 'অপেক্ষমাণ অর্থ' : 'Pending amount'}: ৳{workspace.reports.pendingAmountBdt.toLocaleString()}</p><p className="rounded-lg bg-slate-500/5 p-3 text-xs">{bn ? 'যাচাইকৃত অর্থ' : 'Verified amount'}: ৳{workspace.reports.verifiedAmountBdt.toLocaleString()}</p></div>
          </section>
        )}
        {activeTab === 'branch' && workspace.branch && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? workspace.branch.nameBn : workspace.branch.nameEn}</h2><p className="mt-2 text-sm text-slate-500">{bn ? workspace.branch.addressBn : workspace.branch.addressEn}</p><p className="mt-1 text-xs text-slate-500">{workspace.branch.city} · {workspace.branch.phone}</p></section>
        )}
        {activeTab === 'admissions' && workspace.admissions && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'ভর্তি আবেদন' : 'Admission applications'}</h2><div className="mt-4 space-y-2">{workspace.admissions.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span className="font-bold">{item.applicantName} · {item.phone}</span><span className="text-slate-500">{item.status}</span>{profile?.permissions.includes('admissions.review') && item.status !== 'approved' && <div className="flex gap-2">{item.status !== 'rejected' && <button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void reviewAdmission(item.id, 'rejected')} className="rounded-lg border border-red-500/30 px-3 py-1 text-xs font-bold text-red-500 disabled:opacity-50">{bn ? 'বাতিল' : 'Reject'}</button>}{item.status === 'rejected' && <button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void reviewAdmission(item.id, 'pending')} className="rounded-lg border border-orange-500/30 px-3 py-1 text-xs font-bold text-orange-600 disabled:opacity-50">{bn ? 'পুনরায় চালু' : 'Reopen'}</button>}</div>}</div>)}{!workspace.admissions.length && <p className="text-sm text-slate-500">{bn ? 'কোনো আবেদন নেই।' : 'No applications.'}</p>}</div></section>
        )}
        {activeTab === 'payments' && (workspace.payments || profile?.permissions.includes('payments.export')) && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-extrabold">{bn ? 'পেমেন্ট রেকর্ড' : 'Payment records'}</h2>{profile?.permissions.includes('payments.export') && <button type="button" disabled={workspaceActionBusy === 'payment-export'} onClick={async () => { setWorkspaceActionBusy('payment-export'); try { await apiClient.downloadEmployeePaymentsCsv(); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to export branch payments.'); } finally { setWorkspaceActionBusy(null); } }} className="rounded-lg border border-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-600 disabled:opacity-50">{workspaceActionBusy === 'payment-export' ? (bn ? 'এক্সপোর্ট হচ্ছে…' : 'Exporting…') : (bn ? 'CSV ডাউনলোড' : 'Export CSV')}</button>}</div><div className="mt-4 space-y-2">{(workspace.payments || []).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span>{item.studentName} · {item.courseTitle}</span><span className="font-bold">৳{item.amountBdt.toLocaleString()} · {item.status}</span>{profile?.permissions.includes('payments.verify') && item.status === 'pending' && <div className="flex gap-2"><button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void verifyPayment(item.id, 'verified')} className="rounded-lg border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-600 disabled:opacity-50">{bn ? 'যাচাই' : 'Verify'}</button><button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void verifyPayment(item.id, 'rejected')} className="rounded-lg border border-red-500/30 px-3 py-1 text-xs font-bold text-red-500 disabled:opacity-50">{bn ? 'বাতিল' : 'Reject'}</button></div>}</div>)}{!(workspace.payments || []).length && <p className="text-sm text-slate-500">{bn ? 'কোনো পেমেন্ট নেই।' : 'No payments.'}</p>}</div></section>
        )}
        {activeTab === 'attendance' && workspace.attendance && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'উপস্থিতি' : 'Attendance'}</h2>
            {profile?.permissions.includes('attendance.manage') && (
              <form onSubmit={createAttendance} className="mt-4 grid gap-3 rounded-2xl border border-orange-400/15 bg-slate-500/5 p-4 sm:grid-cols-2">
                <div className="grid gap-1 text-xs font-semibold">
                  <label htmlFor="employee-attendance-search">{bn ? 'শিক্ষার্থী খুঁজুন' : 'Search students'}</label>
                  <input id="employee-attendance-search" type="search" value={attendanceOptionsSearch} onChange={(event) => { setAttendanceOptionsSearch(event.target.value); setAttendanceOptionsPage(1); setAttendanceForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} placeholder={bn ? 'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন' : 'Search by name, email or phone'} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                  <label htmlFor="employee-attendance-student">{bn ? 'শিক্ষার্থী নির্বাচন' : 'Select student'}</label>
                  <select id="employee-attendance-student" required value={attendanceForm.studentEmail} onChange={(event) => setAttendanceForm((current) => ({ ...current, studentEmail: event.target.value, courseTitle: '' }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm">
                    <option value="">{attendanceOptionsLoading ? (bn ? 'লোড হচ্ছে…' : 'Loading…') : (bn ? 'শিক্ষার্থী বাছাই করুন' : 'Choose a student')}</option>
                    {attendanceOptions.students.map((student) => <option key={student.uid} value={student.email}>{student.displayName} · {student.email}</option>)}
                  </select>
                  <span className="flex items-center justify-between gap-2 text-[11px] font-normal text-slate-500">
                    <span>{bn ? ('মোট ' + attendanceOptions.total + ' জন · পৃষ্ঠা ' + attendanceOptions.page + '/' + attendanceOptions.totalPages) : (attendanceOptions.total + ' eligible students · Page ' + attendanceOptions.page + ' of ' + attendanceOptions.totalPages)}</span>
                    <span className="flex gap-2">
                      <button type="button" disabled={attendanceOptionsLoading || attendanceOptionsPage <= 1} onClick={() => setAttendanceOptionsPage((page) => Math.max(1, page - 1))} className="rounded border border-slate-500/25 px-2 py-1 disabled:opacity-40">{bn ? 'আগের' : 'Previous'}</button>
                      <button type="button" disabled={attendanceOptionsLoading || !attendanceOptions.hasMore} onClick={() => setAttendanceOptionsPage((page) => page + 1)} className="rounded border border-slate-500/25 px-2 py-1 disabled:opacity-40">{bn ? 'পরের' : 'Next'}</button>
                    </span>
                  </span>
                  {attendanceOptionsError && <span className="text-[11px] font-normal text-rose-500">{attendanceOptionsError}</span>}
                </div>
                <label className="grid gap-1 text-xs font-semibold">
                  {bn ? 'ভর্তি থাকা কোর্স নির্বাচন' : 'Select enrolled course'}
                  <select required disabled={!selectedAttendanceStudent || selectedAttendanceStudent.courses.length === 0} value={attendanceForm.courseTitle} onChange={(event) => setAttendanceForm((current) => ({ ...current, courseTitle: event.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm disabled:opacity-50">
                    <option value="">{selectedAttendanceStudent ? (bn ? 'কোর্স বাছাই করুন' : 'Choose a course') : (bn ? 'আগে শিক্ষার্থী নির্বাচন করুন' : 'Select a student first')}</option>
                    {(selectedAttendanceStudent?.courses || []).map((course) => <option key={course.id} value={course.title}>{course.title}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  {bn ? 'ক্লাসের তারিখ' : 'Session date'}
                  <input required type="date" value={attendanceForm.sessionDate} onChange={(event) => setAttendanceForm((current) => ({ ...current, sessionDate: event.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  {bn ? 'ক্লাসের ধরন' : 'Class mode'}
                  <select value={attendanceForm.mode} onChange={(event) => setAttendanceForm((current) => ({ ...current, mode: event.target.value as 'online' | 'offline' | 'hybrid' }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm">
                    <option value="offline">{bn ? 'অফলাইন' : 'Offline'}</option>
                    <option value="online">{bn ? 'অনলাইন' : 'Online'}</option>
                    <option value="hybrid">{bn ? 'হাইব্রিড' : 'Hybrid'}</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  {bn ? 'উপস্থিতির অবস্থা' : 'Attendance status'}
                  <select value={attendanceForm.status} onChange={(event) => setAttendanceForm((current) => ({ ...current, status: event.target.value as 'present' | 'late' | 'absent' | 'excused' }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm">
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="absent">Absent</option>
                    <option value="excused">{bn ? 'অনুমোদিত ছুটি' : 'Excused'}</option>
                  </select>
                </label>
                <div className="flex items-end">
                  <button type="submit" disabled={workspaceActionBusy === 'new-attendance' || !attendanceForm.studentEmail || !attendanceForm.courseTitle || attendanceOptionsLoading} className="h-10 rounded-lg bg-orange-500 px-4 text-sm font-bold text-white disabled:opacity-50">
                    {workspaceActionBusy === 'new-attendance' ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'উপস্থিতি সংরক্ষণ' : 'Record attendance')}
                  </button>
                </div>
              </form>
            )}
            <div className="mt-4 space-y-2">{workspace.attendance.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span>{item.studentName} · {item.courseTitle}</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.status === 'present' ? 'bg-emerald-500/10 text-emerald-500' : item.status === 'late' ? 'bg-amber-500/10 text-amber-500' : item.status === 'absent' ? 'bg-rose-500/10 text-rose-500' : 'bg-sky-500/10 text-sky-500'}`}>{item.sessionDate} · {item.status}</span>{profile?.permissions.includes('attendance.manage') && <div className="flex flex-wrap gap-1">{(['present', 'late', 'absent', 'excused'] as const).filter((status) => status !== item.status).map((status) => <button key={status} type="button" disabled={workspaceActionBusy === item.id} onClick={() => void correctAttendance(item, status)} className="rounded-lg border border-orange-500/25 px-2 py-1 text-[10px] font-bold disabled:opacity-50">{status}</button>)}</div>}</div>)}{!workspace.attendance.length && <p className="text-sm text-slate-500">{bn ? 'কোনো রেকর্ড নেই।' : 'No records.'}</p>}</div></section>
        )}
        {activeTab === 'courses' && workspace.courses && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'কোর্স' : 'Courses'}</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{workspace.courses.map((item) => <div key={item.id} className="rounded-xl border border-slate-500/15 p-3 text-sm"><p className="font-bold">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.category} · {item.level} · ৳{item.priceBdt.toLocaleString()}</p>{profile?.permissions.includes('courses.manage') && <button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void editEmployeeCourse(item)} className="mt-2 rounded-lg border border-orange-500/30 px-3 py-1.5 text-xs font-bold disabled:opacity-50">{bn ? 'সম্পাদনা' : 'Edit course'}</button>}</div>)}</div></section>
        )}
        {activeTab === 'marketing' && profile && (profile.permissions.includes('seo.manage') || profile.permissions.includes('marketing.promote')) && (
          <MarketingWorkspace mode="employee" lang={lang} permissions={profile.permissions} />
        )}
        {activeTab === 'live-classes' && workspace.liveClasses && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'লাইভ ক্লাস' : 'Live classes'}</h2><div className="mt-4 space-y-2">{workspace.liveClasses.map((item) => <div key={item.id} className="rounded-xl border border-slate-500/15 p-3 text-sm"><p className="font-bold">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.instructorName} · {item.scheduledAt}</p>{profile?.permissions.includes('live_classes.manage') && <button type="button" disabled={workspaceActionBusy === item.id} onClick={() => void editEmployeeLiveClass(item)} className="mt-2 rounded-lg border border-orange-500/30 px-3 py-1.5 text-xs font-bold disabled:opacity-50">{bn ? 'সম্পাদনা' : 'Edit schedule'}</button>}</div>)}</div></section>
        )}
        {activeTab === 'students' && (profile?.permissions.includes('students.read') || profile?.permissions.includes('students.manage')) && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার শিক্ষার্থী' : 'Students in your branch'}</h2>
            <p className="mt-1 text-xs text-slate-500">{bn ? 'সিস্টেম শুধু আপনার নির্ধারিত শাখার শিক্ষার্থী দেখায়।' : 'The server limits this list to your assigned branch.'}</p>
            {studentsError && <p role="alert" className="mt-3 text-sm text-red-500">{studentsError}</p>}
            <div className="mt-4 space-y-2">{students.map((student) => <div key={student.uid} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><div className="min-w-0"><p className="font-bold">{student.displayName}</p><p className="text-slate-500">{student.email}{student.phone ? ' · ' + student.phone : ''}</p></div>{profile.permissions.includes('students.manage') && <button type="button" onClick={() => setEditingStudent({ uid: student.uid, displayName: student.displayName, phone: student.phone })} className="rounded-lg border border-orange-500/30 px-3 py-1.5 text-xs font-bold">{bn ? 'তথ্য সম্পাদনা' : 'Edit details'}</button>}</div>)}{!students.length && !studentsError && <p className="text-sm text-slate-500">{bn ? 'এই শাখায় কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।' : 'No active students found in this branch.'}</p>}</div>
            {editingStudent && profile.permissions.includes('students.manage') && (
              <form className="mt-4 grid gap-3 rounded-2xl border border-orange-400/25 bg-orange-500/5 p-4 sm:grid-cols-2" onSubmit={async (event) => {
                event.preventDefault(); setSavingStudentEdit(true); setStudentsError('');
                try {
                  await apiClient.updateEmployeeStudent(editingStudent.uid, { displayName: editingStudent.displayName, phone: editingStudent.phone });
                  const refreshed = await apiClient.getEmployeeStudents(); setStudents(refreshed.students); setEditingStudent(null);
                } catch (err) { setStudentsError(err instanceof Error ? err.message : 'Student details could not be updated.'); }
                finally { setSavingStudentEdit(false); }
              }}>
                <h3 className="sm:col-span-2 text-sm font-extrabold">{bn ? 'শিক্ষার্থীর তথ্য সম্পাদনা' : 'Edit student details'}</h3>
                <input required minLength={2} maxLength={100} aria-label={bn ? 'শিক্ষার্থীর নাম' : 'Student name'} value={editingStudent.displayName} onChange={(event) => setEditingStudent((current) => current ? { ...current, displayName: event.target.value } : current)} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input type="tel" aria-label={bn ? 'মোবাইল নম্বর' : 'Mobile number'} value={editingStudent.phone} onChange={(event) => setEditingStudent((current) => current ? { ...current, phone: event.target.value } : current)} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" placeholder={bn ? 'মোবাইল নম্বর' : 'Mobile number'} />
                <p className="text-xs text-slate-500 sm:col-span-2">{bn ? 'লগইন ইমেইল ও অ্যাকাউন্টের নিরাপত্তা তথ্য কর্মচারী পরিবর্তন করতে পারবেন না।' : 'Employees cannot change login email or account security settings.'}</p>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="submit" disabled={savingStudentEdit} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{savingStudentEdit ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'পরিবর্তন সংরক্ষণ' : 'Save changes')}</button>
                  <button type="button" onClick={() => setEditingStudent(null)} className="rounded-xl border border-slate-500/25 px-4 py-2 text-xs font-bold">{bn ? 'বাতিল' : 'Cancel'}</button>
                </div>
              </form>
            )}
            {profile.permissions.includes('students.manage') && (
              <form className="mt-5 grid gap-3 border-t border-slate-500/15 pt-5 sm:grid-cols-2" onSubmit={async (event) => {
                event.preventDefault(); setCreatingStudent(true); setStudentsError('');
                try {
                  await apiClient.createEmployeeStudent(studentForm);
                  setStudentForm({ displayName: '', email: '', phone: '', password: '' });
                  const refreshed = await apiClient.getEmployeeStudents(); setStudents(refreshed.students);
                } catch (err) { setStudentsError(err instanceof Error ? err.message : 'Student could not be created.'); }
                finally { setCreatingStudent(false); }
              }}>
                <h3 className="sm:col-span-2 text-sm font-extrabold">{bn ? 'নতুন শিক্ষার্থী যোগ করুন' : 'Add a student to your branch'}</h3>
                <input required minLength={2} maxLength={100} placeholder={bn ? 'শিক্ষার্থীর নাম' : 'Student name'} value={studentForm.displayName} onChange={(e) => setStudentForm((v) => ({ ...v, displayName: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input required type="email" placeholder="Email" value={studentForm.email} onChange={(e) => setStudentForm((v) => ({ ...v, email: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input type="tel" placeholder={bn ? 'মোবাইল' : 'Mobile'} value={studentForm.phone} onChange={(e) => setStudentForm((v) => ({ ...v, phone: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" placeholder={bn ? 'প্রাথমিক পাসওয়ার্ড' : 'Initial password'} value={studentForm.password} onChange={(e) => setStudentForm((v) => ({ ...v, password: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <button disabled={creatingStudent} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50 sm:col-span-2">{creatingStudent ? (bn ? 'তৈরি হচ্ছে…' : 'Creating…') : (bn ? 'শিক্ষার্থী তৈরি করুন' : 'Create student')}</button>
              </form>
            )}
          </section>
        )}
      </div>
    </PortalWorkspaceShell>
  );
}
