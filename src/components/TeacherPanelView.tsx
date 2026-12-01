import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Plus,
  Radio,
  Trash2,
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
import { COURSE_CATEGORIES, sanitizeSlug } from '../utils/lmsLogic';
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
  lang: AppLanguage;
}

type TeacherTab = 'overview' | 'courses' | 'lessons' | 'live' | 'exams' | 'assignments' | 'attendance';

function TeacherTabContent({
  tab,
  user,
  courses,
  liveClasses,
  exams,
  assignments,
  submissions,
  attendance,
  onReload,
  lang,
}: {
  tab: TeacherTab;
  user: UserProfile;
  courses: Course[];
  liveClasses: LiveClass[];
  exams: Exam[];
  assignments: Assignment[];
  submissions: AssignmentSubmission[];
  attendance: AttendanceRecord[];
  onReload: () => Promise<void>;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, inputCls, mutedText, heroBannerCls, heroSubCls } =
    usePortalTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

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
  const [lessonForm, setLessonForm] = useState({
    title: '',
    moduleTitle: 'Module 1: Core Lessons',
    durationMinutes: 25,
    videoUrl: '',
    notesMarkdown: '',
    isFreePreview: false,
  });

  // Live class
  const [liveForm, setLiveForm] = useState({
    title: '',
    track: 'IELTS',
    branchName: 'Online Studio',
    scheduledAtLabel: 'Friday · 8:00 PM',
    durationMinutes: 60,
    seatsTotal: 150,
    meetingLink: 'https://zoom.us/j/1234567890',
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

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    await apiClient.addTeacherLesson(selectedCourseId, lessonForm);
    setLessonForm({
      title: '',
      moduleTitle: 'Module 1: Core Lessons',
      durationMinutes: 25,
      videoUrl: '',
      notesMarkdown: '',
      isFreePreview: false,
    });
    const refreshed = await apiClient.getCourseLessons(selectedCourseId);
    setLessons(refreshed.lessons);
    setNotice('Lesson uploaded to course syllabus.');
    await onReload();
  };

  const handleDeleteLesson = async (lessonId: string) => {
    await apiClient.deleteTeacherLesson(lessonId);
    const refreshed = await apiClient.getCourseLessons(selectedCourseId);
    setLessons(refreshed.lessons);
    await onReload();
  };

  const handleCreateLive = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createLiveClass({
      ...liveForm,
      instructorName: user.displayName,
    });
    setLiveForm({
      title: '',
      track: 'IELTS',
      branchName: 'Online Studio',
      scheduledAtLabel: 'Friday · 8:00 PM',
      durationMinutes: 60,
      seatsTotal: 150,
      meetingLink: 'https://zoom.us/j/1234567890',
    });
    setNotice('Live session scheduled!');
    await onReload();
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cId = examForm.courseId || courses[0]?.id;
    if (!cId) return;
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
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = addQTargetId || exams[0]?.id;
    if (!targetId) return;
    await apiClient.addExamQuestion(targetId, {
      prompt: addQForm.prompt,
      options: [addQForm.optA, addQForm.optB, addQForm.optC, addQForm.optD],
      correctIndex: addQForm.correctIndex,
      marks: 1,
    });
    setAddQForm({ prompt: '', optA: '', optB: '', optC: '', optD: '', correctIndex: 0 });
    setNotice('Question added to exam question bank.');
    await onReload();
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cId = asgForm.courseId || courses[0]?.id;
    if (!cId) return;
    await apiClient.createAssignment({ ...asgForm, courseId: cId });
    setAsgForm({ ...asgForm, title: '', instructions: '' });
    setNotice('Assignment created for students!');
    await onReload();
  };

  const handleGrade = async (subId: string) => {
    const g = gradeInputs[subId];
    if (!g) return;
    await apiClient.gradeSubmission(subId, Number(g.grade || 0), g.feedback || '');
    setNotice('Submission graded!');
    await onReload();
  };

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
            <h2 className="text-sm font-extrabold">Published Courses ({courses.length})</h2>
            <div className="space-y-2.5">
              {courses.map((c) => (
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
          <form onSubmit={handleAddLesson} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Upload Video &amp; Notes Lesson</h2>
            <select
              value={selectedCourseId}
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
            <input
              placeholder="Module Title"
              value={lessonForm.moduleTitle}
              onChange={(e) => setLessonForm({ ...lessonForm, moduleTitle: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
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
              <span>Add Lesson</span>
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Syllabus Lessons ({lessons.length})</h2>
            {lessons.map((l) => (
              <div key={l.id} className={`rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{l.title}</p>
                  <p className={mutedText}>{l.moduleTitle} · {l.type} · {l.durationLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteLesson(l.id)}
                  aria-label={`Delete ${l.title}`}
                  className="p-1.5 rounded text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleRecordAttendance} className={`lg:col-span-4 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Record Student Attendance</h2>
            <input
              required
              type="email"
              placeholder="Registered student email *"
              value={attendanceForm.studentEmail}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, studentEmail: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <select
              required
              value={currentAttendanceCourseId}
              onChange={(e) => setAttendanceForm({ ...attendanceForm, courseId: e.target.value })}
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
            <button type="submit" disabled={recordableCourses.length === 0} className="w-full py-2.5 rounded-xl bg-[#1CAB55] text-white font-bold disabled:opacity-50">
              Save Attendance
            </button>
            {recordableCourses.length === 0 && <p className={mutedText}>No course is assigned to this teacher account yet.</p>}
          </form>
          <div className={`lg:col-span-8 rounded-2xl p-5 space-y-2.5 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Attendance Register ({attendance.length})</h2>
            {attendance.length === 0 ? (
              <p className={`text-xs ${mutedText}`}>No attendance records for your assigned courses yet.</p>
            ) : attendance.map((item) => (
              <div key={item.id} className={`rounded-xl p-3 flex items-center justify-between gap-3 text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{item.studentName} · {item.courseTitle}</p>
                  <p className={mutedText}>{item.studentEmail} · {item.sessionDate} · {item.mode}</p>
                </div>
                <span className="font-bold uppercase">{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateLive} className={`lg:col-span-5 rounded-2xl p-5 space-y-3 text-xs ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Schedule Live Session</h2>
            <input
              required
              placeholder="Live Class Title *"
              value={liveForm.title}
              onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              placeholder="Meeting Link (Zoom / Meet URL) *"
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
            <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">
              Publish Live Class
            </button>
          </form>

          <div className={`lg:col-span-7 rounded-2xl p-5 space-y-3 ${panelCls}`}>
            <h2 className="text-sm font-extrabold">Scheduled Live Classes</h2>
            {liveClasses.map((lc) => (
              <div key={lc.id} className={`rounded-xl p-3.5 flex items-center justify-between text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{lc.title}</p>
                  <p className={mutedText}>{lc.scheduledAtLabel} · {lc.branchName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void apiClient.toggleLiveClass(lc.id).then(onReload)}
                  className={`px-3 py-1 rounded-full font-bold cursor-pointer ${lc.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-600/30 text-slate-300'}`}
                >
                  {lc.active ? 'Active' : 'Paused'}
                </button>
              </div>
            ))}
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
            <h2 className="text-sm font-extrabold">Exams ({exams.length})</h2>
            {exams.map((ex) => (
              <div key={ex.id} className={`rounded-xl p-3 flex items-center justify-between text-xs ${subPanelCls}`}>
                <div>
                  <p className="font-bold">{ex.title}</p>
                  <p className={mutedText}>Course: {ex.courseId} · {ex.durationMinutes} min · Pass {ex.passMarkPercent}%</p>
                </div>
                <button
                  type="button"
                  onClick={() => void apiClient.toggleExamActive(ex.id).then(onReload)}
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
            <h2 className="text-sm font-extrabold">Student Submissions ({submissions.length})</h2>
            {submissions.map((sub) => (
              <div key={sub.id} className={`rounded-xl p-4 space-y-2 text-xs ${subPanelCls}`}>
                <div className="flex items-center justify-between">
                  <p className="font-bold">{sub.studentName} ({sub.studentEmail})</p>
                  <span className="font-mono text-amber-400 uppercase">{sub.status}</span>
                </div>
                <p className={mutedText}>{sub.submissionText}</p>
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

  const isTeacherOrAdmin =
    user?.role === 'teacher' || user?.role === 'admin';

  const loadTeacherData = async () => {
    if (!isTeacherOrAdmin) return;
    const data = await apiClient.getTeacherOverview();
    setCourses(data.courses);
    setLiveClasses(data.liveClasses);
    setExams(data.exams);
    setAssignments(data.assignments);
    setSubmissions(data.submissions);
    setAttendance(data.attendance);
    await onRefreshBootstrap();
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
      userDisplayName={user.displayName}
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
    >
      <TeacherTabContent
        tab={activeTab}
        user={user}
        courses={courses}
        liveClasses={liveClasses}
        exams={exams}
        assignments={assignments}
        submissions={submissions}
        attendance={attendance}
        onReload={loadTeacherData}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
