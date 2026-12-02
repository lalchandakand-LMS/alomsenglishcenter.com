import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Radio,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShoppingBag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import { countUnreadNotifications, isSafeImageSrc } from '../../utils/lmsLogic';
import type { AppNotification, AppView, UserProfile } from '../../types/lms';
import type { AppLanguage } from '../../i18n/translations';
import { ImagePickerField } from '../ImagePickerField';
import { PortalThemeContext, type PortalThemeTokens } from '../PortalWorkspaceShell';

export type AdminV3Tab =
  | 'dashboard'
  | 'students'
  | 'instructors'
  | 'teachers'
  | 'courses'
  | 'bookstore'
  | 'batches'
  | 'exams'
  | 'attendance'
  | 'payments'
  | 'certificates'
  | 'reports'
  | 'messages'
  | 'landing-pages'
  | 'settings';

interface AdminDashboardShellProps {
  user: UserProfile;
  brandName?: string;
  logoUrl?: string;
  lang: AppLanguage;
  activeTab: AdminV3Tab;
  onSelectTab: (tab: AdminV3Tab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onNavigateView: (view: AppView) => void;
  onVisitWebsite: () => void;
  onSignOut?: () => void;
  onProfileUpdated?: (user: UserProfile) => void;
  onRefreshOverview: () => void;
  refreshing: boolean;
  pendingPaymentsCount: number;
  messagesBadgeCount: number;
  children: ReactNode;
}

const ADMIN_LIGHT_TOKENS: PortalThemeTokens = {
  isDark: false,
  panelCls: 'bg-white/95 border border-sky-100 text-slate-900 shadow-[0_8px_28px_rgba(15,35,95,0.06)]',
  subPanelCls: 'bg-slate-50/95 border border-slate-200/80 text-slate-900',
  inputCls: 'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400',
  mutedText: 'text-slate-500',
  heroBannerCls:
    'border border-blue-400/30 bg-gradient-to-r from-[#0A2B7E] via-[#1751D0] to-[#0B3C9E] text-white',
  heroSubCls: 'text-blue-100',
};

export function AdminDashboardShell({
  user,
  brandName = "Alom's English Center",
  logoUrl = '/aec-logo.png',
  lang,
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  notifications,
  seenNotificationIds,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onNavigateView,
  onVisitWebsite,
  onSignOut,
  onProfileUpdated,
  onRefreshOverview,
  refreshing,
  pendingPaymentsCount,
  messagesBadgeCount,
  children,
}: AdminDashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [profileName, setProfileName] = useState(user.displayName || user.email);
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(user.avatarUrl || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const openProfileModal = () => {
    setProfileName(user.displayName || user.email);
    setProfilePhone(user.phone || '');
    setProfileAvatarUrl(user.avatarUrl || '');
    setCurrentPassword('');
    setNewPassword('');
    setProfileError(null);
    setProfileNotice(null);
    setProfileModalOpen(true);
  };

  const handleSavePortalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onProfileUpdated) return;
    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      const payload: Parameters<typeof apiClient.updateProfile>[0] = {
        displayName: profileName.trim(),
        phone: profilePhone.trim(),
        avatarUrl: profileAvatarUrl.trim(),
      };
      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
      }
      const updated = await apiClient.updateProfile(payload);
      onProfileUpdated(updated);
      setCurrentPassword('');
      setNewPassword('');
      setProfileNotice(
        lang === 'bn' ? 'অ্যাডমিন প্রোফাইল আপডেট হয়েছে।' : 'Admin profile updated successfully.'
      );
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const unreadCount = countUnreadNotifications(notifications, seenNotificationIds);
  const seenSet = new Set(seenNotificationIds);
  const safeLogo = logoUrl && isSafeImageSrc(logoUrl) ? logoUrl : '/aec-logo.png';
  const safeAvatar = user.avatarUrl && isSafeImageSrc(user.avatarUrl) ? user.avatarUrl : '';

  const navItems: Array<{
    id: AdminV3Tab;
    label: string;
    icon: ReactNode;
    badge?: number;
    badgeTone?: 'rose' | 'amber';
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'students', label: 'Students', icon: <GraduationCap className="w-4 h-4 shrink-0" /> },
    { id: 'instructors', label: 'Instructors', icon: <UserCheck className="w-4 h-4 shrink-0" /> },
    { id: 'teachers', label: 'Users & Branches', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'courses', label: 'Courses', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
    { id: 'bookstore', label: 'Book Store', icon: <ShoppingBag className="w-4 h-4 shrink-0" /> },
    { id: 'batches', label: 'Live Classes', icon: <Radio className="w-4 h-4 shrink-0" /> },
    { id: 'exams', label: 'Exams', icon: <ClipboardCheck className="w-4 h-4 shrink-0" /> },
    { id: 'attendance', label: 'Attendance', icon: <CheckCircle2 className="w-4 h-4 shrink-0" /> },
    {
      id: 'payments',
      label: 'Payments',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      badge: pendingPaymentsCount,
      badgeTone: 'amber',
    },
    { id: 'certificates', label: 'Certificates', icon: <Award className="w-4 h-4 shrink-0" /> },
    { id: 'reports', label: 'Reports', icon: <FileBarChart2 className="w-4 h-4 shrink-0" /> },
    {
      id: 'messages',
      label: 'Messages',
      icon: <MessageSquare className="w-4 h-4 shrink-0" />,
      badge: messagesBadgeCount,
      badgeTone: 'rose',
    },
    { id: 'landing-pages', label: 'Landing & Footer', icon: <LayoutTemplate className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const handleSelectNav = (tab: AdminV3Tab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div
      className="min-h-screen flex bg-[#ECF2FF] text-slate-900"
      data-testid="portal-shell-admin"
    >
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* LMS v3.0 Deep Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen shrink-0 flex flex-col justify-between bg-gradient-to-b from-[#040B22] via-[#081538] to-[#050D27] text-white border-r border-sky-400/15 transition-all duration-200 overflow-y-auto ${
          sidebarCollapsed ? 'lg:w-20 px-2.5 py-4' : 'w-64 px-4 py-5'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={safeLogo}
                alt={brandName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border-2 border-amber-400/80 bg-white shrink-0 shadow-md"
              />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="text-sm font-extrabold font-display tracking-tight leading-tight text-white truncate">
                    {brandName}
                  </p>
                  <span className="inline-flex items-center mt-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-extrabold tracking-wide whitespace-nowrap">
                    LMS v3.0
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Admin LMS Navigation" className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#6366F1] text-white shadow-[0_6px_20px_rgba(37,99,235,0.45)] border border-sky-300/35'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                        item.badgeTone === 'rose'
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={sidebarCollapsed ? 'Logout' : undefined}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap mt-1"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>Logout</span>}
              </button>
            )}
          </nav>
        </div>

        {!sidebarCollapsed && (
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl p-4 bg-gradient-to-br from-[#0F2B6B] via-[#0C2154] to-[#07143A] border border-sky-400/25 shadow-lg relative overflow-hidden">
              <div className="relative z-10 space-y-2">
                <p className="text-xs font-extrabold italic text-white leading-snug">
                  Learn English
                </p>
                <p className="text-[11px] font-bold text-amber-300">
                  Build a Better Future
                </p>
                <button
                  type="button"
                  onClick={onVisitWebsite}
                  className="w-full mt-2 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-95 text-slate-950 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>Visit Storefront</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col bg-gradient-to-br from-[#ECF2FF] via-[#F4F8FF] to-[#E8F0FE]">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/85 backdrop-blur-md border-b border-sky-100/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setMobileMenuOpen((p) => !p);
                } else {
                  setSidebarCollapsed((p) => !p);
                }
              }}
              aria-label="Toggle Sidebar Menu"
              className="p-2 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-700 border border-slate-200/80 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                aria-label="Search students, courses, teachers"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search students, courses, teachers..."
                className="w-full h-10 pl-10 pr-12 rounded-full bg-[#F4F7FE] border border-sky-200/80 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                aria-label="Run search"
                onClick={() => {
                  if (searchQuery.trim() && activeTab === 'dashboard') {
                    onSelectTab('courses');
                  }
                }}
                className="absolute right-1 w-8 h-8 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshOverview}
              disabled={refreshing}
              aria-label="Refresh Admin Data"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F7FE] hover:bg-sky-100 border border-sky-200/80 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                data-testid="portal-notif-bell"
                onClick={() => setNotifOpen((p) => !p)}
                aria-label="Notifications"
                className="relative p-2 rounded-full bg-[#F4F7FE] hover:bg-sky-100 border border-sky-200/80 text-slate-700 cursor-pointer"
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
                  className="absolute right-0 mt-2 w-80 rounded-2xl p-3 z-50 bg-white border border-sky-100 shadow-2xl text-slate-900"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <p className="text-xs font-extrabold">
                      {lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications'} ({unreadCount})
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        data-testid="portal-mark-all-seen"
                        onClick={onMarkAllNotificationsSeen}
                        className="text-[11px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'সব পঠিত' : 'Mark all seen'}</span>
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs py-4 text-center text-slate-500">
                      {lang === 'bn' ? 'কোনো নোটিফিকেশন নেই।' : 'No notifications right now.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {notifications.map((n) => {
                        const isSeen = seenSet.has(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              onMarkNotificationSeen(n.id);
                              if (n.targetView) {
                                onNavigateView(n.targetView);
                                setNotifOpen(false);
                              }
                            }}
                            className={`w-full text-left p-2.5 rounded-xl text-[11px] border cursor-pointer ${
                              isSeen
                                ? 'bg-slate-50 border-slate-100 opacity-70'
                                : 'bg-blue-50 border-blue-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 truncate">{n.title}</span>
                              {!isSeen && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-slate-600">{n.message}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSelectTab('messages')}
              aria-label="Open Messages & Notices"
              className="relative p-2 rounded-full bg-[#F4F7FE] hover:bg-sky-100 border border-sky-200/80 text-slate-700 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              {messagesBadgeCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {messagesBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Toggle Fullscreen"
              className="hidden sm:flex p-2 rounded-full bg-[#F4F7FE] hover:bg-sky-100 border border-sky-200/80 text-slate-700 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={openProfileModal}
              data-testid="portal-profile-btn"
              className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-[#F4F7FE] hover:bg-sky-100 border border-sky-200/80 cursor-pointer"
            >
              {safeAvatar ? (
                <img
                  src={safeAvatar}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-blue-400/50 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#2563EB] to-[#6366F1] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {(user.displayName || 'AD').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="hidden md:block text-left leading-tight max-w-[120px]">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {user.displayName || 'Admin'}
                </p>
                <p className="text-[10px] font-semibold text-slate-500 truncate">Super Admin</p>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6">
          <PortalThemeContext.Provider value={ADMIN_LIGHT_TOKENS}>
            {children}
          </PortalThemeContext.Provider>
        </main>

        <footer className="px-6 py-3 border-t border-sky-100 bg-white/75 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
            <span className="font-semibold text-slate-700">{brandName} LMS v3.0</span>
          </div>
          <span>© 2026 {brandName} · All Rights Reserved</span>
        </footer>
      </div>

      {/* Profile Modal */}
      {profileModalOpen && onProfileUpdated && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Admin Profile"
        >
          <form
            onSubmit={handleSavePortalProfile}
            className="w-full max-w-lg rounded-2xl p-6 space-y-4 text-xs bg-white text-slate-900 border border-sky-100 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-extrabold">Edit Admin Profile &amp; Photo</h2>
                <p className="text-[11px] text-slate-500">{user.email} · Super Admin</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Close profile dialog"
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ImagePickerField
              label="Profile Picture (Drag & Drop or Upload)"
              value={profileAvatarUrl}
              onChange={setProfileAvatarUrl}
              folder="avatars"
              compactIconMode
              isDark={false}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-prof-name" className="block font-semibold mb-1">
                  Full Name
                </label>
                <input
                  id="admin-prof-name"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="admin-prof-phone" className="block font-semibold mb-1">
                  Phone Number
                </label>
                <input
                  id="admin-prof-phone"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label htmlFor="admin-prof-curpw" className="block font-semibold mb-1">
                  Current Password (to change)
                </label>
                <input
                  id="admin-prof-curpw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="admin-prof-newpw" className="block font-semibold mb-1">
                  New Password (optional)
                </label>
                <input
                  id="admin-prof-newpw"
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>

            {profileError && <p className="text-rose-600 font-semibold">{profileError}</p>}
            {profileNotice && (
              <p className="text-emerald-600 font-semibold inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{profileNotice}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                data-testid="portal-profile-save-btn"
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
