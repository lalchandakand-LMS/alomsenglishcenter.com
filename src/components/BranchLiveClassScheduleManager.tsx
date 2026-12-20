import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, Edit2, Loader2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import type { LiveClass } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { usePortalTheme } from './PortalWorkspaceShell';

type ScheduleOptions = Awaited<ReturnType<typeof apiClient.getBranchLiveClassOptions>>;
type ScheduleRow = LiveClass & { branchId: string; seatsTotal: number; seatsBooked: number; active: boolean };
type ScheduleForm = {
  title: string; instructorId: string; track: string; scheduledLocal: string;
  durationMinutes: number; meetingLink: string; courseId: string; batchId: string;
  classMode: 'external' | 'p2p' | 'livekit';
};

function toLocalInput(value?: string) {
  const date = value ? new Date(value) : new Date(Date.now() + 60 * 60 * 1000);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

const emptyForm = (): ScheduleForm => ({
  title: '', instructorId: '', track: 'IELTS', scheduledLocal: toLocalInput(),
  durationMinutes: 60, meetingLink: '', courseId: '', batchId: '', classMode: 'external',
});

export function BranchLiveClassScheduleManager({ lang }: { lang: AppLanguage }) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const bn = lang === 'bn';
  const t = (bnText: string, enText: string) => bn ? bnText : enText;
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [options, setOptions] = useState<ScheduleOptions | null>(null);
  const [form, setForm] = useState<ScheduleForm>(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nextRows, nextOptions] = await Promise.all([
        apiClient.getBranchLiveClasses(),
        apiClient.getBranchLiveClassOptions(),
      ]);
      setRows(nextRows as ScheduleRow[]);
      setOptions(nextOptions);
      setForm((current) => ({
        ...current,
        instructorId: current.instructorId || nextOptions.teachers[0]?.id || '',
      }));
      setMessage(null);
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('শিডিউল লোড করা যায়নি।', 'Unable to load class schedule.') });
    } finally {
      setLoading(false);
    }
  }, [bn]);

  useEffect(() => { void load(); }, [load]);

  const availableCourses = useMemo(
    () => (options?.courses || []).filter((course) => course.instructorId === form.instructorId),
    [options, form.instructorId],
  );
  const availableBatches = useMemo(
    () => (options?.batches || []).filter((batch) => batch.courseId === form.courseId),
    [options, form.courseId],
  );

  const resetForm = () => {
    setEditingId('');
    setForm({ ...emptyForm(), instructorId: options?.teachers[0]?.id || '' });
    setPendingDeleteId('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    const scheduledDate = new Date(form.scheduledLocal);
    if (!Number.isFinite(scheduledDate.getTime())) {
      setMessage({ type: 'error', text: t('সঠিক তারিখ ও সময় দিন।', 'Enter a valid date and time.') });
      return;
    }
    if ((form.classMode !== 'external' || form.courseId || form.batchId) && (!form.courseId || !form.batchId)) {
      setMessage({ type: 'error', text: t('কোর্স ও ব্যাচ দুটোই নির্বাচন করুন।', 'Select both a course and a batch.') });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        instructorId: form.instructorId,
        track: form.track.trim() || 'IELTS',
        scheduledAtLabel: scheduledDate.toLocaleString(bn ? 'bn-BD' : 'en-GB'),
        scheduledIso: scheduledDate.toISOString(),
        durationMinutes: Number(form.durationMinutes),
        meetingLink: form.meetingLink.trim(),
        courseId: form.courseId || undefined,
        batchId: form.batchId || undefined,
        classMode: form.classMode,
      };
      if (editingId) await apiClient.updateBranchLiveClass(editingId, payload);
      else await apiClient.createBranchLiveClass(payload);
      await load();
      resetForm();
      setMessage({ type: 'success', text: editingId ? t('ক্লাস শিডিউল আপডেট হয়েছে।', 'Class schedule updated.') : t('নতুন ক্লাস শিডিউল তৈরি হয়েছে।', 'New class schedule created.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('শিডিউল সংরক্ষণ করা যায়নি।', 'Unable to save schedule.') });
    } finally {
      setSaving(false);
    }
  };

  const edit = (row: ScheduleRow) => {
    setEditingId(row.id);
    setPendingDeleteId('');
    setForm({
      title: row.title,
      instructorId: row.instructorId || '',
      track: row.track || 'IELTS',
      scheduledLocal: toLocalInput(row.scheduledIso),
      durationMinutes: row.durationMinutes || 60,
      meetingLink: row.meetingLink || '',
      courseId: row.courseId || '',
      batchId: row.batchId || '',
      classMode: row.classMode || 'external',
    });
    setMessage(null);
  };

  const toggle = async (id: string) => {
    setMessage(null);
    try {
      await apiClient.toggleBranchLiveClass(id);
      await load();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('ক্লাসের অবস্থা পরিবর্তন করা যায়নি।', 'Unable to change class status.') });
    }
  };

  const remove = async (id: string) => {
    setMessage(null);
    try {
      await apiClient.deleteBranchLiveClass(id);
      setPendingDeleteId('');
      if (editingId === id) resetForm();
      await load();
      setMessage({ type: 'success', text: t('ক্লাস শিডিউল মুছে ফেলা হয়েছে।', 'Class schedule deleted.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('ক্লাস মুছে ফেলা যায়নি।', 'Unable to delete class.') });
    }
  };

  return (
    <div className="space-y-5" data-testid="branch-live-class-schedule">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${panelCls}`}>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300"><CalendarClock className="h-5 w-5" /></span>
          <div><h2 className="text-sm font-black">{t('ক্লাস শিডিউল ব্যবস্থাপনা', 'Class Schedule Management')}</h2><p className={`mt-1 text-[11px] ${mutedText}`}>{t('শুধু আপনার নির্ধারিত শাখার শিক্ষক ও ক্লাস পরিচালনা করতে পারবেন।', 'Manage teachers and classes assigned to your branch only.')}</p></div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${inputCls}`}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />{t('রিফ্রেশ', 'Refresh')}</button>
      </div>

      {message && <div role="status" className={`rounded-xl border px-4 py-3 text-xs font-bold ${message.type === 'success' ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-400/30 bg-rose-500/10 text-rose-300'}`}>{message.text}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(280px,380px)_1fr]">
        <form onSubmit={save} className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black">{editingId ? t('শিডিউল সম্পাদনা', 'Edit Schedule') : t('নতুন ক্লাস শিডিউল', 'New Class Schedule')}</h3>{editingId && <button type="button" onClick={resetForm} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10" aria-label={t('বাতিল', 'Cancel')}><X className="h-4 w-4" /></button>}</div>
          <label className="block text-[11px] font-bold">{t('ক্লাসের নাম', 'Class title')}<input required minLength={2} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <label className="block text-[11px] font-bold">{t('শিক্ষক', 'Teacher')}<select required value={form.instructorId} onChange={(e) => setForm({ ...form, instructorId: e.target.value, courseId: '', batchId: '' })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="">{t('শিক্ষক নির্বাচন করুন', 'Select teacher')}</option>{(options?.teachers || []).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>
          <label className="block text-[11px] font-bold">{t('ক্লাসের ধরন', 'Class type')}<select value={form.classMode} onChange={(e) => setForm({ ...form, classMode: e.target.value as ScheduleForm['classMode'], courseId: '', batchId: '' })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="external">External meeting</option><option value="p2p">AEC P2P classroom</option><option value="livekit">AEC LiveKit classroom</option></select></label>
          <label className="block text-[11px] font-bold">{t('কোর্স', 'Course')}<select value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value, batchId: '' })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="">{t('কোর্স নির্বাচন (ঐচ্ছিক)', 'Select course (optional)')}</option>{availableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          <label className="block text-[11px] font-bold">{t('ব্যাচ', 'Batch')}<select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} disabled={!form.courseId} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}><option value="">{t('ব্যাচ নির্বাচন (ঐচ্ছিক)', 'Select batch (optional)')}</option>{availableBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
          <label className="block text-[11px] font-bold">{t('তারিখ ও সময়', 'Date and time')}<input required type="datetime-local" min={toLocalInput()} value={form.scheduledLocal} onChange={(e) => setForm({ ...form, scheduledLocal: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          <div className="grid grid-cols-2 gap-3"><label className="block text-[11px] font-bold">{t('সময় (মিনিট)', 'Duration (min)')}<input type="number" min={15} max={240} step={1} required value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label><label className="block text-[11px] font-bold">{t('ট্র্যাক', 'Track')}<input value={form.track} onChange={(e) => setForm({ ...form, track: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label></div>
          {form.classMode === 'external' && <label className="block text-[11px] font-bold">{t('মিটিং লিংক', 'Meeting link')}<input type="url" required placeholder="https://" value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>}
          {form.classMode !== 'external' && <p className="rounded-lg border border-cyan-300/20 bg-cyan-400/5 p-3 text-[10px] text-cyan-200">{t('এই AEC ক্লাসরুমের জন্য কোর্স ও ব্যাচ নির্বাচন বাধ্যতামূলক।', 'Course and batch selection is required for AEC classrooms.')}</p>}
          <button type="submit" disabled={saving || loading || !options?.teachers.length} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-black text-slate-950 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{editingId ? t('পরিবর্তন সংরক্ষণ', 'Save changes') : t('শিডিউল তৈরি করুন', 'Create schedule')}</button>
          {!options?.teachers.length && !loading && <p className="text-[10px] text-amber-300">{t('এই শাখায় সক্রিয় শিক্ষক পাওয়া যায়নি।', 'No active teachers are assigned to this branch.')}</p>}
        </form>

        <section className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black">{t('শাখার সব ক্লাস', 'All Branch Classes')}</h3><span className="rounded-full bg-cyan-400/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200">{rows.length}</span></div>
          {loading ? <div className={`flex items-center justify-center gap-2 py-12 text-xs ${mutedText}`}><Loader2 className="h-4 w-4 animate-spin" />{t('লোড হচ্ছে…', 'Loading…')}</div> : rows.length === 0 ? <p className={`rounded-xl border border-dashed border-white/10 p-8 text-center text-xs ${mutedText}`}>{t('এখনো কোনো ক্লাস শিডিউল নেই।', 'No class schedules have been created yet.')}</p> : <div className="space-y-2">{rows.map((row) => <article key={row.id} className={`rounded-xl border p-3 ${subPanelCls}`}><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-extrabold">{row.title}</p><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${row.active ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>{row.active ? t('সক্রিয়', 'Active') : t('নিষ্ক্রিয়', 'Inactive')}</span></div><p className={`mt-1 text-[10px] ${mutedText}`}>{row.instructorName} · {new Date(row.scheduledIso).toLocaleString(bn ? 'bn-BD' : 'en-GB')} · {row.durationMinutes} {t('মিনিট', 'min')}</p><p className={`mt-1 text-[10px] ${mutedText}`}>{row.classMode || 'external'} · {row.seatsBooked}/{row.seatsTotal} {t('আসন', 'seats')}</p></div><div className="flex flex-wrap items-center gap-1.5"><button type="button" onClick={() => edit(row)} className="rounded-lg border border-white/10 p-2 text-cyan-300 hover:bg-white/5" aria-label={t('সম্পাদনা', 'Edit')}><Edit2 className="h-3.5 w-3.5" /></button><button type="button" onClick={() => void toggle(row.id)} className="rounded-lg border border-white/10 px-2.5 py-2 text-[10px] font-bold text-amber-300 hover:bg-white/5">{row.active ? t('বন্ধ করুন', 'Deactivate') : t('চালু করুন', 'Activate')}</button><button type="button" onClick={() => setPendingDeleteId(row.id)} className="rounded-lg border border-rose-400/20 p-2 text-rose-300 hover:bg-rose-500/10" aria-label={t('মুছুন', 'Delete')}><Trash2 className="h-3.5 w-3.5" /></button></div></div>{pendingDeleteId === row.id && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/20 bg-rose-500/5 p-2.5"><p className="text-[10px] text-rose-200">{t('এই শিডিউল মুছতে নিশ্চিত করুন। সক্রিয় বা বুকিং থাকা ক্লাস মুছতে পারবেন না।', 'Confirm deletion. Active or booked classes cannot be deleted.')}</p><div className="flex gap-2"><button type="button" onClick={() => setPendingDeleteId('')} className="rounded-lg border border-white/10 px-3 py-1.5 text-[10px] font-bold">{t('বাতিল', 'Cancel')}</button><button type="button" onClick={() => void remove(row.id)} className="rounded-lg bg-rose-500 px-3 py-1.5 text-[10px] font-black text-white">{t('নিশ্চিত মুছুন', 'Confirm delete')}</button></div></div>}</article>)}</div>}
        </section>
      </div>
    </div>
  );
}
