import type { AdmissionApplication, AppNotification, AppView, AttendanceRecord, TeacherVerificationAuditEvent,
  ActivityLog,
  AdminAnalyticsSummary,
  Assignment,
  AssignmentSubmission,
  BranchManagerProfile,
  CarouselSettings,
  Certificate,
  PublicCertificateVerification,
  Coupon,
  Course,
  CourseBatch,
  Enrollment,
  Exam,
  ExamAttempt,
  QuestionBankItem,
  GuardianReport,
  HeroSliderItem,
  Lesson,
  LiveClass,
  MediaAssetItem,
  UploadedFontAsset,
  PaymentTransaction,
  PlatformReleaseRecord,
  QuizQuestion,
  SiteSettings,
  SystemBackupRecord,
  UserProfile,
  UserRole,
} from '../types/lms';

export interface SupportTicket { id: string; studentUid: string; studentName: string; branchId: string; subject: string; category: string; priority: string; status: string; assignedEmployeeUid: string | null; createdAt: string; updatedAt: string; messages: Array<{ id: string; authorUid: string; authorRole: string; body: string; createdAt: string }> }

export interface WebsiteChatMessage { id: string; authorRole: 'visitor' | 'admin' | 'ai'; body: string; createdAt: string }
export interface WebsiteChatConversation { id: string; visitorName?: string; visitorEmail?: string; status: 'open' | 'in_progress' | 'closed'; aiPaused?: boolean | number; aiConsent?: boolean | number; aiConsentAt?: string | null; createdAt: string; updatedAt: string }
export interface WebsiteChatAiSettings { enabled: boolean; providerConfigured: boolean }

const TOKEN_STORAGE_KEY = 'aec_auth_token';
const PIN_TOKEN_STORAGE_KEY = 'aec_admin_pin_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredAdminPinToken(): string | null {
  try {
    return sessionStorage.getItem(PIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminPinToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(PIN_TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(PIN_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  pinRequired?: boolean;
  constructor(message: string, status: number, pinRequired?: boolean) {
    super(message);
    this.status = status;
    this.pinRequired = pinRequired;
  }
}

function normalizeEscapedNewlines<T>(value: T): T {
  if (typeof value === 'string') {
    return value.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n') as T;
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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const pinToken = getStoredAdminPinToken();
  if (pinToken && !headers.has('x-admin-pin-token')) {
    headers.set('x-admin-pin-token', pinToken);
  }

  if (typeof window !== 'undefined') window.dispatchEvent(new Event('aec:loading-start'));
  try {
    const res = await fetch(path, {
      ...init,
      credentials: 'include',
      headers,
    });

    const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = normalizeEscapedNewlines(JSON.parse(text) as Record<string, unknown>);
    } catch {
      parsed = { error: normalizeEscapedNewlines(text) };
    }
  }

  if (!res.ok) {
    if (res.status === 403 && parsed.pinRequired) {
      setStoredAdminPinToken(null);
    }
    throw new ApiError(
      String(parsed.error || `Request failed (${res.status})`),
      res.status,
      Boolean(parsed.pinRequired)
    );
  }

    return parsed as T;
  } finally {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('aec:loading-end'));
  }
}

export interface CheckoutQuote {
  courseId: string;
  courseTitle: string;
  originalPriceBdt: number;
  couponCode: string;
  discountPercent: number;
  savingsBdt: number;
  payableBdt: number;
}

export interface InstallerStatusResponse {
  needsSetup: boolean;
  dbClient: string;
  brandName: string;
}

export interface BootstrapResponse {
  settings: SiteSettings;
  courses: Course[];
  courseBatches?: CourseBatch[];
  liveClasses: LiveClass[];
  branchManagers?: BranchManagerProfile[];
  platformVersion: string;
}

export const apiClient = {
  previewAdminCommunicationRecipients: (payload: { channel: 'sms' | 'email' | 'both'; audienceType: string; audienceFilter: string }) => request<{ candidateCount: number; eligibleCount: number; excludedCount: number; eligibleByChannel: { sms: number; email: number }; excludedByReason: Record<string, number>; truncated: boolean; sendingEnabled: boolean }>('/api/admin/communications/campaigns/preview', { method: 'POST', body: JSON.stringify(payload) }),
  getAdminCommunicationCampaigns: () => request<{ campaigns: any[] }>('/api/admin/communications/campaigns'),
  createAdminCommunicationCampaign: (payload: unknown) => request<{ campaign: any; sendingEnabled: boolean }>('/api/admin/communications/campaigns', { method: 'POST', body: JSON.stringify(payload) }),
  getAdminCommunicationConsentSummary: () => request<{ summary: { sms: { granted: number; revoked: number }; email: { granted: number; revoked: number } }; sendingEnabled: boolean }>('/api/admin/communications/consents/summary'),
  getAdminCommunicationConsents: (search = '', offset = 0) => request<{ students: Array<{ uid: string; displayName: string; email: string; smsStatus: string | null; smsNote: string | null; smsUpdatedAt: string | null; emailStatus: string | null; emailNote: string | null; emailUpdatedAt: string | null }>; total: number; limit: number; offset: number; sendingEnabled: boolean }>(`/api/admin/communications/consents?search=${encodeURIComponent(search)}&offset=${offset}`),
  getAdminCommunicationConsentAudit: (search = '', channel = '', offset = 0) => request<{ entries: Array<{ id: string; userUid: string; studentName: string | null; studentEmail: string | null; channel: 'sms' | 'email'; previousStatus: string | null; consentStatus: string; consentSource: string; evidenceNote: string; actorEmail: string; actorRole: string; changedAt: string }>; total: number; limit: number; offset: number }>(`/api/admin/communications/consents/audit?search=${encodeURIComponent(search)}&channel=${encodeURIComponent(channel)}&offset=${offset}`),
  updateAdminCommunicationConsent: (payload: { userIdentifier: string; channel: 'sms' | 'email'; consentStatus: 'granted' | 'revoked'; evidenceNote: string }) => request<{ consent: { userUid: string; studentName: string; channel: 'sms' | 'email'; consentStatus: 'granted' | 'revoked'; evidenceNote: string; updatedAt: string }; sendingEnabled: boolean }>('/api/admin/communications/consents', { method: 'PUT', body: JSON.stringify(payload) }),
  getStudentCommunicationConsents: () => request<{ consents: { sms: { status: string | null; updatedAt: string | null }; email: { status: string | null; updatedAt: string | null } } }>('/api/student/communications/consents'),
  updateStudentCommunicationConsent: (payload: { channel: 'sms' | 'email'; consentStatus: 'granted' | 'revoked'; confirmed: true }) => request<{ consent: { channel: 'sms' | 'email'; consentStatus: 'granted' | 'revoked'; updatedAt: string } }>('/api/student/communications/consents', { method: 'PUT', body: JSON.stringify(payload) }),
  // Installer & Health
  getHealth: () =>
    request<{ ok: boolean; platform: string; version: string; dbClient: string }>('/api/health'),

  getInstallerStatus: () => request<InstallerStatusResponse>('/api/installer/status'),

  completeInstallation: async (payload: {
    brandName: string;
    adminEmail: string;
    adminPassword: string;
    adminPin: string;
    includeSampleCatalog: boolean;
  }) => {
    const res = await request<{
      installed: boolean;
      token: string;
      pinToken: string;
      user: UserProfile;
    }>('/api/installer/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    if (res.pinToken) setStoredAdminPinToken(res.pinToken);
    return res;
  },

  // Auth
  registerStudent: async (payload: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    branchId?: string;
  }) => request<{ verificationRequired: true; email: string; message: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  verifyEmail: async (email: string, code: string) => {
    const res = await request<{ verified: boolean; token: string; user: UserProfile }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    setStoredToken(res.token);
    return res.user;
  },

  resendVerificationCode: (email: string) =>
    request<{ sent: boolean; message: string }>('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  requestPasswordReset: (email: string) =>
    request<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST', body: JSON.stringify({ email }),
    }),

  resetPassword: (email: string, code: string, password: string) =>
    request<{ reset: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST', body: JSON.stringify({ email, code, password }),
    }),

  login: async (identifier: string, password: string) => {
    const res = await request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setStoredToken(res.token);
    return res.user;
  },

  logout: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
      setStoredAdminPinToken(null);
    }
  },

  getSessionUser: () =>
    request<{ authenticated: boolean; user: UserProfile | null }>('/api/auth/session').then(
      (r) => r.user
    ),

  getNotifications: (lang: 'bn' | 'en' = 'bn') =>
    request<{ notifications: Array<Omit<AppNotification, 'targetView'> & { targetView?: string }> }>(`/api/notifications?lang=${lang}`).then((r) => r.notifications.map((item) => ({ ...item, targetView: item.targetView as AppView | undefined }))),

  markNotificationRead: (id: string) => {
    const notificationId = id.startsWith('live-reminder-') ? id.slice('live-reminder-'.length) : id;
    return request<{ id: string; read: boolean }>(`/api/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'PATCH' });
  },

  markAllNotificationsRead: () =>
    request<{ read: number }>('/api/notifications/read-all', { method: 'POST' }),

  getMe: () => request<{ user: UserProfile }>('/api/auth/me').then((r) => r.user),

  updateProfile: async (patch: {
    displayName?: string;
    phone?: string;
    avatarUrl?: string;
    branchId?: string;
    currentPassword?: string;
    newPassword?: string;
  }) => {
    const res = await request<{ user: UserProfile; token?: string }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  // Public Catalog & Courses
  getBootstrap: () => request<BootstrapResponse>('/api/bootstrap'),

  getCourseLessons: (courseId: string) =>
    request<{ lessons: Lesson[]; unlocked: boolean }>(
      `/api/courses/${encodeURIComponent(courseId)}/lessons`
    ),

  validateCoupon: (code: string, courseId?: string) =>
    request<{
      valid: boolean;
      code: string;
      discountPercent: number;
      quote?: CheckoutQuote;
    }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, courseId }),
    }),

  getCheckoutQuote: (courseId: string, couponCode?: string) =>
    request<{ quote: CheckoutQuote }>('/api/checkout/quote', {
      method: 'POST',
      body: JSON.stringify({ courseId, couponCode }),
    }).then((r) => r.quote),

  submitCheckout: (payload: {
    courseId: string;
    couponCode?: string;
    gateway: string;
    txId?: string;
    studentPhone?: string;
    branchId?: string;
  }) =>
    request<{
      quote: CheckoutQuote;
      transactionId: string;
      txReference: string;
      status: 'pending' | 'verified';
      enrollment?: Enrollment;
    }>('/api/checkout/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  bookTrial: (payload: { name: string; phone: string; track: string; branch: string }) =>
    request<{ booked: boolean; message: string }>('/api/trials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyCertificate: (certId: string) =>
    request<{ valid: boolean; certificate?: PublicCertificateVerification; error?: string }>(
      `/api/certificates/verify/${encodeURIComponent(certId)}`
    ),

  // Learning, Attendance, Exams & Assignments
  completeLesson: (courseId: string, lessonId: string) =>
    request<{ enrollment: Enrollment | null; certificateIssued: string | null }>(
      '/api/learning/complete-lesson',
      {
        method: 'POST',
        body: JSON.stringify({ courseId, lessonId }),
      }
    ),

  submitLessonQuiz: (courseId: string, lessonId: string, answers: Record<string, number>) =>
    request<{
      result: {
        scorePercent: number;
        correctCount: number;
        totalCount: number;
        passed: boolean;
        questionResults?: Array<{
          questionId: string;
          isCorrect: boolean;
          selectedIndex: number;
          correctIndex: number;
        }>;
      };
      enrollment: Enrollment | null;
      certificateIssued?: string | null;
    }>('/api/learning/quiz-score', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, answers }),
    }),

  getAdminExams: () => request<{ exams: Exam[] }>('/api/admin/exams').then((result) => result.exams),

  getCourseExams: (courseId: string) =>
    request<{ exams: Exam[] }>(`/api/courses/${encodeURIComponent(courseId)}/exams`).then(
      (r) => r.exams
    ),

  getExamRunner: (examId: string) =>
    request<{ exam: Exam; attempts: ExamAttempt[] }>(
      `/api/exams/${encodeURIComponent(examId)}`
    ),

  submitExam: (examId: string, answers: Record<string, number>) =>
    request<{
      attempt: ExamAttempt;
      breakdown: Array<{
        questionId: string;
        selectedIndex: number;
        correctIndex: number;
        isCorrect: boolean;
        explanation: string;
        marks: number;
      }>;
    }>(`/api/exams/${encodeURIComponent(examId)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),

  createExam: (payload: {
    courseId: string;
    title: string;
    titleBn?: string;
    description?: string;
    examType?: 'practice' | 'module_test' | 'model_test' | 'previous_question';
    moduleNumber?: number | null;
    topicName?: string;
    sourceLabel?: string;
    durationMinutes?: number;
    passMarkPercent?: number;
    questions: Array<{
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation?: string;
      marks?: number;
    }>;
  }) =>
    request<{ id: string; title: string; courseId: string }>('/api/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateExam: (examId: string, payload: {
    title: string;
    titleBn?: string;
    description?: string;
    durationMinutes: number;
    passMarkPercent: number;
  }) =>
    request<{ id: string; title: string }>(`/api/exams/${encodeURIComponent(examId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  toggleExamActive: (examId: string) =>
    request<{ id: string; active: boolean }>(
      `/api/exams/${encodeURIComponent(examId)}/toggle`,
      { method: 'PATCH' }
    ),

  addExamQuestion: (
    examId: string,
    payload: {
      prompt: string;
      options: string[];
      correctIndex: number;
      explanation?: string;
      marks?: number;
    }
  ) =>
    request<{ id: string; examId: string }>(
      `/api/exams/${encodeURIComponent(examId)}/questions`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getQuestionBank: (courseId: string) =>
    request<{ questions: QuestionBankItem[] }>(`/api/question-bank?courseId=${encodeURIComponent(courseId)}`)
      .then((result) => result.questions),

  createQuestionBankItem: (payload: {
    courseId: string; topicName?: string; prompt: string; options: string[];
    correctIndex: number; explanation?: string; marks?: number;
  }) =>
    request<{ id: string; courseId: string; prompt: string }>('/api/question-bank', {
      method: 'POST', body: JSON.stringify(payload),
    }),

  addQuestionBankItemsToExam: (examId: string, questionIds: string[]) =>
    request<{ examId: string; added: number }>(`/api/exams/${encodeURIComponent(examId)}/questions/from-bank`, {
      method: 'POST', body: JSON.stringify({ questionIds }),
    }),

  updateExamQuestion: (examId: string, questionId: string, payload: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
    marks?: number;
  }) =>
    request<{ id: string; examId: string }>(
      `/api/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  deleteExamQuestion: (examId: string, questionId: string) =>
    request<{ id: string; examId: string; deleted: boolean }>(
      `/api/exams/${encodeURIComponent(examId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'DELETE' }
    ),

  getCourseAssignments: (courseId: string) =>
    request<{
      assignments: Array<
        Assignment & {
          mySubmission?: {
            id: string;
            submissionText: string;
            attachmentUrl?: string;
            grade?: number | null;
            feedback?: string;
            status: 'submitted' | 'graded';
            submittedAt: string;
          } | null;
        }
      >;
    }>(`/api/courses/${encodeURIComponent(courseId)}/assignments`).then((r) => r.assignments),

  submitAssignment: (assignmentId: string, submissionText: string, attachmentUrl?: string) =>
    request<{ id: string; assignmentId: string; status: string; submittedAt: string }>(
      `/api/assignments/${encodeURIComponent(assignmentId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ submissionText, attachmentUrl }),
      }
    ),

  updateAssignment: (id: string, payload: { courseId: string; lessonId?: string | null; title: string; instructions: string; dueDate?: string; maxMarks?: number }) =>
    request<{ id: string; title: string }>(`/api/assignments/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify(payload)
    }),

  createAssignment: (payload: {
    courseId: string;
    title: string;
    instructions: string;
    dueDate?: string;
    maxMarks?: number;
    lessonId?: string | null;
  }) =>
    request<{ id: string; title: string }>('/api/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  gradeSubmission: (submissionId: string, grade: number, feedback?: string) =>
    request<{ id: string; grade: number; status: 'graded'; gradedAt: string }>(
      `/api/submissions/${encodeURIComponent(submissionId)}/grade`,
      {
        method: 'PATCH',
        body: JSON.stringify({ grade, feedback }),
      }
    ),

  // Portals
  getStudentOverview: () =>
    request<{
      enrollments: Enrollment[];
      bookedLiveClassIds: string[];
      certificates: Certificate[];
      transactions: PaymentTransaction[];
      attendance: AttendanceRecord[];
      examAttempts: ExamAttempt[];
      assignmentSubmissions: AssignmentSubmission[];
    }>('/api/student/overview'),

  getTeacherOverview: () =>
    request<{
      courses: Course[];
      batches: CourseBatch[];
      liveClasses: LiveClass[];
      exams: Exam[];
      assignments: Assignment[];
      submissions: AssignmentSubmission[];
      attendance: AttendanceRecord[];
      attendanceSummaryByDate: Array<{
        sessionDate: string;
        total: number;
        present: number;
        late: number;
        absent: number;
        excused: number;
      }>;
    }>('/api/teacher/overview'),

  saveTeacherCourse: (course: Partial<Course>) =>
    request<{ course: Course }>('/api/teacher/courses', {
      method: 'POST',
      body: JSON.stringify(course),
    }).then((r) => r.course),

  addTeacherLesson: (
    courseId: string,
    payload: {
      title: string;
      batchId?: string | null;
      moduleTitle?: string;
      durationMinutes?: number;
      videoUrl?: string;
      notesMarkdown?: string;
      attachmentUrl?: string;
      thumbnailUrl?: string;
      isFreePreview?: boolean;
      published?: boolean;
      quizQuestions?: QuizQuestion[];
    }
  ) =>
    request<{ id: string; courseId: string; orderIndex: number }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/lessons`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateTeacherCourseModule: (courseId: string, sourceTitle: string, targetTitle: string) =>
    request<{ courseId: string; sourceTitle: string; targetTitle: string; updatedCount: number }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/modules`,
      { method: 'PATCH', body: JSON.stringify({ sourceTitle, targetTitle }) }
    ),

  updateTeacherLesson: (
    lessonId: string,
    payload: {
      title?: string;
      batchId?: string | null;
      moduleTitle?: string;
      durationMinutes?: number;
      videoUrl?: string;
      notesMarkdown?: string;
      attachmentUrl?: string;
      thumbnailUrl?: string;
      isFreePreview?: boolean;
      published?: boolean;
      quizQuestions?: QuizQuestion[];
    }
  ) =>
    request<{ id: string; courseId: string; title: string }>(
      `/api/teacher/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  deleteTeacherLesson: (lessonId: string) =>
    request<{ deleted: string; courseId: string }>(
      `/api/teacher/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'DELETE' }
    ),

  reorderTeacherLessons: (courseId: string, lessonIds: string[]) =>
    request<{ courseId: string; lessonIds: string[] }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/lessons/reorder`,
      { method: 'PATCH', body: JSON.stringify({ lessonIds }) }
    ),

  updateLiveClass: (id: string, payload: {
    title: string;
    instructorName?: string;
    instructorId?: string;
    track?: string;
    branchName?: string;
    scheduledAtLabel?: string;
    scheduledIso?: string;
    durationMinutes?: number;
    seatsTotal?: number;
    meetingLink?: string;
    courseId?: string;
    batchId?: string;
    classMode?: 'external' | 'p2p' | 'livekit';
  }) =>
    request<{ liveClass: LiveClass }>(`/api/teacher/live-classes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createLiveClass: (payload: {
    title: string;
    instructorName?: string;
    track?: string;
    branchName?: string;
    scheduledAtLabel?: string;
    scheduledIso?: string;
    durationMinutes?: number;
    seatsTotal?: number;
    meetingLink?: string;
    courseId?: string;
    batchId?: string;
    classMode?: 'external' | 'p2p' | 'livekit';
  }) =>
    request<{ liveClass: LiveClass }>('/api/teacher/live-classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.liveClass),

  deleteLiveClass: (id: string) =>
    request<{ deleted: string }>(`/api/teacher/live-classes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  toggleLiveClass: (id: string) =>
    request<{ id: string; active: boolean }>(
      `/api/teacher/live-classes/${encodeURIComponent(id)}/toggle`,
      { method: 'PATCH' }
    ),

  startLiveClassroom: (classId: string, mode: 'p2p' | 'livekit' = 'p2p') =>
    request<{ classId: string; status: 'live'; startedAt: string; mode: 'p2p' | 'livekit'; room?: { roomName: string; maxParticipants: number; created: boolean } }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/start`,
      { method: 'POST', body: JSON.stringify({ mode }) }
    ),

  getLiveKitToken: (classId: string) =>
    request<{ url: string; roomName: string; token: string; expiresAt: string }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/livekit-token`,
      { method: 'POST' }
    ),

  getLiveKitSelfPermission: (classId: string) =>
    request<{ classId: string; connected: boolean; canPublish: boolean }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/livekit-self-permission`
    ),

  joinLiveClassroom: (classId: string) =>
    request<{ classId: string; self: { userId: string; displayName: string; role: string }; peers: Array<{ user_id: string; display_name: string; role: string }>; mode: 'p2p' | 'livekit'; signaling: 'https-polling'; iceServers?: Array<{ urls: string | string[]; username?: string; credential?: string }> }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/join`, { method: 'POST' }
    ),

  sendLiveClassroomSignal: (classId: string, payload: { type: string; toUserId?: string; payload?: unknown }) =>
    request<{ accepted: boolean; createdAt: string }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/signals`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  pollLiveClassroomSignals: (classId: string, after: string) =>
    request<{ signals: Array<{ id: string; fromUserId: string; toUserId: string | null; type: string; payload: any; createdAt: string }>; serverTime: string }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/signals?after=${encodeURIComponent(after)}`
    ),

  leaveLiveClassroom: (classId: string) =>
    request<{ left: boolean }>(`/api/live-classroom/${encodeURIComponent(classId)}/leave`, { method: 'POST' }),

  endLiveClassroom: (classId: string) =>
    request<{ classId: string; status: 'ended'; endedAt: string; mediaRoomClosed?: boolean }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/end`, { method: 'POST' }
    ),

  getLiveKitAdminStatus: () => request<{
    configured: boolean; reachable: boolean; status: 'not_configured' | 'unreachable' | 'healthy';
    activeRooms: number; connectedParticipants: number; participantCapacity: number;
    sampledAt?: string; error?: string;
    classes?: Array<{
      classId: string; title: string; roomName: string;
      state: 'waiting_for_service' | 'connected' | 'capacity_mismatch' | 'room_not_found';
      connectedParticipants: number; maxParticipants: number; capacityVerified?: boolean;
      learnerSeatsBooked: number; learnerSeatsTotal: number; scheduledAt: string | null;
    }>;
  }>('/api/live-classroom/admin-status'),

  getLiveKitParticipants: (classId: string) =>
    request<{ classId: string; roomName: string; participants: Array<{ userId: string; displayName: string; metadata: string; joinedAt: string | number | null; canPublish: boolean; canSubscribe: boolean }> }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/livekit-participants`
    ),

  setLiveKitSpeakingPermission: (classId: string, userId: string, canPublish: boolean) =>
    request<{ classId: string; userId: string; canPublish: boolean; updated: boolean }>(
      `/api/live-classroom/${encodeURIComponent(classId)}/participants/${encodeURIComponent(userId)}/speaking-permission`,
      { method: 'POST', body: JSON.stringify({ canPublish }) }
    ),

  bookLiveClass: (id: string) =>
    request<{ booked: boolean; alreadyBooked?: boolean; seatsBooked: number }>(
      `/api/live-classes/${encodeURIComponent(id)}/book`,
      { method: 'POST' }
    ),

  getBranchClassRoutines: (branchId = '') =>
    request<{ routines: Array<{
      id: string; branchId: string; courseId: string; batchId: string; teacherId: string;
      weekday: number; startTime: string; endTime: string; mode: string; room: string;
      active: boolean; branchName: string; courseTitle: string; batchName: string; teacherName: string;
    }> }>(`/api/branch/class-routines${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ''}`).then((r) => r.routines),

  createBranchClassRoutine: (payload: {
    courseId: string; batchId: string; teacherId: string; weekday: number;
    startTime: string; endTime: string; mode: 'online' | 'offline' | 'hybrid'; room?: string; branchId?: string;
  }) => request<{ id: string }>('/api/branch/class-routines', {
    method: 'POST', body: JSON.stringify(payload),
  }),

  updateBranchClassRoutine: (id: string, payload: {
    courseId: string; batchId: string; teacherId: string; weekday: number;
    startTime: string; endTime: string; mode: 'online' | 'offline' | 'hybrid'; room?: string; branchId?: string;
  }) => request<{ id: string; updated: boolean }>(`/api/branch/class-routines/${encodeURIComponent(id)}`, {
    method: 'PUT', body: JSON.stringify(payload),
  }),

  toggleBranchClassRoutine: (id: string) =>
    request<{ id: string; active: boolean }>(`/api/branch/class-routines/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' }),

  deleteBranchClassRoutine: (id: string) =>
    request<{ deleted: string }>(`/api/branch/class-routines/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getBranchResources: () =>
    request<{
      batches: Array<{ id: string; courseId: string; courseTitle: string; branchId: string; branchName: string; name: string; startsAt: string; endsAt: string; active: boolean; enrolledCount: number }>;
      rooms: Array<{ id: string; branchId: string; branchName: string; name: string; capacity: number; location: string; active: boolean }>;
      branches: Array<{ id: string; nameBn: string; nameEn: string }>;
    }>('/api/branch/resources'),

  createBranchBatch: (payload: { branchId?: string; courseId: string; name: string; startsAt?: string; endsAt?: string }) =>
    request<{ batch: { id: string; branchId: string; courseId: string; name: string; startsAt: string; endsAt: string; active: boolean; enrolledCount: number } }>('/api/branch/batches', {
      method: 'POST', body: JSON.stringify(payload),
    }).then((r) => r.batch),

  updateBranchBatch: (id: string, payload: { name?: string; startsAt?: string; endsAt?: string; active?: boolean }) =>
    request<{ id: string; name: string; startsAt: string; endsAt: string; active: boolean }>(`/api/branch/batches/${encodeURIComponent(id)}`, {
      method: 'PATCH', body: JSON.stringify(payload),
    }),

  deleteBranchBatch: (id: string) =>
    request<{ deleted: string; references?: { enrollments: number; lessons: number; liveClasses: number; weeklyRoutines: number } }>(`/api/branch/batches/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createBranchRoom: (payload: { branchId?: string; name: string; capacity?: number; location?: string }) =>
    request<{ room: { id: string; branchId: string; name: string; capacity: number; location: string; active: boolean } }>('/api/branch/rooms', {
      method: 'POST', body: JSON.stringify(payload),
    }).then((r) => r.room),

  updateBranchRoom: (id: string, payload: { name?: string; capacity?: number; location?: string; active?: boolean }) =>
    request<{ id: string; branchId: string; name: string; capacity: number; location: string; active: boolean }>(`/api/branch/rooms/${encodeURIComponent(id)}`, {
      method: 'PATCH', body: JSON.stringify(payload),
    }),

  deleteBranchRoom: (id: string) =>
    request<{ deleted: string }>(`/api/branch/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getBranchLiveClasses: () =>
    request<{ liveClasses: Array<LiveClass & { branchId: string; seatsTotal: number; seatsBooked: number; active: boolean }> }>('/api/branch/live-classes').then((r) => r.liveClasses),

  getBranchLiveClassOptions: () =>
    request<{
      branches: Array<{ id: string; nameBn: string; nameEn: string }>;
      teachers: Array<{ id: string; name: string; branchId: string }>;
      courses: Array<{ id: string; title: string; instructorId: string; branchId: string }>;
      batches: Array<{ id: string; courseId: string; name: string; startsAt: string; endsAt: string }>;
      rooms: Array<{ id: string; branchId: string; name: string; capacity: number; location: string }>;
    }>('/api/branch/live-classes/options'),

  createBranchLiveClass: (payload: {
    title: string; instructorId: string; track?: string; scheduledAtLabel?: string; scheduledIso: string;
    durationMinutes?: number; seatsTotal?: number; meetingLink?: string; courseId?: string; batchId?: string;
    classMode?: 'external' | 'p2p' | 'livekit';
  }) => request<{ liveClass: LiveClass }>('/api/branch/live-classes', {
    method: 'POST', body: JSON.stringify(payload),
  }).then((r) => r.liveClass),

  updateBranchLiveClass: (id: string, payload: {
    title?: string; instructorId?: string; track?: string; scheduledAtLabel?: string; scheduledIso?: string;
    durationMinutes?: number; seatsTotal?: number; meetingLink?: string; courseId?: string; batchId?: string;
    classMode?: 'external' | 'p2p' | 'livekit';
  }) => request<{ liveClass: LiveClass }>(`/api/branch/live-classes/${encodeURIComponent(id)}`, {
    method: 'PUT', body: JSON.stringify(payload),
  }).then((r) => r.liveClass),

  toggleBranchLiveClass: (id: string) =>
    request<{ id: string; active: boolean }>(`/api/branch/live-classes/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' }),

  deleteBranchLiveClass: (id: string) =>
    request<{ deleted: string }>(`/api/branch/live-classes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getBranchOverview: (today?: string) =>
    request<{
      branches: SiteSettings['campuses'];
      notices: SiteSettings['notices'];
      liveClasses: Array<{
    id: string; title: string; instructorName: string; track: string; branchName: string;
    scheduledAtLabel: string; scheduledIso: string; durationMinutes: number;
    courseId: string; batchId: string; classMode: string;
  }>;
      attendance: AttendanceRecord[];
      attendanceSummaryByBranch: Array<{ branchId: string; total: number; present: number; late: number; absent: number; excused: number }>;
      admissionsSummaryByBranch: Array<{ branchId: string; monthAdmissionsCount: number; pendingAdmissionsCount: number; todayCollectionBdt: number }>;
      admissions: Array<{
        id: string;
        branchId: string;
        txId: string;
        studentName: string;
        studentEmail: string;
        courseTitle: string;
        amountBdt: number;
        status: string;
        gateway: string;
        createdAt: string;
      }>;
    }>(`/api/branch/overview${today ? `?today=${encodeURIComponent(today)}` : ''}`),

  updateAttendance: (id: string, patch: { sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused'; teacherId?: string; notes?: string }) =>
    request<{ id: string; sessionDate: string; mode: string; status: string }>(
      `/api/admin/attendance/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  getBranchAttendanceOptions: (filters: { page?: number; limit?: number; search?: string } = {}) => {
    const params = new URLSearchParams({ page: String(filters.page || 1), limit: String(filters.limit || 100), search: filters.search || '' });
    return request<{ students: Array<{ uid: string; email: string; displayName: string; phone: string; branchId: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/branch/attendance/options?' + params.toString());
  },

  recordAttendance: (payload: {
    studentEmail: string;
    courseId?: string;
    courseTitle: string;
    sessionDate?: string;
    mode: 'online' | 'offline' | 'hybrid';
    status: 'present' | 'late' | 'absent' | 'excused';
    teacherId?: string;
    notes?: string;
  }) =>
    request<{ id: string; recorded: boolean; updated?: boolean; status?: string; sessionDate?: string }>('/api/branch/attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBranchAttendance: (filters: { page?: number; limit?: number; search?: string; status?: 'all' | 'present' | 'late' | 'absent' | 'excused'; mode?: 'all' | 'online' | 'offline' | 'hybrid'; fromDate?: string; toDate?: string; branchId?: string } = {}) => {
    const params = new URLSearchParams({
      page: String(filters.page || 1), limit: String(filters.limit || 25),
      search: filters.search || '', status: filters.status || 'all', mode: filters.mode || 'all',
      fromDate: filters.fromDate || '', toDate: filters.toDate || '',
    });
    if (filters.branchId) params.set('branchId', filters.branchId);
    return request<{ attendance: Array<{ id: string; studentId: string; studentName: string; studentEmail: string; branchId: string; branchName: string; courseId: string; courseTitle: string; sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused'; teacherId?: string; teacherName?: string; notes?: string; recordedBy: string; createdAt: string }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/branch/attendance?' + params.toString());
  },
  updateBranchAttendance: (id: string, patch: { sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused'; teacherId?: string; notes?: string }) =>
    request<{ id: string; sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused' }>(
      '/api/branch/attendance/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(patch) }
    ),
  deleteBranchAttendance: (id: string) =>
    request<{ deleted: boolean; id: string }>('/api/branch/attendance/' + encodeURIComponent(id), { method: 'DELETE' }),


  publishBranchNotice: (payload: {
    branchName: string;
    titleBn?: string;
    titleEn: string;
    bodyBn?: string;
    bodyEn: string;
  }) =>
    request<{ notice: NonNullable<SiteSettings['notices']>[number] }>('/api/branch/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.notice),

  getGuardianOverview: () =>
    request<{ reports: GuardianReport[] }>('/api/guardian/overview').then((r) => r.reports),

  getGuardianWorkspace: (pagination: { attendancePage?: number; paymentPage?: number; studentId?: string } = {}) =>
    request<{
      attendance: Array<Pick<AttendanceRecord, 'id' | 'studentId' | 'studentName' | 'studentEmail' | 'branchName' | 'courseTitle' | 'sessionDate' | 'mode' | 'status' | 'createdAt'>>;
      payments: PaymentTransaction[];
      liveClasses: Array<{
        id: string; title: string; instructorName: string; track: string; branchName: string;
        scheduledAtLabel: string; scheduledIso: string; durationMinutes: number;
        courseId: string; batchId: string; classMode: string; studentIds: string[];
      }>;
      routines: Array<{
        id: string; branchId: string; courseId: string; batchId: string; teacherId: string;
        weekday: number; startTime: string; endTime: string; mode: string; room: string;
        courseTitle: string; batchName: string; teacherName: string; studentIds: string[]; studentNames: string[];
      }>;
      notices: NonNullable<SiteSettings['notices']>;
      attendanceTotal: number;
      paymentTotal: number;
      attendancePage: number;
      paymentPage: number;
      pageSize: number;
    }>(`/api/guardian/workspace?attendancePage=${Math.max(1, pagination.attendancePage || 1)}&paymentPage=${Math.max(1, pagination.paymentPage || 1)}&studentId=${encodeURIComponent(pagination.studentId || '')}`),

  // Media Library & Uploads
  getMediaLibrary: () =>
    request<{ assets: MediaAssetItem[] }>('/api/media/library').then((r) => r.assets),

  uploadMedia: (payload: { dataUrl: string; filename?: string; folder?: string }) =>
    request<{ url: string; asset: MediaAssetItem }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replaceMedia: (filename: string, dataUrl: string) =>
    request<{ url: string; asset: MediaAssetItem }>(`/api/media/${encodeURIComponent(filename)}/replace`, {
      method: 'PUT',
      body: JSON.stringify({ dataUrl }),
    }),

  updateMedia: (filename: string, payload: { name: string; folder: string; altText?: string }) =>
    request<{ asset: MediaAssetItem }>(`/api/media/${encodeURIComponent(filename)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMedia: (filename: string) =>
    request<{ deleted: string }>(`/api/media/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    }),

  uploadFont: (payload: { dataUrl: string; filename: string }) => request<{ font: UploadedFontAsset }>('/api/media/fonts', { method: 'POST', body: JSON.stringify(payload) }),
  deleteFont: (filename: string) => request<{ deleted: string }>('/api/media/fonts/' + encodeURIComponent(filename), { method: 'DELETE' }),

  // Admin Control Center
  verifyAdminPin: async (pin: string) => {
    const res = await request<{ verified: boolean; pinToken: string }>('/api/admin/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    setStoredAdminPinToken(res.pinToken);
    return res;
  },

  revokeUserSessions: (uid: string) =>
    request<{ revoked: boolean; uid: string }>(`/api/admin/users/${encodeURIComponent(uid)}/revoke-sessions`, { method: 'POST' }),
  getUserSessions: (uid: string) =>
    request<{ sessions: Array<{
      id: string; deviceLabel: string; userAgent: string; createdAt: string;
      lastSeenAt: string; expiresAt: string; revokedAt: string | null; active: boolean;
    }> }>(`/api/admin/users/${encodeURIComponent(uid)}/sessions`),
  revokeUserSession: (uid: string, sessionId: string) =>
    request<{ revoked: boolean; uid: string; sessionId: string }>(
      `/api/admin/users/${encodeURIComponent(uid)}/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' }
    ),

  getStudentIdCards: () =>
    request<{ cards: Array<{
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
    }> }>('/api/admin/student-id-cards'),

  trackPublicPageView: (path: string) =>
    request<void>('/api/visitor/track', { method: 'POST', body: JSON.stringify({ path }) }),

  getAdminAnalyticsOverview: (range: '7d' | '30d' | '3m' | '12m') =>
    request<{
      range: '7d' | '30d' | '3m' | '12m';
      interval: 'day' | 'month';
      trend: Array<{ bucket: string; students: number; enrollments: number; revenue: number }>;
      sampledAt: string;
    }>(`/api/admin/analytics-overview?range=${encodeURIComponent(range)}`),

  getAdminVisitorAnalytics: () =>
    request<{
      totalViews: number; uniqueVisitors: number; todayViews: number; todayUniqueVisitors: number;
      popularPages: Array<{ path: string; views: number; uniqueViews: number; lastViewedAt: string }>;
      daily: Array<{ date: string; views: number; visitors: number }>;
      monthly: Array<{ month: string; views: number; visitors: number }>;
    }>('/api/admin/visitor-analytics'),

  getAdminAttendanceStudentCourses: (userId: string) => {
    const params = new URLSearchParams({ userId });
    return request<{ courseIds: string[] }>('/api/admin/attendance/student-courses?' + params.toString());
  },
  getAdminAttendanceRoster: (courseId: string, filters: { page?: number; limit?: number; search?: string } = {}) => {
    const params = new URLSearchParams({ courseId, page: String(filters.page || 1), limit: String(filters.limit || 100), search: filters.search || '' });
    return request<{ course: { id: string; title: string }; students: Array<{ uid: string; email: string; displayName: string; branchName: string }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/admin/attendance/roster?' + params.toString());
  },
  getAdminAttendance: (filters: { page: number; limit?: number; search?: string; mode?: 'all' | 'online' | 'offline' | 'hybrid'; status?: 'all' | 'present' | 'late' | 'absent' | 'excused'; courseId?: string; courseTitle?: string; fromDate?: string; toDate?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '',
      mode: filters.mode || 'all', status: filters.status || 'all', courseId: filters.courseId || 'all', courseTitle: filters.courseTitle || 'all',
      fromDate: filters.fromDate || '', toDate: filters.toDate || '',
    });
    return request<{ attendance: AttendanceRecord[]; page: number; limit: number; total: number; totalPages: number; summary: { total: number; present: number; late: number; absent: number; excused: number; online: number; offline: number; hybrid: number } }>(
      '/api/admin/attendance?' + params.toString()
    );
  },

  getAdminActivityLogs: (filters: { page: number; limit?: number; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '',
    });
    return request<{ logs: ActivityLog[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/activity-logs?' + params.toString()
    );
  },

  clearAdminActivityLogs: (confirmation: 'CLEAR') =>
    request<{ success: boolean; deletedCount: number; retainedSecurityEvent: boolean }>(
      '/api/admin/activity-logs',
      { method: 'DELETE', body: JSON.stringify({ confirmation }) }
    ),

  getAdminCoupons: (filters: { page: number; limit?: number; search?: string; status?: 'all' | 'active' | 'inactive' }) => {
    const params = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '', status: filters.status || 'all' });
    return request<{ coupons: Coupon[]; page: number; limit: number; total: number; totalPages: number }>('/api/admin/coupons?' + params.toString());
  },
  getAdminTrialBookings: (filters: { page: number; limit?: number; search?: string; status?: 'all' | 'pending' | 'contacted' | 'scheduled' | 'completed' | 'cancelled' }) => {
    const params = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '', status: filters.status || 'all' });
    return request<{ bookings: Array<{ id: string; studentName: string; phone: string; track: string; branch: string; status: 'pending' | 'contacted' | 'scheduled' | 'completed' | 'cancelled'; adminNote: string; createdAt: string; updatedAt: string }>; page: number; limit: number; total: number; totalPages: number }>('/api/admin/trial-bookings?' + params.toString());
  },
  updateAdminTrialBooking: (id: string, patch: { status: 'pending' | 'contacted' | 'scheduled' | 'completed' | 'cancelled'; adminNote?: string }) =>
    request<{ booking: { id: string; studentName: string; phone: string; track: string; branch: string; status: string; adminNote: string; createdAt: string; updatedAt: string } }>(
      '/api/admin/trial-bookings/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  getAdminOverview: (today: string) =>
    request<{
      analytics: AdminAnalyticsSummary;
      courses: Course[];
      liveClasses: LiveClass[];
      liveClassCount: number;
      payments: PaymentTransaction[];
      enrollments: Enrollment[];
      admissionApplications: AdmissionApplication[];
      attendance: AttendanceRecord[];
      logs: ActivityLog[];
      branchManagers: BranchManagerProfile[];
      guardianReports: GuardianReport[];
      settings: SiteSettings;
    }>(`/api/admin/overview?today=${encodeURIComponent(today)}`),


  getAdminLiveClasses: (filters: { page: number; limit?: number; search?: string }) => {
    const params = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '' });
    return request<{ liveClasses: LiveClass[]; page: number; limit: number; total: number; totalPages: number }>('/api/admin/live-classes?' + params.toString());
  },
  getAdminCourseStats: () => request<{ totalCourses: number; publishedCount: number; draftCount: number; trashedCount: number; storeProductsCount: number; lowStockCount: number; lowStockProducts: Array<{ id: string; title: string; stockQuantity: number; lowStockThreshold: number }>; lowEnrolmentThreshold: number; lowEnrolmentCount: number; lowEnrolmentCourses: Array<{ id: string; title: string; activeEnrollments: number }>; categoryCounts: Record<string, number> }>('/api/admin/course-stats'),
  getAdminUserOptions: (filters: { role?: 'all' | 'student' | 'teacher' | 'guardian' | 'admin'; search?: string; limit?: number; activeOnly?: boolean } = {}) => {
    const params = new URLSearchParams({
      role: filters.role || 'all', search: filters.search || '',
      limit: String(filters.limit || 50), activeOnly: String(Boolean(filters.activeOnly)),
    });
    return request<{ users: Array<{ uid: string; email: string; displayName: string; role: string; active: boolean }> }>(
      '/api/admin/user-options?' + params.toString()
    );
  },
  getAdminCourseOptions: (filters: { search?: string; limit?: number } = {}) => {
    const params = new URLSearchParams({
      search: filters.search || '',
      limit: String(filters.limit || 50),
    });
    return request<{ courses: Array<{ id: string; title: string; category: string; published: boolean }> }>(
      '/api/admin/course-options?' + params.toString()
    );
  },
  getAdminCourses: (filters: { page: number; limit?: number; status?: 'all' | 'published' | 'draft' | 'trash'; category?: string; search?: string; sort?: 'newest' | 'enrolled' | 'price' }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25),
      catalog: 'courses', status: filters.status || 'all', category: filters.category || 'all',
      search: filters.search || '', sort: filters.sort || 'newest',
    });
    return request<{ courses: Course[]; page: number; limit: number; total: number; totalPages: number; categories: string[] }>(
      '/api/admin/courses?' + params.toString()
    );
  },

  getAdminBatches: (filters: { page: number; limit?: number; courseId?: string; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25),
      courseId: filters.courseId || '', search: filters.search || '',
    });
    return request<{ batches: CourseBatch[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/batches?' + params.toString()
    );
  },

  getAdminAdmissionApplications: (filters: { page: number; limit?: number; search?: string; status?: 'pending' }) => {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit || 25),
      search: filters.search || '',
      status: filters.status || '',
    });
    return request<{
      applications: AdmissionApplication[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    }>(`/api/admin/admission-applications?${params.toString()}`);
  },

  getAdminUsers: (filters: { page: number; limit?: number; role?: 'all' | 'student' | 'teacher' | 'guardian' | 'other'; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit || 25),
      role: filters.role || 'all',
      search: filters.search || '',
    });
    return request<{
      users: UserProfile[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    }>(`/api/admin/users?${params.toString()}`);
  },

  getAdminPayments: (filters: { page: number; limit?: number; status?: 'all' | 'pending' | 'verified' | 'rejected'; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit || 25),
      status: filters.status || 'all',
      search: filters.search || '',
    });
    return request<{
      payments: PaymentTransaction[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      totals: {
        verifiedBdt: number; pendingBdt: number; rejectedBdt: number;
        verifiedCount: number; pendingCount: number; rejectedCount: number;
      };
    }>(`/api/admin/payments?${params.toString()}`);
  },

  getStudentFeeLedgerStudents: (search = '') => {
    const params = new URLSearchParams({ search });
    return request<{ students: Array<{ uid: string; displayName: string; email: string; phone: string; branchId: string; branchName: string }> }>(`/api/admin/fee-ledger/students?${params.toString()}`);
  },
  getStudentFeeLedger: (studentId: string, periodType: 'month' | 'year', period: string) => {
    const params = new URLSearchParams({ periodType, period });
    return request<{
      student: { uid: string; displayName: string; email: string; phone: string; branchName: string };
      periodType: 'month' | 'year'; period: string;
      payments: Array<{ id: string; txId: string; receiptNumber: string; courseId: string; courseTitle: string; paymentMethod: string; amountBdt: number; status: string; createdAt: string; verifiedAt: string; note: string }>;
      attendance: Array<{ id: string; courseTitle: string; sessionDate: string; mode: string; status: string; teacherName: string; notes: string }>;
      enrollments: Array<{ courseId: string; courseTitle: string; status: string }>;
      totals: { verifiedBdt: number; pendingBdt: number; verifiedCount: number; pendingCount: number; attendance: { total: number; present: number; late: number; absent: number; excused: number } };
    }>(`/api/admin/fee-ledger/student/${encodeURIComponent(studentId)}?${params.toString()}`);
  },
  collectStudentFee: (payload: { studentId: string; courseId: string; amountBdt: number; periodType: 'month' | 'year'; period: string; paymentMethod: 'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket' | 'online'; reference?: string; note?: string }) =>
    request<{ paymentId: string; receiptNumber: string; txId: string; studentName: string; courseTitle: string; amountBdt: number; paymentMethod: string; periodType: 'month' | 'year'; period: string; status: 'verified'; createdAt: string }>('/api/admin/fee-ledger/collect', { method: 'POST', body: JSON.stringify(payload) }),

  getAdminRefunds: (filters: { page: number; limit?: number; status?: 'all' | 'requested' | 'approved' | 'rejected' | 'paid'; search?: string }) => {
    const params = new URLSearchParams({ page: String(filters.page), limit: String(filters.limit || 25), status: filters.status || 'all', search: filters.search || '' });
    return request<{ refunds: Array<{ id: string; paymentId: string; txId: string; userId: string; amountBdt: number; reason: string; status: 'requested' | 'approved' | 'rejected' | 'paid'; requestedBy: string; reviewedBy: string; reviewNote: string; payoutReference: string; requestedAt: string; reviewedAt: string; paidAt: string }>; page: number; limit: number; total: number; totalPages: number }>(`/api/admin/refunds?${params.toString()}`);
  },
  createAdminRefund: (paymentId: string, payload: { amountBdt: number; reason: string }) =>
    request<{ refund: { id: string; paymentId: string; txId: string; amountBdt: number; status: string } }>(`/api/admin/payments/${encodeURIComponent(paymentId)}/refunds`, { method: 'POST', body: JSON.stringify(payload) }),
  updateAdminRefundStatus: (refundId: string, payload: { status: 'approved' | 'rejected' | 'paid'; note?: string; payoutReference?: string }) =>
    request<{ refund: { id: string; status: string; paidAt: string; payoutReference: string } }>(`/api/admin/refunds/${encodeURIComponent(refundId)}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),

  downloadAdminPaymentsCsv: async (filters: { status?: 'all' | 'pending' | 'verified' | 'rejected'; search?: string }) => {
    const params = new URLSearchParams({ status: filters.status || 'all', search: filters.search || '' });
    const headers = new Headers();
    const token = getStoredToken();
    const pinToken = getStoredAdminPinToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (pinToken) headers.set('x-admin-pin-token', pinToken);
    const response = await fetch(`/api/admin/payments/export.csv?${params.toString()}`, {
      credentials: 'include', headers,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string; pinRequired?: boolean };
      if (response.status === 403 && payload.pinRequired) setStoredAdminPinToken(null);
      throw new ApiError(payload.error || `Payment export failed (${response.status})`, response.status, Boolean(payload.pinRequired));
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aec-payment-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  saveAdminSettings: (settings: Partial<SiteSettings>) =>
    request<{ settings: SiteSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }).then((r) => r.settings),

  saveCarouselConfig: (payload: {
    heroSliders: HeroSliderItem[];
    carouselSettings: CarouselSettings;
  }) =>
    request<{ heroSliders: HeroSliderItem[]; carouselSettings: CarouselSettings }>(
      '/api/admin/carousel',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getAdminEmployees: () =>
    request<{ employees: Array<{ user: UserProfile; jobTitle: string; permissions: string[] }>; availablePermissions: string[] }>('/api/admin/employees'),

  getAdminEmployeeAudit: () =>
    request<{ events: Array<{ actorEmail: string; actorRole: string; actionType: string; summary: string; createdAt: string }> }>('/api/admin/employees/audit'),

  createEmployee: (payload: { displayName: string; email: string; phone?: string; password: string; jobTitle: string; branchId: string; permissions: string[] }) =>
    request<{ user: UserProfile; jobTitle: string; permissions: string[] }>('/api/admin/employees', { method: 'POST', body: JSON.stringify(payload) }),

  updateEmployee: (uid: string, patch: { displayName?: string; phone?: string; jobTitle?: string; branchId?: string; active?: boolean; permissions?: string[] }) =>
    request<{ user: UserProfile; jobTitle: string; permissions: string[] }>(`/api/admin/employees/${encodeURIComponent(uid)}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  reviewEmployeeAdmission: (id: string, payload: { status: 'pending' | 'rejected'; reviewNote?: string }) =>
    request<{ id: string; status: string; reviewedAt: string }>(`/api/employee/admissions/${encodeURIComponent(id)}/review`, { method: 'PATCH', body: JSON.stringify(payload) }),

  verifyEmployeePayment: (id: string, payload: { status: 'verified' | 'rejected'; note?: string }) =>
    request<{ id: string; status: string; verifiedAt: string }>(`/api/employee/payments/${encodeURIComponent(id)}/verify`, { method: 'PATCH', body: JSON.stringify(payload) }),

  updateEmployeeAttendance: (id: string, payload: { sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused' }) =>
    request<{ id: string; sessionDate: string; mode: string; status: string }>(`/api/employee/attendance/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getEmployeeAdmissions: () =>
    request<{ applications: Array<{ id: string; applicantName: string; phone: string; email: string; courseId: string; status: string; createdAt: string }> }>('/api/employee/admissions'),

  getEmployeeCertificates: () =>
    request<{ certificates: PublicCertificateVerification[] }>('/api/employee/certificates'),

  getEmployeePayments: () =>
    request<{ payments: Array<{ id: string; transactionId: string; studentName: string; courseTitle: string; amountBdt: number; status: string; createdAt: string }> }>('/api/employee/payments'),

  downloadEmployeePaymentsCsv: async () => {
    const headers = new Headers();
    const token = getStoredToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch('/api/employee/payments/export.csv', { credentials: 'include', headers });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string };
      throw new ApiError(payload.error || `Payment export failed (${response.status})`, response.status);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aec-branch-payment-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  getEmployeeAttendanceOptions: (filters: { page?: number; limit?: number; search?: string } = {}) => {
    const params = new URLSearchParams({ page: String(filters.page || 1), limit: String(filters.limit || 50), search: filters.search || '' });
    return request<{ students: Array<{ uid: string; email: string; displayName: string; phone: string; courses: Array<{ id: string; title: string }> }>; page: number; limit: number; total: number; totalPages: number; hasMore: boolean }>('/api/employee/attendance/options?' + params.toString());
  },

  getEmployeeAttendance: () =>
    request<{ attendance: Array<{ id: string; studentName: string; courseTitle: string; sessionDate: string; mode: string; status: string }> }>('/api/employee/attendance'),

  createEmployeeAttendance: (payload: { studentEmail: string; courseTitle: string; sessionDate: string; mode: 'online' | 'offline' | 'hybrid'; status: 'present' | 'late' | 'absent' | 'excused' }) =>
    request<{ id: string; studentName: string; courseTitle: string; sessionDate: string; mode: string; status: string; recorded: boolean; updated: boolean }>('/api/employee/attendance', { method: 'POST', body: JSON.stringify(payload) }),

  getEmployeeCourses: () =>
    request<{ courses: Array<{ id: string; title: string; category: string; level: string; priceBdt: number; published: boolean }> }>('/api/employee/courses'),

  updateEmployeeCourse: (id: string, payload: { title: string; category: string; level: string; priceBdt: number }) =>
    request<{ id: string; title: string; category: string; level: string; priceBdt: number; updatedAt: string }>(`/api/employee/courses/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getEmployeeLiveClasses: () =>
    request<{ liveClasses: Array<{ id: string; title: string; instructorName: string; scheduledAt: string; scheduledIso: string; active: boolean }> }>('/api/employee/live-classes'),

  updateEmployeeLiveClass: (id: string, payload: { title: string; scheduledAtLabel: string; scheduledIso: string }) =>
    request<{ id: string; title: string; scheduledAt: string; scheduledIso: string }>(`/api/employee/live-classes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getEmployeeBranch: () =>
    request<{ branch: { id: string; nameBn: string; nameEn: string; addressBn: string; addressEn: string; city: string; phone: string } }>('/api/employee/branch'),

  getEmployeeReports: () =>
    request<{ branchId: string; students: number; admissions: number; pendingPayments: number; pendingAmountBdt: number; verifiedPayments: number; verifiedAmountBdt: number; attendanceRecords: number; courses: number; activeLiveClasses: number }>('/api/employee/reports'),

  getEmployeeStudents: () =>
    request<{ students: Array<{ uid: string; email: string; displayName: string; phone: string; createdAt: string }> }>('/api/employee/students'),

  createEmployeeStudent: (payload: { displayName: string; email: string; phone?: string; password: string }) =>
    request<{ student: { uid: string; email: string; displayName: string; phone: string; createdAt: string; branchId: string } }>('/api/employee/students', { method: 'POST', body: JSON.stringify(payload) }),

  updateEmployeeStudent: (uid: string, payload: { displayName: string; phone?: string }) =>
    request<{ student: { uid: string; email: string; displayName: string; phone: string } }>('/api/employee/students/' + encodeURIComponent(uid), { method: 'PATCH', body: JSON.stringify(payload) }),

  getEmployeeMarketing: () => request<{ seo: any; campaigns: any[] }>('/api/employee/marketing'),
  getEmployeeMarketingCampaigns: () => request<{ campaigns: any[] }>('/api/employee/marketing/campaigns'),
  saveEmployeeMarketingSeo: (seo: unknown) => request<{ seo: any; campaigns: any[] }>('/api/employee/marketing/seo', { method: 'PUT', body: JSON.stringify(seo) }),
  createEmployeeMarketingCampaign: (payload: unknown) => request<{ campaign: any }>('/api/employee/marketing/campaigns', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployeeMarketingCampaign: (id: string, payload: unknown) => request<{ campaign: any }>('/api/employee/marketing/campaigns/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(payload) }),
  getAdminMarketing: () => request<{ seo: any; campaigns: any[] }>('/api/admin/marketing'),
  saveAdminMarketingSeo: (seo: unknown) => request<{ seo: any; campaigns: any[] }>('/api/admin/marketing/seo', { method: 'PUT', body: JSON.stringify(seo) }),
  createAdminMarketingCampaign: (payload: unknown) => request<{ campaign: any }>('/api/admin/marketing/campaigns', { method: 'POST', body: JSON.stringify(payload) }),
  updateAdminMarketingCampaign: (id: string, payload: unknown) => request<{ campaign: any }>('/api/admin/marketing/campaigns/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(payload) }),
  getEmployeeProfile: () =>
    request<{ user: UserProfile; jobTitle: string; permissions: string[] }>('/api/employee/me'),
  getEmployeeStaffDirectory: () =>
    request<{ staff: Array<{ uid: string; displayName: string; jobTitle: string; active: boolean }> }>('/api/employee/hr/staff-directory'),
  getStudentSupportTickets: (page = 1, limit = 20) => request<{ tickets: SupportTicket[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(`/api/support/tickets?page=${page}&limit=${limit}`),
  createStudentSupportTicket: (payload: { subject: string; category: string; priority: 'normal' | 'urgent'; message: string }) =>
    request<{ ticketId: string; status: string }>('/api/support/tickets', { method: 'POST', body: JSON.stringify(payload) }),
  replyStudentSupportTicket: (id: string, body: string) =>
    request<{ sent: boolean }>(`/api/support/tickets/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),
  getAdminSupportTickets: (page = 1, limit = 20) => request<{ tickets: SupportTicket[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(`/api/admin/support/tickets?page=${page}&limit=${limit}`),
  updateAdminSupportTicket: (id: string, payload: { status?: string; assignedEmployeeUid?: string | null }) =>
    request<{ updated: boolean }>(`/api/admin/support/tickets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  replyAdminSupportTicket: (id: string, body: string) =>
    request<{ sent: boolean }>(`/api/admin/support/tickets/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),

  getPublicWebsiteChatSettings: () =>
    request<{ aiProcessingEnabled: boolean }>('/api/public-chat/settings'),
  startPublicWebsiteChat: (payload: { message: string; name?: string; email?: string; aiConsent?: boolean }) =>
    request<{ conversationId: string; visitorToken: string; status: string; createdAt: string; aiConsent: boolean; aiReplied: boolean }>('/api/public-chat/conversations', { method: 'POST', body: JSON.stringify(payload) }),
  getPublicWebsiteChat: (conversationId: string, visitorToken: string) =>
    request<{ conversation: WebsiteChatConversation; messages: WebsiteChatMessage[] }>(`/api/public-chat/conversations/${encodeURIComponent(conversationId)}`, { headers: { 'x-chat-visitor-token': visitorToken } }),
  sendPublicWebsiteChatMessage: (conversationId: string, visitorToken: string, message: string, aiConsent = false) =>
    request<{ sent: boolean; createdAt: string; aiReplied: boolean }>(`/api/public-chat/conversations/${encodeURIComponent(conversationId)}/messages`, { method: 'POST', headers: { 'x-chat-visitor-token': visitorToken }, body: JSON.stringify({ message, aiConsent }) }),
  getAdminWebsiteChatConversations: (status: 'all' | 'open' | 'in_progress' | 'closed' = 'all') =>
    request<{ conversations: WebsiteChatConversation[] }>(`/api/admin/public-chat/conversations${status === 'all' ? '' : `?status=${status}`}`),
  getAdminWebsiteChatConversation: (conversationId: string) =>
    request<{ conversation: WebsiteChatConversation; messages: WebsiteChatMessage[] }>(`/api/admin/public-chat/conversations/${encodeURIComponent(conversationId)}`),
  replyAdminWebsiteChat: (conversationId: string, message: string) =>
    request<{ sent: boolean; createdAt: string }>(`/api/admin/public-chat/conversations/${encodeURIComponent(conversationId)}/messages`, { method: 'POST', body: JSON.stringify({ message }) }),
  updateAdminWebsiteChatStatus: (conversationId: string, status: 'open' | 'in_progress' | 'closed') =>
    request<{ updated: boolean; status: string }>(`/api/admin/public-chat/conversations/${encodeURIComponent(conversationId)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getAdminWebsiteChatAiSettings: () =>
    request<WebsiteChatAiSettings>('/api/admin/public-chat/ai-settings'),
  updateAdminWebsiteChatAiSettings: (enabled: boolean) =>
    request<WebsiteChatAiSettings & { updated: boolean }>('/api/admin/public-chat/ai-settings', { method: 'PUT', body: JSON.stringify({ enabled }) }),
  updateAdminWebsiteChatConversationAi: (conversationId: string, paused: boolean) =>
    request<{ updated: boolean; paused: boolean }>(`/api/admin/public-chat/conversations/${encodeURIComponent(conversationId)}/ai`, { method: 'PATCH', body: JSON.stringify({ paused }) }),

  getEmployeeSupportTickets: (page = 1, limit = 20) =>
    request<{ tickets: Array<{ id: string; studentName: string; subject: string; priority: string; status: string; assignedEmployeeUid: string | null; messages: Array<{ id: string; authorRole: string; body: string; createdAt: string }> }>; pagination: { page: number; limit: number; total: number; totalPages: number } }>(`/api/employee/support/tickets?page=${page}&limit=${limit}`),
  updateEmployeeSupportTicket: (id: string, payload: { status: 'in_progress' | 'waiting_student' | 'resolved' | 'closed' }) =>
    request<{ updated: boolean; status: string; assignedEmployeeUid: string }>(`/api/employee/support/tickets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  replyEmployeeSupportTicket: (id: string, body: string) =>
    request<{ sent: boolean }>(`/api/employee/support/tickets/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),

  createAdminStudent: (payload: { displayName: string; email: string; phone?: string; password: string; branchId?: string; role?: Extract<UserRole, 'student' | 'teacher' | 'branch_manager'> }) =>
    request<{ user: UserProfile }>('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.user),

  updateUserRole: (uid: string, patch: { role?: UserRole; active?: boolean; branchId?: string; displayName?: string; phone?: string }) =>
    request<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }).then((r) => r.user),

  submitTeacherVerification: (documentUrl: string) =>
    request<{ status: string; documentUrl: string }>('/api/teacher/verification', {
      method: 'POST',
      body: JSON.stringify({ documentUrl }),
    }),

  getTeacherVerificationHistory: (teacherUid: string, limit = 50, offset = 0) =>
    request<{ events: TeacherVerificationAuditEvent[]; limit: number; offset: number; hasMore: boolean }>(
      `/api/admin/teacher-verification/history?teacherUid=${encodeURIComponent(teacherUid)}&limit=${limit}&offset=${offset}`
    ),

  reviewTeacherVerification: (uid: string, status: 'approved' | 'rejected', note?: string) =>
    request<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(uid)}/verification`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }).then((r) => r.user),

  verifyPayment: (paymentId: string, status: 'verified' | 'rejected', note?: string) =>
    request<{ id: string; status: string; verifiedAt: string }>(
      `/api/admin/payments/${encodeURIComponent(paymentId)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      }
    ),

  saveCoupon: (payload: {
    code: string;
    discountPercent: number;
    expiresAt?: string;
    active?: boolean;
  }) =>
    request<{ id: string; code: string; discountPercent: number }>('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteCoupon: (couponId: string) =>
    request<{ deleted: string }>(`/api/admin/coupons/${encodeURIComponent(couponId)}`, {
      method: 'DELETE',
    }),

  saveAdminCourse: (course: Partial<Course>) =>
    request<{ course: Course }>('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify(course),
    }).then((r) => r.course),

  getStoreInventoryHistory: (courseId: string) =>
    request<{ courseId: string; stockQuantity: number | null; lowStockThreshold: number; movements: Array<{ id: string; action: string; quantity: number; before: number; after: number; referenceId: string; note: string; actorEmail: string; createdAt: string }> }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}/inventory`
    ),

  updateStoreInventory: (courseId: string, payload: { action: 'stock_in' | 'stock_out' | 'set'; quantity: number; note?: string }) =>
    request<{ courseId: string; stockQuantity: number; lowStock: boolean }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}/inventory`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  deleteAdminCourse: (courseId: string, permanent = false) =>
    request<{ id: string; permanent: boolean }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE' }
    ),

  getAdminGuardianReports: (filters: { page: number; limit?: number; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '',
    });
    return request<{ guardianReports: GuardianReport[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/guardian-reports?' + params.toString()
    );
  },

  addGuardianReport: (payload: {
    guardianEmail: string;
    studentEmail: string;
    reportPeriod?: string;
    summaryNote?: string;
  }) =>
    request<{ id: string }>('/api/admin/guardian-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGuardianReport: (id: string, payload: {
    guardianEmail: string;
    studentEmail: string;
    reportPeriod?: string;
    summaryNote?: string;
  }) =>
    request<{ id: string }>(`/api/admin/guardian-reports/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteGuardianReport: (id: string) =>
    request<{ deleted: string }>(`/api/admin/guardian-reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateAdmissionApplication: (id: string, payload: Omit<AdmissionApplication, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'reviewedBy' | 'reviewedAt' | 'linkedUserId' | 'enrollmentId'>) =>
    request<{ id: string; updatedAt: string }>(`/api/admin/admission-applications/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteAdmissionApplication: (id: string) =>
    request<{ deleted: string }>(`/api/admin/admission-applications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createAdmissionApplication: (payload: Omit<AdmissionApplication, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'reviewedBy' | 'reviewedAt' | 'linkedUserId' | 'enrollmentId'>) =>
    request<{ id: string; status: string }>('/api/admin/admission-applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reviewAdmissionApplication: (id: string, payload: { status: AdmissionApplication['status']; reviewNote?: string; userId?: string }) =>
    request<{ id: string; status: string; linkedUserId: string; enrollmentId: string; reviewedAt: string }>(
      `/api/admin/admission-applications/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  getAdminEnrollments: (filters: { page: number; limit?: number; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '',
    });
    return request<{ enrollments: Enrollment[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/enrollments?' + params.toString()
    );
  },

  grantEnrollment: (userIdOrEmail: string, courseId: string) =>
    request<{ id: string; userId: string; courseId: string; status: string }>(
      '/api/admin/enrollments/grant',
      {
        method: 'POST',
        body: JSON.stringify({ userIdOrEmail, courseId }),
      }
    ),

  createCourseBatch: (payload: { courseId: string; name: string; startsAt?: string; endsAt?: string }) =>
    request<{ batch: CourseBatch }>('/api/admin/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.batch),

  updateCourseBatch: (batchId: string, patch: { name?: string; active?: boolean; startsAt?: string; endsAt?: string }) =>
    request<{ id: string; name: string; active: boolean }>(`/api/admin/batches/${encodeURIComponent(batchId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteCourseBatch: (batchId: string) =>
    request<{ deleted: string }>(`/api/admin/batches/${encodeURIComponent(batchId)}`, {
      method: 'DELETE',
    }),

  updateEnrollment: (enrollmentId: string, patch: {
    userId?: string;
    courseId?: string;
    status?: 'active' | 'suspended' | 'completed';
    batchId?: string | null;
  }) =>
    request<{ enrollment: Enrollment }>(
      `/api/admin/enrollments/${encodeURIComponent(enrollmentId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),

  updateEnrollmentStatus: (enrollmentId: string, status: 'active' | 'suspended' | 'completed') =>
    request<{ id: string; status: string }>(
      `/api/admin/enrollments/${encodeURIComponent(enrollmentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),


  getAdminBranchManagers: (filters: { page: number; limit?: number; search?: string }) => {
    const params = new URLSearchParams({
      page: String(filters.page), limit: String(filters.limit || 25), search: filters.search || '',
    });
    return request<{ branchManagers: BranchManagerProfile[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/branch-managers?' + params.toString()
    );
  },

  saveBranchManager: (payload: {
    id?: string;
    name: string;
    email: string;
    branchName: string;
    city?: string;
    phone?: string;
    active?: boolean;
  }) =>
    request<{ id: string }>('/api/admin/branch-managers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBranchManager: (id: string) =>
    request<{ deleted: string }>(`/api/admin/branch-managers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAdminCertificates: (filters: { page: number; limit?: number; search?: string; status?: 'all' | 'active' | 'revoked' }) => {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit || 25),
      search: filters.search || '',
      status: filters.status || 'all',
    });
    return request<{ certificates: Certificate[]; page: number; limit: number; total: number; totalPages: number }>(
      '/api/admin/certificates?' + params.toString()
    );
  },

  updateAdminCertificate: (certId: string, payload: { studentName: string; courseTitle: string; issuedAtLabel: string }) =>
    request<{ certId: string; studentName: string; courseTitle: string; issuedAtLabel: string }>(
      `/api/admin/certificates/${encodeURIComponent(certId)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  toggleCertificateRevoke: (certId: string, revoked: boolean) =>
    request<{ certId: string; revoked: boolean }>(
      `/api/admin/certificates/${encodeURIComponent(certId)}/revoke`,
      {
        method: 'PATCH',
        body: JSON.stringify({ revoked }),
      }
    ),

  // Update & Backup Center
  getUpdateCenterStatus: () =>
    request<{
      currentVersion: string;
      backups: SystemBackupRecord[];
      releases: PlatformReleaseRecord[];
    }>('/api/admin/updates/status'),

  createBackup: (label: string) =>
    request<{ backup: SystemBackupRecord }>('/api/admin/updates/backups', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }).then((r) => r.backup),

  restoreBackup: (backupId: string) =>
    request<{ restored: boolean; version: string }>(
      `/api/admin/updates/backups/${encodeURIComponent(backupId)}/restore`,
      { method: 'POST' }
    ),

  downloadBackup: async (backupId: string) => {
    const headers = new Headers();
    const token = getStoredToken();
    const pinToken = getStoredAdminPinToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (pinToken) headers.set('x-admin-pin-token', pinToken);
    const response = await fetch(`/api/admin/updates/backups/${encodeURIComponent(backupId)}/download`, {
      credentials: 'include',
      headers,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({})) as { error?: string; pinRequired?: boolean };
      if (response.status === 403 && payload.pinRequired) setStoredAdminPinToken(null);
      throw new ApiError(payload.error || `Backup download failed (${response.status})`, response.status, Boolean(payload.pinRequired));
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aloms-lms-backup-${backupId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  signUpdatePackage: (payload: {
    version: string;
    changelog: string;
    payload: {
      siteSettingsPatch?: Record<string, unknown>;
      noticesToAdd?: unknown[];
      couponsToUpsert?: unknown[];
    };
    simulateFailure?: boolean;
  }) =>
    request<{ manifest: Record<string, unknown> }>('/api/admin/updates/sign-package', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.manifest),

  verifyUpdatePackage: (manifest: unknown) =>
    request<{ valid: boolean; reason?: string; sha256?: string }>('/api/admin/updates/verify', {
      method: 'POST',
      body: JSON.stringify(manifest),
    }),

  applyUpdatePackage: (manifest: unknown) =>
    request<{
      releaseId: string;
      backupId: string;
      status: 'applied' | 'failed';
      version?: string;
      newVersion?: string;
      errorMessage?: string;
    }>('/api/admin/updates/apply', {
      method: 'POST',
      body: JSON.stringify(manifest),
    }),

  rollbackRelease: (releaseId: string) =>
    request<{ rolledBack: boolean; restoredVersion: string }>(
      `/api/admin/updates/${encodeURIComponent(releaseId)}/rollback`,
      { method: 'POST' }
    ),

  downloadSourceZip: async () => {
    const headers = new Headers();
    const token = getStoredToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const pinToken = getStoredAdminPinToken();
    if (pinToken) headers.set('x-admin-pin-token', pinToken);
    const res = await fetch('/api/admin/updates/source-zip', {
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      let msg = `Download failed (${res.status})`;
      try {
        const json = (await res.json()) as { error?: string };
        if (json.error) msg = json.error;
      } catch {
        // ignore
      }
      throw new ApiError(msg, res.status);
    }
    return res.blob();
  },

  // Admin Addon Manager registry and provider configuration (credentials are write-only).
  getAdminAddons: () =>
    request<{ addons: Array<{
      addonId: string;
      lifecycleState: 'installed' | 'configured' | 'tested' | 'enabled' | 'degraded' | 'disabled';
      testStatus: string;
      lastTestAt: string | null;
      safeErrorSummary: string;
      installedAt: string;
      updatedAt: string;
      updatedBy: string;
      configured: boolean;
      secretPresent: boolean;
      providerId: string | null;
      endpoint: string | null;
    }> }>('/api/admin/addons'),

  updateAdminAddonLifecycle: (addonId: string, lifecycleState: 'installed' | 'configured' | 'tested' | 'enabled' | 'degraded' | 'disabled', reason?: string) =>
    request<{ ok: boolean; addonId: string; lifecycleState: string }>(
      `/api/admin/addons/${encodeURIComponent(addonId)}/lifecycle`,
      { method: 'PATCH', body: JSON.stringify({ lifecycleState, reason }) }
    ),

  saveAdminAddonProviderConfig: (addonId: string, config: { providerId: 'livekit'; endpoint: string; apiKey: string; apiSecret: string }) =>
    request<{ ok: boolean; addonId: string; providerId: string; secretPresent: boolean }>(
      `/api/admin/addons/${encodeURIComponent(addonId)}/provider-config`,
      { method: 'PUT', body: JSON.stringify(config) }
    ),

  testAdminAddonProviderConnection: (addonId: string) =>
    request<{ ok: boolean; message: string; checkedAt: string }>(
      `/api/admin/addons/${encodeURIComponent(addonId)}/test-connection`,
      { method: 'POST' }
    ),

  getAdminAddonAudit: (addonId: string) =>
    request<{ events: Array<{
      id: string; actorUid: string; action: string; outcome: string;
      details: Record<string, string | number | boolean>; createdAt: string;
    }> }>(`/api/admin/addons/${encodeURIComponent(addonId)}/audit`),

  // Study Coach
  askStudyCoach: (prompt: string, lang: 'bn' | 'en') =>
    request<{ answer: string; mode: string; recommendedCourseIds: string[] }>(
      '/api/study-coach',
      {
        method: 'POST',
        body: JSON.stringify({ prompt, lang }),
      }
    ),
};
