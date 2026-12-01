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

  // Idempotently add lesson studio fields without replacing existing course content.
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
  } else {
    const lessonColumns = await db.all<{ name: string }>('PRAGMA table_info(lessons)');
    const existingLessonColumns = new Set(lessonColumns.map((column) => column.name));
    if (!existingLessonColumns.has('attachment_url')) {
      await db.exec("ALTER TABLE lessons ADD COLUMN attachment_url TEXT DEFAULT ''");
    }
    if (!existingLessonColumns.has('thumbnail_url')) {
      await db.exec("ALTER TABLE lessons ADD COLUMN thumbnail_url TEXT DEFAULT ''");
    }
    if (!existingLessonColumns.has('is_published')) {
      await db.exec("ALTER TABLE lessons ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1");
    }
  }

  // Idempotently ensure live_classes.instructor_id and users.avatar_url exist
  if (db.client === 'mysql') {
    const col = await db.get<{ COLUMN_NAME: string }>(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'live_classes' AND COLUMN_NAME = 'instructor_id'`
    );
    if (!col) {
      await db.exec("ALTER TABLE live_classes ADD COLUMN instructor_id VARCHAR(64) DEFAULT ''");
    }
    const avatarCol = await db.get<{ COLUMN_NAME: string }>(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'`
    );
    if (!avatarCol) {
      await db.exec("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(512) DEFAULT ''");
    }
  } else {
    const cols = await db.all<{ name: string }>('PRAGMA table_info(live_classes)');
    if (!cols.some((c) => c.name === 'instructor_id')) {
      await db.exec("ALTER TABLE live_classes ADD COLUMN instructor_id TEXT DEFAULT ''");
    }
    const userCols = await db.all<{ name: string }>('PRAGMA table_info(users)');
    if (!userCols.some((c) => c.name === 'avatar_url')) {
      await db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT ''");
    }
  }
  await db.run(
    "UPDATE live_classes SET instructor_id = 'demo-teacher-1001' WHERE instructor_name LIKE '%Alomgir%' AND (instructor_id IS NULL OR instructor_id = '')"
  );
}
