import crypto from 'node:crypto';
import { ENV } from '../config/env.js';
import { getDb, runMigrations, type DatabaseAdapter } from './adapter.js';
import { hashSecret } from '../middleware/auth.js';
import { REAL_CHANNEL_COURSE_CATALOG } from '../../src/data/realChannelCatalog.js';
import {
  SEED_ACTIVITY_LOGS,
  SEED_ASSIGNMENTS,
  SEED_ATTENDANCE_RECORDS,
  SEED_BRANCH_MANAGERS,
  SEED_CERTIFICATES,
  SEED_COUPONS,
  SEED_COURSES,
  SEED_EXAMS,
  SEED_GUARDIAN_REPORTS,
  SEED_LESSONS_BY_COURSE,
  SEED_LIVE_CLASSES,
  SEED_PAYMENT_TRANSACTIONS,
  SEED_SITE_SETTINGS,
} from '../../src/data/seedCatalog.js';

export async function seedDatabase(options?: {
  db?: DatabaseAdapter;
  adminEmail?: string;
  adminPassword?: string;
  adminPin?: string;
  brandName?: string;
  includeSampleCatalog?: boolean;
}): Promise<{ seeded: boolean; adminEmail: string }> {
  const db = options?.db ?? getDb();
  await runMigrations(db);
  const now = new Date().toISOString();

  const includeCatalog = options?.includeSampleCatalog !== false;

  if (includeCatalog) {
    // 1. Branches
    for (let i = 0; i < (SEED_SITE_SETTINGS.campuses || []).length; i += 1) {
      const br = SEED_SITE_SETTINGS.campuses![i];
      await db.run(
        `INSERT INTO branches (id, name_bn, name_en, address_bn, address_en, city, phone, active, sort_order)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM branches WHERE id = ?)`,
        [br.id, br.nameBn, br.nameEn, br.addressBn, br.addressEn, br.city || 'Dhaka', br.phone || '', br.active === false ? 0 : 1, i + 1, br.id]
      );
    }

    // 2. Categories
    for (const cat of SEED_SITE_SETTINGS.categories || []) {
      await db.run(
        `INSERT INTO categories (id, name_bn, name_en, slug, description, badge, icon_name, sort_order, active)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM categories WHERE id = ?)`,
        [cat.id, cat.nameBn, cat.nameEn, cat.slug, '', cat.badge, cat.icon, cat.order, cat.active ? 1 : 0, cat.id]
      );
    }

    // 3. Courses & Lessons
    for (const c of SEED_COURSES) {
      await db.run(
        `INSERT INTO courses (id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name, instructor_id, branch_id, price_bdt, original_price_bdt, duration_label, thumbnail_url, rating, enrolled_count, lesson_count, published, trashed, syllabus_json, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM courses WHERE id = ?)`,
        [
          c.id, c.title, c.titleBn || '', c.subtitle, c.subtitleBn || '', c.category, c.level,
          c.instructorName, 'demo-teacher-1001', '', c.priceBdt, c.originalPriceBdt || 0, c.durationLabel || '',
          c.thumbnailUrl || '', c.rating || 4.8, c.enrolledCount || 0, c.lessonCount,
          c.published ? 1 : 0, 0, JSON.stringify(c.syllabusSummary || []), now, now, c.id,
        ]
      );

      const lessons = SEED_LESSONS_BY_COURSE[c.id] || [];
      for (const l of lessons) {
        await db.run(
          `INSERT INTO lessons (id, course_id, title, module_title, order_index, duration_minutes, video_url, lecture_notes, is_free_preview, quiz_json)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
           WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE id = ?)`,
          [
            l.id, c.id, l.title, l.moduleTitle || 'Module 1', l.orderIndex,
            l.durationMinutes || 10, l.videoUrl || '', l.notesMarkdown || l.lectureNotes || '',
            l.isFreePreview ? 1 : 0, JSON.stringify(l.quizQuestions || []), l.id,
          ]
        );
      }
    }

    // Replace placeholder sample courses with lessons verified on the official AEC YouTube channels.
    // The marker keeps repeated seed runs from overwriting later Admin edits.
    const channelCatalogSeeded = await db.get<{ setting_key: string }>(
      "SELECT setting_key FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'"
    );
    if (!channelCatalogSeeded) {
      for (const course of REAL_CHANNEL_COURSE_CATALOG) {
        const firstVideoId = course.lessons[0]?.videoId || '';
        await db.run(
          `UPDATE courses
           SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, category = ?, level = ?,
               instructor_name = ?, duration_label = ?, lesson_count = ?, published = ?,
               syllabus_json = '[]', thumbnail_url = ?, updated_at = ?
           WHERE id = ?`,
          [
            course.title, course.titleBn, course.subtitle, course.subtitleBn, course.category,
            course.level, course.instructorName, course.durationLabel, course.lessons.length,
            course.published ? 1 : 0,
            firstVideoId ? `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg` : '',
            now, course.courseId,
          ]
        );
        await db.run('UPDATE lessons SET is_published = 0 WHERE course_id = ?', [course.courseId]);
        for (const lesson of course.lessons) {
          const videoUrl = `https://www.youtube.com/watch?v=${lesson.videoId}`;
          const lessonParams = [
            lesson.title, lesson.moduleTitle, lesson.orderIndex, lesson.durationMinutes,
            videoUrl, lesson.id,
          ];
          await db.run(
            `UPDATE lessons
             SET title = ?, module_title = ?, order_index = ?, duration_minutes = ?, video_url = ?,
                 lecture_notes = '', is_free_preview = 0, quiz_json = '[]', is_published = 1, batch_id = NULL
             WHERE id = ?`,
            lessonParams
          );
          await db.run(
            `INSERT INTO lessons (
               id, course_id, title, module_title, order_index, duration_minutes, video_url,
               lecture_notes, is_free_preview, quiz_json, is_published, batch_id
             )
             SELECT ?, ?, ?, ?, ?, ?, ?, '', 0, '[]', 1, NULL
             WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE id = ?)`,
            [
              lesson.id, course.courseId, lesson.title, lesson.moduleTitle, lesson.orderIndex,
              lesson.durationMinutes, videoUrl, lesson.id,
            ]
          );
        }
      }

      // These demo-only tracks have no verified matching lessons in the supplied channels yet.
      await db.run(
        "UPDATE courses SET published = 0, syllabus_json = '[]', updated_at = ? WHERE id IN ('corporate-business-english', 'bcs-bank-job-english-prep')",
        [now]
      );
      await db.run(
        `INSERT INTO site_settings (setting_key, setting_json, updated_at)
         SELECT 'real_channel_catalog_seeded', ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded')`,
        [JSON.stringify({ catalogRevision: 'real-channel-catalog-v1', appliedAt: now, sourceChannels: ['@AlomsEnglishCenter', '@AlomsEnglishCenterbd'] }), now]
      );
    }

    // Keep demo-only tracks unpublished even if startup migrations have already
    // stamped the verified catalog marker before the sample seeder runs.
    await db.run(
      "UPDATE courses SET published = 0 WHERE id IN ('corporate-business-english', 'bcs-bank-job-english-prep')"
    );

    // 4. Live Classes
    for (const lc of SEED_LIVE_CLASSES) {
      await db.run(
        `INSERT INTO live_classes (id, title, instructor_name, instructor_id, track, branch_id, branch_name, scheduled_at_label, scheduled_iso, duration_minutes, seats_total, seats_booked, meeting_link, active, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM live_classes WHERE id = ?)`,
        [
          lc.id, lc.title, lc.instructorName, lc.instructorId || 'demo-teacher-1001', lc.track, lc.branchId || '', lc.branchName || '',
          lc.scheduledAtLabel, lc.scheduledIso, lc.durationMinutes, lc.seatsTotal, lc.seatsBooked,
          lc.meetingLink, lc.active ? 1 : 0, now, lc.id,
        ]
      );
    }

    // 5. Coupons
    for (const cpn of SEED_COUPONS) {
      await db.run(
        `INSERT INTO coupons (id, code, discount_percent, active, expires_at, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM coupons WHERE code = ?)`,
        [cpn.id, cpn.code, cpn.discountPercent, cpn.active ? 1 : 0, cpn.expiresAt || '', now, cpn.code]
      );
    }

    // 6. Exams & Questions
    for (const ex of SEED_EXAMS) {
      await db.run(
        `INSERT INTO exams (id, course_id, title, title_bn, description, duration_minutes, pass_mark_percent, active, created_by, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM exams WHERE id = ?)`,
        [
          ex.id, ex.courseId, ex.title, ex.titleBn || '', ex.description || '',
          ex.durationMinutes, ex.passMarkPercent, ex.active ? 1 : 0, 'teacher@alomsenglishcenter.com', now, ex.id,
        ]
      );
      for (const q of ex.questions || []) {
        await db.run(
          `INSERT INTO exam_questions (id, exam_id, prompt, options_json, correct_index, explanation, marks, order_index)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?
           WHERE NOT EXISTS (SELECT 1 FROM exam_questions WHERE id = ?)`,
          [q.id, ex.id, q.prompt, JSON.stringify(q.options), q.correctIndex, q.explanation || '', q.marks, q.orderIndex, q.id]
        );
      }
    }

    // 7. Assignments
    for (const asg of SEED_ASSIGNMENTS) {
      await db.run(
        `INSERT INTO assignments (id, course_id, title, instructions, due_date, max_marks, active, created_by, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM assignments WHERE id = ?)`,
        [asg.id, asg.courseId, asg.title, asg.instructions, asg.dueDate || '', asg.maxMarks, asg.active ? 1 : 0, 'teacher@alomsenglishcenter.com', now, asg.id]
      );
    }

    // 8. Certificates
    for (const cert of SEED_CERTIFICATES) {
      await db.run(
        `INSERT INTO certificates (id, cert_id, user_id, student_name, course_id, course_title, score_percent, issued_at_label, revoked)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM certificates WHERE cert_id = ?)`,
        [cert.id, cert.certId, cert.userId, cert.studentName, cert.courseId, cert.courseTitle, cert.scorePercent, cert.issuedAtLabel, cert.revoked ? 1 : 0, cert.certId]
      );
    }

    // 9. Branch Managers
    for (const bm of SEED_BRANCH_MANAGERS) {
      await db.run(
        `INSERT INTO branch_managers (id, name, email, branch_name, city, phone, active)
         SELECT ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM branch_managers WHERE email = ?)`,
        [bm.id, bm.name, bm.email, bm.branchName, bm.city || 'Dhaka', bm.phone, bm.active ? 1 : 0, bm.email]
      );
    }

    // 10. Guardian Reports, Attendance, Transactions, Logs
    for (const gr of SEED_GUARDIAN_REPORTS) {
      await db.run(
        `INSERT INTO guardian_reports (id, guardian_id, guardian_email, student_id, student_name, branch_name, report_period, attendance_percent, exam_average, summary_note, created_by, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM guardian_reports WHERE id = ?)`,
        [gr.id, '', gr.guardianEmail, '', gr.studentName, gr.branchName, gr.reportPeriod, gr.attendancePercent, gr.examAverage, gr.summaryNote, gr.createdBy, gr.createdAt, gr.id]
      );
    }

    for (const att of SEED_ATTENDANCE_RECORDS) {
      await db.run(
        `INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM attendance_records WHERE id = ?)`,
        [att.id, att.studentId || '', att.studentName, att.studentEmail || '', att.branchId || '', att.branchName || '', att.courseId || '', att.courseTitle, att.sessionDate, att.mode, att.status, att.recordedBy, att.createdAt, att.id]
      );
    }

    for (const tx of SEED_PAYMENT_TRANSACTIONS) {
      await db.run(
        `INSERT INTO payment_transactions (id, tx_id, user_id, student_name, student_email, student_phone, course_id, course_title, gateway, amount_bdt, original_price_bdt, coupon_code, discount_percent, status, verification_note, branch_id, created_at, verified_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM payment_transactions WHERE id = ?)`,
        [tx.id, tx.txId, tx.userId, tx.studentName, tx.studentEmail, tx.studentPhone || '', tx.courseId, tx.courseTitle, tx.gateway, tx.amountBdt, tx.originalPriceBdt || tx.amountBdt, tx.couponCode || '', tx.discountPercent || 0, tx.status, tx.verificationNote || '', tx.branchId || '', tx.createdAt, tx.verifiedAt || '', tx.id]
      );
    }

    for (const lg of SEED_ACTIVITY_LOGS) {
      await db.run(
        `INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM activity_logs WHERE id = ?)`,
        [lg.id, lg.actorEmail, lg.actorRole, lg.actionType, lg.summary, lg.createdAt, lg.id]
      );
    }
  }

  // Always seed Site Settings if missing
  const settingsObj = {
    ...SEED_SITE_SETTINGS,
    brandName: options?.brandName?.trim() || SEED_SITE_SETTINGS.brandName,
  };
  await db.run(
    `INSERT INTO site_settings (setting_key, setting_json, updated_at)
     SELECT 'main', ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key = 'main')`,
    [JSON.stringify(settingsObj), now]
  );

  await db.run(
    `INSERT INTO site_settings (setting_key, setting_json, updated_at)
     SELECT 'platform_version', ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key = 'platform_version')`,
    [JSON.stringify({ version: '2.0.0', updatedAt: now }), now]
  );

  // Normalize existing installations to the single Admin role before checking/creating the account.
  await db.run("UPDATE users SET role = 'admin' WHERE role = 'super_admin'");

  // Seed the unified Admin account if provided (via installer or CLI env)
  const adminEmail = (options?.adminEmail || ENV.adminInitialEmail).trim().toLowerCase();
  const existingAdmin = await db.get<{ uid: string }>(
    "SELECT uid FROM users WHERE role = 'admin' LIMIT 1"
  );

  if (!existingAdmin && options?.adminPassword) {
    const passHash = await hashSecret(options.adminPassword);
    const adminUid = `usr-admin-${crypto.randomBytes(4).toString('hex')}`;
    await db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [adminUid, adminUid, adminEmail, passHash, 'Alomgir Hossain (Admin)', '+8801700000000', 'admin', 'camp-uttara', now]
    );
  }

  if (options?.adminPin) {
    const pinHash = await hashSecret(options.adminPin);
    const existingPin = await db.get<{ secret_key: string }>(
      "SELECT secret_key FROM system_secrets WHERE secret_key = 'admin_pin'"
    );
    if (existingPin) {
      await db.run("UPDATE system_secrets SET secret_hash = ?, updated_at = ? WHERE secret_key = 'admin_pin'", [pinHash, now]);
    } else {
      await db.run("INSERT INTO system_secrets (secret_key, secret_hash, updated_at) VALUES ('admin_pin', ?, ?)", [pinHash, now]);
    }
  }

  // Also seed demo staff/student accounts ONLY if explicitly seeded during install or sample seed
  if (includeCatalog) {
    const sampleUsers = [
      {
        uid: 'demo-teacher-1001',
        email: 'teacher@alomsenglishcenter.com',
        name: 'Alomgir Hossain (Teacher)',
        role: 'teacher',
        branchId: 'camp-uttara',
        pass: options?.adminPassword || 'TeacherPass!2026',
      },
      {
        uid: 'demo-student-1001',
        email: 'rafi.student@alomsenglishcenter.com',
        name: 'Mahmudul Hasan Rafi',
        role: 'student',
        branchId: 'camp-uttara',
        pass: options?.adminPassword || 'StudentPass!2026',
      },
      {
        uid: 'demo-guardian-1001',
        email: 'farhana.guardian@alomsenglishcenter.com',
        name: 'Farhana Akter (Guardian)',
        role: 'guardian',
        branchId: 'camp-uttara',
        pass: options?.adminPassword || 'GuardianPass!2026',
      },
      {
        uid: 'demo-branch-uttara',
        email: 'uttara.manager@alomsenglishcenter.com',
        name: 'Tariqul Islam (Uttara Branch)',
        role: 'branch_manager',
        branchId: 'camp-uttara',
        pass: options?.adminPassword || 'BranchPass!2026',
      },
    ];

    for (const u of sampleUsers) {
      const exists = await db.get('SELECT uid FROM users WHERE email = ?', [u.email]);
      if (!exists) {
        const h = await hashSecret(u.pass);
        await db.run(
          'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
          [u.uid, u.uid, u.email, h, u.name, '+8801711000000', u.role, u.branchId, now]
        );
      }
    }

    // Ensure demo student is enrolled in IELTS course so exams/classroom work immediately
    await db.run(
      `INSERT INTO enrollments (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
       SELECT 'enr-demo-1001', 'demo-student-1001', 'ielts-band-8-mastery', ?, '["ielts-l1"]', '{"ielts-l4":100}', 50, 'bkash', 'BKA9X72P10', 1960, 'ALOM20', 'active'
       WHERE NOT EXISTS (SELECT 1 FROM enrollments WHERE user_id = 'demo-student-1001' AND course_id = 'ielts-band-8-mastery')`,
      [now]
    );
  }

  return { seeded: true, adminEmail };
}
