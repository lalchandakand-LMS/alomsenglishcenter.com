import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const source = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HomeShowcaseSections.tsx'), 'utf8');

test('homepage exposes responsive bilingual exam categories without bypassing classroom access', () => {
  for (const category of ['preliminary', 'written', 'mcq', 'model', 'module', 'previous']) {
    assert.match(source, new RegExp(`id: '${category}'`));
  }
  assert.match(source, /grid-cols-2 lg:grid-cols-3/);
  assert.match(source, /onClick=\{onExploreCourses\}/);
  assert.match(source, /Enroll in a course and open its Classroom to take an exam/);
  assert.match(source, /কোর্সে ভর্তি হয়ে Classroom-এ প্রবেশ করুন/);
  assert.match(source, /homeSectionVisibility\?\.exams/);
});
