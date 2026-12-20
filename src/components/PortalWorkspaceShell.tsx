import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Globe,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { AppNotification, AppView, ThemeColorsSettings, UserProfile, UserRole } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { ImagePickerField } from './ImagePickerField';
import { countUnreadNotifications, isSafeImageSrc } from '../utils/lmsLogic';
import { CURRENT_APP_VERSION, usePWAInstall } from '../hooks/usePWAInstall';
import type { AppLanguage } from '../i18n/translations';

export interface PortalThemeTokens {
  isDark: boolean;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
  heroBannerCls: string;
  heroSubCls: string;
}

const PortalThemeContext = createContext<PortalThemeTokens>({
  isDark: true,
  panelCls: 'bg-[#0A1124] border border-white/10 text-slate-100',
  subPanelCls: 'bg-[#0F172E] border border-white/10 text-slate-100',
  inputCls: 'bg-[#050816] border border-white/15 text-white placeholder:text-slate-400',
  mutedText: 'text-slate-400',
  heroBannerCls: 'border border-sky-400/20 bg-gradient-to-r from-[#09122C] via-[#0B173D] to-[#081534] text-white',
  heroSubCls: 'text-slate-300',
});

export function usePortalTheme(): PortalThemeTokens {
  return useContext(PortalThemeContext);
}

export interface PortalNavGroup {
  groupLabel: string;
  items: Array<{
    id: string;
    label: string;
    icon: ReactNode;
    badge?: number;
    badgeTone?: 'danger';
    children?: Array<{ id: string; label: string; icon?: ReactNode; badge?: number }>;
  }>;
}

interface PortalWorkspaceShellProps {
  role: UserRole;
  roleTitle: string;
  roleBadgeOverride?: string;
  roleSubtitle: string;
  user?: UserProfile;
  userDisplayName: string;
  userAvatarUrl?: string;
  brandName?: string;
  logoUrl?: string;
  glassSettings?: ThemeColorsSettings;
  lang: AppLanguage;
  onChangeLang?: (next: AppLanguage) => void;
  navGroups: PortalNavGroup[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onNavigateView?: (view: AppView) => void;
  onVisitWebsite: () => void;
  onProfileUpdated?: (user: UserProfile) => void;
  onSignOut?: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}

export function PortalWorkspaceShell({
  role,
  roleTitle,
  roleBadgeOverride,
  roleSubtitle,
  user,
  userDisplayName,
  userAvatarUrl,
  brandName = "Alom's English Center",
  logoUrl = '/aec-logo.png',
  glassSettings,
  lang,
  onChangeLang,
  navGroups,
  activeTab,
  onSelectTab,
  searchQuery = '',
  onSearchChange,
  notifications,
  seenNotificationIds,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onNavigateView,
  onVisitWebsite,
  onProfileUpdated,
  onSignOut,
  headerActions,
  children,
}: PortalWorkspaceShellProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return role === 'admin'
        ? (localStorage.getItem('aec_admin_theme') ?? 'dark') === 'dark'
        : localStorage.getItem('aec_portal_theme') !== 'light';
    } catch {
      return true;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedNavItems, setExpandedNavItems] = useState<string[]>([]);
  const [collapsedNavGroups, setCollapsedNavGroups] = useState<string[]>([]);
  useEffect(() => {
    const activeParent = navGroups.flatMap((group) => group.items).find((item) => item.children?.some((child) => child.id === activeTab));
    if (activeParent) setExpandedNavItems((current) => current.includes(activeParent.id) ? current : [...current, activeParent.id]);
  }, [activeTab, navGroups]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveClassNotifications, setLiveClassNotifications] = useState<AppNotification[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  useEffect(() => {
    let active = true;
    const loadLiveClassNotifications = async () => {
      try {
        const next = await apiClient.getNotifications(lang);
        if (active) setLiveClassNotifications(next);
      } catch {
        // Keep the rest of the portal notification feed available if the reminder API is temporarily unavailable.
      }
    };
    if (user?.uid) {
      void loadLiveClassNotifications();
      const timer = window.setInterval(() => void loadLiveClassNotifications(), 60_000);
      return () => {
        active = false;
        window.clearInterval(timer);
      };
    }
    setLiveClassNotifications([]);
    return () => { active = false; };
  }, [role, user?.uid, lang]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [profileName, setProfileName] = useState(user?.displayName || userDisplayName);
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(user?.avatarUrl || userAvatarUrl || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const { updateStatus, checkSafeUpdate, applySafeUpdate } = usePWAInstall();

  const openProfileModal = () => {
    setProfileName(user?.displayName || userDisplayName);
    setProfilePhone(user?.phone || '');
    setProfileAvatarUrl(user?.avatarUrl || userAvatarUrl || '');
    setCurrentPassword('');
    setNewPassword('');
    setProfileError(null);
    setProfileNotice(null);
    setProfileModalOpen(true);
  };

  const handleSavePortalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !onProfileUpdated) return;
    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      const payload: Parameters<typeof apiClient.updateProfile>[0] = {
        phone: profilePhone.trim(),
        avatarUrl: profileAvatarUrl.trim(),
      };
      if (user.role !== 'teacher') {
        payload.displayName = profileName.trim();
      }
      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
      }
      const updated = await apiClient.updateProfile(payload);
      onProfileUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      setProfileNotice(
        lang === 'bn' ? 'প্রোফাইল ও ছবি সফলভাবে সেভ হয়েছে।' : 'Profile & photo updated successfully.'
      );
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') setProfileMenuOpen(false);
    };
    window.addEventListener('keydown', onSearchShortcut);
    return () => window.removeEventListener('keydown', onSearchShortcut);
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(role === 'admin' ? 'aec_admin_theme' : 'aec_portal_theme', next ? 'dark' : 'light');
      } catch {
        // ignore storage
      }
      return next;
    });
  };

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const displayNotifications = [...liveClassNotifications, ...notifications];
  const unreadCount = countUnreadNotifications(displayNotifications, seenNotificationIds);
  const seenSet = new Set(seenNotificationIds);
  const safeLogo = logoUrl && isSafeImageSrc(logoUrl) ? logoUrl : '/aec-logo.png';
  const safeAvatar = userAvatarUrl && isSafeImageSrc(userAvatarUrl) ? userAvatarUrl : '';

  const isSharedGlassWorkspace = true;
  const shellBg = isSharedGlassWorkspace
    ? (isDark ? 'bg-[#07132F] text-slate-100' : role === 'admin' ? 'bg-transparent text-[#14234B]' : 'bg-[#EAF0FF] text-[#14234B]')
    : (isDark ? 'bg-[#050816] text-slate-100' : 'bg-[#F3F5F9] text-slate-900');
  const sidebarBg = isSharedGlassWorkspace
    ? (isDark ? 'bg-[#07133D] border-r border-blue-300/15 text-white' : 'bg-gradient-to-b from-[#071B58] via-[#101C68] to-[#080F3A] border-r border-blue-300/20 text-white')
    : (isDark ? 'bg-[#070B18] border-r border-white/10' : 'bg-white border-r border-slate-200');
  const topbarBg = isSharedGlassWorkspace
    ? (isDark ? 'bg-[#0B1A42]/95 border-b border-blue-300/15' : 'bg-gradient-to-r from-[#F7F8FF]/95 via-white/95 to-[#E7EEFF]/95 border-b border-blue-100')
    : (isDark ? 'bg-[#070B18]/95 border-b border-white/10' : 'bg-white/95 border-b border-slate-200');
  const panelCls = isSharedGlassWorkspace
    ? (isDark ? 'bg-[#0D1D43] border border-blue-300/15 text-slate-100 shadow-xl shadow-blue-950/20' : 'bg-white border border-[#DCE5FF] text-[#17264E] shadow-[0_8px_30px_rgba(48,76,150,0.10)]')
    : (isDark ? 'bg-[#0A1124] border border-white/10 text-slate-100' : 'bg-white border border-slate-200 text-slate-900 shadow-sm');
  const subPanelCls = isSharedGlassWorkspace
    ? (isDark ? 'bg-[#102653] border border-blue-300/15 text-slate-100' : 'bg-[#F5F8FF] border border-[#E1E9FF] text-[#1B2A52]')
    : (isDark ? 'bg-[#0F172E] border border-white/10 text-slate-100' : 'bg-slate-50 border border-slate-200 text-slate-900');
  const inputCls = isSharedGlassWorkspace
    ? (isDark
      ? 'bg-[#091735] border border-blue-200/20 text-white placeholder:text-blue-100/50 focus:border-cyan-400'
      : 'bg-white border border-[#CFDAF5] text-[#17264E] placeholder:text-slate-400 focus:border-blue-500')
    : isDark
      ? 'bg-[#050816] border border-white/15 text-white placeholder:text-slate-400'
      : 'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400';
  const mutedText = isSharedGlassWorkspace ? (isDark ? 'text-blue-100/65' : 'text-[#6B7899]') : (isDark ? 'text-slate-400' : 'text-slate-600');
  const heroBannerCls = isSharedGlassWorkspace
    ? (isDark ? 'border border-blue-300/25 bg-gradient-to-r from-[#071B58] via-[#103E9E] to-[#087ED5] text-white' : 'border border-blue-200 bg-gradient-to-r from-[#071B58] via-[#103E9E] to-[#087ED5] text-white shadow-lg')
    : isDark ? 'border border-sky-400/20 bg-gradient-to-r from-[#09122C] via-[#0B173D] to-[#081534] text-white' : 'border border-slate-200 bg-gradient-to-r from-sky-50 via-white to-amber-50 text-slate-900 shadow-sm';
  const heroSubCls = isDark || isSharedGlassWorkspace ? 'text-slate-200' : 'text-slate-600';

  const roleBadgeLabel = roleBadgeOverride ||
    (role === 'student'
      ? lang === 'bn'
        ? 'স্টুডেন্ট'
        : 'Student'
      : role === 'teacher'
        ? lang === 'bn'
          ? 'শিক্ষক'
          : 'Teacher'
        : role === 'guardian'
          ? lang === 'bn'
            ? 'অভিভাবক'
            : 'Guardian'
          : role === 'branch_manager'
            ? lang === 'bn'
              ? 'ব্রাঞ্চ ম্যানেজার'
              : 'Branch Manager'
            : 'Admin');

  return (
    <div
      className={`aec-portal-glass aec-admin-motion min-h-screen w-full max-w-full overflow-x-hidden flex min-w-0 flex-col lg:flex-row ${shellBg} ${isDark ? 'aec-admin-dark' : 'aec-admin-light'}`}
      data-testid={`portal-shell-${role}`}
      data-admin-motion={glassSettings?.adminDashboardAnimationsEnabled === false ? "false" : "true"}
      style={{
        '--aec-glass-opacity': String(Math.max(0.18, Math.min(0.82, glassSettings?.portalGlassOpacity ?? 0.48))),
        '--aec-glass-blur': `${Math.max(8, Math.min(36, glassSettings?.portalGlassBlurPx ?? 20))}px`,
        '--aec-glass-glow': String(Math.max(0, Math.min(1, glassSettings?.portalGlassGlowIntensity ?? 0.55))),
        '--aec-glass-motion': String(Math.max(0, Math.min(1, glassSettings?.portalGlassMotionIntensity ?? 0.65))),
        '--aec-admin-primary': glassSettings?.adminDashboardPrimaryColor || '#ff7900',
        '--aec-admin-accent': glassSettings?.adminDashboardAccentColor || '#168bff',
        backgroundImage: role === 'admin' && glassSettings?.adminDashboardBackgroundImage
          ? `linear-gradient(rgba(3, 9, 27, ${Math.max(0.2, Math.min(0.92, glassSettings.adminDashboardOverlayOpacity ?? 0.72))}), rgba(3, 9, 27, ${Math.max(0.2, Math.min(0.92, glassSettings.adminDashboardOverlayOpacity ?? 0.72))})), url("${glassSettings.adminDashboardBackgroundImage.replace(/["\\\\]/g, '')}")`
          : role === 'admin'
            ? 'radial-gradient(ellipse at 8% 12%, rgba(14,165,233,.14), transparent 36rem), radial-gradient(ellipse at 92% 18%, rgba(249,115,22,.13), transparent 34rem), radial-gradient(ellipse at 45% 92%, rgba(124,58,237,.12), transparent 42rem)'
            : undefined,
        backgroundSize: role === 'admin' && glassSettings?.adminDashboardBackgroundImage ? 'cover' : undefined,
        backgroundPosition: role === 'admin' && glassSettings?.adminDashboardBackgroundImage ? 'center' : undefined,
      } as React.CSSProperties}
      onPointerMove={glassSettings?.portalGlassMouseFollowEnabled === false || (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) ? undefined : (event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty('--aec-pointer-x', `${event.clientX - bounds.left}px`);
        event.currentTarget.style.setProperty('--aec-pointer-y', `${event.clientY - bounds.top}px`);
      }}
    >
      {mobileNavOpen && (
        <button
          type="button"
          aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/65 backdrop-blur-[2px] lg:hidden"
        />
      )}
      <aside
        id="portal-navigation"
        className={`aec-portal-sidebar-scroll fixed inset-y-0 left-0 z-50 w-[264px] max-w-[86vw] min-h-0 overflow-x-hidden overflow-y-auto flex flex-col justify-between px-4 pb-4 pt-0 transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:w-[236px] lg:translate-x-0 lg:shrink-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'} ${sidebarBg}`}
      >
        <div>
          <div className="flex h-16 items-center gap-3 px-2 py-0 mb-3">
            <img
              src={safeLogo}
              alt={brandName}
              className={`w-10 h-10 ${isSharedGlassWorkspace ? 'rounded-xl border-cyan-200/50 shadow-[0_0_18px_rgba(56,189,248,0.28)]' : 'rounded-full border-amber-400/50'} object-cover border bg-white shrink-0`}
            />
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight font-display leading-none truncate">
                {brandName}
              </p>
              <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isSharedGlassWorkspace ? 'bg-blue-400/20 text-cyan-200' : 'bg-orange-500/20 text-amber-400'}`}>
                {roleBadgeLabel}
              </span>
            </div>
            <button
              type="button"
              aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
              onClick={() => setMobileNavOpen(false)}
              className={`ml-auto p-2 rounded-lg lg:hidden ${isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            {navGroups.map((group) => {
              const groupCollapsed = collapsedNavGroups.includes(group.groupLabel);
              return (
              <div key={group.groupLabel}>
                <button type="button" aria-expanded={!groupCollapsed}
                  onClick={() => setCollapsedNavGroups((current) => groupCollapsed ? current.filter((label) => label !== group.groupLabel) : [...current, group.groupLabel])}
                  className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[10px] font-bold uppercase tracking-wider transition hover:bg-white/5 ${isSharedGlassWorkspace ? 'text-blue-100/65' : mutedText}`}>
                  <span>{group.groupLabel}</span>
                  <ChevronRight className={`h-3.5 w-3.5 transition-transform ${groupCollapsed ? '' : 'rotate-90'}`} />
                </button>
                {!groupCollapsed && <nav aria-label={group.groupLabel} className="space-y-1">
                  {group.items.map((item) => {
                    const active = activeTab === item.id || Boolean(item.children?.some((child) => child.id === activeTab));
                    const hasChildren = Boolean(item.children?.length);
                    const expanded = expandedNavItems.includes(item.id);
                    return (
                      <div key={item.id} className="space-y-1">
                        <button
                          type="button"
                          aria-expanded={hasChildren ? expanded : undefined}
                          onClick={() => {
                            if (hasChildren) {
                              setExpandedNavItems((current) => expanded ? current.filter((id) => id !== item.id) : [...current, item.id]);
                              return;
                            }
                            onSelectTab(item.id);
                            setMobileNavOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            active
                              ? (isSharedGlassWorkspace ? 'bg-gradient-to-r from-[#1CB7FF] via-[#246BFF] to-[#7A35F6] text-white shadow-[0_8px_22px_rgba(35,111,255,0.42)] ring-1 ring-cyan-200/30' : 'bg-gradient-to-r from-[#FF9F1C] to-[#F97316] text-white shadow-lg shadow-orange-500/25')
                              : isSharedGlassWorkspace
                                ? 'text-blue-50/85 hover:bg-white/10 hover:text-white'
                                : isDark ? 'text-slate-300 hover:bg-white/[0.06] hover:text-white' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 ? (
                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${item.badgeTone === 'danger' ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30' : active ? 'bg-white/25 text-white' : isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-200 text-slate-700'}`}>{item.badge}</span>
                          ) : (
                            <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${expanded ? 'rotate-180' : ''} ${active ? 'text-white' : ''}`} />
                          )}
                        </button>
                        {hasChildren && expanded && (
                          <div className="ml-4 space-y-1 border-l border-orange-400/25 pl-3">
                            {item.children!.map((child) => {
                              const childActive = activeTab === child.id;
                              return (
                                <button key={child.id} type="button" onClick={() => { onSelectTab(child.id); setMobileNavOpen(false); }}
                                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold transition ${childActive ? (isDark ? 'bg-orange-500/20 text-orange-200 ring-1 ring-orange-400/30' : 'bg-orange-50 text-orange-700 ring-1 ring-orange-200') : isDark ? 'text-slate-400 hover:bg-white/[0.06] hover:text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                                  <span className="flex min-w-0 items-center gap-2">{child.icon || <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />}<span className="truncate">{child.label}</span></span>
                                  {typeof child.badge === 'number' && child.badge > 0 && <span className="text-[10px] tabular-nums opacity-75">{child.badge}</span>}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>}
              </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div
            className={`rounded-2xl p-4 text-center shadow-lg border ${
              isSharedGlassWorkspace
                ? 'bg-gradient-to-br from-[#132B79] via-[#10215F] to-[#080F3B] border-blue-300/30 text-white'
                : isDark
                  ? 'bg-gradient-to-br from-[#0F2557] via-[#0B173D] to-[#080E26] border-sky-400/25 text-white'
                  : 'bg-gradient-to-br from-sky-50 via-white to-orange-50 border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2 border ${
                isSharedGlassWorkspace ? 'bg-blue-400/20 border-cyan-200/35' : isDark ? 'bg-sky-500/20 border-sky-400/30' : 'bg-sky-100 border-sky-200'
              }`}
            >
              <GraduationCap className={`w-5 h-5 ${isSharedGlassWorkspace ? 'text-cyan-200' : isDark ? 'text-sky-300' : 'text-sky-600'}`} />
            </div>
            <p className="text-xs font-extrabold">{roleTitle}</p>
            <p className={`text-[11px] mb-3 truncate ${isDark || isSharedGlassWorkspace ? 'text-sky-200/80' : 'text-slate-600'}`}>
              {roleSubtitle}
            </p>
            <button
              type="button"
              onClick={onVisitWebsite}
              className={`w-full py-2 px-3 rounded-xl ${isSharedGlassWorkspace ? 'bg-gradient-to-r from-[#27C5FF] to-[#315EFF] text-white shadow-lg shadow-blue-950/30' : 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'} hover:opacity-95 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer`}
            >
              <span>{lang === 'bn' ? 'ওয়েবসাইট দেখুন' : 'Visit Website'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className={`text-[10px] text-center leading-relaxed ${mutedText}`}>
            © 2026 {brandName}
            <br />
            All Rights Reserved.
          </p>
        </div>
      </aside>

      <div className={`relative flex min-w-0 max-w-full flex-1 flex-col ${role === 'admin' ? 'h-dvh min-h-0 overflow-x-hidden overflow-y-hidden' : ''}`}>
        <header className={`sticky top-0 z-30 px-3 sm:px-6 h-16 flex items-center justify-between gap-3 backdrop-blur ${topbarBg}`}>
          <button
            type="button"
            aria-label={lang === 'bn' ? 'মেনু খুলুন' : 'Open menu'}
            aria-controls="portal-navigation"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
            className={`shrink-0 p-2 rounded-xl border lg:hidden ${isDark ? 'bg-slate-900/70 border-sky-400/20 text-sky-100 hover:border-sky-400/50' : 'bg-white/80 border-sky-300/40 text-slate-700 hover:border-sky-500/60'}`}
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="relative flex-1 max-w-md">
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`} />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder={
                lang === 'bn' ? 'যেকোনো রেকর্ড বা কোর্স খুঁজুন...' : 'Search records, courses, actions...'
              }
              className={`w-full h-10 pl-10 pr-16 rounded-full text-xs border focus:outline-none ${
                isSharedGlassWorkspace
                  ? isDark
                    ? 'bg-slate-900/70 border-sky-400/20 text-white placeholder:text-slate-400 focus:border-sky-400/50'
                    : 'bg-white/80 border-sky-300/40 text-slate-900 placeholder:text-slate-500 focus:border-sky-500'
                  : isDark
                    ? 'bg-[#0C142B] border-white/10 text-white placeholder:text-slate-400 focus:border-sky-400'
                    : 'bg-slate-100 border-slate-200 text-slate-900 placeholder:text-slate-500 focus:border-sky-500'
              }`}
            />
            <kbd className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${isDark ? 'border-sky-300/20 bg-slate-950/70 text-slate-400' : 'border-slate-300 bg-slate-100 text-slate-500'}`}>Ctrl K</kbd>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'admin' && onChangeLang && (
              <button
                type="button"
                data-testid="admin-language-switch"
                onClick={() => onChangeLang(lang === 'bn' ? 'en' : 'bn')}
                aria-label={lang === 'bn' ? 'Switch Admin Panel to English' : 'অ্যাডমিন প্যানেল বাংলায় পরিবর্তন করুন'}
                title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                  isDark
                    ? 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20'
                    : 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'English' : 'বাংলা'}
              </button>
            )}
            {headerActions}



            <button
              type="button"
              onClick={toggleTheme}
              aria-label={lang === 'bn' ? 'লাইট বা ডার্ক মোড পরিবর্তন করুন' : 'Toggle Light or Dark Mode'}
              title={lang === 'bn' ? 'থিম পরিবর্তন' : 'Change theme'}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${isDark ? 'bg-slate-900/70 border-sky-400/20 text-sky-100 hover:border-sky-400/50' : 'bg-white/80 border-sky-300/40 text-slate-800 hover:border-sky-500/60'}`}
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
              )}
              <span className="hidden md:inline">{isDark ? (lang === 'bn' ? 'লাইট' : 'Light') : (lang === 'bn' ? 'ডার্ক' : 'Dark')}</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={lang === 'bn' ? 'পূর্ণ পর্দা চালু বা বন্ধ করুন' : 'Toggle Fullscreen'}
              title={lang === 'bn' ? 'পূর্ণ পর্দা' : 'Fullscreen'}
              className={`p-2 rounded-xl border cursor-pointer hidden sm:flex ${isDark ? 'bg-slate-900/70 border-sky-400/20 text-sky-100 hover:border-sky-400/50' : 'bg-white/80 border-sky-300/40 text-slate-700 hover:border-sky-500/60'}`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                data-testid="portal-notif-bell"
                onClick={() => setNotifOpen((p) => !p)}
                aria-label={lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                title={lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
                className={`relative p-2 rounded-xl border cursor-pointer ${isDark ? 'bg-slate-900/70 border-sky-400/20 text-sky-100 hover:border-sky-400/50' : 'bg-white/80 border-sky-300/40 text-slate-700 hover:border-sky-500/60'}`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span
                    data-testid="portal-notif-badge"
                    className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  data-testid="portal-notif-popover"
                  className={`absolute right-0 mt-2 w-80 rounded-2xl p-3 z-40 border shadow-2xl ${panelCls}`}
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                    <p className="text-xs font-extrabold">
                      {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'} ({unreadCount})
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        data-testid="portal-mark-all-seen"
                        onClick={() => {
                          onMarkAllNotificationsSeen();
                          if (liveClassNotifications.length) {
                            void apiClient.markAllNotificationsRead().then(() => setLiveClassNotifications([])).catch(() => {});
                          }
                        }}
                        className={`text-[11px] font-bold ${isSharedGlassWorkspace ? 'text-orange-400' : 'text-emerald-400'} hover:underline inline-flex items-center gap-1 cursor-pointer`}
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'সব পঠিত' : 'Mark all seen'}</span>
                      </button>
                    )}
                  </div>

                  {displayNotifications.length === 0 ? (
                    <p className={`text-xs py-4 text-center ${mutedText}`}>
                      {lang === 'bn' ? 'কোনো নোটিফিকেশন নেই।' : 'No notifications right now.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {displayNotifications.map((n) => {
                        const isSeen = seenSet.has(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (n.id.startsWith('live-reminder-')) {
                                const notificationId = n.id.slice('live-reminder-'.length);
                                void apiClient.markNotificationRead(notificationId)
                                  .then(() => setLiveClassNotifications((current) => current.filter((item) => item.id !== n.id)))
                                  .catch(() => {});
                              } else {
                                onMarkNotificationSeen(n.id);
                              }
                              if (n.targetView && onNavigateView) {
                                onNavigateView(n.targetView);
                                setNotifOpen(false);
                              }
                            }}
                            className={`w-full text-left p-2.5 rounded-xl text-[11px] border cursor-pointer ${
                              isSeen
                                ? `${subPanelCls} opacity-65`
                                : isSharedGlassWorkspace
                                  ? isDark
                                    ? 'bg-orange-500/10 border-orange-400/35'
                                    : 'bg-orange-50 border-orange-200'
                                  : isDark
                                    ? 'bg-emerald-500/10 border-emerald-400/35'
                                    : 'bg-emerald-50 border-emerald-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold truncate">{n.title}</span>
                              {!isSeen && (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${isSharedGlassWorkspace ? 'bg-orange-400' : 'bg-emerald-400'}`} />
                              )}
                            </div>
                            <p className={`mt-0.5 line-clamp-2 ${mutedText}`}>{n.message}</p>
                            <p className="mt-1 text-[10px] font-mono text-amber-400">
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

            {user && onProfileUpdated ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((open) => !open)}
                  data-testid="portal-profile-btn"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  title={lang === 'bn' ? 'প্রোফাইল মেনু' : 'Profile menu'}
                  className={`flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border transition-colors cursor-pointer ${isDark ? 'border-sky-400/20 hover:border-sky-400/50 bg-slate-900/70' : 'border-sky-300/40 hover:border-sky-500/60 bg-white/80'}`}
                >
                  {safeAvatar ? (
                    <img src={safeAvatar} alt={userDisplayName} referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover object-top scale-125 border border-sky-300/30 shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 text-white font-bold text-xs flex items-center justify-center shrink-0">{(userDisplayName || 'AC').slice(0, 2).toUpperCase()}</div>
                  )}
                  <div className="hidden xl:block leading-tight max-w-[130px] text-left">
                    <p className="text-xs font-bold truncate">{userDisplayName.replace(/\s*\(Admin\)\s*$/i, '')}</p>
                    <p className={`text-[10px] truncate ${mutedText}`}>{role === 'admin' ? (lang === 'bn' ? 'অ্যাডমিন' : 'Admin') : roleBadgeLabel}</p>
                  </div>
                  <ChevronDown className={`w-4 h-4 ${mutedText} transition-transform ${profileMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {profileMenuOpen && (
                  <div role="menu" data-testid="portal-profile-menu" className={`absolute right-0 mt-2 z-50 w-60 overflow-hidden rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl ${isDark ? 'border-sky-400/20 bg-slate-950/95 text-slate-100' : 'border-sky-300/40 bg-white/95 text-slate-800'}`}>
                    <button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); openProfileModal(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold hover:bg-sky-400/10"><span>{lang === 'bn' ? 'প্রোফাইল' : 'Profile'}</span></button>
                    <button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); if (role === 'admin') onSelectTab('app-control'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold hover:bg-sky-400/10"><span>{lang === 'bn' ? 'সেটিংস' : 'Settings'}</span></button>
                    <button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); onNavigateView?.(role === 'admin' ? 'my-learning' : 'home'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold hover:bg-sky-400/10"><span>{lang === 'bn' ? 'পোর্টাল পরিবর্তন' : 'Switch Portal'}</span></button>
                    {role === 'admin' && (
                      <>
                        <div className="my-1 border-t border-sky-400/15" />
                        <button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); updateStatus === 'update-available' ? void applySafeUpdate() : void checkSafeUpdate(); }} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-sky-300 hover:bg-sky-400/10">
                          <span>{updateStatus === 'checking' ? (lang === 'bn' ? 'আপডেট পরীক্ষা হচ্ছে...' : 'Checking update...') : updateStatus === 'update-available' ? (lang === 'bn' ? 'নিরাপদ আপডেট প্রয়োগ করুন' : 'Apply Safe Update') : lang === 'bn' ? 'সিস্টেম আপডেট পরীক্ষা' : 'Check Safe Update'}</span>
                          <RefreshCw className={`h-3.5 w-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                        </button>
                      </>
                    )}
                    {onSignOut && <button role="menuitem" type="button" onClick={() => { setProfileMenuOpen(false); onSignOut(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-rose-300 hover:bg-rose-400/10">{lang === 'bn' ? 'লগ আউট' : 'Logout'}</button>}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-1">
                {safeAvatar ? <img src={safeAvatar} alt={userDisplayName} referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover object-top scale-125 border border-sky-300/30 shrink-0" /> : <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 text-white font-bold text-xs flex items-center justify-center shrink-0">{(userDisplayName || 'AC').slice(0, 2).toUpperCase()}</div>}
                <div className="hidden xl:block leading-tight max-w-[130px]">
                  <p className="text-xs font-bold truncate">{userDisplayName}</p>
                  <p className={`text-[10px] truncate ${mutedText}`}>{role === 'admin' ? (lang === 'bn' ? 'অ্যাডমিন' : 'Admin') : roleBadgeLabel}</p>
                </div>
              </div>
            )}
          </div>
        </header>

        {profileModalOpen && user && onProfileUpdated && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'প্রোফাইল ও ছবি আপডেট' : 'Edit Profile & Photo'}
          >
            <form
              onSubmit={handleSavePortalProfile}
              className={`w-full max-w-lg rounded-2xl p-6 space-y-4 text-xs shadow-2xl ${panelCls}`}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <h2 className="text-base font-extrabold">
                    {lang === 'bn' ? 'প্রোফাইল ও ছবি আপডেট করুন' : 'Edit Profile & Photo'}
                  </h2>
                  <p className={`text-[11px] ${mutedText}`}>
                    {user.email} · {roleBadgeLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  aria-label="Close profile dialog"
                  className="p-1.5 rounded-lg border border-white/15 hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ImagePickerField
                label={lang === 'bn' ? 'প্রোফাইল ছবি (Drag & Drop বা আপলোড)' : 'Profile Picture (Drag & Drop or Upload)'}
                value={profileAvatarUrl}
                onChange={setProfileAvatarUrl}
                folder="avatars"
                compactIconMode
                isDark={isDark}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                  </label>
                  <input
                    value={profileName}
                    disabled={user.role === 'teacher'}
                    onChange={(e) => setProfileName(e.target.value)}
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls} ${
                      user.role === 'teacher' ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  />
                  {user.role === 'teacher' && (
                    <p className={`mt-1 text-[10px] ${mutedText}`}>
                      {lang === 'bn'
                        ? 'টিচার ডিসপ্লে নাম লাইভ ক্লাস রেকর্ডের জন্য সুরক্ষিত।'
                        : 'Teacher display name stays fixed for class ownership.'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'ফোন নম্বর' : 'Phone Number'}
                  </label>
                  <input
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current Password (to change)'}
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    {lang === 'bn' ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)' : 'New Password (optional)'}
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
              </div>

              {profileError && <p className="text-rose-400 font-semibold">{profileError}</p>}
              {profileNotice && (
                <p className="text-emerald-400 font-semibold inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{profileNotice}</span>
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/15 font-semibold cursor-pointer"
                >
                  {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  data-testid="portal-profile-save-btn"
                  className="px-4 py-2 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProfile ? 'Saving...' : lang === 'bn' ? 'সেভ করুন' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        <main className={`${role === 'admin' ? 'flex-1 min-w-0 w-full max-w-full overflow-x-hidden' : 'flex-none'} p-4 sm:p-5 space-y-4`}>
          <PortalThemeContext.Provider
            value={{ isDark, panelCls, subPanelCls, inputCls, mutedText, heroBannerCls, heroSubCls }}
          >
            <div className={`min-w-0 w-full max-w-full ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              <div className={role === 'admin' ? 'aec-admin-workspace-content min-w-0 w-full max-w-full' : 'min-w-0 w-full'}>
                {children}
              </div>
            </div>
          </PortalThemeContext.Provider>
        </main>

        <footer
          className={`mt-auto min-w-0 w-full max-w-full shrink-0 px-6 py-3 border-t text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            isDark
              ? 'bg-[#060A17] border-white/10 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span className="aec-admin-live-pulse h-2 w-2 rounded-full bg-emerald-400" />
              System Online
            </span>
            <span>|</span>
            <span>Version: v{CURRENT_APP_VERSION}</span>
          </div>
          <span>Powered by AEC · {brandName}</span>
        </footer>
      </div>
    </div>
  );
}
