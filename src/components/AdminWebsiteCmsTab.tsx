import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Building2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Palette,
  Plus,
  Save,
  Search,
  ExternalLink,
  Sparkles,
  Trash2,
  X,
  Users,
  Star,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  Languages,
  Megaphone,
  MousePointerClick,
} from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import type {
  CampusItem,
  CarouselAnimationType,
  HeroSliderItem,
  HeroSlideElement,
  HeroSlideElementType,
  LandingPageSeo,
  NavigationMenuItem,
  AppView,
  SiteSettings,
  SunriseScene,
  TeacherProfile,
  TestimonialItem,
} from '../types/lms';
import {
  COURSE_CATEGORIES,
  isSafeImageSrc,
  isSafeExternalHttpUrl,
  normalizeHexColor,
  reorderCarouselSlides,
  resolveCdnImageUrl,
} from '../utils/lmsLogic';
import { ImagePickerField } from './ImagePickerField';
import { AdminCarouselStudio } from './AdminCarouselStudio';
import { AdminVisualEffectsStudio } from './AdminVisualEffectsStudio';
import { LegalPagesManager } from './LegalPagesManager';
import { getSunriseMotionConfig } from '../utils/sunrise';
import { confirmAction } from '../utils/confirmDialog';
import { usePortalTheme } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface AdminWebsiteCmsTabProps {
  draft: SiteSettings;
  published: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  mode: 'cms' | 'colors';
  onSaveSettings: (override?: Partial<SiteSettings>) => Promise<boolean>;
  saving: boolean;
  lang: AppLanguage;
}

type CmsSubTab = 'auth_pages' | 'homepage' | 'footer_content' | 'footer_contact' | 'footer_social' | 'developer_info' | 'header_settings' | 'header_announcement' | 'header_cta' | 'sunrise' | 'carousel' | 'photo_story' | 'hero' | 'branches' | 'classroom_programmes' | 'notices' | 'faculty' | 'testimonials' | 'faq' | 'storefront' | 'landing_pages' | 'legal_pages' | 'seo_security' | 'loading_screen';

const DEFAULT_NAVIGATION_MENU: NavigationMenuItem[] = [
  { id: 'nav-store', group: 'primary', view: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Store', active: true, order: 1 },
  { id: 'nav-live', group: 'primary', view: 'live-classes', labelBn: 'লাইভ ক্লাস', labelEn: 'Live Classes', active: true, order: 2 },
  { id: 'nav-certificate', group: 'primary', view: 'verify-cert', labelBn: 'সার্টিফিকেট যাচাই', labelEn: 'Certificates', active: true, order: 3 },
  { id: 'nav-teachers', group: 'primary', view: 'landing-teachers', labelBn: 'শিক্ষকমণ্ডলী', labelEn: 'Our Teachers', active: true, order: 4 },
  { id: 'nav-activities', group: 'primary', view: 'activities', labelBn: 'কার্যক্রম ও অর্জন', labelEn: 'Activities & Gallery', active: true, order: 5 },
  { id: 'nav-class', group: 'class', view: 'landing-class', labelBn: 'ক্লাস ৫–১২', labelEn: 'Class 5–12 Academic', active: true, order: 1 },
  { id: 'nav-ssc', group: 'class', view: 'landing-ssc', labelBn: 'এসএসসি ব্যাচ', labelEn: 'SSC Batches', active: true, order: 2 },
  { id: 'nav-hsc', group: 'class', view: 'landing-hsc', labelBn: 'এইচএসসি ব্যাচ', labelEn: 'HSC Batches', active: true, order: 3 },
  { id: 'nav-english', group: 'english', view: 'landing-english', labelBn: 'ইংরেজি অনলাইন ও অফলাইন', labelEn: 'English Online/Offline', active: true, order: 1 },
  { id: 'nav-skills', group: 'english', view: 'landing-skills', labelBn: 'স্কিলস ও IELTS', labelEn: 'Skills & IELTS', active: true, order: 2 },
  { id: 'nav-free', group: 'english', view: 'landing-free', labelBn: 'ফ্রি কোর্স', labelEn: 'Free Courses', active: true, order: 3 },
];

const THEME_PRESETS: Array<{
  label: string;
  colors: Partial<NonNullable<SiteSettings['themeColors']>>;
}> = [
  {
    label: 'Emerald Starlight',
    colors: {
      primaryAccent: '#1CAB55',
      bannerFrom: '#064E3B',
      bannerVia: '#047857',
      heroGlowColor: '#DC2626',
      pageBg: '#000000',
      centersGlow: '#10B981',
      catalogGlow: '#059669',
      onlineAccent: '#38BDF8',
      offlineAccent: '#38BDF8',
      spotlightColor: '#1CAB55',
    },
  },
  {
    label: 'Royal Indigo Studio',
    colors: {
      primaryAccent: '#6366F1',
      bannerFrom: '#1E1B4B',
      bannerVia: '#312E81',
      heroGlowColor: '#8B5CF6',
      pageBg: '#000000',
      centersGlow: '#6366F1',
      catalogGlow: '#4F46E5',
      onlineAccent: '#60A5FA',
      offlineAccent: '#A78BFA',
      spotlightColor: '#6366F1',
    },
  },
  {
    label: 'Amber & Crimson Academy (Default)',
    colors: {
      primaryAccent: '#EA580C',
      bannerFrom: '#450A0A',
      bannerVia: '#991B1B',
      heroGlowColor: '#F59E0B',
      pageBg: '#000000',
      centersGlow: '#EF4444',
      catalogGlow: '#F97316',
      onlineAccent: '#FBBF24',
      offlineAccent: '#FB7185',
      spotlightColor: '#F97316',
    },
  },
];

export function AdminWebsiteCmsTab({
  draft,
  published,
  setDraft,
  mode,
  onSaveSettings,
  saving,
  lang,
}: AdminWebsiteCmsTabProps) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [cmsActionError, setCmsActionError] = useState('');
  const [cmsTab, setCmsTab] = useState<CmsSubTab>('carousel');
  const [homepageSubTab, setHomepageSubTab] = useState<'visibility' | 'order' | 'offline_highlights' | 'cards_crud' | 'custom_sections' | 'section_content'>('visibility');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [publishedSnapshot, setPublishedSnapshot] = useState(JSON.stringify(published));
  const [fontUploading, setFontUploading] = useState(false);
  const selectCmsTab = (next: CmsSubTab) => { setCmsTab(next); setMobileSidebarOpen(false); };
  useEffect(() => { setPublishedSnapshot(JSON.stringify(published)); }, [published]);
  useEffect(() => {
    const safeFamily = (value: string | undefined, fallback: string) => {
      const normalized = (value || fallback).trim().replace(/\s+/g, ' ');
      return /^[A-Za-z0-9][A-Za-z0-9 -]{0,59}$/.test(normalized) ? normalized : fallback;
    };
    const english = safeFamily(draft.themeColors?.englishFontFamily, 'Inter');
    const bengali = safeFamily(draft.themeColors?.bengaliFontFamily, 'Hind Siliguri');
    const families = [...new Set([english, bengali])];
    let link = document.getElementById('aec-admin-google-font-preview') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = 'aec-admin-google-font-preview';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?${families.map((family) => `family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700;800`).join('&')}&display=swap`;
    return () => { document.getElementById('aec-admin-google-font-preview')?.remove(); };
  }, [draft.themeColors?.englishFontFamily, draft.themeColors?.bengaliFontFamily]);
  useEffect(() => {
    const fonts = draft.themeColors?.uploadedFonts || [];
    const english = fonts.find((font) => font.id === draft.themeColors?.englishFontAssetId);
    const bengali = fonts.find((font) => font.id === draft.themeColors?.bengaliFontAssetId);
    const format = (font: NonNullable<typeof fonts>[number]) => font.format === 'woff2' ? 'woff2' : font.format === 'woff' ? 'woff' : font.format === 'otf' ? 'opentype' : 'truetype';
    let style = document.getElementById('aec-admin-uploaded-font-preview') as HTMLStyleElement | null;
    if (!style) { style = document.createElement('style'); style.id = 'aec-admin-uploaded-font-preview'; document.head.appendChild(style); }
    style.textContent = [english ? '@font-face{font-family:AECUploadedEnglish;src:url(' + JSON.stringify(english.url) + ') format(' + format(english) + ');font-weight:100 900;font-display:swap;}' : '', bengali ? '@font-face{font-family:AECUploadedBengali;src:url(' + JSON.stringify(bengali.url) + ') format(' + format(bengali) + ');font-weight:100 900;font-display:swap;}' : ''].join('');
    return () => { document.getElementById('aec-admin-uploaded-font-preview')?.remove(); };
  }, [draft.themeColors?.uploadedFonts, draft.themeColors?.englishFontAssetId, draft.themeColors?.bengaliFontAssetId]);
  const publishedState = JSON.parse(publishedSnapshot) as SiteSettings;
  const dirtyKeys = (Object.keys(draft) as Array<keyof SiteSettings>).filter((key) => JSON.stringify(draft[key]) !== JSON.stringify(publishedState[key]));
  const sectionFields: Record<string, Array<keyof SiteSettings>> = {
    loading_screen: ['brandName', 'brandTaglineBn', 'brandTaglineEn', 'logoUrl', 'loadingScreen'],
    header_settings: ['navigationMenus'],
    header_announcement: ['announcementText', 'announcementTextBn', 'announcementCta', 'announcementCtaBn', 'announcementActive', 'featuredCouponCode'],
    header_cta: ['floatingEnrollBn', 'floatingEnrollEn', 'floatingEnrollActive'],
    sunrise: ['sunriseScenes', 'activeSunriseSceneId', 'heroStarCount'],
    homepage: ['homeSectionVisibility', 'homeSectionVisibilityEdited', 'homeSectionOrder', 'customHomepageSections', 'offlineHighlights'],
    hero: ['heroHeadline', 'heroHeadlineBn', 'heroSubheadline', 'heroSubheadlineBn', 'heroExploreCtaBn', 'heroExploreCtaEn', 'heroTracks', 'statsCounters', 'admissionBanner', 'heroTypographyAnimation'],
    carousel: ['heroSliders', 'carouselSettings'],
    photo_story: ['photoStoryCarousel'],
    branches: ['campuses'],
    classroom_programmes: ['offlinePrograms'],
    notices: ['notices'],
    faculty: ['teachers'],
    testimonials: ['testimonials'],
    faq: ['faqItems'],
    storefront: ['storefrontSettings'],
    landing_pages: ['landingPageCopy', 'landingPageSeo'],
    legal_pages: ['legalPages'],
    footer_content: [],
    footer_contact: ['hotline', 'supportEmail'],
    footer_social: ['socialLinks'],
    developer_info: ['developerInfo'],
    auth_pages: ['authPageSettings', 'verificationSettings'],
    seo_security: ['seoMeta', 'securitySettings', 'verificationSettings'],
    colors: ['themeColors'],
  };
  const homepageCopyKeys = ['centerHeadingBn','centerHeadingEn','centerSubBn','centerSubEn','centerCtaBn','centerCtaEn','catalogHeadingBn','catalogHeadingEn','catalogSubBn','catalogSubEn','catalogExploreCtaBn','catalogExploreCtaEn','onlineHeadingBn','onlineHeadingEn','onlineSubBn','onlineSubEn','offlineHeadingBn','offlineHeadingEn','offlineSubBn','offlineSubEn','resourcesHeadingBn','resourcesHeadingEn','resourcesSubBn','resourcesSubEn','teachersHeadingBn','teachersHeadingEn','teachersSubBn','teachersSubEn','proofEyebrowBn','proofEyebrowEn','proofHeadingBn','proofHeadingEn','proofSubBn','proofSubEn','testimonialsHeadingBn','testimonialsHeadingEn','testimonialsSubBn','testimonialsSubEn','noticesHeadingBn','noticesHeadingEn','statsLearnersLabelBn','statsLearnersLabelEn','statsRatingLabelBn','statsRatingLabelEn','statsSuccessLabelBn','statsSuccessLabelEn','statsCampusLabelBn','statsCampusLabelEn','storeHeadingBn','storeHeadingEn','storeSubBn','storeSubEn','storeCtaBn','storeCtaEn'] as const;
  const footerCopyKeys = ['footerTaglineBn','footerTaglineEn','footerCopyrightBn','footerCopyrightEn'] as const;
  const isSectionCopyDirty = (keys: readonly (keyof NonNullable<SiteSettings['sectionCopy']>)[]) => keys.some((key) => draft.sectionCopy?.[key] !== publishedState.sectionCopy?.[key]);
  const dirtySections = (Object.keys(sectionFields) as CmsSubTab[]).filter((section) => sectionFields[section].some((key) => dirtyKeys.includes(key)));
  if (isSectionCopyDirty(homepageCopyKeys)) dirtySections.push('homepage');
  if (isSectionCopyDirty(footerCopyKeys)) dirtySections.push('footer_content');
  const hasUnsavedChanges = dirtyKeys.length > 0;
  const [lastPublishedAt, setLastPublishedAt] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [carouselSaving, setCarouselSaving] = useState(false);
  const [carouselNotice, setCarouselNotice] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    list: 'slides' | 'categories' | 'teachers' | 'testimonials';
    id: string;
  } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [homeSectionDragId, setHomeSectionDragId] = useState<string | null>(null);
  const [layerPreviewMode, setLayerPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedNavigationId, setSelectedNavigationId] = useState<string | null>(null);
  const [navigationPreviewLang, setNavigationPreviewLang] = useState<'en' | 'bn'>('bn');
  const [navigationPreviewDevice, setNavigationPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [navigationDragId, setNavigationDragId] = useState<string | null>(null);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [teacherEditorTab, setTeacherEditorTab] = useState<'basic' | 'expertise' | 'contact'>('basic');
  const [teacherEditorLanguage, setTeacherEditorLanguage] = useState<'en' | 'bn'>('en');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherEditorNotice, setTeacherEditorNotice] = useState<string | null>(null);
  const teacherTagOptions = ['IELTS', 'Spoken English', 'Academic', 'HSC', 'SSC', 'Grammar & Writing', 'Kids English', 'Admission', 'Job Preparation'];
  const updateTeacher = (id: string, patch: Partial<TeacherProfile>) => setDraft((current) => ({
    ...current,
    teachers: (current.teachers || []).map((teacher) => teacher.id === id ? { ...teacher, ...patch } : teacher),
  }));
  const splitTeacherTags = (value?: string) => (value || '').split(',').map((tag) => tag.trim()).filter(Boolean);
  const toggleTeacherTag = (id: string, field: 'specialty' | 'subjects', tag: string) => {
    const teacher = (draft.teachers || []).find((item) => item.id === id);
    if (!teacher) return;
    const current = splitTeacherTags(teacher[field]);
    updateTeacher(id, { [field]: (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]).join(', ') });
  };
  const normalizeTeacherName = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  const mergeDuplicateTeachers = async (name: string) => {
    const matches = (draft.teachers || []).filter((teacher) => normalizeTeacherName(teacher.name) === normalizeTeacherName(name));
    if (matches.length < 2) return;
    if (!(await confirmAction(`Merge ${matches.length} profiles named “${matches[0].name}”? Existing non-empty details will be preserved and specialties combined.`))) return;
    const [primary, ...duplicates] = matches;
    const merged = { ...primary } as TeacherProfile;
    const textFields = ['nameBn','title','titleBn','specialtyBn','bioBn','bioEn','qualifications','experienceYears','subjects','subjectsBn','email','phone','location','imageUrl'] as const;
    for (const duplicate of duplicates) {
      for (const field of textFields) {
        const incoming = duplicate[field];
        if ((!merged[field] || String(merged[field]).trim() === '') && incoming) (merged as any)[field] = incoming;
      }
      merged.specialty = [...new Set([...splitTeacherTags(merged.specialty), ...splitTeacherTags(duplicate.specialty)])].join(', ');
      merged.subjects = [...new Set([...splitTeacherTags(merged.subjects), ...splitTeacherTags(duplicate.subjects)])].join(', ');
      merged.studentsCount = Math.max(merged.studentsCount || 0, duplicate.studentsCount || 0);
      merged.rating = Math.max(merged.rating || 0, duplicate.rating || 0);
      merged.active = merged.active || duplicate.active;
    }
    setDraft((current) => ({ ...current, teachers: (current.teachers || []).filter((teacher) => !duplicates.some((item) => item.id === teacher.id)).map((teacher) => teacher.id === primary.id ? merged : teacher) }));
    setTeacherEditorNotice(`Merged ${matches.length} duplicate profiles into one mentor.`);
  };



  const reorderArrayByIds = <T extends { id: string }>(
    items: T[],
    sourceId: string,
    targetId: string
  ): T[] => {
    if (sourceId === targetId) return items;
    const fromIdx = items.findIndex((item) => item.id === sourceId);
    const toIdx = items.findIndex((item) => item.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return items;
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    return next;
  };

  const handleDropReorder = (
    list: 'slides' | 'categories' | 'teachers' | 'testimonials',
    targetId: string
  ) => {
    if (!dragState || dragState.list !== list || dragState.id === targetId) {
      setDragState(null);
      setDragOverKey(null);
      return;
    }
    const sourceId = dragState.id;
    setDragState(null);
    setDragOverKey(null);

    if (list === 'slides') {
      setDraft((prev) => {
        const ordered = [...(prev.heroSliders || [])].sort((a, b) => a.order - b.order);
        const reordered = reorderArrayByIds(ordered, sourceId, targetId).map((s, idx) => ({
          ...s,
          order: idx + 1,
        }));
        return { ...prev, heroSliders: reordered };
      });
    } else if (list === 'categories') {
      setDraft((prev) => {
        const ordered = [...(prev.categories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
        const reordered = reorderArrayByIds(ordered, sourceId, targetId).map((c, idx) => ({
          ...c,
          order: idx + 1,
        }));
        return { ...prev, categories: reordered };
      });
    } else if (list === 'teachers') {
      setDraft((prev) => ({
        ...prev,
        teachers: reorderArrayByIds(prev.teachers || [], sourceId, targetId),
      }));
    } else if (list === 'testimonials') {
      setDraft((prev) => ({
        ...prev,
        testimonials: reorderArrayByIds(prev.testimonials || [], sourceId, targetId),
      }));
    }
  };

  const slides = [...(draft.heroSliders || [])].sort((a, b) => a.order - b.order);
  const carouselCfg = {
    ...SEED_SITE_SETTINGS.carouselSettings,
    ...(draft.carouselSettings || {}),
    animationType: draft.carouselSettings?.animationType === 'slide' ? 'slide' as const : 'fade' as const,
    referenceLayoutVersion: 2,
    transitionDurationMs: Math.min(1600, Math.max(550, draft.carouselSettings?.transitionDurationMs ?? 900)),
  };
  const theme = {
    ...SEED_SITE_SETTINGS.themeColors!,
    ...(draft.themeColors || {}),
  };
  const handleFontFileUpload = async (file?: File) => {
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['woff2', 'woff', 'ttf', 'otf'].includes(extension || '')) { setCmsActionError('শুধু WOFF2, WOFF, TTF বা OTF ফন্ট ফাইল আপলোড করুন।'); return; }
    if (file.size > 5 * 1024 * 1024) { setCmsActionError('ফন্ট ফাইল সর্বোচ্চ 5 MB হতে পারবে।'); return; }
    setCmsActionError('');
    setFontUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('ফাইল পড়া যায়নি।'));
        reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
        reader.readAsDataURL(file);
      });
      const result = await apiClient.uploadFont({ dataUrl, filename: file.name });
      setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), uploadedFonts: [result.font, ...(prev.themeColors?.uploadedFonts || [])] } }));
    } catch (error) { setCmsActionError(error instanceof Error ? error.message : 'ফন্ট আপলোড করা যায়নি।'); }
    finally { setFontUploading(false); }
  };
  const handleFontDelete = async (font: NonNullable<typeof theme.uploadedFonts>[number]) => {
    if (!(await confirmAction('এই ফন্টটি Font Library থেকে মুছে ফেলবেন?'))) return;
    setCmsActionError('');
    try {
      await apiClient.deleteFont(font.url.split('/').pop() || '');
      setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), uploadedFonts: (prev.themeColors?.uploadedFonts || []).filter((item) => item.id !== font.id) } }));
    } catch (error) { setCmsActionError(error instanceof Error ? error.message : 'ফন্ট মুছতে সমস্যা হয়েছে।'); }
  };
  const seo = {
    ...SEED_SITE_SETTINGS.seoMeta!,
    ...(draft.seoMeta || {}),
  };
  const seoPublicOrigin = (() => {
    try {
      const candidate = new URL(seo.canonicalUrl || window.location.origin);
      return candidate.protocol === 'https:' ? candidate.origin : window.location.origin;
    } catch {
      return window.location.origin;
    }
  })();
  const sec = {
    ...SEED_SITE_SETTINGS.securitySettings!,
    ...(draft.securitySettings || {}),
  };
  const stats = {
    ...SEED_SITE_SETTINGS.statsCounters!,
    ...(draft.statsCounters || {}),
  };

  const admission = {
    ...SEED_SITE_SETTINGS.admissionBanner!,
    ...(draft.admissionBanner || {}),
  };
  const updateAdmission = (patch: Partial<NonNullable<SiteSettings['admissionBanner']>>) => setDraft((prev) => ({
    ...prev,
    admissionBanner: { ...SEED_SITE_SETTINGS.admissionBanner!, ...(prev.admissionBanner || {}), ...patch },
  }));

  const loadingConfig = {
    enabled: true,
    logoUrl: draft.logoUrl || '/aec-logo.png',
    animation: 'orbit' as const,
    textBn: 'লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...',
    textEn: 'Loading, please wait...',
    backgroundColor: '#050814',
    speedMs: 1400,
    ...(draft.loadingScreen || {}),
  };

  const sectionCopy = {
    ...SEED_SITE_SETTINGS.sectionCopy!,
    ...(draft.sectionCopy || {}),
  };

  const updateSlide = (id: string, patch: Partial<HeroSliderItem>) => {
    setDraft((prev) => ({
      ...prev,
      heroSliders: (prev.heroSliders || []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const addSlide = () => {
    const newSlide: HeroSliderItem = {
      id: `slide-${Date.now()}`,
      badgeBn: 'নতুন অফার / ব্যাচ',
      badgeEn: 'NEW COHORT OPEN',
      titleBn: 'নতুন লাইভ ব্যাচ ও স্মার্ট ক্যাম্পাস প্রোগ্রাম',
      titleEn: 'New Live Cohort & Smart Campus Program',
      subtitleBn: 'অভিজ্ঞ মেন্টরদের সাথে লাইভ ক্লাস, নোটস ও মক টেস্ট।',
      subtitleEn: 'Interactive live sessions, study sheets, and timed mock exams.',
      ctaBn: 'এখন দেখুন',
      ctaEn: 'Explore Now',
      linkUrl: '/?view=landing-english',
      // New slides start empty; choose uploaded assets from the Media Library.
      imageUrl: '',
      mobileImageUrl: '',
      targetCategory: 'IELTS',
      active: true,
      order: slides.length + 1,
    };
    setDraft((prev) => ({
      ...prev,
      heroSliders: [...(prev.heroSliders || []), newSlide],
    }));
  };

  const duplicateSlide = (id: string) => {
    setDraft((prev) => {
      const ordered = [...(prev.heroSliders || [])].sort((a, b) => a.order - b.order);
      const sourceIndex = ordered.findIndex((slide) => slide.id === id);
      if (sourceIndex < 0) return prev;
      const source = ordered[sourceIndex];
      const copy: HeroSliderItem = { ...source, id: `slide-copy-${Date.now()}`, active: true, order: source.order + 1 };
      const next = [...ordered.slice(0, sourceIndex + 1), copy, ...ordered.slice(sourceIndex + 1)].map((slide, index) => ({ ...slide, order: index + 1 }));
      return { ...prev, heroSliders: next };
    });
  };

  const removeSlide = async (id: string) => {
    if (!(await confirmAction('Delete this homepage slide? Remember to save the carousel after making changes.'))) return;
    setDraft((prev) => ({
      ...prev,
      heroSliders: (prev.heroSliders || [])
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, order: idx + 1 })),
    }));
  };

  const moveSlide = (id: string, dir: 'up' | 'down') => {
    setDraft((prev) => ({
      ...prev,
      heroSliders: reorderCarouselSlides(prev.heroSliders || [], id, dir),
    }));
  };



  if (mode === 'colors') {
    const sweepSpeed = Math.min(12, Math.max(1.2, Number(theme.cardLightSweepSpeedSeconds ?? 3.4)));
    const sweepBrightness = Math.min(100, Math.max(10, Number(theme.cardLightSweepBrightness ?? 82)));
    const sweepColor = normalizeHexColor(theme.cardLightSweepColor, '#FFFFFF');
    const sweepStyle = theme.cardLightSweepStyle || 'bright';
    const updateSweepSetting = (key: 'cardLightSweepSpeedSeconds' | 'cardLightSweepBrightness' | 'cardLightSweepColor' | 'cardLightSweepStyle', value: number | string) =>
      setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), [key]: value } }));
    const sweepPreviewStyle = {
      '--aec-card-sweep-speed': `${sweepSpeed}s`,
      '--aec-card-sweep-brightness': String(sweepBrightness / 100),
      '--aec-card-sweep-color': sweepColor,
      '--aec-card-sweep-width': sweepStyle === 'line' ? '18%' : sweepStyle === 'soft' ? '46%' : '34%',
      '--aec-card-sweep-blur': sweepStyle === 'line' ? '1px' : sweepStyle === 'soft' ? '9px' : '5px',
    } as React.CSSProperties;
    const colorKeys: Array<{ key: keyof typeof theme; label: string }> = [
      { key: 'primaryAccent', label: 'Primary Brand Accent' },
      { key: 'adminDashboardPrimaryColor', label: 'Admin Dashboard Primary (Orange)' },
      { key: 'adminDashboardAccentColor', label: 'Admin Dashboard Neon Accent' },
      { key: 'bannerFrom', label: 'Top Banner Start' },
      { key: 'bannerVia', label: 'Top Banner Mid' },
      { key: 'heroGlowColor', label: 'Hero Starlight Glow' },
      { key: 'centersBg', label: 'Campuses Card Background' },
      { key: 'centersGlow', label: 'Campuses Spotlight Glow' },
      { key: 'catalogBg', label: 'Course Catalog Surface' },
      { key: 'catalogGlow', label: 'Catalog Spotlight Glow' },
      { key: 'onlineSectionBg', label: 'Online Section Surface' },
      { key: 'onlineAccent', label: 'Online Section Accent' },
      { key: 'offlineSectionBg', label: 'Offline Section Surface' },
      { key: 'offlineAccent', label: 'Offline Section Accent' },
      { key: 'footerBg', label: 'Footer Background' },
      { key: 'navbarBg', label: 'Navbar Background' },
      { key: 'navbarText', label: 'Navbar Text Color' },
      { key: 'spotlightColor', label: 'Hover Spotlight Color' },
    ];

    return (
      <div className="space-y-6" data-testid="admin-colors-studio">
        <div className={`rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 ${panelCls}`}>
          <div>
            <h2 className="text-lg font-extrabold inline-flex items-center gap-2">
              <Palette className="w-5 h-5 text-amber-400" />
              <span>Theme Colors, Spotlight &amp; Motion Studio</span>
            </h2>
            <p className={`text-xs mt-1 ${mutedText}`}>
              Customize live cosmic gradients, spotlight hover glow, and section surface colors.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSaveSettings()}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Theme Settings'}</span>
          </button>
        </div>

        <div className={`rounded-2xl p-6 space-y-5 ${panelCls}`} data-testid="admin-font-library">
          <div>
            <h3 className="text-base font-extrabold">Website Font Library · নিজের ফন্ট ইনস্টল করুন</h3>
            <p className={`text-xs mt-1 ${mutedText}`}>নিজের font file আপলোড করুন। WOFF2, WOFF, TTF ও OTF সমর্থিত; সর্বোচ্চ 5 MB। একবার আপলোড হলে ফন্টটি ওয়েবসাইটের সার্ভারে সংরক্ষিত থাকবে।</p>
          </div>
          <label className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-4 ${subPanelCls}`}>
            <span className="text-sm font-bold">Upload font file</span>
            <input type="file" accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf" disabled={fontUploading} onChange={(event) => { void handleFontFileUpload(event.target.files?.[0]); event.currentTarget.value = ""; }} className="min-w-0 flex-1 text-xs" />
            <span className="text-xs text-orange-400">{fontUploading ? "Uploading..." : "Install Font"}</span>
          </label>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
              <h4 className="text-sm font-extrabold">English website font</h4>
              <select aria-label="Select uploaded English font" value={theme.englishFontAssetId || ""} onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), englishFontAssetId: e.target.value || undefined } }))} className={`w-full h-10 rounded-lg border px-3 text-sm ${inputCls}`}>
                <option value="">Use Google Fonts / default</option>
                {(theme.uploadedFonts || []).map((font) => <option key={font.id} value={font.id}>{font.name} ({font.format.toUpperCase()})</option>)}
              </select>
              <p className="text-xl font-bold" style={{ fontFamily: theme.englishFontAssetId ? "AECUploadedEnglish, Arial, sans-serif" : `"${theme.englishFontFamily || "Inter"}", Arial, sans-serif` }}>Master English with confidence</p>
              <label className="block text-xs font-semibold">Google Fonts fallback / family name<input value={theme.englishFontFamily || "Inter"} onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), englishFontFamily: e.target.value, englishFontAssetId: undefined } }))} maxLength={60} className={`mt-1 w-full h-9 rounded-lg border px-3 ${inputCls}`} /></label>
            </div>
            <div className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
              <h4 className="text-sm font-extrabold">বাংলা ওয়েবসাইট ফন্ট</h4>
              <select aria-label="Select uploaded Bengali font" value={theme.bengaliFontAssetId || ""} onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), bengaliFontAssetId: e.target.value || undefined } }))} className={`w-full h-10 rounded-lg border px-3 text-sm ${inputCls}`}>
                <option value="">Google Fonts / ডিফল্ট ব্যবহার করুন</option>
                {(theme.uploadedFonts || []).map((font) => <option key={font.id} value={font.id}>{font.name} ({font.format.toUpperCase()})</option>)}
              </select>
              <p lang="bn" className="text-xl font-bold" style={{ fontFamily: theme.bengaliFontAssetId ? "AECUploadedBengali, sans-serif" : `"${theme.bengaliFontFamily || "Hind Siliguri"}", sans-serif` }}>ইংরেজি শিখুন আনন্দের সাথে</p>
              <label className="block text-xs font-semibold">Google Fonts fallback / বাংলা ফন্টের নাম<input value={theme.bengaliFontFamily || "Hind Siliguri"} onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), bengaliFontFamily: e.target.value, bengaliFontAssetId: undefined } }))} maxLength={60} className={`mt-1 w-full h-9 rounded-lg border px-3 ${inputCls}`} /></label>
            </div>
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wide">Installed fonts · ইনস্টল করা ফন্ট</h4>
            {(theme.uploadedFonts || []).length === 0 ? <p className={`text-xs ${mutedText}`}>এখনো কোনো font file upload করা হয়নি।</p> : (theme.uploadedFonts || []).map((font) => <div key={font.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${subPanelCls}`}><div><p className="text-sm font-bold">{font.name}</p><p className={`text-[11px] ${mutedText}`}>{font.format.toUpperCase()} · {new Date(font.addedAtIso).toLocaleDateString()}</p></div><div className="flex items-center gap-2"><span className="text-[10px] text-emerald-400">{theme.englishFontAssetId === font.id || theme.bengaliFontAssetId === font.id ? "ACTIVE" : "INSTALLED"}</span><button type="button" onClick={() => void handleFontDelete(font)} disabled={theme.englishFontAssetId === font.id || theme.bengaliFontAssetId === font.id} className="rounded-lg border border-red-400/30 px-3 py-1.5 text-xs text-red-300 disabled:opacity-40">Delete</button></div></div>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={`text-[11px] ${mutedText}`}>ফন্ট Apply করে Save Theme Settings চাপুন। Publish Live করলে পুরো ওয়েবসাইটের heading, paragraph, button, menu, card ও form-এ নির্বাচিত ফন্ট ব্যবহার হবে।</p>
            <button type="button" onClick={() => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), englishFontFamily: "Inter", bengaliFontFamily: "Hind Siliguri", englishFontAssetId: undefined, bengaliFontAssetId: undefined } }))} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold">Restore defaults</button>
          </div>
        </div>

        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
            Quick Palette Presets
          </p>
          <div className="flex flex-wrap gap-2">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    themeColors: {
                      ...(prev.themeColors || theme),
                      ...preset.colors,
                    },
                  }))
                }
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${subPanelCls} hover:border-emerald-400/50`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {colorKeys.map(({ key, label }) => {
              const val = normalizeHexColor(String(theme[key] || '#1CAB55'), '#1CAB55');
              return (
                <div key={String(key)} className={`rounded-xl border p-3 text-xs ${subPanelCls}`}>
                  <label className="block font-semibold mb-2">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={val}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          themeColors: {
                            ...(prev.themeColors || theme),
                            [key]: e.target.value.toUpperCase(),
                          },
                        }))
                      }
                      className="w-9 h-9 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                    <input
                      value={val}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          themeColors: {
                            ...(prev.themeColors || theme),
                            [key]: e.target.value,
                          },
                        }))
                      }
                      className={`flex-1 h-9 px-2.5 rounded-lg border font-mono uppercase ${inputCls}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className={`rounded-xl border p-4 space-y-4 ${subPanelCls}`} data-testid="admin-dashboard-reference-settings">
            <div>
              <p className="text-xs font-extrabold">Admin Dashboard · Reference Graphics</p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>Use the AEC reference artwork for the Admin hero. The first image is shown as the campus/building on the right side of the welcome banner; the background image remains behind the full dashboard.</p>
            </div>
            <ImagePickerField
              label="Admin Dashboard Campus / Building Image"
              value={theme.adminDashboardCampusImage || theme.adminDashboardHeroImage || ''}
              onChange={(url) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), adminDashboardCampusImage: url } }))}
              isDark={isDark}
              folder="admin-dashboard"
              placeholder="Upload the AEC campus/building image shown on the right side of the Admin welcome banner"
            />
            <ImagePickerField
              label="Admin Dashboard Background / AEC Building Image"
              value={theme.adminDashboardBackgroundImage || ''}
              onChange={(url) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), adminDashboardBackgroundImage: url } }))}
              isDark={isDark}
              folder="admin-dashboard"
              placeholder="Upload the AEC building/dashboard background image"
            />
            <label className="block space-y-2">
              <span className="flex items-center justify-between gap-3 text-xs font-semibold"><span>Background overlay darkness</span><span className="font-mono text-orange-300">{Math.round((theme.adminDashboardOverlayOpacity ?? 0.72) * 100)}%</span></span>
              <input type="range" min="35" max="92" step="1" value={Math.round((theme.adminDashboardOverlayOpacity ?? 0.72) * 100)}
                onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), adminDashboardOverlayOpacity: Number(e.target.value) / 100 } }))}
                className="w-full accent-orange-500" />
            </label>
            <label className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${panelCls}`}>
              <span className="font-semibold text-xs">Dashboard animations and glow effects</span>
              <input type="checkbox" checked={theme.adminDashboardAnimationsEnabled !== false}
                onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), adminDashboardAnimationsEnabled: e.target.checked } }))}
                className="w-4 h-4 accent-orange-500" />
            </label>
          </div>

          <div className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`} data-testid="admin-homepage-star-count">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold">Homepage Starfield Density</p>
                <p className={`text-[11px] mt-1 ${mutedText}`}>Set the animated star count for the hero and the black sections below the slider.</p>
              </div>
              <span className="font-mono text-sm font-black text-amber-300 tabular-nums">
                {draft.heroStarCount ?? SEED_SITE_SETTINGS.heroStarCount ?? 90}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={300}
              step={5}
              value={Math.max(0, Math.min(300, draft.heroStarCount ?? SEED_SITE_SETTINGS.heroStarCount ?? 90))}
              onChange={(e) => setDraft((prev) => ({ ...prev, heroStarCount: Number(e.target.value) }))}
              aria-label="Homepage starfield count"
              className="w-full accent-orange-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>Off (0)</span>
              <span>Dense (300)</span>
            </div>
          </div>

          <div className={`rounded-xl border p-4 space-y-4 ${subPanelCls}`} data-testid="admin-live-background-controls">
            <div>
              <p className="text-xs font-extrabold">Homepage Live Background Studio</p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>Choose a live dark background style and fine-tune its colors. The starfield and sunrise remain layered above it.</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {([
                { id: 'midnight', label: 'Midnight', start: '#020617', end: '#000000', glow: '#1D4ED8' },
                { id: 'aurora', label: 'Aurora', start: '#031B2B', end: '#020617', glow: '#0D9488' },
                { id: 'ocean', label: 'Deep Ocean', start: '#082F49', end: '#020617', glow: '#0284C7' },
                { id: 'violet', label: 'Violet Night', start: '#1E1045', end: '#050510', glow: '#8B5CF6' },
                { id: 'custom', label: 'Custom', start: theme.homepageBackgroundStart || '#020617', end: theme.homepageBackgroundEnd || '#000000', glow: theme.homepageBackgroundGlow || '#1D4ED8' },
              ] as const).map((preset) => {
                const active = (theme.homepageBackgroundPreset || 'midnight') === preset.id;
                return <button key={preset.id} type="button" aria-pressed={active}
                  onClick={() => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), homepageBackgroundPreset: preset.id, homepageBackgroundStart: preset.start, homepageBackgroundEnd: preset.end, homepageBackgroundGlow: preset.glow } }))}
                  className={`rounded-xl border p-3 text-left transition ${active ? 'border-orange-400 ring-1 ring-orange-400/40 bg-orange-500/10' : subPanelCls}`}>
                  <span className="block h-8 rounded-lg mb-2" style={{ background: `radial-gradient(circle at 50% 20%, ${preset.glow}, transparent 65%), linear-gradient(180deg, ${preset.start}, ${preset.end})` }} />
                  <span className="text-xs font-bold">{preset.label}</span>
                  {active && <span className="block mt-1 text-[10px] text-orange-300">ACTIVE</span>}
                </button>;
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {([
                { key: 'homepageBackgroundStart', label: 'Top background color', fallback: '#020617' },
                { key: 'homepageBackgroundEnd', label: 'Bottom background color', fallback: '#000000' },
                { key: 'homepageBackgroundGlow', label: 'Ambient glow color', fallback: '#1D4ED8' },
              ] as const).map((item) => {
                const value = normalizeHexColor(String(theme[item.key] || item.fallback), item.fallback);
                return <label key={item.key} className={`rounded-xl border p-3 text-xs font-semibold space-y-2 ${subPanelCls}`}>
                  <span>{item.label}</span>
                  <span className="flex items-center gap-2">
                    <input type="color" value={value} onChange={(event) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), homepageBackgroundPreset: 'custom', [item.key]: event.target.value.toUpperCase() } }))} className="h-9 w-10 bg-transparent" />
                    <span className="font-mono">{value}</span>
                  </span>
                </label>;
              })}
            </div>
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-extrabold disabled:opacity-50"><Save className="inline w-4 h-4 mr-1" />Save Live Background</button>
            </div>
          </div>

          <div className={`rounded-xl border p-4 space-y-4 ${subPanelCls}`} data-testid="admin-portal-glass-controls">
            <div>
              <p className="text-xs font-extrabold">All Portal Glass Controls</p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>Set the shared glass surface for Admin, Teacher, Student, Guardian and Branch Manager panels. Changes apply after saving.</p>
            </div>
            {([
              { key: 'portalGlassOpacity', label: 'Glass transparency', min: 18, max: 82, step: 1, value: Math.round((theme.portalGlassOpacity ?? 0.48) * 100), suffix: '%' },
              { key: 'portalGlassBlurPx', label: 'Background blur', min: 8, max: 36, step: 1, value: theme.portalGlassBlurPx ?? 20, suffix: 'px' },
              { key: 'portalGlassGlowIntensity', label: 'Glass border / light glow', min: 0, max: 100, step: 5, value: Math.round((theme.portalGlassGlowIntensity ?? 0.55) * 100), suffix: '%' },
              { key: 'portalGlassMotionIntensity', label: 'Hover motion intensity', min: 0, max: 100, step: 5, value: Math.round((theme.portalGlassMotionIntensity ?? 0.65) * 100), suffix: '%' },
            ] as const).map((control) => (
              <label key={control.key} className="block space-y-2">
                <span className="flex items-center justify-between gap-3 font-semibold"><span>{control.label}</span><span className="font-mono text-orange-300">{control.value}{control.suffix}</span></span>
                <input type="range" min={control.min} max={control.max} step={control.step} value={control.value}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), [control.key]: control.key === 'portalGlassOpacity' ? value / 100 : control.key === 'portalGlassBlurPx' ? value : value / 100 } }));
                  }} className="w-full accent-orange-500" />
              </label>
            ))}
            <label className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${panelCls}`}>
              <span className="font-semibold">Mouse-follow spotlight (desktop)</span>
              <input type="checkbox" checked={theme.portalGlassMouseFollowEnabled !== false}
                onChange={(e) => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), portalGlassMouseFollowEnabled: e.target.checked } }))}
                className="w-4 h-4 accent-orange-500" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/10 text-xs">
            {(
              [
                { key: 'spotlightEnabled', label: 'Cursor Spotlight Hover Glow' },
                { key: 'animationsEnabled', label: 'Cosmic Starfield & Motion' },
                { key: 'colorfulBorderEnabled', label: 'Colorful Card Borders' },
                { key: 'heroLightSweepEnabled', label: 'Top Hero Cards Light Sweep' },
                { key: 'classroomLightSweepEnabled', label: 'Cards Below Slider Light Sweep' },
                { key: 'cardHoverLiftEnabled', label: 'Lift Cards on Hover (Homepage)' },
                { key: 'sectionBorderGlowEnabled', label: 'Animated Border Glow (Homepage)' },
                { key: 'hoverScaleEnabled', label: 'Subtle Card Scale on Hover' },
                { key: 'specialOfferAnimationEnabled', label: 'Special Offer Banner Animation' },
              ] as const
            ).map((toggle) => (
              <label
                key={toggle.key}
                className={`flex items-center justify-between gap-2 p-3 rounded-xl border cursor-pointer ${subPanelCls}`}
              >
                <span className="font-semibold">{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={theme[toggle.key] !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      themeColors: {
                        ...(prev.themeColors || theme),
                        [toggle.key]: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>
            ))}
          </div>

          <section className={`rounded-2xl border p-5 space-y-4 ${subPanelCls}`} data-testid="admin-card-light-sweep-controls">
            <div>
              <h3 className="text-sm font-extrabold">Homepage Card Light Sweep</h3>
              <p className={`mt-1 text-xs ${mutedText}`}>Control the light pass on the six cards above the slider and the feature cards directly below it. Changes are saved with the Theme Settings button.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-2 text-xs font-semibold">
                <span className="flex items-center justify-between"><span>Light sweep speed</span><strong className="text-orange-400">{sweepSpeed.toFixed(1)}s</strong></span>
                <input aria-label="Card light sweep speed" type="range" min="1.2" max="12" step="0.2" value={sweepSpeed}
                  onChange={(event) => updateSweepSetting('cardLightSweepSpeedSeconds', Number(event.target.value))}
                  className="w-full accent-orange-500" />
                <span className={mutedText}>1.2s fast · 12s slow</span>
              </label>
              <label className="space-y-2 text-xs font-semibold">
                <span className="flex items-center justify-between"><span>Light brightness</span><strong className="text-orange-400">{sweepBrightness}%</strong></span>
                <input aria-label="Card light sweep brightness" type="range" min="10" max="100" step="1" value={sweepBrightness}
                  onChange={(event) => updateSweepSetting('cardLightSweepBrightness', Number(event.target.value))}
                  className="w-full accent-orange-500" />
                <span className={mutedText}>10% subtle · 100% bright</span>
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3 text-xs font-semibold">
                <span>Light color</span>
                <input aria-label="Card light sweep color" type="color" value={sweepColor}
                  onChange={(event) => updateSweepSetting('cardLightSweepColor', event.target.value.toUpperCase())}
                  className="h-9 w-12 cursor-pointer rounded bg-transparent" />
              </label>
              <label className="space-y-1 text-xs font-semibold">
                <span>Light effect style</span>
                <select aria-label="Card light sweep style" value={sweepStyle}
                  onChange={(event) => updateSweepSetting('cardLightSweepStyle', event.target.value)}
                  className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}>
                  <option value="soft">Soft glow</option>
                  <option value="bright">Bright sweep</option>
                  <option value="line">Thin light line</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
              <div className="mb-3 flex items-center justify-between gap-2"><span className="text-xs font-bold">Live preview</span><span className={`text-[10px] ${mutedText}`}>Illustrative card</span></div>
              <div className="aec-admin-light-sweep-preview relative mx-auto flex h-24 max-w-md items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br from-slate-800 to-slate-950 text-sm font-extrabold text-white shadow-xl"
                style={sweepPreviewStyle}>
                <span className="relative z-10">Alom’s English Center</span>
              </div>
              <p className={`mt-2 text-[10px] ${mutedText}`}>Preview follows your selected speed, brightness, color and style. Your device’s reduced-motion preference is respected on the public site.</p>
            </div>
          </section>
        </div>
        <AdminVisualEffectsStudio
          settings={draft.visualEffects}
          lang={lang}
          panelCls={panelCls}
          subPanelCls={subPanelCls}
          inputCls={inputCls}
          mutedText={mutedText}
          onChange={(patch) => setDraft((prev) => ({
            ...prev,
            visualEffects: { ...(prev.visualEffects || {}), ...patch },
          }))}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-website-cms">
      {cmsActionError && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300">{cmsActionError}</p>}
      <div className="mb-4 flex min-h-12 flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 px-3 py-2.5 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2"><button type="button" onClick={() => setMobileSidebarOpen(true)} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-bold xl:hidden" aria-label="Open settings menu">☰</button><span className="text-xs text-slate-400">Settings</span><span className="text-slate-500">/</span><span className="truncate text-xs font-extrabold">{cmsTab.replaceAll('_',' ').replace(/\b\w/g,s=>s.toUpperCase())}</span></div>
        <div className="flex items-center gap-3"><span className="hidden text-[10px] text-slate-400 sm:inline">{lastPublishedAt ? `Last published ${new Date(lastPublishedAt).toLocaleString()}` : 'Published settings'}</span><button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold">Preview Site <ExternalLink className="h-3.5 w-3.5"/></button></div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[245px_minmax(0,1fr)] gap-5 items-start">
        {mobileSidebarOpen && <button type="button" aria-label="Close settings menu" onClick={() => setMobileSidebarOpen(false)} className="fixed inset-0 z-40 bg-black/60 xl:hidden" />}
        <aside className={`rounded-2xl border p-3 xl:sticky xl:top-4 ${panelCls} ${mobileSidebarOpen ? "fixed inset-y-0 left-0 z-50 w-[min(88vw,320px)] overflow-y-auto shadow-2xl" : "hidden xl:block"}`}>
          <label className="relative mb-4 block"><Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedText}`} /><input value={settingsSearch} onChange={(event) => setSettingsSearch(event.target.value)} placeholder="Search settings..." className={`h-10 w-full rounded-xl border pl-9 pr-3 text-xs ${inputCls}`} /></label>
          {([
            { title: '1. Brand & Header', items: [{id:'loading_screen',label:'Logo & Loading Screen',keywords:'logo institute name brand tagline preloader loader duration লোগো নাম ব্র্যান্ড লোডিং',icon:<Sparkles className="h-4 w-4"/>},{id:'header_settings',label:'Header Navigation',keywords:'header navigation navbar menu links dropdown হেডার নেভিগেশন',icon:<Globe className="h-4 w-4"/>},{id:'header_announcement',label:'Header Announcement',keywords:'header top strip promo banner announcement notice হেডার ঘোষণা',icon:<Megaphone className="h-4 w-4"/>},{id:'header_cta',label:'Header Quick Enroll Button',keywords:'header floating quick enroll cta button ভর্তি হেডার বাটন',icon:<MousePointerClick className="h-4 w-4"/>},{id:'sunrise',label:'Sunrise Animation',keywords:'sun ambient sky সূর্যোদয় অ্যানিমেশন',icon:<Sparkles className="h-4 w-4"/>}]},
            { title: '2. Homepage & Media', items: [{id:'homepage',label:'Homepage Settings',keywords:'homepage settings section visibility order text content custom sections হোমপেজ সেটিংস',icon:<Globe className="h-4 w-4"/>},{id:'hero',label:'Hero, Banner & Stats',keywords:'students counter courses success rate announcement banner hero পরিসংখ্যান',icon:<ImageIcon className="h-4 w-4"/>},{id:'carousel',label:'Carousel & Sliders',keywords:'slide studio banner image autoplay transition slider স্লাইডার',icon:<ImageIcon className="h-4 w-4"/>},{id:'photo_story',label:'Photo Story Carousel',keywords:'campus events seminar classroom gallery ছবি গ্যালারি',icon:<ImageIcon className="h-4 w-4"/>}]},
            { title: '3. Separate Content Managers', items: [{id:'branches',label:'Branch Management',keywords:'branch campus location address branch image শাখা ক্যাম্পাস',icon:<Building2 className="h-4 w-4"/>},{id:'classroom_programmes',label:'Classroom Programme Cards',keywords:'classroom programme cards offline programmes class batch course শ্রেণি প্রোগ্রাম',icon:<GraduationCap className="h-4 w-4"/>},{id:'notices',label:'Notice Management',keywords:'notice announcement date branch নোটিশ ঘোষণা',icon:<Bell className="h-4 w-4"/>},{id:'faculty',label:'Faculty Mentor Profiles',keywords:'teacher mentor faculty profile expertise শিক্ষক মেন্টর',icon:<Users className="h-4 w-4"/>},{id:'testimonials',label:'Student & Parent Testimonials',keywords:'student parent review quote testimonial অভিমত রিভিউ',icon:<Star className="h-4 w-4"/>},{id:'faq',label:'FAQ Accordion Items',keywords:'faq questions answers accordion প্রশ্ন উত্তর',icon:<Eye className="h-4 w-4"/>}]},
            { title: '4. Pages & Footer', items: [{id:'storefront',label:'Book Store',keywords:'books delivery fee shop store বই ডেলিভারি',icon:<ImageIcon className="h-4 w-4"/>},{id:'landing_pages',label:'Landing Pages',keywords:'campaign hsc ielts admission urls ল্যান্ডিং পেজ',icon:<Globe className="h-4 w-4"/>},{id:'legal_pages',label:'Legal & Policy Pages',keywords:'privacy policy terms refund cookie about contact legal গোপনীয়তা নীতি শর্ত রিফান্ড',icon:<Globe className="h-4 w-4"/>},{id:'footer_content',label:'Footer Content',keywords:'footer tagline copyright description text ফুটার কপিরাইট',icon:<Globe className="h-4 w-4"/>},{id:'footer_contact',label:'Footer Contact Info',keywords:'footer contact hotline phone email address যোগাযোগ ফোন ইমেইল',icon:<Phone className="h-4 w-4"/>},{id:'footer_social',label:'Footer Social Links',keywords:'footer social facebook youtube instagram links সোশ্যাল',icon:<Globe className="h-4 w-4"/>},{id:'developer_info',label:'Developer Information',keywords:'developer credit attribution website portfolio developer তথ্য',icon:<Globe className="h-4 w-4"/>}]},
            { title: '5. Access & SEO', items: [{id:'auth_pages',label:'Login & Registration',keywords:'student signup login otp google sign in registration লগইন রেজিস্ট্রেশন',icon:<Globe className="h-4 w-4"/>},{id:'seo_security',label:'SEO, Pixels & Security',keywords:'meta title description facebook pixel analytics maintenance mode নিরাপত্তা',icon:<Globe className="h-4 w-4"/>}]},
          ] as const).map(group => { const query=settingsSearch.trim().toLocaleLowerCase(); const matches=group.items.filter(item=>`${item.label} ${item.keywords}`.toLocaleLowerCase().includes(query)); if(!matches.length)return null; const groupDirty=matches.filter(item=>dirtySections.includes(item.id as CmsSubTab)).length; return <section key={group.title} className="mb-4 last:mb-0"><h3 className={`mb-2 px-2 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider ${mutedText}`}><span>{group.title}</span>{groupDirty>0&&<span className="normal-case text-amber-400">{groupDirty} unsaved</span>}</h3><div className="space-y-1">{matches.map(item=><button key={item.id} type="button" onClick={()=>selectCmsTab(item.id as CmsSubTab)} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${cmsTab===item.id?'bg-orange-500/15 text-orange-500 ring-1 ring-orange-500/25':'hover:bg-white/5'}`}>{item.icon}<span className="min-w-0 flex-1">{item.label}</span>{dirtySections.includes(item.id as CmsSubTab)&&<span className="h-2 w-2 rounded-full bg-amber-400" title="Unsaved changes"/>}</button>)}</div></section>;})}
        </aside>
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">{cmsTab.replaceAll('_',' ').replace(/\b\w/g,s=>s.toUpperCase())}</h2><p className={`mt-1 text-xs ${mutedText}`}>Manage your website settings from one workspace.</p></div></div>
          {cmsTab === 'homepage' && (
            <nav aria-label="Homepage settings menu" className={`grid grid-cols-2 gap-2 rounded-2xl border p-3 sm:grid-cols-3 xl:grid-cols-5 ${panelCls}`}>
              {([
                ['visibility', 'Section Visibility', 'Show or hide homepage sections'],
                ['order', 'Section Order', 'Arrange homepage section order'],
                ['offline_highlights', 'Offline Highlights', 'Create, edit and remove offline learning cards'],
                ['cards_crud', 'Other Section Cards CRUD', 'Manage online benefits, study resources and hero cards'],
                ['custom_sections', 'Custom Sections', 'Create and manage custom blocks'],
                ['section_content', 'Section Text & Copy', 'Edit Bangla and English content'],
              ] as const).map(([key, label, description]) => (
                <button key={key} type="button" onClick={() => setHomepageSubTab(key)}
                  aria-pressed={homepageSubTab === key}
                  className={`min-w-0 rounded-xl border px-3 py-3 text-left transition-colors ${homepageSubTab === key ? 'border-orange-400 bg-orange-500/15 text-orange-300 shadow-lg shadow-orange-950/20' : 'border-white/10 hover:border-orange-400/40 hover:bg-white/5'}`}>
                  <span className="block text-xs font-extrabold">{label}</span>
                  <span className={`mt-1 block text-[10px] leading-4 ${mutedText}`}>{description}</span>
                </button>
              ))}
            </nav>
          )}
          {hasUnsavedChanges&&<div className={`sticky top-0 z-50 -mx-4 -mt-4 mb-5 flex flex-wrap items-center justify-between gap-3 border-x-0 border-t-0 border-b border-amber-400/30 bg-[#241507] px-4 py-3 text-white shadow-xl sm:-mx-6 sm:-mt-6 sm:px-6`}><div><p className="text-xs font-extrabold text-amber-300">Unsaved changes</p><p className="text-[11px] opacity-75">{dirtySections.length} section(s) have unsaved changes.</p></div><div className="flex items-center gap-2"><button type="button" onClick={()=>setDraft(publishedState)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold">Discard</button><button type="button" disabled={saving} onClick={async()=>{const patch = Object.fromEntries(dirtyKeys.map((key) => [key, draft[key]])) as Partial<SiteSettings>;const saved=await onSaveSettings(patch);if(saved){setPublishedSnapshot(JSON.stringify(draft));setLastPublishedAt(new Date().toISOString());}}} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{saving?'Publishing…':'Publish Live'}</button></div></div>}
          {lastPublishedAt&&<p className={`text-[10px] ${mutedText}`}>Last published {new Date(lastPublishedAt).toLocaleString()}</p>}

      {cmsTab === 'loading_screen' && (
        <section className={`rounded-2xl p-4 sm:p-6 space-y-5 ${panelCls}`} data-testid="admin-loading-screen-settings">
          <div>
            <h2 className="text-lg font-extrabold">Branded Loading Screen</h2>
            <p className={`mt-1 text-xs ${mutedText}`}>Control the shared loading animation used during app startup and API requests across the website and dashboards.</p>
          </div>
          <label className="flex items-center gap-3 text-sm font-bold">
            <input type="checkbox" checked={loadingConfig.enabled} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, enabled: e.target.checked } }))} className="h-4 w-4 accent-emerald-500" />
            Enable branded loading screen
          </label>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-4">
              <ImagePickerField label="Animated Loading Logo" value={loadingConfig.logoUrl} onChange={(logoUrl) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, logoUrl } }))} isDark={isDark} compactIconMode folder="branding" />
              <label className="block space-y-1.5 text-xs font-semibold">
                <span>Animation style</span>
                <select value={loadingConfig.animation} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, animation: e.target.value as 'orbit' | 'pulse' | 'ring' } }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`}>
                  <option value="orbit">Orbit — rotating light ring</option>
                  <option value="pulse">Pulse — breathing logo</option>
                  <option value="ring">Rotating Ring — dual ring</option>
                </select>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5 text-xs font-semibold"><span>বাংলা Loading Text</span><input value={loadingConfig.textBn} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, textBn: e.target.value } }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} /></label>
                <label className="block space-y-1.5 text-xs font-semibold"><span>English Loading Text</span><input value={loadingConfig.textEn} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, textEn: e.target.value } }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} /></label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5 text-xs font-semibold"><span>Background color</span><div className={`flex items-center gap-2 rounded-lg border p-2 ${subPanelCls}`}><input type="color" value={loadingConfig.backgroundColor} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, backgroundColor: e.target.value } }))} className="w-10 h-9 bg-transparent" /><span className="font-mono">{loadingConfig.backgroundColor}</span></div></label>
                <label className="block space-y-1.5 text-xs font-semibold"><span>Preloader duration: {(loadingConfig.speedMs / 1000).toFixed(1)}s</span><input type="range" min="400" max="2500" step="100" value={loadingConfig.speedMs} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, speedMs: Number(e.target.value) } }))} className="w-full accent-emerald-500" /></label>
              </div>
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-50"><Save className="inline w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save Loading Screen Settings'}</button>
            </div>
            <div className="min-h-64 rounded-2xl border border-white/10 flex flex-col items-center justify-center gap-4 p-6 text-center" style={{ backgroundColor: loadingConfig.backgroundColor }}>
              <div className={`aec-loader-preview aec-loader-${loadingConfig.animation}`} style={{ '--aec-loader-speed': `${loadingConfig.speedMs}ms` } as React.CSSProperties}>
                <img src={loadingConfig.logoUrl || '/aec-logo.png'} alt="AEC loading logo preview" />
                <span />
              </div>
              <p className="text-sm font-semibold text-white">{lang === 'bn' ? loadingConfig.textBn : loadingConfig.textEn}</p>
              <span className="text-[10px] uppercase tracking-[.25em] text-white/45">Live Preview · AEC</span>
            </div>
          </div>
          <p className={`text-[11px] ${mutedText}`}>The loader is delayed briefly to avoid flicker on fast requests. Reduced-motion preferences are respected.</p>
        </section>
      )}

      {cmsTab === 'auth_pages' && (() => {
        const auth: NonNullable<SiteSettings['authPageSettings']> = draft.authPageSettings || {
          registrationEnabled: true, loginEnabled: true,
          welcomeTitleBn: 'ইংরেজি শেখা হোক আনন্দে!', welcomeTitleEn: 'Learn English. Unlock your world.',
          welcomeTextBn: 'IELTS, Spoken English ও একাডেমিক ইংরেজি—সব এক জায়গায়।',
          welcomeTextEn: 'Expert-led courses, live classes and practice in one place.',
          backgroundColor: '#071b31', accentColor: '#f97316', promoPanelEnabled: true,
          promoImageUrl: '', promoImagePosition: 'cover',
          socialLogin: { googleEnabled: false, facebookEnabled: false },
        };
        const updateAuth = (patch: Partial<typeof auth>) => setDraft(prev => ({ ...prev, authPageSettings: { ...auth, ...patch } }));
        return (
          <section className={`rounded-2xl p-4 sm:p-6 space-y-5 ${panelCls}`} data-testid="admin-auth-page-settings">
            <div><h2 className="text-lg font-extrabold">Login & Registration Page Controls</h2><p className={`mt-1 text-xs ${mutedText}`}>Manage authentication page availability, bilingual welcome copy and visual colors. Changes are shared by desktop and mobile layouts.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`flex items-center justify-between rounded-xl border p-3 ${subPanelCls}`}><span className="text-sm font-bold">Allow Login</span><input type="checkbox" checked={auth.loginEnabled} onChange={e=>updateAuth({loginEnabled:e.target.checked})} /></label>
              <label className={`flex items-center justify-between rounded-xl border p-3 ${subPanelCls}`}><span className="text-sm font-bold">Allow Student Registration</span><input type="checkbox" checked={auth.registrationEnabled} onChange={e=>updateAuth({registrationEnabled:e.target.checked})} /></label>
              <label className={`flex items-center justify-between rounded-xl border p-3 ${subPanelCls}`}><span className="text-sm font-bold">Show Welcome / Promo Panel</span><input type="checkbox" checked={auth.promoPanelEnabled} onChange={e=>updateAuth({promoPanelEnabled:e.target.checked})} /></label>
            </div>
            <div className={`rounded-2xl border p-4 space-y-3 ${subPanelCls}`}>
              <div><h3 className="text-sm font-extrabold">Social Login Providers</h3><p className={`mt-1 text-xs ${mutedText}`}>Enable Google or Facebook sign-in. Provider credentials must be added to the server environment before the buttons become available.</p></div>
              <label className="flex items-center justify-between gap-3 text-sm font-bold"><span>Allow Continue with Google</span><input type="checkbox" checked={auth.socialLogin?.googleEnabled === true} onChange={e=>updateAuth({socialLogin:{googleEnabled:e.target.checked,facebookEnabled:auth.socialLogin?.facebookEnabled === true}})} /></label>
              <label className="flex items-center justify-between gap-3 text-sm font-bold"><span>Allow Continue with Facebook</span><input type="checkbox" checked={auth.socialLogin?.facebookEnabled === true} onChange={e=>updateAuth({socialLogin:{googleEnabled:auth.socialLogin?.googleEnabled === true,facebookEnabled:e.target.checked}})} /></label>
              <p className={`text-[11px] ${mutedText}`}>Required server variables: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, FACEBOOK_APP_ID and FACEBOOK_APP_SECRET.</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <ImagePickerField label="Large Login / Registration Side Image" value={auth.promoImageUrl || ''} onChange={(promoImageUrl) => updateAuth({ promoImageUrl })} isDark={isDark} folder="auth-pages" />
              <label className="block space-y-1 text-xs font-semibold">Image fit
                <select value={auth.promoImagePosition || 'cover'} onChange={e=>updateAuth({promoImagePosition:e.target.value as 'cover'|'contain'})} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`}>
                  <option value="cover">Cover — fill the panel</option><option value="contain">Contain — show full image</option>
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-semibold">Welcome title (বাংলা)<input value={auth.welcomeTitleBn} onChange={e=>updateAuth({welcomeTitleBn:e.target.value})} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} /></label>
              <label className="block space-y-1 text-xs font-semibold">Welcome title (English)<input value={auth.welcomeTitleEn} onChange={e=>updateAuth({welcomeTitleEn:e.target.value})} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} /></label>
              <label className="block space-y-1 text-xs font-semibold">Welcome text (বাংলা)<textarea value={auth.welcomeTextBn} onChange={e=>updateAuth({welcomeTextBn:e.target.value})} className={`w-full min-h-24 rounded-lg border p-3 ${inputCls}`} /></label>
              <label className="block space-y-1 text-xs font-semibold">Welcome text (English)<textarea value={auth.welcomeTextEn} onChange={e=>updateAuth({welcomeTextEn:e.target.value})} className={`w-full min-h-24 rounded-lg border p-3 ${inputCls}`} /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-semibold">Page background color<div className={`flex items-center gap-2 rounded-lg border p-2 ${subPanelCls}`}><input type="color" value={auth.backgroundColor} onChange={e=>updateAuth({backgroundColor:e.target.value})}/><span className="font-mono">{auth.backgroundColor}</span></div></label>
              <label className="block space-y-1 text-xs font-semibold">Accent color<div className={`flex items-center gap-2 rounded-lg border p-2 ${subPanelCls}`}><input type="color" value={auth.accentColor} onChange={e=>updateAuth({accentColor:e.target.value})}/><span className="font-mono">{auth.accentColor}</span></div></label>
            </div>
            <button type="button" disabled={saving} onClick={()=>void onSaveSettings()} className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-extrabold disabled:opacity-50"><Save className="inline w-4 h-4 mr-1"/>{saving?'Saving...':'Save Login & Registration Settings'}</button>
          </section>
        );
      })()}

      {cmsTab === 'homepage' && homepageSubTab === 'visibility' && (
        <div className="space-y-5" data-testid="admin-homepage-section-manager">
          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-base font-extrabold">Homepage Section Visibility</h3>
            <p className={`text-xs ${mutedText}`}>Turn homepage sections on or off without deleting their content. Hidden sections can be enabled again at any time.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                ['learning-path', 'Hero Learning Cards'],
                ['hero-slider', 'Hero Promotional Slider'],
                ['branches', 'Offline Branches & Programs'],
                ['catalog', 'Course Catalog'],
                ['online', 'Online Learning Benefits'],
                ['offline', 'Offline Campus Experience'],
                ['resources', 'Study Resources'],
                ['teachers', 'Faculty & Teachers'],
                ['stats', 'Impact Statistics'],
                ['testimonials', 'Student Testimonials'],
                ['photoStoryCarousel', 'Story Carousel'],
                ['notices', 'Notice Board'],
                ['admission', 'Admission Banner'],
                ['app-showcase', 'Mobile App Showcase'],
                ['store', 'Book Store Landing CTA'],
                ['footer', 'Website Footer'],
              ] as const).map(([key, label]) => {
                const visible = key === 'catalog'
                  ? !draft.homeSectionVisibilityEdited?.includes(key) || draft.homeSectionVisibility?.[key] !== false
                  : draft.homeSectionVisibility?.[key] !== false;
                return (
                  <label key={key} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${subPanelCls}`}>
                    <span className="font-semibold">{label}</span>
                    <span className="inline-flex items-center gap-2">
                      <span className={visible ? 'text-orange-400' : 'text-slate-400'}>{visible ? 'Visible' : 'Hidden'}</span>
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => setDraft((prev) => ({
                          ...prev,
                          homeSectionVisibility: { ...(prev.homeSectionVisibility || {}), [key]: e.target.checked },
                          homeSectionVisibilityEdited: Array.from(new Set([...(prev.homeSectionVisibilityEdited || []), key])),
                        }))}
                        className="w-4 h-4 accent-orange-500"
                      />
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end pt-2">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Homepage Visibility'}</span>
              </button>
            </div>
          </div>
        </div>
      )}


      {cmsTab === 'homepage' && homepageSubTab === 'order' && (
          
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-homepage-section-order">
            <div>
              <h3 className="text-base font-extrabold">Homepage Section Order</h3>
              <p className={`text-xs mt-1 ${mutedText}`}>Drag and drop the existing sections to change their order below the current hero slider. The slider itself stays in place.</p>
            </div>
            {(() => {
              const sectionItems = [
                ['branches', 'Offline Branches & Programs'], ['catalog', 'Course Catalog'],
                ['online', 'Online Learning Benefits'], ['offline', 'Offline Campus Experience'],
                ['resources', 'Study Resources'], ['teachers', 'Faculty & Teachers'],
                ['stats', 'Impact Statistics'], ['testimonials', 'Student Testimonials'],
                ['photoStoryCarousel', 'Story Carousel'], ['notices', 'Notice Board'], ['faq', 'Frequently Asked Questions'], ['admission', 'Admission Banner'],
                ['app-showcase', 'Mobile App Showcase'], ['store', 'Book Store Landing CTA'], ['footer', 'Website Footer'],
              ] as const;
              const customItems = (draft.customHomepageSections || []).map((section) => [`custom:${section.id}`, `Custom: ${section.titleEn || section.titleBn || section.id}`] as const);
              const allSectionItems = [...sectionItems, ...customItems];
              const currentOrder: string[] = [];
              (draft.homeSectionOrder || sectionItems.map(([key]) => key)).forEach((key) => {
                if (allSectionItems.some(([id]) => id === key) && !currentOrder.includes(key)) currentOrder.push(key);
              });
              allSectionItems.forEach(([key]) => { if (!currentOrder.includes(key)) currentOrder.push(key); });
              const applySectionOrder = (next: string[]) => {
                setDraft((prev) => ({ ...prev, homeSectionOrder: next }));
              };
              const reorderSections = (targetId: string) => {
                if (!homeSectionDragId || homeSectionDragId === targetId) return;
                const next = [...currentOrder];
                const from = next.indexOf(homeSectionDragId);
                const to = next.indexOf(targetId);
                if (from < 0 || to < 0) return;
                const [moved] = next.splice(from, 1);
                next.splice(to, 0, moved);
                applySectionOrder(next);
                setHomeSectionDragId(null);
              };
              const moveSection = (key: string, direction: -1 | 1) => {
                const from = currentOrder.indexOf(key);
                const to = from + direction;
                if (from < 0 || to < 0 || to >= currentOrder.length) return;
                const next = [...currentOrder];
                [next[from], next[to]] = [next[to], next[from]];
                applySectionOrder(next);
              };
              return (
                <div className="space-y-2">
                  {currentOrder.map((key, index) => (
                    <div key={key} draggable
                      onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; setHomeSectionDragId(key); }}
                      onDragOver={(event) => { if (homeSectionDragId) event.preventDefault(); }}
                      onDrop={(event) => { event.preventDefault(); reorderSections(key); }}
                      onDragEnd={() => setHomeSectionDragId(null)}
                      className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${subPanelCls} cursor-grab active:cursor-grabbing ${homeSectionDragId === key ? 'opacity-50' : ''}`}>
                      <GripVertical className="w-4 h-4 text-slate-400 hidden sm:block" aria-hidden="true" />
                      <span className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-bold flex items-center justify-center">{index + 1}</span>
                      <span className="text-sm font-semibold flex-1 min-w-0">{allSectionItems.find(([id]) => id === key)?.[1] || key}</span>
                      <div className="ml-auto flex items-center gap-1">
                        <button type="button" onClick={() => moveSection(key, -1)} disabled={index === 0}
                          aria-label={`Move ${key} section up`} title="Move up"
                          className="p-2 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed">
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => moveSection(key, 1)} disabled={index === currentOrder.length - 1}
                          aria-label={`Move ${key} section down`} title="Move down"
                          className="p-2 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed">
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <span className="hidden sm:inline text-[10px] text-slate-400 ml-1">Drag to move</span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Section Order'}</span>
              </button>
            </div>
          </div>
        )}

      {cmsTab === 'homepage' && homepageSubTab === 'offline_highlights' && (
        <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-offline-highlights-editor">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold">Offline Learning Section — Cards & Images</h3>
              <p className={`mt-1 text-xs ${mutedText}`}>“অফলাইনে শেখা, আরও ইন্টারঅ্যাকটিভভাবে!” সেকশনের প্রতিটি কার্ড যোগ, সম্পাদনা, ছবি বদল ও মুছে ফেলুন।</p>
            </div>
            <button type="button" onClick={() => setDraft((prev) => ({ ...prev, offlineHighlights: [...(prev.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []), { id: `offline-${Date.now()}`, titleBn: 'নতুন কার্ড', titleEn: 'New offline card', descBn: '', descEn: '', imageUrl: '', active: true, order: (prev.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []).length + 1 }] }))} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><Plus className="h-4 w-4" /> Add Card</button>
          </div>
          {(draft.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []).map((item, index) => (
            <div key={item.id} className={`grid grid-cols-1 gap-4 rounded-xl border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] ${subPanelCls}`}>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold">Card {index + 1}: {item.titleEn}</p><div className="flex items-center gap-2"><label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={item.active !== false} onChange={(event) => setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []).map((card) => card.id === item.id ? { ...card, active: event.target.checked } : card) }))} /> Visible</label><label className="flex items-center gap-1 text-[11px]">Order <input type="number" min={1} value={item.order ?? index + 1} onChange={(event) => setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []).map((card) => card.id === item.id ? { ...card, order: Math.max(1, Number(event.target.value) || 1) } : card) }))} className={`w-16 rounded border px-1 py-1 ${inputCls}`} /></label><button type="button" onClick={async () => { if (!(await confirmAction(`Delete offline learning card "${item.titleEn || item.titleBn}"?`))) return; setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights ?? SEED_SITE_SETTINGS.offlineHighlights ?? []).filter((card) => card.id !== item.id) })); }} className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10" aria-label="Delete offline learning card"><Trash2 className="h-4 w-4" /></button></div></div>
                <ImagePickerField label="Card Image" value={item.imageUrl || ""} onChange={(imageUrl) => setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights || SEED_SITE_SETTINGS.offlineHighlights || []).map((card) => card.id === item.id ? { ...card, imageUrl } : card) }))} isDark={isDark} folder="banners" />
                {item.imageUrl && isSafeImageSrc(item.imageUrl) && (
                  <div className="overflow-hidden rounded-lg border border-white/10 bg-black/20">
                    <img src={resolveCdnImageUrl(item.imageUrl, seo.cdnBaseUrl)} alt={item.titleEn || item.titleBn} loading="lazy" referrerPolicy="no-referrer" className="aspect-video w-full object-cover" />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {([
                  ["titleBn", "শিরোনাম (বাংলা)"], ["titleEn", "Heading (English)"], ["descBn", "বর্ণনা (বাংলা)"], ["descEn", "Description (English)"],
                ] as const).map(([field, label]) => (
                  <label key={field} className="space-y-1 text-xs font-semibold">
                    <span>{label}</span>
                    {field.startsWith("desc") ? (
                      <textarea value={item[field] || ""} rows={3} onChange={(event) => setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights || SEED_SITE_SETTINGS.offlineHighlights || []).map((card) => card.id === item.id ? { ...card, [field]: event.target.value } : card) }))} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} />
                    ) : (
                      <input value={item[field] || ""} onChange={(event) => setDraft((prev) => ({ ...prev, offlineHighlights: (prev.offlineHighlights || SEED_SITE_SETTINGS.offlineHighlights || []).map((card) => card.id === item.id ? { ...card, [field]: event.target.value } : card) }))} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} />
                    )}
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-60">
              <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Offline Learning Section"}
            </button>
          </div>
        </section>
      )}

      {cmsTab === 'homepage' && homepageSubTab === 'cards_crud' && (() => {
        const onlineItems = draft.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? [];
        const resourceItems = draft.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? [];
        const heroItems = draft.heroTracks ?? SEED_SITE_SETTINGS.heroTracks ?? [];
        const updateOnline = (id: string, patch: Partial<NonNullable<SiteSettings['onlineFeatures']>[number]>) => setDraft((prev) => ({ ...prev, onlineFeatures: (prev.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? []).map((item) => item.id === id ? { ...item, ...patch } : item) }));
        const updateResource = (id: string, patch: Partial<NonNullable<SiteSettings['studyResources']>[number]>) => setDraft((prev) => ({ ...prev, studyResources: (prev.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? []).map((item) => item.id === id ? { ...item, ...patch } : item) }));
        const updateHero = (id: string, patch: Partial<NonNullable<SiteSettings['heroTracks']>[number]>) => setDraft((prev) => ({ ...prev, heroTracks: (prev.heroTracks ?? SEED_SITE_SETTINGS.heroTracks ?? []).map((item) => item.id === id ? { ...item, ...patch } : item) }));
        const field = (label: string, value: string, onChange: (value: string) => void, multiline = false) => <label className="block min-w-0 space-y-1 text-xs font-semibold"><span>{label}</span>{multiline ? <textarea rows={3} value={value || ''} onChange={(event) => onChange(event.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /> : <input value={value || ''} onChange={(event) => onChange(event.target.value)} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} />}</label>;
        const removeItem = (label: string, action: () => void) => <button type="button" onClick={async () => { if (await confirmAction(`Delete ${label}? This will be applied when you publish Site Settings.`)) action(); }} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10"><Trash2 className="h-4 w-4" /> Delete</button>;
        return (
          <section className={`space-y-5 rounded-2xl p-4 sm:p-6 ${panelCls}`} data-testid="admin-homepage-card-crud">
            <div><h3 className="text-base font-extrabold">Homepage Section Cards — Full CRUD</h3><p className={`mt-1 text-xs ${mutedText}`}>Add, view, edit, set visibility and display order, and delete cards. All edits remain drafts until Publish Live.</p></div>
            <section className={`space-y-3 rounded-xl border p-4 ${subPanelCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-extrabold">Hero Learning Cards ({heroItems.length})</h4><p className={`text-[11px] ${mutedText}`}>The photo cards below the homepage headline.</p></div><button type="button" onClick={() => setDraft((prev) => ({ ...prev, heroTracks: [...(prev.heroTracks ?? SEED_SITE_SETTINGS.heroTracks ?? []), { id: `hero-${Date.now()}`, category: 'New Course', titleBn: 'নতুন কোর্স', titleEn: 'New Course', badge: 'NEW', statusTagBn: '', statusTagEn: '', highlighted: false, active: true, order: (prev.heroTracks ?? SEED_SITE_SETTINGS.heroTracks ?? []).length + 1, colorFrom: '#EA580C', colorTo: '#C2410C', imageUrl: '' }] }))} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><Plus className="mr-1 inline h-4 w-4" /> Add Hero Card</button></div>
              {heroItems.map((item, index) => <div key={item.id} className="space-y-3 rounded-lg border border-white/10 p-3">
                <div className="flex items-center justify-between gap-2"><strong className="text-xs">Hero Card {index + 1}</strong>{removeItem(item.titleEn || item.titleBn, () => setDraft((prev) => ({ ...prev, heroTracks: (prev.heroTracks ?? SEED_SITE_SETTINGS.heroTracks ?? []).filter((entry) => entry.id !== item.id) })))}</div>
                <div className="grid gap-3 md:grid-cols-2">
                  {field('Title (Bangla)', item.titleBn, (value) => updateHero(item.id, { titleBn: value }))}
                  {field('Title (English)', item.titleEn, (value) => updateHero(item.id, { titleEn: value }))}
                  {field('Category / destination', item.category, (value) => updateHero(item.id, { category: value }))}
                  {field('Badge', item.badge, (value) => updateHero(item.id, { badge: value }))}
                  {field('Admission label (Bangla)', item.statusTagBn || '', (value) => updateHero(item.id, { statusTagBn: value }))}
                  {field('Admission label (English)', item.statusTagEn || '', (value) => updateHero(item.id, { statusTagEn: value }))}
                  <div className="md:col-span-2"><ImagePickerField label="Hero card image" value={item.imageUrl || ''} onChange={(imageUrl) => updateHero(item.id, { imageUrl })} isDark={isDark} folder="homepage-hero-cards" /></div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={item.active !== false} onChange={(event) => updateHero(item.id, { active: event.target.checked })} /> Visible</label><label className="flex items-center gap-2"><input type="checkbox" checked={item.highlighted === true} onChange={(event) => updateHero(item.id, { highlighted: event.target.checked })} /> Featured frame</label><label className="flex items-center gap-2">Order <input type="number" min={1} value={item.order ?? index + 1} onChange={(event) => updateHero(item.id, { order: Math.max(1, Number(event.target.value) || 1) })} className={`w-20 rounded border px-2 py-1 ${inputCls}`} /></label></div>
              </div>)}
              {heroItems.length === 0 && <p className={`text-xs ${mutedText}`}>No hero cards. Add a card to show a new learning path.</p>}
            </section>
            <section className={`space-y-3 rounded-xl border p-4 ${subPanelCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-extrabold">Online Learning Benefits ({onlineItems.length})</h4><p className={`text-[11px] ${mutedText}`}>Cards in the online learning benefits section.</p></div><button type="button" onClick={() => setDraft((prev) => ({ ...prev, onlineFeatures: [...(prev.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? []), { id: `online-${Date.now()}`, titleBn: 'নতুন সুবিধা', titleEn: 'New benefit', descBn: '', descEn: '', ctaBn: 'আরও জানুন', ctaEn: 'Learn more', tag: 'NEW', metricBadge: 'NEW', active: true, order: (prev.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? []).length + 1 }] }))} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><Plus className="mr-1 inline h-4 w-4" /> Add Benefit</button></div>
              {onlineItems.map((item, index) => <div key={item.id} className="space-y-3 rounded-lg border border-white/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs">Benefit {index + 1}</strong><div className="flex items-center gap-3 text-[11px]"><label className="flex items-center gap-1"><input type="checkbox" checked={item.active !== false} onChange={(event) => updateOnline(item.id, { active: event.target.checked })} /> Visible</label><label className="flex items-center gap-1">Order <input type="number" min={1} value={item.order ?? index + 1} onChange={(event) => updateOnline(item.id, { order: Math.max(1, Number(event.target.value) || 1) })} className={`w-16 rounded border px-1 py-1 ${inputCls}`} /></label></div>{removeItem(item.titleEn || item.titleBn, () => setDraft((prev) => ({ ...prev, onlineFeatures: (prev.onlineFeatures ?? SEED_SITE_SETTINGS.onlineFeatures ?? []).filter((entry) => entry.id !== item.id) })))}</div>
                <div className="grid gap-3 md:grid-cols-2">
                  {field('Title (Bangla)', item.titleBn, (value) => updateOnline(item.id, { titleBn: value }))}
                  {field('Title (English)', item.titleEn, (value) => updateOnline(item.id, { titleEn: value }))}
                  {field('Description (Bangla)', item.descBn, (value) => updateOnline(item.id, { descBn: value }), true)}
                  {field('Description (English)', item.descEn, (value) => updateOnline(item.id, { descEn: value }), true)}
                  <div className="md:col-span-2"><ImagePickerField label="Card Image (Upload / Choose from Media Library)" value={item.imageUrl || ''} onChange={(imageUrl) => updateOnline(item.id, { imageUrl })} isDark={isDark} folder="homepage-online-benefits" /></div>
                  {field('Tag', item.tag, (value) => updateOnline(item.id, { tag: value }))}
                  {field('Metric badge', item.metricBadge, (value) => updateOnline(item.id, { metricBadge: value }))}
                  {field('Button (Bangla)', item.ctaBn, (value) => updateOnline(item.id, { ctaBn: value }))}
                  {field('Button (English)', item.ctaEn, (value) => updateOnline(item.id, { ctaEn: value }))}
                </div>
              </div>)}
              {onlineItems.length === 0 && <p className={`text-xs ${mutedText}`}>No online benefits. Add a card to populate this section.</p>}
            </section>
            <section className={`space-y-3 rounded-xl border p-4 ${subPanelCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-extrabold">Study Resources ({resourceItems.length})</h4><p className={`text-[11px] ${mutedText}`}>Manage resource cards and the category each card opens.</p></div><button type="button" onClick={() => setDraft((prev) => ({ ...prev, studyResources: [...(prev.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? []), { id: `resource-${Date.now()}`, tab: 'IELTS Mock Tests', titleBn: 'নতুন রিসোর্স', titleEn: 'New resource', descBn: '', descEn: '', imageUrl: '', category: 'IELTS', ctaBn: 'দেখুন', ctaEn: 'Open', metaBadge: 'Resource', active: true, order: (prev.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? []).length + 1 }] }))} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><Plus className="mr-1 inline h-4 w-4" /> Add Resource</button></div>
              {resourceItems.map((item, index) => <div key={item.id} className="space-y-3 rounded-lg border border-white/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs">Resource {index + 1}</strong><div className="flex items-center gap-3 text-[11px]"><label className="flex items-center gap-1"><input type="checkbox" checked={item.active !== false} onChange={(event) => updateResource(item.id, { active: event.target.checked })} /> Visible</label><label className="flex items-center gap-1">Order <input type="number" min={1} value={item.order ?? index + 1} onChange={(event) => updateResource(item.id, { order: Math.max(1, Number(event.target.value) || 1) })} className={`w-16 rounded border px-1 py-1 ${inputCls}`} /></label></div>{removeItem(item.titleEn || item.titleBn, () => setDraft((prev) => ({ ...prev, studyResources: (prev.studyResources ?? SEED_SITE_SETTINGS.studyResources ?? []).filter((entry) => entry.id !== item.id) })))}</div>
                <div className="grid gap-3 md:grid-cols-2">
                  {field('Title (Bangla)', item.titleBn, (value) => updateResource(item.id, { titleBn: value }))}
                  {field('Title (English)', item.titleEn, (value) => updateResource(item.id, { titleEn: value }))}
                  {field('Description (Bangla)', item.descBn, (value) => updateResource(item.id, { descBn: value }), true)}
                  {field('Description (English)', item.descEn, (value) => updateResource(item.id, { descEn: value }), true)}
                  {field('Category destination', item.category, (value) => updateResource(item.id, { category: value }))}
                  {field('Badge', item.metaBadge, (value) => updateResource(item.id, { metaBadge: value }))}
                  {field('Button (Bangla)', item.ctaBn, (value) => updateResource(item.id, { ctaBn: value }))}
                  {field('Button (English)', item.ctaEn, (value) => updateResource(item.id, { ctaEn: value }))}
                  <label className="block space-y-1 text-xs font-semibold"><span>Resource group</span><select value={item.tab} onChange={(event) => updateResource(item.id, { tab: event.target.value as NonNullable<SiteSettings['studyResources']>[number]['tab'] })} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}>{(['IELTS Mock Tests', 'Spoken Phrasebooks', 'HSC/SSC Notes', 'Kids Worksheets'] as const).map((tab) => <option key={tab} value={tab}>{tab}</option>)}</select></label>
                  <div><ImagePickerField label="Resource image" value={item.imageUrl || ''} onChange={(imageUrl) => updateResource(item.id, { imageUrl })} isDark={isDark} folder="study-resources" /></div>
                </div>
              </div>)}
              {resourceItems.length === 0 && <p className={`text-xs ${mutedText}`}>No study resources. Add a card to populate this section.</p>}
            </section>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Homepage Card Changes'}</button></div>
          </section>
        );
      })()}

      {cmsTab === 'homepage' && homepageSubTab === 'custom_sections' && (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-custom-homepage-builder">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-base font-extrabold">Custom Homepage Sections</h3><p className={`text-xs mt-1 ${mutedText}`}>Create extra content sections without replacing the existing slider or homepage modules.</p></div>
          <button type="button" onClick={() => setDraft(prev => ({ ...prev, customHomepageSections: [...(prev.customHomepageSections || []), { id: globalThis.crypto?.randomUUID?.() || `aec-${Date.now()}`, titleBn: "নতুন সেকশন", titleEn: "New section", descriptionBn: "", descriptionEn: "", imageUrl: "", backgroundColor: "#10243A", borderColor: "#34D399", glowEnabled: true, hoverLightEnabled: true, active: true, order: (prev.customHomepageSections || []).length }] }))} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-2"><Plus className="w-4 h-4" /> Add Section</button>
        </div>
        {(draft.customHomepageSections || []).length === 0 && <p className={`text-xs ${mutedText}`}>No custom sections yet. Use “Add Section” to create one.</p>}
        {(draft.customHomepageSections || []).slice().sort((a, b) => a.order - b.order).map((section, index) => (
          <div key={section.id} className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
            <div className="flex items-center justify-between gap-3"><strong className="text-sm">Section {index + 1}</strong><div className="flex items-center gap-1">
              <button type="button" disabled={index === 0} aria-label="Move section up" onClick={() => setDraft(prev => { const items = [...(prev.customHomepageSections || [])].sort((a,b) => a.order - b.order); [items[index - 1], items[index]] = [items[index], items[index - 1]]; return { ...prev, customHomepageSections: items.map((item, order) => ({ ...item, order })) }; })} className="p-2 rounded-lg disabled:opacity-30 hover:bg-slate-500/10"><ArrowUp className="w-4 h-4" /></button>
              <button type="button" disabled={index === (draft.customHomepageSections || []).length - 1} aria-label="Move section down" onClick={() => setDraft(prev => { const items = [...(prev.customHomepageSections || [])].sort((a,b) => a.order - b.order); [items[index], items[index + 1]] = [items[index + 1], items[index]]; return { ...prev, customHomepageSections: items.map((item, order) => ({ ...item, order })) }; })} className="p-2 rounded-lg disabled:opacity-30 hover:bg-slate-500/10"><ArrowDown className="w-4 h-4" /></button>
              <div className="flex items-center gap-3">
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={section.active} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, active: e.target.checked } : item) }))} /> Visible</label>
              <button type="button" aria-label="Delete custom section" onClick={async () => { if (!(await confirmAction(`Delete custom section "${section.titleEn || section.titleBn}"?`))) return; setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).filter(item => item.id !== section.id) })); }} className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {([["titleBn","Heading (Bangla)"],["titleEn","Heading (English)"],["descriptionBn","Description (Bangla)"],["descriptionEn","Description (English)"]] as const).map(([field,label]) => <label key={field} className="block text-xs font-semibold space-y-1"><span>{label}</span><input value={section[field] || ""} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, [field]: e.target.value } : item) }))} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>)}
              <div className="md:col-span-2"><ImagePickerField label="Section Image" value={section.imageUrl || ""} onChange={url => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, imageUrl: url } : item) }))} isDark={isDark} folder="banners" /></div>
              <label className="block text-xs font-semibold space-y-1"><span>Background color</span><input type="color" value={section.backgroundColor || "#10243A"} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, backgroundColor: e.target.value } : item) }))} className="h-10 w-full rounded-lg border p-1" /></label>
              <label className="block text-xs font-semibold space-y-1"><span>Border / glow color</span><input type="color" value={section.borderColor || "#34D399"} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, borderColor: e.target.value } : item) }))} className="h-10 w-full rounded-lg border p-1" /></label>
              <label className="text-xs font-semibold flex items-center gap-2"><input type="checkbox" checked={section.glowEnabled !== false} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, glowEnabled: e.target.checked } : item) }))} /> Animated border glow</label>
              <label className="text-xs font-semibold flex items-center gap-2"><input type="checkbox" checked={section.hoverLightEnabled !== false} onChange={e => setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).map(item => item.id === section.id ? { ...item, hoverLightEnabled: e.target.checked } : item) }))} /> Hover lift & light</label>
            </div>
          </div>
        ))}
        <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings(draft)} className="px-4 py-2.5 rounded-xl bg-[#1CAB55] text-white text-xs font-extrabold disabled:opacity-60 inline-flex items-center gap-2"><Save className="w-4 h-4" />{saving ? "Saving..." : "Save Custom Sections"}</button></div>
      </div>
      )}

      {cmsTab === 'photo_story' && (() => {
        const config = { ...SEED_SITE_SETTINGS.photoStoryCarousel!, ...(draft.photoStoryCarousel || {}) };
        const updateConfig = (patch: Partial<NonNullable<SiteSettings['photoStoryCarousel']>>) => setDraft((prev) => ({ ...prev, photoStoryCarousel: { ...SEED_SITE_SETTINGS.photoStoryCarousel!, ...(prev.photoStoryCarousel || {}), ...patch } }));
        const updatePhoto = (id: string, patch: Partial<NonNullable<SiteSettings['photoStoryCarousel']>['images'][number]>) => updateConfig({ images: config.images.map((photo) => photo.id === id ? { ...photo, ...patch } : photo) });
        return (
          <section className={'rounded-2xl p-4 sm:p-6 space-y-5 ' + panelCls} data-testid="admin-photo-story-carousel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-extrabold">Social Updates & Photo Story</h2><p className={'mt-1 text-xs ' + mutedText}>Curate student achievements, class activities and recent Facebook posts. Upload images to the existing Media Library, add captions and a source link, then publish or hide each update.</p></div>
              <label className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold"><input type="checkbox" checked={config.enabled} onChange={(e) => updateConfig({ enabled: e.target.checked })} className="h-4 w-4 accent-orange-500" /> Show section</label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1"><span className="text-xs font-bold">বাংলা শিরোনাম</span><input value={config.headingBn} onChange={(e) => updateConfig({ headingBn: e.target.value })} className={'w-full rounded-xl border px-3 py-2 text-sm ' + inputCls} /></label>
              <label className="space-y-1"><span className="text-xs font-bold">English heading</span><textarea value={config.headingEn} onChange={(e) => updateConfig({ headingEn: e.target.value })} rows={2} className={'w-full rounded-xl border px-3 py-2 text-sm ' + inputCls} /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={'flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ' + subPanelCls}><input type="checkbox" checked={config.pauseOnHover} onChange={(e) => updateConfig({ pauseOnHover: e.target.checked })} className="h-4 w-4 accent-orange-500" /> Pause on hover</label>
              <label className={'flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ' + subPanelCls}><input type="checkbox" checked={config.fadeEdges} onChange={(e) => updateConfig({ fadeEdges: e.target.checked })} className="h-4 w-4 accent-orange-500" /> Fade both edges</label>
              <label className="space-y-1"><span className="text-xs font-bold">Loop duration (seconds)</span><input type="number" min={15} max={120} value={config.speedSeconds} onChange={(e) => updateConfig({ speedSeconds: Math.min(120, Math.max(15, Number(e.target.value) || 35)) })} className={'w-full rounded-xl border px-3 py-2 text-sm ' + inputCls} /></label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-extrabold">Social Updates ({config.images.length})</h3><p className={'text-[11px] ' + mutedText}>শুধু Active + “Feature this update” নির্বাচন করা ছবিই Homepage carousel-এ দেখাবে (সর্বোচ্চ ৬টি)। বাকি Active ছবি Activities gallery-তে থাকবে।</p><p className="mt-1 text-[11px] font-bold text-orange-400">Homepage featured: {config.images.filter((photo) => photo.active && photo.featured === true && isSafeImageSrc(photo.url)).length} / 6</p></div><button type="button" onClick={() => updateConfig({ images: [...config.images, { id: 'story-' + Date.now(), url: '', altBn: '', altEn: '', active: true, featured: false }] })} className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-extrabold text-white">+ Add Photo</button></div>
            <div className="grid gap-4 lg:grid-cols-2">
              {config.images.map((photo, index) => (
                <div key={photo.id} className={'space-y-3 rounded-xl border p-3 ' + subPanelCls}>
                  <div className="flex items-center justify-between gap-2"><span className="text-xs font-extrabold">Photo {index + 1}</span><div className="flex items-center gap-3"><label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={photo.active} onChange={(e) => updatePhoto(photo.id, { active: e.target.checked })} className="h-3.5 w-3.5 accent-orange-500" /> Active</label><button type="button" disabled={index === 0} onClick={() => { const next = [...config.images]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; updateConfig({ images: next }); }} aria-label="Move photo up" className="text-xs font-bold text-sky-400 disabled:opacity-30">↑</button><button type="button" disabled={index === config.images.length - 1} onClick={() => { const next = [...config.images]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; updateConfig({ images: next }); }} aria-label="Move photo down" className="text-xs font-bold text-sky-400 disabled:opacity-30">↓</button><button type="button" onClick={() => updateConfig({ images: config.images.filter((item) => item.id !== photo.id) })} className="text-xs font-bold text-rose-400">Remove</button></div></div>
                  <ImagePickerField label={'Photo ' + (index + 1)} value={photo.url} onChange={(url) => updatePhoto(photo.id, { url })} folder="banners" isDark={isDark} />
                  <div className="grid gap-2 sm:grid-cols-2"><label className="space-y-1"><span className="text-[11px] font-semibold">বাংলা Alt text</span><input value={photo.altBn} onChange={(e) => updatePhoto(photo.id, { altBn: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label><label className="space-y-1"><span className="text-[11px] font-semibold">English Alt text</span><input value={photo.altEn} onChange={(e) => updatePhoto(photo.id, { altEn: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label></div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="space-y-1"><span className="text-[11px] font-semibold">বাংলা ক্যাপশন</span><textarea value={photo.captionBn || ''} onChange={(e) => updatePhoto(photo.id, { captionBn: e.target.value })} rows={2} placeholder="শিক্ষার্থীর অর্জন বা কার্যক্রমের বিবরণ" className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label>
                    <label className="space-y-1"><span className="text-[11px] font-semibold">English caption</span><textarea value={photo.captionEn || ''} onChange={(e) => updatePhoto(photo.id, { captionEn: e.target.value })} rows={2} placeholder="Describe this achievement or activity" className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="space-y-1"><span className="text-[11px] font-semibold">Category</span><select value={photo.category || 'Learning Moments'} onChange={(e) => updatePhoto(photo.id, { category: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls}><option>Student Achievements</option><option>Class Activities</option><option>Learning Moments</option><option>Events</option><option>Announcements</option></select></label>
                    <label className="space-y-1"><span className="text-[11px] font-semibold">Post date</span><input type="date" value={photo.publishedAt || ''} onChange={(e) => updatePhoto(photo.id, { publishedAt: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label>
                    <label className="flex items-center gap-2 pt-5 text-[11px] font-semibold"><input type="checkbox" checked={photo.featured === true} onChange={(e) => updatePhoto(photo.id, { featured: e.target.checked })} className="h-3.5 w-3.5 accent-orange-500" /> Feature this update</label>
                  </div>
                  <label className="block space-y-1"><span className="text-[11px] font-semibold">Facebook post URL (optional)</span><input type="url" value={photo.sourceUrl || ''} onChange={(e) => updatePhoto(photo.id, { sourceUrl: e.target.value })} placeholder="https://www.facebook.com/..." className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label>
                </div>
              ))}
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"><Save className="mr-1 inline h-4 w-4" />{saving ? 'Saving...' : 'Save Social Updates'}</button></div>
          </section>
        );
      })()}

      {cmsTab === 'homepage' && homepageSubTab === 'section_content' && (
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-homepage-copy-editor">
            <div>
              <h3 className="text-base font-extrabold">Homepage Section Content (Bangla & English)</h3>
              <p className={`text-xs mt-1 ${mutedText}`}>Edit the headings, descriptions and call-to-action text shown below the existing hero slider. These changes do not replace or reorder your slider.</p>
            </div>
            {([
              { title: 'Branches & Campus', fields: [['centerHeadingBn', 'Heading (BN)'], ['centerHeadingEn', 'Heading (EN)'], ['centerSubBn', 'Description (BN)'], ['centerSubEn', 'Description (EN)'], ['centerCtaBn', 'Button (BN)'], ['centerCtaEn', 'Button (EN)']] },
              { title: 'Course Catalog', fields: [['catalogHeadingBn', 'Heading (BN)'], ['catalogHeadingEn', 'Heading (EN)'], ['catalogSubBn', 'Description (BN)'], ['catalogSubEn', 'Description (EN)'], ['catalogExploreCtaBn', 'Button (BN)'], ['catalogExploreCtaEn', 'Button (EN)']] },
              { title: 'Online Learning', fields: [['onlineHeadingBn', 'Heading (BN)'], ['onlineHeadingEn', 'Heading (EN)'], ['onlineSubBn', 'Description (BN)'], ['onlineSubEn', 'Description (EN)']] },
              { title: 'Offline Learning', fields: [['offlineHeadingBn', 'Heading (BN)'], ['offlineHeadingEn', 'Heading (EN)'], ['offlineSubBn', 'Description (BN)'], ['offlineSubEn', 'Description (EN)']] },
              { title: 'Study Resources', fields: [['resourcesHeadingBn', 'Heading (BN)'], ['resourcesHeadingEn', 'Heading (EN)'], ['resourcesSubBn', 'Description (BN)'], ['resourcesSubEn', 'Description (EN)']] },
              { title: 'Teachers & Faculty', fields: [['teachersHeadingBn', 'Heading (BN)'], ['teachersHeadingEn', 'Heading (EN)'], ['teachersSubBn', 'Description (BN)'], ['teachersSubEn', 'Description (EN)']] },
              { title: 'Student Outcomes & Statistics', fields: [['proofEyebrowBn', 'Eyebrow (BN)'], ['proofEyebrowEn', 'Eyebrow (EN)'], ['proofHeadingBn', 'Heading (BN)'], ['proofHeadingEn', 'Heading (EN)'], ['proofSubBn', 'Description (BN)'], ['proofSubEn', 'Description (EN)'], ['statsLearnersLabelBn', 'Learners label (BN)'], ['statsLearnersLabelEn', 'Learners label (EN)'], ['statsRatingLabelBn', 'Rating label (BN)'], ['statsRatingLabelEn', 'Rating label (EN)'], ['statsSuccessLabelBn', 'Success label (BN)'], ['statsSuccessLabelEn', 'Success label (EN)'], ['statsCampusLabelBn', 'Campus label (BN)'], ['statsCampusLabelEn', 'Campus label (EN)']] },
              { title: 'Testimonials', fields: [['testimonialsHeadingBn', 'Heading (BN)'], ['testimonialsHeadingEn', 'Heading (EN)'], ['testimonialsSubBn', 'Description (BN)'], ['testimonialsSubEn', 'Description (EN)']] },
              { title: 'Notice Board', fields: [['noticesHeadingBn', 'Heading (BN)'], ['noticesHeadingEn', 'Heading (EN)']] },
              { title: 'Book Store CTA', fields: [['storeHeadingBn', 'Heading (BN)'], ['storeHeadingEn', 'Heading (EN)'], ['storeSubBn', 'Description (BN)'], ['storeSubEn', 'Description (EN)'], ['storeCtaBn', 'Button (BN)'], ['storeCtaEn', 'Button (EN)']] },
            ] as const).map((group) => (
              <section key={group.title} className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
                <h4 className="font-bold">{group.title}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {group.fields.map(([key, label]) => {
                    const isLong = key.toLowerCase().includes('sub');
                    return (
                      <label key={key} className="block min-w-0">
                        <span className="block font-semibold mb-1">{label}</span>
                        {isLong ? (
                          <textarea
                            rows={2}
                            value={sectionCopy[key]}
                            onChange={(e) => setDraft((prev) => ({
                              ...prev,
                              sectionCopy: { ...sectionCopy, [key]: e.target.value },
                            }))}
                            className={`w-full p-2.5 rounded-lg border ${inputCls}`}
                          />
                        ) : (
                          <input
                            value={sectionCopy[key]}
                            onChange={(e) => setDraft((prev) => ({
                              ...prev,
                              sectionCopy: { ...sectionCopy, [key]: e.target.value },
                            }))}
                            className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
            ))}
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-orange-600 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Homepage Content'}</span>
              </button>
            </div>
          </div>
      )}

      {/* SUBTAB 1: CAROUSEL & SLIDER MANAGER */}
      {cmsTab === 'sunrise' && (() => {
        const scenes = draft.sunriseScenes || [];
        const activeId = draft.activeSunriseSceneId || scenes.find((scene) => scene.active)?.id || '';
        const selected = scenes.find((scene) => scene.id === activeId) || scenes[0];
        const updateScene = (id: string, patch: Partial<SunriseScene>) => setDraft((prev) => ({
          ...prev,
          sunriseScenes: (prev.sunriseScenes || []).map((scene) => scene.id === id ? { ...scene, ...patch } : scene),
        }));
        const addScene = () => {
          const id = `sunrise-${Date.now()}`;
          const scene: SunriseScene = {
            id, name: `Sunrise Scene ${scenes.length + 1}`, active: true,
            sunSize: 118, sunPositionX: 50, sunRiseDistance: 150,
            durationSeconds: 7, delaySeconds: 0.4, repeatMode: 'once',
            glowIntensity: 72, glowColor: '#FDBA4D', skyTopColor: '#071A2B',
            skyBottomColor: '#8A3B2A', horizonColor: '#111827',
            horizonHeight: 22, easing: 'ease-out',
          };
          setDraft((prev) => ({ ...prev, sunriseScenes: [...(prev.sunriseScenes || []), scene], activeSunriseSceneId: id }));
        };
        const duplicateScene = (scene: SunriseScene) => {
          const id = `sunrise-${Date.now()}`;
          setDraft((prev) => ({ ...prev, sunriseScenes: [...(prev.sunriseScenes || []), { ...scene, id, name: `${scene.name} Copy` }], activeSunriseSceneId: id }));
        };
        const deleteScene = async (id: string) => {
          const scene = (draft.sunriseScenes || []).find((item) => item.id === id);
          if (!(await confirmAction(`Delete sunrise scene "${scene?.name || id}"?`))) return;
          setDraft((prev) => {
          const next = (prev.sunriseScenes || []).filter((item) => item.id !== id);
          return { ...prev, sunriseScenes: next, activeSunriseSceneId: next[0]?.id || '' };
          });
        };
        const field = (label: string, value: number, min: number, max: number, onChange: (value: number) => void, suffix = '') => (
          <label className={`block text-xs space-y-1 ${mutedText}`}>
            <span className="flex justify-between gap-2"><span>{label}</span><strong className="text-orange-400">{value}{suffix}</strong></span>
            <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-orange-500" />
          </label>
        );
        return (
          <div className="space-y-5" data-testid="admin-sunrise-builder">
            <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="text-base font-extrabold">Sunrise Animation Builder</h3><p className={`text-xs mt-1 ${mutedText}`}>Create multiple sunrise designs, customize every scene, preview, duplicate, delete, and choose which scene appears above the homepage slider.</p></div>
                <button type="button" onClick={addScene} className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-extrabold inline-flex items-center gap-2"><Plus className="w-4 h-4" /> Add New Sunrise</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {scenes.map((scene) => (
                  <div key={scene.id} className={`flex items-center gap-1 rounded-xl border p-1.5 ${scene.id === selected?.id ? 'border-orange-400 bg-orange-500/10' : subPanelCls}`}>
                    <button type="button" onClick={() => setDraft((prev) => ({ ...prev, activeSunriseSceneId: scene.id }))} className="px-2 py-1.5 text-xs font-bold">{scene.name}{scene.id === activeId ? ' · Selected' : ''}</button>
                    <button type="button" title="Duplicate scene" onClick={() => duplicateScene(scene)} className="px-2 py-1.5 text-xs rounded-lg hover:bg-white/10">Duplicate</button>
                    <button type="button" title="Delete scene" onClick={() => deleteScene(scene.id)} className="px-2 py-1.5 text-xs rounded-lg text-rose-400 hover:bg-rose-500/10">Delete</button>
                  </div>
                ))}
                {scenes.length === 0 && <p className={`text-xs ${mutedText}`}>No sunrise designs yet. Select Add New Sunrise to create your first design.</p>}
              </div>
            </div>
            {selected && (
                <div className={`rounded-2xl p-5 space-y-3 ${panelCls}`}>
                  <h4 className="text-sm font-extrabold">Live design preview</h4>
                  <style>{`@keyframes aec-sunrise-admin-preview-${selected.id.replace(/[^a-zA-Z0-9_-]/g, '')} {
                    0% { transform: translate(-50%, ${Math.round(getSunriseMotionConfig(selected).riseDistancePx * 0.48)}px); opacity: .02; }
                    100% { transform: translate(-50%, -18px); opacity: 1; }
                  }`}</style>
                  <div className="relative overflow-hidden rounded-xl border border-white/10" style={{ height: 190, background: 'linear-gradient(180deg, #020617, #071426)' }}>
                    <div className="absolute rounded-full" style={{ width: Math.round(getSunriseMotionConfig(selected).sunSizePx * 0.48), height: Math.round(getSunriseMotionConfig(selected).sunSizePx * 0.48), left: `${getSunriseMotionConfig(selected).sunPositionX}%`, bottom: '15%', transform: `translate(-50%, ${getSunriseMotionConfig(selected).riseDistancePx}px)`, animation: `aec-sunrise-admin-preview-${selected.id.replace(/[^a-zA-Z0-9_-]/g, '')} ${getSunriseMotionConfig(selected).durationSeconds}s ${getSunriseMotionConfig(selected).easing} ${getSunriseMotionConfig(selected).delaySeconds}s 1 forwards`, background: `radial-gradient(circle at 35% 30%, #FFF7D6, ${selected.glowColor} 55%, #F97316)`, boxShadow: `0 0 ${Math.round(getSunriseMotionConfig(selected).sunSizePx * 0.48 * getSunriseMotionConfig(selected).glowIntensity / 28)}px ${selected.glowColor}99` }} />
                    <div className="absolute inset-x-0 bottom-0" style={{ height: `${getSunriseMotionConfig(selected).horizonHeight}%`, background: `linear-gradient(180deg, ${selected.horizonColor}00, ${selected.horizonColor})` }} />
                  </div>
                  <p className={`text-[11px] ${mutedText}`}>Preview matches the live dark hero: the sun rises once, settles above the horizon and stays visible. Changes are not public until you publish.</p>
                  <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-50"><Save className="inline w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save Sunrise Designs'}</button>
                </div>
            )}
            <div className={`rounded-2xl p-5 space-y-4 ${panelCls}`} data-testid="admin-starfield-controls">
              <div>
                <h3 className="text-sm font-extrabold">Live Background Star Controls</h3>
                <p className={`text-xs mt-1 ${mutedText}`}>Set how many animated stars appear in the dark homepage background. Changes apply after publishing.</p>
              </div>
              <div className="max-w-xl">
                {field('Homepage hero background stars', draft.heroStarCount ?? 90, 0, 300, (value) => setDraft((prev) => ({ ...prev, heroStarCount: value })), ' stars')}
              </div>
              <div className="flex justify-end">
                <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-50"><Save className="inline w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save Star Settings'}</button>
              </div>
            </div>
            {selected && (
              <>
                <div className={`rounded-2xl p-5 space-y-4 ${panelCls}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex-1 min-w-[220px] text-xs font-semibold space-y-1"><span>Scene name</span><input value={selected.name} onChange={(e) => updateScene(selected.id, { name: e.target.value })} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} /></label>
                    <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={selected.active} onChange={(e) => updateScene(selected.id, { active: e.target.checked })} className="accent-orange-500" /> Available on homepage</label>
                    <label className="flex items-center gap-2 text-xs font-semibold"><input type="radio" checked={activeId === selected.id} onChange={() => setDraft((prev) => ({ ...prev, activeSunriseSceneId: selected.id, sunriseScenes: (prev.sunriseScenes || []).map((scene) => scene.id === selected.id ? { ...scene, active: true } : scene) }))} className="accent-orange-500" /> Use this scene</label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {field('Sun size', selected.sunSize, 24, 300, (v) => updateScene(selected.id, { sunSize: v }), 'px')}
                    {field('Horizontal position', selected.sunPositionX, 5, 95, (v) => updateScene(selected.id, { sunPositionX: v }), '%')}
                    {field('Rise distance', selected.sunRiseDistance, 0, 500, (v) => updateScene(selected.id, { sunRiseDistance: v }), 'px')}
                    {field('Rise duration', selected.durationSeconds, 1, 30, (v) => updateScene(selected.id, { durationSeconds: v }), 's')}
                    {field('Start delay', selected.delaySeconds, 0, 10, (v) => updateScene(selected.id, { delaySeconds: v }), 's')}
                    {field('Glow intensity', selected.glowIntensity, 0, 100, (v) => updateScene(selected.id, { glowIntensity: v }), '%')}
                    {field('Horizon height', selected.horizonHeight, 5, 70, (v) => updateScene(selected.id, { horizonHeight: v }), '%')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {([
                      ['Glow color', 'glowColor'],
                      ['Horizon line color', 'horizonColor'],
                    ] as const).map(([label, key]) => (
                      <label key={key} className="text-xs font-semibold space-y-1"><span>{label}</span><div className={`flex gap-2 items-center rounded-lg border p-2 ${subPanelCls}`}><input type="color" value={selected[key]} onChange={(e) => updateScene(selected.id, { [key]: e.target.value } as Partial<SunriseScene>)} className="w-9 h-9 bg-transparent" /><span className="font-mono">{selected[key]}</span></div></label>
                    ))}
                    <label className="text-xs font-semibold space-y-1"><span>Animation easing</span><select value={selected.easing} onChange={(e) => updateScene(selected.id, { easing: e.target.value as SunriseScene['easing'] })} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`}><option value="ease-out">Smooth ease out</option><option value="ease-in-out">Ease in & out</option><option value="linear">Linear</option></select></label>
                    <div className={`rounded-lg border p-3 ${subPanelCls}`}><span className="block text-xs font-semibold">Motion behavior</span><p className={`mt-1 text-[11px] ${mutedText}`}>Rise once, then remain visible. Continuous looping is disabled to match the approved homepage motion.</p></div>
                  </div>
                </div>

              </>
            )}
          </div>
        );
      })()}

      {cmsTab === 'carousel' && <AdminCarouselStudio draft={draft} publishedSlides={published.heroSliders || []} setDraft={setDraft} lang={lang} />}

      {cmsTab === 'hero' && (
        <div className={`rounded-2xl p-6 space-y-5 text-xs ${panelCls}`}>
          <h3 className="text-base font-extrabold">Brand Identity, Announcement Bar &amp; Hero Copy</h3>

          <section className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${subPanelCls}`} data-testid="admin-hero-learning-cards">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold">Homepage Top Learning Cards</h4>
                <p className={`mt-1 text-[11px] ${mutedText}`}>Manage the six photo-led cards shown below the main homepage headline. Upload a different image, edit both languages, change the accent colours, or hide a card.</p>
              </div>
              <span className="rounded-full border border-orange-400/30 bg-orange-500/10 px-3 py-1 text-[10px] font-bold text-orange-300">6 card slots</span>
            </div>
            {(draft.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || [])).map((track, index) => (
              <div key={track.id} className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-black/10 p-3 sm:grid-cols-12 sm:p-4">
                <div className="sm:col-span-4">
                  <ImagePickerField
                    label={`Card ${index + 1} · Cover Image`}
                    value={track.imageUrl || ''}
                    onChange={(url) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, imageUrl: url } : item) };
                    })}
                    isDark={isDark}
                    folder="homepage-hero-cards"
                    placeholder="Upload or select a course / learning photo"
                  />
                  <label className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
                    <span className="text-[11px] font-semibold">Show this card</span>
                    <input
                      type="checkbox"
                      checked={track.active !== false}
                      onChange={(e) => setDraft((prev) => {
                        const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                        return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, active: e.target.checked } : item) };
                      })}
                      className="h-4 w-4 accent-orange-500"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:col-span-8 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="font-semibold">বাংলা শিরোনাম</span>
                    <input value={track.titleBn} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, titleBn: e.target.value } : item) };
                    })} className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">English title</span>
                    <input value={track.titleEn} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, titleEn: e.target.value } : item) };
                    })} className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Badge / short label</span>
                    <input value={track.badge} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, badge: e.target.value } : item) };
                    })} className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Admission label (বাংলা)</span>
                    <input value={track.statusTagBn || ''} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, statusTagBn: e.target.value } : item) };
                    })} placeholder="যেমন: ভর্তি চলছে" className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Admission label (English)</span>
                    <input value={track.statusTagEn || ''} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, statusTagEn: e.target.value } : item) };
                    })} placeholder="e.g. Admission open" className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Category destination</span>
                    <input value={track.category} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, category: e.target.value } : item) };
                    })} className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">ভর্তি / ব্যাচ স্ট্যাটাস (বাংলা)</span>
                    <input value={track.statusTagBn || ''} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, statusTagBn: e.target.value } : item) };
                    })} placeholder="ভর্তি চলছে" className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Admission / batch status (English)</span>
                    <input value={track.statusTagEn || ''} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, statusTagEn: e.target.value } : item) };
                    })} placeholder="Admission going on" className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Display order (1–6)</span>
                    <input type="number" min={1} max={6} step={1} value={track.order ?? index + 1} onChange={(e) => setDraft((prev) => {
                      const nextOrder = Math.min(6, Math.max(1, Math.trunc(Number(e.target.value) || 1)));
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, order: nextOrder } : item) };
                    })} className={`h-9 w-full rounded-lg border px-3 ${inputCls}`} />
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
                      <span className="text-[11px] font-semibold">Accent start</span>
                      <input type="color" aria-label={`Card ${index + 1} accent start`} value={track.colorFrom || '#EA580C'} onChange={(e) => setDraft((prev) => {
                        const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                        return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, colorFrom: e.target.value } : item) };
                      })} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent" />
                    </label>
                    <label className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
                      <span className="text-[11px] font-semibold">Accent end</span>
                      <input type="color" aria-label={`Card ${index + 1} accent end`} value={track.colorTo || '#C2410C'} onChange={(e) => setDraft((prev) => {
                        const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                        return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, colorTo: e.target.value } : item) };
                      })} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent" />
                    </label>
                  </div>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2">
                    <span className="text-[11px] font-semibold">Featured border</span>
                    <input type="checkbox" checked={Boolean(track.highlighted)} onChange={(e) => setDraft((prev) => {
                      const current = prev.heroTracks ?? (SEED_SITE_SETTINGS.heroTracks || []);
                      return { ...prev, heroTracks: current.map((item) => item.id === track.id ? { ...item, highlighted: e.target.checked } : item) };
                    })} className="h-4 w-4 accent-orange-500" />
                  </label>
                </div>
              </div>
            ))}
            <p className={`text-[10px] ${mutedText}`}>Changes are saved with the main Website CMS save action. Images should be landscape photos with the subject near the centre.</p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Hero Headline (EN)</label>
              <input
                value={draft.heroHeadline}
                onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Headline (BN)</label>
              <input
                value={draft.heroHeadlineBn || ''}
                onChange={(e) => setDraft({ ...draft, heroHeadlineBn: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Subheadline (EN)</label>
              <textarea
                rows={2}
                value={draft.heroSubheadline}
                onChange={(e) => setDraft({ ...draft, heroSubheadline: e.target.value })}
                className={`w-full p-2.5 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Subheadline (BN)</label>
              <textarea
                rows={2}
                value={draft.heroSubheadlineBn || ''}
                onChange={(e) => setDraft({ ...draft, heroSubheadlineBn: e.target.value })}
                className={`w-full p-2.5 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Explore CTA (EN)</label>
              <input
                value={draft.heroExploreCtaEn || ''}
                onChange={(e) => setDraft({ ...draft, heroExploreCtaEn: e.target.value })}
                placeholder="Explore Courses"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Explore CTA (BN)</label>
              <input
                value={draft.heroExploreCtaBn || ''}
                onChange={(e) => setDraft({ ...draft, heroExploreCtaBn: e.target.value })}
                placeholder="কোর্সগুলো দেখুন"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          <div className={`rounded-xl p-4 border space-y-4 ${subPanelCls}`} data-testid="admin-hero-typography-animation">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">Hero Typography Motion</p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>Reveal each English character smoothly from below. The completed text stays visible and does not restart in a loop.</p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={draft.heroTypographyAnimation?.enabled !== false}
                  onChange={(e) => setDraft((prev) => ({ ...prev, heroTypographyAnimation: { enabled: e.target.checked, headlineEnabled: prev.heroTypographyAnimation?.headlineEnabled !== false, subheadlineEnabled: prev.heroTypographyAnimation?.subheadlineEnabled !== false, durationMs: prev.heroTypographyAnimation?.durationMs ?? 620, staggerMs: prev.heroTypographyAnimation?.staggerMs ?? 24, riseDistancePx: prev.heroTypographyAnimation?.riseDistancePx ?? 22, headlineColorStart: prev.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF', headlineColorMiddle: prev.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24', headlineColorEnd: prev.heroTypographyAnimation?.headlineColorEnd ?? '#F97316', subheadlineColorStart: prev.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE', subheadlineColorEnd: prev.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD', glowColor: prev.heroTypographyAnimation?.glowColor ?? '#F59E0B', glowIntensity: prev.heroTypographyAnimation?.glowIntensity ?? 35 } }))}
                  className="w-4 h-4 accent-orange-500"
                />
                Enable animation
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                { key: 'headlineEnabled', label: 'Animate main heading' },
                { key: 'subheadlineEnabled', label: 'Animate description' },
              ] as const).map((item) => (
                <label key={item.key} className="flex items-center justify-between gap-2 rounded-lg border p-3 cursor-pointer">
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={draft.heroTypographyAnimation?.[item.key] !== false}
                    onChange={(e) => setDraft((prev) => ({ ...prev, heroTypographyAnimation: { enabled: prev.heroTypographyAnimation?.enabled !== false, headlineEnabled: item.key === 'headlineEnabled' ? e.target.checked : prev.heroTypographyAnimation?.headlineEnabled !== false, subheadlineEnabled: item.key === 'subheadlineEnabled' ? e.target.checked : prev.heroTypographyAnimation?.subheadlineEnabled !== false, durationMs: prev.heroTypographyAnimation?.durationMs ?? 620, staggerMs: prev.heroTypographyAnimation?.staggerMs ?? 24, riseDistancePx: prev.heroTypographyAnimation?.riseDistancePx ?? 22, headlineColorStart: prev.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF', headlineColorMiddle: prev.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24', headlineColorEnd: prev.heroTypographyAnimation?.headlineColorEnd ?? '#F97316', subheadlineColorStart: prev.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE', subheadlineColorEnd: prev.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD', glowColor: prev.heroTypographyAnimation?.glowColor ?? '#F59E0B', glowIntensity: prev.heroTypographyAnimation?.glowIntensity ?? 35 } }))}
                    className="w-4 h-4 accent-orange-500"
                  />
                </label>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {([
                { key: 'durationMs', label: 'Letter rise duration', min: 120, max: 1800, step: 20, suffix: ' ms', fallback: 620 },
                { key: 'staggerMs', label: 'Delay between letters', min: 0, max: 120, step: 1, suffix: ' ms', fallback: 24 },
                { key: 'riseDistancePx', label: 'Rise distance', min: 0, max: 80, step: 1, suffix: ' px', fallback: 22 },
              ] as const).map((item) => (
                <label key={item.key} className="block space-y-1">
                  <span className="flex justify-between gap-2"><span>{item.label}</span><strong className="text-orange-400">{draft.heroTypographyAnimation?.[item.key] ?? item.fallback}{item.suffix}</strong></span>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    value={draft.heroTypographyAnimation?.[item.key] ?? item.fallback}
                    onChange={(e) => setDraft((prev) => ({ ...prev, heroTypographyAnimation: { enabled: prev.heroTypographyAnimation?.enabled !== false, headlineEnabled: prev.heroTypographyAnimation?.headlineEnabled !== false, subheadlineEnabled: prev.heroTypographyAnimation?.subheadlineEnabled !== false, durationMs: item.key === 'durationMs' ? Number(e.target.value) : prev.heroTypographyAnimation?.durationMs ?? 620, staggerMs: item.key === 'staggerMs' ? Number(e.target.value) : prev.heroTypographyAnimation?.staggerMs ?? 24, riseDistancePx: item.key === 'riseDistancePx' ? Number(e.target.value) : prev.heroTypographyAnimation?.riseDistancePx ?? 22, headlineColorStart: prev.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF', headlineColorMiddle: prev.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24', headlineColorEnd: prev.heroTypographyAnimation?.headlineColorEnd ?? '#F97316', subheadlineColorStart: prev.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE', subheadlineColorEnd: prev.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD', glowColor: prev.heroTypographyAnimation?.glowColor ?? '#F59E0B', glowIntensity: prev.heroTypographyAnimation?.glowIntensity ?? 35 } }))}
                    className="w-full accent-orange-500"
                  />
                </label>
              ))}
            </div>
            <div className="space-y-3 rounded-xl border border-white/10 p-3">
              <p className="font-bold">Typography Colors & Glow</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {([
                  { key: 'headlineColorStart', label: 'Heading start' },
                  { key: 'headlineColorMiddle', label: 'Heading middle' },
                  { key: 'headlineColorEnd', label: 'Heading end' },
                  { key: 'subheadlineColorStart', label: 'Description start' },
                  { key: 'subheadlineColorEnd', label: 'Description end' },
                  { key: 'glowColor', label: 'Heading glow' },
                ] as const).map((item) => (
                  <label key={item.key} className="flex items-center justify-between gap-3 rounded-lg border p-2.5">
                    <span className="text-xs font-medium">{item.label}</span>
                    <input
                      type="color"
                      aria-label={item.label}
                      value={draft.heroTypographyAnimation?.[item.key] ?? ({ headlineColorStart: '#FFFFFF', headlineColorMiddle: '#FBBF24', headlineColorEnd: '#F97316', subheadlineColorStart: '#E0F2FE', subheadlineColorEnd: '#93C5FD', glowColor: '#F59E0B' }[item.key])}
                      onChange={(e) => setDraft((prev) => ({ ...prev, heroTypographyAnimation: { enabled: prev.heroTypographyAnimation?.enabled !== false, headlineEnabled: prev.heroTypographyAnimation?.headlineEnabled !== false, subheadlineEnabled: prev.heroTypographyAnimation?.subheadlineEnabled !== false, durationMs: prev.heroTypographyAnimation?.durationMs ?? 620, staggerMs: prev.heroTypographyAnimation?.staggerMs ?? 24, riseDistancePx: prev.heroTypographyAnimation?.riseDistancePx ?? 22, headlineColorStart: item.key === 'headlineColorStart' ? e.target.value : prev.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF', headlineColorMiddle: item.key === 'headlineColorMiddle' ? e.target.value : prev.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24', headlineColorEnd: item.key === 'headlineColorEnd' ? e.target.value : prev.heroTypographyAnimation?.headlineColorEnd ?? '#F97316', subheadlineColorStart: item.key === 'subheadlineColorStart' ? e.target.value : prev.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE', subheadlineColorEnd: item.key === 'subheadlineColorEnd' ? e.target.value : prev.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD', glowColor: item.key === 'glowColor' ? e.target.value : prev.heroTypographyAnimation?.glowColor ?? '#F59E0B', glowIntensity: prev.heroTypographyAnimation?.glowIntensity ?? 35 } }))}
                      className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </label>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="flex justify-between text-xs"><span>Heading glow intensity</span><strong className="text-orange-400">{draft.heroTypographyAnimation?.glowIntensity ?? 35}%</strong></span>
                <input
                  type="range" min="0" max="100" step="1"
                  value={draft.heroTypographyAnimation?.glowIntensity ?? 35}
                  onChange={(e) => setDraft((prev) => ({ ...prev, heroTypographyAnimation: { enabled: prev.heroTypographyAnimation?.enabled !== false, headlineEnabled: prev.heroTypographyAnimation?.headlineEnabled !== false, subheadlineEnabled: prev.heroTypographyAnimation?.subheadlineEnabled !== false, durationMs: prev.heroTypographyAnimation?.durationMs ?? 620, staggerMs: prev.heroTypographyAnimation?.staggerMs ?? 24, riseDistancePx: prev.heroTypographyAnimation?.riseDistancePx ?? 22, headlineColorStart: prev.heroTypographyAnimation?.headlineColorStart ?? '#FFFFFF', headlineColorMiddle: prev.heroTypographyAnimation?.headlineColorMiddle ?? '#FBBF24', headlineColorEnd: prev.heroTypographyAnimation?.headlineColorEnd ?? '#F97316', subheadlineColorStart: prev.heroTypographyAnimation?.subheadlineColorStart ?? '#E0F2FE', subheadlineColorEnd: prev.heroTypographyAnimation?.subheadlineColorEnd ?? '#93C5FD', glowColor: prev.heroTypographyAnimation?.glowColor ?? '#F59E0B', glowIntensity: Number(e.target.value) } }))}
                  className="w-full accent-orange-500"
                />
              </label>
            </div>
            <div className="rounded-xl border border-orange-400/25 bg-black/30 p-4">
              <p className="text-[10px] uppercase tracking-wider text-orange-300 font-bold mb-2">Preview</p>
              <p className="text-lg sm:text-xl font-extrabold text-white">{draft.heroHeadline || 'Master English for IELTS, Career & Global Fluency'}</p>
              <p className="mt-2 text-xs text-slate-300">{draft.heroSubheadline || 'Structured video lessons, live interactive batches, timed exams, and verified certificates built for Bangladeshi learners at Alom’s English Center.'}</p>
            </div>
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold disabled:opacity-50">
                <Save className="inline w-4 h-4 mr-1" />{saving ? 'Saving...' : 'Save Typography Settings'}
              </button>
            </div>
          </div>



          <section className={`rounded-xl p-4 border space-y-4 ${subPanelCls}`} data-testid="admin-admission-banner-crud">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">Homepage Admission Banner — Content Manager</p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>Create, edit, publish, hide or remove the admission call-to-action section below the homepage testimonials.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setDraft((prev) => ({ ...prev, admissionBanner: { ...SEED_SITE_SETTINGS.admissionBanner!, enabled: true } }))} className="rounded-lg border border-emerald-500/30 px-3 py-2 text-[11px] font-bold text-emerald-400">Create / Restore Banner</button>
                <button type="button" onClick={async () => {
                  if (!(await confirmAction('Remove the homepage admission banner content? You can restore the default banner later.'))) return;
                  updateAdmission({ enabled: false, badgeBn: '', badgeEn: '', headlineBn: '', headlineEn: '', subBn: '', subEn: '', ctaBn: '', ctaEn: '', imageUrl: '' });
                }} className="rounded-lg border border-rose-500/30 px-3 py-2 text-[11px] font-bold text-rose-400">Remove Banner</button>
              </div>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2">
              <span className="text-xs font-semibold">Show admission banner on homepage</span>
              <input type="checkbox" checked={admission.enabled !== false} onChange={(e) => updateAdmission({ enabled: e.target.checked })} className="h-4 w-4 accent-orange-500" />
            </label>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1"><span className="block text-xs font-semibold">Badge (Bangla)</span><input value={admission.badgeBn || ''} onChange={(e) => updateAdmission({ badgeBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Badge (English)</span><input value={admission.badgeEn || ''} onChange={(e) => updateAdmission({ badgeEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Headline (Bangla)</span><input value={admission.headlineBn || ''} onChange={(e) => updateAdmission({ headlineBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Headline (English)</span><input value={admission.headlineEn || ''} onChange={(e) => updateAdmission({ headlineEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Description (Bangla)</span><textarea rows={3} value={admission.subBn || ''} onChange={(e) => updateAdmission({ subBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Description (English)</span><textarea rows={3} value={admission.subEn || ''} onChange={(e) => updateAdmission({ subEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Button (Bangla)</span><input value={admission.ctaBn || ''} onChange={(e) => updateAdmission({ ctaBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block text-xs font-semibold">Button (English)</span><input value={admission.ctaEn || ''} onChange={(e) => updateAdmission({ ctaEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
            </div>
            <ImagePickerField label="Admission banner image" value={admission.imageUrl || ''} onChange={(imageUrl) => updateAdmission({ imageUrl })} isDark={isDark} folder="homepage-admission" />
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings({ admissionBanner: admission })} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><Save className="mr-1 inline h-4 w-4" />{saving ? 'Saving...' : 'Save Admission Banner'}</button>
            </div>
          </section>

          <div className={`rounded-xl p-4 border space-y-3 ${subPanelCls}`}>
            <p className="font-bold">Impact Counter Metrics</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold mb-1">Active Learners</label>
                <input
                  type="number"
                  value={stats.activeLearners}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      statsCounters: { ...stats, activeLearners: Number(e.target.value || 0) },
                    })
                  }
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Rating Score</label>
                <input
                  type="number"
                  step="0.1"
                  max={5}
                  value={stats.ratingScore}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      statsCounters: { ...stats, ratingScore: Number(e.target.value || 4.9) },
                    })
                  }
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Success Rate %</label>
                <input
                  type="number"
                  max={100}
                  value={stats.successRatePercent}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      statsCounters: { ...stats, successRatePercent: Number(e.target.value || 96) },
                    })
                  }
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Campus Branches</label>
                <input
                  type="number"
                  value={stats.campusBranches}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      statsCounters: { ...stats, campusBranches: Number(e.target.value || 4) },
                    })
                  }
                  className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: CAMPUSES & GLOBAL NOTICES */}
      {(cmsTab === 'branches' || cmsTab === 'classroom_programmes' || cmsTab === 'notices') && (
        <div className="space-y-6 text-xs">
          {cmsTab === 'branches' && (
          <>
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Campus Branches</h3>
              <button
                type="button"
                onClick={() => {
                  const next: CampusItem = {
                    id: `camp-${Date.now()}`,
                    nameBn: 'নতুন ক্যাম্পাস',
                    nameEn: 'New Campus Branch',
                    addressBn: 'ঢাকা, বাংলাদেশ',
                    addressEn: 'Dhaka, Bangladesh',
                    city: 'Dhaka',
                    phone: '+8801711000000',
                    active: true,
                    suspended: false,
                    footerVisible: true,
                  };
                  setDraft({ ...draft, campuses: [...(draft.campuses || []), next] });
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Branch</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(draft.campuses || []).map((c) => (
                <div key={c.id} className={`rounded-xl border p-3.5 space-y-2 ${subPanelCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{c.nameEn}</span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.active !== false && !c.suspended}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              campuses: (draft.campuses || []).map((item) =>
                                item.id === c.id
                                  ? { ...item, active: e.target.checked, suspended: !e.target.checked }
                                  : item
                              ),
                            })
                          }
                          className="accent-orange-500"
                        />
                        <span>Active</span>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!(await confirmAction(`Remove campus branch "${c.nameEn}" from website settings?`))) return;
                          setDraft({
                            ...draft,
                            campuses: (draft.campuses || []).filter((item) => item.id !== c.id),
                          });
                        }}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2">
                    <span className="font-semibold">Show this active branch in website footer</span>
                    <input
                      type="checkbox"
                      checked={c.footerVisible !== false}
                      disabled={c.active === false || c.suspended === true}
                      onChange={(e) => setDraft((prev) => ({
                        ...prev,
                        campuses: (prev.campuses || []).map((item) => item.id === c.id ? { ...item, footerVisible: e.target.checked } : item),
                      }))}
                      className="h-4 w-4 accent-orange-500"
                    />
                  </label>
                  <ImagePickerField
                    label="Branch card image"
                    value={c.imageUrl || ''}
                    onChange={(imageUrl) => setDraft((prev) => ({
                      ...prev,
                      campuses: (prev.campuses || []).map((item) => item.id === c.id ? { ...item, imageUrl } : item),
                    }))}
                    folder="campus-branches"
                    isDark={isDark}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={c.nameEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          campuses: (draft.campuses || []).map((item) =>
                            item.id === c.id ? { ...item, nameEn: e.target.value } : item
                          ),
                        })
                      }
                      placeholder="Name EN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={c.nameBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          campuses: (draft.campuses || []).map((item) =>
                            item.id === c.id ? { ...item, nameBn: e.target.value } : item
                          ),
                        })
                      }
                      placeholder="Name BN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={c.addressEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          campuses: (draft.campuses || []).map((item) =>
                            item.id === c.id ? { ...item, addressEn: e.target.value } : item
                          ),
                        })
                      }
                      placeholder="Address EN"
                      className={`h-8 px-2.5 rounded border col-span-2 ${inputCls}`}
                    />
                    <input
                      value={c.addressBn || ''}
                      onChange={(e) => setDraft((prev) => ({
                        ...prev,
                        campuses: (prev.campuses || []).map((item) => item.id === c.id ? { ...item, addressBn: e.target.value } : item),
                      }))}
                      placeholder="Address BN"
                      className={`h-8 px-2.5 rounded border col-span-2 ${inputCls}`}
                    />
                    <input
                      value={c.city || ''}
                      onChange={(e) => setDraft((prev) => ({
                        ...prev,
                        campuses: (prev.campuses || []).map((item) => item.id === c.id ? { ...item, city: e.target.value } : item),
                      }))}
                      placeholder="City"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={c.phone || ''}
                      onChange={(e) => setDraft((prev) => ({
                        ...prev,
                        campuses: (prev.campuses || []).map((item) => item.id === c.id ? { ...item, phone: e.target.value } : item),
                      }))}
                      placeholder="Phone"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          </>
          )}
          {cmsTab === 'classroom_programmes' && (
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between gap-3">
              <div><h3 className="text-base font-extrabold">Classroom Programme Cards</h3><p className="mt-1 text-[11px] text-slate-400">Manage all programme cards displayed on the homepage. Reuses the existing CMS and Media Library.</p></div>
              <button type="button" onClick={() => {
                const next: import('../types/lms').OfflineProgramCard = { id: `prog-${Date.now()}`, titleBn: 'নতুন প্রোগ্রাম', titleEn: 'New Programme', audienceBn: 'শ্রেণি বা লক্ষ্য লিখুন', audienceEn: 'Add class or audience', category: 'Spoken English', imageUrl: '', highlighted: false, active: true };
                setDraft((prev) => ({ ...prev, offlinePrograms: [...(prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []), next] }));
              }} className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add Programme</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(draft.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((program) => (
                <div key={program.id} className={`rounded-xl border p-3.5 space-y-3 ${subPanelCls}`}>
                  <div className="flex items-center justify-between gap-2"><strong>{program.titleEn}</strong><div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={program.active !== false} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, active: e.target.checked } : item) }))} className="accent-orange-500" />Active</label>
                    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={Boolean(program.highlighted)} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, highlighted: e.target.checked } : item) }))} className="accent-orange-500" />Featured</label>
                    <button type="button" onClick={async () => { if (!(await confirmAction(`Delete programme "${program.titleEn}"?`))) return; setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).filter((item) => item.id !== program.id) })); }} className="text-rose-400 hover:underline">Delete</button>
                  </div></div>
                  <ImagePickerField label="Programme card image" value={program.imageUrl || ''} onChange={(imageUrl) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, imageUrl } : item) }))} folder="classroom-programmes" isDark={isDark} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={program.titleBn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, titleBn: e.target.value } : item) }))} placeholder="Programme title BN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.titleEn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, titleEn: e.target.value } : item) }))} placeholder="Programme title EN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.audienceBn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, audienceBn: e.target.value } : item) }))} placeholder="Audience BN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.audienceEn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, audienceEn: e.target.value } : item) }))} placeholder="Audience EN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.category} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, category: e.target.value } : item) }))} placeholder="Category / track" className={`h-8 px-2.5 rounded border sm:col-span-2 ${inputCls}`} />
                  </div>
                  <details className="rounded-xl border border-white/10 p-3">
                    <summary className="cursor-pointer text-xs font-extrabold text-orange-300">Card Typography &amp; Image Controls</summary>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {([
                        ['titleFontSize','Title size (px)',12,24],['titleFontWeight','Title weight',500,900],
                        ['audienceFontSize','Inner text size (px)',10,24],['badgeFontSize','Badge size (px)',9,18],
                        ['imageOpacity','Image opacity (%)',0,100],
                      ] as const).map(([key,label,min,max]) => <label key={key} className="space-y-1 text-[10px] font-semibold">{label}<input type="number" min={min} max={max} value={program[key] ?? (key === 'titleFontSize' ? 14 : key === 'titleFontWeight' ? 700 : key === 'audienceFontSize' ? 12 : key === 'badgeFontSize' ? 10 : 35)} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)) } : item) }))} className={`h-9 w-full rounded border px-2 ${inputCls}`} /></label>)}
                      <label className="space-y-1 text-[10px] font-semibold">Image fit<select value={program.imageFit || 'cover'} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, imageFit: e.target.value as 'cover' | 'contain' } : item) }))} className={`h-9 w-full rounded border px-2 ${inputCls}`}><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
                      <label className="space-y-1 text-[10px] font-semibold">Text alignment<select value={program.textAlign || 'center'} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, textAlign: e.target.value as 'left' | 'center' | 'right' } : item) }))} className={`h-9 w-full rounded border px-2 ${inputCls}`}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
                      {(['colorFrom','colorTo','titleColor','audienceColor','badgeTextColor'] as const).map((key) => <label key={key} className="space-y-1 text-[10px] font-semibold">{({colorFrom:'Image background start',colorTo:'Image background end',titleColor:'Title color',audienceColor:'Audience text color',badgeTextColor:'Badge text color'})[key]}<span className={`flex h-9 items-center gap-2 rounded border px-2 ${inputCls}`}><input type="color" value={program[key] || ({colorFrom:'#3B82F6',colorTo:'#1D4ED8',titleColor:'#FFFFFF',audienceColor:'#CBD5E1',badgeTextColor:'#FFFFFF'})[key]} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, [key]: e.target.value } : item) }))} className="h-6 w-8 bg-transparent" /><code>{program[key] || 'Theme default'}</code></span></label>)}
                      {([
                        ['titleFontWeightBn','বাংলা শিরোনামের Bold (500–900)',800],
                        ['titleFontWeightEn','English title bold (500–900)',800],
                        ['audienceFontWeightBn','বাংলা ভেতরের লেখার Bold',700],
                        ['audienceFontWeightEn','English inner text bold',700],
                      ] as const).map(([key,label,fallback]) => <label key={key} className="space-y-1 text-[10px] font-semibold">{label}<input type="number" min={500} max={900} step={100} value={program[key] ?? fallback} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, [key]: Math.max(500, Math.min(900, Number(e.target.value) || 500)) } : item) }))} className={`h-9 w-full rounded border px-2 ${inputCls}`} /></label>)}
                    </div>
                    <p className="mt-2 text-[10px] text-slate-400">Changes are saved with the existing Website CMS Publish action. Image uploads continue to use Media Library.</p>
                  </details>
                </div>
              ))}
            </div>
          </div>

          )}
          {cmsTab === 'notices' && (
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Global Notices &amp; Announcements</h3>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    notices: [
                      {
                        id: `not-${Date.now()}`,
                        branchName: 'All Campuses',
                        titleBn: 'নতুন ব্যাচ নোটিশ',
                        titleEn: 'New Batch Announcement',
                        bodyBn: 'বিস্তারিত নোটিশ লিখুন...',
                        bodyEn: 'Enter notice details...',
                        dateLabel: new Date().toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }),
                        pinned: false,
                        active: true,
                      },
                      ...(draft.notices || []),
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Notice</span>
              </button>
            </div>
            <div className="space-y-3">
              {(draft.notices || []).map((n) => (
                <div key={n.id} className={`rounded-xl border p-3.5 space-y-2 ${subPanelCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={n.titleEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).map((x) =>
                            x.id === n.id ? { ...x, titleEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`flex-1 h-8 px-2.5 rounded border font-bold ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!(await confirmAction(`Delete notice "${n.titleEn || n.titleBn}"?`))) return;
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).filter((x) => x.id !== n.id),
                        });
                      }}
                      className="p-1.5 rounded bg-rose-500/20 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={n.titleBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).map((x) =>
                            x.id === n.id ? { ...x, titleBn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Notice Title BN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={n.branchName || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).map((x) =>
                            x.id === n.id ? { ...x, branchName: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Branch Name"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={n.bodyEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).map((x) =>
                            x.id === n.id ? { ...x, bodyEn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Body EN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={n.bodyBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notices: (draft.notices || []).map((x) =>
                            x.id === n.id ? { ...x, bodyBn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Body BN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}
        </div>
      )}

      {/* Separate Faculty, Testimonials and FAQ managers */}
      {(cmsTab === 'faculty' || cmsTab === 'testimonials' || cmsTab === 'faq') && (
        <div className="space-y-6 text-xs">
          {cmsTab === 'faculty' && (
          <section className={`rounded-2xl p-5 sm:p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-base font-extrabold">Faculty Mentor Profiles</h3><p className={`mt-1 text-[11px] ${mutedText}`}>Compact directory · edit profiles in a focused side panel.</p></div>
              <button type="button" onClick={() => {
                const nextTeacher: TeacherProfile = { id: `teacher-${Date.now()}`, name: '', nameBn: '', title: '', titleBn: '', specialty: '', specialtyBn: '', imageUrl: '', studentsCount: 0, rating: 5, experienceYears: '', subjects: '', isFeatured: false, displayOrder: (draft.teachers || []).reduce((max, item) => Math.max(max, Number(item.displayOrder || 0)), 0) + 1, campusLabel: '', demoVideoUrl: '', bioEn: '', active: true };
                setDraft((current) => ({ ...current, teachers: [...(current.teachers || []), nextTeacher] }));
                setEditingTeacherId(nextTeacher.id); setTeacherEditorTab('basic'); setTeacherEditorLanguage('en');
              }} className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold inline-flex items-center gap-2"><Plus className="w-4 h-4"/> Add Mentor</button>
            </div>
            {teacherEditorNotice && <p className="rounded-lg bg-emerald-500/10 text-emerald-500 px-3 py-2">{teacherEditorNotice}</p>}
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"/><input value={teacherSearch} onChange={(event) => setTeacherSearch(event.target.value)} placeholder="Search mentor name, expertise or branch..." className={`w-full h-10 pl-9 pr-3 rounded-xl border ${inputCls}`}/></label>
              <span className={`inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-500/15 ${mutedText}`}><Users className="w-4 h-4"/> {(draft.teachers || []).length} mentors</span>
            </div>
            {(() => {
              const allTeachers = draft.teachers || [];
              const duplicateGroups = new Map<string, TeacherProfile[]>();
              allTeachers.forEach((teacher) => { const key = normalizeTeacherName(teacher.name); if (!key) return; duplicateGroups.set(key, [...(duplicateGroups.get(key) || []), teacher]); });
              const duplicates = [...duplicateGroups.values()].filter((group) => group.length > 1);
              const filtered = allTeachers.filter((teacher) => !teacherSearch.trim() || [teacher.name, teacher.title, teacher.specialty, teacher.subjects, teacher.location].some((value) => (value || '').toLowerCase().includes(teacherSearch.trim().toLowerCase())));
              return <>
                {duplicates.length > 0 && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2"><p className="font-bold text-amber-500">{duplicates.length} possible duplicate mentor group(s) found</p>{duplicates.map((group) => <div key={group[0].id} className="flex flex-wrap items-center justify-between gap-2"><span>{group[0].name || 'Unnamed mentor'} · {group.length} profiles</span><button type="button" onClick={() => mergeDuplicateTeachers(group[0].name)} className="rounded-lg bg-amber-500 px-3 py-1.5 text-white font-bold">Merge duplicates</button></div>)}</div>}
                {filtered.length === 0 ? <div className={`rounded-xl border border-dashed border-slate-500/25 p-8 text-center ${mutedText}`}>No mentor profiles match this search.</div> : <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
                  {filtered.map((teacher) => <article key={teacher.id} className={`rounded-2xl border p-4 flex flex-col items-center text-center gap-2 ${subPanelCls}`}>
                    <div className="relative"><div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-orange-500/15 bg-slate-500/10">{teacher.imageUrl ? <img src={resolveCdnImageUrl(teacher.imageUrl)} alt={teacher.name} className="w-full h-full object-cover"/> : <div className="w-full h-full flex items-center justify-center text-2xl font-black text-slate-400">{teacher.name?.slice(0,1) || '?'}</div>}</div><span className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 ${isDark ? 'border-slate-900' : 'border-white'} ${teacher.active === false ? 'bg-slate-400' : 'bg-emerald-500'}`}/></div>
                    <div className="w-full min-w-0"><h4 className="font-extrabold text-sm truncate">{teacher.name || 'New Mentor'}</h4><p className={`mt-0.5 text-[11px] line-clamp-2 ${mutedText}`}>{teacher.title || 'Designation not set'}</p></div>
                    <div className="flex flex-wrap justify-center gap-1 min-h-6">{splitTeacherTags(teacher.specialty).slice(0,3).map((tag) => <span key={tag} className="rounded-full bg-orange-500/10 text-orange-500 px-2 py-1 text-[9px] font-bold">{tag}</span>)}</div>
                    <div className={`flex items-center justify-center gap-3 text-[10px] ${mutedText}`}><span className="inline-flex items-center gap-1"><Users className="w-3 h-3"/> {Number(teacher.studentsCount || 0).toLocaleString('en-US')} students</span><span className="inline-flex items-center gap-1"><Briefcase className="w-3 h-3"/> {teacher.experienceYears || '—'} yrs exp</span></div>
                    <div className="w-full mt-1 flex items-center justify-between border-t border-slate-500/10 pt-3"><label className="inline-flex items-center gap-2 font-semibold"><input type="checkbox" checked={teacher.active !== false} onChange={(event) => updateTeacher(teacher.id,{active:event.target.checked})} className="accent-orange-500"/> Active</label><button type="button" onClick={() => { setEditingTeacherId(teacher.id); setTeacherEditorTab('basic'); setTeacherEditorLanguage('en'); }} className="rounded-lg bg-orange-500 px-3 py-2 text-white font-bold">Edit Profile</button></div>
                  </article>)}
                </div>}
              </>;
            })()}
          </section>
          )}
          {cmsTab === 'faculty' && editingTeacherId && (() => {
            const teacher = (draft.teachers || []).find((item) => item.id === editingTeacherId);
            if (!teacher) return null;
            const field = (label: string, key: keyof TeacherProfile, value: string | number, type: 'text' | 'number' = 'text', placeholder = '') => <label className="block space-y-1.5"><span className="font-bold">{label}</span><input type={type} value={value ?? ''} placeholder={placeholder} onChange={(event) => updateTeacher(teacher.id,{[key]:type === 'number' ? Number(event.target.value || 0) : event.target.value} as Partial<TeacherProfile>)} className={`w-full h-10 rounded-xl border px-3 ${inputCls}`}/></label>;
            const textArea = (label: string, key: keyof TeacherProfile, value: string) => <label className="block space-y-1.5"><span className="font-bold">{label}</span><textarea rows={3} value={value || ''} onChange={(event) => updateTeacher(teacher.id,{[key]:event.target.value} as Partial<TeacherProfile>)} className={`w-full rounded-xl border p-3 ${inputCls}`}/></label>;
            const activeTags = splitTeacherTags(teacher.specialty);
            const subjectTags = splitTeacherTags(teacher.subjects);
            return createPortal(<div className="fixed inset-0 z-[100] flex justify-end bg-slate-950/55 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if(event.target === event.currentTarget) setEditingTeacherId(null); }}>
              <aside className={`h-full w-full min-w-0 max-w-2xl overflow-x-hidden overflow-y-auto shadow-2xl border-l ${isDark ? 'bg-slate-950 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
                <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-500/15 px-5 py-4 backdrop-blur-xl bg-inherit"><div><h3 className="text-base font-extrabold">{teacher.name || 'New Mentor'}</h3><p className={`text-[10px] ${mutedText}`}>Mentor profile editor</p></div><button type="button" onClick={() => setEditingTeacherId(null)} aria-label="Close mentor editor" className="rounded-xl border border-slate-500/20 p-2"><X className="w-4 h-4"/></button></div>
                <div className="min-w-0 p-5 space-y-5">
                  <div className={`min-w-0 rounded-2xl border p-4 flex flex-col lg:flex-row items-center gap-4 ${subPanelCls}`}>
                    <div className="w-24 h-24 shrink-0 rounded-full overflow-hidden ring-4 ring-orange-500/15 bg-slate-500/10">{teacher.imageUrl ? <img src={resolveCdnImageUrl(teacher.imageUrl)} alt={teacher.name} className="w-full h-full object-cover"/> : <div className="w-full h-full flex items-center justify-center text-2xl text-slate-400">AEC</div>}</div>
                    <div className="flex-1 min-w-0 text-center sm:text-left"><p className="font-extrabold">Avatar & Live Card Preview</p><p className={`text-[10px] mt-1 ${mutedText}`}>{teacher.name || 'Mentor name'} · {teacher.title || 'Designation'}</p><p className={`text-[10px] mt-1 ${mutedText}`}>{activeTags.join(' · ') || 'Select expertise tags'} · {Number(teacher.studentsCount || 0).toLocaleString('en-US')} students · {teacher.experienceYears || '—'} yrs exp</p></div>
                    <div className="w-full min-w-0 lg:w-72"><ImagePickerField label="Upload / Replace Avatar" value={teacher.imageUrl || ''} onChange={(url) => updateTeacher(teacher.id,{imageUrl:url})} isDark={isDark} folder="faculty"/></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-500/10 pb-3">{([{id:'basic',label:'Basic'},{id:'expertise',label:'Expertise & Stats'},{id:'contact',label:'Contact & Visibility'}] as const).map((item) => <button key={item.id} type="button" onClick={() => setTeacherEditorTab(item.id)} className={`rounded-xl px-3 py-2 font-bold ${teacherEditorTab === item.id ? 'bg-orange-500 text-white' : 'bg-slate-500/10'}`}>{item.label}</button>)}<span className="flex-1"/><button type="button" onClick={() => setTeacherEditorLanguage(teacherEditorLanguage === 'en' ? 'bn' : 'en')} className="rounded-xl border border-slate-500/20 px-3 py-2 inline-flex items-center gap-1.5"><Languages className="w-3.5 h-3.5"/>{teacherEditorLanguage.toUpperCase()}</button></div>
                  {teacherEditorTab === 'basic' && <div className="space-y-4"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{teacherEditorLanguage === 'en' ? <>{field('Full Name (English)','name',teacher.name)}{field('Designation / Job Title (English)','title',teacher.title)}{field('Specialty Display (English)','specialty',teacher.specialty)}{textArea('Short Biography (English)','bioEn',teacher.bioEn || '')}</> : <>{field('পূর্ণ নাম (বাংলা)','nameBn',teacher.nameBn || '')}{field('পদবি (বাংলা)','titleBn',teacher.titleBn || '')}{field('বিশেষত্ব (বাংলা)','specialtyBn',teacher.specialtyBn || '')}{textArea('সংক্ষিপ্ত পরিচিতি (বাংলা)','bioBn',teacher.bioBn || '')}</>}</div></div>}
                  {teacherEditorTab === 'expertise' && <div className="space-y-4">
                    <div className="space-y-2"><p className="font-bold">Assigned Tracks / Expertise Tags</p><div className="flex flex-wrap gap-2">{teacherTagOptions.map((tag) => <button key={tag} type="button" onClick={() => toggleTeacherTag(teacher.id,'specialty',tag)} className={`rounded-full border px-3 py-1.5 ${activeTags.includes(tag) ? 'bg-orange-500 border-orange-500 text-white' : 'border-slate-500/20'}`}>{tag}</button>)}</div></div>
                    <div className="space-y-2"><p className="font-bold">Subjects / Teaching Categories</p><div className="flex flex-wrap gap-2">{teacherTagOptions.map((tag) => <button key={tag} type="button" onClick={() => toggleTeacherTag(teacher.id,'subjects',tag)} className={`rounded-full border px-3 py-1.5 ${subjectTags.includes(tag) ? 'bg-sky-500 border-sky-500 text-white' : 'border-slate-500/20'}`}>{tag}</button>)}</div></div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{field('Qualifications','qualifications',teacher.qualifications || '')}{field('Experience (years)','experienceYears',teacher.experienceYears || '')}{field('Students Count','studentsCount',teacher.studentsCount || 0,'number')}{field('Mentor Rating (out of 5)','rating',teacher.rating || 5,'number')}{field('Display Order (lower appears first)','displayOrder',teacher.displayOrder ?? 999,'number')}</div>
                  </div>}
                  {teacherEditorTab === 'contact' && <div className="space-y-4"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{field('Public Email','email',teacher.email || '')}{field('Public Phone','phone',teacher.phone || '')}{field('Branch / Location','location',teacher.location || '')}{field('Campus Label (e.g. ECB Chattar, Dhaka / Online Live)','campusLabel',teacher.campusLabel || '')}{field('Demo Video URL (YouTube / Vimeo)','demoVideoUrl',teacher.demoVideoUrl || '')}{field('Related Course IDs (comma separated)','courseIds',teacher.courseIds || '')}</div><label className="flex items-center justify-between rounded-xl border border-orange-500/20 bg-orange-500/5 p-3"><span className="font-bold">Featured / Founder Spotlight</span><input type="checkbox" checked={teacher.isFeatured === true} onChange={(event) => updateTeacher(teacher.id,{isFeatured:event.target.checked})} className="w-5 h-5 accent-orange-500"/></label><label className="flex items-center justify-between rounded-xl border border-slate-500/15 p-3"><span className="font-bold">Profile visibility</span><span className="inline-flex items-center gap-2"><span className={teacher.active === false ? 'text-slate-400' : 'text-emerald-500'}>{teacher.active === false ? 'Inactive' : 'Active'}</span><input type="checkbox" checked={teacher.active !== false} onChange={(event) => updateTeacher(teacher.id,{active:event.target.checked})} className="w-5 h-5 accent-orange-500"/></span></label><div className="pt-4 border-t border-rose-500/20"><button type="button" onClick={async () => { if (!(await confirmAction(`Remove mentor profile “${teacher.name}”? This change will be saved when you publish Site Settings.`))) return; setDraft((current) => ({...current,teachers:(current.teachers || []).filter((item) => item.id !== teacher.id)})); setEditingTeacherId(null); }} className="rounded-xl border border-rose-500/30 px-4 py-2.5 text-rose-500 font-bold inline-flex items-center gap-2"><Trash2 className="w-4 h-4"/> Remove Mentor Profile</button></div></div>}
                  <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-500/15 bg-inherit py-4"><button type="button" onClick={() => setEditingTeacherId(null)} className="rounded-xl border border-slate-500/20 px-4 py-2.5 font-bold">Close</button><button type="button" onClick={() => { setEditingTeacherId(null); setTeacherEditorNotice('Mentor changes are saved in the Site Settings draft. Use Publish Live to apply them to the website.'); }} className="rounded-xl bg-orange-500 px-4 py-2.5 text-white font-bold">Done Editing</button></div>
                </div>
              </aside>
            </div>, document.body);
          })()}
          {cmsTab === 'testimonials' && (
          <>
          {/* Testimonials CRUD */}
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Student &amp; Parent Testimonials</h3>
              <button
                type="button"
                onClick={() => {
                  const nextItem: TestimonialItem = {
                    id: `testi-${Date.now()}`,
                    nameEn: 'Student Name',
                    nameBn: 'শিক্ষার্থীর নাম',
                    roleEn: 'IELTS Band 8.0 Achiever',
                    roleBn: 'IELTS ব্যান্ড ৮.০ অর্জনকারী',
                    quoteEn: 'Focused feedback and mock tests helped me improve quickly.',
                    quoteBn: 'নিয়মিত মক টেস্ট ও মেন্টর ফিডব্যাক আমাকে দ্রুত উন্নতিতে সাহায্য করেছে।',
                  };
                  setDraft({ ...draft, testimonials: [...(draft.testimonials || []), nextItem] });
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Testimonial</span>
              </button>
            </div>
            <div className="space-y-3">
              {(draft.testimonials || []).map((item) => {
                const isDropTarget = dragOverKey === `testimonials:${item.id}` && dragState?.id !== item.id;
                return (
                <div
                  key={item.id}
                  onDragOver={(e) => {
                    if (dragState?.list !== 'testimonials') return;
                    e.preventDefault();
                    if (dragOverKey !== `testimonials:${item.id}`) {
                      setDragOverKey(`testimonials:${item.id}`);
                    }
                  }}
                  onDrop={(e) => {
                    if (dragState?.list !== 'testimonials') return;
                    e.preventDefault();
                    handleDropReorder('testimonials', item.id);
                  }}
                  className={`rounded-xl border p-3.5 space-y-2 transition-all ${subPanelCls} ${
                    isDropTarget ? 'ring-2 ring-emerald-400' : ''
                  }`}
                >
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDragState({ list: 'testimonials', id: item.id });
                    }}
                    onDragEnd={() => {
                      setDragState(null);
                      setDragOverKey(null);
                    }}
                    title="Drag to reorder testimonial"
                    className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                  >
                    <span className="font-bold inline-flex items-center gap-1.5">
                      <GripVertical className={`w-3.5 h-3.5 ${mutedText}`} />
                      <span>{item.nameEn}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).filter((x) => x.id !== item.id),
                        })
                      }
                      className="p-1.5 rounded bg-rose-500/20 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <label className={`inline-flex items-center gap-2 text-xs font-semibold ${mutedText}`}>
                    <input
                      type="checkbox"
                      checked={item.active !== false}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, active: e.target.checked } : x
                          ),
                        })
                      }
                      className="w-4 h-4 accent-orange-500"
                    />
                    <span>Show on homepage and landing pages</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={item.nameEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, nameEn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Name EN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={item.nameBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, nameBn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Name BN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={item.roleEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, roleEn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Role / Achievement EN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={item.roleBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, roleBn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Role / Achievement BN"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <textarea
                      rows={2}
                      value={item.quoteEn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, quoteEn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Quote EN"
                      className={`p-2 rounded border ${inputCls}`}
                    />
                    <textarea
                      rows={2}
                      value={item.quoteBn}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, quoteBn: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Quote BN"
                      className={`p-2 rounded border ${inputCls}`}
                    />
                    <div className="sm:col-span-2">
                      <ImagePickerField
                        label="Student / Guardian Photo"
                        value={item.imageUrl || ''}
                        onChange={(url) => setDraft({
                          ...draft,
                          testimonials: (draft.testimonials || []).map((x) =>
                            x.id === item.id ? { ...x, imageUrl: url } : x
                          ),
                        })}
                        isDark={isDark}
                        folder="testimonials"
                      />
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          </>
          )}
          {cmsTab === 'faq' && (
          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">FAQ Accordion Items</h3>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    faqItems: [
                      ...(draft.faqItems || []),
                      {
                        id: `faq-${Date.now()}`,
                        questionBn: 'নতুন প্রশ্ন?',
                        questionEn: 'New frequently asked question?',
                        answerBn: 'উত্তর লিখুন...',
                        answerEn: 'Write answer...',
                        active: true,
                        order: (draft.faqItems || []).length + 1,
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add FAQ</span>
              </button>
            </div>
            {(draft.faqItems || []).map((faq) => (
              <div key={faq.id} className={`rounded-xl border p-3.5 space-y-2 ${subPanelCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2"><input type="checkbox" checked={faq.active} onChange={(e) => setDraft({ ...draft, faqItems: (draft.faqItems || []).map((x) => x.id === faq.id ? { ...x, active: e.target.checked } : x) })} /> Show on homepage</label>
                  <label className="inline-flex items-center gap-2">Display order <input type="number" min="0" value={faq.order} onChange={(e) => setDraft({ ...draft, faqItems: (draft.faqItems || []).map((x) => x.id === faq.id ? { ...x, order: Number(e.target.value) || 0 } : x) })} className={`w-16 h-8 px-2 rounded border ${inputCls}`} /></label>
                </div>
                <div className="flex gap-2">
                  <input
                    value={faq.questionEn}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        faqItems: (draft.faqItems || []).map((x) =>
                          x.id === faq.id ? { ...x, questionEn: e.target.value } : x
                        ),
                      })
                    }
                    className={`flex-1 h-8 px-2.5 rounded border font-bold ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        faqItems: (draft.faqItems || []).filter((x) => x.id !== faq.id),
                      })
                    }
                    className="p-1.5 rounded bg-rose-500/20 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  value={faq.questionBn}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      faqItems: (draft.faqItems || []).map((x) =>
                        x.id === faq.id ? { ...x, questionBn: e.target.value } : x
                      ),
                    })
                  }
                  placeholder="Question BN"
                  className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={faq.answerEn}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        faqItems: (draft.faqItems || []).map((x) =>
                          x.id === faq.id ? { ...x, answerEn: e.target.value } : x
                        ),
                      })
                    }
                    placeholder="Answer EN"
                    className={`h-8 px-2.5 rounded border ${inputCls}`}
                  />
                  <input
                    value={faq.answerBn}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        faqItems: (draft.faqItems || []).map((x) =>
                          x.id === faq.id ? { ...x, answerBn: e.target.value } : x
                        ),
                      })
                    }
                    placeholder="Answer BN"
                    className={`h-8 px-2.5 rounded border ${inputCls}`}
                  />
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* SUBTAB 5: SEO, PIXELS, LOGOS & SECURITY */}
      {cmsTab === 'storefront' && (() => {
        const store = {
          heroBadgeBn: "আলম'স ইংলিশ সেন্টার বুক স্টোর",
          heroBadgeEn: "Alom's English Center Book Store",
          heroTitleBn: 'সেরা শিক্ষার্থীদের প্রয়োজনীয় উপকরণ',
          heroTitleEn: 'Essential Masterbooks & Study Guides',
          heroSubtitleBn: 'HSC, SSC, Class 6–8 ও IELTS-এর বই, গাইড ও প্রশ্নব্যাংক এক জায়গায়',
          heroSubtitleEn: 'Board-standard books, grammar guides and practice packs in one place',
          heroImageUrl: '',
          showHeroBooks: true,
          ...(draft.storefrontSettings || {}),
        };
        const updateStore = (patch: Partial<typeof store>) => setDraft((prev) => ({
          ...prev,
          storefrontSettings: { ...store, ...patch },
        }));
        return (
          <div className={`rounded-2xl p-6 space-y-5 ${panelCls}`} data-testid="admin-storefront-settings">
            <div>
              <h3 className="text-base font-extrabold">Book Store Landing Page Controls</h3>
              <p className={`text-xs mt-1 ${mutedText}`}>Manage the storefront hero copy, banner image and featured books. Add, edit, publish or remove actual books from Course Management using the Book Store category.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1"><span className="block font-semibold">Badge (Bangla)</span><input value={store.heroBadgeBn} onChange={(e) => updateStore({ heroBadgeBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block font-semibold">Badge (English)</span><input value={store.heroBadgeEn} onChange={(e) => updateStore({ heroBadgeEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block font-semibold">Hero Heading (Bangla)</span><input value={store.heroTitleBn} onChange={(e) => updateStore({ heroTitleBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block font-semibold">Hero Heading (English)</span><input value={store.heroTitleEn} onChange={(e) => updateStore({ heroTitleEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block font-semibold">Description (Bangla)</span><textarea rows={3} value={store.heroSubtitleBn} onChange={(e) => updateStore({ heroSubtitleBn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
              <label className="space-y-1"><span className="block font-semibold">Description (English)</span><textarea rows={3} value={store.heroSubtitleEn} onChange={(e) => updateStore({ heroSubtitleEn: e.target.value })} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
            </div>
            <ImagePickerField label="Store Hero Banner Image" value={store.heroImageUrl} onChange={(heroImageUrl) => updateStore({ heroImageUrl })} isDark={isDark} folder="store" />
            <label className={`flex items-center gap-2 rounded-xl border p-3 ${subPanelCls}`}>
              <input type="checkbox" checked={store.showHeroBooks} onChange={(e) => updateStore({ showHeroBooks: e.target.checked })} className="accent-orange-500 w-4 h-4" />
              <span>Show featured books in hero banner</span>
            </label>
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings(draft)} className="px-4 py-2.5 rounded-xl bg-[#1CAB55] text-white text-xs font-extrabold disabled:opacity-60 inline-flex items-center gap-2">
                <Save className="w-4 h-4" />{saving ? 'Saving...' : 'Save Book Store Settings'}
              </button>
            </div>
          </div>
        );
      })()}

      {cmsTab === 'legal_pages' && <LegalPagesManager draft={draft} setDraft={setDraft} lang={lang} />}

      {cmsTab === 'landing_pages' && (
        <div className={`rounded-2xl p-6 space-y-5 ${panelCls}`} data-testid="admin-landing-page-copy">
          <div>
            <h3 className="text-base font-extrabold">Landing Page Content</h3>
            <p className={`text-xs mt-1 ${mutedText}`}>Edit the Bangla and English hero headings and descriptions for Class, SSC, HSC, English, Skills, Free Courses, Store and Teacher Directory pages. Existing page layouts and course data remain unchanged.</p>
          </div>
          {([
            ['landing-class', 'Class 5–12'],
            ['landing-ssc', 'SSC'],
            ['landing-hsc', 'HSC'],
            ['landing-english', 'English'],
            ['landing-skills', 'Skills & Career'],
            ['landing-free', 'Free Courses'],
            ['landing-store', 'Book Store'],
            ['landing-teachers', 'Teacher Directory'],
          ] as const).map(([key, label]) => {
            const copy = draft.landingPageCopy?.[key] || {};
            const updateCopy = (field: 'titleBn' | 'titleEn' | 'descriptionBn' | 'descriptionEn', value: string) => {
              setDraft((prev) => ({
                ...prev,
                landingPageCopy: {
                  ...(prev.landingPageCopy || {}),
                  [key]: { ...(prev.landingPageCopy?.[key] || {}), [field]: value },
                },
              }));
            };
            return (
              <div key={key} className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
                <h4 className="text-sm font-extrabold">{label}</h4>
                <div className="border-t border-white/10 pt-3 space-y-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">Search &amp; Social SEO</p>
                  {(() => {
                    const seoPage = draft.landingPageSeo?.[key] || {};
                    const updateSeo = (field: 'title' | 'description' | 'canonicalUrl' | 'ogImageUrl' | 'robots' | 'targetQueries', value: string) => {
                      setDraft((prev) => ({
                        ...prev,
                        landingPageSeo: {
                          ...(prev.landingPageSeo || {}),
                          [key]: { ...(prev.landingPageSeo?.[key] || {}), [field]: value as LandingPageSeo[typeof field] },
                        },
                      }));
                    };
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block text-xs font-semibold space-y-1"><span>SEO Title</span><input maxLength={70} value={seoPage.title || ''} onChange={(e) => updateSeo('title', e.target.value)} placeholder={label + ' | Alom’s English Center'} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /><span className={mutedText}>Recommended: 50–60 characters.</span></label>
                        <label className="block text-xs font-semibold space-y-1"><span>Canonical URL (optional)</span><input type="url" value={seoPage.canonicalUrl || ''} onChange={(e) => updateSeo('canonicalUrl', e.target.value)} placeholder="https://alomsenglishcenter.com/programs/..." className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                        <label className="block text-xs font-semibold space-y-1 md:col-span-2"><span>Meta Description</span><textarea rows={2} maxLength={180} value={seoPage.description || ''} onChange={(e) => updateSeo('description', e.target.value)} placeholder="Write a unique, helpful summary for this landing page." className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /><span className={mutedText}>Recommended: 140–160 characters.</span></label>
                        <label className="block text-xs font-semibold space-y-1"><span>Social Sharing Image URL</span><input type="url" value={seoPage.ogImageUrl || ''} onChange={(e) => updateSeo('ogImageUrl', e.target.value)} placeholder="https://..." className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                        <label className="block text-xs font-semibold space-y-1"><span>Search Indexing</span><select value={seoPage.robots || 'index, follow'} onChange={(e) => updateSeo('robots', e.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`}><option value="index, follow">Index this page</option><option value="noindex, nofollow">Noindex this page</option></select></label>
                        <label className="block text-xs font-semibold space-y-1 md:col-span-2"><span>Target Search Phrases (Admin planning only)</span><textarea rows={2} maxLength={500} value={seoPage.targetQueries || ''} onChange={(e) => updateSeo('targetQueries', e.target.value)} placeholder="e.g. IELTS coaching in Bangladesh, Spoken English course, online English classes" className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /><span className={mutedText}>Write relevant Bangla/English search phrases separated by commas. Use these to guide useful page content; they are not inserted as hidden keywords and do not guarantee rankings.</span></label>
                      </div>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold space-y-1"><span>Heading (Bangla)</span><input value={copy.titleBn || ''} onChange={(e) => updateCopy('titleBn', e.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Heading (English)</span><input value={copy.titleEn || ''} onChange={(e) => updateCopy('titleEn', e.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Description (Bangla)</span><textarea rows={3} value={copy.descriptionBn || ''} onChange={(e) => updateCopy('descriptionBn', e.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Description (English)</span><textarea rows={3} value={copy.descriptionEn || ''} onChange={(e) => updateCopy('descriptionEn', e.target.value)} className={`w-full rounded-lg border px-3 py-2 ${inputCls}`} /></label>
                </div>
              </div>
            );
          })}
          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={() => void onSaveSettings(draft)} className="px-4 py-2.5 rounded-xl bg-[#1CAB55] text-white text-xs font-extrabold disabled:opacity-60 inline-flex items-center gap-2">
              <Save className="w-4 h-4" />{saving ? 'Saving...' : 'Save Landing Page Content'}
            </button>
          </div>
        </div>
      )}

      {cmsTab === 'header_announcement' && (
        <div className="space-y-5" data-testid="admin-header-announcement-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Header Announcement Strip</h3><p className={`mt-1 text-xs ${mutedText}`}>Manage the single promotional strip displayed at the top of the public website header.</p></div>
                        <div className={`rounded-xl p-4 border space-y-3 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Top Promotional Strip</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.announcementActive}
                    onChange={(e) => setDraft({ ...draft, announcementActive: e.target.checked })}
                    className="w-4 h-4 accent-orange-500"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Banner Text (EN)</label>
                  <input
                    value={draft.announcementText}
                    onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Banner Text (BN)</label>
                  <input
                    value={draft.announcementTextBn || ''}
                    onChange={(e) => setDraft({ ...draft, announcementTextBn: e.target.value })}
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Featured Promo Code</label>
                  <input
                    value={draft.featuredCouponCode || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, featuredCouponCode: e.target.value.toUpperCase() })
                    }
                    className={`w-full h-9 px-3 rounded-lg border font-mono uppercase ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Banner CTA (EN / BN)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={draft.announcementCta}
                      onChange={(e) => setDraft({ ...draft, announcementCta: e.target.value })}
                      className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                    />
                    <input
                      value={draft.announcementCtaBn || ''}
                      onChange={(e) => setDraft({ ...draft, announcementCtaBn: e.target.value })}
                      className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({announcementText:draft.announcementText,announcementTextBn:draft.announcementTextBn,announcementCta:draft.announcementCta,announcementCtaBn:draft.announcementCtaBn,announcementActive:draft.announcementActive,featuredCouponCode:draft.featuredCouponCode})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Header Announcement'}</button></div>
          </section>
        </div>
      )}

      {cmsTab === 'header_cta' && (
        <div className="space-y-5" data-testid="admin-header-cta-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Header Quick Enroll Button</h3><p className={`mt-1 text-xs ${mutedText}`}>Control the floating quick-enrollment button and its Bangla/English labels.</p></div>
                        <div className={`rounded-xl p-4 border space-y-3 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Floating Quick-Enroll CTA</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.floatingEnrollActive !== false}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollActive: e.target.checked })}
                    className="w-4 h-4 accent-orange-500"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Floating Button Label (EN)</label>
                  <input
                    value={draft.floatingEnrollEn || ''}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollEn: e.target.value })}
                    placeholder="Quick Enroll"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Floating Button Label (BN)</label>
                  <input
                    value={draft.floatingEnrollBn || ''}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollBn: e.target.value })}
                    placeholder="দ্রুত ভর্তি হোন"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({floatingEnrollBn:draft.floatingEnrollBn,floatingEnrollEn:draft.floatingEnrollEn,floatingEnrollActive:draft.floatingEnrollActive})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Quick Enroll Button'}</button></div>
          </section>
        </div>
      )}

      {cmsTab === 'header_settings' && (
        <div className="space-y-4" data-testid="admin-navigation-menu-builder">
          {(() => {
            const items = [...(draft.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a,b) => a.order-b.order);
            const groups = [{id:'primary' as const,title:'Top-level Header',hint:'Always visible in the main navbar'},{id:'class' as const,title:'Class 5–12 Dropdown',hint:'Items inside the Class 5–12 dropdown'},{id:'english' as const,title:'English Dropdown',hint:'Items inside the English dropdown'}];
            const selected = items.find(item => item.id === selectedNavigationId) || null;
            const update = (id:string, patch:Partial<NavigationMenuItem>) => setDraft(prev => ({...prev,navigationMenus:(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map(item=>item.id===id?{...item,...patch}:item)}));
            const move = (id:string,targetId:string) => setDraft(prev => {
              const all=[...(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a,b)=>a.order-b.order);
              const from=all.findIndex(x=>x.id===id),to=all.findIndex(x=>x.id===targetId);
              if(from<0||to<0||from===to)return prev;
              const [moved]=all.splice(from,1); all.splice(to,0,moved);
              const targetGroup=all.find(x=>x.id===targetId)?.group || moved.group;
              const next=all.map((x,index)=>({...x,group:x.id===id?targetGroup:x.group,order:index+1}));
              return {...prev,navigationMenus:next};
            });
            const label=(item:NavigationMenuItem)=>navigationPreviewLang==='bn'?(item.labelBn||item.labelEn):(item.labelEn||item.labelBn);
            const primary=items.filter(x=>x.group==='primary'&&x.active);
            const overflow=primary.length>6;
            return <>
              <section className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${panelCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold text-sm">Live Header Preview</h3><p className={`text-[10px] mt-1 ${mutedText}`}>Preview the real header grouping and link order before publishing.</p></div><div className="flex flex-wrap gap-1.5"><div className="flex rounded-lg border border-slate-500/20 p-0.5"><button type="button" onClick={()=>setNavigationPreviewLang('en')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewLang==='en'?'bg-orange-500 text-white':''}`}>EN</button><button type="button" onClick={()=>setNavigationPreviewLang('bn')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewLang==='bn'?'bg-orange-500 text-white':''}`}>BN</button></div><div className="flex rounded-lg border border-slate-500/20 p-0.5"><button type="button" onClick={()=>setNavigationPreviewDevice('desktop')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewDevice==='desktop'?'bg-orange-500 text-white':''}`}>Desktop</button><button type="button" onClick={()=>setNavigationPreviewDevice('mobile')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewDevice==='mobile'?'bg-orange-500 text-white':''}`}>Mobile</button></div></div></div>
                <div className={`rounded-xl border border-slate-500/15 bg-slate-950 text-white p-3 overflow-hidden ${navigationPreviewDevice==='mobile'?'max-w-[390px] mx-auto':''}`}>
                  <div className="flex items-center gap-3"><div className="shrink-0 rounded-lg bg-orange-500 px-2 py-1.5 text-xs font-black">AEC</div><div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-2">{primary.map(item=><span key={item.id} className="text-[11px] font-semibold whitespace-nowrap">{label(item)}</span>)}{items.some(x=>x.group==='class'&&x.active)&&<span className="text-[11px] font-semibold whitespace-nowrap">{navigationPreviewLang==='bn'?'ক্লাস ৫–১২':'Class 5–12'} ▾</span>}{items.some(x=>x.group==='english'&&x.active)&&<span className="text-[11px] font-semibold whitespace-nowrap">{navigationPreviewLang==='bn'?'ইংরেজি':'English'} ▾</span>}</div><span className="shrink-0 rounded-full bg-rose-500/20 text-rose-200 px-2 py-1 text-[9px]">LIVE</span></div>
                  <div className="mt-2 border-t border-white/10 pt-2 flex flex-wrap gap-1.5">{groups.filter(g=>g.id!=='primary').map(g=><span key={g.id} className="rounded-md bg-white/10 px-2 py-1 text-[9px] text-slate-200">{g.title}: {items.filter(x=>x.group===g.id&&x.active).map(label).join(' · ')||'No visible links'}</span>)}</div>
                  {overflow&&<p className="mt-2 text-[10px] text-amber-300">Header overflow warning: too many top-level links may wrap on smaller laptops.</p>}
                </div>
                {overflow&&<p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-500">৬–৭টির বেশি Top-level link থাকলে ছোট ল্যাপটপে হেডার ২ লাইনে ভেঙে যেতে পারে।</p>}
              </section>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold text-sm">Navigation Structure</h3><p className={`text-[10px] mt-1 ${mutedText}`}>Drag rows to reorder or move them between menu groups. Select a row to edit.</p></div><button type="button" onClick={()=>{const next={id:`nav-${Date.now()}`,group:'primary' as const,view:'landing-store' as AppView,labelBn:'নতুন মেনু',labelEn:'New Menu',active:true,order:items.length+1,destinationType:'internal' as const};setDraft(prev=>({...prev,navigationMenus:[...(prev.navigationMenus??DEFAULT_NAVIGATION_MENU),next]}));setSelectedNavigationId(next.id);}} className="rounded-xl bg-orange-500 px-3.5 py-2 text-white font-bold text-xs inline-flex items-center gap-1.5"><Plus className="w-4 h-4"/> Add Menu Item</button></div>
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)] gap-4">
                <div className="space-y-3">
                  {groups.map(group=><section key={group.id} className={`rounded-xl border p-3 space-y-2 ${panelCls}`}><div className="flex items-center justify-between"><div><h4 className="font-extrabold text-xs">{group.title}</h4><p className={`text-[10px] ${mutedText}`}>{group.hint}</p></div><span className="text-[10px] rounded-full bg-slate-500/10 px-2 py-1">{items.filter(x=>x.group===group.id).length} items</span></div>
                    {items.filter(x=>x.group===group.id).map(item=><div key={item.id} draggable onDragStart={()=>setNavigationDragId(item.id)} onDragOver={event=>event.preventDefault()} onDrop={()=>{if(navigationDragId&&navigationDragId!==item.id)move(navigationDragId,item.id);setNavigationDragId(null);}} className={`min-h-11 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition ${selectedNavigationId===item.id?'border-orange-500 bg-orange-500/10':'border-slate-500/15 hover:border-orange-500/40'} ${navigationDragId===item.id?'opacity-40':''}`}>
                      <GripVertical className="w-4 h-4 shrink-0 text-slate-400 cursor-grab"/><button type="button" onClick={()=>setSelectedNavigationId(item.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-xs font-bold">{item.labelBn||item.labelEn||'Unnamed menu item'}</span><span className={`block truncate text-[10px] ${mutedText}`}>{item.labelEn||item.customUrl||item.view}</span></button>
                      <label className="relative inline-flex items-center cursor-pointer" title={item.active?'Visible':'Hidden'}><input type="checkbox" checked={item.active} onChange={e=>update(item.id,{active:e.target.checked})} className="sr-only peer"/><span className="w-8 h-[18px] rounded-full bg-slate-500/30 peer-checked:bg-emerald-500 transition-colors after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:w-3 after:h-3 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-[14px]"/></label><button type="button" onClick={()=>setSelectedNavigationId(item.id)} className="rounded-md px-2 py-1 text-[10px] font-bold text-orange-500 hover:bg-orange-500/10">Edit</button>
                    </div>)}
                    {items.filter(x=>x.group===group.id).length===0&&<p className={`rounded-lg border border-dashed border-slate-500/20 p-3 text-center text-[10px] ${mutedText}`}>No items in this group.</p>}
                  </section>)}
                </div>
                <aside className={`rounded-xl border p-4 space-y-3 h-fit xl:sticky xl:top-4 ${panelCls}`}>
                  <div><h4 className="font-extrabold text-sm">Quick Item Inspector</h4><p className={`text-[10px] mt-1 ${mutedText}`}>Select any menu row to edit its details.</p></div>
                  {!selected?<div className={`rounded-lg border border-dashed border-slate-500/20 p-6 text-center text-xs ${mutedText}`}>Select a menu item from the tree.</div>:<>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="space-y-1 block text-[11px] font-bold"><span>Bangla Label</span><input value={selected.labelBn} onChange={e=>update(selected.id,{labelBn:e.target.value})} className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label><label className="space-y-1 block text-[11px] font-bold"><span>English Label</span><input value={selected.labelEn} onChange={e=>update(selected.id,{labelEn:e.target.value})} className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label></div>
                    <label className="block space-y-1 text-[11px] font-bold"><span>Destination Type</span><select value={selected.destinationType||'internal'} onChange={e=>update(selected.id,{destinationType:e.target.value as 'internal'|'external'})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="internal">Internal Page</option><option value="external">Custom URL</option></select></label>
                    {(selected.destinationType||'internal')==='internal'?<label className="block space-y-1 text-[11px] font-bold"><span>Destination Page</span><select value={selected.view} onChange={e=>update(selected.id,{view:e.target.value as AppView})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="home">Home</option><option value="landing-class">Class 5–12</option><option value="landing-ssc">SSC</option><option value="landing-hsc">HSC</option><option value="landing-english">English</option><option value="landing-skills">Skills &amp; IELTS</option><option value="landing-free">Free Courses</option><option value="landing-store">Book Store</option><option value="landing-teachers">Teachers &amp; Faculty</option><option value="live-classes">Live Classes</option><option value="verify-cert">Verify Certificate</option></select></label>:<label className="block space-y-1 text-[11px] font-bold"><span>Custom URL (https://…)</span><input type="url" value={selected.customUrl||''} onChange={e=>update(selected.id,{customUrl:e.target.value})} placeholder="https://youtube.com/..." className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label>}
                    <label className="block space-y-1 text-[11px] font-bold"><span>Menu Group</span><select value={selected.group} onChange={e=>update(selected.id,{group:e.target.value as NavigationMenuItem['group']})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="primary">Top-level Header</option><option value="class">Class 5–12 Dropdown</option><option value="english">English Dropdown</option></select></label>
                    <div className="space-y-3 border-t border-slate-500/15 pt-3"><label className="flex items-center justify-between gap-3 text-[11px] font-bold"><span>Visible on website</span><input type="checkbox" checked={selected.active} onChange={e=>update(selected.id,{active:e.target.checked})} className="w-4 h-4 accent-orange-500"/></label><label className="flex items-center justify-between gap-3 text-[11px] font-bold"><span>Open in new tab</span><input type="checkbox" checked={Boolean(selected.openInNewTab)} onChange={e=>update(selected.id,{openInNewTab:e.target.checked})} className="w-4 h-4 accent-orange-500"/></label></div>
                    <button type="button" onClick={async ()=>{if (!(await confirmAction(`Delete “${selected.labelEn||selected.labelBn}” from navigation?`)))return;setDraft(prev=>({...prev,navigationMenus:(prev.navigationMenus??DEFAULT_NAVIGATION_MENU).filter(x=>x.id!==selected.id).map((x,index)=>({...x,order:index+1}))}));setSelectedNavigationId(null);}} className="w-full rounded-lg border border-rose-500/30 px-3 py-2.5 text-rose-500 font-bold text-xs inline-flex items-center justify-center gap-2"><Trash2 className="w-4 h-4"/> Delete Item</button>
                  </>}
                </aside>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3"><p className={`text-[10px] ${mutedText}`}>Student, Teacher, Guardian, Branch and Admin portal shortcuts remain role-protected.</p><button type="button" disabled={saving} onClick={() => void onSaveSettings({navigationMenus:draft.navigationMenus})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Navigation Menu'}</button></div>
            </>;
          })()}
        </div>
      )}
      {cmsTab === 'seo_security' && (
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

      {cmsTab === 'footer_content' && (
        <div className="space-y-5" data-testid="admin-footer-content-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Footer Content</h3><p className={`mt-1 text-xs ${mutedText}`}>Edit the Bangla and English footer tagline and copyright text. This page only controls footer text.</p></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {([['footerTaglineBn','Footer Tagline (Bangla)'],['footerTaglineEn','Footer Tagline (English)'],['footerCopyrightBn','Copyright Text (Bangla)'],['footerCopyrightEn','Copyright Text (English)']] as const).map(([key,label]) => <label key={key} className="block space-y-1.5 text-xs font-semibold"><span>{label}</span><input value={sectionCopy[key]} onChange={(event) => setDraft((prev) => ({...prev,sectionCopy:{...prev.sectionCopy,[key]:event.target.value}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}/></label>)}
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({sectionCopy: {...publishedState.sectionCopy, footerTaglineBn: draft.sectionCopy?.footerTaglineBn, footerTaglineEn: draft.sectionCopy?.footerTaglineEn, footerCopyrightBn: draft.sectionCopy?.footerCopyrightBn, footerCopyrightEn: draft.sectionCopy?.footerCopyrightEn}})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Footer Content'}</button></div>
          </section>
        </div>
      )}

      {cmsTab === 'developer_info' && (
        <div className="space-y-5" data-testid="admin-developer-information-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Developer Information</h3><p className={`mt-1 text-xs ${mutedText}`}>Add an optional developer credit to the public website footer. It stays hidden until enabled and saved.</p></div>
            <label className={`flex items-center justify-between gap-4 rounded-xl border p-3 ${subPanelCls}`}><span className="text-xs font-semibold">Show developer credit in public footer</span><input type="checkbox" checked={draft.developerInfo?.enabled === true} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:event.target.checked,name:prev.developerInfo?.name || '',...prev.developerInfo}}))} className="h-4 w-4 accent-orange-500" /></label>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold"><span>Developer / Company Name</span><input maxLength={100} value={draft.developerInfo?.name || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:event.target.value,role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="Name or company" /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Role / Credit Label</span><input maxLength={100} value={draft.developerInfo?.role || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:event.target.value,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="Website development" /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Description (Bangla)</span><textarea maxLength={240} rows={2} value={draft.developerInfo?.descriptionBn || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:event.target.value,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`w-full rounded-lg border p-3 ${inputCls}`} /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Description (English)</span><textarea maxLength={240} rows={2} value={draft.developerInfo?.descriptionEn || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:event.target.value,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`w-full rounded-lg border p-3 ${inputCls}`} /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Website URL</span><input type="url" maxLength={500} value={draft.developerInfo?.websiteUrl || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:event.target.value,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Profile / Portfolio URL</span><input type="url" maxLength={500} value={draft.developerInfo?.profileUrl || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:event.target.value}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({developerInfo:draft.developerInfo})} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? 'Saving...' : 'Save Developer Information'}</button></div>
          </section>
        </div>
      )}

      {cmsTab === 'footer_contact' && (
        <div className="space-y-5" data-testid="admin-footer-contact-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Footer Contact Information</h3><p className={`mt-1 text-xs ${mutedText}`}>Manage the phone hotline and support email displayed in the public website footer.</p></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block space-y-1.5 text-xs font-semibold"><span>Hotline / Phone</span><input value={draft.hotline || ''} onChange={(event) => setDraft((prev) => ({...prev,hotline:event.target.value}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="+880..." /></label>
              <label className="block space-y-1.5 text-xs font-semibold"><span>Support Email</span><input type="email" value={draft.supportEmail || ''} onChange={(event) => setDraft((prev) => ({...prev,supportEmail:event.target.value}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="support@example.com" /></label>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({hotline:draft.hotline,supportEmail:draft.supportEmail})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Contact Information'}</button></div>
          </section>
        </div>
      )}

      {cmsTab === 'footer_social' && (
        <div className="space-y-5" data-testid="admin-footer-social-settings">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-base font-extrabold">Footer Social Links</h3><p className={`text-xs mt-1 ${mutedText}`}>Add, edit, reorder and show or hide each official social profile independently.</p></div>
              <button type="button" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: [...(prev.socialLinks || []), { id: `social-${Date.now()}`, platform: 'facebook', label: 'Facebook', url: '', active: true }] }))} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2"><Plus className="w-4 h-4" /> Add Social Link</button>
            </div>
            {(draft.socialLinks || []).length === 0 && <p className={`text-xs ${mutedText}`}>No social profiles added. Use “Add Social Link” to add your official pages.</p>}
            <div className="space-y-3">
              {(draft.socialLinks || []).map((link, index) => (
                <div key={link.id} className={`grid grid-cols-1 md:grid-cols-[150px_1fr_2fr_auto_auto_auto] gap-3 items-end rounded-xl border p-3 ${subPanelCls}`}>
                  <label className="block text-xs font-semibold space-y-1"><span>Platform</span><select value={link.platform} onChange={(e) => {
                    const platform = e.target.value as NonNullable<SiteSettings['socialLinks']>[number]['platform'];
                    const label = ({ facebook: 'Facebook', youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', telegram: 'Telegram', x: 'X', threads: 'Threads', pinterest: 'Pinterest', vimeo: 'Vimeo', website: 'Website' } as const)[platform];
                    setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, platform, label } : item) }));
                  }} className={`w-full h-10 rounded-lg border px-2 ${inputCls}`}><option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="whatsapp">WhatsApp</option><option value="linkedin">LinkedIn</option><option value="telegram">Telegram</option><option value="x">X / Twitter</option><option value="threads">Threads</option><option value="pinterest">Pinterest</option><option value="vimeo">Vimeo</option><option value="website">Website</option></select></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Display Name</span><input value={link.label} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, label: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="Facebook" /></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Profile URL</span><input type="url" value={link.url} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, url: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
                  <label className="flex items-center justify-center gap-2 text-xs font-semibold h-10 px-2"><input type="checkbox" checked={link.active} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, active: e.target.checked } : item) }))} className="w-4 h-4 accent-emerald-500" /> Show</label>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Move ${link.label} up`} title="Move up" disabled={index === 0} onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; return { ...prev, socialLinks: items }; })} className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30"><ArrowUp className="w-4 h-4 mx-auto" /></button>
                    <button type="button" aria-label={`Move ${link.label} down`} title="Move down" disabled={index === (draft.socialLinks || []).length - 1} onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index], items[index + 1]] = [items[index + 1], items[index]]; return { ...prev, socialLinks: items }; })} className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30"><ArrowDown className="w-4 h-4 mx-auto" /></button>
                  </div>
                  <button type="button" aria-label={`Remove ${link.label || 'social link'}`} title="Remove link" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).filter((item) => item.id !== link.id) }))} className="h-10 w-10 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <div className={`rounded-xl border p-3 text-xs ${subPanelCls}`}><p className="font-bold mb-1">Publishing</p><p className={mutedText}>Only active links with a valid http/https address appear in the public footer.</p></div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({socialLinks:draft.socialLinks})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Social Links'}</button></div>
          </div>
        </div>
      )}

        </div>
      </div>

    </div>
  );
}
