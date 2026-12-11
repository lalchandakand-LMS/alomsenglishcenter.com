import { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  LayoutDashboard,
  Lock,
  Phone,
  Users,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  GuardianReport,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface GuardianPanelViewProps {
  user: UserProfile | null;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  siteSettings?: SiteSettings;
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onNavigateView: (view: AppView) => void;
  onProfileUpdated?: (user: UserProfile) => void;
  lang: AppLanguage;
}

function GuardianContent({
  reports,
  hotline,
  lang,
}: {
  reports: GuardianReport[];
  hotline: string;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, mutedText, heroBannerCls } = usePortalTheme();
  const avgAttendance = reports.length
    ? Math.round(reports.reduce((s, r) => s + r.attendancePercent, 0) / reports.length)
    : 0;
  const avgExam = reports.length
    ? Math.round(reports.reduce((s, r) => s + r.examAverage, 0) / reports.length)
    : 0;

  return (
    <div className="space-y-6">
      <div className={`rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 ${heroBannerCls}`}>
        <div>
          <p className="text-xs font-bold text-amber-400 uppercase">Guardian Progress Portal</p>
          <h1 className="mt-1 text-2xl font-extrabold">
            {lang === 'bn' ? 'অভিভাবক পর্যবেক্ষণ ড্যাশবোর্ড' : 'Student Attendance & Exam Reports'}
          </h1>
        </div>
        <a
          href={`tel:${hotline.replace(/\s+/g, '')}`}
          className="px-4 py-2 rounded-xl bg-[#1CAB55] text-white text-xs font-bold inline-flex items-center gap-2"
        >
          <Phone className="w-4 h-4" />
          <span>Advisor: {hotline}</span>
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`rounded-2xl p-5 ${panelCls}`}>
          <p className={`text-xs ${mutedText}`}>Linked Progress Reports</p>
          <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400">{reports.length}</p>
        </div>
        <div className={`rounded-2xl p-5 ${panelCls}`}>
          <p className={`text-xs ${mutedText}`}>Average Attendance</p>
          <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400">{avgAttendance}%</p>
        </div>
        <div className={`rounded-2xl p-5 ${panelCls}`}>
          <p className={`text-xs ${mutedText}`}>Average Exam Score</p>
          <p className="mt-1 text-2xl font-extrabold font-mono text-amber-400">{avgExam}%</p>
        </div>
      </div>

      <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
        <h2 className="text-base font-extrabold">Monthly Counselor &amp; Academic Reports</h2>
        {reports.length === 0 ? (
          <p className={`text-xs ${mutedText}`}>No student progress reports linked to your email yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reports.map((rep) => (
              <div key={rep.id} className={`rounded-xl p-4 space-y-2 text-xs ${subPanelCls}`}>
                <div className="flex items-center justify-between">
                  <p className="font-extrabold text-sm">{rep.studentName}</p>
                  <span className="text-amber-400 font-mono">{rep.reportPeriod}</span>
                </div>
                <p className={mutedText}>Campus: {rep.branchName}</p>
                <div className="flex items-center gap-4 pt-1 font-mono font-bold">
                  <span className="text-emerald-400 inline-flex items-center gap-1">
                    <CalendarCheck className="w-3.5 h-3.5" />
                    Attendance: {rep.attendancePercent}%
                  </span>
                  <span className="text-sky-400 inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" />
                    Exam Avg: {rep.examAverage}%
                  </span>
                </div>
                {rep.summaryNote && (
                  <p className="pt-2 border-t border-white/10 text-slate-300 leading-relaxed">
                    {rep.summaryNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function GuardianPanelView({
  user,
  notifications,
  seenNotificationIds,
  siteSettings,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onSignIn,
  onBackHome,
  onNavigateView,
  onProfileUpdated,
  lang,
}: GuardianPanelViewProps) {
  const [reports, setReports] = useState<GuardianReport[]>([]);
  const allowed =
    user?.role === 'guardian' || user?.role === 'admin';

  useEffect(() => {
    if (!allowed) return;
    apiClient.getGuardianOverview().then(setReports).catch(() => {});
  }, [allowed]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <Users className="w-9 h-9 text-emerald-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Guardian Sign-In Required</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in to view attendance and monthly exam performance.</p>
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
          <h1 className="text-xl font-extrabold text-slate-900">Guardian Role Required (403)</h1>
          <button type="button" onClick={onBackHome} className="mt-5 px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg cursor-pointer">
            Back Home
          </button>
        </div>
      </section>
    );
  }

  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: 'Guardian Portal',
      items: [
        { id: 'overview', label: 'Progress Reports', icon: <LayoutDashboard className="w-4 h-4" />, badge: reports.length },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle="Guardian Portal"
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      glassSettings={siteSettings?.themeColors}
      lang={lang}
      navGroups={navGroups}
      activeTab="overview"
      onSelectTab={() => {}}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={onBackHome}
      onProfileUpdated={onProfileUpdated}
    >
      <GuardianContent
        reports={reports}
        hotline={siteSettings?.hotline || '16910'}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
