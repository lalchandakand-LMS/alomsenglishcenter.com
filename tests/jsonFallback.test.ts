import assert from 'node:assert/strict';
import test from 'node:test';
import { parseJsonArray, parseJsonRecord } from '../server/utils/json.js';

test('parseJsonArray safely returns an empty array for malformed or incompatible data', () => {
  assert.deepEqual(parseJsonArray<string>('not-json'), []);
  assert.deepEqual(parseJsonArray<string>('{}'), []);
  assert.deepEqual(parseJsonArray<string>(''), []);
  assert.deepEqual(parseJsonArray<string>(null), []);
});

test('parseJsonArray preserves valid arrays', () => {
  assert.deepEqual(parseJsonArray<string>('["lesson-1","lesson-2"]'), ['lesson-1', 'lesson-2']);
});

test('parseJsonRecord safely returns an empty object for malformed or incompatible data', () => {
  assert.deepEqual(parseJsonRecord<number>('not-json'), {});
  assert.deepEqual(parseJsonRecord<number>('[]'), {});
  assert.deepEqual(parseJsonRecord<number>('null'), {});
  assert.deepEqual(parseJsonRecord<number>(undefined), {});
});

test('parseJsonRecord preserves valid records', () => {
  assert.deepEqual(parseJsonRecord<number>('{"quiz-1":85}'), { 'quiz-1': 85 });
});
