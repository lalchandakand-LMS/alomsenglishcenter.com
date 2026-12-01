import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

function findProjectRoot(): string {
  const start = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(start, '..', '..'),
    path.resolve(start, '..', '..', '..'),
    path.resolve(process.cwd()),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
  }
  return path.resolve(process.cwd());
}

const projectRoot = findProjectRoot();
const envPath = path.join(projectRoot, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

function loadOrCreateLocalSecret(name: string): string {
  const envVal = process.env[name]?.trim();
  if (envVal && !envVal.startsWith('replace_with_')) {
    return envVal;
  }
  const secretDir = path.join(projectRoot, 'storage');
  const secretFile = path.join(secretDir, `.${name.toLowerCase()}`);
  try {
    fs.mkdirSync(secretDir, { recursive: true });
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

export const ENV = {
  projectRoot,
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  dbClient: (process.env.DB_CLIENT || 'sqlite').toLowerCase() === 'mysql' ? 'mysql' : 'sqlite',
  mysql: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'aloms_lms_db',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  },
  sqlitePath: path.resolve(projectRoot, process.env.SQLITE_PATH || './storage/aloms-lms.sqlite'),
  sessionSecret: loadOrCreateLocalSecret('SESSION_SECRET'),
  updateSigningSecret: loadOrCreateLocalSecret('UPDATE_SIGNING_SECRET'),
  adminInitialEmail: process.env.ADMIN_EMAIL || 'admin@alomsenglishcenter.com',
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
  adminInitialPin: process.env.ADMIN_INITIAL_PIN || '',
  studyCoachExternalUrl: process.env.STUDY_COACH_EXTERNAL_URL?.trim() || '',
  studyCoachApiKey: process.env.STUDY_COACH_API_KEY?.trim() || '',
  studyCoachModel: process.env.STUDY_COACH_MODEL?.trim() || '',
  uploadDir: path.join(projectRoot, 'storage', 'uploads'),
  backupDir: path.join(projectRoot, 'storage', 'backups'),
} as const;

export const PLATFORM_VERSION = '2.0.0';
