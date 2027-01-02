import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { apiClient } from './lib/apiClient';
import { SEED_COURSES, SEED_LIVE_CLASSES, SEED_SITE_SETTINGS } from './data/seedCatalog';
import type { AppLanguage } from './i18n/translations';
import type {
  AppNotification,
  AppView,
  AssignmentSubmission,
  AttendanceRecord,
  BranchManagerProfile,
  Certificate,
  Course,
  CourseBatch,
  CourseCategory,
  Enrollment,
  ExamAttempt,
  Lesson,
  LiveClass,
  LandingPageKey,
  PaymentTransaction,
  SiteSettings,
  UserProfile,
  UserRole,
} from './types/lms';
import {
  filterNotificationsByRole,
  markAllNotificationsSeen,
  markNotificationSeen,
  parseInitialAppRoute,
  resolveLegalPageDocumentTitle,
} from './utils/lmsLogic';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { HomeShowcaseSections } from './components/HomeShowcaseSections';
import { PublicFooter } from './components/PublicFooter';
import { CategoryLandingView } from './components/CategoryLandingView';
import { ClassBatchSelectorModal, ProgramLandingViews } from './components/ProgramLandingViews';
import { TeacherDirectoryLanding } from './components/TeacherDirectoryLanding';
import { ActivitiesGalleryView } from './components/ActivitiesGalleryView';
import { CourseDetailView } from './components/CourseDetailView';
import { ClassroomPlayerView } from './components/ClassroomPlayerView';
import { LiveClassesView } from './components/LiveClassesView';
import { MyLearningView } from './components/MyLearningView';
import { TeacherPanelView } from './components/TeacherPanelView';
import { BranchManagerPanelView } from './components/BranchManagerPanelView';
import { GuardianPanelView } from './components/GuardianPanelView';
import { EmployeePortalView } from './components/EmployeePortalView';
import { CertificateVerifyView } from './components/CertificateVerifyView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { InstallerView } from './components/InstallerView';
import { AuthModal } from './components/AuthModal';
import { StudyCoachWidget } from './components/StudyCoachWidget';
import { WebsiteLiveChatWidget } from './components/WebsiteLiveChat';
import { SeoPixelManager } from './components/SeoPixelManager';
import { AecLoadingOverlay } from './components/AecLoadingOverlay';
import { LegalPagesManager } from './components/LegalPagesManager';
import { VisualEffectsRuntime } from './components/VisualEffectsRuntime';

const SEEN_NOTIF_KEY = 'aec_seen_notifications';
const SEO_SITE_URL = 'https://alomsenglishcenter.com';

/** Resolve the private Admin URL even when the visitor loaded the homepage before signing in. */
function getAdminEntryPath(settings: SiteSettings): string {
  const runtimePath = (window as Window & { __AEC_ADMIN_ENTRY_PATH__?: string }).__AEC_ADMIN_ENTRY_PATH__;
  if (runtimePath && /^\/[a-z0-9-]+$/i.test(runtimePath)) return runtimePath;
  const slug = (settings.securitySettings?.customAdminPath || '').trim().replace(/^\/+/, '').toLowerCase();
  const reserved = new Set(['admin', 'admin-secret', 'api', 'uploads', 'courses', 'course', 'teachers', 'teacher', 'store', 'activities', 'register', 'login', 'robots-txt', 'sitemap-xml', 'guardian', 'classroom', 'branch-manager', 'employee', 'programs', 'free-lessons', 'verify-cert', 'live-classes', 'my-learning', 'home', 'about', 'contact', 'admission', 'portal-control-x', 'setup', 'install', 'health', 'favicon', 'manifest', 'sw', 'registersw']);
  if (slug.length >= 6 && slug.length <= 48 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !reserved.has(slug)) {
    return '/' + slug;
  }
  return '/admin-secret';
}
function getRolePortalDestination(role: UserProfile['role'], settings: SiteSettings): { view: AppView; path: string } {
  switch (role) {
    case 'student': return { view: 'my-learning', path: '/student' };
    case 'teacher': return { view: 'teacher', path: '/teacher' };
    case 'guardian': return { view: 'guardian', path: '/guardian' };
    case 'branch_manager': return { view: 'branch-manager', path: '/branch-manager' };
    case 'employee': return { view: 'employee', path: '/employee' };
    case 'admin': return { view: 'admin', path: getAdminEntryPath(settings) };
    default: return { view: 'home', path: '/' };
  }
}
function seoSlug(value: string): string {
  return value.normalize('NFKD').toLowerCase().replace(/[’']/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
const SEO_PROGRAM_PATHS: Partial<Record<AppView, string>> = {
  'landing-class': '/programs/class-5-8', 'landing-ssc': '/programs/ssc',
  'landing-hsc': '/programs/hsc', 'landing-english': '/programs/english',
  'landing-skills': '/programs/skills', 'landing-free': '/free-lessons',
  'landing-store': '/store',
  activities: '/activities',
};

export default function App() {
  const initialRoute = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseInitialAppRoute(
            window.location.search,
            window.location.pathname,
            (window as Window & { __AEC_SECRET_ADMIN_ENTRY__?: boolean }).__AEC_SECRET_ADMIN_ENTRY__ === true
          )
        : { view: 'home' as AppView, courseId: null, isSecretAdmin: false },
    []
  );

  const [installerState, setInstallerState] = useState<{
    checked: boolean;
    needsSetup: boolean;
    dbClient: string;
    brandName: string;
  }>({
    checked: false,
    needsSetup: false,
    dbClient: 'sqlite',
    brandName: "Alom's English Center",
  });

  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      return localStorage.getItem('aec_lang') === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [legalPageSlug] = useState(() => window.location.pathname.replace(/^\/+|\/+$/g, ''));
  const [landingCategorySlug, setLandingCategorySlug] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const pathMatch = /^\/courses\/([a-z0-9-]+)\/?$/i.exec(window.location.pathname);
      return pathMatch?.[1] || params.get('category') || 'all';
    } catch { return 'all'; }
  });
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(SEED_SITE_SETTINGS);
  const [bootstrapStatus, setBootstrapStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [courses, setCourses] = useState<Course[]>(SEED_COURSES);
  const [courseBatches, setCourseBatches] = useState<CourseBatch[]>([]);
  const [liveClasses, setLiveClasses] = useState<LiveClass[]>(SEED_LIVE_CLASSES);

  const [selectedCategory, setSelectedCategory] = useState<CourseCategory | string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  useEffect(() => {
    const privatePath = /^\/(?:api|uploads|admin|admin-secret|guardian|branch-manager|employee|my-learning|student|classroom|live-classes|teacher|teacher-studio|verify-cert)(?:\/|$)/i.test(window.location.pathname);
    const privateView = ['admin', 'classroom', 'live-classes', 'my-learning', 'teacher', 'guardian', 'branch-manager', 'employee', 'verify-cert'].includes(activeView);
    if (privateView || privatePath) return;
    void apiClient.trackPublicPageView(window.location.pathname).catch(() => {
      // Visitor analytics must never interrupt public navigation.
    });
  }, [activeView, landingCategorySlug, selectedCourse?.id]);

  const [classroomLessons, setClassroomLessons] = useState<Lesson[]>([]);
  const [initialLessonId, setInitialLessonId] = useState<string | undefined>(undefined);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authRestoreError, setAuthRestoreError] = useState('');
  const [authRestoreBusy, setAuthRestoreBusy] = useState(false);
  const [apiLoadingCount, setApiLoadingCount] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(() => /^\/(?:login|register)\/?$/i.test(window.location.pathname));
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>(() => /^\/register\/?$/i.test(window.location.pathname) ? 'register' : 'login');

  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttempt[]>([]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState<AssignmentSubmission[]>([]);
  const [branchManagers, setBranchManagers] = useState<BranchManagerProfile[]>([]);
  const [bookedLiveClassIds, setBookedLiveClassIds] = useState<string[]>([]);
  const initialCourseAppliedRef = useRef(false);

  const [classBatchModalOpen, setClassBatchModalOpen] = useState(false);
  const [trialModalOpen, setTrialModalOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [seenNotificationIds, setSeenNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEEN_NOTIF_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [serverNotifications, setServerNotifications] = useState<AppNotification[]>([]);

  const handleLanguageChange = (next: AppLanguage) => {
    setLang(next);
    try {
      localStorage.setItem('aec_lang', next);
    } catch {
      // ignore
    }
  };

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiClient.getBootstrap();
      setSiteSettings(data.settings);
      setCourses(data.courses);
      setCourseBatches(data.courseBatches || []);
      setLiveClasses(data.liveClasses);
      setBranchManagers(data.branchManagers || []);
      setBootstrapStatus('ready');

      if (initialRoute.courseId && !initialCourseAppliedRef.current) {
        const match = data.courses.find((c) => c.id === initialRoute.courseId);
        if (match) {
          initialCourseAppliedRef.current = true;
          setSelectedCourse(match);
          setActiveView('course-detail');
        }
      }
    } catch {
      // Never expose seed/demo content as live public data when bootstrap fails.
      setBootstrapStatus((current) => current === 'ready' ? current : 'error');
    }
  }, [initialRoute.courseId]);

  const refreshStudentOverview = useCallback(async () => {
    try {
      const ov = await apiClient.getStudentOverview();
      setEnrollments(ov.enrollments);
      setCertificates(ov.certificates);
      setPaymentTransactions(ov.transactions);
      setAttendanceRecords(ov.attendance);
      setExamAttempts(ov.examAttempts);
      setAssignmentSubmissions(ov.assignmentSubmissions);
      setBookedLiveClassIds(ov.bookedLiveClassIds || []);
    } catch {
      // unauthenticated or network error
    }
  }, []);
 
  const refreshServerNotifications = useCallback(async () => {
    if (!user?.uid) {
      setServerNotifications([]);
      return;
    }
    try {
      const next = await apiClient.getNotifications(lang === 'bn' ? 'bn' : 'en');
      setServerNotifications(next);
    } catch {
      // Keep the last notification list during temporary network failures.
    }
  }, [user?.uid, lang]);

  useEffect(() => {
    if (!user?.uid) {
      setServerNotifications([]);
      return;
    }
    void refreshServerNotifications();
    const timer = window.setInterval(() => void refreshServerNotifications(), 60_000);
    return () => window.clearInterval(timer);
  }, [user?.uid, refreshServerNotifications]);

  const restoreSession = useCallback(async () => {
    setAuthRestoreBusy(true);
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const me = await apiClient.getSessionUser();
          if (me) {
            setUser(me);
            await refreshStudentOverview();
          }
          setAuthRestoreError('');
          return true;
        } catch {
          if (attempt < 2) {
            await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)));
          } else {
            setAuthRestoreError('Your saved session could not be checked because the server is temporarily unavailable. Your sign-in has not been cleared. Please retry.');
            return false;
          }
        }
      }
      return false;
    } finally {
      setAuthRestoreBusy(false);
    }
  }, [refreshStudentOverview]);

  useEffect(() => {
    const onStart = () => setApiLoadingCount((count) => count + 1);
    const onEnd = () => setApiLoadingCount((count) => Math.max(0, count - 1));
    window.addEventListener('aec:loading-start', onStart);
    window.addEventListener('aec:loading-end', onEnd);
    return () => {
      window.removeEventListener('aec:loading-start', onStart);
      window.removeEventListener('aec:loading-end', onEnd);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      let needsSetup = false;
      try {
        const inst = await apiClient.getInstallerStatus();
        if (!active) return;
        needsSetup = inst.needsSetup;
        setInstallerState({
          checked: true,
          needsSetup: inst.needsSetup,
          dbClient: inst.dbClient,
          brandName: inst.brandName,
        });
      } catch {
        if (!active) return;
        // A temporary installer/bootstrap outage must not skip session restoration.
        setInstallerState((prev) => ({ ...prev, checked: true, needsSetup: false }));
      }

      if (!needsSetup && active) {
        await refreshBootstrap();
        if (active) await restoreSession();
      }

      // A failed session lookup is represented separately from a confirmed
      // unauthenticated response so protected deep links are not discarded.
      if (active) setAuthChecked(true);
    };
    void boot();
    return () => {
      active = false;
    };
  }, [refreshBootstrap, restoreSession]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Uploaded Admin fonts take priority over Google Fonts and apply globally.
  useEffect(() => {
    const theme = siteSettings.themeColors;
    const fonts = theme?.uploadedFonts || [];
    const englishAsset = fonts.find((font) => font.id === theme?.englishFontAssetId);
    const bengaliAsset = fonts.find((font) => font.id === theme?.bengaliFontAssetId);
    const safeFamily = (value: string | undefined, fallback: string) => {
      const normalized = (value || fallback).trim().replace(/\s+/g, ' ');
      return /^[A-Za-z0-9][A-Za-z0-9 -]{0,59}$/.test(normalized) ? normalized : fallback;
    };
    const englishFamily = englishAsset ? 'AECUploadedEnglish' : safeFamily(theme?.englishFontFamily, 'Inter');
    const bengaliFamily = bengaliAsset ? 'AECUploadedBengali' : safeFamily(theme?.bengaliFontFamily, 'Hind Siliguri');
    const cssFormat = (font: NonNullable<typeof fonts>[number]) => font.format === 'woff2' ? 'woff2' : font.format === 'woff' ? 'woff' : font.format === 'otf' ? 'opentype' : 'truetype';
    const css = [
      englishAsset ? '@font-face{font-family:AECUploadedEnglish;src:url(' + JSON.stringify(englishAsset.url) + ') format(' + cssFormat(englishAsset) + ');font-style:normal;font-weight:100 900;font-display:swap;}' : '',
      bengaliAsset ? '@font-face{font-family:AECUploadedBengali;src:url(' + JSON.stringify(bengaliAsset.url) + ') format(' + cssFormat(bengaliAsset) + ');font-style:normal;font-weight:100 900;font-display:swap;}' : '',
    ].join('');
    let style = document.getElementById('aec-admin-uploaded-fonts') as HTMLStyleElement | null;
    if (!style) { style = document.createElement('style'); style.id = 'aec-admin-uploaded-fonts'; document.head.appendChild(style); }
    style.textContent = css;
    const googleFamilies = [...new Set([
      ...(!englishAsset ? [safeFamily(theme?.englishFontFamily, 'Inter')] : []),
      ...(!bengaliAsset ? [safeFamily(theme?.bengaliFontFamily, 'Hind Siliguri')] : []),
    ])];
    let link = document.getElementById('aec-admin-google-fonts') as HTMLLinkElement | null;
    if (googleFamilies.length) {
      if (!link) { link = document.createElement('link'); link.id = 'aec-admin-google-fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      link.href = 'https://fonts.googleapis.com/css2?' + googleFamilies.map((family) => 'family=' + encodeURIComponent(family).replace(/%20/g, '+') + ':wght@400;500;600;700;800').join('&') + '&display=swap';
    } else link?.remove();
    document.documentElement.style.setProperty('--aec-font-english', '"' + englishFamily + '", "' + bengaliFamily + '", Arial, sans-serif');
    document.documentElement.style.setProperty('--aec-font-bengali', '\"' + bengaliFamily + '\", \"Noto Sans Bengali\", sans-serif');
    document.documentElement.style.setProperty('--aec-bengali-font', '\"' + bengaliFamily + '\", \"Noto Sans Bengali\", sans-serif');
    document.documentElement.style.setProperty('--aec-bengali-display', '\"' + bengaliFamily + '\", \"Noto Sans Bengali\", sans-serif');
  }, [siteSettings.themeColors]);


  // Optional visitor-side deterrents. These do not replace server-side security and
  // are deliberately disabled for signed-in Admins so maintenance/debugging remains possible.
  useEffect(() => {
    const security = siteSettings.securitySettings;
    if (!security || user?.role === 'admin') return;
    const onContextMenu = (event: MouseEvent) => {
      if (security.protectContextMenu) event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!security.blockDevToolsShortcuts) return;
      const key = event.key.toLowerCase();
      const devToolsShortcut = key === 'f12'
        || (event.ctrlKey && event.shiftKey && ['i', 'j', 'c'].includes(key))
        || (event.ctrlKey && key === 'u');
      if (devToolsShortcut) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [siteSettings.securitySettings, user?.role]);

  // Secret keyboard shortcut for Admins (Ctrl/Cmd/Alt + Shift + A)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey || e.altKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        handleNavigateView('admin');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openCourseDetail = (course: Course) => {
    setSelectedCourse(course);
    setActiveView('course-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openClassroom = async (course: Course, lessonId?: string) => {
    setSelectedCourse(course);
    setInitialLessonId(lessonId);
    try {
      const res = await apiClient.getCourseLessons(course.id);
      setClassroomLessons(res.lessons);
    } catch {
      setClassroomLessons([]);
    }
    setActiveView('classroom');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateView = (view: AppView) => {
    const role = user?.role;
    const allowedPortalRoles: Partial<Record<AppView, UserProfile['role'][]>> = {
      'my-learning': ['student', 'admin'],
      teacher: ['teacher', 'admin'],
      'branch-manager': ['branch_manager', 'admin'],
      guardian: ['guardian', 'admin'],
      employee: ['employee'],
      admin: ['admin'],
    };
    const requiredRoles = allowedPortalRoles[view];
    if (requiredRoles && (!role || !requiredRoles.includes(role))) {
      if (!user) {
        setAuthModalMode('login');
        setAuthModalOpen(true);
        setActiveView('home');
      } else {
        const destination = getRolePortalDestination(user.role, siteSettings);
        setActiveView(destination.view);
        const nextUrl = new URL(window.location.href);
        nextUrl.search = '';
        nextUrl.pathname = destination.path;
        window.history.replaceState({ ...window.history.state, aecView: destination.view }, '', nextUrl);
      }
      return;
    }
    if (view === 'course-detail' && !selectedCourse && courses[0]) {
      setSelectedCourse(courses[0]);
    }
    // Persist only the Admin workspace; other views keep their existing URL behavior.
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      if (view === 'admin') {
        // Keep the private Admin route in the address bar even when this browser
        // session started as a visitor and the server did not inject a runtime path.
        nextUrl.search = '';
        nextUrl.pathname = getAdminEntryPath(siteSettings);
        window.history.replaceState({ ...window.history.state, aecView: 'admin' }, '', nextUrl);
      } else if (view === 'my-learning' || view === 'teacher' || view === 'guardian' || view === 'branch-manager' || view === 'employee') {
        nextUrl.search = '';
        nextUrl.pathname = view === 'my-learning' ? '/student' : view === 'branch-manager' ? '/branch-manager' : '/' + view;
        window.history.pushState({ ...window.history.state, aecView: view }, '', nextUrl);
      } else if (view === 'landing-teachers') {
        nextUrl.search = '';
        nextUrl.pathname = '/teachers';
        window.history.pushState({ ...window.history.state, aecView: view }, '', nextUrl);
      } else if (view === 'activities') {
        nextUrl.search = '';
        nextUrl.pathname = '/activities';
        window.history.pushState({ ...window.history.state, aecView: view }, '', nextUrl);
      } else if (SEO_PROGRAM_PATHS[view]) {
        nextUrl.search = '';
        nextUrl.pathname = SEO_PROGRAM_PATHS[view]!;
        window.history.pushState({ ...window.history.state, aecView: view }, '', nextUrl);
      } else if (view === 'home') {
        nextUrl.search = '';
        nextUrl.pathname = '/';
        window.history.pushState({ ...window.history.state, aecView: 'home' }, '', nextUrl);
      }
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateCategory = (categorySlug: string, preserveSearch = false) => {
    const safeSlug = categorySlug.trim() || 'all';
    if (!preserveSearch) setSearchQuery('');
    setLandingCategorySlug(safeSlug);
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      nextUrl.search = '';
      nextUrl.pathname = safeSlug === 'all' ? '/courses' : '/courses/' + seoSlug(safeSlug);
      window.history.pushState({ ...window.history.state, aecView: 'landing-category' }, '', nextUrl);
    }
    setActiveView('landing-category');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSlideLinkNavigation = (linkUrl: string) => {
    const parsed = parseInitialAppRoute(
      linkUrl.includes('?') ? linkUrl.slice(linkUrl.indexOf('?')) : '',
      linkUrl.split('?')[0] || '/'
    );
    if (parsed.courseId) {
      const found = courses.find((c) => c.id === parsed.courseId);
      if (found) {
        openCourseDetail(found);
        return;
      }
    }
    handleNavigateView(parsed.view);
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await apiClient.logout();
      setUser(null);
      setEnrollments([]);
      setCertificates([]);
      setPaymentTransactions([]);
      setAttendanceRecords([]);
      setExamAttempts([]);
      setAssignmentSubmissions([]);
      setBookedLiveClassIds([]);
      if (['admin', 'teacher', 'branch-manager', 'guardian', 'employee', 'my-learning'].includes(activeView)) {
        setActiveView('home');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const notifications: AppNotification[] = useMemo(() => {
    const base = [...serverNotifications, ...(siteSettings.notices || [])
      .filter((n) => n.active)
      .map((n) => ({
        id: `notice-${n.id}`,
        title: lang === 'bn' ? n.titleBn : n.titleEn,
        message: lang === 'bn' ? n.bodyBn : n.bodyEn,
        createdAtLabel: n.dateLabel,
        targetRoles: ['student', 'teacher', 'guardian', 'branch_manager', 'admin'] as UserRole[],
        targetView: 'home' as AppView,
      }))] as AppNotification[];

    if (user?.role === 'student') {
      base.unshift({
        id: 'welcome-student',
        title: lang === 'bn' ? 'লাইভ ব্যাচ ও টাইমড এক্সাম' : 'Live Cohorts & Timed Exams',
        message:
          lang === 'bn'
            ? 'আপনার এনরোল করা কোর্সের ক্লাসরুমে গিয়ে Exam ও Assignment জমা দিন।'
            : 'Visit your enrolled Classroom to complete Timed Exams and submit Assignments.',
        createdAtLabel: 'Today',
        targetRoles: ['student'] as UserRole[],
        targetView: 'my-learning' as AppView,
      });
    }

    return filterNotificationsByRole(base, user?.role || 'student');
  }, [lang, siteSettings.notices, user?.role, serverNotifications]);

  const handleMarkSeen = (id: string) => {
    if (id.startsWith('live-reminder-')) {
      void apiClient.markNotificationRead(id).then(() => {
        setServerNotifications((prev) => prev.filter((item) => item.id !== id));
      }).catch(() => undefined);
    }
    setSeenNotificationIds((prev) => {
      const next = markNotificationSeen(prev, id);
      try {
        localStorage.setItem(SEEN_NOTIF_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleMarkAllSeen = () => {
    if (user?.uid) void apiClient.markAllNotificationsRead().then(() => setServerNotifications([])).catch(() => undefined);
    setSeenNotificationIds((prev) => {
      const next = markAllNotificationsSeen(notifications, prev);
      try {
        localStorage.setItem(SEEN_NOTIF_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isAdmin = Boolean(user && user.role === 'admin');
  const isBranchManager = Boolean(user && user.role === 'branch_manager');
  const isPortalWorkspace =
    (activeView === 'my-learning' && Boolean(user && (user.role === 'student' || isAdmin))) ||
    (activeView === 'teacher' && Boolean(user && (user.role === 'teacher' || isAdmin))) ||
    (activeView === 'branch-manager' &&
      Boolean(user && (user.role === 'branch_manager' || isAdmin))) ||
    (activeView === 'guardian' && Boolean(user && (user.role === 'guardian' || isAdmin))) ||
    (activeView === 'employee' && Boolean(user && user.role === 'employee')) ||
    (activeView === 'admin' && isAdmin);


  useEffect(() => {
    // Installer readiness and authentication readiness are separate: session
    // restoration is asynchronous and must finish before protected views redirect.
    if (!installerState.checked || !authChecked) return;
    if (!user && authRestoreError) return;
    const allowedRoles: Partial<Record<AppView, UserProfile['role'][]>> = {
      'my-learning': ['student', 'admin'],
      teacher: ['teacher', 'admin'],
      'branch-manager': ['branch_manager', 'admin'],
      guardian: ['guardian', 'admin'],
      employee: ['employee'],
      admin: ['admin'],
    };
    const requiredRoles = allowedRoles[activeView];
    if (requiredRoles && (!user || !requiredRoles.includes(user.role))) {
      if (!user) {
        // A server-authorized private Admin entry must remain on the Admin
        // sign-in screen while session restoration is complete or unavailable.
        // Sending it to the public homepage makes a browser refresh appear to
        // lose the Admin route, even though the private URL was correctly resolved.
        if (activeView === 'admin' && initialRoute.isSecretAdmin) return;
        setActiveView('home');
        setAuthModalMode('login');
        setAuthModalOpen(true);
      } else {
        const destination = getRolePortalDestination(user.role, siteSettings);
        setActiveView(destination.view);
        const nextUrl = new URL(window.location.href);
        nextUrl.search = '';
        nextUrl.pathname = destination.path;
        window.history.replaceState({ ...window.history.state, aecView: destination.view }, '', nextUrl);
      }
    }
  }, [activeView, installerState.checked, authChecked, authRestoreError, user, siteSettings]);


  useEffect(() => {
    const publicView = !['admin', 'teacher', 'branch-manager', 'guardian', 'employee', 'my-learning', 'classroom', 'live-classes', 'verify-cert'].includes(activeView);
    const brand = siteSettings.brandName || "Alom's English Center";
    const category = (siteSettings.categories || []).find((item) => item.slug === landingCategorySlug || seoSlug(item.slug) === landingCategorySlug);
    const categorySeo = activeView === 'landing-category' ? category : undefined;
    const course = activeView === 'course-detail' ? selectedCourse || courses.find((item) => item.id === initialRoute.courseId) : null;
    const titles: Partial<Record<AppView, string>> = {
      'landing-class': 'Class 5–8 English Programs', 'landing-ssc': 'SSC English Preparation',
      'landing-hsc': 'HSC English Preparation', 'landing-english': 'English Learning Programs',
      'landing-skills': 'Admission & Job Preparation', 'landing-free': 'Free English Lessons',
      'landing-store': 'English Books & Study Store', 'landing-teachers': 'Our English Teachers',
      activities: 'Activities & Achievements',
    };
    const legalPage = activeView === 'legal-page' ? (siteSettings.legalPages || []).find((page) => (page.slug === legalPageSlug || page.id === legalPageSlug) && page.published) : undefined;
    const pageSeo = siteSettings.landingPageSeo?.[activeView as LandingPageKey];
    const defaultTitle = legalPage ? (lang === 'bn' ? legalPage.titleBn : legalPage.titleEn) : course ? course.title + ' Course' : activeView === 'landing-category'
      ? (category?.nameEn || (landingCategorySlug === 'all' ? 'All Courses' : landingCategorySlug)) + ' Courses'
      : titles[activeView] || brand;
    const title = categorySeo?.seoTitle?.trim() || pageSeo?.title?.trim() || defaultTitle;
    const homepageShareTitle = siteSettings.seoMeta?.siteTitle?.trim() || 'Aloms English Center';
    const documentTitle = activeView === 'home' ? homepageShareTitle : activeView === 'legal-page'
      ? resolveLegalPageDocumentTitle(legalPage?.metaTitle, title, brand)
      : title + ' | ' + brand;
    const defaultDescription = legalPage
      ? (legalPage.metaDescription || (lang === 'bn' ? legalPage.contentBn : legalPage.contentEn)).replace(/\s+/g, ' ').slice(0, 200)
      : course
        ? (course.subtitle || course.title) + ' — course details, lessons and enrollment at ' + brand + '.'
        : activeView === 'landing-category'
        ? 'Explore ' + (category?.nameEn || 'English') + ' courses, live classes and learning resources at ' + brand + ', Bangladesh.'
        : title + ' — IELTS, Spoken English, Grammar and Academic English learning in Bangladesh.';
    const description = categorySeo?.seoDescription?.trim() || categorySeo?.descriptionEn?.trim() || pageSeo?.description?.trim() || defaultDescription;
    const canonicalPath = activeView === 'legal-page'
      ? '/' + (legalPage?.slug || legalPageSlug)
      : activeView === 'landing-category'
        ? (landingCategorySlug === 'all' ? '/courses' : '/courses/' + seoSlug(category?.slug || landingCategorySlug))
        : activeView === 'landing-teachers' ? '/teachers'
          : SEO_PROGRAM_PATHS[activeView] || (course ? '/course/' + course.id : '/');
    document.title = documentTitle;
    const setMeta = (name: string, content: string) => {
      let el = document.head.querySelector('meta[name="' + name + '"]') as HTMLMetaElement | null;
      if (!el) { el = document.createElement('meta'); el.name = name; document.head.appendChild(el); }
      el.content = content;
    };
    const setProperty = (property: string, content: string) => {
      let el = document.head.querySelector('meta[property="' + property + '"]') as HTMLMetaElement | null;
      if (!el) { el = document.createElement('meta'); el.setAttribute('property', property); document.head.appendChild(el); }
      el.content = content;
    };
    setMeta('description', description);
    setMeta('robots', publicView ? (categorySeo?.seoRobots || pageSeo?.robots || 'index, follow') + ', max-image-preview:large' : 'noindex, nofollow');
    const socialShareTitle = activeView === 'home' ? 'Aloms English Center' : documentTitle;
    setProperty('og:title', socialShareTitle);
    setMeta('twitter:title', socialShareTitle);
    setProperty('og:description', description);
    setProperty('og:type', course ? 'article' : 'website');
    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
    let canonicalHref = SEO_SITE_URL + canonicalPath;
    if (pageSeo?.canonicalUrl) {
      try {
        const candidate = new URL(pageSeo.canonicalUrl);
        if (candidate.protocol === 'https:') canonicalHref = candidate.href;
      } catch {
        // Ignore malformed canonical overrides and retain the route's clean canonical URL.
      }
    }
    canonical.href = canonicalHref;
    const socialImageValue = categorySeo?.seoImageUrl || pageSeo?.ogImageUrl || siteSettings.seoMeta?.ogImageUrl;
    let socialImage = '';
    if (socialImageValue) {
      try {
        const candidate = new URL(socialImageValue, SEO_SITE_URL);
        if (candidate.protocol === 'https:') socialImage = candidate.href;
      } catch {
        // Ignore malformed social image URLs.
      }
    }
    if (socialImage) {
      setProperty('og:image', socialImage);
      setMeta('twitter:card', 'summary_large_image');
      setMeta('twitter:title', socialShareTitle);
      setMeta('twitter:description', description);
    }
    let pageSchema = document.getElementById('aec-page-schema') as HTMLScriptElement | null;
    if (!pageSchema) {
      pageSchema = document.createElement('script');
      pageSchema.id = 'aec-page-schema';
      pageSchema.type = 'application/ld+json';
      document.head.appendChild(pageSchema);
    }
    const structuredData = course ? {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: course.title,
      description: course.subtitle || course.title,
      provider: { '@type': 'EducationalOrganization', name: brand, url: SEO_SITE_URL },
      url: canonicalHref,
      offers: { '@type': 'Offer', price: Math.max(0, course.priceBdt || 0), priceCurrency: 'BDT', availability: 'https://schema.org/InStock' },
    } : {
      '@context': 'https://schema.org',
      '@type': publicView && activeView !== 'home' ? 'CollectionPage' : 'BreadcrumbList',
      name: title,
      description,
      url: canonicalHref,
      isPartOf: { '@type': 'WebSite', name: brand, url: SEO_SITE_URL },
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SEO_SITE_URL + '/' },
        ...(activeView === 'landing-category' ? [
          { '@type': 'ListItem', position: 2, name: 'Courses', item: SEO_SITE_URL + '/courses' },
          { '@type': 'ListItem', position: 3, name: category?.nameEn || 'Courses', item: SEO_SITE_URL + canonicalPath },
        ] : [
          { '@type': 'ListItem', position: 2, name: title, item: SEO_SITE_URL + canonicalPath },
        ]),
      ],
    };
    pageSchema.textContent = JSON.stringify(structuredData);

    if (publicView && (window.location.search.includes('view=') || window.location.search.includes('category='))) {
      window.history.replaceState({ ...window.history.state, aecView: activeView }, '', canonicalPath);
    }
  }, [activeView, courses, initialRoute.courseId, landingCategorySlug, legalPageSlug, lang, selectedCourse, siteSettings.brandName, siteSettings.categories, siteSettings.legalPages, siteSettings.landingPageSeo, siteSettings.seoMeta?.ogImageUrl, siteSettings.seoMeta?.siteTitle]);

  const activeSelectedCourse = selectedCourse || courses[0];
  const selectedEnrollment = activeSelectedCourse
    ? enrollments.find((e) => e.courseId === activeSelectedCourse.id)
    : undefined;

  const isProgramLanding =
    activeView === 'landing-class' ||
    activeView === 'landing-ssc' ||
    activeView === 'landing-hsc' ||
    activeView === 'landing-english' ||
    activeView === 'landing-skills' ||
    activeView === 'landing-free' ||
    activeView === 'landing-store';

  if (installerState.checked && installerState.needsSetup) {
    return (
      <InstallerView
        dbClient={installerState.dbClient}
        defaultBrandName={installerState.brandName}
        onInstalled={async (installedAdmin) => {
          setUser(installedAdmin);
          setInstallerState((prev) => ({ ...prev, needsSetup: false }));
          await refreshBootstrap();
          await refreshStudentOverview();
          setActiveView('home');
        }}
      />
    );
  }

  if (bootstrapStatus !== 'ready' && !(installerState.checked && installerState.needsSetup)) {
    return (
      <div className="min-h-screen bg-[#030712] px-4 py-16 text-white" role="status" aria-live="polite">
        <div className="mx-auto max-w-5xl animate-pulse">
          <div className="mb-8 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-white/10" />
            <div className="h-5 w-48 rounded bg-white/10" />
          </div>
          <div className="h-56 rounded-3xl border border-white/10 bg-white/[0.04]" />
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-white/10 bg-white/[0.04]" />)}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="h-64 rounded-2xl bg-white/[0.04]" />
            <div className="h-64 rounded-2xl bg-white/[0.04]" />
            <div className="h-64 rounded-2xl bg-white/[0.04]" />
          </div>
          {bootstrapStatus === 'error' && (
            <div className="mt-8 text-center">
              <p className="text-sm text-amber-200">ওয়েবসাইটের আসল তথ্য লোড করা যায়নি। ডেমো তথ্য দেখানো হচ্ছে না।</p>
              <button type="button" onClick={() => { setBootstrapStatus('loading'); void refreshBootstrap(); }} className="mt-3 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15">আবার চেষ্টা করুন</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Keep the public site visibly in maintenance while preserving the Admin sign-in path.
  // The API middleware already protects data endpoints; this screen prevents the normal
  // public SPA from appearing as if the site were still open.
  if (siteSettings.appSettings?.maintenanceMode === true && user?.role !== 'admin') {
    const maintenanceMessage = lang === 'bn'
      ? (siteSettings.appSettings.maintenanceMessageBn || 'ওয়েবসাইট ও অ্যাপ সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।')
      : (siteSettings.appSettings.maintenanceMessageEn || 'The website and app are temporarily under maintenance. Please try again shortly.');
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050814] px-5 py-12 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(14,165,233,0.12),transparent_50%)]" />
        <section className="relative w-full max-w-xl rounded-3xl border border-orange-400/20 bg-slate-950/70 p-7 text-center shadow-2xl shadow-orange-950/20 backdrop-blur-xl sm:p-10">
          <img src={siteSettings.logoUrl || '/aec-logo.png'} alt="Alom's English Center" className="mx-auto mb-6 h-20 w-20 rounded-2xl bg-white p-2 object-contain shadow-lg" />
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-orange-300/30 bg-orange-500/10 text-2xl text-orange-300">⚙</div>
          <p className="text-xs font-black uppercase tracking-[0.24em] text-orange-300">Alom's English Center</p>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">{lang === 'bn' ? 'সাইটটি সাময়িক রক্ষণাবেক্ষণে রয়েছে' : 'We’ll be back shortly'}</h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-300">{maintenanceMessage}</p>
          <button
            type="button"
            onClick={() => { setAuthModalMode('login'); setAuthModalOpen(true); }}
            className="mt-7 rounded-xl bg-orange-500 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-950/30 transition hover:bg-orange-400"
          >
            {lang === 'bn' ? 'অ্যাডমিন লগইন' : 'Admin Sign In'}
          </button>
          <p className="mt-4 text-[11px] text-slate-500">{lang === 'bn' ? 'অ্যাডমিন প্রবেশ চালু আছে।' : 'Administrator access remains available.'}</p>
        </section>
        <AuthModal
          open={authModalOpen}
          initialMode="login"
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={async (authenticatedUser) => {
            setUser(authenticatedUser);
            const destination = getRolePortalDestination(authenticatedUser.role, siteSettings);
            setActiveView(destination.view);
            const nextUrl = new URL(window.location.href);
            nextUrl.search = '';
            nextUrl.pathname = destination.path;
            window.history.replaceState({ ...window.history.state, aecView: destination.view }, '', nextUrl);
            await refreshStudentOverview();
          }}
          campuses={siteSettings.campuses || []}
          logoUrl={siteSettings.seoMeta?.logoUrl || siteSettings.logoUrl || '/aec-logo.png'}
          authPageSettings={{
            registrationEnabled: false,
            loginEnabled: true,
            welcomeTitleBn: siteSettings.authPageSettings?.welcomeTitleBn || 'ইংরেজি শেখা হোক আনন্দে!',
            welcomeTitleEn: siteSettings.authPageSettings?.welcomeTitleEn || 'Learn English. Unlock your world.',
            welcomeTextBn: siteSettings.authPageSettings?.welcomeTextBn || 'IELTS, Spoken English ও একাডেমিক ইংরেজির প্রস্তুতি—ভিডিও লেসন, লাইভ ক্লাস ও কুইজসহ এক জায়গায়।',
            welcomeTextEn: siteSettings.authPageSettings?.welcomeTextEn || 'Build confidence with expert-led courses, live classes, video lessons and practice quizzes—all in one place.',
            backgroundColor: siteSettings.authPageSettings?.backgroundColor || '#071b31',
            accentColor: siteSettings.authPageSettings?.accentColor || '#f97316',
            promoPanelEnabled: siteSettings.authPageSettings?.promoPanelEnabled ?? true,
            promoImageUrl: siteSettings.authPageSettings?.promoImageUrl || '',
            promoImagePosition: siteSettings.authPageSettings?.promoImagePosition || 'cover',
            ...(siteSettings.authPageSettings?.socialLogin ? { socialLogin: siteSettings.authPageSettings.socialLogin } : {}),
          }}
          lang={lang}
        />
      </div>
    );
  }

  const scrollToCatalog = () => handleNavigateCategory('all');
  const visualEffects = siteSettings.visualEffects;
  const visualEffectsEnabled = visualEffects?.enabled !== false;

  return (
    <div
      className={`${activeView === 'admin' ? 'h-dvh min-h-0 overflow-hidden' : 'min-h-screen'} bg-black text-slate-900`} data-testid={activeView === 'admin' ? 'admin-app-viewport' : undefined}
      data-aec-ve-home={visualEffectsEnabled && visualEffects?.homepageEnabled !== false ? 'true' : 'false'}
      data-aec-ve-admin={visualEffectsEnabled && visualEffects?.adminEnabled !== false ? 'true' : 'false'}
      data-aec-ve-crud={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.crudEnabled !== false ? 'true' : 'false'}
      data-aec-ve-sweep={visualEffectsEnabled && visualEffects?.lightSweepEnabled !== false ? 'true' : 'false'}
      data-aec-ve-border={visualEffectsEnabled && visualEffects?.borderGlowEnabled !== false ? 'true' : 'false'}
      data-aec-ve-hover={visualEffectsEnabled && visualEffects?.hoverGlowEnabled !== false ? 'true' : 'false'}
      data-aec-ve-mobile={visualEffects?.mobileEnabled !== false ? 'true' : 'false'}
      data-aec-ve-desktop={visualEffects?.desktopEnabled !== false ? 'true' : 'false'}
      data-aec-ve-home-cards={visualEffectsEnabled && visualEffects?.homepageEnabled !== false && visualEffects?.homepageCardsEnabled !== false ? 'true' : 'false'}
      data-aec-ve-home-sections={visualEffectsEnabled && visualEffects?.homepageEnabled !== false && visualEffects?.homepageSectionsEnabled !== false ? 'true' : 'false'}
      data-aec-ve-admin-cards={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.adminCardsEnabled !== false ? 'true' : 'false'}
      data-aec-ve-crud-forms={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.crudEnabled !== false && visualEffects?.crudFormsEnabled !== false ? 'true' : 'false'}
      data-aec-ve-crud-tables={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.crudEnabled !== false && visualEffects?.crudTablesEnabled !== false ? 'true' : 'false'}
      data-aec-ve-crud-buttons={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.crudEnabled !== false && visualEffects?.crudButtonsEnabled !== false ? 'true' : 'false'}
      data-aec-ve-crud-fields={visualEffectsEnabled && visualEffects?.adminEnabled !== false && visualEffects?.crudEnabled !== false && visualEffects?.crudFieldsEnabled !== false ? 'true' : 'false'}
    >
      <SeoPixelManager settings={siteSettings} />
      {siteSettings.loadingScreen?.enabled !== false && (!installerState.checked || !authChecked || apiLoadingCount > 0) && (
        <AecLoadingOverlay settings={siteSettings.loadingScreen} lang={lang} />
      )}

      {authRestoreError && (
        <div role="alert" className="fixed inset-x-4 top-4 z-[120] mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-slate-950 p-4 text-sm text-white shadow-2xl">
          <span>{lang === 'bn' ? 'সার্ভার সাময়িকভাবে সেশন যাচাই করতে পারছে না। আপনার লগইন তথ্য মুছে ফেলা হয়নি।' : authRestoreError}</span>
          <button type="button" disabled={authRestoreBusy} onClick={() => void restoreSession()} className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
            {authRestoreBusy ? (lang === 'bn' ? 'যাচাই হচ্ছে…' : 'Checking…') : (lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry session')}
          </button>
        </div>
      )}

      {isOffline && (
        <div className="bg-amber-500 text-slate-950 text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>
            {lang === 'bn'
              ? 'আপনি অফলাইন মোডে আছেন — সেভ করা কোর্স ব্রাউজ করা যাচ্ছে।'
              : 'You are offline — cached pages remain accessible.'}
          </span>
        </div>
      )}

      {!isPortalWorkspace && (
        <Navbar
          activeView={activeView}
          onNavigate={handleNavigateView}
          user={user}
          isAdmin={isAdmin}
          isBranchManager={isBranchManager}
          onSignIn={() => {
            setAuthModalMode('login');
            setAuthModalOpen(true);
          }}
          onOpenRegister={() => {
            setAuthModalMode('register');
            setAuthModalOpen(true);
          }}
          onSignOut={() => void handleSignOut()}
          authBusy={authBusy}
          lang={lang}
          onChangeLang={handleLanguageChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => handleNavigateCategory('all', true)}
          onSelectCategory={(cat) => setSelectedCategory(cat)}
          settings={siteSettings}
          notifications={notifications}
          seenNotificationIds={seenNotificationIds}
          onMarkNotificationSeen={handleMarkSeen}
          onMarkAllNotificationsSeen={handleMarkAllSeen}
        />
      )}

      <main id="top" className={!isPortalWorkspace ? 'aec-public-dark' : undefined}>
        {activeView === 'home' && (
          <>
            <HeroSection
              settings={siteSettings}
              onSelectCategory={(cat) => setSelectedCategory(cat)}
              onExploreCourses={scrollToCatalog}
              onEnrollNow={() => setTrialModalOpen(true)}
              onNavigateLink={handleSlideLinkNavigation}
              onNavigateCategory={handleNavigateCategory}
              lang={lang}
            />
            <HomeShowcaseSections
              courses={courses}
              enrollments={enrollments}
              settings={siteSettings}
              branchManagers={branchManagers}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenCourse={openCourseDetail}
              onExploreCourses={scrollToCatalog}
              onOpenEnrollCatalog={scrollToCatalog}
              onNavigateView={handleNavigateView}
              onNavigateCategory={handleNavigateCategory}
              trialModalOpen={trialModalOpen}
              onOpenTrialModal={() => setTrialModalOpen(true)}
              onCloseTrialModal={() => setTrialModalOpen(false)}
              lang={lang}
            />
          </>
        )}

        {activeView === 'legal-page' && <LegalPagesManager lang={lang} slug={legalPageSlug} settings={siteSettings} />}

        {activeView === 'landing-category' && (
          <CategoryLandingView
            categorySlug={landingCategorySlug}
            courses={courses}
            courseBatches={courseBatches}
            enrollments={enrollments}
            settings={siteSettings}
            query={searchQuery}
            onQueryChange={setSearchQuery}
            onBack={() => handleNavigateView('home')}
            onOpenCourse={openCourseDetail}
            onNavigateCategory={handleNavigateCategory}
            lang={lang}
          />
        )}

        {isProgramLanding && (
          <ProgramLandingViews
            view={activeView}
            courses={courses}
            courseBatches={courseBatches}
            enrollments={enrollments}
            settings={siteSettings}
            branchManagers={branchManagers}
            onBack={() => handleNavigateView('home')}
            onOpenCourse={openCourseDetail}
            onNavigateView={handleNavigateView}
            lang={lang}
          />
        )}

        {activeView === 'activities' && <ActivitiesGalleryView settings={siteSettings} lang={lang} onBack={() => handleNavigateView('home')} />}

        {activeView === 'landing-teachers' && (
          <TeacherDirectoryLanding
            settings={siteSettings}
            lang={lang}
            onBack={() => handleNavigateView('home')}
          />
        )}

        {activeView === 'course-detail' && activeSelectedCourse && (
          <CourseDetailView
            course={activeSelectedCourse}
            enrollment={selectedEnrollment}
            liveClasses={liveClasses}
            siteSettings={siteSettings}
            isSignedIn={Boolean(user)}
            onBack={() => handleNavigateView('home')}
            onOpenClassroom={(crs, lid) => void openClassroom(crs, lid)}
            onCheckoutCompleted={async () => {
              await refreshStudentOverview();
              await refreshBootstrap();
            }}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            lang={lang}
          />
        )}

        {activeView === 'classroom' && activeSelectedCourse && (
          <ClassroomPlayerView
            course={activeSelectedCourse}
            lessons={classroomLessons}
            initialLessonId={initialLessonId}
            enrollment={selectedEnrollment}
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            lang={lang}
            onBack={() => setActiveView('course-detail')}
            onRefreshStudentState={refreshStudentOverview}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
          />
        )}

        {activeView === 'live-classes' && (
          <LiveClassesView
            liveClasses={liveClasses}
            bookedLiveClassIds={bookedLiveClassIds}
            isSignedIn={Boolean(user)}
            userRole={user?.role || 'student'}
            onRequireSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onSeatBooked={(liveClassId, seatsBooked) => {
              setBookedLiveClassIds((prev) =>
                prev.includes(liveClassId) ? prev : [...prev, liveClassId]
              );
              setLiveClasses((prev) =>
                prev.map((lc) => (lc.id === liveClassId ? { ...lc, seatsBooked } : lc))
              );
            }}
            lang={lang}
          />
        )}

        {activeView === 'my-learning' && (
          <MyLearningView
            user={user}
            courses={courses}
            enrollments={enrollments}
            certificates={certificates}
            paymentTransactions={paymentTransactions}
            attendanceRecords={attendanceRecords}
            examAttempts={examAttempts}
            assignmentSubmissions={assignmentSubmissions}
            liveClasses={liveClasses}
            notifications={notifications}
            seenNotificationIds={seenNotificationIds}
            siteSettings={siteSettings}
            onMarkNotificationSeen={handleMarkSeen}
            onMarkAllNotificationsSeen={handleMarkAllSeen}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onOpenClassroom={(c) => void openClassroom(c)}
            onExploreCourses={scrollToCatalog}
            onNavigateView={handleNavigateView}
            onProfileUpdated={(updated) => setUser(updated)}
            lang={lang}
          />
        )}

        {activeView === 'teacher' && (
          <TeacherPanelView
            user={user}
            notifications={notifications}
            seenNotificationIds={seenNotificationIds}
            siteSettings={siteSettings}
            onMarkNotificationSeen={handleMarkSeen}
            onMarkAllNotificationsSeen={handleMarkAllSeen}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onBackHome={() => handleNavigateView('home')}
            onNavigateView={handleNavigateView}
            onRefreshBootstrap={refreshBootstrap}
            onProfileUpdated={(updated) => setUser(updated)}
            lang={lang}
          />
        )}

        {activeView === 'branch-manager' && (
          <BranchManagerPanelView
            user={user}
            notifications={notifications}
            seenNotificationIds={seenNotificationIds}
            siteSettings={siteSettings}
            onMarkNotificationSeen={handleMarkSeen}
            onMarkAllNotificationsSeen={handleMarkAllSeen}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onBackHome={() => handleNavigateView('home')}
            onNavigateView={handleNavigateView}
            onRefreshBootstrap={refreshBootstrap}
            onProfileUpdated={(updated) => setUser(updated)}
            onChangeLang={setLang}
            lang={lang}
          />
        )}

        {activeView === 'guardian' && (
          <GuardianPanelView
            user={user}
            notifications={notifications}
            seenNotificationIds={seenNotificationIds}
            siteSettings={siteSettings}
            onMarkNotificationSeen={handleMarkSeen}
            onMarkAllNotificationsSeen={handleMarkAllSeen}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onBackHome={() => handleNavigateView('home')}
            onNavigateView={handleNavigateView}
            onProfileUpdated={(updated) => setUser(updated)}
            lang={lang}
          />
        )}

        {activeView === 'employee' && (
          <EmployeePortalView user={user} onSignOut={handleSignOut} lang={lang} siteSettings={siteSettings} notifications={notifications} seenNotificationIds={seenNotificationIds} onMarkNotificationSeen={handleMarkSeen} onMarkAllNotificationsSeen={handleMarkAllSeen} onNavigateView={handleNavigateView} onProfileUpdated={(updated) => setUser(updated)} onChangeLang={handleLanguageChange} />
        )}

        {activeView === 'verify-cert' && <CertificateVerifyView lang={lang} />}

        {activeView === 'admin' && (
          <AdminDashboardView
            user={user}
            siteSettings={siteSettings}
            notifications={notifications}
            seenNotificationIds={seenNotificationIds}
            onMarkNotificationSeen={handleMarkSeen}
            onMarkAllNotificationsSeen={handleMarkAllSeen}
            onSignIn={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onBackHome={() => handleNavigateView('home')}
            onNavigateView={handleNavigateView}
            onSettingsSaved={refreshBootstrap}
            onChangeLang={handleLanguageChange}
            onProfileUpdated={(updated) => setUser(updated)}
            onSignOut={handleSignOut}
            lang={lang}
          />
        )}
      </main>

      {!isPortalWorkspace && <PublicFooter settings={siteSettings} branchManagers={branchManagers} lang={lang} onNavigateView={handleNavigateView} />}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async (authenticatedUser) => {
          setUser(authenticatedUser);
          const destination = getRolePortalDestination(authenticatedUser.role, siteSettings);
          setActiveView(destination.view);
          const nextUrl = new URL(window.location.href);
          nextUrl.search = '';
          nextUrl.pathname = destination.path;
          window.history.replaceState({ ...window.history.state, aecView: destination.view }, '', nextUrl);
          await refreshStudentOverview();
        }}
        campuses={siteSettings.campuses || []}
        logoUrl={siteSettings.seoMeta?.logoUrl || siteSettings.logoUrl || '/aec-logo.png'}
        authPageSettings={siteSettings.authPageSettings}
        lang={lang}
      />

      <ClassBatchSelectorModal
        open={classBatchModalOpen}
        onClose={() => setClassBatchModalOpen(false)}
        onSelectLanding={(view) => handleNavigateView(view)}
        lang={lang}
      />

      {!isPortalWorkspace && (
        <StudyCoachWidget
          lang={lang}
          courses={courses}
          onOpenCourse={openCourseDetail}
        />
      )}
      {!isPortalWorkspace && ['home', 'course-detail', 'landing-category', 'landing-class', 'landing-ssc', 'landing-hsc', 'landing-english', 'landing-skills', 'landing-free', 'landing-store', 'activities', 'landing-teachers', 'legal-page'].includes(activeView) && (
        <WebsiteLiveChatWidget lang={lang} />
      )}
      <VisualEffectsRuntime settings={siteSettings.visualEffects} />
    </div>
  );
}
