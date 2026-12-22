import type { NextFunction, Response } from 'express';
import { getSiteSettings } from '../routes/catalog.js';
import { verifyAdminPinGrant, type AuthenticatedRequest } from './auth.js';

export async function requireAdminPin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getSiteSettings();
    if (settings.securitySettings?.requirePinAndOtp === false) {
      next();
      return;
    }
    const token = String(req.headers['x-admin-pin-token'] || '');
    if (!verifyAdminPinGrant(token, req.user!.uid)) {
      res.status(403).json({
        error: 'Admin Security PIN verification required.',
        pinRequired: true,
      });
      return;
    }
    next();
  } catch {
    res.status(500).json({ error: 'Unable to validate Admin PIN session.' });
  }
}
