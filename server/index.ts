import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { ENV, PLATFORM_VERSION } from './config/env.js';
import { getDb, runMigrations, type DatabaseAdapter } from './db/adapter.js';
import { attachUser } from './middleware/auth.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter, getSiteSettings } from './routes/catalog.js';
import { examsRouter } from './routes/exams.js';
import { installerRouter } from './routes/installer.js';
import { learningRouter } from './routes/learning.js';
import { mediaRouter } from './routes/media.js';
import { studyCoachRouter } from './routes/studyCoach.js';
import { portalsRouter } from './routes/teacherAndPortals.js';
import { updatesRouter } from './routes/updates.js';

export interface CreateAppOptions {
  db?: DatabaseAdapter;
  serveFrontend?: boolean;
}

export async function createLmsApp(options?: CreateAppOptions): Promise<Express> {
  const db = options?.db ?? getDb();
  await runMigrations(db);

  fs.mkdirSync(ENV.uploadDir, { recursive: true });
  fs.mkdirSync(ENV.backupDir, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));
  app.use(express.urlencoded({ extended: false }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Attach authenticated user from signed HTTP-only cookie or Bearer header
  app.use(attachUser);

  // Uploaded media directory
  app.use('/uploads', express.static(ENV.uploadDir, { maxAge: '7d' }));

  app.get('/api/health', async (_req, res) => {
    // Health responses must never be served from an intermediary cache during
    // production deployment validation.
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      const verRow = await db.get<Record<string, unknown>>(
        "SELECT setting_json FROM site_settings WHERE setting_key = 'platform_version'"
      );
      let version = PLATFORM_VERSION;
      if (verRow?.setting_json) {
        try {
          version = (JSON.parse(String(verRow.setting_json)) as { version?: string }).version || version;
        } catch {
          // ignore
        }
      }
      const catalogRow = await db.get<{ setting_json: string }>(
        "SELECT setting_json FROM site_settings WHERE setting_key = 'real_channel_catalog_seeded'"
      );
      let courseCatalogReady = false;
      if (catalogRow?.setting_json) {
        try {
          const catalogMeta = JSON.parse(String(catalogRow.setting_json)) as { catalogRevision?: string };
          courseCatalogReady = catalogMeta.catalogRevision === 'real-channel-catalog-v1';
        } catch {
          courseCatalogReady = false;
        }
      }
      res.json({
        ok: true,
        courseCatalogReady,
        platform: "Alom's English Center LMS",
        // Preserve the persisted version for UI compatibility while exposing the
        // actual running package version for deployment health checks.
        version,
        buildVersion: PLATFORM_VERSION,
        dbClient: db.client,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Health error' });
    }
  });

  app.use('/api/installer', installerRouter);
  app.use('/api/auth', authRouter);
  app.use('/api', catalogRouter);
  app.use('/api', learningRouter);
  app.use('/api', examsRouter);
  app.use('/api', portalsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin/updates', updatesRouter);
  app.use('/api/study-coach', studyCoachRouter);

  // API 404 handler (never leak HTML on unknown /api routes)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const publicSiteUrl = 'https://alomsenglishcenter.com';
  const toSeoSlug = (value: string) => value.normalize('NFKD').toLowerCase()
    .replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  app.get('/', (req, res, next) => {
    const view = typeof req.query.view === 'string' ? req.query.view : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const course = typeof req.query.course === 'string' ? req.query.course : '';
    if (course && /^[a-zA-Z0-9_-]{2,128}$/.test(course)) {
      res.redirect(301, '/course/' + encodeURIComponent(course));
      return;
    }
    if (view === 'landing-category' || view === 'category') {
      res.redirect(301, category && category.toLowerCase() !== 'all' ? '/courses/' + toSeoSlug(category) : '/courses');
      return;
    }
    const legacyPublicRoutes: Record<string, string> = {
      'landing-teachers': '/teachers', teachers: '/teachers',
      'landing-class': '/programs/class-5-8', class: '/programs/class-5-8',
      'landing-ssc': '/programs/ssc', ssc: '/programs/ssc',
      'landing-hsc': '/programs/hsc', hsc: '/programs/hsc',
      'landing-english': '/programs/english', english: '/programs/english',
      'landing-skills': '/programs/skills', skills: '/programs/skills',
      'landing-free': '/free-lessons', free: '/free-lessons',
      'landing-store': '/store', store: '/store',
    };
    const destination = legacyPublicRoutes[view];
    if (destination) {
      res.redirect(301, destination);
      return;
    }
    next();
  });

  app.get('/robots.txt', (_req, res) => {
    const rules = [
      'User-agent: *', 'Allow: /', 'Disallow: /admin',
      'Disallow: /guardian', 'Disallow: /branch-manager', 'Disallow: /my-learning',
      'Disallow: /classroom', 'Disallow: /verify-cert', 'Disallow: /api/', 'Sitemap: ' + publicSiteUrl + '/sitemap.xml',
    ];
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(rules.join('\n') + '\n');
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      const courses = await db.all<{ id: string }>(
        'SELECT id FROM courses WHERE published = 1 AND trashed = 0 ORDER BY created_at DESC'
      );
      const settings = await getSiteSettings(db);
      const paths = new Set<string>([
        '/', '/courses', '/teachers', '/store', '/free-lessons',
        '/programs/class-5-8', '/programs/ssc', '/programs/hsc',
        '/programs/english', '/programs/skills',
      ]);
      for (const category of settings.categories || []) {
        if (category.active) paths.add('/courses/' + toSeoSlug(category.slug));
      }
      for (const course of courses) {
        if (course.id && /^[a-zA-Z0-9_-]{2,128}$/.test(course.id)) {
          paths.add('/course/' + encodeURIComponent(course.id));
        }
      }
      const xmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      const urls = Array.from(paths).map((route) =>
        '<url><loc>' + xmlEscape(publicSiteUrl + route) + '</loc></url>'
      ).join('');
      res.type('application/xml').set('Cache-Control', 'public, max-age=1800')
        .send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>');
    } catch {
      res.status(500).type('text/plain').send('Unable to generate sitemap.');
    }
  });

  if (options?.serveFrontend !== false) {
    const distDir = path.join(ENV.projectRoot, 'dist');
    if (ENV.nodeEnv !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        root: ENV.projectRoot,
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else if (fs.existsSync(distDir)) {
      // Always revalidate the app shell and PWA update scripts. Hashed build
      // assets remain versioned by Vite; these stable URLs must not be pinned
      // by browser or intermediary caches between deployments.
      app.use((req, res, next) => {
        if (
          req.path === '/' ||
          req.path === '/index.html' ||
          req.path === '/registerSW.js' ||
          req.path === '/sw.js' ||
          req.path === '/manifest.webmanifest'
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
        next();
      });
      app.use(express.static(distDir, { index: false }));
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  createLmsApp()
    .then((app) => {
      app.listen(ENV.port, '0.0.0.0', () => {
        console.log(
          `[Alom's English Center LMS] Server listening on http://localhost:${ENV.port} (DB: ${ENV.dbClient})`
        );
      });
    })
    .catch((err) => {
      console.error('Failed to start LMS server:', err);
      process.exit(1);
    });
}
