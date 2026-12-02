import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadOrCreateLocalSecret } from '../server/config/env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCourseProgress,
  calculateDiscountedPrice,
  computeAdminAnalytics,
  computeAnalyticsSeries,
  computeCourseProgressBreakdown,
  computePaymentSummary,
  computeTopStudents,
  filterCourses,
  getAcademicTimelineSteps,
  gradeQuiz,
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  isSafeNavigationUrl,
  normalizeHeroSunConfig,
  reorderCarouselSlides,
  validateAnalyticsStack,
  validateCourseDraft,
} from '../src/utils/lmsLogic.js';
import type { Course, Enrollment, HeroSliderItem, PaymentTransaction, QuizQuestion, UserProfile } from '../src/types/lms.js';

test('calculateDiscountedPrice clamps bounds and computes exact savings', () => {
  assert.deepEqual(calculateDiscountedPrice(2450, 20), {
    finalPriceBdt: 1960,
    savingsBdt: 490,
  });
  assert.deepEqual(calculateDiscountedPrice(1000, 150), {
    finalPriceBdt: 0,
    savingsBdt: 1000,
  });
  assert.deepEqual(calculateDiscountedPrice(-200, 25), {
    finalPriceBdt: 0,
    savingsBdt: 0,
  });
});

test('gradeQuiz computes scorePercent and pass/fail accurately', () => {
  const questions: QuizQuestion[] = [
    { id: 'q1', question: 'Q1', options: ['A', 'B'], correctIndex: 1, explanation: '' },
    { id: 'q2', question: 'Q2', options: ['A', 'B'], correctIndex: 0, explanation: '' },
    { id: 'q3', question: 'Q3', options: ['A', 'B'], correctIndex: 1, explanation: '' },
  ];
  const passRes = gradeQuiz(questions, { q1: 1, q2: 0, q3: 0 }, 60);
  assert.equal(passRes.correctCount, 2);
  assert.equal(passRes.scorePercent, 67);
  assert.equal(passRes.passed, true);

  const failRes = gradeQuiz(questions, { q1: 0, q2: 1, q3: 0 }, 60);
  assert.equal(failRes.correctCount, 0);
  assert.equal(failRes.scorePercent, 0);
  assert.equal(failRes.passed, false);
});

test('calculateCourseProgress deduplicates completed lesson IDs', () => {
  assert.equal(calculateCourseProgress(['l1', 'l1', 'l2'], 4), 50);
  assert.equal(calculateCourseProgress(['l1', 'l2', 'l3'], 3), 100);
  assert.equal(calculateCourseProgress(['l1'], 0), 0);
});

test('validateCourseDraft enforces slug, lengths, and BDT range', () => {
  assert.equal(
    validateCourseDraft({
      id: 'ielts-pro',
      title: 'IELTS Pro Batch',
      subtitle: 'Academic & GT Band 8.0 preparation',
      instructorName: 'Alomgir Hossain',
      priceBdt: 2450,
    }),
    null
  );
  assert.ok(
    validateCourseDraft({
      id: 'x',
      title: 'Ok',
      subtitle: 'Valid subtitle',
      instructorName: 'Alom',
      priceBdt: 100,
    })
  );
  assert.ok(
    validateCourseDraft({
      id: 'valid-slug',
      title: 'Valid Course',
      subtitle: 'Valid subtitle',
      instructorName: 'Alom',
      priceBdt: -5,
    })
  );
});

test('reorderCarouselSlides swaps order cleanly without mutating input', () => {
  const slides: HeroSliderItem[] = [
    {
      id: 's1',
      titleBn: '১',
      titleEn: 'One',
      subtitleBn: '',
      subtitleEn: '',
      ctaBn: 'Go',
      ctaEn: 'Go',
      imageUrl: '/assets/a.jpg',
      active: true,
      order: 1,
    },
    {
      id: 's2',
      titleBn: '২',
      titleEn: 'Two',
      subtitleBn: '',
      subtitleEn: '',
      ctaBn: 'Go',
      ctaEn: 'Go',
      imageUrl: '/assets/b.jpg',
      active: true,
      order: 2,
    },
    {
      id: 's3',
      titleBn: '৩',
      titleEn: 'Three',
      subtitleBn: '',
      subtitleEn: '',
      ctaBn: 'Go',
      ctaEn: 'Go',
      imageUrl: '/assets/c.jpg',
      active: true,
      order: 3,
    },
  ];

  const movedDown = reorderCarouselSlides(slides, 's1', 'down');
  assert.deepEqual(
    movedDown.map((s) => `${s.id}:${s.order}`),
    ['s2:1', 's1:2', 's3:3']
  );
  const movedUp = reorderCarouselSlides(movedDown, 's3', 'up');
  assert.deepEqual(
    movedUp.map((s) => `${s.id}:${s.order}`),
    ['s2:1', 's3:2', 's1:3']
  );
  assert.equal(slides[0].order, 1);
});

test('getAcademicTimelineSteps returns 4 structured phases for HSC and SSC', () => {
  const hscBn = getAcademicTimelineSteps('hsc', 'HSC 26', 'bn');
  const sscEn = getAcademicTimelineSteps('ssc', 'SSC 28', 'en');
  assert.equal(hscBn.length, 4);
  assert.equal(sscEn.length, 4);
  assert.ok(hscBn[0].monthLabel.includes('HSC 26'));
  assert.equal(sscEn[0].monthLabel, 'Jul - Sep');
});

test('isSafeImageSrc blocks javascript URIs and accepts valid local/https/data URIs', () => {
  assert.equal(isSafeImageSrc('/assets/hero.jpg'), true);
  assert.equal(isSafeImageSrc('https://cdn.example.com/banner.webp'), true);
  assert.equal(isSafeImageSrc('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageSrc('javascript:alert(1)'), false);
  assert.equal(isSafeImageSrc('//evil.example.com/a.png'), false);
  assert.equal(isSafeImageSrc(''), false);
});

test('validateAnalyticsStack validates IDs strictly and normalizes CDN URL', () => {
  const valid = validateAnalyticsStack({
    fbPixelId: '123456789012',
    gaMeasurementId: 'g-abc12345',
    hotjarSiteId: '4567890',
    gtmContainerId: 'gtm-xyz123',
    cdnBaseUrl: 'https://cdn.alomsenglishcenter.com/',
  });
  assert.equal(valid.validFbPixelId, '123456789012');
  assert.equal(valid.validGaId, 'G-ABC12345');
  assert.equal(valid.validHotjarId, '4567890');
  assert.equal(valid.validGtmId, 'GTM-XYZ123');
  assert.equal(valid.validCdnBaseUrl, 'https://cdn.alomsenglishcenter.com');

  const invalid = validateAnalyticsStack({
    fbPixelId: 'abc<script>',
    gaMeasurementId: 'bad-id',
    cdnBaseUrl: 'http://insecure.example.com',
  });
  assert.equal(invalid.validFbPixelId, null);
  assert.equal(invalid.validGaId, null);
  assert.equal(invalid.validCdnBaseUrl, null);
});

test('filterCourses, computeAdminAnalytics, and computePaymentSummary aggregate correctly', () => {
  const courses: Course[] = [
    {
      id: 'c1',
      title: 'IELTS Mastery',
      subtitle: 'Band 8',
      category: 'IELTS',
      level: 'Intermediate',
      instructorName: 'Alomgir',
      priceBdt: 2450,
      durationLabel: '12w',
      rating: 4.9,
      enrolledCount: 100,
      lessonCount: 10,
      published: true,
    },
    {
      id: 'c2',
      title: 'Hidden Draft',
      subtitle: 'Internal',
      category: 'Spoken English',
      level: 'Beginner',
      instructorName: 'Nusrat',
      priceBdt: 1000,
      durationLabel: '8w',
      rating: 4.5,
      enrolledCount: 0,
      lessonCount: 5,
      published: false,
      trashed: false,
    },
  ];
  assert.equal(filterCourses(courses, { category: 'IELTS' }).length, 1);
  assert.equal(filterCourses(courses, { includeUnpublished: true }).length, 2);

  const enrollments: Enrollment[] = [
    {
      id: 'e1',
      userId: 'u1',
      courseId: 'c1',
      enrolledAt: '2026-11-01',
      completedLessonIds: ['l1'],
      quizScores: {},
      progressPercent: 80,
      amountPaidBdt: 1960,
      status: 'active',
    },
    {
      id: 'e2',
      userId: 'u2',
      courseId: 'c1',
      enrolledAt: '2026-11-02',
      completedLessonIds: [],
      quizScores: {},
      progressPercent: 0,
      amountPaidBdt: 2450,
      status: 'suspended',
    },
  ];
  const analytics = computeAdminAnalytics(courses, enrollments);
  assert.equal(analytics.totalRevenueBdt, 1960);
  assert.equal(analytics.publishedCoursesCount, 1);
  assert.equal(analytics.draftCoursesCount, 1);

  const txs: PaymentTransaction[] = [
    {
      id: 't1',
      txId: 'TX1',
      userId: 'u1',
      studentName: 'S1',
      studentEmail: 's1@test.com',
      courseId: 'c1',
      courseTitle: 'IELTS',
      gateway: 'bkash',
      amountBdt: 1960,
      status: 'verified',
      createdAt: '2026-11-01',
    },
    {
      id: 't2',
      txId: 'TX2',
      userId: 'u2',
      studentName: 'S2',
      studentEmail: 's2@test.com',
      courseId: 'c1',
      courseTitle: 'IELTS',
      gateway: 'nagad',
      amountBdt: 1250,
      status: 'pending',
      createdAt: '2026-11-02',
    },
  ];
  const summary = computePaymentSummary(txs);
  assert.equal(summary.verifiedRevenueBdt, 1960);
  assert.equal(summary.pendingRevenueBdt, 1250);
  assert.equal(summary.verifiedCount, 1);
  assert.equal(summary.pendingCount, 1);
});

test('isSafeNavigationUrl and isSafeExternalHttpUrl reject dangerous schemes', () => {
  assert.equal(isSafeNavigationUrl('/?view=landing-english'), true);
  assert.equal(isSafeNavigationUrl('#catalog'), true);
  assert.equal(isSafeNavigationUrl('https://alomsenglishcenter.com/ielts'), true);
  assert.equal(isSafeNavigationUrl('javascript:alert(1)'), false);
  assert.equal(isSafeNavigationUrl('data:text/html,<script>1</script>'), false);
  assert.equal(isSafeNavigationUrl('//evil.example.com'), false);

  assert.equal(isSafeExternalHttpUrl('https://meet.google.com/abc-defg-hij'), true);
  assert.equal(isSafeExternalHttpUrl('http://localhost:3000/test'), true);
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalHttpUrl('/relative/only'), false);
});

test('production secrets must be explicitly configured and development secrets persist across restarts', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aec-secret-test-'));
  try {
    assert.throws(() => loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'production', undefined), /Production requires SESSION_SECRET/);
    assert.throws(() => loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'production', 'replace_with_secret'), /Production requires SESSION_SECRET/);
    assert.throws(() => loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'production', 'too-short'), /Production requires SESSION_SECRET/);
    const configured = 'a'.repeat(64);
    assert.equal(loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'production', configured), configured);
    const first = loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'development', undefined);
    const second = loadOrCreateLocalSecret('SESSION_SECRET', tempRoot, 'development', undefined);
    assert.match(first, /^[a-f0-9]{64}$/);
    assert.equal(second, first);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('computeCourseProgressBreakdown computes completed, in-progress, and not-started splits', () => {
  const empty = computeCourseProgressBreakdown([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.overallPercent, 0);

  const enrollments: Enrollment[] = [
    {
      id: 'e1',
      userId: 's1',
      courseId: 'c1',
      enrolledAt: '2026-10-01T10:00:00Z',
      completedLessonIds: ['l1', 'l2'],
      quizScores: {},
      progressPercent: 100,
      status: 'completed',
    },
    {
      id: 'e2',
      userId: 's2',
      courseId: 'c1',
      enrolledAt: '2026-10-05T10:00:00Z',
      completedLessonIds: ['l1'],
      quizScores: {},
      progressPercent: 50,
      status: 'active',
    },
    {
      id: 'e3',
      userId: 's3',
      courseId: 'c1',
      enrolledAt: '2026-10-10T10:00:00Z',
      completedLessonIds: [],
      quizScores: {},
      progressPercent: 0,
      status: 'active',
    },
    {
      id: 'e4',
      userId: 's4',
      courseId: 'c1',
      enrolledAt: '2026-10-11T10:00:00Z',
      completedLessonIds: [],
      quizScores: {},
      progressPercent: 0,
      status: 'suspended',
    },
  ];
  const res = computeCourseProgressBreakdown(enrollments);
  assert.equal(res.total, 3);
  assert.equal(res.completedCount, 1);
  assert.equal(res.inProgressCount, 1);
  assert.equal(res.notStartedCount, 1);
  assert.equal(res.completedPercent + res.inProgressPercent + res.notStartedPercent, 100);
  assert.equal(res.overallPercent, 50);
});

test('computeTopStudents ranks students by average progress and excludes non-students', () => {
  const users: UserProfile[] = [
    { id: 's1', uid: 's1', email: 'sadia@test.com', displayName: 'Sadia Akter', role: 'student', active: true, createdAt: '2026-09-01T00:00:00Z' },
    { id: 's2', uid: 's2', email: 'rahim@test.com', displayName: 'Rahim Ahmed', role: 'student', active: true, createdAt: '2026-09-05T00:00:00Z' },
    { id: 'a1', uid: 'a1', email: 'admin@test.com', displayName: 'Admin', role: 'admin', active: true, createdAt: '2026-08-01T00:00:00Z' },
  ];
  const courses: Course[] = [
    { id: 'c1', title: 'Spoken English', subtitle: 'Batch', category: 'Spoken English', level: 'Beginner', instructorName: 'Alom', priceBdt: 1500, lessonCount: 10, published: true },
  ];
  const enrollments: Enrollment[] = [
    { id: 'e1', userId: 's2', courseId: 'c1', enrolledAt: '2026-09-10', completedLessonIds: ['l1'], quizScores: {}, progressPercent: 60, status: 'active' },
    { id: 'e2', userId: 's1', courseId: 'c1', enrolledAt: '2026-09-10', completedLessonIds: ['l1', 'l2'], quizScores: {}, progressPercent: 98, status: 'active' },
    { id: 'e3', userId: 'a1', courseId: 'c1', enrolledAt: '2026-09-10', completedLessonIds: ['l1', 'l2'], quizScores: {}, progressPercent: 100, status: 'completed' },
  ];

  const top = computeTopStudents(users, enrollments, courses, 3);
  assert.equal(top.length, 2);
  assert.equal(top[0].displayName, 'Sadia Akter');
  assert.equal(top[0].progressPercent, 98);
  assert.equal(top[1].displayName, 'Rahim Ahmed');
});

test('computeAnalyticsSeries returns exact month buckets anchored at reference date', () => {
  const users: UserProfile[] = [
    { id: 's1', uid: 's1', email: 's1@test.com', displayName: 'S1', role: 'student', active: true, createdAt: '2026-07-10T00:00:00Z' },
    { id: 's2', uid: 's2', email: 's2@test.com', displayName: 'S2', role: 'student', active: true, createdAt: '2026-10-12T00:00:00Z' },
  ];
  const courses: Course[] = [
    { id: 'c1', title: 'IELTS', subtitle: 'Pro', category: 'IELTS', level: 'Intermediate', instructorName: 'Alom', priceBdt: 2000, lessonCount: 12, published: true },
  ];
  const enrollments: Enrollment[] = [
    { id: 'e1', userId: 's1', courseId: 'c1', enrolledAt: '2026-08-05T00:00:00Z', completedLessonIds: ['l1'], quizScores: {}, progressPercent: 50, status: 'active' },
  ];

  const series = computeAnalyticsSeries(users, enrollments, courses, 6, new Date('2026-11-15T00:00:00Z'));
  assert.equal(series.length, 6);
  assert.deepEqual(
    series.map((p) => p.label),
    ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
  );
  assert.equal(series[0].students, 0);
  assert.equal(series[1].students, 1);
  assert.equal(series[5].students, 2);
  assert.equal(series[5].enrollments, 1);
});

test('normalizeHeroSunConfig returns sane defaults, clamps bounds, and validates colors', () => {
  const defaults = normalizeHeroSunConfig(undefined);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.animated, true);
  assert.equal(defaults.coreColor, '#F59E0B');
  assert.equal(defaults.horizonColor, '#EA580C');
  assert.equal(defaults.speedSec, 28);
  assert.equal(defaults.intensityPercent, 75);
  assert.equal(defaults.sizePx, 340);

  const clamped = normalizeHeroSunConfig({
    heroSunEnabled: true,
    animationsEnabled: false,
    heroSunColor: 'not-a-color',
    heroGlowColor: '#38BDF8',
    heroSunHorizonColor: '#10B981',
    heroSunSpeedSec: 2,
    heroSunIntensity: 250,
    heroSunSizePx: 1200,
  });
  assert.equal(clamped.enabled, true);
  assert.equal(clamped.animated, false);
  assert.equal(clamped.coreColor, '#F59E0B');
  assert.equal(clamped.horizonColor, '#10B981');
  assert.equal(clamped.speedSec, 8);
  assert.equal(clamped.intensityPercent, 100);
  assert.equal(clamped.opacityScale, 1);
  assert.equal(clamped.sizePx, 640);

  const disabled = normalizeHeroSunConfig({ heroSunEnabled: false, animationsEnabled: true });
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.animated, false);
});

import {
  buildBookStoreDurationTag,
  canAccessPortalView,
  computeLiveClassStatus,
  extractEmbedVideoUrl,
  extractYoutubeVideoId,
  getDefaultViewForRole,
  getVisiblePortalLinksForUser,
  parseBookStoreMetadata,
  serializeAttendanceCsv,
} from '../src/utils/lmsLogic.js';

test('role-based navigation visibility and default redirects strictly isolate panels by role', () => {
  assert.equal(getDefaultViewForRole('student'), 'my-learning');
  assert.equal(getDefaultViewForRole('teacher'), 'teacher');
  assert.equal(getDefaultViewForRole('branch_manager'), 'branch-manager');
  assert.equal(getDefaultViewForRole('guardian'), 'guardian');
  assert.equal(getDefaultViewForRole('admin'), 'admin');
  assert.equal(getDefaultViewForRole(undefined), 'home');

  assert.equal(canAccessPortalView('student', 'my-learning'), true);
  assert.equal(canAccessPortalView('student', 'teacher'), false);
  assert.equal(canAccessPortalView('teacher', 'teacher'), true);
  assert.equal(canAccessPortalView('teacher', 'admin'), false);
  assert.equal(canAccessPortalView(undefined, 'my-learning'), false);

  const guestLinks = getVisiblePortalLinksForUser(null).map((l) => l.view);
  assert.deepEqual(guestLinks, ['live-classes', 'verify-cert']);

  const studentLinks = getVisiblePortalLinksForUser({
    id: 's1',
    uid: 's1',
    email: 's@test.com',
    displayName: 'Student',
    role: 'student',
    active: true,
    createdAt: '',
  }).map((l) => l.view);
  assert.deepEqual(studentLinks, ['my-learning', 'live-classes', 'verify-cert']);
});

test('extractYoutubeVideoId and extractEmbedVideoUrl handle unlisted YouTube watch, youtu.be, live, and shorts URLs', () => {
  assert.equal(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=unlisted123'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&ab_channel=AEC'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://www.youtube.com/live/abcDEF12345'), 'abcDEF12345');

  const embed = extractEmbedVideoUrl('https://youtu.be/dQw4w9WgXcQ?si=unlisted123');
  assert.equal(embed.kind, 'iframe');
  assert.equal(embed.src, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');
});

test('Book Store metadata, Live Class status, and Attendance CSV serializer work cleanly', () => {
  const tag = buildBookStoreDurationTag('HSC', 'PDF Guide', 'Instant PDF Download');
  const parsed = parseBookStoreMetadata({
    id: 'bk-1',
    title: 'HSC English Paper 1',
    subtitle: 'Guide',
    category: 'Book Store',
    level: 'Intermediate',
    instructorName: 'AEC Editorial',
    priceBdt: 190,
    durationLabel: tag,
    lessonCount: 1,
    published: true,
  });
  assert.equal(parsed.group, 'HSC');
  assert.equal(parsed.format, 'PDF Guide');
  assert.equal(parsed.deliveryNoteEn, 'Instant PDF Download');

  assert.equal(
    computeLiveClassStatus({
      id: 'lc-1',
      title: 'Live Clinic',
      instructorName: 'Alom',
      track: 'IELTS',
      scheduledAtLabel: 'Fri 8 PM',
      scheduledIso: '2026-12-04T20:00:00Z',
      durationMinutes: 60,
      seatsTotal: 100,
      seatsBooked: 10,
      meetingLink: 'https://meet.google.com/abc',
      status: 'live',
      active: true,
    }),
    'live'
  );

  const csv = serializeAttendanceCsv([
    {
      id: 'a1',
      studentName: 'Rafi "Topper"',
      studentEmail: 'rafi@test.com',
      courseTitle: 'IELTS Mastery',
      branchName: 'Uttara Campus',
      sessionDate: '2026-12-01',
      mode: 'offline',
      status: 'present',
      recordedBy: 'teacher@test.com',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ]);
  assert.ok(csv.includes('"Rafi ""Topper"""'));
  assert.ok(csv.includes('"Uttara Campus"'));
});

import {
  filterActiveStorefrontBranches,
  parseInitialAppRoute,
  resolveHeroSliderImageFit,
} from '../src/utils/lmsLogic.js';

test('parseInitialAppRoute supports instructors, join-teacher, affiliate, and affiliate-portal routes', () => {
  assert.equal(parseInitialAppRoute('?view=instructors', '/').view, 'landing-instructors');
  assert.equal(parseInitialAppRoute('', '/instructors').view, 'landing-instructors');
  assert.equal(parseInitialAppRoute('?view=join-teacher', '/').view, 'landing-join-teacher');
  assert.equal(parseInitialAppRoute('', '/join-teacher').view, 'landing-join-teacher');
  assert.equal(parseInitialAppRoute('?view=affiliate', '/').view, 'landing-affiliate');
  assert.equal(parseInitialAppRoute('', '/affiliate').view, 'landing-affiliate');
  assert.equal(parseInitialAppRoute('?view=affiliate-portal', '/').view, 'affiliate-portal');
});

test('affiliate role isolation and portal navigation links work as expected', () => {
  assert.equal(getDefaultViewForRole('affiliate'), 'affiliate-portal');
  assert.equal(canAccessPortalView('affiliate', 'affiliate-portal'), true);
  assert.equal(canAccessPortalView('affiliate', 'teacher'), false);
  assert.equal(canAccessPortalView('affiliate', 'admin'), false);
  assert.equal(canAccessPortalView('student', 'affiliate-portal'), false);

  const affLinks = getVisiblePortalLinksForUser({
    id: 'af1',
    uid: 'af1',
    email: 'aff@test.com',
    displayName: 'Partner',
    role: 'affiliate',
    active: true,
    createdAt: '',
  }).map((l) => l.view);
  assert.deepEqual(affLinks, ['affiliate-portal', 'live-classes', 'verify-cert']);
});

test('resolveHeroSliderImageFit defaults to contain to avoid image cropping and honors cover', () => {
  assert.equal(resolveHeroSliderImageFit(undefined), 'contain');
  assert.equal(resolveHeroSliderImageFit({}), 'contain');
  assert.equal(resolveHeroSliderImageFit({ imageFit: 'contain' }), 'contain');
  assert.equal(resolveHeroSliderImageFit({ imageFit: 'cover' }), 'cover');
});

test('filterActiveStorefrontBranches hides inactive, suspended, and manager-disabled branches', () => {
  const campuses = [
    {
      id: 'b-active',
      nameEn: 'Uttara Campus',
      nameBn: 'উত্তরা',
      addressEn: 'Sector 7',
      addressBn: 'সেক্টর ৭',
      phone: '01700000001',
      active: true,
    },
    {
      id: 'b-inactive',
      nameEn: 'Dhanmondi Campus',
      nameBn: 'ধানমন্ডি',
      addressEn: 'Road 9A',
      addressBn: 'রোড ৯এ',
      phone: '01700000002',
      active: false,
    },
    {
      id: 'b-suspended',
      nameEn: 'Mirpur Campus',
      nameBn: 'মিরপুর',
      addressEn: 'Mirpur 10',
      addressBn: 'মিরপুর ১০',
      phone: '01700000003',
      active: true,
      suspended: true,
    },
    {
      id: 'b-mgr-off',
      nameEn: 'Sylhet Campus',
      nameBn: 'সিলেট',
      addressEn: 'Zindabazar',
      addressBn: 'জিন্দাবাজার',
      phone: '01700000004',
      active: true,
    },
  ];
  const managers = [
    { id: 'm1', name: 'M1', email: 'm1@t.com', branchName: 'Uttara Campus', active: true },
    { id: 'm2', name: 'M2', email: 'm2@t.com', branchName: 'Sylhet Campus', active: false },
  ];

  const activeOnly = filterActiveStorefrontBranches(campuses, managers);
  assert.deepEqual(
    activeOnly.map((b) => b.id),
    ['b-active']
  );
});

