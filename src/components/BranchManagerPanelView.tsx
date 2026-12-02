import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Download,
  LayoutDashboard,
  Lock,
  Megaphone,
  Plus,
  Trash2,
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
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { computeAttendanceMetrics, serializeAttendanceCsv } from '../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';

interface BranchEnrolledStudent {
  uid: string;
  displayName: string;
  email: string;
  branchId: string;
  courseId: string;
  courseTitle: string;
}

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
  lang: AppLanguage;
}

type BranchTab = 'overview' | 'attendance' | 'admissions' | 'notices';

function BranchTabContent({
  tab,
  searchQuery,
  user,
  branches,
  attendance,
  admissions,
  notices,
  enrolledStudents,
  onReload,
  lang,
}: {
  tab: BranchTab;
  searchQuery: string;
  user: UserProfile;
  branches: CampusItem[];
  attendance: AttendanceRecord[];
  admissions: Array<{
    id: string;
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
  enrolledStudents: BranchEnrolledStudent[];
  onReload: () => Promise<void>;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, inputCls, mutedText, heroBannerCls } = usePortalTheme();
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const q = searchQuery.trim().toLowerCase();
  const assignedBranchName =
    branches.find((b) => b.id === user.branchId)?.nameEn ||
    branches[0]?.nameEn ||
    'Uttara Main Campus';
  const [attForm, setAttForm] = useState({
    studentEmail: '',
    courseTitle: 'IELTS Academic & GT Band 8.0 Complete Mastery',
    sessionDate: new Date().toISOString().slice(0, 10),
    mode: 'offline' as 'online' | 'offline',
    status: 'present' as 'present' | 'late' | 'absent',
  });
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
    try {
      await apiClient.recordAttendance(attForm);
      setAttForm({ ...attForm, studentEmail: '' });
      setMsg({ type: 'success', text: 'Attendance saved. A same-day duplicate updates the existing record.' });
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to save attendance.' });
    }
  };

  const handleMarkAllPresent = async () => {
    if (enrolledStudents.length === 0) {
      setMsg({ type: 'error', text: 'No enrolled branch students found for bulk marking.' });
      return;
    }
    setMsg(null);
    try {
      const uniqueEmails = Array.from(new Set(enrolledStudents.map((s) => s.email)));
      const res = await apiClient.recordBulkAttendance({
        courseTitle: attForm.courseTitle,
        sessionDate: attForm.sessionDate,
        mode: attForm.mode,
        branchName: assignedBranchName,
        entries: uniqueEmails.map((email) => ({ studentEmail: email, status: 'present' })),
      });
      setMsg({ type: 'success', text: `Marked ${res.recordedCount} branch student(s) Present.` });
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to mark bulk attendance.' });
    }
  };

  const handleDeleteAttendance = async (id: string) => {
    setMsg(null);
    try {
      await apiClient.deleteAttendanceRecord(id);
      setMsg({ type: 'success', text: 'Attendance record removed.' });
      await onReload();
    } catch (error) {
      setMsg({ type: 'error', text: error instanceof Error ? error.message : 'Unable to delete attendance.' });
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

  const filteredAttendance = attendance.filter(
    (a) =>
      !q ||
      a.studentName.toLowerCase().includes(q) ||
      a.courseTitle.toLowerCase().includes(q) ||
      (a.branchName || '').toLowerCase().includes(q)
  );
  const filteredAdmissions = admissions.filter(
    (ad) =>
      !q ||
      ad.studentName.toLowerCase().includes(q) ||
      ad.txId.toLowerCase().includes(q) ||
      ad.courseTitle.toLowerCase().includes(q)
  );
  const filteredNotices = notices.filter(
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
        <>
          <div className={`rounded-2xl p-6 ${heroBannerCls}`}>
            <p className="text-xs font-bold text-amber-400 uppercase">Branch Operations Portal</p>
            <h1 className="mt-1 text-2xl font-extrabold">Campus Attendance, Admissions &amp; Notices</h1>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Active Campuses</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400">{branches.length}</p>
            </div>
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Attendance Records</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400">{attendance.length}</p>
            </div>
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Recent Admissions</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-amber-400">{admissions.length}</p>
            </div>
          </div>
        </>
      )}

      {tab === 'attendance' && (
        <div className="space-y-6">
          {(() => {
            const metrics = computeAttendanceMetrics(filteredAttendance);
            return (
              <div className="grid grid-cols-3 gap-4">
                <div className={`rounded-2xl p-4 ${panelCls}`}>
                  <p className={`text-xs ${mutedText}`}>Attendance Rate</p>
                  <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400">{metrics.attendanceRatePercent}%</p>
                </div>
                <div className={`rounded-2xl p-4 ${panelCls}`}>
                  <p className={`text-xs ${mutedText}`}>Present / Late</p>
                  <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400">{metrics.presentCount + metrics.lateCount}</p>
                </div>
                <div className={`rounded-2xl p-4 ${panelCls}`}>
                  <p className={`text-xs ${mutedText}`}>Absent</p>
                  <p className="mt-1 text-2xl font-extrabold font-mono text-rose-400">{metrics.absentCount}</p>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleRecordAttendance} className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
              <h2 className="text-sm font-extrabold">Log Student Attendance</h2>
              <p className={`text-[11px] ${mutedText}`}>The student name is loaded from the registered account after email verification.</p>
              {enrolledStudents.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      const matched = enrolledStudents.find((s) => s.email === e.target.value);
                      setAttForm({
                        ...attForm,
                        studentEmail: e.target.value,
                        courseTitle: matched?.courseTitle || attForm.courseTitle,
                      });
                    }
                  }}
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  <option value="">-- Quick pick branch student --</option>
                  {enrolledStudents.map((s) => (
                    <option key={`${s.uid}-${s.courseId}`} value={s.email}>
                      {s.displayName} ({s.email})
                    </option>
                  ))}
                </select>
              )}
              <input required type="email" placeholder="Registered Student Email *" value={attForm.studentEmail} onChange={(e) => setAttForm({ ...attForm, studentEmail: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
              <input required placeholder="Course / Batch" value={attForm.courseTitle} onChange={(e) => setAttForm({ ...attForm, courseTitle: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
              <input required type="date" value={attForm.sessionDate} onChange={(e) => setAttForm({ ...attForm, sessionDate: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
              <div className="grid grid-cols-2 gap-2">
                <select value={attForm.mode} onChange={(e) => setAttForm({ ...attForm, mode: e.target.value as 'offline' | 'online' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                  <option value="offline">Offline</option>
                  <option value="online">Online</option>
                </select>
                <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value as 'present' | 'late' | 'absent' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
                Save Attendance
              </button>
              <button
                type="button"
                onClick={() => void handleMarkAllPresent()}
                className="w-full py-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 font-bold cursor-pointer"
              >
                Mark All Branch Present
              </button>
            </form>

            <div className={`lg:col-span-8 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold">Attendance Register ({filteredAttendance.length})</h2>
                <button
                  type="button"
                  onClick={() => {
                    const csv = serializeAttendanceCsv(filteredAttendance);
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `branch-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              {filteredAttendance.map((a) => (
                <div key={a.id} className={`rounded-xl p-3 flex items-center justify-between text-xs ${subPanelCls}`}>
                  <div>
                    <p className="font-bold">{a.studentName} · {a.courseTitle}</p>
                    <p className={mutedText}>{a.branchName} · {a.mode} · {a.sessionDate}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold uppercase ${a.status === 'present' ? 'text-emerald-400' : a.status === 'late' ? 'text-amber-400' : 'text-rose-400'}`}>
                      {a.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAttendance(a.id)}
                      aria-label={`Delete attendance for ${a.studentName}`}
                      className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'admissions' && (
        <div className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
          <h2 className="text-sm font-extrabold">Branch Admissions &amp; Fee Logs ({filteredAdmissions.length})</h2>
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

      {tab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handlePublishNotice} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Publish Branch Notice</h2>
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
            <input required placeholder="Notice Title (EN) *" value={noticeForm.titleEn} onChange={(e) => setNoticeForm({ ...noticeForm, titleEn: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <input placeholder="Notice Title (BN)" value={noticeForm.titleBn} onChange={(e) => setNoticeForm({ ...noticeForm, titleBn: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <textarea required rows={3} placeholder="Notice Body (EN) *" value={noticeForm.bodyEn} onChange={(e) => setNoticeForm({ ...noticeForm, bodyEn: e.target.value })} className={`w-full p-2.5 rounded-lg border ${inputCls}`} />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>Publish Notice</span>
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Active Notices ({filteredNotices.length})</h2>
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
  lang,
}: BranchManagerPanelViewProps) {
  const [activeTab, setActiveTab] = useState<BranchTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [branches, setBranches] = useState<CampusItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [admissions, setAdmissions] = useState<Array<{
    id: string;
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
  const [enrolledStudents, setEnrolledStudents] = useState<BranchEnrolledStudent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const allowed =
    user?.role === 'branch_manager' || user?.role === 'admin';

  const loadData = async () => {
    if (!allowed) return;
    setLoadError(null);
    try {
      const data = await apiClient.getBranchOverview();
      setBranches(data.branches || []);
      setAttendance(data.attendance || []);
      setAdmissions(data.admissions || []);
      setNotices(data.notices || []);
      setEnrolledStudents(data.enrolledStudents || []);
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
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" />, badge: attendance.length },
        { id: 'admissions', label: 'Admissions', icon: <CreditCard className="w-4 h-4" />, badge: admissions.length },
        { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" />, badge: notices.length },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle="Branch Portal"
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      lang={lang}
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
        admissions={admissions}
        notices={notices}
        enrolledStudents={enrolledStudents}
        onReload={loadData}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
