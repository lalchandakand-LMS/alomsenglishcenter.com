# 08 — Teacher Studio, Live Classes & Exam Engine

The **Teacher Studio** (`TeacherPanelView.tsx`) empowers faculty members (`teacher`, `admin`, `super_admin`) to publish courses, upload video/reading lessons, run live classes, build MCQ question banks, and grade student assignments.

> **বাংলা নির্দেশিকা:** শিক্ষক প্যানেল থেকে শুধুমাত্র অনুমোদিত শিক্ষক ও অ্যাডমিনরা কোর্স, ভিডিও লেসন, লাইভ ক্লাস, MCQ পরীক্ষার প্রশ্নব্যাংক এবং অ্যাসাইনমেন্ট মূল্যায়ন পরিচালনা করতে পারবেন।

---

## Teacher Capabilities

1. **Course Publishing (`POST /api/teacher/courses`)**:
   - Create courses with category track, level, BDT fee, bilingual title/subtitle, and duration.
2. **Lesson & Video Studio (`POST /api/teacher/courses/:courseId/lessons`)**:
   - Organize modules, embed safe YouTube/Vimeo/MP4 streams (`extractEmbedVideoUrl`), attach Markdown lecture notes, mark Free Preview lessons, or delete obsolete lessons.
3. **Live Class Scheduling (`POST /api/teacher/live-classes`)**:
   - Set branch or Online Studio location, date/time label, duration, seat limit, meeting URL, and toggle visibility (`PATCH /api/teacher/live-classes/:id/toggle`).
4. **Timed Exam & Question Bank Security**:
   - Create timed exams (`durationMinutes`, `passMarkPercent`) and append questions (`POST /api/exams/:examId/questions`).
   - **Anti-Cheat Enforcement**:
     - Students only access exams for courses where they hold an `active` or `completed` enrollment AND `exams.active = 1`.
     - Server strips `correctIndex` and `explanation` (`correctIndex: -1`) when serving questions to students (`GET /api/exams/:examId`).
     - Answers are graded server-side (`POST /api/exams/:examId/submit`) and logged to `exam_attempts`.
5. **Assignments & Grading (`PATCH /api/submissions/:submissionId/grade`)**:
   - Create course writing/speaking tasks and score student submissions with numeric marks and written feedback.
