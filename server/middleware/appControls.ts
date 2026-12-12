import type { NextFunction, Request, Response } from 'express';
import { getDb, type DatabaseAdapter } from '../db/adapter.js';
import type { AuthenticatedRequest } from './auth.js';

export interface AppRuntimeControls {
  appEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessageBn?: string;
  maintenanceMessageEn?: string;
  studentRegistrationEnabled?: boolean;
  courseCatalogEnabled?: boolean;
  liveClassesEnabled?: boolean;
  paymentsEnabled?: boolean;
  teacherPortalEnabled?: boolean;
}

export interface AppControlDecision {
  allowed: boolean;
  status?: number;
  error?: string;
  feature?: string;
}

/** Pure policy function so the API gates can be covered without a database. */
export function evaluateAppControlRequest(
  path: string,
  role: string | undefined,
  controls: AppRuntimeControls
): AppControlDecision {
  if (role === 'admin') return { allowed: true };

  const normalizedPath = path.split('?')[0] || '/';
  if (normalizedPath === '/auth/register' && (controls.appEnabled === false || controls.maintenanceMode === true || controls.studentRegistrationEnabled === false)) {
    return { allowed: false, status: 503, feature: 'registration', error: 'Student registration is temporarily disabled. Please contact the administrator.' };
  }

  if (controls.maintenanceMode === true
    && normalizedPath !== '/bootstrap'
    && !['/auth/login', '/auth/session', '/auth/logout'].includes(normalizedPath)
    && normalizedPath !== '/health') {
    return {
      allowed: false,
      status: 503,
      feature: 'maintenance',
      error: controls.maintenanceMessageEn || 'The website and app are temporarily unavailable. Please try again shortly.',
    };
  }

  if (controls.appEnabled === false
    && Boolean(role)
    && normalizedPath !== '/bootstrap'
    && !normalizedPath.startsWith('/auth/')) {
    return {
      allowed: false,
      status: 503,
      feature: 'maintenance',
      error: controls.maintenanceMessageEn || 'The app is temporarily unavailable. Please try again shortly.',
    };
  }

  if (controls.teacherPortalEnabled === false && role === 'teacher' && normalizedPath.startsWith('/teacher')) {
    return { allowed: false, status: 503, feature: 'teacherPortal', error: 'Teacher Portal is temporarily disabled by the administrator.' };
  }

  if (controls.courseCatalogEnabled === false
    && (normalizedPath.startsWith('/courses')
      || normalizedPath === '/checkout/quote'
      || normalizedPath === '/checkout/submit'
      || normalizedPath === '/coupons/validate')) {
    return { allowed: false, status: 503, feature: 'courseCatalog', error: 'Course catalog and enrollment are temporarily unavailable.' };
  }

  if (controls.paymentsEnabled === false && normalizedPath === '/checkout/submit') {
    return { allowed: false, status: 503, feature: 'payments', error: 'Course checkout is temporarily disabled. Please contact the administrator.' };
  }

  if (controls.liveClassesEnabled === false && normalizedPath.startsWith('/live-classroom')) {
    return { allowed: false, status: 503, feature: 'liveClasses', error: 'Live classes are temporarily disabled by the administrator.' };
  }

  return { allowed: true };
}

async function readAppRuntimeControls(db: DatabaseAdapter): Promise<AppRuntimeControls> {
  const row = await db.get<{ setting_json: string }>(
    "SELECT setting_json FROM site_settings WHERE setting_key = 'main'"
  );
  if (!row?.setting_json) return {};
  try {
    const settings = JSON.parse(String(row.setting_json)) as { appSettings?: AppRuntimeControls };
    return settings.appSettings || {};
  } catch {
    return {};
  }
}

export function isNativeAppRequest(clientHeader: string | undefined): boolean {
  return clientHeader?.trim().toLowerCase() === 'mobile';
}

/** Server-side enforcement for switches configured in the Native Admin Apps Settings. */
export function createAppControlMiddleware(db: DatabaseAdapter = getDb()) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const path = req.path;
    const role = (req as AuthenticatedRequest).user?.role;
    const nativeRequest = isNativeAppRequest(req.get('X-AEC-Client'));
    const relevant = path === '/auth/register'
      || path.startsWith('/teacher')
      || path.startsWith('/courses')
      || path.startsWith('/checkout')
      || path.startsWith('/coupons/validate')
      || path.startsWith('/live-classroom')
      || (Boolean(role) && role !== 'admin' && path !== '/bootstrap');
    if (role === 'admin' || (!nativeRequest && !relevant)) {
      next();
      return;
    }

    try {
      const controls = await readAppRuntimeControls(db);
      // Maintenance Mode is shared by the website and native app. Keep health,
      // bootstrap, sign-in and Admin routes reachable so the owner can recover.
      if (!nativeRequest && controls.maintenanceMode === true) {
        const publicRecoveryRoute = path === '/health'
          || path === '/bootstrap'
          || path === '/auth/login'
          || path === '/auth/session'
          || path === '/auth/logout';
        if (path === '/auth/register') {
          res.setHeader('Cache-Control', 'no-store');
          res.status(503).json({ error: controls.maintenanceMessageEn || 'The website is temporarily under maintenance.', feature: 'maintenance' });
          return;
        }
        if (!publicRecoveryRoute) {
          const bangla = (req.get('accept-language') || '').toLowerCase().includes('bn');
          res.setHeader('Cache-Control', 'no-store');
          res.status(503).json({
            error: (bangla && controls.maintenanceMessageBn) || controls.maintenanceMessageEn || 'The website is temporarily under maintenance.',
            feature: 'maintenance',
          });
          return;
        }
        next();
        return;
      }
      if (!nativeRequest) {
        next();
        return;
      }
      const decision = evaluateAppControlRequest(path, role, controls);
      if (!decision.allowed) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(decision.status || 503).json({
          error: decision.error || 'This app feature is temporarily unavailable.',
          feature: decision.feature,
        });
        return;
      }
      next();
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json({ error: 'App settings are temporarily unavailable. Please try again.' });
    }
  };
}
