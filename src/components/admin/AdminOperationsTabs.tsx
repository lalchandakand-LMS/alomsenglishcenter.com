import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import {
  Activity,
  Award,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileBarChart2,
  Globe,
  Palette,
  Pencil,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type {
  ActivityLog,
  AttendanceRecord,
  BranchManagerProfile,
  CampusItem,
  Certificate,
  Course,
  Enrollment,
  Exam,
  GuardianReport,
  LiveClass,
  LiveClassPlatform,
  LiveClassStatus,
  PaymentTransaction,
  RoleApplicationRecord,
  SiteSettings,
  UserProfile,
  UserRole,
} from '../../types/lms';
import {
  computeAdminAnalytics,
  computeLiveClassStatus,
  computePaymentSummary,
  isSafeExternalHttpUrl,
} from '../../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../../i18n/translations';
import { AdminUpdateCenterTab } from '../AdminUpdateCenterTab';
import { AdminWebsiteCmsTab } from '../AdminWebsiteCmsTab';
import { usePortalTheme } from '../PortalWorkspaceShell';
import { AdminAttendanceTab } from './AdminAttendanceTab';
import { AdminBookStoreTab } from './AdminBookStoreTab';
import { AdminInstructorsTab } from './AdminInstructorsTab';
import { AdminLandingCmsTab } from './AdminLandingCmsTab';
import type { AdminV3Tab } from './AdminDashboardShell';

interface AdminOperationsTabsProps {
  tab: Exclude<AdminV3Tab, 'dashboard' | 'courses' | 'payments'>;
  searchQuery: string;
  users: UserProfile[];
  courses: Course[];
  liveClasses: LiveClass[];
  enrollments: Enrollment[];
  payments: PaymentTransaction[];
  attendance: AttendanceRecord[];
  logs: ActivityLog[];
  branchManagers: BranchManagerProfile[];
  campuses: CampusItem[];
  guardianReports: GuardianReport[];
  certificates: Certificate[];
  applications?: RoleApplicationRecord[];
  cmsDraft: SiteSettings;
  setCmsDraft: Dispatch<SetStateAction<SiteSettings>>;
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  savingSettings: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
  lang: AppLanguage;
}

export function AdminOperationsTabs({
  tab,
  searchQuery,
  users,
  courses,
  liveClasses,
  enrollments,
  payments,
  attendance,
  logs,
  branchManagers,
  campuses,
  guardianReports,
  certificates,
  applications = [],
  cmsDraft,
  setCmsDraft,
  onSaveSettings,
  savingSettings,
  onReload,
  onNotify,
  lang,
}: AdminOperationsTabsProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const q = searchQuery.trim().toLowerCase();

  // Students & Enrollments
  const [grantUser, setGrantUser] = useState('');
  const [grantCourseId, setGrantCourseId] = useState(courses[0]?.id || '');

  // Teachers / Branches / Guardians
  const [bmForm, setBmForm] = useState({
    name: '',
    email: '',
    branchName: campuses[0]?.nameEn || 'Uttara Campus',
    city: 'Dhaka',
    phone: '',
  });
  const [grForm, setGrForm] = useState({
    guardianEmail: '',
    studentEmail: '',
    reportPeriod: 'Live Student Progress',
    summaryNote: '',
  });

  // Batches (Full Live Classes Schedule & Conduct CRUD)
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchForm, setBatchForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    instructorId: '',
    instructorName: 'Alomgir Hossain',
    track: 'Spoken English',
    branchName: campuses[0]?.nameEn || 'Online',
    scheduledAtLabel: 'Sat & Mon · 8:00 PM',
    scheduledIso: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    durationMinutes: 60,
    seatsTotal: 100,
    platform: 'Zoom' as LiveClassPlatform,
    status: 'scheduled' as LiveClassStatus,
    meetingLink: 'https://meet.google.com/new',
  });

  // Exams (fetched via /api/teacher/overview which permits admin role)
  const [exams, setExams] = useState<Exam[]>([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [examForm, setExamForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    durationMinutes: 20,
    passMarkPercent: 60,
    qPrompt: '',
    qOptions: 'Option A, Option B, Option C, Option D',
    qCorrectIndex: 0,
  });

  // Settings subtab
  const [settingsSubTab, setSettingsSubTab] = useState<'cms' | 'colors' | 'updates'>('cms');

  const loadExams = useCallback(async () => {
    setLoadingExams(true);
    try {
      const res = await apiClient.getTeacherOverview();
      setExams(res.exams);
    } catch {
      // ignore if offline
    } finally {
      setLoadingExams(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'exams') {
      void loadExams();
    }
  }, [tab, loadExams]);

  if (tab === 'instructors') {
    return (
      <AdminInstructorsTab
        users={users}
        courses={courses}
        campuses={campuses}
        applications={applications}
        cmsDraft={cmsDraft}
        setCmsDraft={setCmsDraft}
        searchQuery={searchQuery}
        onSaveSettings={onSaveSettings}
        savingSettings={savingSettings}
        onReload={onReload}
        onNotify={onNotify}
      />
    );
  }

  if (tab === 'bookstore') {
    return (
      <AdminBookStoreTab
        courses={courses}
        masterbooks={cmsDraft.courseMasterbooks || []}
        searchQuery={searchQuery}
        onReload={onReload}
        onNotify={onNotify}
        lang={lang}
      />
    );
  }

  if (tab === 'landing-pages') {
    return (
      <AdminLandingCmsTab
        cmsDraft={cmsDraft}
        setCmsDraft={setCmsDraft}
        onSaveSettings={onSaveSettings}
        savingSettings={savingSettings}
        onNotify={onNotify}
      />
    );
  }

  if (tab === 'students') {
    const studentsList = users.filter(
      (u) =>
        u.role === 'student' &&
        (!q ||
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q))
    );
    const pendingGuardianApps = applications.filter(
      (a) => a.requestedRole === 'guardian' && a.status === 'pending'
    );
    return (
      <div className="space-y-6 text-xs">
        {pendingGuardianApps.length > 0 && (
          <div className={`rounded-2xl p-6 space-y-3 border-2 border-amber-400/50 ${panelCls}`}>
            <h2 className="text-base font-extrabold text-amber-700">
              Pending Guardian Registrations ({pendingGuardianApps.length})
            </h2>
            <div className="space-y-2">
              {pendingGuardianApps.map((app) => (
                <div
                  key={app.id}
                  className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {app.displayName} ({app.email})
                    </p>
                    <p className={`text-[11px] font-mono ${mutedText}`}>
                      Student Email: {app.studentEmail || 'N/A'} · Relation: {app.relation || 'Parent'} · Phone: {app.phone}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.reviewAdminApplication(app.id, { status: 'approved' });
                        onNotify(`Approved guardian access for ${app.displayName}.`);
                        await onReload();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#10B981] text-white font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.reviewAdminApplication(app.id, { status: 'rejected' });
                        onNotify(`Rejected guardian registration for ${app.displayName}.`);
                        await onReload();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiClient.grantEnrollment(grantUser, grantCourseId || courses[0]?.id || '');
              onNotify(`Granted course access to ${grantUser}.`);
              setGrantUser('');
              await onReload();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to grant enrollment.');
            }
          }}
          className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
        >
          <h2 className="text-base font-extrabold text-slate-900">
            Grant Direct Student Course Access
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              aria-label="Student email or UID"
              value={grantUser}
              onChange={(e) => setGrantUser(e.target.value)}
              placeholder="Student email or UID"
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <select
              aria-label="Select course to grant"
              value={grantCourseId || courses[0]?.id || ''}
              onChange={(e) => setGrantCourseId(e.target.value)}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              Grant Access
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-sm font-extrabold text-slate-900">
              Registered Students ({studentsList.length})
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {studentsList.map((u) => (
                <div
                  key={u.uid}
                  className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{u.displayName}</p>
                    <p className={`text-[11px] font-mono truncate ${mutedText}`}>
                      {u.email} · Branch: {u.branchId || 'online'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiClient.updateUserRole(u.uid, { active: !u.active });
                        onNotify(`${u.email} ${u.active ? 'suspended' : 'reactivated'}.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to update student.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      u.active ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {u.active ? 'Suspend' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-sm font-extrabold text-slate-900">
              Course Enrollments ({enrollments.length})
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {enrollments.map((enr) => {
                const stu = users.find((u) => u.uid === enr.userId);
                const crs = courses.find((c) => c.id === enr.courseId);
                return (
                  <div
                    key={enr.id}
                    className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {stu?.displayName || enr.userId} → {crs?.title || enr.courseId}
                      </p>
                      <p className={`text-[11px] font-mono ${mutedText}`}>
                        Progress: {enr.progressPercent}% · Status: {enr.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = enr.status === 'suspended' ? 'active' : 'suspended';
                        try {
                          await apiClient.updateEnrollmentStatus(enr.id, nextStatus);
                          onNotify(`Enrollment updated to ${nextStatus}.`);
                          await onReload();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Unable to update enrollment.');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold cursor-pointer"
                    >
                      {enr.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'teachers') {
    const filteredUsers = users.filter(
      (u) =>
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
    const pendingApps = applications.filter((a) => a.status === 'pending');
    return (
      <div className="space-y-6 text-xs">
        {/* Pending Role Applications Approval Queue */}
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`} data-testid="admin-pending-applications">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Pending Teacher, Guardian &amp; Affiliate Approvals ({pendingApps.length})</span>
            </h2>
            <span className={`text-[11px] ${mutedText}`}>
              New applicants wait in pending state until approved here.
            </span>
          </div>
          {pendingApps.length === 0 ? (
            <p className={mutedText}>No pending role applications awaiting review.</p>
          ) : (
            <div className="space-y-2.5">
              {pendingApps.map((app) => (
                <div
                  key={app.id}
                  data-testid={`application-row-${app.email}`}
                  className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold uppercase text-[10px]">
                        {app.requestedRole}
                      </span>
                      <p className="font-bold text-slate-900">
                        {app.displayName} ({app.email})
                      </p>
                    </div>
                    <p className={`text-[11px] mt-0.5 font-mono ${mutedText}`}>
                      Phone: {app.phone || '—'}
                      {app.requestedRole === 'guardian' && app.studentEmail
                        ? ` · Linked Student: ${app.studentEmail} (${app.relation || 'Parent'})`
                        : ''}
                      {app.requestedRole === 'teacher' && app.qualification
                        ? ` · ${app.qualification}`
                        : ''}
                      {app.requestedRole === 'affiliate' && app.referralCode
                        ? ` · Code: ${app.referralCode} · Payout: ${app.payoutMethod || 'bKash'} (${app.payoutAccount || 'N/A'})`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`approve-app-${app.email}`}
                      onClick={async () => {
                        await apiClient.reviewAdminApplication(app.id, {
                          status: 'approved',
                          branchId: app.branchId || undefined,
                          commissionPercent: app.commissionPercent || 15,
                        });
                        onNotify(`Approved ${app.requestedRole} account for ${app.displayName}.`);
                        await onReload();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      data-testid={`reject-app-${app.email}`}
                      onClick={async () => {
                        await apiClient.reviewAdminApplication(app.id, { status: 'rejected' });
                        onNotify(`Rejected ${app.requestedRole} application for ${app.displayName}.`);
                        await onReload();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Users & RBAC */}
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
            <Users className="w-4 h-4 text-blue-600" />
            <span>Teachers, Staff &amp; Role Assignment ({filteredUsers.length})</span>
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredUsers.map((u) => (
              <div
                key={u.uid}
                className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {u.displayName} ({u.email})
                  </p>
                  <p className={`text-[11px] font-mono ${mutedText}`}>
                    Role: {u.role} · Branch: {u.branchId || 'online'} · {u.active ? 'Active' : 'Suspended'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Branch for ${u.email}`}
                    value={u.branchId || 'online'}
                    onChange={async (e) => {
                      try {
                        await apiClient.updateUserRole(u.uid, { branchId: e.target.value });
                        onNotify(`Updated ${u.email} branch.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to update branch.');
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
                      try {
                        await apiClient.updateUserRole(u.uid, { role: e.target.value as UserRole });
                        onNotify(`Updated ${u.email} role to ${e.target.value}.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to update role.');
                      }
                    }}
                    className={`h-8 px-2.5 rounded-lg border ${inputCls}`}
                  >
                    <option value="student">student</option>
                    <option value="teacher">teacher</option>
                    <option value="guardian">guardian</option>
                    <option value="affiliate">affiliate</option>
                    <option value="branch_manager">branch_manager</option>
                    <option value="admin">admin</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiClient.updateUserRole(u.uid, { active: !u.active });
                        onNotify(`${u.email} status updated.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to update status.');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      u.active ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {u.active ? 'Suspend' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Branch Managers & Guardian Reports */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.saveBranchManager(bmForm);
                onNotify(`Saved branch manager ${bmForm.name}.`);
                setBmForm({
                  name: '',
                  email: '',
                  branchName: campuses[0]?.nameEn || 'Uttara Campus',
                  city: 'Dhaka',
                  phone: '',
                });
                await onReload();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to save branch manager.');
              }
            }}
            className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
          >
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2 text-slate-900">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>Branch Managers ({branchManagers.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
              <select
                aria-label="Branch Name"
                value={bmForm.branchName}
                onChange={(e) => setBmForm({ ...bmForm, branchName: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {campuses.map((c) => (
                  <option key={c.id} value={c.nameEn}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
              >
                Save Manager
              </button>
            </div>
            <div className="space-y-2">
              {branchManagers.map((bm) => (
                <div
                  key={bm.id}
                  className={`rounded-xl p-2.5 flex items-center justify-between ${subPanelCls}`}
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {bm.name} · {bm.branchName}
                    </p>
                    <p className={`text-[11px] font-mono ${mutedText}`}>{bm.email}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete branch manager ${bm.name}`}
                    onClick={async () => {
                      await apiClient.deleteBranchManager(bm.id);
                      onNotify(`Removed ${bm.name}.`);
                      await onReload();
                    }}
                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.addGuardianReport(grForm);
                onNotify('Guardian progress link created.');
                setGrForm({
                  guardianEmail: '',
                  studentEmail: '',
                  reportPeriod: 'Live Student Progress',
                  summaryNote: '',
                });
                await onReload();
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to link guardian.');
              }
            }}
            className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              Guardian–Student Progress Links ({guardianReports.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                type="email"
                placeholder="Guardian Email"
                value={grForm.guardianEmail}
                onChange={(e) => setGrForm({ ...grForm, guardianEmail: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                required
                type="email"
                placeholder="Student Email"
                value={grForm.studentEmail}
                onChange={(e) => setGrForm({ ...grForm, studentEmail: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <input
              placeholder="Summary Note (optional)"
              value={grForm.summaryNote}
              onChange={(e) => setGrForm({ ...grForm, summaryNote: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#10B981] text-white font-bold cursor-pointer"
            >
              Link Guardian to Student
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (tab === 'batches') {
    const teacherUsers = users.filter((u) => u.role === 'teacher' || u.role === 'admin');
    const teachableCourses = courses.filter((c) => !c.trashed && c.category !== 'Book Store');
    const resetBatchForm = () => {
      setEditingBatchId(null);
      setBatchForm({
        courseId: teachableCourses[0]?.id || '',
        title: '',
        instructorId: '',
        instructorName: 'Alomgir Hossain',
        track: 'Spoken English',
        branchName: campuses[0]?.nameEn || 'Online',
        scheduledAtLabel: 'Sat & Mon · 8:00 PM',
        scheduledIso: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
        durationMinutes: 60,
        seatsTotal: 100,
        platform: 'Zoom',
        status: 'scheduled',
        meetingLink: 'https://meet.google.com/new',
      });
    };
    const visibleBatches = liveClasses.filter(
      (lc) =>
        !q ||
        lc.title.toLowerCase().includes(q) ||
        lc.instructorName.toLowerCase().includes(q) ||
        lc.track.toLowerCase().includes(q)
    );
    return (
      <div className="space-y-6 text-xs" data-testid="admin-live-classes-tab">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const iso = batchForm.scheduledIso
                ? new Date(batchForm.scheduledIso).toISOString()
                : new Date().toISOString();
              const payload = {
                ...batchForm,
                scheduledIso: iso,
              };
              if (editingBatchId) {
                await apiClient.updateLiveClass(editingBatchId, payload);
                onNotify(`Live Class "${batchForm.title}" updated.`);
              } else {
                await apiClient.createLiveClass(payload);
                onNotify(`Live Class "${batchForm.title}" scheduled.`);
              }
              resetBatchForm();
              await onReload();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to save live class.');
            }
          }}
          className={`rounded-2xl p-6 space-y-4 ${panelCls}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
                <Radio className="w-4 h-4 text-rose-600" />
                <span>
                  {editingBatchId
                    ? 'Edit Live Class Session'
                    : 'Schedule & Conduct Live Class'}
                </span>
              </h2>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Assign a course and teacher, choose platform (Zoom / Meet / YouTube Live), set schedule, and go live with one click.
              </p>
            </div>
            {editingBatchId && (
              <button
                type="button"
                onClick={resetBatchForm}
                className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">Session Title *</label>
              <input
                required
                placeholder="e.g. IELTS Speaking Cue Card Clinic"
                value={batchForm.title}
                onChange={(e) => setBatchForm({ ...batchForm, title: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Linked Course</label>
              <select
                aria-label="Linked Course"
                value={batchForm.courseId}
                onChange={(e) => {
                  const picked = teachableCourses.find((c) => c.id === e.target.value);
                  setBatchForm({
                    ...batchForm,
                    courseId: e.target.value,
                    track: picked ? picked.category : batchForm.track,
                  });
                }}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="">-- Open / General Session --</option>
                {teachableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Instructor Account</label>
              <select
                aria-label="Instructor Account"
                value={batchForm.instructorId}
                onChange={(e) => {
                  const picked = teacherUsers.find((u) => u.uid === e.target.value);
                  setBatchForm({
                    ...batchForm,
                    instructorId: e.target.value,
                    instructorName: picked ? picked.displayName : batchForm.instructorName,
                  });
                }}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="">-- Custom Instructor --</option>
                {teacherUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Instructor Name *</label>
              <input
                required
                placeholder="Instructor Name"
                value={batchForm.instructorName}
                onChange={(e) => setBatchForm({ ...batchForm, instructorName: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Platform</label>
              <select
                aria-label="Live Platform"
                value={batchForm.platform}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, platform: e.target.value as LiveClassPlatform })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="Zoom">Zoom</option>
                <option value="Google Meet">Google Meet</option>
                <option value="YouTube Live">YouTube Live</option>
                <option value="Live Studio">Live Studio</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Session Status</label>
              <select
                aria-label="Session Status"
                value={batchForm.status}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, status: e.target.value as LiveClassStatus })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="scheduled">Scheduled (Upcoming)</option>
                <option value="live">LIVE NOW</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Date &amp; Time</label>
              <input
                type="datetime-local"
                value={batchForm.scheduledIso}
                onChange={(e) => setBatchForm({ ...batchForm, scheduledIso: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Display Time Label</label>
              <input
                placeholder="e.g. Friday · 8:00 PM BST"
                value={batchForm.scheduledAtLabel}
                onChange={(e) => setBatchForm({ ...batchForm, scheduledAtLabel: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Track / Subject</label>
              <input
                placeholder="IELTS / Spoken / HSC"
                value={batchForm.track}
                onChange={(e) => setBatchForm({ ...batchForm, track: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Branch / Studio</label>
              <select
                aria-label="Branch"
                value={batchForm.branchName}
                onChange={(e) => setBatchForm({ ...batchForm, branchName: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="Online Live Studio">Online Live Studio</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.nameEn}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Duration (min) / Max Seats</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={15}
                  value={batchForm.durationMinutes}
                  onChange={(e) =>
                    setBatchForm({ ...batchForm, durationMinutes: Number(e.target.value) })
                  }
                  className={`h-9 px-2.5 rounded-lg border font-mono ${inputCls}`}
                />
                <input
                  type="number"
                  min={5}
                  value={batchForm.seatsTotal}
                  onChange={(e) =>
                    setBatchForm({ ...batchForm, seatsTotal: Number(e.target.value) })
                  }
                  className={`h-9 px-2.5 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Meeting / Host URL *</label>
              <input
                required
                placeholder="https://meet.google.com/... or Zoom/YouTube Live link"
                value={batchForm.meetingLink}
                onChange={(e) => setBatchForm({ ...batchForm, meetingLink: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="admin-save-live-class-btn"
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{editingBatchId ? 'Update Live Class' : 'Schedule Live Class'}</span>
            </button>
          </div>
        </form>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h3 className="text-sm font-extrabold text-slate-900">
            All Scheduled &amp; Live Classes ({visibleBatches.length})
          </h3>
          <div className="space-y-2.5">
            {visibleBatches.map((lc) => {
              const liveStatus = computeLiveClassStatus(lc);
              return (
                <div
                  key={lc.id}
                  className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900 truncate">{lc.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          liveStatus === 'live'
                            ? 'bg-rose-600 text-white'
                            : liveStatus === 'completed'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {liveStatus === 'live' ? 'LIVE NOW' : liveStatus}
                      </span>
                      {lc.platform && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                          {lc.platform}
                        </span>
                      )}
                    </div>
                    <p className={`text-[11px] font-mono mt-0.5 ${mutedText}`}>
                      {lc.instructorName} · {lc.track} · {lc.scheduledAtLabel} · Seats: {lc.seatsBooked}/{lc.seatsTotal}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {liveStatus !== 'live' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.updateLiveClass(lc.id, { status: 'live', active: true });
                          onNotify(`"${lc.title}" is now LIVE!`);
                          await onReload();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Go Live</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.updateLiveClass(lc.id, { status: 'completed', active: true });
                          onNotify(`Marked "${lc.title}" as completed.`);
                          await onReload();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-bold cursor-pointer"
                      >
                        End / Complete
                      </button>
                    )}

                    {isSafeExternalHttpUrl(lc.meetingLink) && (
                      <a
                        href={lc.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold inline-flex items-center gap-1"
                      >
                        <span>Host Class</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingBatchId(lc.id);
                        setBatchForm({
                          courseId: lc.courseId || '',
                          title: lc.title,
                          instructorId: lc.instructorId || '',
                          instructorName: lc.instructorName,
                          track: lc.track,
                          branchName: lc.branchName || 'Online Live Studio',
                          scheduledAtLabel: lc.scheduledAtLabel,
                          scheduledIso: lc.scheduledIso ? lc.scheduledIso.slice(0, 16) : '',
                          durationMinutes: lc.durationMinutes,
                          seatsTotal: lc.seatsTotal,
                          platform: lc.platform || 'Zoom',
                          status: liveStatus,
                          meetingLink: lc.meetingLink,
                        });
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      aria-label={`Edit live class ${lc.title}`}
                      className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.deleteLiveClass(lc.id);
                        onNotify(`Deleted live class "${lc.title}".`);
                        await onReload();
                      }}
                      aria-label={`Delete live class ${lc.title}`}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'exams') {
    return (
      <div className="space-y-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const opts = examForm.qOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              await apiClient.createExam({
                courseId: examForm.courseId || courses[0]?.id || '',
                title: examForm.title.trim(),
                durationMinutes: examForm.durationMinutes,
                passMarkPercent: examForm.passMarkPercent,
                questions: examForm.qPrompt.trim()
                  ? [
                      {
                        prompt: examForm.qPrompt.trim(),
                        options: opts.length >= 2 ? opts : ['Option A', 'Option B'],
                        correctIndex: examForm.qCorrectIndex,
                        marks: 1,
                      },
                    ]
                  : [],
              });
              onNotify(`Exam "${examForm.title}" created.`);
              setExamForm({ ...examForm, title: '', qPrompt: '' });
              await loadExams();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Unable to create exam.');
            }
          }}
          className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
        >
          <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
            <ClipboardCheck className="w-4 h-4 text-blue-600" />
            <span>Create Timed Online Exam</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              aria-label="Exam Course"
              value={examForm.courseId || courses[0]?.id || ''}
              onChange={(e) => setExamForm({ ...examForm, courseId: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Exam Title"
              value={examForm.title}
              onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
              className={`h-9 px-3 rounded-lg border sm:col-span-2 ${inputCls}`}
            />
            <input
              type="number"
              min={5}
              aria-label="Duration Minutes"
              value={examForm.durationMinutes}
              onChange={(e) => setExamForm({ ...examForm, durationMinutes: Number(e.target.value) })}
              className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              placeholder="Starter Question Prompt (optional)"
              value={examForm.qPrompt}
              onChange={(e) => setExamForm({ ...examForm, qPrompt: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Options (comma separated)"
              value={examForm.qOptions}
              onChange={(e) => setExamForm({ ...examForm, qOptions: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
            >
              Create Exam
            </button>
          </div>
        </form>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h3 className="text-sm font-extrabold text-slate-900">
            Exams ({exams.length})
          </h3>
          {loadingExams ? (
            <p className={mutedText}>Loading exams...</p>
          ) : (
            <div className="space-y-2.5">
              {exams.map((ex) => (
                <div
                  key={ex.id}
                  className={`rounded-xl p-3.5 flex items-center justify-between gap-3 ${subPanelCls}`}
                >
                  <div>
                    <p className="font-bold text-slate-900">{ex.title}</p>
                    <p className={`text-[11px] font-mono ${mutedText}`}>
                      {ex.courseTitle || ex.courseId} · {ex.durationMinutes} min · {ex.questionCount || 0} Qs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.toggleExamActive(ex.id);
                      await loadExams();
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      ex.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {ex.active ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'attendance') {
    return (
      <AdminAttendanceTab
        attendance={attendance}
        courses={courses}
        users={users}
        enrollments={enrollments}
        campuses={campuses}
        searchQuery={searchQuery}
        onReload={onReload}
        onNotify={onNotify}
      />
    );
  }

  if (tab === 'certificates') {
    return (
      <div className={`rounded-2xl p-6 space-y-3 text-xs ${panelCls}`}>
        <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
          <Award className="w-4 h-4 text-amber-500" />
          <span>Issued Certificates ({certificates.length})</span>
        </h2>
        <div className="space-y-2">
          {certificates.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
            >
              <div>
                <p className="font-bold text-slate-900">
                  {c.studentName} · {c.courseTitle}
                </p>
                <p className={`text-[11px] font-mono ${mutedText}`}>
                  ID: {c.certId} · Score: {c.scorePercent}% · {c.issuedAtLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiClient.toggleCertificateRevoke(c.certId, !c.revoked);
                    onNotify(`Certificate ${c.certId} ${!c.revoked ? 'revoked' : 'reinstated'}.`);
                    await onReload();
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to update certificate.');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  c.revoked ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}
              >
                {c.revoked ? 'Reinstate' : 'Revoke'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'reports') {
    const analytics = computeAdminAnalytics(courses, enrollments);
    const paySummary = computePaymentSummary(payments);
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
            <FileBarChart2 className="w-4 h-4 text-blue-600" />
            <span>Revenue by Course Category</span>
          </h2>
          {analytics.revenueByCategory.length === 0 ? (
            <p className={mutedText}>No enrollment revenue recorded yet.</p>
          ) : (
            analytics.revenueByCategory.map((item) => (
              <div key={item.category} className={`rounded-xl p-3 flex justify-between ${subPanelCls}`}>
                <span className="font-bold text-slate-900">
                  {item.category} ({item.count})
                </span>
                <span className="font-mono font-extrabold text-emerald-700">
                  {formatLocalizedBdt(item.revenueBdt, lang)}
                </span>
              </div>
            ))
          )}
        </div>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold text-slate-900">
            Revenue by Payment Gateway
          </h2>
          {Object.entries(paySummary.byMethod).length === 0 ? (
            <p className={mutedText}>No payment transactions recorded yet.</p>
          ) : (
            Object.entries(paySummary.byMethod).map(([gw, stats]) => (
              <div key={gw} className={`rounded-xl p-3 flex justify-between ${subPanelCls}`}>
                <span className="font-bold uppercase text-slate-900">
                  {gw} ({stats.count} tx)
                </span>
                <span className="font-mono font-extrabold text-blue-700">
                  {formatLocalizedBdt(stats.totalBdt, lang)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (tab === 'messages') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <Bell className="w-4 h-4 text-rose-500" />
              <span>Active Notices &amp; Announcements ({(cmsDraft.notices || []).length})</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setSettingsSubTab('cms');
              }}
              className="text-blue-600 font-bold hover:underline cursor-pointer"
            >
              Manage in Settings →
            </button>
          </div>
          {(cmsDraft.notices || []).map((n) => (
            <div key={n.id} className={`rounded-xl p-3 ${subPanelCls}`}>
              <p className="font-bold text-slate-900">{n.titleEn}</p>
              <p className={`mt-0.5 ${mutedText}`}>{n.bodyEn}</p>
            </div>
          ))}
        </div>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
            <Activity className="w-4 h-4 text-blue-600" />
            <span>Platform Activity &amp; Audit Trail ({logs.length})</span>
          </h2>
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className={`rounded-xl p-3 text-[11px] ${subPanelCls}`}>
                <div className="flex justify-between gap-2">
                  <span className="font-extrabold text-blue-700">{l.actionType}</span>
                  <span className={`font-mono ${mutedText}`}>{l.actorEmail}</span>
                </div>
                <p className="mt-0.5 text-slate-800">{l.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Settings Tab (Website CMS, Theme Colors & Spotlight, Updates & Backups)
  return (
    <div className="space-y-5">
      <div className={`rounded-2xl p-4 flex flex-wrap items-center gap-2 text-xs ${panelCls}`}>
        <button
          type="button"
          onClick={() => setSettingsSubTab('cms')}
          className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
            settingsSubTab === 'cms'
              ? 'bg-[#2563EB] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Website CMS, Carousel &amp; SEO</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsSubTab('colors')}
          className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
            settingsSubTab === 'colors'
              ? 'bg-[#2563EB] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>Colors &amp; Spotlight</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsSubTab('updates')}
          className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
            settingsSubTab === 'updates'
              ? 'bg-[#2563EB] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
          }`}
        >
          <UploadCloud className="w-4 h-4" />
          <span>Updates &amp; Backups</span>
        </button>
        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
          <ShieldCheck className="w-3.5 h-3.5" />
          PIN-Protected Admin Session
        </span>
      </div>

      {settingsSubTab === 'updates' ? (
        <AdminUpdateCenterTab
          lang={lang}
          onSettingsReloaded={async () => {
            await onReload();
          }}
        />
      ) : (
        <AdminWebsiteCmsTab
          draft={cmsDraft}
          setDraft={setCmsDraft}
          mode={settingsSubTab}
          onSaveSettings={onSaveSettings}
          saving={savingSettings}
          lang={lang}
        />
      )}
    </div>
  );
}
