import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Pencil,
  Plus,
  Radio,
  ShieldCheck,
  Trash2,
  Video,
  Play,
  FileText,
  CalendarDays,
  Clock3,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  Course,
  CourseBatch,
  CourseCategory,
  CourseLevel,
  Exam,
  QuestionBankItem,
  Lesson,
  LiveClass,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { downloadAttendanceCsv } from '../utils/attendanceCsv';
import { WebLiveClassroom } from './WebLiveClassroom';
import { WebLiveKitClassroom } from './WebLiveKitClassroom';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { COURSE_CATEGORIES, isSafeNavigationUrl, sanitizeSlug } from '../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { getDhakaDateKey } from '../utils/dhakaDate';
import { getTeacherAttendanceDaySummary, type TeacherAttendanceDailySummary } from '../utils/teacherAttendanceSummary';
import { confirmAction } from '../utils/confirmDialog';

interface TeacherPanelViewProps {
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

type TeacherTab = 'overview' | 'courses' | 'lessons' | 'live' | 'exams' | 'question-bank' | 'assignments' | 'attendance' | 'verification';

function TeacherTabContent({
  tab,
  searchQuery,
  user,
  courses,
  batches,
  liveClasses,
  exams,
  assignments,
  submissions,
  attendance,
  attendanceSummaryByDate,
  onReload,
  onSelectTab,
  lang,
}: {
  tab: TeacherTab;
  searchQuery: string;
  user: UserProfile;
  courses: Course[];
  batches: CourseBatch[];
  liveClasses: LiveClass[];
  exams: Exam[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  attendance: AttendanceRecord[];
  attendanceSummaryByDate: TeacherAttendanceDailySummary[];
  onReload: () => Promise<void>;
  onSelectTab: (tab: TeacherTab) => void;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, inputCls, mutedText, heroBannerCls, heroSubCls } =
    usePortalTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [verificationUrl, setVerificationUrl] = useState(user.teacherDocumentUrl || '');
  const [verificationStatus, setVerificationStatus] = useState(user.teacherVerificationStatus || 'not_submitted');
  const [verificationBusy, setVerificationBusy] = useState(false);
  useEffect(() => {
    setVerificationUrl(user.teacherDocumentUrl || '');
    setVerificationStatus(user.teacherVerificationStatus || 'not_submitted');
  }, [user.teacherDocumentUrl, user.teacherVerificationStatus]);
  const [activeLiveRoom, setActiveLiveRoom] = useState<LiveClass | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClockNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const [editingLiveClass, setEditingLiveClass] = useState<LiveClass | null>(null);
  const q = searchQuery.trim().toLowerCase();
  const dateKey = (value: string | number) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : getDhakaDateKey(d); };
  const todayKey = dateKey(clockNow);
  const todayLiveClasses = liveClasses.filter((item) => item.active && !item.trashed && dateKey(item.scheduledIso) === todayKey).sort((a,b) => Date.parse(a.scheduledIso)-Date.parse(b.scheduledIso));
  const todayAttendance = attendance.filter((item) => dateKey(item.sessionDate) === todayKey);
  const todayAttendanceSummary = getTeacherAttendanceDaySummary(attendanceSummaryByDate, todayKey, dateKey);
  const pendingScripts = submissions.filter((item) => item.status === 'submitted');
  const weeklyAttendance = Array.from({length:7},(_,index) => { const d = new Date(clockNow); d.setDate(d.getDate()-(6-index)); const key = dateKey(d.getTime()); const summary = getTeacherAttendanceDaySummary(attendanceSummaryByDate, key, dateKey); return { key, label: d.toLocaleDateString('en-US',{weekday:'short'}), count: summary.total }; });
  const weeklyMax = Math.max(1,...weeklyAttendance.map((item) => item.count));
  const teacherCourses = courses.filter((course) => !course.trashed).slice(0,8);

  // Course creation
  const [courseDraft, setCourseDraft] = useState({
    title: '',
    subtitle: '',
    category: 'IELTS' as CourseCategory,
    level: 'Intermediate' as CourseLevel,
    priceBdt: 2500,
    durationLabel: '12 Weeks',
  });

  // Lesson studio
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonForm, setLessonForm] = useState<{
    title: string;
    moduleTitle: string;
    durationMinutes: number;
    videoUrl: string;
    notesMarkdown: string;
    attachmentUrl: string;
    thumbnailUrl: string;
    isFreePreview: boolean;
    published: boolean;
    quizQuestions: Array<{
      id: string;
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }>;
  }>({
    title: '',
    moduleTitle: 'Module 1: Core Lessons',
    durationMinutes: 25,
    videoUrl: '',
    notesMarkdown: '',
    attachmentUrl: '',
    thumbnailUrl: '',
    isFreePreview: false,
    published: true,
    quizQuestions: [],
  });

  // Live class
  const [liveForm, setLiveForm] = useState({
    title: '',
    track: 'IELTS',
    branchName: 'Online Studio',
    scheduledAtLabel: 'Friday · 8:00 PM',
    scheduledIso: new Date(Date.now() + 24 * 60 * 60 * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
    durationMinutes: 60,
    seatsTotal: 6,
    classMode: 'p2p' as 'external' | 'p2p' | 'livekit',
    courseId: courses[0]?.id || '',
    batchId: '',
    meetingLink: '',
  });

  // Exam & Question bank
  const [examForm, setExamForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    examType: 'practice' as 'practice' | 'module_test' | 'model_test' | 'previous_question',
    moduleNumber: 1,
    topicName: '',
    sourceLabel: '',
    durationMinutes: 20,
    passMarkPercent: 60,
    qPrompt: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
    explanation: '',
  });
  const [addQTargetId, setAddQTargetId] = useState(exams[0]?.id || '');
  const [addQForm, setAddQForm] = useState({
    prompt: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
  });
  const [bankCourseId, setBankCourseId] = useState(courses[0]?.id || '');
  const [questionBankItems, setQuestionBankItems] = useState<QuestionBankItem[]>([]);
  const [selectedBankQuestionIds, setSelectedBankQuestionIds] = useState<string[]>([]);
  const [questionBankLoading, setQuestionBankLoading] = useState(false);
  const [questionBankError, setQuestionBankError] = useState('');

  // Assignment & Grading
  const [asgForm, setAsgForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    instructions: '',
    dueDate: '2026-12-30',
    maxMarks: 100,
  });
  const [gradeInputs, setGradeInputs] = useState<Record<string, { grade: string; feedback: string }>>({});
  const [attendanceForm, setAttendanceForm] = useState({
    studentEmail: '',
    courseId: courses.find((course) => course.instructorId === user.uid)?.id || courses[0]?.id || '',
    sessionDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()),
    mode: 'online' as 'online' | 'offline' | 'hybrid',
    status: 'present' as 'present' | 'late' | 'absent' | 'excused',
  });
  const recordableCourses = user.role === 'admin'
    ? courses
    : courses.filter((course) => course.instructorId === user.uid);
  const currentAttendanceCourseId = recordableCourses.some((course) => course.id === attendanceForm.courseId)
    ? attendanceForm.courseId
    : recordableCourses[0]?.id || '';
  const [attendanceEntryMode, setAttendanceEntryMode] = useState<'single' | 'bulk'>('single');
  const [bulkAttendanceCourseId, setBulkAttendanceCourseId] = useState(currentAttendanceCourseId);
  const [bulkSessionDate, setBulkSessionDate] = useState(() => getDhakaDateKey());
  const [bulkAttendanceMode, setBulkAttendanceMode] = useState<'online' | 'offline' | 'hybrid'>('online');
  const [bulkAttendanceStatuses, setBulkAttendanceStatuses] = useState<Record<string, 'present' | 'late' | 'absent' | 'excused' | ''>>({});
  const [bulkAttendanceSaving, setBulkAttendanceSaving] = useState(false);
  const [attendanceOptions, setAttendanceOptions] = useState<{ students: Array<{ uid: string; email: string; displayName: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>({ students: [], page: 1, limit: 100, total: 0, totalPages: 1, hasMore: false });
  const [attendanceRosterSearch, setAttendanceRosterSearch] = useState('');
  const [attendanceRosterPage, setAttendanceRosterPage] = useState(1);
  const [attendanceOptionsLoading, setAttendanceOptionsLoading] = useState(false);
  const [attendanceOptionsError, setAttendanceOptionsError] = useState('');
  type TeacherAttendanceRow = Awaited<ReturnType<typeof apiClient.getBranchAttendance>>['attendance'][number];
  const attendanceRegisterRequestRef = useRef(0);
  const [attendanceRegister, setAttendanceRegister] = useState<{ attendance: TeacherAttendanceRow[]; page: number; limit: number; total: number; totalPages: number; hasMore: boolean; loading: boolean; error: string }>({
    attendance: [], page: 1, limit: 25, total: 0, totalPages: 1, hasMore: false, loading: false, error: '',
  });
  const [attendanceRegisterPage, setAttendanceRegisterPage] = useState(1);
  const [attendanceRegisterFilters, setAttendanceRegisterFilters] = useState({ search: '', status: 'all' as 'all' | 'present' | 'late' | 'absent' | 'excused', mode: 'all' as 'all' | 'online' | 'offline' | 'hybrid', fromDate: '', toDate: '' });
  const [editingAttendance, setEditingAttendance] = useState<{ id: string; sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused' } | null>(null);
  const [deleteAttendanceId, setDeleteAttendanceId] = useState('');
  const [attendanceMutationLoading, setAttendanceMutationLoading] = useState(false);
  const [attendanceExporting, setAttendanceExporting] = useState(false);
  const fetchAttendanceRegister = useCallback(async (page = attendanceRegisterPage) => {
    const requestId = ++attendanceRegisterRequestRef.current;
    setAttendanceRegister((current) => ({ ...current, loading: true, error: '' }));
    try {
      const result = await apiClient.getBranchAttendance({ ...attendanceRegisterFilters, page, limit: 25 });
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
  }, [attendanceRegisterPage, attendanceRegisterFilters]);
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
      await fetchAttendanceRegister();
      await onReload();
      setNotice('Attendance record updated.');
      setErrMsg(null);
    } catch (error) {
      setErrMsg(error instanceof Error ? error.message : 'Unable to update attendance.');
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
      await fetchAttendanceRegister();
      await onReload();
      setNotice('Attendance record deleted.');
      setErrMsg(null);
    } catch (error) {
      setErrMsg(error instanceof Error ? error.message : 'Unable to delete attendance.');
    } finally {
      setAttendanceMutationLoading(false);
    }
  };
  const exportAttendanceRegister = async () => {
    setAttendanceExporting(true);
    try {
      const all: TeacherAttendanceRow[] = [];
      let page = 1;
      let hasMore = true;
      while (hasMore && page <= 1000) {
        const result = await apiClient.getBranchAttendance({ ...attendanceRegisterFilters, page, limit: 100 });
        all.push(...result.attendance);
        hasMore = result.hasMore;
        page += 1;
      }
      if (!all.length) { setErrMsg('No attendance records match the selected filters.'); return; }
      downloadAttendanceCsv(all, 'teacher-attendance');
      setNotice('Attendance CSV export started.');
      setErrMsg(null);
    } catch (error) {
      setErrMsg(error instanceof Error ? error.message : 'Unable to export attendance.');
    } finally {
      setAttendanceExporting(false);
    }
  };
  useEffect(() => {
    if (tab !== 'attendance') return;
    let active = true;
    setAttendanceOptionsLoading(true);
    setAttendanceOptionsError('');
    apiClient.getBranchAttendanceOptions({ page: attendanceRosterPage, limit: 100, search: attendanceRosterSearch })
      .then((result) => { if (active) setAttendanceOptions(result); })
      .catch((error: unknown) => { if (active) setAttendanceOptionsError(error instanceof Error ? error.message : 'Attendance roster could not be loaded.'); })
      .finally(() => { if (active) setAttendanceOptionsLoading(false); });
    return () => { active = false; };
  }, [tab, user.uid, user.role, attendanceRosterPage, attendanceRosterSearch]);
  const eligibleAttendanceStudents = attendanceOptions.students.filter((student) => student.courses.some((course) => course.id === currentAttendanceCourseId));
  const bulkEligibleStudents = attendanceOptions.students.filter((student) => student.courses.some((course) => course.id === bulkAttendanceCourseId));
  useEffect(() => {
    if (!recordableCourses.some((course) => course.id === bulkAttendanceCourseId)) setBulkAttendanceCourseId(recordableCourses[0]?.id || '');
  }, [recordableCourses, bulkAttendanceCourseId]);
  useEffect(() => {
    setBulkAttendanceStatuses(Object.fromEntries(bulkEligibleStudents.map((student) => [student.uid, '' as const])));
  }, [attendanceOptions.students, bulkAttendanceCourseId]);

  const handleBulkRecordAttendance = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bulkSessionDate) || Number.isNaN(new Date(bulkSessionDate + 'T00:00:00.000Z').getTime())) {
      setErrMsg('Choose a valid attendance date.');
      return;
    }
    const selectedCourse = recordableCourses.find((course) => course.id === bulkAttendanceCourseId);
    if (!selectedCourse) { setErrMsg('Choose a course assigned to your teacher account.'); return; }
    const selected = bulkEligibleStudents.filter((student) => Boolean(bulkAttendanceStatuses[student.uid]));
    if (!selected.length) { setErrMsg('Select an attendance status for at least one student on this page.'); return; }
    setBulkAttendanceSaving(true);
    setNotice(null);
    setErrMsg(null);
    let saved = 0;
    const failedIds: string[] = [];
    const failedNames: string[] = [];
    try {
      for (let offset = 0; offset < selected.length; offset += 8) {
        const chunk = selected.slice(offset, offset + 8);
        const results = await Promise.allSettled(chunk.map((student) => apiClient.recordAttendance({
          studentEmail: student.email, courseTitle: selectedCourse.title, sessionDate: bulkSessionDate,
          mode: bulkAttendanceMode, status: bulkAttendanceStatuses[student.uid] as 'present' | 'late' | 'absent' | 'excused',
        })));
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') saved += 1;
          else { failedIds.push(chunk[index].uid); failedNames.push(chunk[index].displayName || chunk[index].email); }
        });
      }
      setBulkAttendanceStatuses((current) => Object.fromEntries(Object.entries(current).map(([uid, status]) => [
        uid, selected.some((student) => student.uid === uid) && !failedIds.includes(uid) ? '' : status,
      ])));
      if (saved) await onReload();
      if (failedIds.length) setErrMsg(`Saved ${saved}; failed for: ${failedNames.join(', ')}`);
      else setNotice(`Attendance saved for ${saved} students on this page.`);
    } catch (error) {
      setErrMsg(error instanceof Error ? error.message : 'Unable to save bulk attendance.');
    } finally {
      setBulkAttendanceSaving(false);
    }
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCourse = recordableCourses.find((course) => course.id === currentAttendanceCourseId);
    if (!selectedCourse) {
      setErrMsg('No assigned course is available for attendance marking.');
      return;
    }
    if (!eligibleAttendanceStudents.some((student) => student.email === attendanceForm.studentEmail)) {
      setErrMsg('Select an enrolled student from the list for this course.');
      return;
    }
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.recordAttendance({
        studentEmail: attendanceForm.studentEmail,
        courseTitle: selectedCourse.title,
        sessionDate: attendanceForm.sessionDate,
        mode: attendanceForm.mode,
        status: attendanceForm.status,
      });
      setAttendanceForm({ ...attendanceForm, studentEmail: '' });
      setNotice('Attendance saved. A repeated same-day entry updates the existing record.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to record attendance.');
    }
  };

  useEffect(() => {
    if (!selectedCourseId && courses[0]) setSelectedCourseId(courses[0].id);
  }, [courses, selectedCourseId]);

  useEffect(() => {
    if (!selectedCourseId) return;
    apiClient
      .getCourseLessons(selectedCourseId)
      .then((res) => setLessons(res.lessons))
      .catch(() => {});
  }, [selectedCourseId]);

  useEffect(() => {
    if (!liveForm.courseId && courses[0]) setLiveForm((current) => ({ ...current, courseId: courses[0].id }));
  }, [courses, liveForm.courseId]);

  useEffect(() => {
    if (liveForm.batchId && !batches.some((batch) => batch.id === liveForm.batchId && batch.courseId === liveForm.courseId && batch.active)) {
      setLiveForm((current) => ({ ...current, batchId: '' }));
    }
  }, [batches, liveForm.batchId, liveForm.courseId]);



  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrMsg(null);
    try {
      const slug = sanitizeSlug(courseDraft.title);
      await apiClient.saveTeacherCourse({
        id: slug,
        ...courseDraft,
        instructorName: user.displayName,
        published: true,
      });
      setCourseDraft({
        title: '',
        subtitle: '',
        category: 'IELTS',
        level: 'Intermediate',
        priceBdt: 2500,
        durationLabel: '12 Weeks',
      });
      setNotice('Course published!');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save course.');
    }
  };

  const resetLessonForm = () => {
    setEditingLessonId(null);
    setLessonForm({
      title: '',
      moduleTitle: 'Module 1: Core Lessons',
      durationMinutes: 25,
      videoUrl: '',
      notesMarkdown: '',
      attachmentUrl: '',
      thumbnailUrl: '',
      isFreePreview: false,
      published: true,
      quizQuestions: [],
    });
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setNotice(null);
    setErrMsg(null);
    const cleanedQuestions = lessonForm.quizQuestions
      .map((qq, idx) => ({
        id: qq.id || `q-${Date.now()}-${idx}`,
        question: qq.question.trim(),
        options: qq.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: Math.max(0, Number(qq.correctIndex || 0)),
        explanation: qq.explanation.trim(),
      }))
      .filter((qq) => qq.question && qq.options.length >= 2);
    try {
      if (editingLessonId) {
        await apiClient.updateTeacherLesson(editingLessonId, {
          ...lessonForm,
          quizQuestions: cleanedQuestions,
        });
        setNotice('Lesson updated successfully.');
      } else {
        await apiClient.addTeacherLesson(selectedCourseId, {
          ...lessonForm,
          quizQuestions: cleanedQuestions.length > 0 ? cleanedQuestions : undefined,
        });
        setNotice('Lesson uploaded to course syllabus.');
      }
      resetLessonForm();
      const refreshed = await apiClient.getCourseLessons(selectedCourseId);
      setLessons(refreshed.lessons);
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save lesson.');
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.deleteTeacherLesson(lessonId);
      if (editingLessonId === lessonId) resetLessonForm();
      const refreshed = await apiClient.getCourseLessons(selectedCourseId);
      setLessons(refreshed.lessons);
      setNotice('Lesson deleted.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to delete lesson.');
    }
  };

  const handleCreateLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrMsg(null);
    if (!liveForm.scheduledIso || !Number.isFinite(Date.parse(liveForm.scheduledIso)) || Date.parse(liveForm.scheduledIso) <= Date.now()) {
      setErrMsg('Please choose a future date and time for this class.');
      return;
    }
    try {
      const payload = {
        ...liveForm,
        scheduledIso: new Date(liveForm.scheduledIso).toISOString(),
        scheduledAtLabel: new Date(liveForm.scheduledIso).toLocaleString(),
        meetingLink: liveForm.classMode === 'external' ? liveForm.meetingLink : undefined,
        courseId: liveForm.classMode === 'p2p' || liveForm.classMode === 'livekit' ? liveForm.courseId : undefined,
        batchId: liveForm.classMode === 'p2p' || liveForm.classMode === 'livekit' ? liveForm.batchId : undefined,
        instructorName: user.displayName,
      };
      if (editingLiveClass) {
        await apiClient.updateLiveClass(editingLiveClass.id, payload);
        setNotice('Live class updated successfully.');
        setEditingLiveClass(null);
      } else {
        await apiClient.createLiveClass(payload);
        setNotice('Live session scheduled!');
      }
      setLiveForm({
        title: '', track: 'IELTS', branchName: 'Online Studio',
        scheduledAtLabel: '',
        scheduledIso: new Date(Date.now() + 24 * 60 * 60 * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
        durationMinutes: 60, seatsTotal: 6, classMode: 'p2p',
        courseId: courses[0]?.id || '', batchId: '', meetingLink: '',
      });
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save live session.');
    }
  };

  const handleDeleteLive = async (liveClass: LiveClass) => {
    if (!(await confirmAction('Delete ' + liveClass.title + '? Classes with bookings or classroom history cannot be deleted.', { title: 'Delete live class' }))) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.deleteLiveClass(liveClass.id);
      setNotice('Live class deleted.');
      if (editingLiveClass?.id === liveClass.id) setEditingLiveClass(null);
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to delete live class. Deactivate it first if required.');
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cId = examForm.courseId || courses[0]?.id;
    if (!cId) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.createExam({
        courseId: cId,
        title: examForm.title,
        examType: examForm.examType,
        moduleNumber: examForm.examType === 'module_test' || examForm.examType === 'practice' ? examForm.moduleNumber : null,
        topicName: examForm.topicName,
        sourceLabel: examForm.sourceLabel,
        durationMinutes: examForm.durationMinutes,
        passMarkPercent: examForm.passMarkPercent,
        questions: [
          {
            prompt: examForm.qPrompt,
            options: [examForm.optA, examForm.optB, examForm.optC, examForm.optD],
            correctIndex: examForm.correctIndex,
            explanation: examForm.explanation,
            marks: 1,
          },
        ],
      });
      setExamForm({ ...examForm, title: '', qPrompt: '', optA: '', optB: '', optC: '', optD: '' });
      setNotice('Exam & initial question created!');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create exam.');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = addQTargetId || exams[0]?.id;
    if (!targetId) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.addExamQuestion(targetId, {
        prompt: addQForm.prompt,
        options: [addQForm.optA, addQForm.optB, addQForm.optC, addQForm.optD],
        correctIndex: addQForm.correctIndex,
        marks: 1,
      });
      setAddQForm({ prompt: '', optA: '', optB: '', optC: '', optD: '', correctIndex: 0 });
      setNotice('Question added to exam question bank.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to append question.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!bankCourseId) {
      setQuestionBankItems([]);
      return;
    }
    setQuestionBankLoading(true);
    setQuestionBankError('');
    apiClient.getQuestionBank(bankCourseId)
      .then((items) => {
        if (!cancelled) {
          setQuestionBankItems(items);
          setSelectedBankQuestionIds((current) => current.filter((id) => items.some((item) => item.id === id)));
        }
      })
      .catch((err) => {
        if (!cancelled) setQuestionBankError(err instanceof Error ? err.message : 'Unable to load question bank.');
      })
      .finally(() => { if (!cancelled) setQuestionBankLoading(false); });
    return () => { cancelled = true; };
  }, [bankCourseId]);

  const handleSaveQuestionToBank = async () => {
    const options = [addQForm.optA, addQForm.optB, addQForm.optC, addQForm.optD];
    if (!bankCourseId || addQForm.prompt.trim().length < 3 || options.some((option) => !option.trim())) {
      setErrMsg('Choose a course and complete the question with all four options.');
      return;
    }
    setErrMsg(null);
    setNotice(null);
    try {
      await apiClient.createQuestionBankItem({
        courseId: bankCourseId,
        topicName: examForm.topicName,
        prompt: addQForm.prompt,
        options,
        correctIndex: addQForm.correctIndex,
        marks: 1,
      });
      setNotice('Question saved to the reusable course question bank.');
      setQuestionBankItems(await apiClient.getQuestionBank(bankCourseId));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save question to bank.');
    }
  };

  const handleImportBankQuestions = async () => {
    const target = addQTargetId || exams[0]?.id;
    if (!target || selectedBankQuestionIds.length === 0) {
      setErrMsg('Select an exam and at least one question from the bank.');
      return;
    }
    setErrMsg(null);
    setNotice(null);
    try {
      const result = await apiClient.addQuestionBankItemsToExam(target, selectedBankQuestionIds);
      setNotice(`${result.added} question(s) added to the selected exam.`);
      setSelectedBankQuestionIds([]);
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to import bank questions.');
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cId = asgForm.courseId || courses[0]?.id;
    if (!cId) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.createAssignment({ ...asgForm, courseId: cId });
      setAsgForm({ ...asgForm, title: '', instructions: '' });
      setNotice('Assignment created for students!');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create assignment.');
    }
  };

  const handleGrade = async (subId: string) => {
    const g = gradeInputs[subId];
    if (!g) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.gradeSubmission(subId, Number(g.grade || 0), g.feedback || '');
      setNotice('Submission graded!');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to grade submission.');
    }
  };

  const filteredCourses = courses.filter(
    (c) => !q || c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
  );
  const filteredLessons = lessons.filter(
    (l) => !q || l.title.toLowerCase().includes(q) || l.moduleTitle.toLowerCase().includes(q)
  );
  const filteredLive = liveClasses.filter(
    (lc) => !q || lc.title.toLowerCase().includes(q) || lc.track.toLowerCase().includes(q)
  );
  const filteredExams = exams.filter(
    (ex) => !q || ex.title.toLowerCase().includes(q) || ex.courseId.toLowerCase().includes(q)
  );
  const filteredSubmissions = submissions.filter(
    (s) =>
      !q ||
      s.studentName.toLowerCase().includes(q) ||
      s.studentEmail.toLowerCase().includes(q) ||
      s.submissionText.toLowerCase().includes(q)
  );
  if (activeLiveRoom) {
    const onClose = () => { setActiveLiveRoom(null); void onReload(); };
    if (activeLiveRoom.classMode === 'livekit') return <WebLiveKitClassroom liveClass={activeLiveRoom} userRole={user.role} canEnd onClose={onClose} />;
    return <WebLiveClassroom liveClass={activeLiveRoom} onClose={onClose} />;
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-3 text-xs font-bold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-4 py-3 text-xs font-bold text-rose-300">
          {errMsg}
        </div>
      )}

      {tab === 'verification' && (
        <section className={`rounded-2xl p-5 sm:p-6 space-y-4 ${panelCls}`}>
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
            <div>
              <h2 className="text-base font-extrabold">Teacher Identity Verification</h2>
              <p className={`text-xs ${mutedText}`}>Submit a secure, access-restricted HTTPS link to your teaching certificate or identity document.</p>
            </div>
          </div>
          <div className={`rounded-xl border p-3 text-xs ${subPanelCls}`}>
            <p className="font-bold">Current status: <span className="uppercase">{verificationStatus.replace('_', ' ')}</span></p>
            {user.teacherVerificationNote && <p className={`mt-1 ${mutedText}`}>Admin note: {user.teacherVerificationNote}</p>}
            {user.teacherVerifiedAt && <p className={`mt-1 ${mutedText}`}>Reviewed {new Date(user.teacherVerifiedAt).toLocaleString()}</p>}
          </div>
          <form className="space-y-3" onSubmit={async (event) => {
            event.preventDefault();
            setNotice(null); setErrMsg(null); setVerificationBusy(true);
            try {
              await apiClient.submitTeacherVerification(verificationUrl.trim());
              setVerificationStatus('pending');
              setNotice('Verification document link submitted. Your status is now pending review.');
              await onReload();
            } catch (err) { setErrMsg(err instanceof Error ? err.message : 'Unable to submit verification.'); }
            finally { setVerificationBusy(false); }
          }}>
            <label className="block text-xs font-bold">Private document link (HTTPS)</label>
            <input type="url" required value={verificationUrl} onChange={(event) => setVerificationUrl(event.target.value)} placeholder="https://secure-storage.example/your-document" className={`w-full h-11 px-3 rounded-xl border ${inputCls}`} />
            <p className={`text-[11px] ${mutedText}`}>Use a private link that only you and authorized AEC administrators can access. Do not submit a public link to sensitive identity documents.</p>
            <button type="submit" disabled={verificationBusy} className="px-5 py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold disabled:opacity-50">{verificationBusy ? 'Submitting…' : 'Submit for Verification'}</button>
          </form>
        </section>
      )}

      {tab === 'overview' && (
        <>
          <div className={`rounded-2xl p-6 ${heroBannerCls}`}>
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
              <div className="min-w-0"><p className="text-xs font-bold text-amber-300 uppercase tracking-widest">Teacher Studio</p>
                <h1 className="mt-1 text-2xl font-extrabold">{user.displayName} — Faculty Workspace</h1>
                <p className={`mt-1 text-xs ${heroSubCls}`}>Manage curriculum modules, video lessons, live classes, question banks, and assignments.</p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 xl:justify-end">
                <div className="rounded-xl border border-white/20 bg-slate-950/20 px-4 py-2.5 min-w-[190px]"><div className="flex items-center gap-2 text-cyan-200"><Clock3 className="h-4 w-4"/><span className="text-[10px] font-bold uppercase tracking-widest">Live date & time</span></div><p className="mt-1 text-xl font-black font-mono tabular-nums">{new Date(clockNow).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</p><p className="text-[10px] text-blue-100/80">{new Date(clockNow).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></div>
                <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>todayLiveClasses[0]?setActiveLiveRoom(todayLiveClasses[0]):onSelectTab('live')} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-2.5 text-[10px] font-extrabold text-white"><Play className="h-3.5 w-3.5"/>Go Live</button><button type="button" onClick={()=>onSelectTab('lessons')} className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-300 px-3 py-2.5 text-[10px] font-extrabold text-slate-950"><Plus className="h-3.5 w-3.5"/>Upload Lesson</button><button type="button" onClick={()=>onSelectTab('exams')} className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-[10px] font-extrabold text-white"><Plus className="h-3.5 w-3.5"/>Create Exam</button></div>
              </div>
            </div>
          </div>
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
              {[
                {label:'Active Courses',value:courses.filter((c)=>c.published&&!c.trashed).length,sub:'Published courses',icon:<BookOpen className="h-5 w-5"/>,tone:'emerald'},
                {label:'Scheduled Today',value:todayLiveClasses.length,sub:'Live sessions today',icon:<Radio className="h-5 w-5"/>,tone:'rose'},
                {label:'Running Exams',value:exams.filter((e)=>e.active).length,sub:'Active timed exams',icon:<HelpCircle className="h-5 w-5"/>,tone:'amber'},
                {label:'Scripts Left',value:pendingScripts.length,sub:'Submissions awaiting grades',icon:<ClipboardCheck className="h-5 w-5"/>,tone:'sky'},
              ].map((item)=><div key={item.label} className={`aec-teacher-kpi rounded-2xl p-4 ${panelCls}`}>
                <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-bold tracking-wide">{item.label}</span><span className={`aec-teacher-kpi-icon aec-teacher-${item.tone}`}>{item.icon}</span></div>
                <p className="mt-3 text-3xl font-black font-mono tabular-nums">{item.value}</p>
                <p className={`mt-1 text-[10px] ${mutedText}`}>{item.sub}</p>
              </div>)}
            </div>

          </div>
          <div className="aec-teacher-quick-actions flex flex-wrap gap-2">
            {[
              {label:'Upload Video / Note',icon:<FileText className="h-4 w-4"/>,tab:'lessons' as TeacherTab},
              {label:'Schedule Live',icon:<CalendarPlus className="h-4 w-4"/>,tab:'live' as TeacherTab},
              {label:'New Timed Exam',icon:<HelpCircle className="h-4 w-4"/>,tab:'exams' as TeacherTab},
              {label:'Create Assignment',icon:<ClipboardCheck className="h-4 w-4"/>,tab:'assignments' as TeacherTab},
              {label:'Mark Attendance',icon:<CalendarCheck className="h-4 w-4"/>,tab:'attendance' as TeacherTab},
            ].map((item)=><button key={item.tab} type="button" onClick={()=>onSelectTab(item.tab)} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-400/10 px-3 py-2.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-400/20"><Plus className="h-3.5 w-3.5"/>{item.icon}{item.label}</button>)}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className={`aec-teacher-widget rounded-2xl p-5 space-y-4 ${panelCls}`}>
              <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">Today's Live Classes</h2><p className={`mt-1 text-[10px] ${mutedText}`}>Schedule, enrolled seats and classroom access</p></div><button type="button" onClick={()=>onSelectTab('live')} className="text-[11px] font-bold text-cyan-300">All classes →</button></div>
              {todayLiveClasses.length ? <div className="space-y-2">{todayLiveClasses.slice(0,4).map((item)=><div key={item.id} className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl p-3 ${subPanelCls}`}><div className="rounded-xl bg-rose-500/15 p-2.5 text-rose-300"><Radio className="h-5 w-5"/></div><div className="min-w-0 flex-1"><p className="text-xs font-extrabold truncate">{item.title}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{new Date(item.scheduledIso).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})} · {item.instructorName}</p><p className={`text-[10px] ${mutedText}`}>{courses.find((c)=>c.id===item.courseId)?.title || item.track} · {item.seatsBooked} / {item.seatsTotal} enrolled</p><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold ${todayAttendance.some((a)=>a.courseId===item.courseId)?'bg-emerald-400/15 text-emerald-300':'bg-amber-400/15 text-amber-300'}`}>{todayAttendance.some((a)=>a.courseId===item.courseId)?'Attendance Marked':'Attendance Pending'}</span></div><button type="button" onClick={()=>setActiveLiveRoom(item)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-500 px-3 py-2 text-[10px] font-extrabold text-white"><Play className="h-3.5 w-3.5"/>Go Live</button></div>)}</div> : <div className={`rounded-xl border border-dashed border-white/15 p-6 text-center ${mutedText}`}><CalendarDays className="mx-auto h-6 w-6 mb-2 opacity-60"/><p className="text-xs font-bold">No live classes scheduled today</p><button type="button" onClick={()=>onSelectTab('live')} className="mt-3 text-[11px] font-bold text-cyan-300">+ Schedule a class</button></div>}
            </section>
            <section className={`aec-teacher-widget rounded-2xl p-5 space-y-4 ${panelCls}`}>
              <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">Grading Queue</h2><p className={`mt-1 text-[10px] ${mutedText}`}>Assignment submissions waiting for review</p></div><span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-300">{pendingScripts.length} pending</span></div>
              {pendingScripts.length ? <div className="space-y-2">{pendingScripts.slice(0,5).map((item)=><div key={item.id} className={`flex items-center gap-3 rounded-xl p-3 ${subPanelCls}`}><div className="rounded-lg bg-amber-400/15 p-2 text-amber-300"><ClipboardCheck className="h-4 w-4"/></div><div className="min-w-0 flex-1"><p className="text-xs font-bold truncate">{item.assignmentTitle || 'Assignment submission'}</p><p className={`text-[10px] ${mutedText}`}>{item.studentName || item.studentEmail || 'Student'} · {new Date(item.submittedAt).toLocaleDateString('en-GB')}</p></div><button type="button" onClick={()=>onSelectTab('assignments')} className="rounded-lg bg-amber-400 px-3 py-2 text-[10px] font-extrabold text-slate-950">Grade Now</button></div>)}</div> : <div className="rounded-xl border border-dashed border-emerald-400/25 bg-emerald-400/5 p-7 text-center"><CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400 mb-2"/><p className="text-sm font-extrabold text-emerald-300">All caught up!</p><p className={`mt-1 text-[10px] ${mutedText}`}>No assignment scripts are waiting for grading.</p></div>}
            </section>
            <section className={`aec-teacher-widget rounded-2xl p-5 space-y-4 ${panelCls}`}>
              <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">My Courses Quick Access</h2><p className={`mt-1 text-[10px] ${mutedText}`}>Your published course workspace</p></div><button type="button" onClick={()=>onSelectTab('courses')} className="text-[11px] font-bold text-cyan-300">Manage all →</button></div>
              {teacherCourses.length ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{teacherCourses.map((course)=><div key={course.id} className={`overflow-hidden rounded-xl border border-white/10 ${subPanelCls}`}><div className="h-24 bg-slate-900/60">{course.thumbnailUrl ? <img src={course.thumbnailUrl} alt="" className="h-full w-full object-cover"/> : <div className="h-full flex items-center justify-center text-cyan-300"><BookOpen className="h-7 w-7"/></div>}</div><div className="p-3"><p className="text-xs font-extrabold line-clamp-1">{course.title}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{course.enrolledCount || 0} students · {course.lessonCount || 0} lessons</p><div className="mt-3 flex gap-2"><button type="button" onClick={()=>{setSelectedCourseId(course.id);onSelectTab('lessons');}} className="flex-1 rounded-lg bg-cyan-500/15 px-2 py-2 text-[10px] font-bold text-cyan-200">+ Add Lesson</button><button type="button" onClick={()=>{setSelectedCourseId(course.id);onSelectTab('courses');}} className="flex-1 rounded-lg border border-white/10 px-2 py-2 text-[10px] font-bold">Manage</button></div></div></div>)}</div> : <div className={`rounded-xl border border-dashed border-white/15 p-6 text-center text-xs ${mutedText}`}>No courses assigned yet. Create or request a course assignment.</div>}
            </section>
            <section className={`aec-teacher-widget rounded-2xl p-5 space-y-4 ${panelCls}`}>
              <div><h2 className="text-sm font-extrabold">Attendance & Performance Snapshot</h2><p className={`mt-1 text-[10px] ${mutedText}`}>Today's attendance records and last 7 days activity</p></div>
              <div className="grid grid-cols-3 gap-2">{[{label:'Present',value:todayAttendanceSummary?.present ?? 0,color:'text-emerald-300'},{label:'Late',value:todayAttendanceSummary?.late ?? 0,color:'text-amber-300'},{label:'Absent',value:todayAttendanceSummary?.absent ?? 0,color:'text-rose-300'}].map((item)=><div key={item.label} className={`rounded-xl p-3 text-center ${subPanelCls}`}><p className={`text-xl font-black font-mono ${item.color}`}>{item.value}</p><p className={`text-[10px] ${mutedText}`}>{item.label}</p></div>)}</div>
              <div className="flex items-end justify-between gap-2 h-24">{weeklyAttendance.map((day)=><div key={day.key} className="flex-1 flex flex-col items-center justify-end gap-1 h-full"><span className="text-[9px] font-mono">{day.count}</span><div className="w-full max-w-7 rounded-t-md bg-gradient-to-t from-blue-600 to-cyan-300 shadow-[0_0_12px_rgba(34,211,238,.25)]" style={{height:`${Math.max(5,(day.count/weeklyMax)*68)}px`}}/><span className={`text-[9px] ${mutedText}`}>{day.label}</span></div>)}</div>
              <div className={`flex items-center justify-between rounded-xl px-3 py-2 ${subPanelCls}`}><span className={`text-[10px] ${mutedText}`}>Today's class attendance records</span><strong className="text-sm font-mono">{todayAttendanceSummary?.total ?? 0}</strong></div>
              <button type="button" onClick={()=>onSelectTab('attendance')} className="text-[11px] font-bold text-cyan-300">Open attendance register →</button>
            </section>
          </div>
        </>
      )}

      {tab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveCourse} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Create New Course</h2>
            <input
              required
              placeholder="Course Title *"
              value={courseDraft.title}
              onChange={(e) => setCourseDraft({ ...courseDraft, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <textarea
              required
              rows={2}
              placeholder="Subtitle / Outcome *"
              value={courseDraft.subtitle}
              onChange={(e) => setCourseDraft({ ...courseDraft, subtitle: e.target.value })}
              className={`w-full p-2.5 rounded-lg border ${inputCls}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={courseDraft.category}
                onChange={(e) => setCourseDraft({ ...courseDraft, category: e.target.value as CourseCategory })}
                className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
              >
                {COURSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={courseDraft.priceBdt}
                onChange={(e) => setCourseDraft({ ...courseDraft, priceBdt: Number(e.target.value) })}
                placeholder="Fee (BDT)"
                className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
              Publish Course
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Published Courses ({filteredCourses.length})</h2>
            <div className="space-y-2.5">
              {filteredCourses.map((c) => (
                <div key={c.id} className={`rounded-xl p-3.5 flex items-center justify-between text-xs ${subPanelCls}`}>
                  <div>
                    <p className="font-bold">{c.title}</p>
                    <p className={mutedText}>{c.category} · {formatLocalizedBdt(c.priceBdt, lang)} · {c.lessonCount} Lessons</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'lessons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveLesson} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">
                {editingLessonId ? 'Edit Syllabus Lesson' : 'Upload Video, Notes & Quiz Lesson'}
              </h2>
              {editingLessonId && (
                <button
                  type="button"
                  onClick={resetLessonForm}
                  className="text-[11px] font-bold text-amber-300 underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <select
              value={selectedCourseId}
              disabled={Boolean(editingLessonId)}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              required
              placeholder="Lesson Title *"
              value={lessonForm.title}
              onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Module Title"
                value={lessonForm.moduleTitle}
                onChange={(e) => setLessonForm({ ...lessonForm, moduleTitle: e.target.value })}
                className={`col-span-2 h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                type="number"
                min={1}
                placeholder="Mins"
                value={lessonForm.durationMinutes}
                onChange={(e) => setLessonForm({ ...lessonForm, durationMinutes: Number(e.target.value || 15) })}
                className={`h-9 px-2.5 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <input
              placeholder="YouTube / Vimeo / MP4 Video URL"
              value={lessonForm.videoUrl}
              onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <textarea
              rows={3}
              placeholder="Study Notes (Markdown supported)..."
              value={lessonForm.notesMarkdown}
              onChange={(e) => setLessonForm({ ...lessonForm, notesMarkdown: e.target.value })}
              className={`w-full p-2.5 rounded-lg border ${inputCls}`}
            />
            <input type="url" placeholder="Notes / PDF attachment URL" value={lessonForm.attachmentUrl} onChange={(e) => setLessonForm({ ...lessonForm, attachmentUrl: e.target.value })} className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} />
            <input type="url" placeholder="Lecture thumbnail image URL" value={lessonForm.thumbnailUrl} onChange={(e) => setLessonForm({ ...lessonForm, thumbnailUrl: e.target.value })} className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} />

            <div className={`rounded-xl border p-3 space-y-2 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Lesson Quiz Questions ({lessonForm.quizQuestions.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setLessonForm({
                      ...lessonForm,
                      quizQuestions: [
                        ...lessonForm.quizQuestions,
                        {
                          id: `q-${Date.now()}`,
                          question: '',
                          options: ['', ''],
                          correctIndex: 0,
                          explanation: '',
                        },
                      ],
                    })
                  }
                  className="px-2 py-1 rounded bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  + Add Quiz Q
                </button>
              </div>
              {lessonForm.quizQuestions.map((qq, idx) => (
                <div key={qq.id} className="p-2.5 rounded-lg border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-300">Q{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setLessonForm({
                          ...lessonForm,
                          quizQuestions: lessonForm.quizQuestions.filter((item) => item.id !== qq.id),
                        })
                      }
                      className="text-rose-400 text-[11px] underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    placeholder="Question text"
                    value={qq.question}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        quizQuestions: lessonForm.quizQuestions.map((item) =>
                          item.id === qq.id ? { ...item, question: e.target.value } : item
                        ),
                      })
                    }
                    className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                  />
                  <input
                    placeholder="Options (comma separated, e.g. A, B, C, D)"
                    value={qq.options.join(', ')}
                    onChange={(e) =>
                      setLessonForm({
                        ...lessonForm,
                        quizQuestions: lessonForm.quizQuestions.map((item) =>
                          item.id === qq.id
                            ? { ...item, options: e.target.value.split(',').map((s) => s.trimStart()) }
                            : item
                        ),
                      })
                    }
                    className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, qq.options.length - 1)}
                      placeholder="Correct index (0..)"
                      value={qq.correctIndex}
                      onChange={(e) =>
                        setLessonForm({
                          ...lessonForm,
                          quizQuestions: lessonForm.quizQuestions.map((item) =>
                            item.id === qq.id
                              ? { ...item, correctIndex: Number(e.target.value || 0) }
                              : item
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border font-mono ${inputCls}`}
                    />
                    <input
                      placeholder="Explanation (optional)"
                      value={qq.explanation}
                      onChange={(e) =>
                        setLessonForm({
                          ...lessonForm,
                          quizQuestions: lessonForm.quizQuestions.map((item) =>
                            item.id === qq.id ? { ...item, explanation: e.target.value } : item
                          ),
                        })
                      }
                      className={`col-span-2 h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lessonForm.isFreePreview}
                onChange={(e) => setLessonForm({ ...lessonForm, isFreePreview: e.target.checked })}
              />
              <span>Mark as Free Preview Lesson</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={lessonForm.published} onChange={(e) => setLessonForm({ ...lessonForm, published: e.target.checked })} />
              <span>Publish lecture for students (off = Draft)</span>
            </label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>{editingLessonId ? 'Update Lesson' : 'Add Lesson'}</span>
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Syllabus Lessons ({filteredLessons.length})</h2>
            {filteredLessons.map((l, index) => (
              <div key={l.id} className={`rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{l.title}</p>
                  <p className={mutedText}>{l.moduleTitle} · {l.type} · {l.durationLabel} · {l.published === false ? 'Draft' : 'Published'}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={index === 0} title="Move lecture up" onClick={async () => { const next = [...filteredLessons]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; try { await apiClient.reorderTeacherLessons(selectedCourseId, next.map((item) => item.id)); setLessons(next); } catch (err) { setErrMsg(err instanceof Error ? err.message : 'Unable to reorder lectures.'); } }} className="p-1.5 rounded text-slate-400 disabled:opacity-30 cursor-pointer">↑</button>
                   <button type="button" disabled={index === filteredLessons.length - 1} title="Move lecture down" onClick={async () => { const next = [...filteredLessons]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; try { await apiClient.reorderTeacherLessons(selectedCourseId, next.map((item) => item.id)); setLessons(next); } catch (err) { setErrMsg(err instanceof Error ? err.message : 'Unable to reorder lectures.'); } }} className="p-1.5 rounded text-slate-400 disabled:opacity-30 cursor-pointer">↓</button>
                   <button
                     type="button"
                     onClick={() => {
                       setEditingLessonId(l.id);
                      setLessonForm({
                        title: l.title,
                        moduleTitle: l.moduleTitle,
                        durationMinutes: l.durationMinutes,
                        videoUrl: l.videoUrl || '',
                        notesMarkdown: l.notesMarkdown || '',
                        attachmentUrl: l.attachmentUrl || '',
                        thumbnailUrl: l.thumbnailUrl || '',
                        isFreePreview: Boolean(l.isFreePreview),
                        published: l.published !== false,
                        quizQuestions: (l.quizQuestions || []).map((qq) => ({
                          id: qq.id,
                          question: qq.question,
                          options: qq.options,
                          correctIndex: qq.correctIndex,
                          explanation: qq.explanation || '',
                        })),
                      });
                    }}
                    aria-label={`Edit ${l.title}`}
                    className="p-1.5 rounded text-sky-400 hover:bg-sky-500/15 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteLesson(l.id)}
                    aria-label={`Delete ${l.title}`}
                    className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleRecordAttendance} className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls} ${attendanceEntryMode === 'single' ? '' : 'hidden'}`}>
            <div className="flex gap-2"><button type="button" onClick={() => setAttendanceEntryMode('single')} className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-bold ${attendanceEntryMode === 'single' ? 'bg-emerald-600 text-white' : 'border border-slate-500/20'}`}>Single</button><button type="button" onClick={() => setAttendanceEntryMode('bulk')} className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-bold ${attendanceEntryMode === 'bulk' ? 'bg-emerald-600 text-white' : 'border border-slate-500/20'}`}>Bulk</button></div>
            <h2 className="text-sm font-extrabold">Record Student Attendance</h2>
            <input aria-label="Search enrolled students" value={attendanceRosterSearch} onChange={(e) => { setAttendanceRosterSearch(e.target.value); setAttendanceRosterPage(1); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} placeholder="Search by name, phone or email…" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <select
              required
              value={attendanceForm.studentEmail}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, studentEmail: e.target.value })}
              disabled={attendanceOptionsLoading || !currentAttendanceCourseId}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls} disabled:opacity-50`}
            >
              <option value="">{attendanceOptionsLoading ? 'Loading enrolled students…' : 'Select an enrolled student *'}</option>
              {eligibleAttendanceStudents.map((student) => <option key={student.uid} value={student.email}>{student.displayName} · {student.email}</option>)}
            </select>
            {attendanceOptionsError && <p role="alert" className="text-[11px] text-rose-500">{attendanceOptionsError}</p>}
            <div className="flex items-center justify-between gap-2 text-[11px]"><span className={mutedText}>Total students: {attendanceOptions.total} · Page {attendanceRosterPage}/{attendanceOptions.totalPages}</span><div className="flex gap-1"><button type="button" disabled={attendanceOptionsLoading || attendanceRosterPage <= 1} onClick={() => { setAttendanceRosterPage((page) => Math.max(1, page - 1)); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">Prev</button><button type="button" disabled={attendanceOptionsLoading || !attendanceOptions.hasMore} onClick={() => { setAttendanceRosterPage((page) => page + 1); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">Next</button></div></div>
            <select
              required
              value={currentAttendanceCourseId}
              onChange={(e) => { setAttendanceForm({ ...attendanceForm, courseId: e.target.value, studentEmail: '' }); setAttendanceRosterPage(1); }}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {recordableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
            <input
              required
              type="date"
              value={attendanceForm.sessionDate}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, sessionDate: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <select value={attendanceForm.mode} onChange={(e) => setAttendanceForm({ ...attendanceForm, mode: e.target.value as 'online' | 'offline' | 'hybrid' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <select value={attendanceForm.status} onChange={(e) => setAttendanceForm({ ...attendanceForm, status: e.target.value as 'present' | 'late' | 'absent' | 'excused' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="excused">Excused</option>
              </select>
            </div>
            <button type="submit" disabled={recordableCourses.length === 0 || !attendanceForm.studentEmail || attendanceOptionsLoading} className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold disabled:opacity-50">
              Save Attendance
            </button>
            {recordableCourses.length === 0 && <p className={mutedText}>No course is assigned to this teacher account yet.</p>}
          </form>
          <section className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls} ${attendanceEntryMode === 'bulk' ? '' : 'hidden'}`}>
            <div className="flex gap-2"><button type="button" onClick={() => setAttendanceEntryMode('single')} className="flex-1 rounded-lg border border-slate-500/20 px-3 py-2 text-[11px] font-bold">Single</button><button type="button" onClick={() => setAttendanceEntryMode('bulk')} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white">Bulk</button></div>
            <div><h2 className="text-sm font-extrabold">Bulk Attendance</h2><p className={`mt-1 text-[11px] ${mutedText}`}>Mark attendance for enrolled students in your selected course, one roster page at a time.</p></div>
            <select value={bulkAttendanceCourseId} onChange={(e) => { setBulkAttendanceCourseId(e.target.value); setAttendanceRosterPage(1); }} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}><option value="">Select your course</option>{recordableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select>
            <input aria-label="Search bulk attendance students" value={attendanceRosterSearch} onChange={(e) => { setAttendanceRosterSearch(e.target.value); setAttendanceRosterPage(1); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} placeholder="Search by name, phone or email…" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
            <div className="flex items-center justify-between gap-2 text-[11px]"><span className={mutedText}>Roster: {attendanceOptions.total} · Page {attendanceRosterPage}/{attendanceOptions.totalPages}</span><div className="flex gap-1"><button type="button" disabled={attendanceOptionsLoading || attendanceRosterPage <= 1} onClick={() => { setAttendanceRosterPage((page) => Math.max(1, page - 1)); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">Prev</button><button type="button" disabled={attendanceOptionsLoading || !attendanceOptions.hasMore} onClick={() => { setAttendanceRosterPage((page) => page + 1); setAttendanceForm((current) => ({ ...current, studentEmail: '' })); }} className="rounded border px-2 py-1 disabled:opacity-40">Next</button></div></div>
            <div className="grid grid-cols-2 gap-2"><label className={`text-[11px] ${mutedText}`}>Date<input type="date" value={bulkSessionDate} onChange={(e) => setBulkSessionDate(e.target.value)} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`} /></label><label className={`text-[11px] ${mutedText}`}>Mode<select value={bulkAttendanceMode} onChange={(e) => setBulkAttendanceMode(e.target.value as 'online' | 'offline' | 'hybrid')} className={`mt-1 w-full h-9 px-2 rounded-lg border ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label></div>
            <div className="flex items-center justify-between gap-2"><span className={`text-[10px] ${mutedText}`}>{bulkEligibleStudents.length} eligible students on this page</span><button type="button" disabled={!bulkEligibleStudents.length || bulkAttendanceSaving} onClick={() => setBulkAttendanceStatuses(Object.fromEntries(bulkEligibleStudents.map((student) => [student.uid, 'present' as const])))} className="text-[10px] font-bold text-emerald-500 disabled:opacity-40">Mark all Present</button></div>
            {attendanceOptionsError && <p role="alert" className="text-[11px] text-rose-500">{attendanceOptionsError}</p>}
            {attendanceOptionsLoading && <p className={`text-[11px] ${mutedText}`}>Loading students…</p>}
            <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">{bulkEligibleStudents.map((student) => (
              <div key={student.uid} className={`rounded-lg border border-slate-500/15 p-2 ${subPanelCls}`}><div className="mb-2 min-w-0"><p className="truncate text-xs font-bold">{student.displayName}</p><p className={`truncate text-[10px] ${mutedText}`}>{student.email}</p></div><select aria-label={student.displayName + ' attendance'} value={bulkAttendanceStatuses[student.uid] || ''} disabled={bulkAttendanceSaving} onChange={(e) => setBulkAttendanceStatuses((current) => ({ ...current, [student.uid]: e.target.value as 'present' | 'late' | 'absent' | 'excused' | '' }))} className={`h-8 w-full rounded-lg border px-2 text-[10px] ${inputCls}`}><option value="">Skip</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></div>
            ))}{!bulkEligibleStudents.length && !attendanceOptionsLoading && <p className={`py-4 text-center text-[11px] ${mutedText}`}>No students for this course on this page. Try another page or search.</p>}</div>
            <button type="button" disabled={bulkAttendanceSaving || attendanceOptionsLoading || !bulkSessionDate || !bulkEligibleStudents.some((student) => Boolean(bulkAttendanceStatuses[student.uid]))} onClick={() => void handleBulkRecordAttendance()} className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold disabled:opacity-50">{bulkAttendanceSaving ? 'Saving…' : 'Save bulk attendance'}</button>
          </section>
          <div className={`lg:col-span-8 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-extrabold">Attendance Register ({attendanceRegister.total})</h2><button type="button" disabled={attendanceExporting || attendanceRegister.loading || attendanceRegister.total === 0} onClick={() => void exportAttendanceRegister()} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-[10px] font-bold text-emerald-400 disabled:opacity-40">{attendanceExporting ? 'Exporting…' : 'Export CSV'}</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
              <input aria-label="Search attendance" value={attendanceRegisterFilters.search} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, search: e.target.value })); setAttendanceRegisterPage(1); }} placeholder="Student / course…" className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
              <select aria-label="Filter attendance status" value={attendanceRegisterFilters.status} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, status: e.target.value as typeof current.status })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`}><option value="all">All statuses</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select>
              <select aria-label="Filter attendance mode" value={attendanceRegisterFilters.mode} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, mode: e.target.value as typeof current.mode })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`}><option value="all">All modes</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select>
              <input aria-label="Attendance from date" type="date" value={attendanceRegisterFilters.fromDate} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, fromDate: e.target.value })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
              <input aria-label="Attendance to date" type="date" value={attendanceRegisterFilters.toDate} onChange={(e) => { setAttendanceRegisterFilters((current) => ({ ...current, toDate: e.target.value })); setAttendanceRegisterPage(1); }} className={`h-9 rounded-lg border px-2 text-[11px] ${inputCls}`} />
            </div>
            {attendanceRegister.error && <p role="alert" className="text-[11px] text-rose-500">{attendanceRegister.error}</p>}
            {attendanceRegister.loading && <p className={`text-[11px] ${mutedText}`}>Loading attendance records…</p>}
            {attendanceRegister.attendance.map((item) => (
              <div key={item.id} className={`rounded-xl p-3 space-y-2 text-xs ${subPanelCls}`}>
                {editingAttendance?.id === item.id ? (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <label className={`text-[10px] ${mutedText}`}>Date<input type="date" value={editingAttendance.sessionDate} onChange={(e) => setEditingAttendance((current) => current ? { ...current, sessionDate: e.target.value } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`} /></label>
                    <label className={`text-[10px] ${mutedText}`}>Mode<select value={editingAttendance.mode} onChange={(e) => setEditingAttendance((current) => current ? { ...current, mode: e.target.value as 'online' | 'offline' | 'hybrid' } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`}><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select></label>
                    <label className={`text-[10px] ${mutedText}`}>Status<select value={editingAttendance.status} onChange={(e) => setEditingAttendance((current) => current ? { ...current, status: e.target.value as 'present' | 'late' | 'absent' | 'excused' } : current)} className={`mt-1 h-8 w-full rounded-lg border px-2 ${inputCls}`}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused">Excused</option></select></label>
                    <div className="flex items-end gap-2"><button type="button" disabled={attendanceMutationLoading} onClick={() => void saveAttendanceEdit()} className="flex-1 rounded-lg bg-emerald-600 px-2 py-2 text-[10px] font-bold text-white disabled:opacity-40">Save</button><button type="button" disabled={attendanceMutationLoading} onClick={() => setEditingAttendance(null)} className="rounded-lg border px-2 py-2 text-[10px]">Cancel</button></div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0"><p className="font-bold">{item.studentName} · {item.courseTitle}</p><p className={mutedText}>{item.studentEmail} · {item.sessionDate} · {item.mode}</p></div>
                    <div className="flex items-center gap-2"><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${item.status === 'present' ? 'bg-emerald-500/15 text-emerald-400' : item.status === 'late' ? 'bg-amber-500/15 text-amber-400' : 'bg-rose-500/15 text-rose-400'}`}>{item.status}</span><button type="button" onClick={() => { setDeleteAttendanceId(''); setEditingAttendance({ id: item.id, sessionDate: item.sessionDate, mode: item.mode, status: item.status }); }} className="rounded-lg border border-cyan-400/20 px-2 py-1 text-[10px] font-bold text-cyan-300">Edit</button><button type="button" onClick={() => { setEditingAttendance(null); setDeleteAttendanceId(item.id); }} className="rounded-lg border border-rose-400/20 px-2 py-1 text-[10px] font-bold text-rose-400">Delete</button></div>
                  </div>
                )}
                {deleteAttendanceId === item.id && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/20 bg-rose-500/5 p-2"><p className="text-[10px] text-rose-300">Delete this attendance record?</p><div className="flex gap-2"><button type="button" disabled={attendanceMutationLoading} onClick={() => void deleteAttendanceRecord()} className="rounded-lg bg-rose-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-40">Confirm delete</button><button type="button" onClick={() => setDeleteAttendanceId('')} className="rounded-lg border px-3 py-1.5 text-[10px]">Cancel</button></div></div>}
              </div>
            ))}
            {!attendanceRegister.loading && !attendanceRegister.error && attendanceRegister.attendance.length === 0 && <p className={`py-6 text-center text-xs ${mutedText}`}>No attendance records match these filters.</p>}
            <div className="flex items-center justify-between gap-2 border-t border-slate-500/15 pt-3 text-[11px]"><span className={mutedText}>Page {attendanceRegister.page}/{attendanceRegister.totalPages} · Total {attendanceRegister.total}</span><div className="flex gap-2"><button type="button" disabled={attendanceRegister.loading || attendanceRegister.page <= 1} onClick={() => setAttendanceRegisterPage((page) => Math.max(1, page - 1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><button type="button" disabled={attendanceRegister.loading || !attendanceRegister.hasMore} onClick={() => setAttendanceRegisterPage((page) => page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
          </div>
        </div>
      )}

      {tab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateLive} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">{editingLiveClass ? "Edit Live Session" : "Schedule Live Session"}</h2>
            <input
              required
              placeholder="Live Class Title *"
              value={liveForm.title}
              onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <select
              value={liveForm.classMode}
              onChange={(e) => setLiveForm({ ...liveForm, classMode: e.target.value as 'external' | 'p2p' | 'livekit', meetingLink: '', seatsTotal: e.target.value === 'external' ? 30 : e.target.value === 'livekit' ? 99 : 6 })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="p2p">AEC Small Classroom · 6 participants</option>
              <option value="livekit">AEC LiveKit SFU · capacity target 100 (not load-tested)</option>
              <option value="external">External meeting link</option>
            </select>
            {liveForm.classMode === 'livekit' && (
              <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] leading-5 text-amber-200">
                LiveKit SFU setup and real-device load testing are still required. 100 is the configured room target, not a verified live capacity. Starting the class will remain blocked until the SFU service is configured.
              </p>
            )}
            {liveForm.classMode === 'p2p' || liveForm.classMode === 'livekit' ? (
              <>
                <select
                  required
                  value={liveForm.courseId}
                  onChange={(e) => setLiveForm({ ...liveForm, courseId: e.target.value, batchId: '' })}
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  <option value="">Select assigned course</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
                </select>
                <select
                  required
                  value={liveForm.batchId}
                  onChange={(e) => setLiveForm({ ...liveForm, batchId: e.target.value })}
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  <option value="">Select active batch</option>
                  {batches.filter((batch) => batch.courseId === liveForm.courseId && batch.active).map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
                </select>
                {!batches.some((batch) => batch.courseId === liveForm.courseId && batch.active) && <p className="text-[11px] text-amber-400">Create an active batch for this course before scheduling its AEC classroom.</p>}
              </>
            ) : (
              <input
                required
                placeholder="Meeting Link (external URL) *"
                value={liveForm.meetingLink}
                onChange={(e) => setLiveForm({ ...liveForm, meetingLink: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Course / track"
                value={liveForm.track}
                onChange={(e) => setLiveForm({ ...liveForm, track: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Branch / Online"
                value={liveForm.branchName}
                onChange={(e) => setLiveForm({ ...liveForm, branchName: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                type="datetime-local"
                required
                aria-label="Schedule date and time"
                value={liveForm.scheduledIso}
                onChange={(e) => setLiveForm({ ...liveForm, scheduledIso: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                type="number"
                min={15}
                max={240}
                required
                aria-label="Duration in minutes"
                value={liveForm.durationMinutes}
                onChange={(e) => setLiveForm({ ...liveForm, durationMinutes: Number(e.target.value) })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              {liveForm.classMode === 'external' && <input
                type="number"
                min={10}
                max={10000}
                aria-label="Available seats"
                value={liveForm.seatsTotal}
                onChange={(e) => setLiveForm({ ...liveForm, seatsTotal: Number(e.target.value) })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />}
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">
              {editingLiveClass ? "Update Live Class" : "Publish Live Class"}
            </button>
            {editingLiveClass && <button type="button" onClick={() => setEditingLiveClass(null)} className="w-full py-2 rounded-xl border border-slate-500/30 font-bold">Cancel Edit</button>}
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Scheduled Live Classes ({filteredLive.length})</h2>
            {filteredLive.map((lc) => (
              <div key={lc.id} className={`rounded-xl p-3.5 flex items-center justify-between text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{lc.title}</p>
                  <p className={mutedText}>{lc.scheduledAtLabel} · {lc.branchName} · {lc.durationMinutes} min · {lc.seatsBooked}/{lc.seatsTotal} seats</p>
                </div>
                <div className="flex items-center gap-2">
                  {(lc.classMode === 'p2p' || lc.classMode === 'livekit') && (
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg(null);
                        try {
                          const started = await apiClient.startLiveClassroom(lc.id, lc.classMode === 'livekit' ? 'livekit' : 'p2p');
                          setActiveLiveRoom({ ...lc, active: true, classMode: started.mode });
                          await onReload();
                        } catch (err) {
                          setErrMsg(err instanceof Error ? err.message : 'Unable to start AEC classroom.');
                        }
                      }}
                      className="rounded-lg bg-orange-600 px-3 py-1.5 font-extrabold text-white hover:bg-orange-500"
                    >
                      {lc.active ? (lc.classMode === 'livekit' ? 'Enter AEC LiveKit' : 'Enter AEC Classroom') : (lc.classMode === 'livekit' ? 'Start LiveKit SFU' : 'Start AEC Classroom')}
                    </button>
                  )}
                  {(
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg(null);
                        try {
                          if ((lc.classMode === 'p2p' || lc.classMode === 'livekit') && lc.active) await apiClient.endLiveClassroom(lc.id);
                          else await apiClient.toggleLiveClass(lc.id);
                          await onReload();
                        } catch (err) {
                          setErrMsg(err instanceof Error ? err.message : 'Unable to toggle live class.');
                        }
                      }}
                      className={`px-3 py-1 rounded-full font-bold cursor-pointer ${lc.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-600/30 text-slate-300'}`}
                    >
                      {lc.active ? 'Active' : 'Paused'}
                    </button>
                  )}
                  <button type="button" onClick={() => {
                    setEditingLiveClass(lc);
                    setLiveForm({
                      title: lc.title, track: lc.track, branchName: lc.branchName,
                      scheduledAtLabel: lc.scheduledAtLabel,
                      scheduledIso: lc.scheduledIso ? new Date(new Date(lc.scheduledIso).getTime() - new Date(lc.scheduledIso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
                      durationMinutes: lc.durationMinutes, seatsTotal: lc.seatsTotal,
                      classMode: lc.classMode || 'external', courseId: lc.courseId || '',
                      batchId: lc.batchId || '', meetingLink: lc.meetingLink || '',
                    });
                  }} className="rounded-lg bg-sky-500/15 px-3 py-1.5 font-bold text-sky-300">Edit</button>
                  <button type="button" onClick={() => void handleDeleteLive(lc)} className="rounded-lg bg-rose-500/15 px-3 py-1.5 font-bold text-rose-300">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(tab === 'exams' || tab === 'question-bank') && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateExam} className={`rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
              <h2 className="text-sm font-extrabold">Create Timed Exam</h2>
              <select
                value={examForm.courseId || courses[0]?.id || ''}
                onChange={(e) => setExamForm({ ...examForm, courseId: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <input
                required
                placeholder="Exam Title *"
                value={examForm.title}
                onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <div className="grid grid-cols-2 gap-2">
                <select value={examForm.examType} onChange={(e) => setExamForm({ ...examForm, examType: e.target.value as typeof examForm.examType })} className={`h-9 px-2 rounded-lg border ${inputCls}`} aria-label="Exam type">
                  <option value="practice">Practice Exam</option>
                  <option value="module_test">Module Test</option>
                  <option value="model_test">Full Course Model Test</option>
                  <option value="previous_question">Previous Board Question</option>
                </select>
                <select value={examForm.moduleNumber} onChange={(e) => setExamForm({ ...examForm, moduleNumber: Number(e.target.value) })} disabled={examForm.examType === 'model_test' || examForm.examType === 'previous_question'} className={`h-9 px-2 rounded-lg border ${inputCls}`} aria-label="Module number">
                  <option value={1}>Module 1</option>
                  <option value={2}>Module 2</option>
                  <option value={3}>Module 3</option>
                </select>
              </div>
              <input placeholder="Topic name (e.g. Gap Filling / Transformation)" value={examForm.topicName} onChange={(e) => setExamForm({ ...examForm, topicName: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
              <input placeholder="Source / Board (optional)" value={examForm.sourceLabel} onChange={(e) => setExamForm({ ...examForm, sourceLabel: e.target.value })} className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} />
              <input
                required
                placeholder="First Question Prompt *"
                value={examForm.qPrompt}
                onChange={(e) => setExamForm({ ...examForm, qPrompt: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Option A" value={examForm.optA} onChange={(e) => setExamForm({ ...examForm, optA: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option B" value={examForm.optB} onChange={(e) => setExamForm({ ...examForm, optB: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option C" value={examForm.optC} onChange={(e) => setExamForm({ ...examForm, optC: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option D" value={examForm.optD} onChange={(e) => setExamForm({ ...examForm, optD: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
              </div>
              <select
                value={examForm.correctIndex}
                onChange={(e) => setExamForm({ ...examForm, correctIndex: Number(e.target.value) })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value={0}>Correct: Option A</option>
                <option value={1}>Correct: Option B</option>
                <option value={2}>Correct: Option C</option>
                <option value={3}>Correct: Option D</option>
              </select>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
                Create Exam
              </button>
            </form>

            <form onSubmit={handleAddQuestion} className={`rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
              <h2 className="text-sm font-extrabold">Add Question to Existing Exam</h2>
              <select
                value={addQTargetId || exams[0]?.id || ''}
                onChange={(e) => setAddQTargetId(e.target.value)}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
              <input
                required
                placeholder="Question Prompt *"
                value={addQForm.prompt}
                onChange={(e) => setAddQForm({ ...addQForm, prompt: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Option A" value={addQForm.optA} onChange={(e) => setAddQForm({ ...addQForm, optA: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option B" value={addQForm.optB} onChange={(e) => setAddQForm({ ...addQForm, optB: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option C" value={addQForm.optC} onChange={(e) => setAddQForm({ ...addQForm, optC: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
                <input required placeholder="Option D" value={addQForm.optD} onChange={(e) => setAddQForm({ ...addQForm, optD: e.target.value })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`} />
              </div>
              <select
                value={addQForm.correctIndex}
                onChange={(e) => setAddQForm({ ...addQForm, correctIndex: Number(e.target.value) })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value={0}>Correct: Option A</option>
                <option value={1}>Correct: Option B</option>
                <option value={2}>Correct: Option C</option>
                <option value={3}>Correct: Option D</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <button type="submit" className="py-2.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer">
                  Append to Exam
                </button>
                <button type="button" onClick={() => void handleSaveQuestionToBank()} className="py-2.5 rounded-xl bg-violet-700 text-white font-bold cursor-pointer">
                  Save to Question Bank
                </button>
              </div>
            </form>
          </div>

          <section className={`rounded-2xl p-5 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold">Reusable Course Question Bank</h2>
                <p className={`text-xs ${mutedText}`}>Save questions once, then reuse them in multiple exams for the same course.</p>
              </div>
              <span className="text-xs font-bold">{questionBankItems.length} saved</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={bankCourseId} onChange={(e) => { setBankCourseId(e.target.value); setSelectedBankQuestionIds([]); setAddQTargetId(exams.find((exam) => exam.courseId === e.target.value)?.id || ''); }} className={`h-9 px-3 rounded-lg border ${inputCls}`} aria-label="Question bank course">
                {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
              <select value={addQTargetId || exams[0]?.id || ''} onChange={(e) => setAddQTargetId(e.target.value)} className={`h-9 px-3 rounded-lg border ${inputCls}`} aria-label="Target exam">
                {exams.filter((exam) => exam.courseId === bankCourseId).map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
              </select>
            </div>
            {questionBankLoading ? <p className={`text-xs ${mutedText}`}>Loading question bank…</p> : null}
            {questionBankError ? <p className="text-xs text-rose-400">{questionBankError}</p> : null}
            {!questionBankLoading && questionBankItems.length === 0 ? <p className={`text-xs ${mutedText}`}>No saved questions for this course yet. Use “Save to Question Bank” on the question form above.</p> : null}
            <div className="max-h-72 overflow-y-auto space-y-2">
              {questionBankItems.map((item) => (
                <label key={item.id} className={`flex items-start gap-3 rounded-xl border p-3 text-xs cursor-pointer ${subPanelCls}`}>
                  <input type="checkbox" checked={selectedBankQuestionIds.includes(item.id)} onChange={(e) => setSelectedBankQuestionIds((current) => e.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} className="mt-0.5 accent-violet-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{item.prompt}</span>
                    <span className={`block mt-1 ${mutedText}`}>{item.topicName || 'General'} · {item.options.length} options · {item.marks} mark(s)</span>
                  </span>
                </label>
              ))}
            </div>
            <button type="button" disabled={!selectedBankQuestionIds.length || !exams.some((exam) => exam.id === (addQTargetId || exams[0]?.id) && exam.courseId === bankCourseId)} onClick={() => void handleImportBankQuestions()} className="w-full py-2.5 rounded-xl bg-violet-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer">
              Add {selectedBankQuestionIds.length || ''} Selected Question(s) to Exam
            </button>
          </section>

          <div className={`rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Exams ({filteredExams.length})</h2>
            {filteredExams.map((ex) => (
              <div key={ex.id} className={`rounded-xl p-3 flex items-center justify-between text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{ex.title}</p>
                  <p className={mutedText}>Course: {ex.courseId} · {ex.durationMinutes} min · Pass {ex.passMarkPercent}%</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setErrMsg(null);
                    try {
                      await apiClient.toggleExamActive(ex.id);
                      await onReload();
                    } catch (err) {
                      setErrMsg(err instanceof Error ? err.message : 'Unable to toggle exam.');
                    }
                  }}
                  className={`px-3 py-1 rounded-full font-bold cursor-pointer ${ex.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}
                >
                  {ex.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateAssignment} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Create Student Assignment</h2>
            <select
              value={asgForm.courseId || courses[0]?.id || ''}
              onChange={(e) => setAsgForm({ ...asgForm, courseId: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              required
              placeholder="Assignment Title *"
              value={asgForm.title}
              onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={asgForm.dueDate}
                onChange={(e) => setAsgForm({ ...asgForm, dueDate: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                type="number"
                min={10}
                max={1000}
                placeholder="Max Marks"
                value={asgForm.maxMarks}
                onChange={(e) => setAsgForm({ ...asgForm, maxMarks: Number(e.target.value || 100) })}
                className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Writing prompt / instructions..."
              value={asgForm.instructions}
              onChange={(e) => setAsgForm({ ...asgForm, instructions: e.target.value })}
              className={`w-full p-2.5 rounded-lg border ${inputCls}`}
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
              Publish Assignment
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Student Submissions ({filteredSubmissions.length})</h2>
            {filteredSubmissions.map((sub) => (
              <div key={sub.id} className={`rounded-xl p-4 space-y-2 text-xs ${subPanelCls}`}>
                <div className="flex items-center justify-between">
                  <p className="font-bold">{sub.studentName} ({sub.studentEmail})</p>
                  <span className="font-mono text-amber-400 uppercase">{sub.status}</span>
                </div>
                <p className={mutedText}>{sub.submissionText}</p>
                {sub.attachmentUrl && isSafeNavigationUrl(sub.attachmentUrl) && (
                  <a
                    href={sub.attachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 font-semibold hover:underline"
                  >
                    <span>View Attachment</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="Grade (0-100)"
                    value={gradeInputs[sub.id]?.grade ?? (sub.grade != null ? String(sub.grade) : '')}
                    onChange={(e) =>
                      setGradeInputs((p) => ({
                        ...p,
                        [sub.id]: { grade: e.target.value, feedback: p[sub.id]?.feedback || '' },
                      }))
                    }
                    className={`w-28 h-8 px-2 rounded border font-mono ${inputCls}`}
                  />
                  <input
                    placeholder="Feedback"
                    value={gradeInputs[sub.id]?.feedback ?? (sub.feedback || '')}
                    onChange={(e) =>
                      setGradeInputs((p) => ({
                        ...p,
                        [sub.id]: { grade: p[sub.id]?.grade || '', feedback: e.target.value },
                      }))
                    }
                    className={`flex-1 h-8 px-2 rounded border ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleGrade(sub.id)}
                    className="px-3 h-8 rounded bg-[#1CAB55] text-white font-bold cursor-pointer"
                  >
                    Save Grade
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function TeacherPanelView({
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
}: TeacherPanelViewProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<CourseBatch[]>([]);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceSummaryByDate, setAttendanceSummaryByDate] = useState<TeacherAttendanceDailySummary[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isTeacherOrAdmin =
    user?.role === 'teacher' || user?.role === 'admin';

  const loadTeacherData = async () => {
    if (!isTeacherOrAdmin) return;
    setLoadError(null);
    try {
      const data = await apiClient.getTeacherOverview();
      setCourses(data.courses);
      setBatches(data.batches || []);
      setLiveClasses(data.liveClasses);
      setExams(data.exams);
      setAssignments(data.assignments);
      setSubmissions(data.submissions);
      setAttendance(data.attendance);
      setAttendanceSummaryByDate(data.attendanceSummaryByDate || []);
      await onRefreshBootstrap();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Teacher Studio data.');
    }
  };

  useEffect(() => {
    void loadTeacherData();
  }, [isTeacherOrAdmin]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <Lock className="w-9 h-9 text-amber-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Sign In Required</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in with a Teacher or Admin account to open Teacher Studio.</p>
          <button type="button" onClick={onSignIn} className="mt-5 px-5 py-2.5 bg-[#1CAB55] text-white text-sm font-bold rounded-lg cursor-pointer">
            Sign In
          </button>
        </div>
      </section>
    );
  }

  if (!isTeacherOrAdmin) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-10">
          <Lock className="w-9 h-9 text-rose-600 mx-auto mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900">Teacher Role Required (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Access denied. Your current role is <strong>{user.role}</strong>. Ask an administrator to update your role.
          </p>
          <button type="button" onClick={onBackHome} className="mt-5 px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg cursor-pointer">
            Back to Home
          </button>
        </div>
      </section>
    );
  }

  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: 'Teacher Studio',
      items: [
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'courses', label: 'Courses', icon: <BookOpen className="w-4 h-4" />, badge: courses.length },
        { id: 'lessons', label: 'Video & Notes', icon: <Video className="w-4 h-4" /> },
        { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" />, badge: attendance.length },
        ...(user.role === 'teacher' ? [{ id: 'verification', label: 'Verification', icon: <ShieldCheck className="w-4 h-4" />, badge: user.teacherVerificationStatus === 'pending' ? 1 : undefined }] : []),
        { id: 'live', label: 'Live Classes', icon: <Radio className="w-4 h-4" />, badge: liveClasses.length },
        { id: 'exams', label: 'Timed Exams', icon: <HelpCircle className="w-4 h-4" />, badge: exams.length },
        { id: 'question-bank', label: 'Question Bank', icon: <FileText className="w-4 h-4" /> },
        { id: 'assignments', label: 'Assignments', icon: <ClipboardCheck className="w-4 h-4" />, badge: submissions.length },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle="Teacher Studio"
      roleBadgeOverride="Teacher"
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      glassSettings={siteSettings?.themeColors}
      lang="en"
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as TeacherTab)}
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
      <TeacherTabContent
        tab={activeTab}
        searchQuery={searchQuery}
        user={user}
        courses={courses}
        batches={batches}
        liveClasses={liveClasses}
        exams={exams}
        assignments={assignments}
        submissions={submissions}
        attendance={attendance}
        attendanceSummaryByDate={attendanceSummaryByDate}
        onReload={loadTeacherData}
        onSelectTab={setActiveTab}
        lang="en"
      />
    </PortalWorkspaceShell>
  );
}
