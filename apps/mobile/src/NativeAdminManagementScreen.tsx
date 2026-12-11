import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  NativeAdminOverview,
  deleteNativeAdminBranchManager,
  deleteNativeAdminCoupon,
  deleteNativeAdminGuardianReport,
  saveNativeAdminBranchManager,
  saveNativeAdminCoupon,
  saveNativeAdminGuardianReport,
  updateNativeAdminUser,
  revokeNativeAdminUserSessions,
} from './api';
import { NativeAdminCmsScreen } from './NativeAdminCmsScreen';
import { NativeAdminSliderBuilderScreen } from './NativeAdminSliderBuilderScreen';
import { NativeAdminInventoryScreen } from './NativeAdminInventoryScreen';
import { NativeAdminCertificatesScreen } from './NativeAdminCertificatesScreen';
import { NativeAdminCoursesScreen } from './NativeAdminCoursesScreen';

type Props = {
  token: string;
  currentAdminUid: string;
  adminPinToken: string;
  overview: NativeAdminOverview;
  onRefresh: () => Promise<void>;
  onError: (message: string) => void;
};

const roles = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'branch_manager', label: 'Branch Manager' },
] as const;

const card = { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', borderRadius: 16, padding: 14, gap: 10 } as const;
const input = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const title = { color: '#1f2937', fontSize: 15, fontWeight: '900' as const };
const muted = { color: '#475569', fontSize: 10, lineHeight: 15 } as const;

export function NativeAdminManagementScreen({ token, currentAdminUid, adminPinToken, overview, onRefresh, onError }: Props) {
  const [roleSearch, setRoleSearch] = useState('');
  const [roleEdits, setRoleEdits] = useState<Record<string, string>>({});
  const [profileEdits, setProfileEdits] = useState<Record<string, { displayName: string; phone: string }>>({});
  const [branchEdits, setBranchEdits] = useState<Record<string, string>>({});
  const [savingUid, setSavingUid] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState('10');
  const [couponExpiry, setCouponExpiry] = useState('');
  const [couponActive, setCouponActive] = useState(true);
  const [editingCouponCode, setEditingCouponCode] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [managerId, setManagerId] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerBranch, setManagerBranch] = useState('');
  const [managerCity, setManagerCity] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [savingManager, setSavingManager] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [reportPeriod, setReportPeriod] = useState('');
  const [reportNote, setReportNote] = useState('');
  const [savingReport, setSavingReport] = useState(false);
  const [editingReportId, setEditingReportId] = useState('');

  const saveRole = async (uid: string, currentRole: string) => {
    const role = roleEdits[uid] || currentRole;
    if (!roles.some((item) => item.value === role)) return onError('একটি বৈধ Role নির্বাচন করুন।');
    setSavingUid(uid);
    try {
      const profile = profileEdits[uid];
      await updateNativeAdminUser(token, adminPinToken, uid, {
        role: role as 'student' | 'teacher' | 'guardian' | 'branch_manager',
        branchId: (branchEdits[uid] ?? '').trim(),
        ...(profile ? { displayName: profile.displayName.trim(), phone: profile.phone.trim() } : {}),
      });
      await onRefresh();
      Alert.alert('আপডেট সম্পন্ন', 'অ্যাকাউন্টের Role ও Branch assignment সংরক্ষণ হয়েছে।');
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Role আপডেট করা যায়নি।');
    } finally { setSavingUid(''); }
  };

  const createCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    const discountPercent = Number(couponDiscount);
    if (code.length < 3 || !Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
      onError('Coupon code কমপক্ষে ৩ অক্ষর এবং Discount ১–১০০% হতে হবে।');
      return;
    }
    setSavingCoupon(true);
    try {
      await saveNativeAdminCoupon(token, adminPinToken, { code, discountPercent, expiresAt: couponExpiry.trim(), active: couponActive });
      setCouponCode(''); setCouponDiscount('10'); setCouponExpiry(''); setCouponActive(true); setEditingCouponCode('');
      await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'Coupon তৈরি করা যায়নি।'); }
    finally { setSavingCoupon(false); }
  };

  const editManager = (manager: NativeAdminOverview['branchManagers'][number]) => {
    setManagerId(manager.id); setManagerName(manager.name); setManagerEmail(manager.email);
    setManagerBranch(manager.branchName); setManagerCity(manager.city); setManagerPhone(manager.phone);
  };
  const resetManager = () => {
    setManagerId(''); setManagerName(''); setManagerEmail(''); setManagerBranch(''); setManagerCity(''); setManagerPhone('');
  };
  const saveManager = async () => {
    if (managerName.trim().length < 2 || !managerEmail.trim() || managerBranch.trim().length < 2) {
      onError('Manager-এর নাম, Email ও Branch-এর নাম দিতে হবে।'); return;
    }
    setSavingManager(true);
    try {
      await saveNativeAdminBranchManager(token, adminPinToken, {
        ...(managerId ? { id: managerId } : {}), name: managerName.trim(), email: managerEmail.trim(),
        branchName: managerBranch.trim(), city: managerCity.trim(), phone: managerPhone.trim(), active: true,
      });
      resetManager(); await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'Branch Manager সংরক্ষণ করা যায়নি।'); }
    finally { setSavingManager(false); }
  };

  const createReport = async () => {
    if (!guardianEmail.trim() || !studentEmail.trim() || reportPeriod.trim().length < 2) {
      onError('Guardian email, Student email ও Report period দিতে হবে।'); return;
    }
    setSavingReport(true);
    try {
      await saveNativeAdminGuardianReport(token, adminPinToken, {
        ...(editingReportId ? { id: editingReportId } : {}), guardianEmail: guardianEmail.trim(), studentEmail: studentEmail.trim(),
        reportPeriod: reportPeriod.trim(), summaryNote: reportNote.trim(),
      });
      setGuardianEmail(''); setStudentEmail(''); setReportPeriod(''); setReportNote(''); setEditingReportId('');
      await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'Guardian report তৈরি করা যায়নি।'); }
    finally { setSavingReport(false); }
  };

  const confirmDelete = (label: string, action: () => Promise<void>) => Alert.alert('মুছে ফেলবেন?', label, [
    { text: 'বাতিল', style: 'cancel' },
    { text: 'মুছে ফেলুন', style: 'destructive', onPress: () => { void action().catch((error) => onError(error instanceof Error ? error.message : 'মুছে ফেলা যায়নি।')); } },
  ]);

  return (
    <View style={{ gap: 14 }}>
      <NativeAdminCmsScreen token={token} adminPinToken={adminPinToken} overview={overview} onRefresh={onRefresh} onError={onError} />
      <NativeAdminSliderBuilderScreen token={token} adminPinToken={adminPinToken} overview={overview} onRefresh={onRefresh} onError={onError} />
      <NativeAdminInventoryScreen token={token} adminPinToken={adminPinToken} overview={overview} onError={onError} />
      <NativeAdminCoursesScreen token={token} adminPinToken={adminPinToken} overview={overview} onRefresh={onRefresh} onError={onError} />

      <View style={card}>
        <Text style={title}>User Verification & Fraud Review</Text>
        <Text style={muted}>এটি স্বয়ংক্রিয় সিদ্ধান্ত নয়। Email verification ও গত ২৪ ঘণ্টার privacy-safe network/browser signal দেখে সন্দেহজনক অ্যাকাউন্ট Admin Review-এর জন্য দেখানো হয়। একই Wi-Fi ব্যবহার করলেই কাউকে Fake ধরা হবে না।</Text>
        {overview.users.filter((item) => !item.emailVerified || (item.fraudRiskLevel && item.fraudRiskLevel !== 'low')).slice(0, 50).map((account) => (
          <View key={account.uid} style={{ backgroundColor: '#fff7ed', borderRadius: 11, padding: 11, gap: 6 }}>
            <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{account.displayName || account.email}</Text>
            <Text style={muted}>{account.email} · {account.active ? 'Active' : 'Suspended'}</Text>
            <Text style={{ color: account.emailVerified ? '#166534' : '#9a3412', fontSize: 10, fontWeight: '900' }}>Email: {account.emailVerified ? 'Verified' : 'Pending verification'}</Text>
            <Text style={{ color: account.fraudRiskLevel === 'high' ? '#b91c1c' : account.fraudRiskLevel === 'medium' ? '#9a3412' : '#64748b', fontSize: 10, fontWeight: '900' }}>Risk: {(account.fraudRiskLevel || 'low').toUpperCase()}</Text>
            {(account.fraudRiskReasons || []).map((reason, index) => <Text key={index} style={muted}>• {reason}</Text>)}
            {!account.emailVerified ? <Text style={muted}>ইমেইল OTP সম্পন্ন না হওয়া পর্যন্ত এই অ্যাকাউন্টে Login অনুমোদিত নয়।</Text> : null}
            <Pressable onPress={() => Alert.alert(account.active ? 'অ্যাকাউন্ট সাময়িক বন্ধ করবেন?' : 'অ্যাকাউন্ট পুনরায় চালু করবেন?', account.email, [{ text: 'Cancel', style: 'cancel' }, { text: account.active ? 'Suspend' : 'Reactivate', style: account.active ? 'destructive' : 'default', onPress: () => void updateNativeAdminUser(token, adminPinToken, account.uid, { active: !account.active }).then(onRefresh).catch((error) => onError(error instanceof Error ? error.message : 'অ্যাকাউন্টের অবস্থা পরিবর্তন করা যায়নি।')) }])} style={{ backgroundColor: account.active ? '#fee2e2' : '#dcfce7', padding: 8, borderRadius: 8, alignItems: 'center' }}>
              <Text style={{ color: account.active ? '#991b1b' : '#166534', fontSize: 10, fontWeight: '900' }}>{account.active ? 'Suspend Account' : 'Reactivate Account'}</Text>
            </Pressable>
          </View>
        ))}
        {!overview.users.some((item) => !item.emailVerified || (item.fraudRiskLevel && item.fraudRiskLevel !== 'low')) ? <Text style={muted}>এখন কোনো Pending বা suspicious account নেই।</Text> : null}
      </View>

      <View style={card}>
        <Text style={title}>Role ও Branch Access Management</Text>
        <Text style={muted}>বিদ্যমান User account-এর Role এবং Branch assignment পরিবর্তন করুন। নিজের Admin account-কে এই তালিকায় পরিবর্তন করা যাবে না।</Text>
        <TextInput value={roleSearch} onChangeText={setRoleSearch} placeholder="নাম, Email বা UID দিয়ে খুঁজুন" placeholderTextColor="#64748b" style={input} />
        {overview.users.filter((item) => item.role !== 'admin' && (item.displayName + ' ' + item.email + ' ' + item.uid).toLowerCase().includes(roleSearch.trim().toLowerCase())).slice(0, 50).map((account) => (
          <View key={account.uid} style={{ backgroundColor: '#fff7ed', borderRadius: 11, padding: 11, gap: 8 }}>
            <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{account.displayName || account.email}</Text>
            <Text style={muted}>{account.email} · {account.role} · {account.active ? 'Active' : 'Inactive'}</Text>
            <TextInput
              value={profileEdits[account.uid]?.displayName ?? account.displayName ?? ''}
              onChangeText={(value) => setProfileEdits((current) => ({ ...current, [account.uid]: { displayName: value, phone: current[account.uid]?.phone ?? account.phone ?? '' } }))}
              placeholder="পূর্ণ নাম / Full name"
              placeholderTextColor="#64748b"
              style={input}
            />
            <TextInput
              value={profileEdits[account.uid]?.phone ?? account.phone ?? ''}
              onChangeText={(value) => setProfileEdits((current) => ({ ...current, [account.uid]: { displayName: current[account.uid]?.displayName ?? account.displayName ?? '', phone: value } }))}
              keyboardType="phone-pad"
              placeholder="মোবাইল নম্বর / Phone"
              placeholderTextColor="#64748b"
              style={input}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {roles.map((role) => (
                <Pressable key={role.value} onPress={() => setRoleEdits((current) => ({ ...current, [account.uid]: role.value }))} style={{ paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, backgroundColor: (roleEdits[account.uid] || account.role) === role.value ? '#c45a12' : '#ffead8' }}>
                  <Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '800' }}>{role.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={branchEdits[account.uid] ?? account.branchId ?? ''} onChangeText={(value) => setBranchEdits((current) => ({ ...current, [account.uid]: value }))} placeholder="Branch ID (প্রযোজ্য হলে)" placeholderTextColor="#64748b" style={input} />
            <Pressable disabled={savingUid === account.uid} onPress={() => void saveRole(account.uid, account.role)} style={{ backgroundColor: '#17633e', padding: 9, borderRadius: 8, alignItems: 'center', opacity: savingUid === account.uid ? 0.5 : 1 }}>
              <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{savingUid === account.uid ? 'সংরক্ষণ হচ্ছে…' : 'Role ও Branch সংরক্ষণ'}</Text>
            </Pressable>
            {account.uid !== currentAdminUid && (
              <Pressable
                onPress={() => Alert.alert('সব ডিভাইস থেকে লগআউট করাবেন?', `${account.displayName || account.email} - সব সক্রিয় session বাতিল হবে।`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Revoke All Sessions', style: 'destructive', onPress: () => void revokeNativeAdminUserSessions(token, adminPinToken, account.uid).then(() => { Alert.alert('সম্পন্ন', 'ব্যবহারকারীর সব সক্রিয় session বাতিল হয়েছে।'); return onRefresh(); }).catch((error) => onError(error instanceof Error ? error.message : 'Sessions বাতিল করা যায়নি।')) },
                ])}
                style={{ backgroundColor: '#fee2e2', padding: 9, borderRadius: 8, alignItems: 'center' }}
              >
                <Text style={{ color: '#991b1b', fontSize: 10, fontWeight: '900' }}>সব ডিভাইস থেকে লগআউট (Revoke Sessions)</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>

      <View style={card}>
        <Text style={title}>Coupon Management</Text>
        <TextInput value={couponCode} onChangeText={setCouponCode} autoCapitalize="characters" placeholder="Coupon code" placeholderTextColor="#64748b" style={input} />
        <TextInput value={couponDiscount} onChangeText={setCouponDiscount} keyboardType="number-pad" placeholder="Discount percent" placeholderTextColor="#64748b" style={input} />
        <TextInput value={couponExpiry} onChangeText={setCouponExpiry} placeholder="Expiry date (optional)" placeholderTextColor="#64748b" style={input} />
        <Pressable disabled={savingCoupon} onPress={() => void createCoupon()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{savingCoupon ? 'তৈরি হচ্ছে…' : 'Coupon তৈরি / আপডেট'}</Text></Pressable>
        {overview.coupons.map((coupon) => (
          <View key={coupon.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: '#1f2937', fontWeight: '900', fontSize: 12 }}>{coupon.code} · {coupon.discountPercent}%</Text>
                <Text style={muted}>{coupon.active ? 'Active' : 'Inactive'}{coupon.expiresAt ? ' · ' + coupon.expiresAt : ''}</Text>
              </View>
              <Pressable onPress={() => { setEditingCouponCode(coupon.code); setCouponCode(coupon.code); setCouponDiscount(String(coupon.discountPercent)); setCouponExpiry(coupon.expiresAt || ''); setCouponActive(coupon.active); }} style={{ backgroundColor: '#ffead8', padding: 8, borderRadius: 8 }}><Text style={{ color: '#7c2d12', fontSize: 9, fontWeight: '900' }}>Edit</Text></Pressable>
              <Pressable onPress={() => confirmDelete(coupon.code, async () => { await deleteNativeAdminCoupon(token, adminPinToken, coupon.id); if (editingCouponCode === coupon.code) { setEditingCouponCode(''); setCouponCode(''); } await onRefresh(); })} style={{ backgroundColor: '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>Delete</Text></Pressable>
            </View>
            <Pressable onPress={() => void saveNativeAdminCoupon(token, adminPinToken, { code: coupon.code, discountPercent: coupon.discountPercent, expiresAt: coupon.expiresAt, active: !coupon.active }).then(onRefresh).catch((error) => onError(error instanceof Error ? error.message : 'Coupon status পরিবর্তন করা যায়নি।'))} style={{ backgroundColor: coupon.active ? '#fee2e2' : '#dcfce7', padding: 8, borderRadius: 8, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 9, fontWeight: '900' }}>{coupon.active ? 'Deactivate Coupon' : 'Activate Coupon'}</Text></Pressable>
          </View>
        ))}
        {!overview.coupons.length && <Text style={muted}>কোনো Coupon নেই।</Text>}
      </View>

      <View style={card}>
        <Text style={title}>Branch Manager Directory</Text>
        <TextInput value={managerName} onChangeText={setManagerName} placeholder="Manager name" placeholderTextColor="#64748b" style={input} />
        <TextInput value={managerEmail} onChangeText={setManagerEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Manager email" placeholderTextColor="#64748b" style={input} />
        <TextInput value={managerBranch} onChangeText={setManagerBranch} placeholder="Branch name" placeholderTextColor="#64748b" style={input} />
        <TextInput value={managerCity} onChangeText={setManagerCity} placeholder="City" placeholderTextColor="#64748b" style={input} />
        <TextInput value={managerPhone} onChangeText={setManagerPhone} keyboardType="phone-pad" placeholder="Phone" placeholderTextColor="#64748b" style={input} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable disabled={savingManager} onPress={() => void saveManager()} style={{ flex: 1, backgroundColor: '#c45a12', padding: 10, borderRadius: 9, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{savingManager ? 'সংরক্ষণ হচ্ছে…' : managerId ? 'Update Manager' : 'Add Manager'}</Text></Pressable>
          {!!managerId && <Pressable onPress={resetManager} style={{ backgroundColor: '#fff1e5', padding: 10, borderRadius: 9 }}><Text style={{ color: '#1f2937', fontSize: 10 }}>Cancel</Text></Pressable>}
        </View>
        {overview.branchManagers.map((manager) => (
          <View key={manager.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{manager.name}</Text>
              <Text style={muted}>{manager.email} · {manager.branchName} · {manager.city}</Text>
            </View>
            <Pressable onPress={() => editManager(manager)} style={{ backgroundColor: '#e66d0b', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Edit</Text></Pressable>
            <Pressable onPress={() => confirmDelete(manager.name, async () => { await deleteNativeAdminBranchManager(token, adminPinToken, manager.id); await onRefresh(); })} style={{ backgroundColor: '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete</Text></Pressable>
          </View>
        ))}
      </View>

      <NativeAdminCertificatesScreen token={token} adminPinToken={adminPinToken} overview={overview} onRefresh={onRefresh} onError={onError} />

      <View style={card}>
        <Text style={title}>Guardian Progress Reports</Text>
        <TextInput value={guardianEmail} onChangeText={setGuardianEmail} autoCapitalize="none" placeholder="Guardian account email" placeholderTextColor="#64748b" style={input} />
        <TextInput value={studentEmail} onChangeText={setStudentEmail} autoCapitalize="none" placeholder="Student account email" placeholderTextColor="#64748b" style={input} />
        <TextInput value={reportPeriod} onChangeText={setReportPeriod} placeholder="Report period (e.g. December 2026)" placeholderTextColor="#64748b" style={input} />
        <TextInput value={reportNote} onChangeText={setReportNote} multiline placeholder="Summary note" placeholderTextColor="#64748b" style={[input, { minHeight: 70, textAlignVertical: 'top' }]} />
        <Pressable disabled={savingReport} onPress={() => void createReport()} style={{ backgroundColor: '#c45a12', padding: 10, borderRadius: 9, alignItems: 'center' }}><Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{savingReport ? 'সংরক্ষণ হচ্ছে…' : editingReportId ? 'Guardian Report আপডেট' : 'Guardian Report তৈরি'}</Text></Pressable>
        {overview.guardianReports.map((report) => (
          <View key={report.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, gap: 4 }}>
            <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{report.studentName} · {report.reportPeriod}</Text>
            <Text style={muted}>Guardian: {report.guardianEmail} · Student: {report.studentEmail}</Text>
            <Text style={muted}>Attendance {report.attendancePercent}% · Exam average {report.examAverage}%</Text>
            {!!report.summaryNote && <Text style={muted}>{report.summaryNote}</Text>}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 7 }}><Pressable onPress={() => { setEditingReportId(report.id); setGuardianEmail(report.guardianEmail); setStudentEmail(report.studentEmail); setReportPeriod(report.reportPeriod); setReportNote(report.summaryNote); }} style={{ backgroundColor: '#e66d0b', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Edit</Text></Pressable><Pressable onPress={() => confirmDelete(report.studentName, async () => { await deleteNativeAdminGuardianReport(token, adminPinToken, report.id); await onRefresh(); })} style={{ backgroundColor: '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#1f2937', fontSize: 9 }}>Delete report</Text></Pressable></View>
          </View>
        ))}
      </View>
      <View style={card}>
        <Text style={title}>Admin Activity Log</Text>
        <Text style={muted}>সর্বশেষ ৩০টি Admin activity দেখানো হচ্ছে।</Text>
        {overview.logs.slice(0, 30).map((entry) => <View key={entry.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 3 }}>
          <Text style={{ color: '#1f2937', fontSize: 10, fontWeight: '900' }}>{entry.actionType} · {entry.actorRole}</Text>
          <Text style={muted}>{entry.summary}</Text>
          <Text style={muted}>{entry.actorEmail} · {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ''}</Text>
        </View>)}
        {!overview.logs.length && <Text style={muted}>কোনো activity log পাওয়া যায়নি।</Text>}
      </View>
    </View>
  );
}
