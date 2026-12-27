import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  LayoutDashboard,
  Mail,
  Radio,
  Printer,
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
  LiveClass,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { SupportTicketsPanel } from './SupportTicketsPanel';
import { ImagePickerField } from './ImagePickerField';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';
import { downloadPaymentReceipt, getPaymentReceiptBranding, printPaymentReceipt } from '../utils/paymentReceipt';
import { resolveCdnImageUrl } from '../utils/lmsLogic';
import { getCurrentStudyStreak, getUpcomingEligibleLiveClasses } from '../utils/studentDashboard';

interface MyLearningViewProps {
  user: UserProfile | null;
  courses: Course[];
  enrollments: Enrollment[];
  certificates: Certificate[];
  paymentTransactions: PaymentTransaction[];
  attendanceRecords: AttendanceRecord[];
  examAttempts: ExamAttempt[];
  assignmentSubmissions: AssignmentSubmission[];
  liveClasses: LiveClass[];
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
  | 'support'
  | 'certificates'
  | 'notifications'
  | 'communications'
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
  liveClasses,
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
  const [communicationConsent, setCommunicationConsent] = useState<{ sms: boolean; email: boolean }>({ sms: false, email: false });
  const [initialCommunicationConsent, setInitialCommunicationConsent] = useState<{ sms: boolean; email: boolean }>({ sms: false, email: false });
  const [consentLoading, setConsentLoading] = useState(true);
  const [consentSaving, setConsentSaving] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [consentNotice, setConsentNotice] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    apiClient.getStudentCommunicationConsents()
      .then((result) => {
        if (active) {
          const loadedConsent = {
            sms: result.consents.sms.status === 'granted',
            email: result.consents.email.status === 'granted',
          };
          setCommunicationConsent(loadedConsent);
          setInitialCommunicationConsent(loadedConsent);
        }
      })
      .catch((error) => {
        if (active) setConsentError(error instanceof Error ? error.message : 'Unable to load communication preferences.');
      })
      .finally(() => { if (active) setConsentLoading(false); });
    return () => { active = false; };
  }, [user.uid]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const upcomingLiveClasses = useMemo(
    () => getUpcomingEligibleLiveClasses(liveClasses, enrollments, now),
    [liveClasses, enrollments, now]
  );
  const currentStreak = useMemo(
    () => getCurrentStudyStreak(attendanceRecords, new Date(now)),
    [attendanceRecords, now]
  );
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'all' | 'present' | 'late' | 'absent' | 'excused'>('all');
  const [attendanceModeFilter, setAttendanceModeFilter] = useState<'all' | 'online' | 'offline' | 'hybrid'>('all');
  const [attendanceDateFrom, setAttendanceDateFrom] = useState('');
  const [attendanceDateTo, setAttendanceDateTo] = useState('');
  const attendanceStats = useMemo(() => {
    const present = attendanceRecords.filter((item) => item.status === 'present').length;
    const late = attendanceRecords.filter((item) => item.status === 'late').length;
    const absent = attendanceRecords.filter((item) => item.status === 'absent').length;
    const excused = attendanceRecords.filter((item) => item.status === 'excused').length;
    const total = attendanceRecords.length;
    const eligible = Math.max(0, total - excused);
    return { total, present, late, absent, excused, rate: eligible ? Math.round(((present + late) / eligible) * 100) : 0 };
  }, [attendanceRecords]);
  const filteredAttendanceRecords = useMemo(() => attendanceRecords.filter((item) => {
    if (attendanceStatusFilter !== 'all' && item.status !== attendanceStatusFilter) return false;
    if (attendanceModeFilter !== 'all' && item.mode !== attendanceModeFilter) return false;
    if (attendanceDateFrom && item.sessionDate < attendanceDateFrom) return false;
    if (attendanceDateTo && item.sessionDate > attendanceDateTo) return false;
    return true;
  }), [attendanceRecords, attendanceStatusFilter, attendanceModeFilter, attendanceDateFrom, attendanceDateTo]);

  const avgProgress = enrollments.length
    ? Math.round(enrollments.reduce((s, e) => s + e.progressPercent, 0) / enrollments.length)
    : 0;

  const filteredEnrollments = enrollments.filter((enr) => {
    if (!q) return true;
    const c = courseMap.get(enr.courseId);
    return Boolean(c?.title.toLowerCase().includes(q) || c?.category.toLowerCase().includes(q));
  });

  const recommendedCourses = useMemo(() => {
    const enrolledCourseIds = new Set(enrollments.map((enrollment) => enrollment.courseId));
    return courses
      .filter((course) => course.published && !course.trashed && !enrolledCourseIds.has(course.id))
      .sort((a, b) =>
        Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
        (b.enrolledCount || 0) - (a.enrolledCount || 0)
      )
      .slice(0, 3);
  }, [courses, enrollments]);

  const handleSaveCommunicationConsent = async () => {
    setConsentSaving(true);
    setConsentError(null);
    setConsentNotice(null);
    let savedConsent = { ...initialCommunicationConsent };
    const changedChannels = (['sms', 'email'] as const).filter(
      (channel) => communicationConsent[channel] !== initialCommunicationConsent[channel]
    );
    try {
      if (changedChannels.length === 0) {
        setConsentNotice(lang === 'bn'
          ? 'কোনো পরিবর্তন নেই। আপনার আগের অনুমতিগুলো অপরিবর্তিত আছে।'
          : 'No changes to save. Your existing permissions remain unchanged.');
        return;
      }
      for (const channel of changedChannels) {
        await apiClient.updateStudentCommunicationConsent({
          channel,
          consentStatus: communicationConsent[channel] ? 'granted' : 'revoked',
          confirmed: true,
        });
        savedConsent = { ...savedConsent, [channel]: communicationConsent[channel] };
        setInitialCommunicationConsent(savedConsent);
      }
      setConsentNotice(lang === 'bn'
        ? 'আপনার পরিবর্তিত যোগাযোগের পছন্দ সংরক্ষণ করা হয়েছে।'
        : 'Your changed communication preferences have been saved.');
    } catch (error) {
      setInitialCommunicationConsent(savedConsent);
      setConsentError(error instanceof Error ? error.message : 'Unable to save communication preferences.');
    } finally {
      setConsentSaving(false);
    }
  };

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
                      <p className="break-words [overflow-wrap:anywhere] text-sm font-bold">{course.title}</p>
                      <p className={`text-xs ${mutedText}`}>
                        {enr.status.toUpperCase()} · {enr.progressPercent}% Complete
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

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className={`rounded-2xl p-5 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-extrabold">{lang === 'bn' ? 'আপনার জন্য আগামী লাইভ ক্লাস' : 'Your Upcoming Live Classes'}</h2>
              <button type="button" onClick={() => onNavigateView('live-classes')} className="text-[11px] font-bold text-cyan-300">
                {lang === 'bn' ? 'সব ক্লাস' : 'All classes'} →
              </button>
            </div>
            {upcomingLiveClasses.length ? upcomingLiveClasses.map((item) => {
              const mins = Math.max(0, Math.floor((Date.parse(item.scheduledIso) - now) / 60000));
              return (
                <div key={item.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-3 ${subPanelCls}`}>
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{item.title}</p>
                    <p className={`mt-1 text-[10px] ${mutedText}`}>{item.instructorName} · {item.scheduledAtLabel}</p>
                    <p className="mt-1 text-[10px] font-bold text-amber-300">
                      {mins < 60
                        ? (lang === 'bn' ? `${toLocalizedDigits(mins, lang)} মিনিট বাকি` : `${mins} min remaining`)
                        : (lang === 'bn' ? `${toLocalizedDigits(Math.floor(mins / 60), lang)} ঘণ্টা বাকি` : `${Math.floor(mins / 60)}h remaining`)}
                    </p>
                  </div>
                  <button type="button" onClick={() => onNavigateView('live-classes')} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[10px] font-bold text-white">
                    <Radio className="h-3 w-3" />{lang === 'bn' ? 'লাইভ ক্লাসে যান' : 'Join Live'}
                  </button>
                </div>
              );
            }) : <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'আপনার ভর্তি করা কোর্সে এখন কোনো নির্ধারিত লাইভ ক্লাস নেই।' : 'No upcoming live classes are available for your enrolled courses.'}</p>}
          </section>

          <section className={`rounded-2xl p-5 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-extrabold">{lang === 'bn' ? 'সাপ্তাহিক পড়াশোনার অগ্রগতি' : 'Weekly Study Progress'}</h2>
              <span className="text-xs font-bold text-orange-300">{toLocalizedDigits(currentStreak, lang)} {lang === 'bn' ? 'দিনের স্ট্রিক' : 'day streak'}</span>
            </div>
            <p className={`text-xs ${mutedText}`}>
              {lang === 'bn' ? 'উপস্থিতির রেকর্ড থেকে আপনার ধারাবাহিক পড়াশোনার দিন গণনা করা হয়েছে।' : 'Your current study streak is calculated from recorded attendance.'}
            </p>
          </section>
        </div>

        {recommendedCourses.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">{lang === 'bn' ? 'আপনার জন্য জনপ্রিয় কোর্স' : 'Recommended Courses'}</h2>
              <button type="button" onClick={onExploreCourses} className="text-xs font-bold text-cyan-300">
                {lang === 'bn' ? 'সব কোর্স দেখুন' : 'Browse all'} →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {recommendedCourses.map((course) => (
                <article key={course.id} className={`overflow-hidden rounded-xl ${panelCls}`}>
                  <img src={resolveCdnImageUrl(course.thumbnailUrl, cdnBaseUrl)} alt={course.title} className="aspect-video w-full object-cover" />
                  <div className="space-y-2 p-3">
                    <h3 className="text-xs font-bold">{lang === 'bn' ? course.titleBn || course.title : course.title}</h3>
                    <p className={`text-[10px] ${mutedText}`}>{course.instructorName}</p>
                    <button type="button" onClick={onExploreCourses} className="w-full rounded-lg bg-gradient-to-r from-orange-500 to-amber-400 px-3 py-2 text-[10px] font-extrabold text-slate-950">
                      {lang === 'bn' ? 'কোর্সের বিস্তারিত' : 'View Course'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (tab === 'support') return <SupportTicketsPanel mode="student" lang={lang} />;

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
            return (
              <div key={enr.id} className={`rounded-2xl overflow-hidden flex flex-col justify-between ${subPanelCls}`}>
                <img
                  src={resolveCdnImageUrl(course.thumbnailUrl, cdnBaseUrl)}
                  alt={course.title}
                  className="w-full aspect-[16/9] object-cover"
                />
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
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">{lang === 'bn' ? 'উপস্থিতির ইতিহাস' : 'Online & Campus Attendance Logs'}</h2>
            <p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'উপস্থিতি, দেরি ও অনুপস্থিতির পরিসংখ্যান এবং ফিল্টার' : 'Attendance, late and absence statistics with filters'}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${subPanelCls}`}>{toLocalizedDigits(filteredAttendanceRecords.length, lang)} / {toLocalizedDigits(attendanceStats.total, lang)}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className={`text-[11px] ${mutedText}`}>{lang === 'bn' ? 'মোট রেকর্ড' : 'Total records'}</p><p className="mt-1 text-xl font-black">{toLocalizedDigits(attendanceStats.total, lang)}</p></div>
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className="text-[11px] text-emerald-400">{lang === 'bn' ? 'উপস্থিত' : 'Present'}</p><p className="mt-1 text-xl font-black text-emerald-400">{toLocalizedDigits(attendanceStats.present, lang)}</p></div>
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className="text-[11px] text-amber-400">{lang === 'bn' ? 'দেরি' : 'Late'}</p><p className="mt-1 text-xl font-black text-amber-400">{toLocalizedDigits(attendanceStats.late, lang)}</p></div>
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className="text-[11px] text-rose-400">{lang === 'bn' ? 'অনুপস্থিত' : 'Absent'}</p><p className="mt-1 text-xl font-black text-rose-400">{toLocalizedDigits(attendanceStats.absent, lang)}</p></div>
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className="text-[11px] text-sky-400">{lang === 'bn' ? 'এক্সকিউজড / ছুটি' : 'Excused'}</p><p className="mt-1 text-xl font-black text-sky-400">{toLocalizedDigits(attendanceStats.excused, lang)}</p></div>
          <div className={`rounded-xl p-3 ${subPanelCls}`}><p className={`text-[11px] ${mutedText}`}>{lang === 'bn' ? 'উপস্থিতির হার' : 'Attendance rate'}</p><p className="mt-1 text-xl font-black text-cyan-400">{toLocalizedDigits(attendanceStats.rate, lang)}%</p></div>
        </div>
        <div className="grid gap-3 rounded-xl border border-white/10 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-[11px] font-semibold">{lang === 'bn' ? 'অবস্থা' : 'Status'}
            <select value={attendanceStatusFilter} onChange={(event) => setAttendanceStatusFilter(event.target.value as typeof attendanceStatusFilter)} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`}>
              <option value="all">{lang === 'bn' ? 'সব অবস্থা' : 'All statuses'}</option>
              <option value="present">{lang === 'bn' ? 'উপস্থিত' : 'Present'}</option>
              <option value="late">{lang === 'bn' ? 'দেরি' : 'Late'}</option>
              <option value="absent">{lang === 'bn' ? 'অনুপস্থিত' : 'Absent'}</option>
              <option value="excused">{lang === 'bn' ? 'এক্সকিউজড / ছুটি' : 'Excused'}</option>
            </select>
          </label>
          <label className="grid gap-1 text-[11px] font-semibold">{lang === 'bn' ? 'ক্লাসের ধরন' : 'Class mode'}
            <select value={attendanceModeFilter} onChange={(event) => setAttendanceModeFilter(event.target.value as typeof attendanceModeFilter)} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`}>
              <option value="all">{lang === 'bn' ? 'সব ধরন' : 'All modes'}</option>
              <option value="online">{lang === 'bn' ? 'অনলাইন' : 'Online'}</option>
              <option value="offline">{lang === 'bn' ? 'অফলাইন' : 'Offline'}</option>
              <option value="hybrid">{lang === 'bn' ? 'হাইব্রিড' : 'Hybrid'}</option>
            </select>
          </label>
          <label className="grid gap-1 text-[11px] font-semibold">{lang === 'bn' ? 'শুরুর তারিখ' : 'From date'}
            <input type="date" value={attendanceDateFrom} max={attendanceDateTo || undefined} onChange={(event) => setAttendanceDateFrom(event.target.value)} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`} />
          </label>
          <label className="grid gap-1 text-[11px] font-semibold">{lang === 'bn' ? 'শেষের তারিখ' : 'To date'}
            <input type="date" value={attendanceDateTo} min={attendanceDateFrom || undefined} onChange={(event) => setAttendanceDateTo(event.target.value)} className={`h-9 rounded-lg border px-2 text-xs ${inputCls}`} />
          </label>
        </div>
        {(attendanceStatusFilter !== 'all' || attendanceModeFilter !== 'all' || attendanceDateFrom || attendanceDateTo) && <button type="button" onClick={() => { setAttendanceStatusFilter('all'); setAttendanceModeFilter('all'); setAttendanceDateFrom(''); setAttendanceDateTo(''); }} className="rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-bold text-cyan-300">{lang === 'bn' ? 'ফিল্টার রিসেট' : 'Reset filters'}</button>}
        {attendanceStats.total > 0 && filteredAttendanceRecords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">{lang === 'bn' ? 'কোর্স / সেশন' : 'Course / Session'}</th>
                  <th className="py-2 pr-4">{lang === 'bn' ? 'শাখা' : 'Branch'}</th>
                  <th className="py-2 pr-4">{lang === 'bn' ? 'মোড' : 'Mode'}</th>
                  <th className="py-2 pr-4">{lang === 'bn' ? 'তারিখ' : 'Date'}</th>
                  <th className="py-2">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredAttendanceRecords.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-4 font-semibold">{a.courseTitle}</td>
                    <td className="py-2.5 pr-4">{a.branchName || '—'}</td>
                    <td className="py-2.5 pr-4 uppercase font-mono">{a.mode}</td>
                    <td className="py-2.5 pr-4 font-mono">{a.sessionDate}</td>
                    <td className={`py-2.5 font-bold uppercase ${a.status === 'present' ? 'text-emerald-400' : a.status === 'late' ? 'text-amber-400' : a.status === 'absent' ? 'text-rose-400' : 'text-slate-400'}`}>{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={`rounded-xl border border-dashed border-white/15 px-5 py-10 text-center ${mutedText}`} role="status">
            <CalendarCheck className="mx-auto mb-3 h-8 w-8 opacity-60" aria-hidden="true" />
            <p className="font-semibold">
              {attendanceStats.total === 0
                ? (lang === 'bn' ? 'এখনো কোনো উপস্থিতির রেকর্ড পাওয়া যায়নি' : 'No attendance records yet')
                : (lang === 'bn' ? 'এই ফিল্টারে কোনো রেকর্ড পাওয়া যায়নি' : 'No attendance records match these filters')}
            </p>
            <p className="mt-1 text-xs">
              {attendanceStats.total === 0
                ? (lang === 'bn' ? 'শিক্ষক বা শাখা ব্যবস্থাপক উপস্থিতি নথিভুক্ত করলে এখানে দেখা যাবে।' : 'Your attendance will appear here after your teacher or branch manager records it.')
                : (lang === 'bn' ? 'ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।' : 'Change the filters and try again.')}
            </p>
          </div>
        )}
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
              <div className="flex flex-col items-end gap-2">
                <p className="font-mono font-extrabold text-sm">{formatLocalizedBdt(tx.amountBdt, lang)}</p>
                <span className={`text-[11px] font-bold uppercase ${tx.status === 'verified' ? 'text-emerald-400' : tx.status === 'pending' ? 'text-amber-400' : 'text-rose-400'}`}>{tx.status}</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <button type="button" onClick={() => printPaymentReceipt(tx, getPaymentReceiptBranding(tx, siteSettings))} className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-bold text-sky-400 hover:bg-sky-500/10">
                    <Printer className="h-3.5 w-3.5" />{lang === 'bn' ? 'প্রিন্ট / PDF সংরক্ষণ' : 'Print / Save PDF'}
                  </button>
                  <button type="button" onClick={() => downloadPaymentReceipt(tx, getPaymentReceiptBranding(tx, siteSettings))} className="inline-flex items-center gap-1 rounded-lg border border-orange-400/30 px-2.5 py-1.5 text-[11px] font-bold text-orange-400 hover:bg-orange-500/10">
                    <Download className="h-3.5 w-3.5" />{lang === 'bn' ? 'HTML ডাউনলোড' : 'Download HTML'}
                  </button>
                </div>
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

  if (tab === 'communications') {
    return (
      <section className={`rounded-2xl p-6 max-w-2xl space-y-5 ${panelCls}`}>
        <div>
          <h2 className="text-base font-extrabold">{lang === 'bn' ? 'যোগাযোগের অনুমতি' : 'Communication Preferences'}</h2>
          <p className={`mt-2 text-xs ${mutedText}`}>
            {lang === 'bn'
              ? 'প্রচারমূলক SMS ও Email পেতে আলাদাভাবে অনুমতি দিন। যেকোনো সময় অনুমতি প্রত্যাহার করতে পারবেন।'
              : 'Choose separately whether Alom’s English Center may send you promotional SMS and email. You can withdraw either permission at any time.'}
          </p>
        </div>
        {consentLoading ? <p className={`text-xs ${mutedText}`}>{lang === 'bn' ? 'পছন্দ লোড হচ্ছে…' : 'Loading preferences…'}</p> : (
          <div className="space-y-3">
            {(['sms', 'email'] as const).map((channel) => (
              <label key={channel} className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${subPanelCls}`}>
                <input
                  type="checkbox"
                  checked={communicationConsent[channel]}
                  onChange={(event) => setCommunicationConsent((current) => ({ ...current, [channel]: event.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{channel === 'sms' ? 'Promotional SMS' : 'Promotional Email'}</span>
                  <span className={`mt-1 block text-xs ${mutedText}`}>
                    {channel === 'sms'
                      ? (lang === 'bn' ? 'কোর্স, ভর্তি ও অফারের SMS' : 'Course, admission and offer updates by SMS.')
                      : (lang === 'bn' ? 'কোর্স, ভর্তি ও অফারের Email' : 'Course, admission and offer updates by email.')}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
        <p className={`text-[11px] ${mutedText}`}>
          {lang === 'bn'
            ? 'চেকবক্স নির্বাচন করে সংরক্ষণ চাপলে আপনার পছন্দ কার্যকর হবে। অনুমতি না দেওয়া থাকলে প্রচারমূলক বার্তা পাঠানো যাবে না।'
            : 'Your choices take effect only after you save. Promotional messages must not be sent where permission has not been granted.'}
        </p>
        {consentError && <p role="alert" className="text-xs font-semibold text-rose-400">{consentError}</p>}
        {consentNotice && <p role="status" className="text-xs font-semibold text-emerald-400">{consentNotice}</p>}
        <button type="button" onClick={handleSaveCommunicationConsent} disabled={consentLoading || consentSaving} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50">
          {consentSaving ? (lang === 'bn' ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (lang === 'bn' ? 'পছন্দ সংরক্ষণ করুন' : 'Save Preferences')}
        </button>
      </section>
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
          {(siteSettings?.campuses || []).map((c) => (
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
        { id: 'support', label: props.lang === 'bn' ? 'সাপোর্ট টিকিট' : 'Support Tickets', icon: <Bell className="w-4 h-4" /> },
        { id: 'certificates', label: props.lang === 'bn' ? 'সার্টিফিকেট' : 'Certificates', icon: <Award className="w-4 h-4" />, badge: props.certificates.length },
        { id: 'notifications', label: props.lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications', icon: <Bell className="w-4 h-4" /> },
        { id: 'communications', label: props.lang === 'bn' ? 'যোগাযোগের অনুমতি' : 'Communication Preferences', icon: <Mail className="w-4 h-4" /> },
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
      glassSettings={props.siteSettings?.themeColors}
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
