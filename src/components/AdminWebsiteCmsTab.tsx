import { useState, type Dispatch, type SetStateAction } from 'react';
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
  Sparkles,
  Trash2,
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
  normalizeHexColor,
  reorderCarouselSlides,
  resolveCdnImageUrl,
} from '../utils/lmsLogic';
import { ImagePickerField } from './ImagePickerField';
import { getSunriseMotionConfig } from '../utils/sunrise';
import { usePortalTheme } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface AdminWebsiteCmsTabProps {
  draft: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  mode: 'cms' | 'colors';
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  saving: boolean;
  lang: AppLanguage;
}

type CmsSubTab = 'auth_pages' | 'homepage' | 'footer_social' | 'sunrise' | 'carousel' | 'photo_story' | 'hero' | 'campuses' | 'catalog_faculty' | 'storefront' | 'landing_pages' | 'navigation' | 'seo_security' | 'loading_screen';

const DEFAULT_NAVIGATION_MENU: NavigationMenuItem[] = [
  { id: 'nav-store', group: 'primary', view: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Store', active: true, order: 1 },
  { id: 'nav-live', group: 'primary', view: 'live-classes', labelBn: 'লাইভ ক্লাস', labelEn: 'Live Classes', active: true, order: 2 },
  { id: 'nav-certificate', group: 'primary', view: 'verify-cert', labelBn: 'সার্টিফিকেট যাচাই', labelEn: 'Certificates', active: true, order: 3 },
  { id: 'nav-teachers', group: 'primary', view: 'landing-teachers', labelBn: 'শিক্ষকমণ্ডলী', labelEn: 'Our Teachers', active: true, order: 4 },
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
  setDraft,
  mode,
  onSaveSettings,
  saving,
  lang,
}: AdminWebsiteCmsTabProps) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [cmsTab, setCmsTab] = useState<CmsSubTab>('carousel');
  const [carouselSaving, setCarouselSaving] = useState(false);
  const [carouselNotice, setCarouselNotice] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    list: 'slides' | 'categories' | 'teachers' | 'testimonials';
    id: string;
  } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [homeSectionDragId, setHomeSectionDragId] = useState<string | null>(null);
  const [layerPreviewMode, setLayerPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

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
  const seo = {
    ...SEED_SITE_SETTINGS.seoMeta!,
    ...(draft.seoMeta || {}),
  };
  const sec = {
    ...SEED_SITE_SETTINGS.securitySettings!,
    ...(draft.securitySettings || {}),
  };
  const stats = {
    ...SEED_SITE_SETTINGS.statsCounters!,
    ...(draft.statsCounters || {}),
  };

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

  const removeSlide = (id: string) => {
    if (!window.confirm('Delete this homepage slide? Remember to save the carousel after making changes.')) return;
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

  const handleSaveCarouselOnly = async () => {
    setCarouselSaving(true);
    setCarouselNotice(null);
    try {
      const saved = await apiClient.saveCarouselConfig({
        heroSliders: slides,
        carouselSettings: carouselCfg,
      });
      setDraft((prev) => ({
        ...prev,
        heroSliders: saved.heroSliders,
        carouselSettings: saved.carouselSettings,
      }));
      setCarouselNotice(
        lang === 'bn'
          ? 'ক্যারোসেল স্লাইড, মোবাইল/ডেস্কটপ ছবি ও অ্যানিমেশন সেটিংস সেভ হয়েছে!'
          : 'Carousel slides, desktop/mobile images, and animation settings saved!'
      );
    } catch (err) {
      setCarouselNotice(err instanceof Error ? err.message : 'Unable to save carousel.');
    } finally {
      setCarouselSaving(false);
    }
  };

  if (mode === 'colors') {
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

        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-bengali-typography">
          <div>
            <h3 className="text-base font-extrabold">Premium Bengali Typography</h3>
            <p className={`text-xs mt-1 ${mutedText}`}>Choose the Bengali font used across the public website, homepage, landing pages and panels. English typography remains unchanged.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              { value: 'anek', name: 'Anek Bangla', detail: 'Modern · Bold headings' },
              { value: 'noto', name: 'Noto Sans Bengali', detail: 'Clean · Highly readable' },
              { value: 'hind', name: 'Hind Siliguri', detail: 'Friendly · Smooth reading' },
              { value: 'tiro', name: 'Tiro Bangla', detail: 'Elegant · Editorial style' },
            ] as const).map((font) => {
              const selected = (theme.bengaliFont || 'anek') === font.value;
              return (
                <button key={font.value} type="button" aria-pressed={selected}
                  onClick={() => setDraft((prev) => ({ ...prev, themeColors: { ...(prev.themeColors || theme), bengaliFont: font.value } }))}
                  className={`rounded-xl border p-4 text-left transition-colors ${selected ? 'border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400/30' : subPanelCls}`}>
                  <span className="block text-lg font-bold" style={{ fontFamily: font.value === 'tiro' ? '"Tiro Bangla", serif' : font.value === 'hind' ? '"Hind Siliguri", sans-serif' : font.value === 'noto' ? '"Noto Sans Bengali", sans-serif' : '"Anek Bangla", sans-serif' }}>বাংলা শিখুন</span>
                  <span className="block mt-2 text-xs font-extrabold">{font.name}</span>
                  <span className={`block mt-1 text-[11px] ${mutedText}`}>{font.detail}</span>
                  {selected && <span className="inline-block mt-2 text-[10px] font-bold text-orange-400">ACTIVE</span>}
                </button>
              );
            })}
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
                { key: 'heroLightSweepEnabled', label: 'Hero Card Light Sweep' },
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
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-website-cms">
      <div className={`rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'auth_pages', label: 'Login & Registration', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'homepage', label: 'Homepage Sections', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'footer_social', label: 'Footer & Social Links', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'sunrise', label: 'Sunrise Animation Builder', icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: 'carousel', label: 'Carousel & Sliders', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'photo_story', label: 'Photo Story Carousel', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'hero', label: 'Hero, Banner & Stats', icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: 'campuses', label: 'Campuses & Notices', icon: <Building2 className="w-3.5 h-3.5" /> },
              { id: 'catalog_faculty', label: 'Teachers & FAQ', icon: <Bell className="w-3.5 h-3.5" /> },
              { id: 'storefront', label: 'Book Store', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'landing_pages', label: 'Landing Pages', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'navigation', label: 'Navigation Menus', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'seo_security', label: 'SEO, Pixels & Security', icon: <Globe className="w-3.5 h-3.5" /> },
              { id: 'loading_screen', label: 'Loading Screen & Logo', icon: <Sparkles className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCmsTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                cmsTab === t.id
                  ? 'bg-[#1CAB55] text-white shadow'
                  : `${subPanelCls} hover:border-emerald-400/40`
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={saving}
          data-testid="save-all-cms-btn"
          onClick={() => void onSaveSettings()}
          className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving CMS...' : 'Publish All CMS Changes'}</span>
        </button>
      </div>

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
                <label className="block space-y-1.5 text-xs font-semibold"><span>Animation speed: {loadingConfig.speedMs} ms</span><input type="range" min="600" max="3000" step="100" value={loadingConfig.speedMs} onChange={(e) => setDraft((prev) => ({ ...prev, loadingScreen: { ...loadingConfig, speedMs: Number(e.target.value) } }))} className="w-full accent-emerald-500" /></label>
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

      {cmsTab === 'homepage' && (
        <div className="space-y-5" data-testid="admin-homepage-section-manager">
          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-base font-extrabold">Homepage Section Visibility</h3>
            <p className={`text-xs ${mutedText}`}>Turn homepage sections on or off without deleting their content. Hidden sections can be enabled again at any time.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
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
                ['admission', 'Admission Banner & PWA Install'],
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


      {cmsTab === 'homepage' && (
          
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
                ['photoStoryCarousel', 'Story Carousel'], ['notices', 'Notice Board'], ['admission', 'Admission Banner & PWA Install'],
                ['store', 'Book Store Landing CTA'], ['footer', 'Website Footer'],
              ] as const;
              const currentOrder: string[] = [];
              (draft.homeSectionOrder || sectionItems.map(([key]) => key)).forEach((key) => {
                if (sectionItems.some(([id]) => id === key) && !currentOrder.includes(key)) currentOrder.push(key);
              });
              sectionItems.forEach(([key]) => { if (!currentOrder.includes(key)) currentOrder.push(key); });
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
                      <span className="text-sm font-semibold flex-1 min-w-0">{sectionItems.find(([id]) => id === key)?.[1] || key}</span>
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

      {cmsTab === 'homepage' && (
        <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`} data-testid="admin-offline-highlights-editor">
          <div>
            <h3 className="text-base font-extrabold">Offline Learning Section — Cards & Images</h3>
            <p className={`mt-1 text-xs ${mutedText}`}>“অফলাইনে শেখা, আরও ইন্টারঅ্যাকটিভভাবে!” সেকশনের প্রতিটি কার্ডের ছবি ও লেখা এখানে পরিবর্তন করুন। বিদ্যমান Media Library / Image Picker ব্যবহার করুন।</p>
          </div>
          {(draft.offlineHighlights || SEED_SITE_SETTINGS.offlineHighlights || []).map((item, index) => (
            <div key={item.id} className={`grid grid-cols-1 gap-4 rounded-xl border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] ${subPanelCls}`}>
              <div className="space-y-2">
                <p className="text-sm font-bold">Card {index + 1}: {item.titleEn}</p>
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

      {cmsTab === 'homepage' && (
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
              <button type="button" aria-label="Delete custom section" onClick={() => { if (!window.confirm(`Delete custom section "${section.titleEn || section.titleBn}"?`)) return; setDraft(prev => ({ ...prev, customHomepageSections: (prev.customHomepageSections || []).filter(item => item.id !== section.id) })); }} className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"><Trash2 className="w-4 h-4" /></button>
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
              <div><h2 className="text-lg font-extrabold">Two-row Infinite Photo Story</h2><p className={'mt-1 text-xs ' + mutedText}>Manage the 10 Minute School-inspired photo strip below the existing hero slider. Images are uploaded to the existing Media Library.</p></div>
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
            <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-extrabold">Carousel Photos ({config.images.length})</h3><p className={'text-[11px] ' + mutedText}>Add, upload, reorder by changing the list, or remove images. Each row repeats automatically to keep the motion seamless.</p></div><button type="button" onClick={() => updateConfig({ images: [...config.images, { id: 'story-' + Date.now(), url: '', altBn: '', altEn: '', active: true }] })} className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-extrabold text-white">+ Add Photo</button></div>
            <div className="grid gap-4 lg:grid-cols-2">
              {config.images.map((photo, index) => (
                <div key={photo.id} className={'space-y-3 rounded-xl border p-3 ' + subPanelCls}>
                  <div className="flex items-center justify-between gap-2"><span className="text-xs font-extrabold">Photo {index + 1}</span><div className="flex items-center gap-3"><label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={photo.active} onChange={(e) => updatePhoto(photo.id, { active: e.target.checked })} className="h-3.5 w-3.5 accent-orange-500" /> Active</label><button type="button" disabled={index === 0} onClick={() => { const next = [...config.images]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; updateConfig({ images: next }); }} aria-label="Move photo up" className="text-xs font-bold text-sky-400 disabled:opacity-30">↑</button><button type="button" disabled={index === config.images.length - 1} onClick={() => { const next = [...config.images]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; updateConfig({ images: next }); }} aria-label="Move photo down" className="text-xs font-bold text-sky-400 disabled:opacity-30">↓</button><button type="button" onClick={() => updateConfig({ images: config.images.filter((item) => item.id !== photo.id) })} className="text-xs font-bold text-rose-400">Remove</button></div></div>
                  <ImagePickerField label={'Photo ' + (index + 1)} value={photo.url} onChange={(url) => updatePhoto(photo.id, { url })} folder="banners" isDark={isDark} />
                  <div className="grid gap-2 sm:grid-cols-2"><label className="space-y-1"><span className="text-[11px] font-semibold">বাংলা Alt text</span><input value={photo.altBn} onChange={(e) => updatePhoto(photo.id, { altBn: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label><label className="space-y-1"><span className="text-[11px] font-semibold">English Alt text</span><input value={photo.altEn} onChange={(e) => updatePhoto(photo.id, { altEn: e.target.value })} className={'w-full rounded-lg border px-2.5 py-2 text-xs ' + inputCls} /></label></div>
                </div>
              ))}
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white disabled:opacity-60"><Save className="mr-1 inline h-4 w-4" />{saving ? 'Saving...' : 'Save Photo Story Carousel'}</button></div>
          </section>
        );
      })()}

      {cmsTab === 'homepage' && (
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
              { title: 'Student Outcomes', fields: [['proofEyebrowBn', 'Eyebrow (BN)'], ['proofEyebrowEn', 'Eyebrow (EN)'], ['proofHeadingBn', 'Heading (BN)'], ['proofHeadingEn', 'Heading (EN)'], ['proofSubBn', 'Description (BN)'], ['proofSubEn', 'Description (EN)']] },
              { title: 'Website Footer', fields: [['footerTaglineBn', 'Tagline (BN)'], ['footerTaglineEn', 'Tagline (EN)'], ['footerCopyrightBn', 'Copyright (BN)'], ['footerCopyrightEn', 'Copyright (EN)']] },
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
        const deleteScene = (id: string) => {
          const scene = (draft.sunriseScenes || []).find((item) => item.id === id);
          if (!window.confirm(`Delete sunrise scene "${scene?.name || id}"?`)) return;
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
              </>
            )}
          </div>
        );
      })()}

      {cmsTab === 'carousel' && (
        <div className="space-y-6" data-testid="admin-carousel-manager">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  Advanced Slider Builder &amp; Responsive Carousel
                </h3>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Build each banner visually: upload desktop/mobile artwork, arrange slides, tune transitions, adjust image focus, overlay, text placement, colors, and preview the result before saving.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addSlide}
                  data-testid="add-carousel-slide-btn"
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Slide</span>
                </button>
                <button
                  type="button"
                  disabled={carouselSaving}
                  data-testid="save-carousel-btn"
                  onClick={() => void handleSaveCarouselOnly()}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{carouselSaving ? 'Saving...' : 'Save Carousel & Slides'}</span>
                </button>
              </div>
            </div>

            {carouselNotice && (
              <p className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2 text-xs font-bold text-emerald-300">
                {carouselNotice}
              </p>
            )}

            <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl border text-xs ${subPanelCls}`}>
              <div>
                <label className="block font-semibold mb-1">Banner Image Display</label>
                <select value={carouselCfg.imageFit || 'contain'} onChange={(e) => setDraft((prev) => ({ ...prev, carouselSettings: { ...carouselCfg, imageFit: e.target.value as 'contain' | 'cover' } }))} className={`w-full h-9 px-2.5 rounded-lg border ${inputCls}`}>
                  <option value="contain">Fit to frame — show full image (No Crop)</option>
                  <option value="cover">Fill frame — may crop edges</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/10 cursor-pointer self-end h-9">
                <span className="font-semibold">Side Preview Cards (Desktop)</span>
                <input type="checkbox" checked={carouselCfg.sidePreviewsEnabled !== false} onChange={(e) => setDraft((prev) => ({ ...prev, carouselSettings: { ...carouselCfg, sidePreviewsEnabled: e.target.checked } }))} className="w-4 h-4 accent-orange-500" />
              </label>
              <div>
                <label className="block font-semibold mb-1">Animation Style</label>
                <select
                  value={carouselCfg.animationType}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carouselSettings: {
                        ...carouselCfg,
                        animationType: e.target.value as CarouselAnimationType,
                        referenceLayoutVersion: 2,
                      },
                    }))
                  }
                  className={`w-full h-9 px-2.5 rounded-lg border ${inputCls}`}
                >
                  <option value="fade">Smooth Cross-fade (one banner)</option>
                  <option value="slide">Smooth Horizontal Slide (one banner)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Transition Duration (ms)</label>
                <input type="number" min={550} max={1600} step={50} value={carouselCfg.transitionDurationMs}
                  onChange={(e) => setDraft((prev) => ({ ...prev, carouselSettings: { ...carouselCfg, transitionDurationMs: Number(e.target.value || 900), referenceLayoutVersion: 2 } }))}
                  className={`w-full h-9 px-2.5 rounded-lg border font-mono ${inputCls}`} />
                <p className={`mt-1 ${mutedText}`}>550–1600 ms · one banner at a time</p>
              </div>

              <div>
                <label className="block font-semibold mb-1">Interval (ms)</label>
                <input
                  type="number"
                  min={2000}
                  max={15000}
                  step={200}
                  value={carouselCfg.intervalMs}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carouselSettings: {
                        ...carouselCfg,
                        intervalMs: Number(e.target.value || 4500),
                      },
                    }))
                  }
                  className={`w-full h-9 px-2.5 rounded-lg border font-mono ${inputCls}`}
                />
              </div>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/10 cursor-pointer self-end h-9">
                <span className="font-semibold">Autoplay</span>
                <input
                  type="checkbox"
                  checked={carouselCfg.autoplay}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carouselSettings: { ...carouselCfg, autoplay: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/10 cursor-pointer self-end h-9">
                <span className="font-semibold">Show Arrows</span>
                <input
                  type="checkbox"
                  checked={carouselCfg.showArrows}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carouselSettings: { ...carouselCfg, showArrows: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/10 cursor-pointer self-end h-9">
                <span className="font-semibold">Show Dots</span>
                <input
                  type="checkbox"
                  checked={carouselCfg.showDots}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      carouselSettings: { ...carouselCfg, showDots: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-orange-500"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4">
            {slides.map((slide, idx) => {
              const isDropTarget = dragOverKey === `slides:${slide.id}` && dragState?.id !== slide.id;
              return (
              <div
                key={slide.id}
                onDragOver={(e) => {
                  if (dragState?.list !== 'slides') return;
                  e.preventDefault();
                  if (dragOverKey !== `slides:${slide.id}`) {
                    setDragOverKey(`slides:${slide.id}`);
                  }
                }}
                onDrop={(e) => {
                  if (dragState?.list !== 'slides') return;
                  e.preventDefault();
                  handleDropReorder('slides', slide.id);
                }}
                className={`rounded-2xl p-5 space-y-4 transition-all ${panelCls} ${
                  isDropTarget ? 'ring-2 ring-emerald-400 scale-[1.005]' : ''
                }`}
              >
                <div
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    setDragState({ list: 'slides', id: slide.id });
                  }}
                  onDragEnd={() => {
                    setDragState(null);
                    setDragOverKey(null);
                  }}
                  title="Drag to reorder slide"
                  className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2.5">
                    <GripVertical className={`w-4 h-4 shrink-0 ${mutedText}`} />
                    <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-extrabold font-mono flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-bold">{slide.titleEn || slide.titleBn}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        slide.active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-500/20 text-slate-400'
                      }`}
                    >
                      {slide.active ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(slide.id, 'up')}
                      aria-label="Move slide up"
                      className="p-1.5 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => moveSlide(slide.id, 'down')}
                      aria-label="Move slide down"
                      className="p-1.5 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateSlide(slide.id)}
                      aria-label="Duplicate slide"
                      title="Duplicate slide"
                      className="p-1.5 rounded-lg border border-white/10 hover:bg-white/10 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSlide(slide.id, { active: !slide.active })}
                      className="px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {slide.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{slide.active ? 'Disable' : 'Enable'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(slide.id)}
                      aria-label="Delete slide"
                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <ImagePickerField
                    label="Desktop Banner Image (16:9)"
                    value={slide.imageUrl}
                    onChange={(url) => updateSlide(slide.id, { imageUrl: url })}
                    isDark={isDark}
                    folder="carousel"
                  />
                  <ImagePickerField
                    label="Mobile Banner Image (Optional Portrait/Compact)"
                    value={slide.mobileImageUrl || ''}
                    onChange={(url) => updateSlide(slide.id, { mobileImageUrl: url })}
                    isDark={isDark}
                    folder="carousel"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Heading (EN)</label>
                    <input
                      value={slide.titleEn}
                      onChange={(e) => updateSlide(slide.id, { titleEn: e.target.value })}
                      className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Heading (BN)</label>
                    <input
                      value={slide.titleBn}
                      onChange={(e) => updateSlide(slide.id, { titleBn: e.target.value })}
                      className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Badge (EN / BN)</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={slide.badgeEn}
                        onChange={(e) => updateSlide(slide.id, { badgeEn: e.target.value })}
                        placeholder="EN"
                        className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                      />
                      <input
                        value={slide.badgeBn}
                        onChange={(e) => updateSlide(slide.id, { badgeBn: e.target.value })}
                        placeholder="BN"
                        className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Subtitle (EN)</label>
                    <input
                      value={slide.subtitleEn}
                      onChange={(e) => updateSlide(slide.id, { subtitleEn: e.target.value })}
                      className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Subtitle (BN)</label>
                    <input
                      value={slide.subtitleBn}
                      onChange={(e) => updateSlide(slide.id, { subtitleBn: e.target.value })}
                      className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Button Text (EN / BN)</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={slide.ctaEn}
                        onChange={(e) => updateSlide(slide.id, { ctaEn: e.target.value })}
                        className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                      />
                      <input
                        value={slide.ctaBn}
                        onChange={(e) => updateSlide(slide.id, { ctaBn: e.target.value })}
                        className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">
                      Destination Link URL (e.g. /?view=landing-hsc or https://...)
                    </label>
                    <input
                      value={slide.linkUrl || ''}
                      onChange={(e) => updateSlide(slide.id, { linkUrl: e.target.value })}
                      placeholder="/?view=landing-english"
                      className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Target Category Fallback</label>
                    <select
                      value={slide.targetCategory}
                      onChange={(e) => updateSlide(slide.id, { targetCategory: e.target.value })}
                      className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                    >
                      {[...COURSE_CATEGORIES, 'Admission', 'Job Preparation', 'Book Store'].map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={`rounded-xl border border-orange-400/25 p-4 space-y-4 ${subPanelCls}`} data-testid={`slide-layer-builder-${slide.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><h4 className="font-extrabold text-sm">Visual Layer Builder</h4><p className={`text-[11px] ${mutedText}`}>Add independently positioned content layers. Existing banner text remains unchanged until you add a layer.</p></div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['heading','text','image','button','shape'] as HeroSlideElementType[]).map((type) => (
                        <button key={type} type="button" onClick={() => updateSlide(slide.id, { elements: [...(slide.elements || []), { id: `layer-${Date.now()}-${type}`, type, textBn: type === 'heading' ? 'নতুন শিরোনাম' : type === 'button' ? 'এখনই দেখুন' : 'নতুন লেখা', textEn: type === 'heading' ? 'New Heading' : type === 'button' ? 'Explore Now' : 'New text', x: 8, y: 12 + (slide.elements || []).length * 12, width: type === 'shape' ? 18 : 55, height: type === 'image' || type === 'shape' ? 18 : 12, fontSize: type === 'heading' ? 28 : 16, color: '#FFFFFF', backgroundColor: type === 'button' || type === 'shape' ? '#EA580C' : 'transparent', visible: true, locked: false }] })} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[10px] font-bold hover:bg-white/10">+ {type[0].toUpperCase()+type.slice(1)}</button>
                      ))}
                    </div>
                  </div>
                  {(slide.elements || []).length === 0 ? <p className={`rounded-lg border border-dashed p-4 text-xs ${mutedText}`}>No custom layers yet. Add Heading, Text, Image, Button or Shape. The existing slide content will continue to display.</p> : (
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3">
                      <div className="space-y-2">
                        {(slide.elements || []).map((layer, layerIndex) => (
                          <div key={layer.id} className="rounded-xl border border-white/10 p-3 space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase text-orange-300 flex-1">{layerIndex + 1}. {layer.type}</span>
                              <button type="button" aria-label="Move layer up" disabled={layerIndex === 0 || layer.locked} onClick={() => { const next=[...(slide.elements || [])]; [next[layerIndex-1],next[layerIndex]]=[next[layerIndex],next[layerIndex-1]]; updateSlide(slide.id,{elements:next}); }} className="text-xs px-2 py-1 rounded border border-white/10 disabled:opacity-30">↑</button>
                              <button type="button" aria-label="Move layer down" disabled={layerIndex === (slide.elements || []).length-1 || layer.locked} onClick={() => { const next=[...(slide.elements || [])]; [next[layerIndex+1],next[layerIndex]]=[next[layerIndex],next[layerIndex+1]]; updateSlide(slide.id,{elements:next}); }} className="text-xs px-2 py-1 rounded border border-white/10 disabled:opacity-30">↓</button>
                              <button type="button" onClick={() => updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,visible:!item.visible}:item)})} className="text-xs px-2 py-1 rounded border border-white/10">{layer.visible ? 'Hide' : 'Show'}</button>
                              <button type="button" onClick={() => updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,locked:!item.locked}:item)})} className="text-xs px-2 py-1 rounded border border-white/10">{layer.locked ? 'Unlock' : 'Lock'}</button>
                              <button type="button" onClick={() => { if (!window.confirm(`Delete this ${layer.type} layer?`)) return; updateSlide(slide.id,{elements:(slide.elements || []).filter(item=>item.id!==layer.id)}); }} className="text-xs px-2 py-1 rounded border border-rose-500/30 text-rose-300">Delete</button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                              <label className="space-y-1 col-span-2">Text (EN)<input disabled={layer.locked} value={layer.textEn || ''} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,textEn:e.target.value}:item)})} className={`w-full h-8 px-2 rounded border ${inputCls}`}/></label>
                              <label className="space-y-1 col-span-2">Text (বাংলা)<input disabled={layer.locked} value={layer.textBn || ''} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,textBn:e.target.value}:item)})} className={`w-full h-8 px-2 rounded border ${inputCls}`}/></label>
                              {layer.type === 'image' && <div className="col-span-2"><ImagePickerField label="Layer Image" value={layer.imageUrl || ''} onChange={url=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,imageUrl:url}:item)})} isDark={isDark} folder="carousel/layers" /></div>}
                              {layer.type === 'button' && <label className="space-y-1 col-span-2">Button link<input disabled={layer.locked} value={layer.linkUrl || ''} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,linkUrl:e.target.value}:item)})} placeholder="/?view=landing-english" className={`w-full h-8 px-2 rounded border ${inputCls}`}/></label>}
                              {(['x','y','width','height','fontSize'] as const).map(key=><label key={key} className="space-y-1">{key.toUpperCase()} {key==='fontSize'?'(px)':'(%)'}<input disabled={layer.locked} type="number" min={key==='fontSize'?8:0} max={key==='fontSize'?96:100} value={layer[key]} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,[key]:Number(e.target.value)}:item)})} className={`w-full h-8 px-2 rounded border ${inputCls}`}/></label>)}
                              <label className="flex items-center justify-between gap-2">Text color<input disabled={layer.locked} type="color" value={layer.color} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,color:e.target.value}:item)})}/></label>
                              <label className="flex items-center justify-between gap-2">Fill color<input disabled={layer.locked} type="color" value={layer.backgroundColor==='transparent'?'#000000':layer.backgroundColor} onChange={e=>updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,backgroundColor:e.target.value}:item)})}/></label>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold">Live canvas preview</span><div className="flex gap-1"><button type="button" onClick={()=>setLayerPreviewMode('desktop')} className={`rounded px-2 py-1 text-[10px] ${layerPreviewMode==='desktop'?'bg-orange-500 text-white':'border border-white/15'}`}>Desktop</button><button type="button" onClick={()=>setLayerPreviewMode('mobile')} className={`rounded px-2 py-1 text-[10px] ${layerPreviewMode==='mobile'?'bg-orange-500 text-white':'border border-white/15'}`}>Mobile</button></div></div>
                        <div className={`relative mx-auto overflow-hidden rounded-xl border border-white/15 bg-slate-950 transition-all ${layerPreviewMode==='mobile'?'aspect-[9/16] max-w-[220px]':'aspect-video w-full'}`}>
                          {slide.imageUrl && <img src={slide.imageUrl} alt="" className="absolute inset-0 w-full h-full object-contain"/>}
                          {(slide.elements || []).filter(layer=>layer.visible).map(layer=><div key={layer.id} draggable={!layer.locked} onDragEnd={event=>{if(layer.locked)return;const canvas=event.currentTarget.parentElement;if(!canvas)return;const rect=canvas.getBoundingClientRect();const x=Math.max(0,Math.min(100,((event.clientX-rect.left)/rect.width)*100));const y=Math.max(0,Math.min(100,((event.clientY-rect.top)/rect.height)*100));updateSlide(slide.id,{elements:(slide.elements || []).map(item=>item.id===layer.id?{...item,x,y}:item)});}} title={layer.locked?'Layer locked':'Drag to reposition layer'} style={{position:'absolute',left:`${layer.x}%`,top:`${layer.y}%`,width:`${layer.width}%`,height:`${layer.height}%`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:`clamp(8px, ${layer.fontSize/10}vw, ${layer.fontSize}px)`,fontWeight:layer.type==='heading'?800:600,color:layer.color,backgroundColor:layer.backgroundColor,borderRadius:layer.type==='button'?10:layer.type==='shape'?999:0,overflow:'hidden',textAlign:'center',cursor:layer.locked?'default':'move',outline:layer.locked?'none':'1px dashed rgba(255,255,255,.35)'}}>{layer.type==='image' && layer.imageUrl ? <img src={layer.imageUrl} alt="" className="w-full h-full object-contain"/> : (lang==='bn'?layer.textBn:layer.textEn)}</div>)}
                        </div>
                        <p className={`text-[10px] ${mutedText}`}>Layer positions are saved with the existing slide record. Hide, lock, reorder or delete each layer independently.</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className={`rounded-xl border border-white/10 p-4 space-y-3 ${subPanelCls}`}>
                  <div><h4 className="font-extrabold text-sm">Slide Design Studio</h4><p className={mutedText}>Customize this slide independently and preview the result before saving.</p></div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div><label className="block font-semibold mb-1">Dark Overlay · {slide.overlayOpacity ?? 58}%</label><input type="range" min={15} max={90} value={slide.overlayOpacity ?? 58} onChange={(e) => updateSlide(slide.id, { overlayOpacity: Number(e.target.value) })} className="w-full accent-orange-500" /></div>
                    <div><label className="block font-semibold mb-1">Text Placement</label><select value={slide.contentPosition || "bottom-left"} onChange={(e) => updateSlide(slide.id, { contentPosition: e.target.value as HeroSliderItem["contentPosition"] })} className={`w-full h-9 px-2.5 rounded-lg border ${inputCls}`}><option value="bottom-left">Bottom Left</option><option value="center">Center</option><option value="bottom-right">Bottom Right</option></select></div>
                    <div><label className="block font-semibold mb-1">Image Focus</label><select value={slide.imagePosition || "center"} onChange={(e) => updateSlide(slide.id, { imagePosition: e.target.value as HeroSliderItem["imagePosition"] })} className={`w-full h-9 px-2.5 rounded-lg border ${inputCls}`}><option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></div>
                    <div><label className="block font-semibold mb-1">Heading Size</label><select value={slide.titleScale || "medium"} onChange={(e) => updateSlide(slide.id, { titleScale: e.target.value as HeroSliderItem["titleScale"] })} className={`w-full h-9 px-2.5 rounded-lg border ${inputCls}`}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></div>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"><span>Heading Color</span><input aria-label="Heading color" type="color" value={slide.titleColor || "#FFFFFF"} onChange={(e) => updateSlide(slide.id, { titleColor: e.target.value })} className="w-9 h-7 rounded cursor-pointer bg-transparent" /></label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"><span>Description Color</span><input aria-label="Description color" type="color" value={slide.subtitleColor || "#E2E8F0"} onChange={(e) => updateSlide(slide.id, { subtitleColor: e.target.value })} className="w-9 h-7 rounded cursor-pointer bg-transparent" /></label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"><span>Badge Background</span><input aria-label="Badge background color" type="color" value={slide.badgeBgColor || "#EA580C"} onChange={(e) => updateSlide(slide.id, { badgeBgColor: e.target.value })} className="w-9 h-7 rounded cursor-pointer bg-transparent" /></label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"><span>Button Background</span><input aria-label="Button background color" type="color" value={slide.ctaBgColor || "#EA580C"} onChange={(e) => updateSlide(slide.id, { ctaBgColor: e.target.value })} className="w-9 h-7 rounded cursor-pointer bg-transparent" /></label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"><span>Button Text Color</span><input aria-label="Button text color" type="color" value={slide.ctaTextColor || "#FFFFFF"} onChange={(e) => updateSlide(slide.id, { ctaTextColor: e.target.value })} className="w-9 h-7 rounded cursor-pointer bg-transparent" /></label>
                  </div>
                  <div className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-950 aspect-video">
                    {slide.imageUrl ? <img src={slide.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: slide.imagePosition === "top" ? "center top" : slide.imagePosition === "bottom" ? "center bottom" : "center center" }} /> : <div className="absolute inset-0 flex items-center justify-center text-slate-500">Choose a banner image to preview</div>}
                    <div className="absolute inset-0" style={{ background: `linear-gradient(to top, rgba(0,0,0,${(slide.overlayOpacity ?? 58) / 100}) 0%, rgba(0,0,0,${(slide.overlayOpacity ?? 58) / 180}) 58%, rgba(0,0,0,0.08) 100%)` }} />
                    <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-6" style={{ alignItems: slide.contentPosition === "center" ? "center" : slide.contentPosition === "bottom-right" ? "flex-end" : "flex-start", textAlign: slide.contentPosition === "center" ? "center" : slide.contentPosition === "bottom-right" ? "right" : "left" }}>
                      <span className="rounded-full px-2.5 py-1 text-[9px] font-bold text-white" style={{ backgroundColor: slide.badgeBgColor || "#EA580C" }}>{slide.badgeEn || slide.badgeBn || "SLIDE BADGE"}</span>
                      <strong className="mt-2 max-w-[90%] font-extrabold leading-tight" style={{ color: slide.titleColor || "#FFFFFF", fontSize: slide.titleScale === "large" ? "clamp(18px, 3vw, 30px)" : slide.titleScale === "small" ? "clamp(13px, 2vw, 19px)" : "clamp(16px, 2.5vw, 25px)" }}>{slide.titleEn || slide.titleBn || "Banner heading preview"}</strong>
                      <span className="mt-1 max-w-[90%] text-xs" style={{ color: slide.subtitleColor || "#E2E8F0" }}>{slide.subtitleEn || slide.subtitleBn || "Banner description preview"}</span>
                      <span className="mt-3 rounded-lg px-3 py-2 text-[10px] font-extrabold" style={{ backgroundColor: slide.ctaBgColor || "#EA580C", color: slide.ctaTextColor || "#FFFFFF" }}>{slide.ctaEn || slide.ctaBn || "Explore Now"}</span>
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: HERO, ANNOUNCEMENT STRIP & COUNTERS */}
      {cmsTab === 'hero' && (
        <div className={`rounded-2xl p-6 space-y-5 text-xs ${panelCls}`}>
          <h3 className="text-base font-extrabold">Brand Identity, Announcement Bar &amp; Hero Copy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Brand Name</label>
              <input
                value={draft.brandName}
                onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hotline</label>
              <input
                value={draft.hotline}
                onChange={(e) => setDraft({ ...draft, hotline: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Support Email</label>
              <input
                value={draft.supportEmail}
                onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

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
      {cmsTab === 'campuses' && (
        <div className="space-y-6 text-xs">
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
                        onClick={() => {
                          if (!window.confirm(`Remove campus branch "${c.nameEn}" from website settings?`)) return;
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
                    <button type="button" onClick={() => { if (!window.confirm(`Delete programme "${program.titleEn}"?`)) return; setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).filter((item) => item.id !== program.id) })); }} className="text-rose-400 hover:underline">Delete</button>
                  </div></div>
                  <ImagePickerField label="Programme card image" value={program.imageUrl || ''} onChange={(imageUrl) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, imageUrl } : item) }))} folder="classroom-programmes" isDark={isDark} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={program.titleBn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, titleBn: e.target.value } : item) }))} placeholder="Programme title BN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.titleEn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, titleEn: e.target.value } : item) }))} placeholder="Programme title EN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.audienceBn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, audienceBn: e.target.value } : item) }))} placeholder="Audience BN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.audienceEn} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, audienceEn: e.target.value } : item) }))} placeholder="Audience EN" className={`h-8 px-2.5 rounded border ${inputCls}`} />
                    <input value={program.category} onChange={(e) => setDraft((prev) => ({ ...prev, offlinePrograms: (prev.offlinePrograms || SEED_SITE_SETTINGS.offlinePrograms || []).map((item) => item.id === program.id ? { ...item, category: e.target.value } : item) }))} placeholder="Category / track" className={`h-8 px-2.5 rounded border sm:col-span-2 ${inputCls}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>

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
                      onClick={() => {
                        if (!window.confirm(`Delete notice "${n.titleEn || n.titleBn}"?`)) return;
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
        </div>
      )}

      {/* SUBTAB 4: CATEGORIES, FACULTY & FAQ */}
      {cmsTab === 'catalog_faculty' && (
        <div className="space-y-6 text-xs">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Faculty Mentor Profiles</h3>
              <button
                type="button"
                onClick={() => {
                  const nextTeacher: TeacherProfile = {
                    id: `teacher-${Date.now()}`,
                    name: 'New Instructor',
                    nameBn: 'নতুন শিক্ষক',
                    title: 'Senior English & IELTS Faculty',
                    titleBn: 'সিনিয়র ইংরেজি ও IELTS শিক্ষক',
                    specialty: 'IELTS & Spoken',
                    specialtyBn: 'IELTS ও Spoken English',
                    imageUrl: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
                    studentsCount: 250,
                    rating: 4.9,
                    active: true,
                  };
                  setDraft({ ...draft, teachers: [...(draft.teachers || []), nextTeacher] });
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Mentor</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(draft.teachers || []).map((t) => {
                const isDropTarget = dragOverKey === `teachers:${t.id}` && dragState?.id !== t.id;
                return (
                <div
                  key={t.id}
                  onDragOver={(e) => {
                    if (dragState?.list !== 'teachers') return;
                    e.preventDefault();
                    if (dragOverKey !== `teachers:${t.id}`) {
                      setDragOverKey(`teachers:${t.id}`);
                    }
                  }}
                  onDrop={(e) => {
                    if (dragState?.list !== 'teachers') return;
                    e.preventDefault();
                    handleDropReorder('teachers', t.id);
                  }}
                  className={`rounded-xl border p-4 space-y-3 transition-all ${subPanelCls} ${
                    isDropTarget ? 'ring-2 ring-emerald-400' : ''
                  }`}
                >
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDragState({ list: 'teachers', id: t.id });
                    }}
                    onDragEnd={() => {
                      setDragState(null);
                      setDragOverKey(null);
                    }}
                    title="Drag to reorder mentor"
                    className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                  >
                    <span className="font-bold inline-flex items-center gap-1.5">
                      <GripVertical className={`w-3.5 h-3.5 ${mutedText}`} />
                      <span>{t.name}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={t.active !== false}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              teachers: (draft.teachers || []).map((x) =>
                                x.id === t.id ? { ...x, active: e.target.checked } : x
                              ),
                            })
                          }
                          className="accent-orange-500"
                        />
                        <span>Active</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`Remove faculty profile "${t.name}"?`)) return;
                          setDraft({
                            ...draft,
                            teachers: (draft.teachers || []).filter((x) => x.id !== t.id),
                          });
                        }}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={t.name}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          teachers: (draft.teachers || []).map((x) =>
                            x.id === t.id ? { ...x, name: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Teacher Name"
                      className={`h-8 px-2.5 rounded border font-bold ${inputCls}`}
                    />
                    <input
                      value={t.specialty}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          teachers: (draft.teachers || []).map((x) =>
                            x.id === t.id ? { ...x, specialty: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Specialty"
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      value={t.title}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          teachers: (draft.teachers || []).map((x) =>
                            x.id === t.id ? { ...x, title: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="Designation / Bio"
                      className={`h-8 px-2.5 rounded border col-span-2 ${inputCls}`}
                    />
                    <textarea
                      value={t.bioBn || ''}
                      onChange={(e) => setDraft({ ...draft, teachers: (draft.teachers || []).map((x) => x.id === t.id ? { ...x, bioBn: e.target.value } : x) })}
                      placeholder="পরিচিতি (বাংলা)"
                      rows={2}
                      className={`px-2.5 py-2 rounded border col-span-2 ${inputCls}`}
                    />
                    <textarea
                      value={t.bioEn || ''}
                      onChange={(e) => setDraft({ ...draft, teachers: (draft.teachers || []).map((x) => x.id === t.id ? { ...x, bioEn: e.target.value } : x) })}
                      placeholder="Biography (English)"
                      rows={2}
                      className={`px-2.5 py-2 rounded border col-span-2 ${inputCls}`}
                    />
                    {([
                      ['nameBn', 'নাম (বাংলা)'], ['titleBn', 'পদবি (বাংলা)'],
                      ['specialtyBn', 'বিশেষত্ব (বাংলা)'], ['qualifications', 'Qualifications'],
                      ['experienceYears', 'Experience'], ['subjects', 'Subjects (comma separated)'],
                      ['subjectsBn', 'বিষয়সমূহ (কমা দিয়ে)'], ['email', 'Public Email'],
                      ['phone', 'Public Phone'], ['location', 'Location / Branch'],
                    ] as const).map(([key, placeholder]) => (
                      <input
                        key={key}
                        value={t[key] || ''}
                        onChange={(e) => setDraft({ ...draft, teachers: (draft.teachers || []).map((x) => x.id === t.id ? { ...x, [key]: e.target.value } : x) })}
                        placeholder={placeholder}
                        className={`h-8 px-2.5 rounded border ${inputCls}`}
                      />
                    ))}
                    <input
                      type="number"
                      value={t.studentsCount}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          teachers: (draft.teachers || []).map((x) =>
                            x.id === t.id ? { ...x, studentsCount: Number(e.target.value || 0) } : x
                          ),
                        })
                      }
                      placeholder="Students"
                      className={`h-8 px-2.5 rounded border font-mono ${inputCls}`}
                    />
                    <input
                      type="number"
                      step="0.1"
                      max={5}
                      value={t.rating}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          teachers: (draft.teachers || []).map((x) =>
                            x.id === t.id ? { ...x, rating: Number(e.target.value || 4.9) } : x
                          ),
                        })
                      }
                      placeholder="Rating"
                      className={`h-8 px-2.5 rounded border font-mono ${inputCls}`}
                    />
                  </div>
                  <ImagePickerField
                    label="Instructor Portrait"
                    value={t.imageUrl}
                    onChange={(url) =>
                      setDraft({
                        ...draft,
                        teachers: (draft.teachers || []).map((x) =>
                          x.id === t.id ? { ...x, imageUrl: url } : x
                        ),
                      })
                    }
                    isDark={isDark}
                    folder="faculty"
                  />
                </div>
                );
              })}
            </div>
          </div>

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
                    const updateSeo = (field: 'title' | 'description' | 'canonicalUrl' | 'ogImageUrl' | 'robots', value: string) => {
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

      {cmsTab === 'navigation' && (
        <div className="space-y-5" data-testid="admin-navigation-menu-builder">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">Header Navigation Menu Builder</h3>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Edit Bangla and English labels, choose destinations, reorder links, and show or hide menu items. Portal links remain role-based for security.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraft((prev) => {
                  const items = prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU;
                  return {
                    ...prev,
                    navigationMenus: [...items, {
                      id: `nav-${Date.now()}`,
                      group: 'primary',
                      view: 'landing-store',
                      labelBn: 'নতুন মেনু',
                      labelEn: 'New Menu',
                      active: true,
                      order: items.length + 1,
                    }],
                  };
                })}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Menu Item
              </button>
            </div>
            <div className="space-y-3">
              {[...(draft.navigationMenus ?? DEFAULT_NAVIGATION_MENU)]
                .sort((a, b) => a.order - b.order)
                .map((item, index) => (
                  <div key={item.id} className={`rounded-xl border p-4 space-y-3 ${subPanelCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">Menu Item {index + 1}</span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={item.active}
                            onChange={(e) => setDraft((prev) => ({
                              ...prev,
                              navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map((x) =>
                                x.id === item.id ? { ...x, active: e.target.checked } : x
                              ),
                            }))}
                            className="w-4 h-4 accent-orange-500"
                          />
                          Visible
                        </label>
                        <button
                          type="button"
                          onClick={() => setDraft((prev) => ({
                            ...prev,
                            navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU)
                              .filter((x) => x.id !== item.id)
                              .map((x, idx) => ({ ...x, order: idx + 1 })),
                          }))}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          aria-label={`Delete menu item ${item.labelEn}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                      <label className="text-xs font-semibold space-y-1">
                        <span>Menu Group</span>
                        <select
                          value={item.group}
                          onChange={(e) => setDraft((prev) => ({
                            ...prev,
                            navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map((x) =>
                              x.id === item.id ? { ...x, group: e.target.value as NavigationMenuItem['group'] } : x
                            ),
                          }))}
                          className={`w-full h-9 px-2 rounded-lg border ${inputCls}`}
                        >
                          <option value="primary">Top-level Header</option>
                          <option value="class">Class 5–12 Dropdown</option>
                          <option value="english">English Dropdown</option>
                        </select>
                      </label>
                      <label className="text-xs font-semibold space-y-1">
                        <span>Destination Page</span>
                        <select
                          value={item.view}
                          onChange={(e) => setDraft((prev) => ({
                            ...prev,
                            navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map((x) =>
                              x.id === item.id ? { ...x, view: e.target.value as AppView } : x
                            ),
                          }))}
                          className={`w-full h-9 px-2 rounded-lg border ${inputCls}`}
                        >
                          <option value="home">Home</option>
                          <option value="landing-class">Class 5–12</option>
                          <option value="landing-ssc">SSC</option>
                          <option value="landing-hsc">HSC</option>
                          <option value="landing-english">English</option>
                          <option value="landing-skills">Skills &amp; IELTS</option>
                          <option value="landing-free">Free Courses</option>
                          <option value="landing-store">Book Store</option>
                          <option value="landing-teachers">Teachers &amp; Faculty</option>
                          <option value="live-classes">Live Classes</option>
                          <option value="verify-cert">Verify Certificate</option>
                        </select>
                      </label>
                      <label className="text-xs font-semibold space-y-1">
                        <span>Bangla Label</span>
                        <input
                          value={item.labelBn}
                          onChange={(e) => setDraft((prev) => ({
                            ...prev,
                            navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map((x) =>
                              x.id === item.id ? { ...x, labelBn: e.target.value } : x
                            ),
                          }))}
                          className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                          placeholder="বাংলা মেনু নাম"
                        />
                      </label>
                      <label className="text-xs font-semibold space-y-1">
                        <span>English Label</span>
                        <input
                          value={item.labelEn}
                          onChange={(e) => setDraft((prev) => ({
                            ...prev,
                            navigationMenus: (prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map((x) =>
                              x.id === item.id ? { ...x, labelEn: e.target.value } : x
                            ),
                          }))}
                          className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                          placeholder="English menu name"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => setDraft((prev) => {
                          const items = [...(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a, b) => a.order - b.order);
                          const from = items.findIndex((x) => x.id === item.id);
                          if (from <= 0) return prev;
                          [items[from - 1], items[from]] = [items[from], items[from - 1]];
                          return { ...prev, navigationMenus: items.map((x, idx) => ({ ...x, order: idx + 1 })) };
                        })}
                        className="px-2.5 py-1.5 rounded-lg border text-xs disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === (draft.navigationMenus ?? DEFAULT_NAVIGATION_MENU).length - 1}
                        onClick={() => setDraft((prev) => {
                          const items = [...(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a, b) => a.order - b.order);
                          const from = items.findIndex((x) => x.id === item.id);
                          if (from < 0 || from >= items.length - 1) return prev;
                          [items[from + 1], items[from]] = [items[from], items[from + 1]];
                          return { ...prev, navigationMenus: items.map((x, idx) => ({ ...x, order: idx + 1 })) };
                        })}
                        className="px-2.5 py-1.5 rounded-lg border text-xs disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
            <p className={`text-[11px] ${mutedText}`}>
              Use “Publish All CMS Changes” above to save the menu. Role-specific Student, Teacher, Guardian, Branch and Admin portal shortcuts stay protected and are not editable here.
            </p>
          </div>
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
            </div>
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

      {cmsTab === 'footer_social' && (
        <div className="space-y-5" data-testid="admin-footer-social-settings">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">Website Footer & Social Media</h3>
                <p className={`text-xs mt-1 ${mutedText}`}>Add official profile links, choose which icons appear, and publish them in the public website footer.</p>
              </div>
              <button type="button" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: [...(prev.socialLinks || []), { id: `social-${Date.now()}`, platform: 'facebook', label: 'Facebook', url: '', active: true }] }))} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Social Link
              </button>
            </div>
            {(draft.socialLinks || []).length === 0 && <p className={`text-xs ${mutedText}`}>No social profiles added. Use “Add Social Link” to add your official pages.</p>}
            <div className="space-y-3">
              {(draft.socialLinks || []).map((link, index) => (
                <div key={link.id} className={`grid grid-cols-1 md:grid-cols-[150px_1fr_2fr_auto_auto_auto] gap-3 items-end rounded-xl border p-3 ${subPanelCls}`}>
                  <label className="block text-xs font-semibold space-y-1">
                    <span>Platform</span>
                    <select value={link.platform} onChange={(e) => {
                      const platform = e.target.value as NonNullable<SiteSettings['socialLinks']>[number]['platform'];
                      const label = ({ facebook: 'Facebook', youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', telegram: 'Telegram', x: 'X', threads: 'Threads', pinterest: 'Pinterest', vimeo: 'Vimeo', website: 'Website' } as const)[platform];
                      setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, platform, label } : item) }));
                    }} className={`w-full h-10 rounded-lg border px-2 ${inputCls}`}>
                      <option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="whatsapp">WhatsApp</option><option value="linkedin">LinkedIn</option><option value="telegram">Telegram</option><option value="x">X / Twitter</option><option value="threads">Threads</option><option value="pinterest">Pinterest</option><option value="vimeo">Vimeo</option><option value="website">Website</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold space-y-1">
                    <span>Display Name</span>
                    <input value={link.label} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, label: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="Facebook" />
                  </label>
                  <label className="block text-xs font-semibold space-y-1">
                    <span>Profile URL</span>
                    <input type="url" value={link.url} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, url: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="https://..." />
                  </label>
                  <label className="flex items-center justify-center gap-2 text-xs font-semibold h-10 px-2">
                    <input type="checkbox" checked={link.active} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, active: e.target.checked } : item) }))} className="w-4 h-4 accent-emerald-500" /> Show
                  </label>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Move ${link.label} up`} title="Move up" disabled={index === 0}
                      onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; return { ...prev, socialLinks: items }; })}
                      className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30" ><ArrowUp className="w-4 h-4 mx-auto" /></button>
                    <button type="button" aria-label={`Move ${link.label} down`} title="Move down" disabled={index === (draft.socialLinks || []).length - 1}
                      onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index], items[index + 1]] = [items[index + 1], items[index]]; return { ...prev, socialLinks: items }; })}
                      className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30" ><ArrowDown className="w-4 h-4 mx-auto" /></button>
                  </div>
                  <button type="button" aria-label={`Remove ${link.label || 'social link'}`} title="Remove link" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).filter((item) => item.id !== link.id) }))} className="h-10 w-10 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center justify-center">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className={`rounded-xl border p-3 text-xs ${subPanelCls}`}>
              <p className="font-bold mb-1">Publishing</p>
              <p className={mutedText}>Use “Publish All CMS Changes” above to save. Active links with a valid http/https address appear in the footer; hidden or empty links are not shown.</p>
            </div>
            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => void onSaveSettings()} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2">
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Footer & Social Links'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
