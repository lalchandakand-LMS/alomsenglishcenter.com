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

    if (seo?.canonicalUrl && /^https?:\/\//i.test(seo.canonicalUrl)) {
      let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      canonical.href = seo.canonicalUrl;
    }

    if (seo?.faviconUrl) {
      let link = document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = seo.faviconUrl;
    }

    // Update Schema.org JSON-LD metadata safely via textContent
    const schemaEl = document.getElementById('aec-schema-org');
    if (schemaEl) {
      const organizationSchema: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'EducationalOrganization',
        name: brandName,
        description: seo?.metaDescription || "IELTS, Spoken English, Grammar and Academic English LMS in Bangladesh",
      };
      const verifiedPhone = (seo?.schemaOrgPhone || settings.hotline || '').trim();
      const verifiedAddress = (seo?.schemaOrgAddress || '').trim();
      if (verifiedPhone) organizationSchema.telephone = verifiedPhone;
      if (verifiedAddress) {
        organizationSchema.address = {
          '@type': 'PostalAddress',
          streetAddress: verifiedAddress,
          addressCountry: 'BD',
        };
      }
      schemaEl.textContent = JSON.stringify(organizationSchema);
    }

    const validated = validateAnalyticsStack(seo);

    if (validated.validGaId && !document.getElementById('aec-ga4-script')) {
      const s = document.createElement('script');
      s.id = 'aec-ga4-script';
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validated.validGaId)}`;
      document.head.appendChild(s);

      const inline = document.createElement('script');
      inline.id = 'aec-ga4-init';
      inline.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${validated.validGaId}');`;
      document.head.appendChild(inline);
    }

    if (validated.validGtmId && !document.getElementById('aec-gtm-script')) {
      const s = document.createElement('script');
      s.id = 'aec-gtm-script';
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(validated.validGtmId)}`;
      document.head.appendChild(s);
    }

    if (validated.validFbPixelId && !document.getElementById('aec-fb-pixel')) {
      const s = document.createElement('script');
      s.id = 'aec-fb-pixel';
      s.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${validated.validFbPixelId}');fbq('track','PageView');`;
      document.head.appendChild(s);
    }

    if (validated.validHotjarId && !document.getElementById('aec-hotjar-script')) {
      const s = document.createElement('script');
      s.id = 'aec-hotjar-script';
      s.async = true;
      s.src = `https://static.hotjar.com/c/hotjar-${validated.validHotjarId}.js?sv=6`;
      document.head.appendChild(s);
    }

    if (validated.validCloudflareToken && !document.getElementById('aec-cf-beacon')) {
      const s = document.createElement('script');
      s.id = 'aec-cf-beacon';
      s.defer = true;
      s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      s.setAttribute('data-cf-beacon', JSON.stringify({ token: validated.validCloudflareToken }));
      document.head.appendChild(s);
    }
  }, [settings]);

  return null;
}
