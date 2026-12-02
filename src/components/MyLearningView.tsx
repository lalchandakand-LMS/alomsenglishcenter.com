import { useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Radio,
  Save,
  User,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  AssignmentSubmission,
  AttendanceRecord,
  Certificate,
  Course,
  Enrollment,
  ExamAttempt,
  PaymentTransaction,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { ImagePickerField } from './ImagePickerField';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import { computeAttendanceMetrics, resolveCdnImageUrl } from '../utils/lmsLogic';

interface MyLearningViewProps {
  user: UserProfile | null;
  courses: Course[];
  enrollments: Enrollment[];
  certificates: Certificate[];
  paymentTransactions: PaymentTransaction[];
  attendanceRecords: AttendanceRecord[];
  examAttempts: ExamAttempt[];
  assignmentSubmissions: AssignmentSubmission[];
  notifications: AppNotification[];
  seenNotificationIds: string[];
  siteSettings?: SiteSettings;
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onOpenClassroom: (course: Course) => void;
  onExploreCourses: () => void;
  onNavigateView: (view: AppView) => void;
  onProfileUpdated: (user: UserProfile) => void;
  lang: AppLanguage;
}

type StudentTab =
  | 'overview'
  | 'courses'
  | 'exams'
  | 'attendance'
  | 'payments'
  | 'certificates'
  | 'notifications'
  | 'profile';

function StudentTabContent({
  tab,
  user,
  courses,
  enrollments,
  certificates,
  paymentTransactions,
  attendanceRecords,
  examAttempts,
  assignmentSubmissions,
  notifications,
  seenNotificationIds,
  siteSettings,
  searchQuery,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onOpenClassroom,
  onExploreCourses,
  onNavigateView,
  onProfileUpdated,
  lang,
}: Omit<MyLearningViewProps, 'onSignIn'> & {
  tab: StudentTab;
  user: UserProfile;
  searchQuery: string;
}) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText, heroBannerCls, heroSubCls } =
    usePortalTheme();
  const cdnBaseUrl = siteSettings?.seoMeta?.cdnBaseUrl;
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const seenSet = new Set(seenNotificationIds);
  const q = searchQuery.trim().toLowerCase();

  const [displayName, setDisplayName] = useState(user.displayName);
  const [phone, setPhone] = useState(user.phone || '');
  const [branchId, setBranchId] = useState(user.branchId || 'camp-uttara');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const avgProgress = enrollments.length
    ? Math.round(enrollments.reduce((s, e) => s + e.progressPercent, 0) / enrollments.length)
    : 0;

  const filteredEnrollments = enrollments.filter((enr) => {
    if (!q) return true;
    const c = courseMap.get(enr.courseId);
    return Boolean(c?.title.toLowerCase().includes(q) || c?.category.toLowerCase().includes(q));
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      const payload: Parameters<typeof apiClient.updateProfile>[0] = {
        displayName: displayName.trim(),
        phone: phone.trim(),
        branchId,
        avatarUrl: avatarUrl.trim(),
      };
      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
      }
      const updated = await apiClient.updateProfile(payload);
      onProfileUpdated(updated);
      setAvatarUrl(updated.avatarUrl || '');
      setCurrentPassword('');
      setNewPassword('');
      setProfileNotice(
        lang === 'bn' ? 'প্রোফাইল সফলভাবে আপডেট হয়েছে।' : 'Student profile saved successfully.'
      );
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save student profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (tab === 'overview') {
    return (
      <div className="space-y-6">
        <div className={`rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 ${heroBannerCls}`}>
          <div>
            <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              {lang === 'bn' ? 'স্টুডেন্ট ড্যাশবোর্ড' : 'Student Portal Overview'}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold font-display">
              {lang === 'bn' ? 'স্বাগতম,' : 'Welcome back,'} {user.displayName}
            </h1>
            <p className={`mt-1 text-xs ${heroSubCls}`}>
              {lang === 'bn'
                ? 'আপনার চলমান কোর্স, পরীক্ষা, উপস্থিতি ও পেমেন্ট রসিদ একনজরে দেখুন।'
                : 'Track active courses, timed exams, attendance, and payment verification in one place.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateView('live-classes')}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'লাইভ ক্লাস' : 'Live Classes'}</span>
            </button>
            <button
              type="button"
              onClick={onExploreCourses}
              className="px-4 py-2 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{lang === 'bn' ? 'নতুন কোর্স দেখুন' : 'Browse Catalog'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'ভর্তিকৃত কোর্স' : 'Enrolled Courses'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400">
              {toLocalizedDigits(enrollments.length, lang)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'গড় অগ্রগতি' : 'Avg Progress'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-amber-400">
              {toLocalizedDigits(avgProgress, lang)}%
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'উপস্থিতি রেকর্ড' : 'Attendance Logs'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400">
              {toLocalizedDigits(attendanceRecords.length, lang)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'পরীক্ষা ও সার্টিফিকেট' : 'Exams & Certs'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-rose-400">
              {toLocalizedDigits(examAttempts.length + certificates.length, lang)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">
              {lang === 'bn' ? 'আমার কোর্সসমূহ' : 'Continue Learning'}
            </h2>
            {filteredEnrollments.length === 0 ? (
              <p className={`text-xs ${mutedText}`}>
                {lang === 'bn' ? 'এখনো কোনো কোর্সে ভর্তি হননি।' : 'No enrolled courses yet.'}
              </p>
            ) : (
              filteredEnrollments.map((enr) => {
                const course = courseMap.get(enr.courseId);
                if (!course) return null;
                return (
                  <div
                    key={enr.id}
                    className={`rounded-xl p-4 flex items-center justify-between gap-3 ${subPanelCls}`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{course.title}</p>
                      <p className={`text-xs ${mutedText}`}>
                        {(enr.status || 'active').toUpperCase()} · {enr.progressPercent}% Complete
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenClassroom(course)}
                      className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {lang === 'bn' ? 'ক্লাসরুম' : 'Classroom'}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">
              {lang === 'bn' ? 'সাম্প্রতিক পেমেন্ট ও সার্টিফিকেট' : 'Recent Payments & Certificates'}
            </h2>
            {paymentTransactions.slice(0, 4).map((tx) => (
              <div
                key={tx.id}
                className={`rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}
              >
                <div>
                  <p className="font-bold">{tx.courseTitle}</p>
                  <p className={`font-mono ${mutedText}`}>
                    {tx.txId} · {tx.gateway.toUpperCase()}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold uppercase text-[10px]">
                  {tx.status}
                </span>
              </div>
            ))}
            {paymentTransactions.length === 0 && (
              <p className={`text-xs ${mutedText}`}>No payment transactions yet.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'courses') {
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <h2 className="text-base font-extrabold">
          {lang === 'bn' ? 'আমার সকল কোর্স' : 'My Enrolled Courses'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEnrollments.map((enr) => {
            const course = courseMap.get(enr.courseId);
            if (!course) return null;
            const thumbSrc = resolveCdnImageUrl(course.thumbnailUrl, cdnBaseUrl);
            return (
              <div key={enr.id} className={`rounded-2xl overflow-hidden flex flex-col justify-between ${subPanelCls}`}>
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={course.title}
                    className="w-full aspect-[16/9] object-cover"
                  />
                ) : (
                  <div className="w-full aspect-[16/9] bg-gradient-to-br from-slate-900 to-emerald-950 flex items-end p-4 text-white font-bold text-xs">
                    {course.title}
                  </div>
                )}
                <div className="p-4 space-y-3">
                  <div>
                    <p className="text-sm font-extrabold">{course.title}</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>{course.instructorName}</p>
                  </div>
                  <div className="h-2 bg-slate-700/40 rounded-full overflow-hidden">
                    <div className="h-full bg-[#1CAB55]" style={{ width: `${enr.progressPercent}%` }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenClassroom(course)}
                    className="w-full py-2 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'ক্লাস চালু করুন' : 'Open Classroom & Exams'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (tab === 'exams') {
    return (
      <div className="space-y-6">
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold">
            {lang === 'bn' ? 'পরীক্ষার ফলাফল (Timed Exam Attempts)' : 'Exam Results & Scores'}
          </h2>
          {examAttempts.length === 0 ? (
            <p className={`text-xs ${mutedText}`}>No exam attempts recorded yet. Open a course classroom to take an exam.</p>
          ) : (
            <div className="space-y-2.5">
              {examAttempts.map((att) => (
                <div key={att.id} className={`rounded-xl p-4 flex items-center justify-between gap-3 text-xs ${subPanelCls}`}>
                  <div>
                    <p className="font-bold">Exam ID: {att.examId}</p>
                    <p className={mutedText}>{att.submittedAt}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full font-mono font-bold ${att.passed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                    {att.scorePercent}% ({att.earnedMarks}/{att.totalMarks}) · {att.passed ? 'PASSED' : 'RETRY'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold">
            {lang === 'bn' ? 'অ্যাসাইনমেন্ট গ্রেড ও ফিডব্যাক' : 'Assignment Submissions & Grades'}
          </h2>
          {assignmentSubmissions.length === 0 ? (
            <p className={`text-xs ${mutedText}`}>No assignment submissions yet.</p>
          ) : (
            <div className="space-y-2.5">
              {assignmentSubmissions.map((sub) => (
                <div key={sub.id} className={`rounded-xl p-4 space-y-1 text-xs ${subPanelCls}`}>
                  <div className="flex items-center justify-between">
                    <p className="font-bold">{sub.assignmentId}</p>
                    <span className="font-mono text-emerald-400 font-bold">
                      {sub.status.toUpperCase()} {typeof sub.grade === 'number' ? `· ${sub.grade}` : ''}
                    </span>
                  </div>
                  <p className={mutedText}>{sub.submissionText}</p>
                  {sub.feedback && <p className="text-sky-400 font-semibold">Feedback: {sub.feedback}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'attendance') {
    const stats = computeAttendanceMetrics(attendanceRecords);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'উপস্থিত (Present)' : 'Present'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">
              {toLocalizedDigits(stats.presentCount, lang)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'বিলম্বিত (Late)' : 'Late'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-amber-400 tabular-nums">
              {toLocalizedDigits(stats.lateCount, lang)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'অনুপস্থিত (Absent)' : 'Absent'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-rose-400 tabular-nums">
              {toLocalizedDigits(stats.absentCount, lang)}
            </p>
          </div>
          <div className={`rounded-2xl p-4 ${panelCls}`}>
            <p className={`text-[11px] font-semibold ${mutedText}`}>
              {lang === 'bn' ? 'উপস্থিতির হার' : 'Attendance Rate'}
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400 tabular-nums">
              {toLocalizedDigits(stats.attendanceRatePercent, lang)}%
            </p>
          </div>
        </div>

        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <h2 className="text-base font-extrabold">
            {lang === 'bn' ? 'উপস্থিতির ইতিহাস' : 'Online & Campus Attendance Logs'}
          </h2>
          {attendanceRecords.length === 0 ? (
            <p className={`text-xs ${mutedText}`}>
              {lang === 'bn' ? 'এখনো কোনো উপস্থিতি রেকর্ড হয়নি।' : 'No attendance records logged yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Course / Session</th>
                    <th className="py-2 pr-4">Branch</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {attendanceRecords.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-4 font-semibold">{a.courseTitle}</td>
                      <td className="py-2.5 pr-4">{a.branchName}</td>
                      <td className="py-2.5 pr-4 uppercase font-mono">{a.mode}</td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums">{a.sessionDate}</td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            a.status === 'present'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : a.status === 'late'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'payments') {
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <h2 className="text-base font-extrabold">
          {lang === 'bn' ? 'পেমেন্ট রসিদসমূহ' : 'Payment Transactions & Invoices'}
        </h2>
        <div className="space-y-3">
          {paymentTransactions.map((tx) => (
            <div key={tx.id} className={`rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${subPanelCls}`}>
              <div>
                <p className="font-bold text-sm">{tx.courseTitle}</p>
                <p className={`font-mono mt-0.5 ${mutedText}`}>
                  Ref: {tx.txId} · Gateway: {tx.gateway.toUpperCase()}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono font-extrabold text-sm">{formatLocalizedBdt(tx.amountBdt, lang)}</p>
                <span className="text-[11px] font-bold uppercase text-emerald-400">{tx.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'certificates') {
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <h2 className="text-base font-extrabold">
          {lang === 'bn' ? 'অর্জিত সার্টিফিকেট' : 'Issued Certificates'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certificates.map((cert) => (
            <div key={cert.certId} className={`rounded-xl p-5 space-y-2 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <Award className="w-6 h-6 text-amber-400" />
                <span className="font-mono text-xs text-emerald-400 font-bold">{cert.certId}</span>
              </div>
              <p className="text-sm font-extrabold">{cert.courseTitle}</p>
              <p className={`text-xs ${mutedText}`}>
                Score: {cert.scorePercent}% · Issued: {cert.issuedAtLabel}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'notifications') {
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Notifications</h2>
          <button
            type="button"
            onClick={onMarkAllNotificationsSeen}
            className="text-xs font-bold text-emerald-400 hover:underline cursor-pointer"
          >
            Mark all seen
          </button>
        </div>
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onMarkNotificationSeen(n.id)}
              className={`w-full text-left p-4 rounded-xl border text-xs cursor-pointer ${
                seenSet.has(n.id) ? `${subPanelCls} opacity-65` : 'bg-emerald-500/10 border-emerald-400/40'
              }`}
            >
              <p className="font-bold">{n.title}</p>
              <p className={`mt-1 ${mutedText}`}>{n.message}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSaveProfile} className={`rounded-2xl p-6 max-w-xl space-y-4 text-xs ${panelCls}`}>
      <h2 className="text-base font-extrabold">
        {lang === 'bn' ? 'স্টুডেন্ট প্রোফাইল আপডেট' : 'Update Student Profile'}
      </h2>
      <ImagePickerField
        label={lang === 'bn' ? 'প্রোফাইল ছবি (Drag & Drop বা আপলোড)' : 'Profile Picture (Drag & Drop or Upload)'}
        value={avatarUrl}
        onChange={setAvatarUrl}
        folder="avatars"
        compactIconMode
        isDark={isDark}
      />
      <div>
        <label className="block font-semibold mb-1">Full Name</label>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}
        />
      </div>
      <div>
        <label className="block font-semibold mb-1">Phone Number</label>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={`w-full h-10 px-3 rounded-lg border font-mono ${inputCls}`}
        />
      </div>
      <div>
        <label className="block font-semibold mb-1">Preferred Branch</label>
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}
        >
          <option value="online">Online Campus</option>
          {(siteSettings?.campuses || [])
            .filter((c) => c.active !== false && !c.suspended)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'bn' ? c.nameBn : c.nameEn}
              </option>
            ))}
        </select>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
        <div>
          <label className="block font-semibold mb-1">
            {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড (পাসওয়ার্ড বদলাতে)' : 'Current Password (to change)'}
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••••••"
            className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">
            {lang === 'bn' ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)' : 'New Password (optional)'}
          </label>
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min 6 characters"
            className={`w-full h-10 px-3 rounded-lg border ${inputCls}`}
          />
        </div>
      </div>
      {profileError && (
        <p className="text-rose-400 font-semibold">{profileError}</p>
      )}
      {profileNotice && (
        <p className="text-emerald-400 font-semibold inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{profileNotice}</span>
        </p>
      )}
      <button
        type="submit"
        disabled={savingProfile}
        className="px-5 py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Save className="w-4 h-4" />
        <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
      </button>
    </form>
  );
}

export function MyLearningView(props: MyLearningViewProps) {
  const [activeTab, setActiveTab] = useState<StudentTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');

  if (!props.user) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <BookOpen className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">
            {props.lang === 'bn' ? 'স্টুডেন্ট ড্যাশবোর্ডে সাইন-ইন করুন' : 'Sign In to Student Portal'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
            {props.lang === 'bn'
              ? 'আপনার এনরোলকৃত কোর্স, পরীক্ষা, উপস্থিতি ও সার্টিফিকেট দেখতে সাইন-ইন করুন।'
              : 'Access enrolled courses, timed exams, live classes, and verified certificates.'}
          </p>
          <button
            type="button"
            onClick={props.onSignIn}
            className="mt-6 px-5 py-2.5 bg-[#1CAB55] hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {props.lang === 'bn' ? 'সাইন-ইন করুন' : 'Sign In'}
          </button>
        </div>
      </section>
    );
  }

  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: props.lang === 'bn' ? 'স্টুডেন্ট ওয়ার্কস্পেস' : 'Student Workspace',
      items: [
        { id: 'overview', label: props.lang === 'bn' ? 'ড্যাশবোর্ড' : 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'courses', label: props.lang === 'bn' ? 'আমার কোর্স' : 'My Courses', icon: <BookOpen className="w-4 h-4" />, badge: props.enrollments.length },
        { id: 'exams', label: props.lang === 'bn' ? 'পরীক্ষা ও গ্রেড' : 'Exams & Grades', icon: <ClipboardCheck className="w-4 h-4" />, badge: props.examAttempts.length },
        { id: 'attendance', label: props.lang === 'bn' ? 'উপস্থিতি' : 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
        { id: 'payments', label: props.lang === 'bn' ? 'পেমেন্ট রসিদ' : 'Payments', icon: <CreditCard className="w-4 h-4" /> },
        { id: 'certificates', label: props.lang === 'bn' ? 'সার্টিফিকেট' : 'Certificates', icon: <Award className="w-4 h-4" />, badge: props.certificates.length },
        { id: 'notifications', label: props.lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications', icon: <Bell className="w-4 h-4" /> },
        { id: 'profile', label: props.lang === 'bn' ? 'প্রোফাইল' : 'Profile', icon: <User className="w-4 h-4" /> },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={props.user.role}
      roleTitle={props.lang === 'bn' ? 'স্টুডেন্ট প্যানেল' : 'Student Panel'}
      roleSubtitle={props.user.email}
      user={props.user}
      userDisplayName={props.user.displayName}
      userAvatarUrl={props.user.avatarUrl}
      brandName={props.siteSettings?.brandName}
      logoUrl={props.siteSettings?.seoMeta?.logoUrl}
      lang={props.lang}
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as StudentTab)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={props.notifications}
      seenNotificationIds={props.seenNotificationIds}
      onMarkNotificationSeen={props.onMarkNotificationSeen}
      onMarkAllNotificationsSeen={props.onMarkAllNotificationsSeen}
      onNavigateView={props.onNavigateView}
      onVisitWebsite={props.onExploreCourses}
      onProfileUpdated={props.onProfileUpdated}
    >
      <StudentTabContent
        {...props}
        user={props.user}
        tab={activeTab}
        searchQuery={searchQuery}
      />
    </PortalWorkspaceShell>
  );
}
