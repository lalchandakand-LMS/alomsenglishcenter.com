import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { SEED_SITE_SETTINGS } from '../../src/data/seedCatalog.js';
import type { Course, Lesson, LessonSummary, LiveClass, SiteSettings } from '../../src/types/lms.js';
import { calculateServerCheckout } from '../services/pricing.js';

export const catalogRouter = Router();

export function mapCourseRow(row: Record<string, unknown>): Course {
  let syllabus: LessonSummary[] = [];
  if (row.syllabus_json) {
    try {
      syllabus = JSON.parse(String(row.syllabus_json)) as LessonSummary[];
    } catch {
      syllabus = [];
    }
  }
  const rawMode = String(row.delivery_mode || 'online').toLowerCase();
  const deliveryMode: Course['deliveryMode'] =
    rawMode === 'offline' || rawMode === 'hybrid' ? rawMode : 'online';
  return {
    id: String(row.id),
    title: String(row.title),
    titleBn: row.title_bn ? String(row.title_bn) : '',
    subtitle: String(row.subtitle),
    subtitleBn: row.subtitle_bn ? String(row.subtitle_bn) : '',
    category: String(row.category),
    level: String(row.level) as Course['level'],
    deliveryMode,
    instructorName: String(row.instructor_name),
    instructorId: row.instructor_id ? String(row.instructor_id) : '',
    branchId: row.branch_id ? String(row.branch_id) : '',
    priceBdt: Number(row.price_bdt ?? 0),
    originalPriceBdt: Number(row.original_price_bdt ?? 0),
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
  const rawPlatform = String(row.platform || 'Zoom');
  const platform: LiveClass['platform'] =
    rawPlatform === 'Google Meet' || rawPlatform === 'YouTube Live' || rawPlatform === 'Live Studio'
      ? rawPlatform
      : 'Zoom';
  const rawStatus = String(row.status || '').toLowerCase();
  const status: LiveClass['status'] =
    rawStatus === 'live' || rawStatus === 'completed' || rawStatus === 'scheduled'
      ? rawStatus
      : Number(row.active ?? 1) === 1
        ? 'scheduled'
        : 'completed';
  return {
    id: String(row.id),
    courseId: row.course_id ? String(row.course_id) : '',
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
    platform,
    status,
    active: Number(row.active ?? 1) === 1,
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
        themeColors: {
          ...SEED_SITE_SETTINGS.themeColors!,
          ...(parsed.themeColors || {}),
        },
        securitySettings: {
          ...SEED_SITE_SETTINGS.securitySettings!,
          ...(parsed.securitySettings || {}),
        },
        landingHeroConfig: {
          ...SEED_SITE_SETTINGS.landingHeroConfig!,
          ...(parsed.landingHeroConfig || {}),
        },
        landingMeritHeading: {
          ...SEED_SITE_SETTINGS.landingMeritHeading!,
          ...(parsed.landingMeritHeading || {}),
        },
        academicTimelines: {
          hsc: parsed.academicTimelines?.hsc?.length
            ? parsed.academicTimelines.hsc
            : SEED_SITE_SETTINGS.academicTimelines!.hsc,
          ssc: parsed.academicTimelines?.ssc?.length
            ? parsed.academicTimelines.ssc
            : SEED_SITE_SETTINGS.academicTimelines!.ssc,
        },
        landingFeatureCards:
          Array.isArray(parsed.landingFeatureCards) && parsed.landingFeatureCards.length > 0
            ? parsed.landingFeatureCards
            : SEED_SITE_SETTINGS.landingFeatureCards,
        landingMeritGallery:
          Array.isArray(parsed.landingMeritGallery) && parsed.landingMeritGallery.length > 0
            ? parsed.landingMeritGallery
            : SEED_SITE_SETTINGS.landingMeritGallery,
        storePromoSlides:
          Array.isArray(parsed.storePromoSlides) && parsed.storePromoSlides.length > 0
            ? parsed.storePromoSlides
            : SEED_SITE_SETTINGS.storePromoSlides,
        footerConfig: {
          ...SEED_SITE_SETTINGS.footerConfig!,
          ...(parsed.footerConfig || {}),
          socialLinks: {
            ...SEED_SITE_SETTINGS.footerConfig!.socialLinks,
            ...(parsed.footerConfig?.socialLinks || {}),
          },
          companyLinks: Array.isArray(parsed.footerConfig?.companyLinks)
            ? parsed.footerConfig.companyLinks
            : SEED_SITE_SETTINGS.footerConfig!.companyLinks,
          othersLinks: Array.isArray(parsed.footerConfig?.othersLinks)
            ? parsed.footerConfig.othersLinks
            : SEED_SITE_SETTINGS.footerConfig!.othersLinks,
        },
        sectionCopy: {
          ...SEED_SITE_SETTINGS.sectionCopy!,
          ...(parsed.sectionCopy || {}),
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

    const lessonRows = await db.all<Record<string, unknown>>(
      'SELECT id, course_id, title, module_title, order_index, duration_minutes, is_free_preview, video_url, quiz_json FROM lessons ORDER BY order_index ASC'
    );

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
      },
    };

    const lessonSummariesByCourse: Record<string, LessonSummary[]> = {};
    for (const lr of lessonRows) {
      const cid = String(lr.course_id);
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

    const courses = courseRows.map((r) => {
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
      liveClasses: liveRows.map(mapLiveClassRow),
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
    if (req.user && !isPrivileged) {
      const enr = await db.get<{ status: string }>(
        "SELECT status FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed')",
        [req.user.uid, courseId]
      );
      isEnrolled = Boolean(enr);
    }

    const rows = await db.all<Record<string, unknown>>(
      'SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC',
      [courseId]
    );

    const lessons: Lesson[] = rows.map((r) => {
      const freePreview = Number(r.is_free_preview ?? 0) === 1;
      const canAccess = isPrivileged || isEnrolled || freePreview;
      let quizQuestions: Lesson['quizQuestions'] = [];
      if (canAccess && r.quiz_json) {
        try {
          quizQuestions = JSON.parse(String(r.quiz_json));
        } catch {
          quizQuestions = [];
        }
      }
      const hasQuiz = Array.isArray(quizQuestions) && quizQuestions.length > 0;

      return {
        id: String(r.id),
        courseId: String(r.course_id),
        title: String(r.title),
        moduleTitle: String(r.module_title || 'Module 1'),
        orderIndex: Number(r.order_index ?? 1),
        type: hasQuiz ? 'quiz' : 'video',
        durationMinutes: Number(r.duration_minutes ?? 10),
        isFreePreview: freePreview,
        videoUrl: canAccess ? String(r.video_url || '') : '',
        notesMarkdown: canAccess ? String(r.lecture_notes || '') : '',
        lectureNotes: canAccess ? String(r.lecture_notes || '') : '',
        quizQuestions: canAccess ? quizQuestions : [],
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
      'SELECT * FROM certificates WHERE UPPER(cert_id) = ?',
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
        id: String(row.id),
        certId: String(row.cert_id),
        userId: String(row.user_id),
        studentName: String(row.student_name),
        courseId: String(row.course_id),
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

    const db = getDb();
    const now = new Date().toISOString();
    await db.run(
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

    res.status(201).json({
      booked: true,
      message: `Free trial class request received for ${name} (${branch}).`,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to submit trial request.',
    });
  }
});
