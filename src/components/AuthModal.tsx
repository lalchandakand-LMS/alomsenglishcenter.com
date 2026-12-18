import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, Sparkles, User, UserPlus, X } from 'lucide-react';
import type { CampusItem, SiteSettings, UserProfile } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { apiClient } from '../lib/apiClient';
import { getPasswordStrength, isValidBangladeshMobile, isValidEmail, isValidLoginIdentifier } from '../utils/authValidation';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  campuses?: CampusItem[];
  logoUrl?: string;
  authPageSettings?: SiteSettings['authPageSettings'];
  lang: AppLanguage;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
  campuses = [],
  logoUrl = '/aec-logo.png',
  authPageSettings,
  lang,
}: AuthModalProps) {
  const bn = lang === 'bn';
  const authConfig = authPageSettings || { registrationEnabled: true, loginEnabled: true, welcomeTitleBn: 'ইংরেজি শেখা হোক আনন্দে!', welcomeTitleEn: 'Learn English. Unlock your world.', welcomeTextBn: 'IELTS, Spoken English ও একাডেমিক ইংরেজির প্রস্তুতি—ভিডিও লেসন, লাইভ ক্লাস ও কুইজসহ এক জায়গায়।', welcomeTextEn: 'Build confidence with expert-led courses, live classes, video lessons and practice quizzes—all in one place.', backgroundColor: '#071b31', accentColor: '#f97316', promoPanelEnabled: true, promoImageUrl: '', promoImagePosition: 'cover' as const };
  const registrationEnabled = authConfig.registrationEnabled !== false;
  const loginEnabled = authConfig.loginEnabled !== false;
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(campuses[0]?.id || 'camp-uttara');
  const [busy, setBusy] = useState(false);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'reset' | null>(null);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [socialProviders, setSocialProviders] = useState<{ google: boolean; facebook: boolean }>({ google: false, facebook: false });

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/auth/providers', { credentials: 'same-origin' })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active && data) setSocialProviders({ google: data.google === true, facebook: data.facebook === true }); })
      .catch(() => { if (active) setSocialProviders({ google: false, facebook: false }); });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  useEffect(() => {
    setMode(initialMode === 'register' && !registrationEnabled ? 'login' : initialMode);
    setError(null);
    setNotice(null);
    setVerificationPending(false);
    setVerificationCode('');
    setRecoveryStep(null); setRecoveryCode(''); setNewPassword('');
  }, [initialMode, open, registrationEnabled]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const socialError = params.get('social_auth_error');
    const socialSuccess = params.get('social_auth');
    if (socialError) setError(socialError);
    if (socialSuccess === 'success') setNotice(bn ? 'সোশ্যাল অ্যাকাউন্ট দিয়ে সফলভাবে লগইন হয়েছে।' : 'You signed in successfully with your social account.');
    if (socialError || socialSuccess) {
      params.delete('social_auth_error'); params.delete('social_auth');
      const query = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
    }
  }, [bn, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!verificationPending && !recoveryStep) {
      if (mode === 'login' && !isValidLoginIdentifier(email.trim())) {
        setError(bn ? 'সঠিক ইমেইল অথবা বাংলাদেশি মোবাইল নম্বর দিন।' : 'Enter a valid email address or Bangladesh mobile number.');
        return;
      }
      if (mode === 'register') {
        if (displayName.trim().length < 2) {
          setError(bn ? 'কমপক্ষে ২ অক্ষরের সম্পূর্ণ নাম দিন।' : 'Enter a name with at least 2 characters.');
          return;
        }
        if (!isValidEmail(email.trim())) {
          setError(bn ? 'রেজিস্ট্রেশনের জন্য সঠিক ইমেইল ঠিকানা দিন।' : 'Enter a valid email address to register.');
          return;
        }
        if (password.length < 8) {
          setError(bn ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' : 'Password must be at least 8 characters.');
          return;
        }
        if (phone.trim() && !isValidBangladeshMobile(phone.trim())) {
          setError(bn ? 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন।' : 'Enter a valid Bangladesh mobile number.');
          return;
        }
      }
    }
    setBusy(true);
    try {
      if (recoveryStep === 'request') {
        await apiClient.requestPasswordReset(email.trim()); setRecoveryStep('reset');
        setNotice(bn ? 'অ্যাকাউন্ট থাকলে ইমেইলে রিকভারি কোড পাঠানো হয়েছে।' : 'If an account exists, a recovery code has been sent.');
      } else if (recoveryStep === 'reset') {
        const result = await apiClient.resetPassword(email.trim(), recoveryCode.trim(), newPassword);
        setRecoveryStep(null); setPassword(''); setNotice(result.message);
      } else if (verificationPending) {
        const user = await apiClient.verifyEmail(email.trim(), verificationCode.trim());
        onAuthenticated(user);
        onClose();
      } else if (mode === 'login') {
        const user = await apiClient.login(email.trim(), password);
        onAuthenticated(user);
        onClose();
      } else {
        if (!displayName.trim() || password.length < 8) {
          setError(bn ? 'সম্পূর্ণ নাম এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।' : 'Enter your full name and a password of at least 8 characters.');
          return;
        }
        await apiClient.registerStudent({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          phone: phone.trim() || undefined,
          branchId,
        });
        setVerificationPending(true);
        setVerificationCode('');
        setNotice(bn ? 'আপনার ইমেইলে ৬ সংখ্যার OTP পাঠানো হয়েছে।' : 'A 6-digit verification code has been sent to your email.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.';
      if (mode === 'login' && message.toLowerCase().includes('verify your email')) {
        setVerificationPending(true);
        setVerificationCode('');
        try {
          const result = await apiClient.resendVerificationCode(email.trim());
          setNotice(result.message);
        } catch (resendError) {
          setError(resendError instanceof Error ? resendError.message : message);
        }
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiClient.resendVerificationCode(email.trim());
      setNotice(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'w-full min-w-0 h-12 rounded-xl border border-cyan-300/15 bg-[#0a1730] pl-11 pr-12 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-4 focus:ring-cyan-400/10 disabled:bg-slate-900';
  const labelClass = 'mb-2 block text-sm font-semibold text-slate-200';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
      className="fixed inset-0 z-[100] flex min-h-[100dvh] items-start justify-center overflow-x-hidden overflow-y-auto overscroll-contain bg-[#020612]/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-4 md:items-center"
    >
      <div data-testid="auth-modal-shell" className="relative z-10 my-0 grid w-full min-w-0 max-w-[920px] grid-cols-1 items-stretch overflow-x-hidden overflow-y-visible rounded-2xl border border-sky-400/35 bg-[#071127] shadow-[0_30px_90px_rgba(0,0,0,0.75),0_0_40px_rgba(16,185,129,0.16)] sm:rounded-3xl md:my-auto md:overflow-hidden md:min-h-[560px] md:grid-cols-2 md:max-h-[calc(100dvh-2rem)]">
        <aside className={`relative order-2 hidden overflow-hidden p-6 text-white md:col-start-2 md:flex md:flex-col md:justify-between sm:p-8 lg:p-10 ${authConfig.promoPanelEnabled ? '' : 'md:hidden'}`} style={{ backgroundColor: authConfig.backgroundColor || '#071b31', backgroundImage: authConfig.promoImageUrl ? `linear-gradient(180deg, rgba(3,10,24,.38), rgba(3,10,24,.88)), url(${authConfig.promoImageUrl})` : undefined, backgroundSize: authConfig.promoImagePosition === 'contain' ? 'contain' : 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
          <div className="absolute -left-28 top-28 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg shadow-emerald-950/40">
                <img src={logoUrl} alt="Alom's English Center logo" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="text-lg font-black tracking-tight">ALOM’S</p>
                <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-emerald-300">English Center</p>
              </div>
            </div>

            <div className="mt-12 max-w-md">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-4 py-2 text-xs font-bold text-emerald-200">
                <Sparkles className="h-4 w-4" />
                {bn ? 'আপনার শেখার নতুন যাত্রা' : 'YOUR LEARNING JOURNEY STARTS HERE'}
              </span>
              <h1 className="mt-7 text-4xl font-black leading-[1.18] tracking-tight xl:text-5xl">
                {bn ? authConfig.welcomeTitleBn : authConfig.welcomeTitleEn}
              </h1>
              <p className="mt-6 max-w-sm text-base leading-8 text-slate-300">
                {bn ? authConfig.welcomeTextBn : authConfig.welcomeTextEn}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-12 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur">
              <BookOpen className="mb-3 h-5 w-5 text-emerald-300" />
              <p className="text-sm font-bold">{bn ? 'গোছানো কোর্স' : 'Structured courses'}</p>
              <p className="mt-1 text-xs text-slate-400">{bn ? 'নিজের গতিতে শিখুন' : 'Learn at your own pace'}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-4 backdrop-blur">
              <ShieldCheck className="mb-3 h-5 w-5 text-emerald-300" />
              <p className="text-sm font-bold">{bn ? 'নিরাপদ অ্যাকাউন্ট' : 'Secure account'}</p>
              <p className="mt-1 text-xs text-slate-400">{bn ? 'ইমেইল যাচাইসহ' : 'Email verification'}</p>
            </div>
          </div>
        </aside>

        <main className="relative order-1 flex min-h-0 min-w-0 flex-col justify-start overflow-visible bg-gradient-to-br from-[#0b1633] via-[#071026] to-[#050c1d] px-4 pb-6 pt-14 text-white [overflow-wrap:anywhere] sm:px-6 sm:py-8 md:col-start-1 md:justify-center md:p-10 md:overflow-y-auto">
          <button
            type="button"
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
            onClick={onClose}
            className="pointer-events-auto absolute right-4 top-3 z-[60] inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-slate-950/80 text-slate-100 shadow-lg backdrop-blur-sm transition hover:border-emerald-300/60 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#071127] md:right-5 md:top-4"
          >
            <X className="pointer-events-none h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
          <div className="mx-auto w-full min-w-0 max-w-md">
            <div className={`mb-6 md:hidden rounded-2xl p-3 sm:p-4 ${authConfig.promoPanelEnabled ? '' : 'hidden'}`} style={{ backgroundColor: authConfig.backgroundColor || '#071b31', backgroundImage: authConfig.promoImageUrl ? `linear-gradient(180deg, rgba(3,10,24,.4), rgba(3,10,24,.88)), url(${authConfig.promoImageUrl})` : undefined, backgroundSize: authConfig.promoImagePosition === 'contain' ? 'contain' : 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
              <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg">
                <img src={logoUrl} alt="Alom's English Center logo" className="h-full w-full object-contain" />
              </div>
              <p className="mt-3 text-center text-lg font-black tracking-tight text-white">ALOM’S ENGLISH CENTER</p>
              <p className="mt-1 text-center text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">Learn • Practice • Achieve</p>
              <h3 className="mx-auto mt-3 max-w-lg text-center text-lg font-black leading-tight text-white [text-wrap:balance] sm:text-xl">
                {bn ? (authConfig.welcomeTitleBn || 'ইংরেজি শেখা হোক আনন্দে!') : (authConfig.welcomeTitleEn || 'Learn English. Unlock your world.')}
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-center text-xs leading-5 text-slate-100/90 sm:text-sm sm:leading-6 [text-wrap:pretty]">
                {bn ? (authConfig.welcomeTextBn || 'IELTS, Spoken English ও একাডেমিক ইংরেজির প্রস্তুতি—এক জায়গায়।') : (authConfig.welcomeTextEn || 'Build confidence with expert-led courses, live classes and practice.')}
              </p>
            </div>

            <div className="mb-7">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-cyan-300">
                {recoveryStep ? (bn ? 'পাসওয়ার্ড রিকভারি' : 'PASSWORD RECOVERY') : verificationPending ? (bn ? 'ইমেইল ভেরিফিকেশন' : 'EMAIL VERIFICATION') : (bn ? 'স্বাগতম AEC-তে' : 'WELCOME TO AEC')}
              </p>
              <h2 id="auth-modal-heading" className="mt-2 text-2xl font-black leading-tight tracking-tight text-white [overflow-wrap:anywhere] sm:text-3xl">
                {recoveryStep ? (bn ? 'পাসওয়ার্ড পুনরুদ্ধার করুন' : 'Recover your password') : verificationPending
                  ? (bn ? 'ইমেইল যাচাই করুন' : 'Verify your email')
                  : mode === 'login'
                    ? (bn ? 'আবার ফিরে আসায় স্বাগতম!' : 'Welcome back!')
                    : (bn ? 'আপনার অ্যাকাউন্ট তৈরি করুন' : 'Create your account')}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                {recoveryStep ? (bn ? 'ইমেইলে পাঠানো কোড ও নতুন পাসওয়ার্ড লিখুন।' : 'Enter your recovery code and choose a new password.') : verificationPending
                  ? (bn ? 'আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।' : 'Enter the 6-digit code we sent to your email address.')
                  : mode === 'login'
                    ? (bn ? 'আপনার শেখা চালিয়ে যেতে অ্যাকাউন্টে প্রবেশ করুন।' : 'Sign in to continue your learning journey.')
                    : (bn ? 'কোর্স, লাইভ ক্লাস ও অনুশীলন শুরু করতে রেজিস্ট্রেশন করুন।' : 'Register to access courses, live classes and practice.')}
              </p>
            </div>

            {!verificationPending && (
              <div className="mb-6 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-white/[.04] p-1 sm:mb-7 sm:p-1.5">
                {loginEnabled && <button type="button" onClick={() => { setMode('login'); setError(null); setNotice(null); }} className={`rounded-xl py-3 text-sm font-bold transition ${mode === 'login' ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 text-white shadow-[0_0_22px_rgba(16,185,129,0.28)]' : 'text-slate-400 hover:text-white'}`}>
                  {bn ? 'লগইন' : 'Sign in'}
                </button>}
                {registrationEnabled && <button type="button" onClick={() => { setMode('register'); setError(null); setNotice(null); }} className={`rounded-xl py-3 text-sm font-bold transition ${mode === 'register' ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 text-white shadow-[0_0_22px_rgba(16,185,129,0.28)]' : 'text-slate-400 hover:text-white'}`}>
                  {bn ? 'রেজিস্ট্রেশন' : 'Create account'}
                </button>}
              </div>
            )}

            {!verificationPending && !recoveryStep && (socialProviders.google || socialProviders.facebook) && (
              <div className="mb-6 space-y-3">
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  {socialProviders.google && (
                    <a href={`/api/auth/oauth/google?mode=${mode}`} className="flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[.06] px-3 text-sm font-bold text-slate-100 transition hover:bg-white/10">
                      <span aria-hidden="true" className="shrink-0 text-xl font-black text-[#4285F4]">G</span>
                      <span className="truncate">{bn ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}</span>
                    </a>
                  )}
                  {socialProviders.facebook && (
                    <a href={`/api/auth/oauth/facebook?mode=${mode}`} className="flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-[#1877F2] bg-[#1877F2] px-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#166FE5]">
                      <span aria-hidden="true" className="shrink-0 text-xl font-black">f</span>
                      <span className="truncate">{bn ? 'Facebook দিয়ে চালিয়ে যান' : 'Continue with Facebook'}</span>
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />{bn ? 'অথবা ইমেইল / মোবাইল দিয়ে' : 'or continue with email / mobile'}<span className="h-px flex-1 bg-slate-200" /></div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
              {!verificationPending && registrationEnabled && mode === 'register' && (
                <div>
                  <label className={labelClass}>{bn ? 'আপনার সম্পূর্ণ নাম' : 'Full name'}</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input required autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={bn ? 'আপনার নাম লিখুন' : 'Enter your full name'} className={inputClass} />
                  </div>
                </div>
              )}

              {(!verificationPending || recoveryStep) && (
                <div>
                  <label className={labelClass}>{bn ? (mode === 'login' && !recoveryStep ? 'ইমেইল বা মোবাইল নম্বর' : 'ইমেইল ঠিকানা') : (mode === 'login' && !recoveryStep ? 'Email or mobile number' : 'Email address')}</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute inset-y-0 left-0 my-auto ml-4 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <input type={mode === 'login' && !recoveryStep ? 'text' : 'email'} required autoComplete={mode === 'login' && !recoveryStep ? 'username' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mode === 'login' && !recoveryStep ? (bn ? 'ইমেইল / 01XXXXXXXXX' : 'Email / 01XXXXXXXXX') : 'name@example.com'} className={inputClass} />
                  </div>
                </div>
              )}

              {!verificationPending && mode === 'register' && (
                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>{bn ? 'মোবাইল নম্বর' : 'Mobile number'}</label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute inset-y-0 left-0 my-auto ml-4 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      <input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className={inputClass} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{bn ? 'ফোন নম্বর যাচাই (SMS OTP) চালু না হওয়া পর্যন্ত ইমেইল দিয়েই সাইন ইন করতে হবে।' : 'Sign in with email until phone-number verification (SMS OTP) is enabled.'}</p>
                  </div>
                  <div>
                    <label className={labelClass}>{bn ? 'ব্রাঞ্চ' : 'Preferred branch'}</label>
                    <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 sm:text-sm">
                      <option value="online">{bn ? 'শুধু অনলাইন' : 'Online only'}</option>
                      {campuses.map((campus) => <option key={campus.id} value={campus.id}>{bn ? campus.nameBn : campus.nameEn}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {!verificationPending && !recoveryStep && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className={labelClass + ' mb-0'}>{bn ? 'পাসওয়ার্ড' : 'Password'}</label>
                    {mode === 'register' && <span className="text-[11px] font-medium text-slate-400">{bn ? 'কমপক্ষে ৮ অক্ষর' : 'At least 8 characters'}</span>}
                  </div>
                  <div className="relative h-12 w-full min-w-0">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input type={showPassword ? 'text' : 'password'} required minLength={mode === 'register' ? 8 : 6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={inputClass + ' relative h-12 pl-11 pr-14'} />
                    <button type="button" aria-label={showPassword ? (bn ? "পাসওয়ার্ড লুকান" : "Hide password") : (bn ? "পাসওয়ার্ড দেখান" : "Show password")} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)} className="absolute right-2 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">{showPassword ? <EyeOff className="pointer-events-none h-4 w-4 shrink-0" aria-hidden="true" /> : <Eye className="pointer-events-none h-4 w-4 shrink-0" aria-hidden="true" />}</button>
                  </div>
                  {mode === 'register' && (() => {
                    const strength = getPasswordStrength(password);
                    const strengthLabel = bn
                      ? strength.level === 'strong' ? 'শক্তিশালী' : strength.level === 'medium' ? 'মাঝারি' : 'দুর্বল'
                      : strength.level === 'strong' ? 'Strong' : strength.level === 'medium' ? 'Medium' : 'Weak';
                    return (
                      <div className="mt-3" aria-live="polite">
                        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                          <span>{bn ? 'পাসওয়ার্ডের শক্তি' : 'Password strength'}</span>
                          <span className={strength.level === 'strong' ? 'text-emerald-300' : strength.level === 'medium' ? 'text-amber-300' : 'text-rose-300'}>{strengthLabel}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5" role="meter" aria-label={bn ? 'পাসওয়ার্ডের শক্তি' : 'Password strength'} aria-valuemin={0} aria-valuemax={3} aria-valuenow={strength.score}>
                          {[1, 2, 3].map((step) => <span key={step} className={`h-1.5 rounded-full ${step <= strength.score ? strength.level === 'strong' ? 'bg-emerald-400' : strength.level === 'medium' ? 'bg-amber-400' : 'bg-rose-400' : 'bg-white/10'}`} />)}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {recoveryStep && recoveryStep === 'reset' && <div className="space-y-3"><label className={labelClass}>{bn ? '৬ সংখ্যার রিকভারি কোড' : '6-digit recovery code'}</label><input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className={inputClass} /><label className={labelClass}>{bn ? 'নতুন পাসওয়ার্ড' : 'New password'}</label><input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} /></div>}

              {verificationPending && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-800"><Mail className="h-4 w-4" />{email}</div>
                    <p className="mt-1 text-xs leading-5 text-emerald-700">{bn ? 'কোডটি ১০ মিনিটের মধ্যে ব্যবহার করুন।' : 'The code is valid for 10 minutes.'}</p>
                  </div>
                  <label className={labelClass}>{bn ? '৬ সংখ্যার OTP কোড' : '6-digit verification code'}</label>
                  <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="h-16 w-full rounded-2xl border border-slate-200 bg-white text-center font-mono text-3xl font-black tracking-[0.55em] text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10" />
                  <button type="button" disabled={busy} onClick={() => void handleResendCode()} className="text-sm font-bold text-emerald-700 hover:text-emerald-900 disabled:opacity-50">{bn ? 'নতুন কোড পাঠান' : 'Resend verification code'}</button>
                </div>
              )}

              {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}
              {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</div>}

              <button type="submit" disabled={busy || (verificationPending && verificationCode.length !== 6)} className="aec-auth-primary btn-shine group relative flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 px-5 py-4 text-sm font-extrabold text-white shadow-[0_10px_28px_rgba(16,185,129,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_34px_rgba(16,185,129,0.42)] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60">
                {recoveryStep || verificationPending ? <ShieldCheck className="h-5 w-5" /> : mode === 'register' ? <UserPlus className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}
                {busy
                  ? (bn ? 'অপেক্ষা করুন...' : 'Please wait...')
                  : recoveryStep ? (recoveryStep === 'request' ? (bn ? 'রিকভারি কোড পাঠান' : 'Send recovery code') : (bn ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Reset password'))
                  : verificationPending
                    ? (bn ? 'ইমেইল যাচাই সম্পন্ন করুন' : 'Verify email & continue')
                    : mode === 'login'
                      ? (bn ? 'নিরাপদে লগইন করুন' : 'Sign in securely')
                      : (bn ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create my account')}
              </button>
            </form>

            {!verificationPending && !recoveryStep && mode === 'login' && email.includes('@') && <button type="button" onClick={() => { setRecoveryStep('request'); setError(null); setNotice(null); }} className="mt-5 w-full text-center text-sm font-bold text-emerald-700">{bn ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}</button>}
            {recoveryStep && <button type="button" onClick={() => { setRecoveryStep(null); setError(null); setNotice(null); }} className="mt-3 w-full text-center text-sm font-bold text-slate-500">{bn ? 'লগইনে ফিরে যান' : 'Back to sign in'}</button>}
            <div className="mt-6 flex items-start justify-center gap-2 text-center text-xs leading-5 text-slate-400 sm:mt-7">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              {bn ? 'আপনার অ্যাকাউন্ট সুরক্ষিত রাখতে ইমেইল যাচাই প্রয়োজন।' : 'Email verification helps keep your account secure.'}
            </div>
            <p className="mt-8 text-center text-xs text-slate-400">© 2026 Alom’s English Center · AEC</p>
          </div>
        </main>
      </div>
    </div>
  );
}
