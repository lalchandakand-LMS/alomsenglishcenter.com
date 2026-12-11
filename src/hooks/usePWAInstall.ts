import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type SafeUpdateStatus = 'idle' | 'checking' | 'up-to-date' | 'update-available' | 'error';

export const CURRENT_APP_VERSION = '2.0.0';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    );
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [updateStatus, setUpdateStatus] = useState<SafeUpdateStatus>('idle');
  const [latestVersion, setLatestVersion] = useState<string>(CURRENT_APP_VERSION);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (!deferredPrompt) return 'manual';
    await deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (result.outcome === 'accepted') {
      setIsInstalled(true);
    }
    return result.outcome;
  };

  const checkSafeUpdate = async () => {
    setUpdateStatus('checking');
    try {
      let swHasWaiting = false;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          swHasWaiting = Boolean(reg.waiting);
        }
      }
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('Health endpoint unreachable');
      const data = (await res.json()) as { version?: string };
      const serverVersion = data.version || CURRENT_APP_VERSION;
      setLatestVersion(serverVersion);
      setLastCheckedAt(new Date().toLocaleTimeString());
      if (swHasWaiting || serverVersion !== CURRENT_APP_VERSION) {
        setUpdateStatus('update-available');
      } else {
        setUpdateStatus('up-to-date');
      }
    } catch {
      setUpdateStatus('error');
    }
  };

  const applySafeUpdate = async () => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
    window.location.reload();
  };

  return {
    canPromptInstall: Boolean(deferredPrompt),
    isInstalled,
    isOnline,
    promptInstall,
    appVersion: CURRENT_APP_VERSION,
    latestVersion,
    updateStatus,
    lastCheckedAt,
    checkSafeUpdate,
    applySafeUpdate,
  };
}
