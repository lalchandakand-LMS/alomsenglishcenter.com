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
  | 'Book Store'
  | 'Apparel & T-Shirts'
  | 'Stationery'
  | 'Accessories'
  | 'Other Store Products';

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
  | 'employee'
  | 'student';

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
  batchId?: string | null;
  videoUrl?: string;
  notesMarkdown?: string;
  attachmentUrl?: string;
  thumbnailUrl?: string;
  published?: boolean;
  lectureNotes?: string;
  quizQuestions?: QuizQuestion[];
}

export interface Course {
  id: string;
  title: string;
  titleBn?: string;
  subtitle: string;
  subtitleBn?: string;
  description?: string;
  learningOutcomes?: string[];
  requirements?: string[];
  targetAudience?: string[];
  seoTitle?: string;
  seoDescription?: string;
  category: CourseCategory | string;
  level: CourseLevel;
  instructorName: string;
  instructorTitle?: string;
  instructorId?: string;
  branchId?: string;
  priceBdt: number;
  originalPriceBdt?: number;
  /** Physical Store stock; null/undefined means opening stock has not been entered. */
  stockQuantity?: number | null;
  lowStockThreshold?: number;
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

export interface CourseBatch {
  id: string;
  courseId: string;
  name: string;
  startsAt?: string;
  endsAt?: string;
  active: boolean;
  createdAt?: string;
  enrolledCount?: number;
}

export interface AdmissionApplication {
  id: string;
  applicantName: string;
  phone: string;
  email?: string;
  schoolName?: string;
  className?: string;
  rollNumber?: string;
  photoUrl?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: string;
  address?: string;
  quota?: string;
  branchId?: string;
  courseId?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  linkedUserId?: string;
  enrollmentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  studentName?: string;
  studentEmail?: string;
  courseId: string;
  batchId?: string | null;
  batchName?: string;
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

export interface AdminAnalyticsSummary {
  adminCount: number;
  totalUserCount: number;
  studentCount: number;
  teacherCount: number;
  employeeCount: number;
  pendingTeacherVerificationCount: number;
  userRegistrationsByMonth: Array<{ month: string; studentCount: number; teacherCount: number }>;
  verifiedRevenueByMonth: Array<{ month: string; revenueBdt: number }>;
  publishedCoursesCount: number;
  draftCoursesCount: number;
  activeEnrollments: number;
  completedEnrollments: number;
  totalPaymentTransactions: number;
  verifiedPaymentCount: number;
  verifiedRevenueBdt: number;
  verifiedRevenueTodayBdt: number;
  pendingPaymentCount: number;
  pendingRevenueBdt: number;
  rejectedPaymentCount: number;
  paymentGatewayBreakdown: Array<{ gateway: string; count: number; amountBdt: number }>;
  attendanceTotalToday: number;
  attendancePresentToday: number;
  attendanceLateToday: number;
  attendanceAbsentToday: number;
  attendanceExcusedToday: number;
  attendanceCourseCountToday: number;
  totalAttendanceRecords: number;
  todayLiveClassCount: number;
  attendanceOnlineRecords: number;
  attendanceOfflineRecords: number;
  attendanceHybridRecords: number;
  totalAdmissionApplications: number;
  pendingAdmissionApplications: number;
  approvedAdmissionApplications: number;
  rejectedAdmissionApplications: number;
  revenueByCategory: Array<{ category: string; revenueBdt: number; count: number }>;
}

export interface LiveClass {
  id: string;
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
  active: boolean;
  courseId?: string;
  batchId?: string;
  classMode?: 'external' | 'p2p' | 'livekit';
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

export interface PublicCertificateVerification {
  certId: string;
  studentName: string;
  courseTitle: string;
  scorePercent: number;
  issuedAtLabel: string;
  revoked: boolean;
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
  examType?: 'practice' | 'module_test' | 'model_test' | 'previous_question';
  moduleNumber?: number | null;
  topicName?: string;
  sourceLabel?: string;
  durationMinutes: number;
  passMarkPercent: number;
  active: boolean;
  questionCount?: number;
  questions?: ExamQuestion[];
  createdAt?: string;
}

export interface QuestionBankItem {
  id: string;
  courseId: string;
  topicName: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  marks: number;
  createdAt: string;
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
  lessonId?: string | null;
  lessonTitle?: string;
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
  teacherVerificationStatus?: 'not_submitted' | 'pending' | 'approved' | 'rejected';
  teacherDocumentUrl?: string;
  teacherVerificationNote?: string;
  teacherVerifiedBy?: string;
  teacherVerifiedAt?: string;
}

export type HeroSlideElementType = 'heading' | 'text' | 'image' | 'button' | 'shape';

export interface HeroSlideElement {
  id: string;
  type: HeroSlideElementType;
  textBn?: string;
  textEn?: string;
  imageUrl?: string;
  linkUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  color: string;
  backgroundColor: string;
  visible: boolean;
  locked: boolean;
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
  targetCategory: string;
  /** Optional independently positioned builder layers; absent layers preserve legacy slide rendering. */
  elements?: HeroSlideElement[];
  /** Per-slide visual controls configured in the Admin Slider Builder. */
  overlayOpacity?: number;
  contentPosition?: "top-left" | "top-center" | "top-right" | "center-left" | "center" | "center-right" | "bottom-left" | "bottom-center" | "bottom-right";
  /** Optional campaign schedule; slides outside this local-date window are hidden. */
  startDate?: string;
  endDate?: string;
  imagePosition?: "top" | "center" | "bottom";
  titleScale?: "small" | "medium" | "large";
  titleColor?: string;
  subtitleColor?: string;
  badgeBgColor?: string;
  ctaBgColor?: string;
  ctaTextColor?: string;
  active: boolean;
  order: number;
}

export interface CarouselSettings {
  autoplay: boolean;
  intervalMs: number;
  animationType: CarouselAnimationType;
  /** Explicit Admin choice; legacy Coverflow values are normalized to Fade. */
  referenceLayoutVersion?: number;
  /** Admin-controlled cross-fade / slide transition duration in milliseconds. */
  transitionDurationMs?: number;
  /** Keep the complete uploaded banner visible instead of cropping its edges. */
  imageFit?: 'contain' | 'cover';
  /** Show clickable previous/next slide previews on wide desktop layouts. */
  sidePreviewsEnabled?: boolean;
  /** Add a restrained Ken Burns-style zoom to the active public banner image. */
  subtleZoomEnabled?: boolean;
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
  /** Admin-managed photographic cover for the homepage learning-path card. */
  imageUrl?: string;
  /** Hide a learning-path card without deleting its configuration. */
  active?: boolean;
  /** Display order within the homepage hero card row. */
  order?: number;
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
  featured?: boolean;
  descriptionBn?: string;
  descriptionEn?: string;
  /** Admin-managed search and social metadata for this category landing page. */
  seoTitle?: string;
  seoDescription?: string;
  seoImageUrl?: string;
  seoRobots?: 'index, follow' | 'noindex, nofollow';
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
  /** Optional CMS-managed photo shown on the classroom branch card. */
  imageUrl?: string;
  city?: string;
  phone?: string;
  active?: boolean;
  suspended?: boolean;
  /** Whether this active branch should be listed in the public website footer. */
  footerVisible?: boolean;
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
  /** Per-card Admin visual controls; omitted values preserve the established theme. */
  colorFrom?: string;
  colorTo?: string;
  titleColor?: string;
  audienceColor?: string;
  badgeTextColor?: string;
  titleFontSize?: number;
  audienceFontSize?: number;
  badgeFontSize?: number;
  titleFontWeight?: number;
  titleFontWeightBn?: number;
  titleFontWeightEn?: number;
  audienceFontWeightBn?: number;
  audienceFontWeightEn?: number;
  imageOpacity?: number;
  imageFit?: 'cover' | 'contain';
  textAlign?: 'left' | 'center' | 'right';
}

export interface StudyResourceItem {
  id: string;
  active?: boolean;
  order?: number;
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
  nameBn?: string;
  title: string;
  titleBn?: string;
  specialty: string;
  specialtyBn?: string;
  imageUrl: string;
  studentsCount: number;
  rating: number;
  /** Optional public-directory details maintained from Admin Website CMS. */
  bioBn?: string;
  bioEn?: string;
  qualifications?: string;
  experienceYears?: string;
  subjects?: string;
  subjectsBn?: string;
  email?: string;
  phone?: string;
  location?: string;
  /** Public directory ordering and featured mentor placement. */
  isFeatured?: boolean;
  displayOrder?: number;
  campusLabel?: string;
  demoVideoUrl?: string;
  courseIds?: string;
  active: boolean;
}

export interface OnlineFeatureCard {
  id: string;
  /** Optional Admin-uploaded image shown on the homepage benefit card. */
  imageUrl?: string;
  active?: boolean;
  order?: number;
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
  active?: boolean;
  order?: number;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  imageUrl: string;
}

export interface TestimonialItem {
  id: string;
  active?: boolean;
  quoteBn: string;
  quoteEn: string;
  nameBn: string;
  nameEn: string;
  roleBn: string;
  roleEn: string;
  imageUrl?: string;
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
  mode: 'online' | 'offline' | 'hybrid';
  status: 'present' | 'late' | 'absent' | 'excused';
  teacherId?: string;
  teacherName?: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface TeacherVerificationAuditEvent {
  id: string;
  teacherUid: string;
  actorEmail: string;
  actorRole: string;
  actionType: 'teacher_verification_submitted' | 'teacher_verification_reviewed';
  summary: string;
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
  /** Google Search Console HTML-tag verification token (content value only). */
  googleSearchConsoleVerification?: string;
  /** Verified Google Business Profile and Maps references; never used as proof of ownership. */
  googleBusinessProfileUrl?: string;
  googleMapsUrl?: string;
  schemaOrgAddressLocality?: string;
  schemaOrgAddressRegion?: string;
  schemaOrgPostalCode?: string;
  schemaOrgAddressCountry?: string;
}

export interface LandingPageSeo {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  robots?: 'index, follow' | 'noindex, nofollow';
  /** Editorial search-intent targets for Admin/Marketing planning; not emitted as meta keywords. */
  targetQueries?: string;
}

export interface UploadedFontAsset {
  id: string; name: string; url: string; format: 'woff2' | 'woff' | 'ttf' | 'otf'; addedAtIso: string;
}

export interface ThemeColorsSettings {
  /** Legacy Bengali font preset retained for existing installations. */
  bengaliFont?: 'anek' | 'noto' | 'hind' | 'tiro';
  /** Google Fonts family names selected by the sole Admin for the public website. */
  englishFontFamily?: string;
  bengaliFontFamily?: string;
  uploadedFonts?: UploadedFontAsset[];
  englishFontAssetId?: string;
  bengaliFontAssetId?: string;
  primaryAccent: string;
  /** Admin-controlled live homepage hero background palette. */
  homepageBackgroundPreset?: 'midnight' | 'aurora' | 'ocean' | 'violet' | 'custom';
  homepageBackgroundStart?: string;
  homepageBackgroundEnd?: string;
  homepageBackgroundGlow?: string;
  /** Admin dashboard reference artwork and palette, shared by web and native admin surfaces. */
  adminDashboardCampusImage?: string;
  adminDashboardHeroImage?: string;
  adminDashboardBackgroundImage?: string;
  adminDashboardOverlayOpacity?: number;
  adminDashboardPrimaryColor?: string;
  adminDashboardAccentColor?: string;
  adminDashboardAnimationsEnabled?: boolean;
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
  /** Separate Admin control for the cards directly below the homepage slider. */
  classroomLightSweepEnabled?: boolean;
  /** Shared hero/classroom card sweep presentation controls. */
  cardLightSweepSpeedSeconds?: number;
  cardLightSweepBrightness?: number;
  cardLightSweepColor?: string;
  cardLightSweepStyle?: 'soft' | 'bright' | 'line';
  /** Enables motion effects on the public special-offer announcement strip. */
  specialOfferAnimationEnabled?: boolean;
  /** Global card hover lift, scoped to homepage content cards. */
  cardHoverLiftEnabled?: boolean;
  /** Global animated border highlight for homepage cards and sections. */
  sectionBorderGlowEnabled?: boolean;
  /** Subtle scale-up on homepage card hover. */
  hoverScaleEnabled?: boolean;
  /** Shared portal glass surface opacity, clamped by the renderer to 0.18–0.82. */
  portalGlassOpacity?: number;
  /** Shared portal glass blur strength in pixels, clamped to 8–36. */
  portalGlassBlurPx?: number;
  /** Shared portal glass highlight intensity, clamped to 0–1. */
  portalGlassGlowIntensity?: number;
  /** Shared portal hover motion intensity, clamped to 0–1. */
  portalGlassMotionIntensity?: number;
  /** Enables pointer-follow lighting on devices with a fine pointer. */
  portalGlassMouseFollowEnabled?: boolean;
}

export interface MediaAssetItem {
  id: string;
  name: string;
  url: string;
  folder: string;
  addedAtIso: string;
  fileSize?: number;
  format?: string;
  dimensions?: string;
  duplicateHash?: string;
  usedIn?: string[];
  missing?: boolean;
  altText?: string;
}

export interface CustomHomepageSection {
  id: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  imageUrl?: string;
  backgroundColor: string;
  borderColor?: string;
  glowEnabled?: boolean;
  hoverLightEnabled?: boolean;
  active: boolean;
  order: number;
}

export type LandingPageKey = 'landing-class' | 'landing-ssc' | 'landing-hsc' | 'landing-english' | 'landing-skills' | 'landing-free' | 'landing-store' | 'landing-teachers';

export interface LandingPageCopy {
  titleBn?: string;
  titleEn?: string;
  descriptionBn?: string;
  descriptionEn?: string;
}

export interface NavigationMenuItem {
  id: string;
  group: 'primary' | 'class' | 'english';
  view: AppView;
  labelBn: string;
  labelEn: string;
  /** Optional Lucide icon name selected in Admin → Menu Settings. */
  icon?: string;
  /** Optional uploaded image icon, used only for dropdown/submenu entries. */
  iconUrl?: string;
  active: boolean;
  order: number;
  destinationType?: 'internal' | 'external';
  customUrl?: string;
  openInNewTab?: boolean;
}

export interface SunriseScene {
  id: string;
  name: string;
  active: boolean;
  sunSize: number;
  sunPositionX: number;
  sunRiseDistance: number;
  durationSeconds: number;
  delaySeconds: number;
  repeatMode: 'once' | 'loop';
  glowIntensity: number;
  glowColor: string;
  skyTopColor: string;
  skyBottomColor: string;
  horizonColor: string;
  horizonHeight: number;
  easing: 'ease-out' | 'ease-in-out' | 'linear';
}

export interface StorefrontSettings {
  heroBadgeBn: string;
  heroBadgeEn: string;
  heroTitleBn: string;
  heroTitleEn: string;
  heroSubtitleBn: string;
  heroSubtitleEn: string;
  heroImageUrl: string;
  showHeroBooks: boolean;
}

export type SocialPlatform = 'facebook' | 'youtube' | 'instagram' | 'tiktok' | 'whatsapp' | 'linkedin' | 'telegram' | 'x' | 'threads' | 'pinterest' | 'vimeo' | 'website';

export interface SocialLinkItem {
  id: string;
  platform: SocialPlatform;
  label: string;
  url: string;
  active: boolean;
}

export interface PhotoStoryCarouselImage {
  id: string;
  url: string;
  altBn: string;
  altEn: string;
  /** Optional editorial details for a curated Facebook/social update. */
  captionBn?: string;
  captionEn?: string;
  category?: string;
  publishedAt?: string;
  sourceUrl?: string;
  featured?: boolean;
  active: boolean;
}

export interface PhotoStoryCarouselSettings {
  enabled: boolean;
  headingBn: string;
  headingEn: string;
  images: PhotoStoryCarouselImage[];
  speedSeconds: number;
  pauseOnHover: boolean;
  fadeEdges: boolean;
}

export interface MobileAppControlSettings {
  appEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessageBn?: string;
  maintenanceMessageEn?: string;
  studentRegistrationEnabled?: boolean;
  courseCatalogEnabled?: boolean;
  liveClassesEnabled?: boolean;
  paymentsEnabled?: boolean;
  teacherPortalEnabled?: boolean;
  [key: string]: unknown;
  /** Website Admin-managed native app branding, shared through the public bootstrap settings. */
  appName?: string;
  appTaglineBn?: string;
  appTaglineEn?: string;
  primaryColor?: string;
  accentColor?: string;
  logoUrl?: string;
  launcherIconUrl?: string;
  splashEnabled?: boolean;
  splashLogoUrl?: string;
  splashTextBn?: string;
  splashTextEn?: string;
  splashBackgroundColor?: string;
}

export interface LegalPage {
  id: string;
  slug: string;
  titleBn: string;
  titleEn: string;
  contentBn: string;
  contentEn: string;
  metaTitle: string;
  metaDescription: string;
  published: boolean;
  showInFooter: boolean;
  order: number;
}

export interface HomepageSectionVisualEffectSettings {
  /** Disable all section-specific effects while preserving the global defaults for other sections. */
  enabled?: boolean;
  borderEnabled?: boolean;
  borderStyle?: 'glow' | 'gradient' | 'solid';
  borderColor?: string;
  glowColor?: string;
  borderWidth?: number;
  /** Independent border thickness in CSS pixels; zero hides that edge. */
  borderTopWidth?: number;
  borderRightWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  lightSweepEnabled?: boolean;
  sweepStyle?: 'beam' | 'soft' | 'line';
  sweepColor?: string;
  speedMs?: number;
  intensity?: number;
  direction?: 'ltr' | 'rtl';
  hoverGlowEnabled?: boolean;
  pulseEnabled?: boolean;
}

export interface VisualEffectsSettings {
  enabled: boolean;
  homepageEnabled: boolean;
  adminEnabled: boolean;
  crudEnabled: boolean;
  lightSweepEnabled: boolean;
  borderGlowEnabled: boolean;
  hoverGlowEnabled: boolean;
  pulseEnabled: boolean;
  desktopEnabled: boolean;
  mobileEnabled: boolean;
  sweepColor: string;
  borderColor: string;
  glowColor: string;
  intensity: number;
  speedMs: number;
  staggerMs: number;
  borderWidth: number;
  direction: 'ltr' | 'rtl';
  /** Granular Admin switches for independent visual-effect scopes. */
  homepageCardsEnabled?: boolean;
  homepageSectionsEnabled?: boolean;
  adminCardsEnabled?: boolean;
  crudFormsEnabled?: boolean;
  crudTablesEnabled?: boolean;
  crudButtonsEnabled?: boolean;
  crudFieldsEnabled?: boolean;
  sweepStyle?: 'beam' | 'soft' | 'line';
  borderStyle?: 'glow' | 'gradient' | 'solid';
  /** Optional independent visual-effect overrides keyed by homepage section ID. */
  homepageSectionOverrides?: Record<string, HomepageSectionVisualEffectSettings>;
}

export interface SiteSettings {
  /** Admin-managed bilingual legal and informational public pages. */
  legalPages?: LegalPage[];
  /** Optional public developer attribution managed entirely from the Admin CMS. */
  developerInfo?: {
    enabled: boolean;
    name: string;
    role?: string;
    descriptionBn?: string;
    descriptionEn?: string;
    websiteUrl?: string;
    profileUrl?: string;
  };
  /** Admin-managed border, glow and light-sweep effects for homepage and Admin CRUD. */
  visualEffects?: Partial<VisualEffectsSettings>;
  /** Native mobile app branding and runtime controls, shared with Admin. */
  appSettings?: MobileAppControlSettings;
  brandName: string;
  brandTaglineBn?: string;
  brandTaglineEn?: string;
  /** Admin-controlled website login and registration presentation. */
  authPageSettings?: {
    registrationEnabled: boolean;
    loginEnabled: boolean;
    welcomeTitleBn: string;
    welcomeTitleEn: string;
    welcomeTextBn: string;
    welcomeTextEn: string;
    backgroundColor: string;
    accentColor: string;
    promoPanelEnabled: boolean;
    promoImageUrl: string;
    promoImagePosition: 'cover' | 'contain';
    socialLogin?: { googleEnabled: boolean; facebookEnabled: boolean };
  };
  hotline: string;
  supportEmail: string;
  logoUrl?: string;
  /** Source image selected by Admin for the next Android launcher icon build. */
  mobileAppIconUrl?: string;
  /** Admin-controlled branded loading experience shared across app requests and startup. */
  loadingScreen?: {
    enabled: boolean;
    logoUrl: string;
    animation: 'orbit' | 'pulse' | 'ring';
    textBn: string;
    textEn: string;
    backgroundColor: string;
    speedMs: number;
  };
  /** Admin-managed public social profiles displayed in the website footer. */
  socialLinks?: SocialLinkItem[];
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
  /** Admin-controlled letter-by-letter rise animation for homepage hero copy. */
  heroTypographyAnimation?: {
    enabled: boolean;
    headlineEnabled: boolean;
    subheadlineEnabled: boolean;
    durationMs: number;
    staggerMs: number;
    riseDistancePx: number;
    headlineColorStart: string;
    headlineColorMiddle: string;
    headlineColorEnd: string;
    subheadlineColorStart: string;
    subheadlineColorEnd: string;
    glowColor: string;
    glowIntensity: number;
  };
  heroExploreCtaBn?: string;
  heroExploreCtaEn?: string;
  heroSliders: HeroSliderItem[];
  /** Admin-created sunrise scenes shown above the existing homepage hero slider. */
  sunriseScenes?: SunriseScene[];
  activeSunriseSceneId?: string;
  /** Admin-controlled animated star counts for the homepage hero and section backgrounds. */
  heroStarCount?: number;
  carouselSettings: CarouselSettings;
  /** Admin-controlled two-row, continuous photo story carousel below the hero. */
  photoStoryCarousel?: PhotoStoryCarouselSettings;
  /** Admin-managed Book Store hero and featured book visibility. */
  storefrontSettings?: StorefrontSettings;
  navigationMenus?: NavigationMenuItem[];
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
    enabled?: boolean;
  };
  themeColors?: ThemeColorsSettings;
  seoMeta?: SeoMetaSettings;
  /** Admin and authorized Marketing Officers can plan and approve promotional campaigns. */
  marketingCampaigns?: Array<{ id: string; title: string; platform: 'facebook' | 'instagram' | 'google' | 'website' | 'youtube' | 'other'; objective: string; content: string; startDate: string; endDate: string; requestedBudgetBdt: number; approvedBudgetBdt: number; status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'completed'; adminNote: string; createdBy: string; createdByEmail: string; updatedAt: string }>;
  securitySettings?: {
    hideAdminNavLink: boolean;
    requirePinAndOtp: boolean;
    adminContactEmail: string;
    /** Discourage casual copying; browser-delivered assets can never be made fully secret. */
    protectContextMenu?: boolean;
    blockDevToolsShortcuts?: boolean;
    /** Admin-selected private entry slug; returned only to authenticated Admin sessions. */
    customAdminPath?: string;
  };
  /** Admin-controlled verification policy. SMS remains disabled until an approved delivery route is configured. */
  verificationSettings?: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    smsRouteConfigured: boolean;
    otpExpiryMinutes: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
    resendLimitPerWindow: number;
  };
  homeSectionVisibility?: Partial<Record<'learning-path' | 'hero-slider' | 'branches' | 'catalog' | 'online' | 'offline' | 'resources' | 'exams' | 'teachers' | 'stats' | 'testimonials' | 'notices' | 'faq' | 'admission' | 'app-showcase' | 'store' | 'photoStoryCarousel' | 'footer', boolean>>;
  /** Keys explicitly changed in the Admin homepage visibility panel. */
  homeSectionVisibilityEdited?: string[];
  /** Admin-editable bilingual hero copy for each program landing page. */
  landingPageCopy?: Partial<Record<LandingPageKey, LandingPageCopy>>;
  /** Per-page search metadata for public landing pages. */
  landingPageSeo?: Partial<Record<LandingPageKey, LandingPageSeo>>;
  /** Admin-created homepage sections rendered before the footer. */
  customHomepageSections?: CustomHomepageSection[];
  /** Admin-defined display order for the existing homepage sections. */
  homeSectionOrder?: string[];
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
    testimonialsHeadingBn: string;
    testimonialsHeadingEn: string;
    testimonialsSubBn: string;
    testimonialsSubEn: string;
    noticesHeadingBn: string;
    noticesHeadingEn: string;
    statsLearnersLabelBn: string;
    statsLearnersLabelEn: string;
    statsRatingLabelBn: string;
    statsRatingLabelEn: string;
    statsSuccessLabelBn: string;
    statsSuccessLabelEn: string;
    statsCampusLabelBn: string;
    statsCampusLabelEn: string;
    storeHeadingBn: string;
    storeHeadingEn: string;
    storeSubBn: string;
    storeSubEn: string;
    storeCtaBn: string;
    storeCtaEn: string;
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

export type AppView =
  | 'home'
  | 'course-detail'
  | 'classroom'
  | 'live-classes'
  | 'my-learning'
  | 'teacher'
  | 'guardian'
  | 'branch-manager'
  | 'employee'
  | 'verify-cert'
  | 'admin'
  | 'landing-class'
  | 'landing-ssc'
  | 'landing-hsc'
  | 'landing-english'
  | 'landing-skills'
  | 'landing-free'
  | 'landing-store'
  | 'landing-teachers'
  | 'activities'
  | 'landing-category'
  | 'legal-page';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  createdAtLabel: string;
  targetRoles: UserRole[];
  targetView?: AppView;
}
