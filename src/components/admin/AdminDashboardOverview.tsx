import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  GraduationCap,
  Layers,
  Play,
  Radio,
  Trophy,
  UserPlus,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import type {
  ActivityLog,
  Course,
  Enrollment,
  LiveClass,
  PaymentTransaction,
  UserProfile,
} from '../../types/lms';
import {
  computeAdminAnalytics,
  computeAnalyticsSeries,
  computeCourseProgressBreakdown,
  computePaymentSummary,
  computeTopStudents,
  isSafeExternalHttpUrl,
} from '../../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../../i18n/translations';
import type { AdminV3Tab } from './AdminDashboardShell';

interface AdminDashboardOverviewProps {
  brandName?: string;
  adminName: string;
  users: UserProfile[];
  courses: Course[];
  liveClasses: LiveClass[];
  enrollments: Enrollment[];
  payments: PaymentTransaction[];
  logs: ActivityLog[];
  onNavigateTab: (tab: AdminV3Tab) => void;
  lang: AppLanguage;
}

export function AdminDashboardOverview({
  brandName = "Alom's English Center",
  adminName,
  users,
  courses,
  liveClasses,
  enrollments,
  payments,
  logs,
  onNavigateTab,
  lang,
}: AdminDashboardOverviewProps) {
  const [monthsRange, setMonthsRange] = useState<3 | 6 | 12>(6);

  const studentsCount = useMemo(
    () => users.filter((u) => u.role === 'student').length,
    [users]
  );
  const teachersCount = useMemo(
    () => users.filter((u) => u.role === 'teacher').length,
    [users]
  );
  const activeCoursesCount = useMemo(
    () => courses.filter((c) => !c.trashed).length,
    [courses]
  );
  const activeBatchesCount = useMemo(
    () => liveClasses.filter((lc) => !lc.trashed && lc.active).length,
    [liveClasses]
  );

  const adminAnalytics = useMemo(
    () => computeAdminAnalytics(courses, enrollments),
    [courses, enrollments]
  );
  const paymentSummary = useMemo(
    () => computePaymentSummary(payments),
    [payments]
  );
  const progressBreakdown = useMemo(
    () => computeCourseProgressBreakdown(enrollments),
    [enrollments]
  );
  const topStudents = useMemo(
    () => computeTopStudents(users, enrollments, courses, 3),
    [users, enrollments, courses]
  );
  const series = useMemo(
    () => computeAnalyticsSeries(users, enrollments, courses, monthsRange),
    [users, enrollments, courses, monthsRange]
  );

  const featuredLiveClass = useMemo(
    () => liveClasses.find((lc) => !lc.trashed && lc.active) || liveClasses[0] || null,
    [liveClasses]
  );
  const upcomingClasses = useMemo(
    () => liveClasses.filter((lc) => !lc.trashed).slice(0, 3),
    [liveClasses]
  );

  // SVG Chart Geometry
  const chartW = 540;
  const chartH = 195;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxVal = Math.max(
    10,
    ...series.flatMap((p) => [p.students, p.enrollments, p.courseViews])
  );

  const toPoints = (getter: (p: (typeof series)[number]) => number) =>
    series.map((p, idx) => {
      const x =
        series.length <= 1
          ? padL + plotW / 2
          : padL + (idx / (series.length - 1)) * plotW;
      const y = padT + plotH - (getter(p) / maxVal) * plotH;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), val: getter(p), label: p.label };
    });

  const studentPts = toPoints((p) => p.students);
  const enrollmentPts = toPoints((p) => p.enrollments);
  const viewsPts = toPoints((p) => p.courseViews);
  const toPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  // Donut Ring Geometry
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const compLen = (progressBreakdown.completedPercent / 100) * circumference;
  const progLen = (progressBreakdown.inProgressPercent / 100) * circumference;
  const notStartedLen = Math.max(0, circumference - compLen - progLen);

  return (
    <div className="space-y-5" data-testid="admin-lms-v3-overview">
      {/* 1. Welcome Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#071D5C] via-[#1347C7] to-[#0A2E8A] text-white shadow-[0_14px_34px_rgba(13,48,140,0.28)] border border-sky-300/25">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-6 sm:p-7 space-y-2.5 relative z-10">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight">
              Welcome Back, {adminName.split(' ')[0] || 'Admin'}!
            </h1>
            <p className="text-sm font-bold text-blue-100">
              {brandName} LMS · {formatLocalizedBdt(paymentSummary.verifiedRevenueBdt, lang)} Verified Revenue
            </p>
            <p className="text-xs italic text-sky-200/95">
              &ldquo;Dream Big... Learn Better...&rdquo;
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('courses')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer whitespace-nowrap"
              >
                <span>Open Course Builder</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('payments')}
                className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 text-amber-300" />
                <span>Payment System Settings</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative h-44 sm:h-52 lg:h-full min-h-[190px] overflow-hidden">
            <img
              src="/src/assets/images/smart_english_classroom_1795970288741.jpg"
              alt="Alom's English Center Smart Classroom"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F3EC0] via-[#0B2C8E]/60 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-end pr-6 sm:pr-8 text-right">
              <div className="bg-slate-950/45 backdrop-blur-xs border border-white/15 rounded-2xl px-4 py-3">
                <p className="text-sm sm:text-base font-extrabold italic text-amber-300 leading-snug">
                  &ldquo;Your Success{' '}
                  <br />
                  Our Mission&rdquo;
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Four Gradient KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#0284C7] via-[#2563EB] to-[#3B82F6] shadow-[0_10px_24px_rgba(37,99,235,0.28)] relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-blue-100">Total Students</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums">{studentsCount}</span>
                <span className="text-[11px] font-bold text-emerald-200 tabular-nums">
                  {adminAnalytics.activeEnrollments} Active
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-blue-100/90 tabular-nums">
                Enrollments: {enrollments.length} total
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#059669] via-[#10B981] to-[#14B8A6] shadow-[0_10px_24px_rgba(16,185,129,0.28)] relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-emerald-50">Total Teachers</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums">{teachersCount}</span>
                <span className="text-[11px] font-bold text-emerald-100 tabular-nums">
                  Active Faculty
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-emerald-50/90 tabular-nums">
                Total Users: {users.length} accounts
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#9333EA] shadow-[0_10px_24px_rgba(124,58,237,0.28)] relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-purple-100">Total Courses</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums">{activeCoursesCount}</span>
                <span className="text-[11px] font-bold text-emerald-200 tabular-nums">
                  {adminAnalytics.publishedCoursesCount} Live
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-purple-100/90 tabular-nums">
                Drafts: {adminAnalytics.draftCoursesCount} courses
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-[#D97706] via-[#F59E0B] to-[#FB923C] shadow-[0_10px_24px_rgba(245,158,11,0.28)] relative overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-amber-50">Total Batches</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold tabular-nums">{activeBatchesCount}</span>
                <span className="text-[11px] font-bold text-white tabular-nums">
                  {paymentSummary.pendingCount} Pending Pay
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-amber-50/90 tabular-nums">
                All Batches: {liveClasses.length} scheduled
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Middle Row: Analytics Chart + Course Progress Donut + Live Class Now */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Analytics Overview */}
        <div className="lg:col-span-5 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-extrabold text-slate-900">Analytics Overview</h2>
            </div>
            <select
              aria-label="Analytics timeframe"
              value={monthsRange}
              onChange={(e) => setMonthsRange(Number(e.target.value) as 3 | 6 | 12)}
              className="h-8 px-3 rounded-lg bg-[#F4F7FE] border border-sky-200 text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value={3}>Last 3 Months</option>
              <option value={6}>Last 6 Months</option>
              <option value={12}>Last 12 Months</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600 mb-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
              Students ({studentsCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
              Enrollments ({enrollments.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" />
              Course Views ({series[series.length - 1]?.courseViews ?? 0})
            </span>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-48"
              role="img"
              aria-label="Analytics Overview Line Chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padT + plotH - ratio * plotH;
                const val = Math.round(ratio * maxVal);
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748B"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              <polyline
                fill="none"
                stroke="#7C3AED"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={toPolyline(viewsPts)}
              />
              <polyline
                fill="none"
                stroke="#10B981"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={toPolyline(enrollmentPts)}
              />
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={toPolyline(studentPts)}
              />

              {studentPts.map((pt, i) => (
                <g key={`st-${pt.label}-${i}`}>
                  <circle cx={pt.x} cy={pt.y} r="3.8" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.2" />
                  <circle
                    cx={enrollmentPts[i].x}
                    cy={enrollmentPts[i].y}
                    r="3.2"
                    fill="#FFFFFF"
                    stroke="#10B981"
                    strokeWidth="2"
                  />
                  <circle
                    cx={viewsPts[i].x}
                    cy={viewsPts[i].y}
                    r="3"
                    fill="#FFFFFF"
                    stroke="#7C3AED"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y={chartH - 7}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#475569"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}

              {studentPts.length > 0 && (
                <g transform={`translate(${Math.min(chartW - 64, studentPts[studentPts.length - 1].x - 32)}, ${Math.max(4, viewsPts[viewsPts.length - 1].y - 30)})`}>
                  <rect width="62" height="22" rx="8" fill="#0F172A" opacity="0.92" />
                  <text x="31" y="14.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#FFFFFF">
                    {studentsCount} Stu · {enrollments.length} Enr
                  </text>
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Course Progress Donut */}
        <div className="lg:col-span-4 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-extrabold text-slate-900">Course Progress</h2>
          </div>

          <div className="flex items-center justify-between gap-4 my-auto">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="14"
                />
                {notStartedLen > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke="#F97316"
                    strokeWidth="14"
                    strokeDasharray={`${notStartedLen} ${circumference}`}
                    strokeDashoffset={-(compLen + progLen)}
                    strokeLinecap="round"
                  />
                )}
                {progLen > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="14"
                    strokeDasharray={`${progLen} ${circumference}`}
                    strokeDashoffset={-compLen}
                    strokeLinecap="round"
                  />
                )}
                {compLen > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="14"
                    strokeDasharray={`${compLen} ${circumference}`}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                  {progressBreakdown.overallPercent}%
                </span>
                <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                  Overall Progress
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                  Completed
                </span>
                <span className="font-extrabold tabular-nums text-slate-900">
                  {progressBreakdown.completedPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                  In Progress
                </span>
                <span className="font-extrabold tabular-nums text-slate-900">
                  {progressBreakdown.inProgressPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" />
                  Not Started
                </span>
                <span className="font-extrabold tabular-nums text-slate-900">
                  {progressBreakdown.notStartedPercent}%
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('students')}
            className="mt-4 w-full py-2 px-4 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>View Details</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Live Class Now Card */}
        <div className="lg:col-span-3 rounded-2xl bg-gradient-to-b from-[#0C1D4D] via-[#0B173D] to-[#08112E] text-white p-5 border border-sky-400/20 shadow-[0_12px_28px_rgba(9,18,52,0.25)] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-extrabold inline-flex items-center gap-1.5">
              <Radio className="w-4 h-4 text-sky-300" />
              <span>Live Class Now</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap">
              {featuredLiveClass?.active ? 'Live' : 'Standby'}
            </span>
          </div>

          <div className="relative rounded-xl overflow-hidden border border-white/15 bg-slate-900 h-28 mb-3">
            <img
              src="/src/assets/images/teacher_mentor_studio_1795970287988.jpg"
              alt="Live Studio Session"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-2.5">
              <span className="text-[11px] font-bold text-amber-300 truncate">
                {featuredLiveClass?.instructorName || 'Alomgir Hossain'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-extrabold truncate">
              {featuredLiveClass?.title || 'No Active Live Batch Scheduled'}
            </p>
            <p className="text-[11px] text-sky-200/90 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-300" />
              <span>{featuredLiveClass?.scheduledAtLabel || 'Schedule a live session'}</span>
            </p>
            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300 tabular-nums">
                {featuredLiveClass ? `${featuredLiveClass.seatsBooked}/${featuredLiveClass.seatsTotal} Seats` : '0 Seats'}
              </span>
              {featuredLiveClass && isSafeExternalHttpUrl(featuredLiveClass.meetingLink) ? (
                <a
                  href={featuredLiveClass.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Join Class</span>
                  <Play className="w-3 h-3 fill-current" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateTab('batches')}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Manage Batches</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Bottom Row: Recent Activities + Upcoming Classes + Top Students + Quick Actions */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
        {/* Recent Activities */}
        <div className="xl:col-span-4 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-violet-600" />
              <span>Recent Activities</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('messages')}
              className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No recent system activity logged yet.</p>
          ) : (
            <div className="space-y-2.5">
              {logs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-2 text-[11px] border-b border-slate-100 pb-2 last:border-none last:pb-0">
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Activity className="w-3 h-3" />
                    </span>
                    <p className="text-slate-800 font-medium line-clamp-2">{log.summary}</p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {log.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Classes */}
        <div className="xl:col-span-3 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>Upcoming Classes</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('batches')}
              className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View Calendar</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {upcomingClasses.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No live batches scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {upcomingClasses.map((lc) => (
                <div
                  key={lc.id}
                  className="rounded-xl bg-[#F4F7FE] border border-sky-100 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{lc.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      By: {lc.instructorName}
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-blue-100 text-blue-700 text-[10px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                    <Video className="w-3 h-3" />
                    <span>{lc.track}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Students */}
        <div className="xl:col-span-3 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" />
              <span>Top Students</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {topStudents.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No student progress recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {topStudents.map((st, idx) => (
                <div key={st.uid} className="flex items-center gap-2.5 text-xs">
                  <span
                    className={`w-6 h-6 rounded-full font-extrabold text-[11px] flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : idx === 1
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-orange-200 text-orange-900'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900 truncate">{st.displayName}</p>
                    <p className="text-[10px] text-slate-500 truncate">{st.courseTitle}</p>
                  </div>
                  <div className="w-16 shrink-0 text-right">
                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mb-1">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-blue-600"
                        style={{ width: `${st.progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-extrabold text-slate-900 tabular-nums">
                      {st.progressPercent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="xl:col-span-2 rounded-2xl bg-white/95 border border-sky-100 p-5 shadow-[0_8px_28px_rgba(15,35,95,0.06)] space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-rose-500" />
            <span>Quick Actions</span>
          </h2>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onNavigateTab('students')}
              className="p-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-blue-600" />
              <span>Add Student</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('instructors')}
              className="p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <Users className="w-4 h-4 text-emerald-600" />
              <span>Add Teacher</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('batches')}
              className="p-2.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-violet-600" />
              <span>Create Batch</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('courses')}
              className="p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-amber-600" />
              <span>Add Course</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('exams')}
              className="p-2.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-cyan-600" />
              <span>Take Exam</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('certificates')}
              className="p-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 flex flex-col items-center gap-1 text-center cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
              <span>Certificates</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
