import { motion, useReducedMotion } from 'motion/react';
import {
  Facebook, Instagram, Linkedin, MessageCircle, Music2, Youtube, Send, AtSign, Pin, Video, X, Globe,
} from 'lucide-react';
import type { AppView, BranchManagerProfile, SiteSettings } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { filterActiveStorefrontBranches, normalizeHexColor } from '../utils/lmsLogic';

interface PublicFooterProps {
  settings: SiteSettings;
  branchManagers: BranchManagerProfile[];
  lang: AppLanguage;
  onNavigateView?: (view: AppView) => void;
}

function isVerifiedCampusPhone(phone?: string): boolean {
  const digits = (phone || '').replace(/\D/g, '');
  const unverified = new Set(['16910', '8801711002233', '8801711004455', '8801711006677', '01711002233', '01711004455', '01711006677']);
  return digits.length >= 10 && !unverified.has(digits);
}

function getSocialIcon(platform: NonNullable<SiteSettings['socialLinks']>[number]['platform']) {
  switch (platform) {
    case 'facebook': return Facebook;
    case 'instagram': return Instagram;
    case 'youtube': return Youtube;
    case 'tiktok': return Music2;
    case 'whatsapp': return MessageCircle;
    case 'linkedin': return Linkedin;
    case 'telegram': return Send;
    case 'x': return X;
    case 'threads': return AtSign;
    case 'pinterest': return Pin;
    case 'vimeo': return Video;
    default: return Globe;
  }
}

export function PublicFooter({ settings, branchManagers, lang, onNavigateView }: PublicFooterProps) {
  const prefersReducedMotion = useReducedMotion();
  const theme = { ...SEED_SITE_SETTINGS.themeColors!, ...(settings.themeColors || {}) };
  const footerBg = normalizeHexColor(theme.footerBg, '#000000');
  const copy = { ...SEED_SITE_SETTINGS.sectionCopy!, ...(settings.sectionCopy || {}) };
  const campuses = filterActiveStorefrontBranches(settings.campuses || [], branchManagers);
  const publicWhatsApp = (settings.socialLinks || []).find((link) =>
    link.active && link.platform === 'whatsapp' && /^https?:\/\//i.test(link.url.trim())
  );
  const publicYouTube = (settings.socialLinks || []).find((link) =>
    link.active && link.platform === 'youtube' && /^https?:\/\//i.test(link.url.trim())
  );
  const defaultHomeSectionOrder = ['branches', 'catalog', 'online', 'offline', 'resources', 'teachers', 'stats', 'testimonials', 'photoStoryCarousel', 'notices', 'faq', 'admission', 'store', ...(settings.customHomepageSections || []).map((section) => `custom:${section.id}`), 'footer'];
  const homeSectionOrder = [...(settings.homeSectionOrder || defaultHomeSectionOrder)].filter((key, index, list) => (defaultHomeSectionOrder.includes(key) || key.startsWith('custom:')) && list.indexOf(key) === index);
  defaultHomeSectionOrder.forEach((key) => { if (!homeSectionOrder.includes(key)) homeSectionOrder.push(key); });
  const sectionOrderStyle = (key: string) => ({
    order: homeSectionOrder.indexOf(key) < 0 ? 12 : homeSectionOrder.indexOf(key),
  });
  const revealMotion = theme.animationsEnabled !== false && !prefersReducedMotion
    ? { initial: { opacity: 0, y: 26 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.12 }, transition: { duration: 0.62, ease: [0.22, 1, 0.36, 1] as const } }
    : {};
  if (settings.homeSectionVisibility?.footer === false) return null;

  return (
            <motion.footer {...revealMotion} data-aec-home-section="footer" style={{ ...sectionOrderStyle('footer'), backgroundColor: footerBg }}
              data-aec-footer-motion={theme.animationsEnabled !== false && !prefersReducedMotion ? 'true' : 'false'}
              className="aec-public-footer mt-10 border-t border-white/10 text-slate-300 py-12"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
                <div>
                  <div className="flex items-center gap-3"><img src="/aec-logo.png" alt="Alom’s English Center logo" className="h-11 w-11 shrink-0 rounded-xl border border-white/10 bg-white/5 object-contain p-1" /><p className="text-base font-extrabold text-white">{settings.brandName}</p></div>
                  <p className="mt-2 text-slate-400 leading-relaxed">
                    {lang === 'bn' ? copy.footerTaglineBn : copy.footerTaglineEn}
                  </p>
                  {isVerifiedCampusPhone(settings.hotline) && <p className="mt-3 font-mono text-emerald-400 font-bold">Hotline: {settings.hotline}</p>}
                  <p className="mt-1 text-slate-400">{settings.supportEmail}</p>
                  {(publicWhatsApp || publicYouTube) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {publicWhatsApp && <a href={publicWhatsApp.url.trim()} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-400/20"><MessageCircle className="h-3.5 w-3.5" />WhatsApp-এ কথা বলুন</a>}
                      {publicYouTube && <a href={publicYouTube.url.trim()} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/25 bg-rose-400/10 px-3 py-2 text-[11px] font-bold text-rose-200 hover:bg-rose-400/20"><Youtube className="h-3.5 w-3.5" />YouTube ক্লাস দেখুন</a>}
                    </div>
                  )}
                </div>
      
                <div>
                  <p className="text-sm font-bold text-white mb-3">
                    {lang === 'bn' ? 'একাডেমিক ও কোর্স' : 'Academic & Tracks'}
                  </p>
                  <ul className="space-y-2">
                    {(['landing-hsc', 'landing-ssc', 'landing-class', 'landing-english', 'landing-store'] as AppView[]).map(
                      (v) => (
                        <li key={v}>
                          <button
                            type="button"
                            onClick={() => onNavigateView?.(v)}
                            className="hover:text-orange-300 cursor-pointer"
                          >
                            {v === 'landing-hsc'
                              ? (lang === 'bn' ? 'এইচএসসি ব্যাচ' : 'HSC Batches')
                              : v === 'landing-ssc'
                                ? (lang === 'bn' ? 'এসএসসি ব্যাচ' : 'SSC Batches')
                                : v === 'landing-class'
                                  ? (lang === 'bn' ? '৫ম–১২শ শ্রেণি' : 'Class 5–12')
                                  : v === 'landing-english'
                                    ? (lang === 'bn' ? 'স্পোকেন ও আইইএলটিএস' : 'Spoken & IELTS')
                                    : (lang === 'bn' ? 'বুক স্টোর' : 'Book Store')}
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                </div>
      
                <div>
                  <p className="text-sm font-bold text-white mb-3">
                    {lang === 'bn' ? 'পোর্টালসমূহ' : 'LMS Portals'}
                  </p>
                  <ul className="space-y-2">
                    {(['my-learning', 'live-classes', 'teacher', 'branch-manager', 'guardian', 'verify-cert'] as AppView[]).map(
                      (v) => (
                        <li key={v}>
                          <button
                            type="button"
                            onClick={() => onNavigateView?.(v)}
                            className="hover:text-emerald-400 cursor-pointer"
                          >
                            {v === 'my-learning'
                              ? (lang === 'bn' ? 'শিক্ষার্থী প্যানেল' : 'Student Panel')
                              : v === 'live-classes'
                                ? (lang === 'bn' ? 'লাইভ ক্লাস' : 'Live Classes')
                                : v === 'teacher'
                                  ? (lang === 'bn' ? 'শিক্ষক প্যানেল' : 'Teacher Panel')
                                  : v === 'branch-manager'
                                    ? (lang === 'bn' ? 'শাখা পোর্টাল' : 'Branch Portal')
                                    : v === 'guardian'
                                      ? (lang === 'bn' ? 'অভিভাবক পোর্টাল' : 'Guardian Portal')
                                      : (lang === 'bn' ? 'সার্টিফিকেট যাচাই' : 'Verify Certificate')}
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                </div>
      
                <div>
                  <p className="text-sm font-bold text-white mb-3">
                    {lang === 'bn' ? 'আমাদের ক্যাম্পাসসমূহ' : 'Our Campuses'}
                  </p>
                  <div className="space-y-3 text-slate-400">
                    {campuses.filter((campus) => campus.footerVisible !== false).map((campus) => (
                      <div key={campus.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1.5">
                        <p className="font-bold text-white">{lang === 'bn' ? campus.nameBn : campus.nameEn}</p>
                        <p className="leading-relaxed">{lang === 'bn' ? campus.addressBn : campus.addressEn}</p>
                        {campus.city?.trim() && <p>{lang === 'bn' ? 'শহর' : 'City'}: {campus.city}</p>}
                        {isVerifiedCampusPhone(campus.phone) && (
                          <p>{lang === 'bn' ? 'ফোন' : 'Phone'}: <a href={`tel:${campus.phone.replace(/^(?:phone|hotline|ফোন|হটলাইন)\s*:\s*/i, '').trim()}`} className="text-orange-300 hover:text-orange-200">{campus.phone.replace(/^(?:phone|hotline|ফোন|হটলাইন)\s*:\s*/i, '').trim()}</a></p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {(settings.socialLinks || []).filter((link) => link.active && /^https?:\/\//i.test(link.url.trim())).length > 0 && (
                <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 flex flex-wrap items-center justify-center gap-3" data-testid="footer-social-links">
                  {(settings.socialLinks || []).filter((link) => link.active && /^https?:\/\//i.test(link.url.trim())).map((link) => {
                    const Icon = getSocialIcon(link.platform);
                    return (
                      <a key={link.id} href={link.url.trim()} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label}
                        className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-slate-200 hover:text-white hover:border-cyan-300/50 hover:bg-cyan-400/10 transition-colors">
                        <Icon className="w-4 h-4" aria-hidden="true" /><span>{link.label}</span>
                      </a>
                    );
                  })}
                </div>
              )}
              <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-slate-400" data-testid="footer-legal-links">
                {(settings.legalPages !== undefined ? [...settings.legalPages].filter((page) => page.published && page.showInFooter).sort((a,b) => a.order-b.order) : [
                  { id: 'privacy-policy', slug: 'privacy-policy', titleBn: 'গোপনীয়তা নীতি', titleEn: 'Privacy Policy', published: true, showInFooter: true, order: 1 },
                  { id: 'terms', slug: 'terms', titleBn: 'ব্যবহারের শর্তাবলি', titleEn: 'Terms', published: true, showInFooter: true, order: 2 },
                  { id: 'refund-policy', slug: 'refund-policy', titleBn: 'রিফান্ড নীতি', titleEn: 'Refund Policy', published: true, showInFooter: true, order: 3 },
                ]).map((page, index) => (
                  <span key={page.id} className="contents">
                    {index > 0 && <span aria-hidden="true">•</span>}
                    <a href={`/${page.slug}`} className="transition hover:text-orange-300">{lang === 'bn' ? page.titleBn : page.titleEn}</a>
                  </span>
                ))}
              </div>
              <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-4 pt-6 border-t border-white/10 text-center text-[11px] text-slate-500">
                {lang === 'bn' ? copy.footerCopyrightBn : copy.footerCopyrightEn}
              </div>
              {settings.developerInfo?.enabled && settings.developerInfo.name?.trim() && (
                <div className="mx-auto mt-3 max-w-7xl px-4 text-center text-[10px] text-slate-500" data-testid="public-developer-credit">
                  <span>{lang === 'bn' ? 'ওয়েবসাইট ডেভেলপমেন্ট:' : 'Website developed by'} </span>
                  {settings.developerInfo.websiteUrl && /^https?:\/\//i.test(settings.developerInfo.websiteUrl.trim()) ? (
                    <a href={settings.developerInfo.websiteUrl.trim()} target="_blank" rel="noopener noreferrer" className="text-orange-300 hover:text-orange-200">{settings.developerInfo.name}</a>
                  ) : <span className="text-slate-300">{settings.developerInfo.name}</span>}
                  {settings.developerInfo.role?.trim() && <span> · {settings.developerInfo.role}</span>}
                  {(lang === 'bn' ? settings.developerInfo.descriptionBn : settings.developerInfo.descriptionEn)?.trim() && <span> — {(lang === 'bn' ? settings.developerInfo.descriptionBn : settings.developerInfo.descriptionEn)?.trim()}</span>}
                  {settings.developerInfo.profileUrl && /^https?:\/\//i.test(settings.developerInfo.profileUrl.trim()) && <a href={settings.developerInfo.profileUrl.trim()} target="_blank" rel="noopener noreferrer" className="ml-2 text-orange-300 hover:text-orange-200">{lang === 'bn' ? 'প্রোফাইল' : 'Portfolio'}</a>}
                </div>
              )}
            </motion.footer>
    );
}
