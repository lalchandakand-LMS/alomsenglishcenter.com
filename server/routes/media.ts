import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb, type SqlParam } from '../db/adapter.js';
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

async function getMediaUsage(asset: MediaAssetItem, settings: SiteSettings): Promise<string[]> {
  const filename = path.basename(asset.url);
  const { mediaLibrary: _mediaLibrary, ...contentSettings } = settings;
  const usage: string[] = [];
  if (JSON.stringify(contentSettings).includes(filename)) usage.push('Website CMS / Homepage');
  const db = getDb();
  const checks: Array<{ label: string; sql: string; params: SqlParam[] }> = [
    { label: 'Courses', sql: 'SELECT id FROM courses WHERE thumbnail_url LIKE ? LIMIT 1', params: [`%${filename}%`] },
    { label: 'Lessons', sql: 'SELECT id FROM lessons WHERE video_url LIKE ? LIMIT 1', params: [`%${filename}%`] },
    { label: 'User profiles', sql: 'SELECT id FROM users WHERE avatar_url LIKE ? OR teacher_document_url LIKE ? LIMIT 1', params: [`%${filename}%`, `%${filename}%`] },
    { label: 'Admission applications', sql: 'SELECT id FROM admission_applications WHERE photo_url LIKE ? LIMIT 1', params: [`%${filename}%`] },
    { label: 'Assignments', sql: 'SELECT id FROM assignment_submissions WHERE attachment_url LIKE ? LIMIT 1', params: [`%${filename}%`] },
  ];
  for (const check of checks) {
    try { if (await db.get(check.sql, check.params)) usage.push(check.label); } catch { /* Optional table/column on older installations. */ }
  }
  return usage;
}

function readImageDimensions(buffer: Buffer): { width: number; height: number } | undefined {
  if (buffer.length >= 24 && buffer.subarray(0, 4).toString('hex') === '89504e47') {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.length >= 30 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    const kind = buffer.subarray(12, 16).toString('ascii');
    if (kind === 'VP8X') return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L' && buffer.length >= 25) {
      const b1 = buffer[21], b2 = buffer[22], b3 = buffer[23], b4 = buffer[24];
      return { width: 1 + (((b2 & 0x3f) << 8) | b1), height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)) };
    }
  }
  if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
      }
      if (length < 2) break;
      offset += 2 + length;
    }
  }
  return undefined;
}

const MAX_FONT_UPLOAD_BYTES = 5 * 1024 * 1024;
function detectFontExtension(buffer: Buffer): 'woff2' | 'woff' | 'ttf' | 'otf' | null {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'wOF2') return 'woff2';
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'wOFF') return 'woff';
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'OTTO') return 'otf';
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('hex') === '00010000') return 'ttf';
  return null;
}
mediaRouter.post('/fonts', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  let storedPath = '';
  try {
    if (!(await hasAdminMediaPin(req, res))) return;
    const body = req.body as { dataUrl?: string; filename?: string };
    const match = /^data:[^;,]+;base64,([A-Za-z0-9+/=\\s]+)$/.exec(String(body.dataUrl || '').trim());
    if (!match) { res.status(400).json({ error: 'Upload a valid WOFF2, WOFF, TTF or OTF font file.' }); return; }
    const buffer = Buffer.from(match[1].replace(/\\s+/g, ''), 'base64');
    if (!buffer.length || buffer.length > MAX_FONT_UPLOAD_BYTES) { res.status(400).json({ error: 'Font file size must be between 1 byte and 5 MB.' }); return; }
    const extension = detectFontExtension(buffer);
    if (!extension) { res.status(400).json({ error: 'Invalid font signature. Supported: WOFF2, WOFF, TTF and OTF.' }); return; }
    const originalName = String(body.filename || 'custom-font.' + extension).slice(0, 120);
    const safeBase = originalName.replace(/\\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 36) || 'custom-font';
    const storedName = 'font-' + Date.now() + '-' + crypto.randomBytes(6).toString('hex') + '-' + safeBase + '.' + extension;
    const fontDir = path.join(ENV.uploadDir, 'fonts');
    fs.mkdirSync(fontDir, { recursive: true });
    storedPath = path.join(fontDir, storedName);
    fs.writeFileSync(storedPath, buffer, { flag: 'wx', mode: 0o644 });
    const db = getDb();
    const settings = await getSiteSettings(db);
    const font = { id: 'font-' + crypto.randomUUID(), name: originalName.replace(/\\.[^.]+$/, '').slice(0, 80) || safeBase, url: '/uploads/fonts/' + storedName, format: extension, addedAtIso: new Date().toISOString() };
    const updated: SiteSettings = { ...settings, themeColors: { ...settings.themeColors!, uploadedFonts: [font, ...(settings.themeColors?.uploadedFonts || [])].slice(0, 40) } };
    await db.run(\"UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'\", [JSON.stringify(updated), new Date().toISOString()]);
    res.status(201).json({ font });
  } catch (err) {
    if (storedPath) { try { fs.unlinkSync(storedPath); } catch { /* cleanup best effort */ } }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Font upload failed.' });
  }
});
mediaRouter.delete('/fonts/:filename', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!(await hasAdminMediaPin(req, res))) return;
    const filename = path.basename(req.params.filename || '');
    if (!filename || filename !== req.params.filename || !/^font-[a-zA-Z0-9-]+\\.(?:woff2?|ttf|otf)$/.test(filename)) { res.status(400).json({ error: 'Invalid font filename.' }); return; }
    const db = getDb(); const settings = await getSiteSettings(db);
    const fonts = settings.themeColors?.uploadedFonts || [];
    const font = fonts.find((item) => item.url.endsWith('/' + filename));
    if (!font) { res.status(404).json({ error: 'Font was not found in the Admin Font Library.' }); return; }
    if (settings.themeColors?.englishFontAssetId === font.id || settings.themeColors?.bengaliFontAssetId === font.id) { res.status(409).json({ error: 'This font is active. Choose another font before deleting it.' }); return; }
    const updated: SiteSettings = { ...settings, themeColors: { ...settings.themeColors!, uploadedFonts: fonts.filter((item) => item.id !== font.id) } };
    await db.run(\"UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'\", [JSON.stringify(updated), new Date().toISOString()]);
    try { const target = path.join(ENV.uploadDir, 'fonts', filename); if (fs.existsSync(target)) fs.unlinkSync(target); } catch { /* orphan cleanup best effort */ }
    res.json({ deleted: filename });
  } catch (err) { res.status(500).json({ error: err instanceof Error ? err.message : 'Font delete failed.' }); }
});
mediaRouter.get('/library', requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user?.role === 'admin' && !(await hasAdminMediaPin(req, res))) return;
    const settings = await getSiteSettings();
    const assets = await Promise.all((settings.mediaLibrary || []).map(async (asset) => {
      const filename = path.basename(asset.url);
      const fullPath = path.join(ENV.uploadDir, filename);
      if (!fs.existsSync(fullPath)) return { ...asset, fileSize: 0, format: path.extname(filename).slice(1).toUpperCase(), usedIn: [], missing: true };
      const buffer = fs.readFileSync(fullPath);
      const dimensions = readImageDimensions(buffer);
      const usedIn = await getMediaUsage(asset, settings);
      return {
        ...asset,
        fileSize: buffer.length,
        format: path.extname(filename).slice(1).toUpperCase(),
        ...(dimensions ? { dimensions: `${dimensions.width}×${dimensions.height}` } : {}),
        duplicateHash: crypto.createHash('sha256').update(buffer).digest('hex'),
        usedIn,
        missing: false,
      };
    }));
    res.json({ assets });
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
        mediaLibrary: [asset, ...(settings.mediaLibrary || [])],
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
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid image payload. Expected PNG, JPEG, or WEBP data URI.' });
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

    const body = req.body as { name?: string; folder?: string; altText?: string };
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

    const updatedAsset = { ...assets[index], name, folder, altText: typeof body.altText === 'string' ? body.altText.trim().slice(0, 180) : assets[index].altText };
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

    // Use the same complete reference scan as the Media Library usage labels.
    // Optional tables/columns on older installations are handled safely by getMediaUsage.
    const usage = await getMediaUsage(asset, settings);
    if (usage.length > 0) {
      res.status(409).json({ error: `This image is still used by website content (${usage.join(', ')}). Replace its usage before deleting it.` });
      return;
    }

    const updated: SiteSettings = {
      ...settings,
      mediaLibrary: (settings.mediaLibrary || []).filter(
        (a) => !a.url.endsWith(`/${safeName}`)
      ),
    };

    // Persist the library change before unlinking the file. If the database write
    // fails, the original file and its library record remain intact. A failed
    // filesystem cleanup can leave only an unlisted orphan, never a broken
    // library entry; report that cleanup state so it can be retried safely.
    await db.run(
      "UPDATE site_settings SET setting_json = ?, updated_at = ? WHERE setting_key = 'main'",
      [JSON.stringify(updated), new Date().toISOString()]
    );

    let storageCleanupPending = false;
    try {
      if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
    } catch {
      storageCleanupPending = true;
    }
    res.json({ deleted: safeName, storageCleanupPending });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete media file.' });
  }
});
