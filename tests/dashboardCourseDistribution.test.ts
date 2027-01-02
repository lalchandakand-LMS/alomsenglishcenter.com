import assert from 'node:assert/strict';
import test from 'node:test';
import { getCourseDistribution } from '../src/components/DashboardCharts';
import { SEED_COURSES } from '../src/data/seedCatalog';
import { STORE_PRODUCT_CATEGORIES } from '../src/utils/lmsLogic';

test('course distribution excludes drafts and uses consistent rounded percentages', () => {
  const base = SEED_COURSES[0];
  const courses = [
    { ...base, category: 'A', published: true, trashed: false },
    { ...base, category: 'B', published: true, trashed: false },
    { ...base, category: 'B', published: true, trashed: false },
    { ...base, category: 'Draft', published: false },
    { ...base, category: 'Trash', published: true, trashed: true },
    { ...base, category: STORE_PRODUCT_CATEGORIES[0], published: true, trashed: false },
  ];
  assert.deepEqual(getCourseDistribution(courses, 'en').map(({ name, count, percent }) => ({ name, count, percent })), [
    { name: 'B', count: 2, percent: 67 },
    { name: 'A', count: 1, percent: 33 },
  ]);
});

test('course distribution groups overflow without colliding with an existing category', () => {
  const courses = ['A', 'B', 'C', 'D', 'Other categories', 'F', 'G'].map((category) => ({
    ...SEED_COURSES[0], category, published: true, trashed: false,
  }));
  const segments = getCourseDistribution(courses, 'en');
  assert.equal(segments.length, 6);
  assert.equal(new Set(segments.map((item) => item.id)).size, 6);
  assert.equal(segments.reduce((sum, item) => sum + item.count, 0), 7);
  assert.deepEqual(getCourseDistribution([], 'bn'), []);
});
