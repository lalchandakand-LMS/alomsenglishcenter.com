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
const nodeEnv = process.env.NODE_ENV || 'development';

export function loadOrCreateLocalSecret(
  name: string,
  root: string = projectRoot,
  runtimeEnv: string = nodeEnv,
  envValue: string | undefined = process.env[name]
): string {
  const configured = envValue?.trim();
  if (runtimeEnv === 'production') {
    if (!configured || configured.startsWith('replace_with_') || !/^[a-f0-9]{64}$/i.test(configured)) {
      throw new Error(`Production requires ${name} to be configured as a unique 64-character hexadecimal secret.`);
    }
    return configured;
  }
  if (configured && !configured.startsWith('replace_with_')) {
    return configured;
  }

  const secretDir = path.join(root, 'storage');
  const secretFile = path.join(secretDir, `.${name.toLowerCase()}`);
  try {
    fs.mkdirSync(secretDir, { recursive: true });
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    try {
      fs.writeFileSync(secretFile, generated, { mode: 0o600, flag: 'wx' });
      return generated;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        const saved = fs.readFileSync(secretFile, 'utf8').trim();
        if (saved.length >= 32) return saved;
      }
      throw error;
    }
  } catch (error) {
    if (runtimeEnv === 'production') {
      throw new Error(`Unable to persist ${name}; refusing to start with an ephemeral production secret.`);
    }
    return crypto.randomBytes(32).toString('hex');
  }
}

export function resolvePrivateAdminEntryPath(value?: string): string | null {
  const configured = value?.trim() || '';
  return /^[a-f0-9]{64}$/i.test(configured) ? '/' + configured : null;
}

/** Validate an Admin-selected URL slug. This is a discovery barrier, never authentication. */
export function resolveCustomAdminEntryPath(value?: string): string | null {
  const slug = (value || '').trim().replace(/^\\/+/, '').toLowerCase();
  if (slug.length < 6 || slug.length > 48 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const reserved = new Set(['admin', 'api', 'uploads', 'courses', 'course', 'teachers', 'teacher', 'store', 'register', 'login', 'robots-txt', 'sitemap-xml', 'guardian', 'classroom', 'branch-manager']);
  if (reserved.has(slug)) return null;
  return '/' + slug;
}

export const ENV = {
  projectRoot,
  nodeEnv,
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
  // Optional high-entropy fallback; the Admin may also choose a private slug in settings.
  privateAdminEntryPath: resolvePrivateAdminEntryPath(process.env.ADMIN_ROUTE_SECRET),
  adminInitialEmail: process.env.ADMIN_EMAIL || 'admin@alomsenglishcenter.com',
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
  adminInitialPin: process.env.ADMIN_INITIAL_PIN || '',
  studyCoachExternalUrl: process.env.STUDY_COACH_EXTERNAL_URL?.trim() || '',
  studyCoachApiKey: process.env.STUDY_COACH_API_KEY?.trim() || '',
  studyCoachModel: process.env.STUDY_COACH_MODEL?.trim() || '',
  resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
  emailFrom: process.env.EMAIL_FROM?.trim() || '',
  googleOAuthClientId: process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '',
  googleOAuthClientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '',
  facebookAppId: process.env.FACEBOOK_APP_ID?.trim() || '',
  facebookAppSecret: process.env.FACEBOOK_APP_SECRET?.trim() || '',
  uploadDir: path.join(projectRoot, 'storage', 'uploads'),
  backupDir: path.join(projectRoot, 'storage', 'backups'),
} as const;

export const PLATFORM_VERSION = '3.0.0';
