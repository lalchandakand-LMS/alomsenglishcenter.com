import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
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
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import {
  Course,
  getCatalog,
  getCourseLessons,
  getCurrentUser,
  Lesson,
  sessionStore,
  signIn,
  signOut,
  registerStudent,
  verifyStudentEmail,
  resendStudentVerification,
  ApiUser,
  markLessonComplete,
  submitLessonQuiz,
  getCourseExams,
  CourseExam,
} from './src/api';

type Screen = 'catalog' | 'course';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [courseExams, setCourseExams] = useState<CourseExam[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [progressPercent, setProgressPercent] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{ scorePercent: number; passed: boolean; correctCount: number; totalCount: number; certificateIssued?: string | null } | null>(null);
  const [screen, setScreen] = useState<Screen>('catalog');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'verify'>('login');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState('');

  const loadCatalog = useCallback(async (activeToken: string) => {
    const result = await getCatalog(activeToken);
    setCourses(Array.isArray(result.courses) ? result.courses : []);
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      const savedToken = await sessionStore.get();
      if (!savedToken) return;
      const currentUser = await getCurrentUser(savedToken);
      if (currentUser.role !== 'student') {
        await sessionStore.clear();
        return;
      }
      setToken(savedToken);
      setUser(currentUser);
      await loadCatalog(savedToken);
    } catch {
      await sessionStore.clear();
    } finally {
      setBooting(false);
    }
  }, [loadCatalog]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const finishAuthentication = async (signedInUser: ApiUser) => {
    const savedToken = await sessionStore.get();
    if (!savedToken) throw new Error('Secure session could not be saved on this device.');
    setToken(savedToken); setUser(signedInUser); await loadCatalog(savedToken);
  };

  const handleRegister = async () => {
    if (fullName.trim().length < 2 || !email.trim() || password.length < 8) {
      setError('নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড লিখুন।'); return;
    }
    setBusy(true); setError('');
    try { await registerStudent(fullName, email, password, phone); setAuthMode('verify'); setVerificationCode(''); setError('আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।'); }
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
      setError(err instanceof Error ? err.message : 'সাইন ইন করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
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
        getCourseExams(token, course.id),
      ]);
      setLessons(result.lessons || []);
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
      setSelectedLesson(null);
    } finally {
      setBusy(false);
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

  if (booting) {
    return <LoadingScreen label="আপনার অ্যাকাউন্ট যাচাই করা হচ্ছে…" />;
  }

  if (!token || !user) {
    return (
      <SafeAreaView style={styles.safe}>
        <ExpoStatusBar style="light" />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.loginWrap}>
            <View style={styles.logoMark}><Text style={styles.logoText}>AEC</Text></View>
            <Text style={styles.eyebrow}>ALOM'S ENGLISH CENTER</Text>
            <Text style={styles.title}>{authMode === 'verify' ? 'ইমেইল যাচাই করুন।' : authMode === 'register' ? 'নতুন অ্যাকাউন্ট খুলুন।' : <>শেখা শুরু হোক{'\\n'}আজ থেকেই।</>}</Text>
            <Text style={styles.subtitle}>{authMode === 'verify' ? email + ' ঠিকানায় পাঠানো কোডটি দিন।' : 'আপনার Student Account দিয়ে শেখা শুরু করুন।'}</Text>
            <View style={styles.form}>
              {authMode === 'register' && <>
                <Text style={styles.label}>পূর্ণ নাম</Text><TextInput placeholder="আপনার নাম" placeholderTextColor="#82939b" value={fullName} onChangeText={setFullName} style={styles.input} />
                <Text style={styles.label}>মোবাইল (ঐচ্ছিক)</Text><TextInput keyboardType="phone-pad" placeholder="মোবাইল নম্বর" placeholderTextColor="#82939b" value={phone} onChangeText={setPhone} style={styles.input} />
              </>}
              {authMode !== 'verify' && <>
                <Text style={styles.label}>ইমেইল</Text><TextInput accessibilityLabel="ইমেইল" autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="আপনার ইমেইল" placeholderTextColor="#82939b" value={email} onChangeText={setEmail} editable={!busy} style={styles.input} />
                <Text style={styles.label}>পাসওয়ার্ড</Text><TextInput accessibilityLabel="পাসওয়ার্ড" autoCapitalize="none" autoComplete={authMode === 'register' ? 'new-password' : 'password'} placeholder={authMode === 'register' ? 'কমপক্ষে ৮ অক্ষর' : 'আপনার পাসওয়ার্ড'} placeholderTextColor="#82939b" secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={authMode === 'register' ? handleRegister : handleSignIn} style={styles.input} />
              </>}
              {authMode === 'verify' && <><Text style={styles.label}>৬ সংখ্যার কোড</Text><TextInput accessibilityLabel="ভেরিফিকেশন কোড" keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor="#82939b" value={verificationCode} onChangeText={setVerificationCode} style={styles.input} /></>}
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <Pressable accessibilityRole="button" disabled={busy} onPress={authMode === 'verify' ? handleVerify : authMode === 'register' ? handleRegister : handleSignIn} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}>
                {busy ? <ActivityIndicator color="#06252a" /> : <Text style={styles.primaryButtonText}>{authMode === 'verify' ? 'ইমেইল যাচাই করুন' : authMode === 'register' ? 'অ্যাকাউন্ট তৈরি করুন' : 'সাইন ইন করুন'}</Text>}
              </Pressable>
              {authMode === 'verify' ? <Pressable disabled={busy} onPress={handleResendCode} style={styles.authSwitch}><Text style={styles.authSwitchText}>নতুন কোড পাঠান</Text></Pressable> : <Pressable disabled={busy} onPress={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>{authMode === 'login' ? 'নতুন শিক্ষার্থী? অ্যাকাউন্ট খুলুন' : 'আগে থেকেই অ্যাকাউন্ট আছে? সাইন ইন'}</Text></Pressable>}
              {authMode === 'verify' && <Pressable onPress={() => { setAuthMode('register'); setError(''); }} style={styles.authSwitch}><Text style={styles.authSwitchText}>ইমেইল পরিবর্তন করুন</Text></Pressable>}
              <Text style={styles.helper}>শুধুমাত্র শিক্ষার্থী অ্যাকাউন্ট ব্যবহার করা যাবে। ইমেইল যাচাই ছাড়া সাইন ইন সম্ভব নয়।</Text>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>ALOM'S ENGLISH CENTER</Text>
          <Text style={styles.headerTitle}>আমার শেখা</Text>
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
              <View style={styles.progressTrack}><View style={[styles.progressFill, { width: (progressPercent + '%') as `${number}%` }]} /></View>
              <Text style={styles.progressCaption}>{completedLessonIds.length} / {lessons.length} টি লেসন সম্পন্ন</Text>
            </View>
            {!!error && <Text style={styles.error}>{error}</Text>}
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
                  </View>
                ))}
              </View>
            )}
            {selectedLesson ? (
              <View style={styles.lessonDetail}>
                <Pressable onPress={() => { setSelectedLesson(null); setError(''); }} style={styles.backButton}><Text style={styles.backText}>‹  লেসন তালিকায় ফিরুন</Text></Pressable>
                <Text style={styles.lessonDetailTitle}>{selectedLesson.title}</Text>
                <Text style={styles.lessonMeta}>{selectedLesson.moduleTitle || 'Lesson'} · {selectedLesson.durationMinutes || 10} মিনিট</Text>
                {!!(selectedLesson.videoUrl || '').trim() && <Pressable onPress={openLessonVideo} style={styles.primaryButton}><Text style={styles.primaryButtonText}>▶  ভিডিও ক্লাস চালু করুন</Text></Pressable>}
                {!!(selectedLesson.lectureNotes || selectedLesson.notesMarkdown) && <View style={styles.notesCard}><Text style={styles.sectionTitle}>ক্লাস নোট</Text><Text style={styles.notesText}>{selectedLesson.lectureNotes || selectedLesson.notesMarkdown}</Text></View>}
                {(selectedLesson.quizQuestions || []).length > 0 && <>
                  <Text style={styles.sectionTitle}>লেসন কুইজ</Text>
                  {(selectedLesson.quizQuestions || []).map((question, qIndex) => <View key={question.id} style={styles.questionCard}>
                    <Text style={styles.questionText}>{qIndex + 1}. {question.question}</Text>
                    {question.options.map((option, optionIndex) => <Pressable key={optionIndex} onPress={() => { setQuizAnswers((previous) => ({ ...previous, [question.id]: optionIndex })); setQuizResult(null); }} style={[styles.answerOption, quizAnswers[question.id] === optionIndex && styles.answerSelected]}>
                      <Text style={styles.answerText}>{String.fromCharCode(65 + optionIndex)}. {option}</Text>
                    </Pressable>)}
                  </View>)}
                  <Pressable disabled={busy} onPress={submitQuiz} style={[styles.primaryButton, busy && styles.disabled]}><Text style={styles.primaryButtonText}>কুইজ জমা দিন</Text></Pressable>
                  {quizResult && <View style={styles.resultCard}><Text style={styles.resultTitle}>{quizResult.passed ? 'অভিনন্দন! কুইজে উত্তীর্ণ' : 'আবার চেষ্টা করুন'}</Text><Text style={styles.resultText}>স্কোর: {quizResult.scorePercent}% · সঠিক: {quizResult.correctCount}/{quizResult.totalCount}</Text></View>}
                </>}
                <Pressable disabled={busy || completedLessonIds.includes(selectedLesson.id)} onPress={completeSelectedLesson} style={[styles.completeButton, (busy || completedLessonIds.includes(selectedLesson.id)) && styles.disabled]}>
                  <Text style={styles.completeButtonText}>{completedLessonIds.includes(selectedLesson.id) ? '✓  লেসন সম্পন্ন' : 'লেসন সম্পন্ন হিসেবে চিহ্নিত করুন'}</Text>
                </Pressable>
              </View>
            ) : busy ? <ActivityIndicator color="#6ee7d0" style={styles.loader} /> : lessons.length ? lessons.map((lesson, index) => (
              <Pressable key={lesson.id} onPress={() => openLesson(lesson)} style={({ pressed }) => [styles.lessonCard, pressed && styles.pressed]}>
                <View style={styles.lessonNumber}><Text style={styles.lessonNumberText}>{completedLessonIds.includes(lesson.id) ? '✓' : index + 1}</Text></View>
                <View style={styles.lessonInfo}>
                  <Text style={styles.lessonTitle}>{lesson.title}</Text>
                  <Text style={styles.lessonMeta}>{lesson.moduleTitle || 'Lesson'} · {lesson.durationMinutes || 10} মিনিট</Text>
                </View>
                <Text style={styles.lessonType}>{lesson.isFreePreview ? 'PREVIEW' : (lesson.type || 'LESSON').toUpperCase()}</Text>
              </Pressable>
            )) : <Text style={styles.emptyText}>এই কোর্সে এখনো কোনো প্রকাশিত লেসন নেই।</Text>}
          </ScrollView>
        </View>
      ) : (
        <FlatList
          data={courses}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#6ee7d0" />}
          ListHeaderComponent={
            <View>
              <View style={styles.welcomeCard}>
                <Text style={styles.welcomeEyebrow}>WELCOME BACK</Text>
                <Text style={styles.welcomeTitle}>স্বাগতম, {user.displayName || 'শিক্ষার্থী'}!</Text>
                <Text style={styles.welcomeBody}>আপনার কোর্স বেছে নিয়ে শেখা চালিয়ে যান।</Text>
              </View>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>আপনার কোর্সসমূহ</Text>
                <Text style={styles.count}>{courses.length} টি</Text>
              </View>
              {!!error && <Text style={styles.error}>{error}</Text>}
            </View>
          }
          ListEmptyComponent={<Text style={styles.emptyText}>এখনো কোনো প্রকাশিত কোর্স পাওয়া যায়নি। নিচে টেনে আবার চেষ্টা করুন।</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => openCourse(item)}
              style={({ pressed }) => [styles.courseCard, pressed && styles.pressed]}
            >
              <View style={styles.courseAccent}><Text style={styles.courseAccentText}>AEC</Text></View>
              <View style={styles.courseInfo}>
                <Text style={styles.courseCardTitle}>{item.title}</Text>
                <Text numberOfLines={2} style={styles.courseDescription}>
                  {item.shortDescription || item.description || 'কোর্সের বিস্তারিত ও লেসন দেখতে ট্যাপ করুন।'}
                </Text>
                <Text style={styles.openCourse}>কোর্স খুলুন  →</Text>
              </View>
            </Pressable>
          )}
        />
      )}
      {busy && screen === 'catalog' ? <View style={styles.busyOverlay}><ActivityIndicator color="#6ee7d0" /></View> : null}
    </SafeAreaView>
  );
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <SafeAreaView style={[styles.safe, styles.loading]}>
      <StatusBar barStyle="light-content" />
      <ActivityIndicator size="large" color="#6ee7d0" />
      <Text style={styles.loadingText}>{label}</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#07151c' },
  flex: { flex: 1 },
  loginWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 32 },
  logoMark: { width: 62, height: 62, borderRadius: 20, backgroundColor: '#6ee7d0', alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  logoText: { color: '#06252a', fontWeight: '900', fontSize: 19, letterSpacing: 1 },
  eyebrow: { color: '#6ee7d0', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#f4fbfa', fontSize: 36, lineHeight: 45, fontWeight: '900', marginTop: 12 },
  subtitle: { color: '#a8b8bd', fontSize: 15, marginTop: 12, lineHeight: 23 },
  form: { marginTop: 34 },
  label: { color: '#e2eeee', fontSize: 13, fontWeight: '700', marginBottom: 9, marginTop: 16 },
  input: { minHeight: 54, borderRadius: 15, borderWidth: 1, borderColor: '#29414a', backgroundColor: '#10242d', paddingHorizontal: 16, color: '#f4fbfa', fontSize: 15 },
  primaryButton: { minHeight: 54, borderRadius: 15, backgroundColor: '#6ee7d0', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  primaryButtonText: { color: '#06252a', fontSize: 15, fontWeight: '900' },
  authSwitch: { alignItems: 'center', paddingVertical: 13 },
  authSwitchText: { color: '#6ee7d0', fontSize: 13, fontWeight: '800' },
  helper: { color: '#849ba3', fontSize: 12, lineHeight: 19, marginTop: 18 },
  error: { color: '#ff9c9c', fontSize: 13, lineHeight: 20, marginTop: 14 },
  header: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#19313b' },
  headerTitle: { color: '#f4fbfa', fontSize: 25, fontWeight: '900', marginTop: 5 },
  logoutButton: { minHeight: 44, minWidth: 76, borderRadius: 13, borderWidth: 1, borderColor: '#38525b', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  logoutText: { color: '#d8e6e7', fontWeight: '700', fontSize: 12 },
  listContent: { paddingHorizontal: 20, paddingBottom: 34 },
  welcomeCard: { backgroundColor: '#10343a', borderColor: '#23605b', borderWidth: 1, borderRadius: 22, padding: 22, marginTop: 20, marginBottom: 28 },
  welcomeEyebrow: { color: '#6ee7d0', fontWeight: '800', fontSize: 10, letterSpacing: 2 },
  welcomeTitle: { color: '#f4fbfa', fontSize: 22, fontWeight: '900', marginTop: 12 },
  welcomeBody: { color: '#b3c9c9', fontSize: 13, lineHeight: 20, marginTop: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { color: '#f4fbfa', fontSize: 19, fontWeight: '900' },
  count: { color: '#6ee7d0', fontSize: 12, fontWeight: '800' },
  courseCard: { flexDirection: 'row', borderRadius: 18, backgroundColor: '#10242d', borderColor: '#203d47', borderWidth: 1, padding: 15, marginBottom: 13, minHeight: 116 },
  courseAccent: { width: 54, height: 54, borderRadius: 16, backgroundColor: '#1b4c4c', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  courseAccentText: { color: '#83f1d9', fontSize: 12, fontWeight: '900' },
  courseInfo: { flex: 1, justifyContent: 'center' },
  courseCardTitle: { color: '#f2fbfa', fontSize: 15, fontWeight: '800' },
  courseDescription: { color: '#91a7ae', fontSize: 12, lineHeight: 18, marginTop: 5 },
  openCourse: { color: '#6ee7d0', fontSize: 12, fontWeight: '800', marginTop: 9 },
  emptyText: { color: '#9db0b6', fontSize: 13, lineHeight: 21, textAlign: 'center', paddingHorizontal: 18, paddingVertical: 34 },
  backButton: { paddingHorizontal: 22, paddingVertical: 16, minHeight: 48, justifyContent: 'center' },
  backText: { color: '#6ee7d0', fontSize: 13, fontWeight: '800' },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  sectionEyebrow: { color: '#6ee7d0', fontSize: 10, fontWeight: '800', letterSpacing: 2, marginTop: 8 },
  courseTitle: { color: '#f4fbfa', fontSize: 24, fontWeight: '900', marginTop: 8, marginBottom: 18 },
  progressCard: { backgroundColor: '#10242d', borderRadius: 16, borderWidth: 1, borderColor: '#203d47', padding: 16, marginBottom: 18 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { color: '#d8e6e7', fontSize: 13, fontWeight: '800' },
  progressValue: { color: '#6ee7d0', fontSize: 18, fontWeight: '900' },
  progressTrack: { height: 8, backgroundColor: '#29414a', borderRadius: 8, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: 8, backgroundColor: '#6ee7d0', borderRadius: 8 },
  progressCaption: { color: '#91a7ae', fontSize: 11, marginTop: 8 },
  examSection: { marginBottom: 22, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: '#28534f', backgroundColor: '#0d292e' },
  examCard: { marginTop: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#29454c', backgroundColor: '#10242d' },
  examTitle: { color: '#f4fbfa', fontSize: 15, fontWeight: '800' },
  examHint: { color: '#a8b8bd', fontSize: 12, lineHeight: 18, marginTop: 6 },
  examMeta: { color: '#c1d4d4', fontSize: 12, marginTop: 10 },
  examStatus: { color: '#6ee7d0', fontSize: 11, fontWeight: '800', marginTop: 8 },
  lessonDetail: { backgroundColor: '#0b2028', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#203d47' },
  lessonDetailTitle: { color: '#f4fbfa', fontSize: 20, fontWeight: '900', paddingHorizontal: 8, marginTop: 8 },
  notesCard: { backgroundColor: '#10242d', borderRadius: 14, padding: 14, marginTop: 18, marginBottom: 18 },
  notesText: { color: '#b3c9c9', fontSize: 13, lineHeight: 21, marginTop: 8 },
  questionCard: { backgroundColor: '#10242d', borderRadius: 14, padding: 14, marginTop: 12 },
  questionText: { color: '#f4fbfa', fontSize: 14, fontWeight: '800', lineHeight: 21, marginBottom: 10 },
  answerOption: { borderWidth: 1, borderColor: '#29414a', borderRadius: 11, padding: 12, marginTop: 8 },
  answerSelected: { borderColor: '#6ee7d0', backgroundColor: '#17413f' },
  answerText: { color: '#d8e6e7', fontSize: 13 },
  resultCard: { backgroundColor: '#123b36', borderRadius: 14, padding: 14, marginTop: 14 },
  resultTitle: { color: '#6ee7d0', fontSize: 15, fontWeight: '900' },
  resultText: { color: '#d8e6e7', fontSize: 13, marginTop: 6 },
  completeButton: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#6ee7d0', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, marginTop: 16, marginBottom: 8 },
  completeButtonText: { color: '#6ee7d0', fontSize: 13, fontWeight: '800' },
  lessonCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#10242d', borderWidth: 1, borderColor: '#203d47', borderRadius: 16, padding: 14, marginBottom: 10 },
  lessonNumber: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#1b4c4c', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  lessonNumberText: { color: '#83f1d9', fontWeight: '900' },
  lessonInfo: { flex: 1 },
  lessonTitle: { color: '#f2fbfa', fontSize: 13, fontWeight: '800' },
  lessonMeta: { color: '#91a7ae', fontSize: 11, marginTop: 5 },
  lessonType: { color: '#6ee7d0', fontSize: 9, fontWeight: '900', marginLeft: 8 },
  loader: { marginTop: 24 },
  busyOverlay: { position: 'absolute', top: 88, right: 22 },
  loading: { alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#a8b8bd', marginTop: 16, fontSize: 13 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.6 },
});
