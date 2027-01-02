import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { getUpcomingAdminLiveClasses } from '../src/utils/adminDashboardData.js';

test('upcoming Admin live classes are sorted, bounded and exclude past or trashed rows', () => {
  const now = Date.parse('2026-12-22T09:00:00.000Z');
  const classes = [
    { id: 'later', scheduledIso: '2026-12-24T09:00:00.000Z', active: true },
    { id: 'past', scheduledIso: '2026-12-21T09:00:00.000Z', active: true },
    { id: 'soonest', scheduledIso: '2026-12-22T09:30:00.000Z', active: true },
    { id: 'paused', scheduledIso: '2026-12-22T10:00:00.000Z', active: false },
    { id: 'trashed', scheduledIso: '2026-12-22T09:15:00.000Z', active: true, trashed: true },
    { id: 'invalid', scheduledIso: 'not-a-date', active: true },
    { id: 'fourth', scheduledIso: '2026-12-23T09:00:00.000Z', active: true },
    { id: 'fifth', scheduledIso: '2026-12-23T10:00:00.000Z', active: true },
    { id: 'sixth', scheduledIso: '2026-12-23T11:00:00.000Z', active: true },
  ];
  const upcoming = getUpcomingAdminLiveClasses(classes, now, 5);
  assert.deepEqual(upcoming.map((item) => item.id), ['soonest', 'paused', 'fourth', 'fifth', 'sixth']);
  assert.equal(getUpcomingAdminLiveClasses(classes, now, 0).length, 0);
  assert.deepEqual(getUpcomingAdminLiveClasses([], now), [], 'an empty schedule must render an empty state');
  assert.deepEqual(getUpcomingAdminLiveClasses([{ id: 'past-only', scheduledIso: '2026-12-21T09:00:00.000Z' }], now), []);
});


test('attendance dashboard course count counts distinct non-empty course IDs', async () => {
  const { getDistinctAttendanceCourseCount } = await import('../src/utils/attendanceDashboardData.js');
  assert.equal(getDistinctAttendanceCourseCount([
    { courseId: 'course-a' },
    { courseId: 'course-a' },
    { courseId: 'course-b' },
    { courseId: '' },
    { courseId: null },
    {},
  ]), 2);
  assert.equal(getDistinctAttendanceCourseCount([]), 0);
});


test('course and payment module KPIs never substitute capped overview arrays for server totals', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const courseStart = dashboard.indexOf("if (tab === 'course-dashboard')");
  const paymentStart = dashboard.indexOf("if (tab === 'payments-dashboard')");
  const trialStart = dashboard.indexOf("if (tab === 'trial-bookings')");
  assert.ok(courseStart >= 0 && paymentStart > courseStart && trialStart > paymentStart);

  const courseDashboard = dashboard.slice(courseStart, paymentStart);
  assert.match(courseDashboard, /value: courseStats\?\.totalCourses \?\? '—'/);
  assert.match(courseDashboard, /value: courseStats\?\.publishedCount \?\? '—'/);
  assert.match(courseDashboard, /value: courseStats\?\.draftCount \?\? '—'/);
  assert.match(courseDashboard, /value: courseStats\?\.trashedCount \?\? '—'/);
  assert.match(courseDashboard, /value: courseStats\?\.lowStockCount \?\? '—'/);
  assert.match(courseDashboard, /Inventory statistics are unavailable/);
  assert.match(courseDashboard, /Enrollment statistics are unavailable/);
  assert.doesNotMatch(courseDashboard, /value: courseStats\?\.[A-Za-z]+ \?\? courses\./);

  const paymentDashboard = dashboard.slice(paymentStart, trialStart);
  assert.match(paymentDashboard, /totalPaymentTransactions \?\? '—'/);
  assert.match(paymentDashboard, /pendingPaymentCount \?\? '—'/);
  assert.match(paymentDashboard, /verifiedPaymentCount \?\? '—'/);
  assert.match(paymentDashboard, /verifiedRevenueBdt == null \? '—'/);
  assert.match(paymentDashboard, /todayRevenue == null \? '—'/);
  assert.match(paymentDashboard, /rejectedPaymentCount \?\? '—'/);
  assert.match(paymentDashboard, /paymentGatewayBreakdown = analyticsSummary\?\.paymentGatewayBreakdown \?\? \[\]/);
  assert.doesNotMatch(paymentDashboard, /payments\.length|verifiedPayments\.reduce|pendingPayments\.reduce|rejectedPayments\.length/);
});


test('marketing, admissions and attendance dashboards use complete server aggregates', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const marketingStart = dashboard.indexOf("if (tab === 'marketing-dashboard')");
  const admissionsStart = dashboard.indexOf("if (tab === 'admissions-dashboard')");
  const attendanceStart = dashboard.indexOf("if (tab === 'attendance-dashboard')");
  const liveStart = dashboard.indexOf("if (tab === 'live-classes-dashboard')");
  assert.ok(marketingStart >= 0 && admissionsStart > marketingStart && attendanceStart > admissionsStart && liveStart > attendanceStart);

  const marketing = dashboard.slice(marketingStart, admissionsStart);
  assert.match(marketing, /courseStats\?\.totalCourses \?\? '—'/);
  assert.match(marketing, /totalAdmissionApplications \?\? '—'/);
  assert.match(marketing, /admissionDirectory\.map/);
  assert.match(marketing, /admissionDirectoryLoading/);

  const admissions = dashboard.slice(admissionsStart, attendanceStart);
  assert.match(admissions, /totalAdmissionApplications \?\? '—'/);
  assert.match(admissions, /pendingAdmissionApplications \?\? '—'/);
  assert.match(admissions, /approvedApplications \?\? '—'/);
  assert.match(admissions, /rejectedApplications \?\? '—'/);
  assert.match(admissions, /const conversionRate = totalApplications == null \|\| approvedApplications == null/);
  assert.match(admissions, /admissionDirectory\.map/);

  const attendance = dashboard.slice(attendanceStart, liveStart);
  assert.match(attendance, /attendanceTotalToday/);
  assert.match(attendance, /todayTotal \?\? '—'/);
  assert.match(attendance, /attendanceCourseCountToday \?\? '—'/);
  assert.match(attendance, /attendanceEligibleTotal == null/);
  assert.match(attendance, /totalAttendanceRecords \?\? '—'/);
  assert.doesNotMatch(attendance, /\battendance\.length|todayAttendance\.filter/);
});

test('admission directory supports a pending-only server-side preview filter', () => {
  const api = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const routes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/admin.ts'), 'utf8');
  assert.match(api, /status\?: 'pending'/);
  assert.match(api, /status: filters\.status \|\| ''/);
  assert.match(routes, /const status = String\(req\.query\.status \|\| ''\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(routes, /clauses\.push\('status = \?'\)/);
  assert.match(routes, /Admission status filter must be pending/);
});


test('Live Classes dashboard never substitutes capped schedule rows for server totals and reports grading feed states', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const liveStart = dashboard.indexOf("if (tab === 'live-classes-dashboard')");
  const employeeStart = dashboard.indexOf("if (tab === 'employee-dashboard')");
  assert.ok(liveStart >= 0 && employeeStart > liveStart);
  const live = dashboard.slice(liveStart, employeeStart);
  assert.match(live, /todayLiveClassCount \?\? '—'/);
  assert.doesNotMatch(live, /todayLiveClasses\.length/);
  assert.match(live, /teachingOverviewStatus\.loading \? '…' : teachingOverviewStatus\.error \? '—' : pendingGradingCount/);
  assert.match(live, /teachingOverviewStatus\.loading \? '…' : teachingOverviewStatus\.error \? '—' : assignments\.length/);
  assert.match(live, /Grading queue is unavailable/);
  assert.match(live, /onClick=\{\(\) => void onReload\(\)\}/);

  const employee = dashboard.slice(employeeStart, dashboard.indexOf("if (tab === 'support')", employeeStart));
  assert.match(employee, /analyticsSummary\?\.teacherCount \?\? '—'/);
});

test('Admin teaching overview failures cannot render false zero grading or assignment KPIs', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(dashboard, /setTeachingOverviewStatus\(\{ loading: true, error: '' \}\)/);
  assert.match(dashboard, /setTeachingOverviewStatus\(\{ loading: false, error: '' \}\)/);
  assert.match(dashboard, /setTeachingOverviewStatus\(\{ loading: false, error: error instanceof Error/);
});


test('bulk attendance serializes confirmation-gated Admin writes and records individual failures', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const start = panels.indexOf('const saveBulkAttendance = async () =>');
  const end = panels.indexOf('const [courseOptionSearch', start);
  assert.ok(start >= 0 && end > start, 'bulk attendance save handler must exist');
  const handler = panels.slice(start, end);
  assert.match(handler, /for \(const student of selected\)/);
  assert.match(handler, /await adminApi\.recordAttendance\(/);
  assert.match(handler, /catch \(error\)/);
  assert.match(handler, /failed\.push\(student\.displayName \|\| student\.email\)/);
  assert.match(handler, /error\.message === 'Action cancelled by administrator\.'/);
  assert.match(handler, /cancelled = true;\s*break;/);
  assert.match(handler, /Remaining records were cancelled by the administrator\./);
  assert.match(handler, /failed\.length === 0 && !cancelled\) setBulkAttendanceStatuses\(\{\}\)/);
  assert.doesNotMatch(handler, /Promise\.allSettled|Promise\.all\(/,
    'confirmation-gated attendance writes must not overlap and reject each other');
});


test('Admin sidebar groups every operational workspace beneath its owning dashboard', () => {
  const dashboard = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8');
  const start = dashboard.indexOf('const navGroups: PortalNavGroup[] = [');
  const end = dashboard.indexOf('const handleSaveSettings', start);
  assert.ok(start >= 0 && end > start, 'Admin navigation groups must be declared before settings handlers');
  const nav = dashboard.slice(start, end);
  const dashboardParents = [
    'course-dashboard-menu',
    'payments-dashboard-menu',
    'marketing-dashboard-menu',
    'trial-bookings-menu',
    'admissions-dashboard-menu',
    'attendance-dashboard-menu',
    'employee-dashboard-menu',
    'support-dashboard-menu',
    'live-classes-dashboard-menu',
  ];
  for (const parent of dashboardParents) {
    const parentStart = nav.indexOf(`id: '${parent}'`);
    assert.ok(parentStart >= 0, `${parent} must be present`);
    const parentEnd = nav.indexOf('\n        },', parentStart);
    assert.ok(parentEnd > parentStart && nav.slice(parentStart, parentEnd).includes('children: ['), `${parent} must own a nested task menu`);
  }
  const ownedTasks = [
    'course-dashboard', 'courses', 'categories', 'lessons', 'batches', 'store',
    'payments-dashboard', 'payments', 'student-fee-ledger', 'refunds', 'coupons', 'finance',
    'marketing-dashboard', 'marketing', 'communications',
    'trial-bookings',
    'admissions-dashboard', 'enrollments', 'student-id-cards',
    'attendance-dashboard', 'attendance',
    'employee-dashboard', 'students', 'teachers', 'guardians', 'branches', 'users', 'employees',
    'support',
    'live-classes-dashboard', 'live-classes', 'exams', 'assignments', 'certificates',
  ];
  for (const taskId of ownedTasks) {
    assert.equal(nav.split(`id: '${taskId}'`).length - 1, 1, `${taskId} must appear exactly once under its dashboard`);
  }
  assert.match(nav, /groupLabel: lang === 'bn' \? 'কাজভিত্তিক ড্যাশবোর্ড' : 'Work Dashboards'/);
  assert.match(nav, /groupLabel: lang === 'bn' \? 'ওয়েবসাইট ও সিস্টেম' : 'Website & System'/);
  const settingsStart = nav.indexOf("id: 'settings-menu'");
  const settingsEnd = nav.indexOf("        { id: 'media'", settingsStart);
  assert.ok(settingsStart >= 0 && settingsEnd > settingsStart, 'Settings must be a parent menu');
  const settingsMenu = nav.slice(settingsStart, settingsEnd);
  assert.match(settingsMenu, /children: \[/);
  assert.match(settingsMenu, /id: 'app-control', label: lang === 'bn' \? 'সাধারণ সেটিংস' : 'Admin Setting'/, 'General Settings must be labelled Admin Setting in English');
  assert.match(settingsMenu, /id: 'cms', label: lang === 'bn' \? 'ওয়েবসাইট সেটিংস' : 'Website Settings'/, 'Website & Slider must be renamed Website Settings');
  assert.ok(settingsMenu.indexOf("id: 'cms'") < settingsMenu.indexOf("id: 'app-control'"), 'Website Settings must appear above Admin Setting');
  assert.equal(nav.split("id: 'cms'").length - 1, 1, 'Website Settings must appear only once');
});


test('attendance entry reloads student options after the Admin switches into the attendance tab', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(panels, /\}, \[adminApi, tab, userOptionSearch, userOptionsRefreshKey\]\);/, 'student and teacher options must refresh when the tab becomes active, including after Admin PIN unlock');
  assert.match(panels, /data-testid="attendance-records-panel"/);
  assert.match(panels, /self-start rounded-2xl/);
  assert.ok(panels.includes('No attendance records match the selected filters.'), 'filtered empty state must be explicit');
});


test('Admin Trash does not render the course creation workspace', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const start = panels.indexOf("if (tab === 'courses' || tab === 'store' || tab === 'trash')");
  assert.ok(start >= 0, 'course, store and trash workspace must be present');
  const workspace = panels.slice(start);
  assert.match(workspace, /tab === 'trash' \? 'AEC RECOVERY CENTER'/);
  assert.match(workspace, /tab === 'trash' \? 'Trash'/);
  assert.match(workspace, /tab !== 'trash' && <button/);
  assert.match(workspace, /tab !== 'trash' && <div className="grid grid-cols-2/);
  assert.match(workspace, /tab !== 'trash' && courseEditorOpen/);
  assert.match(workspace, /'Deleted Courses'/);
  assert.match(workspace, /admin-trash-workspace/);
});

test('every operational Admin dashboard KPI card is an accessible button with a matching module destination', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const card = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminModuleDashboard.tsx'), 'utf8');
  assert.match(card, /<button key=\{stat\.label\} type="button" onClick=\{stat\.onClick\}/);
  assert.match(card, /aria-label=\{\x60\$\{stat\.label\}: \$\{stat\.value\}/);
  assert.match(card, /focus-visible:ring-2/);

  const expectedDashboards = [
    ['course-dashboard', 8],
    ['payments-dashboard', 7],
    ['marketing-dashboard', 6],
    ['admissions-dashboard', 7],
    ['attendance-dashboard', 9],
    ['live-classes-dashboard', 4],
    ['employee-dashboard', 4],
  ];
  for (const [tab, expectedCount] of expectedDashboards) {
    const start = panels.indexOf(`if (tab === '${tab}')`);
    const next = panels.indexOf('\n  if (tab === ', start + 1);
    assert.ok(start >= 0 && next > start, `${tab} dashboard must exist`);
    const dashboard = panels.slice(start, next);
    const statsStart = dashboard.indexOf('stats={[');
    const statsEnd = dashboard.indexOf(']}', statsStart);
    assert.ok(statsStart >= 0 && statsEnd > statsStart, `${tab} KPI list must exist`);
    const stats = dashboard.slice(statsStart, statsEnd);
    const entries = [...stats.matchAll(/\{\s*label:[\s\S]*?\},/g)];
    assert.equal(entries.length, expectedCount, `${tab} should expose all expected KPI cards`);
    for (const entry of entries) {
      assert.match(entry[0], /onClick: \(\) => onSelectTab\('[a-z-]+'\)/, `${tab} KPI "${entry[0].slice(0, 100)}" must navigate to a real module`);
    }
  }

  const paymentStart = panels.indexOf("if (tab === 'payments-dashboard')");
  const paymentEnd = panels.indexOf("if (tab === 'trial-bookings')", paymentStart);
  const payments = panels.slice(paymentStart, paymentEnd);
  const paymentStatsStart = payments.indexOf('stats={[');
  const paymentStatsEnd = payments.indexOf(']}', paymentStatsStart);
  const paymentStats = payments.slice(paymentStatsStart, paymentStatsEnd);
  assert.equal((paymentStats.match(/onClick: \(\) => onSelectTab\('payments'\)/g) || []).length, 5);
  assert.equal((paymentStats.match(/onClick: \(\) => onSelectTab\('finance'\)/g) || []).length, 2);
  assert.match(payments, /View all|সব দেখুন/);
  assert.match(payments, /paymentGatewayBreakdown\.map\(\(item\)=\u003e<button key=\{item\.gateway\} type="button" onClick=\{\(\) => onSelectTab\('payments'\)\}/);

  const courseStart = panels.indexOf("if (tab === 'course-dashboard')");
  const courseEnd = panels.indexOf("if (tab === 'payments-dashboard')", courseStart);
  const courses = panels.slice(courseStart, courseEnd);
  for (const destination of ['courses', 'trash', 'store', 'categories', 'live-classes']) {
    assert.ok(courses.includes(`onClick: () => onSelectTab('${destination}')`), `Course KPI cards must link to ${destination}`);
  }
});


test('communications dashboard KPI cards navigate to campaign history and provider status', () => {
  const communications = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminCommunicationsTab.tsx'), 'utf8');
  const statsStart = communications.indexOf('  const stats = [');
  const statsEnd = communications.indexOf('  ];', statsStart);
  assert.ok(statsStart >= 0 && statsEnd > statsStart, 'communications KPI list must exist');
  const stats = communications.slice(statsStart, statsEnd);
  const entries = [...stats.matchAll(/\{ label:[\s\S]*?\},/g)];
  assert.equal(entries.length, 4);
  for (const entry of entries) {
    assert.match(entry[0], /onClick: \(\) => document\.getElementById\('aec-communication-(?:campaign-history|provider-status)'\)/);
  }
  assert.match(communications, /id="aec-communication-campaign-history"/);
  assert.match(communications, /id="aec-communication-provider-status"/);
});

test('Admin app viewport is constrained to the dynamic viewport to prevent content below the Admin footer', async () => {
  const source = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(source, /activeView === ['"]admin['"] \? ['"]h-dvh min-h-0 overflow-hidden['"] : ['"]min-h-screen['"]/);
  assert.match(source, /data-testid=\{activeView === ['"]admin['"] \? ['"]admin-app-viewport['"] : undefined\}/);
});


test('Admin Record Attendance supports catalog courses when a student has no enrollment row', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  const portalRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'), 'utf8');
  assert.match(panels, /const eligibleCourses = courses\.filter\(\(course\) => !course\.trashed && !isStoreProductCategory\(course\.category\)\)/);
  assert.match(panels, /Admin attendance override/);
  assert.match(panels, /attendanceStudentCourseIds\.length === 0/);
  assert.match(portalRoutes, /if \(!enrollment && !isAdmin\)/, 'non-admin attendance must remain restricted to enrolled students');
  assert.match(portalRoutes, /const adminEnrollmentOverride = isAdmin && !enrollment/);
  assert.match(portalRoutes, /attendance_enrollment_override/);
  assert.match(portalRoutes, /no enrollment was created/);
});

test('Record Attendance options refresh retries student and teacher directories independently', () => {
  const panels = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(panels, /Promise\.allSettled\(\[/);
  assert.match(panels, /getAdminUserOptions\(\{ role: 'student', search: userOptionSearch, limit: 100 \}\)/);
  assert.match(panels, /getAdminUserOptions\(\{ role: 'teacher', activeOnly: true, search: userOptionSearch, limit: 100 \}\)/);
  assert.match(panels, /setUserOptionsRefreshKey\(\(key\) => key \+ 1\)/);
  assert.match(panels, /getAdminAttendanceStudentCourses\(selectedAttendanceStudentId\)/);
});
