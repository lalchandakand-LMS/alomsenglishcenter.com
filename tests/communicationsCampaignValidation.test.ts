import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCampaign } from '../server/routes/communications.js';

const valid = {
  title: 'Winter admission',
  channel: 'sms',
  audienceType: 'all_students',
  audienceFilter: '',
  subject: '',
  messageBody: 'Admission is open.',
  htmlBody: '',
  scheduledAt: '',
};

test('communication campaign accepts a valid SMS draft', () => {
  assert.equal(cleanCampaign(valid)?.channel, 'sms');
});

test('SMS and combined campaigns reject messages longer than 1600 characters', () => {
  assert.equal(cleanCampaign({ ...valid, messageBody: 'x'.repeat(1601) }), null);
  assert.equal(cleanCampaign({ ...valid, channel: 'both', subject: 'Update', messageBody: 'x'.repeat(1601) }), null);
});

test('email campaigns retain the longer email body allowance', () => {
  const campaign = cleanCampaign({
    ...valid,
    channel: 'email',
    subject: 'Course update',
    messageBody: 'x'.repeat(1601),
  });
  assert.equal(campaign?.messageBody.length, 1601);
});

test('scheduled campaigns require an unambiguous future ISO timestamp with timezone', () => {
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  assert.equal(cleanCampaign({ ...valid, scheduledAt: 'tomorrow morning' }), null);
  assert.equal(cleanCampaign({ ...valid, scheduledAt: '2026-12-26T10:30:00' }), null);
  assert.equal(cleanCampaign({ ...valid, scheduledAt: past }), null, 'past schedules must not be accepted');
  assert.equal(cleanCampaign({ ...valid, scheduledAt: future })?.scheduledAt, future);
});


test('selected student campaigns accept up to 100 validated UIDs without truncating the saved audience', () => {
  const uids = Array.from({ length: 100 }, (_, index) => 'student-' + String(index).padStart(2, '0') + '-' + 'x'.repeat(48));
  const campaign = cleanCampaign({ ...valid, audienceType: 'selected', audienceFilter: uids.join(',') });
  assert.equal(campaign?.audienceFilter.split(',').length, 100);
  assert.equal(cleanCampaign({ ...valid, audienceType: 'selected', audienceFilter: Array.from({ length: 101 }, (_, index) => 'student-' + index).join(',') }), null);
  assert.equal(cleanCampaign({ ...valid, audienceType: 'selected', audienceFilter: 'x'.repeat(65) }), null);
});
