import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  ApiUser,
  AppLiveClass,
  TeacherPortalOverview,
  createManagedLiveClass,
  updateManagedLiveClass,
  toggleManagedLiveClass,
  deleteManagedLiveClass,
  getTeacherPortalOverview,
  getNativeAdminOverview,
  getNativeAdminStudentIdCards,
  createNativeAdminBatch,
  updateNativeAdminBatch,
  deleteNativeAdminBatch,
  updateNativeAdminUser,
  reviewNativeAdminPayment,
  reviewNativeAdminAdmission,
  NativeAdminOverview,
  NativeAdminCourseDraft,
  saveNativeAdminCourse,
  archiveNativeAdminCourse,
  reviewNativeAdminTeacherVerification,
  updateNativeAdminEnrollment,
  updateNativeAdminAttendance,
  updateNativeAdminPaymentNote,
  assignNativeAdminEnrollmentBatch,
  grantNativeAdminEnrollment,
  startAecClassroom,
} from './api';
import { LiveClassroomScreen } from './LiveClassroomScreen';
import { LiveKitNativeClassroomScreen } from './LiveKitNativeClassroomScreen';
import { NativeAdminManagementScreen } from './NativeAdminManagementScreen';
import { NativeAdminAssignmentsScreen } from './NativeAdminAssignmentsScreen';
import { NativeAdminExamsScreen } from './NativeAdminExamsScreen';
import { NativeAdminAppsSettingsScreen } from './NativeAdminAppsSettingsScreen';
import { NativeAdminLiveKitMonitor } from './NativeAdminLiveKitMonitor';

type Props = { token: string; user: ApiUser; onSignOut: () => Promise<void>; adminPinToken?: string; primaryColor?: string; accentColor?: string };

// Boolean helper keeps legacy Admin-only JSX type-safe while runtime access remains Teacher-only.
const isTeacherStudioRole = (role: ApiUser['role']): boolean => role === 'teacher';

export function StaffDashboardScreen({ token, user, onSignOut, adminPinToken, primaryColor = '#c45a12', accentColor = '#ff7900' }: Props) {
  const [adminOverview, setAdminOverview] = useState<NativeAdminOverview | null>(null);
  const [dashboardNow, setDashboardNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setDashboardNow(new Date()), 1000); return () => clearInterval(timer); }, []);
  const [showAppsSettings, setShowAppsSettings] = useState(false);
  const adminScrollRef = useRef<ScrollView | null>(null);
  const [adminSectionOffsets, setAdminSectionOffsets] = useState<Record<string, number>>({});
  const rememberAdminSection = (key: string) => (event: { nativeEvent: { layout: { y: number } } }) => setAdminSectionOffsets((current) => ({ ...current, [key]: event.nativeEvent.layout.y }));
  const jumpToAdminSection = (key: string) => adminScrollRef.current?.scrollTo({ y: Math.max(0, adminSectionOffsets[key] ?? 0), animated: true });
  const [studentIdCards, setStudentIdCards] = useState<Awaited<ReturnType<typeof getNativeAdminStudentIdCards>>['cards']>([]);
  const [idCardSearch, setIdCardSearch] = useState('');
  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);
  const [paymentNoteDrafts, setPaymentNoteDrafts] = useState<Record<string, string>>({});
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [savingPaymentNoteId, setSavingPaymentNoteId] = useState<string | null>(null);
  const [reviewingAdmissionId, setReviewingAdmissionId] = useState<string | null>(null);
  const [admissionAccountLookup, setAdmissionAccountLookup] = useState<Record<string, string>>({});
  const [admissionSearch, setAdmissionSearch] = useState('');
  const [admissionStatusFilter, setAdmissionStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [newBatchName, setNewBatchName] = useState('');
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseTitleBn, setCourseTitleBn] = useState('');
  const [courseSubtitle, setCourseSubtitle] = useState('');
  const [courseSubtitleBn, setCourseSubtitleBn] = useState('');
  const [courseLearningOutcomes, setCourseLearningOutcomes] = useState('');
  const [courseRequirements, setCourseRequirements] = useState('');
  const [courseTargetAudience, setCourseTargetAudience] = useState('');
  const [courseCategory, setCourseCategory] = useState('IELTS');
  const [courseLevel, setCourseLevel] = useState('Intermediate');
  const [courseInstructor, setCourseInstructor] = useState('Alomgir Hossain');
  const [coursePrice, setCoursePrice] = useState('0');
  const [courseOriginalPrice, setCourseOriginalPrice] = useState('0');
  const [courseInitialStock, setCourseInitialStock] = useState('0');
  const [courseLowStockThreshold, setCourseLowStockThreshold] = useState('5');
  const [courseDuration, setCourseDuration] = useState('12 Weeks');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseThumbnail, setCourseThumbnail] = useState('');
  const [courseSeoTitle, setCourseSeoTitle] = useState('');
  const [courseSeoDescription, setCourseSeoDescription] = useState('');
  const [coursePublished, setCoursePublished] = useState(true);
  const [savingCourse, setSavingCourse] = useState(false);
  const [newBatchCourseId, setNewBatchCourseId] = useState('');
  const [savingBatch, setSavingBatch] = useState(false);
  const [updatingBatchId, setUpdatingBatchId] = useState<string | null>(null);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [batchEditName, setBatchEditName] = useState('');
  const [batchEditStartsAt, setBatchEditStartsAt] = useState('');
  const [batchEditEndsAt, setBatchEditEndsAt] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [managedAccountSearch, setManagedAccountSearch] = useState('');
  const [updatingStudentUid, setUpdatingStudentUid] = useState<string | null>(null);
  const [editingStudentUid, setEditingStudentUid] = useState<string | null>(null);
  const [studentEditName, setStudentEditName] = useState('');
  const [studentEditPhone, setStudentEditPhone] = useState('');
  const [savingStudentProfile, setSavingStudentProfile] = useState(false);
  const [teacherReviewUid, setTeacherReviewUid] = useState<string | null>(null);
  const [teacherReviewNote, setTeacherReviewNote] = useState('');
  const [reviewingTeacherUid, setReviewingTeacherUid] = useState<string | null>(null);
  const [enrollmentSearch, setEnrollmentSearch] = useState('');
  const [updatingEnrollmentId, setUpdatingEnrollmentId] = useState<string | null>(null);
  const [updatingAttendanceId, setUpdatingAttendanceId] = useState<string | null>(null);
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'all' | 'present' | 'late' | 'absent'>('all');
  const [grantStudentLookup, setGrantStudentLookup] = useState('');
  const [grantCourseId, setGrantCourseId] = useState('');
  const [grantingEnrollment, setGrantingEnrollment] = useState(false);
  const [overview, setOverview] = useState<TeacherPortalOverview | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [classTitle, setClassTitle] = useState('');
  const [scheduledAtInput, setScheduledAtInput] = useState(() => {
    const date = new Date(Date.now() + 15 * 60 * 1000);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  });
  const [durationInput, setDurationInput] = useState('60');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editingClassTitle, setEditingClassTitle] = useState('');
  const [editingScheduledAt, setEditingScheduledAt] = useState('');
  const [editingDuration, setEditingDuration] = useState('60');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [activeRoom, setActiveRoom] = useState<AppLiveClass | null>(null);
  const adminDashboardSettings = (adminOverview?.settings as { appSettings?: { dashboardBackgroundImage?: string; dashboardPrimaryColor?: string; dashboardAccentColor?: string; dashboardOverlayOpacity?: number; dashboardAnimationsEnabled?: boolean }; themeColors?: { adminDashboardBackgroundImage?: string; adminDashboardOverlayOpacity?: number; adminDashboardPrimaryColor?: string; adminDashboardAccentColor?: string; adminDashboardAnimationsEnabled?: boolean } } | undefined);
  const sharedDashboardTheme = adminDashboardSettings?.themeColors;
  const legacyDashboardSettings = adminDashboardSettings?.appSettings;
  const adminDashboardImage = sharedDashboardTheme?.adminDashboardBackgroundImage || legacyDashboardSettings?.dashboardBackgroundImage;
  const savedDashboardPrimary = sharedDashboardTheme?.adminDashboardPrimaryColor || legacyDashboardSettings?.dashboardPrimaryColor;
  const savedDashboardAccent = sharedDashboardTheme?.adminDashboardAccentColor || legacyDashboardSettings?.dashboardAccentColor;
  const dashboardPrimaryColor = /^#[0-9a-fA-F]{6}$/.test(savedDashboardPrimary || '') ? savedDashboardPrimary! : '#f97316';
  const dashboardAccentColor = /^#[0-9a-fA-F]{6}$/.test(savedDashboardAccent || '') ? savedDashboardAccent! : '#168bff';
  const dashboardImageOpacity = sharedDashboardTheme?.adminDashboardOverlayOpacity !== undefined
    ? Math.min(0.8, Math.max(0, 1 - sharedDashboardTheme.adminDashboardOverlayOpacity))
    : Math.min(0.8, Math.max(0, (legacyDashboardSettings?.dashboardOverlayOpacity ?? 22) / 100));
  const dashboardAnimationsEnabled = (sharedDashboardTheme?.adminDashboardAnimationsEnabled ?? legacyDashboardSettings?.dashboardAnimationsEnabled) !== false;

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getTeacherPortalOverview(token);
      setOverview(result);
      if (user.role === 'admin' && adminPinToken) {
        const [adminResult, cardResult] = await Promise.all([
          getNativeAdminOverview(token, adminPinToken),
          getNativeAdminStudentIdCards(token, adminPinToken),
        ]);
        setAdminOverview(adminResult);
        setStudentIdCards(cardResult.cards);
      } else {
        setAdminOverview(null);
        setStudentIdCards([]);
      }
      setSelectedCourseId((current) => current || result.courses[0]?.id || '');
      const firstBatch = result.batches.find((batch) => batch.courseId === (selectedCourseId || result.courses[0]?.id) && batch.active);
      if (!selectedBatchId && firstBatch) setSelectedBatchId(firstBatch.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Teacher/Admin dashboard could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [token, adminPinToken, user.role]);

  const activeBatches = useMemo(
    () => (overview?.batches || []).filter((batch) => batch.courseId === selectedCourseId && batch.active),
    [overview?.batches, selectedCourseId]
  );

  useEffect(() => {
    if (!activeBatches.some((batch) => batch.id === selectedBatchId)) setSelectedBatchId(activeBatches[0]?.id || '');
  }, [activeBatches, selectedBatchId]);

  const scheduleClass = async () => {
    if (!classTitle.trim() || !selectedCourseId || !selectedBatchId) {
      setError('ক্লাসের নাম, কোর্স ও ব্যাচ নির্বাচন করুন।');
      return;
    }
    const scheduledDate = new Date(scheduledAtInput);
    const durationMinutes = Number(durationInput);
    if (!scheduledAtInput || Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      setError('ক্লাসের শুরুর সময় ভবিষ্যতের একটি বৈধ তারিখ ও সময় দিন।');
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
      setError('ক্লাসের সময় ১৫ থেকে ২৪০ মিনিটের মধ্যে দিন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createManagedLiveClass(token, {
        title: classTitle.trim(),
        courseId: selectedCourseId,
        batchId: selectedBatchId,
        classMode: 'p2p',
        track: 'AEC Online',
        branchName: 'Online',
        scheduledAtLabel: scheduledDate.toLocaleString(),
        scheduledIso: scheduledDate.toISOString(),
        durationMinutes,
        seatsTotal: 6,
      });
      setClassTitle('');
      setScheduledAtInput(() => {
        const next = new Date(Date.now() + 15 * 60 * 1000);
        const pad = (value: number) => String(value).padStart(2, '0');
        return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লাইভ ক্লাস তৈরি করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const saveClassTitle = async (liveClass: AppLiveClass) => {
    const title = editingClassTitle.trim();
    if (!title) {
      setError('ক্লাসের নাম লিখুন।');
      return;
    }
    const scheduledDate = new Date(editingScheduledAt);
    const durationMinutes = Number(editingDuration);
    if (!editingScheduledAt || Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      setError('ক্লাসের শুরুর সময় ভবিষ্যতের একটি বৈধ তারিখ ও সময় দিন।');
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
      setError('ক্লাসের সময় ১৫ থেকে ২৪০ মিনিটের মধ্যে দিন।');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateManagedLiveClass(token, liveClass.id, { title, scheduledAtLabel: scheduledDate.toLocaleString(), scheduledIso: scheduledDate.toISOString(), durationMinutes });
      setEditingClassId(null);
      setEditingClassTitle('');
      setEditingScheduledAt('');
      setEditingDuration('60');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাসের তথ্য আপডেট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const toggleClass = async (liveClass: AppLiveClass) => {
    setSaving(true);
    setError('');
    try {
      await toggleManagedLiveClass(token, liveClass.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাসের status পরিবর্তন করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteClass = (liveClass: AppLiveClass) => {
    if (liveClass.active) {
      setError('মুছে ফেলার আগে লাইভ ক্লাসটি Deactivate করুন।');
      return;
    }
    Alert.alert(
      'লাইভ ক্লাস মুছে ফেলবেন?',
      'শুধু কোনো বুকিং বা অংশগ্রহণকারীর ইতিহাস নেই—এমন Deactivated ক্লাস মুছে ফেলা যাবে।',
      [
        { text: 'বাতিল', style: 'cancel' },
        {
          text: 'মুছে ফেলুন',
          style: 'destructive',
          onPress: () => { void (async () => {
            setSaving(true);
            setError('');
            try {
              await deleteManagedLiveClass(token, liveClass.id);
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'লাইভ ক্লাস মুছে ফেলা যায়নি।');
            } finally {
              setSaving(false);
            }
          })(); },
        },
      ]
    );
  };

  const enterClass = async (liveClass: AppLiveClass, mode?: 'p2p' | 'livekit') => {
    setError('');
    try {
      const selectedMode = mode || (liveClass.classMode === 'livekit' ? 'livekit' : 'p2p');
      if (liveClass.classMode === 'p2p' || liveClass.classMode === 'livekit') {
        await startAecClassroom(token, liveClass.id, selectedMode);
        setActiveRoom({ ...liveClass, classMode: selectedMode });
      } else if (liveClass.meetingLink) {
        await Linking.openURL(liveClass.meetingLink);
      } else {
        setError('এই ক্লাসের মিটিং লিংক দেওয়া হয়নি।');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাস শুরু করা যায়নি।');
    }
  };

  const reviewPayment = (paymentId: string, status: 'verified' | 'rejected') => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('Payment review করতে Admin PIN আবার যাচাই করুন।');
      return;
    }
    const isVerify = status === 'verified';
    Alert.alert(
      isVerify ? 'পেমেন্ট অনুমোদন করবেন?' : 'পেমেন্ট বাতিল করবেন?',
      isVerify
        ? 'লেনদেনটি Verified হলে সংশ্লিষ্ট কোর্সে শিক্ষার্থীর ভর্তি সক্রিয় হবে।'
        : 'লেনদেনটি Rejected হবে এবং সংশ্লিষ্ট pending enrollment স্থগিত হবে।',
      [
        { text: 'বাতিল', style: 'cancel' },
        {
          text: isVerify ? 'অনুমোদন' : 'বাতিল নিশ্চিত করুন',
          style: isVerify ? 'default' : 'destructive',
          onPress: () => { void (async () => {
            setReviewingPaymentId(paymentId);
            setError('');
            try {
              await reviewNativeAdminPayment(
                token,
                adminPinToken,
                paymentId,
                status,
                isVerify ? 'Verified from AEC mobile Admin Studio' : 'Rejected from AEC mobile Admin Studio',
              );
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'পেমেন্ট যাচাই করা যায়নি।');
            } finally {
              setReviewingPaymentId(null);
            }
          })(); },
        },
      ],
    );
  };

  const savePaymentNote = async (paymentId: string, currentNote: string) => {
    if (!adminPinToken || user.role !== 'admin') { setError('পেমেন্ট নোট সংরক্ষণ করতে Admin PIN যাচাই করুন।'); return; }
    setSavingPaymentNoteId(paymentId); setError('');
    try { await updateNativeAdminPaymentNote(token, adminPinToken, paymentId, paymentNoteDrafts[paymentId] ?? currentNote); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'পেমেন্ট নোট সংরক্ষণ করা যায়নি।'); }
    finally { setSavingPaymentNoteId(null); }
  };

  const reviewAdmission = (applicationId: string, status: 'approved' | 'rejected', accountLookup: string) => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('Admission review করতে Admin PIN আবার যাচাই করুন।');
      return;
    }
    const isApprove = status === 'approved';
    Alert.alert(
      isApprove ? 'ভর্তি অনুমোদন করবেন?' : 'ভর্তি আবেদন বাতিল করবেন?',
      isApprove
        ? `আগে থেকে তৈরি Student account-এর email, phone বা User ID দিন। ${accountLookup.trim() ? `নির্বাচিত অ্যাকাউন্ট: ${accountLookup.trim()}` : 'অ্যাকাউন্টের তথ্য না দিলে অনুমোদন ব্যর্থ হবে।'} মিল পাওয়া গেলে নির্বাচিত কোর্সে Active Enrollment তৈরি হবে।`
        : 'আবেদনটি Rejected হিসেবে সংরক্ষণ করা হবে।',
      [
        { text: 'বাতিল', style: 'cancel' },
        {
          text: isApprove ? 'অনুমোদন' : 'Reject',
          style: isApprove ? 'default' : 'destructive',
          onPress: () => { void (async () => {
            setReviewingAdmissionId(applicationId);
            setError('');
            try {
              await reviewNativeAdminAdmission(
                token,
                adminPinToken,
                applicationId,
                status,
                isApprove ? 'Approved from AEC mobile Admin Studio' : 'Rejected from AEC mobile Admin Studio',
                accountLookup.trim() || undefined,
              );
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'ভর্তি আবেদন যাচাই করা যায়নি।');
            } finally {
              setReviewingAdmissionId(null);
            }
          })(); },
        },
      ],
    );
  };

  const toggleStudentAccess = async (uid: string, active: boolean) => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('শিক্ষার্থীর অ্যাকাউন্ট পরিবর্তন করতে Admin PIN যাচাই করুন।');
      return;
    }
    const action = active ? 'নিষ্ক্রিয়' : 'সক্রিয়';
    Alert.alert(
      `শিক্ষার্থী অ্যাকাউন্ট ${action} করবেন?`,
      active
        ? 'অ্যাকাউন্ট নিষ্ক্রিয় হলে শিক্ষার্থী নতুন করে লগইন করতে পারবে না।'
        : 'অ্যাকাউন্ট আবার সক্রিয় হবে এবং শিক্ষার্থী লগইন করতে পারবে।',
      [
        { text: 'ফিরে যান', style: 'cancel' },
        {
          text: action,
          style: active ? 'destructive' : 'default',
          onPress: () => { void (async () => {
            setUpdatingStudentUid(uid);
            setError('');
            try {
              await updateNativeAdminUser(token, adminPinToken, uid, { active: !active });
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'শিক্ষার্থীর অ্যাকাউন্ট আপডেট করা যায়নি।');
            } finally {
              setUpdatingStudentUid(null);
            }
          })(); },
        },
      ],
    );
  };

  const resetCourseEditor = () => {
    setEditingCourseId(null);
    setCourseTitle('');
    setCourseTitleBn('');
    setCourseSubtitle('');
    setCourseSubtitleBn('');
    setCourseLearningOutcomes('');
    setCourseRequirements('');
    setCourseTargetAudience('');
    setCourseCategory('IELTS');
    setCourseLevel('Intermediate');
    setCourseInstructor('Alomgir Hossain');
    setCoursePrice('0');
    setCourseOriginalPrice('0');
    setCourseInitialStock('0');
    setCourseLowStockThreshold('5');
    setCourseDuration('12 Weeks');
    setCourseDescription('');
    setCourseThumbnail('');
    setCourseSeoTitle('');
    setCourseSeoDescription('');
    setCoursePublished(true);
  };

  const editCourse = (course: NativeAdminOverview['courses'][number]) => {
    setEditingCourseId(course.id);
    setCourseTitle(course.title || '');
    setCourseTitleBn(course.titleBn || '');
    setCourseSubtitle(course.subtitle || '');
    setCourseSubtitleBn(course.subtitleBn || '');
    setCourseLearningOutcomes((course.learningOutcomes || []).join('\n'));
    setCourseRequirements((course.requirements || []).join('\n'));
    setCourseTargetAudience((course.targetAudience || []).join('\n'));
    setCourseCategory(course.category || 'IELTS');
    setCourseLevel(course.level || 'Intermediate');
    setCourseInstructor(course.instructorName || 'Alomgir Hossain');
    setCoursePrice(String(course.priceBdt ?? course.price ?? 0));
    setCourseOriginalPrice(String(course.originalPriceBdt ?? 0));
    setCourseInitialStock(String(course.stockQuantity ?? 0));
    setCourseLowStockThreshold(String(course.lowStockThreshold ?? 5));
    setCourseDuration(course.durationLabel || '12 Weeks');
    setCourseDescription(course.description || '');
    setCourseThumbnail(course.thumbnailUrl || course.imageUrl || '');
    setCourseSeoTitle(course.seoTitle || '');
    setCourseSeoDescription(course.seoDescription || '');
    setCoursePublished(course.published !== false);
  };

  const saveCourse = async () => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('কোর্স সংরক্ষণ করতে Admin PIN যাচাই করুন।');
      return;
    }
    const title = courseTitle.trim();
    const price = Number(coursePrice);
    const originalPrice = Number(courseOriginalPrice);
    if (title.length < 3 || title.length > 191) {
      setError('কোর্সের নাম কমপক্ষে ৩ অক্ষরের হতে হবে।');
      return;
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(originalPrice) || originalPrice < 0) {
      setError('কোর্সের মূল্য সঠিকভাবে লিখুন।');
      return;
    }
    const draft: NativeAdminCourseDraft = {
      ...(editingCourseId ? { id: editingCourseId } : {}),
      title,
      titleBn: courseTitleBn.trim(),
      subtitle: courseSubtitle.trim(),
      subtitleBn: courseSubtitleBn.trim(),
      description: courseDescription.trim(),
      learningOutcomes: courseLearningOutcomes.split('\n').map((item) => item.trim()).filter(Boolean),
      requirements: courseRequirements.split('\n').map((item) => item.trim()).filter(Boolean),
      targetAudience: courseTargetAudience.split('\n').map((item) => item.trim()).filter(Boolean),
      category: courseCategory.trim() || 'IELTS',
      level: courseLevel.trim() || 'Intermediate',
      instructorName: courseInstructor.trim() || 'Alomgir Hossain',
      priceBdt: Math.round(price),
      originalPriceBdt: Math.round(originalPrice),
      ...( ['Book Store', 'Apparel & T-Shirts', 'Stationery', 'Accessories', 'Other Store Products'].includes(courseCategory.trim()) ? { stockQuantity: Math.max(0, Math.floor(Number(courseInitialStock) || 0)), lowStockThreshold: Math.max(0, Math.floor(Number(courseLowStockThreshold) || 0)) } : {} ),
      durationLabel: courseDuration.trim() || '12 Weeks',
      thumbnailUrl: courseThumbnail.trim(),
      seoTitle: courseSeoTitle.trim(),
      seoDescription: courseSeoDescription.trim(),
      published: coursePublished,
      trashed: false,
    };
    setSavingCourse(true);
    setError('');
    try {
      await saveNativeAdminCourse(token, adminPinToken, draft);
      resetCourseEditor();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কোর্স সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingCourse(false);
    }
  };

  const confirmArchiveCourse = (courseId: string, courseTitleLabel: string) => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('কোর্স আর্কাইভ করতে Admin PIN যাচাই করুন।');
      return;
    }
    Alert.alert(
      'কোর্স আর্কাইভ করবেন?',
      `“${courseTitleLabel}” কোর্সটি প্রকাশনা থেকে সরিয়ে Trash-এ পাঠানো হবে। বিদ্যমান ভর্তি ও শিক্ষার্থীর রেকর্ড মুছে যাবে না।`,
      [
        { text: 'বাতিল', style: 'cancel' },
        {
          text: 'আর্কাইভ',
          style: 'destructive',
          onPress: () => { void (async () => {
            setSavingCourse(true);
            setError('');
            try {
              await archiveNativeAdminCourse(token, adminPinToken, courseId);
              if (editingCourseId === courseId) resetCourseEditor();
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'কোর্স আর্কাইভ করা যায়নি।');
            } finally {
              setSavingCourse(false);
            }
          })(); },
        },
      ],
    );
  };

  const restoreCourseToDraft = (course: NativeAdminOverview['courses'][number]) => {
    if (!adminPinToken || user.role !== 'admin') { setError('কোর্স Restore করতে Admin PIN যাচাই করুন।'); return; }
    Alert.alert(
      'Trash থেকে ফিরিয়ে আনবেন?',
      'কোর্সটি Draft হিসেবে ফিরবে। প্রকাশ করার আগে Course details যাচাই করুন।',
      [
        { text: 'বাতিল', style: 'cancel' },
        { text: 'Restore as Draft', onPress: () => { void (async () => {
          setSavingCourse(true); setError('');
          try {
            await saveNativeAdminCourse(token, adminPinToken, {
              id: course.id, title: course.title, titleBn: course.titleBn || '',
              subtitle: course.subtitle || '', subtitleBn: course.subtitleBn || '',
              description: course.description || '',
              learningOutcomes: course.learningOutcomes || [], requirements: course.requirements || [],
              targetAudience: course.targetAudience || [], seoTitle: course.seoTitle || '',
              seoDescription: course.seoDescription || '', category: course.category || 'IELTS',
              level: course.level || 'Intermediate', instructorName: course.instructorName || 'Alomgir Hossain',
              priceBdt: Number(course.priceBdt ?? course.price ?? 0), originalPriceBdt: Number(course.originalPriceBdt ?? 0),
              stockQuantity: course.stockQuantity === null || typeof course.stockQuantity === 'number' ? course.stockQuantity : null, lowStockThreshold: Number(course.lowStockThreshold ?? 5),
              durationLabel: course.durationLabel || '12 Weeks', thumbnailUrl: course.thumbnailUrl || course.imageUrl || '',
              published: false, trashed: false,
            });
            await load();
            Alert.alert('Restore সম্পন্ন', 'কোর্সটি Draft হিসেবে ফিরেছে।');
          } catch (err) { setError(err instanceof Error ? err.message : 'কোর্স Restore করা যায়নি।'); }
          finally { setSavingCourse(false); }
        })(); } },
      ],
    );
  };

  const grantEnrollment = async () => {
    if (!adminPinToken || user.role !== 'admin') { setError('ভর্তি দিতে Admin PIN যাচাই করুন।'); return; }
    const lookup = grantStudentLookup.trim();
    if (!lookup || !grantCourseId) { setError('শিক্ষার্থীর Email/User ID এবং একটি কোর্স নির্বাচন করুন।'); return; }
    setGrantingEnrollment(true); setError('');
    try { await grantNativeAdminEnrollment(token, adminPinToken, lookup, grantCourseId); setGrantStudentLookup(''); await load(); Alert.alert('ভর্তি সম্পন্ন', 'শিক্ষার্থীকে নির্বাচিত কোর্সে অ্যাক্সেস দেওয়া হয়েছে।'); }
    catch (err) { setError(err instanceof Error ? err.message : 'শিক্ষার্থীকে কোর্সে ভর্তি করা যায়নি।'); }
    finally { setGrantingEnrollment(false); }
  };
  const updateEnrollmentStatus = (enrollmentId: string, status: 'active' | 'suspended' | 'completed') => {
    if (!adminPinToken || user.role !== 'admin') { setError('ভর্তি ব্যবস্থাপনায় Admin PIN যাচাই করুন।'); return; }
    const labels = { active: 'সক্রিয়', suspended: 'স্থগিত', completed: 'সম্পন্ন' };
    Alert.alert('ভর্তির অবস্থা পরিবর্তন করবেন?', 'নতুন অবস্থা: ' + labels[status], [
      { text: 'বাতিল', style: 'cancel' },
      { text: 'নিশ্চিত করুন', onPress: () => { void (async () => {
        setUpdatingEnrollmentId(enrollmentId); setError('');
        try { await updateNativeAdminEnrollment(token, adminPinToken, enrollmentId, status); await load(); }
        catch (err) { setError(err instanceof Error ? err.message : 'ভর্তির অবস্থা পরিবর্তন করা যায়নি।'); }
        finally { setUpdatingEnrollmentId(null); }
      })(); } },
    ]);
  };
  const assignEnrollmentBatch = async (enrollmentId: string, batchId: string | null) => {
    if (!adminPinToken || user.role !== 'admin') { setError('Batch assignment করতে Admin PIN যাচাই করুন।'); return; }
    setUpdatingEnrollmentId(enrollmentId); setError('');
    try { await assignNativeAdminEnrollmentBatch(token, adminPinToken, enrollmentId, batchId); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'ভর্তির Batch পরিবর্তন করা যায়নি।'); }
    finally { setUpdatingEnrollmentId(null); }
  };

  const correctAttendance = async (record: NonNullable<TeacherPortalOverview['attendance']>[number], status: 'present' | 'late' | 'absent') => {
    if (!adminPinToken || user.role !== 'admin') { setError('উপস্থিতি সংশোধন করতে Admin PIN যাচাই করুন।'); return; }
    const labels = { present: 'উপস্থিত', late: 'বিলম্বে', absent: 'অনুপস্থিত' };
    Alert.alert('উপস্থিতির তথ্য সংশোধন করবেন?', `${record.studentName || 'শিক্ষার্থী'} · ${record.sessionDate} · ${labels[status]}`, [
      { text: 'বাতিল', style: 'cancel' },
      { text: 'নিশ্চিত করুন', onPress: () => { void (async () => {
        setUpdatingAttendanceId(record.id); setError('');
        try {
          await updateNativeAdminAttendance(token, adminPinToken, record.id, {
            sessionDate: String(record.sessionDate).slice(0, 10),
            mode: record.mode,
            status,
          });
          await load();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'উপস্থিতির তথ্য সংশোধন করা যায়নি।');
        } finally {
          setUpdatingAttendanceId(null);
        }
      })(); } },
    ]);
  };

  const reviewTeacherVerification = async (uid: string, status: 'approved' | 'rejected') => {
    if (!adminPinToken || user.role !== 'admin') { setError('শিক্ষক যাচাই করতে Admin PIN যাচাই করুন।'); return; }
    const note = teacherReviewNote.trim();
    if (status === 'rejected' && !note) { setError('প্রত্যাখ্যানের কারণ লিখুন।'); setTeacherReviewUid(uid); return; }
    Alert.alert(status === 'approved' ? 'শিক্ষককে যাচাই অনুমোদন করবেন?' : 'শিক্ষকের যাচাই প্রত্যাখ্যান করবেন?', status === 'approved' ? 'শিক্ষকের জমা দেওয়া নথি যাচাই করে অনুমোদন নিশ্চিত করুন।' : 'প্রত্যাখ্যানের কারণ: ' + note, [
      { text: 'বাতিল', style: 'cancel' },
      { text: status === 'approved' ? 'অনুমোদন' : 'প্রত্যাখ্যান', style: status === 'rejected' ? 'destructive' : 'default', onPress: () => { void (async () => {
        setReviewingTeacherUid(uid); setError('');
        try { await reviewNativeAdminTeacherVerification(token, adminPinToken, uid, status, note); setTeacherReviewUid(null); setTeacherReviewNote(''); await load(); }
        catch (err) { setError(err instanceof Error ? err.message : 'শিক্ষক যাচাই আপডেট করা যায়নি।'); }
        finally { setReviewingTeacherUid(null); }
      })(); } },
    ]);
  };
  const beginStudentEdit = (student: NativeAdminOverview['users'][number]) => {
    setEditingStudentUid(student.uid);
    setStudentEditName(student.displayName || '');
    setStudentEditPhone(student.phone || '');
  };

  const saveStudentProfile = async () => {
    if (!adminPinToken || !editingStudentUid) {
      setError('শিক্ষার্থীর তথ্য পরিবর্তন করতে Admin PIN যাচাই করুন।');
      return;
    }
    if (studentEditName.trim().length < 2) {
      setError('শিক্ষার্থীর নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return;
    }
    setSavingStudentProfile(true);
    setError('');
    try {
      await updateNativeAdminUser(token, adminPinToken, editingStudentUid, {
        displayName: studentEditName.trim(),
        phone: studentEditPhone.trim(),
      });
      setEditingStudentUid(null);
      setStudentEditName('');
      setStudentEditPhone('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'শিক্ষার্থীর তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingStudentProfile(false);
    }
  };

  const createBatch = async () => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('ব্যাচ তৈরি করতে Admin PIN যাচাই করুন।');
      return;
    }
    const courseId = newBatchCourseId || adminOverview?.courses[0]?.id || '';
    if (!courseId || newBatchName.trim().length < 2) {
      setError('একটি কোর্স নির্বাচন করে কমপক্ষে ২ অক্ষরের ব্যাচের নাম লিখুন।');
      return;
    }
    setSavingBatch(true);
    setError('');
    try {
      await createNativeAdminBatch(token, adminPinToken, courseId, newBatchName.trim());
      setNewBatchName('');
      setNewBatchCourseId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ব্যাচ তৈরি করা যায়নি।');
    } finally {
      setSavingBatch(false);
    }
  };

  const toggleBatch = async (batchId: string, active: boolean) => {
    if (!adminPinToken || user.role !== 'admin') {
      setError('ব্যাচের অবস্থা পরিবর্তন করতে Admin PIN যাচাই করুন।');
      return;
    }
    setUpdatingBatchId(batchId);
    setError('');
    try {
      await updateNativeAdminBatch(token, adminPinToken, batchId, { active: !active });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ব্যাচ আপডেট করা যায়নি।');
    } finally {
      setUpdatingBatchId(null);
    }
  };

  const confirmDeleteBatch = (batchId: string, batchName: string) => {
    if (!adminPinToken || user.role !== 'admin') { setError('Batch মুছতে Admin PIN যাচাই করুন।'); return; }
    Alert.alert(
      'Batch মুছে ফেলবেন?',
      `“${batchName}” ব্যাচে ভর্তি, lesson বা scheduled live class থাকলে server deletion আটকে দেবে।`,
      [
        { text: 'বাতিল', style: 'cancel' },
        { text: 'মুছে ফেলুন', style: 'destructive', onPress: () => {
          void (async () => {
            setUpdatingBatchId(batchId);
            setError('');
            try { await deleteNativeAdminBatch(token, adminPinToken, batchId); await load(); }
            catch (err) { setError(err instanceof Error ? err.message : 'Batch মুছে ফেলা যায়নি।'); }
            finally { setUpdatingBatchId(null); }
          })();
        } },
      ],
    );
  };

  const saveBatchDetails = async (batchId: string) => {
    if (!adminPinToken || user.role !== 'admin') { setError('Batch সম্পাদনা করতে Admin PIN যাচাই করুন।'); return; }
    if (batchEditName.trim().length < 2) { setError('Batch name কমপক্ষে ২ অক্ষরের হতে হবে।'); return; }
    setUpdatingBatchId(batchId); setError('');
    try { await updateNativeAdminBatch(token, adminPinToken, batchId, { name: batchEditName.trim(), startsAt: batchEditStartsAt.trim(), endsAt: batchEditEndsAt.trim() }); setEditingBatchId(null); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Batch details সংরক্ষণ করা যায়নি।'); }
    finally { setUpdatingBatchId(null); }
  };

  const logout = async () => {
    setSigningOut(true);
    try { await onSignOut(); } catch (err) { setError(err instanceof Error ? err.message : 'লগআউট করা যায়নি।'); } finally { setSigningOut(false); }
  };

  // The native Staff Studio is Teacher-only. All Admin management belongs to Website Admin.
  if (!isTeacherStudioRole(user.role)) {
    return (
      <View style={{ flex: 1, backgroundColor: '#07132f', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '900', textAlign: 'center' }}>এই Studio শুধুমাত্র শিক্ষকদের জন্য। Admin পরিচালনা Website Admin থেকে করুন।</Text>
        <Pressable onPress={() => void logout()} disabled={signingOut} style={{ marginTop: 18, backgroundColor: '#f97316', padding: 13, borderRadius: 12, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900' }}>লগআউট</Text>
        </Pressable>
      </View>
    );
  }

  if (activeRoom) {
    const onClose = () => { setActiveRoom(null); void load(); };
    if (activeRoom.classMode === 'livekit') {
      return <LiveKitNativeClassroomScreen token={token} liveClass={activeRoom} userRole={user.role} canEnd primaryColor={primaryColor} accentColor={accentColor} onClose={onClose} />;
    }
    return <LiveClassroomScreen token={token} liveClass={activeRoom} canEnd primaryColor={primaryColor} accentColor={accentColor} onClose={onClose} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#07132f' }}>
      {user.role === 'admin' && adminDashboardImage ? <Image source={{ uri: adminDashboardImage.startsWith('http') ? adminDashboardImage : 'https://alomsenglishcenter.com' + (adminDashboardImage.startsWith('/') ? adminDashboardImage : '/' + adminDashboardImage) }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: dashboardImageOpacity }} /> : null}
      <View style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16, backgroundColor: user.role === 'admin' ? 'rgba(4,14,38,0.96)' : '#ffffff', borderBottomWidth: 1, borderBottomColor: user.role === 'admin' ? dashboardPrimaryColor + '88' : '#ffead8', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#ff9a3d', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{user.role === 'admin' ? 'AEC ADMIN STUDIO' : 'AEC TEACHER STUDIO'}</Text>
          <Text style={{ color: user.role === 'admin' ? '#f8fafc' : '#1f2937', fontSize: 19, fontWeight: '900', marginTop: 4 }}>{user.displayName || 'Welcome'}</Text>
          <Text style={{ color: user.role === 'admin' ? '#cbd5e1' : '#475569', fontSize: 11, marginTop: 3 }}>{user.email}</Text>
        </View>
        <Pressable onPress={() => void logout()} disabled={signingOut} style={{ paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: user.role === 'admin' ? '#f97316' : '#7f2e16', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
          <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{signingOut ? '...' : 'লগআউট'}</Text>
        </Pressable>
      </View>

      <ScrollView ref={adminScrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 16 }}>
        {user.role === 'admin' && adminOverview && (
          <View style={{ gap: 13 }}>
            <View style={{ borderRadius: 22, padding: 17, overflow: 'hidden', backgroundColor: 'rgba(4,15,43,0.96)', borderWidth: 1, borderColor: dashboardAccentColor + '88', shadowColor: dashboardAccentColor, shadowOpacity: dashboardAnimationsEnabled ? 0.28 : 0, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 9 }}>
              <View style={{ position: 'absolute', top: -48, right: -28, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(22,139,255,0.13)' }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#93c5fd', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 }}>WELCOME BACK,</Text>
                  <Text style={{ color: '#ffffff', fontSize: 23, fontWeight: '900', marginTop: 5 }}>Super Admin!</Text>
                  <Text style={{ color: '#cbd5e1', fontSize: 11, marginTop: 5 }}>Manage your English Center with excellence.</Text>
                </View>
                <View style={{ borderRadius: 15, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: 'rgba(30,64,120,0.68)', borderWidth: 1, borderColor: 'rgba(147,197,253,0.45)', alignItems: 'flex-end' }}>
                  <Text style={{ color: '#bfdbfe', fontSize: 9, fontWeight: '800' }}>{dashboardNow.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                  <Text style={{ color: '#ffffff', fontSize: 19, fontWeight: '900', marginTop: 5, fontVariant: ['tabular-nums'] }}>{dashboardNow.toLocaleTimeString('en-US')}</Text>
                  <Text style={{ color: '#4ade80', fontSize: 9, fontWeight: '900', marginTop: 3 }}>● LIVE ONLINE</Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
              {[
                { label: 'Total Students', value: adminOverview.analytics.studentCount.toLocaleString(), change: 'STUDENT ACCOUNTS', icon: '♟', colors: [dashboardAccentColor, '#087bff'] },
                { label: 'Total Courses', value: adminOverview.analytics.publishedCoursesCount.toLocaleString(), change: 'PUBLISHED COURSES', icon: '▤', colors: ['#047448', '#08b981'] },
                { label: 'Total Teachers', value: adminOverview.analytics.teacherCount.toLocaleString(), change: 'TEACHER ACCOUNTS', icon: '♙', colors: ['#5b21b6', '#9333ea'] },
                { label: 'Total Revenue', value: '৳' + adminOverview.analytics.verifiedRevenueBdt.toLocaleString(), change: 'VERIFIED PAYMENTS', icon: '৳', colors: [dashboardPrimaryColor, '#f97316'] },
              ].map((item) => (
                <View key={item.label} style={{ width: '48.5%', flexGrow: 1, minHeight: 112, borderRadius: 17, padding: 12, backgroundColor: item.colors[0], borderWidth: 1, borderColor: item.colors[1] + '88', overflow: 'hidden', shadowColor: item.colors[1], shadowOpacity: dashboardAnimationsEnabled ? 0.3 : 0, shadowRadius: 12, elevation: 5 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ width: 35, height: 35, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#ffffff', fontSize: 20, fontWeight: '900' }}>{item.icon}</Text>
                    </View>
                    <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 9, fontWeight: '900' }}>↗</Text>
                  </View>
                  <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '900', marginTop: 8 }} numberOfLines={1}>{item.value}</Text>
                  <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800', marginTop: 1 }}>{item.label}</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 8, fontWeight: '800', marginTop: 4, letterSpacing: 0.7 }}>{item.change}</Text>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <View style={{ flex: 1, minWidth: '48%', borderRadius: 18, padding: 14, backgroundColor: 'rgba(5,18,48,0.97)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.78)', shadowColor: '#0ea5e9', shadowOpacity: dashboardAnimationsEnabled ? (dashboardNow.getSeconds() % 2 ? 0.42 : 0.22) : 0, shadowRadius: 19, shadowOffset: { width: 0, height: 0 }, elevation: 8 }}>
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '900' }}>Analytics Overview</Text>
                <Text style={{ color: '#93c5fd', fontSize: 9, marginTop: 3 }}>LIVE LMS PERFORMANCE</Text>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 94, gap: 7, marginTop: 12 }}>
                  {[
                    { label: 'Students', value: adminOverview.analytics.studentCount, color: '#0ea5e9' },
                    { label: 'Teachers', value: adminOverview.analytics.teacherCount, color: '#f59e0b' },
                    { label: 'Courses', value: adminOverview.analytics.publishedCoursesCount, color: '#a855f7' },
                    { label: 'Enroll', value: adminOverview.analytics.activeEnrollments, color: '#10b981' },
                    { label: 'Pending', value: adminOverview.analytics.pendingPaymentCount, color: '#fb923c' },
                  ].map((metric) => {
                    const max = Math.max(1, adminOverview.analytics.studentCount, adminOverview.analytics.teacherCount, adminOverview.analytics.publishedCoursesCount, adminOverview.analytics.activeEnrollments, adminOverview.analytics.pendingPaymentCount);
                    const height = Math.max(7, Math.round((metric.value / max) * 72));
                    return <View key={metric.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 94 }}>
                      <View style={{ width: '100%', height, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: metric.color, opacity: 0.95 }} />
                      <Text style={{ color: '#cbd5e1', fontSize: 8, marginTop: 6 }}>{metric.label}</Text>
                    </View>;
                  })}
                </View>
                <View style={{ height: 1, backgroundColor: 'rgba(148,163,184,0.22)', marginTop: 9 }} />
                <Text style={{ color: '#94a3b8', fontSize: 9, marginTop: 8 }}>Pending revenue: ৳{adminOverview.analytics.pendingRevenueBdt.toLocaleString()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: '48%', borderRadius: 18, padding: 14, backgroundColor: 'rgba(5,18,48,0.97)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.82)', shadowColor: '#a855f7', shadowOpacity: dashboardAnimationsEnabled ? (dashboardNow.getSeconds() % 2 ? 0.4 : 0.2) : 0, shadowRadius: 19, shadowOffset: { width: 0, height: 0 }, elevation: 8 }}>
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '900' }}>Course Distribution</Text>
                <Text style={{ color: '#c4b5fd', fontSize: 9, marginTop: 3 }}>PUBLISHED COURSE CATEGORIES</Text>
                {(() => {
                  const counts = adminOverview.courses.filter((course) => course.published && !course.trashed).reduce<Record<string, number>>((all, course) => { const key = course.category || 'Other'; all[key] = (all[key] || 0) + 1; return all; }, {});
                  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
                  const palette = ['#0ea5e9', '#f97316', '#eab308', '#10b981', '#a855f7'];
                  return entries.length ? entries.map(([name, count], index) => (
                    <View key={name} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 11, gap: 7 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette[index] }} />
                      <Text style={{ color: '#e2e8f0', fontSize: 10, flex: 1 }} numberOfLines={1}>{name}</Text>
                      <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900' }}>{Math.round((count / Math.max(1, adminOverview.analytics.publishedCoursesCount)) * 100)}%</Text>
                    </View>
                  )) : <Text style={{ color: '#94a3b8', fontSize: 10, marginTop: 14 }}>No published courses yet.</Text>;
                })()}
                <View style={{ marginTop: 13, borderRadius: 99, height: 8, flexDirection: 'row', overflow: 'hidden', backgroundColor: '#1e293b' }}>
                  {(() => {
                    const counts = adminOverview.courses.filter((course) => course.published && !course.trashed).reduce<Record<string, number>>((all, course) => { const key = course.category || 'Other'; all[key] = (all[key] || 0) + 1; return all; }, {});
                    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
                    const palette = ['#0ea5e9', '#f97316', '#eab308', '#10b981', '#a855f7'];
                    return entries.map(([name, count], index) => <View key={name} style={{ width: `${(count / Math.max(1, adminOverview.analytics.publishedCoursesCount)) * 100}%` as `${number}%`, backgroundColor: palette[index] }} />);
                  })()}
                </View>
              </View>
            </View>

            <View style={{ borderRadius: 18, padding: 14, backgroundColor: 'rgba(5,18,48,0.97)', borderWidth: 1, borderColor: 'rgba(34,211,238,0.8)', shadowColor: '#06b6d4', shadowOpacity: dashboardAnimationsEnabled ? (dashboardNow.getSeconds() % 2 ? 0.4 : 0.2) : 0, shadowRadius: 20, shadowOffset: { width: 0, height: 0 }, elevation: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '900' }}>Recent Activities</Text>
                <Text style={{ color: '#93c5fd', fontSize: 9, fontWeight: '800' }}>LATEST SYSTEM LOGS</Text>
              </View>
              {adminOverview.logs.slice(0, 4).map((log, index) => (
                <View key={log.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: index === Math.min(3, adminOverview.logs.length - 1) ? 0 : 1, borderBottomColor: 'rgba(148,163,184,0.16)' }}>
                  <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: ['#059669', '#2563eb', '#7c3aed', '#ea580c'][index], alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900' }}>{['+', '▣', '▶', '✓'][index]}</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 9 }}>
                    <Text style={{ color: '#f8fafc', fontSize: 10, fontWeight: '800' }} numberOfLines={1}>{log.summary}</Text>
                    <Text style={{ color: '#94a3b8', fontSize: 8, marginTop: 3 }}>{log.actorEmail} · {new Date(log.createdAt).toLocaleString()}</Text>
                  </View>
                </View>
              ))}
              {!adminOverview.logs.length && <Text style={{ color: '#94a3b8', fontSize: 10, marginTop: 12 }}>No recent activity recorded.</Text>}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                { label: 'Add Course', icon: '▤', color: '#087bff', hint: 'Open course form', target: 'course' },
                { label: 'Add Student', icon: '♟', color: '#059669', hint: 'Open student records', target: 'student' },
                { label: 'Start Live Class', icon: '▶', color: '#7c3aed', hint: 'Open class scheduler', target: 'live' },
                { label: 'Create Exam', icon: '▣', color: '#ea580c', hint: 'Open exam builder', target: 'exam' },
                { label: 'View Reports', icon: '▥', color: '#0891b2', hint: 'Back to analytics', target: 'reports' },
              ].map((item) => (
                <Pressable key={item.label} accessibilityRole="button" onPress={() => jumpToAdminSection(item.target)} style={{ flexGrow: 1, minWidth: '30%', borderRadius: 13, padding: 11, backgroundColor: 'rgba(15,35,76,0.97)', borderWidth: 1, borderColor: item.color, shadowColor: item.color, shadowOpacity: dashboardAnimationsEnabled ? (dashboardNow.getSeconds() % 2 ? 0.5 : 0.24) : 0, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 8, alignItems: 'center' }}>
                  <Text style={{ color: item.color, fontSize: 20, fontWeight: '900' }}>{item.icon}</Text>
                  <Text style={{ color: '#ffffff', fontSize: 9, fontWeight: '900', marginTop: 5 }}>{item.label}</Text>
                  <Text style={{ color: '#94a3b8', fontSize: 8, marginTop: 2 }}>{item.hint}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ borderRadius: 18, padding: 14, backgroundColor: 'rgba(5,18,48,0.97)', borderWidth: 1, borderColor: 'rgba(59,130,246,0.78)', shadowColor: '#2563eb', shadowOpacity: dashboardAnimationsEnabled ? (dashboardNow.getSeconds() % 2 ? 0.38 : 0.18) : 0, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 7 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '900' }}>Top Courses</Text>
                  <Text style={{ color: '#93c5fd', fontSize: 9, marginTop: 3 }}>PUBLISHED COURSES · ACTIVE ENROLLMENTS</Text>
                </View>
                <Text style={{ color: '#93c5fd', fontSize: 9, fontWeight: '900' }}>{adminOverview.courses.filter((course) => course.published && !course.trashed).length} COURSES</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 12, paddingBottom: 2 }}>
                {adminOverview.courses.filter((course) => course.published && !course.trashed)
                  .map((course) => ({ course, enrollments: adminOverview.enrollments.filter((enrollment) => enrollment.courseId === course.id && enrollment.status === 'active').length }))
                  .sort((a, b) => b.enrollments - a.enrollments || a.course.title.localeCompare(b.course.title))
                  .slice(0, 6)
                  .map(({ course, enrollments }, index) => (
                    <View key={course.id} style={{ width: 148, borderRadius: 13, overflow: 'hidden', backgroundColor: 'rgba(15,35,76,0.98)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.58)', shadowColor: '#0284c7', shadowOpacity: dashboardAnimationsEnabled ? 0.24 : 0, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, elevation: 5 }}>
                      {course.thumbnailUrl || course.imageUrl ? (
                        <Image source={{ uri: (course.thumbnailUrl || course.imageUrl || '').startsWith('http') ? (course.thumbnailUrl || course.imageUrl)! : 'https://alomsenglishcenter.com' + ((course.thumbnailUrl || course.imageUrl || '').startsWith('/') ? (course.thumbnailUrl || course.imageUrl)! : '/' + (course.thumbnailUrl || course.imageUrl || '')) }} style={{ width: '100%', height: 76, backgroundColor: '#14294f' }} resizeMode="cover" />
                      ) : (
                        <View style={{ height: 76, backgroundColor: ['#075985', '#7c2d12', '#4c1d95', '#065f46'][index % 4], alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: '#ffffff', fontSize: 23, fontWeight: '900' }}>{course.title.slice(0, 1).toUpperCase()}</Text>
                        </View>
                      )}
                      <View style={{ padding: 9, gap: 5 }}>
                        <Text style={{ color: '#f8fafc', fontSize: 10, fontWeight: '900' }} numberOfLines={2}>{course.title}</Text>
                        <Text style={{ color: '#94a3b8', fontSize: 8 }} numberOfLines={1}>{course.category || 'General English'}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ color: '#cbd5e1', fontSize: 8 }}>Active students</Text>
                          <Text style={{ color: '#4ade80', fontSize: 10, fontWeight: '900' }}>{enrollments.toLocaleString()}</Text>
                        </View>
                      </View>
                    </View>
                  ))}
                {!adminOverview.courses.some((course) => course.published && !course.trashed) && <Text style={{ color: '#94a3b8', fontSize: 10, paddingVertical: 16 }}>No published courses yet.</Text>}
              </ScrollView>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
              <View style={{ flex: 1, minWidth: '48%', borderRadius: 16, padding: 13, backgroundColor: 'rgba(7,22,54,0.96)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.5)' }}>
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900' }}>System Health</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 11, gap: 8 }}>
                  <Text style={{ color: '#34d399', fontSize: 26, fontWeight: '900' }}>●</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#86efac', fontSize: 10, fontWeight: '900' }}>Admin API connected</Text>
                    <Text style={{ color: '#94a3b8', fontSize: 8, marginTop: 3 }}>Live data loaded successfully</Text>
                  </View>
                </View>
                <Text style={{ color: '#4ade80', fontSize: 9, marginTop: 10 }}>✓ Secure Admin PIN session active</Text>
              </View>
              <View style={{ flex: 1, minWidth: '48%', borderRadius: 16, padding: 13, backgroundColor: 'rgba(7,22,54,0.96)', borderWidth: 1, borderColor: 'rgba(59,130,246,0.5)' }}>
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900' }}>Upcoming Classes</Text>
                {overview?.liveClasses.filter((item) => item.active).slice(0, 3).map((item) => (
                  <View key={item.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.15)' }}>
                    <Text style={{ color: '#f8fafc', fontSize: 10, fontWeight: '800' }} numberOfLines={1}>{item.title}</Text>
                    <Text style={{ color: '#94a3b8', fontSize: 8, marginTop: 3 }}>{item.scheduledAtLabel || 'Schedule not set'}</Text>
                  </View>
                ))}
                {!overview?.liveClasses.some((item) => item.active) && <Text style={{ color: '#94a3b8', fontSize: 9, marginTop: 10 }}>No upcoming classes scheduled.</Text>}
              </View>
            </View>
          </View>
        )}

        {user.role === 'admin' && adminOverview && <NativeAdminLiveKitMonitor token={token} />}

        {user.role === 'admin' && adminOverview && adminPinToken && (
          <View style={{ borderRadius: 15, borderWidth: 1, borderColor: '#fed7aa', backgroundColor: '#fff7ed', overflow: 'hidden' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showAppsSettings }}
              onPress={() => setShowAppsSettings((current) => !current)}
              style={{ padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: '#9a3412', fontSize: 14, fontWeight: '900' }}>Apps Settings</Text>
                <Text style={{ color: '#7c2d12', fontSize: 10 }}>App branding, theme, logo, launcher icon ও splash screen</Text>
              </View>
              <Text style={{ color: '#9a3412', fontSize: 12, fontWeight: '900' }}>{showAppsSettings ? 'বন্ধ করুন −' : 'খুলুন +'}</Text>
            </Pressable>
            {showAppsSettings ? (
              <View style={{ paddingHorizontal: 10, paddingBottom: 10 }}>
                <NativeAdminAppsSettingsScreen token={token} adminPinToken={adminPinToken} overview={adminOverview} onRefresh={load} onError={setError} />
              </View>
            ) : null}
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View onLayout={rememberAdminSection('student')} style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 11 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>শিক্ষার্থী ম্যানেজমেন্ট</Text>
              <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '800' }}>{adminOverview.users.filter((item) => item.role === 'student').length} জন</Text>
            </View>
            <TextInput value={studentSearch} onChangeText={setStudentSearch} placeholder="নাম, ইমেইল বা ফোন দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 12 }} />
            {adminOverview.users
              .filter((item) => item.role === 'student')
              .filter((item) => `${item.displayName} ${item.email} ${item.phone}`.toLowerCase().includes(studentSearch.trim().toLowerCase()))
              .slice(0, 40)
              .map((student) => (
                <View key={student.uid} style={{ padding: 11, borderRadius: 11, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    {editingStudentUid === student.uid ? (
                      <View style={{ gap: 7 }}>
                        <TextInput value={studentEditName} onChangeText={setStudentEditName} placeholder="শিক্ষার্থীর নাম" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, borderWidth: 1, borderColor: '#f6c59e', paddingHorizontal: 9, paddingVertical: 8, fontSize: 11 }} />
                        <TextInput value={studentEditPhone} onChangeText={setStudentEditPhone} keyboardType="phone-pad" placeholder="ফোন নম্বর" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, borderWidth: 1, borderColor: '#f6c59e', paddingHorizontal: 9, paddingVertical: 8, fontSize: 11 }} />
                        <View style={{ flexDirection: 'row', gap: 7 }}>
                          <Pressable disabled={savingStudentProfile} onPress={() => void saveStudentProfile()} style={{ backgroundColor: '#17633e', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, opacity: savingStudentProfile ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{savingStudentProfile ? '…' : 'Save'}</Text></Pressable>
                          <Pressable disabled={savingStudentProfile} onPress={() => setEditingStudentUid(null)} style={{ backgroundColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Cancel</Text></Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{student.displayName || 'নাম দেওয়া হয়নি'}</Text>
                        <Text style={{ color: '#475569', fontSize: 10 }}>{student.email}</Text>
                        {!!student.phone && <Text style={{ color: '#475569', fontSize: 10 }}>{student.phone}</Text>}
                      </>
                    )}
                    <Text style={{ color: student.active ? '#7ce0a6' : '#ff9b9b', fontSize: 10, fontWeight: '800' }}>{student.active ? 'অ্যাকাউন্ট সক্রিয়' : 'অ্যাকাউন্ট নিষ্ক্রিয়'}</Text>
                  </View>
                  <View style={{ gap: 7 }}>
                    <Pressable disabled={!!updatingStudentUid || savingStudentProfile} onPress={() => beginStudentEdit(student)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, backgroundColor: '#e66d0b', opacity: updatingStudentUid || savingStudentProfile ? 0.55 : 1 }}>
                      <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Edit</Text>
                    </Pressable>
                    <Pressable disabled={!!updatingStudentUid || savingStudentProfile || editingStudentUid === student.uid} onPress={() => toggleStudentAccess(student.uid, student.active)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, backgroundColor: student.active ? '#7f2e35' : '#17633e', opacity: updatingStudentUid || savingStudentProfile || editingStudentUid === student.uid ? 0.55 : 1 }}>
                      <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{updatingStudentUid === student.uid ? '…' : student.active ? 'নিষ্ক্রিয়' : 'সক্রিয়'}</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            {adminOverview.users.filter((item) => item.role === 'student').length === 0 && <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center' }}>কোনো শিক্ষার্থী অ্যাকাউন্ট পাওয়া যায়নি।</Text>}
            <Text style={{ color: '#64748b', fontSize: 10, lineHeight: 15 }}>নিরাপত্তার জন্য এখানে শুধু Student role-এর অ্যাকাউন্ট দেখানো হয়। একসাথে সর্বোচ্চ ৪০টি ফলাফল দেখাবে।</Text>
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>Enrollment Management</Text>
              <Text style={{ color: '#9a4a0a', fontSize: 11, fontWeight: '800' }}>{adminOverview.enrollments.length}টি</Text>
            </View>
            <Text style={{ color: '#9a4a0a', fontSize: 11, fontWeight: '900' }}>নতুন ভর্তি / কোর্স অ্যাক্সেস দিন</Text>
            <TextInput value={grantStudentLookup} onChangeText={setGrantStudentLookup} autoCapitalize="none" placeholder="Student email অথবা User ID" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 11, paddingVertical: 10, fontSize: 11 }} />
            <Text style={{ color: '#475569', fontSize: 10 }}>কোর্স নির্বাচন করুন</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {adminOverview.courses.filter((course) => course.published !== false && !course.trashed).slice(0, 20).map((course) => (
                <Pressable key={course.id} onPress={() => setGrantCourseId(course.id)} style={{ backgroundColor: grantCourseId === course.id ? primaryColor : '#fff1e5', borderWidth: 1, borderColor: grantCourseId === course.id ? '#ffb36f' : '#fff1e5', paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '800' }}>{course.title}</Text></Pressable>
              ))}
            </View>
            <Pressable disabled={grantingEnrollment} onPress={() => void grantEnrollment()} style={{ backgroundColor: '#17633e', padding: 11, borderRadius: 9, alignItems: 'center', opacity: grantingEnrollment ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{grantingEnrollment ? 'ভর্তি দেওয়া হচ্ছে…' : 'নির্বাচিত কোর্সে ভর্তি করুন'}</Text></Pressable>
            <TextInput value={enrollmentSearch} onChangeText={setEnrollmentSearch} placeholder="শিক্ষার্থী, ইমেইল বা কোর্স দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 11, paddingVertical: 10, fontSize: 11 }} />
            {adminOverview.enrollments.filter((enrollment) => {
              const student = adminOverview.users.find((item) => item.uid === enrollment.userId);
              const course = adminOverview.courses.find((item) => item.id === enrollment.courseId);
              return (String(student?.displayName || '') + ' ' + String(student?.email || '') + ' ' + String(course?.title || '')).toLowerCase().includes(enrollmentSearch.trim().toLowerCase());
            }).slice(0, 40).map((enrollment) => {
              const student = adminOverview.users.find((item) => item.uid === enrollment.userId);
              const course = adminOverview.courses.find((item) => item.id === enrollment.courseId);
              const statusColor = enrollment.status === 'active' ? '#7ce0a6' : enrollment.status === 'completed' ? '#9ecbff' : '#ff9b9b';
              return (
                <View key={enrollment.id} style={{ padding: 10, borderRadius: 10, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 6 }}>
                  <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{student?.displayName || student?.email || enrollment.userId}</Text>
                  <Text style={{ color: '#475569', fontSize: 10 }}>{course?.title || enrollment.courseId}</Text>
                  <Text style={{ color: enrollment.status === 'active' ? '#17633e' : enrollment.status === 'completed' ? '#245a91' : '#9b3540', fontSize: 10, fontWeight: '900' }}>Status: {enrollment.status} · Progress: {Math.max(0, Math.min(100, enrollment.progressPercent || 0))}% · ৳{Number(enrollment.amountPaidBdt || 0).toLocaleString()}</Text>
                  <View style={{ flexDirection: 'row', gap: 7 }}>
                    <Pressable disabled={!!updatingEnrollmentId} onPress={() => updateEnrollmentStatus(enrollment.id, 'active')} style={{ flex: 1, backgroundColor: '#17633e', padding: 8, borderRadius: 8, alignItems: 'center', opacity: updatingEnrollmentId ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>সক্রিয়</Text></Pressable>
                    <Pressable disabled={!!updatingEnrollmentId} onPress={() => updateEnrollmentStatus(enrollment.id, 'suspended')} style={{ flex: 1, backgroundColor: '#7f2e35', padding: 8, borderRadius: 8, alignItems: 'center', opacity: updatingEnrollmentId ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>স্থগিত</Text></Pressable>
                    <Pressable disabled={!!updatingEnrollmentId} onPress={() => updateEnrollmentStatus(enrollment.id, 'completed')} style={{ flex: 1, backgroundColor: '#e66d0b', padding: 8, borderRadius: 8, alignItems: 'center', opacity: updatingEnrollmentId ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>সম্পন্ন</Text></Pressable>
                  </View>
                  <Text style={{ color: '#475569', fontSize: 9, fontWeight: '800' }}>Batch assignment</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Pressable disabled={!!updatingEnrollmentId} onPress={() => void assignEnrollmentBatch(enrollment.id, null)} style={{ backgroundColor: !enrollment.batchId ? primaryColor : '#ffead8', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>No batch</Text></Pressable>
                    {adminOverview.batches.filter((batch) => batch.courseId === enrollment.courseId && batch.active).slice(0, 8).map((batch) => <Pressable key={batch.id} disabled={!!updatingEnrollmentId} onPress={() => void assignEnrollmentBatch(enrollment.id, batch.id)} style={{ backgroundColor: enrollment.batchId === batch.id ? primaryColor : '#ffead8', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7, opacity: updatingEnrollmentId ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>{batch.name}</Text></Pressable>)}
                  </View>
                </View>
              );
            })}
            {adminOverview.enrollments.length === 0 && <Text style={{ color: '#475569', fontSize: 11 }}>কোনো ভর্তি রেকর্ড পাওয়া যায়নি।</Text>}
            <Text style={{ color: '#64748b', fontSize: 10 }}>সর্বোচ্চ ৪০টি ফলাফল দেখানো হয়। এখানে অবস্থা পরিবর্তন করলে একই ওয়েবসাইটের ভর্তি রেকর্ড আপডেট হবে।</Text>
          </View>
        )}
        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>Guardian ও Branch Manager</Text>
              <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '800' }}>{adminOverview.users.filter((item) => item.role === 'guardian' || item.role === 'branch_manager').length} জন</Text>
            </View>
            <Text style={{ color: '#475569', fontSize: 10 }}>অভিভাবক ও শাখা ব্যবস্থাপকের অ্যাকাউন্ট খুঁজুন এবং প্রয়োজন হলে লগইন সাময়িকভাবে বন্ধ বা চালু করুন। এখানে Admin role পরিবর্তন করা হয় না।</Text>
            <TextInput value={managedAccountSearch} onChangeText={setManagedAccountSearch} placeholder="নাম, ইমেইল, ফোন বা শাখা দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 11, paddingVertical: 10, fontSize: 11 }} />
            {adminOverview.users.filter((item) => item.role === 'guardian' || item.role === 'branch_manager').filter((item) => (String(item.displayName || '') + ' ' + String(item.email || '') + ' ' + String(item.phone || '') + ' ' + String(item.branchId || '')).toLowerCase().includes(managedAccountSearch.trim().toLowerCase())).slice(0, 40).map((account) => (
              <View key={account.uid} style={{ padding: 10, borderRadius: 10, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 7 }}>
                <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{account.displayName || account.email}</Text>
                <Text style={{ color: '#c5d3e5', fontSize: 10 }}>{account.email}{account.phone ? ' · ' + account.phone : ''}</Text>
                <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '800' }}>{account.role === 'branch_manager' ? 'Branch Manager' : 'Guardian'} · {account.branchId || 'শাখা নির্ধারিত নয়'} · {account.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text>
                <Pressable disabled={!!updatingStudentUid} onPress={() => {
                  if (!adminPinToken || user.role !== 'admin') {
                    setError('অ্যাকাউন্ট পরিবর্তন করতে Admin PIN যাচাই করুন।');
                    return;
                  }
                  const nextActive = !account.active;
                  Alert.alert(nextActive ? 'অ্যাকাউন্ট চালু করবেন?' : 'অ্যাকাউন্ট বন্ধ করবেন?', account.displayName || account.email, [
                    { text: 'বাতিল', style: 'cancel' },
                    { text: 'নিশ্চিত করুন', style: nextActive ? 'default' : 'destructive', onPress: () => { void (async () => {
                      setUpdatingStudentUid(account.uid); setError('');
                      try { await updateNativeAdminUser(token, adminPinToken, account.uid, { active: nextActive }); await load(); }
                      catch (err) { setError(err instanceof Error ? err.message : 'অ্যাকাউন্টের অবস্থা পরিবর্তন করা যায়নি।'); }
                      finally { setUpdatingStudentUid(null); }
                    })(); } },
                  ]);
                }} style={{ backgroundColor: account.active ? '#7f2e35' : '#17633e', padding: 9, borderRadius: 8, alignItems: 'center', opacity: updatingStudentUid ? 0.55 : 1 }}>
                  <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{updatingStudentUid === account.uid ? 'আপডেট হচ্ছে…' : account.active ? 'অ্যাকাউন্ট নিষ্ক্রিয় করুন' : 'অ্যাকাউন্ট সক্রিয় করুন'}</Text>
                </Pressable>
              </View>
            ))}
            {adminOverview.users.filter((item) => item.role === 'guardian' || item.role === 'branch_manager').length === 0 && <Text style={{ color: '#475569', fontSize: 11 }}>কোনো Guardian বা Branch Manager অ্যাকাউন্ট পাওয়া যায়নি।</Text>}
            <Text style={{ color: '#64748b', fontSize: 10 }}>সর্বোচ্চ ৪০টি ফলাফল দেখানো হয়। পরিবর্তনগুলো একই ওয়েবসাইটের অ্যাকাউন্টে কার্যকর হবে।</Text>
          </View>
        )}
        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 11 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>শিক্ষক যাচাই ও ব্যবস্থাপনা</Text>
              <Text style={{ color: '#9a4a0a', fontSize: 11, fontWeight: '800' }}>{adminOverview.users.filter((item) => item.role === 'teacher').length} জন</Text>
            </View>
            <Text style={{ color: '#475569', fontSize: 10 }}>শিক্ষকের জমা দেওয়া ডকুমেন্ট খুলে যাচাই করুন। অনুমোদন বা প্রত্যাখ্যানের সিদ্ধান্ত সার্ভারে সংরক্ষিত হবে।</Text>
            {adminOverview.users.filter((item) => item.role === 'teacher').slice(0, 40).map((teacher) => (
              <View key={teacher.uid} style={{ padding: 11, borderRadius: 11, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{teacher.displayName || 'শিক্ষক'}</Text>
                    <Text style={{ color: '#475569', fontSize: 10 }}>{teacher.email}{teacher.phone ? ' · ' + teacher.phone : ''}</Text>
                    <Text style={{ color: teacher.teacherVerificationStatus === 'approved' ? '#17633e' : teacher.teacherVerificationStatus === 'rejected' ? '#9b3540' : '#9a4a0a', fontSize: 10, fontWeight: '800' }}>যাচাই: {teacher.teacherVerificationStatus || 'not_submitted'} · {teacher.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text>
                  </View>
                  {!!teacher.teacherDocumentUrl && <Pressable onPress={() => void Linking.openURL(teacher.teacherDocumentUrl!).catch(() => setError('ডকুমেন্ট লিংক খোলা যায়নি।'))} style={{ backgroundColor: '#e66d0b', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>ডকুমেন্ট</Text></Pressable>}
                </View>
                {!!teacher.teacherVerificationNote && <Text style={{ color: '#475569', fontSize: 10 }}>আগের নোট: {teacher.teacherVerificationNote}</Text>}
                {teacher.teacherDocumentUrl ? (
                  <>
                    {teacherReviewUid === teacher.uid && <TextInput value={teacherReviewNote} onChangeText={setTeacherReviewNote} multiline placeholder="প্রত্যাখ্যানের কারণ (প্রত্যাখ্যানের জন্য আবশ্যক)" placeholderTextColor="#64748b" style={{ minHeight: 58, textAlignVertical: 'top', backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, borderWidth: 1, borderColor: '#f6c59e', padding: 9, fontSize: 11 }} />}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable disabled={!!reviewingTeacherUid} onPress={() => { setTeacherReviewUid(teacher.uid); setTeacherReviewNote(''); void reviewTeacherVerification(teacher.uid, 'approved'); }} style={{ flex: 1, backgroundColor: '#17633e', padding: 9, borderRadius: 8, alignItems: 'center', opacity: reviewingTeacherUid ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{reviewingTeacherUid === teacher.uid ? '…' : 'অনুমোদন'}</Text></Pressable>
                      <Pressable disabled={!!reviewingTeacherUid} onPress={() => { setTeacherReviewUid(teacher.uid); if (teacherReviewUid !== teacher.uid) setTeacherReviewNote(''); }} style={{ flex: 1, backgroundColor: '#7f2e35', padding: 9, borderRadius: 8, alignItems: 'center', opacity: reviewingTeacherUid ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>প্রত্যাখ্যানের কারণ</Text></Pressable>
                      {teacherReviewUid === teacher.uid && <Pressable disabled={!!reviewingTeacherUid} onPress={() => void reviewTeacherVerification(teacher.uid, 'rejected')} style={{ backgroundColor: '#9b3540', padding: 9, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>নিশ্চিত</Text></Pressable>}
                    </View>
                  </>
                ) : <Text style={{ color: '#475569', fontSize: 10 }}>শিক্ষক এখনো যাচাইয়ের ডকুমেন্ট জমা দেননি।</Text>}
              </View>
            ))}
            {adminOverview.users.filter((item) => item.role === 'teacher').length === 0 && <Text style={{ color: '#475569', fontSize: 11 }}>কোনো শিক্ষক অ্যাকাউন্ট পাওয়া যায়নি।</Text>}
          </View>
        )}
        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 11 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>Student ID Card Register</Text>
              <Text style={{ color: '#9a4a0a', fontSize: 11, fontWeight: '800' }}>{studentIdCards.length}টি কার্ড</Text>
            </View>
            <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>শুধু Active/Completed enrollment-এর শিক্ষার্থীদের ID card এখানে পাওয়া যাবে। QR verification link নিরাপদে সার্ভার থেকে তৈরি হয়।</Text>
            <TextInput value={idCardSearch} onChangeText={setIdCardSearch} placeholder="শিক্ষার্থী, ID, ফোন, কোর্স বা ব্যাচ খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 12 }} />
            {studentIdCards
              .filter((card) => `${card.studentName} ${card.studentId} ${card.email} ${card.phone} ${card.courseName} ${card.batchName}`.toLowerCase().includes(idCardSearch.trim().toLowerCase()))
              .slice(0, 30)
              .map((card) => (
                <View key={card.enrollmentId} style={{ padding: 11, borderRadius: 11, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{card.studentName || 'AEC Student'}</Text>
                    <Text style={{ color: '#9a4a0a', fontSize: 10 }}>ID: {card.studentId}</Text>
                    <Text style={{ color: '#475569', fontSize: 10 }}>{card.courseName}{card.batchName ? ` · ${card.batchName}` : ''}</Text>
                    <Text style={{ color: card.status === 'active' ? '#17633e' : '#245a91', fontSize: 10 }}>{card.status === 'active' ? 'Active' : 'Completed'}</Text>
                  </View>
                  <Pressable onPress={() => void Linking.openURL(card.verifyUrl)} style={{ paddingHorizontal: 10, paddingVertical: 9, borderRadius: 9, backgroundColor: primaryColor }}>
                    <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>কার্ড যাচাই</Text>
                  </Pressable>
                </View>
              ))}
            {studentIdCards.length === 0 && <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center' }}>এখনো কোনো ID Card ইস্যু হয়নি।</Text>}
            <Text style={{ color: '#64748b', fontSize: 10 }}>কার্ড যাচাই চাপলে signed verification page খুলবে। প্রিন্টের জন্য ওয়েব Admin ID Card Register ব্যবহার করুন।</Text>
          </View>
        )}

        {user.role === 'admin' && adminOverview && adminPinToken && (
          <NativeAdminManagementScreen
            token={token}
            currentAdminUid={user.uid}
            adminPinToken={adminPinToken}
            overview={adminOverview}
            onRefresh={load}
            onError={setError}
          />
        )}

        {user.role === 'admin' && adminPinToken && overview && (
          <NativeAdminAssignmentsScreen
            token={token}
            adminPinToken={adminPinToken}
            overview={overview}
            onRefresh={load}
            onError={setError}
          />
        )}

        {user.role === 'admin' && adminPinToken && overview && (
          <View onLayout={rememberAdminSection('exam')}>
          <NativeAdminExamsScreen
            token={token}
            adminPinToken={adminPinToken}
            overview={overview}
            onRefresh={load}
            onError={setError}
          />
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View onLayout={rememberAdminSection('course')} style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 10 }}>
            <Text style={{ color: '#9a4a0a', fontSize: 15, fontWeight: '900' }}>কোর্স ম্যানেজমেন্ট</Text>
            <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>বিদ্যমান ওয়েব Admin API ব্যবহার করে কোর্স তৈরি/সম্পাদনা/আর্কাইভ করুন। আর্কাইভ করলে ভর্তি বা শিক্ষার্থীর ইতিহাস মুছে যাবে না।</Text>
            <TextInput value={courseTitle} onChangeText={setCourseTitle} placeholder="Course title (English)" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseTitleBn} onChangeText={setCourseTitleBn} placeholder="কোর্সের বাংলা নাম" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseSubtitle} onChangeText={setCourseSubtitle} placeholder="Course subtitle (English)" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseSubtitleBn} onChangeText={setCourseSubtitleBn} placeholder="কোর্সের বাংলা উপশিরোনাম" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseLearningOutcomes} onChangeText={setCourseLearningOutcomes} multiline placeholder="Learning outcomes (প্রতি লাইনে একটি)" placeholderTextColor="#64748b" style={{ minHeight: 70, textAlignVertical: 'top', backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseRequirements} onChangeText={setCourseRequirements} multiline placeholder="Requirements (প্রতি লাইনে একটি)" placeholderTextColor="#64748b" style={{ minHeight: 70, textAlignVertical: 'top', backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseTargetAudience} onChangeText={setCourseTargetAudience} multiline placeholder="Target audience (প্রতি লাইনে একটি)" placeholderTextColor="#64748b" style={{ minHeight: 70, textAlignVertical: 'top', backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={courseCategory} onChangeText={setCourseCategory} placeholder="Category" placeholderTextColor="#64748b" style={{ flex: 1, backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 10 }} />
              <TextInput value={courseLevel} onChangeText={setCourseLevel} placeholder="Level" placeholderTextColor="#64748b" style={{ flex: 1, backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 10 }} />
            </View>
            <TextInput value={courseInstructor} onChangeText={setCourseInstructor} placeholder="Instructor name" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={coursePrice} onChangeText={setCoursePrice} keyboardType="numeric" placeholder="Price (BDT)" placeholderTextColor="#64748b" style={{ flex: 1, backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 10 }} />
              <TextInput value={courseOriginalPrice} onChangeText={setCourseOriginalPrice} keyboardType="numeric" placeholder="Original price" placeholderTextColor="#64748b" style={{ flex: 1, backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 10 }} />
            </View>
            <TextInput value={courseDuration} onChangeText={setCourseDuration} placeholder="Duration e.g. 12 Weeks" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            {['Book Store', 'Apparel & T-Shirts', 'Stationery', 'Accessories', 'Other Store Products'].includes(courseCategory.trim()) && (
              <>
                <TextInput value={courseInitialStock} onChangeText={setCourseInitialStock} keyboardType="number-pad" placeholder="Opening stock (new product only)" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
                <TextInput value={courseLowStockThreshold} onChangeText={setCourseLowStockThreshold} keyboardType="number-pad" placeholder="Low stock alert threshold" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
              </>
            )}
            <TextInput value={courseThumbnail} onChangeText={setCourseThumbnail} autoCapitalize="none" keyboardType="url" placeholder="Thumbnail image URL (optional)" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseDescription} onChangeText={setCourseDescription} multiline placeholder="Course description" placeholderTextColor="#64748b" style={{ minHeight: 76, textAlignVertical: 'top', backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseSeoTitle} onChangeText={setCourseSeoTitle} placeholder="SEO title (optional)" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <TextInput value={courseSeoDescription} onChangeText={setCourseSeoDescription} multiline placeholder="SEO description (optional)" placeholderTextColor="#64748b" style={{ minHeight: 60, textAlignVertical: 'top', backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 10 }} />
            <Pressable onPress={() => setCoursePublished((value) => !value)} style={{ padding: 11, borderRadius: 9, backgroundColor: coursePublished ? '#17633e' : '#7f2e35', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>প্রকাশনার অবস্থা: {coursePublished ? 'Published' : 'Draft'} · পরিবর্তন করুন</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable disabled={savingCourse} onPress={() => void saveCourse()} style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: primaryColor, alignItems: 'center', opacity: savingCourse ? 0.55 : 1 }}>
                <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{savingCourse ? 'সংরক্ষণ হচ্ছে…' : editingCourseId ? 'কোর্স আপডেট করুন' : '+ নতুন কোর্স তৈরি করুন'}</Text>
              </Pressable>
              {!!editingCourseId && <Pressable disabled={savingCourse} onPress={resetCourseEditor} style={{ padding: 12, borderRadius: 10, backgroundColor: '#fff1e5' }}><Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '800' }}>বাতিল</Text></Pressable>}
            </View>
            <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>বিদ্যমান কোর্স ({adminOverview.courses.length})</Text>
            {adminOverview.courses.slice(0, 30).map((course) => (
              <View key={course.id} style={{ padding: 10, borderRadius: 11, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{course.title}</Text>
                  <Text style={{ color: '#475569', fontSize: 10 }}>{course.category || 'Course'} · ৳{Number(course.priceBdt ?? course.price ?? 0).toLocaleString()} · {course.published === false ? 'Draft' : 'Published'}</Text>
                </View>
                <Pressable disabled={savingCourse} onPress={() => editCourse(course)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e66d0b' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Edit</Text></Pressable>
                {course.trashed ? (
                  <Pressable disabled={savingCourse} onPress={() => restoreCourseToDraft(course)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#17633e', opacity: savingCourse ? 0.55 : 1 }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>Restore</Text></Pressable>
                ) : (
                  <Pressable disabled={savingCourse} onPress={() => confirmArchiveCourse(course.id, course.title)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#7f2e35' }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>Archive</Text></Pressable>
                )}
              </View>
            ))}
            {adminOverview.courses.length === 0 && <Text style={{ color: '#475569', fontSize: 11 }}>এখনো কোনো কোর্স নেই।</Text>}
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e66d0b', gap: 11 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>কোর্স ও ব্যাচ ম্যানেজমেন্ট</Text>
              <Text style={{ color: '#9a4a0a', fontSize: 11, fontWeight: '800' }}>{adminOverview.batches.length}টি ব্যাচ</Text>
            </View>
            <TextInput value={newBatchName} onChangeText={setNewBatchName} placeholder="নতুন ব্যাচের নাম" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 13 }} />
            <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>কোর্স নির্বাচন</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {adminOverview.courses.filter((course) => course.published !== false).map((course) => (
                <Pressable key={course.id} onPress={() => setNewBatchCourseId(course.id)} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, backgroundColor: (newBatchCourseId || adminOverview.courses.find((item) => item.published !== false)?.id) === course.id ? primaryColor : '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
                  <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '800' }}>{course.title}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable disabled={savingBatch} onPress={() => void createBatch()} style={{ padding: 12, borderRadius: 10, backgroundColor: primaryColor, alignItems: 'center', opacity: savingBatch ? 0.55 : 1 }}>
              <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{savingBatch ? 'তৈরি হচ্ছে…' : '+ নতুন ব্যাচ তৈরি করুন'}</Text>
            </Pressable>
            {adminOverview.batches.slice(0, 30).map((batch) => (
              <View key={batch.id} style={{ padding: 11, borderRadius: 11, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 8 }}>
                {editingBatchId === batch.id ? (
                  <>
                    <TextInput value={batchEditName} onChangeText={setBatchEditName} placeholder="Batch name" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, padding: 9, fontSize: 11 }} />
                    <TextInput value={batchEditStartsAt} onChangeText={setBatchEditStartsAt} placeholder="Start date (YYYY-MM-DD)" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, padding: 9, fontSize: 11 }} />
                    <TextInput value={batchEditEndsAt} onChangeText={setBatchEditEndsAt} placeholder="End date (YYYY-MM-DD)" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, padding: 9, fontSize: 11 }} />
                    <View style={{ flexDirection: 'row', gap: 7 }}>
                      <Pressable disabled={!!updatingBatchId} onPress={() => void saveBatchDetails(batch.id)} style={{ backgroundColor: primaryColor, padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Save</Text></Pressable>
                      <Pressable onPress={() => setEditingBatchId(null)} style={{ backgroundColor: '#fff1e5', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 10 }}>Cancel</Text></Pressable>
                    </View>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{batch.name}</Text>
                      <Text style={{ color: '#475569', fontSize: 10 }}>{adminOverview.courses.find((course) => course.id === batch.courseId)?.title || batch.courseId} · {batch.startsAt || 'Start date not set'} – {batch.endsAt || 'End date not set'}</Text>
                    </View>
                    <Pressable onPress={() => { setEditingBatchId(batch.id); setBatchEditName(batch.name); setBatchEditStartsAt(batch.startsAt || ''); setBatchEditEndsAt(batch.endsAt || ''); }} style={{ paddingHorizontal: 9, paddingVertical: 8, borderRadius: 9, backgroundColor: '#e66d0b' }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>Edit</Text></Pressable>
                    <Pressable disabled={!!updatingBatchId} onPress={() => void toggleBatch(batch.id, batch.active)} style={{ paddingHorizontal: 9, paddingVertical: 8, borderRadius: 9, backgroundColor: batch.active ? '#17633e' : '#7f2e35', opacity: updatingBatchId ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>{updatingBatchId === batch.id ? '…' : batch.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text></Pressable>
                    <Pressable disabled={!!updatingBatchId} onPress={() => confirmDeleteBatch(batch.id, batch.name)} style={{ paddingHorizontal: 9, paddingVertical: 8, borderRadius: 9, backgroundColor: '#7f2e35', opacity: updatingBatchId ? 0.55 : 1 }}><Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>Delete</Text></Pressable>
                  </View>
                )}
              </View>
            ))}
            {adminOverview.batches.length === 0 && <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center' }}>এখনো কোনো ব্যাচ তৈরি হয়নি।</Text>}
            <Text style={{ color: '#64748b', fontSize: 10, lineHeight: 15 }}>এখানে বিদ্যমান কোর্সের সঙ্গে নতুন ব্যাচ যুক্ত করা এবং ব্যাচ সক্রিয়/নিষ্ক্রিয় করা যাবে।</Text>
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>পেমেন্ট ব্যবস্থাপনা ও ইতিহাস</Text>
              <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '800' }}>{adminOverview.payments.filter((payment) => payment.status === 'pending').length}টি Pending</Text>
            </View>
            <TextInput value={paymentSearch} onChangeText={setPaymentSearch} placeholder="নাম, ফোন, TrxID, কোর্স বা Gateway দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 11 }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {([{ value: 'all', label: 'সব' }, { value: 'pending', label: 'Pending' }, { value: 'verified', label: 'Verified' }, { value: 'rejected', label: 'Rejected' }] as const).map((filter) => <Pressable key={filter.value} onPress={() => setPaymentStatusFilter(filter.value)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: paymentStatusFilter === filter.value ? '#c45a12' : '#fff1e5' }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>{filter.label}</Text></Pressable>)}
            </View>
            {adminOverview.payments.filter((payment) => paymentStatusFilter === 'all' || payment.status === paymentStatusFilter).filter((payment) => [payment.studentName, payment.studentPhone, payment.txId, payment.courseTitle, payment.gateway, payment.status].join(' ').toLowerCase().includes(paymentSearch.trim().toLowerCase())).slice(0, 50).map((payment) => (
              <View key={payment.id} style={{ padding: 12, borderRadius: 13, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 6 }}>
                <Text style={{ color: '#1f2937', fontSize: 13, fontWeight: '900' }}>{payment.studentName} · ৳{payment.amountBdt.toLocaleString()}</Text>
                <Text style={{ color: '#c4d1e0', fontSize: 11 }}>{payment.courseTitle}</Text>
                <Text style={{ color: '#475569', fontSize: 10 }}>TrxID: {payment.txId} · {payment.gateway} · {payment.createdAt ? new Date(payment.createdAt).toLocaleString() : '—'}</Text>
                {!!payment.studentPhone && <Text style={{ color: '#475569', fontSize: 10 }}>ফোন: {payment.studentPhone}</Text>}
                <TextInput value={paymentNoteDrafts[payment.id] ?? payment.verificationNote ?? ''} onChangeText={(value) => setPaymentNoteDrafts((current) => ({ ...current, [payment.id]: value }))} placeholder="Payment verification note" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 8, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 9, paddingVertical: 8, fontSize: 10 }} />
                <Pressable disabled={savingPaymentNoteId === payment.id} onPress={() => void savePaymentNote(payment.id, payment.verificationNote || '')} style={{ alignSelf: 'flex-end', backgroundColor: '#e66d0b', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>{savingPaymentNoteId === payment.id ? '…' : 'নোট সংরক্ষণ'}</Text></Pressable>
                {payment.status === 'pending' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 5 }}>
                    <Pressable disabled={!!reviewingPaymentId} onPress={() => reviewPayment(payment.id, 'verified')} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#17633e', alignItems: 'center', opacity: reviewingPaymentId ? 0.5 : 1 }}>
                      <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{reviewingPaymentId === payment.id ? '...' : 'অনুমোদন'}</Text>
                    </Pressable>
                    <Pressable disabled={!!reviewingPaymentId} onPress={() => reviewPayment(payment.id, 'rejected')} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#7f2e35', alignItems: 'center', opacity: reviewingPaymentId ? 0.5 : 1 }}>
                      <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>Reject</Text>
                    </Pressable>
                  </View>
                ) : <Text style={{ color: payment.status === 'verified' ? '#166534' : '#991b1b', fontSize: 10, fontWeight: '900' }}>Status: {payment.status.toUpperCase()}</Text>}
              </View>
            ))}
            {adminOverview.payments.filter((payment) => paymentStatusFilter === 'all' || payment.status === paymentStatusFilter).filter((payment) => [payment.studentName, payment.studentPhone, payment.txId, payment.courseTitle, payment.gateway, payment.status].join(' ').toLowerCase().includes(paymentSearch.trim().toLowerCase())).length === 0 && (
              <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 12 }}>এই Filter বা Search-এ কোনো Payment পাওয়া যায়নি।</Text>
            )}
            <Text style={{ color: '#64748b', fontSize: 10, lineHeight: 15 }}>সর্বশেষ ২০০টি Payment থেকে Status Filter ও Search করা যাবে। পুরোনো লেনদেনের নোট সম্পাদনা করা যায়; Verified/Rejected লেনদেনের আর্থিক ইতিহাস মুছে ফেলা হয় না।</Text>
          </View>
        )}

        {user.role === 'admin' && adminOverview && (
          <View style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>ভর্তি আবেদন যাচাই</Text>
              <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '800' }}>{adminOverview.admissionApplications.filter((item) => item.status === 'pending').length}টি Pending</Text>
            </View>
            <TextInput
              value={admissionSearch}
              onChangeText={setAdmissionSearch}
              placeholder="নাম, ফোন, ইমেইল বা আবেদন ID দিয়ে খুঁজুন"
              placeholderTextColor="#64748b"
              style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 11 }}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([
                ['pending', 'Pending'],
                ['approved', 'Approved'],
                ['rejected', 'Rejected'],
                ['all', 'সব'],
              ] as const).map(([status, label]) => (
                <Pressable key={status} onPress={() => setAdmissionStatusFilter(status)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: admissionStatusFilter === status ? primaryColor : '#fff1e5', alignItems: 'center' }}>
                  <Text style={{ color: admissionStatusFilter === status ? '#ffffff' : '#475569', fontSize: 9, fontWeight: '900' }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {adminOverview.admissionApplications
              .filter((item) => admissionStatusFilter === 'all' || item.status === admissionStatusFilter)
              .filter((item) => [item.applicantName, item.phone, item.email, item.id].join(' ').toLowerCase().includes(admissionSearch.trim().toLowerCase()))
              .slice(0, 50)
              .map((application) => (
              <View key={application.id} style={{ padding: 12, borderRadius: 13, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fff1e5', gap: 5 }}>
                <Text style={{ color: '#1f2937', fontSize: 13, fontWeight: '900' }}>{application.applicantName}</Text>
                <Text style={{ color: '#c4d1e0', fontSize: 11 }}>{application.phone}{application.email ? ` · ${application.email}` : ''}</Text>
                <Text style={{ color: '#475569', fontSize: 10 }}>{[application.schoolName, application.className ? `শ্রেণি ${application.className}` : '', application.rollNumber ? `রোল ${application.rollNumber}` : ''].filter(Boolean).join(' · ') || 'শিক্ষাগত তথ্য দেওয়া হয়নি'}</Text>
                {!!application.guardianName && <Text style={{ color: '#475569', fontSize: 10 }}>অভিভাবক: {application.guardianName}{application.guardianPhone ? ` · ${application.guardianPhone}` : ''}</Text>}
                {!!application.address && <Text style={{ color: '#475569', fontSize: 10 }}>ঠিকানা: {application.address}</Text>}
                <Text style={{ color: '#475569', fontSize: 10 }}>আবেদন: {application.createdAt ? new Date(application.createdAt).toLocaleDateString() : '—'}</Text>
                <TextInput
                  value={admissionAccountLookup[application.id] ?? application.email}
                  onChangeText={(value) => setAdmissionAccountLookup((current) => ({ ...current, [application.id]: value }))}
                  placeholder="Student account email / phone / User ID"
                  placeholderTextColor="#64748b"
                  autoCapitalize="none"
                  style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 11 }}
                />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 5 }}>
                  {application.status === 'pending' && <>
                  <Pressable disabled={!!reviewingAdmissionId} onPress={() => reviewAdmission(application.id, 'approved', admissionAccountLookup[application.id] ?? application.email)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#17633e', alignItems: 'center', opacity: reviewingAdmissionId ? 0.5 : 1 }}>
                    <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{reviewingAdmissionId === application.id ? '...' : 'অনুমোদন'}</Text>
                  </Pressable>
                  <Pressable disabled={!!reviewingAdmissionId} onPress={() => reviewAdmission(application.id, 'rejected', admissionAccountLookup[application.id] ?? application.email)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#7f2e35', alignItems: 'center', opacity: reviewingAdmissionId ? 0.5 : 1 }}>
                    <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>Reject</Text>
                  </Pressable>
                  </>}
                  {application.status !== 'pending' && <Text style={{ color: '#64748b', fontSize: 10, alignSelf: 'center' }}>Status: {application.status}</Text>}
                </View>
              </View>
            ))}
            {adminOverview.admissionApplications.filter((item) => admissionStatusFilter === 'all' || item.status === admissionStatusFilter).filter((item) => [item.applicantName, item.phone, item.email, item.id].join(' ').toLowerCase().includes(admissionSearch.trim().toLowerCase())).length === 0 && (
              <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 12 }}>এই Filter বা Search-এ কোনো আবেদন পাওয়া যায়নি।</Text>
            )}
            {adminOverview.admissionApplications.every((item) => item.status !== 'pending') && admissionStatusFilter === 'pending' && (
              <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 12 }}>কোনো Pending Admission নেই।</Text>
            )}
            <Text style={{ color: '#64748b', fontSize: 10, lineHeight: 15 }}>Approve করলে একই ইমেইলের বিদ্যমান Student account-এ কোর্সের Active Enrollment তৈরি হবে। সর্বশেষ ৫০০টি আবেদন থেকে Search ও Status Filter করা যাবে; Pending আবেদন অনুমোদন বা Reject করা যাবে, আর পুরোনো সিদ্ধান্তের ইতিহাস দেখা যাবে।</Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, borderRadius: 15, padding: 14, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
            <Text style={{ color: '#475569', fontSize: 11 }}>Courses</Text>
            <Text style={{ color: '#1f2937', fontSize: 24, fontWeight: '900', marginTop: 5 }}>{overview?.courses.length ?? '—'}</Text>
          </View>
          <View style={{ flex: 1, borderRadius: 15, padding: 14, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
            <Text style={{ color: '#475569', fontSize: 11 }}>Live sessions</Text>
            <Text style={{ color: '#ff9a3d', fontSize: 24, fontWeight: '900', marginTop: 5 }}>{overview?.liveClasses.length ?? '—'}</Text>
          </View>
        </View>

        <View onLayout={rememberAdminSection('live')} style={{ borderRadius: 17, padding: 15, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ffead8', gap: 11 }}>
          <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>নতুন AEC লাইভ ক্লাস তৈরি করুন</Text>
          <Text style={{ color: '#475569', fontSize: 11, lineHeight: 17 }}>শিক্ষার্থী নির্দিষ্ট কোর্স ও ব্যাচের ভিত্তিতে যোগ দিতে পারবে। এক শিক্ষার্থী একসাথে একটি লাইভ ক্লাসেই থাকতে পারবে।</Text>
          <TextInput value={classTitle} onChangeText={setClassTitle} placeholder="ক্লাসের নাম লিখুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 13 }} />
          <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>ক্লাসের তারিখ ও শুরুর সময়</Text>
          <TextInput value={scheduledAtInput} onChangeText={setScheduledAtInput} placeholder="YYYY-MM-DDTHH:mm" placeholderTextColor="#64748b" autoCapitalize="none" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 13 }} />
          <Text style={{ color: '#475569', fontSize: 10 }}>উদাহরণ: 2026-12-08T18:30 (ফোনের স্থানীয় সময়)</Text>
          <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>ক্লাসের দৈর্ঘ্য (মিনিট)</Text>
          <TextInput value={durationInput} onChangeText={setDurationInput} keyboardType="number-pad" maxLength={3} placeholder="60" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 11, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 12, paddingVertical: 11, fontSize: 13 }} />
          <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>কোর্স নির্বাচন</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {(overview?.courses || []).map((course) => <Pressable key={course.id} onPress={() => setSelectedCourseId(course.id)} style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: selectedCourseId === course.id ? primaryColor : '#fff1e5', borderWidth: 1, borderColor: selectedCourseId === course.id ? '#ff9a3d' : '#fff1e5' }}><Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '800' }}>{course.title}</Text></Pressable>)}
          </View>
          <Text style={{ color: '#475569', fontSize: 11, fontWeight: '800' }}>ব্যাচ নির্বাচন</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {activeBatches.map((batch) => <Pressable key={batch.id} onPress={() => setSelectedBatchId(batch.id)} style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: selectedBatchId === batch.id ? primaryColor : '#fff1e5', borderWidth: 1, borderColor: selectedBatchId === batch.id ? '#ff9a3d' : '#fff1e5' }}><Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '800' }}>{batch.name}</Text></Pressable>)}
            {!activeBatches.length && <Text style={{ color: '#92400e', fontSize: 11 }}>এই কোর্সে কোনো Active batch নেই। আগে ব্যাচ তৈরি করুন।</Text>}
          </View>
          <Pressable onPress={() => void scheduleClass()} disabled={saving || loading || !activeBatches.length} style={{ backgroundColor: '#e66d0b', borderRadius: 12, paddingVertical: 13, alignItems: 'center', opacity: saving || loading || !activeBatches.length ? 0.5 : 1 }}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#1f2937', fontWeight: '900', fontSize: 12 }}>AEC Classroom Schedule করুন</Text>}
          </Pressable>
        </View>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>লাইভ ক্লাসসমূহ</Text>
            <Pressable onPress={() => void load()}><Text style={{ color: '#ff9a3d', fontSize: 11, fontWeight: '800' }}>Refresh</Text></Pressable>
          </View>
          {loading ? <ActivityIndicator color="#ff7900" /> : (overview?.liveClasses || []).map((liveClass) => (
            <View key={liveClass.id} style={{ borderRadius: 15, padding: 14, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5', gap: 8 }}>
              {editingClassId === liveClass.id ? (
                <View style={{ gap: 8 }}>
                  <TextInput value={editingClassTitle} onChangeText={setEditingClassTitle} placeholder="ক্লাসের নতুন নাম" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#ff9a3d', paddingHorizontal: 11, paddingVertical: 9, fontSize: 12 }} />
                  <Text style={{ color: '#475569', fontSize: 10, fontWeight: '800' }}>নতুন তারিখ ও সময় (ফোনের স্থানীয় সময়)</Text>
                  <TextInput value={editingScheduledAt} onChangeText={setEditingScheduledAt} placeholder="YYYY-MM-DDTHH:mm" placeholderTextColor="#64748b" autoCapitalize="none" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 11, paddingVertical: 9, fontSize: 12 }} />
                  <Text style={{ color: '#475569', fontSize: 10, fontWeight: '800' }}>ক্লাসের দৈর্ঘ্য (১৫–২৪০ মিনিট)</Text>
                  <TextInput value={editingDuration} onChangeText={setEditingDuration} keyboardType="number-pad" maxLength={3} placeholder="60" placeholderTextColor="#64748b" style={{ backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 11, paddingVertical: 9, fontSize: 12 }} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => void saveClassTitle(liveClass)} disabled={saving} style={{ backgroundColor: primaryColor, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{saving ? '...' : 'পরিবর্তন সংরক্ষণ'}</Text></Pressable>
                    <Pressable onPress={() => { setEditingClassId(null); setEditingClassTitle(''); setEditingScheduledAt(''); setEditingDuration('60'); }} style={{ backgroundColor: '#34445b', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>Cancel</Text></Pressable>
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: '#1f2937', fontSize: 13, fontWeight: '900', flex: 1 }}>{liveClass.title}</Text>
                  <Pressable onPress={() => {
                    const currentDate = new Date(liveClass.scheduledIso);
                    const pad = (value: number) => String(value).padStart(2, '0');
                    setEditingClassId(liveClass.id);
                    setEditingClassTitle(liveClass.title);
                    setEditingScheduledAt(Number.isNaN(currentDate.getTime()) ? '' : `${currentDate.getFullYear()}-${pad(currentDate.getMonth() + 1)}-${pad(currentDate.getDate())}T${pad(currentDate.getHours())}:${pad(currentDate.getMinutes())}`);
                    setEditingDuration(String(liveClass.durationMinutes || 60));
                  }} style={{ borderRadius: 8, backgroundColor: '#ffead8', paddingHorizontal: 10, paddingVertical: 7 }}><Text style={{ color: '#7c2d12', fontSize: 10, fontWeight: '800' }}>Edit</Text></Pressable>
                  <Pressable onPress={() => void toggleClass(liveClass)} disabled={saving} style={{ borderRadius: 8, backgroundColor: liveClass.active ? '#7f1d1d' : '#14532d', paddingHorizontal: 10, paddingVertical: 7, opacity: saving ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '800' }}>{liveClass.active ? 'Deactivate' : 'Activate'}</Text></Pressable>
                  {!liveClass.active && <Pressable onPress={() => confirmDeleteClass(liveClass)} disabled={saving} style={{ borderRadius: 8, backgroundColor: '#7f1d1d', paddingHorizontal: 10, paddingVertical: 7, opacity: saving ? 0.55 : 1 }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '800' }}>Delete</Text></Pressable>}
                </View>
              )}
              <Text style={{ color: '#475569', fontSize: 11 }}>{liveClass.track || 'AEC Online'} · {liveClass.scheduledAtLabel} · {liveClass.durationMinutes} মিনিট · {liveClass.classMode === 'livekit' ? 'AEC LiveKit SFU · ১০০ আসনের লক্ষ্য (যাচাই বাকি)' : liveClass.classMode === 'p2p' ? 'AEC Classroom · ৬ জন' : 'External meeting'}</Text>
              <Text style={{ color: liveClass.active ? '#166534' : '#92400e', fontSize: 10, fontWeight: '900' }}>{liveClass.active ? 'LIVE' : 'SCHEDULED'}</Text>
              {liveClass.classMode === 'p2p' && !liveClass.active ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable onPress={() => void enterClass(liveClass, 'p2p')} style={{ flex: 1, backgroundColor: '#e66d0b', borderRadius: 10, paddingVertical: 11, alignItems: 'center' }}>
                    <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>ছোট ক্লাস · ৬ জন</Text>
                  </Pressable>
                  <Pressable onPress={() => void enterClass(liveClass, 'livekit')} style={{ flex: 1, backgroundColor: '#9a3412', borderRadius: 10, paddingVertical: 11, alignItems: 'center' }}>
                    <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900' }}>LiveKit SFU · ১০০ আসনের লক্ষ্য</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={() => void enterClass(liveClass)} style={{ backgroundColor: '#e66d0b', borderRadius: 10, paddingVertical: 11, alignItems: 'center' }}>
                  <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>
                    {liveClass.classMode === 'livekit' ? 'AEC LiveKit ক্লাসে প্রবেশ করুন' : liveClass.classMode === 'p2p' ? 'AEC Classroom-এ প্রবেশ করুন' : 'মিটিংয়ে যোগ দিন ↗'}
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
          {!loading && !(overview?.liveClasses.length) && <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 20 }}>এখনো কোনো লাইভ ক্লাস তৈরি হয়নি।</Text>}
        </View>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>শিক্ষার্থীদের উপস্থিতি</Text>
            <Text style={{ color: '#475569', fontSize: 10 }}>{(overview?.attendance || []).filter((record) => attendanceStatusFilter === 'all' || record.status === attendanceStatusFilter).filter((record) => [record.studentName, record.courseTitle, record.recordedBy, record.sessionDate, record.id].join(' ').toLowerCase().includes(attendanceSearch.trim().toLowerCase())).length}টি মিলেছে</Text>
          </View>
          <TextInput value={attendanceSearch} onChangeText={setAttendanceSearch} placeholder="শিক্ষার্থী, কোর্স, তারিখ বা রেকর্ড ID দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={{ backgroundColor: '#ffffff', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#ffead8', paddingHorizontal: 10, paddingVertical: 9, fontSize: 11 }} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([['all', 'সব'], ['present', 'উপস্থিত'], ['late', 'বিলম্বে'], ['absent', 'অনুপস্থিত']] as const).map(([status, label]) => (
              <Pressable key={status} onPress={() => setAttendanceStatusFilter(status)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: attendanceStatusFilter === status ? primaryColor : '#fff1e5', alignItems: 'center' }}>
                <Text style={{ color: attendanceStatusFilter === status ? '#ffffff' : '#475569', fontSize: 9, fontWeight: '900' }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {(overview?.attendance || []).filter((record) => attendanceStatusFilter === 'all' || record.status === attendanceStatusFilter).filter((record) => [record.studentName, record.courseTitle, record.recordedBy, record.sessionDate, record.id].join(' ').toLowerCase().includes(attendanceSearch.trim().toLowerCase())).slice(0, 50).map((record) => (
            <View key={record.id} style={{ borderRadius: 13, padding: 12, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5', gap: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900', flex: 1 }}>{record.studentName || 'শিক্ষার্থী'}</Text>
                <Text style={{ color: record.status === 'present' ? '#166534' : record.status === 'late' ? '#92400e' : '#991b1b', fontSize: 10, fontWeight: '900' }}>
                  {record.status === 'present' ? 'উপস্থিত' : record.status === 'late' ? 'বিলম্বে' : 'অনুপস্থিত'}
                </Text>
              </View>
              <Text style={{ color: '#475569', fontSize: 11 }}>{record.courseTitle}</Text>
              <Text style={{ color: '#475569', fontSize: 10 }}>{record.sessionDate} · {record.mode === 'online' ? 'অনলাইন' : 'অফলাইন'} · {record.recordedBy}</Text>
              {user.role === 'admin' && adminPinToken && (
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 5 }}>
                  {([
                    ['present', 'উপস্থিত'],
                    ['late', 'বিলম্বে'],
                    ['absent', 'অনুপস্থিত'],
                  ] as const).map(([status, label]) => (
                    <Pressable key={status} disabled={!!updatingAttendanceId} onPress={() => void correctAttendance(record, status)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: record.status === status ? primaryColor : '#ffead8', opacity: updatingAttendanceId ? 0.55 : 1 }}>
                      <Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>{updatingAttendanceId === record.id ? '…' : label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ))}
          {(overview?.attendance || []).length > 0 && (overview?.attendance || []).filter((record) => attendanceStatusFilter === 'all' || record.status === attendanceStatusFilter).filter((record) => [record.studentName, record.courseTitle, record.recordedBy, record.sessionDate, record.id].join(' ').toLowerCase().includes(attendanceSearch.trim().toLowerCase())).length === 0 && (
            <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 14, backgroundColor: '#ffffff', borderRadius: 13 }}>এই Filter বা Search-এ কোনো রেকর্ড পাওয়া যায়নি।</Text>
          )}
          {!loading && !(overview?.attendance?.length) && (
            <Text style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: 18, backgroundColor: '#ffffff', borderRadius: 13 }}>
              এখনো কোনো উপস্থিতির রেকর্ড নেই।
            </Text>
          )}
        </View>
        <View style={{ gap: 10 }}>
          <Text style={{ color: '#1f2937', fontSize: 15, fontWeight: '900' }}>পরীক্ষা ও অ্যাসাইনমেন্ট</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, borderRadius: 13, padding: 13, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
              <Text style={{ color: '#475569', fontSize: 10 }}>পরীক্ষা</Text>
              <Text style={{ color: '#1f2937', fontSize: 22, fontWeight: '900', marginTop: 4 }}>{overview?.exams.length ?? 0}</Text>
            </View>
            <View style={{ flex: 1, borderRadius: 13, padding: 13, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
              <Text style={{ color: '#475569', fontSize: 10 }}>অ্যাসাইনমেন্ট</Text>
              <Text style={{ color: '#ff9a3d', fontSize: 22, fontWeight: '900', marginTop: 4 }}>{overview?.assignments.length ?? 0}</Text>
            </View>
            <View style={{ flex: 1, borderRadius: 13, padding: 13, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5' }}>
              <Text style={{ color: '#475569', fontSize: 10 }}>জমা পড়েছে</Text>
              <Text style={{ color: '#166534', fontSize: 22, fontWeight: '900', marginTop: 4 }}>{overview?.submissions?.length ?? 0}</Text>
            </View>
          </View>
          {(overview?.exams || []).slice(0, 5).map((exam) => (
            <View key={exam.id} style={{ borderRadius: 12, padding: 12, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ffead8', gap: 4 }}>
              <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '800' }}>{exam.title}</Text>
              <Text style={{ color: '#475569', fontSize: 10 }}>{exam.courseTitle} · {exam.questionCount}টি প্রশ্ন · {exam.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text>
            </View>
          ))}
          {(overview?.assignments || []).slice(0, 5).map((assignment) => (
            <View key={assignment.id} style={{ borderRadius: 12, padding: 12, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ffead8', gap: 4 }}>
              <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '800' }}>{assignment.title}</Text>
              <Text style={{ color: '#475569', fontSize: 10 }}>{assignment.courseTitle} · {assignment.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text>
            </View>
          ))}
          {(overview?.submissions || []).slice(0, 5).map((submission) => (
            <View key={submission.id} style={{ borderRadius: 12, padding: 12, backgroundColor: '#fff1e5', borderWidth: 1, borderColor: '#fff1e5', gap: 4 }}>
              <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '800' }}>{submission.studentName || 'শিক্ষার্থী'} · {submission.assignmentTitle}</Text>
              <Text style={{ color: '#475569', fontSize: 10 }}>{submission.status} · {new Date(submission.submittedAt).toLocaleString()}</Text>
              {submission.grade !== null && <Text style={{ color: '#166534', fontSize: 10 }}>প্রাপ্ত নম্বর: {submission.grade}</Text>}
            </View>
          ))}
          {!loading && !(overview?.exams.length || overview?.assignments.length || overview?.submissions?.length) && (
            <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center', padding: 16, backgroundColor: '#ffffff', borderRadius: 12 }}>এখনো পরীক্ষা বা অ্যাসাইনমেন্টের তথ্য নেই।</Text>
          )}
        </View>
        {!!error && <Text accessibilityRole="alert" style={{ color: '#fecaca', backgroundColor: '#7f1d1d55', borderRadius: 11, padding: 12, fontSize: 12 }}>{error}</Text>}
        <Text style={{ color: '#8293a8', fontSize: 10, lineHeight: 16 }}>cPanel P2P mode: সর্বোচ্চ ৬ জন। বড় ক্লাস এবং NAT-restricted network-এর জন্য ভবিষ্যতে নিজস্ব TURN/SFU server যুক্ত করতে হবে।</Text>
      </ScrollView>
    </View>
  );
}
