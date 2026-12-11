import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { NativeAdminOverview, NativeAdminCourseDraft, archiveNativeAdminCourse, saveNativeAdminCourse } from './api';

type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const card = { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fff1e5', borderRadius: 16, padding: 14, gap: 9 } as const;
const field = { backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 9, borderWidth: 1, borderColor: '#fff1e5', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;
const emptyDraft = (): NativeAdminCourseDraft => ({ title: '', titleBn: '', subtitle: '', subtitleBn: '', category: 'IELTS', level: 'Intermediate', instructorName: 'Zahangir Alom', priceBdt: 0, originalPriceBdt: 0, stockQuantity: null, lowStockThreshold: 5, durationLabel: '', thumbnailUrl: '', description: '', seoTitle: '', seoDescription: '', published: false, trashed: false });

export function NativeAdminCoursesScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const [draft, setDraft] = useState<NativeAdminCourseDraft>(emptyDraft);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcomesText, setOutcomesText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [audienceText, setAudienceText] = useState('');
  const set = <K extends keyof NativeAdminCourseDraft>(key: K, value: NativeAdminCourseDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const edit = (course: NativeAdminOverview['courses'][number]) => {
    setEditingId(course.id);
    setDraft({ id: course.id, title: course.title, titleBn: course.titleBn || '', subtitle: course.subtitle || '', subtitleBn: course.subtitleBn || '', description: course.description || '', category: course.category || 'IELTS', level: course.level || 'Beginner', instructorName: course.instructorName || '', priceBdt: Number(course.priceBdt ?? course.price ?? 0), originalPriceBdt: Number(course.originalPriceBdt ?? 0), durationLabel: course.durationLabel || '', thumbnailUrl: course.thumbnailUrl || course.imageUrl || '', seoTitle: course.seoTitle || '', seoDescription: course.seoDescription || '', published: course.published === true, trashed: course.trashed === true });
  };
  const save = async () => {
    if (draft.title.trim().length < 3) { onError('Course title কমপক্ষে ৩ অক্ষরের হতে হবে।'); return; }
    if (!Number.isFinite(Number(draft.priceBdt)) || Number(draft.priceBdt) < 0 || Number(draft.originalPriceBdt || 0) < 0) { onError('Course price সঠিকভাবে দিন।'); return; }
    setBusy(true);
    try {
      await saveNativeAdminCourse(token, adminPinToken, { ...draft, title: draft.title.trim(), titleBn: draft.titleBn?.trim(), category: draft.category?.trim() || 'General', priceBdt: Number(draft.priceBdt || 0), originalPriceBdt: Number(draft.originalPriceBdt || 0), learningOutcomes: outcomesText.split('\\n').map((v) => v.trim()).filter(Boolean), requirements: requirementsText.split('\\n').map((v) => v.trim()).filter(Boolean), targetAudience: audienceText.split('\\n').map((v) => v.trim()).filter(Boolean) });
      setDraft(emptyDraft()); setEditingId(''); setOutcomesText(''); setRequirementsText(''); setAudienceText(''); await onRefresh();
    } catch (error) { onError(error instanceof Error ? error.message : 'Course সংরক্ষণ করা যায়নি।'); }
    finally { setBusy(false); }
  };
  const archive = (course: NativeAdminOverview['courses'][number]) => Alert.alert(course.trashed ? 'Course restore করবেন?' : 'Course archive করবেন?', course.title, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: course.trashed ? 'default' : 'destructive', onPress: () => { void (async () => {
      setBusy(true);
      try {
        if (course.trashed) await saveNativeAdminCourse(token, adminPinToken, { id: course.id, title: course.title, titleBn: course.titleBn || '', subtitle: course.subtitle || '', subtitleBn: course.subtitleBn || '', description: course.description || '', learningOutcomes: course.learningOutcomes || [], requirements: course.requirements || [], targetAudience: course.targetAudience || [], seoTitle: course.seoTitle || '', seoDescription: course.seoDescription || '', category: course.category || 'IELTS', level: course.level || 'Intermediate', instructorName: course.instructorName || '', priceBdt: course.priceBdt ?? course.price ?? 0, originalPriceBdt: course.originalPriceBdt || 0, durationLabel: course.durationLabel || '12 Weeks', thumbnailUrl: course.thumbnailUrl || course.imageUrl || '', published: false, trashed: false });
        else await archiveNativeAdminCourse(token, adminPinToken, course.id);
        await onRefresh();
      } catch (error) { onError(error instanceof Error ? error.message : 'Course status পরিবর্তন করা যায়নি।'); }
      finally { setBusy(false); }
    })(); } },
  ]);
  const filtered = overview.courses.filter((course) => (course.title + ' ' + (course.titleBn || '') + ' ' + course.id + ' ' + (course.category || '')).toLowerCase().includes(search.trim().toLowerCase())).slice(0, 60);
  return <View style={{ gap: 12 }}>
    <View style={card}>
      <Text style={{ color: '#7c2d12', fontSize: 15, fontWeight: '900' }}>Course Management · Create / Edit</Text>
      <Text style={{ color: '#475569', fontSize: 10 }}>Website ও Native App একই course database ব্যবহার করে।</Text>
      <TextInput value={draft.title || ''} onChangeText={(v) => set('title', v)} placeholder="Course title (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.titleBn || ''} onChangeText={(v) => set('titleBn', v)} placeholder="কোর্সের নাম (বাংলা)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.subtitle || ''} onChangeText={(v) => set('subtitle', v)} placeholder="Subtitle (English)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.subtitleBn || ''} onChangeText={(v) => set('subtitleBn', v)} placeholder="উপশিরোনাম (বাংলা)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.category || ''} onChangeText={(v) => set('category', v)} placeholder="Category" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.level || ''} onChangeText={(v) => set('level', v)} placeholder="Level" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(draft.priceBdt ?? 0)} onChangeText={(v) => set('priceBdt', Number(v) || 0)} keyboardType="decimal-pad" placeholder="Price (BDT)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(draft.originalPriceBdt ?? 0)} onChangeText={(v) => set('originalPriceBdt', Number(v) || 0)} keyboardType="decimal-pad" placeholder="Original price (BDT)" placeholderTextColor="#64748b" style={field} />
      {!editingId ? <TextInput value={draft.stockQuantity == null ? '' : String(draft.stockQuantity)} onChangeText={(v) => set('stockQuantity', v.trim() === '' ? null : Math.max(0, Math.floor(Number(v) || 0)))} keyboardType="number-pad" placeholder="Opening stock (Store Product only; blank = not set)" placeholderTextColor="#64748b" style={field} /> : <Text style={{ color: '#475569', fontSize: 10 }}>Existing stock is changed only through Inventory movements to preserve the stock ledger.</Text>}
      <TextInput value={String(draft.lowStockThreshold ?? 5)} onChangeText={(v) => set('lowStockThreshold', Math.max(0, Math.floor(Number(v) || 0)))} keyboardType="number-pad" placeholder="Low-stock alert threshold" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.instructorName || ''} onChangeText={(v) => set('instructorName', v)} placeholder="Instructor name" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.durationLabel || ''} onChangeText={(v) => set('durationLabel', v)} placeholder="Duration" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.thumbnailUrl || ''} onChangeText={(v) => set('thumbnailUrl', v)} autoCapitalize="none" placeholder="Thumbnail URL (Media Library URL)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.seoTitle || ''} onChangeText={(v) => set('seoTitle', v)} placeholder="SEO title" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.seoDescription || ''} onChangeText={(v) => set('seoDescription', v)} multiline placeholder="SEO description" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
      <TextInput value={draft.description || ''} onChangeText={(v) => set('description', v)} multiline placeholder="Course description" placeholderTextColor="#64748b" style={[field, { minHeight: 70, textAlignVertical: 'top' }]} />
      <TextInput value={draft.seoTitle || ''} onChangeText={(v) => set('seoTitle', v)} placeholder="SEO title" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.seoDescription || ''} onChangeText={(v) => set('seoDescription', v)} multiline placeholder="SEO description" placeholderTextColor="#64748b" style={field} />
      <TextInput value={draft.stockQuantity === null || draft.stockQuantity === undefined ? '' : String(draft.stockQuantity)} onChangeText={(v) => set('stockQuantity', v.trim() === '' ? null : Math.max(0, Math.floor(Number(v) || 0)))} keyboardType="number-pad" placeholder="Opening stock (Book Store products only; leave blank for courses)" placeholderTextColor="#64748b" style={field} />
      <TextInput value={String(draft.lowStockThreshold ?? 5)} onChangeText={(v) => set('lowStockThreshold', Math.max(0, Math.floor(Number(v) || 0)))} keyboardType="number-pad" placeholder="Low stock alert threshold" placeholderTextColor="#64748b" style={field} />
      <TextInput value={outcomesText} onChangeText={setOutcomesText} multiline placeholder="Learning outcomes (one per line)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
      <TextInput value={requirementsText} onChangeText={setRequirementsText} multiline placeholder="Requirements (one per line)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
      <TextInput value={audienceText} onChangeText={setAudienceText} multiline placeholder="Target audience (one per line)" placeholderTextColor="#64748b" style={[field, { minHeight: 55, textAlignVertical: 'top' }]} />
      <View style={{ flexDirection: 'row', gap: 7 }}>
        <Pressable onPress={() => set('published', !draft.published)} style={{ flex: 1, padding: 9, borderRadius: 8, backgroundColor: draft.published ? '#dcfce7' : '#fff1e5' }}><Text style={{ color: '#1f2937', textAlign: 'center', fontSize: 10, fontWeight: '900' }}>{draft.published ? 'Published' : 'Draft'} · Toggle</Text></Pressable>
        <Pressable disabled={busy} onPress={() => void save()} style={{ flex: 1, padding: 9, borderRadius: 8, backgroundColor: '#e66d0b', opacity: busy ? 0.5 : 1 }}><Text style={{ color: '#1f2937', textAlign: 'center', fontSize: 10, fontWeight: '900' }}>{busy ? 'Saving…' : editingId ? 'Update Course' : 'Create Course'}</Text></Pressable>
        {editingId ? <Pressable onPress={() => { setDraft(emptyDraft()); setEditingId(''); setOutcomesText(''); setRequirementsText(''); setAudienceText(''); }} style={{ padding: 9, borderRadius: 8, backgroundColor: '#e2e8f0' }}><Text style={{ color: '#1f2937', fontSize: 10 }}>Cancel</Text></Pressable> : null}
      </View>
    </View>
    <View style={card}>
      <Text style={{ color: '#7c2d12', fontSize: 14, fontWeight: '900' }}>Course Records ({overview.courses.length})</Text>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search course title, category or ID" placeholderTextColor="#64748b" style={field} />
      {filtered.map((course) => <View key={course.id} style={{ backgroundColor: '#fff7ed', borderRadius: 9, padding: 9, gap: 6 }}>
        <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '900' }}>{course.title} · {course.trashed ? 'Archived' : course.published ? 'Published' : 'Draft'}</Text>
        <Text style={{ color: '#475569', fontSize: 10 }}>{course.id} · {course.category || 'General'} · ৳{Number(course.priceBdt ?? course.price ?? 0).toLocaleString('en-BD')}</Text>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          <Pressable onPress={() => edit(course)} style={{ flex: 1, padding: 8, borderRadius: 7, backgroundColor: '#ffedd5' }}><Text style={{ color: '#7c2d12', textAlign: 'center', fontSize: 10, fontWeight: '900' }}>Edit</Text></Pressable>
          <Pressable disabled={busy} onPress={() => archive(course)} style={{ flex: 1, padding: 8, borderRadius: 7, backgroundColor: course.trashed ? '#dcfce7' : '#fee2e2' }}><Text style={{ color: '#7f1d1d', textAlign: 'center', fontSize: 10, fontWeight: '900' }}>{course.trashed ? 'Restore' : 'Archive'}</Text></Pressable>
        </View>
      </View>)}
      {!filtered.length ? <Text style={{ color: '#475569', fontSize: 10 }}>কোনো Course পাওয়া যায়নি।</Text> : null}
    </View>
  </View>;
}
