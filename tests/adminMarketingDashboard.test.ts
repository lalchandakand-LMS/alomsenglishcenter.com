import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('Marketing dashboard displays the unique visitor count returned by visitor analytics', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(dashboard, /todayVisitors:\s*visitors\.todayUniqueVisitors/);
  assert.match(dashboard, /label:\s*lang === 'bn' \? 'আজকের ভিজিটর' : "Today's visitors"/);
  assert.match(dashboard, /value:\s*marketingSnapshot\.loading \? '…' : marketingSnapshot\.error \? '—' : marketingSnapshot\.todayVisitors/);
  assert.match(dashboard, /value:\s*marketingSnapshot\.loading \? '…' : marketingSnapshot\.error \? '—' : marketingSnapshot\.activeCouponCount/);
  assert.match(dashboard, /value:\s*marketingSnapshot\.loading \? '…' : marketingSnapshot\.error \? '—' : marketingSnapshot\.trialBookingCount/);
  assert.match(dashboard, /Unique visitors today/);
});

test('Admin dashboard KPI fallbacks never count inactive enrollments or invent a zero for unavailable course stats', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(dashboard, /courseStats\?\.lowEnrolmentCount \?\? '—'/);
  assert.match(dashboard, /!courseStats \? <p[\s\S]*?Enrollment statistics are unavailable/);
  assert.match(dashboard, /courseStats\.lowEnrolmentCourses\.length \? <div[\s\S]*?courseStats\.lowEnrolmentCourses\.map/);
  assert.match(dashboard, /analyticsSummary\?\.activeEnrollments \?\? '—'/);
});
