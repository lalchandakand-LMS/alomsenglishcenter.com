import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Switch, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { NativeAdminOverview, saveNativeAdminSettings, uploadNativeAdminMedia } from './api';

type AppSettings = {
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
  dashboardBackgroundImage?: string;
  dashboardPrimaryColor?: string;
  dashboardAccentColor?: string;
  dashboardOverlayOpacity?: number;
  dashboardAnimationsEnabled?: boolean;
  appEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessageBn?: string;
  maintenanceMessageEn?: string;
  studentRegistrationEnabled?: boolean;
  courseCatalogEnabled?: boolean;
  liveClassesEnabled?: boolean;
  paymentsEnabled?: boolean;
  teacherPortalEnabled?: boolean;
};
type DashboardThemeSettings = { adminDashboardBackgroundImage?: string; adminDashboardOverlayOpacity?: number; adminDashboardPrimaryColor?: string; adminDashboardAccentColor?: string; adminDashboardAnimationsEnabled?: boolean };
type MediaAsset = { id: string; name: string; url: string; folder: string; addedAtIso: string };
type VerificationSettings = {
  emailEnabled?: boolean; smsEnabled?: boolean; smsRouteConfigured?: boolean;
  otpExpiryMinutes?: number; maxAttempts?: number; resendCooldownSeconds?: number; resendLimitPerWindow?: number;
};
type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const label = { color: '#7c2d12', fontSize: 11, fontWeight: '900' as const };
const resolveAsset = (url: string) => /^https?:\/\//i.test(url) ? url : 'https://alomsenglishcenter.com' + (url.startsWith('/') ? url : '/' + url);

export function NativeAdminAppsSettingsScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const settings = overview.settings as { appSettings?: AppSettings; themeColors?: DashboardThemeSettings };
  const saved = settings.appSettings || {};
  const sharedDashboard = settings.themeColors || {};
  const savedImageOpacity = sharedDashboard.adminDashboardOverlayOpacity !== undefined
    ? Math.round((1 - sharedDashboard.adminDashboardOverlayOpacity) * 100)
    : (saved.dashboardOverlayOpacity ?? 22);
  const [appName, setAppName] = useState(saved.appName || "Alom's English Center");
  const [appTaglineBn, setAppTaglineBn] = useState(saved.appTaglineBn || 'শিখুন • অনুশীলন করুন • এগিয়ে যান');
  const [appTaglineEn, setAppTaglineEn] = useState(saved.appTaglineEn || 'Learn. Practice. Achieve.');
  const [primaryColor, setPrimaryColor] = useState(saved.primaryColor || '#c45a12');
  const [accentColor, setAccentColor] = useState(saved.accentColor || '#ff7900');
  const [logoUrl, setLogoUrl] = useState(saved.logoUrl || '');
  const [launcherIconUrl, setLauncherIconUrl] = useState(saved.launcherIconUrl || '');
  const [splashEnabled, setSplashEnabled] = useState(saved.splashEnabled !== false);
  const [splashLogoUrl, setSplashLogoUrl] = useState(saved.splashLogoUrl || saved.logoUrl || '');
  const [splashTextBn, setSplashTextBn] = useState(saved.splashTextBn || 'শিখুন • অনুশীলন করুন • এগিয়ে যান');
  const [splashTextEn, setSplashTextEn] = useState(saved.splashTextEn || 'Learn. Practice. Achieve.');
  const [splashBackgroundColor, setSplashBackgroundColor] = useState(saved.splashBackgroundColor || '#FF7900');
  const [dashboardBackgroundImage, setDashboardBackgroundImage] = useState(sharedDashboard.adminDashboardBackgroundImage || saved.dashboardBackgroundImage || '');
  const [dashboardPrimaryColor, setDashboardPrimaryColor] = useState(sharedDashboard.adminDashboardPrimaryColor || saved.dashboardPrimaryColor || '#f97316');
  const [dashboardAccentColor, setDashboardAccentColor] = useState(sharedDashboard.adminDashboardAccentColor || saved.dashboardAccentColor || '#168bff');
  const [dashboardOverlayOpacity, setDashboardOverlayOpacity] = useState(String(Math.max(0, Math.min(80, savedImageOpacity))));
  const [dashboardAnimationsEnabled, setDashboardAnimationsEnabled] = useState((sharedDashboard.adminDashboardAnimationsEnabled ?? saved.dashboardAnimationsEnabled) !== false);
  const verificationSaved = (overview.settings as { verificationSettings?: VerificationSettings }).verificationSettings || {};
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(verificationSaved.emailEnabled !== false);
  const [otpExpiryMinutes, setOtpExpiryMinutes] = useState(String(verificationSaved.otpExpiryMinutes ?? 10));
  const [maxOtpAttempts, setMaxOtpAttempts] = useState(String(verificationSaved.maxAttempts ?? 5));
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(String(verificationSaved.resendCooldownSeconds ?? 60));
  const [resendLimitPerWindow, setResendLimitPerWindow] = useState(String(verificationSaved.resendLimitPerWindow ?? 3));
  const [mediaLibrary, setMediaLibrary] = useState<MediaAsset[]>((overview.settings as { mediaLibrary?: MediaAsset[] }).mediaLibrary || []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [appEnabled, setAppEnabled] = useState(saved.appEnabled !== false);
  const [maintenanceMode, setMaintenanceMode] = useState(saved.maintenanceMode === true);
  const [maintenanceMessageBn, setMaintenanceMessageBn] = useState(saved.maintenanceMessageBn || 'অ্যাপটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
  const [maintenanceMessageEn, setMaintenanceMessageEn] = useState(saved.maintenanceMessageEn || 'The app is temporarily under maintenance. Please try again shortly.');
  const [studentRegistrationEnabled, setStudentRegistrationEnabled] = useState(saved.studentRegistrationEnabled !== false);
  const [courseCatalogEnabled, setCourseCatalogEnabled] = useState(saved.courseCatalogEnabled !== false);
  const [liveClassesEnabled, setLiveClassesEnabled] = useState(saved.liveClassesEnabled !== false);
  const [paymentsEnabled, setPaymentsEnabled] = useState(saved.paymentsEnabled !== false);
  const [teacherPortalEnabled, setTeacherPortalEnabled] = useState(saved.teacherPortalEnabled !== false);

  useEffect(() => {
    const currentSettings = overview.settings as { appSettings?: AppSettings; themeColors?: DashboardThemeSettings };
    const current = currentSettings.appSettings || {};
    const sharedDashboard = currentSettings.themeColors || {};
    const currentImageOpacity = sharedDashboard.adminDashboardOverlayOpacity !== undefined
      ? Math.round((1 - sharedDashboard.adminDashboardOverlayOpacity) * 100)
      : (current.dashboardOverlayOpacity ?? 22);
    setAppName(current.appName || "Alom's English Center");
    setAppTaglineBn(current.appTaglineBn || 'শিখুন • অনুশীলন করুন • এগিয়ে যান');
    setAppTaglineEn(current.appTaglineEn || 'Learn. Practice. Achieve.');
    setPrimaryColor(current.primaryColor || '#c45a12');
    setAccentColor(current.accentColor || '#ff7900');
    setLogoUrl(current.logoUrl || '');
    setLauncherIconUrl(current.launcherIconUrl || '');
    setSplashEnabled(current.splashEnabled !== false);
    setSplashLogoUrl(current.splashLogoUrl || current.logoUrl || '');
    setSplashTextBn(current.splashTextBn || 'শিখুন • অনুশীলন করুন • এগিয়ে যান');
    setSplashTextEn(current.splashTextEn || 'Learn. Practice. Achieve.');
    setSplashBackgroundColor(current.splashBackgroundColor || '#FF7900');
    setDashboardBackgroundImage(sharedDashboard.adminDashboardBackgroundImage || current.dashboardBackgroundImage || '');
    setDashboardPrimaryColor(sharedDashboard.adminDashboardPrimaryColor || current.dashboardPrimaryColor || '#f97316');
    setDashboardAccentColor(sharedDashboard.adminDashboardAccentColor || current.dashboardAccentColor || '#168bff');
    setDashboardOverlayOpacity(String(Math.max(0, Math.min(80, currentImageOpacity))));
    setDashboardAnimationsEnabled((sharedDashboard.adminDashboardAnimationsEnabled ?? current.dashboardAnimationsEnabled) !== false);
    setMediaLibrary(((overview.settings as { mediaLibrary?: MediaAsset[] }).mediaLibrary || []));
    setAppEnabled(current.appEnabled !== false);
    setMaintenanceMode(current.maintenanceMode === true);
    setMaintenanceMessageBn(current.maintenanceMessageBn || 'অ্যাপটি সাময়িক রক্ষণাবেক্ষণে রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    setMaintenanceMessageEn(current.maintenanceMessageEn || 'The app is temporarily under maintenance. Please try again shortly.');
    setStudentRegistrationEnabled(current.studentRegistrationEnabled !== false);
    setCourseCatalogEnabled(current.courseCatalogEnabled !== false);
    setLiveClassesEnabled(current.liveClassesEnabled !== false);
    setPaymentsEnabled(current.paymentsEnabled !== false);
    setTeacherPortalEnabled(current.teacherPortalEnabled !== false);
    const verification = (overview.settings as { verificationSettings?: VerificationSettings }).verificationSettings || {};
    setEmailOtpEnabled(verification.emailEnabled !== false);
    setOtpExpiryMinutes(String(verification.otpExpiryMinutes ?? 10));
    setMaxOtpAttempts(String(verification.maxAttempts ?? 5));
    setResendCooldownSeconds(String(verification.resendCooldownSeconds ?? 60));
    setResendLimitPerWindow(String(verification.resendLimitPerWindow ?? 3));
  }, [overview.settings]);

  const uploadImage = async (target: 'logo' | 'icon' | 'splash' | 'dashboard') => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { onError('ছবি আপলোড করতে Gallery permission দিতে হবে।'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: target === 'dashboard' ? [16, 9] : [1, 1], quality: 0.9, base64: true });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) { onError('নির্বাচিত ছবির data পাওয়া যায়নি।'); return; }
      const mime = (asset.mimeType || 'image/jpeg').toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) { onError('শুধু PNG, JPG অথবা WebP ছবি ব্যবহার করুন।'); return; }
      if (Math.floor(asset.base64.length * 3 / 4) > 5 * 1024 * 1024) { onError('ছবির সাইজ ৫ MB-এর মধ্যে হতে হবে।'); return; }
      setUploading(true);
      const filename = target === 'dashboard' ? 'aec-admin-dashboard-background' : target === 'icon' ? 'aec-app-launcher-icon' : target === 'splash' ? 'aec-app-splash-logo' : 'aec-app-brand-logo';
      const uploaded = await uploadNativeAdminMedia(token, adminPinToken, 'data:' + mime + ';base64,' + asset.base64, filename, 'branding');
      setMediaLibrary((current) => [uploaded.asset, ...current.filter((item) => item.id !== uploaded.asset.id)].slice(0, 80));
      if (target === 'dashboard') setDashboardBackgroundImage(uploaded.url);
      else if (target === 'icon') setLauncherIconUrl(uploaded.url);
      else if (target === 'splash') setSplashLogoUrl(uploaded.url);
      else { setLogoUrl(uploaded.url); setSplashLogoUrl(uploaded.url); }
      Alert.alert('Upload সম্পন্ন', 'ছবিটি Apps Settings-এ যুক্ত হয়েছে। পরিবর্তন কার্যকর করতে Save Apps Settings চাপুন।');
    } catch (error) { onError(error instanceof Error ? error.message : 'ছবি Upload করা যায়নি।'); }
    finally { setUploading(false); }
  };

  const save = async () => {
    if (appName.trim().length < 2) { onError('App name কমপক্ষে ২ অক্ষরের হতে হবে।'); return; }
    if (!/^#[0-9a-fA-F]{6}$/.test(splashBackgroundColor.trim()) || !/^#[0-9a-fA-F]{6}$/.test(primaryColor.trim()) || !/^#[0-9a-fA-F]{6}$/.test(accentColor.trim()) || !/^#[0-9a-fA-F]{6}$/.test(dashboardPrimaryColor.trim()) || !/^#[0-9a-fA-F]{6}$/.test(dashboardAccentColor.trim())) { onError('সব Color #RRGGBB format-এ দিন।'); return; }
    const overlayOpacity = Number(dashboardOverlayOpacity);
    if (!Number.isInteger(overlayOpacity) || overlayOpacity < 0 || overlayOpacity > 80) { onError('Dashboard background opacity 0–80 এর মধ্যে দিন।'); return; }
    const otpExpiry = Number(otpExpiryMinutes), otpAttempts = Number(maxOtpAttempts), cooldown = Number(resendCooldownSeconds), resendLimit = Number(resendLimitPerWindow);
    if (!Number.isInteger(otpExpiry) || otpExpiry < 2 || otpExpiry > 30 || !Number.isInteger(otpAttempts) || otpAttempts < 3 || otpAttempts > 10 || !Number.isInteger(cooldown) || cooldown < 30 || cooldown > 600 || !Number.isInteger(resendLimit) || resendLimit < 1 || resendLimit > 10) { onError('OTP expiry 2–30 মিনিট, ভুল চেষ্টার সীমা 3–10, resend cooldown 30–600 সেকেন্ড এবং resend limit 1–10 দিন।'); return; }
    setSaving(true);
    try {
      const dashboardImageOpacity = overlayOpacity / 100;
      const themeColors = {
        ...((overview.settings as { themeColors?: Record<string, unknown> }).themeColors || {}),
        adminDashboardBackgroundImage: dashboardBackgroundImage.trim(),
        adminDashboardPrimaryColor: dashboardPrimaryColor.trim(),
        adminDashboardAccentColor: dashboardAccentColor.trim(),
        adminDashboardOverlayOpacity: 1 - dashboardImageOpacity,
        adminDashboardAnimationsEnabled: dashboardAnimationsEnabled,
      };
      await saveNativeAdminSettings(token, adminPinToken, { themeColors, verificationSettings: { emailEnabled: emailOtpEnabled, smsEnabled: false, smsRouteConfigured: false, otpExpiryMinutes: otpExpiry, maxAttempts: otpAttempts, resendCooldownSeconds: cooldown, resendLimitPerWindow: resendLimit }, appSettings: {
        appName: appName.trim(), appTaglineBn: appTaglineBn.trim(), appTaglineEn: appTaglineEn.trim(), primaryColor: primaryColor.trim(), accentColor: accentColor.trim(), logoUrl: logoUrl.trim(), launcherIconUrl: launcherIconUrl.trim(),
        appEnabled, maintenanceMode, maintenanceMessageBn: maintenanceMessageBn.trim(), maintenanceMessageEn: maintenanceMessageEn.trim(),
        studentRegistrationEnabled, courseCatalogEnabled, liveClassesEnabled, paymentsEnabled, teacherPortalEnabled,
        splashEnabled, splashLogoUrl: splashLogoUrl.trim(), splashTextBn: splashTextBn.trim(),
        splashTextEn: splashTextEn.trim(), splashBackgroundColor: splashBackgroundColor.trim(), dashboardBackgroundImage: dashboardBackgroundImage.trim(),
        dashboardPrimaryColor: dashboardPrimaryColor.trim(), dashboardAccentColor: dashboardAccentColor.trim(), dashboardOverlayOpacity: overlayOpacity, dashboardAnimationsEnabled,
      }, mediaLibrary });
      await onRefresh();
      Alert.alert('Apps Settings সংরক্ষিত', 'App branding ও splash screen settings আপডেট হয়েছে। Launcher icon নতুন APK/AAB build ও Play Store release-এর পর ডিভাইসে পরিবর্তন হবে।');
    } catch (error) { onError(error instanceof Error ? error.message : 'Apps Settings সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  const mediaChoices = (target: 'logo' | 'icon' | 'splash' | 'dashboard', currentUrl: string, apply: (url: string) => void) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {mediaLibrary.filter((item) => item.url).slice(0, 12).map((item) => (
        <Pressable key={item.id} onPress={() => apply(item.url)} style={{ backgroundColor: currentUrl === item.url ? '#ffedd5' : '#f1f5f9', borderRadius: 7, padding: 7 }}>
          <Text style={{ color: '#7c2d12', fontSize: 9 }}>Use {target}: {item.name || item.url}</Text>
        </Pressable>
      ))}
    </View>
  );

  const uploadButton = (target: 'logo' | 'icon' | 'splash' | 'dashboard', title: string) => (
    <Pressable disabled={uploading} onPress={() => void uploadImage(target)} style={{ backgroundColor: '#ffead8', padding: 10, borderRadius: 9, alignItems: 'center', opacity: uploading ? 0.5 : 1 }}>
      <Text style={{ color: '#7c2d12', fontSize: 10, fontWeight: '900' }}>{uploading ? 'Uploading…' : title}</Text>
    </Pressable>
  );

  return (
    <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fed7aa', borderRadius: 16, padding: 14, gap: 11 }}>
      <Text style={{ color: '#1f2937', fontSize: 16, fontWeight: '900' }}>Apps Settings</Text>
      <Text style={{ color: '#475569', fontSize: 10, lineHeight: 15 }}>এখানে App-এর Logo, Theme ও Splash নিয়ন্ত্রণ করুন। App Homepage-এর Slider, Teacher photo, Admission Banner ও announcement Website CMS-এর একই content থেকে আসে; Homepage CMS-এ পরিবর্তন করলে App-এও দেখা যাবে।</Text>
      <View style={{ backgroundColor: '#fff7ed', borderColor: '#fdba74', borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 }}>
        <Text style={{ color: '#9a3412', fontSize: 14, fontWeight: '900' }}>App Control Center</Text>
        <Text style={{ color: '#7c2d12', fontSize: 10, lineHeight: 15 }}>Save করার পর App-এর পরবর্তী server refresh-এ নিয়ন্ত্রণগুলো কার্যকর হবে। Admin access বন্ধ হবে না।</Text>
        {([
          ['appEnabled', 'Student App Access', appEnabled, setAppEnabled],
          ['maintenanceMode', 'Maintenance Mode', maintenanceMode, setMaintenanceMode],
          ['studentRegistrationEnabled', 'Student Registration', studentRegistrationEnabled, setStudentRegistrationEnabled],
          ['courseCatalogEnabled', 'Course Catalog', courseCatalogEnabled, setCourseCatalogEnabled],
          ['liveClassesEnabled', 'Live Classes', liveClassesEnabled, setLiveClassesEnabled],
          ['paymentsEnabled', 'Course Checkout', paymentsEnabled, setPaymentsEnabled],
          ['teacherPortalEnabled', 'Teacher Portal', teacherPortalEnabled, setTeacherPortalEnabled],
        ] as const).map(([key, title, value, setter]) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 3 }}>
            <Text style={{ color: '#7c2d12', fontSize: 11, fontWeight: '800', flex: 1 }}>{title}</Text>
            <Switch value={value} onValueChange={setter} trackColor={{ false: '#cbd5e1', true: '#fb923c' }} thumbColor={value ? '#9a3412' : '#f8fafc'} />
          </View>
        ))}
        <Text style={label}>Maintenance Message (বাংলা)</Text>
        <TextInput value={maintenanceMessageBn} onChangeText={setMaintenanceMessageBn} multiline style={[field, { minHeight: 58, textAlignVertical: 'top' }]} />
        <Text style={label}>Maintenance Message (English)</Text>
        <TextInput value={maintenanceMessageEn} onChangeText={setMaintenanceMessageEn} multiline style={[field, { minHeight: 58, textAlignVertical: 'top' }]} />
      </View>
      <Text style={label}>App Name</Text>
      <TextInput value={appName} onChangeText={setAppName} placeholder="App name" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>App Tagline (বাংলা)</Text>
      <TextInput value={appTaglineBn} onChangeText={setAppTaglineBn} placeholder="App tagline Bangla" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>App Tagline (English)</Text>
      <TextInput value={appTaglineEn} onChangeText={setAppTaglineEn} placeholder="App tagline English" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#9a3412', fontSize: 13, fontWeight: '900', marginTop: 8 }}>Appearance & Theme</Text>
      <Text style={label}>App Theme · Primary Color (#RRGGBB)</Text>
      <TextInput value={primaryColor} onChangeText={setPrimaryColor} autoCapitalize="none" placeholder="#c45a12" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>App Theme · Accent Color (#RRGGBB)</Text>
      <TextInput value={accentColor} onChangeText={setAccentColor} autoCapitalize="none" placeholder="#ff7900" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#9a3412', fontSize: 13, fontWeight: '900', marginTop: 8 }}>Admin Dashboard Appearance</Text>
      <Text style={{ color: '#64748b', fontSize: 9, lineHeight: 14 }}>AEC dashboard reference background image. Upload a wide 16:9 building/background image; choose the primary and accent colors below to match the supplied navy, orange and neon dashboard style.</Text>
      <TextInput value={dashboardBackgroundImage} onChangeText={setDashboardBackgroundImage} autoCapitalize="none" placeholder="Admin dashboard background image URL" placeholderTextColor="#64748b" style={field} />
      {uploadButton('dashboard', 'Gallery থেকে Admin Dashboard Image Upload / Replace')}
      {mediaChoices('dashboard', dashboardBackgroundImage, setDashboardBackgroundImage)}
      {dashboardBackgroundImage ? <Image source={{ uri: resolveAsset(dashboardBackgroundImage) }} style={{ width: '100%', height: 130, borderRadius: 10 }} resizeMode="cover" /> : null}
      <Text style={label}>Dashboard Primary Color (#RRGGBB)</Text>
      <TextInput value={dashboardPrimaryColor} onChangeText={setDashboardPrimaryColor} autoCapitalize="none" placeholder="#f97316" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>Dashboard Accent Color (#RRGGBB)</Text>
      <TextInput value={dashboardAccentColor} onChangeText={setDashboardAccentColor} autoCapitalize="none" placeholder="#168bff" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>Background Image Opacity · 0–80%</Text>
      <TextInput value={dashboardOverlayOpacity} onChangeText={setDashboardOverlayOpacity} keyboardType="number-pad" placeholder="22" placeholderTextColor="#64748b" style={field} />
      <Pressable onPress={() => setDashboardAnimationsEnabled(value => !value)} style={{ backgroundColor: dashboardAnimationsEnabled ? '#ffead8' : '#e5e7eb', padding: 10, borderRadius: 9 }}>
        <Text style={{ color: '#7c2d12', fontSize: 10, fontWeight: '900' }}>Dashboard Glow / Animation Effects: {dashboardAnimationsEnabled ? 'Enabled' : 'Disabled'} · Tap to change</Text>
      </Pressable>
      <Text style={{ color: '#9a3412', fontSize: 13, fontWeight: '900', marginTop: 8 }}>Branding</Text>
      <Text style={label}>In-App Brand Logo</Text>
      <TextInput value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" placeholder="App logo URL" placeholderTextColor="#64748b" style={field} />
      {uploadButton('logo', 'Gallery থেকে App Logo Upload / Replace')}
      {mediaChoices('logo', logoUrl, setLogoUrl)}
      {logoUrl ? <Image source={{ uri: resolveAsset(logoUrl) }} style={{ width: 88, height: 88, alignSelf: 'center' }} resizeMode="contain" /> : null}
      <Text style={label}>Android Launcher Icon · Next App Release</Text>
      <Text style={{ color: '#64748b', fontSize: 9, lineHeight: 14 }}>Admin এখানে Icon source বদলাতে পারবেন। ফোনের Home Screen / App Drawer Icon বদলাতে নতুন Android APK/AAB build ও Play Store update প্রয়োজন।</Text>
      <TextInput value={launcherIconUrl} onChangeText={setLauncherIconUrl} autoCapitalize="none" placeholder="Launcher icon image URL" placeholderTextColor="#64748b" style={field} />
      {uploadButton('icon', 'Gallery থেকে Launcher Icon Upload / Replace')}
      {mediaChoices('icon', launcherIconUrl, setLauncherIconUrl)}
      {launcherIconUrl ? <Image source={{ uri: resolveAsset(launcherIconUrl) }} style={{ width: 76, height: 76, alignSelf: 'center', borderRadius: 16 }} resizeMode="contain" /> : null}
      <Text style={{ color: '#9a3412', fontSize: 13, fontWeight: '900', marginTop: 8 }}>Loading Screen Branding Settings</Text>
      <Pressable onPress={() => setSplashEnabled((value) => !value)} style={{ backgroundColor: splashEnabled ? '#ffead8' : '#e5e7eb', padding: 10, borderRadius: 9 }}>
        <Text style={{ color: '#7c2d12', fontSize: 10, fontWeight: '900' }}>Loading Screen Branding: {splashEnabled ? 'Enabled' : 'Disabled'} · Tap to change</Text>
      </Pressable>
      <Text style={label}>Splash Screen Logo</Text>
      <TextInput value={splashLogoUrl} onChangeText={setSplashLogoUrl} autoCapitalize="none" placeholder="Splash logo URL" placeholderTextColor="#64748b" style={field} />
      {uploadButton('splash', 'Gallery থেকে Splash Logo Upload / Replace')}
      {mediaChoices('splash', splashLogoUrl, setSplashLogoUrl)}
      {splashLogoUrl ? <Image source={{ uri: resolveAsset(splashLogoUrl) }} style={{ width: 88, height: 88, alignSelf: 'center' }} resizeMode="contain" /> : null}
      <Text style={label}>Splash Screen Text (বাংলা)</Text>
      <TextInput value={splashTextBn} onChangeText={setSplashTextBn} placeholder="বাংলা Splash text" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>Splash Screen Text (English)</Text>
      <TextInput value={splashTextEn} onChangeText={setSplashTextEn} placeholder="English Splash text" placeholderTextColor="#64748b" style={field} />
      <Text style={label}>Loading Screen Background Color</Text>
      <TextInput value={splashBackgroundColor} onChangeText={setSplashBackgroundColor} autoCapitalize="none" placeholder="#FF7900" placeholderTextColor="#64748b" style={field} />
      <Text style={{ color: '#9a3412', fontSize: 13, fontWeight: '900', marginTop: 10 }}>Account Verification & OTP Security</Text>
      <Text style={{ color: '#64748b', fontSize: 9, lineHeight: 14 }}>Email OTP এখন চালু আছে। SMS পাঠানোর অনুমোদিত route যুক্ত না হওয়া পর্যন্ত SMS delivery বন্ধ থাকবে; শুধু toggle দিয়ে SMS চালু হবে না।</Text>
      <Pressable onPress={() => setEmailOtpEnabled(value => !value)} style={{ backgroundColor: emailOtpEnabled ? '#ffead8' : '#e5e7eb', padding: 10, borderRadius: 9 }}><Text style={{ color: '#7c2d12', fontSize: 10, fontWeight: '900' }}>Email OTP: {emailOtpEnabled ? 'Enabled' : 'Disabled'} · Tap to change</Text></Pressable>
      <Text style={label}>OTP Expiry · 2–30 minutes</Text><TextInput value={otpExpiryMinutes} onChangeText={setOtpExpiryMinutes} keyboardType="number-pad" style={field} />
      <Text style={label}>Maximum Wrong Attempts · 3–10</Text><TextInput value={maxOtpAttempts} onChangeText={setMaxOtpAttempts} keyboardType="number-pad" style={field} />
      <Text style={label}>Resend Cooldown · 30–600 seconds</Text><TextInput value={resendCooldownSeconds} onChangeText={setResendCooldownSeconds} keyboardType="number-pad" style={field} />
      <Text style={label}>Resend Limit per 15 minutes · 1–10</Text><TextInput value={resendLimitPerWindow} onChangeText={setResendLimitPerWindow} keyboardType="number-pad" style={field} />
      <View style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 10, gap: 4 }}><Text style={{ color: '#9a3412', fontSize: 10, fontWeight: '900' }}>SMS OTP · Not connected</Text><Text style={{ color: '#64748b', fontSize: 9 }}>নিজস্ব OTP engine প্রস্তুত করা হচ্ছে। মোবাইলে SMS পাঠাতে অনুমোদিত SMS gateway/operator route ও server credentials লাগবে।</Text></View>
      <Pressable disabled={saving || uploading} onPress={() => void save()} style={{ backgroundColor: '#c45a12', padding: 12, borderRadius: 9, alignItems: 'center', opacity: saving || uploading ? 0.5 : 1 }}>
        <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Save Apps Settings'}</Text>
      </Pressable>
    </View>
  );
}
