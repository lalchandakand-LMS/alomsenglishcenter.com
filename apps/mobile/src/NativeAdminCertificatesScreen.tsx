import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { NativeAdminOverview, setNativeAdminCertificateRevoked, updateNativeAdminCertificate } from './api';

type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const input = { backgroundColor: '#071426', color: '#fff', borderRadius: 9, borderWidth: 1, borderColor: '#304861', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;

export function NativeAdminCertificatesScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const [drafts, setDrafts] = useState<Record<string, { studentName: string; courseTitle: string; issuedAtLabel: string }>>({});
  const [busy, setBusy] = useState('');
  return (
    <View style={{ backgroundColor: '#10233b', borderWidth: 1, borderColor: '#29425e', borderRadius: 16, padding: 14, gap: 10 }}>
      <Text style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>Certificate Management</Text>
      <Text style={{ color: '#91a5bd', fontSize: 10, lineHeight: 15 }}>সার্টিফিকেটের প্রদর্শিত তথ্য সম্পাদনা এবং প্রয়োজন হলে revoke/restore করুন।</Text>
      {overview.certificates.map((certificate) => {
        const draft = drafts[certificate.certId] || { studentName: certificate.studentName, courseTitle: certificate.courseTitle, issuedAtLabel: certificate.issuedAtLabel };
        return (
          <View key={certificate.certId} style={{ backgroundColor: '#071426', borderRadius: 10, padding: 10, gap: 7 }}>
            <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '900' }}>{certificate.certId} · {certificate.revoked ? 'Revoked' : 'Valid'} · {certificate.scorePercent}%</Text>
            <TextInput value={draft.studentName} onChangeText={(value) => setDrafts((current) => ({ ...current, [certificate.certId]: { ...draft, studentName: value } }))} placeholder="Student name" placeholderTextColor="#8792a5" style={input} />
            <TextInput value={draft.courseTitle} onChangeText={(value) => setDrafts((current) => ({ ...current, [certificate.certId]: { ...draft, courseTitle: value } }))} placeholder="Course title" placeholderTextColor="#8792a5" style={input} />
            <TextInput value={draft.issuedAtLabel} onChangeText={(value) => setDrafts((current) => ({ ...current, [certificate.certId]: { ...draft, issuedAtLabel: value } }))} placeholder="Issue date" placeholderTextColor="#8792a5" style={input} />
            <View style={{ flexDirection: 'row', gap: 7 }}>
              <Pressable disabled={busy === certificate.certId} onPress={() => { void (async () => {
                setBusy(certificate.certId);
                try { await updateNativeAdminCertificate(token, adminPinToken, certificate.certId, draft); await onRefresh(); }
                catch (error) { onError(error instanceof Error ? error.message : 'Certificate update failed.'); }
                finally { setBusy(''); }
              })(); }} style={{ flex: 1, backgroundColor: '#1c5276', padding: 9, borderRadius: 8, alignItems: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>{busy === certificate.certId ? '…' : 'Save'}</Text>
              </Pressable>
              <Pressable disabled={busy === certificate.certId} onPress={() => Alert.alert(certificate.revoked ? 'Restore certificate?' : 'Revoke certificate?', certificate.certId, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Confirm', style: certificate.revoked ? 'default' : 'destructive', onPress: () => { void (async () => {
                  setBusy(certificate.certId);
                  try { await setNativeAdminCertificateRevoked(token, adminPinToken, certificate.certId, !certificate.revoked); await onRefresh(); }
                  catch (error) { onError(error instanceof Error ? error.message : 'Certificate status update failed.'); }
                  finally { setBusy(''); }
                })(); } },
              ])} style={{ flex: 1, backgroundColor: certificate.revoked ? '#17633e' : '#7f2e35', padding: 9, borderRadius: 8, alignItems: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>{certificate.revoked ? 'Restore' : 'Revoke'}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      {!overview.certificates.length && <Text style={{ color: '#91a5bd', fontSize: 10 }}>কোনো Certificate পাওয়া যায়নি।</Text>}
    </View>
  );
}
