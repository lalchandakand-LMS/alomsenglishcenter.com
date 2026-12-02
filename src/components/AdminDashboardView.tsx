import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { ApiError, apiClient } from '../lib/apiClient';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import type {
  ActivityLog,
  AppNotification,
  AppView,
  AttendanceRecord,
  BranchManagerProfile,
  Certificate,
  Coupon,
  Course,
  Enrollment,
  GuardianReport,
  LiveClass,
  PaymentTransaction,
  RoleApplicationRecord,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { AdminCourseBuilderTab } from './admin/AdminCourseBuilderTab';
import { AdminDashboardOverview } from './admin/AdminDashboardOverview';
import { AdminDashboardShell, type AdminV3Tab } from './admin/AdminDashboardShell';
import { AdminOperationsTabs } from './admin/AdminOperationsTabs';
import { AdminPaymentSettingsTab } from './admin/AdminPaymentSettingsTab';

interface AdminDashboardViewProps {
  user: UserProfile | null;
  siteSettings: SiteSettings;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onSignOut?: () => void;
  onBackHome: () => void;
  onNavigateView: (view: AppView) => void;
  onSettingsSaved: () => Promise<void>;
  onProfileUpdated?: (user: UserProfile) => void;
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
  onSignOut,
  onBackHome,
  onNavigateView,
  onSettingsSaved,
  onProfileUpdated,
  lang,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminV3Tab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [pinRequired, setPinRequired] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [branchManagers, setBranchManagers] = useState<BranchManagerProfile[]>([]);
  const [guardianReports, setGuardianReports] = useState<GuardianReport[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [applications, setApplications] = useState<RoleApplicationRecord[]>([]);
  const [cmsDraft, setCmsDraft] = useState<SiteSettings>(siteSettings || SEED_SITE_SETTINGS);

  const isAdminUser = Boolean(user && user.role === 'admin');

  const loadOverview = useCallback(async () => {
    if (!isAdminUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const ov = await apiClient.getAdminOverview();
      setPinRequired(false);
      setUsers(ov.users);
      setCourses(ov.courses);
      setLiveClasses(ov.liveClasses);
      setCoupons(ov.coupons);
      setPayments(ov.payments);
      setEnrollments(ov.enrollments);
      setAttendance(ov.attendance);
      setLogs(ov.logs);
      setBranchManagers(ov.branchManagers);
      setGuardianReports(ov.guardianReports);
      setCertificates(ov.certificates);
      setApplications(ov.applications || []);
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
      await apiClient.verifyAdminPin(pinInput.trim());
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
            Sign in with an administrator account to access LMS v3.0 controls, course builder, payments, and updates.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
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
          className="max-w-md w-full rounded-3xl bg-[#0B1221] border border-white/15 p-8 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center mx-auto">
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
              className="w-full h-11 px-4 rounded-xl bg-[#050816] border border-white/15 text-white font-mono text-sm focus:outline-none focus:border-amber-400"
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
              className="flex-1 py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
            >
              {pinBusy ? 'Verifying PIN...' : 'Unlock Control Center'}
            </button>
          </div>
        </form>
      </section>
    );
  }

  const handleSaveSettings = async (override?: SiteSettings) => {
    setSavingSettings(true);
    setFeedback(null);
    try {
      const saved = await apiClient.saveAdminSettings(override || cmsDraft);
      setCmsDraft(saved);
      await onSettingsSaved();
      setFeedback('Platform payment & configuration settings saved successfully.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
  const activeNoticesCount = (cmsDraft.notices || []).filter((n) => n.active).length;

  return (
    <AdminDashboardShell
      user={user}
      brandName={siteSettings.brandName}
      logoUrl={siteSettings.seoMeta?.logoUrl || siteSettings.logoUrl}
      lang={lang}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={onBackHome}
      onSignOut={onSignOut}
      onProfileUpdated={onProfileUpdated}
      onRefreshOverview={() => void loadOverview()}
      refreshing={loading}
      pendingPaymentsCount={pendingPaymentsCount}
      messagesBadgeCount={activeNoticesCount}
    >
      {feedback && (
        <div
          data-testid="admin-feedback-banner"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center justify-between shadow-xs"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline font-extrabold text-emerald-700 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <AdminDashboardOverview
          brandName={siteSettings.brandName}
          adminName={user.displayName || 'Admin'}
          users={users}
          courses={courses}
          liveClasses={liveClasses}
          enrollments={enrollments}
          payments={payments}
          logs={logs}
          onNavigateTab={setActiveTab}
          lang={lang}
        />
      )}

      {activeTab === 'courses' && (
        <AdminCourseBuilderTab
          courses={courses}
          users={users}
          searchQuery={searchQuery}
          onReload={async () => {
            await loadOverview();
            await onSettingsSaved();
          }}
          onNotify={setFeedback}
          lang={lang}
        />
      )}

      {activeTab === 'payments' && (
        <AdminPaymentSettingsTab
          payments={payments}
          coupons={coupons}
          cmsDraft={cmsDraft}
          setCmsDraft={setCmsDraft}
          searchQuery={searchQuery}
          onSaveSettings={handleSaveSettings}
          savingSettings={savingSettings}
          onReload={async () => {
            await loadOverview();
            await onSettingsSaved();
          }}
          onNotify={setFeedback}
          lang={lang}
        />
      )}

      {activeTab !== 'dashboard' && activeTab !== 'courses' && activeTab !== 'payments' && (
        <AdminOperationsTabs
          tab={activeTab}
          searchQuery={searchQuery}
          users={users}
          courses={courses}
          liveClasses={liveClasses}
          enrollments={enrollments}
          payments={payments}
          attendance={attendance}
          logs={logs}
          branchManagers={branchManagers}
          campuses={cmsDraft.campuses || []}
          guardianReports={guardianReports}
          certificates={certificates}
          applications={applications}
          cmsDraft={cmsDraft}
          setCmsDraft={setCmsDraft}
          onSaveSettings={handleSaveSettings}
          savingSettings={savingSettings}
          onReload={async () => {
            await loadOverview();
            await onSettingsSaved();
          }}
          onNotify={setFeedback}
          lang={lang}
        />
      )}
    </AdminDashboardShell>
  );
}
