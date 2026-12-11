import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  TeacherPortalOverview, NativeAdminExamDetail, NativeAdminExamQuestion,
  addNativeAdminExamQuestion, createNativeAdminExam, deleteNativeAdminExamQuestion,
  getNativeAdminExam, toggleNativeAdminExam, updateNativeAdminExam, updateNativeAdminExamQuestion,
} from './api';

type Props = { token: string; adminPinToken: string; overview: TeacherPortalOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#f3c59f', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const muted = { color: '#64748b', fontSize: 10, lineHeight: 15 } as const;
const parseOptions = (value: string) => value.split('\n').map((item) => item.trim()).filter(Boolean);

export function NativeAdminExamsScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const [selectedCourseId, setSelectedCourseId] = useState(overview.courses[0]?.id || '');
  const [title, setTitle] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('30');
  const [passMark, setPassMark] = useState('40');
  const [newPrompt, setNewPrompt] = useState('');
  const [newOptions, setNewOptions] = useState('');
  const [newCorrectIndex, setNewCorrectIndex] = useState('1');
  const [newExplanation, setNewExplanation] = useState('');
  const [newMarks, setNewMarks] = useState('1');
  const [detail, setDetail] = useState<NativeAdminExamDetail | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTitleBn, setEditTitleBn] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDuration, setEditDuration] = useState('30');
  const [editPassMark, setEditPassMark] = useState('40');
  const [questionId, setQuestionId] = useState('');
  const [questionPrompt, setQuestionPrompt] = useState('');
  const [questionOptions, setQuestionOptions] = useState('');
  const [questionCorrectIndex, setQuestionCorrectIndex] = useState('1');
  const [questionExplanation, setQuestionExplanation] = useState('');
  const [questionMarks, setQuestionMarks] = useState('1');
  const [busy, setBusy] = useState('');

  const openExam = async (examId: string) => {
    setBusy(examId);
    try {
      const result = await getNativeAdminExam(token, adminPinToken, examId);
      setDetail(result.exam);
      setEditTitle(result.exam.title); setEditTitleBn(result.exam.titleBn || '');
      setEditDescription(result.exam.description || '');
      setEditDuration(String(result.exam.durationMinutes)); setEditPassMark(String(result.exam.passMarkPercent));
    } catch (error) { onError(error instanceof Error ? error.message : 'পরীক্ষার প্রশ্ন পাওয়া যায়নি।'); }
    finally { setBusy(''); }
  };
  const createExam = async () => {
    const options = parseOptions(newOptions);
    const correctIndex = Number(newCorrectIndex) - 1;
    const minutes = Number(duration), pass = Number(passMark), marks = Number(newMarks);
    if (!selectedCourseId || title.trim().length < 3 || newPrompt.trim().length < 3 || options.length < 2 || options.length > 6 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length || !Number.isFinite(minutes) || minutes < 1 || minutes > 600 || !Number.isFinite(pass) || pass < 0 || pass > 100 || !Number.isFinite(marks) || marks < 1 || marks > 100) {
      onError('কোর্স, পরীক্ষার নাম, প্রশ্ন, ২–৬টি অপশন এবং সঠিক উত্তরসহ সব তথ্য যাচাই করুন।'); return;
    }
    setBusy('create');
    try {
      await createNativeAdminExam(token, adminPinToken, { courseId: selectedCourseId, title: title.trim(), titleBn: titleBn.trim(), description: description.trim(), durationMinutes: minutes, passMarkPercent: pass, questions: [{ prompt: newPrompt.trim(), options, correctIndex, explanation: newExplanation.trim(), marks }] });
      setTitle(''); setTitleBn(''); setDescription(''); setNewPrompt(''); setNewOptions(''); setNewCorrectIndex('1'); setNewExplanation(''); setNewMarks('1');
      await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'পরীক্ষা তৈরি করা যায়নি।'); }
    finally { setBusy(''); }
  };
  const saveExam = async () => {
    if (!detail) return;
    const minutes = Number(editDuration), pass = Number(editPassMark);
    if (editTitle.trim().length < 3 || !Number.isFinite(minutes) || minutes < 1 || minutes > 600 || !Number.isFinite(pass) || pass < 0 || pass > 100) { onError('পরীক্ষার নাম, সময় (১–৬০০ মিনিট) ও পাস নম্বর যাচাই করুন।'); return; }
    setBusy('save-exam');
    try { await updateNativeAdminExam(token, adminPinToken, detail.id, { title: editTitle.trim(), titleBn: editTitleBn.trim(), description: editDescription.trim(), durationMinutes: minutes, passMarkPercent: pass }); await onRefresh(); await openExam(detail.id); }
    catch (error) { onError(error instanceof Error ? error.message : 'পরীক্ষা সংরক্ষণ করা যায়নি।'); }
    finally { setBusy(''); }
  };
  const beginQuestionEdit = (question?: NativeAdminExamQuestion) => {
    setQuestionId(question?.id || ''); setQuestionPrompt(question?.prompt || '');
    setQuestionOptions(question?.options.join('\n') || ''); setQuestionCorrectIndex(String((question?.correctIndex ?? 0) + 1));
    setQuestionExplanation(question?.explanation || ''); setQuestionMarks(String(question?.marks || 1));
  };
  const saveQuestion = async () => {
    if (!detail) return;
    const options = parseOptions(questionOptions), correctIndex = Number(questionCorrectIndex) - 1, marks = Number(questionMarks);
    if (questionPrompt.trim().length < 3 || options.length < 2 || options.length > 6 || options.some((option) => !option) || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length || !Number.isFinite(marks) || marks < 1 || marks > 100) { onError('প্রশ্ন, ২–৬টি অপশন, সঠিক উত্তর এবং ১–১০০ নম্বর দিন।'); return; }
    setBusy('question');
    const payload = { prompt: questionPrompt.trim(), options, correctIndex, explanation: questionExplanation.trim(), marks };
    try {
      if (questionId) await updateNativeAdminExamQuestion(token, adminPinToken, detail.id, questionId, payload);
      else await addNativeAdminExamQuestion(token, adminPinToken, detail.id, payload);
      await openExam(detail.id); beginQuestionEdit();
    } catch (error) { onError(error instanceof Error ? error.message : 'প্রশ্ন সংরক্ষণ করা যায়নি।'); }
    finally { setBusy(''); }
  };
  const removeQuestion = async (id: string) => {
    if (!detail) return;
    setBusy('delete-question');
    try { await deleteNativeAdminExamQuestion(token, adminPinToken, detail.id, id); await openExam(detail.id); }
    catch (error) { onError(error instanceof Error ? error.message : 'প্রশ্ন মুছে ফেলা যায়নি।'); }
    finally { setBusy(''); }
  };

  return (
    <View style={{ backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fed7aa', borderRadius: 16, padding: 14, gap: 11 }}>
      <Text style={{ color: '#9a3412', fontSize: 15, fontWeight: '900' }}>পরীক্ষা ও প্রশ্নব্যাংক</Text>
      <Text style={muted}>বিদ্যমান Exam API ব্যবহার করে পরীক্ষা তৈরি, চালু/বন্ধ এবং প্রশ্ন সম্পাদনা করুন। প্রতিটি পরীক্ষায় অন্তত একটি প্রশ্ন থাকবে।</Text>
      {overview.exams.map((exam) => (
        <View key={exam.id} style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 10, gap: 7 }}>
          <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{exam.title}</Text>
          <Text style={muted}>{exam.courseTitle} · {exam.questionCount} প্রশ্ন · {exam.active ? 'চালু' : 'বন্ধ'}</Text>
          <View style={{ flexDirection: 'row', gap: 7 }}>
            <Pressable disabled={!!busy} onPress={() => void openExam(exam.id)} style={{ flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: '#ffead8' }}><Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 10 }}>{busy === exam.id ? 'লোড হচ্ছে…' : 'প্রশ্ন সম্পাদনা'}</Text></Pressable>
            <Pressable disabled={!!busy} onPress={async () => { setBusy(exam.id); try { await toggleNativeAdminExam(token, adminPinToken, exam.id); await onRefresh(); } catch (error) { onError(error instanceof Error ? error.message : 'পরীক্ষার অবস্থা বদলানো যায়নি।'); } finally { setBusy(''); } }} style={{ flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: exam.active ? '#fee2e2' : '#dcfce7' }}><Text style={{ color: '#1f2937', fontWeight: '900', fontSize: 10 }}>{exam.active ? 'বন্ধ করুন' : 'চালু করুন'}</Text></Pressable>
          </View>
        </View>
      ))}
      {detail ? (
        <View style={{ borderTopWidth: 1, borderTopColor: '#fed7aa', paddingTop: 12, gap: 8 }}>
          <Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 13 }}>পরীক্ষার সেটিংস ও প্রশ্ন</Text>
          <TextInput value={editTitle} onChangeText={setEditTitle} placeholder="Exam title" placeholderTextColor="#64748b" style={field} />
          <TextInput value={editTitleBn} onChangeText={setEditTitleBn} placeholder="পরীক্ষার বাংলা নাম" placeholderTextColor="#64748b" style={field} />
          <TextInput value={editDescription} onChangeText={setEditDescription} placeholder="Description" placeholderTextColor="#64748b" multiline style={field} />
          <View style={{ flexDirection: 'row', gap: 7 }}><TextInput value={editDuration} onChangeText={setEditDuration} keyboardType="number-pad" placeholder="সময় (মিনিট)" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /><TextInput value={editPassMark} onChangeText={setEditPassMark} keyboardType="number-pad" placeholder="Pass %" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /></View>
          <Pressable disabled={!!busy} onPress={() => void saveExam()} style={{ minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: '#c45a12' }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 10 }}>পরীক্ষার সেটিংস সংরক্ষণ</Text></Pressable>
          {detail.questions.map((question) => (
            <View key={question.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 4 }}>
              <Text style={{ color: '#1f2937', fontWeight: '800', fontSize: 11 }}>{question.orderIndex}. {question.prompt}</Text>
              <Text style={muted}>{question.options.map((option, index) => (index === question.correctIndex ? '✓ ' : '') + option).join(' · ')}</Text>
              <View style={{ flexDirection: 'row', gap: 7 }}>
                <Pressable onPress={() => beginQuestionEdit(question)} style={{ backgroundColor: '#ffead8', padding: 8, borderRadius: 7 }}><Text style={{ color: '#9a3412', fontSize: 9, fontWeight: '900' }}>Edit</Text></Pressable>
                <Pressable disabled={detail.questions.length <= 1 || !!busy} onPress={() => void removeQuestion(question.id)} style={{ backgroundColor: '#fee2e2', padding: 8, borderRadius: 7, opacity: detail.questions.length <= 1 ? 0.5 : 1 }}><Text style={{ color: '#991b1b', fontSize: 9, fontWeight: '900' }}>Delete</Text></Pressable>
              </View>
            </View>
          ))}
          <Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 11 }}>{questionId ? 'প্রশ্ন সম্পাদনা' : 'নতুন প্রশ্ন যোগ'}</Text>
          <TextInput value={questionPrompt} onChangeText={setQuestionPrompt} placeholder="প্রশ্ন লিখুন" placeholderTextColor="#64748b" style={field} />
          <TextInput value={questionOptions} onChangeText={setQuestionOptions} multiline placeholder="প্রতি লাইনে একটি option (২–৬টি)" placeholderTextColor="#64748b" style={[field, { minHeight: 80, textAlignVertical: 'top' }]} />
          <View style={{ flexDirection: 'row', gap: 7 }}><TextInput value={questionCorrectIndex} onChangeText={setQuestionCorrectIndex} keyboardType="number-pad" placeholder="সঠিক অপশন নম্বর" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /><TextInput value={questionMarks} onChangeText={setQuestionMarks} keyboardType="number-pad" placeholder="নম্বর" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /></View>
          <TextInput value={questionExplanation} onChangeText={setQuestionExplanation} placeholder="ব্যাখ্যা (ঐচ্ছিক)" placeholderTextColor="#64748b" multiline style={field} />
          <View style={{ flexDirection: 'row', gap: 7 }}>
            <Pressable disabled={!!busy} onPress={() => void saveQuestion()} style={{ flex: 1, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: '#c45a12' }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 10 }}>{busy === 'question' ? 'সংরক্ষণ…' : 'প্রশ্ন সংরক্ষণ'}</Text></Pressable>
            <Pressable onPress={() => beginQuestionEdit()} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#ffead8' }}><Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 10 }}>Clear</Text></Pressable>
          </View>
          <Pressable onPress={() => setDetail(null)} style={{ alignItems: 'center', padding: 7 }}><Text style={{ color: '#64748b', fontSize: 10 }}>বন্ধ করুন</Text></Pressable>
        </View>
      ) : null}
      <View style={{ borderTopWidth: 1, borderTopColor: '#fed7aa', paddingTop: 12, gap: 8 }}>
        <Text style={{ color: '#9a3412', fontWeight: '900', fontSize: 13 }}>নতুন পরীক্ষা তৈরি</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {overview.courses.map((course) => <Pressable key={course.id} onPress={() => setSelectedCourseId(course.id)} style={{ padding: 8, borderRadius: 8, backgroundColor: selectedCourseId === course.id ? '#c45a12' : '#ffead8' }}><Text style={{ color: selectedCourseId === course.id ? '#fff' : '#9a3412', fontSize: 9, fontWeight: '900' }}>{course.title}</Text></Pressable>)}
        </View>
        <TextInput value={title} onChangeText={setTitle} placeholder="Exam title (English)" placeholderTextColor="#64748b" style={field} />
        <TextInput value={titleBn} onChangeText={setTitleBn} placeholder="পরীক্ষার বাংলা নাম" placeholderTextColor="#64748b" style={field} />
        <TextInput value={description} onChangeText={setDescription} placeholder="পরীক্ষার বিবরণ" placeholderTextColor="#64748b" multiline style={field} />
        <View style={{ flexDirection: 'row', gap: 7 }}><TextInput value={duration} onChangeText={setDuration} keyboardType="number-pad" placeholder="সময় (মিনিট)" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /><TextInput value={passMark} onChangeText={setPassMark} keyboardType="number-pad" placeholder="Pass %" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /></View>
        <TextInput value={newPrompt} onChangeText={setNewPrompt} placeholder="প্রথম প্রশ্ন" placeholderTextColor="#64748b" style={field} />
        <TextInput value={newOptions} onChangeText={setNewOptions} multiline placeholder="প্রতি লাইনে একটি option (২–৬টি)" placeholderTextColor="#64748b" style={[field, { minHeight: 80, textAlignVertical: 'top' }]} />
        <View style={{ flexDirection: 'row', gap: 7 }}><TextInput value={newCorrectIndex} onChangeText={setNewCorrectIndex} keyboardType="number-pad" placeholder="সঠিক অপশন নম্বর" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /><TextInput value={newMarks} onChangeText={setNewMarks} keyboardType="number-pad" placeholder="নম্বর" placeholderTextColor="#64748b" style={[field, { flex: 1 }]} /></View>
        <TextInput value={newExplanation} onChangeText={setNewExplanation} placeholder="প্রশ্নের ব্যাখ্যা (ঐচ্ছিক)" placeholderTextColor="#64748b" multiline style={field} />
        <Pressable disabled={!!busy} onPress={() => void createExam()} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 9, backgroundColor: '#c45a12', opacity: busy ? 0.55 : 1 }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 11 }}>{busy === 'create' ? 'তৈরি হচ্ছে…' : 'পরীক্ষা তৈরি করুন'}</Text></Pressable>
      </View>
    </View>
  );
}
