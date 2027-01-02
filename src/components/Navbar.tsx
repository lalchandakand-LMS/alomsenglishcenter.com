import {
  Award,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CheckCheck,
  ChevronDown,
  FileText,
  Globe,
  GraduationCap,
  Headphones,
  Menu,
  Mic,
  PenLine,
  Phone,
  Search,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AppNotification,
  AppView,
  CategoryDefinition,
  CourseCategory,
  NavigationMenuItem,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { UI_COPY, type AppLanguage } from '../i18n/translations';
import {
  countUnreadNotifications,
  COURSE_CATEGORIES,
  isSafeExternalHttpUrl,
  isSafeImageSrc,
  normalizeHexColor,
} from '../utils/lmsLogic';
import { PWAInstallButton } from './PWAInstallButton';
import { NavigationMenuIcon } from './NavigationMenuIcon';

export function getExternalNavigationLinkProps(href?: string, openInNewTab?: boolean) {
  if (!isSafeExternalHttpUrl(href)) return null;
  return {
    href: href!.trim(),
    target: openInNewTab ? '_blank' as const : undefined,
    rel: openInNewTab ? 'noopener noreferrer' : undefined,
  };
}

function CategoryMenuIcon({ icon }: { icon?: string }) {
  const iconClass = "h-4 w-4";
  switch ((icon || '').toLowerCase()) {
    case 'graduation': return <GraduationCap className={iconClass} />;
    case 'mic': return <Mic className={iconClass} />;
    case 'pen': return <PenLine className={iconClass} />;
    case 'book': return <BookOpen className={iconClass} />;
    case 'sparkles': return <Sparkles className={iconClass} />;
    case 'headphones': return <Headphones className={iconClass} />;
    case 'award': return <Award className={iconClass} />;
    case 'briefcase': return <BriefcaseBusiness className={iconClass} />;
    default: return <FileText className={iconClass} />;
  }
}

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserProfile | null;
  isAdmin: boolean;
  isBranchManager?: boolean;
  onSignIn: () => void;
  onOpenRegister?: () => void;
  onSignOut: () => void;
  authBusy: boolean;
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onSearchSubmit?: () => void;
  onSelectCategory?: (category: CourseCategory | string) => void;
  settings?: SiteSettings;
  notifications?: AppNotification[];
  seenNotificationIds?: string[];
  onMarkNotificationSeen?: (id: string) => void;
  onMarkAllNotificationsSeen?: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  user,
  isAdmin,
  isBranchManager = false,
  onSignIn,
  onOpenRegister,
  onSignOut,
  authBusy,
  lang,
  onChangeLang,
  searchQuery = '',
  onSearchChange,
  onSearchSubmit,
  onSelectCategory,
  settings,
  notifications = [],
  seenNotificationIds = [],
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(false);
  const [portalsOpen, setPortalsOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchPopoverOpen, setSearchPopoverOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const hoverOpenedRef = useRef<{ menu: 'class' | 'tracks' | 'portals' | null; ts: number }>({
    menu: null,
    ts: 0,
  });
  const t = UI_COPY[lang];

  useEffect(() => {
    const closeAllMenus = () => {
      setClassMenuOpen(false);
      setTracksOpen(false);
      setPortalsOpen(false);
      setNotifOpen(false);
      setSearchPopoverOpen(false);
      hoverOpenedRef.current = { menu: null, ts: 0 };
    };
    const onMouseDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        closeAllMenus();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllMenus();
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const dynamicCategories: CategoryDefinition[] = (settings?.categories || []).filter((c) => c.active);
  const popularKeywords = ['IELTS 8.0', 'Spoken Pro', 'HSC English', 'Grammar', 'Kids Phonics'];

  const brandName = settings?.brandName?.trim() || t.brand;
  const rawLogoUrl = settings?.seoMeta?.logoUrl;
  const logoUrl = rawLogoUrl && isSafeImageSrc(rawLogoUrl) ? rawLogoUrl : '/aec-logo.png';
  const hotlineText = (settings?.hotline?.trim() || '16910').split(' ')[0];
  const announcementText = lang === 'bn'
    ? settings?.announcementTextBn?.trim() || settings?.announcementText?.trim() || ''
    : settings?.announcementText?.trim() || '';
  const announcementCta = lang === 'bn'
    ? settings?.announcementCtaBn?.trim() || settings?.announcementCta?.trim() || ''
    : settings?.announcementCta?.trim() || '';
  const showAnnouncement = Boolean(settings?.announcementActive && announcementText && !announcementDismissed);
  const theme = settings?.themeColors;
  const primaryAccent = normalizeHexColor(theme?.primaryAccent, '#1CAB55');
  const configuredNavbarBg = normalizeHexColor(theme?.navbarBg, '#071426');
  const configuredNavbarText = normalizeHexColor(theme?.navbarText, '#F8FAFC');
  const navbarBg = /^#(?:fff|ffffff)$/i.test(configuredNavbarBg) ? 'rgba(7,20,38,0.9)' : configuredNavbarBg;
  const navbarText = /^#(?:0f172a|111827|000|000000)$/i.test(configuredNavbarText) ? '#F8FAFC' : configuredNavbarText;

  const unreadCount = countUnreadNotifications(notifications, seenNotificationIds);
  const seenSet = new Set(seenNotificationIds);

  const hasCustomNavigation = Array.isArray(settings?.navigationMenus);
  const configuredNavigation = [...(settings?.navigationMenus || [])]
    .filter((item) => item.active)
    .sort((a, b) => a.order - b.order);
  const mapNavigationItems = (group: NavigationMenuItem['group']) =>
    configuredNavigation
      .filter((item) => item.group === group)
      .map((item) => ({ id: item.view, labelBn: item.labelBn, labelEn: item.labelEn, icon: item.icon, iconUrl: item.iconUrl, href: item.destinationType === 'external' ? item.customUrl : undefined, openInNewTab: item.openInNewTab }));

  const classLandingItems: Array<{ id: AppView; labelBn: string; labelEn: string; icon?: string; iconUrl?: string; href?: string; openInNewTab?: boolean }> =
    hasCustomNavigation
      ? mapNavigationItems('class')
      : [
          { id: 'landing-class', labelBn: 'ক্লাস ৫–১২ (Class 5–12)', labelEn: 'Class 5–12 Academic', icon: 'graduation-cap' },
          { id: 'landing-ssc', labelBn: 'এসএসসি (SSC 27/28/29)', labelEn: 'SSC Batches', icon: 'book-open' },
          { id: 'landing-hsc', labelBn: 'এইচএসসি (HSC 26/27/28)', labelEn: 'HSC Batches', icon: 'book-open' },
        ];

  const englishLandingItems: Array<{ id: AppView; labelBn: string; labelEn: string; icon?: string; iconUrl?: string; href?: string; openInNewTab?: boolean }> =
    hasCustomNavigation
      ? mapNavigationItems('english')
      : [
          { id: 'landing-english', labelBn: 'ইংরেজি (অনলাইন ও অফলাইন)', labelEn: 'English Online/Offline', icon: 'laptop' },
          { id: 'landing-skills', labelBn: 'স্কিলস ও IELTS', labelEn: 'Skills & IELTS', icon: 'award' },
          { id: 'landing-free', labelBn: 'ফ্রি কোর্সসমূহ', labelEn: 'Free Courses', icon: 'gift' },
        ];

  // Keep the most-used public destinations visible in the desktop header,
  // matching the supplied AEC navigation reference. Role-specific workspaces
  // remain grouped under Portals.
  const primaryNavItems: Array<{ id: AppView; label: string; icon?: string; iconUrl?: string; scrollTarget?: string; href?: string; openInNewTab?: boolean }> = hasCustomNavigation
    ? configuredNavigation
        .filter((item) => item.group === 'primary')
        .map((item) => ({
          id: /teacher|শিক্ষক/i.test(`${item.labelBn} ${item.labelEn}`) ? 'landing-teachers' as AppView : item.view,
          label: lang === 'bn' ? item.labelBn : item.labelEn,
          icon: item.icon,
          iconUrl: item.iconUrl,
          href: item.destinationType === 'external' ? item.customUrl : undefined,
          openInNewTab: item.openInNewTab,
        }))
    : [
        { id: 'landing-store', label: lang === 'bn' ? 'বুক স্টোর' : 'Store', icon: 'shopping-bag' },
        { id: 'live-classes', label: t.nav.liveClasses, icon: 'video' },
        { id: 'verify-cert', label: t.nav.verifyCert, icon: 'badge-check' },
        { id: 'landing-teachers', label: lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Our Teachers', icon: 'users' },
        { id: 'activities', label: lang === 'bn' ? 'কার্যক্রম ও অর্জন' : 'Activities & Gallery', icon: 'images' },
      ];

  // Keep the public teacher directory and activities gallery reachable even when CMS navigation is customized.
  const hasTeacherDestination = primaryNavItems.some(
    (item) => item.id === 'landing-teachers' || /teacher|শিক্ষক/i.test(item.label)
  );
  if (!hasTeacherDestination) {
    primaryNavItems.push({
      id: 'landing-teachers',
      label: lang === 'bn' ? 'শিক্ষকমণ্ডলী' : 'Our Teachers',
    });
  }
  if (!primaryNavItems.some((item) => item.id === 'activities')) {
    primaryNavItems.push({
      id: 'activities',
      label: lang === 'bn' ? 'কার্যক্রম ও অর্জন' : 'Activities & Gallery',
    });
  }

  // Private portal navigation is visible to Admins only.
  // Student, Teacher, Guardian, and Branch Manager users enter their own workspace
  // through the authenticated role flow; visitors and non-admin users never see this menu.
  const portalNavItems: Array<{ id: AppView; label: string }> = !isAdmin
    ? []
    : [
        { id: 'my-learning', label: lang === 'bn' ? 'শিক্ষার্থী প্যানেল' : 'Student Portal' },
        { id: 'teacher', label: lang === 'bn' ? 'শিক্ষক প্যানেল' : 'Teacher Portal' },
        { id: 'guardian', label: lang === 'bn' ? 'অভিভাবক প্যানেল' : 'Guardian Portal' },
        { id: 'branch-manager', label: lang === 'bn' ? 'ব্রাঞ্চ ম্যানেজার প্যানেল' : 'Branch Manager Portal' },
        { id: 'admin', label: lang === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Console' },
      ];

  const landingShortcutItems: Array<{ id: AppView; labelBn: string; labelEn: string; icon?: string; href?: string; openInNewTab?: boolean }> = [
    ...classLandingItems,
    ...englishLandingItems,
    { id: 'landing-store', labelBn: 'বুক স্টোর ও PDF', labelEn: 'Book Store & PDF', icon: 'shopping-bag' },
    { id: 'landing-teachers', labelBn: 'শিক্ষকমণ্ডলী', labelEn: 'Our Teachers', icon: 'users' },
  ];

  const navItems: Array<{ id: AppView; label: string; icon?: string; scrollTarget?: string; href?: string; openInNewTab?: boolean }> = [
    { id: 'home', label: t.nav.courses },
    ...primaryNavItems,
    ...portalNavItems,
  ];

  const openMenuOnHover = (menu: 'class' | 'tracks' | 'portals') => {
    hoverOpenedRef.current = { menu, ts: Date.now() };
    setClassMenuOpen(menu === 'class');
    setTracksOpen(menu === 'tracks');
    setPortalsOpen(menu === 'portals');
  };

  const toggleMenuOnClick = (menu: 'class' | 'tracks' | 'portals') => {
    const isCurrentlyOpen =
      menu === 'class' ? classMenuOpen : menu === 'tracks' ? tracksOpen : portalsOpen;
    const justHoveredOpen =
      hoverOpenedRef.current.menu === menu && Date.now() - hoverOpenedRef.current.ts < 600;
    hoverOpenedRef.current = { menu: null, ts: 0 };

    if (isCurrentlyOpen && justHoveredOpen) {
      return;
    }

    const nextOpen = !isCurrentlyOpen;
    setClassMenuOpen(menu === 'class' ? nextOpen : false);
    setTracksOpen(menu === 'tracks' ? nextOpen : false);
    setPortalsOpen(menu === 'portals' ? nextOpen : false);
  };

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setPortalsOpen(false);
    setTracksOpen(false);
    setClassMenuOpen(false);
    setSearchPopoverOpen(false);
    hoverOpenedRef.current = { menu: null, ts: 0 };
  };

  const handleNavItemClick = (item: { id: AppView; scrollTarget?: string }) => {
    if (!item.scrollTarget) {
      handleNavClick(item.id);
      return;
    }
    handleNavClick('home');
    window.setTimeout(() => {
      document.getElementById(item.scrollTarget!)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 90);
  };

  const handleSelectTrackAndScroll = (slug: CourseCategory | string) => {
    setTracksOpen(false);
    setClassMenuOpen(false);
    setMobileMenuOpen(false);
    hoverOpenedRef.current = { menu: null, ts: 0 };
    onSelectCategory?.(slug);
    onNavigate('home');
    window.setTimeout(() => {
      onSearchSubmit?.();
    }, 60);
  };

  return (
    <header
      ref={headerRef}
      style={{ backgroundColor: navbarBg, color: navbarText }}
      className="aec-public-header sticky top-0 z-40 border-b border-white/10 shadow-[0_8px_28px_rgba(0,0,0,0.28)] backdrop-blur-2xl"
    >
      <div className="aec-public-nav-row max-w-[1440px] mx-auto px-2.5 sm:px-4 h-[60px] flex items-center justify-between gap-1.5 sm:gap-2">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          style={{ color: navbarText }}
          className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-extrabold tracking-tight whitespace-nowrap shrink min-w-0 font-display"
        >
          <img
            src={logoUrl}
            alt={brandName}
            referrerPolicy="no-referrer"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-amber-400/50 bg-white shrink-0"
          />
          <span className="max-w-[92px] sm:max-w-[140px] xl:max-w-[175px] truncate">{brandName}</span>
        </a>

        <nav aria-label="Primary navigation" className="aec-primary-nav hidden lg:flex items-center gap-2.5 xl:gap-3.5">
          <div
            className="relative"
            onMouseEnter={() => openMenuOnHover('class')}
            onMouseLeave={() => setClassMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => toggleMenuOnClick('class')}
              style={{
                color: classLandingItems.some((i) => i.id === activeView)
                  ? primaryAccent
                  : navbarText,
              }}
              className="inline-flex items-center gap-1 text-xs xl:text-[13px] font-semibold whitespace-nowrap py-1 hover:opacity-80 cursor-pointer"
            >
              <span>Class 5-12</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            {classMenuOpen && (
              <div className="absolute left-0 top-full pt-1.5 z-50 w-60">
                <div className="rounded-2xl border border-orange-300/20 bg-[#071426]/95 shadow-[0_18px_52px_rgba(0,0,0,.58),0_0_28px_rgba(249,115,22,.12)] p-2 text-white backdrop-blur-2xl">
                  {classLandingItems.map((lp) => (
                    lp.href ? <a key={`${lp.id}-${lp.labelEn}`} href={lp.href} target={lp.openInNewTab ? '_blank' : undefined} rel={lp.openInNewTab ? 'noopener noreferrer' : undefined} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:bg-emerald-400/10">{lp.iconUrl ? <img src={lp.iconUrl} alt="" className="h-4 w-4 object-contain"/> : {lp.iconUrl ? <img src={lp.iconUrl} alt="" className="h-4 w-4 object-contain"/> : <NavigationMenuIcon icon={lp.icon}/> }}{lang === 'bn' ? lp.labelBn : lp.labelEn}</a> : <button key={lp.id} type="button" onClick={() => handleNavClick(lp.id)} className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer text-left transition-all duration-300 border border-transparent hover:border-emerald-300/30 hover:bg-emerald-400/10 hover:text-emerald-200 hover:shadow-[0_0_16px_rgba(16,185,129,.22)] ${activeView === lp.id ? 'bg-emerald-400/15 text-emerald-200 border-emerald-300/30 shadow-[0_0_14px_rgba(16,185,129,.18)]' : 'text-slate-200'}`}><span className="inline-flex items-center gap-2">{lp.iconUrl ? <img src={lp.iconUrl} alt="" className="h-4 w-4 object-contain"/> : <NavigationMenuIcon icon={lp.icon}/ >}{lang === 'bn' ? lp.labelBn : lp.labelEn}</span></button>
                  ))}
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => handleSelectTrackAndScroll('Admission')}
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 border border-transparent hover:border-emerald-300/30 hover:bg-emerald-400/10 hover:text-emerald-200 hover:shadow-[0_0_16px_rgba(16,185,129,.22)] transition-all duration-300 cursor-pointer text-left"
                  >
                    {lang === 'bn' ? 'বিশ্ববিদ্যালয় এডমিশন ব্যাচ' : 'University Admission'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div
            className="relative"
            onMouseEnter={() => openMenuOnHover('tracks')}
            onMouseLeave={() => setTracksOpen(false)}
          >
            <button
              type="button"
              onClick={() => toggleMenuOnClick('tracks')}
              style={{
                color:
                  englishLandingItems.some((i) => i.id === activeView) || activeView === 'home'
                    ? primaryAccent
                    : navbarText,
              }}
              className="inline-flex items-center gap-1 text-xs xl:text-[13px] font-semibold whitespace-nowrap py-1 hover:opacity-80 cursor-pointer"
            >
              <span>{lang === 'bn' ? 'English ও কোর্স' : 'English'}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            {tracksOpen && (
              <div className="absolute left-0 top-full pt-1.5 z-50 w-64">
                <div className="rounded-2xl border border-emerald-300/25 bg-[#071426]/95 shadow-[0_16px_48px_rgba(0,0,0,.55),0_0_24px_rgba(16,185,129,.16)] p-2 text-white backdrop-blur-2xl">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {lang === 'bn' ? 'ইংরেজি ও স্কিলস পেজ' : 'English Landing Pages'}
                  </p>
                  {englishLandingItems.map((lp) => {
                    const label = lang === 'bn' ? lp.labelBn : lp.labelEn;
                    const content = <><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-orange-300/20 bg-gradient-to-br from-orange-400/20 to-amber-300/10 text-orange-200">{lp.iconUrl ? <img src={lp.iconUrl} alt="" className="h-5 w-5 object-contain"/> : <NavigationMenuIcon icon={lp.icon} className="h-4 w-4" />}</span><span className="min-w-0 flex-1 truncate">{label}</span></>;
                    return lp.href
                      ? <a key={`${lp.id}-${lp.labelEn}`} href={lp.href} target={lp.openInNewTab ? '_blank' : undefined} rel={lp.openInNewTab ? 'noopener noreferrer' : undefined} className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-xs font-semibold text-slate-200 transition-all duration-300 hover:border-orange-300/25 hover:bg-orange-400/10 hover:text-orange-100">{content}</a>
                      : <button key={lp.id} type="button" onClick={() => handleNavClick(lp.id)} className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left text-xs font-semibold text-slate-200 transition-all duration-300 hover:border-orange-300/25 hover:bg-orange-400/10 hover:text-orange-100">{content}</button>;
                  })}
                  <div className="my-1.5 border-t border-slate-100" />
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {lang === 'bn' ? 'সকল কোর্স ক্যাটাগরি' : 'All Course Tracks'}
                  </p>
                  {(dynamicCategories.length > 0
                    ? dynamicCategories.map((c) => ({
                        slug: c.slug,
                        label: lang === 'bn' ? c.nameBn : c.nameEn,
                        badge: c.badge,
                        icon: c.icon,
                        colorFrom: c.colorFrom,
                        colorTo: c.colorTo,
                      }))
                    : COURSE_CATEGORIES.map((c) => ({
                        slug: c,
                        label: c,
                        badge: c.slice(0, 5),
                        icon: 'book',
                        colorFrom: '#F97316',
                        colorTo: '#D97706',
                      }))
                  ).map((cat) => {
                    const accent = normalizeHexColor(cat.colorFrom, '#F97316');
                    const accentEnd = normalizeHexColor(cat.colorTo, '#D97706');
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => handleSelectTrackAndScroll(cat.slug)}
                        className="group flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left text-xs font-semibold text-slate-200 transition-all duration-300 hover:border-white/15 hover:bg-white/[0.06] hover:text-white"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/10 text-white shadow-inner transition-transform duration-300 group-hover:scale-105" style={{ background: `linear-gradient(135deg, ${accent}55, ${accentEnd}35)`, color: accent }}>
                          <CategoryMenuIcon icon={cat.icon} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{cat.label}</span>
                        <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[9px] font-black tracking-wider text-slate-300">{cat.badge}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {primaryNavItems.map((item) => {
            const isActive = !item.scrollTarget && !item.href && activeView === item.id;
            const style = isActive ? { color: primaryAccent, borderColor: primaryAccent } : { color: navbarText, borderColor: 'transparent' };
            const className = "inline-flex items-center gap-1.5 text-xs xl:text-[13px] font-semibold whitespace-nowrap shrink-0 py-1 border-b-2 hover:opacity-80 cursor-pointer";
            const content = <span>{item.label}</span>;
            return item.href ? <a key={`${item.id}-${item.label}`} href={item.href} target={item.openInNewTab ? '_blank' : undefined} rel={item.openInNewTab ? 'noopener noreferrer' : undefined} style={style} className={className}>{content}</a> : <button key={item.id} type="button" onClick={() => handleNavItemClick(item)} style={style} className={className}>{content}</button>;
          })}

          {isAdmin && portalNavItems.length > 0 && <div
            className="relative"
            onMouseEnter={() => openMenuOnHover('portals')}
            onMouseLeave={() => setPortalsOpen(false)}
          >
            <button
              type="button"
              onClick={() => toggleMenuOnClick('portals')}
              style={{
                color: portalNavItems.some((p) => p.id === activeView) ? primaryAccent : navbarText,
              }}
              className="inline-flex items-center gap-1 text-xs xl:text-[13px] font-semibold whitespace-nowrap py-1 hover:opacity-80 cursor-pointer"
            >
              <span>{lang === 'bn' ? 'অন্যান্য ও পোর্টাল' : 'Portals'}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            {portalsOpen && (
              <div className="absolute left-0 top-full pt-1.5 z-50 w-56">
                <div className="rounded-2xl border border-emerald-300/25 bg-[#071426]/95 shadow-[0_16px_48px_rgba(0,0,0,.55),0_0_24px_rgba(16,185,129,.16)] p-2 text-white backdrop-blur-2xl">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {lang === 'bn' ? 'রোল ও ভেরিফিকেশন প্যানেল' : 'Panels & Verification'}
                  </p>
                  {portalNavItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer text-left ${
                        activeView === item.id
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {onSearchChange && (
            <>
              <div className="relative xl:hidden">
                <button
                  type="button"
                  aria-label="Search courses"
                  onClick={() => setSearchPopoverOpen((p) => !p)}
                  className="p-1.5 sm:p-2 rounded-lg bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
                {searchPopoverOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setSearchPopoverOpen(false);
                      onSearchSubmit?.();
                    }}
                    className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[#071426]/95 border border-white/15 shadow-2xl p-2.5 z-50 text-white backdrop-blur-xl"
                  >
                    <input
                      type="search"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => onSearchChange(e.target.value)}
                      placeholder={lang === 'bn' ? 'কোর্স খুঁজুন...' : 'Search courses...'}
                      className="w-full h-9 px-3 rounded-xl bg-white/10 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </form>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchFocused(false);
                  onNavigate('home');
                  window.setTimeout(() => onSearchSubmit?.(), 50);
                }}
                className="hidden xl:flex items-center relative w-28 2xl:w-36"
              >
                <label htmlFor="header-course-search" className="sr-only">
                  {t.hero.searchPlaceholder}
                </label>
                <Search className="w-3.5 h-3.5 text-slate-300 absolute left-3 pointer-events-none" />
                <input
                  id="header-course-search"
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={lang === 'bn' ? 'কোর্স বা স্কিল খুঁজুন...' : 'Search courses...'}
                  className="w-full h-9 pl-8 pr-3 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:border-emerald-400 focus:bg-white/15"
                />
                {searchFocused && (
                  <div className="absolute left-0 top-full mt-2 w-60 rounded-2xl bg-[#071426]/95 border border-white/15 shadow-xl p-2.5 z-50 text-white backdrop-blur-xl">
                    <p className="text-[10px] font-bold uppercase text-slate-400 px-1.5 mb-1.5">
                      {lang === 'bn' ? 'জনপ্রিয় সার্চ' : 'Popular Searches'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {popularKeywords.map((kw) => (
                        <button
                          key={kw}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            onSearchChange(kw);
                            setSearchFocused(false);
                            onSearchSubmit?.();
                          }}
                          className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 text-[11px] font-semibold text-slate-700 hover:text-emerald-700 cursor-pointer"
                        >
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            </>
          )}

          <div className="hidden md:block">
            <PWAInstallButton variant="compact" lang={lang} />
          </div>

          <div className="relative">
            <button
              type="button"
              data-testid="navbar-notif-bell"
              aria-label="Notifications"
              onClick={() => setNotifOpen((p) => !p)}
              className="relative p-1.5 sm:p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span
                  data-testid="navbar-notif-badge"
                  className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                data-testid="navbar-notif-popover"
                className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl p-3 z-50"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                  <p className="text-xs font-extrabold">
                    {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'} ({unreadCount})
                  </p>
                  {unreadCount > 0 && onMarkAllNotificationsSeen && (
                    <button
                      type="button"
                      data-testid="navbar-mark-all-seen"
                      onClick={onMarkAllNotificationsSeen}
                      className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'সব পঠিত' : 'Mark all seen'}</span>
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {lang === 'bn' ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No notifications right now.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {notifications.map((n) => {
                      const seen = seenSet.has(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onMarkNotificationSeen?.(n.id);
                            if (n.targetView) {
                              handleNavClick(n.targetView);
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border text-[11px] cursor-pointer ${
                            seen
                              ? 'bg-slate-50 border-slate-100 opacity-70'
                              : 'bg-emerald-50 border-emerald-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 truncate">{n.title}</span>
                            {!seen && (
                              <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600 line-clamp-2">{n.message}</p>
                          <p className="mt-1 text-[10px] font-mono text-slate-400">
                            {n.createdAtLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200 shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1 hidden sm:block" />
            <button
              type="button"
              onClick={() => onChangeLang('bn')}
              aria-pressed={lang === 'bn'}
              style={lang === 'bn' ? { backgroundColor: primaryAccent, color: '#FFFFFF' } : undefined}
              className={`px-1.5 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-bold rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'bn' ? '' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              বাং
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              aria-pressed={lang === 'en'}
              style={lang === 'en' ? { backgroundColor: primaryAccent, color: '#FFFFFF' } : undefined}
              className={`px-1.5 sm:px-2.5 py-1 text-[10px] sm:text-[11px] font-bold rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'en' ? '' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
          </div>

          <span
            style={{ color: primaryAccent }}
            className="hidden 2xl:inline-flex items-center gap-1 text-xs font-bold font-mono whitespace-nowrap shrink-0"
          >
            <Phone className="w-3.5 h-3.5" />
            {hotlineText}
          </span>

          {user ? (
            <div className="flex items-center gap-1.5">
              {user.avatarUrl && isSafeImageSrc(user.avatarUrl) ? (
                <img
                  src={user.avatarUrl}
                  alt={user.displayName || user.email}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-emerald-500/40 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="hidden 2xl:inline text-xs opacity-75 max-w-[100px] truncate">
                {user.displayName || user.email}
                {isAdmin ? ` · ${t.nav.adminBadge}` : isBranchManager ? ' · BM' : ''}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.signOut}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {onOpenRegister && (
                <button
                  type="button"
                  data-testid="navbar-register-btn"
                  onClick={onOpenRegister}
                  className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t.nav.register}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                style={{ backgroundColor: primaryAccent }}
                className="px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? t.nav.signingIn : t.nav.signIn}
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-1.5 sm:p-2 opacity-80 hover:bg-slate-100/60 rounded-lg shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {showAnnouncement && (
        <div
          data-testid="navbar-announcement-bar"
          data-offer-motion={settings?.themeColors?.specialOfferAnimationEnabled !== false && settings?.themeColors?.animationsEnabled !== false ? 'true' : 'false'}
          className="aec-announcement-bar border-t border-orange-300/30 text-white"
        >
          <div className="max-w-[1440px] mx-auto min-h-[44px] px-3 sm:px-5 py-2 flex items-center justify-center gap-2 sm:gap-3 relative">
            <p className="text-[11px] sm:text-xs md:text-[13px] leading-snug font-semibold text-center flex-1">
              {announcementText}
            </p>
            {announcementCta && (
              <button
                type="button"
                onClick={() => handleNavClick(classLandingItems[0]?.id || 'landing-class')}
                className="shrink-0 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-[10px] sm:text-xs font-extrabold whitespace-nowrap transition-colors"
              >
                {announcementCta}
              </button>
            )}
            <button
              type="button"
              aria-label={lang === 'bn' ? 'ঘোষণা বন্ধ করুন' : 'Dismiss announcement'}
              onClick={() => setAnnouncementDismissed(true)}
              className="shrink-0 rounded-full p-1 text-white/80 hover:text-white hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {mobileMenuOpen && (
        <div
          style={{ backgroundColor: navbarBg, color: navbarText }}
          className="aec-mobile-nav lg:hidden border-t border-slate-200 px-4 py-3 space-y-2 max-h-[80vh] overflow-y-auto"
        >
          <p className="px-3 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {lang === 'bn' ? 'প্রোগ্রাম ও কোর্স পেজ' : 'Programs & Landing Pages'}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {landingShortcutItems.map((lp) => {
              const linkProps = getExternalNavigationLinkProps(lp.href, lp.openInNewTab);
              const className = `flex items-center gap-2 text-left px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                activeView === lp.id ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100/80 hover:bg-slate-200/70'
              }`;
              const content = <><NavigationMenuIcon icon={lp.icon} className="h-4 w-4 shrink-0"/>{lang === 'bn' ? lp.labelBn : lp.labelEn}</>;
              return linkProps ? (
                <a key={`${lp.id}-${lp.labelEn}`} {...linkProps} onClick={() => setMobileMenuOpen(false)} className={className}>{content}</a>
              ) : (
                <button key={lp.id} type="button" onClick={() => handleNavClick(lp.id)} className={className}>{content}</button>
              );
            })}
          </div>
          {isAdmin && portalNavItems.length > 0 && <p className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {lang === 'bn' ? 'অ্যাডমিন প্যানেল নেভিগেশন' : 'Admin Portal Navigation'}
          </p>}
          {navItems.map((item) => {
            const linkProps = getExternalNavigationLinkProps(item.href, item.openInNewTab);
            const isActive = !item.scrollTarget && !linkProps && activeView === item.id;
            const className = `w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
              isActive ? 'bg-emerald-50/80' : 'hover:bg-slate-100/60'
            }`;
            const content = <span className="inline-flex items-center gap-2">{item.icon && <NavigationMenuIcon icon={item.icon} className="h-4 w-4"/>}{item.label}</span>;
            return linkProps ? (
              <a key={`${item.scrollTarget || item.id}-${item.label}`} {...linkProps} onClick={() => setMobileMenuOpen(false)} className={className}>{content}</a>
            ) : (
              <button key={item.scrollTarget || item.id} type="button" onClick={() => handleNavItemClick(item)} style={isActive ? { color: primaryAccent } : undefined} className={className}>{content}</button>
            );
          })}
          {!user && onOpenRegister && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenRegister();
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-700 bg-emerald-50"
            >
              {t.nav.register}
            </button>
          )}
          <div className="pt-2 border-t border-slate-200/70">
            <PWAInstallButton variant="banner" lang={lang} />
          </div>
        </div>
      )}
    </header>
  );
}
