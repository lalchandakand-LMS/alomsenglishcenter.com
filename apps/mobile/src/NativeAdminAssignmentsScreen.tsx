import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { TeacherPortalOverview, gradeNativeAdminSubmission } from './api';

type Props = { token: string; adminPinToken: string; overview: TeacherPortalOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#f3c59f', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const muted = { color: '#64748b', fontSize: 10, lineHeight: 15 } as const;

export function NativeAdminAssignmentsScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState('');
  const submissions = overview.submissions || [];
  const pending = useMemo(() => submissions.filter((item) => item.status === 'submitted'), [submissions]);
  const saveGrade = async (submissionId: string) => {
    const grade = Number(grades[submissionId]);
    if (!Number.isFinite(grade) || grade < 0 || grade > 1000) { onError('নম্বর ০ থেকে ১০০০-এর মধ্যে লিখুন।'); return; }
    setSavingId(submissionId);
    try {
      await gradeNativeAdminSubmission(token, adminPinToken, submissionId, grade, feedback[submissionId] || '');
      await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'নম্বর সংরক্ষণ করা যায়নি।'); }
    finally { setSavingId(''); }
  };

  return (
    <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fed7aa', borderRadius: 16, padding: 14, gap: 11 }}>
      <View style={{ gap: 3 }}>
        <Text style={{ color: '#9a3412', fontSize: 15, fontWeight: '900' }}>অ্যাসাইনমেন্ট ও মূল্যায়ন</Text>
        <Text style={muted}>ওয়েব Admin-এর একই assignment ও submission data ব্যবহার করে শিক্ষার্থীর জমা দেওয়া কাজ মূল্যায়ন করুন।</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[
          ['মোট অ্যাসাইনমেন্ট', overview.assignments.length],
          ['অপেক্ষমাণ জমা', pending.length],
          ['মোট জমা', submissions.length],
        ].map(([label, value]) => (
          <View key={String(label)} style={{ backgroundColor: '#fff1e5', borderRadius: 10, padding: 10, minWidth: 105 }}>
            <Text style={muted}>{label}</Text><Text style={{ color: '#1f2937', fontSize: 19, fontWeight: '900' }}>{value}</Text>
          </View>
        ))}
      </View>
      {overview.assignments.map((item) => (
        <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, gap: 3 }}>
          <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{item.title}</Text>
          <Text style={muted}>{item.courseTitle} · {item.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</Text>
        </View>
      ))}
      <Text style={{ color: '#9a3412', fontSize: 12, fontWeight: '900', marginTop: 3 }}>শিক্ষার্থীর জমা ও নম্বর</Text>
      {submissions.map((item) => (
        <View key={item.id} style={{ backgroundColor: '#fffaf5', borderWidth: 1, borderColor: '#f3c59f', borderRadius: 11, padding: 10, gap: 7 }}>
          <View style={{ gap: 3 }}>
            <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{item.studentName} · {item.assignmentTitle}</Text>
            <Text style={muted}>{item.studentEmail} · {item.status} · {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : ''}</Text>
          </View>
          <Text style={{ color: '#334155', fontSize: 11, lineHeight: 17 }}>{item.submissionText || 'লিখিত উত্তর দেওয়া হয়নি।'}</Text>
          {item.attachmentUrl ? <Text style={{ color: '#9a3412', fontSize: 10 }}>সংযুক্তি: {item.attachmentUrl}</Text> : null}
          <TextInput value={grades[item.id] ?? (item.grade === null ? '' : String(item.grade))} onChangeText={(value) => setGrades((current) => ({ ...current, [item.id]: value.replace(/[^0-9.]/g, '') }))} keyboardType="decimal-pad" placeholder="প্রাপ্ত নম্বর" placeholderTextColor="#64748b" style={field} />
          <TextInput value={feedback[item.id] ?? item.feedback ?? ''} onChangeText={(value) => setFeedback((current) => ({ ...current, [item.id]: value }))} placeholder="শিক্ষকের মতামত / Feedback" placeholderTextColor="#64748b" multiline style={[field, { minHeight: 54, textAlignVertical: 'top' }]} />
          <Pressable disabled={savingId === item.id} onPress={() => void saveGrade(item.id)} style={{ minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 9, backgroundColor: '#c45a12', opacity: savingId === item.id ? 0.55 : 1 }}>
            <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '900' }}>{savingId === item.id ? 'সংরক্ষণ হচ্ছে…' : 'নম্বর ও Feedback সংরক্ষণ'}</Text>
          </Pressable>
        </View>
      ))}
      {submissions.length === 0 ? <Text style={muted}>এখনো কোনো শিক্ষার্থী assignment জমা দেয়নি।</Text> : null}
    </View>
  );
}
