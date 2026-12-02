import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AppView, CampusItem, UserProfile } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { apiClient } from '../lib/apiClient';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onNavigateView?: (view: AppView) => void;
  campuses?: CampusItem[];
  lang: AppLanguage;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
  onNavigateView,
  campuses = [],
  lang,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [accountType, setAccountType] = useState<'student' | 'guardian'>('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(campuses[0]?.id || 'online');
  const [studentEmail, setStudentEmail] = useState('');
  const [relation, setRelation] = useState('Father / Mother');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setPendingMessage(null);
  }, [initialMode, open]);

  useEffect(() => {
    if (
      branchId !== 'online' &&
      campuses.length > 0 &&
      !campuses.some((c) => c.id === branchId)
    ) {
      setBranchId(campuses[0].id);
    }
  }, [branchId, campuses]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPendingMessage(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        const user = await apiClient.login(email.trim(), password);
        onAuthenticated(user);
        onClose();
      } else {
        if (!displayName.trim() || password.length < 6) {
          setError(
            lang === 'bn'
              ? 'সম্পূর্ণ নাম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
              : 'Please enter your full name and a password of at least 6 characters.'
          );
          setBusy(false);
          return;
        }

        if (accountType === 'guardian') {
          if (!studentEmail.trim()) {
            setError(
              lang === 'bn'
                ? 'শিক্ষার্থীর নিবন্ধিত ইমেইল ঠিকানা লিখুন।'
                : 'Please enter the student’s registered email address.'
            );
            setBusy(false);
            return;
          }
          const res = await apiClient.registerGuardianAccount({
            email: email.trim(),
            password,
            displayName: displayName.trim(),
            phone: phone.trim() || undefined,
            studentEmail: studentEmail.trim(),
            relation: relation.trim() || 'Guardian',
            branchId,
          });
          setPendingMessage(
            res.message ||
              (lang === 'bn'
                ? 'অভিভাবক অ্যাকাউন্ট আবেদন জমা হয়েছে। অ্যাডমিন অনুমোদন করলে লগইন করতে পারবেন।'
                : 'Guardian registration submitted. Admin approval is required before signing in.')
          );
        } else {
          const user = await apiClient.registerStudent({
            email: email.trim(),
            password,
            displayName: displayName.trim(),
            phone: phone.trim() || undefined,
            branchId,
          });
          onAuthenticated(user);
          onClose();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-[#0B1221] text-white border border-white/15 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden my-4">
        <div className="px-6 py-4 bg-[#070B16] border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {lang === 'bn' ? 'পোর্টাল অ্যাক্সেস' : 'Portal Authentication'}
            </p>
            <h2 id="auth-modal-heading" className="text-base font-extrabold">
              {mode === 'login'
                ? lang === 'bn'
                  ? 'সাইন-ইন করুন (Student / Guardian / Teacher / Affiliate)'
                  : 'Sign In to Alom’s LMS'
                : accountType === 'guardian'
                  ? lang === 'bn'
                    ? 'অভিভাবক (Guardian) রেজিস্ট্রেশন'
                    : 'Guardian Registration (Admin Approved)'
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

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.06] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setPendingMessage(null);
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
                setPendingMessage(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                mode === 'register' ? 'bg-[#1CAB55] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {lang === 'bn' ? 'নতুন অ্যাকাউন্ট' : 'Register'}
            </button>
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-2" data-testid="register-account-type-tabs">
              <button
                type="button"
                data-testid="select-register-student"
                onClick={() => {
                  setAccountType('student');
                  setError(null);
                  setPendingMessage(null);
                }}
                className={`p-2.5 rounded-xl border text-left text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                  accountType === 'student'
                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300 font-extrabold'
                    : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <div>
                  <p className="font-bold">{lang === 'bn' ? 'শিক্ষার্থী' : 'Student'}</p>
                  <p className="text-[10px] opacity-75">
                    {lang === 'bn' ? 'তাৎক্ষণিক অ্যাক্সেস' : 'Instant access'}
                  </p>
                </div>
              </button>
              <button
                type="button"
                data-testid="select-register-guardian"
                onClick={() => {
                  setAccountType('guardian');
                  setError(null);
                  setPendingMessage(null);
                }}
                className={`p-2.5 rounded-xl border text-left text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                  accountType === 'guardian'
                    ? 'bg-amber-500/15 border-amber-400 text-amber-300 font-extrabold'
                    : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <div>
                  <p className="font-bold">{lang === 'bn' ? 'অভিভাবক' : 'Guardian'}</p>
                  <p className="text-[10px] opacity-75">
                    {lang === 'bn' ? 'অ্যাডমিন অনুমোদিত' : 'Admin approved'}
                  </p>
                </div>
              </button>
            </div>
          )}

          {pendingMessage ? (
            <div
              data-testid="auth-pending-approval-banner"
              className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-emerald-300">
                    {lang === 'bn'
                      ? 'আবেদন সফলভাবে জমা হয়েছে!'
                      : 'Registration Submitted for Approval!'}
                  </p>
                  <p className="mt-1 text-slate-200 leading-relaxed">{pendingMessage}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingMessage(null);
                  setMode('login');
                }}
                className="w-full py-2 rounded-lg bg-[#1CAB55] text-white font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সাইন-ইন স্ক্রিনে যান' : 'Go to Sign In'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {mode === 'register' && (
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
                      placeholder={accountType === 'guardian' ? 'Md. Tariqul Islam' : 'Sadia Rahman'}
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {mode === 'register' && accountType === 'guardian' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-400/25">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-amber-200 mb-1">
                      {lang === 'bn' ? 'শিক্ষার্থীর নিবন্ধিত ইমেইল *' : 'Student Registered Email *'}
                    </label>
                    <input
                      type="email"
                      required
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full h-9 px-3 rounded-lg bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-amber-200 mb-1">
                      {lang === 'bn' ? 'শিক্ষার্থীর সাথে সম্পর্ক' : 'Relation with Student'}
                    </label>
                    <select
                      value={relation}
                      onChange={(e) => setRelation(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="Father">Father / পিতা</option>
                      <option value="Mother">Mother / মাতা</option>
                      <option value="Local Guardian">Local Guardian / অভিভাবক</option>
                    </select>
                  </div>
                </div>
              )}

              {mode === 'register' && (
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
                      {lang === 'bn' ? 'সক্রিয় ব্রাঞ্চ' : 'Active Branch'}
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

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  {lang === 'bn' ? 'পাসওয়ার্ড *' : 'Password *'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050814] border border-white/15 text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {error && (
                <p
                  data-testid="auth-error-banner"
                  className="text-rose-200 bg-rose-950/70 border border-rose-500/40 rounded-xl px-3 py-2 font-semibold leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {mode === 'login' ? (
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
                    {accountType === 'guardian' ? (
                      <UserCheck className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>
                      {busy
                        ? lang === 'bn'
                          ? 'জমা হচ্ছে...'
                          : 'Submitting...'
                        : accountType === 'guardian'
                          ? lang === 'bn'
                            ? 'অভিভাবক আবেদন জমা দিন'
                            : 'Submit Guardian Registration'
                          : lang === 'bn'
                            ? 'শিক্ষার্থী রেজিস্ট্রেশন সম্পন্ন করুন'
                            : 'Create Student Account'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {onNavigateView && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateView('landing-join-teacher');
                }}
                className="hover:text-emerald-400 font-semibold cursor-pointer underline"
              >
                {lang === 'bn' ? 'শিক্ষক হিসেবে যোগ দিন →' : 'Join as a Teacher →'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateView('landing-affiliate');
                }}
                className="hover:text-amber-400 font-semibold cursor-pointer underline"
              >
                {lang === 'bn' ? 'অ্যাফিলিয়েট পার্টনার হোন →' : 'Affiliate Registration →'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
