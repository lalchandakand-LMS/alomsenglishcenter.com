import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ENV } from '../config/env.js';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from './admin.js';
import {
  applyVerifiedUpdate,
  createBackupSnapshot,
  getCurrentPlatformVersion,
  restoreBackupSnapshot,
  rollbackReleaseById,
  signUpdateManifest,
  verifyUpdateManifest,
  type UpdatePackageManifest,
} from '../services/updateManager.js';

export const updatesRouter = Router();

updatesRouter.use(requireRole('admin'));
updatesRouter.use(requireAdminPin);

updatesRouter.get('/status', async (_req, res) => {
  try {
    const db = getDb();
    const currentVersion = await getCurrentPlatformVersion(db);
    const backups = await db.all<Record<string, unknown>>(
      'SELECT id, version, label, backup_type, checksum_sha256, created_by, created_at FROM system_backups ORDER BY created_at DESC LIMIT 50'
    );
    const releases = await db.all<Record<string, unknown>>(
      'SELECT * FROM platform_releases ORDER BY applied_at DESC LIMIT 50'
    );

    res.json({
      currentVersion,
      backups: backups.map((b) => ({
        id: String(b.id),
        version: String(b.version),
        label: String(b.label),
        backupType: String(b.backup_type),
        checksumSha256: String(b.checksum_sha256),
        createdBy: String(b.created_by),
        createdAt: String(b.created_at),
      })),
      releases: releases.map((r) => ({
        id: String(r.id),
        version: String(r.version),
        changelog: String(r.changelog),
        packageSha256: String(r.package_sha256),
        status: String(r.status),
        backupId: String(r.backup_id),
        appliedBy: String(r.applied_by),
        appliedAt: String(r.applied_at),
        rolledBackAt: r.rolled_back_at ? String(r.rolled_back_at) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load update center.' });
  }
});

updatesRouter.post('/backups', async (req: AuthenticatedRequest, res) => {
  try {
    const label = ((req.body as { label?: string })?.label || 'Manual Admin Backup').trim();
    const snapshot = await createBackupSnapshot({
      label,
      backupType: 'manual',
      createdBy: req.user!.email,
    });
    res.status(201).json({ backup: snapshot });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Backup creation failed.' });
  }
});

updatesRouter.get('/backups/:backupId/download', async (req, res) => {
  try {
    const row = await getDb().get<Record<string, unknown>>(
      'SELECT id, version, payload_json FROM system_backups WHERE id = ?',
      [req.params.backupId]
    );
    if (!row) {
      res.status(404).json({ error: 'Backup not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="aloms-lms-backup-${String(row.id)}.json"`
    );
    res.send(String(row.payload_json));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to download backup.' });
  }
});

updatesRouter.post('/backups/:backupId/restore', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await restoreBackupSnapshot(req.params.backupId, req.user!.email);
    res.json({ restored: true, version: result.restoredVersion, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Backup restore failed.' });
  }
});

updatesRouter.get('/source-zip', async (_req, res) => {
  try {
    const scriptPath = path.join(ENV.projectRoot, 'scripts', 'packageZip.ts');
    const outZip = path.join(ENV.projectRoot, 'release', 'aloms-english-center-lms.zip');
    const proc = spawn('npx', ['--no-install', 'tsx', scriptPath], {
      cwd: ENV.projectRoot,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    const exitCode = await new Promise<number>((resolve, reject) => {
      proc.once('error', reject);
      proc.once('close', (code) => resolve(code ?? 1));
    });
    if (exitCode !== 0 || !fs.existsSync(outZip)) {
      res.status(500).json({
        error: stderr.trim() || 'Source ZIP packaging failed. Ensure Node.js, local tsx, and Python 3 are available.',
      });
      return;
    }
    res.download(outZip, 'aloms-english-center-lms.zip');
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to export source ZIP.' });
  }
});

updatesRouter.get('/cpanel-zip', async (_req, res) => {
  try {
    const distHtml = path.join(ENV.projectRoot, 'dist', 'index.html');
    const serverEntry = path.join(ENV.projectRoot, 'dist-server', 'server', 'index.js');
    if (!fs.existsSync(distHtml) || !fs.existsSync(serverEntry)) {
      const buildProc = spawn('npm', ['run', 'build'], {
        cwd: ENV.projectRoot,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let buildErr = '';
      buildProc.stderr.setEncoding('utf8');
      buildProc.stderr.on('data', (chunk: string) => {
        buildErr += chunk;
      });
      const buildCode = await new Promise<number>((resolve, reject) => {
        buildProc.once('error', reject);
        buildProc.once('close', (code) => resolve(code ?? 1));
      });
      if (buildCode !== 0) {
        res.status(500).json({
          error: buildErr.trim() || 'Production build failed before cPanel packaging.',
        });
        return;
      }
    }

    const scriptPath = path.join(ENV.projectRoot, 'scripts', 'packageZip.ts');
    const outZip = path.join(ENV.projectRoot, 'release', 'aloms-english-center-lms-prebuilt.zip');
    const proc = spawn('npx', ['--no-install', 'tsx', scriptPath, '--prebuilt'], {
      cwd: ENV.projectRoot,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    const exitCode = await new Promise<number>((resolve, reject) => {
      proc.once('error', reject);
      proc.once('close', (code) => resolve(code ?? 1));
    });
    if (exitCode !== 0 || !fs.existsSync(outZip)) {
      res.status(500).json({
        error: stderr.trim() || 'cPanel ZIP packaging failed. Ensure Node.js and Python 3 are available.',
      });
      return;
    }
    res.download(outZip, 'aloms-lms-cpanel-upload.zip');
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to export cPanel ZIP.' });
  }
});

// Generate a signed release package payload for Admin
updatesRouter.post('/sign-package', requireRole('admin'), async (req, res) => {
  try {
    const body = req.body as Omit<UpdatePackageManifest, 'payloadSha256' | 'signature'>;
    if (!body.version || !body.changelog || !body.payload) {
      res.status(400).json({ error: 'version, changelog, and payload are required.' });
      return;
    }
    const signed = signUpdateManifest({
      version: body.version,
      changelog: body.changelog,
      payload: body.payload,
      simulateFailure: Boolean(body.simulateFailure),
    });
    res.json({
      manifest: {
        ...body,
        ...signed,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign package.' });
  }
});

updatesRouter.post('/verify', (req, res) => {
  const manifest = req.body as UpdatePackageManifest;
  const result = verifyUpdateManifest(manifest);
  if (!result.valid) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

updatesRouter.post('/apply', async (req: AuthenticatedRequest, res) => {
  try {
    const manifest = req.body as UpdatePackageManifest;
    const verification = verifyUpdateManifest(manifest);
    if (!verification.valid) {
      res.status(403).json({
        error: verification.reason || 'Unverified update package blocked.',
      });
      return;
    }

    const result = await applyVerifiedUpdate(manifest, req.user!.email);
    if (result.status === 'failed') {
      res.status(500).json({
        error: result.errorMessage || 'Update execution failed; system rolled back safely.',
        ...result,
      });
      return;
    }
    res.status(201).json({ ...result, newVersion: result.version });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
  }
});

updatesRouter.post('/:releaseId/rollback', async (req: AuthenticatedRequest, res) => {
  try {
    const resRollback = await rollbackReleaseById(req.params.releaseId, req.user!.email);
    res.json({ rolledBack: true, ...resRollback });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
  }
});
