import { useEffect } from 'react';
import type { SiteSettings } from '../types/lms';
import { validateAnalyticsStack } from '../utils/lmsLogic';

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function SeoPixelManager({ settings }: { settings: SiteSettings }) {
  useEffect(() => {
    const seo = settings.seoMeta;
    const brandName = settings.brandName || "Alom's English Center";
    const siteTitle = seo?.siteTitle || `${brandName} — LMS`;
    document.title = siteTitle;

    if (seo?.metaDescription) {
      upsertMeta('name', 'description', seo.metaDescription);
      upsertMeta('property', 'og:description', seo.metaDescription);
    }
    upsertMeta('property', 'og:title', siteTitle);
    if (seo?.metaKeywords) upsertMeta('name', 'keywords', seo.metaKeywords);
    if (seo?.ogImageUrl) upsertMeta('property', 'og:image', seo.ogImageUrl);

    if (seo?.faviconUrl) {
      let link = document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = seo.faviconUrl;
    }

    const validated = validateAnalyticsStack(seo);
    // Inject GA4 only if valid ID is configured in Admin Settings
    if (validated.validGaId && !document.getElementById('aec-ga4-script')) {
      const s = document.createElement('script');
      s.id = 'aec-ga4-script';
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validated.validGaId)}`;
      document.head.appendChild(s);
    }
  }, [settings]);

  return null;
}
