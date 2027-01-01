import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations, type DatabaseAdapter } from '../server/db/adapter.js';
import { seedDatabase } from '../server/db/seed.js';

test('schema migrations are recorded once and do not replay legacy data updates', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const otpTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'email_verification_codes'"
    );
    const rateLimitTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_rate_limits'"
    );
    const oauthTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'oauth_identities'"
    );
    assert.equal(otpTable?.name, 'email_verification_codes');
    assert.equal(rateLimitTable?.name, 'auth_rate_limits');
    assert.equal(oauthTable?.name, 'oauth_identities');
    const employeeProfileTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'employee_profiles'"
    );
    const employeePermissionsTable = await db.get<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'employee_permissions'"
    );
    assert.equal(employeeProfileTable?.name, 'employee_profiles');
    assert.equal(employeePermissionsTable?.name, 'employee_permissions');
    const supportTicketsTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'support_tickets'");
    const supportMessagesTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'support_ticket_messages'");
    assert.equal(supportTicketsTable?.name, 'support_tickets');
    assert.equal(supportMessagesTable?.name, 'support_ticket_messages');
    const trialBookingsTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'trial_bookings'");
    assert.equal(trialBookingsTable?.name, 'trial_bookings');
    const branchRoutinesTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'branch_class_routines'");
    assert.equal(branchRoutinesTable?.name, 'branch_class_routines');
    const reminderDeliveriesTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'live_class_reminder_deliveries'");
    assert.equal(reminderDeliveriesTable?.name, 'live_class_reminder_deliveries');
    const userNotificationsTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user_notifications'");
    assert.equal(userNotificationsTable?.name, 'user_notifications');
    const branchRoomsTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'branch_rooms'");
    assert.equal(branchRoomsTable?.name, 'branch_rooms');
    const refundLedgerTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'payment_refunds'");
    assert.equal(refundLedgerTable?.name, 'payment_refunds');
    const refundColumns = await db.all<{ name: string }>("PRAGMA table_info(payment_refunds)");
    assert.ok(refundColumns.some((column) => column.name === 'payout_reference'));
    const refundMigration = await db.get<{ migration_id: string }>("SELECT migration_id FROM schema_migrations WHERE migration_id = '048_refund_payout_reference.sql'");
    assert.equal(refundMigration?.migration_id, '048_refund_payout_reference.sql');
    const websiteChatConversations = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'website_chat_conversations'");
    const websiteChatMessages = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'website_chat_messages'");
    const consentAuditTable = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'communication_consent_audit'");
    assert.equal(consentAuditTable?.name, 'communication_consent_audit');
    assert.equal(websiteChatConversations?.name, 'website_chat_conversations');
    assert.equal(websiteChatMessages?.name, 'website_chat_messages');
    const academicExamColumns = await db.all<{ name: string }>('PRAGMA table_info(exams)');
    const academicExamColumnNames = new Set(academicExamColumns.map((column) => column.name));
    assert.ok(academicExamColumnNames.has('exam_type'));
    assert.ok(academicExamColumnNames.has('module_number'));
    assert.ok(academicExamColumnNames.has('topic_name'));
    assert.ok(academicExamColumnNames.has('source_label'));
    const questionBank = await db.get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'question_bank'");
    assert.equal(questionBank?.name, 'question_bank');
    const first = await db.all<{ migration_id: string }>(
      'SELECT migration_id FROM schema_migrations ORDER BY migration_id'
    );
    assert.deepEqual(
      first.map((row) => row.migration_id),
      [
        '001_initial.sql',
        '002_attendance_dedup_keys.sql',
        '003_assign_seed_courses_to_teacher.sql',
        '004_security_and_completeness.sql',
        '005_course_batches.sql',
        '006_real_channel_course_content.sql',
        '007_reapply_real_channel_course_content.sql',
        '008_force_legacy_channel_course_content.sql',
        '009_stamp_real_channel_catalog_revision.sql',
        '010_publish_verified_job_english_course.sql',
        '011_admission_applications.sql',
        '012_teacher_verification.sql',
        '013_course_details_and_seo.sql',
        '014_lesson_linked_assignments.sql',
        '015_store_inventory.sql',
        '016_email_verification_codes.sql',
        '017_auth_rate_limits.sql',
        '018_live_class_batch_and_mode.sql',
        '019_live_classroom_signaling.sql',
        '020_live_classroom_student_lock.sql',
        '021_reserved.sql',
        '022_password_reset_codes.sql',
        '023_oauth_identities.sql',
        '024_public_page_views.sql',
        '025_employee_management.sql',
        '026_addon_manager.sql',
        '027_support_tickets.sql',
        '028_single_admin_guard.sql',
        '029_trial_bookings.sql',
        '030_attendance_workflow_fields.sql',
        '031_branch_class_routines.sql',
        '032_live_class_reminder_deliveries.sql',
        '033_user_notifications.sql',
        '034_branch_rooms.sql',
        '035_payment_refund_ledger.sql',
        '036_communication_campaigns.sql',
        '037_student_fee_ledger.sql',
        '038_communication_consents.sql',
        '039_payment_reference_claims.sql',
        '040_manual_fee_reference_claims.sql',
        '041_website_live_chat.sql',
        '042_website_chat_ai_responder.sql',
        '043_communication_consent_audit.sql',
        '044_immutable_communication_consent_audit.sql',
        '045_academic_exam_classification.sql',
        '046_question_bank.sql',
        '047_communication_audience_filter_capacity.sql',
        '048_refund_payout_reference.sql',
      ]
    );

    await db.run(
      `INSERT INTO courses (
        id, title, subtitle, category, level, instructor_name, instructor_id,
        price_bdt, lesson_count, syllabus_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['migration-test-course', 'Migration Test', '', 'test', 'beginner', 'Alomgir Hossain', '', 0, 0, '[]', 'now', 'now']
    );
    await db.run(
      `INSERT INTO live_classes (
        id, title, instructor_name, track, scheduled_at_label, scheduled_iso,
        meeting_link, created_at, instructor_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['migration-test-live', 'Migration Test Live', 'Alomgir Hossain', 'test', 'today', '2026-12-03', '', 'now', '']
    );

    await runMigrations(db);
    const course = await db.get<{ instructor_id: string }>(
      'SELECT instructor_id FROM courses WHERE id = ?',
      ['migration-test-course']
    );
    const liveClass = await db.get<{
      instructor_id: string;
      course_id: string | null;
      batch_id: string | null;
      class_mode: string;
    }>(
      'SELECT instructor_id, course_id, batch_id, class_mode FROM live_classes WHERE id = ?',
      ['migration-test-live']
    );
    assert.equal(course?.instructor_id, '');
    assert.equal(liveClass?.instructor_id, '');
    assert.equal(liveClass?.course_id, null);
    assert.equal(liveClass?.batch_id, null);
    assert.equal(liveClass?.class_mode, 'external');
    const aiSettings = await db.get<{ enabled: number }>('SELECT enabled FROM website_chat_ai_settings WHERE id = 1');
    assert.equal(aiSettings?.enabled, 0);
    await db.get('SELECT ai_paused, ai_consent, ai_consent_at FROM website_chat_conversations LIMIT 1');
    await db.get('SELECT reply_to_message_id FROM website_chat_messages LIMIT 1');

    const second = await db.all<{ migration_id: string }>(
      'SELECT migration_id FROM schema_migrations ORDER BY migration_id'
    );
    assert.deepEqual(second, first);
  } finally {
    await db.close();
  }
});


test('database enforces at most one Admin identity for inserts and role changes', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const insertUser = async (uid: string, role: string) => db.run(
      'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
      [uid, uid, uid + '@example.test', 'test-hash', uid, '', role, '', 'now']
    );
    await insertUser('single-admin-a', 'admin');
    await insertUser('single-admin-b', 'student');

    await assert.rejects(
      () => insertUser('single-admin-duplicate', 'admin'),
      /UNIQUE constraint failed/i,
      'a second Admin row must be rejected by SQLite itself'
    );
    await assert.rejects(
      () => insertUser('single-legacy-super-admin', 'super_admin'),
      /UNIQUE constraint failed/i,
      'legacy super_admin must share the same single-Admin slot'
    );
    await assert.rejects(
      () => db.run("UPDATE users SET role = 'admin' WHERE uid = ?", ['single-admin-b']),
      /UNIQUE constraint failed/i,
      'a direct role promotion must not bypass the database guard'
    );

    await db.run("UPDATE users SET role = 'student' WHERE uid = ?", ['single-admin-a']);
    await db.run("UPDATE users SET role = 'admin' WHERE uid = ?", ['single-admin-b']);
    await assert.rejects(
      () => db.run("UPDATE users SET role = 'super_admin' WHERE uid = ?", ['single-admin-a']),
      /UNIQUE constraint failed/i,
      'role updates to the legacy Admin alias must also be rejected'
    );
    const admins = await db.get<{ total: number }>(
      "SELECT COUNT(*) AS total FROM users WHERE role IN ('admin', 'super_admin')"
    );
    assert.equal(Number(admins?.total), 1);
  } finally {
    await db.close();
  }
});

test('fresh sample seeding installs verified channel lessons once and preserves later Admin edits', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await seedDatabase({ db, includeSampleCatalog: true });

    const course = await db.get<{ title: string; lesson_count: number; thumbnail_url: string }>(
      'SELECT title, lesson_count, thumbnail_url FROM courses WHERE id = ?',
      ['hsc-ssc-english-a-plus']
    );
    assert.equal(course?.title, 'SSC & HSC English Board Preparation');
    assert.equal(Number(course?.lesson_count), 13);
    assert.match(course?.thumbnail_url || '', /i\.ytimg\.com\/vi\//);

    const lessons = await db.all<{
      video_url: string;
      is_free_preview: number;
      is_published: number;
    }>(
      'SELECT video_url, is_free_preview, is_published FROM lessons WHERE course_id = ? AND is_published = 1',
      ['hsc-ssc-english-a-plus']
    );
    assert.equal(lessons.length, 13);
    assert.ok(lessons.every((lesson) => lesson.video_url.includes('youtube.com/watch?v=')));
    assert.ok(lessons.every((lesson) => Number(lesson.is_free_preview) === 0));

    const hiddenCourse = await db.get<{ published: number }>(
      'SELECT published FROM courses WHERE id = ?',
      ['corporate-business-english']
    );
    assert.equal(Number(hiddenCourse?.published), 0);

    const jobCourse = await db.get<{ title: string; price_bdt: number; lesson_count: number; published: number }>(
      'SELECT title, price_bdt, lesson_count, published FROM courses WHERE id = ?',
      ['bcs-bank-job-english-prep']
    );
    assert.equal(jobCourse?.title, 'Competitive English: Grammar & Vocabulary for Admission and Jobs');
    assert.equal(Number(jobCourse?.price_bdt), 0);
    assert.equal(Number(jobCourse?.lesson_count), 5);
    assert.equal(Number(jobCourse?.published), 1);

    const jobLessons = await db.all<{ video_url: string; is_published: number }>(
      'SELECT video_url, is_published FROM lessons WHERE course_id = ? AND is_published = 1',
      ['bcs-bank-job-english-prep']
    );
    assert.equal(jobLessons.length, 5);
    assert.ok(jobLessons.every((lesson) => lesson.video_url.includes('youtube.com/watch?v=')));

    const catalogMarker = await db.get<{ setting_json: string }>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'"
    );
    assert.equal(
      JSON.parse(String(catalogMarker?.setting_json || '{}')).catalogRevision,
      'real-channel-catalog-v2'
    );

    await db.run("UPDATE courses SET title = 'Admin custom course title' WHERE id = ?", [
      'hsc-ssc-english-a-plus',
    ]);
    await seedDatabase({ db, includeSampleCatalog: true });
    const afterReseed = await db.get<{ title: string }>(
      'SELECT title FROM courses WHERE id = ?',
      ['hsc-ssc-english-a-plus']
    );
    assert.equal(afterReseed?.title, 'Admin custom course title');
  } finally {
    await db.close();
  }
});

test('each database adapter receives its own migration run', async () => {
  const first = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  const second = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(first);
    await runMigrations(second);
    const [a, b] = await Promise.all([
      first.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations'),
      second.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations'),
    ]);
    assert.equal(Number(a?.count), 48);
    assert.equal(Number(b?.count), 48);
  } finally {
    await first.close();
    await second.close();
  }
});


test('legacy schema with missing additive lesson columns is repaired without replaying migrations', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    // Simulate the older schema before the payout-reference migration was applied.
    await db.exec('ALTER TABLE payment_refunds DROP COLUMN payout_reference');
    await db.run(
      'INSERT INTO lessons (id, course_id, title) VALUES (?, ?, ?)',
      ['legacy-lesson', 'legacy-course', 'Existing lesson']
    );

    // Simulate a pre-ledger production schema whose three additive lesson columns
    // were never installed, while all core tables and other required columns exist.
    // Keep the website chat AI fields in place to verify compatibility repair is idempotent on replay.
    await db.exec('ALTER TABLE attendance_records DROP COLUMN teacher_id');
    await db.exec('ALTER TABLE attendance_records DROP COLUMN teacher_name');
    await db.exec('ALTER TABLE attendance_records DROP COLUMN notes');
    await db.exec('DELETE FROM schema_migrations');
    await db.exec('ALTER TABLE courses DROP COLUMN description');
    await db.exec('ALTER TABLE courses DROP COLUMN learning_outcomes_json');
    await db.exec('ALTER TABLE courses DROP COLUMN requirements_json');
    await db.exec('ALTER TABLE courses DROP COLUMN target_audience_json');
    await db.exec('ALTER TABLE courses DROP COLUMN seo_title');
    await db.exec('ALTER TABLE courses DROP COLUMN seo_description');
    await db.exec('ALTER TABLE assignments DROP COLUMN lesson_id');
    await db.exec('ALTER TABLE lessons DROP COLUMN attachment_url');
    await db.exec('ALTER TABLE lessons DROP COLUMN thumbnail_url');
    await db.exec('ALTER TABLE lessons DROP COLUMN is_published');

    // Use a fresh adapter identity to simulate a process restart; the migration
    // runner intentionally memoizes each adapter's first execution.
    const legacyDb = new Proxy(db, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as DatabaseAdapter;
    await runMigrations(legacyDb);

    const lesson = await legacyDb.get<{
      title: string;
      attachment_url: string | null;
      thumbnail_url: string;
      is_published: number;
    }>(
      'SELECT title, attachment_url, thumbnail_url, is_published FROM lessons WHERE id = ?',
      ['legacy-lesson']
    );
    assert.equal(lesson?.title, 'Existing lesson');
    assert.equal(lesson?.attachment_url, '');
    assert.equal(lesson?.thumbnail_url, '');
    assert.equal(Number(lesson?.is_published), 1);

    const courseColumns = await legacyDb.all<{ name: string }>('PRAGMA table_info(courses)');
    const courseColumnNames = new Set(courseColumns.map((column) => column.name));
    for (const column of ['description', 'learning_outcomes_json', 'requirements_json', 'target_audience_json', 'seo_title', 'seo_description']) {
      assert.ok(courseColumnNames.has(column), `legacy courses table should contain ${column}`);
    }
    const assignmentColumns = await legacyDb.all<{ name: string }>('PRAGMA table_info(assignments)');
    assert.ok(assignmentColumns.some((column) => column.name === 'lesson_id'));

    const migrations = await legacyDb.all<{ migration_id: string }>(
      'SELECT migration_id FROM schema_migrations ORDER BY migration_id'
    );
    assert.equal(migrations.length, 48);
  } finally {
    await db.close();
  }
});

test('migration 009 repairs a legacy catalog marker when migration 008 was already recorded', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await seedDatabase({ db, includeSampleCatalog: true });
    await db.run(
      "UPDATE site_settings SET setting_json = ? WHERE setting_key = 'real_channel_catalog_seeded'",
      [JSON.stringify({ appliedBy: '008_force_legacy_channel_course_content' })]
    );
    await db.run(
      "DELETE FROM schema_migrations WHERE migration_id = '009_stamp_real_channel_catalog_revision.sql'"
    );

    // A new adapter identity represents a process restart, so the new migration is evaluated again.
    const legacyDb = new Proxy(db, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as DatabaseAdapter;
    await runMigrations(legacyDb);

    const marker = await legacyDb.get<{ setting_json: string }>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'"
    );
    assert.equal(
      JSON.parse(String(marker?.setting_json || '{}')).catalogRevision,
      'real-channel-catalog-v2'
    );
    const migration = await legacyDb.get<{ migration_id: string }>(
      "SELECT migration_id FROM schema_migrations WHERE migration_id = '009_stamp_real_channel_catalog_revision.sql'"
    );
    assert.equal(migration?.migration_id, '009_stamp_real_channel_catalog_revision.sql');
  } finally {
    await db.close();
  }
});


test('production migration repair restores a missing verified course after catalog migrations were recorded', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const targetCourseId = 'varsity-admission-english-ka-kha';
    await db.run('DELETE FROM lessons WHERE course_id = ?', [targetCourseId]);
    await db.run('DELETE FROM courses WHERE id = ?', [targetCourseId]);
    await db.run("DELETE FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'");

    // Simulate a production restart where migrations 006–009 are already in the ledger.
    const legacyDb = new Proxy(db, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as DatabaseAdapter;
    await runMigrations(legacyDb);

    const course = await legacyDb.get<{ title: string }>(
      'SELECT title FROM courses WHERE id = ?',
      [targetCourseId]
    );
    assert.equal(course?.title, 'University Admission English: DU MCQ & Vocabulary');

    const lessons = await legacyDb.get<{ total: number }>(
      'SELECT COUNT(*) AS total FROM lessons WHERE course_id = ?',
      [targetCourseId]
    );
    assert.equal(Number(lessons?.total), 3);

    const marker = await legacyDb.get<{ setting_json: string }>(
      "SELECT setting_json FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'"
    );
    assert.equal(
      JSON.parse(String(marker?.setting_json || '{}')).catalogRevision,
      'real-channel-catalog-v2'
    );
  } finally {
    await db.close();
  }
});



test('legacy Admin databases receive teacher verification columns through idempotent compatibility repair', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    // Simulate the older schema before the payout-reference migration was applied.
    await db.exec('ALTER TABLE payment_refunds DROP COLUMN payout_reference');
    for (const column of [
      'teacher_verification_status',
      'teacher_document_url',
      'teacher_verification_note',
      'teacher_verified_by',
      'teacher_verified_at',
    ]) {
      await db.exec(`ALTER TABLE users DROP COLUMN ${column}`);
    }
    await db.exec('ALTER TABLE attendance_records DROP COLUMN teacher_id');
    await db.exec('ALTER TABLE attendance_records DROP COLUMN teacher_name');
    await db.exec('ALTER TABLE attendance_records DROP COLUMN notes');
    await db.exec('DELETE FROM schema_migrations');

    const legacyDb = new Proxy(db, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as DatabaseAdapter;
    await runMigrations(legacyDb);

    const columns = await legacyDb.all<{ name: string }>('PRAGMA table_info(users)');
    const names = new Set(columns.map((column) => column.name));
    for (const column of [
      'teacher_verification_status',
      'teacher_document_url',
      'teacher_verification_note',
      'teacher_verified_by',
      'teacher_verified_at',
    ]) {
      assert.ok(names.has(column), `legacy users table should contain ${column}`);
    }
    const classroomTables = await legacyDb.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('live_classroom_members', 'live_classroom_signals')"
    );
    assert.deepEqual(new Set(classroomTables.map((row) => row.name)), new Set(['live_classroom_members', 'live_classroom_signals']));
    const total = await legacyDb.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations');
    assert.equal(Number(total?.count), 48, 'the legacy repair should apply every migration, including communication audience filter capacity');
    await runMigrations(legacyDb);
    const repeatedTotal = await legacyDb.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations');
    assert.equal(Number(repeatedTotal?.count), Number(total?.count), 're-running migrations must remain idempotent');
  } finally {
    await db.close();
  }
});



test('Store inventory schema starts uninitialized and records stock movements without guessing legacy quantities', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    const columns = await db.all<{ name: string }>('PRAGMA table_info(courses)');
    assert.ok(columns.some((column) => column.name === 'stock_quantity'));
    assert.ok(columns.some((column) => column.name === 'low_stock_threshold'));

    await db.run(
      `INSERT INTO courses (id, title, subtitle, category, level, instructor_name, instructor_id,
        price_bdt, lesson_count, syllabus_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['stock-legacy-book', 'Legacy Book', '', 'Book Store', 'All Levels', 'AEC', '', 500, 0, '[]', 'now', 'now']
    );
    const legacy = await db.get<{ stock_quantity: number | null; low_stock_threshold: number }>(
      'SELECT stock_quantity, low_stock_threshold FROM courses WHERE id = ?',
      ['stock-legacy-book']
    );
    assert.equal(legacy?.stock_quantity, null);
    assert.equal(Number(legacy?.low_stock_threshold), 5);

    await db.run(
      `INSERT INTO inventory_movements (id, course_id, movement_type, quantity, stock_before, stock_after, reference_id, note, actor_email, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['stock-move-1', 'stock-legacy-book', 'opening_stock', 12, 0, 12, '', 'Opening count', 'admin@test.local', 'now']
    );
    const movement = await db.get<{ movement_type: string; quantity: number; stock_after: number }>(
      'SELECT movement_type, quantity, stock_after FROM inventory_movements WHERE id = ?',
      ['stock-move-1']
    );
    assert.equal(movement?.movement_type, 'opening_stock');
    assert.equal(Number(movement?.quantity), 12);
    assert.equal(Number(movement?.stock_after), 12);
  } finally {
    await db.close();
  }
});


test('communication consent audit history rejects updates and deletes', async () => {
  const db: DatabaseAdapter = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  try {
    await runMigrations(db);
    await db.run(
      'INSERT INTO communication_consent_audit (id, user_uid, channel, previous_status, consent_status, consent_source, evidence_note, actor_email, actor_role, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['audit-immutable-test', 'student-immutable-test', 'sms', null, 'granted', 'admin_recorded', 'Documented permission', 'admin@example.test', 'admin', '2026-12-27T00:00:00.000Z']
    );

    await assert.rejects(
      () => db.run('UPDATE communication_consent_audit SET evidence_note = ? WHERE id = ?', ['rewritten evidence', 'audit-immutable-test']),
      /immutable/i,
      'existing consent audit evidence must not be rewritten'
    );
    await assert.rejects(
      () => db.run('DELETE FROM communication_consent_audit WHERE id = ?', ['audit-immutable-test']),
      /immutable/i,
      'existing consent audit evidence must not be deleted'
    );

    const retained = await db.get<{ evidence_note: string }>(
      'SELECT evidence_note FROM communication_consent_audit WHERE id = ?',
      ['audit-immutable-test']
    );
    assert.equal(retained?.evidence_note, 'Documented permission');
  } finally {
    await db.close();
  }
});
