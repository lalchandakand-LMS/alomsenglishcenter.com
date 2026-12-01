import { useState } from 'react';
import { CheckCircle2, Lock, Mail, Rocket, Server, ShieldCheck } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { UserProfile } from '../types/lms';

interface InstallerViewProps {
  dbClient: string;
  defaultBrandName: string;
  onInstalled: (user: UserProfile) => void;
}

export function InstallerView({
  dbClient,
  defaultBrandName,
  onInstalled,
}: InstallerViewProps) {
  const [brandName, setBrandName] = useState(defaultBrandName || "Alom's English Center");
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [includeSampleCatalog, setIncludeSampleCatalog] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!adminEmail.trim().includes('@')) {
      setError('Enter a valid administrator email address.');
      return;
    }
    if (adminPassword.length < 14) {
      setError('Administrator password must be at least 14 characters.');
      return;
    }
    if (!/^\\d{6,12}$/.test(adminPin.trim())) {
      setError('Admin Security PIN must contain 6 to 12 digits.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.completeInstallation({
        brandName: brandName.trim(),
        adminEmail: adminEmail.trim(),
        adminPassword,
        adminPin: adminPin.trim(),
        includeSampleCatalog,
      });
      onInstalled(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Installation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#06070b] text-white flex items-center justify-center p-4 sm:p-8"
      data-testid="first-run-installer"
    >
      <div className="max-w-xl w-full rounded-3xl bg-[#0B1221] border border-white/15 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-950 via-[#0B1730] to-[#0B1221] px-6 py-6 border-b border-white/10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/aec-logo.png"
                alt="Alom's English Center"
                className="w-11 h-11 rounded-full border border-emerald-400/50 bg-white object-cover"
              />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  First-Run Setup Wizard
                </p>
                <h1 className="text-xl font-extrabold">
                  Alom&apos;s English Center LMS Installer
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-sky-300 inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" />
              {dbClient.toUpperCase()}
            </span>
          </div>
        </div>

        <form onSubmit={handleInstall} className="p-6 sm:p-8 space-y-4 text-xs">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3.5 flex items-start gap-2.5 text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Configure your initial Super Admin account and private Admin Control PIN. Once
              completed, this setup route locks permanently for production security.
            </p>
          </div>

          <div>
            <label htmlFor="inst-brand" className="block font-semibold text-slate-300 mb-1">
              Platform Brand Name
            </label>
            <input
              id="inst-brand"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label htmlFor="inst-email" className="block font-semibold text-slate-300 mb-1">
              Super Admin Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="inst-email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@alomsenglishcenter.com"
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="inst-pass" className="block font-semibold text-slate-300 mb-1">
                Admin Password (min 14 chars) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="inst-pass"
                  type="password"
                  required
                  minLength={14}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inst-pin" className="block font-semibold text-slate-300 mb-1">
                Admin Security PIN (6–12 digits) *
              </label>
              <input
                id="inst-pin"
                type="password"
                required
                minLength={6}
                maxLength={12}
                inputMode="numeric"
                pattern="[0-9]{6,12}"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Enter private PIN"
                className="w-full h-10 px-3 rounded-xl bg-[#050814] border border-white/15 text-white font-mono focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSampleCatalog}
              onChange={(e) => setIncludeSampleCatalog(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            <span className="text-slate-200 font-medium">
              Seed sample courses, live schedules, exams, campuses &amp; promo coupon (ALOM20)
            </span>
          </label>

          {error && (
            <p className="text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3.5 py-2.5 font-semibold">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-600/25"
          >
            {submitting ? (
              <span>Installing Platform &amp; Seeding Database...</span>
            ) : (
              <>
                <Rocket className="w-4 h-4" />
                <span>Complete Installation &amp; Launch LMS</span>
              </>
            )}
          </button>

          <div className="pt-2 flex items-center justify-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Scrypt Credential Hashing
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Strict Server RBAC
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
