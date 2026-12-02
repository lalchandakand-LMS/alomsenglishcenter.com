export type CourseCategory =
  | 'IELTS'
  | 'Spoken English'
  | 'Grammar & Writing'
  | 'Academic (SSC/HSC)'
  | 'Kids English'
  | 'Business English'
  | 'Admission'
  | 'Job Preparation'
  | 'Skills & Freelancing'
  | 'Book Store';

export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';

export type StudyResourceTab =
  | 'IELTS Mock Tests'
  | 'Spoken Phrasebooks'
  | 'HSC/SSC Notes'
  | 'Kids Worksheets';

export type UserRole =
  | 'admin'
  | 'teacher'
  | 'guardian'
  | 'branch_manager'
  | 'student'
  | 'affiliate';

export type CarouselAnimationType = 'coverflow' | 'fade' | 'slide';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface LessonSummary {
  id: string;
  title: string;
  moduleTitle?: string;
  orderIndex: number;
  type: 'video' | 'reading' | 'quiz';
  durationLabel?: string;
  durationMinutes: number;
  isFreePreview?: boolean;
}

export type SyllabusItem = LessonSummary;

export interface Lesson extends LessonSummary {
  courseId: string;
  videoUrl?: string;
  notesMarkdown?: string;
  lectureNotes?: string;
  quizQuestions?: QuizQuestion[];
}

export type CourseDeliveryMode = 'online' | 'offline' | 'hybrid';

export interface Course {
  id: string;
  title: string;
  titleBn?: string;
  subtitle: string;
  subtitleBn?: string;
  category: CourseCategory | string;
  level: CourseLevel;
  deliveryMode?: CourseDeliveryMode;
  instructorName: string;
  instructorTitle?: string;
  instructorId?: string;
  branchId?: string;
  priceBdt: number;
  originalPriceBdt?: number;
  durationLabel?: string;
  thumbnailUrl?: string;
  rating?: number;
  enrolledCount?: number;
  lessonCount: number;
  featured?: boolean;
  published: boolean;
  trashed?: boolean;
  syllabusSummary?: LessonSummary[];
  createdAt?: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedLessonIds: string[];
  quizScores: Record<string, number>;
  progressPercent: number;
  paymentMethod?: string;
  transactionId?: string;
  amountPaidBdt?: number;
  couponCode?: string;
  status?: 'active' | 'completed' | 'pending' | 'suspended';
}

export type LiveClassPlatform = 'Zoom' | 'Google Meet' | 'YouTube Live' | 'Live Studio';
export type LiveClassStatus = 'scheduled' | 'live' | 'completed';

export interface LiveClass {
  id: string;
  courseId?: string;
  title: string;
  instructorName: string;
  instructorId?: string;
  track: string;
  branchId?: string;
  branchName?: string;
  scheduledAtLabel: string;
  scheduledIso: string;
  durationMinutes: number;
  seatsTotal: number;
  seatsBooked: number;
  meetingLink: string;
  platform?: LiveClassPlatform;
  status?: LiveClassStatus;
  active: boolean;
  trashed?: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountPercent: number;
  description?: string;
  active: boolean;
  usageCount?: number;
  expiresAt?: string;
}

export interface Certificate {
  id: string;
  certId: string;
  userId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  scorePercent: number;
  issuedAtLabel: string;
  revoked?: boolean;
}

export interface ExamQuestion {
  id: string;
  examId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  marks: number;
  orderIndex: number;
}

export interface Exam {
  id: string;
  courseId: string;
  courseTitle?: string;
  title: string;
  titleBn?: string;
  description?: string;
  durationMinutes: number;
  passMarkPercent: number;
  active: boolean;
  questionCount?: number;
  questions?: ExamQuestion[];
  createdAt?: string;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle?: string;
  userId: string;
  studentName?: string;
  scorePercent: number;
  passed: boolean;
  earnedMarks: number;
  totalMarks: number;
  submittedAt: string;
}

export interface Assignment {
  id: string;
  courseId: string;
  courseTitle?: string;
  title: string;
  instructions: string;
  dueDate?: string;
  maxMarks: number;
  active: boolean;
  createdAt?: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  userId: string;
  studentName?: string;
  studentEmail?: string;
  submissionText: string;
  attachmentUrl?: string;
  grade?: number | null;
  feedback?: string;
  status: 'submitted' | 'graded';
  submittedAt: string;
  gradedAt?: string;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  avatarUrl?: string;
  role: UserRole;
  branchId?: string;
  active: boolean;
  createdAt: string;
}

export interface HeroSliderItem {
  id: string;
  badgeBn: string;
  badgeEn: string;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  ctaBn: string;
  ctaEn: string;
  linkUrl?: string;
  imageUrl: string;
  mobileImageUrl?: string;
  imageFit?: 'contain' | 'cover';
  targetCategory: string;
  active: boolean;
  order: number;
}

export interface CarouselSettings {
  autoplay: boolean;
  intervalMs: number;
  animationType: CarouselAnimationType;
  showArrows: boolean;
  showDots: boolean;
}

export interface HeroTrackPill {
  id: string;
  category: string;
  titleBn: string;
  titleEn: string;
  badge: string;
  statusTagBn?: string;
  statusTagEn?: string;
  highlighted?: boolean;
  colorFrom: string;
  colorTo: string;
}

export interface CategoryDefinition {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  badge: string;
  icon: string;
  colorFrom: string;
  colorTo: string;
  active: boolean;
  order: number;
}

export interface CourseLevelDefinition {
  id: string;
  slug: CourseLevel;
  nameBn: string;
  nameEn: string;
  active: boolean;
  order: number;
}

export interface CampusItem {
  id: string;
  nameBn: string;
  nameEn: string;
  addressBn: string;
  addressEn: string;
  city?: string;
  phone?: string;
  active?: boolean;
  suspended?: boolean;
}

export interface OfflineProgramCard {
  id: string;
  titleBn: string;
  titleEn: string;
  audienceBn: string;
  audienceEn: string;
  imageUrl: string;
  category: string;
  highlighted?: boolean;
  active?: boolean;
}

export interface StudyResourceItem {
  id: string;
  tab: StudyResourceTab;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  imageUrl: string;
  category: string;
  ctaBn: string;
  ctaEn: string;
  metaBadge: string;
}

export interface TeacherProfile {
  id: string;
  name: string;
  title: string;
  specialty: string;
  imageUrl: string;
  studentsCount: number;
  rating: number;
  active: boolean;
}

export interface OnlineFeatureCard {
  id: string;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  ctaBn: string;
  ctaEn: string;
  tag: string;
  metricBadge: string;
}

export interface OfflineHighlightCard {
  id: string;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  imageUrl: string;
}

export interface TestimonialItem {
  id: string;
  quoteBn: string;
  quoteEn: string;
  nameBn: string;
  nameEn: string;
  roleBn: string;
  roleEn: string;
}

export interface FaqItem {
  id: string;
  questionBn: string;
  questionEn: string;
  answerBn: string;
  answerEn: string;
  order: number;
  active: boolean;
}

export type PaymentMethodId = string;

export interface PaymentGatewayOption {
  id: string;
  label: string;
  enabled: boolean;
  accountInfo: string;
  instructionsBn: string;
  instructionsEn: string;
}

export interface PaymentTransaction {
  id: string;
  txId: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  courseId: string;
  courseTitle: string;
  gateway: string;
  amountBdt: number;
  originalPriceBdt?: number;
  couponCode?: string;
  discountPercent?: number;
  status: 'pending' | 'verified' | 'rejected';
  verificationNote?: string;
  branchId?: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  studentId?: string;
  studentName: string;
  studentEmail?: string;
  branchId?: string;
  branchName?: string;
  courseId?: string;
  courseTitle: string;
  sessionDate: string;
  mode: 'online' | 'offline';
  status: 'present' | 'late' | 'absent';
  recordedBy: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  actionType: string;
  summary: string;
  createdAt: string;
}

export interface GlobalNoticeItem {
  id: string;
  branchName?: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  dateLabel: string;
  pinned?: boolean;
  active: boolean;
}

export interface BranchManagerProfile {
  id: string;
  name: string;
  email: string;
  branchName: string;
  city?: string;
  phone: string;
  active: boolean;
}

export interface BranchRecord {
  id: string;
  branchName: string;
  recordType: 'admission' | 'attendance' | 'notice' | 'schedule';
  title: string;
  studentName?: string;
  studentEmail?: string;
  guardianEmail?: string;
  batchName?: string;
  status: string;
  feePaidBdt?: number;
  notes?: string;
  dateLabel: string;
  managerEmail: string;
  managerId?: string;
}

export interface GuardianReport {
  id: string;
  guardianId?: string;
  guardianEmail: string;
  guardianName?: string;
  relation?: string;
  studentId?: string;
  studentName: string;
  studentEmail?: string;
  branchName: string;
  courseTitle?: string;
  reportPeriod: string;
  progressPercent?: number;
  attendancePercent: number;
  examAverage: number;
  feeStatus?: 'Paid' | 'Due' | 'Scholarship';
  summaryNote: string;
  createdBy: string;
  createdAt: string;
  active?: boolean;
}

export interface SeoMetaSettings {
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  canonicalUrl: string;
  ogImageUrl: string;
  logoUrl: string;
  faviconUrl: string;
  fbPixelId: string;
  gaMeasurementId: string;
  hotjarSiteId: string;
  cloudflareBeaconToken: string;
  googleConversionId: string;
  googleConversionLabel: string;
  gtmContainerId: string;
  mixpanelToken: string;
  cdnBaseUrl: string;
  schemaOrgPhone: string;
  schemaOrgAddress: string;
}

export interface ThemeColorsSettings {
  primaryAccent: string;
  bannerFrom: string;
  bannerVia: string;
  heroGlowColor: string;
  pageBg: string;
  centersBg: string;
  centersGlow: string;
  catalogBg: string;
  catalogGlow: string;
  onlineSectionBg: string;
  onlineAccent: string;
  offlineSectionBg: string;
  offlineAccent: string;
  footerBg: string;
  navbarBg: string;
  navbarText: string;
  spotlightEnabled?: boolean;
  spotlightColor?: string;
  animationsEnabled?: boolean;
  colorfulBorderEnabled?: boolean;
  heroLightSweepEnabled?: boolean;
  heroSunEnabled?: boolean;
  heroSunColor?: string;
  heroSunHorizonColor?: string;
  heroSunSpeedSec?: number;
  heroSunIntensity?: number;
  heroSunSizePx?: number;
}

export interface MediaAssetItem {
  id: string;
  name: string;
  url: string;
  folder: string;
  addedAtIso: string;
}

export type FeatureIconKey =
  | 'radio'
  | 'video'
  | 'sparkles'
  | 'book'
  | 'file'
  | 'message'
  | 'trophy'
  | 'users';

export interface LandingFeatureCard {
  id: string;
  iconKey: FeatureIconKey;
  colorTheme: 'rose' | 'blue' | 'purple' | 'amber' | 'indigo' | 'teal' | 'orange' | 'sky';
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  active: boolean;
}

export interface MeritShowcaseItem {
  id: string;
  url: string;
  captionBn: string;
  captionEn: string;
  active: boolean;
}

export interface AcademicTimelinePhase {
  id: string;
  monthLabelBn: string;
  monthLabelEn: string;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
}

export interface CourseMasterbookItem {
  id: string;
  courseId: string;
  titleBn: string;
  titleEn: string;
  descBn?: string;
  descEn?: string;
  format: 'PDF' | 'Printed + PDF' | 'Printed Book';
  pdfUrl?: string;
  coverUrl?: string;
  isFreePreview?: boolean;
  active: boolean;
}

export interface StorePromoSlide {
  id: string;
  badgeBn: string;
  badgeEn: string;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  active: boolean;
}

export interface LandingHeroEntry {
  badgeBn: string;
  badgeEn: string;
  titleBn: string;
  titleEn: string;
  subBn: string;
  subEn: string;
}

export interface FooterLinkItem {
  id: string;
  labelBn: string;
  labelEn: string;
  targetView?: AppView;
  href?: string;
  active: boolean;
}

export interface FooterConfig {
  showAppButtons: boolean;
  playStoreUrl?: string;
  appStoreUrl?: string;
  companyTitleBn: string;
  companyTitleEn: string;
  companyLinks: FooterLinkItem[];
  othersTitleBn: string;
  othersTitleEn: string;
  othersLinks: FooterLinkItem[];
  outsidePhone: string;
  partnershipEmail: string;
  advisorTitleBn?: string;
  advisorTitleEn?: string;
  advisorDescBn?: string;
  advisorDescEn?: string;
  socialLinks: {
    facebook?: string;
    instagram?: string;
    linkedin?: string;
    youtube?: string;
    tiktok?: string;
  };
}

export interface SiteSettings {
  brandName: string;
  brandTaglineBn?: string;
  brandTaglineEn?: string;
  hotline: string;
  supportEmail: string;
  logoUrl?: string;
  floatingEnrollBn?: string;
  floatingEnrollEn?: string;
  floatingEnrollActive?: boolean;
  featuredCouponCode?: string;
  announcementText: string;
  announcementTextBn?: string;
  announcementCta: string;
  announcementCtaBn?: string;
  announcementActive: boolean;
  heroHeadline: string;
  heroHeadlineBn?: string;
  heroSubheadline: string;
  heroSubheadlineBn?: string;
  heroExploreCtaBn?: string;
  heroExploreCtaEn?: string;
  heroSliders: HeroSliderItem[];
  carouselSettings: CarouselSettings;
  heroTracks?: HeroTrackPill[];
  categories?: CategoryDefinition[];
  courseLevels?: CourseLevelDefinition[];
  campuses?: CampusItem[];
  offlinePrograms?: OfflineProgramCard[];
  studyResources?: StudyResourceItem[];
  teachers?: TeacherProfile[];
  onlineFeatures?: OnlineFeatureCard[];
  offlineHighlights?: OfflineHighlightCard[];
  testimonials?: TestimonialItem[];
  faqItems?: FaqItem[];
  notices?: GlobalNoticeItem[];
  paymentGateways?: PaymentGatewayOption[];
  mediaLibrary?: MediaAssetItem[];
  landingFeatureCards?: LandingFeatureCard[];
  landingMeritGallery?: MeritShowcaseItem[];
  landingMeritHeading?: {
    eyebrowBn: string;
    eyebrowEn: string;
    titleBn: string;
    titleEn: string;
  };
  landingHeroConfig?: Partial<
    Record<
      | 'landing-class'
      | 'landing-ssc'
      | 'landing-hsc'
      | 'landing-english'
      | 'landing-skills'
      | 'landing-free'
      | 'landing-store',
      LandingHeroEntry
    >
  >;
  academicTimelines?: {
    hsc: AcademicTimelinePhase[];
    ssc: AcademicTimelinePhase[];
  };
  storePromoSlides?: StorePromoSlide[];
  courseMasterbooks?: CourseMasterbookItem[];
  footerConfig?: FooterConfig;
  statsCounters?: {
    activeLearners: number;
    ratingScore: number;
    successRatePercent: number;
    campusBranches: number;
  };
  admissionBanner?: {
    badgeBn: string;
    badgeEn: string;
    headlineBn: string;
    headlineEn: string;
    subBn: string;
    subEn: string;
    ctaBn: string;
    ctaEn: string;
    imageUrl: string;
  };
  themeColors?: ThemeColorsSettings;
  seoMeta?: SeoMetaSettings;
  securitySettings?: {
    hideAdminNavLink: boolean;
    requirePinAndOtp: boolean;
    adminContactEmail: string;
  };
  homeSectionVisibility?: Partial<Record<'branches' | 'catalog' | 'online' | 'offline' | 'resources' | 'teachers' | 'stats' | 'testimonials' | 'notices' | 'admission' | 'footer', boolean>>;
  sectionCopy?: {
    centerHeadingBn: string;
    centerHeadingEn: string;
    centerSubBn: string;
    centerSubEn: string;
    centerCtaBn: string;
    centerCtaEn: string;
    catalogHeadingBn: string;
    catalogHeadingEn: string;
    catalogSubBn: string;
    catalogSubEn: string;
    catalogExploreCtaBn: string;
    catalogExploreCtaEn: string;
    onlineHeadingBn: string;
    onlineHeadingEn: string;
    onlineSubBn: string;
    onlineSubEn: string;
    resourcesHeadingBn: string;
    resourcesHeadingEn: string;
    resourcesSubBn: string;
    resourcesSubEn: string;
    offlineHeadingBn: string;
    offlineHeadingEn: string;
    offlineSubBn: string;
    offlineSubEn: string;
    teachersHeadingBn: string;
    teachersHeadingEn: string;
    teachersSubBn: string;
    teachersSubEn: string;
    proofEyebrowBn: string;
    proofEyebrowEn: string;
    proofHeadingBn: string;
    proofHeadingEn: string;
    proofSubBn: string;
    proofSubEn: string;
    footerTaglineBn: string;
    footerTaglineEn: string;
    footerCopyrightBn: string;
    footerCopyrightEn: string;
  };
}

export interface SystemBackupRecord {
  id: string;
  version: string;
  label: string;
  backupType: 'manual' | 'pre_update' | 'pre_rollback';
  checksumSha256: string;
  createdBy: string;
  createdAt: string;
}

export interface PlatformReleaseRecord {
  id: string;
  version: string;
  changelog: string;
  packageSha256: string;
  status: 'applied' | 'failed' | 'rolled_back';
  backupId: string;
  appliedBy: string;
  appliedAt: string;
  rolledBackAt?: string | null;
}

export interface RoleApplicationRecord {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  phone: string;
  requestedRole: 'teacher' | 'guardian' | 'affiliate';
  branchId?: string;
  qualification?: string;
  experience?: string;
  bio?: string;
  portfolioUrl?: string;
  studentEmail?: string;
  relation?: string;
  payoutMethod?: string;
  payoutAccount?: string;
  referralCode?: string;
  commissionPercent?: number;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AffiliateReferralItem {
  id: string;
  studentName: string;
  courseTitle: string;
  amountBdt: number;
  commissionBdt: number;
  status: string;
  createdAt: string;
}

export interface AffiliateOverview {
  referralCode: string;
  commissionPercent: number;
  couponDiscountPercent: number;
  payoutMethod: string;
  payoutAccount: string;
  totalReferrals: number;
  verifiedReferrals: number;
  totalSalesBdt: number;
  earnedCommissionBdt: number;
  referrals: AffiliateReferralItem[];
}

export type AppView =
  | 'home'
  | 'course-detail'
  | 'classroom'
  | 'live-classes'
  | 'my-learning'
  | 'teacher'
  | 'guardian'
  | 'branch-manager'
  | 'affiliate-portal'
  | 'verify-cert'
  | 'admin'
  | 'landing-class'
  | 'landing-ssc'
  | 'landing-hsc'
  | 'landing-english'
  | 'landing-skills'
  | 'landing-free'
  | 'landing-store'
  | 'landing-instructors'
  | 'landing-join-teacher'
  | 'landing-affiliate';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  createdAtLabel: string;
  targetRoles: UserRole[];
  targetView?: AppView;
}
