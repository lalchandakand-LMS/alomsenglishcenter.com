import type { Dispatch, SetStateAction } from 'react';
import { ExternalLink } from 'lucide-react';
import type { LandingPageSeo, SiteSettings } from '../types/lms';
import { ImagePickerField } from './ImagePickerField';

interface AdminSeoSecuritySettingsProps {
  mode: 'seo_security';
  draft: SiteSettings;
  seo: LandingPageSeo;
  sec: NonNullable<SiteSettings['securitySettings']>;
  seoPublicOrigin: string;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  isDark: boolean;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
}

export function AdminSeoSecuritySettings({ mode, draft, seo, sec, seoPublicOrigin, setDraft, isDark, panelCls, subPanelCls, inputCls, mutedText }: AdminSeoSecuritySettingsProps) {
  return (
    {mode === 'seo_security' && (
        <div className="space-y-6 text-xs">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <h3 className="text-base font-extrabold">Logos, Favicon &amp; OpenGraph SEO</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ImagePickerField
                label="Site Logo Image"
                value={seo.logoUrl}
                onChange={(url) => setDraft({ ...draft, logoUrl: url, seoMeta: { ...seo, logoUrl: url } })}
                isDark={isDark}
                compactIconMode
                folder="branding"
              />
              <ImagePickerField
                label="Android App Launcher Icon (Next Release)"
                value={draft.mobileAppIconUrl || ''}
                onChange={(url) => setDraft({ ...draft, mobileAppIconUrl: url })}
                isDark={isDark}
                compactIconMode
                folder="branding"
              />
              <ImagePickerField
                label="Favicon / OG Share Card"
                value={seo.ogImageUrl}
                onChange={(url) =>
                  setDraft({ ...draft, seoMeta: { ...seo, ogImageUrl: url, faviconUrl: url } })
                }
                isDark={isDark}
                compactIconMode
                folder="branding"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Website Browser &amp; Social Share Title</label>
                <input
                  value={seo.siteTitle}
                  maxLength={100}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, siteTitle: e.target.value } })}
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
                <p className={`mt-1 text-[11px] ${mutedText}`}>Controls the homepage browser title and Facebook, Messenger, WhatsApp and Twitter link-preview title. Save and publish CMS changes to apply.</p>
              </div>
              <div>
                <label className="block font-semibold mb-1">HTTPS Asset CDN Base URL (optional)</label>
                <input
                  value={seo.cdnBaseUrl}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, cdnBaseUrl: e.target.value } })}
                  placeholder="https://cdn.alomsenglishcenter.com"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Meta Description</label>
                <textarea
                  rows={2}
                  value={seo.metaDescription}
                  onChange={(e) =>
                    setDraft({ ...draft, seoMeta: { ...seo, metaDescription: e.target.value } })
                  }
                  className={`w-full p-2.5 rounded-lg border ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Google Analytics 4 ID (G-XXXXXXXX)</label>
                <input
                  value={seo.gaMeasurementId}
                  onChange={(e) =>
                    setDraft({ ...draft, seoMeta: { ...seo, gaMeasurementId: e.target.value } })
                  }
                  placeholder="G-XXXXXXXXXX"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Meta / Facebook Pixel ID</label>
                <input
                  value={seo.fbPixelId}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, fbPixelId: e.target.value } })}
                  placeholder="123456789012345"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Canonical Site URL</label>
                <input
                  value={seo.canonicalUrl}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, canonicalUrl: e.target.value } })}
                  placeholder="https://alomsenglishcenter.com"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Google Tag Manager ID (GTM-XXXXXX)</label>
                <input
                  value={seo.gtmContainerId}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, gtmContainerId: e.target.value } })}
                  placeholder="GTM-XXXXXXX"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Hotjar Site ID</label>
                <input
                  value={seo.hotjarSiteId}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, hotjarSiteId: e.target.value } })}
                  placeholder="1234567"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Cloudflare Web Analytics Beacon Token</label>
                <input
                  value={seo.cloudflareBeaconToken}
                  onChange={(e) =>
                    setDraft({ ...draft, seoMeta: { ...seo, cloudflareBeaconToken: e.target.value } })
                  }
                  placeholder="32-char hex token"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Google Ads Conversion ID</label>
                <input
                  value={seo.googleConversionId}
                  onChange={(e) =>
                    setDraft({ ...draft, seoMeta: { ...seo, googleConversionId: e.target.value } })
                  }
                  placeholder="AW-XXXXXXXXX"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Google Ads Conversion Label</label>
                <input
                  value={seo.googleConversionLabel}
                  onChange={(e) =>
                    setDraft({ ...draft, seoMeta: { ...seo, googleConversionLabel: e.target.value } })
                  }
                  placeholder="ConversionLabel"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Mixpanel Project Token</label>
                <input
                  value={seo.mixpanelToken}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, mixpanelToken: e.target.value } })}
                  placeholder="Mixpanel token"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Schema.org Organization Phone</label>
                <input
                  value={seo.schemaOrgPhone}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgPhone: e.target.value } })}
                  placeholder="Enter the verified organization phone"
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Schema.org Head Office Address</label>
                <input
                  value={seo.schemaOrgAddress}
                  onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgAddress: e.target.value } })}
                  placeholder="Enter the verified head office address"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <div className="sm:col-span-2 rounded-xl border border-blue-400/20 bg-blue-500/5 p-4 space-y-2">
                <h4 className="font-extrabold text-sm">Google Search Console Verification</h4>
                <p className={`text-[11px] ${mutedText}`}>In Google Search Console choose HTML tag verification, then paste only the content value from the tag here. Save and publish the website settings before clicking Verify in Google Search Console.</p>
                <div className={`rounded-lg border border-white/10 p-3 text-[11px] ${mutedText}`}><p className="font-bold text-slate-200">Your public indexing endpoints</p><p className="mt-1">Sitemap: <a className="text-orange-300 underline" href="/sitemap.xml" target="_blank" rel="noreferrer">/sitemap.xml</a> · Crawler rules: <a className="text-orange-300 underline" href="/robots.txt" target="_blank" rel="noreferrer">/robots.txt</a></p><p className="mt-1">After publishing this verification value, open Google Search Console, complete ownership verification, then submit <span className="font-mono">sitemap.xml</span> under Sitemaps. These links are generated by this LMS; no WordPress plugin is required.</p></div>
                <label className="block"><span className="block font-semibold mb-1">HTML tag verification content</span><input value={seo.googleSearchConsoleVerification || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, googleSearchConsoleVerification: e.target.value } })} placeholder="Paste the content value only" className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} /></label>
              </div>
              <div className="sm:col-span-2 rounded-xl border border-orange-400/20 bg-orange-500/5 p-4 space-y-3">
                <div>
                  <h4 className="font-extrabold text-sm">Google Business Profile &amp; Local SEO</h4>
                  <p className={`mt-1 text-[11px] ${mutedText}`}>Use the exact public details shown on your verified Google Business Profile. These fields add organization and location information to the website's structured data; they do not create or verify a Google listing.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block"><span className="block font-semibold mb-1">Google Business Profile URL</span><input value={seo.googleBusinessProfileUrl || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, googleBusinessProfileUrl: e.target.value } })} placeholder="https://g.page/r/..." className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} /></label>
                  <label className="block"><span className="block font-semibold mb-1">Google Maps Place URL</span><input value={seo.googleMapsUrl || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, googleMapsUrl: e.target.value } })} placeholder="https://maps.google.com/..." className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} /></label>
                  <label className="block"><span className="block font-semibold mb-1">City / Locality</span><input value={seo.schemaOrgAddressLocality || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgAddressLocality: e.target.value } })} placeholder="Enter verified city or locality" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                  <label className="block"><span className="block font-semibold mb-1">Division / Region</span><input value={seo.schemaOrgAddressRegion || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgAddressRegion: e.target.value } })} placeholder="Enter verified division or region" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                  <label className="block"><span className="block font-semibold mb-1">Postal Code</span><input value={seo.schemaOrgPostalCode || ''} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgPostalCode: e.target.value } })} placeholder="Postal code" className={`w-full h-9 px-3 rounded-lg border ${inputCls}`} /></label>
                  <label className="block"><span className="block font-semibold mb-1">Country Code</span><input value={seo.schemaOrgAddressCountry || 'BD'} maxLength={2} onChange={(e) => setDraft({ ...draft, seoMeta: { ...seo, schemaOrgAddressCountry: e.target.value.toUpperCase() } })} placeholder="BD" className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`} /></label>
                </div>
              </div>
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-search-console-tools">
            <div>
              <h3 className="text-base font-extrabold">Google Search Console &amp; Search Engine Tools</h3>
              <p className={`mt-1 text-[11px] ${mutedText}`}>These tools work with this React/Express website. The sitemap and robots file are generated by the LMS automatically.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {[
                { label: 'Google Search Console', href: 'https://search.google.com/search-console' },
                { label: 'Google Analytics', href: 'https://analytics.google.com/analytics/web/' },
                { label: 'Open XML Sitemap', href: seoPublicOrigin + '/sitemap.xml' },
                { label: 'Open robots.txt', href: seoPublicOrigin + '/robots.txt' },
              ].map((item) => (
                <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" className={`min-h-11 rounded-xl border border-orange-400/25 px-3 py-3 font-bold text-center hover:border-orange-500 hover:bg-orange-500/5 transition inline-flex items-center justify-center gap-2 ${isDark ? 'text-orange-200' : 'text-orange-700'}`}>
                  {item.label}<ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              ))}
            </div>
            <ol className={`list-decimal pl-5 space-y-2 text-[11px] leading-relaxed ${mutedText}`}>
              <li>Google Search Console-এ <strong>Domain property</strong> যোগ করে DNS TXT record দিয়ে verify করা সবচেয়ে ভালো। DNS access না থাকলে URL-prefix property বেছে HTML tag verification ব্যবহার করুন।</li>
              <li>HTML tag-এর শুধু <code>content</code> value উপরের verification field-এ বসিয়ে CMS settings Save করুন; তারপর Search Console-এ Verify চাপুন।</li>
              <li>Verification হলে Search Console-এর Sitemaps অংশে <code>sitemap.xml</code> submit করুন। Sitemap-এ প্রকাশিত course, category, landing page ও legal page স্বয়ংক্রিয়ভাবে যুক্ত হয়।</li>
              <li>Google Analytics-এর জন্য উপরের GA4 Measurement ID অথবা Google Tag Manager ID ব্যবহার করুন। দুটো একসঙ্গে দিলে GTM-কে অগ্রাধিকার দেওয়া হয়, যাতে duplicate tracking না হয়।</li>
            </ol>
            <p className={`rounded-xl border border-sky-400/20 bg-sky-500/5 p-3 text-[11px] leading-relaxed ${mutedText}`}>Google Site Kit মূলত WordPress plugin; এই React/Express LMS-এ এটি install করার প্রয়োজন নেই। এখানে GA4, Tag Manager এবং Search Console verification সরাসরি built-in। Google Business Profile আলাদাভাবে তৈরি ও verify করতে হবে; website schema একা Google Knowledge Panel নিশ্চিত করে না।</p>
          </div>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-base font-extrabold">Admin Access &amp; PIN Enforcement</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${subPanelCls}`}>
                <span className="font-semibold">Require Admin Security PIN for Control Center</span>
                <input
                  type="checkbox"
                  checked={sec.requirePinAndOtp}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      securitySettings: { ...sec, requirePinAndOtp: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>
              <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${subPanelCls}`}>
                <span className="font-semibold">Hide Public Admin Link for Non-Admins</span>
                <input
                  type="checkbox"
                  checked={sec.hideAdminNavLink}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      securitySettings: { ...sec, hideAdminNavLink: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>
            </div>
          </div>
        </div>
      )}
  );
}
