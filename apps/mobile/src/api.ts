import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'aec.student.session-token';
const DEFAULT_API_URL = 'https://alomsenglishcenter.com';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || DEFAULT_API_URL
).replace(/\/+$/, '');

export type ApiUser = {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  [key: string]: unknown;
};

export type Course = {
  id: string;
  title: string;
  description?: string;
  shortDescription?: string;
  thumbnailUrl?: string;
  imageUrl?: string;
  price?: number;
  priceBdt?: number;
  originalPriceBdt?: number;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  learningOutcomes?: string[];
  requirements?: string[];
  targetAudience?: string[];
  category?: string;
  level?: string;
  instructorName?: string;
  durationLabel?: string;
  seoTitle?: string;
  seoDescription?: string;
  published?: boolean;
  trashed?: boolean;
  [key: string]: unknown;
};

export type Lesson = {
  id: string;
  title: string;
  moduleTitle?: string;
  type?: string;
  durationMinutes?: number;
  isFreePreview?: boolean;
  videoUrl?: string;
  notesMarkdown?: string;
  lectureNotes?: string;
  attachmentUrl?: string;
  quizQuestions?: QuizQuestion[];
  published?: boolean;
};

export type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
};

export type LessonProgress = {
  id: string;
  progressPercent: number;
  completedLessonIds: string[];
  status: string;
};

export type LessonQuizResult = {
  result: { scorePercent: number; correctCount: number; totalCount: number; passed: boolean };
  enrollment: { id: string; progressPercent: number; completedLessonIds: string[]; status: string } | null;
  certificateIssued: string | null;
};

type ApiErrorPayload = { error?: string; message?: string };

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

function normalizeEscapedNewlines<T>(value: T): T {
  if (typeof value === 'string') {
    return value.replace(/\\+r\\+n/g, '\n').replace(/\\+n/g, '\n') as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeEscapedNewlines(item)) as T;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        normalizeEscapedNewlines(item),
      ])
    ) as T;
  }
  return value;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
  adminPinToken?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-AEC-Client', 'mobile');
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (adminPinToken) headers.set('X-Admin-Pin-Token', adminPinToken);

  const response = await fetch(`${API_BASE_URL}/api${path}`, {
    ...options,
    headers,
    credentials: 'omit',
  });

  const payload = normalizeEscapedNewlines((await response.json().catch(() => ({}))) as T & ApiErrorPayload);
  if (!response.ok) {
    const message = payload.error || payload.message || `Request failed (${response.status}).`;
    throw new ApiRequestError(message, response.status);
  }
  return payload;
}

export const sessionStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  save: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};

export async function requestPasswordReset(email: string) {
  return request<{ sent: boolean; message: string }>('/auth/forgot-password', {
    method: 'POST', body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}
export async function resetPassword(email: string, code: string, password: string) {
  return request<{ reset: boolean; message: string }>('/auth/reset-password', {
    method: 'POST', body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim(), password }),
  });
}

export async function signIn(email: string, password: string) {
  const result = await request<{ token: string; user: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!result.token || !result.user) throw new Error('The server returned an incomplete sign-in response.');
  if (!['student', 'teacher'].includes(result.user.role)) {
    throw new Error('Admin account পরিচালনার জন্য Website Admin ব্যবহার করুন। এই App-এ Student ও Teacher account ব্যবহার করা যাবে।');
  }
  await sessionStore.save(result.token);
  return result.user;
}


export async function registerStudent(displayName: string, email: string, password: string, phone: string) {
  return request<{ verificationRequired: boolean; email: string; message: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ displayName: displayName.trim(), email: email.trim().toLowerCase(), password, phone: phone.trim() }),
  });
}

export async function verifyStudentEmail(email: string, code: string) {
  const result = await request<{ verified: boolean; token: string; user: ApiUser }>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
  });
  if (!result.token || !result.user) throw new Error('The server returned an incomplete verification response.');
  if (!['student', 'teacher'].includes(result.user.role)) {
    throw new Error('Admin account পরিচালনার জন্য Website Admin ব্যবহার করুন। এই App-এ Student ও Teacher account ব্যবহার করা যাবে.');
  }
  await sessionStore.save(result.token);
  return result.user;
}

export async function resendStudentVerification(email: string) {
  return request<{ sent: boolean; message: string }>('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function verifyAdminPin(token: string, pin: string) {
  const result = await request<{ verified: boolean; pinToken: string }>('/admin/verify-pin', {
    method: 'POST',
    body: JSON.stringify({ pin: pin.trim() }),
  }, token);
  if (!result.verified || !result.pinToken) {
    throw new Error('Admin PIN verification response is incomplete.');
  }
  return result.pinToken;
}

export async function getCurrentUser(token: string) {
  const result = await request<{ user: ApiUser }>('/auth/me', {}, token);
  return result.user;
}

export async function updateStudentProfile(
  token: string,
  input: { displayName: string; phone: string; avatarUrl: string },
) {
  const result = await request<{ user: ApiUser }>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  }, token);
  if (!result.user) throw new Error('The server returned an incomplete profile response.');
  return result.user;
}

export async function signOut(token: string) {
  try {
    await request<{ ok: boolean }>('/auth/logout', { method: 'POST' }, token);
  } finally {
    await sessionStore.clear();
  }
}

export type AppHomeSettings = {
  appSettings?: { appName?: string; appTaglineBn?: string; appTaglineEn?: string; primaryColor?: string; accentColor?: string; logoUrl?: string; launcherIconUrl?: string; splashEnabled?: boolean; splashLogoUrl?: string; splashTextBn?: string; splashTextEn?: string; splashBackgroundColor?: string; appEnabled?: boolean; maintenanceMode?: boolean; maintenanceMessageBn?: string; maintenanceMessageEn?: string; studentRegistrationEnabled?: boolean; courseCatalogEnabled?: boolean; liveClassesEnabled?: boolean; paymentsEnabled?: boolean; teacherPortalEnabled?: boolean };
  brandName?: string;
  brandTaglineBn?: string;
  logoUrl?: string;
  loadingScreen?: { enabled?: boolean; logoUrl?: string; textBn?: string; backgroundColor?: string; speedMs?: number; animation?: 'orbit' | 'pulse' | 'ring' };
  heroHeadlineBn?: string;
  heroSubheadlineBn?: string;
  announcementActive?: boolean;
  announcementTextBn?: string;
  announcementCtaBn?: string;
  admissionBanner?: { badgeBn?: string; headlineBn?: string; subBn?: string; ctaBn?: string; imageUrl?: string };
  paymentGateways?: Array<{ id: string; label: string; enabled: boolean; accountInfo: string; instructionsBn: string; instructionsEn?: string }>;
  heroSliders?: Array<{ id: string; titleBn?: string; subtitleBn?: string; imageUrl?: string; mobileImageUrl?: string; active?: boolean; order?: number; ctaBn?: string }>;
  teachers?: Array<{ id: string; name?: string; nameBn?: string; titleBn?: string; imageUrl?: string; active?: boolean }>;
};

export type AppLiveClass = { id: string; title: string; instructorName: string; scheduledAtLabel: string; scheduledIso: string; durationMinutes: number; meetingLink: string; active: boolean; courseId?: string; batchId?: string; classMode?: 'external' | 'p2p' | 'livekit' };

export async function getCatalog(token?: string) {
  return request<{ settings?: AppHomeSettings; courses: Course[]; liveClasses: AppLiveClass[]; courseBatches: unknown[] }>(
    '/bootstrap',
    {},
    token,
  );
}

export type CheckoutQuote = {
  courseId: string;
  courseTitle: string;
  originalPriceBdt: number;
  couponCode: string;
  discountPercent: number;
  payableBdt: number;
};

export async function getCheckoutQuote(courseId: string, couponCode = '') {
  return request<{ quote: CheckoutQuote }>('/checkout/quote', {
    method: 'POST',
    body: JSON.stringify({ courseId, couponCode }),
  });
}

export async function submitCheckout(
  token: string,
  input: { courseId: string; couponCode?: string; gateway?: string; txId?: string; studentPhone?: string },
) {
  return request<{
    quote: CheckoutQuote;
    transactionId: string;
    txReference: string;
    status: 'verified' | 'pending';
    enrollment?: { id: string; status: string; courseId: string };
  }>('/checkout/submit', {
    method: 'POST',
    body: JSON.stringify(input),
  }, token);
}

export type TeacherPortalAttendance = {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  branchName: string;
  courseId: string;
  courseTitle: string;
  sessionDate: string;
  mode: 'online' | 'offline';
  status: 'present' | 'late' | 'absent';
  recordedBy: string;
  createdAt: string;
};

export type TeacherPortalSubmission = {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  maxMarks?: number;
  userId: string;
  studentName: string;
  studentEmail: string;
  submissionText: string;
  attachmentUrl: string;
  grade: number | null;
  feedback: string;
  status: string;
  submittedAt: string;
  gradedAt: string;
};

export type TeacherPortalOverview = {
  courses: Course[];
  batches: Array<{ id: string; courseId: string; name: string; active: boolean; startsAt?: string; endsAt?: string }>;
  liveClasses: Array<AppLiveClass & { scheduledIso?: string; track?: string; seatsTotal?: number; seatsBooked?: number; instructorId?: string }>;
  exams: Array<{ id: string; courseId: string; courseTitle: string; title: string; active: boolean; questionCount: number }>;
  assignments: Array<{ id: string; courseId: string; courseTitle: string; lessonId?: string | null; lessonTitle?: string; title: string; instructions?: string; dueDate?: string; maxMarks?: number; active: boolean }>;
  attendance?: TeacherPortalAttendance[];
  submissions?: TeacherPortalSubmission[];
};

export type LiveClassDraft = {
  title: string;
  track?: string;
  branchName?: string;
  scheduledAtLabel: string;
  scheduledIso: string;
  durationMinutes: number;
  seatsTotal: number;
  meetingLink?: string;
  courseId?: string;
  batchId?: string;
  classMode?: 'external' | 'p2p';
};


export type NativeAdminAssignmentDraft = { courseId: string; lessonId?: string | null; title: string; instructions: string; dueDate?: string; maxMarks: number; active?: boolean };
export async function createNativeAdminAssignment(token: string, pin: string, draft: NativeAdminAssignmentDraft) {
  return request<{ id: string }>('/admin/assignments', { method: 'POST', body: JSON.stringify(draft) }, token, pin);
}
export async function updateNativeAdminAssignment(token: string, pin: string, id: string, draft: NativeAdminAssignmentDraft) {
  return request<{ id: string }>('/admin/assignments/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(draft) }, token, pin);
}
export async function setNativeAdminAssignmentActive(token: string, pin: string, id: string, active: boolean) {
  return request<{ id: string; active: boolean }>('/admin/assignments/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ active }) }, token, pin);
}
export async function deleteNativeAdminAssignment(token: string, pin: string, id: string) {
  return request<{ deleted: string }>('/admin/assignments/' + encodeURIComponent(id), { method: 'DELETE' }, token, pin);
}

export async function getTeacherPortalOverview(token: string) {
  return request<TeacherPortalOverview>('/teacher/overview', {}, token);
}

export type NativeAdminPayment = {
  id: string;
  txId: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  courseId: string;
  courseTitle: string;
  gateway: string;
  amountBdt: number;
  originalPriceBdt: number;
  couponCode: string;
  discountPercent: number;
  status: string;
  verificationNote: string;
  branchId: string;
  createdAt: string;
  verifiedAt: string;
};

export type NativeAdminAdmissionApplication = {
  id: string;
  applicantName: string;
  phone: string;
  email: string;
  schoolName: string;
  className: string;
  rollNumber: string;
  photoUrl: string;
  guardianName: string;
  guardianPhone: string;
  guardianRelation: string;
  address: string;
  quota: string;
  branchId: string;
  courseId: string;
  status: string;
  reviewNote: string;
  reviewedBy: string;
  reviewedAt: string;
  linkedUserId: string;
  enrollmentId: string;
  createdAt: string;
  updatedAt: string;
};

export type NativeAdminBatch = {
  id: string;
  courseId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
  createdAt: string;
};

export type NativeAdminStudentIdCard = {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  email: string;
  phone: string;
  branchId: string;
  photoUrl: string;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  admissionDate: string;
  status: string;
  verifyUrl: string;
};

export async function getNativeAdminStudentIdCards(token: string, adminPinToken: string) {
  return request<{ cards: NativeAdminStudentIdCard[] }>('/admin/student-id-cards', {}, token, adminPinToken);
}

export type NativeAdminUser = {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  role: string;
  branchId: string;
  active: boolean;
  createdAt: string;
  emailVerified?: boolean;
  fraudRiskLevel?: 'low' | 'medium' | 'high';
  fraudRiskReasons?: string[];
  sharedIpAccountCount?: number;
  sharedClientSignatureCount?: number;
  teacherVerificationStatus?: string;
  teacherDocumentUrl?: string;
  teacherVerificationNote?: string;
};

export type NativeAdminEnrollment = {
  id: string;
  userId: string;
  courseId: string;
  batchId?: string | null;
  enrolledAt: string;
  progressPercent: number;
  paymentMethod: string;
  transactionId: string;
  amountPaidBdt: number;
  status: 'active' | 'suspended' | 'completed' | string;
};

export type NativeAdminAttendance = {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  branchName: string;
  courseTitle: string;
  sessionDate: string;
  mode: 'online' | 'offline';
  status: 'present' | 'late' | 'absent' | string;
  recordedBy: string;
  createdAt: string;
};

export type NativeAdminOverview = {
  users: NativeAdminUser[];
  courses: Course[];
  batches: NativeAdminBatch[];
  enrollments: NativeAdminEnrollment[];
  analytics: {
    studentCount: number;
    teacherCount: number;
    publishedCoursesCount: number;
    draftCoursesCount: number;
    activeEnrollments: number;
    pendingPaymentCount: number;
    pendingRevenueBdt: number;
    verifiedRevenueBdt: number;
  };
  payments: NativeAdminPayment[];
  admissionApplications: NativeAdminAdmissionApplication[];
  attendance: NativeAdminAttendance[];
  coupons: NativeAdminCoupon[];
  branchManagers: NativeAdminBranchManager[];
  guardianReports: NativeAdminGuardianReport[];
  certificates: NativeAdminCertificate[];
  logs: NativeAdminLog[];
  settings: Record<string, unknown>;
};

export type NativeAdminCoupon = { id: string; code: string; discountPercent: number; active: boolean; expiresAt: string };
export type NativeAdminBranchManager = { id: string; name: string; email: string; branchName: string; city: string; phone: string; active: boolean };
export type NativeAdminGuardianReport = { id: string; guardianId: string; guardianEmail: string; studentId: string; studentEmail: string; studentName: string; branchName: string; reportPeriod: string; attendancePercent: number; examAverage: number; summaryNote: string; createdBy: string; createdAt: string };
export type NativeAdminCertificate = { id: string; certId: string; userId: string; studentName: string; courseId: string; courseTitle: string; scorePercent: number; issuedAtLabel: string; revoked: boolean };
export type NativeAdminLog = { id: string; actorEmail: string; actorRole: string; actionType: string; summary: string; createdAt: string };

export async function grantNativeAdminEnrollment(
  token: string,
  adminPinToken: string,
  userIdOrEmail: string,
  courseId: string,
) {
  return request<{ id: string; userId: string; courseId: string; status: string }>(
    '/admin/enrollments/grant',
    { method: 'POST', body: JSON.stringify({ userIdOrEmail, courseId }) },
    token,
    adminPinToken,
  );
}

export async function updateNativeAdminEnrollment(
  token: string,
  adminPinToken: string,
  enrollmentId: string,
  status: 'active' | 'suspended' | 'completed',
) {
  return request<{ enrollment: NativeAdminEnrollment }>(
    `/admin/enrollments/${encodeURIComponent(enrollmentId)}`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    token,
    adminPinToken,
  );
}

export async function getNativeAdminOverview(token: string, adminPinToken: string) {
  return request<NativeAdminOverview>('/admin/overview', {}, token, adminPinToken);
}

export async function gradeNativeAdminSubmission(token: string, adminPinToken: string, submissionId: string, grade: number, feedback: string) {
  return request<{ id: string; grade: number; status: 'graded'; gradedAt: string }>(
    `/submissions/${encodeURIComponent(submissionId)}/grade`,
    { method: 'PATCH', body: JSON.stringify({ grade, feedback }) },
    token,
    adminPinToken,
  );
}

export type NativeAdminExamQuestion = { id: string; examId: string; prompt: string; options: string[]; correctIndex: number; explanation: string; marks: number; orderIndex: number };
export type NativeAdminExamDetail = { id: string; courseId: string; title: string; titleBn: string; description: string; durationMinutes: number; passMarkPercent: number; active: boolean; questions: NativeAdminExamQuestion[] };
export async function getNativeAdminExam(token: string, adminPinToken: string, examId: string) {
  return request<{ exam: NativeAdminExamDetail; attempts: Array<{ id: string; scorePercent: number; passed: boolean; submittedAt: string }> }>(`/exams/${encodeURIComponent(examId)}`, {}, token, adminPinToken);
}
export async function createNativeAdminExam(token: string, adminPinToken: string, payload: { courseId: string; title: string; titleBn: string; description: string; durationMinutes: number; passMarkPercent: number; questions: Array<{ prompt: string; options: string[]; correctIndex: number; explanation: string; marks: number }> }) {
  return request<{ id: string; title: string; courseId: string }>('/exams', { method: 'POST', body: JSON.stringify(payload) }, token, adminPinToken);
}
export async function updateNativeAdminExam(token: string, adminPinToken: string, examId: string, payload: { title: string; titleBn: string; description: string; durationMinutes: number; passMarkPercent: number }) {
  return request<{ id: string; title: string }>(`/exams/${encodeURIComponent(examId)}`, { method: 'PUT', body: JSON.stringify(payload) }, token, adminPinToken);
}
export async function toggleNativeAdminExam(token: string, adminPinToken: string, examId: string) {
  return request<{ id: string; active: boolean }>(`/exams/${encodeURIComponent(examId)}/toggle`, { method: 'PATCH' }, token, adminPinToken);
}
export async function addNativeAdminExamQuestion(token: string, adminPinToken: string, examId: string, payload: { prompt: string; options: string[]; correctIndex: number; explanation: string; marks: number }) {
  return request<{ id: string; examId: string }>(`/exams/${encodeURIComponent(examId)}/questions`, { method: 'POST', body: JSON.stringify(payload) }, token, adminPinToken);
}
export async function updateNativeAdminExamQuestion(token: string, adminPinToken: string, examId: string, questionId: string, payload: { prompt: string; options: string[]; correctIndex: number; explanation: string; marks: number }) {
  return request<{ id: string; examId: string }>(`/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`, { method: 'PUT', body: JSON.stringify(payload) }, token, adminPinToken);
}
export async function deleteNativeAdminExamQuestion(token: string, adminPinToken: string, examId: string, questionId: string) {
  return request<{ id: string; examId: string; deleted: boolean }>(`/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`, { method: 'DELETE' }, token, adminPinToken);
}

export async function updateNativeAdminAttendance(
  token: string,
  adminPinToken: string,
  attendanceId: string,
  input: { sessionDate: string; mode: 'online' | 'offline'; status: 'present' | 'late' | 'absent' },
) {
  return request<{ id: string; sessionDate: string; mode: string; status: string }>(
    `/admin/attendance/${encodeURIComponent(attendanceId)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
    token,
    adminPinToken,
  );
}

export type NativeAdminCourseDraft = {
  id?: string;
  title: string;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  description?: string;
  learningOutcomes?: string[];
  requirements?: string[];
  targetAudience?: string[];
  category?: string;
  level?: string;
  instructorName?: string;
  priceBdt?: number;
  originalPriceBdt?: number;
  stockQuantity?: number | null;
  lowStockThreshold?: number;
  durationLabel?: string;
  thumbnailUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  published?: boolean;
  trashed?: boolean;
};

export async function saveNativeAdminCourse(
  token: string,
  adminPinToken: string,
  draft: NativeAdminCourseDraft,
) {
  return request<{ course: Course }>('/admin/courses', {
    method: 'POST',
    body: JSON.stringify({
      ...draft,
      // The existing server upsert expects subtitle to be present on both create and update.
      subtitle: draft.subtitle || '',
    }),
  }, token, adminPinToken);
}

export async function archiveNativeAdminCourse(
  token: string,
  adminPinToken: string,
  courseId: string,
) {
  return request<{ id: string; permanent: boolean }>(
    `/admin/courses/${encodeURIComponent(courseId)}`,
    { method: 'DELETE' },
    token,
    adminPinToken,
  );
}

export async function revokeNativeAdminUserSessions(
  token: string,
  adminPinToken: string,
  uid: string,
) {
  return request<{ revoked: boolean; uid: string }>(
    `/admin/users/${encodeURIComponent(uid)}/revoke-sessions`,
    { method: 'POST' },
    token,
    adminPinToken,
  );
}

export async function updateNativeAdminUser(
  token: string,
  adminPinToken: string,
  uid: string,
  updates: { active?: boolean; displayName?: string; phone?: string; role?: 'student' | 'teacher' | 'guardian' | 'branch_manager'; branchId?: string },
) {
  return request<{ user: NativeAdminUser }>(
    `/admin/users/${encodeURIComponent(uid)}/role`,
    { method: 'PATCH', body: JSON.stringify(updates) },
    token,
    adminPinToken,
  );
}

export async function reviewNativeAdminTeacherVerification(
  token: string,
  adminPinToken: string,
  uid: string,
  status: 'approved' | 'rejected',
  note = '',
) {
  return request<{ user: NativeAdminUser }>(
    `/admin/users/${encodeURIComponent(uid)}/verification`,
    { method: 'PATCH', body: JSON.stringify({ status, note }) },
    token,
    adminPinToken,
  );
}

export async function createNativeAdminBatch(
  token: string,
  adminPinToken: string,
  courseId: string,
  name: string,
  startsAt = '',
  endsAt = '',
) {
  return request<{ batch: NativeAdminBatch }>(
    '/admin/batches',
    { method: 'POST', body: JSON.stringify({ courseId, name, startsAt, endsAt }) },
    token,
    adminPinToken,
  );
}

export async function updateNativeAdminBatch(
  token: string,
  adminPinToken: string,
  batchId: string,
  updates: { name?: string; active?: boolean; startsAt?: string; endsAt?: string },
) {
  return request<{ id: string; name: string; active: boolean }>(
    `/admin/batches/${encodeURIComponent(batchId)}`,
    { method: 'PATCH', body: JSON.stringify(updates) },
    token,
    adminPinToken,
  );
}

export async function deleteNativeAdminBatch(token: string, adminPinToken: string, batchId: string) {
  return request<{ deleted: string }>(
    `/admin/batches/${encodeURIComponent(batchId)}`,
    { method: 'DELETE' },
    token,
    adminPinToken,
  );
}

export async function reviewNativeAdminPayment(
  token: string,
  adminPinToken: string,
  paymentId: string,
  status: 'verified' | 'rejected',
  note?: string,
) {
  return request<{ id: string; status: string; verifiedAt: string }>(
    `/admin/payments/${encodeURIComponent(paymentId)}/verify`,
    { method: 'PATCH', body: JSON.stringify({ status, note }) },
    token,
    adminPinToken,
  );
}

export async function reviewNativeAdminAdmission(
  token: string,
  adminPinToken: string,
  applicationId: string,
  status: 'approved' | 'rejected',
  reviewNote?: string,
  userId?: string,
) {
  return request<{ id: string; status: string; linkedUserId: string; enrollmentId: string; reviewedAt: string }>(
    `/admin/admission-applications/${encodeURIComponent(applicationId)}`,
    { method: 'PATCH', body: JSON.stringify({ status, reviewNote, userId }) },
    token,
    adminPinToken,
  );
}

export async function createManagedLiveClass(token: string, draft: LiveClassDraft) {
  return request<{ liveClass: AppLiveClass }>('/teacher/live-classes', {
    method: 'POST',
    body: JSON.stringify(draft),
  }, token);
}

export async function updateManagedLiveClass(token: string, classId: string, draft: Partial<LiveClassDraft>) {
  return request<{ liveClass: AppLiveClass }>(`/teacher/live-classes/${encodeURIComponent(classId)}`, {
    method: 'PUT',
    body: JSON.stringify(draft),
  }, token);
}

export async function toggleManagedLiveClass(token: string, classId: string) {
  return request<{ id: string; active: boolean }>(`/teacher/live-classes/${encodeURIComponent(classId)}/toggle`, {
    method: 'PATCH',
  }, token);
}

export async function deleteManagedLiveClass(token: string, classId: string) {
  return request<{ deleted: string }>(`/teacher/live-classes/${encodeURIComponent(classId)}`, {
    method: 'DELETE',
  }, token);
}

export type ClassroomPeer = { user_id: string; display_name: string; role: string };
export type ClassroomSignal = { id: string; fromUserId: string; toUserId: string | null; type: string; payload: unknown; createdAt: string };

export async function startAecClassroom(token: string, classId: string, mode: 'p2p' | 'livekit' = 'p2p') {
  return request<{ classId: string; status: 'live'; startedAt: string; mode: 'p2p' | 'livekit'; room?: { roomName: string; maxParticipants: number; created: boolean } }>(
    `/live-classroom/${encodeURIComponent(classId)}/start`,
    { method: 'POST', body: JSON.stringify({ mode }) },
    token
  );
}
export type ClassroomIceServer = { urls: string | string[]; username?: string; credential?: string };

export async function joinAecClassroom(token: string, classId: string) {
  return request<{ classId: string; self: { userId: string; displayName: string; role: string }; peers: ClassroomPeer[]; mode: 'p2p' | 'livekit'; signaling: 'https-polling'; iceServers?: ClassroomIceServer[] }>(`/live-classroom/${encodeURIComponent(classId)}/join`, { method: 'POST' }, token);
}
export async function sendAecClassroomSignal(token: string, classId: string, input: { type: string; toUserId?: string; payload?: unknown }) {
  return request<{ accepted: boolean; createdAt: string }>(`/live-classroom/${encodeURIComponent(classId)}/signals`, { method: 'POST', body: JSON.stringify(input) }, token);
}
export async function pollAecClassroomSignals(token: string, classId: string, after?: string, afterId?: string) {
  const query = new URLSearchParams();
  if (after) query.set('after', after);
  if (afterId) query.set('afterId', afterId);
  const suffix = query.size ? `?${query.toString()}` : '';
  return request<{ signals: ClassroomSignal[]; serverTime: string }>(`/live-classroom/${encodeURIComponent(classId)}/signals${suffix}`, {}, token);
}
export async function leaveAecClassroom(token: string, classId: string) {
  return request<{ left: boolean }>(`/live-classroom/${encodeURIComponent(classId)}/leave`, { method: 'POST' }, token);
}
export async function endAecClassroom(token: string, classId: string) {
  return request<{ classId: string; status: 'ended'; endedAt: string; mediaRoomClosed?: boolean }>(`/live-classroom/${encodeURIComponent(classId)}/end`, { method: 'POST' }, token);
}

export type LiveKitJoinCredentials = { url: string; roomName: string; token: string; expiresAt: string };
export async function getAecLiveKitToken(token: string, classId: string) {
  return request<LiveKitJoinCredentials>(
    `/live-classroom/${encodeURIComponent(classId)}/livekit-token`,
    { method: 'POST' },
    token
  );
}
export async function getAecLiveKitSelfPermission(token: string, classId: string) {
  return request<{ classId: string; connected: boolean; canPublish: boolean }>(
    `/live-classroom/${encodeURIComponent(classId)}/livekit-self-permission`,
    {},
    token
  );
}
export type LiveKitParticipant = {
  userId: string;
  displayName: string;
  metadata: string;
  joinedAt: string | number | null;
  canPublish: boolean;
  canSubscribe: boolean;
};
export type LiveKitAdminStatus = {
  configured: boolean;
  reachable: boolean;
  status: 'not_configured' | 'unreachable' | 'healthy';
  activeRooms: number;
  connectedParticipants: number;
  participantCapacity: number;
  sampledAt?: string;
  error?: string;
  classes?: Array<{
    classId: string;
    title: string;
    roomName: string;
    state: 'waiting_for_service' | 'connected' | 'capacity_mismatch' | 'room_not_found';
    connectedParticipants: number;
    maxParticipants: number;
    capacityVerified?: boolean;
    learnerSeatsBooked: number;
    learnerSeatsTotal: number;
    scheduledAt: string | null;
  }>;
};

export async function getAecLiveKitAdminStatus(token: string) {
  return request<LiveKitAdminStatus>('/live-classroom/admin-status', {}, token);
}

export async function getAecLiveKitParticipants(token: string, classId: string) {
  return request<{ classId: string; roomName: string; participants: LiveKitParticipant[] }>(
    `/live-classroom/${encodeURIComponent(classId)}/livekit-participants`, {}, token
  );
}
export async function setAecLiveKitSpeakingPermission(token: string, classId: string, userId: string, canPublish: boolean) {
  return request<{ classId: string; userId: string; canPublish: boolean; updated: boolean }>(
    `/live-classroom/${encodeURIComponent(classId)}/participants/${encodeURIComponent(userId)}/speaking-permission`,
    { method: 'POST', body: JSON.stringify({ canPublish }) },
    token
  );
}

export async function getCourseLessons(token: string, courseId: string) {
  return request<{ lessons: Lesson[]; unlocked: boolean }>(
    `/courses/${encodeURIComponent(courseId)}/lessons`,
    {},
    token,
  );
}

export async function markLessonComplete(token: string, courseId: string, lessonId: string) {
  const result = await request<{ enrollment: { id: string; progressPercent: number; completedLessonIds: string[]; status: string } | null; certificateIssued: string | null }>(
    '/learning/complete-lesson',
    { method: 'POST', body: JSON.stringify({ courseId, lessonId }) },
    token,
  );
  if (!result.enrollment) throw new Error('অগ্রগতি সংরক্ষণ করা যায়নি।');
  return { ...result.enrollment, certificateIssued: result.certificateIssued };
}

export async function submitLessonQuiz(token: string, courseId: string, lessonId: string, answers: Record<string, number>) {
  return request<LessonQuizResult>(
    '/learning/quiz-score',
    { method: 'POST', body: JSON.stringify({ courseId, lessonId, answers }) },
    token,
  );
}


export type CourseExam = {
  id: string;
  courseId: string;
  title: string;
  titleBn?: string;
  description?: string;
  durationMinutes: number;
  passMarkPercent: number;
  active: boolean;
  questionCount?: number;
};

export type ExamQuestion = {
  id: string;
  examId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  marks: number;
  orderIndex: number;
};

export type ExamAttempt = {
  id: string;
  examId: string;
  userId: string;
  scorePercent: number;
  passed: boolean;
  earnedMarks: number;
  totalMarks: number;
  submittedAt: string;
};

export type ExamRunner = {
  exam: CourseExam & { questions: ExamQuestion[] };
  attempts: ExamAttempt[];
};

export async function getCourseExams(token: string, courseId: string) {
  return request<{ exams: CourseExam[] }>(
    `/courses/${encodeURIComponent(courseId)}/exams`,
    {},
    token,
  );
}

export async function getExamRunner(token: string, examId: string) {
  return request<ExamRunner>(`/exams/${encodeURIComponent(examId)}`, {}, token);
}

export async function submitCourseExam(
  token: string,
  examId: string,
  answers: Record<string, number>,
) {
  return request<{
    attempt: ExamAttempt;
    breakdown: Array<{
      questionId: string;
      selectedIndex: number;
      correctIndex: number;
      isCorrect: boolean;
      explanation: string;
      marks: number;
    }>;
  }>(`/exams/${encodeURIComponent(examId)}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  }, token);
}

 
export type StudentIdCardResponse = {
  issued: boolean;
  student: { studentId: string; name: string; email: string; phone: string; branchId: string; photoUrl: string };
  cards: Array<{ enrollmentId: string; courseId: string; courseName: string; batchId: string; batchName: string; admissionDate: string; status: string; verifyUrl: string }>;
};

export async function getStudentIdCard(token: string) {
  return request<StudentIdCardResponse>('/student/id-card', {}, token);
}

export async function saveNativeAdminCoupon(token: string, adminPinToken: string, input: { code: string; discountPercent: number; expiresAt?: string; active?: boolean }) {
  return request<{ id: string; code: string }>('/admin/coupons', { method: 'POST', body: JSON.stringify(input) }, token, adminPinToken);
}
export async function deleteNativeAdminCoupon(token: string, adminPinToken: string, couponId: string) {
  return request<{ deleted: string }>('/admin/coupons/' + encodeURIComponent(couponId), { method: 'DELETE' }, token, adminPinToken);
}
export async function saveNativeAdminBranchManager(token: string, adminPinToken: string, input: { id?: string; name: string; email: string; branchName: string; city?: string; phone?: string; active?: boolean }) {
  return request<{ id: string }>('/admin/branch-managers', { method: 'POST', body: JSON.stringify(input) }, token, adminPinToken);
}
export async function deleteNativeAdminBranchManager(token: string, adminPinToken: string, id: string) {
  return request<{ deleted: string }>('/admin/branch-managers/' + encodeURIComponent(id), { method: 'DELETE' }, token, adminPinToken);
}
export async function saveNativeAdminGuardianReport(token: string, adminPinToken: string, input: { id?: string; guardianEmail: string; studentEmail: string; reportPeriod: string; summaryNote?: string }) {
  const path = input.id ? '/admin/guardian-reports/' + encodeURIComponent(input.id) : '/admin/guardian-reports';
  return request<{ id: string }>(path, { method: input.id ? 'PUT' : 'POST', body: JSON.stringify(input) }, token, adminPinToken);
}
export async function deleteNativeAdminGuardianReport(token: string, adminPinToken: string, id: string) {
  return request<{ deleted: string }>('/admin/guardian-reports/' + encodeURIComponent(id), { method: 'DELETE' }, token, adminPinToken);
}
export async function updateNativeAdminCertificate(token: string, adminPinToken: string, certId: string, input: { studentName: string; courseTitle: string; issuedAtLabel: string }) {
  return request<{ certId: string }>('/admin/certificates/' + encodeURIComponent(certId), { method: 'PUT', body: JSON.stringify(input) }, token, adminPinToken);
}
export async function setNativeAdminCertificateRevoked(token: string, adminPinToken: string, certId: string, revoked: boolean) {
  return request<{ certId: string; revoked: boolean }>('/admin/certificates/' + encodeURIComponent(certId) + '/revoke', { method: 'PATCH', body: JSON.stringify({ revoked }) }, token, adminPinToken);
}

export async function saveNativeAdminSettings(token: string, adminPinToken: string, settings: Record<string, unknown>) {
  return request<{ settings: Record<string, unknown> }>('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) }, token, adminPinToken);
}

export type NativeAdminInventory = {
  courseId: string; stockQuantity: number | null; lowStockThreshold: number;
  movements: Array<{ id: string; action: string; quantity: number; before: number; after: number; referenceId: string; note: string; actorEmail: string; createdAt: string }>;
};
export async function getNativeAdminInventory(token: string, adminPinToken: string, courseId: string) {
  return request<NativeAdminInventory>('/admin/courses/' + encodeURIComponent(courseId) + '/inventory', {}, token, adminPinToken);
}
export async function updateNativeAdminInventory(token: string, adminPinToken: string, courseId: string, input: { action: 'stock_in' | 'stock_out' | 'set'; quantity: number; note?: string }) {
  return request<{ courseId: string; stockQuantity: number; lowStock: boolean }>('/admin/courses/' + encodeURIComponent(courseId) + '/inventory', { method: 'POST', body: JSON.stringify(input) }, token, adminPinToken);
}
export async function updateNativeAdminLowStockThreshold(token: string, adminPinToken: string, courseId: string, lowStockThreshold: number) {
  return request<{ courseId: string; lowStockThreshold: number }>('/admin/courses/' + encodeURIComponent(courseId) + '/inventory', { method: 'PATCH', body: JSON.stringify({ lowStockThreshold }) }, token, adminPinToken);
}

export async function updateNativeAdminPaymentNote(token: string, adminPinToken: string, paymentId: string, note: string) {
  return request<{ id: string; note: string }>('/admin/payments/' + encodeURIComponent(paymentId) + '/note', { method: 'PATCH', body: JSON.stringify({ note }) }, token, adminPinToken);
}

export async function assignNativeAdminEnrollmentBatch(token: string, adminPinToken: string, enrollmentId: string, batchId: string | null) {
  return request<{ enrollment: NativeAdminEnrollment }>('/admin/enrollments/' + encodeURIComponent(enrollmentId), { method: 'PATCH', body: JSON.stringify({ batchId }) }, token, adminPinToken);
}

export async function saveNativeAdminCarousel(token: string, adminPinToken: string, heroSliders: Array<Record<string, unknown>>, carouselSettings?: Record<string, unknown>) {
  return request<{ heroSliders: Array<Record<string, unknown>>; carouselSettings: Record<string, unknown> }>('/admin/carousel', { method: 'PUT', body: JSON.stringify({ heroSliders, carouselSettings }) }, token, adminPinToken);
}


export type NativeAdminUploadedMedia = { url: string; asset: { id: string; name: string; url: string; folder: string; addedAtIso: string } };
export async function uploadNativeAdminMedia(token: string, adminPinToken: string, dataUrl: string, filename: string, folder = 'site') {
  return request<NativeAdminUploadedMedia>('/media/upload', { method: 'POST', body: JSON.stringify({ dataUrl, filename, folder }) }, token, adminPinToken);
}

export async function replaceNativeAdminMedia(token: string, adminPinToken: string, filename: string, dataUrl: string) {
  return request<NativeAdminUploadedMedia>('/media/' + encodeURIComponent(filename) + '/replace', {
    method: 'PUT',
    body: JSON.stringify({ dataUrl }),
  }, token, adminPinToken);
}

export async function deleteNativeAdminMedia(token: string, adminPinToken: string, filename: string) {
  return request<{ deleted: string }>('/media/' + encodeURIComponent(filename), { method: 'DELETE' }, token, adminPinToken);
}
