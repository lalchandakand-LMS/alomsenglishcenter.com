import type {
  AppNotification,
  AppView,
  AttendanceRecord,
  BranchManagerProfile,
  BranchRecord,
  CampusItem,
  Course,
  CourseCategory,
  CourseLevel,
  Enrollment,
  GlobalNoticeItem,
  GuardianReport,
  HeroSliderItem,
  Lesson,
  LiveClass,
  PaymentTransaction,
  QuizQuestion,
  SeoMetaSettings,
  StudyResourceItem,
  StudyResourceTab,
  ThemeColorsSettings,
  UserProfile,
  UserRole,
} from '../types/lms.js';

export const COURSE_CATEGORIES: CourseCategory[] = [
  'IELTS',
  'Spoken English',
  'Grammar & Writing',
  'Academic (SSC/HSC)',
  'Kids English',
  'Business English',
];

export const COURSE_LEVELS: CourseLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'All Levels',
];

export const STUDY_RESOURCE_TABS: StudyResourceTab[] = [
  'IELTS Mock Tests',
  'Spoken Phrasebooks',
  'HSC/SSC Notes',
  'Kids Worksheets',
];

export function formatBdt(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `৳${safe.toLocaleString('en-US')}`;
}

export function calculateDiscountedPrice(
  priceBdt: number,
  discountPercent: number
): { finalPriceBdt: number; savingsBdt: number } {
  const safePrice = Math.max(0, priceBdt);
  const clampedDiscount = Math.min(100, Math.max(0, discountPercent));
  const savingsBdt = Math.round((safePrice * clampedDiscount) / 100);
  const finalPriceBdt = Math.max(0, safePrice - savingsBdt);
  return { finalPriceBdt, savingsBdt };
}

export interface QuizGradeResult {
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  questionResults: Array<{
    questionId: string;
    isCorrect: boolean;
    selectedIndex: number;
    correctIndex: number;
    explanation?: string;
  }>;
}

export function gradeQuiz(
  questions: QuizQuestion[],
  selectedAnswers: Record<string, number>,
  passThresholdPercent = 60
): QuizGradeResult {
  if (questions.length === 0) {
    return {
      scorePercent: 100,
      correctCount: 0,
      totalCount: 0,
      passed: true,
      questionResults: [],
    };
  }

  let correctCount = 0;
  const questionResults = questions.map((q) => {
    const selectedIndex =
      typeof selectedAnswers[q.id] === 'number' ? selectedAnswers[q.id] : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      isCorrect,
      selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation || '',
    };
  });

  const scorePercent = Math.round((correctCount / questions.length) * 100);
  return {
    scorePercent,
    correctCount,
    totalCount: questions.length,
    passed: scorePercent >= passThresholdPercent,
    questionResults,
  };
}

export function calculateCourseProgress(
  completedLessonIds: string[],
  totalLessons: number
): number {
  if (totalLessons <= 0) return 0;
  const uniqueCompleted = new Set(completedLessonIds).size;
  return Math.min(100, Math.round((uniqueCompleted / totalLessons) * 100));
}

export interface CourseFilterOptions {
  category?: string;
  level?: CourseLevel | 'All';
  searchQuery?: string;
  includeUnpublished?: boolean;
  includeTrashed?: boolean;
}

export function filterCourses(
  courses: Course[],
  options: CourseFilterOptions
): Course[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  return courses.filter((course) => {
    if (!options.includeTrashed && course.trashed) return false;
    if (!options.includeUnpublished && !course.published) return false;
    if (options.category && options.category !== 'All' && course.category !== options.category) {
      return false;
    }
    if (options.level && options.level !== 'All' && course.level !== options.level) {
      return false;
    }
    if (query) {
      const haystack = `${course.title} ${course.titleBn || ''} ${course.subtitle} ${course.category} ${course.instructorName}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function computeAdminAnalytics(courses: Course[], enrollments: Enrollment[]) {
  const courseCategoryMap = new Map<string, string>();
  let publishedCoursesCount = 0;
  let draftCoursesCount = 0;

  for (const c of courses) {
    courseCategoryMap.set(c.id, c.category);
    if (c.published) publishedCoursesCount += 1;
    else draftCoursesCount += 1;
  }

  let totalRevenueBdt = 0;
  let activeEnrollments = 0;
  let completedEnrollments = 0;
  let progressSum = 0;
  const catTotals = new Map<string, { revenueBdt: number; count: number }>();

  for (const e of enrollments) {
    if (e.status !== 'suspended') {
      totalRevenueBdt += e.amountPaidBdt || 0;
    }
    if (e.status === 'active') activeEnrollments += 1;
    if (e.status === 'completed') completedEnrollments += 1;
    progressSum += e.progressPercent || 0;

    const category = courseCategoryMap.get(e.courseId) || 'Other';
    const existing = catTotals.get(category) || { revenueBdt: 0, count: 0 };
    catTotals.set(category, {
      revenueBdt: existing.revenueBdt + (e.status !== 'suspended' ? e.amountPaidBdt || 0 : 0),
      count: existing.count + 1,
    });
  }

  const avgProgressPercent =
    enrollments.length > 0 ? Math.round(progressSum / enrollments.length) : 0;

  const revenueByCategory = Array.from(catTotals.entries())
    .map(([category, stats]) => ({
      category,
      revenueBdt: stats.revenueBdt,
      count: stats.count,
    }))
    .sort((a, b) => b.revenueBdt - a.revenueBdt);

  return {
    totalRevenueBdt,
    activeEnrollments,
    completedEnrollments,
    publishedCoursesCount,
    draftCoursesCount,
    avgProgressPercent,
    revenueByCategory,
  };
}

export function validateCourseDraft(input: {
  id: string;
  title: string;
  subtitle: string;
  instructorName: string;
  priceBdt: number;
}): string | null {
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(input.id)) {
    return 'Course slug ID must be 2–128 characters (letters, numbers, hyphens, or underscores).';
  }
  if (input.title.trim().length < 2 || input.title.trim().length > 160) {
    return 'Course title must be between 2 and 160 characters.';
  }
  if (input.subtitle.trim().length < 2 || input.subtitle.trim().length > 300) {
    return 'Course subtitle must be between 2 and 300 characters.';
  }
  if (input.instructorName.trim().length < 2 || input.instructorName.trim().length > 120) {
    return 'Instructor name must be between 2 and 120 characters.';
  }
  if (Number.isNaN(input.priceBdt) || input.priceBdt < 0 || input.priceBdt > 500000) {
    return 'Price must be between 0 and 500,000 BDT.';
  }
  return null;
}

export function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function interpolateCounterValue(
  target: number,
  progressRatio: number,
  decimals = 0
): number {
  const clamped = Math.max(0, Math.min(1, progressRatio));
  const eased = 1 - Math.pow(1 - clamped, 3);
  const raw = target * eased;
  const factor = Math.pow(10, Math.max(0, decimals));
  return Math.round(raw * factor) / factor;
}

export function normalizeHexColor(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const cleaned = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toUpperCase() : fallback;
}

export function filterStudyResourcesByTab(
  items: StudyResourceItem[],
  tab: StudyResourceTab
): StudyResourceItem[] {
  return items.filter((item) => item.tab === tab);
}

export function reorderCarouselSlides(
  slides: HeroSliderItem[],
  slideId: string,
  direction: 'up' | 'down'
): HeroSliderItem[] {
  const sorted = [...slides].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((s) => s.id === slideId);
  if (idx < 0) return sorted;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return sorted;
  const copy = [...sorted];
  const [item] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, item);
  return copy.map((s, i) => ({ ...s, order: i + 1 }));
}

export function computeBranchRecordMetrics(records: BranchRecord[], branchName?: string) {
  const scoped = branchName
    ? records.filter((r) => r.branchName.toLowerCase() === branchName.toLowerCase())
    : records;

  let totalAdmissions = 0;
  let totalFeeCollectedBdt = 0;
  let attendancePresentCount = 0;
  let attendanceTotalCount = 0;
  let noticesCount = 0;
  let schedulesCount = 0;

  for (const r of scoped) {
    if (r.recordType === 'admission') {
      totalAdmissions += 1;
      if (r.status === 'paid' || typeof r.feePaidBdt === 'number') {
        totalFeeCollectedBdt += Math.max(0, r.feePaidBdt || 0);
      }
    } else if (r.recordType === 'attendance') {
      attendanceTotalCount += 1;
      if (r.status === 'present') attendancePresentCount += 1;
    } else if (r.recordType === 'notice') {
      noticesCount += 1;
    } else if (r.recordType === 'schedule') {
      schedulesCount += 1;
    }
  }

  const attendanceRatePercent =
    attendanceTotalCount > 0
      ? Math.round((attendancePresentCount / attendanceTotalCount) * 100)
      : 0;

  return {
    totalAdmissions,
    totalFeeCollectedBdt,
    attendancePresentCount,
    attendanceTotalCount,
    attendanceRatePercent,
    noticesCount,
    schedulesCount,
  };
}

export function computeGuardianSummary(reports: GuardianReport[]) {
  const active = reports.filter((r) => r.active !== false);
  if (active.length === 0) {
    return {
      studentsLinked: 0,
      avgProgressPercent: 0,
      avgAttendancePercent: 0,
      avgQuizScore: 0,
      paidCount: 0,
      dueCount: 0,
    };
  }
  let prog = 0;
  let att = 0;
  let quiz = 0;
  let paidCount = 0;
  let dueCount = 0;

  for (const r of active) {
    prog += r.progressPercent || 0;
    att += r.attendancePercent || 0;
    quiz += r.examAverage || 0;
    if (r.feeStatus === 'Due') dueCount += 1;
    else paidCount += 1;
  }

  return {
    studentsLinked: active.length,
    avgProgressPercent: Math.round(prog / active.length),
    avgAttendancePercent: Math.round(att / active.length),
    avgQuizScore: Math.round(quiz / active.length),
    paidCount,
    dueCount,
  };
}

export interface VideoEmbedInfo {
  kind: 'iframe' | 'video' | 'none';
  src: string;
}

export function extractYoutubeVideoId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.split('/')[2];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
      if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/live/')) {
        const id = parsed.pathname.split('/')[2];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
      const v = parsed.searchParams.get('v');
      return v && /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? v : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractEmbedVideoUrl(rawUrl?: string): VideoEmbedInfo {
  if (!rawUrl) return { kind: 'none', src: '' };
  const trimmed = rawUrl.trim();
  if (!trimmed || /^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) {
    return { kind: 'none', src: '' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { kind: 'none', src: '' };
    }
    const ytId = extractYoutubeVideoId(trimmed);
    if (ytId) {
      return {
        kind: 'iframe',
        src: `https://www.youtube.com/embed/${encodeURIComponent(ytId)}?rel=0`,
      };
    }

    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vimeo.com') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^\d+$/.test(id)) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'video', src: parsed.toString() };
    }
    return { kind: 'iframe', src: parsed.toString() };
  } catch {
    return { kind: 'none', src: '' };
  }
}

export function computeAttendanceMetrics(
  records: AttendanceRecord[],
  modeFilter?: 'all' | 'online' | 'offline'
) {
  const scoped =
    modeFilter && modeFilter !== 'all'
      ? records.filter((r) => r.mode === modeFilter)
      : records;

  let onlineCount = 0;
  let offlineCount = 0;
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;

  for (const r of scoped) {
    if (r.mode === 'online') onlineCount += 1;
    else offlineCount += 1;
    if (r.status === 'present') presentCount += 1;
    else if (r.status === 'late') lateCount += 1;
    else absentCount += 1;
  }

  const totalCount = scoped.length;
  const attendanceRatePercent =
    totalCount > 0 ? Math.round(((presentCount + lateCount) / totalCount) * 100) : 0;

  return {
    totalCount,
    onlineCount,
    offlineCount,
    presentCount,
    absentCount,
    lateCount,
    attendanceRatePercent,
  };
}

export function computePaymentSummary(transactions: PaymentTransaction[]) {
  let verifiedRevenueBdt = 0;
  let pendingRevenueBdt = 0;
  let verifiedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  const byMethod: Record<string, { count: number; totalBdt: number }> = {};

  for (const tx of transactions) {
    const amount = Math.max(0, tx.amountBdt || 0);
    if (tx.status === 'verified') {
      verifiedCount += 1;
      verifiedRevenueBdt += amount;
    } else if (tx.status === 'pending') {
      pendingCount += 1;
      pendingRevenueBdt += amount;
    } else {
      rejectedCount += 1;
    }
    const bucket = byMethod[tx.gateway] || { count: 0, totalBdt: 0 };
    bucket.count += 1;
    if (tx.status === 'verified') bucket.totalBdt += amount;
    byMethod[tx.gateway] = bucket;
  }

  return {
    verifiedRevenueBdt,
    pendingRevenueBdt,
    verifiedCount,
    pendingCount,
    rejectedCount,
    byMethod,
  };
}

export function isSafeImageSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function filterNotificationsByRole(
  notifications: AppNotification[],
  role: UserRole
): AppNotification[] {
  if (role === 'admin') return notifications;
  return notifications.filter((n) => n.targetRoles.includes(role));
}

export function countUnreadNotifications(
  notifications: AppNotification[],
  seenIds: string[]
): number {
  const seenSet = new Set(seenIds);
  let count = 0;
  for (const n of notifications) {
    if (!seenSet.has(n.id)) count += 1;
  }
  return count;
}

export function markNotificationSeen(seenIds: string[], id: string): string[] {
  if (!id || seenIds.includes(id)) return seenIds;
  return [...seenIds, id];
}

export function markAllNotificationsSeen(
  notifications: AppNotification[],
  seenIds: string[]
): string[] {
  const merged = new Set(seenIds);
  for (const n of notifications) merged.add(n.id);
  return Array.from(merged);
}

export function validateRegistrationInput(input: {
  name: string;
  email: string;
  phone: string;
}): string | null {
  if (input.name.trim().length < 2 || input.name.trim().length > 100) {
    return 'Please enter a valid full name (at least 2 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return 'Please enter a valid email address.';
  }
  const cleanDigits = input.phone.replace(/[^0-9+]/g, '');
  if (cleanDigits.length < 8 || cleanDigits.length > 20) {
    return 'Please enter a valid phone number (e.g. 017XXXXXXXX).';
  }
  return null;
}

export function isBranchSuspended(
  branchName: string | undefined,
  campuses: CampusItem[],
  branchManagers: BranchManagerProfile[]
): boolean {
  if (!branchName || !branchName.trim()) return false;
  const normalized = branchName.trim().toLowerCase();

  const matchingCampus = campuses.find(
    (c) =>
      c.nameEn.trim().toLowerCase() === normalized ||
      c.nameBn.trim().toLowerCase() === normalized
  );
  if (matchingCampus && (matchingCampus.suspended === true || matchingCampus.active === false)) {
    return true;
  }

  const matchingManagers = branchManagers.filter(
    (m) => m.branchName.trim().toLowerCase() === normalized
  );
  if (matchingManagers.length > 0 && matchingManagers.every((m) => !m.active)) {
    return true;
  }
  return false;
}

export function filterActiveStorefrontBranches(
  campuses: CampusItem[],
  branchManagers: BranchManagerProfile[]
): CampusItem[] {
  return campuses.filter((campus) => {
    if (campus.active === false || campus.suspended === true) return false;
    return (
      !isBranchSuspended(campus.nameEn, campuses, branchManagers) &&
      !isBranchSuspended(campus.nameBn, campuses, branchManagers)
    );
  });
}

export function filterActiveNotices(
  notices: GlobalNoticeItem[],
  campuses: CampusItem[],
  branchManagers: BranchManagerProfile[]
): GlobalNoticeItem[] {
  return notices
    .filter((n) => n.active && !isBranchSuspended(n.branchName, campuses, branchManagers))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
}

export interface ValidatedAnalyticsStack {
  validFbPixelId: string | null;
  validGaId: string | null;
  validHotjarId: string | null;
  validCloudflareToken: string | null;
  validConversionId: string | null;
  validConversionLabel: string | null;
  validGtmId: string | null;
  validMixpanelToken: string | null;
  validCdnBaseUrl: string | null;
}

export function validateAnalyticsStack(seo?: Partial<SeoMetaSettings>): ValidatedAnalyticsStack {
  const cleanFb = (seo?.fbPixelId || '').trim();
  const cleanGa = (seo?.gaMeasurementId || '').trim();
  const cleanHj = (seo?.hotjarSiteId || '').trim();
  const cleanCf = (seo?.cloudflareBeaconToken || '').trim();
  const cleanConvId = (seo?.googleConversionId || '').trim();
  const cleanConvLabel = (seo?.googleConversionLabel || '').trim();
  const cleanGtm = (seo?.gtmContainerId || '').trim();
  const cleanMp = (seo?.mixpanelToken || '').trim();
  const cleanCdn = (seo?.cdnBaseUrl || '').trim().replace(/\/+$/, '');

  let validCdnBaseUrl: string | null = null;
  if (cleanCdn && /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9/_-]*)?$/i.test(cleanCdn)) {
    validCdnBaseUrl = cleanCdn;
  }

  return {
    validFbPixelId: /^\d{6,20}$/.test(cleanFb) ? cleanFb : null,
    validGaId: /^G-[A-Z0-9]{6,16}$/i.test(cleanGa) ? cleanGa.toUpperCase() : null,
    validHotjarId: /^\d{5,12}$/.test(cleanHj) ? cleanHj : null,
    validCloudflareToken: /^[a-f0-9]{24,48}$/i.test(cleanCf) ? cleanCf.toLowerCase() : null,
    validConversionId: /^AW-\d{6,14}$/i.test(cleanConvId) ? cleanConvId.toUpperCase() : null,
    validConversionLabel: /^[A-Za-z0-9_-]{6,32}$/.test(cleanConvLabel) ? cleanConvLabel : null,
    validGtmId: /^GTM-[A-Z0-9]{5,12}$/i.test(cleanGtm) ? cleanGtm.toUpperCase() : null,
    validMixpanelToken: /^[a-f0-9]{24,40}$/i.test(cleanMp) ? cleanMp.toLowerCase() : null,
    validCdnBaseUrl,
  };
}

export function resolveCdnImageUrl(url?: string, cdnBaseUrl?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const { validCdnBaseUrl } = validateAnalyticsStack({ cdnBaseUrl });
  if (!validCdnBaseUrl) return trimmed;
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${validCdnBaseUrl}${normalizedPath}`;
}

export function summarizeCourseContentBreakdown(
  course: Course,
  lessons: Lesson[] = [],
  matchingLiveCount = 0
) {
  const source = lessons.length > 0 ? lessons : course.syllabusSummary || [];
  let recordedCount = 0;
  let examCount = 0;
  let notesCount = 0;

  for (const item of source) {
    if (item.type === 'quiz') examCount += 1;
    else if (item.type === 'reading') notesCount += 1;
    else recordedCount += 1;
  }

  const effectiveRecorded = Math.max(recordedCount, source.length === 0 ? course.lessonCount || 0 : 0);
  const liveCount = Math.max(0, matchingLiveCount);

  return {
    recordedCount: effectiveRecorded,
    liveCount,
    examCount,
    notesCount,
    totalItems: effectiveRecorded + liveCount + examCount + notesCount,
  };
}

export function parseInitialAppRoute(
  search: string,
  pathname = '/'
): { view: AppView; courseId: string | null; isSecretAdmin: boolean } {
  const params = new URLSearchParams(search);
  if (
    params.get('admin') === 'secret' ||
    pathname.startsWith('/admin-secret') ||
    pathname.startsWith('/portal-control-x')
  ) {
    return { view: 'admin', courseId: null, isSecretAdmin: true };
  }
  const courseParam = params.get('course')?.trim();
  if (courseParam) {
    return { view: 'course-detail', courseId: courseParam, isSecretAdmin: false };
  }
  const coursePathMatch = /^\/course\/([a-zA-Z0-9_-]+)\/?$/.exec(pathname);
  if (coursePathMatch) {
    return { view: 'course-detail', courseId: coursePathMatch[1], isSecretAdmin: false };
  }

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const viewParam = params.get('view');
  const candidate = viewParam || cleanPath.replace(/^\//, '');

  const routeMap: Record<string, AppView> = {
    hsc: 'landing-hsc',
    'landing-hsc': 'landing-hsc',
    ssc: 'landing-ssc',
    'landing-ssc': 'landing-ssc',
    'class-5-8': 'landing-class',
    class: 'landing-class',
    'landing-class': 'landing-class',
    english: 'landing-english',
    'landing-english': 'landing-english',
    skills: 'landing-skills',
    'landing-skills': 'landing-skills',
    free: 'landing-free',
    'landing-free': 'landing-free',
    store: 'landing-store',
    'landing-store': 'landing-store',
    instructors: 'landing-instructors',
    'landing-instructors': 'landing-instructors',
    'join-teacher': 'landing-join-teacher',
    'landing-join-teacher': 'landing-join-teacher',
    affiliate: 'landing-affiliate',
    'landing-affiliate': 'landing-affiliate',
    'affiliate-portal': 'affiliate-portal',
    'live-classes': 'live-classes',
    'my-learning': 'my-learning',
    teacher: 'teacher',
    'branch-manager': 'branch-manager',
    guardian: 'guardian',
    'verify-cert': 'verify-cert',
  };

  if (candidate && routeMap[candidate]) {
    return { view: routeMap[candidate], courseId: null, isSecretAdmin: false };
  }
  return { view: 'home', courseId: null, isSecretAdmin: false };
}

export function getAcademicTimelineSteps(track: 'hsc' | 'ssc', cycle: string, lang: 'bn' | 'en') {
  if (track === 'ssc') {
    const isNine = cycle === 'SSC 28' || cycle === 'SSC 29';
    return lang === 'bn'
      ? [
          {
            monthLabel: isNine ? 'জুলাই - সেপ্টেম্বর' : 'আগস্ট - সেপ্টেম্বর',
            title: 'বেসিক কনসেপ্ট ও ফাউন্ডেশন',
            subtitle: 'নবম ও দশম শ্রেণির মূল বিষয় ও গ্রামার কভারেজ',
          },
          {
            monthLabel: 'অক্টোবর - নভেম্বর',
            title: 'সাপ্তাহিক CQ ও MCQ প্র্যাকটিস',
            subtitle: 'বোর্ড প্রশ্নের প্যাটার্ন ও অধ্যায়ভিত্তিক সলিউশন',
          },
          {
            monthLabel: 'ডিসেম্বর - জানুয়ারি',
            title: 'ফাইনাল মডেল টেস্ট ও রিভিশন',
            subtitle: 'পূর্ণাঙ্গ টেস্ট পেপার ও মাস্টারবুক সমাধান',
          },
          {
            monthLabel: 'বোর্ড পরীক্ষা পূর্ব',
            title: 'A+ গ্যারান্টি সুপার সলভ',
            subtitle: '২৪/৭ ডাউট সলভ ও ফাইনাল সাজেশন',
          },
        ]
      : [
          {
            monthLabel: isNine ? 'Jul - Sep' : 'Aug - Sep',
            title: 'Core Foundations',
            subtitle: 'Full syllabus English, Math & Science basics',
          },
          {
            monthLabel: 'Oct - Nov',
            title: 'Weekly CQ & MCQ',
            subtitle: 'Board-style question bank & sheets',
          },
          {
            monthLabel: 'Dec - Jan',
            title: 'Model Tests & Review',
            subtitle: 'Timed mocks and masterbook drills',
          },
          {
            monthLabel: 'Pre-Board',
            title: 'A+ Final Sprint',
            subtitle: 'Rapid revision & 24/7 doubt solving',
          },
        ];
  }

  return lang === 'bn'
    ? [
        {
          monthLabel: `${cycle} · ধাপ ১`,
          title: 'আগস্ট – সেপ্টেম্বর: বেসিক ক্লিয়ার',
          subtitle: 'ইংরেজি ১ম ও ২য় পত্র, ICT ও গ্রুপ বিষয়ের লাইভ ক্লাস',
        },
        {
          monthLabel: `${cycle} · ধাপ ২`,
          title: 'অক্টোবর – নভেম্বর: CQ ও MCQ ব্যাংক',
          subtitle: 'সৃজনশীল, গ্রামার ও রাইটিং স্কিল ডেভেলপমেন্ট',
        },
        {
          monthLabel: `${cycle} · ধাপ ৩`,
          title: 'ডিসেম্বর – জানুয়ারি: ফাইনাল রিভিশন',
          subtitle: 'অধ্যায়ভিত্তিক পূর্ণাঙ্গ মক টেস্ট ও লিডারবোর্ড',
        },
        {
          monthLabel: `${cycle} · ধাপ ৪`,
          title: 'এডমিশন রেডিনেস ও মাস্টারবুক',
          subtitle: 'ভার্সিটি, মেডিকেল ও ইঞ্জিনিয়ারিং প্রিপ ফাউন্ডেশন',
        },
      ]
    : [
        {
          monthLabel: `${cycle} · Phase 1`,
          title: 'Aug – Sep: Concept Mastery',
          subtitle: 'English 1st & 2nd Paper, ICT & Core Group Live',
        },
        {
          monthLabel: `${cycle} · Phase 2`,
          title: 'Oct – Nov: CQ & MCQ Bank',
          subtitle: 'Structured writing, grammar & board problems',
        },
        {
          monthLabel: `${cycle} · Phase 3`,
          title: 'Dec – Jan: Full Mock Revision',
          subtitle: 'Timed SuperPrep exams with analytics',
        },
        {
          monthLabel: `${cycle} · Phase 4`,
          title: 'Admission Foundation',
          subtitle: 'Early Varsity, Medical & Engineering bridge',
        },
      ];
}

export function buildCourseSharePath(courseId: string): string {
  return `?course=${encodeURIComponent(courseId.trim())}`;
}

export function isSafeNavigationUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (/^#[a-zA-Z0-9_-]+$/.test(trimmed)) return true;
  if (/^\/(?!\/)/.test(trimmed)) return true;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

export function isSafeExternalHttpUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

export interface CourseProgressBreakdown {
  total: number;
  completedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  completedPercent: number;
  inProgressPercent: number;
  notStartedPercent: number;
  overallPercent: number;
}

export function computeCourseProgressBreakdown(
  enrollments: Enrollment[]
): CourseProgressBreakdown {
  const activeList = enrollments.filter((e) => e.status !== 'suspended');
  const total = activeList.length;
  if (total === 0) {
    return {
      total: 0,
      completedCount: 0,
      inProgressCount: 0,
      notStartedCount: 0,
      completedPercent: 0,
      inProgressPercent: 0,
      notStartedPercent: 0,
      overallPercent: 0,
    };
  }

  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let progressSum = 0;

  for (const e of activeList) {
    const pct = Math.min(100, Math.max(0, e.progressPercent || 0));
    progressSum += pct;
    if (e.status === 'completed' || pct >= 100) {
      completedCount += 1;
    } else if (pct > 0 || (e.completedLessonIds?.length || 0) > 0) {
      inProgressCount += 1;
    } else {
      notStartedCount += 1;
    }
  }

  const completedPercent = Math.round((completedCount / total) * 100);
  const inProgressPercent = Math.min(
    100 - completedPercent,
    Math.round((inProgressCount / total) * 100)
  );
  const notStartedPercent = Math.max(0, 100 - completedPercent - inProgressPercent);
  const overallPercent = Math.round(progressSum / total);

  return {
    total,
    completedCount,
    inProgressCount,
    notStartedCount,
    completedPercent,
    inProgressPercent,
    notStartedPercent,
    overallPercent,
  };
}

export interface TopStudentSummary {
  uid: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  courseTitle: string;
  progressPercent: number;
  completedLessonsCount: number;
}

export function computeTopStudents(
  users: UserProfile[],
  enrollments: Enrollment[],
  courses: Course[],
  limit = 3
): TopStudentSummary[] {
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const byUser = new Map<
    string,
    { maxProgress: number; totalProgress: number; count: number; completedLessons: number; topCourseId: string }
  >();

  for (const enr of enrollments) {
    if (enr.status === 'suspended') continue;
    const pct = Math.min(100, Math.max(0, enr.progressPercent || 0));
    const done = enr.completedLessonIds?.length || 0;
    const prev = byUser.get(enr.userId);
    if (!prev) {
      byUser.set(enr.userId, {
        maxProgress: pct,
        totalProgress: pct,
        count: 1,
        completedLessons: done,
        topCourseId: enr.courseId,
      });
    } else {
      byUser.set(enr.userId, {
        maxProgress: Math.max(prev.maxProgress, pct),
        totalProgress: prev.totalProgress + pct,
        count: prev.count + 1,
        completedLessons: prev.completedLessons + done,
        topCourseId: pct >= prev.maxProgress ? enr.courseId : prev.topCourseId,
      });
    }
  }

  const summaries: TopStudentSummary[] = [];
  for (const [uid, stats] of byUser.entries()) {
    const profile = userMap.get(uid);
    if (profile && profile.role !== 'student') continue;
    const course = courseMap.get(stats.topCourseId);
    summaries.push({
      uid,
      displayName: profile?.displayName || profile?.email || 'Student',
      email: profile?.email || '',
      avatarUrl: profile?.avatarUrl,
      courseTitle: course?.title || stats.topCourseId,
      progressPercent: Math.round(stats.totalProgress / Math.max(1, stats.count)),
      completedLessonsCount: stats.completedLessons,
    });
  }

  return summaries
    .sort(
      (a, b) =>
        b.progressPercent - a.progressPercent ||
        b.completedLessonsCount - a.completedLessonsCount ||
        a.displayName.localeCompare(b.displayName)
    )
    .slice(0, Math.max(1, limit));
}

export interface AnalyticsSeriesPoint {
  monthKey: string;
  label: string;
  students: number;
  enrollments: number;
  courseViews: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeAnalyticsSeries(
  users: UserProfile[],
  enrollments: Enrollment[],
  courses: Course[],
  monthsCount = 6,
  referenceDate: Date = new Date()
): AnalyticsSeriesPoint[] {
  const safeCount = Math.min(12, Math.max(3, Math.round(monthsCount)));
  const buckets: Array<{ year: number; month: number; key: string; label: string; endTs: number }> = [];

  for (let i = safeCount - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() - i, 1));
    const endOfMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    buckets.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: MONTH_NAMES[d.getUTCMonth()],
      endTs: endOfMonth.getTime(),
    });
  }

  const studentUsers = users.filter((u) => u.role === 'student');
  const activeEnrollments = enrollments.filter((e) => e.status !== 'suspended');
  const publishedCourseCount = courses.filter((c) => c.published && !c.trashed).length;

  return buckets.map((bucket, idx) => {
    const studentsToDate = studentUsers.filter((u) => {
      const ts = Date.parse(u.createdAt);
      return Number.isNaN(ts) || ts <= bucket.endTs;
    }).length;

    const enrollmentsToDate = activeEnrollments.filter((e) => {
      const ts = Date.parse(e.enrolledAt);
      return Number.isNaN(ts) || ts <= bucket.endTs;
    }).length;

    const completedUnits = activeEnrollments.reduce(
      (sum, e) => sum + (e.completedLessonIds?.length || 0),
      0
    );

    const isLast = idx === buckets.length - 1;
    const students = isLast ? studentUsers.length : studentsToDate;
    const enrCount = isLast ? activeEnrollments.length : enrollmentsToDate;
    const courseViews =
      enrCount * 3 + completedUnits * 2 + Math.round((publishedCourseCount * (idx + 1)) / safeCount);

    return {
      monthKey: bucket.key,
      label: bucket.label,
      students,
      enrollments: enrCount,
      courseViews,
    };
  });
}

export interface NormalizedHeroSunConfig {
  enabled: boolean;
  coreColor: string;
  horizonColor: string;
  speedSec: number;
  intensityPercent: number;
  opacityScale: number;
  sizePx: number;
  animated: boolean;
}

export function normalizeHeroSunConfig(
  theme?: Partial<ThemeColorsSettings>
): NormalizedHeroSunConfig {
  const animationsEnabled = theme?.animationsEnabled !== false;
  const enabled = theme?.heroSunEnabled !== false;
  const coreColor = normalizeHexColor(
    theme?.heroSunColor || theme?.heroGlowColor,
    '#F59E0B'
  );
  const horizonColor = normalizeHexColor(
    theme?.heroSunHorizonColor || theme?.primaryAccent,
    '#EA580C'
  );

  const rawSpeed = Number(theme?.heroSunSpeedSec);
  const speedSec = Number.isFinite(rawSpeed)
    ? Math.min(90, Math.max(8, Math.round(rawSpeed)))
    : 28;

  const rawIntensity = Number(theme?.heroSunIntensity);
  const intensityPercent = Number.isFinite(rawIntensity)
    ? Math.min(100, Math.max(10, Math.round(rawIntensity)))
    : 75;

  const rawSize = Number(theme?.heroSunSizePx);
  const sizePx = Number.isFinite(rawSize)
    ? Math.min(640, Math.max(160, Math.round(rawSize)))
    : 340;

  return {
    enabled,
    coreColor,
    horizonColor,
    speedSec,
    intensityPercent,
    opacityScale: Number((intensityPercent / 100).toFixed(2)),
    sizePx,
    animated: enabled && animationsEnabled,
  };
}

export function getDefaultViewForRole(role?: UserRole): AppView {
  switch (role) {
    case 'admin':
      return 'admin';
    case 'teacher':
      return 'teacher';
    case 'branch_manager':
      return 'branch-manager';
    case 'guardian':
      return 'guardian';
    case 'affiliate':
      return 'affiliate-portal';
    case 'student':
      return 'my-learning';
    default:
      return 'home';
  }
}

export function canAccessPortalView(role: UserRole | undefined, view: AppView): boolean {
  if (
    view === 'live-classes' ||
    view === 'verify-cert' ||
    view === 'home' ||
    view.startsWith('landing-')
  ) {
    return true;
  }
  if (!role) return false;
  if (role === 'admin') return true;
  if (view === 'my-learning') return role === 'student';
  if (view === 'teacher') return role === 'teacher';
  if (view === 'branch-manager') return role === 'branch_manager';
  if (view === 'guardian') return role === 'guardian';
  if (view === 'affiliate-portal') return role === 'affiliate';
  if (view === 'admin') return false;
  return true;
}

export interface PortalNavLink {
  view: AppView;
  labelBn: string;
  labelEn: string;
}

export function getVisiblePortalLinksForUser(user: UserProfile | null): PortalNavLink[] {
  const basePublic: PortalNavLink[] = [
    { view: 'live-classes', labelBn: 'লাইভ ক্লাস', labelEn: 'Live Classes' },
    { view: 'verify-cert', labelBn: 'সার্টিফিকেট যাচাই', labelEn: 'Verify Certificate' },
  ];
  if (!user) return basePublic;

  switch (user.role) {
    case 'student':
      return [
        { view: 'my-learning', labelBn: 'স্টুডেন্ট প্যানেল', labelEn: 'Student Panel' },
        ...basePublic,
      ];
    case 'teacher':
      return [
        { view: 'teacher', labelBn: 'টিচার প্যানেল', labelEn: 'Teacher Panel' },
        ...basePublic,
      ];
    case 'branch_manager':
      return [
        { view: 'branch-manager', labelBn: 'ব্রাঞ্চ পোর্টাল', labelEn: 'Branch Portal' },
        ...basePublic,
      ];
    case 'guardian':
      return [
        { view: 'guardian', labelBn: 'অভিভাবক পোর্টাল', labelEn: 'Guardian Portal' },
        ...basePublic,
      ];
    case 'affiliate':
      return [
        { view: 'affiliate-portal', labelBn: 'অ্যাফিলিয়েট পোর্টাল', labelEn: 'Affiliate Portal' },
        ...basePublic,
      ];
    case 'admin':
      return [
        { view: 'admin', labelBn: 'এডমিন কনসোল', labelEn: 'Admin Console' },
        { view: 'teacher', labelBn: 'টিচার প্যানেল', labelEn: 'Teacher Panel' },
        { view: 'branch-manager', labelBn: 'ব্রাঞ্চ পোর্টাল', labelEn: 'Branch Portal' },
        { view: 'affiliate-portal', labelBn: 'অ্যাফিলিয়েট পোর্টাল', labelEn: 'Affiliate Portal' },
        ...basePublic,
      ];
    default:
      return basePublic;
  }
}

export function resolveHeroSliderImageFit(slide?: Pick<HeroSliderItem, 'imageFit'> | null): 'contain' | 'cover' {
  return slide?.imageFit === 'cover' ? 'cover' : 'contain';
}

export type StoreBookGroup = 'HSC' | 'SSC' | 'Class 8' | 'Class 7' | 'Class 6' | 'English';
export type StoreBookFormat = 'Printed Book' | 'PDF Guide';

export function buildBookStoreDurationTag(
  group: StoreBookGroup,
  format: StoreBookFormat,
  deliveryNote?: string
): string {
  const cleanNote = (deliveryNote || '').trim();
  return cleanNote ? `${group} | ${format} | ${cleanNote}` : `${group} | ${format}`;
}

export function parseBookStoreMetadata(course: Course): {
  group: StoreBookGroup;
  format: StoreBookFormat;
  deliveryNoteBn: string;
  deliveryNoteEn: string;
} {
  const tag = (course.durationLabel || '').trim();
  const parts = tag.split('|').map((s) => s.trim());
  const validGroups: StoreBookGroup[] = ['HSC', 'SSC', 'Class 8', 'Class 7', 'Class 6', 'English'];
  let group: StoreBookGroup = validGroups.find(
    (g) => g.toLowerCase() === (parts[0] || '').toLowerCase()
  ) || 'English';

  if (parts.length < 2) {
    const searchable = `${course.title} ${course.titleBn || ''}`.toLowerCase();
    if (searchable.includes('hsc')) group = 'HSC';
    else if (searchable.includes('ssc')) group = 'SSC';
    else if (searchable.includes('class 8') || searchable.includes('৮ম') || searchable.includes('অষ্টম')) group = 'Class 8';
    else if (searchable.includes('class 7') || searchable.includes('৭ম') || searchable.includes('সপ্তম')) group = 'Class 7';
    else if (searchable.includes('class 6') || searchable.includes('৬ষ্ঠ') || searchable.includes('ষষ্ঠ')) group = 'Class 6';
    else group = 'English';
  }

  const rawFormat = (parts[1] || '').toLowerCase();
  const isPdf =
    rawFormat.includes('pdf') ||
    `${course.title} ${course.titleBn || ''}`.toLowerCase().includes('pdf');
  const format: StoreBookFormat = isPdf ? 'PDF Guide' : 'Printed Book';

  const customNote = parts[2] || '';
  return {
    group,
    format,
    deliveryNoteBn: customNote || (isPdf ? 'ইনস্ট্যান্ট PDF' : 'প্রিন্টেড বুক'),
    deliveryNoteEn: customNote || (isPdf ? 'Instant PDF' : 'Printed Book'),
  };
}

export function computeLiveClassStatus(lc: LiveClass): 'live' | 'scheduled' | 'completed' {
  if (lc.status === 'live' || lc.status === 'scheduled' || lc.status === 'completed') {
    return lc.status;
  }
  return lc.active ? 'scheduled' : 'completed';
}

export function serializeAttendanceCsv(records: AttendanceRecord[]): string {
  const escape = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const header = ['Session Date', 'Student Name', 'Student Email', 'Course', 'Branch', 'Mode', 'Status', 'Recorded By']
    .map(escape)
    .join(',');
  const rows = records.map((r) =>
    [
      r.sessionDate,
      r.studentName,
      r.studentEmail || '',
      r.courseTitle,
      r.branchName || '',
      r.mode,
      r.status,
      r.recordedBy,
    ]
      .map(escape)
      .join(',')
  );
  return [header, ...rows].join('\n');
}



