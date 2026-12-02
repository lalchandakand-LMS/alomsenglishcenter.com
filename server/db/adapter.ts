import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import mysql from 'mysql2/promise';
import { ENV } from '../config/env.js';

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

export async function runMigrations(db: DatabaseAdapter = getDb()): Promise<void> {
  const subDir = db.client === 'mysql' ? 'mysql' : 'sqlite';
  const candidates = [
    path.join(ENV.projectRoot, 'server', 'migrations', subDir),
    path.join(ENV.projectRoot, 'migrations', subDir),
  ];
  const migrationsDir = candidates.find((p) => fs.existsSync(p));
  if (!migrationsDir) {
    throw new Error(`Migrations folder missing for ${subDir}`);
  }
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
  }

  // Idempotently ensure live_classes.instructor_id, course_id, platform, status, courses.delivery_mode and users.avatar_url exist
  if (db.client === 'mysql') {
    const ensureMysqlColumn = async (table: string, colName: string, defSql: string) => {
      const col = await db.get<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, colName]
      );
      if (!col) {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${defSql}`);
      }
    };
    await ensureMysqlColumn('live_classes', 'instructor_id', "VARCHAR(64) DEFAULT ''");
    await ensureMysqlColumn('live_classes', 'course_id', "VARCHAR(128) DEFAULT ''");
    await ensureMysqlColumn('live_classes', 'platform', "VARCHAR(48) DEFAULT 'Zoom'");
    await ensureMysqlColumn('live_classes', 'status', "VARCHAR(32) DEFAULT 'scheduled'");
    await ensureMysqlColumn('courses', 'delivery_mode', "VARCHAR(32) DEFAULT 'online'");
    await ensureMysqlColumn('users', 'avatar_url', "VARCHAR(512) DEFAULT ''");
    await ensureMysqlColumn('payment_transactions', 'referral_code', "VARCHAR(64) DEFAULT ''");
    await db.exec(`
      CREATE TABLE IF NOT EXISTS role_applications (
        id VARCHAR(96) PRIMARY KEY,
        user_id VARCHAR(96) NOT NULL,
        display_name VARCHAR(160) NOT NULL,
        email VARCHAR(191) NOT NULL,
        phone VARCHAR(64) DEFAULT '',
        requested_role VARCHAR(32) NOT NULL,
        branch_id VARCHAR(64) DEFAULT '',
        qualification TEXT,
        experience TEXT,
        bio TEXT,
        portfolio_url VARCHAR(512) DEFAULT '',
        student_email VARCHAR(191) DEFAULT '',
        relation VARCHAR(80) DEFAULT '',
        payout_method VARCHAR(64) DEFAULT '',
        payout_account VARCHAR(128) DEFAULT '',
        referral_code VARCHAR(64) DEFAULT '',
        commission_percent INT NOT NULL DEFAULT 15,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        reviewed_by VARCHAR(191) DEFAULT '',
        created_at VARCHAR(64) NOT NULL,
        reviewed_at VARCHAR(64) DEFAULT ''
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      CREATE TABLE IF NOT EXISTS affiliate_referrals (
        id VARCHAR(96) PRIMARY KEY,
        affiliate_user_id VARCHAR(96) NOT NULL,
        referral_code VARCHAR(64) NOT NULL,
        payment_id VARCHAR(96) NOT NULL,
        student_name VARCHAR(160) NOT NULL,
        course_title VARCHAR(255) NOT NULL,
        amount_bdt INT NOT NULL DEFAULT 0,
        commission_percent INT NOT NULL DEFAULT 15,
        commission_bdt INT NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at VARCHAR(64) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } else {
    const ensureSqliteColumn = async (table: string, colName: string, defSql: string) => {
      const cols = await db.all<{ name: string }>(`PRAGMA table_info(${table})`);
      if (!cols.some((c) => c.name === colName)) {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${defSql}`);
      }
    };
    await ensureSqliteColumn('live_classes', 'instructor_id', "TEXT DEFAULT ''");
    await ensureSqliteColumn('live_classes', 'course_id', "TEXT DEFAULT ''");
    await ensureSqliteColumn('live_classes', 'platform', "TEXT DEFAULT 'Zoom'");
    await ensureSqliteColumn('live_classes', 'status', "TEXT DEFAULT 'scheduled'");
    await ensureSqliteColumn('courses', 'delivery_mode', "TEXT DEFAULT 'online'");
    await ensureSqliteColumn('users', 'avatar_url', "TEXT DEFAULT ''");
    await ensureSqliteColumn('payment_transactions', 'referral_code', "TEXT DEFAULT ''");
    await db.exec(`
      CREATE TABLE IF NOT EXISTS role_applications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT DEFAULT '',
        requested_role TEXT NOT NULL,
        branch_id TEXT DEFAULT '',
        qualification TEXT DEFAULT '',
        experience TEXT DEFAULT '',
        bio TEXT DEFAULT '',
        portfolio_url TEXT DEFAULT '',
        student_email TEXT DEFAULT '',
        relation TEXT DEFAULT '',
        payout_method TEXT DEFAULT '',
        payout_account TEXT DEFAULT '',
        referral_code TEXT DEFAULT '',
        commission_percent INTEGER NOT NULL DEFAULT 15,
        status TEXT NOT NULL DEFAULT 'pending',
        reviewed_by TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        reviewed_at TEXT DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS affiliate_referrals (
        id TEXT PRIMARY KEY,
        affiliate_user_id TEXT NOT NULL,
        referral_code TEXT NOT NULL,
        payment_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        course_title TEXT NOT NULL,
        amount_bdt INTEGER NOT NULL DEFAULT 0,
        commission_percent INTEGER NOT NULL DEFAULT 15,
        commission_bdt INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL
      );
    `);
  }
  await db.run(
    "UPDATE live_classes SET instructor_id = 'demo-teacher-1001' WHERE instructor_name LIKE '%Alomgir%' AND (instructor_id IS NULL OR instructor_id = '')"
  );
  await db.run(
    "UPDATE live_classes SET status = CASE WHEN active = 1 THEN 'scheduled' ELSE 'completed' END WHERE status IS NULL OR status = ''"
  );
  await db.run(
    "UPDATE live_classes SET platform = 'Zoom' WHERE platform IS NULL OR platform = ''"
  );
  await db.run(
    "UPDATE courses SET delivery_mode = 'online' WHERE delivery_mode IS NULL OR delivery_mode = ''"
  );
}
