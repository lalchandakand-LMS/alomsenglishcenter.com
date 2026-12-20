import { CheckCircle2, Download, RefreshCw, Smartphone, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppLanguage } from '../i18n/translations';

export function PWAInstallButton({
  lang,
  variant = 'compact',
}: {
  lang: AppLanguage;
  variant?: 'compact' | 'banner';
}) {
  const {
    canPromptInstall,
    isInstalled,
    promptInstall,
    appVersion,
    latestVersion,
    updateStatus,
    checkSafeUpdate,
    applySafeUpdate,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'manual') {
      setShowGuide((p) => !p);
    }
  };

  if (variant === 'banner') {
    return (
      <div className="bg-gradient-to-r from-[#0F2418] to-[#0A1320] border border-emerald-500/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
              <span>
                {lang === 'bn'
                  ? 'মোবাইল ও ডেস্কটপ অ্যাপ ইনস্টল করুন (PWA)'
                  : 'Install Official Mobile & Desktop App'}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono text-emerald-300">
                v{appVersion}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {isInstalled
                ? lang === 'bn'
                  ? 'অ্যাপ ইনস্টল করা আছে — সেইফ ভার্সন আপডেট চালু।'
                  : 'App installed — safe version updates are enabled.'
                : lang === 'bn'
                  ? 'Android, iPhone ও Windows/Mac পিসিতে ইনস্টল করে দ্রুত ক্লাস করুন।'
                  : 'Install the website as an app on supported Android, iOS, Windows, or Mac browsers.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClick}
            className="px-4 py-2 rounded-xl bg-[#1CAB55] hover:bg-[#169148] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isInstalled
                ? lang === 'bn'
                  ? 'ইনস্টলড'
                  : 'Installed'
                : canPromptInstall
                  ? lang === 'bn'
                    ? 'ইনস্টল করুন'
                    : 'Install App'
                  : lang === 'bn'
                    ? 'ইনস্টল গাইড'
                    : 'Install Guide'}
            </span>
          </button>

          {updateStatus === 'update-available' ? (
            <button
              type="button"
              onClick={applySafeUpdate}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {lang === 'bn'
                  ? `আপডেট v${latestVersion} (নিরাপদ)`
                  : `Apply Update v${latestVersion}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={checkSafeUpdate}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
              <span>
                {updateStatus === 'checking'
                  ? lang === 'bn'
                    ? 'চেক হচ্ছে...'
                    : 'Checking...'
                  : updateStatus === 'up-to-date'
                    ? lang === 'bn'
                      ? 'সর্বশেষ সংস্করণ'
                      : 'Up to Date'
                    : lang === 'bn'
                      ? 'আপডেট চেক'
                      : 'Check Update'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        className="h-8 px-2.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
      >
        {isInstalled ? (
          <>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{lang === 'bn' ? 'অ্যাপ ইনস্টলড' : 'App Installed'}</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'অ্যাপ' : 'App'}</span>
          </>
        )}
      </button>

      {showGuide && !canPromptInstall && (
        <div className="absolute right-0 top-10 w-64 bg-[#0B1220] border border-white/15 rounded-xl p-3.5 text-xs text-slate-200 shadow-2xl z-50">
          <p className="font-bold text-white mb-1">
            {lang === 'bn' ? 'ডিভাইসে ইনস্টল করার নিয়ম' : 'How to Install App'}
          </p>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {lang === 'bn'
              ? 'Chrome/Edge ব্রাউজারের Address bar-এ Install আইকনে ক্লিক করুন অথবা Safari Share -> "Add to Home Screen" ব্যবহার করুন।'
              : 'Click the Install icon in Chrome/Edge address bar, or tap Share -> "Add to Home Screen" on mobile.'}
          </p>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="mt-2 text-[11px] text-emerald-400 font-semibold hover:underline cursor-pointer"
          >
            {lang === 'bn' ? 'ঠিক আছে' : 'Got it'}
          </button>
        </div>
      )}
    </div>
  );
}

export function OfflineIndicator({ lang }: { lang: AppLanguage }) {
  const { isOnline } = usePWAInstall();
  if (isOnline) return null;

  return (
    <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5" />
      <span>
        {lang === 'bn'
          ? 'আপনি অফলাইনে আছেন — ওয়েবসাইটের ক্যাশ করা অংশ সীমিতভাবে পাওয়া যেতে পারে।'
          : 'You are offline — some cached website assets may still be available.'}
      </span>
    </div>
  );
}
