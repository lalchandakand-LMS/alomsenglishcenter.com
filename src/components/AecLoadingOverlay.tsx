import { useEffect, useState } from 'react';
import type { AppLanguage } from '../i18n/translations';
import type { SiteSettings } from '../types/lms';

interface AecLoadingOverlayProps {
  settings?: SiteSettings['loadingScreen'];
  lang: AppLanguage;
}

export function AecLoadingOverlay({ settings, lang }: AecLoadingOverlayProps) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  const config = {
    logoUrl: settings?.logoUrl || '/aec-logo.png',
    animation: settings?.animation || 'orbit',
    textBn: settings?.textBn || 'লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...',
    textEn: settings?.textEn || 'Loading, please wait...',
    backgroundColor: settings?.backgroundColor || '#050814',
    speedMs: Math.min(3000, Math.max(600, settings?.speedMs || 1400)),
  };
  return (
    <div className="aec-loading-overlay" role="status" aria-live="polite" style={{ backgroundColor: config.backgroundColor }}>
      <div className={`aec-loader-mark aec-loader-${config.animation}`} style={{ '--aec-loader-speed': `${config.speedMs}ms` } as React.CSSProperties}>
        <img src={config.logoUrl} alt="Alom's English Center" />
        <span />
      </div>
      <p>{lang === 'bn' ? config.textBn : config.textEn}</p>
      <span className="sr-only">Loading</span>
    </div>
  );
}
