import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileCheck2,
  History,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { PlatformReleaseRecord, SystemBackupRecord } from '../types/lms';
import { usePortalTheme } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface AdminUpdateCenterTabProps {
  lang: AppLanguage;
  onSettingsReloaded: () => Promise<void> | void;
}

export function AdminUpdateCenterTab({ lang, onSettingsReloaded }: AdminUpdateCenterTabProps) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [currentVersion, setCurrentVersion] = useState('2.0.0');
  const [backups, setBackups] = useState<SystemBackupRecord[]>([]);
  const [releases, setReleases] = useState<PlatformReleaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingCpanel, setDownloadingCpanel] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const [backupLabel, setBackupLabel] = useState('Pre-maintenance manual snapshot');

  // Signed Release Builder
  const [targetVersion, setTargetVersion] = useState('2.1.0');
  const [changelog, setChangelog] = useState(
    'Updated winter batch banner, promo code campaign, and responsive hero carousel performance.'
  );
  const [payloadBrandName, setPayloadBrandName] = useState('');
  const [payloadAnnouncementEn, setPayloadAnnouncementEn] = useState('');
  const [payloadAnnouncementBn, setPayloadAnnouncementBn] = useState('');
  const [payloadCoupon, setPayloadCoupon] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);

  const [manifestText, setManifestText] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    reason?: string;
    sha256?: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.getUpdateCenterStatus();
      setCurrentVersion(res.currentVersion);
      setBackups(res.backups);
      setReleases(res.releases);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load update center status.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusBanner(null);
    try {
      const b = await apiClient.createBackup(backupLabel.trim() || 'Manual Backup');
      setStatusBanner({
        type: 'success',
        text:
          lang === 'bn'
            ? `সফলভাবে ব্যাকআপ তৈরি হয়েছে (${b.id}) — চেকসাম ${b.checksumSha256.slice(0, 12)}...`
            : `Backup snapshot created (${b.id}) · SHA-256 ${b.checksumSha256.slice(0, 12)}...`,
      });
      await loadStatus();
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Backup creation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    setBusy(true);
    setStatusBanner(null);
    try {
      const res = await apiClient.restoreBackup(backupId);
      await loadStatus();
      await onSettingsReloaded();
      setStatusBanner({
        type: 'success',
        text:
          lang === 'bn'
            ? `ব্যাকআপ ${backupId} পুনরুদ্ধার সম্পন্ন হয়েছে (Version v${res.version})।`
            : `Restored backup ${backupId} cleanly (Platform Version v${res.version}).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Restore failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSignedManifest = async () => {
    setBusy(true);
    setVerifyResult(null);
    setStatusBanner(null);
    try {
      const siteSettingsPatch: Record<string, string> = {};
      if (payloadBrandName.trim()) siteSettingsPatch.brandName = payloadBrandName.trim();
      if (payloadAnnouncementEn.trim()) siteSettingsPatch.announcementText = payloadAnnouncementEn.trim();
      if (payloadAnnouncementBn.trim()) siteSettingsPatch.announcementTextBn = payloadAnnouncementBn.trim();
      if (payloadCoupon.trim()) siteSettingsPatch.featuredCouponCode = payloadCoupon.trim().toUpperCase();

      const manifest = await apiClient.signUpdatePackage({
        version: targetVersion.trim() || '2.1.0',
        changelog: changelog.trim() || 'Platform configuration release',
        payload:
          Object.keys(siteSettingsPatch).length > 0 ? { siteSettingsPatch } : {},
        simulateFailure,
      });
      setManifestText(JSON.stringify(manifest, null, 2));
      setStatusBanner({
        type: 'info',
        text:
          lang === 'bn'
            ? 'ডিজিটাল HMAC-SHA256 স্বাক্ষরযুক্ত আপডেট ম্যানিফেস্ট তৈরি হয়েছে।'
            : 'Signed HMAC-SHA256 update manifest generated and loaded into inspector.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to sign release manifest.',
      });
    } finally {
      setBusy(false);
    }
  };

  const parseManifestJson = (): Record<string, unknown> | null => {
    try {
      return JSON.parse(manifestText) as Record<string, unknown>;
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'Invalid JSON syntax in manifest inspector.',
      });
      return null;
    }
  };

  const handleVerifyManifest = async () => {
    const parsed = parseManifestJson();
    if (!parsed) return;
    setBusy(true);
    setStatusBanner(null);
    try {
      const res = await apiClient.verifyUpdatePackage(parsed);
      setVerifyResult(res);
    } catch (err) {
      setVerifyResult({
        valid: false,
        reason: err instanceof Error ? err.message : 'Verification error.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyUpdate = async () => {
    const parsed = parseManifestJson();
    if (!parsed) return;
    setBusy(true);
    setStatusBanner(null);
    try {
      const res = await apiClient.applyUpdatePackage(parsed);
      await loadStatus();
      await onSettingsReloaded();
      if (res.status === 'applied') {
        const appliedVer = res.newVersion || res.version || '';
        setStatusBanner({
          type: 'success',
          text:
            lang === 'bn'
              ? `আপডেট v${appliedVer} সফলভাবে ইনস্টল হয়েছে (প্রি-আপডেট ব্যাকআপ: ${res.backupId})।`
              : `Update v${appliedVer} verified and installed! Pre-update snapshot ${res.backupId} saved.`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          text:
            res.errorMessage ||
            `Update failed during execution and automatically rolled back to backup ${res.backupId}.`,
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Update installation blocked or failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleManualRollback = async (releaseId: string) => {
    setBusy(true);
    setStatusBanner(null);
    try {
      const res = await apiClient.rollbackRelease(releaseId);
      await loadStatus();
      await onSettingsReloaded();
      setStatusBanner({
        type: 'success',
        text:
          lang === 'bn'
            ? `রিলিজ ${releaseId} রোলব্যাক সম্পন্ন — সংস্করণ v${res.restoredVersion} পুনরুদ্ধার হয়েছে।`
            : `Rolled back release ${releaseId} cleanly to v${res.restoredVersion}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Rollback failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSourceZip = async () => {
    setDownloadingZip(true);
    setStatusBanner(null);
    try {
      const blob = await apiClient.downloadSourceZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aloms-english-center-lms.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusBanner({
        type: 'success',
        text:
          lang === 'bn'
            ? 'ক্লিন GitHub সোর্স কোড ZIP (aloms-english-center-lms.zip) ডাউনলোড শুরু হয়েছে।'
            : 'Clean GitHub-ready source ZIP (aloms-english-center-lms.zip) downloaded.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to export source ZIP.',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadCpanelZip = async () => {
    setDownloadingCpanel(true);
    setStatusBanner(null);
    try {
      const blob = await apiClient.downloadCpanelZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aloms-lms-cpanel-upload.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusBanner({
        type: 'success',
        text:
          lang === 'bn'
            ? 'cPanel ডিপ্লয়মেন্ট প্যাকেজ (aloms-lms-cpanel-upload.zip) ডাউনলোড হয়েছে। CPANEL_DEPLOY.md অনুযায়ী File Manager-এ আপলোড করুন।'
            : 'cPanel production package (aloms-lms-cpanel-upload.zip) downloaded with pre-built dist/, server/, app.cjs, and CPANEL_DEPLOY.md.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to export cPanel upload ZIP.',
      });
    } finally {
      setDownloadingCpanel(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-update-center">
      <div className={`rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 ${panelCls}`}>
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {lang === 'bn'
              ? 'ভেরিফাইড সিস্টেম আপডেট ও অটো-ব্যাকআপ ইঞ্জিন'
              : 'Verified Platform Updates, Backups & Auto-Rollback'}
          </p>
          <h2 className="text-xl font-extrabold mt-0.5">
            {lang === 'bn' ? 'সিস্টেম আপডেট ও ব্যাকআপ সেন্টার' : 'Update & Backup Control Center'}
          </h2>
          <p className={`text-xs mt-1 ${mutedText}`}>
            {lang === 'bn'
              ? 'HMAC-SHA256 সিগনেচার যাচাই ছাড়া কোনো আপডেট চালানো হয় না। প্রতিটি আপডেটের আগে অটো ব্যাকআপ সংরক্ষণ হয়।'
              : 'Every update requires HMAC-SHA256 manifest verification and creates an automatic pre-update database snapshot with failure rollback.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={downloadingCpanel || busy}
            data-testid="download-cpanel-zip-btn"
            onClick={() => void handleDownloadCpanelZip()}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            <span>
              {downloadingCpanel
                ? lang === 'bn'
                  ? 'প্যাকেজ তৈরি হচ্ছে...'
                  : 'Building cPanel ZIP...'
                : lang === 'bn'
                  ? 'cPanel আপলোড ZIP ডাউনলোড'
                  : 'Download cPanel Upload ZIP'}
            </span>
          </button>
          <button
            type="button"
            disabled={downloadingZip || busy}
            data-testid="download-source-zip-btn"
            onClick={() => void handleDownloadSourceZip()}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {downloadingZip
                ? lang === 'bn'
                  ? 'ZIP তৈরি হচ্ছে...'
                  : 'Packaging ZIP...'
                : lang === 'bn'
                  ? 'সোর্স কোড ZIP ডাউনলোড'
                  : 'Download Source ZIP'}
            </span>
          </button>
          <div className={`px-4 py-2.5 rounded-xl border text-right ${subPanelCls}`}>
            <p className={`text-[10px] uppercase font-bold ${mutedText}`}>Active Version</p>
            <p className={`text-lg font-extrabold font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} data-testid="active-platform-version">
              v{currentVersion}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || busy}
            className={`p-2.5 rounded-xl border cursor-pointer ${isDark ? 'border-white/15 hover:bg-white/10 text-slate-200' : 'border-slate-300 hover:bg-slate-100 text-slate-700'}`}
            aria-label="Refresh update status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* cPanel Hosting Deployment Guide Card */}
      <div className={`rounded-2xl p-5 space-y-2.5 border border-emerald-500/30 ${panelCls}`} data-testid="cpanel-deploy-guide">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={`text-sm font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {lang === 'bn'
              ? 'cPanel হোস্টিংয়ে সরাসরি আপলোড ও ইনস্টল নির্দেশিকা (Node.js + MySQL)'
              : 'cPanel Shared/Cloud Hosting Deployment Steps (app.cjs + MySQL)'}
          </h3>
          <span className={`text-[11px] font-mono ${mutedText}`}>Startup File: app.cjs</span>
        </div>
        <ol className={`grid grid-cols-1 md:grid-cols-5 gap-2.5 text-[11px] ${mutedText}`}>
          <li className={`rounded-xl p-2.5 ${subPanelCls}`}>
            <strong className={`${isDark ? 'text-white' : 'text-slate-900'} block mb-0.5`}>1. Download ZIP</strong>
            Click <em>Download cPanel Upload ZIP</em> above.
          </li>
          <li className={`rounded-xl p-2.5 ${subPanelCls}`}>
            <strong className={`${isDark ? 'text-white' : 'text-slate-900'} block mb-0.5`}>2. MySQL Database</strong>
            Create a MySQL DB &amp; user inside cPanel MySQL Wizard.
          </li>
          <li className={`rounded-xl p-2.5 ${subPanelCls}`}>
            <strong className={`${isDark ? 'text-white' : 'text-slate-900'} block mb-0.5`}>3. Upload &amp; Extract</strong>
            Extract ZIP in your domain app directory via File Manager.
          </li>
          <li className={`rounded-xl p-2.5 ${subPanelCls}`}>
            <strong className={`${isDark ? 'text-white' : 'text-slate-900'} block mb-0.5`}>4. Setup Node.js App</strong>
            Set Application Startup File to <code className={isDark ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>app.cjs</code> &amp; run <code className={isDark ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>npm install --omit=dev</code>.
          </li>
          <li className={`rounded-xl p-2.5 ${subPanelCls}`}>
            <strong className={`${isDark ? 'text-white' : 'text-slate-900'} block mb-0.5`}>5. Web Installer</strong>
            Configure <code className={isDark ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>.env</code> or open your domain installer wizard to apply migrations.
          </li>
        </ol>
      </div>

      {statusBanner && (
        <div
          data-testid="update-center-banner"
          className={`rounded-xl px-4 py-3 text-xs font-bold border flex items-center gap-2.5 ${
            statusBanner.type === 'success'
              ? isDark
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusBanner.type === 'error'
                ? isDark
                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
                : isDark
                  ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                  : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          {statusBanner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT: Package Signer & Installer */}
        <section className={`xl:col-span-7 rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-amber-400" />
              <span>
                {lang === 'bn'
                  ? 'স্বাক্ষরযুক্ত আপডেট প্যাকেজ তৈরি ও ইনস্টল'
                  : 'Signed Update Manifest Builder & Verifier'}
              </span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Target Release Version</label>
              <input
                value={targetVersion}
                onChange={(e) => setTargetVersion(e.target.value)}
                placeholder="2.1.0"
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Featured Coupon Override (optional)</label>
              <input
                value={payloadCoupon}
                onChange={(e) => setPayloadCoupon(e.target.value.toUpperCase())}
                placeholder="ALOM20"
                className={`w-full h-9 px-3 rounded-lg border font-mono uppercase ${inputCls}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Release Changelog *</label>
              <input
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Brand Name Patch (optional)</label>
              <input
                value={payloadBrandName}
                onChange={(e) => setPayloadBrandName(e.target.value)}
                placeholder="Leave blank to keep current"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Announcement Patch EN (optional)</label>
              <input
                value={payloadAnnouncementEn}
                onChange={(e) => setPayloadAnnouncementEn(e.target.value)}
                placeholder="Optional updated top bar banner..."
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Announcement Patch BN (optional)</label>
              <input
                value={payloadAnnouncementBn}
                onChange={(e) => setPayloadAnnouncementBn(e.target.value)}
                placeholder="ঐচ্ছিক বাংলা ব্যানার আপডেট..."
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          <label className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs cursor-pointer ${subPanelCls}`}>
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="w-4 h-4 accent-rose-500"
            />
            <span>
              Simulate mid-update failure (verifies automatic rollback restores the pre-update snapshot)
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              data-testid="generate-signed-manifest-btn"
              onClick={() => void handleGenerateSignedManifest()}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Generate Signed Manifest</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Update Package Manifest JSON (HMAC-SHA256 Signed — Tampering will be rejected)
            </label>
            <textarea
              rows={9}
              data-testid="update-manifest-textarea"
              value={manifestText}
              onChange={(e) => {
                setManifestText(e.target.value);
                setVerifyResult(null);
              }}
              placeholder="Generate a signed package above or paste a signed release JSON manifest here..."
              className={`w-full p-3 rounded-xl border font-mono text-[11px] leading-relaxed ${inputCls}`}
            />
          </div>

          {verifyResult && (
            <div
              data-testid="manifest-verify-result"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border flex items-center gap-2 ${
                verifyResult.valid
                  ? isDark
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : isDark
                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {verifyResult.valid ? (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span>
                {verifyResult.valid
                  ? `Signature Verified · SHA-256: ${verifyResult.sha256?.slice(0, 20)}...`
                  : `Verification Rejected: ${verifyResult.reason || 'Invalid signature'}`}
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={busy || !manifestText.trim()}
              data-testid="verify-manifest-btn"
              onClick={() => void handleVerifyManifest()}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              Verify Signature Only
            </button>
            <button
              type="button"
              disabled={busy || !manifestText.trim()}
              data-testid="apply-manifest-btn"
              onClick={() => void handleApplyUpdate()}
              className="px-4 py-2.5 rounded-xl bg-[#1CAB55] hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              Backup &amp; Apply Verified Update
            </button>
          </div>
        </section>

        {/* RIGHT: Backups & Release Rollback History */}
        <section className="xl:col-span-5 space-y-6">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <Archive className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'bn' ? 'সিস্টেম ব্যাকআপ স্ন্যাপশট' : 'Database & Settings Backups'}</span>
            </h3>

            <form onSubmit={handleCreateBackup} className="flex gap-2">
              <input
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Snapshot label..."
                className={`flex-1 h-9 px-3 rounded-lg border text-xs ${inputCls}`}
              />
              <button
                type="submit"
                disabled={busy}
                data-testid="create-backup-btn"
                className="px-3.5 h-9 rounded-lg bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Create Backup
              </button>
            </form>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {backups.length === 0 ? (
                <p className={`text-xs py-4 text-center ${mutedText}`}>No snapshots stored yet.</p>
              ) : (
                backups.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-3 ${subPanelCls}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold truncate">{b.label}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-50 text-sky-700'}`}>
                          {b.backupType}
                        </span>
                      </div>
                      <p className={`text-[10px] font-mono mt-1 truncate ${mutedText}`}>
                        v{b.version} · {b.checksumSha256.slice(0, 14)}... ·{' '}
                        {new Date(b.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestoreBackup(b.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer ${isDark ? 'bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 text-amber-300' : 'bg-amber-50 border border-amber-200 hover:bg-amber-500 hover:text-white text-amber-800'}`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
              <History className="w-4 h-4 text-sky-500" />
              <span>{lang === 'bn' ? 'রিলিজ ও রোলব্যাক ইতিহাস' : 'Release History & 1-Click Rollback'}</span>
            </h3>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {releases.length === 0 ? (
                <p className={`text-xs py-4 text-center ${mutedText}`}>
                  No platform updates installed yet.
                </p>
              ) : (
                releases.map((rel) => (
                  <div key={rel.id} className={`rounded-xl border p-3 text-xs space-y-1.5 ${subPanelCls}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold font-mono">v{rel.version}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            rel.status === 'applied'
                              ? isDark
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-700'
                              : rel.status === 'rolled_back'
                                ? isDark
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-amber-50 text-amber-800'
                                : isDark
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {rel.status}
                        </span>
                      </div>
                      {rel.status === 'applied' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleManualRollback(rel.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${isDark ? 'bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white' : 'bg-rose-50 border border-rose-200 hover:bg-rose-600 text-rose-700 hover:text-white'}`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback</span>
                        </button>
                      )}
                    </div>
                    <p className={mutedText}>{rel.changelog}</p>
                    <p className={`text-[10px] font-mono ${mutedText}`}>
                      Backup: {rel.backupId} · {new Date(rel.appliedAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
