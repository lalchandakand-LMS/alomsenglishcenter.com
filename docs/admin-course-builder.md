# Admin Course Builder

The Admin dashboard continues to use the existing **Courses**, **Modules & Lectures**, **Exams & Question Bank**, and **Assignments & Grading** workspaces. This feature does not introduce a second Course Management system.

## Curriculum

- A module is represented by the existing `lessons.module_title` value; the Admin curriculum groups lectures by that value.
- Renaming a module updates the module title on its existing lessons. It does not recreate lessons or change lesson IDs.
- Lecture order is persisted through the existing course lesson reorder endpoint. Up/Down controls remain available alongside drag-and-drop.
- Lesson quizzes are stored in the existing `lessons.quiz_json` field and edited with the lesson.

## Course details and SEO

Course description, learning outcomes, requirements, target audience, SEO title, and SEO description are stored on the existing course row. The additive migrations `013_course_details_and_seo.sql` are provided for MySQL and SQLite. An idempotent runtime compatibility repair also restores these columns on legacy installations that were baselined by the existing migration ledger.

The public course page renders the course details and outcomes. Server-rendered metadata prefers the course SEO title/description and falls back to the course content and summary.

## Lesson-linked assignments

Assignments remain in the existing `assignments` table. The optional `lesson_id` field associates a task with a lesson; an empty value keeps it at course level. The API verifies that a selected lesson belongs to the selected course. Existing assignments remain course-level after the additive migration `014_lesson_linked_assignments.sql`.

## Compatibility and safety

- Existing course, lesson, assignment, submission, enrollment, and progress identifiers are preserved.
- No destructive data migration or new module table is introduced.
- Both MySQL and SQLite receive matching schema migrations and legacy-column repair.
