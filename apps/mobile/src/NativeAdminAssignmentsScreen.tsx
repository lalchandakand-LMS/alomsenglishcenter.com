import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { TeacherPortalOverview, createNativeAdminAssignment, updateNativeAdminAssignment, setNativeAdminAssignmentActive, deleteNativeAdminAssignment, gradeNativeAdminSubmission } from './api';

type Props = { token: string; adminPinToken: string; overview: TeacherPortalOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#f3c59f', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const muted = { color: '#64748b', fontSize: 10, lineHeight: 15 } as const;

export function NativeAdminAssignmentsScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [savingAssignment, setSavingAssignment] = useState(false);
  const resetAssignment = () => { setEditingId(''); setCourseId(''); setLessonId(''); setTitle(''); setInstructions(''); setDueDate(''); setMaxMarks('100'); };
  const editAssignment = (item: TeacherPortalOverview['assignments'][number]) => {
    setEditingId(item.id); setCourseId(item.courseId); setLessonId(item.lessonId || '');
    setTitle(item.title); setInstructions(item.instructions || ''); setDueDate(item.dueDate || '');
    setMaxMarks(String(item.maxMarks || 100));
  };
  const saveAssignment = async () => {
    const marks = Number(maxMarks);
    if (!courseId.trim() || !title.trim() || !instructions.trim() || !Number.isInteger(marks) || marks < 1 || marks > 1000) {
      onError('Course ID, শিরোনাম, নির্দেশনা এবং ১–১০০০ নম্বর দিন।'); return;
    }
    setSavingAssignment(true);
    try {
      const draft = { courseId: courseId.trim(), lessonId: lessonId.trim() || null, title: title.trim(), instructions: instructions.trim(), dueDate: dueDate.trim(), maxMarks: marks };
      if (editingId) await updateNativeAdminAssignment(token, adminPinToken, editingId, draft);
      else await createNativeAdminAssignment(token, adminPinToken, draft);
      resetAssignment(); await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'অ্যাসাইনমেন্ট সংরক্ষণ করা যায়নি।'); }
    finally { setSavingAssignment(false); }
  };
  const toggleAssignment = async (id: string, active: boolean) => {
    try { await setNativeAdminAssignmentActive(token, adminPinToken, id, !active); await onRefresh(); }
    catch (error) { onError(error instanceof Error ? error.message : 'অবস্থা পরিবর্তন করা যায়নি।'); }
  };
  const removeAssignment = (id: string) => Alert.alert('অ্যাসাইনমেন্ট মুছবেন?', 'শিক্ষার্থীর জমা থাকলে ইতিহাস রক্ষায় মুছতে দেওয়া হবে না।', [
    { text: 'বাতিল', style: 'cancel' },
    { text: 'মুছুন', style: 'destructive', onPress: () => { void (async () => { try { await deleteNativeAdminAssignment(token, adminPinToken, id); await onRefresh(); } catch (error) { onError(error instanceof Error ? error.message : 'মুছতে পারেনি; জমা থাকলে নিষ্ক্রিয় করুন।'); } })(); } },
  ]);
  const submissions = overview.submissions || [];
  const pending = useMemo(() => submissions.filter((item) => item.status === 'submitted'), [submissions]);
  const saveGrade = async (submissionId: string) => {
    const grade = Number(grades[submissionId]);
    const submission = submissions.find((item) => item.id === submissionId);
    const maxAllowed = Number(submission?.maxMarks || 100);
    if (!Number.isFinite(grade) || grade < 0 || grade > maxAllowed) { onError(`প্রাপ্ত নম্বর ০ থেকে ${maxAllowed}-এর মধ্যে লিখুন।`); return; }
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
      <View style={{ borderTopWidth: 1, borderColor: '#fed7aa', paddingTop: 12, gap: 8 }}>
        <Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 13 }}>{editingId ? 'অ্যাসাইনমেন্ট সম্পাদনা' : 'নতুন অ্যাসাইনমেন্ট তৈরি'}</Text>
        <Text style={muted}>কোর্স নির্বাচন করুন</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
          {overview.courses.map((course) => (
            <Pressable key={course.id} onPress={() => setCourseId(course.id)} style={{backgroundColor:courseId===course.id?'#c45a12':'#ffedd5',paddingHorizontal:10,paddingVertical:8,borderRadius:8,borderWidth:1,borderColor:courseId===course.id?'#9a3412':'#fed7aa'}}>
              <Text style={{color:courseId===course.id?'#ffffff':'#9a3412',fontSize:10,fontWeight:'800'}}>{course.title}</Text>
            </Pressable>
          ))}
        </View>
        {overview.courses.length===0 ? <Text style={muted}>কোনো কোর্স পাওয়া যায়নি। আগে Admin থেকে কোর্স তৈরি করুন।</Text> : null}
        <TextInput value={lessonId} onChangeText={setLessonId} placeholder="Lesson ID (ঐচ্ছিক)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={title} onChangeText={setTitle} placeholder="অ্যাসাইনমেন্টের শিরোনাম" placeholderTextColor="#64748b" style={field} />
        <TextInput value={instructions} onChangeText={setInstructions} placeholder="নির্দেশনা" placeholderTextColor="#64748b" multiline style={[field,{minHeight:70,textAlignVertical:'top'}]} />
        <TextInput value={dueDate} onChangeText={setDueDate} placeholder="শেষ তারিখ (ঐচ্ছিক)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={maxMarks} onChangeText={setMaxMarks} keyboardType="number-pad" placeholder="পূর্ণ নম্বর" placeholderTextColor="#64748b" style={field} />
        <View style={{flexDirection:'row',gap:8}}>
          <Pressable disabled={savingAssignment} onPress={() => void saveAssignment()} style={{flex:1,backgroundColor:'#c45a12',padding:12,borderRadius:9,alignItems:'center',opacity:savingAssignment?0.5:1}}><Text style={{color:'#fff',fontWeight:'900'}}>{savingAssignment?'সংরক্ষণ হচ্ছে…':editingId?'পরিবর্তন সংরক্ষণ':'অ্যাসাইনমেন্ট তৈরি'}</Text></Pressable>
          {editingId ? <Pressable onPress={resetAssignment} style={{padding:12,borderRadius:9,backgroundColor:'#e2e8f0'}}><Text style={{color:'#334155',fontWeight:'800'}}>বাতিল</Text></Pressable> : null}
        </View>
      </View>
      {overview.assignments.map((item) => (
        <View key={item.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, gap: 3 }}>
          <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{item.title}</Text>
          <Text style={muted}>{item.courseTitle} · {item.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'} · পূর্ণ নম্বর: {item.maxMarks || 100}{item.dueDate ? ' · ' + item.dueDate : ''}</Text>
          <View style={{flexDirection:'row',gap:7}}>
            <Pressable onPress={() => editAssignment(item)} style={{backgroundColor:'#ffedd5',padding:8,borderRadius:7}}><Text style={{color:'#9a3412',fontWeight:'800',fontSize:10}}>সম্পাদনা</Text></Pressable>
            <Pressable onPress={() => void toggleAssignment(item.id,item.active)} style={{backgroundColor:'#ffedd5',padding:8,borderRadius:7}}><Text style={{color:'#9a3412',fontWeight:'800',fontSize:10}}>{item.active?'নিষ্ক্রিয়':'সক্রিয়'}</Text></Pressable>
            <Pressable onPress={() => removeAssignment(item.id)} style={{backgroundColor:'#fee2e2',padding:8,borderRadius:7}}><Text style={{color:'#991b1b',fontWeight:'800',fontSize:10}}>মুছুন</Text></Pressable>
          </View>
        </View>
      ))}
      <Text style={{ color: '#9a3412', fontSize: 12, fontWeight: '900', marginTop: 3 }}>শিক্ষার্থীর জমা ও নম্বর</Text>
      {submissions.map((item) => (
        <View key={item.id} style={{ backgroundColor: '#fffaf5', borderWidth: 1, borderColor: '#f3c59f', borderRadius: 11, padding: 10, gap: 7 }}>
          <View style={{ gap: 3 }}>
            <Text style={{ color: '#1f2937', fontSize: 11, fontWeight: '900' }}>{item.studentName} · {item.assignmentTitle}</Text>
            <Text style={muted}>{item.studentEmail} · {item.status} · পূর্ণ নম্বর: {item.maxMarks || 100} · {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : ''}</Text>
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
