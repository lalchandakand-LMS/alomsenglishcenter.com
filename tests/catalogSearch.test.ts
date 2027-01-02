import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_COURSES } from '../src/data/seedCatalog';
import { filterCourses } from '../src/utils/lmsLogic';

test('catalog search matches Bengali subtitles and categories and excludes unpublished courses', () => {
  const base = SEED_COURSES[0];
  const courses = [
    { ...base, id: 'one', title: 'One', titleBn: '', subtitle: '', subtitleBn: 'বাংলা অনুশীলন', category: 'IELTS', published: true, trashed: false },
    { ...base, id: 'two', title: 'Two', titleBn: '', subtitle: '', subtitleBn: '', category: 'Grammar', published: false, trashed: false },
  ];
  assert.deepEqual(filterCourses(courses, { searchQuery: '  IELTS  ' }).map((course) => course.id), ['one']);
  assert.deepEqual(filterCourses(courses, { searchQuery: 'অনুশীলন' }).map((course) => course.id), ['one']);
  assert.deepEqual(filterCourses(courses, { searchQuery: 'Grammar' }), []);
});
