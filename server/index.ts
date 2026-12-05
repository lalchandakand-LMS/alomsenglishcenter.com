import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { ENV, PLATFORM_VERSION } from './config/env.js';
import { getDb, runMigrations, type DatabaseAdapter } from './db/adapter.js';
import { attachUser } from './middleware/auth.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter } from './routes/catalog.js';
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
