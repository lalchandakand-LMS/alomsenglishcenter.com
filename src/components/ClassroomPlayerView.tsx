import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  FileText,
  HelpCircle,
  Lock,
  PlayCircle,
  RotateCcw,
  Send,
} from 'lucide-react';
import type { Assignment, Course, Enrollment, Exam, Lesson } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import {
  calculateCourseProgress,
  extractEmbedVideoUrl,
  extractYouTubeVideoId,
  type QuizGradeResult,
} from '../utils/lmsLogic';
import type { AppLanguage } from '../i18n/translations';
import { YouTubeLessonPlayer } from './YouTubeLessonPlayer';

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedStudyNotes({ markdown }: { markdown: string }) {
  const lines = markdown.split('\n').filter((l) => l.trim().length > 0);
  return (
    <div className="mt-5 space-y-2.5 text-sm text-slate-700 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={idx} className="text-base font-bold text-slate-900 pt-1">
              {trimmed.slice(4)}
            </h3>
          );
        }
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-rose-600 font-bold mt-0.5">•</span>
              <p className="flex-1">{renderInlineBold(trimmed.slice(2))}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

interface ClassroomPlayerViewProps {
  course: Course;
  lessons: Lesson[];
  initialLessonId?: string;
  enrollment: Enrollment | undefined;
  isSignedIn: boolean;
  isAdmin: boolean;
  lang?: AppLanguage;
  onBack: () => void;
  onRefreshStudentState: () => Promise<void>;
  onSignIn: () => void;
}

type AssignmentWithSubmission = Assignment & {
  mySubmission?: {
    id: string;
    submissionText: string;
    attachmentUrl?: string;
    grade?: number | null;
    feedback?: string;
    status: 'submitted' | 'graded';
    submittedAt: string;
  } | null;
};

export function ClassroomPlayerView({
  course,
  lessons,
  initialLessonId,
  enrollment,
  isSignedIn,
  isAdmin,
  lang = 'bn',
  onBack,
  onRefreshStudentState,
  onSignIn,
}: ClassroomPlayerViewProps) {
  const [classroomMode, setClassroomMode] = useState<'lessons' | 'exams' | 'assignments'>('lessons');
  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialLessonId || lessons[0]?.id || ''
  );
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<QuizGradeResult | null>(null);
  const [savingProgress, setSavingProgress] = useState(false);
  const [issuedCertId, setIssuedCertId] = useState<string | null>(null);
  const [localCompleted, setLocalCompleted] = useState<string[]>(
    enrollment?.completedLessonIds || []
  );

  const [quizError, setQuizError] = useState<string | null>(null);

  // Course Timed Exams
  const [courseExams, setCourseExams] = useState<Exam[]>([]);
  const [selectedExamSection, setSelectedExamSection] = useState<'all' | '1' | '2' | '3' | 'model'>('all');
  const [, setSelectedExamId] = useState<string>('');
  const [loadedExam, setLoadedExam] = useState<Exam | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examSubmitResult, setExamSubmitResult] = useState<{
    scorePercent: number;
    passed: boolean;
    earnedMarks: number;
    totalMarks: number;
    breakdown?: Array<{
      questionId: string;
      correctIndex: number;
      selectedIndex: number;
      isCorrect: boolean;
      explanation: string;
      marks: number;
    }>;
  } | null>(null);
  const [examError, setExamError] = useState<string | null>(null);
  const [examSecondsLeft, setExamSecondsLeft] = useState<number>(15 * 60);
  const [examTimerRunning, setExamTimerRunning] = useState<boolean>(false);
  const autoSubmittedExamRef = useRef(false);

  // Course Assignments
  const [assignments, setAssignments] = useState<AssignmentWithSubmission[]>([]);
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});
  const [assignmentAttachments, setAssignmentAttachments] = useState<Record<string, string>>({});
  const [assignmentMsg, setAssignmentMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (enrollment?.completedLessonIds) {
      setLocalCompleted(enrollment.completedLessonIds);
    }
  }, [enrollment?.completedLessonIds]);

  useEffect(() => {
    if (initialLessonId) {
      setActiveLessonId(initialLessonId);
    } else if (lessons.length > 0 && !lessons.some((l) => l.id === activeLessonId)) {
      setActiveLessonId(lessons[0].id);
    }
    setSelectedAnswers({});
    setQuizResult(null);
  }, [initialLessonId, lessons]);

  useEffect(() => {
    let active = true;
    apiClient
      .getCourseExams(course.id)
      .then((list) => {
        if (!active) return;
        setCourseExams(list);
        if (list[0]) setSelectedExamId(list[0].id);
      })
      .catch(() => {});

    if (isSignedIn) {
      apiClient
        .getCourseAssignments(course.id)
        .then((list) => {
          if (active) setAssignments(list);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [course.id, isSignedIn]);

  useEffect(() => {
    if (!examTimerRunning || examSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setExamSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [examTimerRunning, examSecondsLeft]);

  const activeLesson = lessons.find((l) => l.id === activeLessonId) || lessons[0];
  const hasActiveEnrollment = enrollment?.status === 'active';
  const canAccessLesson = hasActiveEnrollment || isAdmin || Boolean(activeLesson?.isFreePreview);

  const videoEmbed = extractEmbedVideoUrl(activeLesson?.videoUrl);
  const youtubeVideoId = extractYouTubeVideoId(activeLesson?.videoUrl);
  const completedSet = new Set(localCompleted);
  const progressPercent = calculateCourseProgress(localCompleted, lessons.length);
  const filteredCourseExams = courseExams.filter((exam) => {
    if (selectedExamSection === 'all') return true;
    if (selectedExamSection === 'model') return exam.examType === 'model_test';
    return exam.examType !== 'model_test' && exam.moduleNumber === Number(selectedExamSection);
  });

  const handleMarkLessonComplete = async (lessonId: string) => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    if (!hasActiveEnrollment) return;
    setSavingProgress(true);
    try {
      const res = await apiClient.completeLesson(course.id, lessonId);
      if (res.enrollment) {
        setLocalCompleted(res.enrollment.completedLessonIds);
      }
      if (res.certificateIssued) {
        setIssuedCertId(res.certificateIssued);
      }
      await onRefreshStudentState();
    } finally {
      setSavingProgress(false);
    }
  };

  const handleSubmitLessonQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson?.quizQuestions) return;
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setQuizError(null);
    try {
      const res = await apiClient.submitLessonQuiz(course.id, activeLesson.id, selectedAnswers);
      setQuizResult({
        scorePercent: res.result.scorePercent,
        correctCount: res.result.correctCount,
        totalCount: res.result.totalCount,
        passed: res.result.passed,
        questionResults: res.result.questionResults || [],
      });
      if (res.enrollment) {
        setLocalCompleted(res.enrollment.completedLessonIds);
      }
      if (res.certificateIssued) {
        setIssuedCertId(res.certificateIssued);
      }
      await onRefreshStudentState();
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to submit quiz.');
    }
  };

  const handleStartCourseExam = async (examId: string) => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setExamError(null);
    setExamSubmitResult(null);
    autoSubmittedExamRef.current = false;
    try {
      const res = await apiClient.getExamRunner(examId);
      setLoadedExam(res.exam);
      setExamAnswers({});
      setExamSecondsLeft((res.exam.durationMinutes || 20) * 60);
      setExamTimerRunning(true);
    } catch (err) {
      setExamError(err instanceof Error ? err.message : 'Unable to start exam.');
    }
  };

  const submitCurrentExam = useCallback(async () => {
    if (!loadedExam) return;
    setExamError(null);
    try {
      const res = await apiClient.submitExam(loadedExam.id, examAnswers);
      setExamTimerRunning(false);
      setExamSubmitResult({
        scorePercent: res.attempt.scorePercent,
        passed: res.attempt.passed,
        earnedMarks: res.attempt.earnedMarks,
        totalMarks: res.attempt.totalMarks,
        breakdown: res.breakdown,
      });
      await onRefreshStudentState();
    } catch (err) {
      setExamError(err instanceof Error ? err.message : 'Unable to submit exam.');
    }
  }, [examAnswers, loadedExam, onRefreshStudentState]);

  useEffect(() => {
    if (
      examTimerRunning &&
      examSecondsLeft === 0 &&
      loadedExam &&
      !examSubmitResult &&
      !autoSubmittedExamRef.current
    ) {
      autoSubmittedExamRef.current = true;
      void submitCurrentExam();
    }
  }, [examSecondsLeft, examSubmitResult, examTimerRunning, loadedExam, submitCurrentExam]);

  const handleSubmitCourseExam = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCurrentExam();
  };

  const handleSubmitAssignment = async (assignmentId: string) => {
    const text = (assignmentDrafts[assignmentId] || '').trim();
    const attachmentUrl = (assignmentAttachments[assignmentId] || '').trim() || undefined;
    if (text.length < 10) {
      setAssignmentMsg({
        type: 'error',
        text: 'Please write at least 10 characters in your assignment response.',
      });
      return;
    }
    setAssignmentMsg(null);
    try {
      await apiClient.submitAssignment(assignmentId, text, attachmentUrl);
      const updated = await apiClient.getCourseAssignments(course.id);
      setAssignments(updated);
      setAssignmentMsg({ type: 'success', text: 'Assignment submitted successfully!' });
      await onRefreshStudentState();
    } catch (err) {
      setAssignmentMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit assignment.',
      });
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      <div className="bg-[#0B1221] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'bn' ? 'কোর্স পেজ' : 'Course Page'}</span>
            </button>
            <span className="text-slate-600">/</span>
            <h1 className="text-sm font-semibold text-white truncate">{course.title}</h1>
          </div>
          <div className="flex items-center gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setClassroomMode('lessons')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                classroomMode === 'lessons' ? 'bg-[#1CAB55] text-white' : 'bg-white/10 text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'ক্লাস ও নোট' : 'Lessons'}
            </button>
            <button
              type="button"
              onClick={() => setClassroomMode('exams')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                classroomMode === 'exams' ? 'bg-[#1CAB55] text-white' : 'bg-white/10 text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'পরীক্ষা' : 'Exams'} ({courseExams.length})
            </button>
            <button
              type="button"
              onClick={() => setClassroomMode('assignments')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                classroomMode === 'assignments' ? 'bg-[#1CAB55] text-white' : 'bg-white/10 text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'অ্যাসাইনমেন্ট' : 'Assignments'}
            </button>
            <span className="hidden sm:inline text-slate-300 font-mono tabular-nums ml-2">
              {progressPercent}%
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {classroomMode === 'exams' ? (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">
                {lang === 'bn' ? 'কোর্স অনলাইন পরীক্ষা (Timed Exam)' : 'Course Timed Assessments'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'all', label: lang === 'bn' ? 'সব পরীক্ষা' : 'All Exams' },
                  { id: '1', label: 'Module 1' },
                  { id: '2', label: 'Module 2' },
                  { id: '3', label: 'Module 3' },
                  { id: 'model', label: lang === 'bn' ? 'Model Test' : 'Model Test' },
                ] as const).map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setSelectedExamSection(section.id)}
                    className={`px-4 py-2 rounded-full border text-xs font-bold transition-colors ${
                      selectedExamSection === section.id
                        ? 'bg-violet-700 border-violet-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-violet-300'
                    }`}
                  >
                    {section.label}
                  </button>
                ))}
              </div>
              {courseExams.length === 0 ? (
                <p className="text-sm text-slate-500">No exams published for this course yet.</p>
              ) : filteredCourseExams.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {lang === 'bn' ? 'এই বিভাগে এখনো কোনো পরীক্ষা প্রকাশ করা হয়নি।' : 'No exams are published in this section yet.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredCourseExams.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {lang === 'bn' && ex.titleBn ? ex.titleBn : ex.title}
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {ex.examType === 'model_test' ? 'Full Course Model Test' : ex.examType === 'previous_question' ? (ex.sourceLabel || 'Previous Board Question') : ex.examType === 'module_test' ? `Module ${ex.moduleNumber || ''} Test` : ex.topicName || `Module ${ex.moduleNumber || 1} Practice`}
                          {' · '}{ex.durationMinutes} min · Pass Mark: {ex.passMarkPercent}%
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStartCourseExam(ex.id)}
                        className="px-4 py-2 rounded-lg bg-[#1CAB55] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Start Exam
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {examError && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                  {examError}
                </p>
              )}
            </div>

            {loadedExam && (
              <form
                onSubmit={handleSubmitCourseExam}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-amber-950">{loadedExam.title}</p>
                    <p className="text-xs font-mono text-amber-800">
                      Time Left: {String(Math.floor(examSecondsLeft / 60)).padStart(2, '0')}:
                      {String(examSecondsLeft % 60).padStart(2, '0')}
                    </p>
                  </div>
                  <Clock className="w-5 h-5 text-amber-700" />
                </div>

                {(loadedExam.questions || []).map((q, idx) => (
                  <fieldset key={q.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <legend className="text-sm font-bold text-slate-900 px-1">
                      {idx + 1}. {q.prompt} ({q.marks}m)
                    </legend>
                    <div className="mt-3 space-y-2">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={opt}
                          className="flex items-center gap-3 p-2.5 rounded-lg bg-white border border-slate-200 text-sm cursor-pointer"
                        >
                          <input
                            type="radio"
                            name={`exam-q-${q.id}`}
                            checked={examAnswers[q.id] === optIdx}
                            onChange={() =>
                              setExamAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                >
                  Submit Exam
                </button>

                {examSubmitResult && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-900">
                      Score: {examSubmitResult.scorePercent}% ({examSubmitResult.earnedMarks}/
                      {examSubmitResult.totalMarks}) —{' '}
                      {examSubmitResult.passed ? 'PASSED' : 'TRY AGAIN'}
                    </div>
                    {examSubmitResult.breakdown && examSubmitResult.breakdown.length > 0 && (
                      <div className="space-y-2">
                        {examSubmitResult.breakdown.map((b, idx) => {
                          const q = loadedExam.questions?.find((item) => item.id === b.questionId);
                          const correctOpt = q?.options[b.correctIndex] || `Option ${b.correctIndex + 1}`;
                          return (
                            <div
                              key={b.questionId}
                              className={`p-3 rounded-xl border text-xs ${
                                b.isCorrect
                                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                                  : 'bg-rose-50/70 border-rose-200 text-rose-950'
                              }`}
                            >
                              <p className="font-bold">
                                Q{idx + 1}: {b.isCorrect ? 'Correct' : 'Incorrect'} · Correct Answer: {correctOpt}
                              </p>
                              {b.explanation && <p className="mt-1 opacity-90">{b.explanation}</p>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </form>
            )}
          </div>
        ) : classroomMode === 'assignments' ? (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#1CAB55]" />
                <span>{lang === 'bn' ? 'কোর্স অ্যাসাইনমেন্ট' : 'Course Assignments'}</span>
              </h2>
              {assignmentMsg && (
                <p
                  className={`text-xs font-semibold rounded-lg p-3 border ${
                    assignmentMsg.type === 'success'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-rose-700 bg-rose-50 border-rose-200'
                  }`}
                >
                  {assignmentMsg.text}
                </p>
              )}
              {!isSignedIn ? (
                <p className="text-sm text-slate-500">Sign in as an enrolled student to submit assignments.</p>
              ) : assignments.length === 0 ? (
                <p className="text-sm text-slate-500">No assignments posted for this course yet.</p>
              ) : (
                assignments.map((asg) => (
                  <div key={asg.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">{asg.title}</p>
                      <span className="text-xs font-mono text-slate-500">
                        Max Marks: {asg.maxMarks}
                        {asg.dueDate ? ` · Due: ${asg.dueDate}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{asg.instructions}</p>
                    {asg.mySubmission ? (
                      <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                        <p className="font-bold text-emerald-700">
                          Status: {asg.mySubmission.status.toUpperCase()}
                          {typeof asg.mySubmission.grade === 'number'
                            ? ` · Grade: ${asg.mySubmission.grade}/${asg.maxMarks}`
                            : ''}
                        </p>
                        <p className="text-slate-700">{asg.mySubmission.submissionText}</p>
                        {asg.mySubmission.attachmentUrl && (
                          <p className="text-slate-500 font-mono">
                            Attachment: {asg.mySubmission.attachmentUrl}
                          </p>
                        )}
                        {asg.mySubmission.feedback && (
                          <p className="text-sky-700 font-semibold">
                            Teacher Feedback: {asg.mySubmission.feedback}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={assignmentDrafts[asg.id] || ''}
                          onChange={(e) =>
                            setAssignmentDrafts((prev) => ({ ...prev, [asg.id]: e.target.value }))
                          }
                          placeholder="Write your essay / assignment answer here..."
                          className="w-full p-3 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                        <input
                          type="url"
                          value={assignmentAttachments[asg.id] || ''}
                          onChange={(e) =>
                            setAssignmentAttachments((prev) => ({
                              ...prev,
                              [asg.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional document/drive URL (https://...)"
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSubmitAssignment(asg.id)}
                          className="px-4 py-2 rounded-lg bg-[#1CAB55] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Submit Assignment</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-6">
              {!activeLesson ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  No lessons have been added to this course yet.
                </div>
              ) : !canAccessLesson ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <Lock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Enroll to unlock this lesson
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                    This lesson requires active course enrollment. Return to the course page to enroll or preview a Free Preview lesson.
                  </p>
                  <button
                    type="button"
                    onClick={onBack}
                    className="mt-5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Back to Enrollment
                  </button>
                </div>
              ) : (
                <>
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {activeLesson.type === 'video' && (
                      <div className="bg-[#0B1221] text-white p-4 sm:p-6">
                        <div className="aspect-video w-full bg-slate-900 rounded-lg border border-slate-800 overflow-hidden flex flex-col items-center justify-center text-center">
                          {videoEmbed.kind === 'iframe' && youtubeVideoId ? (
                            <YouTubeLessonPlayer
                              key={youtubeVideoId}
                              videoId={youtubeVideoId}
                              title={activeLesson.title}
                            />
                          ) : videoEmbed.kind === 'iframe' ? (
                            <iframe
                              src={videoEmbed.src}
                              title={activeLesson.title}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          ) : videoEmbed.kind === 'video' ? (
                            <video
                              src={videoEmbed.src}
                              controls
                              className="w-full h-full bg-black"
                            />
                          ) : (
                            <div className="p-6 flex flex-col items-center justify-center">
                              <PlayCircle className="w-12 h-12 text-rose-500 mb-3" />
                              {activeLesson.thumbnailUrl && <img src={activeLesson.thumbnailUrl} alt="" className="w-full max-h-52 object-cover rounded-lg mb-3" loading="lazy" />}
                              <p className="text-base font-bold">{activeLesson.title}</p>
                              <p className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                                {lang === 'bn' ? 'ভিডিও লেসন' : 'Video Lesson'} · {activeLesson.durationLabel || '15:00'}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="p-6 sm:p-8">
                      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                        <div>
                          <p className="text-xs font-medium text-rose-700">
                            {activeLesson.moduleTitle}
                          </p>
                          <h2 className="mt-1 text-xl font-bold text-slate-900">
                            {activeLesson.title}
                          </h2>
                        </div>
                        {hasActiveEnrollment && (
                          <button
                            type="button"
                            onClick={() => handleMarkLessonComplete(activeLesson.id)}
                            disabled={savingProgress || completedSet.has(activeLesson.id)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              completedSet.has(activeLesson.id)
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {completedSet.has(activeLesson.id)
                                ? lang === 'bn'
                                  ? 'সম্পন্ন'
                                  : 'Completed'
                                : lang === 'bn'
                                  ? 'সম্পন্ন চিহ্ন দিন'
                                  : 'Mark Complete'}
                            </span>
                          </button>
                        )}
                      </div>

                      {activeLesson.notesMarkdown && (
                        <FormattedStudyNotes markdown={activeLesson.notesMarkdown} />
                      )}
                      {activeLesson.attachmentUrl && (
                        <a href={activeLesson.attachmentUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-800 hover:bg-sky-100">
                          <FileText className="h-4 w-4" />
                          {lang === 'bn' ? 'Lecture Notes / PDF ডাউনলোড করুন' : 'Open Lecture Notes / PDF'}
                        </a>
                      )}

                      {activeLesson.type === 'quiz' && activeLesson.quizQuestions && (
                        <form onSubmit={handleSubmitLessonQuiz} className="mt-6 space-y-6">
                          <div
                            data-testid="exam-timer-bar"
                            className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 text-amber-950">
                              <Clock className="w-5 h-5 text-amber-700 shrink-0" />
                              <div>
                                <p className="text-xs font-extrabold">
                                  {lang === 'bn' ? 'লাইভ পরীক্ষা ও সময়সূচি' : 'Live Timed Quiz Mode'}
                                </p>
                                <p className="text-[11px] text-amber-800 font-mono tabular-nums">
                                  {String(Math.floor(examSecondsLeft / 60)).padStart(2, '0')}:
                                  {String(examSecondsLeft % 60).padStart(2, '0')}{' '}
                                  {lang === 'bn' ? 'অবশিষ্ট' : 'remaining'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setExamTimerRunning((r) => !r)}
                                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                              >
                                {examTimerRunning ? 'Pause' : 'Start Timer'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExamTimerRunning(false);
                                  setExamSecondsLeft(15 * 60);
                                }}
                                className="p-1.5 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-100 cursor-pointer"
                                aria-label="Reset quiz timer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {activeLesson.quizQuestions.map((q, qIdx) => (
                            <fieldset
                              key={q.id}
                              className="p-5 bg-slate-50 border border-slate-200 rounded-xl"
                            >
                              <legend className="text-sm font-bold text-slate-900 px-1">
                                {qIdx + 1}. {q.question}
                              </legend>
                              <div className="mt-3 space-y-2">
                                {q.options.map((opt, optIdx) => {
                                  const isSelected = selectedAnswers[q.id] === optIdx;
                                  return (
                                    <label
                                      key={opt}
                                      className={`flex items-center gap-3 p-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                                        isSelected
                                          ? 'bg-white border-slate-900 text-slate-900'
                                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`question-${q.id}`}
                                        checked={isSelected}
                                        onChange={() =>
                                          setSelectedAnswers((prev) => ({
                                            ...prev,
                                            [q.id]: optIdx,
                                          }))
                                        }
                                        className="accent-rose-600"
                                      />
                                      <span>{opt}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </fieldset>
                          ))}

                          {quizError && (
                            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                              {quizError}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <button
                              type="submit"
                              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              Submit Quiz Answers
                            </button>

                            {quizResult && (
                              <div className="text-sm font-semibold font-mono tabular-nums">
                                Score: {quizResult.scorePercent}% ({quizResult.correctCount}/
                                {quizResult.totalCount}) —{' '}
                                <span className={quizResult.passed ? 'text-emerald-700' : 'text-rose-600'}>
                                  {quizResult.passed ? 'PASSED' : 'TRY AGAIN'}
                                </span>
                              </div>
                            )}
                          </div>

                          {quizResult && quizResult.questionResults.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                              {quizResult.questionResults.map((qr, idx) => {
                                const qObj = activeLesson.quizQuestions?.find((item) => item.id === qr.questionId);
                                const correctOpt = qObj?.options[qr.correctIndex] || `Option ${qr.correctIndex + 1}`;
                                return (
                                  <div
                                    key={qr.questionId}
                                    className={`p-3 rounded-lg border text-xs ${
                                      qr.isCorrect
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                        : 'bg-rose-50 border-rose-200 text-rose-950'
                                    }`}
                                  >
                                    <p className="font-bold">
                                      Q{idx + 1}: {qr.isCorrect ? 'Correct' : 'Incorrect'} · Correct Answer: {correctOpt}
                                    </p>
                                    {qr.explanation && <p className="mt-1">{qr.explanation}</p>}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </form>
                      )}
                    </div>
                  </div>

                  {issuedCertId && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex items-center gap-3">
                      <Award className="w-7 h-7 text-emerald-700 shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-emerald-950">
                          Course Completed! Certificate Automatically Issued
                        </p>
                        <p className="text-xs font-mono text-emerald-800">
                          Certificate Verification ID: {issuedCertId}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'bn' ? 'কোর্স লেসনসমূহ' : 'Course Lessons'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {localCompleted.length} / {lessons.length} {lang === 'bn' ? 'সম্পন্ন' : 'completed'}
                </p>
              </div>
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {lessons.map((lesson) => {
                  const isSelected = lesson.id === activeLesson?.id;
                  const isDone = completedSet.has(lesson.id);
                  const locked = !hasActiveEnrollment && !isAdmin && !lesson.isFreePreview;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => {
                        setActiveLessonId(lesson.id);
                        setQuizResult(null);
                      }}
                      className={`w-full text-left px-5 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-rose-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : locked ? (
                          <Lock className="w-4 h-4 text-slate-400" />
                        ) : lesson.type === 'quiz' ? (
                          <HelpCircle className="w-4 h-4 text-amber-600" />
                        ) : lesson.type === 'reading' ? (
                          <FileText className="w-4 h-4 text-sky-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            isSelected ? 'text-rose-900 font-semibold' : 'text-slate-800'
                          }`}
                        >
                          {lesson.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {lesson.type} · {lesson.durationLabel || '10m'}
                          {lesson.isFreePreview && !hasActiveEnrollment ? ' · Free Preview' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
