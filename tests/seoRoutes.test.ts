import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInitialAppRoute } from '../src/utils/lmsLogic.js';

test('SEO category paths resolve to the category landing view', () => {
  assert.equal(parseInitialAppRoute('', '/courses').view, 'landing-category');
  assert.equal(parseInitialAppRoute('', '/courses/ielts').view, 'landing-category');
  assert.equal(parseInitialAppRoute('', '/courses/spoken-english/').view, 'landing-category');
});

test('SEO teacher and program paths resolve to their existing landing views', () => {
  assert.equal(parseInitialAppRoute('', '/teachers').view, 'landing-teachers');
  assert.equal(parseInitialAppRoute('', '/programs/ssc').view, 'landing-ssc');
  assert.equal(parseInitialAppRoute('', '/programs/hsc').view, 'landing-hsc');
  assert.equal(parseInitialAppRoute('', '/programs/class-5-8').view, 'landing-class');
  assert.equal(parseInitialAppRoute('', '/programs/english').view, 'landing-english');
  assert.equal(parseInitialAppRoute('', '/programs/skills').view, 'landing-skills');
  assert.equal(parseInitialAppRoute('', '/free-lessons').view, 'landing-free');
  assert.equal(parseInitialAppRoute('', '/store').view, 'landing-store');
});

test('existing course URLs and legacy query routes remain supported', () => {
  assert.equal(parseInitialAppRoute('', '/course/ielts-band-8').courseId, 'ielts-band-8');
  assert.equal(parseInitialAppRoute('?view=landing-category&category=IELTS', '/').view, 'landing-category');
  assert.equal(parseInitialAppRoute('?view=landing-teachers', '/').view, 'landing-teachers');
});
