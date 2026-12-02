import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FolderPlus,
  Layers,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type { Course, CourseDeliveryMode, CourseLevel, Lesson, UserProfile } from '../../types/lms';
import {
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  extractEmbedVideoUrl,
  extractYoutubeVideoId,
  sanitizeSlug,
} from '../../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../../i18n/translations';
import { ImagePickerField } from '../ImagePickerField';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminCourseBuilderTabProps {
  courses: Course[];
  users?: UserProfile[];
  searchQuery: string;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
  lang: AppLanguage;
}

interface QuizDraftQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function AdminCourseBuilderTab({
  courses,
  users = [],
  searchQuery,
  onReload,
  onNotify,
  lang,
}: AdminCourseBuilderTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const q = searchQuery.trim().toLowerCase();
  const teacherAccounts = users.filter((u) => u.role === 'teacher');
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'online' | 'offline' | 'no-books'>('all');

  const [courseForm, setCourseForm] = useState({
    id: '',
    title: '',
    titleBn: '',
    subtitle: '',
    subtitleBn: '',
    category: 'IELTS',
    level: 'Intermediate' as CourseLevel,
    deliveryMode: 'online' as CourseDeliveryMode,
    instructorId: '',
    instructorName: 'Alomgir Hossain',
    priceBdt: 1500,
    originalPriceBdt: 2500,
    durationLabel: '12 Weeks',
    thumbnailUrl: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
    published: true,
    trashed: false,
  });
  const [savingCourse, setSavingCourse] = useState(false);

  const [builderCourseId, setBuilderCourseId] = useState<string>(courses[0]?.id || '');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonForm, setLessonForm] = useState<{
    title: string;
    moduleTitle: string;
    durationMinutes: number;
    videoUrl: string;
    notesMarkdown: string;
    isFreePreview: boolean;
    quizQuestions: QuizDraftQuestion[];
  }>({
    title: '',
    moduleTitle: 'Module 1: Core Foundations',
    durationMinutes: 18,
    videoUrl: '',
    notesMarkdown: '',
    isFreePreview: false,
    quizQuestions: [],
  });

  useEffect(() => {
    if (!builderCourseId && courses[0]?.id) {
      setBuilderCourseId(courses[0].id);
    }
  }, [builderCourseId, courses]);

  const loadCourseLessons = useCallback(async (cid: string) => {
    if (!cid) {
      setLessons([]);
      return;
    }
    setLoadingLessons(true);
    try {
      const res = await apiClient.getCourseLessons(cid);
      setLessons(res.lessons);
    } catch {
      setLessons([]);
    } finally {
      setLoadingLessons(false);
    }
  }, []);

  useEffect(() => {
    void loadCourseLessons(builderCourseId);
  }, [builderCourseId, loadCourseLessons]);

  const resetCourseForm = () =>
    setCourseForm({
      id: '',
      title: '',
      titleBn: '',
      subtitle: '',
      subtitleBn: '',
      category: 'IELTS',
      level: 'Intermediate',
      deliveryMode: 'online',
      instructorId: '',
      instructorName: 'Alomgir Hossain',
      priceBdt: 1500,
      originalPriceBdt: 2500,
      durationLabel: '12 Weeks',
      thumbnailUrl: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
      published: true,
      trashed: false,
    });

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    try {
      const slug = courseForm.id.trim() || sanitizeSlug(courseForm.title);
      const saved = await apiClient.saveAdminCourse({ ...courseForm, id: slug });
      onNotify(`Course "${saved.title}" saved successfully.`);
      setBuilderCourseId(saved.id);
      resetCourseForm();
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save course.');
    } finally {
      setSavingCourse(false);
    }
  };

  const resetLessonForm = () => {
    setEditingLessonId(null);
    setLessonForm({
      title: '',
      moduleTitle: 'Module 1: Core Foundations',
      durationMinutes: 18,
      videoUrl: '',
      notesMarkdown: '',
      isFreePreview: false,
      quizQuestions: [],
    });
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!builderCourseId) {
      onNotify('Select a course first before adding lessons.');
      return;
    }
    setSavingLesson(true);
    try {
      const cleanQuiz = lessonForm.quizQuestions
        .filter((qq) => qq.question.trim().length > 0 && qq.options.filter((o) => o.trim()).length >= 2)
        .map((qq) => {
          const cleanOptions = qq.options.map((o) => o.trim()).filter(Boolean);
          return {
            id: qq.id,
            question: qq.question.trim(),
            options: cleanOptions,
            correctIndex: Math.min(Math.max(0, qq.correctIndex), Math.max(0, cleanOptions.length - 1)),
            explanation: qq.explanation.trim(),
          };
        });

      const payload = {
        title: lessonForm.title.trim(),
        moduleTitle: lessonForm.moduleTitle.trim() || 'Module 1: Core Foundations',
        durationMinutes: Math.max(1, Number(lessonForm.durationMinutes || 15)),
        videoUrl: lessonForm.videoUrl.trim(),
        notesMarkdown: lessonForm.notesMarkdown,
        isFreePreview: lessonForm.isFreePreview,
        quizQuestions: cleanQuiz,
      };

      if (editingLessonId) {
        await apiClient.updateTeacherLesson(editingLessonId, payload);
        onNotify(`Updated lesson "${payload.title}".`);
      } else {
        await apiClient.addTeacherLesson(builderCourseId, payload);
        onNotify(`Added lesson "${payload.title}" to course.`);
      }
      resetLessonForm();
      await loadCourseLessons(builderCourseId);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save lesson.');
    } finally {
      setSavingLesson(false);
    }
  };

  const visibleCourses = courses.filter((c) => {
    const mode = c.deliveryMode || 'online';
    if (catalogFilter === 'online' && mode !== 'online') return false;
    if (catalogFilter === 'offline' && mode === 'online') return false;
    if (catalogFilter === 'no-books' && c.category === 'Book Store') return false;
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.instructorName.toLowerCase().includes(q)
    );
  });
  const selectedCourse = courses.find((c) => c.id === builderCourseId) || courses[0] || null;
  const detectedYtId = extractYoutubeVideoId(lessonForm.videoUrl);
  const videoEmbedPreview = extractEmbedVideoUrl(lessonForm.videoUrl);

  return (
    <div className="space-y-6" data-testid="admin-course-builder-tab">
      {/* 1. Course Creator & Editor */}
      <form onSubmit={handleSaveCourse} className={`rounded-2xl p-6 space-y-4 text-xs ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <FolderPlus className="w-4 h-4 text-blue-600" />
              <span>
                {courseForm.id ? `Edit Course (${courseForm.id})` : 'Course Builder — Create New Course'}
              </span>
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Create published or draft courses and manage complete video/notes/quiz lessons below.
            </p>
          </div>
          {courseForm.id && (
            <button
              type="button"
              onClick={resetCourseForm}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="cb-course-title" className="block font-semibold mb-1">
              Course Title (EN) *
            </label>
            <input
              id="cb-course-title"
              required
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              placeholder="e.g. IELTS Speaking Accelerator"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-title-bn" className="block font-semibold mb-1">
              Course Title (BN)
            </label>
            <input
              id="cb-course-title-bn"
              value={courseForm.titleBn}
              onChange={(e) => setCourseForm({ ...courseForm, titleBn: e.target.value })}
              placeholder="বাংলা শিরোনাম"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-cat" className="block font-semibold mb-1">
              Category *
            </label>
            <select
              id="cb-course-cat"
              value={courseForm.category}
              onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {[...COURSE_CATEGORIES, 'Admission', 'Job Preparation', 'Book Store'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cb-course-level" className="block font-semibold mb-1">
              Level
            </label>
            <select
              id="cb-course-level"
              value={courseForm.level}
              onChange={(e) =>
                setCourseForm({ ...courseForm, level: e.target.value as CourseLevel })
              }
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {COURSE_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="cb-course-subtitle" className="block font-semibold mb-1">
              Subtitle / Summary *
            </label>
            <input
              id="cb-course-subtitle"
              required
              value={courseForm.subtitle}
              onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
              placeholder="Concise learning outcome summary"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-price" className="block font-semibold mb-1">
              Price (BDT) *
            </label>
            <input
              id="cb-course-price"
              type="number"
              min={0}
              value={courseForm.priceBdt}
              onChange={(e) => setCourseForm({ ...courseForm, priceBdt: Number(e.target.value) })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-orig-price" className="block font-semibold mb-1">
              Original Price (BDT)
            </label>
            <input
              id="cb-course-orig-price"
              type="number"
              min={0}
              value={courseForm.originalPriceBdt}
              onChange={(e) =>
                setCourseForm({ ...courseForm, originalPriceBdt: Number(e.target.value) })
              }
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-duration" className="block font-semibold mb-1">
              Duration Label
            </label>
            <input
              id="cb-course-duration"
              value={courseForm.durationLabel}
              onChange={(e) => setCourseForm({ ...courseForm, durationLabel: e.target.value })}
              placeholder="e.g. 12 Weeks"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-delivery" className="block font-semibold mb-1">
              Delivery Mode *
            </label>
            <select
              id="cb-course-delivery"
              value={courseForm.deliveryMode}
              onChange={(e) =>
                setCourseForm({ ...courseForm, deliveryMode: e.target.value as CourseDeliveryMode })
              }
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="online">Online Course</option>
              <option value="offline">Offline Campus Course</option>
              <option value="hybrid">Hybrid (Online + Campus)</option>
            </select>
          </div>
          <div>
            <label htmlFor="cb-course-teacher-select" className="block font-semibold mb-1">
              Assign Teacher Account
            </label>
            <select
              id="cb-course-teacher-select"
              value={courseForm.instructorId}
              onChange={(e) => {
                const picked = teacherAccounts.find((t) => t.uid === e.target.value);
                setCourseForm({
                  ...courseForm,
                  instructorId: e.target.value,
                  instructorName: picked ? picked.displayName : courseForm.instructorName,
                });
              }}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="">-- Custom Instructor Name --</option>
              {teacherAccounts.map((t) => (
                <option key={t.uid} value={t.uid}>
                  {t.displayName} ({t.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cb-course-instructor" className="block font-semibold mb-1">
              Instructor Name *
            </label>
            <input
              id="cb-course-instructor"
              required
              value={courseForm.instructorName}
              onChange={(e) => setCourseForm({ ...courseForm, instructorName: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="cb-course-subtitle-bn" className="block font-semibold mb-1">
              Subtitle (BN)
            </label>
            <input
              id="cb-course-subtitle-bn"
              value={courseForm.subtitleBn}
              onChange={(e) => setCourseForm({ ...courseForm, subtitleBn: e.target.value })}
              placeholder="বাংলা সংক্ষিপ্ত বিবরণ"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
        </div>

        <ImagePickerField
          label="Course Thumbnail"
          value={courseForm.thumbnailUrl}
          onChange={(url) => setCourseForm({ ...courseForm, thumbnailUrl: url })}
          isDark={false}
          folder="courses"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={courseForm.published}
              onChange={(e) => setCourseForm({ ...courseForm, published: e.target.checked })}
              className="accent-blue-600"
            />
            <span>Publish immediately on website catalog</span>
          </label>
          <button
            type="submit"
            disabled={savingCourse}
            data-testid="admin-save-course-btn"
            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{savingCourse ? 'Saving...' : courseForm.id ? 'Update Course' : 'Create Course'}</span>
          </button>
        </div>
      </form>

      {/* 2. Interactive Curriculum & Lesson Builder */}
      <div className={`rounded-2xl p-6 space-y-5 text-xs ${panelCls}`} data-testid="curriculum-lesson-builder">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <Layers className="w-4 h-4 text-emerald-600" />
              <span>Curriculum &amp; Lesson Builder</span>
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Add video lectures, markdown lecture notes, free previews, and interactive lesson quizzes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="cb-active-course" className="font-bold text-slate-700">
              Editing Course:
            </label>
            <select
              id="cb-active-course"
              value={builderCourseId}
              onChange={(e) => {
                setBuilderCourseId(e.target.value);
                resetLessonForm();
              }}
              className={`h-9 px-3 rounded-lg border font-semibold ${inputCls}`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.lessonCount} lessons)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Lesson & Quiz Form */}
          <form onSubmit={handleSaveLesson} className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {editingLessonId ? 'Edit Lesson' : 'Add Lesson to Selected Course'}
              </h3>
              {editingLessonId && (
                <button
                  type="button"
                  onClick={resetLessonForm}
                  className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cb-lesson-title" className="block font-semibold mb-1">
                  Lesson Title *
                </label>
                <input
                  id="cb-lesson-title"
                  required
                  value={lessonForm.title}
                  onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                  placeholder="e.g. Cue Card Fluency Drills"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <div>
                <label htmlFor="cb-lesson-module" className="block font-semibold mb-1">
                  Module / Section *
                </label>
                <input
                  id="cb-lesson-module"
                  required
                  value={lessonForm.moduleTitle}
                  onChange={(e) => setLessonForm({ ...lessonForm, moduleTitle: e.target.value })}
                  placeholder="Module 1: Core Foundations"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="cb-lesson-video" className="block font-semibold mb-1">
                  YouTube Unlisted / Archive Video URL (Online &amp; Offline Courses)
                </label>
                <input
                  id="cb-lesson-video"
                  value={lessonForm.videoUrl}
                  onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
                  placeholder="https://youtu.be/... or https://www.youtube.com/watch?v=..."
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
                {lessonForm.videoUrl.trim() && (
                  <p className="text-[10px] mt-1 font-semibold text-emerald-700">
                    {detectedYtId
                      ? `YouTube Video Detected (ID: ${detectedYtId}) — Unlisted & Public links both supported cleanly.`
                      : videoEmbedPreview.kind !== 'none'
                        ? `Direct ${videoEmbedPreview.kind.toUpperCase()} embed ready`
                        : 'Enter a valid https:// YouTube, Vimeo, or MP4 video URL'}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="cb-lesson-duration" className="block font-semibold mb-1">
                  Duration (min)
                </label>
                <input
                  id="cb-lesson-duration"
                  type="number"
                  min={1}
                  value={lessonForm.durationMinutes}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, durationMinutes: Number(e.target.value) })
                  }
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
            </div>

            {videoEmbedPreview.kind !== 'none' && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 aspect-video max-h-44">
                {videoEmbedPreview.kind === 'iframe' ? (
                  <iframe
                    src={videoEmbedPreview.src}
                    title="Lesson Video Preview"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video src={videoEmbedPreview.src} controls className="w-full h-full object-contain" />
                )}
              </div>
            )}

            <div>
              <label htmlFor="cb-lesson-notes" className="block font-semibold mb-1">
                Lecture Notes (Markdown / Summary)
              </label>
              <textarea
                id="cb-lesson-notes"
                rows={3}
                value={lessonForm.notesMarkdown}
                onChange={(e) => setLessonForm({ ...lessonForm, notesMarkdown: e.target.value })}
                placeholder="Key vocabulary, formulas, and homework tasks..."
                className={`w-full p-3 rounded-lg border ${inputCls}`}
              />
            </div>

            {/* Inline Lesson Quiz Builder */}
            <div className={`rounded-xl p-3 space-y-2.5 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">
                  Lesson Quiz Questions ({lessonForm.quizQuestions.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLessonForm({
                      ...lessonForm,
                      quizQuestions: [
                        ...lessonForm.quizQuestions,
                        {
                          id: `qq-${Date.now()}-${lessonForm.quizQuestions.length + 1}`,
                          question: '',
                          options: ['', '', '', ''],
                          correctIndex: 0,
                          explanation: '',
                        },
                      ],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  + Add Quiz Question
                </button>
              </div>
              {lessonForm.quizQuestions.map((qq, idx) => (
                <div key={qq.id} className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-blue-700">Question {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setLessonForm({
                          ...lessonForm,
                          quizQuestions: lessonForm.quizQuestions.filter((item) => item.id !== qq.id),
                        })
                      }
                      className="text-rose-600 text-[11px] font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    placeholder="Question prompt"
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
                    placeholder="Options (comma separated, e.g. Option A, Option B, Option C, Option D)"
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
                      aria-label={`Correct option index for Q${idx + 1}`}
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={lessonForm.isFreePreview}
                  onChange={(e) =>
                    setLessonForm({ ...lessonForm, isFreePreview: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                <span>Free Preview Lesson</span>
              </label>

              <button
                type="submit"
                disabled={savingLesson}
                data-testid="admin-save-lesson-btn"
                className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingLesson ? 'Saving...' : editingLessonId ? 'Update Lesson' : 'Add Lesson'}</span>
              </button>
            </div>
          </form>

          {/* Curriculum List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Syllabus Lessons {selectedCourse ? `— ${selectedCourse.title}` : ''} ({lessons.length})
              </h3>
            </div>
            {loadingLessons ? (
              <p className={`py-8 text-center ${mutedText}`}>Loading lessons...</p>
            ) : lessons.length === 0 ? (
              <div className={`rounded-xl p-6 text-center ${subPanelCls}`}>
                <BookOpen className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="font-bold text-slate-700">No lessons added to this course yet.</p>
                <p className={`text-[11px] mt-1 ${mutedText}`}>
                  Use the form on the left to add video lessons, reading notes, or quizzes.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {lessons.map((l, idx) => (
                  <div
                    key={l.id}
                    className={`rounded-xl p-3 flex items-center justify-between gap-2 ${subPanelCls}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <p className="font-bold text-slate-900 truncate">{l.title}</p>
                        {l.isFreePreview && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            Free
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] mt-0.5 truncate ${mutedText}`}>
                        {l.moduleTitle || 'Module 1'} · {l.type} · {l.durationMinutes} min
                        {l.quizQuestions?.length ? ` · ${l.quizQuestions.length} Quiz Qs` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLessonId(l.id);
                          setLessonForm({
                            title: l.title,
                            moduleTitle: l.moduleTitle || 'Module 1: Core Foundations',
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
                        aria-label={`Edit lesson ${l.title}`}
                        className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiClient.deleteTeacherLesson(l.id);
                            onNotify(`Deleted lesson "${l.title}".`);
                            await loadCourseLessons(builderCourseId);
                            await onReload();
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to delete lesson.');
                          }
                        }}
                        aria-label={`Delete lesson ${l.title}`}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Courses Catalog & Trash Manager */}
      <div className={`rounded-2xl p-6 space-y-3 text-xs ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            All Courses ({visibleCourses.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'online', label: 'Online' },
                { id: 'offline', label: 'Offline / Hybrid' },
                { id: 'no-books', label: 'Hide Book Store' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCatalogFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  catalogFilter === f.id ? 'bg-[#2563EB] text-white' : subPanelCls
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2.5">
          {visibleCourses.map((c) => (
            <div
              key={c.id}
              className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 truncate">{c.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      c.deliveryMode === 'offline'
                        ? 'bg-orange-100 text-orange-800'
                        : c.deliveryMode === 'hybrid'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {c.deliveryMode || 'online'}
                  </span>
                  {c.trashed ? (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                      Trashed
                    </span>
                  ) : c.published ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      Published
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Draft
                    </span>
                  )}
                </div>
                <p className={`text-[11px] font-mono mt-0.5 ${mutedText}`}>
                  {c.category} · {c.instructorName} · {formatLocalizedBdt(c.priceBdt, lang)} · {c.lessonCount} lessons · {c.enrolledCount || 0} enrolled
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBuilderCourseId(c.id);
                    document.querySelector('[data-testid="curriculum-lesson-builder"]')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Manage Lessons</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCourseForm({
                      id: c.id,
                      title: c.title,
                      titleBn: c.titleBn || '',
                      subtitle: c.subtitle,
                      subtitleBn: c.subtitleBn || '',
                      category: c.category,
                      level: c.level,
                      deliveryMode: c.deliveryMode || 'online',
                      instructorId: c.instructorId || '',
                      instructorName: c.instructorName,
                      priceBdt: c.priceBdt,
                      originalPriceBdt: c.originalPriceBdt || c.priceBdt,
                      durationLabel: c.durationLabel || '12 Weeks',
                      thumbnailUrl: c.thumbnailUrl || '',
                      published: c.published,
                      trashed: Boolean(c.trashed),
                    });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold cursor-pointer"
                >
                  Edit
                </button>
                {c.trashed && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiClient.saveAdminCourse({ ...c, trashed: false, published: true });
                        onNotify(`Restored "${c.title}".`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to restore course.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiClient.deleteAdminCourse(c.id, Boolean(c.trashed));
                      onNotify(
                        c.trashed ? `Deleted "${c.title}" permanently.` : `Moved "${c.title}" to trash.`
                      );
                      await onReload();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to update course.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 text-rose-700 hover:text-white font-bold cursor-pointer"
                >
                  {c.trashed ? 'Delete Permanently' : 'Trash'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
