import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/components/CourseDetailView.tsx', import.meta.url), 'utf8');

test('checkout modal course title wraps instead of truncating', () => {
  assert.match(source, /id="checkout-modal-title"[^>]*className="[^"]*whitespace-normal[^"]*break-words[^"]*\[overflow-wrap:anywhere\]/);
  assert.doesNotMatch(source, /id="checkout-modal-title"[^>]*className="[^"]*\btruncate\b/);
});
