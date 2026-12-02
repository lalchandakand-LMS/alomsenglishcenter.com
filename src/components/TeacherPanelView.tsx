import { useEffect, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Pencil,
  Plus,
  Radio,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type {
  AppNotification,
  AppView,
  Assignment,
  AssignmentSubmission,
  AttendanceRecord,
  Course,
  CourseCategory,
  CourseLevel,
  CourseMasterbookItem,
  Exam,
  Lesson,
  LiveClass,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import {
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  computeLiveClassStatus,
  extractEmbedVideoUrl,
  isSafeExternalHttpUrl,
  isSafeNavigationUrl,
  sanitizeSlug,
  serializeAttendanceCsv,
} from '../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';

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

type TeacherTab = 'overview' | 'courses' | 'lessons' | 'live' | 'exams' | 'assignments' | 'attendance';

interface TeacherEnrolledStudent {
  uid: string;
  displayName: string;
  email: string;
  branchId: string;
  courseId: string;
  courseTitle: string;
}

function TeacherTabContent({
  tab,
  searchQuery,
  user,
  siteSettings,
  courses,
  liveClasses,
  exams,
  assignments,
  submissions,
  attendance,
  enrolledStudents,
  onReload,
  lang,
}: {
  tab: TeacherTab;
  searchQuery: string;
  user: UserProfile;
  siteSettings?: SiteSettings;
  courses: Course[];
  liveClasses: LiveClass[];
  exams: Exam[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  attendance: AttendanceRecord[];
  enrolledStudents: TeacherEnrolledStudent[];
  onReload: () => Promise<void>;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, inputCls, mutedText, heroBannerCls, heroSubCls } =
    usePortalTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  // Course creation / edit
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseDraft, setCourseDraft] = useState({
    title: '',
    titleBn: '',
    subtitle: '',
    category: 'IELTS' as CourseCategory,
    level: 'Intermediate' as CourseLevel,
    priceBdt: 2500,
    durationLabel: '12 Weeks',
    deliveryMode: 'online' as 'online' | 'offline' | 'hybrid',
    thumbnailUrl: '',
    published: true,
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
    isFreePreview: boolean;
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
    isFreePreview: false,
    quizQuestions: [],
  });

  // Masterbook PDF CRUD
  const [editingMasterbookId, setEditingMasterbookId] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [mbForm, setMbForm] = useState<{
    courseId: string;
    titleEn: string;
    titleBn: string;
    descEn: string;
    descBn: string;
    pdfUrl: string;
    format: CourseMasterbookItem['format'];
    isFreePreview: boolean;
  }>({
    courseId: courses[0]?.id || '',
    titleEn: '',
    titleBn: '',
    descEn: '',
    descBn: '',
    pdfUrl: '',
    format: 'PDF',
    isFreePreview: false,
  });

  // Live class
  const [editingLiveId, setEditingLiveId] = useState<string | null>(null);
  const [liveForm, setLiveForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    track: 'IELTS',
    branchName: 'Online Studio',
    scheduledAtLabel: 'Friday · 8:00 PM',
    durationMinutes: 60,
    seatsTotal: 150,
    meetingLink: 'https://zoom.us/j/1234567890',
    platform: 'Zoom',
    status: 'scheduled' as 'scheduled' | 'live' | 'completed',
  });

  // Exam & Question bank
  const [examForm, setExamForm] = useState({
    courseId: courses[0]?.id || '',
    title: '',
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
    sessionDate: new Date().toISOString().slice(0, 10),
    mode: 'online' as 'online' | 'offline',
    status: 'present' as 'present' | 'late' | 'absent',
  });
  const recordableCourses = user.role === 'admin'
    ? courses
    : courses.filter((course) => course.instructorId === user.uid);
  const currentAttendanceCourseId = recordableCourses.some((course) => course.id === attendanceForm.courseId)
    ? attendanceForm.courseId
    : recordableCourses[0]?.id || '';

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCourse = recordableCourses.find((course) => course.id === currentAttendanceCourseId);
    if (!selectedCourse) {
      setErrMsg('No assigned course is available for attendance marking.');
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

  const handleMarkAllPresent = async () => {
    const selectedCourse = recordableCourses.find((course) => course.id === currentAttendanceCourseId);
    if (!selectedCourse) {
      setErrMsg('No assigned course is available for attendance marking.');
      return;
    }
    const matchingStudents = enrolledStudents.filter((s) => s.courseId === selectedCourse.id);
    if (matchingStudents.length === 0) {
      setErrMsg('No enrolled students found for this course yet.');
      return;
    }
    setNotice(null);
    setErrMsg(null);
    try {
      const res = await apiClient.recordBulkAttendance({
        courseId: selectedCourse.id,
        courseTitle: selectedCourse.title,
        sessionDate: attendanceForm.sessionDate,
        mode: attendanceForm.mode,
        entries: matchingStudents.map((s) => ({ studentEmail: s.email, status: 'present' })),
      });
      setNotice(`Marked ${res.recordedCount} enrolled student(s) Present for ${selectedCourse.title}.`);
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save bulk attendance.');
    }
  };

  const handleDeleteAttendance = async (id: string) => {
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.deleteAttendanceRecord(id);
      setNotice('Attendance record deleted.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to delete attendance record.');
    }
  };

  const handleExportAttendanceCsv = () => {
    const csv = serializeAttendanceCsv(filteredAttendance);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teacher-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!selectedCourseId && courses[0]) setSelectedCourseId(courses[0].id);
  }, [courses, selectedCourseId]);

  useEffect(() => {
    if (!mbForm.courseId && (selectedCourseId || courses[0]?.id)) {
      setMbForm((prev) => ({ ...prev, courseId: selectedCourseId || courses[0]?.id || '' }));
    }
  }, [courses, selectedCourseId, mbForm.courseId]);

  useEffect(() => {
    if (!selectedCourseId) return;
    apiClient
      .getCourseLessons(selectedCourseId)
      .then((res) => setLessons(res.lessons))
      .catch(() => {});
  }, [selectedCourseId]);

  const resetCourseDraft = () => {
    setEditingCourseId(null);
    setCourseDraft({
      title: '',
      titleBn: '',
      subtitle: '',
      category: 'IELTS',
      level: 'Intermediate',
      priceBdt: 2500,
      durationLabel: '12 Weeks',
      deliveryMode: 'online',
      thumbnailUrl: '',
      published: true,
    });
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrMsg(null);
    try {
      const slug = editingCourseId || sanitizeSlug(courseDraft.title);
      await apiClient.saveTeacherCourse({
        id: slug,
        ...courseDraft,
        instructorName: user.displayName,
      });
      resetCourseDraft();
      setNotice(editingCourseId ? 'Course updated!' : 'Course published!');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save course.');
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.deleteTeacherCourse(courseId);
      if (editingCourseId === courseId) resetCourseDraft();
      setNotice('Course removed.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to remove course.');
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
      isFreePreview: false,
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

  const resetLiveForm = () => {
    setEditingLiveId(null);
    setLiveForm({
      courseId: courses[0]?.id || '',
      title: '',
      track: 'IELTS',
      branchName: 'Online Studio',
      scheduledAtLabel: 'Friday · 8:00 PM',
      durationMinutes: 60,
      seatsTotal: 150,
      meetingLink: 'https://zoom.us/j/1234567890',
      platform: 'Zoom',
      status: 'scheduled',
    });
  };

  const handleCreateLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrMsg(null);
    try {
      if (editingLiveId) {
        await apiClient.updateLiveClass(editingLiveId, {
          ...liveForm,
          instructorName: user.displayName,
        });
        setNotice('Live session updated!');
      } else {
        await apiClient.createLiveClass({
          ...liveForm,
          instructorName: user.displayName,
        });
        setNotice('Live session scheduled!');
      }
      resetLiveForm();
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save live session.');
    }
  };

  const handleUploadMasterbookPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    setNotice(null);
    setErrMsg(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PDF file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiClient.uploadMedia({
        dataUrl,
        filename: file.name,
        folder: 'masterbooks',
      });
      setMbForm((prev) => ({
        ...prev,
        pdfUrl: res.url,
      }));
      setNotice('PDF uploaded cleanly. Save the Masterbook entry to attach it.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const resetMasterbookForm = () => {
    setEditingMasterbookId(null);
    setMbForm({
      courseId: selectedCourseId || courses[0]?.id || '',
      titleEn: '',
      titleBn: '',
      descEn: '',
      descBn: '',
      pdfUrl: '',
      format: 'PDF',
      isFreePreview: false,
    });
  };

  const handleSaveMasterbook = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCourseId = mbForm.courseId || selectedCourseId || courses[0]?.id;
    if (!targetCourseId) return;
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.saveCourseMasterbook({
        id: editingMasterbookId || undefined,
        courseId: targetCourseId,
        titleEn: mbForm.titleEn,
        titleBn: mbForm.titleBn || mbForm.titleEn,
        descEn: mbForm.descEn,
        descBn: mbForm.descBn || mbForm.descEn,
        pdfUrl: mbForm.pdfUrl,
        format: mbForm.format,
        isFreePreview: mbForm.isFreePreview,
        active: true,
      });
      resetMasterbookForm();
      setNotice('Course Masterbook & PDF saved.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save Masterbook.');
    }
  };

  const handleDeleteMasterbook = async (id: string) => {
    setNotice(null);
    setErrMsg(null);
    try {
      await apiClient.deleteCourseMasterbook(id);
      if (editingMasterbookId === id) resetMasterbookForm();
      setNotice('Masterbook removed.');
      await onReload();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to remove Masterbook.');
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
    (l) => !q || l.title.toLowerCase().includes(q) || (l.moduleTitle || '').toLowerCase().includes(q)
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
      (s.studentName || '').toLowerCase().includes(q) ||
      (s.studentEmail || '').toLowerCase().includes(q) ||
      s.submissionText.toLowerCase().includes(q)
  );
  const filteredAttendance = attendance.filter(
    (a) =>
      !q ||
      a.studentName.toLowerCase().includes(q) ||
      (a.studentEmail || '').toLowerCase().includes(q) ||
      a.courseTitle.toLowerCase().includes(q)
  );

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

      {tab === 'overview' && (
        <>
          <div className={`rounded-2xl p-6 ${heroBannerCls}`}>
            <p className="text-xs font-bold text-amber-400 uppercase">Teacher Studio</p>
            <h1 className="mt-1 text-2xl font-extrabold">{user.displayName} — Faculty Workspace</h1>
            <p className={`mt-1 text-xs ${heroSubCls}`}>
              Manage curriculum modules, video lessons, live classes, question banks, and assignments.
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`rounded-2xl p-4 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Courses</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-400">{courses.length}</p>
            </div>
            <div className={`rounded-2xl p-4 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Live Classes</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-rose-400">{liveClasses.length}</p>
            </div>
            <div className={`rounded-2xl p-4 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Active Exams</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-amber-400">{exams.length}</p>
            </div>
            <div className={`rounded-2xl p-4 ${panelCls}`}>
              <p className={`text-xs ${mutedText}`}>Pending Grading</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-sky-400">
                {submissions.filter((s) => s.status === 'submitted').length}
              </p>
            </div>
          </div>
        </>
      )}

      {tab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveCourse} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">
                {editingCourseId ? 'Edit Course' : 'Create New Course'}
              </h2>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={resetCourseDraft}
                  className="text-[11px] font-bold text-amber-300 underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <input
              required
              placeholder="Course Title (EN) *"
              value={courseDraft.title}
              onChange={(e) => setCourseDraft({ ...courseDraft, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Course Title (BN)"
              value={courseDraft.titleBn}
              onChange={(e) => setCourseDraft({ ...courseDraft, titleBn: e.target.value })}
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
              <select
                value={courseDraft.level}
                onChange={(e) => setCourseDraft({ ...courseDraft, level: e.target.value as CourseLevel })}
                className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
              >
                {COURSE_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>{lv}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={0}
                value={courseDraft.priceBdt}
                onChange={(e) => setCourseDraft({ ...courseDraft, priceBdt: Number(e.target.value) })}
                placeholder="Fee (BDT)"
                className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
              <input
                value={courseDraft.durationLabel}
                onChange={(e) => setCourseDraft({ ...courseDraft, durationLabel: e.target.value })}
                placeholder="12 Weeks"
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <select
                value={courseDraft.deliveryMode}
                onChange={(e) =>
                  setCourseDraft({
                    ...courseDraft,
                    deliveryMode: e.target.value as 'online' | 'offline' | 'hybrid',
                  })
                }
                className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
              >
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <input
              placeholder="Thumbnail Image URL (optional)"
              value={courseDraft.thumbnailUrl}
              onChange={(e) => setCourseDraft({ ...courseDraft, thumbnailUrl: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={courseDraft.published}
                onChange={(e) => setCourseDraft({ ...courseDraft, published: e.target.checked })}
              />
              <span>Publish immediately on public catalog</span>
            </label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
              {editingCourseId ? 'Update Course' : 'Publish Course'}
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Courses ({filteredCourses.length})</h2>
            <div className="space-y-2.5">
              {filteredCourses.map((c) => (
                <div key={c.id} className={`rounded-xl p-3.5 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                  <div className="min-w-0">
                    <p className="font-bold truncate">{c.title}</p>
                    <p className={mutedText}>
                      {c.category} · {c.deliveryMode || 'online'} · {formatLocalizedBdt(c.priceBdt, lang)} · {c.lessonCount} Lessons · {c.published ? 'Published' : 'Draft'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourseId(c.id);
                        setCourseDraft({
                          title: c.title,
                          titleBn: c.titleBn || '',
                          subtitle: c.subtitle,
                          category: c.category as CourseCategory,
                          level: c.level,
                          priceBdt: c.priceBdt,
                          durationLabel: c.durationLabel || '12 Weeks',
                          deliveryMode: (c.deliveryMode as 'online' | 'offline' | 'hybrid') || 'online',
                          thumbnailUrl: c.thumbnailUrl || '',
                          published: c.published,
                        });
                      }}
                      aria-label={`Edit ${c.title}`}
                      className="p-1.5 rounded text-sky-400 hover:bg-sky-500/15 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCourse(c.id)}
                      aria-label={`Delete ${c.title}`}
                      className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'lessons' && (
        <div className="space-y-6">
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
                placeholder="YouTube Unlisted / Vimeo / MP4 Video URL"
                value={lessonForm.videoUrl}
                onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
              {(() => {
                const preview = extractEmbedVideoUrl(lessonForm.videoUrl);
                if (preview.kind === 'iframe') {
                  return (
                    <div className="rounded-xl overflow-hidden border border-white/10 aspect-video bg-black">
                      <iframe
                        src={preview.src}
                        title="Lesson Video Preview"
                        className="w-full h-full"
                        allowFullScreen
                      />
                    </div>
                  );
                }
                if (preview.kind === 'video') {
                  return (
                    <video src={preview.src} controls className="w-full rounded-xl border border-white/10 aspect-video bg-black" />
                  );
                }
                return null;
              })()}
              <textarea
                rows={3}
                placeholder="Study Notes (Markdown supported)..."
                value={lessonForm.notesMarkdown}
                onChange={(e) => setLessonForm({ ...lessonForm, notesMarkdown: e.target.value })}
                className={`w-full p-2.5 rounded-lg border ${inputCls}`}
              />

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
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-4 h-4" />
                <span>{editingLessonId ? 'Update Lesson' : 'Add Lesson'}</span>
              </button>
            </form>

            <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
              <h2 className="text-sm font-extrabold">Syllabus Lessons ({filteredLessons.length})</h2>
              {filteredLessons.map((l) => (
                <div key={l.id} className={`rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                  <div>
                    <p className="font-bold">{l.title}</p>
                    <p className={mutedText}>{l.moduleTitle} · {l.type} · {l.durationLabel}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLessonId(l.id);
                        setLessonForm({
                          title: l.title,
                          moduleTitle: l.moduleTitle || 'Module 1: Core Lessons',
                          durationMinutes: l.durationMinutes,
                          videoUrl: l.videoUrl || '',
                          notesMarkdown: l.notesMarkdown || '',
                          isFreePreview: Boolean(l.isFreePreview),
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveMasterbook} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-400" />
                  <span>{editingMasterbookId ? 'Edit Course Masterbook PDF' : 'Add Course Masterbook & PDF'}</span>
                </h2>
                {editingMasterbookId && (
                  <button
                    type="button"
                    onClick={resetMasterbookForm}
                    className="text-[11px] font-bold text-amber-300 underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <select
                value={mbForm.courseId || courses[0]?.id || ''}
                onChange={(e) => setMbForm({ ...mbForm, courseId: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Masterbook Title (EN) *"
                  value={mbForm.titleEn}
                  onChange={(e) => setMbForm({ ...mbForm, titleEn: e.target.value })}
                  className={`h-9 px-3 rounded-lg border ${inputCls}`}
                />
                <input
                  placeholder="Masterbook Title (BN)"
                  value={mbForm.titleBn}
                  onChange={(e) => setMbForm({ ...mbForm, titleBn: e.target.value })}
                  className={`h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <input
                placeholder="Short Description (EN)"
                value={mbForm.descEn}
                onChange={(e) => setMbForm({ ...mbForm, descEn: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <div className="flex items-center gap-2">
                <input
                  required
                  placeholder="PDF URL or upload file -> *"
                  value={mbForm.pdfUrl}
                  onChange={(e) => setMbForm({ ...mbForm, pdfUrl: e.target.value })}
                  className={`flex-1 h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
                <label className="h-9 px-3 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300 font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPdf ? 'Uploading...' : 'Upload PDF'}</span>
                  <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => void handleUploadMasterbookPdf(e)} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 items-center">
                <select
                  value={mbForm.format}
                  onChange={(e) =>
                    setMbForm({ ...mbForm, format: e.target.value as CourseMasterbookItem['format'] })
                  }
                  className={`h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  <option value="PDF">PDF</option>
                  <option value="Printed + PDF">Printed + PDF</option>
                  <option value="Printed Book">Printed Book</option>
                </select>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mbForm.isFreePreview}
                    onChange={(e) => setMbForm({ ...mbForm, isFreePreview: e.target.checked })}
                  />
                  <span>Free Preview Sample</span>
                </label>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold cursor-pointer">
                {editingMasterbookId ? 'Update Masterbook PDF' : 'Save Masterbook PDF'}
              </button>
            </form>

            <div className={`lg:col-span-7 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
              <h2 className="text-sm font-extrabold">
                Course Masterbooks &amp; PDFs ({(siteSettings?.courseMasterbooks || []).length})
              </h2>
              {(siteSettings?.courseMasterbooks || []).length === 0 ? (
                <p className={`text-xs ${mutedText}`}>No course masterbook PDFs attached yet.</p>
              ) : (
                (siteSettings?.courseMasterbooks || []).map((mb: CourseMasterbookItem) => (
                  <div key={mb.id} className={`rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                    <div className="min-w-0">
                      <p className="font-bold truncate">{mb.titleEn}</p>
                      <p className={mutedText}>
                        Course: {courses.find((c) => c.id === mb.courseId)?.title || mb.courseId} · {mb.format || 'PDF'} · {mb.isFreePreview ? 'Free Preview' : 'Enrolled Students'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {mb.pdfUrl && (
                        <a
                          href={mb.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded text-emerald-400 hover:bg-emerald-500/15"
                          title="Open PDF"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMasterbookId(mb.id);
                          setMbForm({
                            courseId: mb.courseId,
                            titleEn: mb.titleEn,
                            titleBn: mb.titleBn || '',
                            descEn: mb.descEn || '',
                            descBn: mb.descBn || '',
                            pdfUrl: mb.pdfUrl || '',
                            format: mb.format || 'PDF',
                            isFreePreview: Boolean(mb.isFreePreview),
                          });
                        }}
                        aria-label={`Edit ${mb.titleEn}`}
                        className="p-1.5 rounded text-sky-400 hover:bg-sky-500/15 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMasterbook(mb.id)}
                        aria-label={`Delete ${mb.titleEn}`}
                        className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleRecordAttendance} className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Record Student Attendance</h2>
            <select
              required
              value={currentAttendanceCourseId}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, courseId: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {recordableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
            {enrolledStudents.filter((s) => s.courseId === currentAttendanceCourseId).length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setAttendanceForm({ ...attendanceForm, studentEmail: e.target.value });
                }}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              >
                <option value="">-- Quick pick enrolled student --</option>
                {enrolledStudents
                  .filter((s) => s.courseId === currentAttendanceCourseId)
                  .map((s) => (
                    <option key={`${s.uid}-${s.courseId}`} value={s.email}>
                      {s.displayName} ({s.email})
                    </option>
                  ))}
              </select>
            )}
            <input
              required
              type="email"
              placeholder="Registered student email *"
              value={attendanceForm.studentEmail}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, studentEmail: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              type="date"
              value={attendanceForm.sessionDate}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, sessionDate: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <select value={attendanceForm.mode} onChange={(e) => setAttendanceForm({ ...attendanceForm, mode: e.target.value as 'online' | 'offline' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>
              <select value={attendanceForm.status} onChange={(e) => setAttendanceForm({ ...attendanceForm, status: e.target.value as 'present' | 'late' | 'absent' })} className={`h-9 px-2.5 rounded-lg border ${inputCls}`}>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
              </select>
            </div>
            <button type="submit" disabled={recordableCourses.length === 0} className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold disabled:opacity-50 cursor-pointer">
              Save Attendance
            </button>
            <button
              type="button"
              disabled={recordableCourses.length === 0}
              onClick={() => void handleMarkAllPresent()}
              className="w-full py-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 font-bold disabled:opacity-50 cursor-pointer"
            >
              Mark All Enrolled Present (Today)
            </button>
            {recordableCourses.length === 0 && <p className={mutedText}>No course is assigned to this teacher account yet.</p>}
          </form>
          <div className={`lg:col-span-8 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">Attendance Register ({filteredAttendance.length})</h2>
              <button
                type="button"
                onClick={handleExportAttendanceCsv}
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
            {filteredAttendance.length === 0 ? (
              <p className={`text-xs ${mutedText}`}>No attendance records for your assigned courses yet.</p>
            ) : filteredAttendance.map((item) => (
              <div key={item.id} className={`rounded-xl p-3 flex items-center justify-between gap-3 text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{item.studentName} · {item.courseTitle}</p>
                  <p className={mutedText}>{item.studentEmail} · {item.sessionDate} · {item.mode}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-bold uppercase ${item.status === 'present' ? 'text-emerald-400' : item.status === 'late' ? 'text-amber-400' : 'text-rose-400'}`}>
                    {item.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAttendance(item.id)}
                    aria-label={`Delete attendance for ${item.studentName}`}
                    className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateLive} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">
                {editingLiveId ? 'Edit Live Class Session' : 'Schedule Live Session'}
              </h2>
              {editingLiveId && (
                <button
                  type="button"
                  onClick={resetLiveForm}
                  className="text-[11px] font-bold text-amber-300 underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <select
              value={liveForm.courseId || courses[0]?.id || ''}
              onChange={(e) => setLiveForm({ ...liveForm, courseId: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="">-- Linked Course (Optional) --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              required
              placeholder="Live Class Title *"
              value={liveForm.title}
              onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              placeholder="Meeting Link (Zoom / Meet / YouTube Live URL) *"
              value={liveForm.meetingLink}
              onChange={(e) => setLiveForm({ ...liveForm, meetingLink: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Track"
                value={liveForm.track}
                onChange={(e) => setLiveForm({ ...liveForm, track: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Schedule Label"
                value={liveForm.scheduledAtLabel}
                onChange={(e) => setLiveForm({ ...liveForm, scheduledAtLabel: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={liveForm.platform}
                onChange={(e) => setLiveForm({ ...liveForm, platform: e.target.value })}
                className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
              >
                <option value="Zoom">Zoom</option>
                <option value="Google Meet">Google Meet</option>
                <option value="YouTube Live">YouTube Live</option>
                <option value="Live Studio">Live Studio</option>
              </select>
              <select
                value={liveForm.status}
                onChange={(e) =>
                  setLiveForm({
                    ...liveForm,
                    status: e.target.value as 'scheduled' | 'live' | 'completed',
                  })
                }
                className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
              >
                <option value="scheduled">Scheduled</option>
                <option value="live">Live Now</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">
              {editingLiveId ? 'Update Live Class' : 'Publish Live Class'}
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Scheduled Live Classes ({filteredLive.length})</h2>
            {filteredLive.map((lc) => {
              const lcStatus = computeLiveClassStatus(lc);
              return (
                <div key={lc.id} className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold">{lc.title}</p>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          lcStatus === 'live'
                            ? 'bg-rose-500/20 text-rose-400'
                            : lcStatus === 'completed'
                              ? 'bg-slate-600/30 text-slate-300'
                              : 'bg-sky-500/20 text-sky-400'
                        }`}
                      >
                        {lcStatus}
                      </span>
                    </div>
                    <p className={mutedText}>{lc.scheduledAtLabel} · {lc.platform || 'Zoom'} · {lc.branchName}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSafeExternalHttpUrl(lc.meetingLink) && (
                      <a
                        href={lc.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-sky-600 text-white font-bold inline-flex items-center gap-1"
                      >
                        <span>Host Class</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg(null);
                        try {
                          const nextStatus = lcStatus === 'live' ? 'completed' : 'live';
                          await apiClient.updateLiveClass(lc.id, { status: nextStatus, active: nextStatus !== 'completed' });
                          await onReload();
                        } catch (err) {
                          setErrMsg(err instanceof Error ? err.message : 'Unable to update live class status.');
                        }
                      }}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                        lcStatus === 'live'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {lcStatus === 'live' ? 'Complete' : 'Go Live'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLiveId(lc.id);
                        setLiveForm({
                          courseId: lc.courseId || '',
                          title: lc.title,
                          track: lc.track,
                          branchName: lc.branchName || 'Online Studio',
                          scheduledAtLabel: lc.scheduledAtLabel,
                          durationMinutes: lc.durationMinutes || 60,
                          seatsTotal: lc.seatsTotal || 150,
                          meetingLink: lc.meetingLink,
                          platform: lc.platform || 'Zoom',
                          status: lcStatus,
                        });
                      }}
                      aria-label={`Edit ${lc.title}`}
                      className="p-1.5 rounded text-sky-400 hover:bg-sky-500/15 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrMsg(null);
                        try {
                          await apiClient.deleteLiveClass(lc.id);
                          await onReload();
                        } catch (err) {
                          setErrMsg(err instanceof Error ? err.message : 'Unable to delete live class.');
                        }
                      }}
                      aria-label={`Delete ${lc.title}`}
                      className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'exams' && (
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
              <h2 className="text-sm font-extrabold">Add Question to Existing Bank</h2>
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
              <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer">
                Append Question
              </button>
            </form>
          </div>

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
  lang,
}: TeacherPanelViewProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [courses, setCourses] = useState<Course[]>([]);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [enrolledStudents, setEnrolledStudents] = useState<TeacherEnrolledStudent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isTeacherOrAdmin =
    user?.role === 'teacher' || user?.role === 'admin';

  const loadTeacherData = async () => {
    if (!isTeacherOrAdmin) return;
    setLoadError(null);
    try {
      const data = await apiClient.getTeacherOverview();
      setCourses(data.courses);
      setLiveClasses(data.liveClasses);
      setExams(data.exams);
      setAssignments(data.assignments);
      setSubmissions(data.submissions);
      setAttendance(data.attendance);
      setEnrolledStudents(data.enrolledStudents || []);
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
            Access denied. Your current role is <strong>{user.role}</strong>. Ask Super Admin to promote your account.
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
        { id: 'live', label: 'Live Classes', icon: <Radio className="w-4 h-4" />, badge: liveClasses.length },
        { id: 'exams', label: 'Timed Exams', icon: <HelpCircle className="w-4 h-4" />, badge: exams.length },
        { id: 'assignments', label: 'Assignments', icon: <ClipboardCheck className="w-4 h-4" />, badge: submissions.length },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle="Teacher Studio"
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      lang={lang}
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
        siteSettings={siteSettings}
        courses={courses}
        liveClasses={liveClasses}
        exams={exams}
        assignments={assignments}
        submissions={submissions}
        attendance={attendance}
        enrolledStudents={enrolledStudents}
        onReload={loadTeacherData}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
