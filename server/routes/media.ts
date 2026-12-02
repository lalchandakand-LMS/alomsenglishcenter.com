import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb } from '../db/adapter.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { getSiteSettings } from './catalog.js';
import type { MediaAssetItem, SiteSettings } from '../../src/types/lms.js';

export const mediaRouter = Router();

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB (supports Course Masterbook PDFs)

function detectUploadedExtension(buf: Buffer, declaredMime: string): string | null {
  let detectedMime: string | null = null;
  let extension: string | null = null;

  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    detectedMime = 'image/png';
    extension = 'png';
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detectedMime = 'image/jpeg';
    extension = 'jpg';
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detectedMime = 'image/webp';
    extension = 'webp';
  } else if (buf.length >= 5 && buf.subarray(0, 4).toString('ascii') === '%PDF') {
    detectedMime = 'application/pdf';
    extension = 'pdf';
  }

  return detectedMime === declaredMime ? extension : null;
}

mediaRouter.get('/library', requireRole('teacher', 'admin'), async (_req, res) => {
  try {
    const settings = await getSiteSettings();
    res.json({ assets: settings.mediaLibrary || [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load media library.' });
  }
});

mediaRouter.post('/upload', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body as {
      dataUrl?: string;
      filename?: string;
      folder?: string;
    };

    const folder = (body.folder || 'carousel').replace(/[^a-zA-Z0-9_-]/g, '') || 'carousel';
    const isStaffUploader = ['teacher', 'admin'].includes(req.user?.role || '');
    if (folder !== 'avatars' && !isStaffUploader) {
      res.status(403).json({ error: 'Only teachers or administrators can upload site media.' });
      return;
    }

    const dataUrl = (body.dataUrl || '').trim();
    const match = /^data:((?:image\/[a-zA-Z0-9.+-]+)|application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Invalid file payload. Expected PNG, JPEG, WEBP, or PDF data URI.',
      });
      return;
    }

    const declaredMime = match[1].toLowerCase();
    const allowedMimes = isStaffUploader
      ? ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
      : ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(declaredMime)) {
      res.status(400).json({ error: 'Only PNG, JPG, WEBP, and staff PDF uploads are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    const maxAllowed = declaredMime === 'application/pdf' ? MAX_UPLOAD_BYTES : 5 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxAllowed) {
      res.status(400).json({ error: 'File size exceeds allowed limit (5 MB for images, 12 MB for PDF).' });
      return;
    }

    const ext = detectUploadedExtension(buffer, declaredMime);
    if (!ext) {
      res.status(400).json({
        error: 'Rejected unsupported or invalid binary. Only PNG, JPG, WEBP, or PDF allowed.',
      });
      return;
    }

    fs.mkdirSync(ENV.uploadDir, { recursive: true });
    const safeBase = (body.filename || 'media')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .slice(0, 40) || 'image';

    const storedName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}.${ext}`;
    const fullPath = path.join(ENV.uploadDir, storedName);
    fs.writeFileSync(fullPath, buffer);

    const publicUrl = `/uploads/${storedName}`;

    const asset: MediaAssetItem = {
      id: `media-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name: (body.filename || storedName).slice(0, 80),
      url: publicUrl,
      folder,
      addedAtIso: new Date().toISOString(),
    };

    if (isStaffUploader && folder !== 'avatars') {
      const db = getDb();
      const settings = await getSiteSettings(db);
      const updated: SiteSettings = {
        ...settings,
        mediaLibrary: [asset, ...(settings.mediaLibrary || [])].slice(0, 80),
      };
      await db.run(
        "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
        [JSON.stringify(updated), new Date().toISOString()]
      );
    }

    res.status(201).json({ url: publicUrl, asset });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Media upload failed.' });
  }
});

mediaRouter.delete('/:filename', requireRole('admin'), async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName.includes('..')) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetPath = path.join(ENV.uploadDir, safeName);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }

    const db = getDb();
    const settings = await getSiteSettings(db);
    const updated: SiteSettings = {
      ...settings,
      mediaLibrary: (settings.mediaLibrary || []).filter(
        (a) => !a.url.endsWith(`/${safeName}`)
      ),
    };
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [JSON.stringify(updated), new Date().toISOString()]
    );
    res.json({ deleted: safeName });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete media file.' });
  }
});
