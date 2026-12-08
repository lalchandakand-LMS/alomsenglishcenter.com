import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { NativeAdminOverview, saveNativeAdminSettings, uploadNativeAdminMedia } from './api';

type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
type Teacher = { id: string; name: string; nameBn?: string; title?: string; titleBn?: string; specialty?: string; specialtyBn?: string; bioBn?: string; bioEn?: string; qualifications?: string; experienceYears?: string; subjects?: string; subjectsBn?: string; email?: string; phone?: string; location?: string; studentsCount?: number; rating?: number; imageUrl: string; active: boolean; [key: string]: unknown };
type Cms = { brandName?: string; logoUrl?: string; heroHeadline?: string; heroHeadlineBn?: string; announcementText?: string; announcementTextBn?: string; announcementActive?: boolean; announcementCta?: string; announcementCtaBn?: string; heroSubheadline?: string; heroSubheadlineBn?: string; heroExploreCtaEn?: string; heroExploreCtaBn?: string; hotline?: string; supportEmail?: string; floatingEnrollActive?: boolean; floatingEnrollEn?: string; floatingEnrollBn?: string; statsCounters?: { activeLearners: number; ratingScore: number; successRatePercent: number; campusBranches: number }; heroTypographyAnimation?: { enabled: boolean; headlineEnabled: boolean; subheadlineEnabled: boolean; durationMs: number; staggerMs: number; riseDistancePx: number; headlineColorStart: string; headlineColorMiddle: string; headlineColorEnd: string; subheadlineColorStart: string; subheadlineColorEnd: string; glowColor: string; glowIntensity: number }; teachers?: Teacher[]; seoMeta?: { siteTitle?: string; metaDescription?: string; metaKeywords?: string; [key: string]: unknown }; securitySettings?: { requirePinAndOtp?: boolean; hideAdminNavLink?: boolean; [key: string]: unknown }; themeColors?: { primaryAccent?: string; pageBg?: string; navbarBg?: string; [key: string]: unknown }; homeSectionVisibility?: Record<string, boolean>; landingPageSeo?: Record<string, { title?: string; description?: string; canonicalUrl?: string; ogImageUrl?: string; robots?: 'index, follow' | 'noindex, nofollow' }>; landingPageCopy?: Record<string, { titleBn?: string; titleEn?: string; descriptionBn?: string; descriptionEn?: string }>;  navigationMenus?: Array<{ id: string; group: 'primary' | 'class' | 'english'; view: string; labelBn: string; labelEn: string; active: boolean; order: number }>; categories?: Array<{ id: string; slug: string; nameBn: string; nameEn: string; badge: string; icon: string; colorFrom: string; colorTo: string; active: boolean; order: number }>; courseLevels?: Array<{ id: string; slug: string; nameBn: string; nameEn: string; active: boolean; order: number }>; campuses?: Array<{ id: string; nameBn: string; nameEn: string; addressBn: string; addressEn: string; imageUrl?: string; city?: string; phone?: string; active?: boolean; suspended?: boolean }>; offlineHighlights?: Array<{ id: string; titleBn: string; titleEn: string; descBn: string; descEn: string; imageUrl: string }>;   testimonials?: Array<{ id: string; active?: boolean; quoteBn: string; quoteEn: string; nameBn: string; nameEn: string; roleBn: string; roleEn: string; imageUrl?: string }>; faqItems?: Array<{ id: string; questionBn: string; questionEn: string; answerBn: string; answerEn: string; order: number; active: boolean }>; paymentGateways?: Array<{ id: string; label: string; enabled: boolean; accountInfo: string; instructionsBn: string; instructionsEn?: string }>; admissionBanner?: { badgeBn: string; badgeEn: string; headlineBn: string; headlineEn: string; subBn: string; subEn: string; ctaBn: string; ctaEn: string; imageUrl: string }; storefrontSettings?: { heroBadgeBn: string; heroBadgeEn: string; heroTitleBn: string; heroTitleEn: string; heroSubtitleBn: string; heroSubtitleEn: string; heroImageUrl: string; showHeroBooks: boolean }; mediaLibrary?: Array<{ id: string; name: string; url: string; folder: string; addedAtIso: string }>; customHomepageSections?: Array<{ id: string; titleBn: string; titleEn: string; descriptionBn: string; descriptionEn: string; imageUrl?: string; backgroundColor: string; borderColor?: string; glowEnabled?: boolean; hoverLightEnabled?: boolean; active: boolean; order: number }>; socialLinks?: Array<{ id: string; platform: string; label: string; url: string; active: boolean }>; sunriseScenes?: Array<{ id: string; name: string; active: boolean; sunSize: number; sunPositionX: number; sunRiseDistance: number; durationSeconds: number; delaySeconds: number; repeatMode: 'once' | 'loop'; glowIntensity: number; glowColor: string; skyTopColor: string; skyBottomColor: string; horizonColor: string; horizonHeight: number; easing: 'ease-out' | 'ease-in-out' | 'linear' }>; activeSunriseSceneId?: string; heroStarCount?: number; photoStoryCarousel?: { enabled: boolean; headingBn: string; headingEn: string; images: Array<{ id: string; url: string; altBn: string; altEn: string; active: boolean }>; speedSeconds: number; pauseOnHover: boolean; fadeEdges: boolean }; homeSectionOrder?: string[]; sectionCopy?: Record<string, string>; loadingScreen?: { enabled: boolean; logoUrl: string; animation: 'orbit' | 'pulse' | 'ring'; textBn: string; textEn: string; backgroundColor: string; speedMs: number }; notices?: Array<{ id: string; branchName?: string; titleBn: string; titleEn: string; bodyBn: string; bodyEn: string; dateLabel: string; pinned?: boolean; active: boolean }>; };

const landingPages = [['landing-class', 'Class'], ['landing-ssc', 'SSC'], ['landing-hsc', 'HSC'], ['landing-english', 'English'], ['landing-skills', 'Skills'], ['landing-free', 'Free Lessons'], ['landing-store', 'Store'], ['landing-teachers', 'Teachers']] as const;
const defaultHeroTypographyAnimation = { enabled: true, headlineEnabled: true, subheadlineEnabled: true, durationMs: 620, staggerMs: 24, riseDistancePx: 22, headlineColorStart: '#FFFFFF', headlineColorMiddle: '#FBBF24', headlineColorEnd: '#F97316', subheadlineColorStart: '#E0F2FE', subheadlineColorEnd: '#93C5FD', glowColor: '#F59E0B', glowIntensity: 35 };
const defaultStatsCounters = { activeLearners: 0, ratingScore: 4.9, successRatePercent: 96, campusBranches: 4 };
const advancedSeoFields = [
  ['ogImageUrl', 'Favicon / OpenGraph image URL'], ['faviconUrl', 'Favicon URL'], ['cdnBaseUrl', 'HTTPS asset CDN base URL'],
  ['gaMeasurementId', 'Google Analytics 4 ID'], ['fbPixelId', 'Meta / Facebook Pixel ID'], ['canonicalUrl', 'Canonical site URL'],
  ['gtmContainerId', 'Google Tag Manager ID'], ['hotjarSiteId', 'Hotjar Site ID'], ['cloudflareBeaconToken', 'Cloudflare Web Analytics Beacon Token'],
  ['googleConversionId', 'Google Ads Conversion ID'], ['googleConversionLabel', 'Google Ads Conversion Label'], ['mixpanelToken', 'Mixpanel Project Token'],
  ['schemaOrgPhone', 'Schema.org Organization Phone'], ['schemaOrgAddress', 'Schema.org Head Office Address'],
] as const;
const allowedSocialPlatforms = ['facebook', 'youtube', 'instagram', 'tiktok', 'whatsapp', 'linkedin', 'telegram', 'x', 'threads', 'pinterest', 'vimeo', 'website'];
const allowedMenuViews = ['home', 'landing-class', 'landing-ssc', 'landing-hsc', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'landing-teachers', 'landing-category'];
const homepageSections = ['learning-path', 'branches', 'catalog', 'online', 'offline', 'resources', 'teachers', 'stats', 'testimonials', 'notices', 'admission', 'store', 'photoStoryCarousel', 'footer'];
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const homeOrderItems = [
  ['branches', 'Offline Branches & Programs'], ['catalog', 'Course Catalog'], ['online', 'Online Learning Benefits'],
  ['offline', 'Offline Campus Experience'], ['resources', 'Study Resources'], ['teachers', 'Faculty & Teachers'],
  ['stats', 'Impact Statistics'], ['testimonials', 'Student Testimonials'], ['photoStoryCarousel', 'Photo Story Carousel'],
  ['notices', 'Notice Board'], ['admission', 'Admission Banner'], ['store', 'Book Store CTA'], ['footer', 'Website Footer'],
] as const;
const homepageCopyGroups = [
  { title: 'Branches & Campus', fields: [['centerHeadingBn', 'শিরোনাম (বাংলা)'], ['centerHeadingEn', 'Heading (English)'], ['centerSubBn', 'বর্ণনা (বাংলা)'], ['centerSubEn', 'Description (English)'], ['centerCtaBn', 'বোতাম (বাংলা)'], ['centerCtaEn', 'Button (English)']] },
  { title: 'Course Catalog', fields: [['catalogHeadingBn', 'শিরোনাম (বাংলা)'], ['catalogHeadingEn', 'Heading (English)'], ['catalogSubBn', 'বর্ণনা (বাংলা)'], ['catalogSubEn', 'Description (English)'], ['catalogExploreCtaBn', 'বোতাম (বাংলা)'], ['catalogExploreCtaEn', 'Button (English)']] },
  { title: 'Online Learning', fields: [['onlineHeadingBn', 'শিরোনাম (বাংলা)'], ['onlineHeadingEn', 'Heading (English)'], ['onlineSubBn', 'বর্ণনা (বাংলা)'], ['onlineSubEn', 'Description (English)']] },
  { title: 'Offline Learning', fields: [['offlineHeadingBn', 'শিরোনাম (বাংলা)'], ['offlineHeadingEn', 'Heading (English)'], ['offlineSubBn', 'বর্ণনা (বাংলা)'], ['offlineSubEn', 'Description (English)']] },
  { title: 'Study Resources', fields: [['resourcesHeadingBn', 'শিরোনাম (বাংলা)'], ['resourcesHeadingEn', 'Heading (English)'], ['resourcesSubBn', 'বর্ণনা (বাংলা)'], ['resourcesSubEn', 'Description (English)']] },
  { title: 'Teachers & Faculty', fields: [['teachersHeadingBn', 'শিরোনাম (বাংলা)'], ['teachersHeadingEn', 'Heading (English)'], ['teachersSubBn', 'বর্ণনা (বাংলা)'], ['teachersSubEn', 'Description (English)']] },
  { title: 'Student Outcomes', fields: [['proofEyebrowBn', 'উপরের ছোট লেখা (বাংলা)'], ['proofEyebrowEn', 'Eyebrow (English)'], ['proofHeadingBn', 'শিরোনাম (বাংলা)'], ['proofHeadingEn', 'Heading (English)'], ['proofSubBn', 'বর্ণনা (বাংলা)'], ['proofSubEn', 'Description (English)']] },
  { title: 'Website Footer', fields: [['footerTaglineBn', 'ট্যাগলাইন (বাংলা)'], ['footerTaglineEn', 'Tagline (English)'], ['footerCopyrightBn', 'কপিরাইট (বাংলা)'], ['footerCopyrightEn', 'Copyright (English)']] },
] as const;
function normalizeHomeOrder(value?: string[]) {
  const valid = (value || []).filter((key) => homeOrderItems.some(([id]) => id === key));
  return [...new Set(valid), ...homeOrderItems.map(([id]) => id).filter((id) => !valid.includes(id))];
}

export function NativeAdminCmsScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const cms = overview.settings as Cms;
  const [brandName, setBrandName] = useState(cms.brandName || '');
  const [logoUrl, setLogoUrl] = useState(cms.logoUrl || '');
  const [heroHeadline, setHeroHeadline] = useState(cms.heroHeadline || '');
  const [heroHeadlineBn, setHeroHeadlineBn] = useState(cms.heroHeadlineBn || '');
  const [announcementText, setAnnouncementText] = useState(cms.announcementText || '');
  const [announcementTextBn, setAnnouncementTextBn] = useState(cms.announcementTextBn || '');
  const [announcementActive, setAnnouncementActive] = useState(cms.announcementActive !== false);
  const [announcementCta, setAnnouncementCta] = useState(cms.announcementCta || '');
  const [announcementCtaBn, setAnnouncementCtaBn] = useState(cms.announcementCtaBn || '');
  const [heroSubheadline, setHeroSubheadline] = useState(cms.heroSubheadline || '');
  const [heroSubheadlineBn, setHeroSubheadlineBn] = useState(cms.heroSubheadlineBn || '');
  const [heroExploreCtaEn, setHeroExploreCtaEn] = useState(cms.heroExploreCtaEn || '');
  const [heroExploreCtaBn, setHeroExploreCtaBn] = useState(cms.heroExploreCtaBn || '');
  const [hotline, setHotline] = useState(cms.hotline || '');
  const [supportEmail, setSupportEmail] = useState(cms.supportEmail || '');
  const [floatingEnrollActive, setFloatingEnrollActive] = useState(cms.floatingEnrollActive !== false);
  const [floatingEnrollEn, setFloatingEnrollEn] = useState(cms.floatingEnrollEn || '');
  const [floatingEnrollBn, setFloatingEnrollBn] = useState(cms.floatingEnrollBn || '');
  const [statsCounters, setStatsCounters] = useState({ ...defaultStatsCounters, ...(cms.statsCounters || {}) });
  const [heroTypographyAnimation, setHeroTypographyAnimation] = useState({ ...defaultHeroTypographyAnimation, ...(cms.heroTypographyAnimation || {}) });
  const [teacherImages, setTeacherImages] = useState<Record<string, string>>({});
  const [teacherProfiles, setTeacherProfiles] = useState<Teacher[]>(cms.teachers || []);
  const [seoTitle, setSeoTitle] = useState(cms.seoMeta?.siteTitle || '');
  const [seoDescription, setSeoDescription] = useState(cms.seoMeta?.metaDescription || '');
  const [seoKeywords, setSeoKeywords] = useState(cms.seoMeta?.metaKeywords || '');
  const [advancedSeo, setAdvancedSeo] = useState<Record<string, string>>(() => Object.fromEntries(advancedSeoFields.map(([key]) => [key, String(cms.seoMeta?.[key] || '')])));
  const [securitySettings, setSecuritySettings] = useState({ requirePinAndOtp: cms.securitySettings?.requirePinAndOtp !== false, hideAdminNavLink: cms.securitySettings?.hideAdminNavLink !== false });
  const [primaryAccent, setPrimaryAccent] = useState(cms.themeColors?.primaryAccent || '#ff7900');
  const [pageBg, setPageBg] = useState(cms.themeColors?.pageBg || '#fff7ed');
  const [navbarBg, setNavbarBg] = useState(cms.themeColors?.navbarBg || '#ffffff');
  const [sectionVisibility, setSectionVisibility] = useState<Record<string, boolean>>(() => Object.fromEntries(homepageSections.map((key) => [key, cms.homeSectionVisibility?.[key] ?? true])));
  const [homeSectionOrder, setHomeSectionOrder] = useState<string[]>(() => normalizeHomeOrder(cms.homeSectionOrder));
  const [sectionCopy, setSectionCopy] = useState<Record<string, string>>(cms.sectionCopy || {});
  const [landingSeo, setLandingSeo] = useState<Record<string, { title: string; description: string; canonicalUrl: string; ogImageUrl: string; robots: 'index, follow' | 'noindex, nofollow' }>>(() => Object.fromEntries(landingPages.map(([key]) => { const item = cms.landingPageSeo?.[key] || {}; return [key, { title: item.title || '', description: item.description || '', canonicalUrl: item.canonicalUrl || '', ogImageUrl: item.ogImageUrl || '', robots: item.robots || 'index, follow' }]; })));
  const [landingCopy, setLandingCopy] = useState<Record<string, { titleBn: string; titleEn: string; descriptionBn: string; descriptionEn: string }>>(() => Object.fromEntries(landingPages.map(([key]) => { const item = cms.landingPageCopy?.[key] || {}; return [key, { titleBn: item.titleBn || '', titleEn: item.titleEn || '', descriptionBn: item.descriptionBn || '', descriptionEn: item.descriptionEn || '' }]; })));
  const [menus, setMenus] = useState(cms.navigationMenus || []);
  const [categories, setCategories] = useState(cms.categories || []);
  const [courseLevels, setCourseLevels] = useState(cms.courseLevels || []);
  const [campuses, setCampuses] = useState(cms.campuses || []);
  const [offlineHighlights, setOfflineHighlights] = useState(cms.offlineHighlights || []);
  const [notices, setNotices] = useState(cms.notices || []);
  const [testimonials, setTestimonials] = useState(cms.testimonials || []);
  const [faqItems, setFaqItems] = useState(cms.faqItems || []);
  const [paymentGateways, setPaymentGateways] = useState(cms.paymentGateways || []);
  const [admissionBanner, setAdmissionBanner] = useState(cms.admissionBanner || { badgeBn: '', badgeEn: '', headlineBn: '', headlineEn: '', subBn: '', subEn: '', ctaBn: '', ctaEn: '', imageUrl: '' });
  const [storefront, setStorefront] = useState(cms.storefrontSettings || { heroBadgeBn: '', heroBadgeEn: '', heroTitleBn: '', heroTitleEn: '', heroSubtitleBn: '', heroSubtitleEn: '', heroImageUrl: '', showHeroBooks: true });
  const [mediaLibrary, setMediaLibrary] = useState(cms.mediaLibrary || []);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [customSections, setCustomSections] = useState(cms.customHomepageSections || []);
  const [socialLinks, setSocialLinks] = useState(cms.socialLinks || []);
  const [sunriseScenes, setSunriseScenes] = useState(cms.sunriseScenes || []);
  const [activeSunriseSceneId, setActiveSunriseSceneId] = useState(cms.activeSunriseSceneId || '');
  const [heroStarCount, setHeroStarCount] = useState(String(cms.heroStarCount ?? 48));
  const [photoStory, setPhotoStory] = useState(cms.photoStoryCarousel || { enabled: true, headingBn: '', headingEn: '', images: [], speedSeconds: 35, pauseOnHover: true, fadeEdges: true });
  const [loadingScreen, setLoadingScreen] = useState(cms.loadingScreen || { enabled: true, logoUrl: cms.logoUrl || '/aec-logo.png', animation: 'orbit' as const, textBn: 'লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...', textEn: 'Loading, please wait...', backgroundColor: '#fff7ed', speedMs: 1400 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBrandName(cms.brandName || '');
    setLogoUrl(cms.logoUrl || '');
    setHeroHeadline(cms.heroHeadline || '');
    setHeroHeadlineBn(cms.heroHeadlineBn || '');
    setAnnouncementText(cms.announcementText || '');
    setAnnouncementTextBn(cms.announcementTextBn || '');
    setAnnouncementActive(cms.announcementActive !== false);
    setAnnouncementCta(cms.announcementCta || '');
    setAnnouncementCtaBn(cms.announcementCtaBn || '');
    setHeroSubheadline(cms.heroSubheadline || '');
    setHeroSubheadlineBn(cms.heroSubheadlineBn || '');
    setHeroExploreCtaEn(cms.heroExploreCtaEn || '');
    setHeroExploreCtaBn(cms.heroExploreCtaBn || '');
    setHotline(cms.hotline || '');
    setSupportEmail(cms.supportEmail || '');
    setFloatingEnrollActive(cms.floatingEnrollActive !== false);
    setFloatingEnrollEn(cms.floatingEnrollEn || '');
    setFloatingEnrollBn(cms.floatingEnrollBn || '');
    setStatsCounters({ ...defaultStatsCounters, ...(cms.statsCounters || {}) });
    setHeroTypographyAnimation({ ...defaultHeroTypographyAnimation, ...(cms.heroTypographyAnimation || {}) });
    setSeoTitle(cms.seoMeta?.siteTitle || '');
    setSeoDescription(cms.seoMeta?.metaDescription || '');
    setSeoKeywords(cms.seoMeta?.metaKeywords || '');
    setAdvancedSeo(Object.fromEntries(advancedSeoFields.map(([key]) => [key, String(cms.seoMeta?.[key] || '')])));
    setSecuritySettings({ requirePinAndOtp: cms.securitySettings?.requirePinAndOtp !== false, hideAdminNavLink: cms.securitySettings?.hideAdminNavLink !== false });
    setPrimaryAccent(cms.themeColors?.primaryAccent || '#ff7900');
    setPageBg(cms.themeColors?.pageBg || '#fff7ed');
    setNavbarBg(cms.themeColors?.navbarBg || '#ffffff');
    setSectionVisibility(Object.fromEntries(homepageSections.map((key) => [key, cms.homeSectionVisibility?.[key] ?? true])));
    setHomeSectionOrder(normalizeHomeOrder(cms.homeSectionOrder));
    setSectionCopy(cms.sectionCopy || {});
    setLandingSeo(Object.fromEntries(landingPages.map(([key]) => { const item = cms.landingPageSeo?.[key] || {}; return [key, { title: item.title || '', description: item.description || '', canonicalUrl: item.canonicalUrl || '', ogImageUrl: item.ogImageUrl || '', robots: item.robots || 'index, follow' }]; })));
    setLandingCopy(Object.fromEntries(landingPages.map(([key]) => { const item = cms.landingPageCopy?.[key] || {}; return [key, { titleBn: item.titleBn || '', titleEn: item.titleEn || '', descriptionBn: item.descriptionBn || '', descriptionEn: item.descriptionEn || '' }]; })));
    setMenus(cms.navigationMenus || []);
    setCategories(cms.categories || []);
    setCourseLevels(cms.courseLevels || []);
    setCampuses(cms.campuses || []);
    setOfflineHighlights(cms.offlineHighlights || []);
    setNotices(cms.notices || []);
    setTestimonials(cms.testimonials || []);
    setFaqItems(cms.faqItems || []);
    setPaymentGateways(cms.paymentGateways || []);
    setAdmissionBanner(cms.admissionBanner || { badgeBn: '', badgeEn: '', headlineBn: '', headlineEn: '', subBn: '', subEn: '', ctaBn: '', ctaEn: '', imageUrl: '' });
    setStorefront(cms.storefrontSettings || { heroBadgeBn: '', heroBadgeEn: '', heroTitleBn: '', heroTitleEn: '', heroSubtitleBn: '', heroSubtitleEn: '', heroImageUrl: '', showHeroBooks: true });
    setMediaLibrary(cms.mediaLibrary || []);
    setCustomSections(cms.customHomepageSections || []);
    setSocialLinks(cms.socialLinks || []);
    setSunriseScenes(cms.sunriseScenes || []);
    setActiveSunriseSceneId(cms.activeSunriseSceneId || '');
    setHeroStarCount(String(cms.heroStarCount ?? 48));
    setPhotoStory(cms.photoStoryCarousel || { enabled: true, headingBn: '', headingEn: '', images: [], speedSeconds: 35, pauseOnHover: true, fadeEdges: true });
    setLoadingScreen(cms.loadingScreen || { enabled: true, logoUrl: cms.logoUrl || '/aec-logo.png', animation: 'orbit', textBn: 'লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...', textEn: 'Loading, please wait...', backgroundColor: '#fff7ed', speedMs: 1400 });
    setTeacherImages(Object.fromEntries((cms.teachers || []).map((teacher) => [teacher.id, teacher.imageUrl || ''])));
    setTeacherProfiles(cms.teachers || []);
  }, [overview.settings]);

  const removeMediaAsset = (asset: NonNullable<Cms['mediaLibrary']>[number]) => {
    const localFilename = asset.url.startsWith('/uploads/') ? asset.url.slice('/uploads/'.length).split('?')[0] : '';
    Alert.alert(localFilename ? 'ছবি ও Library entry মুছবেন?' : 'Media Library থেকে সরাবেন?', localFilename ? 'ছবিটি website-এর কোনো content-এ ব্যবহৃত হলে server delete বন্ধ করবে।' : 'External image file মুছবে না, শুধু Media Library থেকে সরানো হবে।', [
      { text: 'বাতিল', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
        try {
          if (localFilename) await deleteNativeAdminMedia(token, localFilename);
          setMediaLibrary((current) => current.filter((item) => item.id !== asset.id));
          if (!localFilename) Alert.alert('Library থেকে সরানো হয়েছে', 'পরিবর্তনটি কার্যকর করতে Homepage CMS সংরক্ষণ করুন।');
        } catch (error) { onError(error instanceof Error ? error.message : 'Media remove করা যায়নি।'); }
      })(); } },
    ]);
  };

  const pickAndUploadMedia = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { onError('ছবি আপলোড করতে Gallery permission দিতে হবে।'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85, base64: true });
      if (result.canceled || !result.assets[0]) return;
      const selected = result.assets[0];
      if (!selected.base64) { onError('নির্বাচিত ছবির data পড়া যায়নি। আবার চেষ্টা করুন।'); return; }
      const mime = (selected.mimeType || 'image/jpeg').toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) { onError('শুধু PNG, JPG অথবা WebP ছবি আপলোড করা যাবে।'); return; }
      const estimatedBytes = Math.floor(selected.base64.length * 3 / 4);
      if (estimatedBytes < 1 || estimatedBytes > 5 * 1024 * 1024) { onError('ছবির সাইজ ৫ MB-এর মধ্যে হতে হবে।'); return; }
      setUploadingMedia(true);
      const filename = selected.fileName || 'aec-site-image';
      const uploaded = await uploadNativeAdminMedia(token, 'data:' + mime + ';base64,' + selected.base64, filename, 'site');
      setMediaLibrary((current) => [uploaded.asset, ...current.filter((asset) => asset.id !== uploaded.asset.id)].slice(0, 80));
      Alert.alert('ছবি আপলোড হয়েছে', 'ছবিটি Website-এর বিদ্যমান Media Library-তে যোগ হয়েছে। URL: ' + uploaded.url);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploadingMedia(false);
    }
  };

  const save = async () => {
    const imageUrls = [logoUrl, admissionBanner.imageUrl, storefront.heroImageUrl, ...Object.values(teacherImages), ...testimonials.map((item) => item.imageUrl || ''), ...Object.values(landingSeo).map((item) => item.ogImageUrl), ...mediaLibrary.map((item) => item.url), ...campuses.map((campus) => campus.imageUrl || ''), ...offlineHighlights.map((item) => item.imageUrl || ''), ...customSections.map((item) => item.imageUrl || ''), ...socialLinks.map((item) => item.url), ...photoStory.images.map((item) => item.url), loadingScreen.logoUrl, advancedSeo.ogImageUrl, advancedSeo.faviconUrl].filter(Boolean);
    const colors = [primaryAccent, pageBg, navbarBg, loadingScreen.backgroundColor, heroTypographyAnimation.headlineColorStart, heroTypographyAnimation.headlineColorMiddle, heroTypographyAnimation.headlineColorEnd, heroTypographyAnimation.subheadlineColorStart, heroTypographyAnimation.subheadlineColorEnd, heroTypographyAnimation.glowColor, ...categories.flatMap((item) => [item.colorFrom, item.colorTo])];
    if (colors.some((value) => !/^#[0-9a-fA-F]{6}$/.test(value))) { onError('Theme color অবশ্যই #RRGGBB format-এ দিন।'); return; }
    if (imageUrls.some((value) => !(value.startsWith('https://') || (value.startsWith('/') && !value.startsWith('//'))))) { onError('ছবির URL HTTPS link অথবা website-এর /uploads/... path হতে হবে।'); return; }
    if ([advancedSeo.canonicalUrl, advancedSeo.cdnBaseUrl].some((value) => value && !value.startsWith('https://'))) { onError('Canonical URL ও CDN Base URL অবশ্যই HTTPS হতে হবে।'); return; }
    if (menus.some((menu) => !allowedMenuViews.includes(menu.view))) { onError('Navigation menu-এর Target view অনুমোদিত view list থেকে দিন।'); return; }
    if (socialLinks.some((link) => !allowedSocialPlatforms.includes(link.platform))) { onError('Social platform list থেকে একটি platform নির্বাচন করুন।'); return; }
    if (socialLinks.some((link) => link.url && !link.url.startsWith('https://'))) { onError('Social profile URL অবশ্যই HTTPS হতে হবে।'); return; }
    if (photoStory.images.some((photo) => photo.active && !photo.url.trim())) { onError('সক্রিয় Photo Story image-এর URL দিতে হবে।'); return; }
    if (photoStory.speedSeconds < 15 || photoStory.speedSeconds > 120) { onError('Photo Story speed ১৫–১২০ সেকেন্ডের মধ্যে দিন।'); return; }
    if (sunriseScenes.some((scene) => scene.sunSize < 20 || scene.sunSize > 500 || scene.sunPositionX < 0 || scene.sunPositionX > 100 || scene.durationSeconds < 1 || scene.durationSeconds > 120 || scene.delaySeconds < 0 || scene.delaySeconds > 120 || scene.glowIntensity < 0 || scene.glowIntensity > 2 || scene.horizonHeight < 0 || scene.horizonHeight > 100)) { onError('Sunrise scene-এর size, position, duration, delay ও glow মান নির্ধারিত সীমার মধ্যে দিন।'); return; }
    if (sunriseScenes.some((scene) => ![scene.glowColor, scene.skyTopColor, scene.skyBottomColor, scene.horizonColor].every((value) => /^#[0-9a-fA-F]{6}$/.test(value)))) { onError('Sunrise scene color অবশ্যই #RRGGBB format-এ দিন।'); return; }
    if (statsCounters.activeLearners < 0 || statsCounters.ratingScore < 0 || statsCounters.ratingScore > 5 || statsCounters.successRatePercent < 0 || statsCounters.successRatePercent > 100 || statsCounters.campusBranches < 0) { onError('Impact counter-এর মান সঠিক সীমার মধ্যে দিন।'); return; }
    if (heroTypographyAnimation.durationMs < 120 || heroTypographyAnimation.durationMs > 1800 || heroTypographyAnimation.staggerMs < 0 || heroTypographyAnimation.staggerMs > 120 || heroTypographyAnimation.riseDistancePx < 0 || heroTypographyAnimation.riseDistancePx > 80 || heroTypographyAnimation.glowIntensity < 0 || heroTypographyAnimation.glowIntensity > 100) { onError('Hero animation duration, stagger, rise ও glow সঠিক সীমার মধ্যে দিন।'); return; }
    const stars = Number(heroStarCount);
    if (!Number.isInteger(stars) || stars < 0 || stars > 500) { onError('Hero star count ০ থেকে ৫০০-এর মধ্যে দিন।'); return; }
    if (activeSunriseSceneId && !sunriseScenes.some((scene) => scene.id === activeSunriseSceneId && scene.active)) { onError('Active sunrise scene তালিকা থেকে সক্রিয় একটি scene নির্বাচন করুন।'); return; }
    setSaving(true);
    try {
      const teachers = teacherProfiles.map((teacher) => ({ ...teacher, imageUrl: teacherImages[teacher.id] ?? teacher.imageUrl }));
      await saveNativeAdminSettings(token, adminPinToken, {
        brandName: brandName.trim(), logoUrl: logoUrl.trim(), heroHeadline: heroHeadline.trim(),
        heroHeadlineBn: heroHeadlineBn.trim(), heroSubheadline: heroSubheadline.trim(), heroSubheadlineBn: heroSubheadlineBn.trim(), heroExploreCtaEn: heroExploreCtaEn.trim(), heroExploreCtaBn: heroExploreCtaBn.trim(),
        announcementText: announcementText.trim(), announcementTextBn: announcementTextBn.trim(), announcementActive, announcementCta: announcementCta.trim(), announcementCtaBn: announcementCtaBn.trim(),
        hotline: hotline.trim(), supportEmail: supportEmail.trim(), floatingEnrollActive, floatingEnrollEn: floatingEnrollEn.trim(), floatingEnrollBn: floatingEnrollBn.trim(), statsCounters, heroTypographyAnimation, teachers,
        seoMeta: { ...(cms.seoMeta || {}), ...advancedSeo, logoUrl: logoUrl.trim(), siteTitle: seoTitle.trim(), metaDescription: seoDescription.trim(), metaKeywords: seoKeywords.trim() },
        securitySettings: { ...(cms.securitySettings || {}), ...securitySettings },
        themeColors: { ...(cms.themeColors || {}), primaryAccent: primaryAccent.trim(), pageBg: pageBg.trim(), navbarBg: navbarBg.trim() },
        homeSectionVisibility: sectionVisibility,
        homeSectionVisibilityEdited: homepageSections,
        homeSectionOrder,
        sectionCopy,
        landingPageSeo: landingSeo,
        landingPageCopy: landingCopy,
        navigationMenus: menus.map((menu, index) => ({ ...menu, order: index + 1 })),
        categories: categories.map((category, index) => ({ ...category, order: index + 1 })),
        courseLevels: courseLevels.map((level, index) => ({ ...level, order: index + 1 })),
        campuses,
        notices,
        testimonials,
        faqItems: faqItems.map((item, index) => ({ ...item, order: index + 1 })),
        paymentGateways,
        admissionBanner,
        storefrontSettings: storefront,
        mediaLibrary,
        customHomepageSections: customSections.map((section, index) => ({ ...section, order: index + 1 })),
        socialLinks,
        sunriseScenes,
        activeSunriseSceneId,
        heroStarCount: stars,
        photoStoryCarousel: photoStory,
        loadingScreen: { ...loadingScreen, speedMs: Math.min(3000, Math.max(600, Number(loadingScreen.speedMs) || 1400)) },
      });
      await onRefresh();
      Alert.alert('CMS আপডেট হয়েছে', 'ওয়েবসাইট ও অ্যাপের বিদ্যমান Homepage CMS সেটিংস সংরক্ষণ হয়েছে।');
    } catch (error) { onError(error instanceof Error ? error.message : 'Homepage CMS সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  return (
    <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', borderRadius: 16, padding: 14, gap: 10 }}>
      <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>Homepage CMS & Brand Settings</Text>
      <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>এখানে পরিবর্তন করলে ওয়েবসাইটের একই CMS ডেটা আপডেট হবে। নতুন কোনো আলাদা ছবি বা কনটেন্ট স্টোর তৈরি হবে না। Image field-এ সম্পূর্ণ HTTPS URL দিন।</Text>
      <TextInput value={brandName} onChangeText={setBrandName} placeholder="Brand name" placeholderTextColor="#64748b" style={field} />
      <TextInput value={hotline} onChangeText={setHotline} keyboardType="phone-pad" placeholder="Institute hotline" placeholderTextColor="#64748b" style={field} />
      <TextInput value={supportEmail} onChangeText={setSupportEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Support email" placeholderTextColor="#64748b" style={field} />
      <TextInput value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" placeholder="Website logo image URL" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroHeadline} onChangeText={setHeroHeadline} placeholder="Homepage hero headline (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroHeadlineBn} onChangeText={setHeroHeadlineBn} placeholder="Homepage hero headline (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementText} onChangeText={setAnnouncementText} placeholder="Announcement (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementTextBn} onChangeText={setAnnouncementTextBn} placeholder="Announcement (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementCta} onChangeText={setAnnouncementCta} placeholder="Announcement CTA (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementCtaBn} onChangeText={setAnnouncementCtaBn} placeholder="Announcement CTA (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroSubheadline} onChangeText={setHeroSubheadline} multiline placeholder="Hero subheadline (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 48, textAlignVertical: 'top' }]} />
      <TextInput value={heroSubheadlineBn} onChangeText={setHeroSubheadlineBn} multiline placeholder="Hero subheadline (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 48, textAlignVertical: 'top' }]} />
      <TextInput value={heroExploreCtaEn} onChangeText={setHeroExploreCtaEn} placeholder="Hero explore CTA (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroExploreCtaBn} onChangeText={setHeroExploreCtaBn} placeholder="Hero explore CTA (Bangla)" placeholderTextColor="#64748b" style={field} />
      <Pressable onPress={() => setAnnouncementActive((value) => !value)} style={{ backgroundColor: announcementActive ? '#17633e' : '#7f2e35', padding: 9, borderRadius: 8, alignItems: 'center' }}>
        <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Announcement: {announcementActive ? 'Active' : 'Hidden'} · পরিবর্তন করুন</Text>
      </Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Website SEO</Text>
      <TextInput value={seoTitle} onChangeText={setSeoTitle} placeholder="SEO site title" placeholderTextColor="#64748b" style={field} />
      <TextInput value={seoDescription} onChangeText={setSeoDescription} multiline placeholder="Meta description" placeholderTextColor="#64748b" style={[field, { minHeight: 60, textAlignVertical: 'top' }]} />
      <TextInput value={seoKeywords} onChangeText={setSeoKeywords} multiline placeholder="Meta keywords (comma separated)" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>SEO, Analytics & OpenGraph Settings</Text>
      {advancedSeoFields.map(([key, label]) => <TextInput key={key} value={advancedSeo[key] || ''} onChangeText={(value) => setAdvancedSeo((current) => ({ ...current, [key]: value }))} autoCapitalize="none" placeholder={label} placeholderTextColor="#64748b" style={field} />)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Admin Access & PIN Enforcement</Text>
      <Text style={{ color: '#475569', fontSize: 9 }}>Security পরিবর্তন করলে website-এর Admin access policy-ও পরিবর্তিত হবে।</Text>
      <Pressable onPress={() => setSecuritySettings((current) => ({ ...current, requirePinAndOtp: !current.requirePinAndOtp }))} style={{ backgroundColor: securitySettings.requirePinAndOtp ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Require Admin Security PIN: {securitySettings.requirePinAndOtp ? 'On' : 'Off'}</Text></Pressable>
      <Pressable onPress={() => setSecuritySettings((current) => ({ ...current, hideAdminNavLink: !current.hideAdminNavLink }))} style={{ backgroundColor: securitySettings.hideAdminNavLink ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Hide Public Admin Link: {securitySettings.hideAdminNavLink ? 'On' : 'Off'}</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Global Theme Colors (#RRGGBB)</Text>
      <TextInput value={primaryAccent} onChangeText={setPrimaryAccent} placeholder="Primary accent e.g. #ff7900" placeholderTextColor="#64748b" style={field} />
      <TextInput value={pageBg} onChangeText={setPageBg} placeholder="Page background e.g. #fff7ed" placeholderTextColor="#64748b" style={field} />
      <TextInput value={navbarBg} onChangeText={setNavbarBg} placeholder="Navbar background e.g. #ffffff" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Hero Typography Motion</Text>
      <Pressable onPress={() => setHeroTypographyAnimation((current) => ({ ...current, enabled: !current.enabled }))} style={{ backgroundColor: heroTypographyAnimation.enabled ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Hero text animation: {heroTypographyAnimation.enabled ? 'On' : 'Off'}</Text></Pressable>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => setHeroTypographyAnimation((current) => ({ ...current, headlineEnabled: !current.headlineEnabled }))} style={{ backgroundColor: heroTypographyAnimation.headlineEnabled ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Headline: {heroTypographyAnimation.headlineEnabled ? 'On' : 'Off'}</Text></Pressable>
        <Pressable onPress={() => setHeroTypographyAnimation((current) => ({ ...current, subheadlineEnabled: !current.subheadlineEnabled }))} style={{ backgroundColor: heroTypographyAnimation.subheadlineEnabled ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Description: {heroTypographyAnimation.subheadlineEnabled ? 'On' : 'Off'}</Text></Pressable>
      </View>
      {(['durationMs', 'staggerMs', 'riseDistancePx', 'glowIntensity'] as const).map((key) => <TextInput key={key} value={String(heroTypographyAnimation[key])} onChangeText={(value) => setHeroTypographyAnimation((current) => ({ ...current, [key]: Number(value) || 0 }))} keyboardType="number-pad" placeholder={key} placeholderTextColor="#64748b" style={field} />)}
      {(['headlineColorStart', 'headlineColorMiddle', 'headlineColorEnd', 'subheadlineColorStart', 'subheadlineColorEnd', 'glowColor'] as const).map((key) => <TextInput key={key} value={heroTypographyAnimation[key]} onChangeText={(value) => setHeroTypographyAnimation((current) => ({ ...current, [key]: value }))} placeholder={key + ' (#RRGGBB)'} placeholderTextColor="#64748b" style={field} />)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Floating Quick-Enroll CTA</Text>
      <Pressable onPress={() => setFloatingEnrollActive((value) => !value)} style={{ backgroundColor: floatingEnrollActive ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Floating CTA: {floatingEnrollActive ? 'On' : 'Off'}</Text></Pressable>
      <TextInput value={floatingEnrollEn} onChangeText={setFloatingEnrollEn} placeholder="Floating CTA label (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={floatingEnrollBn} onChangeText={setFloatingEnrollBn} placeholder="Floating CTA label (Bangla)" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Impact Counter Metrics</Text>
      {(['activeLearners', 'ratingScore', 'successRatePercent', 'campusBranches'] as const).map((key) => <TextInput key={key} value={String(statsCounters[key])} onChangeText={(value) => setStatsCounters((current) => ({ ...current, [key]: Number(value) || 0 }))} keyboardType="decimal-pad" placeholder={key} placeholderTextColor="#64748b" style={field} />)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Book Store Landing Hero</Text>
      {(['heroBadgeBn', 'heroBadgeEn', 'heroTitleBn', 'heroTitleEn', 'heroSubtitleBn', 'heroSubtitleEn', 'heroImageUrl'] as const).map((key) => <TextInput key={key} value={storefront[key]} onChangeText={(value) => setStorefront((current) => ({ ...current, [key]: value }))} autoCapitalize={key === 'heroImageUrl' ? 'none' : 'sentences'} placeholder={'Store hero ' + key} placeholderTextColor="#64748b" style={field} />)}
      <Pressable onPress={() => setStorefront((current) => ({ ...current, showHeroBooks: !current.showHeroBooks }))} style={{ backgroundColor: storefront.showHeroBooks ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{storefront.showHeroBooks ? 'Featured books visible' : 'Featured books hidden'} · Toggle</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Admission Banner</Text>
      {(['badgeBn', 'badgeEn', 'headlineBn', 'headlineEn', 'subBn', 'subEn', 'ctaBn', 'ctaEn', 'imageUrl'] as const).map((key) => <TextInput key={key} value={admissionBanner[key]} onChangeText={(value) => setAdmissionBanner((current) => ({ ...current, [key]: value }))} autoCapitalize={key === 'imageUrl' ? 'none' : 'sentences'} placeholder={'Admission banner ' + key} placeholderTextColor="#64748b" style={field} />)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Branded Loading Screen</Text>
      <Pressable onPress={() => setLoadingScreen((current) => ({ ...current, enabled: !current.enabled }))} style={{ backgroundColor: loadingScreen.enabled ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{loadingScreen.enabled ? 'Loading screen enabled' : 'Loading screen disabled'} · Toggle</Text></Pressable>
      <TextInput value={loadingScreen.logoUrl} onChangeText={(value) => setLoadingScreen((current) => ({ ...current, logoUrl: value }))} autoCapitalize="none" placeholder="Loading logo URL" placeholderTextColor="#64748b" style={field} />
      <TextInput value={loadingScreen.textBn} onChangeText={(value) => setLoadingScreen((current) => ({ ...current, textBn: value }))} placeholder="Loading text (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={loadingScreen.textEn} onChangeText={(value) => setLoadingScreen((current) => ({ ...current, textEn: value }))} placeholder="Loading text (English)" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#475569', fontSize: 9 }}>Animation style</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>{(['orbit', 'pulse', 'ring'] as const).map((animation) => <Pressable key={animation} onPress={() => setLoadingScreen((current) => ({ ...current, animation }))} style={{ backgroundColor: loadingScreen.animation === animation ? '#c45a12' : '#ffead8', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '800' }}>{animation}</Text></Pressable>)}</View>
      <TextInput value={loadingScreen.backgroundColor} onChangeText={(value) => setLoadingScreen((current) => ({ ...current, backgroundColor: value }))} placeholder="Loading background color (#RRGGBB)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(loadingScreen.speedMs)} onChangeText={(value) => setLoadingScreen((current) => ({ ...current, speedMs: Number(value) || 1400 }))} keyboardType="number-pad" placeholder="Animation speed in ms (600–3000)" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Animated Photo Story Carousel</Text>
      <TextInput value={photoStory.headingBn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, headingBn: value }))} placeholder="Photo story heading (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={photoStory.headingEn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, headingEn: value }))} placeholder="Photo story heading (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(photoStory.speedSeconds)} onChangeText={(value) => setPhotoStory((current) => ({ ...current, speedSeconds: Number(value) || 35 }))} keyboardType="number-pad" placeholder="Animation speed seconds (15–120)" placeholderTextColor="#64748b" style={field} />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {(['enabled', 'pauseOnHover', 'fadeEdges'] as const).map((key) => <Pressable key={key} onPress={() => setPhotoStory((current) => ({ ...current, [key]: !current[key] }))} style={{ backgroundColor: photoStory[key] ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{key}: {photoStory[key] ? 'On' : 'Off'}</Text></Pressable>)}
      </View>
      {photoStory.images.map((photo, photoIndex) => <View key={photo.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={photo.url} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, url: value } : item) }))} autoCapitalize="none" placeholder="Photo URL" placeholderTextColor="#64748b" style={field} />
        <TextInput value={photo.altBn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, altBn: value } : item) }))} placeholder="Alt text (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={photo.altEn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, altEn: value } : item) }))} placeholder="Alt text (English)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable disabled={photoIndex === 0} onPress={() => setPhotoStory((current) => { const images = [...current.images]; [images[photoIndex - 1], images[photoIndex]] = [images[photoIndex], images[photoIndex - 1]]; return { ...current, images }; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: photoIndex === 0 ? 0.35 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↑</Text></Pressable>
          <Pressable disabled={photoIndex === photoStory.images.length - 1} onPress={() => setPhotoStory((current) => { const images = [...current.images]; [images[photoIndex], images[photoIndex + 1]] = [images[photoIndex + 1], images[photoIndex]]; return { ...current, images }; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: photoIndex === photoStory.images.length - 1 ? 0.35 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↓</Text></Pressable>
          <Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, active: !item.active } : item) }))} style={{ backgroundColor: photo.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{photo.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: current.images.filter((item) => item.id !== photo.id) }))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: [...current.images, { id: 'mobile-photo-' + Date.now(), url: '', altBn: '', altEn: '', active: true }] }))} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Photo</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Hero Sunrise & Star Settings</Text>
      <TextInput value={heroStarCount} onChangeText={setHeroStarCount} keyboardType="number-pad" placeholder="Hero star count (0–500)" placeholderTextColor="#64748b" style={field} />
      {sunriseScenes.map((scene) => <View key={scene.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={scene.name} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, name: value } : item))} placeholder="Scene name" placeholderTextColor="#64748b" style={field} />
        {(['sunSize', 'sunPositionX', 'sunRiseDistance', 'durationSeconds', 'delaySeconds', 'glowIntensity', 'horizonHeight'] as const).map((key) => <TextInput key={key} value={String(scene[key])} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, [key]: Number(value) || 0 } : item))} keyboardType="decimal-pad" placeholder={key} placeholderTextColor="#64748b" style={field} />)}
        {(['glowColor', 'skyTopColor', 'skyBottomColor', 'horizonColor'] as const).map((key) => <TextInput key={key} value={scene[key]} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, [key]: value } : item))} placeholder={key + ' (#RRGGBB)'} placeholderTextColor="#64748b" style={field} />)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable onPress={() => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, repeatMode: item.repeatMode === 'loop' ? 'once' : 'loop' } : item))} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Repeat: {scene.repeatMode}</Text></Pressable>
          {(['ease-out', 'ease-in-out', 'linear'] as const).map((easing) => <Pressable key={easing} onPress={() => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, easing } : item))} style={{ backgroundColor: scene.easing === easing ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{easing}</Text></Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable onPress={() => { setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, active: !item.active } : item)); if (activeSunriseSceneId === scene.id && scene.active) setActiveSunriseSceneId(''); }} style={{ backgroundColor: scene.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{scene.active ? 'Active' : 'Hidden'}</Text></Pressable>
          <Pressable disabled={!scene.active} onPress={() => setActiveSunriseSceneId(scene.id)} style={{ backgroundColor: activeSunriseSceneId === scene.id ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{activeSunriseSceneId === scene.id ? 'Selected' : 'Set Active Scene'}</Text></Pressable>
          <Pressable onPress={() => setSunriseScenes((current) => current.filter((item) => item.id !== scene.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => { const id = 'mobile-sunrise-' + Date.now(); setSunriseScenes((current) => [...current, { id, name: 'New Sunrise Scene', active: true, sunSize: 160, sunPositionX: 50, sunRiseDistance: 120, durationSeconds: 18, delaySeconds: 0, repeatMode: 'loop', glowIntensity: 0.8, glowColor: '#ff9b42', skyTopColor: '#fff7ed', skyBottomColor: '#ffffff', horizonColor: '#ff7900', horizonHeight: 42, easing: 'ease-out' }]); setActiveSunriseSceneId(id); }} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Sunrise Scene</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Social Links Management</Text>
      {socialLinks.map((link) => <View key={link.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={link.platform} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, platform: value } : item))} placeholder="Platform: facebook/youtube/whatsapp" placeholderTextColor="#64748b" style={field} />
        <TextInput value={link.label} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, label: value } : item))} placeholder="Link label" placeholderTextColor="#64748b" style={field} />
        <TextInput value={link.url} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, url: value } : item))} autoCapitalize="none" placeholder="https:// social profile URL" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: link.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{link.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setSocialLinks((current) => current.filter((item) => item.id !== link.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setSocialLinks((current) => [...current, { id: 'mobile-social-' + Date.now(), platform: 'facebook', label: 'Facebook', url: '', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Social Link</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Media Library</Text>
      <Pressable disabled={uploadingMedia} onPress={() => void pickAndUploadMedia()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: uploadingMedia ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{uploadingMedia ? 'ছবি আপলোড হচ্ছে…' : 'ফোনের Gallery থেকে ছবি Upload করুন'}</Text></Pressable>
      <Text style={{ color: '#475569', fontSize: 9 }}>PNG / JPG / WebP · সর্বোচ্চ ৫ MB · আপলোড করা ছবি website-এর /uploads path-এ থাকবে।</Text>
      {mediaLibrary.map((asset) => <View key={asset.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 5 }}>
        <TextInput value={asset.name} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, name: value } : item))} placeholder="Asset name" placeholderTextColor="#64748b" style={field} />
        <TextInput value={asset.url} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, url: value } : item))} autoCapitalize="none" placeholder="Image URL" placeholderTextColor="#64748b" style={field} />
        <TextInput value={asset.folder} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, folder: value } : item))} placeholder="Folder" placeholderTextColor="#64748b" style={field} />
        <Pressable onPress={() => removeMediaAsset(asset)} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7, alignSelf: 'flex-end' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Remove</Text></Pressable>
      </View>)}
      <Pressable onPress={() => setMediaLibrary((current) => [...current, { id: 'mobile-media-' + Date.now(), name: 'New image', url: '', folder: 'General', addedAtIso: new Date().toISOString() }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Media URL</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Custom Homepage Section Builder</Text>
      {customSections.map((section) => <View key={section.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 9, gap: 6 }}>
        <TextInput value={section.titleBn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, titleBn: value } : item))} placeholder="Section title (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={section.titleEn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, titleEn: value } : item))} placeholder="Section title (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={section.descriptionBn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, descriptionBn: value } : item))} multiline placeholder="Description (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 45, textAlignVertical: 'top' }]} />
        <TextInput value={section.descriptionEn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, descriptionEn: value } : item))} multiline placeholder="Description (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 45, textAlignVertical: 'top' }]} />
        <TextInput value={section.imageUrl || ''} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, imageUrl: value } : item))} autoCapitalize="none" placeholder="Image URL (optional)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={section.backgroundColor} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, backgroundColor: value } : item))} placeholder="Background color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
          <TextInput value={section.borderColor || ''} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, borderColor: value } : item))} placeholder="Border color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={() => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: section.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{section.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setCustomSections((current) => current.filter((item) => item.id !== section.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setCustomSections((current) => [...current, { id: 'mobile-section-' + Date.now(), titleBn: 'নতুন সেকশন', titleEn: 'New Section', descriptionBn: '', descriptionEn: '', imageUrl: '', backgroundColor: '#ffffff', borderColor: '#ff7900', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Homepage Section</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Payment Gateway Settings</Text>
      <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>Existing payment method configuration সম্পাদনা করুন। Gateway সক্রিয়/নিষ্ক্রিয় করলে ওয়েব checkout এবং অ্যাপের checkout একই settings ব্যবহার করবে।</Text>
      {paymentGateways.map((gateway) => <View key={gateway.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={gateway.label} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, label: value } : item))} placeholder="Gateway label" placeholderTextColor="#64748b" style={field} />
        <TextInput value={gateway.accountInfo} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, accountInfo: value } : item))} placeholder="Payment account / number" placeholderTextColor="#64748b" style={field} />
        <TextInput value={gateway.instructionsBn} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, instructionsBn: value } : item))} multiline placeholder="Payment instructions (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={gateway.instructionsEn || ''} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, instructionsEn: value } : item))} multiline placeholder="Payment instructions (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <Pressable onPress={() => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, enabled: !item.enabled } : item))} style={{ backgroundColor: gateway.enabled ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{gateway.enabled ? 'Enabled' : 'Disabled'} · Toggle</Text></Pressable>
      </View>)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Branch / Campus Management</Text>
      {campuses.map((campus) => <View key={campus.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={campus.nameBn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, nameBn: value } : item))} placeholder="Branch name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.nameEn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, nameEn: value } : item))} placeholder="Branch name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.addressBn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, addressBn: value } : item))} placeholder="Address (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.addressEn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, addressEn: value } : item))} placeholder="Address (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.city || ''} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, city: value } : item))} placeholder="City" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.phone || ''} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, phone: value } : item))} placeholder="Phone" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.imageUrl || ''} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, imageUrl: value } : item))} autoCapitalize="none" placeholder="Branch card image URL (Media Library /uploads/... or HTTPS)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, active: item.active === false || item.suspended === true, suspended: !(item.active === false || item.suspended === true) } : item))} style={{ backgroundColor: campus.active === false || campus.suspended ? '#7f2e35' : '#17633e', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{campus.active === false || campus.suspended ? 'Inactive' : 'Active'}</Text></Pressable><Pressable onPress={() => setCampuses((current) => current.filter((item) => item.id !== campus.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Remove</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setCampuses((current) => [...current, { id: 'mobile-branch-' + Date.now(), nameBn: 'নতুন শাখা', nameEn: 'New Branch', addressBn: '', addressEn: '', imageUrl: '', city: '', phone: '', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Branch</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Offline Learning Section — Cards & Images</Text>
      <Text style={{ color: '#475569', fontSize: 9, lineHeight: 14 }}>ওয়েবসাইটের বিদ্যমান Offline Learning highlight card-এর ছবি ও বাংলা/ইংরেজি লেখা সম্পাদনা করুন। পরিবর্তন একই CMS settings-এ সংরক্ষিত হবে।</Text>
      {offlineHighlights.map((item, index) => <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '900' }}>Card {index + 1}</Text>
        <TextInput value={item.titleBn || ''} onChangeText={(value) => setOfflineHighlights((current) => current.map((card) => card.id === item.id ? { ...card, titleBn: value } : card))} placeholder="শিরোনাম (বাংলা)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.titleEn || ''} onChangeText={(value) => setOfflineHighlights((current) => current.map((card) => card.id === item.id ? { ...card, titleEn: value } : card))} placeholder="Heading (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.descBn || ''} onChangeText={(value) => setOfflineHighlights((current) => current.map((card) => card.id === item.id ? { ...card, descBn: value } : card))} multiline placeholder="বর্ণনা (বাংলা)" placeholderTextColor="#64748b" style={[field, { minHeight: 48, textAlignVertical: 'top' }]} />
        <TextInput value={item.descEn || ''} onChangeText={(value) => setOfflineHighlights((current) => current.map((card) => card.id === item.id ? { ...card, descEn: value } : card))} multiline placeholder="Description (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 48, textAlignVertical: 'top' }]} />
        <TextInput value={item.imageUrl || ''} onChangeText={(value) => setOfflineHighlights((current) => current.map((card) => card.id === item.id ? { ...card, imageUrl: value } : card))} autoCapitalize="none" placeholder="Image URL (Media Library /uploads/... or HTTPS)" placeholderTextColor="#64748b" style={field} />
      </View>)}
      {offlineHighlights.length === 0 && <Text style={{ color: '#475569', fontSize: 9 }}>বর্তমানে কোনো Offline Learning card CMS-এ পাওয়া যায়নি। Website CMS-এ card যোগ/seed হলে এখানে সম্পাদনা করা যাবে।</Text>}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Course Level Management</Text>
      {courseLevels.map((level) => <View key={level.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={level.slug} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, slug: value } : item))} placeholder="Level slug" placeholderTextColor="#64748b" style={field} />
        <TextInput value={level.nameBn} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, nameBn: value } : item))} placeholder="Level name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={level.nameEn} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, nameEn: value } : item))} placeholder="Level name (English)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: level.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{level.active ? 'Active' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setCourseLevels((current) => current.filter((item) => item.id !== level.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setCourseLevels((current) => [...current, { id: 'mobile-level-' + Date.now(), slug: 'new-level-' + current.length, nameBn: 'নতুন লেভেল', nameEn: 'New Level', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Course Level</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Global Notices & Announcements</Text>
      {notices.map((notice) => <View key={notice.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={notice.titleBn} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, titleBn: value } : item))} placeholder="Notice title (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={notice.titleEn} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, titleEn: value } : item))} placeholder="Notice title (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={notice.branchName || ''} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, branchName: value } : item))} placeholder="Branch name / All Campuses" placeholderTextColor="#64748b" style={field} />
        <TextInput value={notice.bodyBn} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, bodyBn: value } : item))} multiline placeholder="Notice details (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 54, textAlignVertical: 'top' }]} />
        <TextInput value={notice.bodyEn} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, bodyEn: value } : item))} multiline placeholder="Notice details (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 54, textAlignVertical: 'top' }]} />
        <TextInput value={notice.dateLabel} onChangeText={(value) => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, dateLabel: value } : item))} placeholder="Date label" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable onPress={() => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: notice.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{notice.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, pinned: !item.pinned } : item))} style={{ backgroundColor: notice.pinned ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{notice.pinned ? 'Pinned' : 'Not pinned'}</Text></Pressable>
          <Pressable onPress={() => setNotices((current) => current.filter((item) => item.id !== notice.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setNotices((current) => [{ id: 'mobile-notice-' + Date.now(), branchName: 'All Campuses', titleBn: 'নতুন নোটিশ', titleEn: 'New Notice', bodyBn: '', bodyEn: '', dateLabel: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), pinned: false, active: true }, ...current])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Global Notice</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Testimonials Management</Text>
      {testimonials.map((item) => <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={item.nameBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, nameBn: value } : row))} placeholder="Student name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.nameEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, nameEn: value } : row))} placeholder="Student name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.roleBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, roleBn: value } : row))} placeholder="Role (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.roleEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, roleEn: value } : row))} placeholder="Role (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.quoteBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, quoteBn: value } : row))} multiline placeholder="Testimonial (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.quoteEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, quoteEn: value } : row))} multiline placeholder="Testimonial (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.imageUrl || ''} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, imageUrl: value } : row))} autoCapitalize="none" placeholder="Photo URL (optional)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, active: row.active === false } : row))} style={{ backgroundColor: item.active === false ? '#7f2e35' : '#17633e', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.active === false ? 'Hidden' : 'Visible'}</Text></Pressable><Pressable onPress={() => setTestimonials((current) => current.filter((row) => row.id !== item.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setTestimonials((current) => [...current, { id: 'mobile-testimonial-' + Date.now(), quoteBn: '', quoteEn: '', nameBn: '', nameEn: '', roleBn: 'শিক্ষার্থী', roleEn: 'Student', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Testimonial</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>FAQ Management</Text>
      {faqItems.map((item) => <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={item.questionBn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, questionBn: value } : row))} placeholder="Question (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.questionEn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, questionEn: value } : row))} placeholder="Question (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.answerBn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, answerBn: value } : row))} multiline placeholder="Answer (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.answerEn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, answerEn: value } : row))} multiline placeholder="Answer (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, active: !row.active } : row))} style={{ backgroundColor: item.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setFaqItems((current) => current.filter((row) => row.id !== item.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setFaqItems((current) => [...current, { id: 'mobile-faq-' + Date.now(), questionBn: '', questionEn: '', answerBn: '', answerEn: '', order: current.length + 1, active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add FAQ</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Course Category Management</Text>
      {categories.map((category) => <View key={category.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={category.nameBn} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, nameBn: value } : item))} placeholder="Category name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.nameEn} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, nameEn: value } : item))} placeholder="Category name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.slug} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, slug: value } : item))} placeholder="Slug" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.badge} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, badge: value } : item))} placeholder="Badge" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.icon} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, icon: value } : item))} placeholder="Icon" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={category.colorFrom} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, colorFrom: value } : item))} placeholder="Start color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
          <TextInput value={category.colorTo} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, colorTo: value } : item))} placeholder="End color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <Pressable onPress={() => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: category.active ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{category.active ? 'Active' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setCategories((current) => current.filter((item) => item.id !== category.id))} style={{ backgroundColor: '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setCategories((current) => [...current, { id: 'mobile-category-' + Date.now(), slug: 'new-category-' + current.length, nameBn: 'নতুন ক্যাটাগরি', nameEn: 'New Category', badge: 'NEW', icon: 'book-open', colorFrom: '#ff7900', colorTo: '#ffffff', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Course Category</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Navigation Menu Management</Text>
      {menus.map((menu, index) => <View key={menu.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={menu.labelBn} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, labelBn: value } : item))} placeholder="Menu label (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={menu.labelEn} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, labelEn: value } : item))} placeholder="Menu label (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={menu.view} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, view: value } : item))} placeholder="Target view e.g. home, landing-english" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['primary', 'class', 'english'] as const).map((group) => <Pressable key={group} onPress={() => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, group } : item))} style={{ backgroundColor: menu.group === group ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{group}</Text></Pressable>)}
          <Pressable onPress={() => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: menu.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{menu.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable disabled={index === 0} onPress={() => setMenus((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: index === 0 ? 0.4 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↑</Text></Pressable>
          <Pressable disabled={index === menus.length - 1} onPress={() => setMenus((current) => { const next = [...current]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: index === menus.length - 1 ? 0.4 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↓</Text></Pressable>
          <Pressable onPress={() => setMenus((current) => current.filter((item) => item.id !== menu.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setMenus((current) => [...current, { id: 'mobile-menu-' + Date.now(), group: 'primary', view: 'home', labelBn: 'নতুন মেনু', labelEn: 'New Menu', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Navigation Menu</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Homepage Section Order</Text>
      <Text style={{ color: '#475569', fontSize: 9 }}>Slider-এর নিচে website-এর section-গুলোর অবস্থান পরিবর্তন করুন।</Text>
      {homeSectionOrder.map((key, index) => <View key={key} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '900', width: 20 }}>{index + 1}</Text>
        <Text style={{ color: '#1f2937', fontSize: 10, flex: 1 }}>{homeOrderItems.find(([id]) => id === key)?.[1] || key}</Text>
        <Pressable disabled={index === 0} onPress={() => setHomeSectionOrder((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} style={{ backgroundColor: '#ffead8', opacity: index === 0 ? 0.35 : 1, padding: 7, borderRadius: 6 }}><Text style={{ color: '#1f2937', fontSize: 10 }}>↑</Text></Pressable>
        <Pressable disabled={index === homeSectionOrder.length - 1} onPress={() => setHomeSectionOrder((current) => { const next = [...current]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })} style={{ backgroundColor: '#ffead8', opacity: index === homeSectionOrder.length - 1 ? 0.35 : 1, padding: 7, borderRadius: 6 }}><Text style={{ color: '#1f2937', fontSize: 10 }}>↓</Text></Pressable>
      </View>)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Homepage Section Content (Bangla & English)</Text>
      {homepageCopyGroups.map((group) => <View key={group.title} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 7 }}>
        <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{group.title}</Text>
        {group.fields.map(([key, label]) => <View key={key} style={{ gap: 3 }}>
          <Text style={{ color: '#475569', fontSize: 9 }}>{label}</Text>
          <TextInput value={sectionCopy[key] || ''} onChangeText={(value) => setSectionCopy((current) => ({ ...current, [key]: value }))} multiline={key.toLowerCase().includes('sub')} placeholder={label} placeholderTextColor="#64748b" style={key.toLowerCase().includes('sub') ? [field, { minHeight: 50, textAlignVertical: 'top' }] : field} />
        </View>)}
      </View>)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Landing Page Content</Text>
      {landingPages.map(([key, label]) => {
        const item = landingCopy[key] || { titleBn: '', titleEn: '', descriptionBn: '', descriptionEn: '' };
        const patch = (value: Partial<typeof item>) => setLandingCopy((current) => ({ ...current, [key]: { ...item, ...value } }));
        return <View key={key + '-copy'} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
          <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{label} page content</Text>
          <TextInput value={item.titleBn} onChangeText={(value) => patch({ titleBn: value })} placeholder="Page title (Bangla)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.titleEn} onChangeText={(value) => patch({ titleEn: value })} placeholder="Page title (English)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.descriptionBn} onChangeText={(value) => patch({ descriptionBn: value })} multiline placeholder="Page description (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
          <TextInput value={item.descriptionEn} onChangeText={(value) => patch({ descriptionEn: value })} multiline placeholder="Page description (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        </View>;
      })}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Landing Page SEO</Text>
      {landingPages.map(([key, label]) => {
        const item = landingSeo[key] || { title: '', description: '', canonicalUrl: '', ogImageUrl: '', robots: 'index, follow' as const };
        const patch = (value: Partial<typeof item>) => setLandingSeo((current) => ({ ...current, [key]: { ...item, ...value } }));
        return <View key={key} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
          <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{label}</Text>
          <TextInput value={item.title} onChangeText={(value) => patch({ title: value })} placeholder={label + ' SEO title'} placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.description} onChangeText={(value) => patch({ description: value })} multiline placeholder="Meta description" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
          <TextInput value={item.canonicalUrl} onChangeText={(value) => patch({ canonicalUrl: value })} autoCapitalize="none" placeholder="Canonical URL (optional)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.ogImageUrl} onChangeText={(value) => patch({ ogImageUrl: value })} autoCapitalize="none" placeholder="Open Graph image URL (optional)" placeholderTextColor="#64748b" style={field} />
          <Pressable onPress={() => patch({ robots: item.robots === 'index, follow' ? 'noindex, nofollow' : 'index, follow' })} style={{ backgroundColor: item.robots === 'index, follow' ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.robots}</Text></Pressable>
        </View>;
      })}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Homepage Section Visibility</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {homepageSections.map((key) => <Pressable key={key} onPress={() => setSectionVisibility((current) => ({ ...current, [key]: !(current[key] ?? true) }))} style={{ backgroundColor: (sectionVisibility[key] ?? true) ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{key}: {(sectionVisibility[key] ?? true) ? 'Visible' : 'Hidden'}</Text></Pressable>)}
      </View>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Teacher Profile Management</Text>
      {teacherProfiles.map((teacher, teacherIndex) => <View key={teacher.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={teacher.name} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, name: value } : item))} placeholder="Teacher name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.nameBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, nameBn: value } : item))} placeholder="শিক্ষকের নাম (বাংলা)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.title || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, title: value } : item))} placeholder="Professional title" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.titleBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, titleBn: value } : item))} placeholder="পদবি (বাংলা)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.specialty || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, specialty: value } : item))} placeholder="Specialty" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.specialtyBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, specialtyBn: value } : item))} placeholder="বিশেষ দক্ষতা" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.bioBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, bioBn: value } : item))} multiline placeholder="Bio (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        <TextInput value={teacher.bioEn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, bioEn: value } : item))} multiline placeholder="Bio (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        <TextInput value={teacher.qualifications || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, qualifications: value } : item))} placeholder="Qualifications" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.experienceYears || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, experienceYears: value } : item))} placeholder="Experience years" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.subjects || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, subjects: value } : item))} placeholder="Subjects (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.subjectsBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, subjectsBn: value } : item))} placeholder="বিষয়সমূহ" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.email || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, email: value } : item))} placeholder="Email" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.phone || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, phone: value } : item))} placeholder="Phone" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.location || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, location: value } : item))} placeholder="Location" placeholderTextColor="#64748b" style={field} />
        <TextInput value={String(teacher.studentsCount ?? 0)} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, studentsCount: Math.max(0, Number(value) || 0) } : item))} keyboardType="number-pad" placeholder="Student count" placeholderTextColor="#64748b" style={field} />
        <TextInput value={String(teacher.rating ?? 5)} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, rating: Math.min(5, Math.max(0, Number(value) || 0)) } : item))} keyboardType="decimal-pad" placeholder="Rating (0–5)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacherImages[teacher.id] ?? teacher.imageUrl} onChangeText={(value) => setTeacherImages((current) => ({ ...current, [teacher.id]: value }))} autoCapitalize="none" placeholder="Teacher image URL" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable disabled={teacherIndex === 0} onPress={() => setTeacherProfiles((current) => { const next = [...current]; [next[teacherIndex - 1], next[teacherIndex]] = [next[teacherIndex], next[teacherIndex - 1]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: teacherIndex === 0 ? 0.35 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↑</Text></Pressable>
          <Pressable disabled={teacherIndex === teacherProfiles.length - 1} onPress={() => setTeacherProfiles((current) => { const next = [...current]; [next[teacherIndex], next[teacherIndex + 1]] = [next[teacherIndex + 1], next[teacherIndex]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: teacherIndex === teacherProfiles.length - 1 ? 0.35 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↓</Text></Pressable>
          <Pressable onPress={() => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: teacher.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{teacher.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => { setTeacherProfiles((current) => current.filter((item) => item.id !== teacher.id)); setTeacherImages((current) => { const next = { ...current }; delete next[teacher.id]; return next; }); }} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => { const id = 'mobile-teacher-' + Date.now(); setTeacherProfiles((current) => [...current, { id, name: '', nameBn: '', title: '', specialty: '', imageUrl: '', active: true }]); setTeacherImages((current) => ({ ...current, [id]: '' })); }} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Teacher Profile</Text></Pressable>
      <Pressable disabled={saving} onPress={() => void save()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: saving ? 0.5 : 1 }}>
        <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Homepage CMS সংরক্ষণ করুন'}</Text>
      </Pressable>
    </View>
  );
}

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { onError('ছবি আপলোড করতে Gallery permission দিতে হবে।'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85, base64: true });
      if (result.canceled || !result.assets[0]) return;
      const selected = result.assets[0];
      if (!selected.base64) { onError('নির্বাচিত ছবির data পড়া যায়নি। আবার চেষ্টা করুন।'); return; }
      const mime = (selected.mimeType || 'image/jpeg').toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) { onError('শুধু PNG, JPG অথবা WebP ছবি আপলোড করা যাবে।'); return; }
      const estimatedBytes = Math.floor(selected.base64.length * 3 / 4);
      if (estimatedBytes < 1 || estimatedBytes > 5 * 1024 * 1024) { onError('ছবির সাইজ ৫ MB-এর মধ্যে হতে হবে।'); return; }
      setUploadingMedia(true);
      const filename = selected.fileName || 'aec-site-image';
      const uploaded = await uploadNativeAdminMedia(token, 'data:' + mime + ';base64,' + selected.base64, filename, 'site');
      setMediaLibrary((current) => [uploaded.asset, ...current.filter((asset) => asset.id !== uploaded.asset.id)].slice(0, 80));
      Alert.alert('ছবি আপলোড হয়েছে', 'ছবিটি Website-এর বিদ্যমান Media Library-তে যোগ হয়েছে। URL: ' + uploaded.url);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploadingMedia(false);
    }
  };

  const save = async () => {
    const imageUrls = [logoUrl, admissionBanner.imageUrl, storefront.heroImageUrl, ...Object.values(teacherImages), ...testimonials.map((item) => item.imageUrl || ''), ...Object.values(landingSeo).map((item) => item.ogImageUrl), ...mediaLibrary.map((item) => item.url), ...campuses.map((campus) => campus.imageUrl || ''), ...customSections.map((item) => item.imageUrl || ''), ...socialLinks.map((item) => item.url), ...photoStory.images.map((item) => item.url)].filter(Boolean);
    const colors = [primaryAccent, pageBg, navbarBg, ...categories.flatMap((item) => [item.colorFrom, item.colorTo])];
    if (colors.some((value) => !/^#[0-9a-fA-F]{6}$/.test(value))) { onError('Theme color অবশ্যই #RRGGBB format-এ দিন।'); return; }
    if (imageUrls.some((value) => !(value.startsWith('https://') || (value.startsWith('/') && !value.startsWith('//'))))) { onError('ছবির URL HTTPS link অথবা website-এর /uploads/... path হতে হবে।'); return; }
    if (menus.some((menu) => !allowedMenuViews.includes(menu.view))) { onError('Navigation menu-এর Target view অনুমোদিত view list থেকে দিন।'); return; }
    if (socialLinks.some((link) => !allowedSocialPlatforms.includes(link.platform))) { onError('Social platform list থেকে একটি platform নির্বাচন করুন।'); return; }
    if (socialLinks.some((link) => link.url && !link.url.startsWith('https://'))) { onError('Social profile URL অবশ্যই HTTPS হতে হবে।'); return; }
    if (photoStory.images.some((photo) => photo.active && !photo.url.trim())) { onError('সক্রিয় Photo Story image-এর URL দিতে হবে।'); return; }
    if (photoStory.speedSeconds < 15 || photoStory.speedSeconds > 120) { onError('Photo Story speed ১৫–১২০ সেকেন্ডের মধ্যে দিন।'); return; }
    if (sunriseScenes.some((scene) => scene.sunSize < 20 || scene.sunSize > 500 || scene.sunPositionX < 0 || scene.sunPositionX > 100 || scene.durationSeconds < 1 || scene.durationSeconds > 120 || scene.delaySeconds < 0 || scene.delaySeconds > 120 || scene.glowIntensity < 0 || scene.glowIntensity > 2 || scene.horizonHeight < 0 || scene.horizonHeight > 100)) { onError('Sunrise scene-এর size, position, duration, delay ও glow মান নির্ধারিত সীমার মধ্যে দিন।'); return; }
    if (sunriseScenes.some((scene) => ![scene.glowColor, scene.skyTopColor, scene.skyBottomColor, scene.horizonColor].every((value) => /^#[0-9a-fA-F]{6}$/.test(value)))) { onError('Sunrise scene color অবশ্যই #RRGGBB format-এ দিন।'); return; }
    const stars = Number(heroStarCount);
    if (!Number.isInteger(stars) || stars < 0 || stars > 500) { onError('Hero star count ০ থেকে ৫০০-এর মধ্যে দিন।'); return; }
    if (activeSunriseSceneId && !sunriseScenes.some((scene) => scene.id === activeSunriseSceneId && scene.active)) { onError('Active sunrise scene তালিকা থেকে সক্রিয় একটি scene নির্বাচন করুন।'); return; }
    setSaving(true);
    try {
      const teachers = teacherProfiles.map((teacher) => ({ ...teacher, imageUrl: teacherImages[teacher.id] ?? teacher.imageUrl }));
      await saveNativeAdminSettings(token, adminPinToken, {
        brandName: brandName.trim(), logoUrl: logoUrl.trim(), heroHeadline: heroHeadline.trim(),
        heroHeadlineBn: heroHeadlineBn.trim(), announcementText: announcementText.trim(),
        announcementTextBn: announcementTextBn.trim(), announcementActive, teachers,
        seoMeta: { ...(cms.seoMeta || {}), siteTitle: seoTitle.trim(), metaDescription: seoDescription.trim(), metaKeywords: seoKeywords.trim() },
        themeColors: { ...(cms.themeColors || {}), primaryAccent: primaryAccent.trim(), pageBg: pageBg.trim(), navbarBg: navbarBg.trim() },
        homeSectionVisibility: sectionVisibility,
        homeSectionVisibilityEdited: homepageSections,
        landingPageSeo: landingSeo,
        landingPageCopy: landingCopy,
        navigationMenus: menus.map((menu, index) => ({ ...menu, order: index + 1 })),
        categories: categories.map((category, index) => ({ ...category, order: index + 1 })),
        courseLevels: courseLevels.map((level, index) => ({ ...level, order: index + 1 })),
        campuses,
        offlineHighlights,
        testimonials,
        faqItems: faqItems.map((item, index) => ({ ...item, order: index + 1 })),
        paymentGateways,
        admissionBanner,
        storefrontSettings: storefront,
        mediaLibrary,
        customHomepageSections: customSections.map((section, index) => ({ ...section, order: index + 1 })),
        socialLinks,
        sunriseScenes,
        activeSunriseSceneId,
        heroStarCount: stars,
        photoStoryCarousel: photoStory,
      });
      await onRefresh();
      Alert.alert('CMS আপডেট হয়েছে', 'ওয়েবসাইট ও অ্যাপের বিদ্যমান Homepage CMS সেটিংস সংরক্ষণ হয়েছে।');
    } catch (error) { onError(error instanceof Error ? error.message : 'Homepage CMS সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  return (
    <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', borderRadius: 16, padding: 14, gap: 10 }}>
      <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>Homepage CMS & Brand Settings</Text>
      <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>এখানে পরিবর্তন করলে ওয়েবসাইটের একই CMS ডেটা আপডেট হবে। নতুন কোনো আলাদা ছবি বা কনটেন্ট স্টোর তৈরি হবে না। Image field-এ সম্পূর্ণ HTTPS URL দিন।</Text>
      <TextInput value={brandName} onChangeText={setBrandName} placeholder="Brand name" placeholderTextColor="#64748b" style={field} />
      <TextInput value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" placeholder="Website logo image URL" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroHeadline} onChangeText={setHeroHeadline} placeholder="Homepage hero headline (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={heroHeadlineBn} onChangeText={setHeroHeadlineBn} placeholder="Homepage hero headline (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementText} onChangeText={setAnnouncementText} placeholder="Announcement (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={announcementTextBn} onChangeText={setAnnouncementTextBn} placeholder="Announcement (Bangla)" placeholderTextColor="#64748b" style={field} />
      <Pressable onPress={() => setAnnouncementActive((value) => !value)} style={{ backgroundColor: announcementActive ? '#17633e' : '#7f2e35', padding: 9, borderRadius: 8, alignItems: 'center' }}>
        <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Announcement: {announcementActive ? 'Active' : 'Hidden'} · পরিবর্তন করুন</Text>
      </Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Website SEO</Text>
      <TextInput value={seoTitle} onChangeText={setSeoTitle} placeholder="SEO site title" placeholderTextColor="#64748b" style={field} />
      <TextInput value={seoDescription} onChangeText={setSeoDescription} multiline placeholder="Meta description" placeholderTextColor="#64748b" style={[field, { minHeight: 60, textAlignVertical: 'top' }]} />
      <TextInput value={seoKeywords} onChangeText={setSeoKeywords} multiline placeholder="Meta keywords (comma separated)" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Global Theme Colors (#RRGGBB)</Text>
      <TextInput value={primaryAccent} onChangeText={setPrimaryAccent} placeholder="Primary accent e.g. #ff7900" placeholderTextColor="#64748b" style={field} />
      <TextInput value={pageBg} onChangeText={setPageBg} placeholder="Page background e.g. #fff7ed" placeholderTextColor="#64748b" style={field} />
      <TextInput value={navbarBg} onChangeText={setNavbarBg} placeholder="Navbar background e.g. #ffffff" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Book Store Landing Hero</Text>
      {(['heroBadgeBn', 'heroBadgeEn', 'heroTitleBn', 'heroTitleEn', 'heroSubtitleBn', 'heroSubtitleEn', 'heroImageUrl'] as const).map((key) => <TextInput key={key} value={storefront[key]} onChangeText={(value) => setStorefront((current) => ({ ...current, [key]: value }))} autoCapitalize={key === 'heroImageUrl' ? 'none' : 'sentences'} placeholder={'Store hero ' + key} placeholderTextColor="#64748b" style={field} />)}
      <Pressable onPress={() => setStorefront((current) => ({ ...current, showHeroBooks: !current.showHeroBooks }))} style={{ backgroundColor: storefront.showHeroBooks ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{storefront.showHeroBooks ? 'Featured books visible' : 'Featured books hidden'} · Toggle</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Admission Banner</Text>
      {(['badgeBn', 'badgeEn', 'headlineBn', 'headlineEn', 'subBn', 'subEn', 'ctaBn', 'ctaEn', 'imageUrl'] as const).map((key) => <TextInput key={key} value={admissionBanner[key]} onChangeText={(value) => setAdmissionBanner((current) => ({ ...current, [key]: value }))} autoCapitalize={key === 'imageUrl' ? 'none' : 'sentences'} placeholder={'Admission banner ' + key} placeholderTextColor="#64748b" style={field} />)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Animated Photo Story Carousel</Text>
      <TextInput value={photoStory.headingBn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, headingBn: value }))} placeholder="Photo story heading (Bangla)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={photoStory.headingEn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, headingEn: value }))} placeholder="Photo story heading (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(photoStory.speedSeconds)} onChangeText={(value) => setPhotoStory((current) => ({ ...current, speedSeconds: Number(value) || 35 }))} keyboardType="number-pad" placeholder="Animation speed seconds (15–120)" placeholderTextColor="#64748b" style={field} />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {(['enabled', 'pauseOnHover', 'fadeEdges'] as const).map((key) => <Pressable key={key} onPress={() => setPhotoStory((current) => ({ ...current, [key]: !current[key] }))} style={{ backgroundColor: photoStory[key] ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{key}: {photoStory[key] ? 'On' : 'Off'}</Text></Pressable>)}
      </View>
      {photoStory.images.map((photo) => <View key={photo.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={photo.url} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, url: value } : item) }))} autoCapitalize="none" placeholder="Photo URL" placeholderTextColor="#64748b" style={field} />
        <TextInput value={photo.altBn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, altBn: value } : item) }))} placeholder="Alt text (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={photo.altEn} onChangeText={(value) => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, altEn: value } : item) }))} placeholder="Alt text (English)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: current.images.map((item) => item.id === photo.id ? { ...item, active: !item.active } : item) }))} style={{ backgroundColor: photo.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{photo.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: current.images.filter((item) => item.id !== photo.id) }))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setPhotoStory((current) => ({ ...current, images: [...current.images, { id: 'mobile-photo-' + Date.now(), url: '', altBn: '', altEn: '', active: true }] }))} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Photo</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Hero Sunrise & Star Settings</Text>
      <TextInput value={heroStarCount} onChangeText={setHeroStarCount} keyboardType="number-pad" placeholder="Hero star count (0–500)" placeholderTextColor="#64748b" style={field} />
      {sunriseScenes.map((scene) => <View key={scene.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={scene.name} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, name: value } : item))} placeholder="Scene name" placeholderTextColor="#64748b" style={field} />
        {(['sunSize', 'sunPositionX', 'sunRiseDistance', 'durationSeconds', 'delaySeconds', 'glowIntensity', 'horizonHeight'] as const).map((key) => <TextInput key={key} value={String(scene[key])} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, [key]: Number(value) || 0 } : item))} keyboardType="decimal-pad" placeholder={key} placeholderTextColor="#64748b" style={field} />)}
        {(['glowColor', 'skyTopColor', 'skyBottomColor', 'horizonColor'] as const).map((key) => <TextInput key={key} value={scene[key]} onChangeText={(value) => setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, [key]: value } : item))} placeholder={key + ' (#RRGGBB)'} placeholderTextColor="#64748b" style={field} />)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable onPress={() => { setSunriseScenes((current) => current.map((item) => item.id === scene.id ? { ...item, active: !item.active } : item)); if (activeSunriseSceneId === scene.id && scene.active) setActiveSunriseSceneId(''); }} style={{ backgroundColor: scene.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{scene.active ? 'Active' : 'Hidden'}</Text></Pressable>
          <Pressable disabled={!scene.active} onPress={() => setActiveSunriseSceneId(scene.id)} style={{ backgroundColor: activeSunriseSceneId === scene.id ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{activeSunriseSceneId === scene.id ? 'Selected' : 'Set Active Scene'}</Text></Pressable>
          <Pressable onPress={() => setSunriseScenes((current) => current.filter((item) => item.id !== scene.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => { const id = 'mobile-sunrise-' + Date.now(); setSunriseScenes((current) => [...current, { id, name: 'New Sunrise Scene', active: true, sunSize: 160, sunPositionX: 50, sunRiseDistance: 120, durationSeconds: 18, delaySeconds: 0, repeatMode: 'loop', glowIntensity: 0.8, glowColor: '#ff9b42', skyTopColor: '#fff7ed', skyBottomColor: '#ffffff', horizonColor: '#ff7900', horizonHeight: 42, easing: 'ease-out' }]); setActiveSunriseSceneId(id); }} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Sunrise Scene</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Social Links Management</Text>
      {socialLinks.map((link) => <View key={link.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={link.platform} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, platform: value } : item))} placeholder="Platform: facebook/youtube/whatsapp" placeholderTextColor="#64748b" style={field} />
        <TextInput value={link.label} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, label: value } : item))} placeholder="Link label" placeholderTextColor="#64748b" style={field} />
        <TextInput value={link.url} onChangeText={(value) => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, url: value } : item))} autoCapitalize="none" placeholder="https:// social profile URL" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setSocialLinks((current) => current.map((item) => item.id === link.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: link.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{link.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setSocialLinks((current) => current.filter((item) => item.id !== link.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setSocialLinks((current) => [...current, { id: 'mobile-social-' + Date.now(), platform: 'facebook', label: 'Facebook', url: '', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Social Link</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Media Library</Text>
      <Pressable disabled={uploadingMedia} onPress={() => void pickAndUploadMedia()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: uploadingMedia ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{uploadingMedia ? 'ছবি আপলোড হচ্ছে…' : 'ফোনের Gallery থেকে ছবি Upload করুন'}</Text></Pressable>
      <Text style={{ color: '#475569', fontSize: 9 }}>PNG / JPG / WebP · সর্বোচ্চ ৫ MB · আপলোড করা ছবি website-এর /uploads path-এ থাকবে।</Text>
      {mediaLibrary.map((asset) => <View key={asset.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 5 }}>
        <TextInput value={asset.name} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, name: value } : item))} placeholder="Asset name" placeholderTextColor="#64748b" style={field} />
        <TextInput value={asset.url} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, url: value } : item))} autoCapitalize="none" placeholder="Image URL" placeholderTextColor="#64748b" style={field} />
        <TextInput value={asset.folder} onChangeText={(value) => setMediaLibrary((current) => current.map((item) => item.id === asset.id ? { ...item, folder: value } : item))} placeholder="Folder" placeholderTextColor="#64748b" style={field} />
        <Pressable onPress={() => setMediaLibrary((current) => current.filter((item) => item.id !== asset.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7, alignSelf: 'flex-end' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Remove</Text></Pressable>
      </View>)}
      <Pressable onPress={() => setMediaLibrary((current) => [...current, { id: 'mobile-media-' + Date.now(), name: 'New image', url: '', folder: 'General', addedAtIso: new Date().toISOString() }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Media URL</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Custom Homepage Section Builder</Text>
      {customSections.map((section) => <View key={section.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 9, gap: 6 }}>
        <TextInput value={section.titleBn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, titleBn: value } : item))} placeholder="Section title (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={section.titleEn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, titleEn: value } : item))} placeholder="Section title (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={section.descriptionBn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, descriptionBn: value } : item))} multiline placeholder="Description (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 45, textAlignVertical: 'top' }]} />
        <TextInput value={section.descriptionEn} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, descriptionEn: value } : item))} multiline placeholder="Description (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 45, textAlignVertical: 'top' }]} />
        <TextInput value={section.imageUrl || ''} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, imageUrl: value } : item))} autoCapitalize="none" placeholder="Image URL (optional)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={section.backgroundColor} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, backgroundColor: value } : item))} placeholder="Background color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
          <TextInput value={section.borderColor || ''} onChangeText={(value) => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, borderColor: value } : item))} placeholder="Border color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={() => setCustomSections((current) => current.map((item) => item.id === section.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: section.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{section.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setCustomSections((current) => current.filter((item) => item.id !== section.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setCustomSections((current) => [...current, { id: 'mobile-section-' + Date.now(), titleBn: 'নতুন সেকশন', titleEn: 'New Section', descriptionBn: '', descriptionEn: '', imageUrl: '', backgroundColor: '#ffffff', borderColor: '#ff7900', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Homepage Section</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Payment Gateway Settings</Text>
      <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>Existing payment method configuration সম্পাদনা করুন। Gateway সক্রিয়/নিষ্ক্রিয় করলে ওয়েব checkout এবং অ্যাপের checkout একই settings ব্যবহার করবে।</Text>
      {paymentGateways.map((gateway) => <View key={gateway.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={gateway.label} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, label: value } : item))} placeholder="Gateway label" placeholderTextColor="#64748b" style={field} />
        <TextInput value={gateway.accountInfo} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, accountInfo: value } : item))} placeholder="Payment account / number" placeholderTextColor="#64748b" style={field} />
        <TextInput value={gateway.instructionsBn} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, instructionsBn: value } : item))} multiline placeholder="Payment instructions (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={gateway.instructionsEn || ''} onChangeText={(value) => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, instructionsEn: value } : item))} multiline placeholder="Payment instructions (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <Pressable onPress={() => setPaymentGateways((current) => current.map((item) => item.id === gateway.id ? { ...item, enabled: !item.enabled } : item))} style={{ backgroundColor: gateway.enabled ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{gateway.enabled ? 'Enabled' : 'Disabled'} · Toggle</Text></Pressable>
      </View>)}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Branch / Campus Management</Text>
      {campuses.map((campus) => <View key={campus.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={campus.nameBn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, nameBn: value } : item))} placeholder="Branch name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.nameEn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, nameEn: value } : item))} placeholder="Branch name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.addressBn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, addressBn: value } : item))} placeholder="Address (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.addressEn} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, addressEn: value } : item))} placeholder="Address (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.city || ''} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, city: value } : item))} placeholder="City" placeholderTextColor="#64748b" style={field} />
        <TextInput value={campus.phone || ''} onChangeText={(value) => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, phone: value } : item))} placeholder="Phone" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setCampuses((current) => current.map((item) => item.id === campus.id ? { ...item, active: item.active === false || item.suspended === true, suspended: !(item.active === false || item.suspended === true) } : item))} style={{ backgroundColor: campus.active === false || campus.suspended ? '#7f2e35' : '#17633e', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{campus.active === false || campus.suspended ? 'Inactive' : 'Active'}</Text></Pressable><Pressable onPress={() => setCampuses((current) => current.filter((item) => item.id !== campus.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Remove</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setCampuses((current) => [...current, { id: 'mobile-branch-' + Date.now(), nameBn: 'নতুন শাখা', nameEn: 'New Branch', addressBn: '', addressEn: '', city: '', phone: '', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Branch</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Course Level Management</Text>
      {courseLevels.map((level) => <View key={level.id} style={{ backgroundColor: '#fff7ed', borderRadius: 8, padding: 8, gap: 6 }}>
        <TextInput value={level.slug} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, slug: value } : item))} placeholder="Level slug" placeholderTextColor="#64748b" style={field} />
        <TextInput value={level.nameBn} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, nameBn: value } : item))} placeholder="Level name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={level.nameEn} onChangeText={(value) => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, nameEn: value } : item))} placeholder="Level name (English)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setCourseLevels((current) => current.map((item) => item.id === level.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: level.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{level.active ? 'Active' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setCourseLevels((current) => current.filter((item) => item.id !== level.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setCourseLevels((current) => [...current, { id: 'mobile-level-' + Date.now(), slug: 'new-level-' + current.length, nameBn: 'নতুন লেভেল', nameEn: 'New Level', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Course Level</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Testimonials Management</Text>
      {testimonials.map((item) => <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={item.nameBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, nameBn: value } : row))} placeholder="Student name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.nameEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, nameEn: value } : row))} placeholder="Student name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.roleBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, roleBn: value } : row))} placeholder="Role (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.roleEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, roleEn: value } : row))} placeholder="Role (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.quoteBn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, quoteBn: value } : row))} multiline placeholder="Testimonial (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.quoteEn} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, quoteEn: value } : row))} multiline placeholder="Testimonial (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.imageUrl || ''} onChangeText={(value) => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, imageUrl: value } : row))} autoCapitalize="none" placeholder="Photo URL (optional)" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setTestimonials((current) => current.map((row) => row.id === item.id ? { ...row, active: row.active === false } : row))} style={{ backgroundColor: item.active === false ? '#7f2e35' : '#17633e', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.active === false ? 'Hidden' : 'Visible'}</Text></Pressable><Pressable onPress={() => setTestimonials((current) => current.filter((row) => row.id !== item.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setTestimonials((current) => [...current, { id: 'mobile-testimonial-' + Date.now(), quoteBn: '', quoteEn: '', nameBn: '', nameEn: '', roleBn: 'শিক্ষার্থী', roleEn: 'Student', active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Testimonial</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>FAQ Management</Text>
      {faqItems.map((item) => <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={item.questionBn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, questionBn: value } : row))} placeholder="Question (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.questionEn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, questionEn: value } : row))} placeholder="Question (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={item.answerBn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, answerBn: value } : row))} multiline placeholder="Answer (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <TextInput value={item.answerEn} onChangeText={(value) => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, answerEn: value } : row))} multiline placeholder="Answer (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setFaqItems((current) => current.map((row) => row.id === item.id ? { ...row, active: !row.active } : row))} style={{ backgroundColor: item.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => setFaqItems((current) => current.filter((row) => row.id !== item.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => setFaqItems((current) => [...current, { id: 'mobile-faq-' + Date.now(), questionBn: '', questionEn: '', answerBn: '', answerEn: '', order: current.length + 1, active: true }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add FAQ</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Course Category Management</Text>
      {categories.map((category) => <View key={category.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={category.nameBn} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, nameBn: value } : item))} placeholder="Category name (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.nameEn} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, nameEn: value } : item))} placeholder="Category name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.slug} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, slug: value } : item))} placeholder="Slug" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.badge} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, badge: value } : item))} placeholder="Badge" placeholderTextColor="#64748b" style={field} />
        <TextInput value={category.icon} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, icon: value } : item))} placeholder="Icon" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={category.colorFrom} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, colorFrom: value } : item))} placeholder="Start color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
          <TextInput value={category.colorTo} onChangeText={(value) => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, colorTo: value } : item))} placeholder="End color" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <Pressable onPress={() => setCategories((current) => current.map((item) => item.id === category.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: category.active ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{category.active ? 'Active' : 'Hidden'}</Text></Pressable>
          <Pressable onPress={() => setCategories((current) => current.filter((item) => item.id !== category.id))} style={{ backgroundColor: '#7f2e35', padding: 8, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setCategories((current) => [...current, { id: 'mobile-category-' + Date.now(), slug: 'new-category-' + current.length, nameBn: 'নতুন ক্যাটাগরি', nameEn: 'New Category', badge: 'NEW', icon: 'book-open', colorFrom: '#ff7900', colorTo: '#ffffff', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Course Category</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Navigation Menu Management</Text>
      {menus.map((menu, index) => <View key={menu.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={menu.labelBn} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, labelBn: value } : item))} placeholder="Menu label (Bangla)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={menu.labelEn} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, labelEn: value } : item))} placeholder="Menu label (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={menu.view} onChangeText={(value) => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, view: value } : item))} placeholder="Target view e.g. home, landing-english" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['primary', 'class', 'english'] as const).map((group) => <Pressable key={group} onPress={() => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, group } : item))} style={{ backgroundColor: menu.group === group ? '#c45a12' : '#ffead8', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{group}</Text></Pressable>)}
          <Pressable onPress={() => setMenus((current) => current.map((item) => item.id === menu.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: menu.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{menu.active ? 'Visible' : 'Hidden'}</Text></Pressable>
          <Pressable disabled={index === 0} onPress={() => setMenus((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: index === 0 ? 0.4 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↑</Text></Pressable>
          <Pressable disabled={index === menus.length - 1} onPress={() => setMenus((current) => { const next = [...current]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next; })} style={{ backgroundColor: '#ffead8', padding: 7, borderRadius: 7, opacity: index === menus.length - 1 ? 0.4 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>↓</Text></Pressable>
          <Pressable onPress={() => setMenus((current) => current.filter((item) => item.id !== menu.id))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
        </View>
      </View>)}
      <Pressable onPress={() => setMenus((current) => [...current, { id: 'mobile-menu-' + Date.now(), group: 'primary', view: 'home', labelBn: 'নতুন মেনু', labelEn: 'New Menu', active: true, order: current.length + 1 }])} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Navigation Menu</Text></Pressable>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Landing Page Content</Text>
      {landingPages.map(([key, label]) => {
        const item = landingCopy[key] || { titleBn: '', titleEn: '', descriptionBn: '', descriptionEn: '' };
        const patch = (value: Partial<typeof item>) => setLandingCopy((current) => ({ ...current, [key]: { ...item, ...value } }));
        return <View key={key + '-copy'} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
          <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{label} page content</Text>
          <TextInput value={item.titleBn} onChangeText={(value) => patch({ titleBn: value })} placeholder="Page title (Bangla)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.titleEn} onChangeText={(value) => patch({ titleEn: value })} placeholder="Page title (English)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.descriptionBn} onChangeText={(value) => patch({ descriptionBn: value })} multiline placeholder="Page description (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
          <TextInput value={item.descriptionEn} onChangeText={(value) => patch({ descriptionEn: value })} multiline placeholder="Page description (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        </View>;
      })}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Landing Page SEO</Text>
      {landingPages.map(([key, label]) => {
        const item = landingSeo[key] || { title: '', description: '', canonicalUrl: '', ogImageUrl: '', robots: 'index, follow' as const };
        const patch = (value: Partial<typeof item>) => setLandingSeo((current) => ({ ...current, [key]: { ...item, ...value } }));
        return <View key={key} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
          <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{label}</Text>
          <TextInput value={item.title} onChangeText={(value) => patch({ title: value })} placeholder={label + ' SEO title'} placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.description} onChangeText={(value) => patch({ description: value })} multiline placeholder="Meta description" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
          <TextInput value={item.canonicalUrl} onChangeText={(value) => patch({ canonicalUrl: value })} autoCapitalize="none" placeholder="Canonical URL (optional)" placeholderTextColor="#64748b" style={field} />
          <TextInput value={item.ogImageUrl} onChangeText={(value) => patch({ ogImageUrl: value })} autoCapitalize="none" placeholder="Open Graph image URL (optional)" placeholderTextColor="#64748b" style={field} />
          <Pressable onPress={() => patch({ robots: item.robots === 'index, follow' ? 'noindex, nofollow' : 'index, follow' })} style={{ backgroundColor: item.robots === 'index, follow' ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{item.robots}</Text></Pressable>
        </View>;
      })}
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Homepage Section Visibility</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {homepageSections.map((key) => <Pressable key={key} onPress={() => setSectionVisibility((current) => ({ ...current, [key]: !(current[key] ?? true) }))} style={{ backgroundColor: (sectionVisibility[key] ?? true) ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{key}: {(sectionVisibility[key] ?? true) ? 'Visible' : 'Hidden'}</Text></Pressable>)}
      </View>
      <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Teacher Profile Management</Text>
      {teacherProfiles.map((teacher) => <View key={teacher.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <TextInput value={teacher.name} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, name: value } : item))} placeholder="Teacher name (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.nameBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, nameBn: value } : item))} placeholder="শিক্ষকের নাম (বাংলা)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.title || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, title: value } : item))} placeholder="Professional title" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.titleBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, titleBn: value } : item))} placeholder="পদবি (বাংলা)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.specialty || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, specialty: value } : item))} placeholder="Specialty" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.specialtyBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, specialtyBn: value } : item))} placeholder="বিশেষ দক্ষতা" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.bioBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, bioBn: value } : item))} multiline placeholder="Bio (Bangla)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        <TextInput value={teacher.bioEn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, bioEn: value } : item))} multiline placeholder="Bio (English)" placeholderTextColor="#64748b" style={[field, { minHeight: 50, textAlignVertical: 'top' }]} />
        <TextInput value={teacher.qualifications || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, qualifications: value } : item))} placeholder="Qualifications" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.experienceYears || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, experienceYears: value } : item))} placeholder="Experience years" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.subjects || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, subjects: value } : item))} placeholder="Subjects (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.subjectsBn || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, subjectsBn: value } : item))} placeholder="বিষয়সমূহ" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.email || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, email: value } : item))} placeholder="Email" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.phone || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, phone: value } : item))} placeholder="Phone" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacher.location || ''} onChangeText={(value) => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, location: value } : item))} placeholder="Location" placeholderTextColor="#64748b" style={field} />
        <TextInput value={teacherImages[teacher.id] ?? teacher.imageUrl} onChangeText={(value) => setTeacherImages((current) => ({ ...current, [teacher.id]: value }))} autoCapitalize="none" placeholder="Teacher image URL" placeholderTextColor="#64748b" style={field} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Pressable onPress={() => setTeacherProfiles((current) => current.map((item) => item.id === teacher.id ? { ...item, active: !item.active } : item))} style={{ backgroundColor: teacher.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{teacher.active ? 'Visible' : 'Hidden'}</Text></Pressable><Pressable onPress={() => { setTeacherProfiles((current) => current.filter((item) => item.id !== teacher.id)); setTeacherImages((current) => { const next = { ...current }; delete next[teacher.id]; return next; }); }} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable></View>
      </View>)}
      <Pressable onPress={() => { const id = 'mobile-teacher-' + Date.now(); setTeacherProfiles((current) => [...current, { id, name: '', nameBn: '', title: '', specialty: '', imageUrl: '', active: true }]); setTeacherImages((current) => ({ ...current, [id]: '' })); }} style={{ backgroundColor: '#e66d0b', padding: 9, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>+ Add Teacher Profile</Text></Pressable>
      <Pressable disabled={saving} onPress={() => void save()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: saving ? 0.5 : 1 }}>
        <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Homepage CMS সংরক্ষণ করুন'}</Text>
      </Pressable>
    </View>
  );
}
