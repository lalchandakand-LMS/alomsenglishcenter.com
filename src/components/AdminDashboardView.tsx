import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, BarChart3, BookOpen, Building2, CalendarCheck, CheckCircle2, ClipboardList, CreditCard, DatabaseBackup, FileCheck2, FolderKanban, Globe, GraduationCap, HeartHandshake, History, IdCard, Image as ImageIcon, KeyRound, Layers, LayoutDashboard, Lock, Megaphone, PlugZap, RefreshCw, Settings, ShieldCheck, ShoppingBag, TicketPercent, Trash2, UserPlus, Users, UsersRound, Video, Wallet, XCircle } from 'lucide-react';
import { ApiError, apiClient } from '../lib/apiClient';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import type { ActivityLog, AdmissionApplication, AdminAnalyticsSummary, AppNotification, Assignment, AssignmentSubmission, AppView, AttendanceRecord, BranchManagerProfile, Course, Enrollment, Exam, GuardianReport, LiveClass, PaymentTransaction, SiteSettings, UserProfile } from '../types/lms';
import { isStoreProductCategory } from '../utils/lmsLogic';
import { type AppLanguage } from '../i18n/translations';
import { getDhakaDateKey } from '../utils/dhakaDate';
import { AdminVisitorAnalyticsPanel } from './AdminVisitorAnalyticsPanel';
import { AdminUpdateCenterTab } from './AdminUpdateCenterTab';
import { AdminAddonManagerTab } from './AdminAddonManagerTab';
import { AdminWebsiteCmsTab } from './AdminWebsiteCmsTab';
import { AdminAppControlTab } from './AdminAppControlTab';
import { AdminMediaLibraryTab } from './AdminMediaLibraryTab';
import { AdminStudentIdCardsTab } from './AdminStudentIdCardsTab';
import { AdminCourseCategoriesTab } from './AdminCourseCategoriesTab';
import { PortalWorkspaceShell, usePortalTheme, type PortalNavGroup } from './PortalWorkspaceShell';
import type { AdminTab } from '../types/adminDashboard';
import { AdminOperationsPanels } from './AdminOperationsPanels';
import { AdminCommunicationsTab } from './AdminCommunicationsTab';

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
  const [courseStats, setCourseStats] = useState<{ totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; lowEnrolmentThreshold: number; lowEnrolmentCount: number; lowEnrolmentCourses: Array<{ id: string; title: string; activeEnrollments: number }>; categoryCounts: Record<string, number> } | null>(null);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>([]);
  const [liveClassCount, setLiveClassCount] = useState(0);
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState<AssignmentSubmission[]>([]);
  const [teachingOverviewStatus, setTeachingOverviewStatus] = useState({ loading: false, error: '' });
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
      'createLiveClass', 'createCourseBatch', 'updateCourseBatch', 'deleteCourseBatch', 'deleteAdminCourse', 'deleteBranchManager', 'deleteExamQuestion', 'deleteTeacherLesson', 'deleteLiveClass', 'deleteCoupon', 'deleteGuardianReport', 'toggleLiveClass', 'endLiveClassroom', 'verifyPayment', 'collectStudentFee',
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
    setTeachingOverviewStatus({ loading: true, error: '' });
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
        setTeachingOverviewStatus({ loading: false, error: '' });
      } catch (error) {
        setAssignments([]);
        setAssignmentSubmissions([]);
        setTeachingOverviewStatus({ loading: false, error: error instanceof Error ? error.message : 'Unable to load assignment and grading data.' });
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
      setTeachingOverviewStatus({ loading: false, error: err instanceof Error ? err.message : 'Unable to load Admin overview.' });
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
      groupLabel: lang === 'bn' ? 'মূল ড্যাশবোর্ড' : 'Main Dashboard',
      items: [
        { id: 'analytics', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'visitor-analytics', label: lang === 'bn' ? 'ভিজিটর ও অ্যানালিটিক্স' : 'Visitors & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'কাজভিত্তিক ড্যাশবোর্ড' : 'Work Dashboards',
      items: [
        {
          id: 'course-dashboard-menu',
          label: lang === 'bn' ? 'কোর্স ড্যাশবোর্ড' : 'Course Dashboard',
          icon: <BookOpen className="w-4 h-4" />,
          children: [
            { id: 'course-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'courses', label: lang === 'bn' ? 'কোর্স' : 'Courses', icon: <BookOpen className="w-3.5 h-3.5" />, badge: courseStats?.totalCourses ?? activeCourses.length },
            { id: 'categories', label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories', icon: <FolderKanban className="w-3.5 h-3.5" />, badge: (cmsDraft.categories || []).length },
            { id: 'lessons', label: lang === 'bn' ? 'মডিউল ও লেকচার' : 'Modules & Lectures', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'batches', label: lang === 'bn' ? 'ব্যাচ' : 'Batches', icon: <UsersRound className="w-3.5 h-3.5" /> },
            { id: 'store', label: lang === 'bn' ? 'বুক স্টোর' : 'Book Store', icon: <ShoppingBag className="w-3.5 h-3.5" />, badge: courseStats?.storeProductsCount ?? 0 },
          ],
        },
        {
          id: 'payments-dashboard-menu',
          label: lang === 'bn' ? 'পেমেন্ট ড্যাশবোর্ড' : 'Payments Dashboard',
          icon: <CreditCard className="w-4 h-4" />,
          children: [
            { id: 'payments-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'payments', label: lang === 'bn' ? 'পেমেন্ট' : 'Payments', icon: <CreditCard className="w-3.5 h-3.5" />, badge: pendingPaymentsCount },
            { id: 'student-fee-ledger', label: lang === 'bn' ? 'শিক্ষার্থী ফি ও উপস্থিতি লেজার' : 'Student Fee & Attendance Ledger', icon: <Wallet className="w-3.5 h-3.5" /> },
            { id: 'refunds', label: lang === 'bn' ? 'রিফান্ড ব্যবস্থাপনা' : 'Refund Management', icon: <RefreshCw className="w-3.5 h-3.5" /> },
            { id: 'coupons', label: lang === 'bn' ? 'কুপন ও ছাড়' : 'Coupons & Discounts', icon: <TicketPercent className="w-3.5 h-3.5" /> },
            { id: 'finance', label: lang === 'bn' ? 'রিপোর্ট ও আয়' : 'Reports & Income', icon: <Wallet className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'marketing-dashboard-menu',
          label: lang === 'bn' ? 'মার্কেটিং ড্যাশবোর্ড' : 'Marketing Dashboard',
          icon: <Megaphone className="w-4 h-4" />,
          children: [
            { id: 'marketing-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'marketing', label: lang === 'bn' ? 'SEO ও প্রমোশন' : 'SEO & Promotion', icon: <Megaphone className="w-3.5 h-3.5" /> },
            { id: 'communications', label: lang === 'bn' ? 'SMS ও Email' : 'SMS & Email', icon: <Megaphone className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'trial-bookings-menu',
          label: lang === 'bn' ? 'ফ্রি ট্রায়াল বুকিং' : 'Free Trial Bookings',
          icon: <CalendarCheck className="w-4 h-4" />,
          children: [
            { id: 'trial-bookings', label: lang === 'bn' ? 'বুকিং ড্যাশবোর্ড' : 'Booking Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'admissions-dashboard-menu',
          label: lang === 'bn' ? 'ভর্তি ড্যাশবোর্ড' : 'Admissions Dashboard',
          icon: <UserPlus className="w-4 h-4" />,
          children: [
            { id: 'admissions-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'enrollments', label: lang === 'bn' ? 'ভর্তি (এনরোলমেন্ট)' : 'Enrollments', icon: <UserPlus className="w-3.5 h-3.5" /> },
            { id: 'student-id-cards', label: lang === 'bn' ? 'আইডি কার্ড' : 'ID Cards', icon: <IdCard className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'attendance-dashboard-menu',
          label: lang === 'bn' ? 'উপস্থিতি ড্যাশবোর্ড' : 'Attendance Dashboard',
          icon: <CalendarCheck className="w-4 h-4" />,
          children: [
            { id: 'attendance-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'attendance', label: lang === 'bn' ? 'উপস্থিতি রেকর্ড' : 'Attendance Records', icon: <CalendarCheck className="w-3.5 h-3.5" />, badge: analyticsSummary?.totalAttendanceRecords ?? attendance.length },
          ],
        },
        {
          id: 'employee-dashboard-menu',
          label: lang === 'bn' ? 'কর্মী ড্যাশবোর্ড' : 'Employee Dashboard',
          icon: <UsersRound className="w-4 h-4" />,
          children: [
            { id: 'employee-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'students', label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'teachers', label: lang === 'bn' ? 'শিক্ষক' : 'Teachers', icon: <GraduationCap className="w-3.5 h-3.5" /> },
            { id: 'guardians', label: lang === 'bn' ? 'অভিভাবক' : 'Guardians', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
            { id: 'branches', label: lang === 'bn' ? 'ক্যাম্পাস / শাখা' : 'Campuses / Branches', icon: <Building2 className="w-3.5 h-3.5" /> },
            { id: 'users', label: lang === 'bn' ? 'রোল ও পারমিশন' : 'Roles & Permissions', icon: <ShieldCheck className="w-3.5 h-3.5" />, badge: analyticsSummary?.totalUserCount ?? 0 },
            { id: 'employees', label: lang === 'bn' ? 'কর্মচারী ব্যবস্থাপনা' : 'Employee Management', icon: <UsersRound className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'support-dashboard-menu',
          label: lang === 'bn' ? 'সাপোর্ট টিকিট' : 'Support Tickets',
          icon: <HeartHandshake className="w-4 h-4" />,
          children: [
            { id: 'support', label: lang === 'bn' ? 'টিকিট ড্যাশবোর্ড' : 'Ticket Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
          ],
        },
        {
          id: 'live-classes-dashboard-menu',
          label: lang === 'bn' ? 'লাইভ ক্লাস ও পরীক্ষা ড্যাশবোর্ড' : 'Live Classes & Exams Dashboard',
          icon: <Video className="w-4 h-4" />,
          children: [
            { id: 'live-classes-dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড ওভারভিউ' : 'Dashboard Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
            { id: 'live-classes', label: lang === 'bn' ? 'লাইভ ক্লাস' : 'Live Classes', icon: <Video className="w-3.5 h-3.5" />, badge: liveClassCount },
            { id: 'exams', label: lang === 'bn' ? 'পরীক্ষা ও প্রশ্নব্যাংক' : 'Exams & Question Bank', icon: <ClipboardList className="w-3.5 h-3.5" />, badge: exams.length },
            { id: 'assignments', label: lang === 'bn' ? 'অ্যাসাইনমেন্ট' : 'Assignments', icon: <FileCheck2 className="w-3.5 h-3.5" /> },
            { id: 'certificates', label: lang === 'bn' ? 'সার্টিফিকেট' : 'Certificates', icon: <Award className="w-3.5 h-3.5" /> },
          ],
        },
      ],
    },
    {
      groupLabel: lang === 'bn' ? 'ওয়েবসাইট ও সিস্টেম' : 'Website & System',
      items: [
        {
          id: 'settings-menu',
          label: lang === 'bn' ? 'সেটিংস' : 'Settings',
          icon: <Settings className="w-4 h-4" />,
          children: [
            { id: 'app-control', label: lang === 'bn' ? 'সাধারণ সেটিংস' : 'General Settings', icon: <Settings className="w-3.5 h-3.5" /> },
            { id: 'cms', label: lang === 'bn' ? 'ওয়েবসাইট ও স্লাইডার' : 'Website & Slider', icon: <Globe className="w-3.5 h-3.5" /> },
          ],
        },
        { id: 'media', label: lang === 'bn' ? 'মিডিয়া লাইব্রেরি' : 'Media Library', icon: <ImageIcon className="w-4 h-4" /> },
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
        <div className="pointer-events-none fixed inset-x-3 top-3 z-[260] flex justify-center sm:inset-x-auto sm:right-5 sm:w-[min(92vw,520px)]">
          <div
            data-testid="admin-feedback-toast"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={`pointer-events-auto flex w-full items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-xl ${isDark ? 'border-cyan-300/30 bg-slate-950/95 text-slate-100 shadow-black/40' : 'border-cyan-700/20 bg-white/95 text-slate-800 shadow-slate-900/15'}`}
          >
            <span className="min-w-0 flex-1 leading-relaxed">{feedback}</span>
            <button type="button" aria-label={lang === 'bn' ? 'বার্তা বন্ধ করুন' : 'Dismiss message'} onClick={() => setFeedback(null)} className={`shrink-0 rounded-lg px-2 py-1 underline underline-offset-2 ${isDark ? 'text-cyan-200 hover:bg-white/10' : 'text-cyan-800 hover:bg-cyan-50'}`}>
              {lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'communications' ? (
        <AdminCommunicationsTab lang={lang} isDark={isDark} />
      ) : activeTab === 'addons' ? (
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
        <AdminAppControlTab draft={cmsDraft} onSaveSettings={handleSaveSecuritySettings} saving={savingSettings} lang={lang} />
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
          teachingOverviewStatus={teachingOverviewStatus}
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
