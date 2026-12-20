import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, Check, Edit2, Loader2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import { apiClient } from '../lib/apiClient';
import { usePortalTheme } from './PortalWorkspaceShell';

type RoutineOptions = Awaited<ReturnType<typeof apiClient.getBranchLiveClassOptions>>;
type RoutineRow = Awaited<ReturnType<typeof apiClient.getBranchClassRoutines>>[number];
type RoutineForm = {
  branchId: string; courseId: string; batchId: string; teacherId: string; weekday: number;
  startTime: string; endTime: string; mode: 'online' | 'offline' | 'hybrid'; room: string;
};

const emptyForm = (branchId = ''): RoutineForm => ({
  branchId, courseId: '', batchId: '', teacherId: '', weekday: 0,
  startTime: '17:00', endTime: '18:00', mode: 'offline', room: '',
});

export function BranchWeeklyRoutineManager({ lang, isAdmin = false, assignedBranchId = '' }: { lang: AppLanguage; isAdmin?: boolean; assignedBranchId?: string }) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const bn = lang === 'bn';
  const t = (bnText: string, enText: string) => bn ? bnText : enText;
  const days = bn
    ? ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার']
    : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const [rows, setRows] = useState<RoutineRow[]>([]);
  const [options, setOptions] = useState<RoutineOptions | null>(null);
  const [form, setForm] = useState<RoutineForm>(() => emptyForm(assignedBranchId));
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nextRows, nextOptions] = await Promise.all([
        apiClient.getBranchClassRoutines(isAdmin ? form.branchId : ''),
        apiClient.getBranchLiveClassOptions(),
      ]);
      setRows(nextRows);
      setOptions(nextOptions);
      setMessage(null);
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুটিন লোড করা যায়নি।', 'Unable to load weekly routines.') });
    } finally {
      setLoading(false);
    }
  }, [bn, assignedBranchId, isAdmin, form.branchId]);

  useEffect(() => { void load(); }, [load]);

  const availableCourses = useMemo(() => (options?.courses || []).filter((course) => {
    const teacher = options?.teachers.find((item) => item.id === course.instructorId);
    return !form.branchId || teacher?.branchId === form.branchId;
  }), [options, form.branchId]);
  const availableBatches = useMemo(
    () => (options?.batches || []).filter((batch) => batch.courseId === form.courseId),
    [options, form.courseId],
  );
  const availableRooms = useMemo(
    () => (options?.rooms || []).filter((room) => room.branchId === form.branchId),
    [options, form.branchId],
  );
  const selectedCourse = options?.courses.find((course) => course.id === form.courseId);

  const resetForm = () => {
    setEditingId('');
    setForm(emptyForm(form.branchId || assignedBranchId || options?.branches[0]?.id || ''));
    setPendingDeleteId('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (!form.courseId || !form.batchId || !form.teacherId || form.startTime >= form.endTime) {
      setMessage({ type: 'error', text: t('কোর্স, ব্যাচ, শিক্ষক এবং সঠিক সময় নির্বাচন করুন।', 'Select a course, batch, teacher and valid time range.') });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        branchId: form.branchId,
        courseId: form.courseId, batchId: form.batchId, teacherId: form.teacherId,
        weekday: Number(form.weekday), startTime: form.startTime, endTime: form.endTime,
        mode: form.mode, room: form.room.trim(),
      };
      if (editingId) await apiClient.updateBranchClassRoutine(editingId, payload);
      else await apiClient.createBranchClassRoutine(payload);
      await load();
      resetForm();
      setMessage({ type: 'success', text: editingId ? t('সাপ্তাহিক রুটিন আপডেট হয়েছে।', 'Weekly routine updated.') : t('সাপ্তাহিক রুটিন প্রকাশ হয়েছে।', 'Weekly routine published.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুটিন সংরক্ষণ করা যায়নি।', 'Unable to save weekly routine.') });
    } finally {
      setSaving(false);
    }
  };

  const edit = (row: RoutineRow) => {
    setEditingId(row.id);
    setPendingDeleteId('');
    setForm({
      branchId: row.branchId,
      courseId: row.courseId, batchId: row.batchId, teacherId: row.teacherId,
      weekday: row.weekday, startTime: row.startTime, endTime: row.endTime,
      mode: row.mode as RoutineForm['mode'], room: row.room,
    });
    setMessage(null);
  };

  const remove = async (row: RoutineRow) => {
    setMessage(null);
    try {
      await apiClient.deleteBranchClassRoutine(row.id);
      setPendingDeleteId('');
      if (editingId === row.id) resetForm();
      await load();
      setMessage({ type: 'success', text: t('রুটিন মুছে ফেলা হয়েছে।', 'Routine deleted.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুটিন মুছে ফেলা যায়নি।', 'Unable to delete routine.') });
    }
  };

  const toggle = async (row: RoutineRow) => {
    setMessage(null);
    try {
      await apiClient.toggleBranchClassRoutine(row.id);
      await load();
      setMessage({ type: 'success', text: row.active ? t('রুটিনটি নিষ্ক্রিয় করা হয়েছে।', 'Routine deactivated.') : t('রুটিনটি আবার সক্রিয় হয়েছে।', 'Routine activated.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুটিনের অবস্থা পরিবর্তন করা যায়নি।', 'Unable to change routine status.') });
    }
  };

  return (
    <div className="space-y-5" data-testid="branch-weekly-routine-manager">
      <header className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${panelCls}`}>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300"><CalendarClock className="h-5 w-5" /></span>
          <div>
            <h2 className="text-sm font-black">{t('সাপ্তাহিক ক্লাস রুটিন', 'Weekly Class Routine')}</h2>
            <p className={`mt-1 text-[11px] ${mutedText}`}>{t('শাখার সক্রিয় কোর্স ও ব্যাচের নিয়মিত ক্লাসের দিন ও সময় প্রকাশ করুন।', 'Publish recurring class days and times for active courses and batches in this branch.')}</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${inputCls}`}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />{t('রিফ্রেশ', 'Refresh')}
        </button>
      </header>

      {message && <div role="status" className={`rounded-xl border px-4 py-3 text-xs font-bold ${message.type === 'success' ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-400/30 bg-rose-500/10 text-rose-300'}`}>{message.text}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(280px,360px)_1fr]">
        <form onSubmit={save} className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black">{editingId ? t('রুটিন সম্পাদনা', 'Edit Routine') : t('নতুন রুটিন', 'New Routine')}</h3>
            {editingId && <button type="button" onClick={resetForm} aria-label={t('বাতিল', 'Cancel')} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"><X className="h-4 w-4" /></button>}
          </div>
          {isAdmin && <label className="block text-[11px] font-bold">{t('শাখা', 'Branch')}
            <select required value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value, courseId: '', batchId: '', teacherId: '' })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              <option value="">{t('শাখা নির্বাচন করুন', 'Select branch')}</option>
              {(options?.branches || []).map((item) => <option key={item.id} value={item.id}>{item.nameBn || item.nameEn}</option>)}
            </select>
          </label>}
          <label className="block text-[11px] font-bold">{t('কোর্স', 'Course')}
            <select required value={form.courseId} onChange={(e) => {
              const course = options?.courses.find((item) => item.id === e.target.value);
              setForm({ ...form, courseId: e.target.value, teacherId: course?.instructorId || '', batchId: '' });
            }} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              <option value="">{t('কোর্স নির্বাচন করুন', 'Select course')}</option>
              {availableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
          </label>
          <label className="block text-[11px] font-bold">{t('ব্যাচ', 'Batch')}
            <select required value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} disabled={!form.courseId} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              <option value="">{t('ব্যাচ নির্বাচন করুন', 'Select batch')}</option>
              {availableBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
            </select>
          </label>
          <div className={`rounded-lg border border-white/10 p-3 text-[11px] ${mutedText}`}>{t('নির্ধারিত শিক্ষক', 'Assigned teacher')}: <strong className="text-cyan-200">{options?.teachers.find((teacher) => teacher.id === selectedCourse?.instructorId)?.name || t('কোর্স নির্বাচন করুন', 'Select a course')}</strong></div>
          <label className="block text-[11px] font-bold">{t('বার', 'Weekday')}
            <select value={form.weekday} onChange={(e) => setForm({ ...form, weekday: Number(e.target.value) })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-bold">{t('শুরু', 'Start')}<input type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
            <label className="block text-[11px] font-bold">{t('শেষ', 'End')}<input type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} /></label>
          </div>
          <label className="block text-[11px] font-bold">{t('ক্লাসের ধরন', 'Class mode')}
            <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as RoutineForm['mode'] })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              <option value="offline">{t('অফলাইন', 'Offline')}</option><option value="online">{t('অনলাইন', 'Online')}</option><option value="hybrid">{t('হাইব্রিড', 'Hybrid')}</option>
            </select>
          </label>
          <label className="block text-[11px] font-bold">{t('রুম / স্থান (ঐচ্ছিক)', 'Room / location (optional)')}
            <select value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
              <option value="">{t('রুম নির্বাচন করুন', 'No room assigned')}</option>
              {form.room && !availableRooms.some((room) => room.name === form.room) && <option value={form.room}>{form.room}</option>}
              {availableRooms.map((room) => <option key={room.id} value={room.name}>{room.name} · {room.capacity} {t('আসন', 'seats')}</option>)}
            </select>
          </label>
          <button type="submit" disabled={saving || loading || !options?.courses.length} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-black text-slate-950 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingId ? t('পরিবর্তন সংরক্ষণ', 'Save changes') : t('রুটিন প্রকাশ করুন', 'Publish routine')}
          </button>
          {!availableCourses.length && !loading && <p className="text-[10px] text-amber-300">{t('এই শাখায় সক্রিয় কোর্স পাওয়া যায়নি।', 'No active courses are available for this branch.')}</p>}
        </form>

        <section className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${panelCls}`}>
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black">{t('প্রকাশিত সাপ্তাহিক রুটিন', 'Published Weekly Routines')}</h3><span className="rounded-full bg-cyan-400/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200">{rows.length}</span></div>
          {loading ? <div className={`flex items-center justify-center gap-2 py-12 text-xs ${mutedText}`}><Loader2 className="h-4 w-4 animate-spin" />{t('লোড হচ্ছে…', 'Loading…')}</div> : rows.length === 0 ? <p className={`rounded-xl border border-dashed border-white/10 p-8 text-center text-xs ${mutedText}`}>{t('এখনো কোনো সাপ্তাহিক রুটিন প্রকাশ করা হয়নি।', 'No weekly routines have been published yet.')}</p> : <div className="space-y-2">
            {rows.map((row) => <article key={row.id} className={`rounded-xl border p-3 ${subPanelCls}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="text-xs font-extrabold">{row.courseTitle} · {row.batchName}</p>{isAdmin && <span className="text-[9px] text-slate-400">{row.branchName}</span>}<span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${row.active ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>{row.active ? t('সক্রিয়', 'Active') : t('নিষ্ক্রিয়', 'Inactive')}</span></div>
                  <p className={`mt-1 text-[10px] ${mutedText}`}>{row.teacherName} · {days[row.weekday]} · {row.startTime}–{row.endTime}</p>
                  <p className={`mt-1 text-[10px] ${mutedText}`}>{row.mode === 'online' ? t('অনলাইন', 'Online') : row.mode === 'hybrid' ? t('হাইব্রিড', 'Hybrid') : t('অফলাইন', 'Offline')}{row.room ? ' · ' + row.room : ''}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => edit(row)} className="rounded-lg border border-white/10 p-2 text-cyan-300 hover:bg-white/5" aria-label={t('সম্পাদনা', 'Edit')}><Edit2 className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => void toggle(row)} className="rounded-lg border border-white/10 px-2.5 py-2 text-[10px] font-bold text-amber-300 hover:bg-white/5">{row.active ? t('নিষ্ক্রিয় করুন', 'Deactivate') : t('সক্রিয় করুন', 'Activate')}</button>
                  <button type="button" onClick={() => setPendingDeleteId(row.id)} className="rounded-lg border border-rose-400/20 p-2 text-rose-300 hover:bg-rose-500/10" aria-label={t('মুছুন', 'Delete')}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              {pendingDeleteId === row.id && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-400/20 bg-rose-500/5 p-2.5"><p className="text-[10px] text-rose-200">{t('এই সাপ্তাহিক রুটিন মুছে ফেলবেন?', 'Delete this weekly routine?')}</p><div className="flex gap-2"><button type="button" onClick={() => setPendingDeleteId('')} className="rounded-lg border border-white/10 px-3 py-1.5 text-[10px] font-bold">{t('বাতিল', 'Cancel')}</button><button type="button" onClick={() => void remove(row)} className="rounded-lg bg-rose-500 px-3 py-1.5 text-[10px] font-black text-white">{t('নিশ্চিত মুছুন', 'Confirm delete')}</button></div></div>}
            </article>)}
          </div>}
        </section>
      </div>
    </div>
  );
}
