import assert from 'node:assert/strict';
import test from 'node:test';
import { isClassroomSignalAfterCursor } from '../apps/mobile/src/liveClassroomSignalCursor.js';

test('classroom signal cursor advances to a newer timestamp', () => {
  assert.equal(isClassroomSignalAfterCursor(
    { createdAt: '2026-12-11T10:00:01.000Z', id: 'a' },
    { createdAt: '2026-12-11T10:00:00.000Z', id: 'z' },
  ), true);
});

test('classroom signal cursor orders signals sharing the same timestamp by ID', () => {
  const cursor = { createdAt: '2026-12-11T10:00:00.000Z', id: 'signal-2' };
  assert.equal(isClassroomSignalAfterCursor({ ...cursor, id: 'signal-3' }, cursor), true);
  assert.equal(isClassroomSignalAfterCursor({ ...cursor, id: 'signal-1' }, cursor), false);
  assert.equal(isClassroomSignalAfterCursor({ ...cursor }, cursor), false);
});

test('classroom signal cursor rejects older timestamps even with a larger ID', () => {
  assert.equal(isClassroomSignalAfterCursor(
    { createdAt: '2026-12-10T10:00:00.000Z', id: 'zzzz' },
    { createdAt: '2026-12-11T10:00:00.000Z', id: 'a' },
  ), false);
});
