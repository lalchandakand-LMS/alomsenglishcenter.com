import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

test('student classroom groups published exams into module and full-course model-test sections', () => {
  const source = read('src/components/ClassroomPlayerView.tsx');
  assert.match(source, /selectedExamSection/);
  assert.match(source, /Module 1/);
  assert.match(source, /Module 2/);
  assert.match(source, /Module 3/);
  assert.match(source, /Model Test/);
  assert.match(source, /exam\.examType === 'model_test'/);
  assert.match(source, /filteredCourseExams\.map/);
  assert.match(source, /ex\.topicName/);
});

test('exam API validates academic classification and keeps correct answers hidden from students', () => {
  const source = read('server/routes/exams.ts');
  assert.match(source, /examType\?: 'practice' \| 'module_test' \| 'model_test' \| 'previous_question'/);
  assert.match(source, /moduleNumber !== null && \(!Number\.isInteger\(moduleNumber\)/);
  assert.match(source, /correctIndex: staff \? Number\(q\.correct_index\) : -1/);
  assert.match(source, /exam_type, module_number, topic_name, source_label/);
});

test('academic exam migration repairs only missing columns for legacy schemas', () => {
  const source = read('server/db/adapter.ts');
  assert.match(source, /file === '045_academic_exam_classification\.sql'/);
  assert.match(source, /if \(\!\(await hasColumn\(db, 'exams', column\)\)\)/);
  assert.match(source, /ALTER TABLE exams ADD COLUMN/);
});

test('teacher studio saves reusable questions and imports selected same-course questions into exams', () => {
  const route = read('server/routes/exams.ts');
  const api = read('src/lib/apiClient.ts');
  const ui = read('src/components/TeacherPanelView.tsx');
  assert.match(route, /examsRouter\.get\('\/question-bank'/);
  assert.match(route, /examsRouter\.post\('\/question-bank'/);
  assert.match(route, /questions\/from-bank/);
  assert.match(route, /Every selected question must belong to this exam course/);
  assert.match(api, /createQuestionBankItem/);
  assert.match(api, /addQuestionBankItemsToExam/);
  assert.match(ui, /Reusable Course Question Bank/);
  assert.match(ui, /Save to Question Bank/);
  assert.match(ui, /Add \{selectedBankQuestionIds\.length/);
});
