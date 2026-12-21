import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { ENV, PLATFORM_VERSION, resolveCustomAdminEntryPath } from './config/env.js';
import { getDb, runMigrations, type DatabaseAdapter } from './db/adapter.js';
import { attachUser, parseCookies, SESSION_COOKIE_NAME, type AuthenticatedRequest } from './middleware/auth.js';
import { createAppControlMiddleware } from './middleware/appControls.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter, getSiteSettings } from './routes/catalog.js';
import { examsRouter } from './routes/exams.js';
import { employeeAdminRouter, employeePortalRouter } from './routes/employees.js';
import { installerRouter } from './routes/installer.js';
import { learningRouter } from './routes/learning.js';
import { liveClassroomRouter } from './routes/liveClassroom.js';
import { startLiveClassReminderScheduler } from './services/liveClassReminders.js';
import { notificationsRouter } from './routes/notifications.js';
import { mediaRouter } from './routes/media.js';
import { marketingAdminRouter, marketingEmployeeRouter } from './routes/marketing.js';
import { studyCoachRouter } from './routes/studyCoach.js';
import { supportRouter, supportAdminRouter } from './routes/support.js';
import { portalsRouter } from './routes/teacherAndPortals.js';
import { updatesRouter } from './routes/updates.js';
import type { CategoryDefinition, LegalPage } from '../src/types/lms.js';
import { resolveLegalPageDocumentTitle } from '../src/utils/lmsLogic.js';

export interface CreateAppOptions {
  db?: DatabaseAdapter;
  serveFrontend?: boolean;
}

export interface ResolvedCategorySeo {
  title: string;
  description: string;
  imageCandidate: string;
  robots?: 'index, follow' | 'noindex, nofollow';
}

/** Resolve Admin-managed category metadata while preserving useful automatic defaults. */
export function resolveCategorySeo(
  category: Pick<CategoryDefinition, 'nameBn' | 'nameEn' | 'descriptionEn' | 'seoTitle' | 'seoDescription' | 'seoImageUrl' | 'seoRobots'>,
  courseCount: number,
  brand: string,
  fallbackImageUrl: string,
): ResolvedCategorySeo {
  const categoryLabel = category.nameBn && category.nameBn !== category.nameEn
    ? category.nameBn + ' (' + category.nameEn + ')'
    : category.nameEn;
  const fallbackTitle = categoryLabel + ' Courses';
  const fallbackDescription = courseCount
    ? ('Explore ' + categoryLabel + ' courses at ' + brand + '. Compare ' + courseCount + ' published course' + (courseCount === 1 ? '' : 's') + ' and start learning online in Bangladesh.').slice(0, 160)
    : ('Explore ' + categoryLabel + ' learning programs and course updates from ' + brand + ' in Bangladesh.').slice(0, 160);
  return {
    title: (category.seoTitle?.trim() || fallbackTitle) + ' | ' + brand,
    description: (category.seoDescription?.trim() || category.descriptionEn?.trim() || fallbackDescription).slice(0, 320),
    imageCandidate: category.seoImageUrl?.trim() || fallbackImageUrl,
    robots: category.seoRobots,
  };
}

export interface SeoMetadataInput {
  title: string;
  /** Optional social-card title; document title remains Admin-configurable. */
  socialTitle?: string;
  description: string;
  canonicalUrl: string;
  imageUrl: string;
  robots?: 'index, follow' | 'noindex, nofollow';
  schema: Record<string, unknown>;
  openGraphType?: 'website' | 'product';
  googleSiteVerification?: string;
}

/** Keep authenticated portal routes out of search indexes without blocking /teachers. */
export function buildRobotsTxt(siteUrl: string): string {
  const newline = String.fromCharCode(10);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin-secret',
    'Disallow: /guardian',
    'Disallow: /branch-manager',
    'Disallow: /employee',
    'Disallow: /student',
    'Disallow: /teacher$',
    'Disallow: /teacher/',
    'Disallow: /teacher-studio',
    'Disallow: /my-learning',
    'Disallow: /classroom',
    'Disallow: /live-classes',
    'Disallow: /verify-cert',
    'Disallow: /api/',
    'Sitemap: ' + siteUrl + '/sitemap.xml',
  ].join(newline) + newline;
}

/** Inject one analytics provider for public pages. GTM takes precedence to avoid double-counting GA4. */
export function injectAnalyticsTracking(html: string, settings: { gaMeasurementId?: string; gtmContainerId?: string }): string {
  const gtmId = String(settings.gtmContainerId || '').trim().toUpperCase();
  const gaId = String(settings.gaMeasurementId || '').trim().toUpperCase();
  let script = '';
  if (/^GTM-[A-Z0-9]+$/.test(gtmId)) {
    script = '<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({"gtm.start":new Date().getTime(),event:"gtm.js"});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!=="dataLayer"?"&l="+l:"";j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id="+i+dl;f.parentNode.insertBefore(j,f);})(window,document,"script","dataLayer","' + gtmId + '");</script>';
  } else if (/^G-[A-Z0-9]+$/.test(gaId)) {
    script = '<script async src="https://www.googletagmanager.com/gtag/js?id=' + gaId + '"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","' + gaId + '");</script>';
  }
  if (!script) return html;
  // Remove any existing Google tracking snippets so a publish never duplicates tags.
  html = html.replace(/<script[^>]+src=["']https:\/\/www\.googletagmanager\.com\/(?:gtag\/js|gtm\.js)[^"']*["'][^>]*><\/script>/gi, '');
  return html.replace(/<\/head>/i, script + '</head>');
}

/** Replace the Vite shell's metadata with one canonical, page-specific SEO set. */
export function injectSeoMetadata(html: string, input: SeoMetadataInput): string {
  const escapeHtml = (value: string) => value
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const title = input.title.trim();
  const socialTitle = input.socialTitle?.trim() || title;
  const description = input.description.trim();
  const robots = input.robots || 'index, follow';
  const googleSiteVerification = input.googleSiteVerification?.trim();
  const metadata = [
    '<meta name="description" content="' + escapeHtml(description) + '">',
    '<meta name="robots" content="' + escapeHtml(robots) + ', max-image-preview:large">',
    ...(googleSiteVerification ? ['<meta name="google-site-verification" content="' + escapeHtml(googleSiteVerification) + '">'] : []),
    '<link rel="canonical" href="' + escapeHtml(input.canonicalUrl) + '">',
    '<meta property="og:type" content="' + (input.openGraphType || 'website') + '">',
    '<meta property="og:title" content="' + escapeHtml(socialTitle) + '">',
    '<meta property="og:description" content="' + escapeHtml(description) + '">',
    '<meta property="og:url" content="' + escapeHtml(input.canonicalUrl) + '">',
    '<meta property="og:image" content="' + escapeHtml(input.imageUrl) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + escapeHtml(socialTitle) + '">',
    '<meta name="twitter:description" content="' + escapeHtml(description) + '">',
    '<meta name="twitter:image" content="' + escapeHtml(input.imageUrl) + '">',
    '<script id="aec-page-seo-schema" type="application/ld+json">' + JSON.stringify(input.schema).replace(/</g, '\\u003c') + '</script>',
  ].join('');
  const patterns = [
    /<meta\s+name=["']description["'][^>]*>/gi,
    /<meta\s+name=["']robots["'][^>]*>/gi,
    /<meta\s+name=["']google-site-verification["'][^>]*>/gi,
    /<link\s+rel=["']canonical["'][^>]*>/gi,
    /<meta\s+property=["']og:(?:type|title|description|url|image)["'][^>]*>/gi,
    /<meta\s+name=["']twitter:(?:card|title|description|image)["'][^>]*>/gi,
    /<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
  ];
  for (const pattern of patterns) html = html.replace(pattern, '');
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>');
  } else {
    html = html.replace('</head>', '<title>' + escapeHtml(title) + '</title></head>');
  }
  return html.replace('</head>', metadata + '</head>');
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

  // Production security headers. HSTS is emitted only on HTTPS requests so
  // local development and HTTP health checks are not accidentally pinned.
  app.use((req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "form-action 'self' https:",
        "script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com",
        "script-src-attr 'none'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https: wss:",
        "media-src 'self' data: blob: https:",
        "worker-src 'self' blob:",
        "frame-src 'self' https:",
        "manifest-src 'self'",
      ].join('; ')
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(self)');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Origin-Agent-Cluster', '?1');
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
    if (ENV.nodeEnv === 'production' && (req.secure || forwardedProto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Attach authenticated user from signed HTTP-only cookie or Bearer header
  app.use(attachUser);
  app.use('/api', createAppControlMiddleware(db));

  // Reject cross-origin browser mutations while preserving Bearer-token clients.
  app.use('/api', (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      next();
      return;
    }

    const cookieSession = Boolean(parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME]);
    const originHeader = req.get('origin');
    if (!originHeader) {
      if (cookieSession && req.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
      next();
      return;
    }

    try {
      if (originHeader === 'null') throw new Error('Opaque origin');
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
      const requestProtocol = forwardedProto || req.protocol;
      const expectedOrigin = new URL(requestProtocol + '://' + req.get('host')).origin;
      if (new URL(originHeader).origin !== expectedOrigin) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    next();
  });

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
          courseCatalogReady = catalogMeta.catalogRevision === 'real-channel-catalog-v2';
        } catch {
          courseCatalogReady = false;
        }
      }
      res.json({
        ok: true,
        courseCatalogReady,
        platform: "Alom's English Center",
        // Preserve the persisted version for UI compatibility while exposing the
        // actual running package version for deployment health checks.
        version,
        buildVersion: PLATFORM_VERSION,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Health check unavailable' });
    }
  });

  app.use('/api/installer', installerRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api', catalogRouter);
  app.use('/api', learningRouter);
  app.use('/api/live-classroom', liveClassroomRouter);
  app.use('/api', examsRouter);
  app.use('/api', portalsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin/marketing', marketingAdminRouter);
  app.use('/api', marketingEmployeeRouter);
  app.use('/api/admin/employees', employeeAdminRouter);
  app.use('/api', employeePortalRouter);
  app.use('/api/admin/updates', updatesRouter);
  app.use('/api/study-coach', studyCoachRouter);
  app.use('/api/admin/support', supportAdminRouter);
  app.use('/api', supportRouter);

  // Public SPA page-view beacon. Private portal paths are intentionally rejected.
  app.post('/api/visitor/track', (req, res) => {
    const pagePath = String((req.body as { path?: string })?.path || '').split('?')[0].slice(0, 500);
    const privatePath = /^\/(?:api|uploads|admin|admin-secret|guardian|branch-manager|employee|my-learning|student|classroom|live-classes|teacher|teacher-studio|verify-cert)(?:\/|$)/i.test(pagePath);
    if (!pagePath.startsWith('/') || privatePath || pagePath.includes('..')) {
      res.status(400).json({ error: 'Invalid public page path.' });
      return;
    }
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.ip || req.socket.remoteAddress || 'unknown';
    const visitorHash = crypto.createHmac('sha256', ENV.sessionSecret)
      .update(ip + '|' + String(req.headers['user-agent'] || '').slice(0, 300))
      .digest('hex');
    void db.run(
      'INSERT INTO public_page_views (id, page_path, visitor_hash, viewed_at) VALUES (?, ?, ?, ?)',
      [crypto.randomUUID(), pagePath, visitorHash, new Date().toISOString()]
    ).then(() => res.status(204).end())
      .catch((error) => {
        console.error('[visitor-analytics] unable to record page view:', error);
        res.status(500).json({ error: 'Unable to record page view.' });
      });
  });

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
    const rules = buildRobotsTxt(publicSiteUrl);
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(rules);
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
      const landingRouteByKey: Record<string, string> = {
        'landing-class': '/programs/class-5-8',
        'landing-ssc': '/programs/ssc',
        'landing-hsc': '/programs/hsc',
        'landing-english': '/programs/english',
        'landing-skills': '/programs/skills',
        'landing-free': '/free-lessons',
        'landing-store': '/store',
        'landing-teachers': '/teachers',
      };
      for (const [key, route] of Object.entries(landingRouteByKey)) {
        if (settings.landingPageSeo?.[key as keyof NonNullable<typeof settings.landingPageSeo>]?.robots === 'noindex, nofollow') {
          paths.delete(route);
        }
      }
      for (const category of settings.categories || []) {
        if (category.active && category.seoRobots !== 'noindex, nofollow') paths.add('/courses/' + toSeoSlug(category.slug));
      }
      for (const course of courses) {
        if (course.id && /^[a-zA-Z0-9_-]{2,128}$/.test(course.id)) {
          paths.add('/course/' + encodeURIComponent(course.id));
        }
      }
      // Public, published legal pages are crawlable content and belong in the sitemap.
      // Preserve the same starter pages served by the public route when Admin has not
      // customized the legal-page collection yet; an explicitly empty collection stays empty.
      const sitemapLegalPages: LegalPage[] = settings.legalPages === undefined ? [
        { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 1, published: true },
        { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms & Conditions', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 2, published: true },
        { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 3, published: true },
      ] : [...(settings.legalPages || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
      for (const page of sitemapLegalPages || []) {
        const slug = String(page.slug || '').trim().toLowerCase();
        if (page.published && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 100) {
          paths.add('/' + slug);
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
      // Direct requests for /index.html must not bypass the maintenance gate
      // that is also applied by the SPA fallback below.
      app.get('/index.html', async (req, res, next) => {
        try {
          const runtimeSettings = await getSiteSettings(db);
          const adminEntry = (req as AuthenticatedRequest).user?.role === 'admin';
          if (runtimeSettings.appSettings?.maintenanceMode === true && !adminEntry) {
            res.redirect(302, '/');
            return;
          }
          next();
        } catch {
          res.status(503).type('text/plain').send('Website settings are temporarily unavailable.');
        }
      });
      app.use(express.static(distDir, { index: false }));
      app.get('*', async (req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        try {
          const isAuthenticatedAdmin = (req as AuthenticatedRequest).user?.role === 'admin';
          const runtimeSettings = await getSiteSettings(db);
          const customAdminEntryPath = resolveCustomAdminEntryPath(runtimeSettings.securitySettings?.customAdminPath);
          const activeAdminEntryPath = customAdminEntryPath || '/admin-secret';
          const normalizedRequestPath = req.path.replace(/\/+$/, '') || '/';
          // `/admin` is retained as a legacy entry alias for existing bookmarks.
          // It receives the same server-injected route authorization marker; the
          // client still enforces the authenticated Admin role before rendering.
          const isPrivateAdminEntry = normalizedRequestPath === activeAdminEntryPath || normalizedRequestPath === '/admin';
          if (isPrivateAdminEntry) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
          const maintenance = runtimeSettings.appSettings?.maintenanceMode === true;
          const adminEntry = isAuthenticatedAdmin || isPrivateAdminEntry;
          if (maintenance && !adminEntry) {
            const bangla = (req.get('accept-language') || '').toLowerCase().includes('bn');
            const message = bangla
              ? (runtimeSettings.appSettings?.maintenanceMessageBn || 'ওয়েবসাইটটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।')
              : (runtimeSettings.appSettings?.maintenanceMessageEn || 'The website is temporarily under maintenance. Please try again shortly.');
            const safeMessage = message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            res.status(503).setHeader('Retry-After', '300');
            res.type('html').send('<!doctype html><html lang="' + (bangla ? 'bn' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Maintenance | Alom\'s English Center</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#3b2113,#080d19 65%);color:#fff;font:16px system-ui,sans-serif}.card{max-width:560px;margin:24px;padding:40px;border:1px solid #f9731644;border-radius:24px;background:#ffffff0d;text-align:center;box-shadow:0 20px 80px #0008}h1{color:#fb923c}p{line-height:1.8;color:#e2e8f0}.btn{display:inline-block;margin-top:18px;padding:12px 22px;border-radius:12px;background:#ea580c;color:white;text-decoration:none;font-weight:700}</style></head><body><main class="card"><h1>' + (bangla ? 'সাময়িক রক্ষণাবেক্ষণ' : 'We will be back soon') + '</h1><p>' + safeMessage + '</p></main></body></html>');
            return;
          }
          let html = await fs.promises.readFile(path.join(distDir, 'index.html'), 'utf8');
          // Track public website visits only; exclude the Admin control center and authenticated Admin sessions.
          if (!isPrivateAdminEntry && !isAuthenticatedAdmin) {
            html = injectAnalyticsTracking(html, runtimeSettings.seoMeta || {});
          }
          if (isPrivateAdminEntry || isAuthenticatedAdmin) {
            const runtimeFlags = [
              isPrivateAdminEntry ? 'window.__AEC_SECRET_ADMIN_ENTRY__=true;' : '',
              isAuthenticatedAdmin ? 'window.__AEC_ADMIN_ENTRY_PATH__=' + JSON.stringify(activeAdminEntryPath) + ';' : '',
            ].filter(Boolean).join('');
            html = html.replace('</head>', '<script>' + runtimeFlags + '</script></head>');
          }
          if (req.path === '/') {
            const settings = await getSiteSettings(db);
            const title = settings.seoMeta?.siteTitle?.trim() || 'Aloms English Center';
            const description = settings.seoMeta?.metaDescription?.trim() || "Aloms English Center — English learning, IELTS and Spoken English courses in Bangladesh.";
            const imageValue = settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
            const imageUrl = imageValue.startsWith('https://') || imageValue.startsWith('http://') ? imageValue : new URL(imageValue, publicSiteUrl).href;
            const seo = settings.seoMeta;
            const businessAddress = seo?.schemaOrgAddress || seo?.schemaOrgAddressLocality || '';
            const businessProfileUrl = typeof seo?.googleBusinessProfileUrl === 'string' && /^https:\/\//i.test(seo.googleBusinessProfileUrl) ? seo.googleBusinessProfileUrl : '';
            const mapsUrl = typeof seo?.googleMapsUrl === 'string' && /^https:\/\//i.test(seo.googleMapsUrl) ? seo.googleMapsUrl : '';
            const sameAs = [
              ...(settings.socialLinks || []).filter((item) => item.active && /^https:\/\//i.test(item.url)).map((item) => item.url),
              businessProfileUrl,
            ].filter(Boolean);
            const postalAddress = businessAddress ? {
              '@type': 'PostalAddress',
              ...(seo?.schemaOrgAddress ? { streetAddress: seo.schemaOrgAddress } : {}),
              ...(seo?.schemaOrgAddressLocality ? { addressLocality: seo.schemaOrgAddressLocality } : {}),
              ...(seo?.schemaOrgAddressRegion ? { addressRegion: seo.schemaOrgAddressRegion } : {}),
              ...(seo?.schemaOrgPostalCode ? { postalCode: seo.schemaOrgPostalCode } : {}),
              addressCountry: (seo?.schemaOrgAddressCountry || 'BD').slice(0, 2).toUpperCase(),
            } : undefined;
            const schema = {
              '@context': 'https://schema.org',
              '@type': 'EducationalOrganization',
              name: settings.brandName || title,
              alternateName: title,
              description,
              url: publicSiteUrl,
              ...(imageUrl ? { logo: imageUrl, image: imageUrl } : {}),
              ...(seo?.schemaOrgPhone ? { telephone: seo.schemaOrgPhone } : {}),
              ...(postalAddress ? { address: postalAddress } : {}),
              ...(mapsUrl ? { hasMap: mapsUrl } : {}),
              ...(sameAs.length ? { sameAs } : {}),
            };
            html = injectSeoMetadata(html, { title, socialTitle: 'Aloms English Center', description, canonicalUrl: publicSiteUrl + '/', imageUrl, schema, googleSiteVerification: seo?.googleSearchConsoleVerification });
          }
          const landingPages: Record<string, { key: string; title: string; description: string }> = {
            '/programs/class-5-8': { key: 'landing-class', title: 'Class 5–8 English Programs', description: 'Explore structured English learning programs for classes 5–8 at Alom’s English Center in Bangladesh.' },
            '/programs/ssc': { key: 'landing-ssc', title: 'SSC English Preparation', description: 'Prepare for SSC English with structured lessons, practice, mock exams and expert guidance.' },
            '/programs/hsc': { key: 'landing-hsc', title: 'HSC English Preparation', description: 'Build HSC English skills with guided lessons, grammar practice and exam preparation.' },
            '/programs/english': { key: 'landing-english', title: 'English Learning Programs', description: 'Explore IELTS, Spoken English, Grammar and Academic English courses at Alom’s English Center.' },
            '/programs/skills': { key: 'landing-skills', title: 'Admission & Job Preparation', description: 'Improve English and career skills with admission and job preparation courses in Bangladesh.' },
            '/free-lessons': { key: 'landing-free', title: 'Free English Lessons', description: 'Start learning English with free lessons, previews and practice resources.' },
            '/store': { key: 'landing-store', title: 'English Books & Study Store', description: 'Browse English books, study guides and learning resources from Alom’s English Center.' },
            '/teachers': { key: 'landing-teachers', title: 'Our English Teachers', description: 'Meet the teachers and mentors at Alom’s English Center.' },
          };
          const page = landingPages[req.path.replace(/\/+$/, '') || '/'];
          if (page) {
            const settings = await getSiteSettings(db);
            const pageSeo = settings.landingPageSeo?.[page.key as keyof NonNullable<typeof settings.landingPageSeo>];
            const brand = settings.brandName || "Alom's English Center";
            const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            const title = (pageSeo?.title?.trim() || page.title) + ' | ' + brand;
            const description = pageSeo?.description?.trim() || page.description;
            let canonicalUrl = publicSiteUrl + req.path;
            if (pageSeo?.canonicalUrl) {
              try {
                const candidate = new URL(pageSeo.canonicalUrl);
                if (candidate.protocol === 'https:') canonicalUrl = candidate.href;
              } catch {
                // Keep the canonical URL for the requested clean route.
              }
            }
            const imageValue = pageSeo?.ogImageUrl || settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
            const imageUrl = /^https?:\/\//i.test(imageValue) ? imageValue : new URL(imageValue, publicSiteUrl).href;
            const schema = {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: title,
              description,
              url: canonicalUrl,
              isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
              breadcrumb: {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: publicSiteUrl + '/' },
                  { '@type': 'ListItem', position: 2, name: page.title, item: canonicalUrl },
                ],
              },
            };
            html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl, robots: pageSeo?.robots, schema });
          } else {
            const requestedPath = req.path.replace(/\/+$/, '') || '/';
            const categoryMatch = requestedPath.match(/^\/courses\/([a-z0-9-]+)$/i);
            const courseMatch = requestedPath.match(/^\/course\/([a-zA-Z0-9_-]{2,128})$/);
            const legalPageMatch = requestedPath.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i);
            const nonLegalRouteSlugs = new Set(['admin', 'admin-secret', 'portal-control-x', 'api', 'uploads', 'teacher', 'teacher-studio', 'student', 'my-learning', 'classroom', 'guardian', 'branch-manager', 'employee', 'verify-cert', 'live-classes', 'courses', 'course', 'programs', 'store', 'teachers', 'login', 'register', 'setup', 'install', 'health', 'sitemap-xml', 'robots-txt', 'hsc', 'ssc', 'class', 'class-5-8', 'english', 'skills', 'free', 'category', 'landing-hsc', 'landing-ssc', 'landing-class', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'landing-teachers', 'landing-category']);
            const isLegalPagePath = Boolean(legalPageMatch && !nonLegalRouteSlugs.has(legalPageMatch[1].toLowerCase()) && !isPrivateAdminEntry);
            if (categoryMatch || courseMatch || isLegalPagePath) {
              const settings = await getSiteSettings(db);
              const brand = settings.brandName || "Alom's English Center";
              const imageCandidate = settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
              const toPublicImageUrl = (value: string) => {
                try {
                  const resolved = new URL(value, publicSiteUrl);
                  return resolved.protocol === 'https:' ? resolved.href : publicSiteUrl + '/pwa-512x512.png';
                } catch {
                  return publicSiteUrl + '/pwa-512x512.png';
                }
              };
              const imageUrl = toPublicImageUrl(imageCandidate);
            if (categoryMatch) {
              const category = (settings.categories || []).find((item) =>
                item.active && toSeoSlug(item.slug) === categoryMatch[1].toLowerCase()
              );
              if (category) {
                const categoryCourses = await db.all<{ id: string; title: string; title_bn: string | null }>(
                  'SELECT id, title, title_bn FROM courses WHERE published = 1 AND trashed = 0 AND category = ? ORDER BY created_at DESC',
                  [category.slug]
                );
                const categorySeo = resolveCategorySeo(category, categoryCourses.length, brand, imageCandidate);
                const title = categorySeo.title;
                const description = categorySeo.description;
                const categoryImageUrl = toPublicImageUrl(categorySeo.imageCandidate);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'CollectionPage',
                  name: title,
                  description,
                  url: canonicalUrl,
                  numberOfItems: categoryCourses.length,
                  mainEntity: {
                    '@type': 'ItemList',
                    numberOfItems: categoryCourses.length,
                    itemListElement: categoryCourses.slice(0, 20).map((item, index) => ({
                      '@type': 'ListItem',
                      position: index + 1,
                      name: item.title_bn || item.title,
                      url: publicSiteUrl + '/course/' + encodeURIComponent(item.id),
                    })),
                  },
                  isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl: categoryImageUrl, robots: categorySeo.robots, schema });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Course Category Not Found | ' + brand,
                  description: 'The requested course category is unavailable.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Course Category Not Found' },
                });
              }
            } else if (courseMatch) {
              const course = await db.get<Record<string, unknown>>(
                'SELECT * FROM courses WHERE id = ? AND published = 1 AND trashed = 0',
                [courseMatch[1]]
              );
              if (course) {
                const courseTitleBn = String(course.title_bn || '').trim();
                const courseTitleEn = String(course.title || '').trim();
                const courseTitle = courseTitleBn && courseTitleEn && courseTitleBn !== courseTitleEn
                  ? courseTitleBn + ' (' + courseTitleEn + ')'
                  : courseTitleBn || courseTitleEn || 'English Course';
                const subtitleBn = String(course.subtitle_bn || '').trim();
                const subtitleEn = String(course.subtitle || '').trim();
                const subtitle = [subtitleBn, subtitleEn && subtitleEn !== subtitleBn ? subtitleEn : ''].filter(Boolean).join(' ');
                const seoTitle = String(course.seo_title || '').trim();
                const longDescription = String(course.description || '').trim();
                const seoDescription = String(course.seo_description || '').trim();
                const title = (seoTitle || courseTitle) + ' | ' + brand;
                const description = (seoDescription || longDescription || subtitle || 'Explore course details, lessons and enrollment options at ' + brand + '.').slice(0, 160);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const courseImage = toPublicImageUrl(String(course.thumbnail_url || imageCandidate));
                const categoryName = String(course.category || '');
                const price = Number(course.price_bdt || 0);
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'Course',
                  name: courseTitle,
                  description,
                  url: canonicalUrl,
                  provider: { '@type': 'Organization', name: brand, sameAs: publicSiteUrl },
                  educationalLevel: String(course.level || 'All Levels'),
                  image: courseImage,
                  ...(categoryName ? { about: categoryName } : {}),
                  ...(Number.isFinite(price) && price > 0 ? {
                    offers: { '@type': 'Offer', priceCurrency: 'BDT', price: price.toFixed(2), url: canonicalUrl },
                  } : {}),
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl: courseImage, schema, openGraphType: 'product' });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Course Not Found | ' + brand,
                  description: 'The requested course is unavailable or no longer published.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Course Not Found' },
                });
              }
            } else if (isLegalPagePath && legalPageMatch) {
              const defaultLegalPages: LegalPage[] = settings.legalPages === undefined ? [
                { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', contentBn: '', contentEn: '', showInFooter: true, order: 1, metaTitle: 'Privacy Policy | ' + brand, metaDescription: 'Learn how ' + brand + ' handles account, learning, attendance and payment information.', published: true },
                { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms & Conditions', contentBn: '', contentEn: '', showInFooter: true, order: 2, metaTitle: 'Terms & Conditions | ' + brand, metaDescription: 'Terms for using the ' + brand + ' website and learning services.', published: true },
                { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', contentBn: '', contentEn: '', showInFooter: true, order: 3, metaTitle: 'Refund Policy | ' + brand, metaDescription: 'Read the refund and payment adjustment policy for ' + brand + ' courses.', published: true },
              ] : settings.legalPages;
              const page = (defaultLegalPages || []).find((item) =>
                item.published && (item.slug.toLowerCase() === legalPageMatch[1].toLowerCase() || item.id.toLowerCase() === legalPageMatch[1].toLowerCase())
              );
              if (page) {
                const title = resolveLegalPageDocumentTitle(page.metaTitle, page.titleEn || page.titleBn || 'Information', brand);
                const description = (page.metaDescription || page.contentEn || page.contentBn || 'Information and policies from ' + brand + '.').replace(/\s+/g, ' ').slice(0, 200);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'WebPage',
                  name: page.titleEn || page.titleBn,
                  description,
                  url: canonicalUrl,
                  isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl, schema });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Page Not Found | ' + brand,
                  description: 'The requested page is unavailable.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Page Not Found' },
                });
              }
            }
            }
          }
          res.type('html').send(html);
        } catch {
          res.sendFile(path.join(distDir, 'index.html'));
        }
      });
    }
  }

  // Centralized JSON error handling. This also catches body-parser errors that
  // occur before route handlers, so API clients never receive Express's HTML page.
  const jsonErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const candidateStatus = Number((error as { status?: unknown } | null)?.status);
    const status = Number.isInteger(candidateStatus) && candidateStatus >= 400 && candidateStatus <= 599
      ? candidateStatus
      : 500;
    const isMalformedJson = status === 400 && error instanceof SyntaxError;
    if (status >= 500) {
      console.error('[http] Unhandled request error:', error);
    } else if (!isMalformedJson) {
      console.warn('[http] Request rejected:', req.method, req.path, error);
    }

    res.status(status).json({
      error: isMalformedJson
        ? 'Invalid JSON request body.'
        : status >= 500
          ? 'Internal server error.'
          : error instanceof Error ? error.message : 'Request failed.',
    });
  };
  app.use(jsonErrorHandler);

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
          `Alom's English Center service started`
        );
        if (process.env.NODE_ENV === 'production') startLiveClassReminderScheduler();
      });
    })
    .catch((err) => {
      console.error('Application startup failed.');
      process.exit(1);
    });
}
,
    'Disallow: /teacher/',
    'Disallow: /teacher-studio',
    'Disallow: /my-learning',
    'Disallow: /classroom',
    'Disallow: /live-classes',
    'Disallow: /verify-cert',
    'Disallow: /api/',
    'Sitemap: ' + siteUrl + '/sitemap.xml',
  ].join('\n') + '\n';
}

/** Inject one analytics provider for public pages. GTM takes precedence to avoid double-counting GA4. */
export function injectAnalyticsTracking(html: string, settings: { gaMeasurementId?: string; gtmContainerId?: string }): string {
  const gtmId = String(settings.gtmContainerId || '').trim().toUpperCase();
  const gaId = String(settings.gaMeasurementId || '').trim().toUpperCase();
  let script = '';
  if (/^GTM-[A-Z0-9]+$/.test(gtmId)) {
    script = '<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({"gtm.start":new Date().getTime(),event:"gtm.js"});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!=="dataLayer"?"&l="+l:"";j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id="+i+dl;f.parentNode.insertBefore(j,f);})(window,document,"script","dataLayer","' + gtmId + '");</script>';
  } else if (/^G-[A-Z0-9]+$/.test(gaId)) {
    script = '<script async src="https://www.googletagmanager.com/gtag/js?id=' + gaId + '"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","' + gaId + '");</script>';
  }
  if (!script) return html;
  // Remove any existing Google tracking snippets so a publish never duplicates tags.
  html = html.replace(/<script[^>]+src=["']https:\/\/www\.googletagmanager\.com\/(?:gtag\/js|gtm\.js)[^"']*["'][^>]*><\/script>/gi, '');
  return html.replace(/<\/head>/i, script + '</head>');
}

/** Replace the Vite shell's metadata with one canonical, page-specific SEO set. */
export function injectSeoMetadata(html: string, input: SeoMetadataInput): string {
  const escapeHtml = (value: string) => value
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const title = input.title.trim();
  const socialTitle = input.socialTitle?.trim() || title;
  const description = input.description.trim();
  const robots = input.robots || 'index, follow';
  const googleSiteVerification = input.googleSiteVerification?.trim();
  const metadata = [
    '<meta name="description" content="' + escapeHtml(description) + '">',
    '<meta name="robots" content="' + escapeHtml(robots) + ', max-image-preview:large">',
    ...(googleSiteVerification ? ['<meta name="google-site-verification" content="' + escapeHtml(googleSiteVerification) + '">'] : []),
    '<link rel="canonical" href="' + escapeHtml(input.canonicalUrl) + '">',
    '<meta property="og:type" content="' + (input.openGraphType || 'website') + '">',
    '<meta property="og:title" content="' + escapeHtml(socialTitle) + '">',
    '<meta property="og:description" content="' + escapeHtml(description) + '">',
    '<meta property="og:url" content="' + escapeHtml(input.canonicalUrl) + '">',
    '<meta property="og:image" content="' + escapeHtml(input.imageUrl) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + escapeHtml(socialTitle) + '">',
    '<meta name="twitter:description" content="' + escapeHtml(description) + '">',
    '<meta name="twitter:image" content="' + escapeHtml(input.imageUrl) + '">',
    '<script id="aec-page-seo-schema" type="application/ld+json">' + JSON.stringify(input.schema).replace(/</g, '\\u003c') + '</script>',
  ].join('');
  const patterns = [
    /<meta\s+name=["']description["'][^>]*>/gi,
    /<meta\s+name=["']robots["'][^>]*>/gi,
    /<meta\s+name=["']google-site-verification["'][^>]*>/gi,
    /<link\s+rel=["']canonical["'][^>]*>/gi,
    /<meta\s+property=["']og:(?:type|title|description|url|image)["'][^>]*>/gi,
    /<meta\s+name=["']twitter:(?:card|title|description|image)["'][^>]*>/gi,
    /<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
  ];
  for (const pattern of patterns) html = html.replace(pattern, '');
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>');
  } else {
    html = html.replace('</head>', '<title>' + escapeHtml(title) + '</title></head>');
  }
  return html.replace('</head>', metadata + '</head>');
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

  // Production security headers. HSTS is emitted only on HTTPS requests so
  // local development and HTTP health checks are not accidentally pinned.
  app.use((req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "form-action 'self' https:",
        "script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com",
        "script-src-attr 'none'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https: wss:",
        "media-src 'self' data: blob: https:",
        "worker-src 'self' blob:",
        "frame-src 'self' https:",
        "manifest-src 'self'",
      ].join('; ')
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(self)');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Origin-Agent-Cluster', '?1');
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
    if (ENV.nodeEnv === 'production' && (req.secure || forwardedProto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Attach authenticated user from signed HTTP-only cookie or Bearer header
  app.use(attachUser);
  app.use('/api', createAppControlMiddleware(db));

  // Reject cross-origin browser mutations while preserving Bearer-token clients.
  app.use('/api', (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      next();
      return;
    }

    const cookieSession = Boolean(parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME]);
    const originHeader = req.get('origin');
    if (!originHeader) {
      if (cookieSession && req.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
      next();
      return;
    }

    try {
      if (originHeader === 'null') throw new Error('Opaque origin');
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
      const requestProtocol = forwardedProto || req.protocol;
      const expectedOrigin = new URL(requestProtocol + '://' + req.get('host')).origin;
      if (new URL(originHeader).origin !== expectedOrigin) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    next();
  });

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
          courseCatalogReady = catalogMeta.catalogRevision === 'real-channel-catalog-v2';
        } catch {
          courseCatalogReady = false;
        }
      }
      res.json({
        ok: true,
        courseCatalogReady,
        platform: "Alom's English Center",
        // Preserve the persisted version for UI compatibility while exposing the
        // actual running package version for deployment health checks.
        version,
        buildVersion: PLATFORM_VERSION,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Health check unavailable' });
    }
  });

  app.use('/api/installer', installerRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api', catalogRouter);
  app.use('/api', learningRouter);
  app.use('/api/live-classroom', liveClassroomRouter);
  app.use('/api', examsRouter);
  app.use('/api', portalsRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin/marketing', marketingAdminRouter);
  app.use('/api', marketingEmployeeRouter);
  app.use('/api/admin/employees', employeeAdminRouter);
  app.use('/api', employeePortalRouter);
  app.use('/api/admin/updates', updatesRouter);
  app.use('/api/study-coach', studyCoachRouter);
  app.use('/api/admin/support', supportAdminRouter);
  app.use('/api', supportRouter);

  // Public SPA page-view beacon. Private portal paths are intentionally rejected.
  app.post('/api/visitor/track', (req, res) => {
    const pagePath = String((req.body as { path?: string })?.path || '').split('?')[0].slice(0, 500);
    const privatePath = /^\/(?:api|uploads|admin|admin-secret|guardian|branch-manager|employee|my-learning|student|classroom|live-classes|teacher|teacher-studio|verify-cert)(?:\/|$)/i.test(pagePath);
    if (!pagePath.startsWith('/') || privatePath || pagePath.includes('..')) {
      res.status(400).json({ error: 'Invalid public page path.' });
      return;
    }
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.ip || req.socket.remoteAddress || 'unknown';
    const visitorHash = crypto.createHmac('sha256', ENV.sessionSecret)
      .update(ip + '|' + String(req.headers['user-agent'] || '').slice(0, 300))
      .digest('hex');
    void db.run(
      'INSERT INTO public_page_views (id, page_path, visitor_hash, viewed_at) VALUES (?, ?, ?, ?)',
      [crypto.randomUUID(), pagePath, visitorHash, new Date().toISOString()]
    ).then(() => res.status(204).end())
      .catch((error) => {
        console.error('[visitor-analytics] unable to record page view:', error);
        res.status(500).json({ error: 'Unable to record page view.' });
      });
  });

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
    const rules = buildRobotsTxt(publicSiteUrl);
    res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(rules);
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
      const landingRouteByKey: Record<string, string> = {
        'landing-class': '/programs/class-5-8',
        'landing-ssc': '/programs/ssc',
        'landing-hsc': '/programs/hsc',
        'landing-english': '/programs/english',
        'landing-skills': '/programs/skills',
        'landing-free': '/free-lessons',
        'landing-store': '/store',
        'landing-teachers': '/teachers',
      };
      for (const [key, route] of Object.entries(landingRouteByKey)) {
        if (settings.landingPageSeo?.[key as keyof NonNullable<typeof settings.landingPageSeo>]?.robots === 'noindex, nofollow') {
          paths.delete(route);
        }
      }
      for (const category of settings.categories || []) {
        if (category.active && category.seoRobots !== 'noindex, nofollow') paths.add('/courses/' + toSeoSlug(category.slug));
      }
      for (const course of courses) {
        if (course.id && /^[a-zA-Z0-9_-]{2,128}$/.test(course.id)) {
          paths.add('/course/' + encodeURIComponent(course.id));
        }
      }
      // Public, published legal pages are crawlable content and belong in the sitemap.
      // Preserve the same starter pages served by the public route when Admin has not
      // customized the legal-page collection yet; an explicitly empty collection stays empty.
      const sitemapLegalPages: LegalPage[] = settings.legalPages === undefined ? [
        { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 1, published: true },
        { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms & Conditions', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 2, published: true },
        { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', contentBn: '', contentEn: '', metaTitle: '', metaDescription: '', showInFooter: true, order: 3, published: true },
      ] : [...(settings.legalPages || [])].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
      for (const page of sitemapLegalPages || []) {
        const slug = String(page.slug || '').trim().toLowerCase();
        if (page.published && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 100) {
          paths.add('/' + slug);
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
      // Direct requests for /index.html must not bypass the maintenance gate
      // that is also applied by the SPA fallback below.
      app.get('/index.html', async (req, res, next) => {
        try {
          const runtimeSettings = await getSiteSettings(db);
          const adminEntry = (req as AuthenticatedRequest).user?.role === 'admin';
          if (runtimeSettings.appSettings?.maintenanceMode === true && !adminEntry) {
            res.redirect(302, '/');
            return;
          }
          next();
        } catch {
          res.status(503).type('text/plain').send('Website settings are temporarily unavailable.');
        }
      });
      app.use(express.static(distDir, { index: false }));
      app.get('*', async (req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        try {
          const isAuthenticatedAdmin = (req as AuthenticatedRequest).user?.role === 'admin';
          const runtimeSettings = await getSiteSettings(db);
          const customAdminEntryPath = resolveCustomAdminEntryPath(runtimeSettings.securitySettings?.customAdminPath);
          const activeAdminEntryPath = customAdminEntryPath || '/admin-secret';
          const normalizedRequestPath = req.path.replace(/\/+$/, '') || '/';
          // `/admin` is retained as a legacy entry alias for existing bookmarks.
          // It receives the same server-injected route authorization marker; the
          // client still enforces the authenticated Admin role before rendering.
          const isPrivateAdminEntry = normalizedRequestPath === activeAdminEntryPath || normalizedRequestPath === '/admin';
          if (isPrivateAdminEntry) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
          const maintenance = runtimeSettings.appSettings?.maintenanceMode === true;
          const adminEntry = isAuthenticatedAdmin || isPrivateAdminEntry;
          if (maintenance && !adminEntry) {
            const bangla = (req.get('accept-language') || '').toLowerCase().includes('bn');
            const message = bangla
              ? (runtimeSettings.appSettings?.maintenanceMessageBn || 'ওয়েবসাইটটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।')
              : (runtimeSettings.appSettings?.maintenanceMessageEn || 'The website is temporarily under maintenance. Please try again shortly.');
            const safeMessage = message.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            res.status(503).setHeader('Retry-After', '300');
            res.type('html').send('<!doctype html><html lang="' + (bangla ? 'bn' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Maintenance | Alom\'s English Center</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#3b2113,#080d19 65%);color:#fff;font:16px system-ui,sans-serif}.card{max-width:560px;margin:24px;padding:40px;border:1px solid #f9731644;border-radius:24px;background:#ffffff0d;text-align:center;box-shadow:0 20px 80px #0008}h1{color:#fb923c}p{line-height:1.8;color:#e2e8f0}.btn{display:inline-block;margin-top:18px;padding:12px 22px;border-radius:12px;background:#ea580c;color:white;text-decoration:none;font-weight:700}</style></head><body><main class="card"><h1>' + (bangla ? 'সাময়িক রক্ষণাবেক্ষণ' : 'We will be back soon') + '</h1><p>' + safeMessage + '</p></main></body></html>');
            return;
          }
          let html = await fs.promises.readFile(path.join(distDir, 'index.html'), 'utf8');
          // Track public website visits only; exclude the Admin control center and authenticated Admin sessions.
          if (!isPrivateAdminEntry && !isAuthenticatedAdmin) {
            html = injectAnalyticsTracking(html, runtimeSettings.seoMeta || {});
          }
          if (isPrivateAdminEntry || isAuthenticatedAdmin) {
            const runtimeFlags = [
              isPrivateAdminEntry ? 'window.__AEC_SECRET_ADMIN_ENTRY__=true;' : '',
              isAuthenticatedAdmin ? 'window.__AEC_ADMIN_ENTRY_PATH__=' + JSON.stringify(activeAdminEntryPath) + ';' : '',
            ].filter(Boolean).join('');
            html = html.replace('</head>', '<script>' + runtimeFlags + '</script></head>');
          }
          if (req.path === '/') {
            const settings = await getSiteSettings(db);
            const title = settings.seoMeta?.siteTitle?.trim() || 'Aloms English Center';
            const description = settings.seoMeta?.metaDescription?.trim() || "Aloms English Center — English learning, IELTS and Spoken English courses in Bangladesh.";
            const imageValue = settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
            const imageUrl = imageValue.startsWith('https://') || imageValue.startsWith('http://') ? imageValue : new URL(imageValue, publicSiteUrl).href;
            const seo = settings.seoMeta;
            const businessAddress = seo?.schemaOrgAddress || seo?.schemaOrgAddressLocality || '';
            const businessProfileUrl = typeof seo?.googleBusinessProfileUrl === 'string' && /^https:\/\//i.test(seo.googleBusinessProfileUrl) ? seo.googleBusinessProfileUrl : '';
            const mapsUrl = typeof seo?.googleMapsUrl === 'string' && /^https:\/\//i.test(seo.googleMapsUrl) ? seo.googleMapsUrl : '';
            const sameAs = [
              ...(settings.socialLinks || []).filter((item) => item.active && /^https:\/\//i.test(item.url)).map((item) => item.url),
              businessProfileUrl,
            ].filter(Boolean);
            const postalAddress = businessAddress ? {
              '@type': 'PostalAddress',
              ...(seo?.schemaOrgAddress ? { streetAddress: seo.schemaOrgAddress } : {}),
              ...(seo?.schemaOrgAddressLocality ? { addressLocality: seo.schemaOrgAddressLocality } : {}),
              ...(seo?.schemaOrgAddressRegion ? { addressRegion: seo.schemaOrgAddressRegion } : {}),
              ...(seo?.schemaOrgPostalCode ? { postalCode: seo.schemaOrgPostalCode } : {}),
              addressCountry: (seo?.schemaOrgAddressCountry || 'BD').slice(0, 2).toUpperCase(),
            } : undefined;
            const schema = {
              '@context': 'https://schema.org',
              '@type': 'EducationalOrganization',
              name: settings.brandName || title,
              alternateName: title,
              description,
              url: publicSiteUrl,
              ...(imageUrl ? { logo: imageUrl, image: imageUrl } : {}),
              ...(seo?.schemaOrgPhone ? { telephone: seo.schemaOrgPhone } : {}),
              ...(postalAddress ? { address: postalAddress } : {}),
              ...(mapsUrl ? { hasMap: mapsUrl } : {}),
              ...(sameAs.length ? { sameAs } : {}),
            };
            html = injectSeoMetadata(html, { title, socialTitle: 'Aloms English Center', description, canonicalUrl: publicSiteUrl + '/', imageUrl, schema, googleSiteVerification: seo?.googleSearchConsoleVerification });
          }
          const landingPages: Record<string, { key: string; title: string; description: string }> = {
            '/programs/class-5-8': { key: 'landing-class', title: 'Class 5–8 English Programs', description: 'Explore structured English learning programs for classes 5–8 at Alom’s English Center in Bangladesh.' },
            '/programs/ssc': { key: 'landing-ssc', title: 'SSC English Preparation', description: 'Prepare for SSC English with structured lessons, practice, mock exams and expert guidance.' },
            '/programs/hsc': { key: 'landing-hsc', title: 'HSC English Preparation', description: 'Build HSC English skills with guided lessons, grammar practice and exam preparation.' },
            '/programs/english': { key: 'landing-english', title: 'English Learning Programs', description: 'Explore IELTS, Spoken English, Grammar and Academic English courses at Alom’s English Center.' },
            '/programs/skills': { key: 'landing-skills', title: 'Admission & Job Preparation', description: 'Improve English and career skills with admission and job preparation courses in Bangladesh.' },
            '/free-lessons': { key: 'landing-free', title: 'Free English Lessons', description: 'Start learning English with free lessons, previews and practice resources.' },
            '/store': { key: 'landing-store', title: 'English Books & Study Store', description: 'Browse English books, study guides and learning resources from Alom’s English Center.' },
            '/teachers': { key: 'landing-teachers', title: 'Our English Teachers', description: 'Meet the teachers and mentors at Alom’s English Center.' },
          };
          const page = landingPages[req.path.replace(/\/+$/, '') || '/'];
          if (page) {
            const settings = await getSiteSettings(db);
            const pageSeo = settings.landingPageSeo?.[page.key as keyof NonNullable<typeof settings.landingPageSeo>];
            const brand = settings.brandName || "Alom's English Center";
            const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            const title = (pageSeo?.title?.trim() || page.title) + ' | ' + brand;
            const description = pageSeo?.description?.trim() || page.description;
            let canonicalUrl = publicSiteUrl + req.path;
            if (pageSeo?.canonicalUrl) {
              try {
                const candidate = new URL(pageSeo.canonicalUrl);
                if (candidate.protocol === 'https:') canonicalUrl = candidate.href;
              } catch {
                // Keep the canonical URL for the requested clean route.
              }
            }
            const imageValue = pageSeo?.ogImageUrl || settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
            const imageUrl = /^https?:\/\//i.test(imageValue) ? imageValue : new URL(imageValue, publicSiteUrl).href;
            const schema = {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: title,
              description,
              url: canonicalUrl,
              isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
              breadcrumb: {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: publicSiteUrl + '/' },
                  { '@type': 'ListItem', position: 2, name: page.title, item: canonicalUrl },
                ],
              },
            };
            html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl, robots: pageSeo?.robots, schema });
          } else {
            const requestedPath = req.path.replace(/\/+$/, '') || '/';
            const categoryMatch = requestedPath.match(/^\/courses\/([a-z0-9-]+)$/i);
            const courseMatch = requestedPath.match(/^\/course\/([a-zA-Z0-9_-]{2,128})$/);
            const legalPageMatch = requestedPath.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i);
            const nonLegalRouteSlugs = new Set(['admin', 'admin-secret', 'portal-control-x', 'api', 'uploads', 'teacher', 'teacher-studio', 'student', 'my-learning', 'classroom', 'guardian', 'branch-manager', 'employee', 'verify-cert', 'live-classes', 'courses', 'course', 'programs', 'store', 'teachers', 'login', 'register', 'setup', 'install', 'health', 'sitemap-xml', 'robots-txt', 'hsc', 'ssc', 'class', 'class-5-8', 'english', 'skills', 'free', 'category', 'landing-hsc', 'landing-ssc', 'landing-class', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'landing-teachers', 'landing-category']);
            const isLegalPagePath = Boolean(legalPageMatch && !nonLegalRouteSlugs.has(legalPageMatch[1].toLowerCase()) && !isPrivateAdminEntry);
            if (categoryMatch || courseMatch || isLegalPagePath) {
              const settings = await getSiteSettings(db);
              const brand = settings.brandName || "Alom's English Center";
              const imageCandidate = settings.seoMeta?.ogImageUrl || '/pwa-512x512.png';
              const toPublicImageUrl = (value: string) => {
                try {
                  const resolved = new URL(value, publicSiteUrl);
                  return resolved.protocol === 'https:' ? resolved.href : publicSiteUrl + '/pwa-512x512.png';
                } catch {
                  return publicSiteUrl + '/pwa-512x512.png';
                }
              };
              const imageUrl = toPublicImageUrl(imageCandidate);
            if (categoryMatch) {
              const category = (settings.categories || []).find((item) =>
                item.active && toSeoSlug(item.slug) === categoryMatch[1].toLowerCase()
              );
              if (category) {
                const categoryCourses = await db.all<{ id: string; title: string; title_bn: string | null }>(
                  'SELECT id, title, title_bn FROM courses WHERE published = 1 AND trashed = 0 AND category = ? ORDER BY created_at DESC',
                  [category.slug]
                );
                const categorySeo = resolveCategorySeo(category, categoryCourses.length, brand, imageCandidate);
                const title = categorySeo.title;
                const description = categorySeo.description;
                const categoryImageUrl = toPublicImageUrl(categorySeo.imageCandidate);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'CollectionPage',
                  name: title,
                  description,
                  url: canonicalUrl,
                  numberOfItems: categoryCourses.length,
                  mainEntity: {
                    '@type': 'ItemList',
                    numberOfItems: categoryCourses.length,
                    itemListElement: categoryCourses.slice(0, 20).map((item, index) => ({
                      '@type': 'ListItem',
                      position: index + 1,
                      name: item.title_bn || item.title,
                      url: publicSiteUrl + '/course/' + encodeURIComponent(item.id),
                    })),
                  },
                  isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl: categoryImageUrl, robots: categorySeo.robots, schema });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Course Category Not Found | ' + brand,
                  description: 'The requested course category is unavailable.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Course Category Not Found' },
                });
              }
            } else if (courseMatch) {
              const course = await db.get<Record<string, unknown>>(
                'SELECT * FROM courses WHERE id = ? AND published = 1 AND trashed = 0',
                [courseMatch[1]]
              );
              if (course) {
                const courseTitleBn = String(course.title_bn || '').trim();
                const courseTitleEn = String(course.title || '').trim();
                const courseTitle = courseTitleBn && courseTitleEn && courseTitleBn !== courseTitleEn
                  ? courseTitleBn + ' (' + courseTitleEn + ')'
                  : courseTitleBn || courseTitleEn || 'English Course';
                const subtitleBn = String(course.subtitle_bn || '').trim();
                const subtitleEn = String(course.subtitle || '').trim();
                const subtitle = [subtitleBn, subtitleEn && subtitleEn !== subtitleBn ? subtitleEn : ''].filter(Boolean).join(' ');
                const seoTitle = String(course.seo_title || '').trim();
                const longDescription = String(course.description || '').trim();
                const seoDescription = String(course.seo_description || '').trim();
                const title = (seoTitle || courseTitle) + ' | ' + brand;
                const description = (seoDescription || longDescription || subtitle || 'Explore course details, lessons and enrollment options at ' + brand + '.').slice(0, 160);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const courseImage = toPublicImageUrl(String(course.thumbnail_url || imageCandidate));
                const categoryName = String(course.category || '');
                const price = Number(course.price_bdt || 0);
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'Course',
                  name: courseTitle,
                  description,
                  url: canonicalUrl,
                  provider: { '@type': 'Organization', name: brand, sameAs: publicSiteUrl },
                  educationalLevel: String(course.level || 'All Levels'),
                  image: courseImage,
                  ...(categoryName ? { about: categoryName } : {}),
                  ...(Number.isFinite(price) && price > 0 ? {
                    offers: { '@type': 'Offer', priceCurrency: 'BDT', price: price.toFixed(2), url: canonicalUrl },
                  } : {}),
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl: courseImage, schema, openGraphType: 'product' });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Course Not Found | ' + brand,
                  description: 'The requested course is unavailable or no longer published.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Course Not Found' },
                });
              }
            } else if (isLegalPagePath && legalPageMatch) {
              const defaultLegalPages: LegalPage[] = settings.legalPages === undefined ? [
                { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', contentBn: '', contentEn: '', showInFooter: true, order: 1, metaTitle: 'Privacy Policy | ' + brand, metaDescription: 'Learn how ' + brand + ' handles account, learning, attendance and payment information.', published: true },
                { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms & Conditions', contentBn: '', contentEn: '', showInFooter: true, order: 2, metaTitle: 'Terms & Conditions | ' + brand, metaDescription: 'Terms for using the ' + brand + ' website and learning services.', published: true },
                { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', contentBn: '', contentEn: '', showInFooter: true, order: 3, metaTitle: 'Refund Policy | ' + brand, metaDescription: 'Read the refund and payment adjustment policy for ' + brand + ' courses.', published: true },
              ] : settings.legalPages;
              const page = (defaultLegalPages || []).find((item) =>
                item.published && (item.slug.toLowerCase() === legalPageMatch[1].toLowerCase() || item.id.toLowerCase() === legalPageMatch[1].toLowerCase())
              );
              if (page) {
                const title = resolveLegalPageDocumentTitle(page.metaTitle, page.titleEn || page.titleBn || 'Information', brand);
                const description = (page.metaDescription || page.contentEn || page.contentBn || 'Information and policies from ' + brand + '.').replace(/\s+/g, ' ').slice(0, 200);
                const canonicalUrl = publicSiteUrl + requestedPath;
                const schema = {
                  '@context': 'https://schema.org',
                  '@type': 'WebPage',
                  name: page.titleEn || page.titleBn,
                  description,
                  url: canonicalUrl,
                  isPartOf: { '@type': 'WebSite', name: brand, url: publicSiteUrl },
                };
                html = injectSeoMetadata(html, { title, description, canonicalUrl, imageUrl, schema });
              } else {
                res.status(404);
                html = injectSeoMetadata(html, {
                  title: 'Page Not Found | ' + brand,
                  description: 'The requested page is unavailable.',
                  canonicalUrl: publicSiteUrl + requestedPath,
                  imageUrl,
                  robots: 'noindex, nofollow',
                  schema: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Page Not Found' },
                });
              }
            }
            }
          }
          res.type('html').send(html);
        } catch {
          res.sendFile(path.join(distDir, 'index.html'));
        }
      });
    }
  }

  // Centralized JSON error handling. This also catches body-parser errors that
  // occur before route handlers, so API clients never receive Express's HTML page.
  const jsonErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const candidateStatus = Number((error as { status?: unknown } | null)?.status);
    const status = Number.isInteger(candidateStatus) && candidateStatus >= 400 && candidateStatus <= 599
      ? candidateStatus
      : 500;
    const isMalformedJson = status === 400 && error instanceof SyntaxError;
    if (status >= 500) {
      console.error('[http] Unhandled request error:', error);
    } else if (!isMalformedJson) {
      console.warn('[http] Request rejected:', req.method, req.path, error);
    }

    res.status(status).json({
      error: isMalformedJson
        ? 'Invalid JSON request body.'
        : status >= 500
          ? 'Internal server error.'
          : error instanceof Error ? error.message : 'Request failed.',
    });
  };
  app.use(jsonErrorHandler);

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
          `Alom's English Center service started`
        );
        if (process.env.NODE_ENV === 'production') startLiveClassReminderScheduler();
      });
    })
    .catch((err) => {
      console.error('Application startup failed.');
      process.exit(1);
    });
}
