import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Clock,
  Phone,
  Users,
  Wallet,
  Pin,
  ClipboardList,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  Lock,
  Megaphone,
  Plus,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  AttendanceRecord,
  CampusItem,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { downloadAttendanceCsv } from '../utils/attendanceCsv';
import { BranchLiveClassScheduleManager } from './BranchLiveClassScheduleManager';
import { BranchWeeklyRoutineManager } from './BranchWeeklyRoutineManager';
import { BranchResourcesManager } from './BranchResourcesManager';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import { getDhakaDateKey } from '../utils/dhakaDate';
import { calculateAttendanceRate } from '../utils/attendanceMetrics';

interface BranchManagerPanelViewProps {
  user: UserProfile | null;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  siteSettings?: SiteSettings;
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onNavigateView: (view: AppView) => void;
  onRefreshBootstrap: () => Promise<void>;
  onProfileUpdated?: (user: UserProfile) => void;
  onChangeLang: (next: AppLanguage) => void;
  lang: AppLanguage;
}

type BranchTab = 'overview' | 'live-classes' | 'weekly-routine' | 'resources' | 'attendance' | 'admissions' | 'notices' | 'daily-report';

function BranchTabContent({
  tab,
  searchQuery,
  user,
  branches,
  attendance,
  attendanceSummaryByBranch,
  admissionsSummaryByBranch,
  admissions,
  notices,
  liveClasses,
  onReload,
  onSelectTab,
  lang,
}: {
  tab: BranchTab;
  searchQuery: string;
  user: UserProfile;
  branches: CampusItem[];
  attendance: AttendanceRecord[];
  attendanceSummaryByBranch: Array<{ branchId: string; total: number; present: number; late: number; absent: number; excused: number }> | null;
  admissionsSummaryByBranch: Array<{ branchId: string; monthAdmissionsCount: number; pendingAdmissionsCount: number; todayCollectionBdt: number }> | null;
  admissions: Array<{
    id: string;
    branchId: string;
    txId: string;
    studentName: string;
    studentEmail: string;
    courseTitle: string;
    amountBdt: number;
    status: string;
    gateway: string;
    createdAt: string;
  }>;
  notices: NonNullable<SiteSettings['notices']>;
  liveClasses: Array<{
    id: string; title: string; instructorName: string; track: string; branchName: string;
    scheduledAtLabel: string; scheduledIso: string; durationMinutes: number;
    courseId: string; batchId: string; classMode: string;
  }>;
  onReload: () => Promise<void>;
  onSelectTab: (tab: BranchTab) => void;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, inputCls, mutedText, heroBannerCls } = usePortalTheme();
  const isBn = lang === 'bn';
  const t = (bn: string, en: string) => isBn ? bn : en;
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  type BranchAttendanceRow = Awaited<ReturnType<typeof apiClient.getBranchAttendance>>['attendance'][number];
  const attendanceRegisterRequestRef = useRef(0);
  const [attendanceRegister, setAttendanceRegister] = useState<{ attendance: BranchAttendanceRow[]; page: number; limit: number; total: number; totalPages: number; hasMore: boolean; loading: boolean; error: string }>({
    attendance: [], page: 1, limit: 25, total: 0, totalPages: 1, hasMore: false, loading: false, error: '',
  });
  const [attendanceRegisterPage, setAttendanceRegisterPage] = useState(1);
  const [attendanceRegisterFilters, setAttendanceRegisterFilters] = useState({ search: '', status: 'all' as 'all' | 'present' | 'late' | 'absent' | 'excused', mode: 'all' as 'all' | 'online' | 'offline' | 'hybrid', fromDate: '', toDate: '' });
  const [editingAttendance, setEditingAttendance] = useState<{ id: string; sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused' } | null>(null);
  const [deleteAttendanceId, setDeleteAttendanceId] = useState('');
  const [attendanceMutationLoading, setAttendanceMutationLoading] = useState(false);
  const [attendanceExporting, setAttendanceExporting] = useState(false);
  const q = searchQuery.trim().toLowerCase();
  const assignedBranchName =
    branches.find((b) => b.id === user.branchId)?.nameEn ||
    user.branchId ||
    'Assigned Branch';
  const [now, setNow] = useState(() => Date.now());
  const [selectedBranchId, setSelectedBranchId] = useState(user.role === 'admin' ? 'all' : user.branchId || '');
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const localDateKey = (value: string | number) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : getDhakaDateKey(d); };
  const todayKey = localDateKey(now);
  const monthKey = todayKey.slice(0,7);
  const scopedAttendance = attendance.filter((a) => selectedBranchId === 'all' ? user.role === 'admin' : a.branchId === selectedBranchId || (selectedBranchId === user.branchId && a.branchName === assignedBranchName));
  const scopedAdmissions = admissions.filter((a) => selectedBranchId === 'all' ? user.role === 'admin' : a.branchId === selectedBranchId);
  const todayAttendance = scopedAttendance.filter((a) => localDateKey(a.sessionDate) === todayKey);
  const selectedAttendanceSummaryRows = (attendanceSummaryByBranch || []).filter((row) => (
    selectedBranchId === 'all' ? user.role === 'admin' : row.branchId === selectedBranchId
  ));
  const sumAttendanceSummary = (key: 'total' | 'present' | 'late' | 'absent' | 'excused') =>
    selectedAttendanceSummaryRows.reduce((sum, row) => sum + row[key], 0);
  const hasServerAttendanceSummary = attendanceSummaryByBranch !== null;
  const todayTotal = hasServerAttendanceSummary ? sumAttendanceSummary('total') : todayAttendance.length;
  const todayPresent = hasServerAttendanceSummary ? sumAttendanceSummary('present') : todayAttendance.filter((a) => a.status === 'present').length;
  const todayLate = hasServerAttendanceSummary ? sumAttendanceSummary('late') : todayAttendance.filter((a) => a.status === 'late').length;
  const todayAbsent = hasServerAttendanceSummary ? sumAttendanceSummary('absent') : todayAttendance.filter((a) => a.status === 'absent').length;
  const todayExcused = hasServerAttendanceSummary ? sumAttendanceSummary('excused') : todayAttendance.filter((a) => a.status === 'excused').length;
  const todayAttendanceEligibleTotal = Math.max(0, todayTotal - todayExcused);
  const todayAttended = todayPresent + todayLate;
  const todayAttendancePercent = hasServerAttendanceSummary
    ? (todayAttendanceEligibleTotal ? Math.round(todayAttended / todayAttendanceEligibleTotal * 100) : 0)
    : calculateAttendanceRate(todayAttendance);
  const activeBranches = branches.filter((b) => b.active !== false && !b.suspended && (selectedBranchId === 'all' ? user.role === 'admin' : b.id === selectedBranchId));
  const monthAdmissions = scopedAdmissions.filter((a) => localDateKey(a.createdAt).slice(0,7) === monthKey);
  const pendingAdmissions = scopedAdmissions.filter((a) => ['pending','submitted','unverified','due'].includes(a.status.toLowerCase()));
  const recentAdmissions = [...scopedAdmissions].sort((a,b) => Date.parse(b.createdAt)-Date.parse(a.createdAt));
  const todayCollection = scopedAdmissions.filter((a) => localDateKey(a.createdAt) === todayKey && ['paid','verified','success','completed','approved'].includes(a.status.toLowerCase())).reduce((sum,a) => sum + a.amountBdt, 0);
  const selectedAdmissionsSummaryRows = (admissionsSummaryByBranch || []).filter((row) => (
    selectedBranchId === 'all' ? user.role === 'admin' : row.branchId === selectedBranchId
  ));
  const sumAdmissionsSummary = (key: 'monthAdmissionsCount' | 'pendingAdmissionsCount' | 'todayCollectionBdt') =>
    selectedAdmissionsSummaryRows.reduce((sum, row) => sum + row[key], 0);
  const hasServerAdmissionsSummary = admissionsSummaryByBranch !== null;
  const monthAdmissionsCount = hasServerAdmissionsSummary ? sumAdmissionsSummary('monthAdmissionsCount') : monthAdmissions.length;
  const pendingAdmissionsCount = hasServerAdmissionsSummary ? sumAdmissionsSummary('pendingAdmissionsCount') : pendingAdmissions.length;
  const todayCollectionBdt = hasServerAdmissionsSummary ? sumAdmissionsSummary('todayCollectionBdt') : todayCollection;
  const selectedBranchName = branches.find((b) => b.id === selectedBranchId)?.nameEn || assignedBranchName;
  const scopedNotices = notices.filter((n) => n.active && (!n.branchName || (user.role === 'admin' && selectedBranchId === 'all') || n.branchName === selectedBranchName));

  const [attendanceOptions, setAttendanceOptions] = useState<{ students: Array<{ uid: string; email: string; displayName: string; phone: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>({ students: [], page: 1, limit: 100, total: 0, totalPages: 1, hasMore: false });
  const [attendanceRosterSearch, setAttendanceRosterSearch] = useState('');
  const [attendanceRosterPage, setAttendanceRosterPage] = useState(1);
  const [attendanceOptionsLoading, setAttendanceOptionsLoading] = useState(false);
  const [attendanceOptionsError, setAttendanceOptionsError] = useState('');
  const [attForm, setAttForm] = useState({
    studentEmail: '',
    courseTitle: '',
    mode: 'offline' as 'online' | 'offline' | 'hybrid',
    status: 'present' as 'present' | 'late' | 'absent' | 'excused',
  });
  const [attendanceEntryMode, setAttendanceEntryMode] = useState<'single' | 'bulk'>('single');
  const [bulkSessionDate, setBulkSessionDate] = useState(() => getDhakaDateKey());
  const [bulkAttendanceMode, setBulkAttendanceMode] = useState<'online' | 'offline' | 'hybrid'>('offline');
  const [bulkAttendanceRows, setBulkAttendanceRows] = useState<Record<string, { courseId: string; status: 'present' | 'late' | 'absent' | 'excused' | '' }>>({});
  const [bulkAttendanceSaving, setBulkAttendanceSaving] = useState(false);
  const selectedAttendanceStudent = attendanceOptions.students.find((student) => student.email === attForm.studentEmail);
  useEffect(() => {
    setBulkAttendanceRows(Object.fromEntries(attendanceOptions.students.map((student) => [
      student.uid, { courseId: student.courses[0]?.id || '', status: '' as const },
    ])));
  }, [attendanceOptions.students]);
  useEffect(() => {
    let active = true;
    setAttendanceOptionsLoading(true);
    setAttendanceOptionsError('');
    apiClient.getBranchAttendanceOptions({ page: attendanceRosterPage, limit: 100, search: attendanceRosterSearch })
      .then((result) => { if (active) setAttendanceOptions(result); })
      .catch((error: unknown) => { if (active) setAttendanceOptionsError(error instanceof Error ? error.message : 'Attendance roster could not be loaded.'); })
      .finally(() => { if (active) setAttendanceOptionsLoading(false); });
    return () => { active = false; };
  }, [user.uid, user.role, attendanceRosterPage, attendanceRosterSearch]);
  const [noticeForm, setNoticeForm] = useState({
    branchName: assignedBranchName,
    titleEn: '',
    titleBn: '',
    bodyEn: '',
    bodyBn: '',
  });

  useEffect(() => {
    if (user.role === 'branch_manager') {
      setNoticeForm((prev) => ({ ...prev, branchName: assignedBranchName }));
    }
  }, [assignedBranchName, user.role]);

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!selectedAttendanceStudent || !selectedAttendanceStudent.courses.some((course) => course.title === attForm.courseTitle)) {
      setMsg({ type: 'error', text: 'Select a student and one of their enrolled courses from the lists.' });
      return;
    }
    try {
      await apiClient.recordAttendance(attForm);
      setAttForm({ ...attForm, studentEmail: '', courseTitle: '' });
      setMsg({ type: 'success', text: 'Attendance saved. A same-day duplicate updates the existing record.' });
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to save attendance.' });
    }
  };

  const handleBulkRecordAttendance = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bulkSessionDate) || Number.isNaN(new Date(bulkSessionDate + 'T00:00:00.000Z').getTime())) {
      setMsg({ type: 'error', text: 'Choose a valid attendance date.' });
      return;
    }
    const selected = attendanceOptions.students.flatMap((student) => {
      const row = bulkAttendanceRows[student.uid];
      const course = student.courses.find((item) => item.id === row?.courseId);
      return row?.status && course ? [{ student, course, status: row.status }] : [];
    });
    if (!selected.length) {
      setMsg({ type: 'error', text: 'Choose a course and attendance status for at least one student on this page.' });
      return;
    }
    setBulkAttendanceSaving(true);
    setMsg(null);
    let saved = 0;
    const failedIds: string[] = [];
    const failedNames: string[] = [];
    try {
      for (let offset = 0; offset < selected.length; offset += 8) {
        const chunk = selected.slice(offset, offset + 8);
        const results = await Promise.allSettled(chunk.map(({ student, course, status }) => apiClient.recordAttendance({
          studentEmail: student.email, courseTitle: course.title, sessionDate: bulkSessionDate,
          mode: bulkAttendanceMode, status,
        })));
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') saved += 1;
          else { failedIds.push(chunk[index].student.uid); failedNames.push(chunk[index].student.displayName || chunk[index].student.email); }
        });
      }
      setBulkAttendanceRows((current) => Object.fromEntries(Object.entries(current).map(([uid, row]) => [
        uid, { ...row, status: selected.some((item) => item.student.uid === uid) && !failedIds.includes(uid) ? '' : row.status },
      ])));
      setMsg(failedIds.length
        ? { type: 'error', text: `Saved ${saved}; failed for: ${failedNames.join(', ')}` }
        : { type: 'success', text: `Attendance saved for ${saved} students on this page.` });
      if (saved) await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to save bulk attendance.' });
    } finally {
      setBulkAttendanceSaving(false);
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiClient.publishBranchNotice({
        ...noticeForm,
        branchName: user.role === 'branch_manager' ? assignedBranchName : noticeForm.branchName,
      });
      setNoticeForm({ ...noticeForm, titleEn: '', titleBn: '', bodyEn: '', bodyBn: '' });
      setMsg({ type: 'success', text: 'Branch notice published.' });
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to publish branch notice.' });
    }
  };

  const fetchAttendanceRegister = useCallback(async (page = attendanceRegisterPage) => {
    const requestId = ++attendanceRegisterRequestRef.current;
    setAttendanceRegister((current) => ({ ...current, loading: true, error: '' }));
    try {
      const result = await apiClient.getBranchAttendance({
        ...attendanceRegisterFilters, page, limit: 25,
        branchId: user.role === 'admin' && selectedBranchId !== 'all' ? selectedBranchId : undefined,
      });
      if (requestId !== attendanceRegisterRequestRef.current) return;
      if (page > result.totalPages && page > 1) {
        setAttendanceRegisterPage(result.totalPages);
        setAttendanceRegister((current) => ({ ...current, loading: false, error: '' }));
        return;
      }
      setAttendanceRegister({ ...result, loading: false, error: '' });
    } catch (error) {
      if (requestId === attendanceRegisterRequestRef.current) setAttendanceRegister((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'Unable to load attendance register.' }));
    }
  }, [attendanceRegisterPage, attendanceRegisterFilters, selectedBranchId, user.role]);
  useEffect(() => {
    if (tab === 'attendance') void fetchAttendanceRegister();
  }, [tab, fetchAttendanceRegister]);
  const saveAttendanceEdit = async () => {
    if (!editingAttendance) return;
    setAttendanceMutationLoading(true);
    try {
      await apiClient.updateBranchAttendance(editingAttendance.id, {
        sessionDate: editingAttendance.sessionDate, mode: editingAttendance.mode, status: editingAttendance.status,
      });
      setEditingAttendance(null);
      setDeleteAttendanceId('');
      setMsg({ type: 'success', text: t('উপস্থিতির তথ্য সংশোধন হয়েছে।','Attendance record updated.') });
      await fetchAttendanceRegister();
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to update attendance.' });
    } finally {
      setAttendanceMutationLoading(false);
    }
  };
  const deleteAttendanceRecord = async () => {
    if (!deleteAttendanceId) return;
    setAttendanceMutationLoading(true);
    try {
      await apiClient.deleteBranchAttendance(deleteAttendanceId);
      setDeleteAttendanceId('');
      setEditingAttendance(null);
      setMsg({ type: 'success', text: t('উপস্থিতির রেকর্ড মুছে ফেলা হয়েছে।','Attendance record deleted.') });
      await fetchAttendanceRegister();
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to delete attendance.' });
    } finally {
      setAttendanceMutationLoading(false);
    }
  };
  const exportAttendanceRegister = async () => {
    setAttendanceExporting(true);
    try {
      const all: BranchAttendanceRow[] = [];
      let page = 1;
      let hasMore = true;
      while (hasMore && page <= 1000) {
        const result = await apiClient.getBranchAttendance({
          ...attendanceRegisterFilters, page, limit: 100,
          branchId: user.role === 'admin' && selectedBranchId !== 'all' ? selectedBranchId : undefined,
        });
        all.push(...result.attendance);
        hasMore = result.hasMore;
        page += 1;
      }
      if (!all.length) {
        setMsg({ type: 'error', text: t('রপ্তানির জন্য কোনো রেকর্ড নেই।','No attendance records match the selected filters.') });
        return;
      }
      downloadAttendanceCsv(all, 'branch-attendance');
      setMsg({ type: 'success', text: t('উপস্থিতির CSV ডাউনলোড শুরু হয়েছে।','Attendance CSV export started.') });
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to export attendance.' });
    } finally {
      setAttendanceExporting(false);
    }
  };

  const filteredAdmissions = scopedAdmissions.filter(
    (ad) =>
      !q ||
      ad.studentName.toLowerCase().includes(q) ||
      ad.txId.toLowerCase().includes(q) ||
      ad.courseTitle.toLowerCase().includes(q)
  );
  const filteredNotices = scopedNotices.filter(
    (n) =>
      !q ||
      n.titleEn.toLowerCase().includes(q) ||
      n.bodyEn.toLowerCase().includes(q) ||
      (n.branchName || '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
            msg.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg.text}</span>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-5 sm:p-6 ${heroBannerCls} relative overflow-hidden`}>
            <div className="absolute -right-8 -top-10 h-44 w-44 rounded-full bg-cyan-400/10 blur-3xl pointer-events-none"/>
            <div className="relative flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-cyan-300">{t('ব্রাঞ্চ অপারেশনস','BRANCH OPERATIONS')}</p><h1 className="mt-1 text-xl sm:text-2xl font-extrabold">{t('ব্রাঞ্চ ম্যানেজার ড্যাশবোর্ড','Branch Manager Dashboard')}</h1><p className={`mt-1 text-xs ${mutedText}`}>{assignedBranchName}</p></div>
                <div className="flex items-center gap-2 rounded-xl border border-cyan-300/20 bg-slate-950/30 px-3 py-2"><Clock className="h-4 w-4 text-cyan-300"/><div><p className="text-xs font-bold tabular-nums">{new Date(now).toLocaleTimeString(isBn?'bn-BD':'en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</p><p className="text-[10px] text-slate-400">{new Date(now).toLocaleDateString(isBn?'bn-BD':'en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</p></div></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">{t('ক্যাম্পাস','CAMPUS')}<select value={selectedBranchId} onChange={(e)=>setSelectedBranchId(e.target.value)} disabled={user.role!=='admin'} className="h-9 rounded-lg border border-white/15 bg-slate-950/60 px-3 text-xs text-white disabled:opacity-90">{user.role==='admin'&&<option value="all">{t('সব ক্যাম্পাস','All Campuses')}</option>}{branches.filter((b)=>user.role==='admin'||b.id===user.branchId).map((b)=><option key={b.id} value={b.id}>{isBn?b.nameBn||b.nameEn:b.nameEn}</option>)}</select></label>
                <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>onSelectTab('attendance')} className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-[11px] font-extrabold text-slate-950"><CalendarCheck className="h-3.5 w-3.5"/>{t('+ উপস্থিতি নিন','+ Take Attendance')}</button><button type="button" onClick={()=>onSelectTab('admissions')} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-[11px] font-extrabold text-slate-950"><Users className="h-3.5 w-3.5"/>{t('ভর্তি ও ফি দেখুন','View Admissions')}</button><button type="button" onClick={()=>onSelectTab('notices')} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-extrabold text-emerald-300"><Megaphone className="h-3.5 w-3.5"/>{t('+ নোটিশ দিন','+ Post Notice')}</button></div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={`aec-branch-kpi rounded-2xl p-4 ${panelCls}`}><div className="flex items-center justify-between"><p className={`text-xs ${mutedText}`}>{t('আজকের উপস্থিতি','Today’s Attendance')}</p><span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-400/10 text-emerald-300"><CalendarCheck className="h-4 w-4"/></span></div><p className="mt-2 text-2xl font-black font-mono tabular-nums">{toLocalizedDigits(todayAttendancePercent,lang)}%</p><p className="mt-1 text-[10px] text-slate-400">{toLocalizedDigits(todayAttended,lang)} / {toLocalizedDigits(todayAttendanceEligibleTotal,lang)} {t('যোগ্য রেকর্ডে উপস্থিত','eligible records attended')}</p></div>
            <div className={`aec-branch-kpi rounded-2xl p-4 ${panelCls}`}><div className="flex items-center justify-between"><p className={`text-xs ${mutedText}`}>{t('সক্রিয় ক্যাম্পাস','Active Campuses')}</p><span className="grid h-9 w-9 place-items-center rounded-full bg-cyan-400/10 text-cyan-300"><Building2 className="h-4 w-4"/></span></div><p className="mt-2 text-2xl font-black font-mono tabular-nums">{toLocalizedDigits(activeBranches.length,lang)}</p><p className="mt-1 text-[10px] text-slate-400">{t('অনুমোদিত ক্যাম্পাস','Accessible active campuses')}</p></div>
            <div className={`aec-branch-kpi rounded-2xl p-4 ${panelCls}`}><div className="flex items-center justify-between"><p className={`text-xs ${mutedText}`}>{t('সাম্প্রতিক ভর্তি','Recent Admissions')}</p><span className="grid h-9 w-9 place-items-center rounded-full bg-amber-400/10 text-amber-300"><Users className="h-4 w-4"/></span></div><p className="mt-2 text-2xl font-black font-mono tabular-nums">{toLocalizedDigits(monthAdmissionsCount,lang)}</p><p className="mt-1 text-[10px] text-slate-400">{t('এই মাসের পেমেন্ট রেকর্ড · ফলোআপ বাকি','This month payment records · pending follow-ups')} {toLocalizedDigits(pendingAdmissionsCount,lang)}</p></div>
            <div className={`aec-branch-kpi rounded-2xl p-4 ${panelCls}`}><div className="flex items-center justify-between"><p className={`text-xs ${mutedText}`}>{t('আজকের কালেকশন','Today’s Collection')}</p><span className="grid h-9 w-9 place-items-center rounded-full bg-orange-400/10 text-orange-300"><Wallet className="h-4 w-4"/></span></div><p className="mt-2 text-xl font-black font-mono tabular-nums">{formatLocalizedBdt(todayCollectionBdt,lang)}</p><p className="mt-1 text-[10px] text-slate-400">{toLocalizedDigits(pendingAdmissions.length,lang)} {t('টি পেমেন্ট ফলোআপ বাকি','payments pending follow-up')}</p></div>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className={`xl:col-span-7 rounded-2xl p-5 space-y-4 ${panelCls}`}><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">{t('সাম্প্রতিক ভর্তি ও পেমেন্ট','Recent Admissions & Payments')}</h2><button type="button" onClick={()=>onSelectTab('admissions')} className="text-[11px] font-bold text-cyan-300">{t('সব দেখুন','View all')} →</button></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-400"><tr><th className="pb-2">{t('শিক্ষার্থী','Student')}</th><th className="pb-2">{t('কোর্স / ব্যাচ','Course / Batch')}</th><th className="pb-2">{t('পরিমাণ','Amount')}</th><th className="pb-2">{t('স্ট্যাটাস','Status')}</th><th className="pb-2">{t('যোগাযোগ','Contact')}</th></tr></thead><tbody>{recentAdmissions.slice(0,6).map((ad)=><tr key={ad.id} className="border-t border-white/5"><td className="py-3 pr-2"><p className="font-bold">{ad.studentName}</p><p className="text-[10px] text-slate-400">{ad.studentEmail}</p></td><td className="py-3 pr-2">{ad.courseTitle}</td><td className="py-3 pr-2 font-mono">{formatLocalizedBdt(ad.amountBdt,lang)}</td><td className="py-3 pr-2"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${['paid','verified','success','completed'].includes(ad.status.toLowerCase())?'bg-emerald-400/10 text-emerald-300':'bg-amber-400/10 text-amber-300'}`}>{ad.status}</span></td><td className="py-3"><a href={`mailto:${ad.studentEmail}`} className="inline-flex items-center gap-1 text-cyan-300"><Phone className="h-3 w-3"/>{t('ইমেইল','Email')}</a></td></tr>)}</tbody></table>{recentAdmissions.length===0&&<p className={`py-6 text-center text-xs ${mutedText}`}>{t('এখনো কোনো ভর্তি/পেমেন্ট রেকর্ড নেই।','No admission or payment records yet.')}</p>}</div>
            </section>
            <section className={`xl:col-span-5 rounded-2xl p-5 space-y-4 ${panelCls}`}><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">{t('আজকের উপস্থিতির সারাংশ','Today’s Attendance Overview')}</h2><span className="text-[10px] text-slate-400">{toLocalizedDigits(todayTotal,lang)} {t('রেকর্ড','records')}</span></div>
              {[{label:t('উপস্থিত','Present'),count:todayPresent,color:'bg-emerald-400'},{label:t('অনুপস্থিত','Absent'),count:todayAbsent,color:'bg-rose-400'},{label:t('দেরিতে','Late'),count:todayLate,color:'bg-amber-400'},{label:t('এক্সকিউজড','Excused'),count:todayExcused,color:'bg-slate-400'}].map((item)=><div key={item.label}><div className="mb-1 flex justify-between text-[11px]"><span>{item.label}</span><span className="font-mono tabular-nums">{toLocalizedDigits(item.count,lang)}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/5"><div className={`h-full rounded-full ${item.color}`} style={{width:`${todayTotal?item.count/todayTotal*100:0}%`}}/></div></div>)}
              <div className="rounded-xl border border-cyan-300/20 bg-slate-950/20 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold">{t('আসন্ন ক্লাস শিডিউল','Upcoming Class Schedule')}</p><span className="rounded-full bg-cyan-400/10 px-2 py-1 text-[10px] font-bold text-cyan-200">{toLocalizedDigits(liveClasses.length, lang)}</span></div><div className="mt-3 space-y-2">{liveClasses.slice(0,5).map((item)=><article key={item.id} className={`rounded-lg border border-white/10 p-2.5 ${subPanelCls}`}><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold">{item.title}</p><span className="text-[10px] text-cyan-200">{item.scheduledAtLabel || new Date(item.scheduledIso).toLocaleString(isBn?'bn-BD':'en-GB')}</span></div><p className={`mt-1 text-[10px] ${mutedText}`}>{item.instructorName || t('শিক্ষক নির্ধারিত হয়নি','Instructor not assigned')} · {item.branchName || item.track} · {toLocalizedDigits(item.durationMinutes,lang)} {t('মিনিট','min')}</p></article>)}{liveClasses.length===0&&<p className={`text-[10px] ${mutedText}`}>{t('এই শাখার জন্য কোনো আসন্ন সক্রিয় লাইভ ক্লাস পাওয়া যায়নি।','No upcoming active live classes are scheduled for this branch.')}</p>}</div><button type="button" onClick={()=>onSelectTab('attendance')} className="mt-3 rounded-lg bg-cyan-500 px-3 py-2 text-[10px] font-extrabold text-slate-950">{t('উপস্থিতি নিন','Mark Attendance')}</button></div>
            </section>
          </div>
          <section className={`rounded-2xl p-5 space-y-3 ${panelCls}`}><div className="flex items-center justify-between"><h2 className="text-sm font-extrabold">{t('ক্যাম্পাস নোটিশ','Campus Notices')}</h2><button type="button" onClick={()=>onSelectTab('notices')} className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300"><Plus className="h-3.5 w-3.5"/>{t('নতুন নোটিশ','New Notice')}</button></div>{scopedNotices.slice(0,5).map((n)=><div key={n.id} className={`rounded-xl p-3 ${subPanelCls}`}><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold">{isBn?n.titleBn:n.titleEn}</p>{n.pinned&&<span className="inline-flex items-center gap-1 text-[10px] text-amber-300"><Pin className="h-3 w-3"/>{t('পিন করা','Pinned')}</span>}</div><p className={`mt-1 text-[10px] ${mutedText}`}>{isBn?n.bodyBn:n.bodyEn}</p><p className="mt-2 text-[10px] text-slate-500">{n.dateLabel} · {t('মেয়াদ নির্ধারিত নয়','No expiry configured')}</p></div>)}{scopedNotices.length===0&&<p className={`text-xs ${mutedText}`}>{t('এই ক্যাম্পাসে কোনো সক্রিয় নোটিশ নেই।','No active notices for this campus.')}</p>}</section>
        </div>
      )}

      {tab === 'daily-report' && (
        <section className={`rounded-2xl p-5 sm:p-6 space-y-5 ${panelCls}`}>
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-extrabold">{t('দৈনিক ব্রাঞ্চ রিপোর্ট','Daily Branch Report')}</h2><p className={`mt-1 text-xs ${mutedText}`}>{new Date(now).toLocaleDateString(isBn?'bn-BD':'en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></div><button type="button" onClick={()=>void onReload()} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-bold">{t('রিফ্রেশ','Refresh')}</button></div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{[{label:t('উপস্থিত','Present'),value:todayPresent},{label:t('দেরিতে','Late'),value:todayLate},{label:t('অনুপস্থিত','Absent'),value:todayAbsent},{label:t('এক্সকিউজড','Excused'),value:todayExcused},{label:t('আজকের কালেকশন','Today collection'),value:formatLocalizedBdt(todayCollectionBdt,lang)}].map((x)=><div key={x.label} className={`rounded-xl p-4 ${subPanelCls}`}><p className={`text-[10px] ${mutedText}`}>{x.label}</p><p className="mt-1 text-lg font-black font-mono tabular-nums">{typeof x.value==='number'?toLocalizedDigits(x.value,lang):x.value}</p></div>)}</div>
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-400"><tr><th className="pb-2">{t('শিক্ষার্থী','Student')}</th><th className="pb-2">{t('কোর্স / ব্যাচ','Course / Batch')}</th><th className="pb-2">{t('তারিখ','Date')}</th><th className="pb-2">{t('মোড','Mode')}</th><th className="pb-2">{t('অবস্থা','Status')}</th></tr></thead><tbody>{todayAttendance.map((a)=><tr key={a.id} className="border-t border-white/5"><td className="py-3">{a.studentName}</td><td>{a.courseTitle}</td><td>{a.sessionDate}</td><td>{a.mode}</td><td><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${a.status === 'present' ? 'bg-emerald-500/15 text-emerald-400' : a.status === 'late' ? 'bg-amber-500/15 text-amber-400' : a.status === 'absent' ? 'bg-rose-500/15 text-rose-400' : 'bg-slate-500/15 text-slate-400'}`}>{a.status}</span></td></tr>)}</tbody></table>{todayAttendance.length===0&&<p className={`py-6 text-center text-xs ${mutedText}`}>{t('আজকের কোনো উপস্থিতি রেকর্ড নেই।','No attendance records for today.')}</p>}</div>
        </section>
      )}

      {tab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleRecordAttendance} className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls} ${attendanceEntryMode === 'single' ? '' : 'hidden'}`}>
            <div className="flex gap-2"><button type="button" onClick={() => setAttendanceEntryMode('single')} className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-bold ${attendanceEntryMode === 'single' ? 'bg-emerald-600 text-white' : 'border border-slate-500/20'}`}>{t('একক','Single')}</button><button type="button" onClick={() => setAttendanceEntryMode('bulk')} className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-bold ${attendanceEntryMode === 'bulk' ? 'bg-emerald-600 text-white' : 'border border-slate-500/20'}`}>{t('বাল্ক','Bulk')}</button></div>
            <h2 className="text-sm font-extrabold">{t('শিক্ষার্থীর উপস্থিতি নথিভুক্ত করুন','Log Student Attendance')}</h2>
            <p className={`text-[11px] ${mutedText}`}>{t('আপনার শাখার ভর্তি থাকা শিক্ষার্থী এবং তাদের কোর্স থেকেই নির্বাচন করুন।','Choose from active students and their enrolled courses in your branch.')}</p>
            <input aria-label={t('শিক্ষার্থী খুঁজুন','Search students')} value={attendanceRosterSearch} onChange={(e) => { setAttendanceRosterSearch(e.target.value); setAttendanceRosterPage(1); setAttForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} placeholder={t('নাম, ফোন বা ইমেইল দিয়ে খুঁজুন…','Search by name, phone or email…')} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <select required value={attForm.studentEmail} onChange={(e) => setAttForm({ ...attForm, studentEmail: e.target.value, courseTitle: '' })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}>
              <option value="">{attendanceOptionsLoading ? t('লোড হচ্ছে…','Loading…') : t('শিক্ষার্থী নির্বাচন করুন','Select student')}</option>
              {attendanceOptions.students.map((student) => <option key={student.uid} value={student.email}>{student.displayName} · {student.email}</option>)}
            </select>
            {attendanceOptionsError && <p role="alert" className="text-[11px] text-rose-500">{attendanceOptionsError}</p>}
            <div className="flex items-center justify-between gap-2 text-[11px]"><span className={mutedText}>{t('মোট শিক্ষার্থী: ','Total students: ')}{toLocalizedDigits(attendanceOptions.total, lang)} · {t('পৃষ্ঠা ','Page ')}{attendanceRosterPage}/{attendanceOptions.totalPages}</span><div className="flex gap-1"><button type="button" disabled={attendanceOptionsLoading || attendanceRosterPage <= 1} onClick={() => { setAttendanceRosterPage((page) => Math.max(1, page - 1)); setAttForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">{t('আগে','Prev')}</button><button type="button" disabled={attendanceOptionsLoading || !attendanceOptions.hasMore} onClick={() => { setAttendanceRosterPage((page) => page + 1); setAttForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">{t('পরে','Next')}</button></div></div>
            <select required disabled={!selectedAttendanceStudent || selectedAttendanceStudent.courses.length === 0} value={attForm.courseTitle} onChange={(e) => setAttForm({ ...attForm, courseTitle: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls} disabled:opacity-50`}>
              <option value="">{selectedAttendanceStudent ? t('কোর্স নির্বাচন করুন','Select course') : t('আগে শিক্ষার্থী নির্বাচন করুন','Select a student first')}</option>
              {(selectedAttendanceStudent?.courses || []).map((course) => <option key={course.id} value={course.title}>{course.title}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={attForm.mode} onChange={(e) => setAttForm({ ...attForm, mode: e.target.value as 'offline' | 'online' | 'hybrid' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="offline">{t('অফলাইন','Offline')}</option>
                <option value="online">{t('অনলাইন','Online')}</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value as 'present' | 'late' | 'absent' | 'excused' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="present">{t('উপস্থিত','Present')}</option>
                <option value="late">{t('দেরিতে','Late')}</option>
                <option value="absent">{t('অনুপস্থিত','Absent')}</option>
                <option value="excused">{t('ছুটি অনুমোদিত','Excused')}</option>
              </select>
            </div>
            <button type="submit" disabled={!attForm.studentEmail || !attForm.courseTitle || attendanceOptionsLoading} className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer disabled:opacity-50">
              {t('উপস্থিতি সংরক্ষণ','Save Attendance')}
            </button>
          </form>
          <section className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls} ${attendanceEntryMode === 'bulk' ? '' : 'hidden'}`}>
            <div className="flex gap-2"><button type="button" onClick={() => setAttendanceEntryMode('single')} className="flex-1 rounded-lg border border-slate-500/20 px-3 py-2 text-[11px] font-bold">{t('একক','Single')}</button><button type="button" onClick={() => setAttendanceEntryMode('bulk')} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white">{t('বাল্ক','Bulk')}</button></div>
            <div><h2 className="text-sm font-extrabold">{t('একসাথে উপস্থিতি নিন','Bulk Attendance')}</h2><p className={`mt-1 text-[11px] ${mutedText}`}>{t('বর্তমান রোস্টার পৃষ্ঠার শিক্ষার্থীদের কোর্স ও অবস্থা নির্বাচন করুন।','Choose course and status for students on the current roster page.')}</p></div>
            <input aria-label={t('বাল্ক উপস্থিতির শিক্ষার্থী খুঁজুন','Search bulk attendance students')} value={attendanceRosterSearch} onChange={(e) => { setAttendanceRosterSearch(e.target.value); setAttendanceRosterPage(1); }} placeholder={t('নাম, ফোন বা ইমেইল দিয়ে খুঁজুন…','Search by name, phone or email…')} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <div className="flex items-center justify-between gap-2 text-[11px]"><span className={mutedText}>{t('মোট: ','Total: ')}{toLocalizedDigits(attendanceOptions.total, lang)} · {t('পৃষ্ঠা ','Page ')}{attendanceRosterPage}/{attendanceOptions.totalPages}</span><div className="flex gap-1"><button type="button" disabled={attendanceOptionsLoading || attendanceRosterPage <= 1} onClick={() => { setAttendanceRosterPage((page) => Math.max(1, page - 1)); setAttForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">{t('আগে','Prev')}</button><button type="button" disabled={attendanceOptionsLoading || !attendanceOptions.hasMore} onClick={() => { setAttendanceRosterPage((page) => page + 1); setAttForm((current) => ({ ...current, studentEmail: '', courseTitle: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">{t('পরে','Next')}</button></div></div>
            <div className="grid grid-cols-2 gap-2"><label className={`text-[11px] ${mutedText}`}>{t('তারিখ','Date')}<input type="date" value={bulkSessionDate} onChange={(e) => setBulkSessionDate(e.target.value)} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label><label className={`text-[11px] ${mutedText}`}>{t('মোড','Mode')}<select value={bulkAttendanceMode} onChange={(e) => setBulkAttendanceMode(e.target.value as 'online' | 'offline' | 'hybrid')} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`}><option value="offline">{t('অফলাইন','Offline')}</option><option value="online">{t('অনলাইন','Online')}</option><option value="hybrid">Hybrid</option></select></label></div>
            <div className="flex items-center justify-between gap-2"><span className={`text-[10px] ${mutedText}`}>{t('এই পৃষ্ঠার শিক্ষার্থী','Students on this page')}</span><button type="button" disabled={!attendanceOptions.students.some((student) => student.courses.length > 0) || bulkAttendanceSaving} onClick={() => setBulkAttendanceRows((current) => Object.fromEntries(attendanceOptions.students.map((student) => [student.uid, { ...(current[student.uid] || { courseId: student.courses[0]?.id || '' }), status: student.courses.length ? 'present' : '' }])))} className="text-[10px] font-bold text-emerald-500 disabled:opacity-40">{t('সবাই উপস্থিত','Mark all present')}</button></div>
            {attendanceOptionsError && <p role="alert" className="text-[11px] text-rose-500">{attendanceOptionsError}</p>}
            {attendanceOptionsLoading && <p className={`text-[11px] ${mutedText}`}>{t('লোড হচ্ছে…','Loading students…')}</p>}
            <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">{attendanceOptions.students.map((student) => {
              const row = bulkAttendanceRows[student.uid] || { courseId: student.courses[0]?.id || '', status: '' as const };
              return <div key={student.uid} className={`rounded-lg border border-slate-500/15 p-2 ${subPanelCls}`}><div className="mb-2 min-w-0"><p className="truncate text-xs font-bold">{student.displayName}</p><p className={`truncate text-[10px] ${mutedText}`}>{student.email} · {student.phone}</p></div><div className="grid grid-cols-2 gap-2"><select aria-label={t(student.displayName + ' কোর্স','Course for ' + student.displayName)} value={row.courseId} disabled={!student.courses.length} onChange={(e) => setBulkAttendanceRows((current) => ({ ...current, [student.uid]: { ...row, courseId: e.target.value } }))} className={`h-8 min-w-0 rounded-lg border px-1 text-[10px] ${inputCls}`}><option value="">{t('কোর্স','Course')}</option>{student.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select><select aria-label={t(student.displayName + ' উপস্থিতি','Attendance for ' + student.displayName)} value={row.status} disabled={!row.courseId || bulkAttendanceSaving} onChange={(e) => setBulkAttendanceRows((current) => ({ ...current, [student.uid]: { ...row, status: e.target.value as 'present' | 'late' | 'absent' | 'excused' | '' } }))} className={`h-8 min-w-0 rounded-lg border px-1 text-[10px] ${inputCls}`}><option value="">{t('বাদ','Skip')}</option><option value="present">{t('উপস্থিত','Present')}</option><option value="late">{t('দেরিতে','Late')}</option><option value="absent">{t('অনুপস্থিত','Absent')}</option><option value="excused">Excused</option></select></div></div>;
            })}</div>
            <button type="button" disabled={bulkAttendanceSaving || attendanceOptionsLoading || !bulkSessionDate || !attendanceOptions.students.some((student) => Boolean(bulkAttendanceRows[student.uid]?.status && bulkAttendanceRows[student.uid]?.courseId))} onClick={() => void handleBulkRecordAttendance()} className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white disabled:opacity-50">{bulkAttendanceSaving ? t('সংরক্ষণ হচ্ছে…','Saving…') : t('বাল্ক উপস্থিতি সংরক্ষণ','Save bulk attendance')}</button>
          </section>

          <div className={`lg:col-span-8 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-extrabold">{t('উপস্থিতি রেজিস্টার','Attendance Register')} ({toLocalizedDigits(attendanceRegister.total, lang)})</h2><button type="button" disabled={attendanceExporting || attendanceRegister.loading || attendanceRegister.total === 0} onClick={() => void exportAttendanceRegister()} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-[10px] font-bold text-emerald-400 disabled:opacity-40">{attendanceExporting ? t('রপ্তানি হচ্ছে…','Exporting…') : t('CSV ডাউনলোড','Export CSV')}</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
              <input aria-label={t('উপস্থিতি খুঁজুন','Search attendance')} value={attendanceRegisterFilters.search} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, search: e.target.value })); setAttendanceRegisterPage(1); }} placeholder={t('শিক্ষার্থী / কোর্স / শাখা…','Student / course / branch…')} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
              <select aria-label={t('স্ট্যাটাস ফিল্টার','Filter status')} value={attendanceRegisterFilters.status} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, status: e.target.value as typeof current.status })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`}><option value="all">{t('সব স্ট্যাটাস','All statuses')}</option><option value="present">{t('উপস্থিত','Present')}</option><option value="late">{t('দেরিতে','Late')}</option><option value="absent">{t('অনুপস্থিত','Absent')}</option><option value="excused">Excused</option></select>
              <select aria-label={t('মোড ফিল্টার','Filter mode')} value={attendanceRegisterFilters.mode} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, mode: e.target.value as typeof current.mode })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`}><option value="all">{t('সব মোড','All modes')}</option><option value="online">{t('অনলাইন','Online')}</option><option value="offline">{t('অফলাইন','Offline')}</option><option value="hybrid">Hybrid</option></select>
              <input aria-label={t('শুরুর তারিখ','From date')} type="date" value={attendanceRegisterFilters.fromDate} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, fromDate: e.target.value })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
              <input aria-label={t('শেষের তারিখ','To date')} type="date" value={attendanceRegisterFilters.toDate} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, toDate: e.target.value })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
            </div>
            {attendanceRegister.error && <p role="alert" className="text-[11px] text-rose-500">{attendanceRegister.error}</p>}
            {attendanceRegister.loading && <p className={`text-[11px] ${mutedText}`}>{t('রেকর্ড লোড হচ্ছে…','Loading attendance records…')}</p>}
            {attendanceRegister.attendance.map((a) => (
              <div key={a.id} className={`rounded-xl p-3 space-y-2 text-xs ${subPanelCls}`}>
                {editingAttendance?.id === a.id ? (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <label className={`text-[10px] ${mutedText}`}>{t('তারিখ','Date')}<input type="date" value={editingAttendance.sessionDate} onChange={(e) => setEditingAttendance((current) => current ? { ...current, sessionDate: e.target.value } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`} /></label>
                    <label className={`text-[10px] ${mutedText}`}>{t('মোড','Mode')}<select value={editingAttendance.mode} onChange={(e) => setEditingAttendance((current) => current ? { ...current, mode: e.target.value as 'online' | 'offline' | 'hybrid' } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label>
                    <label className={`text-[10px] ${mutedText}`}>{t('স্ট্যাটাস','Status')}<select value={editingAttendance.status} onChange={(e) => setEditingAttendance((current) => current ? { ...current, status: e.target.value as 'present' | 'late' | 'absent' | 'excused' } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`}><option value="present">{t('উপস্থিত','Present')}</option><option value="late">{t('দেরিতে','Late')}</option><option value="absent">{t('অনুপস্থিত','Absent')}</option><option value="excused">{t('ছুটি অনুমোদিত','Excused')}</option></select></label>
                    <div className="flex items-end gap-2"><button type="button" disabled={attendanceMutationLoading} onClick={() => void saveAttendanceEdit()} className="flex-1 rounded-lg bg-emerald-600 px-2 py-2 text-[10px] font-bold text-white disabled:opacity-40">{t('সংরক্ষণ','Save')}</button><button type="button" disabled={attendanceMutationLoading} onClick={() => setEditingAttendance(null)} className="rounded-lg border px-2 py-2 text-[10px]">{t('বাতিল','Cancel')}</button></div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0"><p className="font-bold">{a.studentName} · {a.courseTitle}</p><p className={mutedText}>{a.studentEmail} · {a.branchName} · {a.mode} · {a.sessionDate}</p></div>
                    <div className="flex items-center gap-2"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${a.status === 'present' ? 'bg-emerald-500/15 text-emerald-400' : a.status === 'late' ? 'bg-amber-500/15 text-amber-400' : 'bg-rose-500/15 text-rose-400'}`}>{a.status}</span><button type="button" onClick={() => { setDeleteAttendanceId(''); setEditingAttendance({ id: a.id, sessionDate: a.sessionDate, mode: a.mode, status: a.status }); }} className="rounded-lg border border-cyan-400/20 px-2 py-1 text-[10px] font-bold text-cyan-300">{t('সম্পাদনা','Edit')}</button><button type="button" onClick={() => { setEditingAttendance(null); setDeleteAttendanceId(a.id); }} className="rounded-lg border border-rose-400/20 px-2 py-1 text-[10px] font-bold text-rose-400">{t('মুছুন','Delete')}</button></div>
                  </div>
                )}
                {deleteAttendanceId === a.id && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/20 bg-rose-500/5 p-2"><p className="text-[10px] text-rose-300">{t('এই উপস্থিতির রেকর্ড মুছে ফেলবেন?','Delete this attendance record?')}</p><div className="flex gap-2"><button type="button" disabled={attendanceMutationLoading} onClick={() => void deleteAttendanceRecord()} className="rounded-lg bg-rose-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-40">{t('নিশ্চিত করুন','Confirm delete')}</button><button type="button" onClick={() => setDeleteAttendanceId('')} className="rounded-lg border px-3 py-1.5 text-[10px]">{t('বাতিল','Cancel')}</button></div></div>}
              </div>
            ))}
            {!attendanceRegister.loading && !attendanceRegister.error && attendanceRegister.attendance.length === 0 && <p className={`py-6 text-center text-xs ${mutedText}`}>{t('এই ফিল্টারে কোনো উপস্থিতি পাওয়া যায়নি।','No attendance records match these filters.')}</p>}
            <div className="flex items-center justify-between gap-2 border-t border-slate-500/15 pt-3 text-[11px]"><span className={mutedText}>{t('পৃষ্ঠা ','Page ')}{toLocalizedDigits(attendanceRegister.page, lang)}/{toLocalizedDigits(attendanceRegister.totalPages, lang)} · {t('মোট ','Total ')}{toLocalizedDigits(attendanceRegister.total, lang)}</span><div className="flex gap-2"><button type="button" disabled={attendanceRegister.loading || attendanceRegister.page <= 1} onClick={() => setAttendanceRegisterPage((page) => Math.max(1, page - 1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">{t('আগে','Previous')}</button><button type="button" disabled={attendanceRegister.loading || !attendanceRegister.hasMore} onClick={() => setAttendanceRegisterPage((page) => page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">{t('পরে','Next')}</button></div></div>
          </div>
        </div>
      )}

      {tab === 'admissions' && (
        <div className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <h2 className="text-sm font-extrabold">{t('ব্রাঞ্চ ভর্তি ও ফি রেকর্ড','Branch Admissions & Fee Logs')} ({filteredAdmissions.length})</h2>
          {filteredAdmissions.map((ad) => (
            <div key={ad.id} className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between text-xs ${subPanelCls}`}>
              <div>
                <p className="font-bold">{ad.studentName} — {ad.courseTitle}</p>
                <p className={`font-mono ${mutedText}`}>{ad.txId} · {ad.gateway.toUpperCase()}</p>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-emerald-400">{formatLocalizedBdt(ad.amountBdt, lang)}</p>
                <p className="uppercase text-[10px] font-bold">{ad.status}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'live-classes' && <BranchLiveClassScheduleManager lang={lang} />}
      {tab === 'weekly-routine' && <BranchWeeklyRoutineManager lang={lang} isAdmin={user.role === 'admin'} assignedBranchId={user.branchId || ''} />}
      {tab === 'resources' && <BranchResourcesManager lang={lang} isAdmin={user.role === 'admin'} assignedBranchId={user.branchId || ''} />}

      {tab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handlePublishNotice} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">{t('ব্রাঞ্চ নোটিশ প্রকাশ','Publish Branch Notice')}</h2>
            <select
              value={noticeForm.branchName}
              disabled={user.role === 'branch_manager'}
              onChange={(e) => setNoticeForm({ ...noticeForm, branchName: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.nameEn}>{b.nameEn}</option>
              ))}
            </select>
            <input required placeholder="{t('নোটিশের শিরোনাম (ইংরেজি) *','Notice Title (EN) *')}" value={noticeForm.titleEn} onChange={(e) => setNoticeForm({ ...noticeForm, titleEn: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <input placeholder="{t('নোটিশের শিরোনাম (বাংলা)','Notice Title (BN)')}" value={noticeForm.titleBn} onChange={(e) => setNoticeForm({ ...noticeForm, titleBn: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <textarea required rows={3} placeholder="{t('নোটিশের বিবরণ (ইংরেজি) *','Notice Body (EN) *')}" value={noticeForm.bodyEn} onChange={(e) => setNoticeForm({ ...noticeForm, bodyEn: e.target.value })} className={`w-full p-2.5 rounded-lg border ${inputCls}`} />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>{t('নোটিশ প্রকাশ করুন','Publish Notice')}</span>
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">{t('সক্রিয় নোটিশ','Active Notices')} ({filteredNotices.length})</h2>
            {filteredNotices.map((n) => (
              <div key={n.id} className={`rounded-xl p-3.5 text-xs ${subPanelCls}`}>
                <p className="text-[10px] font-mono text-amber-400">{n.branchName} · {n.dateLabel}</p>
                <p className="font-bold mt-1">{n.titleEn}</p>
                <p className={`mt-1 ${mutedText}`}>{n.bodyEn}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function BranchManagerPanelView({
  user,
  notifications,
  seenNotificationIds,
  siteSettings,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onSignIn,
  onBackHome,
  onNavigateView,
  onRefreshBootstrap,
  onProfileUpdated,
  onChangeLang,
  lang,
}: BranchManagerPanelViewProps) {
  const [activeTab, setActiveTab] = useState<BranchTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [branches, setBranches] = useState<CampusItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceSummaryByBranch, setAttendanceSummaryByBranch] = useState<Array<{ branchId: string; total: number; present: number; late: number; absent: number; excused: number }> | null>(null);
  const [admissionsSummaryByBranch, setAdmissionsSummaryByBranch] = useState<Array<{ branchId: string; monthAdmissionsCount: number; pendingAdmissionsCount: number; todayCollectionBdt: number }> | null>(null);
  const [admissions, setAdmissions] = useState<Array<{
    id: string;
    branchId: string;
    txId: string;
    studentName: string;
    studentEmail: string;
    courseTitle: string;
    amountBdt: number;
    status: string;
    gateway: string;
    createdAt: string;
  }>>([]);
  const [notices, setNotices] = useState<NonNullable<SiteSettings['notices']>>([]);
  const [liveClasses, setLiveClasses] = useState<Array<{
    id: string; title: string; instructorName: string; track: string; branchName: string;
    scheduledAtLabel: string; scheduledIso: string; durationMinutes: number;
    courseId: string; batchId: string; classMode: string;
  }>>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const allowed =
    user?.role === 'branch_manager' || user?.role === 'admin';

  const loadData = async () => {
    if (!allowed) return;
    setLoadError(null);
    try {
      const data = await apiClient.getBranchOverview(getDhakaDateKey());
      setBranches(data.branches || []);
      setAttendance(data.attendance || []);
      setAttendanceSummaryByBranch(data.attendanceSummaryByBranch || []);
      setAdmissionsSummaryByBranch(data.admissionsSummaryByBranch || []);
      setAdmissions(data.admissions || []);
      setNotices(data.notices || []);
      setLiveClasses(data.liveClasses || []);
      await onRefreshBootstrap();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Branch Portal data.');
    }
  };

  useEffect(() => {
    void loadData();
  }, [allowed]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <Lock className="w-9 h-9 text-amber-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Sign In Required</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in with a Branch Manager or Admin account.</p>
          <button type="button" onClick={onSignIn} className="mt-5 px-5 py-2.5 bg-[#1CAB55] text-white text-sm font-bold rounded-lg cursor-pointer">
            Sign In
          </button>
        </div>
      </section>
    );
  }

  if (!allowed) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-10">
          <Lock className="w-9 h-9 text-rose-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Branch Manager Role Required (403)</h1>
          <button type="button" onClick={onBackHome} className="mt-5 px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg cursor-pointer">
            Back Home
          </button>
        </div>
      </section>
    );
  }

  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: 'Branch Operations',
      items: [
        { id: 'overview', label: lang === 'bn' ? 'ওভারভিউ' : 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'live-classes', label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live Classes', icon: <CalendarClock className="w-4 h-4" />, badge: liveClasses.length },
        { id: 'weekly-routine', label: lang === 'bn' ? 'সাপ্তাহিক রুটিন' : 'Weekly Routine', icon: <CalendarDays className="w-4 h-4" /> },
        { id: 'resources', label: lang === 'bn' ? 'ব্যাচ ও রুম' : 'Batches & Rooms', icon: <Building2 className="w-4 h-4" /> },
        { id: 'attendance', label: lang === 'bn' ? 'উপস্থিতি' : 'Attendance', icon: <CalendarCheck className="w-4 h-4" />, badge: attendance.length },
        { id: 'admissions', label: lang === 'bn' ? 'ভর্তি ও ফি' : 'Admissions & Fees', icon: <CreditCard className="w-4 h-4" />, badge: admissions.length },
        { id: 'notices', label: lang === 'bn' ? 'নোটিশ' : 'Notices', icon: <Megaphone className="w-4 h-4" />, badge: notices.length },
        { id: 'daily-report', label: lang === 'bn' ? 'দৈনিক রিপোর্ট' : 'Daily Report', icon: <ClipboardList className="w-4 h-4" /> },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle={lang === 'bn' ? 'ব্রাঞ্চ ম্যানেজার' : 'Branch Manager'}
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      glassSettings={siteSettings?.themeColors}
      lang={lang}
      onChangeLang={onChangeLang}
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as BranchTab)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={onBackHome}
      onProfileUpdated={onProfileUpdated}
    >
      {loadError && (
        <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-400/35 px-4 py-3 text-xs font-bold text-rose-300">
          {loadError}
        </div>
      )}
      <BranchTabContent
        tab={activeTab}
        searchQuery={searchQuery}
        user={user}
        branches={branches}
        attendance={attendance}
        attendanceSummaryByBranch={attendanceSummaryByBranch}
        admissionsSummaryByBranch={admissionsSummaryByBranch}
        admissions={admissions}
        notices={notices}
        liveClasses={liveClasses}
        onReload={loadData}
        onSelectTab={setActiveTab}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
