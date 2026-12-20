import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { checkPersistentRateLimit, type AuthenticatedRequest } from '../middleware/auth.js';
import { SEED_SITE_SETTINGS } from '../../src/data/seedCatalog.js';
import type { Course, CourseBatch, Lesson, LessonSummary, LiveClass, SiteSettings } from '../../src/types/lms.js';
import { calculateServerCheckout } from '../services/pricing.js';

export const catalogRouter = Router();

function parseStringArray(value: unknown): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function mapCourseRow(row: Record<string, unknown>): Course {
  let syllabus: LessonSummary[] = [];
  if (row.syllabus_json) {
    try {
      syllabus = JSON.parse(String(row.syllabus_json)) as LessonSummary[];
    } catch {
      syllabus = [];
    }
  }
  return {
    id: String(row.id),
    title: String(row.title),
    titleBn: row.title_bn ? String(row.title_bn) : '',
    subtitle: String(row.subtitle),
    subtitleBn: row.subtitle_bn ? String(row.subtitle_bn) : '',
    description: row.description ? String(row.description) : '',
    learningOutcomes: parseStringArray(row.learning_outcomes_json),
    requirements: parseStringArray(row.requirements_json),
    targetAudience: parseStringArray(row.target_audience_json),
    seoTitle: row.seo_title ? String(row.seo_title) : '',
    seoDescription: row.seo_description ? String(row.seo_description) : '',
    category: String(row.category),
    level: String(row.level) as Course['level'],
    instructorName: String(row.instructor_name),
    instructorId: row.instructor_id ? String(row.instructor_id) : '',
    branchId: row.branch_id ? String(row.branch_id) : '',
    priceBdt: Number(row.price_bdt ?? 0),
    originalPriceBdt: Number(row.original_price_bdt ?? 0),
    stockQuantity: row.stock_quantity === null || row.stock_quantity === undefined ? null : Number(row.stock_quantity),
    lowStockThreshold: Number(row.low_stock_threshold ?? 5),
    durationLabel: row.duration_label ? String(row.duration_label) : '',
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : '',
    rating: Number(row.rating ?? 4.8),
    enrolledCount: Number(row.enrolled_count ?? 0),
    lessonCount: Number(row.lesson_count ?? 0),
    published: Number(row.published ?? 1) === 1,
    trashed: Number(row.trashed ?? 0) === 1,
    syllabusSummary: syllabus,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

export function mapLiveClassRow(row: Record<string, unknown>): LiveClass {
  return {
    id: String(row.id),
    title: String(row.title),
    instructorName: String(row.instructor_name),
    instructorId: row.instructor_id ? String(row.instructor_id) : '',
    track: String(row.track),
    branchId: row.branch_id ? String(row.branch_id) : '',
    branchName: row.branch_name ? String(row.branch_name) : '',
    scheduledAtLabel: String(row.scheduled_at_label),
    scheduledIso: String(row.scheduled_iso),
    durationMinutes: Number(row.duration_minutes ?? 60),
    seatsTotal: Number(row.seats_total ?? 150),
    seatsBooked: Number(row.seats_booked ?? 0),
    meetingLink: String(row.meeting_link),
    active: Number(row.active ?? 1) === 1,
    courseId: row.course_id ? String(row.course_id) : '',
    batchId: row.batch_id ? String(row.batch_id) : '',
    classMode: String(row.class_mode || 'external') === 'livekit' ? 'livekit' : String(row.class_mode || 'external') === 'p2p' ? 'p2p' : 'external',
  };
}

export async function getSiteSettings(db = getDb()): Promise<SiteSettings> {
  const row = await db.get<Record<string, unknown>>(
    "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
  );
  if (row?.setting_json) {
    try {
      const parsed = JSON.parse(String(row.setting_json)) as SiteSettings;
      return {
        ...SEED_SITE_SETTINGS,
        ...parsed,
        carouselSettings: {
          ...SEED_SITE_SETTINGS.carouselSettings,
          ...(parsed.carouselSettings || {}),
        },
        photoStoryCarousel: {
          ...SEED_SITE_SETTINGS.photoStoryCarousel!,
          ...(parsed.photoStoryCarousel || {}),
          images: Array.isArray(parsed.photoStoryCarousel?.images)
            ? parsed.photoStoryCarousel.images
            : SEED_SITE_SETTINGS.photoStoryCarousel!.images,
        },
        securitySettings: {
          ...SEED_SITE_SETTINGS.securitySettings!,
          ...(parsed.securitySettings || {}),
        },
      };
    } catch {
      return SEED_SITE_SETTINGS;
    }
  }
  return SEED_SITE_SETTINGS;
}

catalogRouter.get('/bootstrap', async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const isStaff =
      req.user?.role === 'admin' ||
      req.user?.role === 'teacher';

    const courseRows = isStaff
      ? await db.all<Record<string, unknown>>('SELECT * FROM courses ORDER BY created_at DESC')
      : await db.all<Record<string, unknown>>(
          'SELECT * FROM courses WHERE published = 1 AND trashed = 0 ORDER BY enrolled_count DESC'
        );

    const liveRows = await db.all<Record<string, unknown>>(
      'SELECT * FROM live_classes WHERE active = 1 ORDER BY scheduled_iso ASC'
    );

    // Only expose active batches belonging to currently published public courses.
    const courseBatchRows = await db.all<Record<string, unknown>>(
      'SELECT cb.id, cb.course_id, cb.name, cb.starts_at, cb.ends_at, cb.active, cb.created_at FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.active = 1 AND c.published = 1 AND c.trashed = 0 ORDER BY cb.starts_at ASC, cb.created_at ASC'
    );
    const courseBatches: CourseBatch[] = courseBatchRows.map((row) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      name: String(row.name),
      startsAt: row.starts_at ? String(row.starts_at) : '',
      endsAt: row.ends_at ? String(row.ends_at) : '',
      active: Number(row.active ?? 1) === 1,
      createdAt: row.created_at ? String(row.created_at) : '',
    }));

    const lessonRows = await db.all<Record<string, unknown>>(
      'SELECT id, course_id, batch_id, title, module_title, order_index, duration_minutes, is_free_preview, is_published, video_url, quiz_json FROM lessons WHERE is_published = 1 ORDER BY order_index ASC'
    );
    const studentBatchesByCourse = new Map<string, Set<string>>();
    let activeBatchIds = new Set<string>();
    if (req.user?.role === 'student') {
      const enrollmentRows = await db.all<{ course_id: string; batch_id: string | null }>(
        "SELECT course_id, batch_id FROM enrollments WHERE user_id = ? AND status IN ('active', 'completed')",
        [req.user.uid]
      );
      for (const row of enrollmentRows) {
        if (!row.batch_id) continue;
        const courseId = String(row.course_id);
        const assigned = studentBatchesByCourse.get(courseId) || new Set<string>();
        assigned.add(String(row.batch_id));
        studentBatchesByCourse.set(courseId, assigned);
      }
      const activeBatchRows = await db.all<{ id: string }>(
        'SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.active = 1 AND c.published = 1 AND c.trashed = 0'
      );
      activeBatchIds = new Set(activeBatchRows.map((row) => String(row.id)));
    }

    const branchManagerRows = await db.all<Record<string, unknown>>(
      'SELECT id, name, branch_name, city, active FROM branch_managers ORDER BY name ASC'
    );

    const settings = await getSiteSettings(db);
    // Strip private admin contact/email metadata from public payload unless admin
    const safeSettings: SiteSettings = {
      ...settings,
      securitySettings: {
        hideAdminNavLink: Boolean(settings.securitySettings?.hideAdminNavLink),
        requirePinAndOtp: Boolean(settings.securitySettings?.requirePinAndOtp ?? true),
        adminContactEmail:
          req.user?.role === 'admin'
            ? settings.securitySettings?.adminContactEmail || settings.supportEmail
            : '',
        ...(req.user?.role === 'admin' && settings.securitySettings?.customAdminPath
          ? { customAdminPath: settings.securitySettings.customAdminPath }
          : {}),
      },
    };

    const lessonSummariesByCourse: Record<string, LessonSummary[]> = {};
    for (const lr of lessonRows) {
      const cid = String(lr.course_id);
      if (req.user?.role === 'student') {
        const assignedBatchIds = studentBatchesByCourse.get(cid) || new Set<string>();
        const lessonBatchId = lr.batch_id ? String(lr.batch_id) : null;
        if (lessonBatchId && (!assignedBatchIds.has(lessonBatchId) || !activeBatchIds.has(lessonBatchId))) continue;
      }
      if (!lessonSummariesByCourse[cid]) lessonSummariesByCourse[cid] = [];
      let hasQuiz = false;
      try {
        const parsedQuiz = JSON.parse(String(lr.quiz_json || '[]'));
        hasQuiz = Array.isArray(parsedQuiz) && parsedQuiz.length > 0;
      } catch {
        hasQuiz = false;
      }
      const lessonType: LessonSummary['type'] = hasQuiz
        ? 'quiz'
        : String(lr.video_url || '').trim()
          ? 'video'
          : 'reading';
      lessonSummariesByCourse[cid].push({
        id: String(lr.id),
        title: String(lr.title),
        moduleTitle: String(lr.module_title || 'Module 1'),
        orderIndex: Number(lr.order_index ?? 1),
        type: lessonType,
        durationMinutes: Number(lr.duration_minutes ?? 10),
        isFreePreview: Number(lr.is_free_preview ?? 0) === 1,
      });
    }

    const appSettings = settings.appSettings || {};
    const courses = (req.user?.role === 'student' && appSettings.courseCatalogEnabled === false ? [] : courseRows).map((r) => {
      const mapped = mapCourseRow(r);
      const summaries = lessonSummariesByCourse[mapped.id];
      if (summaries && summaries.length > 0 && (!mapped.syllabusSummary || mapped.syllabusSummary.length === 0)) {
        mapped.syllabusSummary = summaries;
      }
      return mapped;
    });

    const verRow = await db.get<Record<string, unknown>>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'platform_version'"
    );
    let platformVersion = '2.0.0';
    if (verRow?.setting_json) {
      try {
        platformVersion = (JSON.parse(String(verRow.setting_json)) as { version?: string }).version || '2.0.0';
      } catch {
        // ignore
      }
    }

    res.json({
      settings: safeSettings,
      courses,
      courseBatches: req.user?.role === 'student' && appSettings.courseCatalogEnabled === false ? [] : courseBatches,
      liveClasses: req.user?.role !== 'admin' && appSettings.liveClassesEnabled === false ? [] : liveRows
        .filter((row) => {
          if (req.user?.role !== 'student' || String(row.class_mode || 'external') !== 'p2p') return true;
          const courseId = String(row.course_id || '');
          const batchId = String(row.batch_id || '');
          return Boolean(
            courseId && batchId &&
            studentBatchesByCourse.get(courseId)?.has(batchId) &&
            activeBatchIds.has(batchId)
          );
        })
        .map(mapLiveClassRow),
      branchManagers: branchManagerRows.map((bm) => ({
        id: String(bm.id),
        name: String(bm.name),
        email: '',
        branchName: String(bm.branch_name),
        city: String(bm.city || 'Dhaka'),
        phone: '',
        active: Number(bm.active ?? 1) === 1,
      })),
      platformVersion,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load catalog.',
    });
  }
});

catalogRouter.get('/courses/:courseId/lessons', async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const { courseId } = req.params;
    const course = await db.get<Record<string, unknown>>(
      'SELECT * FROM courses WHERE id = ?',
      [courseId]
    );
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const isAdmin = req.user?.role === 'admin';
    const isAssignedTeacher =
      req.user?.role === 'teacher' &&
      String(course.instructor_id || '') === req.user.uid;
    const isPrivileged = Boolean(isAdmin || isAssignedTeacher);

    let isEnrolled = false;
    let enrolledBatchId: string | null = null;
    let enrolledBatchActive = false;
    if (req.user && !isPrivileged) {
      const enr = await db.get<{ status: string; batch_id: string | null }>(
        "SELECT status, batch_id FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed')",
        [req.user.uid, courseId]
      );
      isEnrolled = Boolean(enr);
      enrolledBatchId = enr?.batch_id ? String(enr.batch_id) : null;
      if (enrolledBatchId) {
        const batch = await db.get<{ active: number }>('SELECT active FROM course_batches WHERE id = ? AND course_id = ?', [enrolledBatchId, courseId]);
        enrolledBatchActive = Number(batch?.active ?? 0) === 1;
      }
    }

    const rows = await db.all<Record<string, unknown>>(
      isPrivileged
        ? 'SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC'
        : 'SELECT * FROM lessons WHERE course_id = ? AND is_published = 1 ORDER BY order_index ASC',
      [courseId]
    );

    // Learner quiz payloads intentionally omit answer keys, so this response DTO
    // is narrower than the internal Lesson authoring type.
    const lessons = rows.map((r) => {
      const freePreview = Number(r.is_free_preview ?? 0) === 1;
      const lessonBatchId = r.batch_id ? String(r.batch_id) : null;
      const canAccess = isPrivileged ||
        (isEnrolled && (!lessonBatchId || (lessonBatchId === enrolledBatchId && enrolledBatchActive))) ||
        (freePreview && !lessonBatchId);
      let quizQuestions: Lesson['quizQuestions'] = [];
      if (canAccess && r.quiz_json) {
        try {
          quizQuestions = JSON.parse(String(r.quiz_json));
        } catch {
          quizQuestions = [];
        }
      }
      const hasQuiz = Array.isArray(quizQuestions) && quizQuestions.length > 0;
      // Never expose answer keys or explanations before a learner submits the quiz.
      // Staff retain the full question payload for course authoring and review.
      const responseQuizQuestions = isPrivileged
        ? (quizQuestions || [])
        : (quizQuestions || []).map((question) => ({
            id: question.id,
            question: question.question,
            options: question.options,
          }));

      return {
        id: String(r.id),
        courseId: String(r.course_id),
        batchId: lessonBatchId,
        title: String(r.title),
        moduleTitle: String(r.module_title || 'Module 1'),
        orderIndex: Number(r.order_index ?? 1),
        type: hasQuiz ? 'quiz' : (String(r.video_url || '').trim() ? 'video' : 'reading'),
        durationMinutes: Number(r.duration_minutes ?? 10),
        isFreePreview: freePreview,
        videoUrl: canAccess ? String(r.video_url || '') : '',
        notesMarkdown: canAccess ? String(r.lecture_notes || '') : '',
        lectureNotes: canAccess ? String(r.lecture_notes || '') : '',
        attachmentUrl: canAccess ? String(r.attachment_url || '') : '',
        thumbnailUrl: String(r.thumbnail_url || ''),
        published: Number(r.is_published ?? 1) === 1,
        quizQuestions: canAccess ? responseQuizQuestions : [],
      };
    });

    res.json({ lessons, unlocked: isPrivileged || isEnrolled });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to fetch lessons.',
    });
  }
});

catalogRouter.post('/coupons/validate', async (req, res) => {
  try {
    const body = req.body as { courseId?: string; code?: string };
    const code = (body.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Promo code is required.' });
      return;
    }

    const db = getDb();
    if (body.courseId) {
      const quote = await calculateServerCheckout(body.courseId, code, db);
      if (!quote.couponCode) {
        res.status(404).json({ error: 'Invalid or expired promo code.' });
        return;
      }
      res.json({
        valid: true,
        code: quote.couponCode,
        discountPercent: quote.discountPercent,
        quote,
      });
      return;
    }

    const row = await db.get<Record<string, unknown>>(
      'SELECT code, discount_percent, active, expires_at FROM coupons WHERE UPPER(code) = ?',
      [code]
    );
    if (!row || Number(row.active ?? 0) !== 1) {
      res.status(404).json({ error: 'Invalid or inactive promo code.' });
      return;
    }
    const expiresAt = row.expires_at ? String(row.expires_at).trim() : '';
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      res.status(410).json({ error: 'This promo code has expired.' });
      return;
    }

    res.json({
      valid: true,
      code: String(row.code),
      discountPercent: Number(row.discount_percent ?? 0),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to validate coupon.',
    });
  }
});

catalogRouter.get('/certificates/verify/:certId', async (req, res) => {
  try {
    const certId = (req.params.certId || '').trim().toUpperCase();
    const db = getDb();
    const row = await db.get<Record<string, unknown>>(
      'SELECT cert_id, student_name, course_title, score_percent, issued_at_label, revoked FROM certificates WHERE UPPER(cert_id) = ?',
      [certId]
    );
    if (!row) {
      res.status(404).json({ valid: false, error: 'Certificate ID not found in registry.' });
      return;
    }
    const revoked = Number(row.revoked ?? 0) === 1;
    res.json({
      valid: !revoked,
      certificate: {
        certId: String(row.cert_id),
        studentName: String(row.student_name),
        courseTitle: String(row.course_title),
        scorePercent: Number(row.score_percent ?? 100),
        issuedAtLabel: String(row.issued_at_label),
        revoked,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to verify certificate.',
    });
  }
});

catalogRouter.post('/trials', async (req, res) => {
  try {
    const ipLimit = await checkPersistentRateLimit(`trial-ip:${req.ip || 'local'}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({ error: 'Too many trial booking requests. Please try again later.' });
      return;
    }
    const body = req.body as {
      name?: string;
      phone?: string;
      track?: string;
      branch?: string;
    };
    const name = (body.name || '').trim();
    const phone = (body.phone || '').trim();
    const track = (body.track || 'IELTS').trim();
    const branch = (body.branch || 'Uttara').trim();

    if (name.length < 2 || phone.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'Valid student name and phone number are required.' });
      return;
    }

    if (name.length > 120 || phone.length > 64 || track.length > 120 || branch.length > 120) {
      res.status(400).json({ error: 'Name, phone, course and branch details are too long.' });
      return;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const bookingId = `trial-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO trial_bookings (id, student_name, phone, track, branch, status, admin_note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [bookingId, name, phone, track, branch, 'pending', '', now, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          phone,
          'visitor',
          'free_trial_booking',
          `Free Trial Class booked: ${name} (${phone}) — Track: ${track}, Branch: ${branch}`,
          now,
        ]
      );
    });

    res.status(201).json({
      booked: true,
      bookingId,
      status: 'pending',
      message: `Free trial class request received for ${name} (${branch}).`,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to submit trial request.',
    });
  }
});
