import React, { useCallback, useEffect, useRef, useState } from 'react';
import { registerGlobals } from '@livekit/react-native';

registerGlobals();
import { Animated, Easing } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import QRCode from 'react-native-qrcode-svg';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { LiveClassroomScreen } from './src/LiveClassroomScreen';
import { LiveKitNativeClassroomScreen } from './src/LiveKitNativeClassroomScreen';
import { StaffDashboardScreen } from './src/StaffDashboardScreen';
import {
  Course,
  getCatalog,
  getCourseLessons,
  getCurrentUser,
  updateStudentProfile,
  Lesson,
  sessionStore,
  signIn,
  signOut,
  registerStudent,
  verifyStudentEmail,
  resendStudentVerification,
  requestPasswordReset,
  resetPassword,
  ApiUser,
  ApiRequestError,
  markLessonComplete,
  submitLessonQuiz,
  getCourseExams,
  getExamRunner,
  CourseExam,
  ExamRunner,
  submitCourseExam,
  AppHomeSettings,
  AppLiveClass,
  API_BASE_URL,
  getCheckoutQuote,
  submitCheckout,
  getStudentIdCard,
  StudentIdCardResponse,
  verifyAdminPin,
} from './src/api';

type Screen = 'catalog' | 'course';
type AppTab = 'home' | 'courses' | 'live' | 'profile';

export default function App() {
  const { width: viewportWidth } = useWindowDimensions();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [adminPinToken, setAdminPinToken] = useState<string | null>(null);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinBusy, setAdminPinBusy] = useState(false);
  const [adminPinError, setAdminPinError] = useState('');
  const [courses, setCourses] = useState<Course[]>([]);
  const [homeSettings, setHomeSettings] = useState<AppHomeSettings | null>(null);
  const [liveClasses, setLiveClasses] = useState<AppLiveClass[]>([]);
  const [activeClassroom, setActiveClassroom] = useState<AppLiveClass | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [selectedCourseUnlocked, setSelectedCourseUnlocked] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutCoupon, setCheckoutCoupon] = useState('');
  const [checkoutGateway, setCheckoutGateway] = useState('');
  const [checkoutTxId, setCheckoutTxId] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutResult, setCheckoutResult] = useState<{ status: string; txReference: string; payableBdt: number } | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [courseExams, setCourseExams] = useState<CourseExam[]>([]);
  const [activeExam, setActiveExam] = useState<ExamRunner | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examSecondsLeft, setExamSecondsLeft] = useState(0);
  const [examAttempt, setExamAttempt] = useState<ExamRunner['attempts'][number] | null>(null);
  const [examBreakdown, setExamBreakdown] = useState<Array<{questionId:string;selectedIndex:number;correctIndex:number;isCorrect:boolean;explanation:string;marks:number}> | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [progressPercent, setProgressPercent] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{ scorePercent: number; passed: boolean; correctCount: number; totalCount: number; certificateIssued?: string | null } | null>(null);
  const [screen, setScreen] = useState<Screen>('catalog');
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [email, setEmail] = useState('');
  const [registrationPhone, setRegistrationPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [profilePhoneDraft, setProfilePhoneDraft] = useState('');
  const [profileAvatarDraft, setProfileAvatarDraft] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>('login');
  const [verificationSource, setVerificationSource] = useState<'login' | 'register'>('register');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState('');
  const [studentIdCard, setStudentIdCard] = useState<StudentIdCardResponse | null>(null);
  const [idCardLoading, setIdCardLoading] = useState(false);
  const [idCardExporting, setIdCardExporting] = useState(false);
  const idCardQrRefs = useRef<Record<string, any>>({});
  const examAutoSubmitAttemptedRef = useRef(false);
  const examSubmitInFlightRef = useRef(false);

  const loadCatalog = useCallback(async (activeToken?: string) => {
    const result = await getCatalog(activeToken);
    setCourses(Array.isArray(result.courses) ? result.courses : []);
    setHomeSettings(result.settings || null);
    setLiveClasses(result.settings?.appSettings?.liveClassesEnabled === false ? [] : (Array.isArray(result.liveClasses) ? result.liveClasses.filter((item) => item.active) : []));
  }, []);

  const openLiveClass = (item: AppLiveClass) => {
    if (item.classMode === 'p2p' || item.classMode === 'livekit') {
      setError('');
      setActiveClassroom(item);
    } else if (item.meetingLink) {
      void Linking.openURL(item.meetingLink);
    } else {
      setError('এই লাইভ ক্লাসের মিটিং লিংক এখনো দেওয়া হয়নি।');
    }
  };

  const restoreSession = useCallback(async () => {
    try {
      const savedToken = await sessionStore.get();
      if (!savedToken) {
        try { await loadCatalog(); } catch { /* Public homepage content is optional while offline. */ }
        return;
      }

      let currentUser: ApiUser;
      try {
        currentUser = await getCurrentUser(savedToken);
      } catch (restoreError) {
        // Only clear credentials when the server explicitly rejects the session.
        // A timeout, offline device or temporary 5xx must not silently sign out a learner.
        if (restoreError instanceof ApiRequestError && [401, 403].includes(restoreError.status)) {
          await sessionStore.clear();
        } else {
          setError(restoreError instanceof Error
            ? restoreError.message
            : 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। সংযোগ ফিরে এলে আবার চেষ্টা করুন।');
        }
        return;
      }

      if (!['student', 'teacher', 'admin'].includes(currentUser.role)) {
        await sessionStore.clear();
        return;
      }
      setToken(savedToken);
      setUser(currentUser);
      try {
        await loadCatalog(savedToken);
      } catch (catalogError) {
        setError(catalogError instanceof Error
          ? catalogError.message
          : 'হোমপেজের তথ্য লোড করা যায়নি। পরে আবার চেষ্টা করুন।');
      }
    } catch (restoreError) {
      setError(restoreError instanceof Error
        ? restoreError.message
        : 'সেশন পুনরুদ্ধার করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBooting(false);
    }
  }, [loadCatalog]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    if (activeTab !== 'profile' || !token) return;
    let cancelled = false;
    setIdCardLoading(true);
    getStudentIdCard(token)
      .then((result) => { if (!cancelled) setStudentIdCard(result); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'ID Card লোড করা যায়নি।'); })
      .finally(() => { if (!cancelled) setIdCardLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab, token]);

  useEffect(() => {
    if (!activeExam || examAttempt || examSecondsLeft <= 0) return;
    const timer = setInterval(() => setExamSecondsLeft((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => clearInterval(timer);
  }, [activeExam, examAttempt, examSecondsLeft > 0]);

  useEffect(() => {
    if (
      activeExam &&
      examSecondsLeft === 0 &&
      !examAttempt &&
      !busy &&
      !examAutoSubmitAttemptedRef.current
    ) {
      // If another app action is busy at the deadline, retry once it settles.
      // A failed auto-submit remains manually retryable without an infinite loop.
      examAutoSubmitAttemptedRef.current = true;
      void handleSubmitExam(true);
    }
  }, [examSecondsLeft, activeExam, examAttempt, busy]);


  const finishAuthentication = async (signedInUser: ApiUser) => {
    if (!['student', 'teacher', 'admin'].includes(signedInUser.role)) {
      throw new Error('এই অ্যাপে আপাতত Student, Teacher ও Admin account ব্যবহার করা যাবে।');
    }
    const savedToken = await sessionStore.get();
    if (!savedToken) throw new Error('Secure session could not be saved on this device.');
    setToken(savedToken); setUser(signedInUser); await loadCatalog(savedToken);
  };

  const handleRegister = async () => {
    const normalizedPhone = registrationPhone.replace(/[\s()+-]/g, '');
    if (fullName.trim().length < 2 || !email.trim() || password.length < 8) {
      setError('নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড লিখুন।'); return;
    }
    if (registrationPhone.trim() && !/^\d{8,15}$/.test(normalizedPhone)) {
      setError('সঠিক মোবাইল নম্বর লিখুন অথবা ঘরটি খালি রাখুন।'); return;
    }
    setBusy(true); setError('');
    try { await registerStudent(fullName, email, password, registrationPhone.trim()); setVerificationSource('register'); setAuthMode('verify'); setVerificationCode(''); setError('আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।'); }
    catch (err) { setError(err instanceof Error ? err.message : 'রেজিস্ট্রেশন করা যায়নি।'); }
    finally { setBusy(false); }
  };

  const handleVerify = async () => {
    if (!/^\d{6}$/.test(verificationCode.trim())) { setError('৬ সংখ্যার ভেরিফিকেশন কোড লিখুন।'); return; }
    setBusy(true); setError('');
    try { const verifiedUser = await verifyStudentEmail(email, verificationCode); await finishAuthentication(verifiedUser); }
    catch (err) { setError(err instanceof Error ? err.message : 'ইমেইল যাচাই করা যায়নি।'); }
    finally { setBusy(false); }
  };

  const handleResendCode = async () => {
    setBusy(true); setError('');
    try { const result = await resendStudentVerification(email); setError(result.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'কোড পাঠানো যায়নি।'); }
    finally { setBusy(false); }
  };

  const handleRequestPasswordReset = async () => {
    if (!email.trim()) { setError('আপনার অ্যাকাউন্টের ইমেইল লিখুন।'); return; }
    setBusy(true); setError('');
    try { const result = await requestPasswordReset(email); setAuthMode('reset'); setError(result.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'রিকভারি কোড পাঠানো যায়নি।'); }
    finally { setBusy(false); }
  };

  const handleResetPassword = async () => {
    if (!/^\d{6}$/.test(recoveryCode) || newPassword.length < 8) { setError('৬ সংখ্যার কোড ও কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড লিখুন।'); return; }
    setBusy(true); setError('');
    try { const result = await resetPassword(email, recoveryCode, newPassword); setAuthMode('login'); setPassword(''); setRecoveryCode(''); setNewPassword(''); setError(result.message); }
    catch (err) { setError(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'); }
    finally { setBusy(false); }
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError('ইমেইল ও পাসওয়ার্ড লিখুন।');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const signedInUser = await signIn(email, password);
      await finishAuthentication(signedInUser);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 403 && /verify your email/i.test(err.message)) {
        setVerificationSource('login');
        setVerificationCode('');
        setAuthMode('verify');
        setError('আপনার অ্যাকাউন্টের ইমেইল এখনো যাচাই হয়নি। ইমেইলে পাওয়া ৬ সংখ্যার কোড দিন অথবা নতুন কোড পাঠান।');
      } else {
        setError(err instanceof Error ? err.message : 'সাইন ইন করা যায়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExportStudentIdCard = async (card: StudentIdCardResponse['cards'][number]) => {
    if (!studentIdCard) return;
    setIdCardExporting(true);
    try {
      const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const student = studentIdCard.student;
      const configuredLogoUrl = homeSettings?.appSettings?.logoUrl || homeSettings?.logoUrl || '';
      const logoUrl = configuredLogoUrl ? resolveImageUrl(configuredLogoUrl) : '';
      const idCardPrimaryColor = /^#[0-9a-fA-F]{6}$/.test(appPrimaryColor) ? appPrimaryColor : '#c45a12';
      const idCardAccentColor = /^#[0-9a-fA-F]{6}$/.test(appAccentColor) ? appAccentColor : '#ff7900';
      const qrBase64 = await new Promise<string>((resolve) => {
        const qr = idCardQrRefs.current[card.enrollmentId];
        if (qr?.toDataURL) qr.toDataURL((value: string) => resolve(value || ''));
        else resolve('');
      });
      const qrImage = qrBase64 ? `<img class="qr" src="data:image/png;base64,${qrBase64}"/>` : `<div class="qr-link">${escapeHtml(card.verifyUrl)}</div>`;
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        @page { size: 85.6mm 54mm; margin: 0; }
        * { box-sizing: border-box; } body { margin: 0; font-family: Arial, sans-serif; }
        .card { width: 85.6mm; height: 54mm; padding: 4mm; color: #fff; background: ${idCardPrimaryColor}; border: 1mm solid ${idCardAccentColor}; }
        .head { display:flex; align-items:center; border-bottom:1px solid #f6c59e; padding-bottom:2mm; }
        .logo { background:${idCardAccentColor}; padding:2mm; border-radius:3mm; font-weight:bold; width:12mm; height:12mm; text-align:center; } .brand-logo { max-width:12mm; max-height:12mm; object-fit:contain; } .brand { margin-left:3mm; font-size:10pt; font-weight:bold; }
        .sub { color:#ffd1a8; font-size:6pt; margin-top:1mm; } .body { display:flex; gap:3mm; padding-top:3mm; }
        .photo { width:20mm; height:25mm; object-fit:cover; background:#fff; } .qr { width:18mm; height:18mm; } .qr-link { width:18mm; font-size:4pt; word-break:break-all; } .details { font-size:6.5pt; line-height:1.6; }
        .name { font-size:10pt; font-weight:bold; margin-bottom:1mm; } .foot { margin-top:2mm; border-top:1px solid #f6c59e; padding-top:2mm; color:#ffd1a8; font-size:6pt; }
        </style></head><body><div class="card"><div class="head"><div class="logo">${logoUrl ? `<img class="brand-logo" src="${escapeHtml(logoUrl)}"/>` : `AEC`}</div><div class="brand">${escapeHtml(homeSettings?.appSettings?.appName || homeSettings?.brandName || "ALOM'S ENGLISH CENTER")}<div class="sub">OFFICIAL STUDENT IDENTITY</div></div></div><div class="body">
        ${student.photoUrl ? `<img class="photo" src="${escapeHtml(resolveImageUrl(student.photoUrl))}"/>` : '<div class="photo"></div>'}
        <div class="details"><div class="name">${escapeHtml(student.name)}</div>
        Student ID: ${escapeHtml(student.studentId)}<br/>Course: ${escapeHtml(card.courseName)}<br/>Batch: ${escapeHtml(card.batchName)}<br/>Branch: ${escapeHtml(student.branchId || 'AEC')}<br/>Admission: ${escapeHtml(card.admissionDate ? new Date(card.admissionDate).toLocaleDateString() : '—')}</div>
        <div style="margin-left:auto;text-align:center"><div style="font-size:6pt">QR VERIFY</div>${qrImage}</div></div><div class="foot">STATUS: ${escapeHtml(card.status.toUpperCase())} · ALOM'S ENGLISH CENTER</div></div></body></html>`;
      const file = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'AEC Student ID Card' });
      else setError('PDF তৈরি হয়েছে, তবে এই ডিভাইসে Share সুবিধা পাওয়া যায়নি।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ID Card PDF তৈরি করা যায়নি।');
    } finally {
      setIdCardExporting(false);
    }
  };

  const refresh = async () => {
    if (!token) return;
    setRefreshing(true);
    setError('');
    try {
      await loadCatalog(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কোর্স লোড করা যায়নি।');
    } finally {
      setRefreshing(false);
    }
  };

  const openCourse = async (course: Course) => {
    if (!token) return;
    setSelectedCourse(course);
    setScreen('course');
    setBusy(true);
    setError('');
    try {
      const [result, examResult] = await Promise.all([
        getCourseLessons(token, course.id),
        getCourseExams(token, course.id).catch(() => ({ exams: [] as CourseExam[] })),
      ]);
      setLessons(result.lessons || []);
      setSelectedCourseUnlocked(Boolean(result.unlocked));
      setCheckoutOpen(false); setCheckoutCoupon(''); setCheckoutTxId(''); setCheckoutResult(null);
      setCheckoutGateway(homeSettings?.paymentGateways?.find((gateway) => gateway.enabled)?.id || '');
      // Course exams require active enrollment; their 403 response must not block free lesson previews.
      setCourseExams(examResult.exams || []);
      setSelectedLesson(null);
      setQuizAnswers({});
      setQuizResult(null);
      setCompletedLessonIds([]);
      setProgressPercent(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'লেসন লোড করা যায়নি।');
      setLessons([]);
      setCourseExams([]);
      setActiveExam(null);
      setSelectedLesson(null);
    } finally {
      setBusy(false);
    }
  };

  const handleCourseCheckout = async () => {
    if (!token || !selectedCourse) return;
    setBusy(true); setError(''); setCheckoutResult(null);
    try {
      const quoteResponse = await getCheckoutQuote(selectedCourse.id, checkoutCoupon);
      const amount = quoteResponse.quote.payableBdt;
      const gateway = amount === 0 ? 'Direct Free' : checkoutGateway;
      if (amount > 0 && !gateway) throw new Error('এই মুহূর্তে কোনো পেমেন্ট মাধ্যম চালু নেই। Admin Panel থেকে Payment Gateway সক্রিয় করতে হবে।');
      if (amount > 0 && gateway.toLowerCase() !== 'offline' && gateway.toLowerCase() !== 'branch cash' && checkoutTxId.trim().length < 4) {
        throw new Error('পেমেন্টের Transaction ID কমপক্ষে ৪ অক্ষরের লিখুন।');
      }
      const result = await submitCheckout(token, {
        courseId: selectedCourse.id,
        couponCode: checkoutCoupon.trim(),
        gateway,
        txId: checkoutTxId.trim(),
        studentPhone: checkoutPhone.trim(),
      });
      setCheckoutResult({ status: result.status, txReference: result.txReference, payableBdt: result.quote.payableBdt });
      if (result.status === 'verified') {
        setSelectedCourseUnlocked(true);
        setError('অভিনন্দন! ফ্রি কোর্সে আপনার ভর্তি সম্পন্ন হয়েছে।');
        const refreshed = await getCourseLessons(token, selectedCourse.id);
        setLessons(refreshed.lessons || []);
      } else {
        setError('পেমেন্টের তথ্য জমা হয়েছে। Admin যাচাই করার পর কোর্স চালু হবে।');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কোর্সে ভর্তি করা যায়নি।');
    } finally { setBusy(false); }
  };

  const openExam = async (examId: string) => {
    if (!token) return;
    setBusy(true); setError('');
    try {
      const runner = await getExamRunner(token, examId);
      setActiveExam(runner);
      setExamAnswers({});
      setExamAttempt(null);
      setExamBreakdown(null);
      setExamSecondsLeft(Math.max(1, runner.exam.durationMinutes) * 60);
      examAutoSubmitAttemptedRef.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পরীক্ষা খোলা যায়নি।');
    } finally { setBusy(false); }
  };

  const handleSubmitExam = async (autoSubmit = false) => {
    if (!token || !activeExam || examAttempt || busy || examSubmitInFlightRef.current) return;
    examSubmitInFlightRef.current = true;
    setBusy(true); setError('');
    try {
      const result = await submitCourseExam(token, activeExam.exam.id, examAnswers);
      setExamAttempt(result.attempt);
      setExamBreakdown(result.breakdown);
      setExamSecondsLeft(0);
      if (autoSubmit) setError('সময় শেষ হওয়ায় আপনার উত্তর স্বয়ংক্রিয়ভাবে জমা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পরীক্ষা জমা দেওয়া যায়নি।');
    } finally { examSubmitInFlightRef.current = false; setBusy(false); }
  };

  const leaveExam = () => {
    setActiveExam(null); setExamAnswers({}); setExamAttempt(null);
    setExamBreakdown(null); setExamSecondsLeft(0); setError('');
  };

  const handleVerifyAdminPin = async () => {
    if (!token || !adminPinInput.trim()) {
      setAdminPinError('আপনার Admin PIN লিখুন।');
      return;
    }
    setAdminPinBusy(true);
    setAdminPinError('');
    try {
      const verifiedToken = await verifyAdminPin(token, adminPinInput);
      setAdminPinToken(verifiedToken);
      setAdminPinInput('');
    } catch (pinError) {
      setAdminPinError(pinError instanceof Error ? pinError.message : 'Admin PIN যাচাই করা যায়নি।');
    } finally {
      setAdminPinBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!token) return;
    setBusy(true);
    try {
      await signOut(token);
    } finally {
      setToken(null);
      setUser(null);
      setAdminPinToken(null);
      setAdminPinInput('');
      setAdminPinError('');
      setCourses([]);
      setSelectedCourse(null);
      setLessons([]);
      setCourseExams([]);
      setSelectedLesson(null);
      setCompletedLessonIds([]);
      setProgressPercent(0);
      setPassword('');
      setScreen('catalog');
      setBusy(false);
    }
  };


  const openLesson = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setQuizAnswers({});
    setQuizResult(null);
    setError('');
  };

  const openLessonVideo = async () => {
    const videoUrl = selectedLesson?.videoUrl?.trim();
    if (!videoUrl) { setError('এই লেসনের জন্য ভিডিও লিংক দেওয়া নেই।'); return; }
    try {
      const supported = await Linking.canOpenURL(videoUrl);
      if (!supported) throw new Error('এই ভিডিও লিংকটি খোলা যাচ্ছে না।');
      await Linking.openURL(videoUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ভিডিও চালু করা যায়নি।');
    }
  };

  const completeSelectedLesson = async () => {
    if (!token || !selectedCourse || !selectedLesson) return;
    setBusy(true); setError('');
    try {
      const result = await markLessonComplete(token, selectedCourse.id, selectedLesson.id);
      setCompletedLessonIds(result.completedLessonIds || []);
      setProgressPercent(result.progressPercent);
      setError(result.certificateIssued ? 'অভিনন্দন! কোর্স সম্পন্ন হয়েছে। সার্টিফিকেট: ' + result.certificateIssued : 'লেসন সম্পন্ন হিসেবে সংরক্ষণ হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'অগ্রগতি সংরক্ষণ করা যায়নি।');
    } finally { setBusy(false); }
  };

  const submitQuiz = async () => {
    if (!token || !selectedCourse || !selectedLesson) return;
    const questions = selectedLesson.quizQuestions || [];
    if (questions.length === 0) return;
    if (questions.some((question) => typeof quizAnswers[question.id] !== 'number')) {
      setError('সব প্রশ্নের উত্তর নির্বাচন করুন।'); return;
    }
    setBusy(true); setError('');
    try {
      const response = await submitLessonQuiz(token, selectedCourse.id, selectedLesson.id, quizAnswers);
      setQuizResult(response.result);
      if (response.enrollment) {
        setCompletedLessonIds(response.enrollment.completedLessonIds || []);
        setProgressPercent(response.enrollment.progressPercent);
      }
      setError(response.certificateIssued ? 'অভিনন্দন! সার্টিফিকেট তৈরি হয়েছে: ' + response.certificateIssued : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'কুইজ জমা দেওয়া যায়নি।');
    } finally { setBusy(false); }
  };

  const appPrimaryColor = homeSettings?.appSettings?.primaryColor || '#c45a12';
  const appAccentColor = homeSettings?.appSettings?.accentColor || '#ff7900';
  const primaryButtonStyle = [styles.primaryButton, { backgroundColor: appPrimaryColor }];

  if (booting) {
    const brandedLoading = homeSettings?.appSettings?.splashEnabled !== false;
    return <LoadingScreen label={brandedLoading ? (homeSettings?.appSettings?.splashTextBn || 'আপনার অ্যাকাউন্ট যাচাই করা হচ্ছে…') : 'লোড হচ্ছে…'} subLabel={brandedLoading ? homeSettings?.appSettings?.splashTextEn : undefined} logoUrl={brandedLoading ? (homeSettings?.appSettings?.splashLogoUrl || homeSettings?.appSettings?.logoUrl || '/aec-logo.png') : undefined} backgroundColor={brandedLoading ? homeSettings?.appSettings?.splashBackgroundColor : undefined} indicatorColor={appAccentColor} />;
  }

  if (!token || !user) {
    return (
      <SafeAreaView style={styles.safe}>
        <ExpoStatusBar style="dark" />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.loginWrap} keyboardShouldPersistTaps="handled">
            <View style={styles.loginBrand}>
              <Image source={{ uri: resolveImageUrl(homeSettings?.appSettings?.logoUrl || homeSettings?.logoUrl || '/aec-logo.png') }} style={styles.brandLogo} resizeMode="contain" />
              <View style={styles.loginBrandCopy}><Text style={[styles.eyebrow, homeSettings?.appSettings?.primaryColor ? { color: homeSettings.appSettings.primaryColor } : null]}>{homeSettings?.appSettings?.appName || homeSettings?.brandName || "ALOM'S ENGLISH CENTER"}</Text><Text style={styles.loginBrandTag}>{homeSettings?.appSettings?.appTaglineBn || 'শিখুন • অনুশীলন করুন • এগিয়ে যান'}</Text><Text style={{ color: '#64748b', fontSize: 9, marginTop: 2 }}>{homeSettings?.appSettings?.appTaglineEn || 'Learn. Practice. Achieve.'}</Text></View>
            </View>
            <View style={styles.loginPromo}>
              <Text style={styles.loginPromoTitle}>{formatDisplayText(homeSettings?.heroHeadlineBn || 'ইংরেজি শেখা হোক আনন্দে!')}</Text>
              <Text style={styles.loginPromoText}>{formatDisplayText(homeSettings?.heroSubheadlineBn || 'IELTS, Spoken English ও Grammar শেখার সম্পূর্ণ প্রস্তুতি এক জায়গায়।')}</Text>
              {homeSettings?.heroSliders?.find((slide) => slide.active && (slide.mobileImageUrl || slide.imageUrl)) ? <Image source={{ uri: resolveImageUrl((homeSettings.heroSliders.find((slide) => slide.active && (slide.mobileImageUrl || slide.imageUrl))?.mobileImageUrl || homeSettings.heroSliders.find((slide) => slide.active && slide.imageUrl)?.imageUrl) as string) }} style={styles.loginPromoImage} resizeMode="cover" /> : null}
              {homeSettings?.teachers?.find((teacher) => teacher.active && teacher.imageUrl) ? <View style={styles.loginTeacher}><Image source={{ uri: resolveImageUrl(homeSettings.teachers.find((teacher) => teacher.active && teacher.imageUrl)?.imageUrl as string) }} style={styles.loginTeacherImage} resizeMode="cover" /><View style={styles.loginTeacherCopy}><Text style={styles.loginTeacherName}>{homeSettings.teachers.find((teacher) => teacher.active)?.nameBn || homeSettings.teachers.find((teacher) => teacher.active)?.name || 'আপনার শিক্ষক'}</Text><Text style={styles.loginTeacherTitle}>{homeSettings.teachers.find((teacher) => teacher.active)?.titleBn || 'আপনার শেখার সঙ্গী'}</Text></View></View> : null}
            </View>
            <Text style={styles.eyebrow}>ALOM'S ENGLISH CENTER</Text>
            {authMode === 'forgot' || authMode === 'reset' ? <Text style={styles.title}>পাসওয়ার্ড পুনরুদ্ধার</Text> : authMode === 'verify' ? <Text style={styles.title}>ইমেইল যাচাই করুন।</Text> : authMode === 'register' ? <Text style={styles.title}>নতুন অ্যাকাউন্ট খুলুন।</Text> : <View style={{ marginTop: 12 }}><Text style={[styles.title, { marginTop: 0 }]}>শেখা শুরু হোক</Text><Text style={[styles.title, { marginTop: 0 }]}>আজ থেকেই।</Text></View>}
            <Text style={styles.subtitle}>{authMode === 'verify' ? email + ' ঠিকানায় পাঠানো কোডটি দিন।' : 'আপনার AEC অ্যাকাউন্ট দিয়ে প্রবেশ করুন অথবা নতুন শিক্ষার্থী অ্যাকাউন্ট খুলুন।'}</Text>
            <View style={styles.form}>
              {authMode === 'register' && <>
                <Text style={styles.label}>পূর্ণ নাম</Text><TextInput placeholder="আপনার নাম" placeholderTextColor="#64748b" value={fullName} onChangeText={setFullName} style={styles.input} />
                <Text style={styles.label}>মোবাইল নম্বর (ঐচ্ছিক)</Text><TextInput accessibilityLabel="মোবাইল নম্বর" keyboardType="phone-pad" autoComplete="tel" placeholder="01XXXXXXXXX" placeholderTextColor="#64748b" value={registrationPhone} onChangeText={setRegistrationPhone} editable={!busy} style={styles.input} />
                <Text style={styles.helper}>মোবাইল নম্বরটি আপাতত যোগাযোগের তথ্য হিসেবে সংরক্ষিত হবে। ফোন নম্বর যাচাই (SMS OTP) চালু না হওয়া পর্যন্ত ইমেইল দিয়েই সাইন ইন করতে হবে।</Text>
              </>}
              {authMode !== 'verify' && <>
                <Text style={styles.label}>ইমেইল</Text><TextInput accessibilityLabel="ইমেইল" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="আপনার ইমেইল" placeholderTextColor="#64748b" value={email} onChangeText={setEmail} editable={!busy} style={styles.input} />
                {(authMode === 'login' || authMode === 'register') && <><Text style={styles.label}>পাসওয়ার্ড</Text><TextInput accessibilityLabel="পাসওয়ার্ড" autoCapitalize="none" autoComplete={authMode === 'register' ? 'new-password' : 'password'} placeholder={authMode === 'register' ? 'কমপক্ষে ৮ অক্ষর' : 'আপনার পাসওয়ার্ড'} placeholderTextColor="#64748b" secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={authMode === 'register' ? handleRegister : handleSignIn} style={styles.input} /></>}
                {authMode === 'reset' && <><Text style={styles.label}>৬ সংখ্যার রিকভারি কোড</Text><TextInput keyboardType="number-pad" maxLength={6} value={recoveryCode} onChangeText={setRecoveryCode} placeholder="000000" placeholderTextColor="#64748b" style={styles.input} /><Text style={styles.label}>নতুন পাসওয়ার্ড</Text><TextInput secureTextEntry value={newPassword} onChangeText={setNewPassword} placeholder="কমপক্ষে ৮ অক্ষর" placeholderTextColor="#64748b" style={styles.input} /></>}
              </>}
              {authMode === 'verify' && <><Text style={styles.label}>৬ সংখ্যার কোড</Text><TextInput accessibilityLabel="ভেরিফিকেশন কোড" keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor="#64748b" value={verificationCode} onChangeText={setVerificationCode} style={styles.input} /></>}
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <Pressable accessibilityRole="button" disabled={busy} onPress={authMode === 'verify' ? handleVerify : authMode === 'register' ? handleRegister : authMode === 'forgot' ? handleRequestPasswordReset : authMode === 'reset' ? handleResetPassword : handleSignIn} style={({ pressed }) => [primaryButtonStyle, pressed && styles.pressed, busy && styles.disabled]}>
                {busy ? <ActivityIndicator color="#06252a" /> : <Text style={styles.primaryButtonText}>{authMode === 'verify' ? 'ইমেইল যাচাই করুন' : authMode === 'register' ? 'অ্যাকাউন্ট তৈরি করুন' : authMode === 'forgot' ? 'রিকভারি কোড পাঠান' : authMode === 'reset' ? 'নতুন পাসওয়ার্ড সংরক্ষণ করুন' : 'সাইন ইন করুন'}</Text>}
              </Pressable>
              {authMode === 'login' && <Pressable disabled={busy} onPress={() => { setAuthMode('forgot'); setError(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>পাসওয়ার্ড ভুলে গেছেন?</Text></Pressable>}
              {(authMode === 'forgot' || authMode === 'reset') && <Pressable onPress={() => { setAuthMode('login'); setError(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>লগইনে ফিরে যান</Text></Pressable>}
              {authMode === 'verify' ? <Pressable disabled={busy} onPress={handleResendCode} style={styles.authSwitch}><Text style={styles.authSwitchText}>নতুন কোড পাঠান</Text></Pressable> : (authMode !== 'login' || homeSettings?.appSettings?.studentRegistrationEnabled !== false) ? <Pressable disabled={busy} onPress={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>{authMode === 'login' ? 'নতুন শিক্ষার্থী? অ্যাকাউন্ট খুলুন' : 'আগে থেকেই অ্যাকাউন্ট আছে? সাইন ইন'}</Text></Pressable> : null}
              {authMode === 'verify' && <Pressable onPress={() => { setAuthMode(verificationSource); setError(''); setVerificationCode(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>{verificationSource === 'login' ? 'সাইন ইন-এ ফিরে যান' : 'রেজিস্ট্রেশনে ফিরে যান'}</Text></Pressable>}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (activeClassroom && token) {
    const canManageClass = user?.role === 'teacher' || user?.role === 'admin';
    if (activeClassroom.classMode === 'livekit') {
      return <LiveKitNativeClassroomScreen token={token} liveClass={activeClassroom} userRole={user?.role || 'student'} canEnd={canManageClass} primaryColor={appPrimaryColor} accentColor={appAccentColor} onClose={() => setActiveClassroom(null)} />;
    }
    return <LiveClassroomScreen token={token} liveClass={activeClassroom} canEnd={canManageClass} primaryColor={appPrimaryColor} accentColor={appAccentColor} onClose={() => setActiveClassroom(null)} />;
  }

  if (token && user?.role !== 'admin' && user && (homeSettings?.appSettings?.appEnabled === false || homeSettings?.appSettings?.maintenanceMode === true)) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: '#07132f', justifyContent: 'center', padding: 24 }}>
      <View style={{ backgroundColor: '#0f2348', borderColor: '#f97316', borderWidth: 1, borderRadius: 22, padding: 24, gap: 12 }}>
        <Text style={{ color: '#fb923c', fontSize: 12, fontWeight: '900', letterSpacing: 1.2 }}>AEC APP NOTICE</Text>
        <Text style={{ color: '#fff', fontSize: 22, fontWeight: '900' }}>সাময়িক বিরতি</Text>
        <Text style={{ color: '#e2e8f0', fontSize: 14, lineHeight: 22 }}>{homeSettings?.appSettings?.maintenanceMessageBn || 'অ্যাপটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'}</Text>
        {!!homeSettings?.appSettings?.maintenanceMessageEn && <Text style={{ color: '#94a3b8', fontSize: 11, lineHeight: 18 }}>{homeSettings.appSettings.maintenanceMessageEn}</Text>}
        <Pressable onPress={() => void handleSignOut()} style={{ backgroundColor: '#f97316', padding: 13, borderRadius: 10, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '900' }}>লগআউট</Text></Pressable>
      </View>
    </SafeAreaView>;
  }

  if (token && user?.role === 'teacher' && homeSettings?.appSettings?.teacherPortalEnabled === false) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: '#fff7ed', justifyContent: 'center', padding: 24 }}>
      <View style={{ backgroundColor: '#ffffff', borderRadius: 20, padding: 22, gap: 12 }}>
        <Text style={{ color: '#c45a12', fontSize: 20, fontWeight: '900' }}>Teacher Portal সাময়িক বন্ধ</Text>
        <Text style={{ color: '#475569', fontSize: 13, lineHeight: 20 }}>অ্যাডমিন আপাতত Teacher Portal বন্ধ রেখেছেন। বিস্তারিত জানতে প্রতিষ্ঠানের সঙ্গে যোগাযোগ করুন।</Text>
        <Pressable onPress={() => void handleSignOut()} style={{ backgroundColor: '#c45a12', padding: 13, borderRadius: 10, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '900' }}>লগআউট</Text></Pressable>
      </View>
    </SafeAreaView>;
  }

  if (token && user?.role === 'admin' && !adminPinToken) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#07132f', justifyContent: 'center', padding: 24 }}>
        <ExpoStatusBar style="light" />
        <View style={{ backgroundColor: '#0f2348', borderColor: '#f97316', borderWidth: 1, borderRadius: 24, padding: 24, gap: 14 }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(249,115,22,0.14)', borderColor: 'rgba(251,146,60,0.35)', borderWidth: 1, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 }}>
            <Text style={{ color: '#fdba74', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 }}>AEC SECURE ADMIN</Text>
          </View>
          <Text style={{ color: '#fff', fontSize: 25, fontWeight: '900' }}>Admin PIN যাচাই</Text>
          <Text style={{ color: '#cbd5e1', fontSize: 13, lineHeight: 21 }}>Admin Studio খুলতে আপনার গোপন Admin PIN লিখুন। PIN শুধু যাচাইয়ের জন্য পাঠানো হবে এবং অ্যাপের মধ্যে সংরক্ষণ করা হবে না।</Text>
          <TextInput
            value={adminPinInput}
            onChangeText={setAdminPinInput}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={32}
            placeholder="Admin PIN"
            placeholderTextColor="#94a3b8"
            returnKeyType="done"
            onSubmitEditing={() => void handleVerifyAdminPin()}
            style={{ borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 13, paddingHorizontal: 15, paddingVertical: 14, color: '#fff', backgroundColor: '#07132f', fontSize: 18, letterSpacing: 5 }}
          />
          {!!adminPinError && <Text accessibilityRole="alert" style={{ color: '#fda4af', fontSize: 12 }}>{adminPinError}</Text>}
          <Pressable disabled={adminPinBusy || !adminPinInput.trim()} onPress={() => void handleVerifyAdminPin()} style={{ backgroundColor: '#f97316', borderRadius: 13, paddingVertical: 14, alignItems: 'center', opacity: adminPinBusy || !adminPinInput.trim() ? 0.55 : 1 }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 14 }}>{adminPinBusy ? 'যাচাই হচ্ছে…' : 'Verify PIN & Open Admin Studio'}</Text>
          </Pressable>
          <Pressable onPress={() => void handleSignOut()} style={{ alignItems: 'center', paddingVertical: 8 }}>
            <Text style={{ color: '#cbd5e1', fontSize: 12, fontWeight: '700' }}>লগআউট</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (token && (user?.role === 'teacher' || user?.role === 'admin')) {
    return <StaffDashboardScreen token={token} user={user} adminPinToken={adminPinToken || undefined} onSignOut={handleSignOut} primaryColor={appPrimaryColor} accentColor={appAccentColor} />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Image source={{ uri: resolveImageUrl(homeSettings?.appSettings?.logoUrl || homeSettings?.logoUrl || '/aec-logo.png') }} style={styles.headerLogo} resizeMode="contain" />
          <View><Text style={[styles.brandName, homeSettings?.appSettings?.primaryColor ? { color: homeSettings.appSettings.primaryColor } : null]}>{homeSettings?.appSettings?.appName || homeSettings?.brandName || 'Alom’s English Center'}</Text><Text style={styles.brandCaption}>{homeSettings?.appSettings?.appTaglineBn || homeSettings?.brandTaglineBn || 'শেখা শুরু হোক আজ থেকেই'}</Text></View>
        </View>
        <Pressable accessibilityRole="button" onPress={handleSignOut} style={styles.logoutButton}>
          <Text style={styles.logoutText}>লগআউট</Text>
        </Pressable>
      </View>

      {screen === 'course' && selectedCourse ? (
        <View style={styles.flex}>
          <Pressable onPress={() => setScreen('catalog')} style={styles.backButton}>
            <Text style={styles.backText}>‹  সব কোর্সে ফিরে যান</Text>
          </Pressable>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.sectionEyebrow}>COURSE CONTENT</Text>
            <Text style={styles.courseTitle}>{selectedCourse.title}</Text>
            <View style={styles.progressCard}>
              <View style={styles.progressTop}><Text style={styles.progressLabel}>আপনার অগ্রগতি</Text><Text style={styles.progressValue}>{progressPercent}%</Text></View>
              <View style={styles.progressTrack}><View style={[styles.progressFill, { backgroundColor: appAccentColor, width: (progressPercent + '%') as `${number}%` }]} /></View>
              <Text style={styles.progressCaption}>{completedLessonIds.length} / {lessons.length} টি লেসন সম্পন্ন</Text>
            </View>
            {!selectedCourseUnlocked && homeSettings?.appSettings?.paymentsEnabled !== false ? <View style={styles.checkoutCard}>
              <Text style={styles.checkoutHeading}>কোর্সে ভর্তি হন</Text>
              <Text style={styles.checkoutPrice}>৳{Math.max(0, Number(selectedCourse.priceBdt ?? selectedCourse.price ?? 0)).toLocaleString('en-BD')}</Text>
              <Text style={styles.checkoutHint}>কোর্সের বর্তমান মূল্য সার্ভার থেকে যাচাই করে ভর্তি সম্পন্ন হবে।</Text>
              {checkoutResult ? <View style={styles.checkoutResult}><Text style={styles.checkoutResultTitle}>{checkoutResult.status === 'verified' ? 'ভর্তি নিশ্চিত হয়েছে' : 'পেমেন্ট যাচাইয়ের অপেক্ষায়'}</Text><Text style={styles.checkoutHint}>রেফারেন্স: {checkoutResult.txReference} · ৳{checkoutResult.payableBdt}</Text></View> : null}
              {!checkoutOpen ? <Pressable onPress={() => setCheckoutOpen(true)} style={primaryButtonStyle}><Text style={styles.primaryButtonText}>ভর্তি / কোর্স কিনুন</Text></Pressable> : <>
                <Text style={styles.checkoutLabel}>কুপন কোড (ঐচ্ছিক)</Text>
                <TextInput value={checkoutCoupon} onChangeText={setCheckoutCoupon} placeholder="কুপন কোড" placeholderTextColor="#94a3b8" autoCapitalize="characters" style={styles.checkoutInput} editable={!busy} />
                <Text style={styles.checkoutLabel}>পেমেন্ট মাধ্যম</Text>
                {(homeSettings?.paymentGateways || []).filter((gateway) => gateway.enabled).map((gateway) => <Pressable key={gateway.id} onPress={() => setCheckoutGateway(gateway.id)} style={[styles.gatewayOption, checkoutGateway === gateway.id && styles.gatewaySelected]}><Text style={styles.gatewayName}>{gateway.label}</Text><Text style={styles.gatewayInstructions}>{gateway.instructionsBn}</Text>{!!gateway.accountInfo && <Text style={styles.gatewayAccount}>{gateway.accountInfo}</Text>}</Pressable>)}
                {(homeSettings?.paymentGateways || []).filter((gateway) => gateway.enabled).length === 0 && Number(selectedCourse.priceBdt ?? selectedCourse.price ?? 0) > 0 ? <Text style={styles.checkoutWarning}>কোনো পেমেন্ট মাধ্যম সক্রিয় নেই। Admin Panel থেকে Payment Gateway চালু করতে হবে।</Text> : null}
                <Text style={styles.checkoutLabel}>মোবাইল নম্বর (ঐচ্ছিক)</Text>
                <TextInput value={checkoutPhone} onChangeText={setCheckoutPhone} placeholder="01XXXXXXXXX" placeholderTextColor="#94a3b8" keyboardType="phone-pad" style={styles.checkoutInput} editable={!busy} />
                <Text style={styles.checkoutLabel}>Transaction ID</Text>
                <TextInput value={checkoutTxId} onChangeText={setCheckoutTxId} placeholder="পেমেন্টের Transaction ID" placeholderTextColor="#94a3b8" autoCapitalize="characters" style={styles.checkoutInput} editable={!busy} />
                <Pressable disabled={busy} onPress={() => void handleCourseCheckout()} style={[primaryButtonStyle, busy && styles.disabled]}><Text style={styles.primaryButtonText}>{busy ? 'যাচাই হচ্ছে…' : 'ভর্তি নিশ্চিত করুন'}</Text></Pressable>
                <Text style={styles.checkoutHint}>আপনার দেওয়া মূল্য নয়—সার্ভার থেকে হিসাব করা মূল্যই গ্রহণ করা হবে। পেইড কোর্স Admin payment verification-এর পর চালু হবে।</Text>
              </>}
            </View> : null}
            {!!error && <Text style={styles.error}>{error}</Text>}
            {activeExam ? (
              <View style={styles.examSection}>
                <Pressable onPress={leaveExam} style={styles.backButton}><Text style={styles.backText}>‹  পরীক্ষার তালিকায় ফিরুন</Text></Pressable>
                <Text style={styles.sectionTitle}>{activeExam.exam.titleBn || activeExam.exam.title}</Text>
                <Text style={styles.examMeta}>সময় বাকি: {Math.floor(examSecondsLeft / 60)}:{String(examSecondsLeft % 60).padStart(2, '0')} · পাস নম্বর {activeExam.exam.passMarkPercent}%</Text>
                {activeExam.exam.questions.map((question, index) => (
                  <View key={question.id} style={styles.examCard}>
                    <Text style={styles.examTitle}>{index + 1}. {question.prompt}</Text>
                    {question.options.map((option, optionIndex) => (
                      <Pressable key={optionIndex} disabled={!!examAttempt} onPress={() => setExamAnswers((previous) => ({ ...previous, [question.id]: optionIndex }))} style={[styles.answerOption, examAnswers[question.id] === optionIndex && styles.answerSelected]}>
                        <Text style={styles.answerText}>{String.fromCharCode(65 + optionIndex)}. {option}</Text>
                      </Pressable>
                    ))}
                    {!!examBreakdown?.find((item) => item.questionId === question.id)?.explanation && <Text style={styles.examHint}>ব্যাখ্যা: {examBreakdown.find((item) => item.questionId === question.id)?.explanation}</Text>}
                  </View>
                ))}
                {examAttempt ? (
                  <View style={styles.resultCard}>
                    <Text style={styles.resultTitle}>{examAttempt.passed ? 'অভিনন্দন! পরীক্ষায় উত্তীর্ণ' : 'আরও অনুশীলন করুন'}</Text>
                    <Text style={styles.resultText}>স্কোর: {examAttempt.scorePercent}% · নম্বর: {examAttempt.earnedMarks}/{examAttempt.totalMarks}</Text>
                    <Pressable onPress={leaveExam} style={primaryButtonStyle}><Text style={styles.primaryButtonText}>পরীক্ষার তালিকায় ফিরুন</Text></Pressable>
                  </View>
                ) : (
                  <Pressable disabled={busy} onPress={() => void handleSubmitExam(false)} style={[primaryButtonStyle, busy && styles.disabled]}><Text style={styles.primaryButtonText}>{busy ? 'জমা হচ্ছে…' : 'পরীক্ষা জমা দিন'}</Text></Pressable>
                )}
              </View>
            ) : (
            <>
            {!selectedLesson && courseExams.length > 0 && (
              <View style={styles.examSection}>
                <Text style={styles.sectionTitle}>কোর্স পরীক্ষা</Text>
                <Text style={styles.examHint}>আপনার কোর্সের প্রকাশিত পরীক্ষাগুলো এখানে দেখুন। পরীক্ষা সার্ভার থেকে যাচাই করা হয়।</Text>
                {courseExams.map((exam) => (
                  <View key={exam.id} style={styles.examCard}>
                    <Text style={styles.examTitle}>{exam.titleBn || exam.title}</Text>
                    {!!exam.description && <Text style={styles.examHint}>{exam.description}</Text>}
                    <Text style={styles.examMeta}>{exam.questionCount || 0}টি প্রশ্ন · {exam.durationMinutes} মিনিট · পাস নম্বর {exam.passMarkPercent}%</Text>
                    <Text style={styles.examStatus}>{exam.active ? 'প্রকাশিত' : 'বন্ধ'}</Text>
                    <Pressable disabled={!exam.active || busy} onPress={() => void openExam(exam.id)} style={[primaryButtonStyle, (!exam.active || busy) && styles.disabled]}>
                      <Text style={styles.primaryButtonText}>পরীক্ষা শুরু করুন</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
            {selectedLesson ? (
              <View style={styles.lessonDetail}>
                <Pressable onPress={() => { setSelectedLesson(null); setError(''); }} style={styles.backButton}><Text style={styles.backText}>‹  লেসন তালিকায় ফিরুন</Text></Pressable>
                <Text style={styles.lessonDetailTitle}>{selectedLesson.title}</Text>
                <Text style={styles.lessonMeta}>{selectedLesson.moduleTitle || 'Lesson'} · {selectedLesson.durationMinutes || 10} মিনিট</Text>
                {!!(selectedLesson.videoUrl || '').trim() && <Pressable onPress={openLessonVideo} style={primaryButtonStyle}><Text style={styles.primaryButtonText}>▶  ভিডিও ক্লাস চালু করুন</Text></Pressable>}
                {!!(selectedLesson.lectureNotes || selectedLesson.notesMarkdown) && <View style={styles.notesCard}><Text style={styles.sectionTitle}>ক্লাস নোট</Text><Text style={styles.notesText}>{selectedLesson.lectureNotes || selectedLesson.notesMarkdown}</Text></View>}
                {(selectedLesson.quizQuestions || []).length > 0 && <>
                  <Text style={styles.sectionTitle}>লেসন কুইজ</Text>
                  {(selectedLesson.quizQuestions || []).map((question, qIndex) => <View key={question.id} style={styles.questionCard}>
                    <Text style={styles.questionText}>{qIndex + 1}. {question.question}</Text>
                    {question.options.map((option, optionIndex) => <Pressable key={optionIndex} onPress={() => { setQuizAnswers((previous) => ({ ...previous, [question.id]: optionIndex })); setQuizResult(null); }} style={[styles.answerOption, quizAnswers[question.id] === optionIndex && styles.answerSelected]}>
                      <Text style={styles.answerText}>{String.fromCharCode(65 + optionIndex)}. {option}</Text>
                    </Pressable>)}
                  </View>)}
                  <Pressable disabled={busy} onPress={submitQuiz} style={[primaryButtonStyle, busy && styles.disabled]}><Text style={styles.primaryButtonText}>কুইজ জমা দিন</Text></Pressable>
                  {quizResult && <View style={styles.resultCard}><Text style={styles.resultTitle}>{quizResult.passed ? 'অভিনন্দন! কুইজে উত্তীর্ণ' : 'আবার চেষ্টা করুন'}</Text><Text style={styles.resultText}>স্কোর: {quizResult.scorePercent}% · সঠিক: {quizResult.correctCount}/{quizResult.totalCount}</Text></View>}
                </>}
                <Pressable disabled={busy || completedLessonIds.includes(selectedLesson.id)} onPress={completeSelectedLesson} style={[styles.completeButton, (busy || completedLessonIds.includes(selectedLesson.id)) && styles.disabled]}>
                  <Text style={styles.completeButtonText}>{completedLessonIds.includes(selectedLesson.id) ? '✓  লেসন সম্পন্ন' : 'লেসন সম্পন্ন হিসেবে চিহ্নিত করুন'}</Text>
                </Pressable>
              </View>
            ) : busy ? <ActivityIndicator color="#ff7900" style={styles.loader} /> : lessons.length ? lessons.map((lesson, index) => (
              <Pressable key={lesson.id} onPress={() => openLesson(lesson)} style={({ pressed }) => [styles.lessonCard, pressed && styles.pressed]}>
                <View style={styles.lessonNumber}><Text style={styles.lessonNumberText}>{completedLessonIds.includes(lesson.id) ? '✓' : index + 1}</Text></View>
                <View style={styles.lessonInfo}>
                  <Text style={styles.lessonTitle}>{lesson.title}</Text>
                  <Text style={styles.lessonMeta}>{lesson.moduleTitle || 'Lesson'} · {lesson.durationMinutes || 10} মিনিট</Text>
                </View>
                <Text style={styles.lessonType}>{lesson.isFreePreview ? 'PREVIEW' : (lesson.type || 'LESSON').toUpperCase()}</Text>
              </Pressable>
            )) : <Text style={styles.emptyText}>এই কোর্সে এখনো কোনো প্রকাশিত লেসন নেই।</Text>}
            </>)}
          </ScrollView>
        </View>
      ) : activeTab === 'profile' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.profileHero}>
            <View style={styles.profileAvatar}>{typeof user.avatarUrl === 'string' && user.avatarUrl ? <Image source={{ uri: resolveImageUrl(user.avatarUrl) }} style={styles.profileAvatarImage} resizeMode="cover" /> : <Text style={styles.profileAvatarText}>{(user.displayName || 'S').trim().charAt(0).toUpperCase()}</Text>}</View>
            <Text style={styles.profileName}>{user.displayName || 'শিক্ষার্থী'}</Text>
            <Text style={styles.profileRole}>AEC Student Account</Text>
          </View>
          {(() => {
            const completed = [Boolean(user.displayName?.trim()), Boolean(user.email?.trim()), Boolean(typeof user.phone === 'string' && user.phone.trim()), Boolean(typeof user.avatarUrl === 'string' && user.avatarUrl.trim())].filter(Boolean).length;
            const percent = Math.round(completed / 4 * 100);
            return <View style={{ backgroundColor: '#fff7ed', borderColor: '#fed7aa', borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 16, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: '#7c2d12', fontSize: 15, fontWeight: '900' }}>আপনার প্রোফাইল</Text>
                <Text style={{ color: '#c45a12', fontSize: 12, fontWeight: '900' }}>{percent}% সম্পন্ন</Text>
              </View>
              <View style={{ height: 7, borderRadius: 8, backgroundColor: '#ffedd5', overflow: 'hidden' }}><View style={{ height: 7, width: `${percent}%` as `${number}%`, backgroundColor: '#ff7900', borderRadius: 8 }} /></View>
              <Text style={{ color: '#7c2d12', fontSize: 11 }}>নাম ও ইমেইল তৈরি আছে। মোবাইল ও প্রোফাইল ছবি পরে যোগ করতে পারবেন।</Text>
              <Pressable onPress={() => { setProfileNameDraft(user.displayName || ''); setProfilePhoneDraft(typeof user.phone === 'string' ? user.phone : ''); setProfileAvatarDraft(typeof user.avatarUrl === 'string' ? user.avatarUrl : ''); setProfileEditing((value) => !value); }} style={{ alignSelf: 'flex-start', backgroundColor: '#ff7900', borderRadius: 9, paddingHorizontal: 14, paddingVertical: 9 }}>
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900' }}>{profileEditing ? 'এডিট বন্ধ করুন' : 'প্রোফাইল সম্পূর্ণ করুন / Edit'}</Text>
              </Pressable>
              {profileEditing && <View style={{ gap: 7, marginTop: 4 }}>
                <Text style={styles.profileLabel}>আপনার নাম</Text>
                <TextInput value={profileNameDraft} onChangeText={setProfileNameDraft} placeholder="পূর্ণ নাম" placeholderTextColor="#94a3b8" style={styles.input} maxLength={100} />
                <Text style={styles.profileLabel}>মোবাইল নম্বর (ঐচ্ছিক)</Text>
                <TextInput value={profilePhoneDraft} onChangeText={setProfilePhoneDraft} placeholder="01XXXXXXXXX" placeholderTextColor="#94a3b8" keyboardType="phone-pad" style={styles.input} maxLength={24} />
                <Text style={styles.profileLabel}>প্রোফাইল ছবির URL (ঐচ্ছিক)</Text>
                <TextInput value={profileAvatarDraft} onChangeText={setProfileAvatarDraft} placeholder="https://..." placeholderTextColor="#94a3b8" autoCapitalize="none" keyboardType="url" style={styles.input} />
                <Text style={{ color: '#64748b', fontSize: 10 }}>মোবাইল নম্বর যোগ করলেই সেটি যাচাইকৃত হবে না। ভবিষ্যতে OTP যাচাই চালু হলে আলাদাভাবে যাচাই করা যাবে।</Text>
                <Pressable disabled={profileSaving} onPress={async () => {
                  if (profileNameDraft.trim().length < 2) { setError('নাম কমপক্ষে ২ অক্ষরের হতে হবে।'); return; }
                  setProfileSaving(true); setError('');
                  try {
                    const updated = await updateStudentProfile(token!, { displayName: profileNameDraft.trim(), phone: profilePhoneDraft.trim(), avatarUrl: profileAvatarDraft.trim() });
                    setUser(updated); setProfileEditing(false);
                  } catch (profileError) { setError(profileError instanceof Error ? profileError.message : 'প্রোফাইল সংরক্ষণ করা যায়নি।'); }
                  finally { setProfileSaving(false); }
                }} style={{ backgroundColor: '#c45a12', borderRadius: 10, padding: 12, alignItems: 'center', opacity: profileSaving ? 0.6 : 1 }}>
                  <Text style={{ color: '#ffffff', fontWeight: '900' }}>{profileSaving ? 'সংরক্ষণ হচ্ছে…' : 'প্রোফাইল সংরক্ষণ করুন'}</Text>
                </Pressable>
              </View>}
            </View>;
          })()}
          <Text style={styles.sectionTitle}>আমার Student ID Card</Text>
          {idCardLoading ? <ActivityIndicator color="#ff7900" style={styles.loader} /> : studentIdCard?.issued ? studentIdCard.cards.map((card) => (
            <View key={card.enrollmentId} style={[styles.studentIdCard, { backgroundColor: appPrimaryColor, borderColor: appAccentColor }]}>
              <View style={styles.studentIdHeader}>
                <View style={[styles.studentIdLogo, { backgroundColor: appAccentColor }]}>{(homeSettings?.appSettings?.logoUrl || homeSettings?.logoUrl) ? <Image source={{ uri: resolveImageUrl(homeSettings?.appSettings?.logoUrl || homeSettings?.logoUrl || '') }} style={styles.studentIdLogoImage} resizeMode="contain" /> : <Text style={styles.studentIdLogoText}>AEC</Text>}</View>
                <View style={styles.studentIdBrand}><Text style={styles.studentIdBrandTitle}>{homeSettings?.appSettings?.appName || homeSettings?.brandName || "ALOM'S ENGLISH CENTER"}</Text><Text style={styles.studentIdBrandSub}>OFFICIAL STUDENT IDENTITY</Text></View>
              </View>
              <View style={styles.studentIdBody}>
                {studentIdCard.student.photoUrl ? <Image source={{ uri: resolveImageUrl(studentIdCard.student.photoUrl) }} style={styles.studentIdPhoto} resizeMode="cover" /> : <View style={styles.studentIdPhotoFallback}><Text style={styles.studentIdPhotoInitial}>{(studentIdCard.student.name || 'S').charAt(0).toUpperCase()}</Text></View>}
                <View style={styles.studentIdDetails}>
                  <Text style={styles.studentIdName}>{studentIdCard.student.name}</Text>
                  <Text style={styles.studentIdMeta}>Student ID: {studentIdCard.student.studentId}</Text>
                  <Text style={styles.studentIdMeta}>Course: {card.courseName}</Text>
                  <Text style={styles.studentIdMeta}>Batch: {card.batchName}</Text>
                  <Text style={styles.studentIdMeta}>Branch: {studentIdCard.student.branchId || 'AEC'}</Text>
                  <Text style={styles.studentIdMeta}>Admission: {card.admissionDate ? new Date(card.admissionDate).toLocaleDateString() : '—'}</Text>
                </View>
              </View>
              <View style={styles.studentIdQrRow}>
                <View style={styles.studentIdQr}><QRCode value={card.verifyUrl} size={84} backgroundColor="#ffffff" color="#c45a12" getRef={(node: any) => { if (node) idCardQrRefs.current[card.enrollmentId] = node; }} /></View>
                <View style={styles.studentIdQrCopy}><Text style={styles.studentIdQrTitle}>QR দিয়ে যাচাই করুন</Text><Text style={styles.studentIdQrHint}>স্ক্যান করলে কার্ডের বর্তমান বৈধতা যাচাই হবে</Text></View>
              </View>
              <Pressable accessibilityRole="button" disabled={idCardExporting} onPress={() => void handleExportStudentIdCard(card)} style={[styles.studentIdDownload, idCardExporting && styles.disabled]}><Text style={styles.studentIdDownloadText}>{idCardExporting ? 'PDF তৈরি হচ্ছে…' : 'PDF সংরক্ষণ / শেয়ার করুন'}</Text></Pressable>
              <View style={styles.studentIdFooter}><Text style={styles.studentIdFooterText}>STATUS: {card.status.toUpperCase()}</Text><Text style={styles.studentIdFooterText}>ALOM'S ENGLISH CENTER</Text></View>
            </View>
          )) : <View style={styles.idCardPending}><Text style={styles.idCardPendingTitle}>আপনার ID Card এখনো তৈরি হয়নি</Text><Text style={styles.profileHint}>Admin আপনার ভর্তি অনুমোদন করলে (Active Enrollment) ডিজিটাল Student ID Card এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।</Text></View>}
          <Text style={styles.sectionTitle}>আমার অ্যাকাউন্ট</Text>
          <View style={styles.profileCard}>
            <Text style={styles.profileLabel}>নাম</Text><Text style={styles.profileValue}>{user.displayName || '—'}</Text>
            <View style={styles.profileDivider} />
            <Text style={styles.profileLabel}>ইমেইল</Text><Text style={styles.profileValue}>{user.email || '—'}</Text>
            <View style={styles.profileDivider} />
            <Text style={styles.profileLabel}>মোবাইল</Text><Text style={styles.profileValue}>{typeof user.phone === 'string' && user.phone ? user.phone : 'যোগ করা হয়নি'}</Text>
            <View style={styles.profileDivider} />
            <Text style={styles.profileLabel}>শাখা আইডি</Text><Text style={styles.profileValue}>{typeof user.branchId === 'string' && user.branchId ? user.branchId : 'নির্ধারিত নয়'}</Text>
            <View style={styles.profileDivider} />
            <Text style={styles.profileLabel}>অ্যাকাউন্টের ধরন</Text><Text style={styles.profileValue}>শিক্ষার্থী</Text>
          </View>
          <Text style={styles.profileHint}>অ্যাকাউন্ট তৈরির পরও যেকোনো সময় এখানে প্রোফাইলের তথ্য যোগ বা পরিবর্তন করতে পারবেন।</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void handleSignOut()} style={[styles.profileLogout, busy && styles.disabled]}><Text style={styles.profileLogoutText}>{busy ? 'অপেক্ষা করুন…' : 'লগআউট করুন'}</Text></Pressable>
        </ScrollView>
      ) : activeTab === 'live' ? (
        <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ff7900" />}>
          <Text style={styles.pageEyebrow}>LEARN LIVE WITH AEC</Text>
          <Text style={styles.pageTitle}>লাইভ ক্লাস</Text>
          <Text style={styles.pageSubtitle}>আপনার পরবর্তী অনলাইন ক্লাসের সময়সূচি ও যোগ দেওয়ার লিংক।</Text>
          {liveClasses.length ? liveClasses.map((item) => (
            <View key={item.id} style={styles.livePageCard}>
              <View style={styles.livePageTop}><Text style={styles.livePill}>LIVE CLASS</Text><Text style={styles.liveDuration}>{item.durationMinutes} মিনিট</Text></View>
              <Text style={styles.livePageTitle}>{item.title}</Text>
              <Text style={styles.livePageMeta}>শিক্ষক: {item.instructorName}</Text>
              <Text style={styles.livePageMeta}>সময়: {item.scheduledAtLabel || 'সময় নির্ধারিত হয়নি'}</Text>
              <Pressable accessibilityRole="button" onPress={() => openLiveClass(item)} style={primaryButtonStyle}><Text style={styles.primaryButtonText}>{item.classMode === 'p2p' || item.classMode === 'livekit' ? 'AEC ক্লাসরুমে যোগ দিন' : 'ক্লাসে যোগ দিন ↗'}</Text></Pressable>
            </View>
          )) : <Text style={styles.emptyText}>এখনো কোনো সক্রিয় লাইভ ক্লাস প্রকাশিত হয়নি।</Text>}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </ScrollView>
      ) : activeTab === 'courses' ? (
        <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ff7900" />}>
          <Text style={styles.pageEyebrow}>YOUR LEARNING JOURNEY</Text>
          <Text style={styles.pageTitle}>সকল কোর্স</Text>
          <Text style={styles.pageSubtitle}>কোর্স খুলে লেসন, কুইজ, পরীক্ষা ও অগ্রগতি দেখুন।</Text>
          {courses.length ? courses.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" onPress={() => void openCourse(item)} style={({ pressed }) => [styles.courseCard, pressed && styles.pressed]}>
              {item.thumbnailUrl || item.imageUrl ? <Image source={{ uri: resolveImageUrl((item.thumbnailUrl || item.imageUrl) as string) }} style={styles.courseThumb} resizeMode="cover" /> : <View style={styles.courseAccent}><Text style={styles.courseAccentText}>AEC</Text></View>}
              <View style={styles.courseInfo}><Text style={styles.courseCardTitle}>{item.title}</Text><Text numberOfLines={2} style={styles.courseDescription}>{item.shortDescription || item.description || 'কোর্সের বিস্তারিত ও লেসন দেখতে ট্যাপ করুন।'}</Text><Text style={styles.openCourse}>বিস্তারিত দেখুন  →</Text></View>
            </Pressable>
          )) : <Text style={styles.emptyText}>এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি।</Text>}
        </ScrollView>
      ) : (
        <ScrollView
 contentContainerStyle={styles.listContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#ff7900" />}>
          <View style={styles.welcomeCard}>
            <View style={styles.heroCopy}>
              <Text style={styles.welcomeEyebrow}>WELCOME TO AEC</Text>
              <Text style={styles.welcomeTitle}>{formatDisplayText(homeSettings?.heroHeadlineBn || 'ইংরেজি শেখা হোক আনন্দে!')}</Text>
              <Text style={styles.welcomeBody}>{formatDisplayText(homeSettings?.heroSubheadlineBn || 'IELTS, Spoken English ও Grammar শেখার সম্পূর্ণ প্রস্তুতি এক জায়গায়।')}</Text>
            </View>
            {!!homeSettings?.heroSliders?.filter((slide) => slide.active && (slide.mobileImageUrl || slide.imageUrl)).length ? (
              <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.heroCarousel}>
                {homeSettings.heroSliders.filter((slide) => slide.active && (slide.mobileImageUrl || slide.imageUrl)).sort((a, b) => (a.order || 0) - (b.order || 0)).map((slide) => (
                  <View key={slide.id} style={[styles.heroSlide, { width: Math.max(220, Math.min(286, viewportWidth - 44)) }]}>
                    <Image source={{ uri: resolveImageUrl(slide.mobileImageUrl || slide.imageUrl) }} style={styles.heroImage} resizeMode="cover" />
                    {!!slide.titleBn && <Text style={styles.heroSlideTitle}>{formatDisplayText(slide.titleBn)}</Text>}
                    {!!slide.subtitleBn && <Text style={styles.heroSlideSubtitle}>{formatDisplayText(slide.subtitleBn)}</Text>}
                  </View>
                ))}
              </ScrollView>
            ) : null}
            {homeSettings?.teachers?.find((teacher) => teacher.active && teacher.imageUrl) ? (
              <View style={styles.teacherFeature}>
                <Image source={{ uri: resolveImageUrl(homeSettings.teachers.find((teacher) => teacher.active && teacher.imageUrl)?.imageUrl as string) }} style={styles.teacherImage} resizeMode="cover" />
                <View style={styles.teacherCopy}><Text style={styles.teacherName}>{formatDisplayText(homeSettings.teachers.find((teacher) => teacher.active)?.nameBn || homeSettings.teachers.find((teacher) => teacher.active)?.name || 'আপনার শিক্ষক')}</Text><Text style={styles.teacherTitle}>{formatDisplayText(homeSettings.teachers.find((teacher) => teacher.active)?.titleBn || 'আপনার শেখার সঙ্গী')}</Text></View>
              </View>
            ) : null}
            <View style={styles.heroBottom}><Text style={styles.heroBottomText}>Learn • Practice • Excel</Text><Text style={styles.heroBadge}>AEC</Text></View>
          </View>
          <View style={styles.quickGrid}>
            {[
              { label: 'লাইভ ক্লাস', icon: '▶', count: liveClasses.length },
              { label: 'কোর্স', icon: '▤', count: courses.length },
              { label: 'পরীক্ষা', icon: '☷', count: courseExams.length },
              { label: 'সার্টিফিকেট', icon: '★', count: 0 },
            ].map((item) => <View key={item.label} style={styles.quickCard}><Text style={styles.quickIcon}>{item.icon}</Text><Text style={styles.quickLabel}>{item.label}</Text><Text style={styles.quickCount}>{item.count ? item.count + ' টি' : 'দেখুন'}</Text></View>)}
          </View>
          {homeSettings?.announcementActive && !!homeSettings.announcementTextBn && <View style={styles.announcementCard}><Text style={styles.announcementTitle}>{formatDisplayText('বিশেষ ঘোষণা')}</Text><Text style={styles.announcementText}>{formatDisplayText(homeSettings.announcementTextBn)}</Text><Text style={styles.announcementCta}>{formatDisplayText(homeSettings.announcementCtaBn || 'বিস্তারিত দেখুন')}  →</Text></View>}
          {homeSettings?.admissionBanner?.headlineBn ? <View style={styles.admissionCard}>
            {homeSettings.admissionBanner.imageUrl ? <Image source={{ uri: resolveImageUrl(homeSettings.admissionBanner.imageUrl) }} style={styles.admissionImage} resizeMode="cover" /> : null}
            <Text style={styles.admissionBadge}>{formatDisplayText(homeSettings.admissionBanner.badgeBn || 'ভর্তি চলছে')}</Text>
            <Text style={styles.admissionTitle}>{formatDisplayText(homeSettings.admissionBanner.headlineBn)}</Text>
            {!!homeSettings.admissionBanner.subBn && <Text style={styles.admissionText}>{formatDisplayText(homeSettings.admissionBanner.subBn)}</Text>}
            {!!homeSettings.admissionBanner.ctaBn && <Text style={styles.admissionCta}>{formatDisplayText(homeSettings.admissionBanner.ctaBn)}  →</Text>}
          </View> : null}
          {homeSettings?.appSettings?.courseCatalogEnabled !== false ? <><View style={styles.sectionHeader}><Text style={styles.sectionTitle}>জনপ্রিয় কোর্স</Text><Text style={styles.count}>{courses.length} টি</Text></View>
          {!!error && <Text style={styles.error}>{error}</Text>}
          {courses.length === 0 ? <Text style={styles.emptyText}>এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি। নিচে টেনে আবার চেষ্টা করুন।</Text> : courses.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" onPress={() => openCourse(item)} style={({ pressed }) => [styles.courseCard, pressed && styles.pressed]}>
              {item.thumbnailUrl || item.imageUrl ? <Image source={{ uri: resolveImageUrl((item.thumbnailUrl || item.imageUrl) as string) }} style={styles.courseThumb} resizeMode="cover" /> : <View style={styles.courseAccent}><Text style={styles.courseAccentText}>AEC</Text></View>}
              <View style={styles.courseInfo}><Text style={styles.courseCardTitle}>{item.title}</Text><Text numberOfLines={2} style={styles.courseDescription}>{item.shortDescription || item.description || 'কোর্সের বিস্তারিত ও লেসন দেখতে ট্যাপ করুন।'}</Text><Text style={styles.openCourse}>কোর্স খুলুন  →</Text></View>
            </Pressable>
          ))}</> : null}
          {homeSettings?.appSettings?.liveClassesEnabled !== false ? <><View style={styles.sectionHeader}><Text style={styles.sectionTitle}>আসন্ন লাইভ ক্লাস</Text><Text style={styles.count}>{liveClasses.length} টি</Text></View>
          {liveClasses.length ? liveClasses.slice(0, 3).map((item) => <View key={item.id} style={styles.liveCard}><View style={styles.liveDate}><Text style={styles.liveDateIcon}>◷</Text><Text style={styles.liveDateText}>{item.scheduledAtLabel || 'শীঘ্রই'}</Text></View><View style={styles.courseInfo}><Text style={styles.courseCardTitle}>{item.title}</Text><Text style={styles.courseDescription}>{item.instructorName} · {item.durationMinutes} মিনিট</Text></View><Pressable onPress={() => openLiveClass(item)} style={styles.liveJoinButton}><Text style={styles.liveJoinText}>{item.classMode === 'p2p' || item.classMode === 'livekit' ? 'AEC ক্লাসরুমে যোগ দিন' : 'ক্লাসে যোগ দিন ↗'}</Text></Pressable></View>) : <Text style={styles.emptyText}>নতুন লাইভ ক্লাসের সময়সূচি শিগগিরই প্রকাশিত হবে।</Text>}</> : null}
        </ScrollView>
      )}
      {screen === 'catalog' ? (
        <View style={styles.bottomNav}>
          {([
            { key: 'home', icon: '⌂', label: 'হোম' },
            ...(homeSettings?.appSettings?.courseCatalogEnabled === false ? [] : [{ key: 'courses' as const, icon: '▤', label: 'কোর্স' }]),
            ...(homeSettings?.appSettings?.liveClassesEnabled === false ? [] : [{ key: 'live' as const, icon: '▶', label: 'লাইভ' }]),
            { key: 'profile', icon: '●', label: 'প্রোফাইল' },
          ] as const).map((tab) => (
            <Pressable key={tab.key} accessibilityRole="button" accessibilityState={{ selected: activeTab === tab.key }} onPress={() => { setActiveTab(tab.key); setError(''); }} style={styles.navItem}>
              <Text style={[styles.navIcon, activeTab === tab.key && styles.navActive]}>{tab.icon}</Text>
              <Text style={[styles.navLabel, activeTab === tab.key && styles.navActive]}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {busy && screen === 'catalog' ? <View style={styles.busyOverlay}><ActivityIndicator color="#ff7900" /></View> : null}
    </SafeAreaView>
  );
}

function formatDisplayText(value?: string | null) {
  return typeof value === 'string' ? value.replace(/\\+r\\+n/g, '\n').replace(/\\+n/g, '\n').replace(/\r\n?/g, '\n') : '';
}

function resolveImageUrl(path?: string) {
  if (!path) return `${API_BASE_URL}/aec-logo.png`;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

function LoadingScreen({ label, subLabel, logoUrl, backgroundColor, indicatorColor }: { label: string; subLabel?: string; logoUrl?: string; backgroundColor?: string; indicatorColor?: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 850, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 850, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.08] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] });
  const splashColor = backgroundColor && /^#[0-9a-fA-F]{6}$/.test(backgroundColor) ? backgroundColor : '#ff7900';
  const logo = logoUrl || '/aec-logo.png';
  return (
    <SafeAreaView style={[styles.safe, styles.loading, { backgroundColor: splashColor }]}>
      <StatusBar barStyle="light-content" backgroundColor={splashColor} />
      <Animated.View style={{ width: 156, height: 156, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 22, backgroundColor: 'rgba(255,255,255,0.13)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)', transform: [{ scale }], opacity, shadowColor: '#7c2d12', shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 }}>
        <Image source={{ uri: resolveImageUrl(logo) }} style={{ width: 112, height: 112 }} resizeMode="contain" />
      </Animated.View>
      <ActivityIndicator size="large" color={indicatorColor && /^#[0-9a-fA-F]{6}$/.test(indicatorColor) ? indicatorColor : '#ffffff'} />
      <Text style={[styles.loadingText, { color: '#ffffff', fontWeight: '800' }]}>{label}</Text>
      {subLabel ? <Text style={{ color: 'rgba(255,255,255,0.86)', fontSize: 11, marginTop: 5 }}>{subLabel}</Text> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fc' },
  flex: { flex: 1 },
  loginWrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 32 },
  loginBrand: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  loginPromo: { backgroundColor: '#c45a12', borderRadius: 22, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: '#ff9a3d' },
  loginPromoTitle: { color: '#ffffff', fontSize: 19, fontWeight: '900', lineHeight: 26 },
  loginPromoText: { color: '#dbeafe', fontSize: 12, lineHeight: 18, marginTop: 7 },
  loginPromoImage: { width: '100%', height: 112, borderRadius: 13, marginTop: 12, backgroundColor: '#fff1e5' },
  loginTeacher: { flexDirection: 'row', alignItems: 'center', marginTop: 12, backgroundColor: '#fff1e5', borderRadius: 13, padding: 8 },
  loginTeacherImage: { width: 56, height: 58, borderRadius: 10, backgroundColor: '#e2e8f0' },
  loginTeacherCopy: { flex: 1, paddingHorizontal: 11 },
  loginTeacherName: { color: '#7c2d12', fontWeight: '900', fontSize: 13 },
  loginTeacherTitle: { color: '#9a3412', fontSize: 10, marginTop: 4 },
  brandLogo: { width: 76, height: 76, marginRight: 14 },
  loginBrandCopy: { flex: 1 },
  loginBrandTag: { color: '#64748b', fontSize: 11, marginTop: 5 },
  logoMark: { width: 62, height: 62, borderRadius: 20, backgroundColor: '#ff7900', alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  logoText: { color: '#06252a', fontWeight: '900', fontSize: 19, letterSpacing: 1 },
  eyebrow: { color: '#ff7900', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#c45a12', fontSize: 36, lineHeight: 45, fontWeight: '900', marginTop: 12 },
  subtitle: { color: '#64748b', fontSize: 15, marginTop: 12, lineHeight: 23 },
  form: { marginTop: 34 },
  label: { color: '#c45a12', fontSize: 13, fontWeight: '700', marginBottom: 9, marginTop: 16 },
  input: { minHeight: 54, borderRadius: 15, borderWidth: 1, borderColor: '#dbe3ef', backgroundColor: '#ffffff', paddingHorizontal: 16, color: '#c45a12', fontSize: 15 },
  primaryButton: { minHeight: 54, borderRadius: 15, backgroundColor: '#ff7900', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  primaryButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '900' },
  authSwitch: { alignItems: 'center', paddingVertical: 13 },
  authSwitchText: { color: '#ff7900', fontSize: 13, fontWeight: '800' },
  helper: { color: '#64748b', fontSize: 12, lineHeight: 19, marginTop: 18 },
  error: { color: '#ff9c9c', fontSize: 13, lineHeight: 20, marginTop: 14 },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e6ebf3' },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  headerLogo: { width: 48, height: 48, marginRight: 10 },
  brandName: { color: '#c45a12', fontSize: 16, fontWeight: '900' },
  brandCaption: { color: '#ff7900', fontSize: 11, fontWeight: '700', marginTop: 3 },
  headerTitle: { color: '#c45a12', fontSize: 25, fontWeight: '900', marginTop: 5 },
  logoutButton: { minHeight: 44, minWidth: 76, borderRadius: 13, borderWidth: 1, borderColor: '#ffd7b3', backgroundColor: '#fff7ed', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  logoutText: { color: '#d65b00', fontWeight: '700', fontSize: 12 },
  listContent: { paddingHorizontal: 16, paddingBottom: 22 },
  bottomNav: { flexDirection: 'row', backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e6ebf3', paddingTop: 8, paddingBottom: Platform.OS === 'android' ? 8 : 16, justifyContent: 'space-around' },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  navIcon: { color: '#94a3b8', fontSize: 21, fontWeight: '900' },
  navLabel: { color: '#64748b', fontSize: 10, marginTop: 3, fontWeight: '700' },
  navActive: { color: '#ff7900' },
  pageEyebrow: { color: '#ff7900', fontSize: 11, fontWeight: '900', letterSpacing: 1, marginTop: 12 },
  pageTitle: { color: '#c45a12', fontSize: 27, fontWeight: '900', marginTop: 6 },
  pageSubtitle: { color: '#64748b', fontSize: 13, lineHeight: 20, marginTop: 6, marginBottom: 18 },
  studentIdCard: { backgroundColor: '#c45a12', borderRadius: 18, borderWidth: 2, borderColor: '#ff9a3d', padding: 14, marginTop: 12, marginBottom: 20, overflow: 'hidden' },
  studentIdHeader: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#f6c59e', paddingBottom: 12 },
  studentIdLogo: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#ff7900', alignItems: 'center', justifyContent: 'center' },
  studentIdLogoText: { color: '#ffffff', fontWeight: '900', fontSize: 14 },
  studentIdLogoImage: { width: 36, height: 36, borderRadius: 8 },
  studentIdBrand: { marginLeft: 10, flex: 1 },
  studentIdBrandTitle: { color: '#ffffff', fontWeight: '900', fontSize: 12 },
  studentIdBrandSub: { color: '#ffd1a8', fontSize: 8, marginTop: 4, letterSpacing: 1 },
  studentIdBody: { flexDirection: 'row', paddingVertical: 14 },
  studentIdPhoto: { width: 76, height: 92, borderRadius: 10, backgroundColor: '#e2e8f0' },
  studentIdPhotoFallback: { width: 76, height: 92, borderRadius: 10, backgroundColor: '#ffd1a8', alignItems: 'center', justifyContent: 'center' },
  studentIdPhotoInitial: { color: '#c45a12', fontSize: 30, fontWeight: '900' },
  studentIdDetails: { flex: 1, paddingLeft: 12, justifyContent: 'center' },
  studentIdName: { color: '#ffffff', fontWeight: '900', fontSize: 16, marginBottom: 6 },
  studentIdMeta: { color: '#dbeafe', fontSize: 9, marginTop: 3 },
  studentIdQrRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 12, padding: 9, marginTop: 2 },
  studentIdQr: { padding: 4, backgroundColor: '#ffffff' },
  studentIdQrCopy: { flex: 1, paddingLeft: 10 },
  studentIdQrTitle: { color: '#c45a12', fontWeight: '900', fontSize: 12 },
  studentIdQrHint: { color: '#475569', fontSize: 10, lineHeight: 15, marginTop: 4 },
  studentIdDownload: { minHeight: 42, borderRadius: 11, backgroundColor: '#ff7900', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  studentIdDownloadText: { color: '#ffffff', fontSize: 12, fontWeight: '900' },
  studentIdFooter: { borderTopWidth: 1, borderTopColor: '#f6c59e', paddingTop: 9, flexDirection: 'row', justifyContent: 'space-between' },
  studentIdFooterText: { color: '#ffd1a8', fontSize: 8, fontWeight: '900' },
  idCardPending: { borderRadius: 16, borderWidth: 1, borderColor: '#fed7aa', backgroundColor: '#fff7ed', padding: 14, marginTop: 12, marginBottom: 20 },
  idCardPendingTitle: { color: '#9a3412', fontWeight: '900', fontSize: 14 },
  profileHero: { alignItems: 'center', backgroundColor: '#c45a12', borderRadius: 22, padding: 24, marginBottom: 22 },
  profileAvatar: { width: 82, height: 82, borderRadius: 41, backgroundColor: '#ff7900', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#ffd1a8' },
  profileAvatarText: { color: '#ffffff', fontSize: 34, fontWeight: '900' },
  profileAvatarImage: { width: 74, height: 74, borderRadius: 37 },
  profileName: { color: '#ffffff', fontSize: 20, fontWeight: '900', marginTop: 12 },
  profileRole: { color: '#ffd1a8', fontSize: 12, marginTop: 4 },
  profileCard: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e5eaf2', borderRadius: 18, padding: 17, marginTop: 12 },
  profileLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '800' },
  profileValue: { color: '#c45a12', fontSize: 14, fontWeight: '700', marginTop: 4 },
  profileDivider: { height: 1, backgroundColor: '#edf1f6', marginVertical: 13 },
  profileHint: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 14 },
  profileLogout: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: '#fed7aa', backgroundColor: '#fff7ed', alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  profileLogoutText: { color: '#c2410c', fontWeight: '900' },
  livePageCard: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e5eaf2', borderRadius: 18, padding: 16, marginBottom: 13 },
  livePageTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  livePill: { color: '#d65b00', backgroundColor: '#fff1e5', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, fontSize: 10, fontWeight: '900' },
  liveDuration: { color: '#64748b', fontSize: 11, fontWeight: '700' },
  livePageTitle: { color: '#c45a12', fontSize: 17, fontWeight: '900', marginTop: 13 },
  livePageMeta: { color: '#64748b', fontSize: 12, marginTop: 6 },
  welcomeCard: { backgroundColor: '#c45a12', borderColor: '#ff9a3d', borderWidth: 1, borderRadius: 24, padding: 18, marginTop: 18, marginBottom: 18, overflow: 'hidden' },
  heroCopy: { zIndex: 1 },
  heroCarousel: { marginTop: 16, marginHorizontal: -2 },
  heroSlide: { width: 286, marginRight: 10 },
  heroImage: { width: '100%', height: 156, borderRadius: 16, backgroundColor: '#183d66' },
  heroSlideTitle: { color: '#ffffff', fontSize: 13, fontWeight: '900', marginTop: 8 },
  heroSlideSubtitle: { color: '#dbeafe', fontSize: 11, lineHeight: 16, marginTop: 3 },
  teacherFeature: { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: '#fff1e5', borderRadius: 16, padding: 10 },
  teacherImage: { width: 86, height: 96, borderRadius: 13, backgroundColor: '#e2e8f0' },
  teacherCopy: { flex: 1, paddingHorizontal: 14 },
  teacherName: { color: '#ffffff', fontSize: 17, fontWeight: '900' },
  teacherTitle: { color: '#ffd1a8', fontSize: 12, marginTop: 6 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  heroBottomText: { color: '#ffd1a8', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  heroBadge: { color: '#ffffff', backgroundColor: '#ff7900', overflow: 'hidden', borderRadius: 20, paddingHorizontal: 13, paddingVertical: 6, fontWeight: '900' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 22 },
  quickCard: { width: '48.5%', backgroundColor: '#ffffff', borderRadius: 17, borderWidth: 1, borderColor: '#e5eaf2', padding: 14, marginBottom: 10, alignItems: 'center', elevation: 2 },
  quickIcon: { color: '#ff7900', fontSize: 25, fontWeight: '900' },
  quickLabel: { color: '#c45a12', fontWeight: '800', fontSize: 13, marginTop: 7 },
  quickCount: { color: '#64748b', fontSize: 11, marginTop: 4 },
  announcementCard: { backgroundColor: '#fff1e5', borderColor: '#ffd2ad', borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 22 },
  announcementTitle: { color: '#d65b00', fontWeight: '900', fontSize: 14 },
  announcementText: { color: '#34445b', fontSize: 13, lineHeight: 20, marginTop: 7 },
  announcementCta: { color: '#d65b00', fontWeight: '900', marginTop: 10 },
  admissionCard: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ffd2ad', borderRadius: 18, padding: 15, marginBottom: 22, overflow: 'hidden' },
  admissionImage: { width: '100%', height: 118, borderRadius: 12, marginBottom: 12, backgroundColor: '#fff1e5' },
  admissionBadge: { alignSelf: 'flex-start', color: '#ffffff', backgroundColor: '#ff7900', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 5, fontSize: 10, fontWeight: '900' },
  admissionTitle: { color: '#c45a12', fontSize: 18, fontWeight: '900', marginTop: 10 },
  admissionText: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 6 },
  admissionCta: { color: '#d65b00', fontSize: 12, fontWeight: '900', marginTop: 10 },
  courseThumb: { width: 92, height: 94, borderRadius: 13, marginRight: 13, backgroundColor: '#e2e8f0' },
  liveJoinButton: { alignSelf: 'flex-start', marginTop: 10, borderRadius: 10, backgroundColor: '#fff1e6', paddingHorizontal: 12, paddingVertical: 9 },
  liveJoinText: { color: '#c65300', fontSize: 12, fontWeight: '900' },
  liveCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderColor: '#e5eaf2', borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 },
  liveDate: { width: 82, minHeight: 64, borderRadius: 12, backgroundColor: '#fff1e5', alignItems: 'center', justifyContent: 'center', marginRight: 12, padding: 5 },
  liveDateIcon: { color: '#ff7900', fontSize: 20 },
  liveDateText: { color: '#9a4a0b', fontSize: 9, textAlign: 'center', marginTop: 3 },
  welcomeEyebrow: { color: '#ffb36e', fontWeight: '800', fontSize: 10, letterSpacing: 2 },
  welcomeTitle: { color: '#ffffff', fontSize: 22, fontWeight: '900', marginTop: 12 },
  welcomeBody: { color: '#dbeafe', fontSize: 13, lineHeight: 20, marginTop: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { color: '#c45a12', fontSize: 19, fontWeight: '900' },
  count: { color: '#ff7900', fontSize: 12, fontWeight: '800' },
  courseCard: { flexDirection: 'row', borderRadius: 18, backgroundColor: '#ffffff', borderColor: '#e5eaf2', borderWidth: 1, padding: 15, marginBottom: 13, minHeight: 116 },
  courseAccent: { width: 54, height: 54, borderRadius: 16, backgroundColor: '#fff1e5', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  courseAccentText: { color: '#ff7900', fontSize: 12, fontWeight: '900' },
  courseInfo: { flex: 1, justifyContent: 'center' },
  courseCardTitle: { color: '#c45a12', fontSize: 15, fontWeight: '800' },
  courseDescription: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 5 },
  openCourse: { color: '#ff7900', fontSize: 12, fontWeight: '800', marginTop: 9 },
  emptyText: { color: '#64748b', fontSize: 13, lineHeight: 21, textAlign: 'center', paddingHorizontal: 18, paddingVertical: 34 },
  backButton: { paddingHorizontal: 22, paddingVertical: 16, minHeight: 48, justifyContent: 'center' },
  backText: { color: '#ff7900', fontSize: 13, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  sectionEyebrow: { color: '#ff7900', fontSize: 10, fontWeight: '800', letterSpacing: 2, marginTop: 8 },
  courseTitle: { color: '#c45a12', fontSize: 24, fontWeight: '900', marginTop: 8, marginBottom: 18 },
  checkoutCard: { backgroundColor: '#ffffff', borderRadius: 18, borderWidth: 1, borderColor: '#ffd2ad', padding: 16, marginBottom: 20 },
  checkoutHeading: { color: '#c45a12', fontSize: 17, fontWeight: '900' },
  checkoutPrice: { color: '#ff7900', fontSize: 25, fontWeight: '900', marginTop: 8 },
  checkoutHint: { color: '#64748b', fontSize: 11, lineHeight: 17, marginTop: 7, marginBottom: 8 },
  checkoutLabel: { color: '#334155', fontSize: 12, fontWeight: '800', marginTop: 12, marginBottom: 6 },
  checkoutInput: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: '#dbe3ef', backgroundColor: '#f8fafc', paddingHorizontal: 13, color: '#c45a12' },
  gatewayOption: { borderWidth: 1, borderColor: '#e5eaf2', borderRadius: 12, padding: 12, marginTop: 7 },
  gatewaySelected: { borderColor: '#ff7900', backgroundColor: '#fff7ed' },
  gatewayName: { color: '#c45a12', fontWeight: '900', fontSize: 13 },
  gatewayInstructions: { color: '#64748b', fontSize: 11, marginTop: 4, lineHeight: 16 },
  gatewayAccount: { color: '#c2410c', fontWeight: '800', fontSize: 12, marginTop: 4 },
  checkoutWarning: { color: '#b45309', backgroundColor: '#fffbeb', borderRadius: 10, padding: 10, fontSize: 11, marginTop: 8 },
  checkoutResult: { backgroundColor: '#f0fdf4', borderRadius: 12, padding: 12, marginTop: 10 },
  checkoutResultTitle: { color: '#166534', fontWeight: '900' },
  progressCard: { backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#e5eaf2', padding: 16, marginBottom: 18 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { color: '#334155', fontSize: 13, fontWeight: '800' },
  progressValue: { color: '#ff7900', fontSize: 18, fontWeight: '900' },
  progressTrack: { height: 8, backgroundColor: '#e2e8f0', borderRadius: 8, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: 8, backgroundColor: '#ff7900', borderRadius: 8 },
  progressCaption: { color: '#64748b', fontSize: 11, marginTop: 8 },
  examSection: { marginBottom: 22, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: '#ffd2ad', backgroundColor: '#fff7ed' },
  examCard: { marginTop: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#e5eaf2', backgroundColor: '#ffffff' },
  examTitle: { color: '#c45a12', fontSize: 15, fontWeight: '800' },
  examHint: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 6 },
  examMeta: { color: '#475569', fontSize: 12, marginTop: 10 },
  examStatus: { color: '#ff7900', fontSize: 11, fontWeight: '800', marginTop: 8 },
  lessonDetail: { backgroundColor: '#ffffff', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#e5eaf2' },
  lessonDetailTitle: { color: '#c45a12', fontSize: 20, fontWeight: '900', paddingHorizontal: 8, marginTop: 8 },
  notesCard: { backgroundColor: '#f8fafc', borderRadius: 14, padding: 14, marginTop: 18, marginBottom: 18 },
  notesText: { color: '#475569', fontSize: 13, lineHeight: 21, marginTop: 8 },
  questionCard: { backgroundColor: '#f8fafc', borderRadius: 14, padding: 14, marginTop: 12 },
  questionText: { color: '#c45a12', fontSize: 14, fontWeight: '800', lineHeight: 21, marginBottom: 10 },
  answerOption: { borderWidth: 1, borderColor: '#dbe3ef', borderRadius: 11, padding: 12, marginTop: 8 },
  answerSelected: { borderColor: '#ff7900', backgroundColor: '#fff1e5' },
  answerText: { color: '#334155', fontSize: 13 },
  resultCard: { backgroundColor: '#fff1e5', borderRadius: 14, padding: 14, marginTop: 14 },
  resultTitle: { color: '#d65b00', fontSize: 15, fontWeight: '900' },
  resultText: { color: '#334155', fontSize: 13, marginTop: 6 },
  completeButton: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#ff7900', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, marginTop: 16, marginBottom: 8 },
  completeButtonText: { color: '#ff7900', fontSize: 13, fontWeight: '800' },
  lessonCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e5eaf2', borderRadius: 16, padding: 14, marginBottom: 10 },
  lessonNumber: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#fff1e5', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  lessonNumberText: { color: '#ff7900', fontWeight: '900' },
  lessonInfo: { flex: 1 },
  lessonTitle: { color: '#c45a12', fontSize: 13, fontWeight: '800' },
  lessonMeta: { color: '#64748b', fontSize: 11, marginTop: 5 },
  lessonType: { color: '#ff7900', fontSize: 9, fontWeight: '900', marginLeft: 8 },
  loader: { marginTop: 24 },
  busyOverlay: { position: 'absolute', top: 88, right: 22 },
  loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f7fc' },
  loadingText: { color: '#64748b', marginTop: 16, fontSize: 13 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.6 },
});
