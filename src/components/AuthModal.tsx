import { useEffect, useState } from 'react';
import { Lock, Mail, Phone, ShieldCheck, User, UserPlus, X } from 'lucide-react';
import type { CampusItem, UserProfile } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { apiClient } from '../lib/apiClient';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  campuses?: CampusItem[];
  lang: AppLanguage;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
  campuses = [],
  lang,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(campuses[0]?.id || 'camp-uttara');
  const [busy, setBusy] = useState(false);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true);
    try {
      if (verificationPending) {
        const user = await apiClient.verifyEmail(email.trim(), verificationCode.trim());
        onAuthenticated(user); onClose();
      } else if (mode === 'login') {
        const user = await apiClient.login(email.trim(), password);
        onAuthenticated(user); onClose();
      } else {
        if (!displayName.trim() || password.length < 8) {
          setError(lang === 'bn' ? 'সম্পূর্ণ নাম এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।' : 'Please enter your full name and a password of at least 8 characters.');
          return;
        }
        await apiClient.registerStudent({ email: email.trim(), password, displayName: displayName.trim(), phone: phone.trim() || undefined, branchId });
        setVerificationPending(true); setVerificationCode('');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Authentication failed.'); }
    finally { setBusy(false); }
  };

  const handleResendCode = async () => {
    setBusy(true); setError(null);
    try { const result = await apiClient.resendVerificationCode(email.trim()); setError(result.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to resend code.'); }
    finally { setBusy(false); }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#0B1221] text-white border border-white/15 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#070B16] border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {lang === 'bn' ? 'অ্যাকাউন্ট অ্যাক্সেস' : 'Portal Authentication'}
            </p>
            <h2 id="auth-modal-heading" className="text-base font-extrabold">
              {mode === 'login'
                ? lang === 'bn'
                  ? 'সাইন-ইন করুন'
                  : 'Sign In to Alom’s LMS'
                : lang === 'bn'
                  ? 'নতুন শিক্ষার্থী রেজিস্ট্রেশন'
                  : 'Create Student Account'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close sign in dialog"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!verificationPending && <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.06] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'login' ? 'bg-[#1CAB55] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {lang === 'bn' ? 'লগ-ইন' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'register' ? 'bg-[#1CAB55] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {lang === 'bn' ? 'নতুন অ্যাকাউন্ট' : 'Register'}
            </button>
          </div>}

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {!verificationPending && mode === 'register' && (
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  {lang === 'bn' ? 'সম্পূর্ণ নাম *' : 'Full Name *'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Sadia Rahman"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
            )}

            {!verificationPending && <div>
              <label className="block font-semibold text-slate-300 mb-1">
                {lang === 'bn' ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  disabled={verificationPending}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>}

            {!verificationPending && mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white font-mono focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {lang === 'bn' ? 'পছন্দের ব্রাঞ্চ' : 'Campus Branch'}
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="online">Online Only</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'bn' ? c.nameBn : c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {!verificationPending && <div>
              <label className="block font-semibold text-slate-300 mb-1">
                {lang === 'bn' ? 'পাসওয়ার্ড *' : 'Password *'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>}

            {verificationPending && <div className="space-y-3">
              <p className="text-sm text-slate-300">{lang === 'bn' ? 'আপনার ইমেইলে ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি ১০ মিনিট কার্যকর থাকবে।' : 'We sent a 6-digit code to your email. It expires in 10 minutes.'}</p>
              <label className="block font-semibold text-slate-300 mb-1">{lang === 'bn' ? '৬ সংখ্যার OTP কোড' : '6-digit OTP code'}</label>
              <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full h-12 px-4 rounded-xl bg-[#050814] border border-white/15 text-white text-center text-2xl tracking-[0.5em] font-mono focus:outline-none focus:border-emerald-400" />
              <button type="button" disabled={busy} onClick={() => void handleResendCode()} className="text-emerald-300 font-bold underline disabled:opacity-50">{lang === 'bn' ? 'নতুন কোড পাঠান' : 'Resend code'}</button>
            </div>}

            {error && (
              <p className="text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 font-semibold">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {mode === 'login' || verificationPending ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {busy
                      ? lang === 'bn'
                        ? 'যাচাই হচ্ছে...'
                        : 'Signing In...'
                      : lang === 'bn'
                        ? 'সাইন-ইন করুন'
                        : 'Sign In'}
                  </span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {busy
                      ? lang === 'bn'
                        ? 'তৈরি হচ্ছে...'
                        : 'Creating Account...'
                      : lang === 'bn'
                        ? 'রেজিস্ট্রেশন সম্পন্ন করুন'
                        : 'Create Student Account'}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
