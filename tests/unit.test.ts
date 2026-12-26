import { buildStudentConsentUpdate } from '../server/services/communicationConsent.js';
import { getPasswordStrength, isValidBangladeshMobile, isValidEmail, isValidLoginIdentifier } from '../src/utils/authValidation.js';
import { isValidBillingPeriod } from '../server/routes/studentFeeLedger.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadOrCreateLocalSecret } from '../server/config/env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getSunriseMotionConfig, selectActiveSunriseScene } from '../src/utils/sunrise.js';
import { buildOrganizationSchema } from '../src/utils/organizationSchema.js';
import { buildPaymentReceiptHtml } from '../src/utils/paymentReceipt.js';
import { getAttendanceDateKey, getCurrentStudyStreak, getUpcomingEligibleLiveClasses } from '../src/utils/studentDashboard.js';
import { getVisibleHeroSlides } from '../src/utils/heroSliderSchedule.js';
import {
  calculateCourseProgress,
  extractEmbedVideoUrl,
  extractYouTubeVideoId,
  calculateDiscountedPrice,
  computeAdminAnalytics,
  computePaymentSummary,
  filterCourses,
  getAcademicTimelineSteps,
  getExternalMeetingProvider,
  gradeQuiz,
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  isSafeNavigationUrl,
  parseInitialAppRoute,
  reorderCarouselSlides,
  validateAnalyticsStack,
  validateCourseDraft,
} from '../src/utils/lmsLogic.js';
import type { AttendanceRecord, Course, Enrollment, HeroSliderItem, LiveClass, PaymentTransaction, QuizQuestion, SunriseScene } from '../src/types/lms.js';

test('external live-class invitation links identify Zoom and Google Meet safely', () => {
  assert.equal(getExternalMeetingProvider('https://zoom.us/j/123456789'), 'zoom');
  assert.equal(getExternalMeetingProvider('https://us02web.zoom.us/j/123456789'), 'zoom');
  assert.equal(getExternalMeetingProvider('https://www.zoom.com/meeting'), 'zoom');
  assert.equal(getExternalMeetingProvider('https://meet.google.com/abc-defg-hij'), 'google_meet');
  assert.equal(getExternalMeetingProvider('https://example.com/meeting'), 'other');
  assert.equal(getExternalMeetingProvider('https://notzoom.us/j/123'), 'other');
  assert.equal(getExternalMeetingProvider('javascript:alert(1)'), 'other');
  assert.equal(getExternalMeetingProvider(undefined), 'other');
});

test('category editor keeps unsaved changes visible when the settings save fails', () => {
  const categoryEditor = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminCourseCategoriesTab.tsx'),
    'utf8'
  );
  const adminDashboard = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'),
    'utf8'
  ) + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(categoryEditor, /onSave: \(\) => Promise<boolean>/);
  assert.match(categoryEditor, /const saved\s*=\s*await onSave\(\);\s*if\(saved\)\s*setBaseline\(/);
  assert.match(adminDashboard, /onSave=\{\(\) => handleSaveSettings\(cmsDraft\)\}/);
});

test('Finance dashboard uses server-wide enrollment aggregates instead of the bounded overview preview', () => {
  const adminDashboard = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'),
    'utf8'
  ) + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.match(adminDashboard, /const activeEnrollmentCount = analyticsSummary\s*\?\s*analyticsSummary\.activeEnrollments \+ analyticsSummary\.completedEnrollments/);
  assert.match(adminDashboard, /value: String\(activeEnrollmentCount\), count: enrollmentCountDetail/);
  assert.match(adminDashboard, /: \`\$\{enrollments\.length\} loaded records\`/);
});

test('Admin fraud-risk lookup keeps the newest registration signal for each email', () => {
  const adminRoutes = fs.readFileSync(
    path.resolve(process.cwd(), 'server/routes/adminUserDirectoryRoutes.ts'),
    'utf8'
  );
  assert.match(adminRoutes, /ORDER BY created_at DESC LIMIT 2000/);
  assert.match(adminRoutes, /if \(!signalsByEmail\.has\(signal\.email\)\) signalsByEmail\.set\(signal\.email, signal\)/);
  assert.doesNotMatch(adminRoutes, /new Map\(parsedSignals\.map\(\(signal\) => \[signal\.email, signal\]\)\)/);
});

test('public navbar menu options do not animate or transition', () => {
  const navbarSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/Navbar.tsx'),
    'utf8'
  );
  const stylesheet = fs.readFileSync(
    path.resolve(process.cwd(), 'src/index.css'),
    'utf8'
  ) + fs.readFileSync(
    path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'),
    'utf8'
  );
  assert.match(navbarSource, /aec-mobile-nav/);
  assert.match(stylesheet, /\.aec-primary-nav button,[\s\S]*?animation: none !important;[\s\S]*?transition: none !important;/);
});

test('homepage renders only one admin-managed Photo Story carousel section', () => {
  const homepageSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeShowcaseSections.tsx'),
    'utf8'
  );
  assert.equal(
    (homepageSource.match(/data-testid="home-photo-story-carousel"/g) || []).length,
    1
  );
});

test('parseInitialAppRoute restores Admin only from the server-authorized private entry', () => {
  assert.deepEqual(parseInitialAppRoute('?view=admin', '/'), {
    view: 'home',
    courseId: null,
    isSecretAdmin: false,
  });
  assert.equal(parseInitialAppRoute('', '/admin-secret').view, 'home');
  assert.equal(parseInitialAppRoute('?admin=secret', '/').view, 'home');
  assert.deepEqual(parseInitialAppRoute('', '/owner-private-entry', true), {
    view: 'admin',
    courseId: null,
    isSecretAdmin: true,
  });
  assert.equal(parseInitialAppRoute('', '/').view, 'home');
  assert.equal(parseInitialAppRoute('?view=live-classes', '/').view, 'live-classes');
  assert.equal(parseInitialAppRoute('?view=landing-teachers', '/').view, 'landing-teachers');
  assert.equal(parseInitialAppRoute('', '/teachers').view, 'landing-teachers');
});

test('Admin can disable all homepage sunrise scenes without the seed scene reappearing', () => {
  const activeScene: SunriseScene = {
    id: 'custom-sunrise',
    name: 'Custom sunrise',
    active: true,
    sunSize: 118,
    sunPositionX: 50,
    sunRiseDistance: 150,
    durationSeconds: 7,
    delaySeconds: 0,
    repeatMode: 'once',
    glowIntensity: 72,
    glowColor: '#FDBA4D',
    skyTopColor: '#071A2B',
    skyBottomColor: '#8A3B2A',
    horizonColor: '#111827',
    horizonHeight: 22,
    easing: 'ease-out',
  };

  assert.equal(selectActiveSunriseScene(undefined)?.id, 'sunrise-default');
  assert.equal(selectActiveSunriseScene([]), undefined);
  assert.equal(selectActiveSunriseScene([{ ...activeScene, active: false }]), undefined);
  assert.equal(selectActiveSunriseScene([activeScene], activeScene.id), activeScene);
  assert.equal(
    selectActiveSunriseScene([{ ...activeScene, id: 'inactive', active: false }, activeScene], 'inactive'),
    activeScene
  );
});

test('sunrise motion settings stay within admin bounds and honor a zero rise distance', () => {
  const scene: SunriseScene = {
    id: 'test-sunrise',
    name: 'Test sunrise',
    active: true,
    sunSize: 300,
    sunPositionX: 2,
    sunRiseDistance: 0,
    durationSeconds: 45,
    delaySeconds: 12,
    repeatMode: 'loop',
    glowIntensity: 120,
    glowColor: '#FDBA4D',
    skyTopColor: '#020617',
    skyBottomColor: '#071426',
    horizonColor: '#111827',
    horizonHeight: 90,
    easing: 'linear',
  };
  const motion = getSunriseMotionConfig(scene);
  assert.equal(motion.sunSizePx, 280);
  assert.equal(motion.sunPositionX, 5);
  assert.equal(motion.riseDistancePx, 0);
  assert.equal(motion.durationSeconds, 30);
  assert.equal(motion.delaySeconds, 10);
  assert.equal(motion.glowIntensity, 100);
  assert.equal(motion.horizonHeight, 70);
  assert.equal(motion.easing, 'linear');
});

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

test('filterCourses never substitutes unrelated categories when a category has no matches', () => {
  const courses: Course[] = [
    { id: 'ssc-english', title: 'SSC English', subtitle: 'Board preparation', category: 'Academic (SSC/HSC)', level: 'Intermediate', instructorName: 'Teacher A', priceBdt: 1200, lessonCount: 12, published: true },
    { id: 'ielts', title: 'IELTS Mastery', subtitle: 'Band preparation', category: 'IELTS', level: 'Advanced', instructorName: 'Teacher B', priceBdt: 2500, lessonCount: 20, published: true },
    { id: 'draft-book', title: 'Draft book', subtitle: 'Not public', category: 'Book Store', level: 'Beginner', instructorName: 'Teacher C', priceBdt: 300, lessonCount: 0, published: false },
  ];
  const ssc = filterCourses(courses, { category: 'Academic (SSC/HSC)' });
  assert.deepEqual(ssc.map((course) => course.id), ['ssc-english']);
  const missing = filterCourses(courses, { category: 'Kids English' });
  assert.deepEqual(missing, []);
  const store = filterCourses(courses, { category: 'Book Store' });
  assert.deepEqual(store, []);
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

test('YouTube lesson URLs use validated IDs and privacy-enhanced embeds', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=IO0kT4MSpBY&t=6s'),
    'IO0kT4MSpBY'
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/IO0kT4MSpBY'), 'IO0kT4MSpBY');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/IO0kT4MSpBY'), 'IO0kT4MSpBY');
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=bad-id'), null);
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);

  const embed = extractEmbedVideoUrl('https://www.youtube.com/watch?v=IO0kT4MSpBY');
  assert.equal(embed.kind, 'iframe');
  assert.match(embed.src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/IO0kT4MSpBY/);
  assert.match(embed.src, /[?&]rel=0/);
  assert.match(embed.src, /iv_load_policy=3/);
  assert.equal(extractEmbedVideoUrl('javascript:alert(1)').kind, 'none');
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


test('organization structured data omits unverified contact details until Admin supplies them', () => {
  const emptyContact = buildOrganizationSchema({
    brandName: "Alom's English Center",
    description: 'English learning platform',
    phone: ' ',
    address: '',
  });
  assert.equal('telephone' in emptyContact, false);
  assert.equal('address' in emptyContact, false);

  const configuredContact = buildOrganizationSchema({
    brandName: "Alom's English Center",
    description: 'English learning platform',
    phone: '+8801XXXXXXXXX',
    address: 'Owner-confirmed office address',
  });
  assert.equal(configuredContact.telephone, '+8801XXXXXXXXX');
  assert.deepEqual(configuredContact.address, {
    '@type': 'PostalAddress',
    streetAddress: 'Owner-confirmed office address',
    addressCountry: 'BD',
  });
});


test('site-wide button glow animation runs only while a pointer hovers', () => {
  const stylesheet = fs.readFileSync(
    path.resolve(process.cwd(), 'src/index.css'),
    'utf8'
  ) + fs.readFileSync(
    path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'),
    'utf8'
  );
  const glowBlock = stylesheet.slice(
    stylesheet.indexOf('/* Site-wide Glowing Border Trace buttons'),
    stylesheet.indexOf('/* Responsive AEC branded loader')
  );
  assert.match(glowBlock, /opacity:\s*0;[\s\S]*animation-play-state:\s*paused;/);
  assert.match(glowBlock, /:hover::after \{[\s\S]*animation-play-state:\s*running;/);
  assert.doesNotMatch(glowBlock, /:focus-visible::after/);
  assert.doesNotMatch(glowBlock, /@media \(pointer:\s*coarse\)/);
  assert.match(glowBlock, /button:disabled[\s\S]*opacity:\s*0;/);
});

test('authentication validation accepts supported email and Bangladesh mobile formats', () => {
  assert.equal(isValidEmail('student@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidBangladeshMobile('01712345678'), true);
  assert.equal(isValidBangladeshMobile('+880 1712-345678'), true);
  assert.equal(isValidBangladeshMobile('01212345678'), false);
  assert.equal(isValidBangladeshMobile('0171234567'), false);
  assert.equal(isValidLoginIdentifier('student@example.com'), true);
  assert.equal(isValidLoginIdentifier('01912345678'), true);
  assert.equal(isValidLoginIdentifier('hello'), false);
});

test('password strength distinguishes weak, medium and strong registration passwords', () => {
  assert.deepEqual(getPasswordStrength('short'), { level: 'weak', score: 1 });
  assert.deepEqual(getPasswordStrength('password1'), { level: 'medium', score: 2 });
  assert.deepEqual(getPasswordStrength('StrongPass1!'), { level: 'strong', score: 3 });
});

test('payment receipts distinguish verified payments from pending/rejected submissions and escape untrusted fields', () => {
  const payment: PaymentTransaction = {
    id: 'payment-1', txId: 'AEC-<script>alert(1)</script>', userId: 'student-1',
    studentName: '<img src=x onerror=alert(1)>', studentEmail: 'student@example.com',
    courseId: 'course-1', courseTitle: 'IELTS & Spoken English', gateway: 'bkash',
    amountBdt: 1500, status: 'pending', createdAt: '2026-12-16T10:00:00.000Z',
  };
  const pendingHtml = buildPaymentReceiptHtml(payment);
  assert.match(pendingHtml, /Amount submitted/);
  assert.doesNotMatch(pendingHtml, /Amount paid/);
  assert.match(pendingHtml, /AEC-&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(pendingHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);

  const verifiedHtml = buildPaymentReceiptHtml({ ...payment, status: 'verified' });
  assert.match(verifiedHtml, /Amount paid/);
  assert.doesNotMatch(verifiedHtml, /Amount submitted/);
});


test('student study streak has no seven-day cap and preserves SQL calendar dates', () => {
  const now = new Date(2026, 11, 16, 9, 30);
  const records = Array.from({ length: 10 }, (_, index) => {
    const date = new Date(2026, 11, 16 - index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { id: String(index), studentName: 'Student', courseTitle: 'IELTS', sessionDate: key, mode: 'online', status: 'present', recordedBy: 'admin', createdAt: key } as AttendanceRecord;
  });
  assert.equal(getCurrentStudyStreak(records, now), 10);
  assert.equal(getAttendanceDateKey('2026-12-16'), '2026-12-16');
  assert.equal(getAttendanceDateKey('not-a-date'), null);
});

test('SQL attendance dates remain calendar dates in timezones west of UTC', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    assert.equal(getAttendanceDateKey('2026-12-16'), '2026-12-16');
    assert.equal(getAttendanceDateKey('2026-12-16T00:30:00.000Z'), '2026-12-15');
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test('student streak continues from yesterday when there is no attendance today', () => {
  const records = Array.from({ length: 4 }, (_, index) => {
    const date = new Date(2026, 11, 15 - index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { id: String(index), studentName: 'Student', courseTitle: 'IELTS', sessionDate: key, mode: 'online', status: 'present', recordedBy: 'admin', createdAt: key } as AttendanceRecord;
  });
  assert.equal(getCurrentStudyStreak(records, new Date(2026, 11, 16, 8)), 4);
});

test('student upcoming live classes require an active matching course and batch enrollment', () => {
  const enrollments = [
    { id: 'e1', userId: 'u1', courseId: 'ielts', batchId: 'batch-a', enrolledAt: '2026-01-01', completedLessonIds: [], quizScores: {}, progressPercent: 10, status: 'active' },
    { id: 'e2', userId: 'u1', courseId: 'spoken', enrolledAt: '2026-01-01', completedLessonIds: [], quizScores: {}, progressPercent: 0, status: 'pending' },
  ] as Enrollment[];
  const base = {
    instructorName: 'Teacher', track: 'IELTS', scheduledAtLabel: 'Tomorrow',
    scheduledIso: '2026-12-17T12:00:00.000Z', durationMinutes: 60, seatsTotal: 30,
    seatsBooked: 4, meetingLink: 'https://example.com/class', active: true,
  };
  const classes = [
    { ...base, id: 'eligible', title: 'IELTS batch A', courseId: 'ielts', batchId: 'batch-a' },
    { ...base, id: 'wrong-batch', title: 'IELTS batch B', courseId: 'ielts', batchId: 'batch-b' },
    { ...base, id: 'pending-enrollment', title: 'Spoken English', courseId: 'spoken' },
    { ...base, id: 'unlinked', title: 'Open class without course' },
    { ...base, id: 'inactive', title: 'Inactive', courseId: 'ielts', active: false },
    { ...base, id: 'trashed', title: 'Trashed', courseId: 'ielts', trashed: true },
    { ...base, id: 'past', title: 'Past', courseId: 'ielts', scheduledIso: '2026-12-15T12:00:00.000Z' },
  ] as LiveClass[];
  const result = getUpcomingEligibleLiveClasses(classes, enrollments, Date.parse('2026-12-16T00:00:00.000Z'));
  assert.deepEqual(result.map((item) => item.id), ['eligible']);
});


test('hero slide schedules are enforced consistently using the local calendar day', () => {
  const slides = [
    { id: 'future', active: true, order: 1, startDate: '2026-12-17' },
    { id: 'current', active: true, order: 2, startDate: '2026-12-16', endDate: '2026-12-16' },
    { id: 'expired', active: true, order: 3, endDate: '2026-12-15' },
    { id: 'inactive', active: false, order: 4 },
    { id: 'always', active: true, order: 5 },
  ];
  const visible = getVisibleHeroSlides(slides, new Date(2026, 11, 16, 12));
  assert.deepEqual(visible.map((slide) => slide.id), ['current', 'always']);
});


test('homepage learning-card titles wrap safely for long Admin-authored bilingual copy', () => {
  const heroSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HeroSection.tsx'),
    'utf8'
  );
  const stylesheet = fs.readFileSync(
    path.resolve(process.cwd(), 'src/index.css'),
    'utf8'
  ) + fs.readFileSync(
    path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'),
    'utf8'
  );
  assert.match(heroSource, /data-testid="hero-category-cards"[\s\S]*?grid-cols-2[\s\S]*?lg:grid-cols-6/);
  assert.match(heroSource, /aec-hero-track-title/);
  assert.match(heroSource, /card-inner-(?:active|muted)[\s\S]*?aec-hero-track-title/);
  assert.match(stylesheet, /\.aec-hero-track-card \.aec-hero-track-title[\s\S]*?overflow-wrap:anywhere;[\s\S]*?word-break:normal;[\s\S]*?hyphens:auto;/);
  assert.match(stylesheet, /@media \(max-width: 359px\)[\s\S]*?font-size: 12px !important;/);
});

test('homepage learning-card admission labels are editable in Bangla and English', () => {
  const heroSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HeroSection.tsx'),
    'utf8'
  );
  const cmsSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminWebsiteCmsTab.tsx'),
    'utf8'
  );
  assert.match(cmsSource, /Admission label \(বাংলা\)/);
  assert.match(cmsSource, /Admission label \(English\)/);
  assert.match(cmsSource, /statusTagBn: e\.target\.value/);
  assert.match(cmsSource, /statusTagEn: e\.target\.value/);
  assert.match(heroSource, /track\.statusTagBn\?\.trim\(\) \|\| 'ভর্তি চলছে'/);
  assert.match(heroSource, /track\.statusTagEn\?\.trim\(\) \|\| 'Admission Going On'/);
});


test('homepage learning-card CMS exposes bilingual status labels and display ordering', () => {
  const cmsSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminWebsiteCmsTab.tsx'),
    'utf8'
  );
  const heroSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HeroSection.tsx'),
    'utf8'
  );
  assert.match(cmsSource, /statusTagBn/);
  assert.match(cmsSource, /statusTagEn/);
  assert.match(cmsSource, /Display order \(1–6\)/);
  assert.match(cmsSource, /order: nextOrder/);
  assert.match(heroSource, /\.sort\(\(a, b\) => \(a\.order \?\? 99\) - \(b\.order \?\? 99\)\)/);
});


test('homepage learning paths use distinct real Unsplash classroom photography by default', () => {
  const heroSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HeroSection.tsx'),
    'utf8'
  );
  const seedSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/data/seedCatalog.ts'),
    'utf8'
  );
  const photoIds = [
    'photo-1758270703928-6a8597669abc',
    'photo-1758270704021-361c165d68fd',
    'photo-1758685733907-42e9651721f5',
    'photo-1758270705696-ec9caffc73dd',
    'photo-1780844824566-2fb198a6b93c',
    'photo-1744809482817-9a9d4fc280af',
  ];
  for (const photoId of photoIds) {
    assert.ok(heroSource.includes(photoId), `HeroSection missing curated photo: ${photoId}`);
    assert.ok(seedSource.includes(photoId), `seedCatalog missing curated photo: ${photoId}`);
  }
  assert.equal(new Set(photoIds).size, 6);
});


test('top hero learning cards follow the supplied 3D glass card geometry and 6.4-second sweep', () => {
  const heroSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HeroSection.tsx'), 'utf8');
  const stylesheet = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'), 'utf8');
  assert.match(heroSource, /cards-3d-stage/);
  assert.match(heroSource, /card-frame-active/);
  assert.match(heroSource, /card-frame-muted/);
  assert.match(heroSource, /\(0\.5 - py\) \* 14/);
  assert.match(heroSource, /\(px - 0\.5\) \* 16/);
  assert.match(heroSource, /'--aec-card-sweep-width': cardLightSweepWidth/);
  assert.match(stylesheet, /\.cards-3d-stage\s*\{\s*perspective:\s*1150px;/);
  assert.match(stylesheet, /\.card-inner-tile\s*\{[\s\S]*?height:\s*146px/);
  assert.match(stylesheet, /@keyframes light-sweep/);
  assert.match(stylesheet, /animation:light-sweep 6\.4s/);
  assert.match(stylesheet, /\.badge-sweep-beam/);
});


test('homepage learning cards keep one exact reference source without legacy rim or sweep overrides', () => {
  const stylesheet = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'), 'utf8');
  const heroSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HeroSection.tsx'), 'utf8');
  const finalCardRules = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/homepage-interactions.css'), 'utf8');
  assert.match(finalCardRules, /\.card-frame-active[\s\S]*?padding: 1\.5px 8px 8px 1.5px;[\s\S]*?border-radius: 36px;/);
  assert.match(finalCardRules, /\.card-frame-muted[\s\S]*?padding:1\.5px 6\.5px 6\.5px 1\.5px;[\s\S]*?border-radius:36px;/);
  assert.match(finalCardRules, /backdrop-filter:blur\(18px\) saturate\(180%\)/);
  assert.match(finalCardRules, /height:146px;[\s\S]*?border-radius:30px;/);
  assert.match(finalCardRules, /animation:light-sweep 6\.4s cubic-bezier\(\.35,0,\.25,1\) infinite;/);
  assert.match(finalCardRules, /animation-duration:3\.2s;/);
  assert.match(heroSource, /animationDelay: \x60\$\{\(index \* 0\.72\)\.toFixed\(2\)\}s\x60/);
  assert.match(finalCardRules, /width:166px !important;[\s\S]*?height:64px !important;[\s\S]*?margin-top:9px !important;/);
  assert.match(finalCardRules, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(finalCardRules, /\.aec-hero-track-glare/);
  assert.doesNotMatch(finalCardRules, /\.aec-hero-track-card::after/);
  assert.match(heroSource, /aec-badge-sweep-\$\{track\.id\}/);
  assert.match(heroSource, /x="0" y="-12" width="56" height="92"/);
  assert.match(heroSource, /mt-\[12px\] flex h-\[52px\]/);
  assert.doesNotMatch(stylesheet, /\.aec-hero-track-card\s*\{[^}]*border-width:\s*5px\s*!important;/);
  assert.doesNotMatch(stylesheet, /\.aec-hero-track-card::after\s*\{[^}]*animation-duration:\s*10s\s*!important;/);
});

test('all homepage cards reuse the exact top learning-card frame and border geometry', () => {
  const homepageSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HomeShowcaseSections.tsx'),
    'utf8'
  );
  assert.match(homepageSource, /Match every homepage card to the exact top-card frame with translucent glass-tone outer rims/);
  assert.match(homepageSource, /padding: 1\.5px;/);
  assert.match(homepageSource, /border-radius: 36px/);
  assert.match(homepageSource, /rgba\(255,255,255,\.92\).*rgba\(220,244,255,\.72\).*rgba\(125,211,252,\.62\)/);
  assert.match(homepageSource, /blur\(18px\) saturate\(180%\)/);
  assert.match(homepageSource, /aec-home-shared-card-sweep/);
  assert.match(homepageSource, /animation-delay: calc\(var\(--aec-home-card-index,0\) \* \.72s\)/);
  assert.match(homepageSource, /'--aec-home-card-index': idx/);
  assert.match(homepageSource, /'--aec-home-card-index': campuses\.length \+ idx/);
  assert.doesNotMatch(homepageSource, /\.aec-home-effects \.aec-glass-panel::after/);
});


test('Branch Manager schedule tab wires the branch-scoped live-class CRUD workspace', () => {
  const panel = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchManagerPanelView.tsx'), 'utf8');
  const schedule = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchLiveClassScheduleManager.tsx'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  assert.match(panel, /import \{ BranchLiveClassScheduleManager \} from '\.\/BranchLiveClassScheduleManager'/);
  assert.match(panel, /tab === 'live-classes' && <BranchLiveClassScheduleManager lang=\{lang\} \/>/);
  assert.match(schedule, /apiClient\.getBranchLiveClasses\(\)/);
  assert.match(schedule, /apiClient\.getBranchLiveClassOptions\(\)/);
  assert.match(schedule, /apiClient\.createBranchLiveClass\(payload\)/);
  assert.match(schedule, /apiClient\.updateBranchLiveClass\(editingId, payload\)/);
  assert.match(schedule, /apiClient\.toggleBranchLiveClass\(id\)/);
  assert.match(schedule, /apiClient\.deleteBranchLiveClass\(id\)/);
  assert.match(schedule, /role="status"/);
  assert.match(apiClient, /\/api\/branch\/live-classes\/options/);
});

test('Branch Manager dashboard renders upcoming live classes from branch-scoped schedule data', () => {
  const portalRoutes = fs.readFileSync(
    path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'),
    'utf8'
  );
  const branchPanel = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/BranchManagerPanelView.tsx'),
    'utf8'
  );
  const apiClient = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/apiClient.ts'),
    'utf8'
  );

  assert.match(portalRoutes, /WHERE active = 1 AND scheduled_iso >= \? AND branch_id = \?/);
  assert.match(portalRoutes, /liveClasses: liveClassRows\.map/);
  assert.match(branchPanel, /liveClasses=\{liveClasses\}/);
  assert.match(branchPanel, /Upcoming Class Schedule/);
  assert.match(branchPanel, /No upcoming active live classes are scheduled for this branch\./);
  assert.match(apiClient, /liveClasses: Array<\{/);
});


test('Guardian attendance and payment history use independent server-side pagination', () => {
  const portalRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'), 'utf8');
  const guardianView = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GuardianPanelView.tsx'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  assert.match(portalRoutes, /const pageSize = 25/);
  assert.match(portalRoutes, /authorizedStudentIds\.includes\(requestedStudentId\)/);
  assert.match(portalRoutes, /requestedStudentId\s*\?\s*\(authorizedStudentIds\.includes\(requestedStudentId\) \? \[requestedStudentId\] : \[\]\)/);
  assert.match(portalRoutes, /attendancePage = parsePage\(req\.query\.attendancePage\)/);
  assert.match(portalRoutes, /paymentPage = parsePage\(req\.query\.paymentPage\)/);
  assert.match(portalRoutes, /attendance_records WHERE student_id IN \(\$\{placeholders\}\)[\s\S]*?LIMIT \? OFFSET \?/);
  assert.match(portalRoutes, /payment_transactions WHERE user_id IN \(\$\{placeholders\}\)[\s\S]*?LIMIT \? OFFSET \?/);
  assert.match(apiClient, /attendancePage=\$\{Math\.max\(1, pagination\.attendancePage \|\| 1\)\}/);
  assert.match(apiClient, /studentId=\$\{encodeURIComponent\(pagination\.studentId \|\| ''\)\}/);
  assert.match(guardianView, /onSelectStudent\(event\.target\.value\)/);
  assert.match(guardianView, /onAttendancePageChange\(workspace\.attendancePage \+ 1\)/);
  assert.match(guardianView, /onPaymentPageChange\(workspace\.paymentPage \+ 1\)/);
  assert.doesNotMatch(portalRoutes, /attendance_records WHERE student_id IN \(\$\{placeholders\}\)[^\n]*LIMIT 200/);
  assert.doesNotMatch(portalRoutes, /payment_transactions WHERE user_id IN \(\$\{placeholders\}\)[^\n]*LIMIT 200/);
});


test('Branch Manager class scheduling uses branch-scoped APIs and a dedicated bilingual workspace', () => {
  const portalRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const branchPanel = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchManagerPanelView.tsx'), 'utf8');
  const scheduleUi = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchLiveClassScheduleManager.tsx'), 'utf8');

  assert.match(portalRoutes, /'\/branch\/live-classes'[\s\S]*?requireRole\('branch_manager', 'admin'\)/);
  assert.match(portalRoutes, /'\/branch\/live-classes\/options'[\s\S]*?requireRole\('branch_manager', 'admin'\)/);
  assert.match(portalRoutes, /WHERE branch_id = \? ORDER BY scheduled_iso DESC/);
  assert.match(portalRoutes, /String\(teacher\.branch_id \|\| ''\) !== branchId/);
  assert.match(portalRoutes, /current\.branch_id \|\| ''\) !== branchId/);
  assert.match(portalRoutes, /UPDATE live_classes SET active = \? WHERE id = \? AND branch_id = \?/);
  assert.match(apiClient, /getBranchLiveClasses/);
  assert.match(apiClient, /createBranchLiveClass/);
  assert.match(apiClient, /updateBranchLiveClass/);
  assert.match(apiClient, /toggleBranchLiveClass/);
  assert.match(apiClient, /deleteBranchLiveClass/);
  assert.match(branchPanel, /id: 'live-classes'/);
  assert.match(branchPanel, /<BranchLiveClassScheduleManager lang=\{lang\} \/>/);
  assert.match(scheduleUi, /data-testid="branch-live-class-schedule"/);
  assert.match(scheduleUi, /apiClient\.getBranchLiveClassOptions\(\)/);
  assert.match(scheduleUi, /apiClient\.createBranchLiveClass\(payload\)/);
  assert.match(scheduleUi, /apiClient\.updateBranchLiveClass\(editingId, payload\)/);
  assert.doesNotMatch(scheduleUi, /window\.confirm/);
});


test('weekly class routines are branch-scoped and rendered in Branch Manager and Guardian portals', () => {
  const portalRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const branchPanel = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchManagerPanelView.tsx'), 'utf8');
  const routineUi = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchWeeklyRoutineManager.tsx'), 'utf8');
  const guardianView = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GuardianPanelView.tsx'), 'utf8');
  const mysqlMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/mysql/031_branch_class_routines.sql'), 'utf8');
  const sqliteMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/031_branch_class_routines.sql'), 'utf8');

  assert.match(mysqlMigration, /CREATE TABLE IF NOT EXISTS branch_class_routines/);
  assert.match(sqliteMigration, /CREATE TABLE IF NOT EXISTS branch_class_routines/);
  assert.match(portalRoutes, /'\/branch\/class-routines'[\s\S]*?requireRole\('branch_manager', 'admin'\)/);
  assert.match(portalRoutes, /start_time < \? AND end_time > \?/);
  assert.match(portalRoutes, /branch_class_routine_created/);
  assert.match(portalRoutes, /branch_class_routine_deleted/);
  assert.match(portalRoutes, /room = \? AND room <> ''/);
  assert.match(portalRoutes, /s\.branch_id = r\.branch_id/);
  assert.match(portalRoutes, /e\.status = 'active'/);
  assert.match(portalRoutes, /b\.active = 1 AND c\.trashed = 0/);
  assert.match(portalRoutes, /routines,\s*notices/);
  assert.match(apiClient, /getBranchClassRoutines/);
  assert.match(apiClient, /createBranchClassRoutine/);
  assert.match(apiClient, /updateBranchClassRoutine/);
  assert.match(apiClient, /toggleBranchClassRoutine/);
  assert.match(apiClient, /deleteBranchClassRoutine/);
  assert.match(routineUi, /apiClient\.deleteBranchClassRoutine\(row\.id\)/);
  assert.match(branchPanel, /id: 'weekly-routine'/);
  assert.match(branchPanel, /<BranchWeeklyRoutineManager lang=\{lang\} isAdmin=\{user\.role === 'admin'\} assignedBranchId=\{user\.branchId \|\| ''\} \/>/);
  assert.match(routineUi, /data-testid="branch-weekly-routine-manager"/);
  assert.match(routineUi, /apiClient\.createBranchClassRoutine\(payload\)/);
  assert.match(routineUi, /apiClient\.updateBranchClassRoutine\(editingId, payload\)/);
  assert.match(routineUi, /apiClient\.deleteBranchClassRoutine\(row\.id\)/);
  assert.match(routineUi, /isAdmin && <label/);
  assert.match(routineUi, /branchId: form\.branchId/);
  assert.match(guardianView, /studentRoutines\.map/);
  assert.doesNotMatch(guardianView, /নিয়মিত সাপ্তাহিক ক্লাস রুটিনের আলাদা সময়সূচি ডেটা এখনো নেই/);
});



test('live-class reminder scheduler is wired into production startup with a persistent delivery ledger', () => {
  const server = fs.readFileSync(path.resolve(process.cwd(), 'server/index.ts'), 'utf8');
  const service = fs.readFileSync(path.resolve(process.cwd(), 'server/services/liveClassReminders.ts'), 'utf8');
  const migration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/032_live_class_reminder_deliveries.sql'), 'utf8');
  assert.match(server, /if \(process\.env\.NODE_ENV === 'production'\) startLiveClassReminderScheduler\(\)/);
  assert.match(service, /setInterval\(run, 60_000\)/);
  assert.match(service, /reminderMinutes: 10 \| 30/);
  assert.match(service, /status = 'sent'/);
  assert.match(service, /attempts < 3/);
  assert.match(migration, /UNIQUE \(live_class_id, recipient_email, reminder_minutes, scheduled_iso\)/);
});



test('Live class email reminder cycle also creates persistent in-app notifications safely', () => {
  const reminderService = fs.readFileSync(path.resolve(process.cwd(), 'server/services/liveClassReminders.ts'), 'utf8');
  const notificationRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/notifications.ts'), 'utf8');
  const serverIndex = fs.readFileSync(path.resolve(process.cwd(), 'server/index.ts'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const sqliteMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/033_user_notifications.sql'), 'utf8');
  const mysqlMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/mysql/033_user_notifications.sql'), 'utf8');

  assert.match(reminderService, /getInAppRecipients/);
  assert.match(reminderService, /e\.status IN \('active', 'completed'\)/);
  assert.match(reminderService, /createInAppReminderOnce/);
  assert.match(reminderService, /notificationsCreated/);
  assert.match(reminderService, /scheduled_iso/);
  assert.match(notificationRoutes, /INNER JOIN live_classes lc ON lc\.id = n\.related_id/);
  assert.match(notificationRoutes, /lc\.scheduled_iso = n\.related_schedule AND lc\.active = 1/);
  assert.match(notificationRoutes, /WHERE n\.user_id = \?/);
  assert.match(notificationRoutes, /WHERE id = \? AND user_id = \?/);
  assert.match(serverIndex, /app\.use\('\/api\/notifications', notificationsRouter\)/);
  assert.match(apiClient, /getNotifications/);
  assert.match(apiClient, /markNotificationRead/);
  assert.match(apiClient, /markAllNotificationsRead/);
  assert.match(appSource, /refreshServerNotifications/);
  assert.match(appSource, /setInterval\(\(\) => void refreshServerNotifications\(\), 60_000\)/);
  assert.match(sqliteMigration, /related_schedule TEXT NOT NULL/);
  assert.match(sqliteMigration, /dedupe_key TEXT NOT NULL UNIQUE/);
  assert.match(mysqlMigration, /UNIQUE KEY uq_user_notifications_dedupe/);
});


test('Admin destructive and approval actions use the existing accessible confirmation modal instead of native confirm dialogs', () => {
  const adminView = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'), 'utf8') + fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminOperationsPanels.tsx'), 'utf8');
  assert.doesNotMatch(adminView, /window\.confirm\(/);
  assert.match(adminView, /saveConfirmOpen &&/);
  assert.match(adminView, /role="dialog" aria-modal="true"/);
  assert.match(adminView, /'revokeUserSession'/);
  assert.match(adminView, /pendingAdminAction\.current/);
});



test('Branch batch and room APIs enforce effective branch ownership and protect linked records', () => {
  const portalRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/teacherAndPortals.ts'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const resourcesUi = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BranchResourcesManager.tsx'), 'utf8');
  const sqliteMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/034_branch_rooms.sql'), 'utf8');
  const mysqlMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/mysql/034_branch_rooms.sql'), 'utf8');
  assert.match(sqliteMigration, /CREATE TABLE IF NOT EXISTS branch_rooms/);
  assert.match(mysqlMigration, /CREATE TABLE IF NOT EXISTS branch_rooms/);
  assert.match(portalRoutes, /resolveBranchResourceScope/);
  assert.match(portalRoutes, /COALESCE\(NULLIF\(c\.branch_id, ''\), t\.branch_id\) = \?/);
  assert.match(portalRoutes, /This batch is linked to student or class records/);
  assert.match(portalRoutes, /This room is used by a weekly class routine/);
  assert.match(apiClient, /getBranchResources/);
  assert.match(apiClient, /createBranchBatch/);
  assert.match(apiClient, /updateBranchBatch/);
  assert.match(apiClient, /deleteBranchBatch/);
  assert.match(apiClient, /createBranchRoom/);
  assert.match(apiClient, /updateBranchRoom/);
  assert.match(apiClient, /deleteBranchRoom/);
  assert.match(resourcesUi, /pendingBatchDelete/);
  assert.match(resourcesUi, /pendingRoomDelete/);
  assert.doesNotMatch(resourcesUi, /window\.confirm/);
});

test('Student attendance history includes Excused and Hybrid filters and excludes excused records from attendance rate', () => {
  const view = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MyLearningView.tsx'), 'utf8');
  assert.ok(view.includes("useState<'all' | 'present' | 'late' | 'absent' | 'excused'>('all')"));
  assert.ok(view.includes("useState<'all' | 'online' | 'offline' | 'hybrid'>('all')"));
  assert.ok(view.includes("const excused = attendanceRecords.filter((item) => item.status === 'excused').length"));
  assert.ok(view.includes("const eligible = Math.max(0, total - excused)"));
  assert.ok(view.includes("(present + late) / eligible"));
  assert.ok(view.includes('value="excused"'));
  assert.ok(view.includes('value="hybrid"'));
});


test('public HeroSection uses the shared date-window scheduler for active slider visibility', () => {
  const heroSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HeroSection.tsx'), 'utf8');
  assert.match(heroSource, /getVisibleHeroSlides\(\(settings\.heroSliders \|\| \[\]\)\.filter\(\(slide\) => isSafeImageSrc\(slide\.imageUrl\)\)\)/);
  assert.match(heroSource, /settings\.homeSectionVisibility\?\.\['hero-slider'\] === false/);
  assert.doesNotMatch(heroSource, /const todayLocal =/);
});


test('Admin student fee ledger exposes monthly/yearly records, offline collection and printable statements', () => {
  const ledgerRoutes = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/studentFeeLedger.ts'), 'utf8');
  const migration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/037_student_fee_ledger.sql'), 'utf8');
  const apiClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  const panel = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StudentFeeLedgerPanel.tsx'), 'utf8');
  const serverIndex = fs.readFileSync(path.resolve(process.cwd(), 'server/index.ts'), 'utf8');
  assert.match(ledgerRoutes, /requireAdminPin/);
  assert.match(ledgerRoutes, /studentFeeLedgerRouter\.use\(requireRole\('admin'\)\)/, 'fee ledger routes must enforce Admin role independently of PIN settings');
  assert.match(ledgerRoutes, /billing_period_type/);
  assert.match(ledgerRoutes, /payment_transactions/);
  assert.match(ledgerRoutes, /attendance_records/);
  assert.match(ledgerRoutes, /already been recorded/);
  assert.match(ledgerRoutes, /const methods = \['cash', 'bank', 'bkash', 'nagad', 'rocket'\]/);
  assert.doesNotMatch(ledgerRoutes, /'online'\]/);
  assert.match(migration, /payment_id TEXT NOT NULL UNIQUE/);
  assert.match(migration, /idx_student_fee_student_period/);
  assert.match(apiClient, /getStudentFeeLedgerStudents/);
  assert.match(apiClient, /getStudentFeeLedger/);
  assert.match(apiClient, /collectStudentFee/);
  assert.match(panel, /window\.print\(\)/);
  assert.match(panel, /printPaymentReceipt/);
  assert.match(panel, /value="cash"/);
  assert.match(panel, /value="bkash"/);
  assert.match(panel, /value="nagad"/);
  assert.match(panel, /value="rocket"/);
  assert.doesNotMatch(panel, /value="online"/);
  assert.match(serverIndex, /studentFeeLedgerRouter/);
});


test('student fee ledger accepts valid month/year periods and rejects malformed or out-of-range values', () => {
  assert.equal(isValidBillingPeriod('month', '2026-01'), true);
  assert.equal(isValidBillingPeriod('month', '2026-12'), true);
  assert.equal(isValidBillingPeriod('month', '2026-00'), false);
  assert.equal(isValidBillingPeriod('month', '2026-13'), false);
  assert.equal(isValidBillingPeriod('month', '2026-1'), false);
  assert.equal(isValidBillingPeriod('year', '2000'), true);
  assert.equal(isValidBillingPeriod('year', '2100'), true);
  assert.equal(isValidBillingPeriod('year', '1999'), false);
  assert.equal(isValidBillingPeriod('year', '2101'), false);
  assert.equal(isValidBillingPeriod('week', '2026-W01'), false);
});


test('Admin SMS and Email workspace only creates drafts until delivery providers are configured', () => {
  const campaignTab = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminCommunicationsTab.tsx'),
    'utf8'
  );
  const campaignRoute = fs.readFileSync(
    path.resolve(process.cwd(), 'server/routes/communications.ts'),
    'utf8'
  );
  const dashboard = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AdminDashboardView.tsx'),
    'utf8'
  );
  const tabTypes = fs.readFileSync(
    path.resolve(process.cwd(), 'src/types/adminDashboard.ts'),
    'utf8'
  );
  assert.match(campaignTab, /getAdminCommunicationCampaigns/);
  assert.match(campaignTab, /createAdminCommunicationCampaign/);
  assert.match(campaignTab, /Sending remains disabled until a provider is configured/i);
  assert.match(campaignTab, /Content preview only; recipient eligibility is not yet evaluated/);
  assert.match(campaignRoute, /requireRole\('admin'\), requireAdminPin/);
  assert.match(campaignRoute, /sendingEnabled: false/);
  assert.doesNotMatch(campaignRoute, /sendMail|sendSms|provider\.send|\.send\(/i);
  assert.match(dashboard, /activeTab === 'communications'/);
  assert.ok(tabTypes.includes("| 'communications'"));
  assert.match(campaignRoute, /consents\/summary/);
  assert.match(campaignRoute, /consentStatus !== 'granted' && consentStatus !== 'revoked'/);
  assert.match(campaignRoute, /ON CONFLICT\(user_uid, channel\) DO UPDATE/);
  assert.match(campaignRoute, /ON DUPLICATE KEY UPDATE/);
  assert.match(campaignRoute, /sendingEnabled: false/);
  const sqliteConsentMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/sqlite/038_communication_consents.sql'), 'utf8');
  const mysqlConsentMigration = fs.readFileSync(path.resolve(process.cwd(), 'server/migrations/mysql/038_communication_consents.sql'), 'utf8');
  assert.match(sqliteConsentMigration, /UNIQUE \(user_uid, channel\)/);
  assert.match(mysqlConsentMigration, /UNIQUE KEY uq_communication_consents_user_channel/);
});


test('Admin communication consent directory is searchable, channel-specific and never sends messages', () => {
  const route = fs.readFileSync(path.resolve(process.cwd(), 'server/routes/communications.ts'), 'utf8');
  const tab = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminCommunicationsTab.tsx'), 'utf8');
  const api = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/apiClient.ts'), 'utf8');
  assert.match(route, /communicationsAdminRouter\.get\('\/consents'/);
  assert.match(route, /LEFT JOIN communication_consents sms/);
  assert.match(route, /LEFT JOIN communication_consents em/);
  assert.match(route, /LOWER\(COALESCE\(u\.display_name/);
  assert.match(route, /LIMIT \? OFFSET \?/);
  assert.match(tab, /Student SMS & Email consent/);
  assert.match(tab, /Find a student by name, UID or email/);
  assert.match(tab, /updateAdminCommunicationConsent/);
  assert.match(tab, /No message was sent/);
  assert.match(api, /getAdminCommunicationConsents/);
  assert.match(tab, /Load more/);
  assert.match(tab, /consentOffset < consentTotal/);
  assert.match(api, /&offset=\$\{offset\}/);
});


test('student communication consent requires explicit confirmation and records channel-specific evidence', () => {
  assert.deepEqual(buildStudentConsentUpdate('sms', 'granted', true), {
    channel: 'sms',
    consentStatus: 'granted',
    consentSource: 'student_portal',
    evidenceNote: 'Student explicitly opted in through Student Panel.',
  });
  assert.deepEqual(buildStudentConsentUpdate('email', 'revoked', true), {
    channel: 'email',
    consentStatus: 'revoked',
    consentSource: 'student_portal',
    evidenceNote: 'Student withdrew consent through Student Panel.',
  });
  assert.equal(buildStudentConsentUpdate('sms', 'granted', false), null);
  assert.equal(buildStudentConsentUpdate('both', 'granted', true), null);
  assert.equal(buildStudentConsentUpdate('email', 'unknown', true), null);
});
