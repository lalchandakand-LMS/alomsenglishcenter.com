import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb } from '../db/adapter.js';
import { requireAuth, requireRole, verifyAdminPinGrant, type AuthenticatedRequest } from '../middleware/auth.js';
import { getSiteSettings } from './catalog.js';
import type { MediaAssetItem, SiteSettings } from '../../src/types/lms.js';

export const mediaRouter = Router();

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

async function hasAdminMediaPin(req: AuthenticatedRequest, res: import('express').Response): Promise<boolean> {
  try {
    const settings = await getSiteSettings();
    if (settings.securitySettings?.requirePinAndOtp === false) return true;
    const pinToken = String(req.headers['x-admin-pin-token'] || '');
    if (verifyAdminPinGrant(pinToken, req.user!.uid)) return true;
    res.status(403).json({ error: 'Admin Security PIN verification required.', pinRequired: true });
    return false;
  } catch {
    res.status(500).json({ error: 'Unable to validate Admin PIN session.' });
    return false;
  }
}

function detectImageExtension(buf: Buffer, declaredMime: string): string | null {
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
  }

  return detectedMime === declaredMime ? extension : null;
}

mediaRouter.get('/library', requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user?.role === 'admin' && !(await hasAdminMediaPin(req, res))) return;
    const settings = await getSiteSettings();
    res.json({ assets: settings.mediaLibrary || [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load media library.' });
  }
});

mediaRouter.post('/upload', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user?.role === 'admin' && !(await hasAdminMediaPin(req, res))) return;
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
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Invalid image payload. Expected PNG, JPEG, or WEBP data URI.',
      });
      return;
    }

    const declaredMime = match[1].toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(declaredMime)) {
      res.status(400).json({ error: 'Only PNG, JPG, and WEBP uploads are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Image file size must be between 1 byte and 5 MB.' });
      return;
    }

    const ext = detectImageExtension(buffer, declaredMime);
    if (!ext) {
      res.status(400).json({
        error: 'Rejected unsupported or invalid image binary. Only PNG, JPG, or WEBP allowed.',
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

mediaRouter.put('/:filename/replace', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!(await hasAdminMediaPin(req, res))) return;
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName.includes('..')) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const db = getDb();
    const settings = await getSiteSettings(db);
    const asset = (settings.mediaLibrary || []).find((item) => item.url.endsWith('/' + safeName));
    if (!asset) {
      res.status(404).json({ error: 'Media asset was not found in the library.' });
      return;
    }
    const dataUrl = String((req.body as { dataUrl?: string }).dataUrl || '').trim();
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid image payload. Expected PNG, JPEG, or WEBP data URI.' });
      return;
    }
    const declaredMime = match[1].toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(declaredMime)) {
      res.status(400).json({ error: 'Only PNG, JPG, and WEBP uploads are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2].replace(/\\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Image file size must be between 1 byte and 5 MB.' });
      return;
    }
    const detectedExtension = detectImageExtension(buffer, declaredMime);
    const currentExtension = path.extname(safeName).slice(1).toLowerCase();
    if (!detectedExtension || detectedExtension !== currentExtension) {
      res.status(400).json({ error: 'Replacement image must be valid and use the same file format as the existing asset.' });
      return;
    }
    const targetPath = path.join(ENV.uploadDir, safeName);
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Original media file is missing from storage.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.json({ url: asset.url, asset });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to replace media file.' });
  }
});

mediaRouter.patch('/:filename', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!(await hasAdminMediaPin(req, res))) return;
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName.includes('..')) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }

    const body = req.body as { name?: string; folder?: string };
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const folder = typeof body.folder === 'string'
      ? body.folder.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
      : '';
    if (!name || !folder) {
      res.status(400).json({ error: 'A media name and valid folder are required.' });
      return;
    }

    const db = getDb();
    const settings = await getSiteSettings(db);
    const assets = settings.mediaLibrary || [];
    const index = assets.findIndex((asset) => asset.url.endsWith(`/${safeName}`));
    if (index < 0) {
      res.status(404).json({ error: 'Media asset was not found in the library.' });
      return;
    }

    const updatedAsset = { ...assets[index], name, folder };
    const updated: SiteSettings = {
      ...settings,
      mediaLibrary: assets.map((asset, assetIndex) => assetIndex === index ? updatedAsset : asset),
    };
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [JSON.stringify(updated), new Date().toISOString()]
    );
    res.json({ asset: updatedAsset });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update media details.' });
  }
});

mediaRouter.delete('/:filename', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!(await hasAdminMediaPin(req, res))) return;
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName.includes('..')) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetPath = path.join(ENV.uploadDir, safeName);
    const db = getDb();
    const settings = await getSiteSettings(db);
    const asset = (settings.mediaLibrary || []).find((item) => item.url.endsWith(`/${safeName}`));
    if (!asset) {
      res.status(404).json({ error: 'Media asset was not found in the library.' });
      return;
    }

    // Exclude the library's own index while checking actual content references.
    const { mediaLibrary: _mediaLibrary, ...contentSettings } = settings;
    const settingsReference = JSON.stringify(contentSettings).includes(safeName);
    const courseReference = await db.get<{ id: string }>(
      'SELECT id FROM courses WHERE thumbnail_url LIKE ? LIMIT 1',
      [`%${safeName}%`]
    );
    const lessonReference = await db.get<{ id: string }>(
      'SELECT id FROM lessons WHERE video_url LIKE ? LIMIT 1',
      [`%${safeName}%`]
    );
    const userReference = await db.get<{ id: string }>(
      'SELECT id FROM users WHERE avatar_url LIKE ? OR teacher_document_url LIKE ? LIMIT 1',
      [`%${safeName}%`, `%${safeName}%`]
    );
    const admissionReference = await db.get<{ id: string }>(
      'SELECT id FROM admission_applications WHERE photo_url LIKE ? LIMIT 1',
      [`%${safeName}%`]
    );
    const assignmentReference = await db.get<{ id: string }>(
      'SELECT id FROM assignment_submissions WHERE attachment_url LIKE ? LIMIT 1',
      [`%${safeName}%`]
    );
    if (settingsReference || courseReference || lessonReference || userReference || admissionReference || assignmentReference) {
      res.status(409).json({ error: 'This image is still used by website content. Replace its usage before deleting it.' });
      return;
    }

    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }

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
