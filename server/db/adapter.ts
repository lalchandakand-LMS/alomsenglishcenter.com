import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import mysql from 'mysql2/promise';
import { ENV } from '../config/env.js';
import { SEED_COURSES } from '../../src/data/seedCatalog.js';
import { REAL_CHANNEL_COURSE_CATALOG } from '../../src/data/realChannelCatalog.js';

const require = createRequire(import.meta.url);

export type SqlParam = string | number | null;

export interface DatabaseAdapter {
  readonly client: 'sqlite' | 'mysql';
  exec(sql: string): Promise<void>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  transaction<T>(fn: (tx: DatabaseAdapter) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class SqliteAdapter implements DatabaseAdapter {
  readonly client = 'sqlite' as const;
  private db: any;

  constructor(filePath: string) {
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    const sqlite = require('node:sqlite');
    this.db = new sqlite.DatabaseSync(filePath);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params);
    return row ? (JSON.parse(JSON.stringify(row)) as T) : undefined;
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params);
    return JSON.parse(JSON.stringify(rows)) as T[];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const info = stmt.run(...params);
    return { changes: Number(info?.changes ?? 0) };
  }

  async transaction<T>(fn: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class MysqlAdapter implements DatabaseAdapter {
  readonly client = 'mysql' as const;
  private pool: mysql.Pool;
  private conn?: mysql.PoolConnection;

  constructor(pool: mysql.Pool, conn?: mysql.PoolConnection) {
    this.pool = pool;
    this.conn = conn;
  }

  private get executor() {
    return this.conn ?? this.pool;
  }

  async exec(sql: string): Promise<void> {
    // Remove full-line SQL comments before splitting. Filtering statements
    // beginning with "--" discarded the first CREATE TABLE in commented migrations.
    const uncommented = sql.replace(/^\s*--.*(?:\r?\n|$)/gm, '');
    const statements = uncommented
      .split(/;\s*(?:\r?\n|$)/)
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);
    for (const stmt of statements) {
      await this.executor.query(stmt);
    }
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const [rows] = await this.executor.execute(sql, params);
    const list = rows as T[];
    return list[0];
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const [rows] = await this.executor.execute(sql, params);
    return rows as T[];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const [res] = await this.executor.execute(sql, params);
    const info = res as mysql.ResultSetHeader;
    return { changes: Number(info?.affectedRows ?? 0) };
  }

  async transaction<T>(fn: (tx: DatabaseAdapter) => Promise<T>): Promise<T> {
    const conn = await this.pool.getConnection();
    await conn.beginTransaction();
    try {
      const txAdapter = new MysqlAdapter(this.pool, conn);
      const result = await fn(txAdapter);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async close(): Promise<void> {
    if (!this.conn) {
      await this.pool.end();
    }
  }
}

let activeDb: DatabaseAdapter | null = null;

export function createDatabaseAdapter(options?: {
  client?: 'sqlite' | 'mysql';
  sqlitePath?: string;
}): DatabaseAdapter {
  const client = options?.client ?? ENV.dbClient;
  if (client === 'mysql') {
    const pool = mysql.createPool({
      host: ENV.mysql.host,
      port: ENV.mysql.port,
      user: ENV.mysql.user,
      password: ENV.mysql.password,
      database: ENV.mysql.database,
      waitForConnections: true,
      connectionLimit: 10,
      multipleStatements: true,
      charset: 'utf8mb4',
    });
    return new MysqlAdapter(pool);
  }
  return new SqliteAdapter(options?.sqlitePath ?? ENV.sqlitePath);
}

export function getDb(): DatabaseAdapter {
  if (!activeDb) {
    activeDb = createDatabaseAdapter();
  }
  return activeDb;
}

export function setDbForTesting(db: DatabaseAdapter | null): void {
  activeDb = db;
}

const migrationRuns = new WeakMap<DatabaseAdapter, Promise<void>>();

async function tableExists(db: DatabaseAdapter, table: string): Promise<boolean> {
  if (db.client === 'mysql') {
    return Boolean(await db.get(
      'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
      [table]
    ));
  }
  return Boolean(await db.get(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    [table]
  ));
}

async function hasColumn(db: DatabaseAdapter, table: string, column: string): Promise<boolean> {
  if (db.client === 'mysql') {
    return Boolean(await db.get(
      'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [table, column]
    ));
  }
  const columns = await db.all<{ name: string }>(`PRAGMA table_info(${table})`);
  return columns.some((item) => item.name === column);
}

async function baselineLegacySchema(db: DatabaseAdapter): Promise<boolean> {
  const coreTables = [
    'users', 'branches', 'categories', 'courses', 'lessons', 'live_classes',
    'coupons', 'enrollments', 'exams', 'exam_questions', 'exam_attempts',
    'assignments', 'assignment_submissions', 'attendance_records',
    'payment_transactions', 'certificates', 'guardian_reports',
    'branch_managers', 'site_settings', 'system_secrets', 'system_backups',
    'platform_releases', 'activity_logs', 'attendance_dedup_keys', 'live_class_bookings',
  ];
  for (const table of coreTables) {
    if (!(await tableExists(db, table))) return false;
  }
  // These three lesson fields are additive compatibility columns created below.
  // They may be absent on an older installation while the rest of its schema is valid.
  const requiredColumns: Array<[string, string]> = [
    ['courses', 'instructor_id'],
    ['live_classes', 'instructor_id'],
    ['users', 'avatar_url'],
  ];
  for (const [table, column] of requiredColumns) {
    if (!(await hasColumn(db, table, column))) return false;
  }
  return true;
}

export async function runMigrations(db: DatabaseAdapter = getDb()): Promise<void> {
  // Prevent duplicate migration execution inside a single Node.js process.
  const existingRun = migrationRuns.get(db);
  if (existingRun) return existingRun;
  const currentRun = (async () => {
    const subDir = db.client === 'mysql' ? 'mysql' : 'sqlite';
    const candidates = [
      path.join(ENV.projectRoot, 'server', 'migrations', subDir),
      path.join(ENV.projectRoot, 'migrations', subDir),
    ];
    const migrationsDir = candidates.find((p) => fs.existsSync(p));
    if (!migrationsDir) throw new Error(`Migrations folder missing for ${subDir}`);

    if (db.client === 'mysql') {
      await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_id VARCHAR(191) PRIMARY KEY,
        applied_at VARCHAR(64) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    } else {
      await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )`);
    }

    const applied = await db.all<{ migration_id: string }>('SELECT migration_id FROM schema_migrations');
    const appliedSet = new Set(applied.map((row) => row.migration_id));
    const files = fs.readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();
    const deferredMigrations = new Set([
      '006_real_channel_course_content.sql',
      '007_reapply_real_channel_course_content.sql',
      '008_force_legacy_channel_course_content.sql',
      '009_stamp_real_channel_catalog_revision.sql',
      '010_publish_verified_job_english_course.sql',
      '016_email_verification_codes.sql',
      '017_auth_rate_limits.sql',
      '019_live_classroom_signaling.sql',
      '020_live_classroom_student_lock.sql',
      '022_password_reset_codes.sql',
      '045_academic_exam_classification.sql',
    ]);

    // Existing pre-ledger installations are baselined only when the complete known
    // schema is present. Incomplete legacy databases fail closed rather than replaying
    // potentially data-changing migrations without knowing their prior state.
    if (appliedSet.size === 0 && (await tableExists(db, 'users'))) {
      if (!(await baselineLegacySchema(db))) {
        throw new Error(
          'Legacy database schema is incomplete; automatic migration was stopped. Take a verified backup and review the missing tables/columns before upgrading.'
        );
      }
      const now = new Date().toISOString();
      // Baseline only migrations that existed when the legacy schema was
      // recognized. Future migrations must still execute on upgraded legacy DBs.
      // Keep this boundary explicit: otherwise every newly added migration would
      // be stamped as applied before its SQL had ever run.
      const legacyBaselineThrough = '025_employee_management.sql';
      for (const file of files) {
        if (file > legacyBaselineThrough || deferredMigrations.has(file)) continue;
        await db.run(
          db.client === 'mysql'
            ? 'INSERT IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)'
            : 'INSERT OR IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)',
          [file, now]
        );
        appliedSet.add(file);
      }
    }

    // The real-channel content migration depends on additive lesson columns that are
    // repaired below for fresh and legacy schemas. Defer it until that compatibility
    // pass has completed; all earlier schema migrations still run in filename order.
    for (const file of files) {
      if (appliedSet.has(file) || deferredMigrations.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await db.exec(sql);
      await db.run(
        db.client === 'mysql'
          ? 'INSERT IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)'
          : 'INSERT OR IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)',
        [file, new Date().toISOString()]
      );
      appliedSet.add(file);
    }

    // Website chat AI columns are repaired idempotently for fresh and legacy schemas.
    // Keeping these additive fields behind column checks makes migration replay safe.
    if (db.client === 'mysql') {
      await db.exec(`CREATE TABLE IF NOT EXISTS website_chat_ai_settings (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        enabled TINYINT(1) NOT NULL DEFAULT 0,
        updated_by VARCHAR(191) NOT NULL DEFAULT 'system',
        updated_at VARCHAR(64) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      await db.run(
        'INSERT IGNORE INTO website_chat_ai_settings (id, enabled, updated_by, updated_at) VALUES (1, 0, ?, ?)',
        ['system', new Date().toISOString()],
      );
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_paused'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_paused TINYINT(1) NOT NULL DEFAULT 0');
      }
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_consent'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_consent TINYINT(1) NOT NULL DEFAULT 0');
      }
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_consent_at'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_consent_at VARCHAR(64) NULL');
      }
      if (await tableExists(db, 'website_chat_messages') && !(await hasColumn(db, 'website_chat_messages', 'reply_to_message_id'))) {
        await db.exec('ALTER TABLE website_chat_messages ADD COLUMN reply_to_message_id VARCHAR(64) NULL');
      }
      if (await tableExists(db, 'website_chat_messages')) {
        const index = await db.get<{ INDEX_NAME: string }>(
          'SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
          ['website_chat_messages', 'idx_website_chat_messages_reply_to_unique'],
        );
        if (!index) await db.exec('CREATE UNIQUE INDEX idx_website_chat_messages_reply_to_unique ON website_chat_messages(reply_to_message_id)');
      }
    } else {
      await db.exec(`CREATE TABLE IF NOT EXISTS website_chat_ai_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
        updated_by TEXT NOT NULL DEFAULT 'system',
        updated_at TEXT NOT NULL
      )`);
      await db.run(
        'INSERT OR IGNORE INTO website_chat_ai_settings (id, enabled, updated_by, updated_at) VALUES (1, 0, ?, ?)',
        ['system', new Date().toISOString()],
      );
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_paused'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_paused INTEGER NOT NULL DEFAULT 0 CHECK (ai_paused IN (0, 1))');
      }
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_consent'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_consent INTEGER NOT NULL DEFAULT 0 CHECK (ai_consent IN (0, 1))');
      }
      if (await tableExists(db, 'website_chat_conversations') && !(await hasColumn(db, 'website_chat_conversations', 'ai_consent_at'))) {
        await db.exec('ALTER TABLE website_chat_conversations ADD COLUMN ai_consent_at TEXT NULL');
      }
      if (await tableExists(db, 'website_chat_messages') && !(await hasColumn(db, 'website_chat_messages', 'reply_to_message_id'))) {
        await db.exec('ALTER TABLE website_chat_messages ADD COLUMN reply_to_message_id TEXT NULL');
      }
      if (await tableExists(db, 'website_chat_messages')) {
        await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_website_chat_messages_reply_to_unique ON website_chat_messages(reply_to_message_id)');
      }
    }

    // Course batch compatibility for legacy databases baselined by the migration ledger.
    if (db.client === 'mysql') {
      await db.exec(`CREATE TABLE IF NOT EXISTS course_batches (
        id VARCHAR(96) PRIMARY KEY,
        course_id VARCHAR(96) NOT NULL,
        name VARCHAR(191) NOT NULL,
        starts_at VARCHAR(64) DEFAULT '',
        ends_at VARCHAR(64) DEFAULT '',
        active TINYINT(1) NOT NULL DEFAULT 1,
        created_at VARCHAR(64) NOT NULL,
        INDEX idx_course_batches_course (course_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    } else {
      await db.exec(`CREATE TABLE IF NOT EXISTS course_batches (
        id TEXT PRIMARY KEY,
        course_id TEXT NOT NULL,
        name TEXT NOT NULL,
        starts_at TEXT DEFAULT '',
        ends_at TEXT DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`);
    }
    if (!(await hasColumn(db, 'enrollments', 'batch_id'))) {
      await db.exec(db.client === 'mysql'
        ? 'ALTER TABLE enrollments ADD COLUMN batch_id VARCHAR(96) DEFAULT NULL'
        : 'ALTER TABLE enrollments ADD COLUMN batch_id TEXT DEFAULT NULL');
    }
    if (!(await hasColumn(db, 'lessons', 'batch_id'))) {
      await db.exec(db.client === 'mysql'
        ? 'ALTER TABLE lessons ADD COLUMN batch_id VARCHAR(96) DEFAULT NULL'
        : 'ALTER TABLE lessons ADD COLUMN batch_id TEXT DEFAULT NULL');
    }

    // Additive compatibility columns for databases created before the migration ledger.
    // These checks are idempotent and never replace existing course/lesson content.
    if (db.client === 'mysql') {
      const lessonColumns = await db.all<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lessons'`
      );
      const existingLessonColumns = new Set(lessonColumns.map((column) => column.COLUMN_NAME));
      if (!existingLessonColumns.has('attachment_url')) {
        await db.exec("ALTER TABLE lessons ADD COLUMN attachment_url TEXT NULL");
      }
      if (!existingLessonColumns.has('thumbnail_url')) {
        await db.exec("ALTER TABLE lessons ADD COLUMN thumbnail_url VARCHAR(512) DEFAULT ''");
      }
      if (!existingLessonColumns.has('is_published')) {
        await db.exec("ALTER TABLE lessons ADD COLUMN is_published TINYINT(1) NOT NULL DEFAULT 1");
      }
      const instructorCol = await db.get(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'live_classes' AND COLUMN_NAME = 'instructor_id'"
      );
      if (!instructorCol) await db.exec("ALTER TABLE live_classes ADD COLUMN instructor_id VARCHAR(64) DEFAULT ''");
      const avatarCol = await db.get(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'"
      );
      if (!avatarCol) await db.exec("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(512) DEFAULT ''");
      const teacherColumns: Array<[string, string]> = [
        ['teacher_verification_status', "VARCHAR(24) NOT NULL DEFAULT 'not_submitted'"],
        ['teacher_document_url', "VARCHAR(2048) DEFAULT ''"],
        ['teacher_verification_note', 'TEXT'],
        ['teacher_verified_by', "VARCHAR(191) DEFAULT ''"],
        ['teacher_verified_at', "VARCHAR(64) DEFAULT ''"],
      ];
      for (const [column, definition] of teacherColumns) {
        if (!(await hasColumn(db, 'users', column))) await db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
      }
      const liveClassColumns: Array<[string, string]> = [
        ['course_id', 'VARCHAR(96) DEFAULT NULL'],
        ['batch_id', 'VARCHAR(96) DEFAULT NULL'],
        ['class_mode', "VARCHAR(24) NOT NULL DEFAULT 'external'"],
      ];
      for (const [column, definition] of liveClassColumns) {
        if (!(await hasColumn(db, 'live_classes', column))) await db.exec(`ALTER TABLE live_classes ADD COLUMN ${column} ${definition}`);
      }
    } else {
      const lessonColumns = await db.all<{ name: string }>('PRAGMA table_info(lessons)');
      const existingLessonColumns = new Set(lessonColumns.map((column) => column.name));
      if (!existingLessonColumns.has('attachment_url')) await db.exec("ALTER TABLE lessons ADD COLUMN attachment_url TEXT DEFAULT ''");
      if (!existingLessonColumns.has('thumbnail_url')) await db.exec("ALTER TABLE lessons ADD COLUMN thumbnail_url TEXT DEFAULT ''");
      if (!existingLessonColumns.has('is_published')) await db.exec("ALTER TABLE lessons ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1");
      const liveColumns = await db.all<{ name: string }>('PRAGMA table_info(live_classes)');
      if (!liveColumns.some((column) => column.name === 'instructor_id')) await db.exec("ALTER TABLE live_classes ADD COLUMN instructor_id TEXT DEFAULT ''");
      const userColumns = await db.all<{ name: string }>('PRAGMA table_info(users)');
      if (!userColumns.some((column) => column.name === 'avatar_url')) await db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT ''");
      const teacherColumns: Array<[string, string]> = [
        ['teacher_verification_status', "TEXT NOT NULL DEFAULT 'not_submitted'"],
        ['teacher_document_url', "TEXT DEFAULT ''"],
        ['teacher_verification_note', "TEXT DEFAULT ''"],
        ['teacher_verified_by', "TEXT DEFAULT ''"],
        ['teacher_verified_at', "TEXT DEFAULT ''"],
      ];
      for (const [column, definition] of teacherColumns) {
        if (!(await hasColumn(db, 'users', column))) await db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
      }
      const refreshedLiveColumns = await db.all<{ name: string }>('PRAGMA table_info(live_classes)');
      const existingLiveColumns = new Set(refreshedLiveColumns.map((column) => column.name));
      if (!existingLiveColumns.has('course_id')) await db.exec('ALTER TABLE live_classes ADD COLUMN course_id TEXT DEFAULT NULL');
      if (!existingLiveColumns.has('batch_id')) await db.exec('ALTER TABLE live_classes ADD COLUMN batch_id TEXT DEFAULT NULL');
      if (!existingLiveColumns.has('class_mode')) await db.exec("ALTER TABLE live_classes ADD COLUMN class_mode TEXT NOT NULL DEFAULT 'external'");
    }


    // Additive course-detail compatibility for older cPanel databases baselined by the migration ledger.
    if (db.client === 'mysql') {
      const courseColumns = await db.all<{ COLUMN_NAME: string }>(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses'"
      );
      const existingCourseColumns = new Set(courseColumns.map((column) => column.COLUMN_NAME));
      const additions: Array<[string, string]> = [
        ['description', 'LONGTEXT NULL'],
        ['learning_outcomes_json', 'LONGTEXT NULL'],
        ['requirements_json', 'LONGTEXT NULL'],
        ['target_audience_json', 'LONGTEXT NULL'],
        ['seo_title', "VARCHAR(255) NOT NULL DEFAULT ''"],
        ['seo_description', "VARCHAR(320) NOT NULL DEFAULT ''"],
      ];
      for (const [column, definition] of additions) {
        if (!existingCourseColumns.has(column)) await db.exec(`ALTER TABLE courses ADD COLUMN ${column} ${definition}`);
      }
      const assignmentColumns = await db.all<{ COLUMN_NAME: string }>(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'assignments'"
      );
      if (!assignmentColumns.some((column) => column.COLUMN_NAME === 'lesson_id')) {
        await db.exec('ALTER TABLE assignments ADD COLUMN lesson_id VARCHAR(96) DEFAULT NULL');
      }
    } else {
      const courseColumns = await db.all<{ name: string }>('PRAGMA table_info(courses)');
      const existingCourseColumns = new Set(courseColumns.map((column) => column.name));
      const additions: Array<[string, string]> = [
        ['description', "TEXT DEFAULT ''"],
        ['learning_outcomes_json', "TEXT DEFAULT '[]'"],
        ['requirements_json', "TEXT DEFAULT '[]'"],
        ['target_audience_json', "TEXT DEFAULT '[]'"],
        ['seo_title', "TEXT DEFAULT ''"],
        ['seo_description', "TEXT DEFAULT ''"],
      ];
      for (const [column, definition] of additions) {
        if (!existingCourseColumns.has(column)) await db.exec(`ALTER TABLE courses ADD COLUMN ${column} ${definition}`);
      }
      if (!(await hasColumn(db, 'assignments', 'lesson_id'))) {
        await db.exec('ALTER TABLE assignments ADD COLUMN lesson_id TEXT DEFAULT NULL');
      }
    }

// Store inventory compatibility repair for pre-ledger cPanel databases.
    // Existing quantities are never guessed: NULL means Admin must enter the opening stock.
    if (db.client === 'mysql') {
      const courseColumns = await db.all<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses'`
      );
      const existingCourseColumns = new Set(courseColumns.map((column) => column.COLUMN_NAME));
      if (!existingCourseColumns.has('stock_quantity')) {
        await db.exec('ALTER TABLE courses ADD COLUMN stock_quantity INT NULL DEFAULT NULL');
      }
      if (!existingCourseColumns.has('low_stock_threshold')) {
        await db.exec('ALTER TABLE courses ADD COLUMN low_stock_threshold INT NOT NULL DEFAULT 5');
      }
      await db.exec(`CREATE TABLE IF NOT EXISTS inventory_movements (
        id VARCHAR(96) PRIMARY KEY, course_id VARCHAR(96) NOT NULL,
        movement_type VARCHAR(24) NOT NULL, quantity INT NOT NULL,
        stock_before INT NOT NULL, stock_after INT NOT NULL,
        reference_id VARCHAR(120) DEFAULT '', note VARCHAR(500) DEFAULT '',
        actor_email VARCHAR(191) NOT NULL, created_at VARCHAR(64) NOT NULL,
        INDEX idx_inventory_course_created (course_id, created_at),
        INDEX idx_inventory_reference (reference_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    } else {
      const courseColumns = await db.all<{ name: string }>('PRAGMA table_info(courses)');
      const existingCourseColumns = new Set(courseColumns.map((column) => column.name));
      if (!existingCourseColumns.has('stock_quantity')) {
        await db.exec('ALTER TABLE courses ADD COLUMN stock_quantity INTEGER DEFAULT NULL');
      }
      if (!existingCourseColumns.has('low_stock_threshold')) {
        await db.exec('ALTER TABLE courses ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 5');
      }
      await db.exec(`CREATE TABLE IF NOT EXISTS inventory_movements (
        id TEXT PRIMARY KEY, course_id TEXT NOT NULL,
        movement_type TEXT NOT NULL, quantity INTEGER NOT NULL,
        stock_before INTEGER NOT NULL, stock_after INTEGER NOT NULL,
        reference_id TEXT DEFAULT '', note TEXT DEFAULT '',
        actor_email TEXT NOT NULL, created_at TEXT NOT NULL
      ) `);
      await db.exec('CREATE INDEX IF NOT EXISTS idx_inventory_course_created ON inventory_movements(course_id, created_at)');
      await db.exec('CREATE INDEX IF NOT EXISTS idx_inventory_reference ON inventory_movements(reference_id)');
    }

    // Session revocation is an additive compatibility repair for fresh and legacy cPanel databases.
    if (!(await hasColumn(db, 'users', 'session_version'))) {
      await db.exec(db.client === 'mysql'
        ? 'ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0'
        : 'ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
    }

    // Persistent device/session registry used for per-device revocation in Admin.
    if (db.client === 'mysql') {
      await db.exec(`CREATE TABLE IF NOT EXISTS user_sessions (
        id VARCHAR(96) PRIMARY KEY, user_uid VARCHAR(64) NOT NULL,
        device_label VARCHAR(160) NOT NULL, user_agent VARCHAR(500) DEFAULT '',
        created_at VARCHAR(64) NOT NULL, last_seen_at VARCHAR(64) NOT NULL,
        expires_at VARCHAR(64) NOT NULL, revoked_at VARCHAR(64) DEFAULT NULL,
        revoked_by VARCHAR(191) DEFAULT NULL, session_version INT UNSIGNED NOT NULL DEFAULT 0,
        INDEX idx_user_sessions_user (user_uid, created_at),
        INDEX idx_user_sessions_active (user_uid, revoked_at, expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    } else {
      await db.exec(`CREATE TABLE IF NOT EXISTS user_sessions (
        id TEXT PRIMARY KEY, user_uid TEXT NOT NULL, device_label TEXT NOT NULL,
        user_agent TEXT DEFAULT '', created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL,
        expires_at TEXT NOT NULL, revoked_at TEXT DEFAULT NULL, revoked_by TEXT DEFAULT NULL,
        session_version INTEGER NOT NULL DEFAULT 0
      )`);
      await db.exec('CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_uid, created_at)');
      await db.exec('CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(user_uid, revoked_at, expires_at)');
    }

    // Restore only missing verified channel-course rows before content migrations run.
    // Admission applications are additive and remain separate from course enrollments.
    // Create the table idempotently for legacy databases that were baselined past new migrations.
    if (db.client === 'mysql') {
      await db.exec(`CREATE TABLE IF NOT EXISTS admission_applications (
        id VARCHAR(96) PRIMARY KEY, applicant_name VARCHAR(191) NOT NULL, phone VARCHAR(64) NOT NULL,
        email VARCHAR(191) DEFAULT '', school_name VARCHAR(191) DEFAULT '', class_name VARCHAR(96) DEFAULT '',
        roll_number VARCHAR(96) DEFAULT '', photo_url TEXT, guardian_name VARCHAR(191) DEFAULT '',
        guardian_phone VARCHAR(64) DEFAULT '', guardian_relation VARCHAR(64) DEFAULT '', address TEXT,
        quota VARCHAR(96) DEFAULT '', branch_id VARCHAR(64) DEFAULT '', course_id VARCHAR(96) DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'pending', review_note TEXT, reviewed_by VARCHAR(191) DEFAULT '',
        reviewed_at VARCHAR(64) DEFAULT '', linked_user_id VARCHAR(64) DEFAULT '', enrollment_id VARCHAR(96) DEFAULT '',
        created_at VARCHAR(64) NOT NULL, updated_at VARCHAR(64) NOT NULL,
        INDEX idx_admission_status_created (status, created_at), INDEX idx_admission_phone (phone)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    } else {
      await db.exec(`CREATE TABLE IF NOT EXISTS admission_applications (
        id TEXT PRIMARY KEY, applicant_name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '',
        school_name TEXT DEFAULT '', class_name TEXT DEFAULT '', roll_number TEXT DEFAULT '', photo_url TEXT DEFAULT '',
        guardian_name TEXT DEFAULT '', guardian_phone TEXT DEFAULT '', guardian_relation TEXT DEFAULT '',
        address TEXT DEFAULT '', quota TEXT DEFAULT '', branch_id TEXT DEFAULT '', course_id TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending', review_note TEXT DEFAULT '', reviewed_by TEXT DEFAULT '',
        reviewed_at TEXT DEFAULT '', linked_user_id TEXT DEFAULT '', enrollment_id TEXT DEFAULT '',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`);
      await db.exec('CREATE INDEX IF NOT EXISTS idx_admission_status_created ON admission_applications(status, created_at)');
      await db.exec('CREATE INDEX IF NOT EXISTS idx_admission_phone ON admission_applications(phone)');
    }


    // Existing course records and Admin edits are never overwritten by this compatibility repair.
    const catalogNow = new Date().toISOString();
    for (const catalogCourse of REAL_CHANNEL_COURSE_CATALOG) {
      const seedCourse = SEED_COURSES.find((course) => course.id === catalogCourse.courseId);
      if (!seedCourse) {
        throw new Error(`Verified course catalog entry has no seed metadata: ${catalogCourse.courseId}`);
      }
      const firstVideoId = catalogCourse.lessons[0]?.videoId || '';
      await db.run(
        `INSERT INTO courses (
           id, title, title_bn, subtitle, subtitle_bn, category, level, instructor_name,
           instructor_id, branch_id, price_bdt, original_price_bdt, duration_label,
           thumbnail_url, rating, enrolled_count, lesson_count, published, trashed,
           syllabus_json, created_at, updated_at
         )
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '[]', ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM courses WHERE id = ?)`,
        [
          catalogCourse.courseId, catalogCourse.title, catalogCourse.titleBn,
          catalogCourse.subtitle, catalogCourse.subtitleBn, catalogCourse.category,
          catalogCourse.level, catalogCourse.instructorName, 'demo-teacher-1001', '', seedCourse.priceBdt,
          seedCourse.originalPriceBdt || 0, catalogCourse.durationLabel,
          firstVideoId ? `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg` : '',
          seedCourse.rating ?? 4.8, seedCourse.enrolledCount || 0, catalogCourse.lessons.length,
          catalogCourse.published ? 1 : 0, catalogNow, catalogNow, catalogCourse.courseId,
        ]
      );
    }

    // Ensure missing verified lesson rows exist even when an older installation has
    // already recorded migrations 006–008. Existing lesson rows are preserved.
    for (const catalogCourse of REAL_CHANNEL_COURSE_CATALOG) {
      for (const lesson of catalogCourse.lessons) {
        await db.run(
          `INSERT INTO lessons (
             id, course_id, title, module_title, order_index, duration_minutes,
             video_url, lecture_notes, is_free_preview, quiz_json, is_published, batch_id
           )
           SELECT ?, ?, ?, ?, ?, ?, ?, '', 0, '[]', 1, NULL
           WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE id = ?)`,
          [
            lesson.id, catalogCourse.courseId, lesson.title, lesson.moduleTitle,
            lesson.orderIndex, lesson.durationMinutes,
            `https://www.youtube.com/watch?v=${lesson.videoId}`, lesson.id,
          ]
        );
      }
    }

    // Apply channel catalog data migrations only after is_published, thumbnail_url and batch_id
    // are guaranteed to exist on both new and upgraded databases.
    for (const file of files) {
      if (!deferredMigrations.has(file) || appliedSet.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      if (file === '045_academic_exam_classification.sql') {
        // Legacy databases may already contain some classification columns.
        const additions: Array<[string, string]> = db.client === 'mysql'
          ? [
              ['exam_type', "VARCHAR(32) NOT NULL DEFAULT 'practice'"],
              ['module_number', 'TINYINT UNSIGNED NULL'],
              ['topic_name', "VARCHAR(160) NOT NULL DEFAULT ''"],
              ['source_label', "VARCHAR(160) NOT NULL DEFAULT ''"],
            ]
          : [
              ['exam_type', "TEXT NOT NULL DEFAULT 'practice'"],
              ['module_number', 'INTEGER NULL'],
              ['topic_name', "TEXT NOT NULL DEFAULT ''"],
              ['source_label', "TEXT NOT NULL DEFAULT ''"],
            ];
        for (const [column, definition] of additions) {
          if (!(await hasColumn(db, 'exams', column))) {
            await db.exec(`ALTER TABLE exams ADD COLUMN ${column} ${definition}`);
          }
        }
      } else {
        await db.exec(sql);
      }
      await db.run(
        db.client === 'mysql'
          ? 'INSERT IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)'
          : 'INSERT OR IGNORE INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)',
        [file, new Date().toISOString()]
      );
      appliedSet.add(file);
    }

    // The deployment health check relies on this marker. Stamp it only after every
    // verified catalog course and its expected lesson rows are present.
    const courseIds = REAL_CHANNEL_COURSE_CATALOG.map((course) => course.courseId);
    const lessonIds = REAL_CHANNEL_COURSE_CATALOG.flatMap((course) => course.lessons.map((lesson) => lesson.id));
    const courseRows = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM courses WHERE id IN (${courseIds.map(() => '?').join(', ')})`,
      courseIds
    );
    const lessonRows = await db.get<{ total: number }>(
      `SELECT COUNT(*) AS total FROM lessons WHERE id IN (${lessonIds.map(() => '?').join(', ')})`,
      lessonIds
    );
    const expectedLessonCount = lessonIds.length;
    if (Number(courseRows?.total || 0) === courseIds.length &&
        Number(lessonRows?.total || 0) === expectedLessonCount) {
      const marker = JSON.stringify({
        catalogRevision: 'real-channel-catalog-v2',
        appliedBy: 'production-catalog-readiness-repair',
        verifiedAt: catalogNow,
        sourceChannels: ['@AlomsEnglishCenter', '@AlomsEnglishCenterbd'],
      });
      await db.run(
        `INSERT INTO site_settings (setting_key, setting_json, updated_at)
         SELECT 'real_channel_catalog_seeded', ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded')`,
        [marker, catalogNow]
      );
      await db.run(
        `UPDATE site_settings SET setting_json = ?, updated_at = ?
         WHERE setting_key = 'real_channel_catalog_seeded'`,
        [marker, catalogNow]
      );
    }
  })().catch((error) => {
    migrationRuns.delete(db);
    throw error;
  });
  migrationRuns.set(db, currentRun);
  return currentRun;
}
