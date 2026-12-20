import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, CalendarDays, DoorOpen, Edit2, Plus, RefreshCw, Save, Trash2, Users, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { usePortalTheme } from '../hooks/usePortalTheme';
import type { AppLanguage } from '../types/lms';

type Resources = Awaited<ReturnType<typeof apiClient.getBranchResources>>;
type Options = Awaited<ReturnType<typeof apiClient.getBranchLiveClassOptions>>;
type BatchRow = Resources['batches'][number];
type RoomRow = Resources['rooms'][number];

const emptyBatch = { courseId: '', name: '', startsAt: '', endsAt: '' };
const emptyRoom = { name: '', capacity: '30', location: '' };

export function BranchResourcesManager({
  lang, isAdmin = false, assignedBranchId = '',
}: { lang: AppLanguage; isAdmin?: boolean; assignedBranchId?: string }) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const bn = lang === 'bn';
  const t = (bnText: string, enText: string) => bn ? bnText : enText;
  const [resources, setResources] = useState<Resources | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [branchId, setBranchId] = useState(assignedBranchId);
  const [section, setSection] = useState<'batches' | 'rooms'>('batches');
  const [batchForm, setBatchForm] = useState(emptyBatch);
  const [roomForm, setRoomForm] = useState(emptyRoom);
  const [editingBatchId, setEditingBatchId] = useState('');
  const [editingRoomId, setEditingRoomId] = useState('');
  const [pendingBatchDelete, setPendingBatchDelete] = useState('');
  const [pendingRoomDelete, setPendingRoomDelete] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nextResources, nextOptions] = await Promise.all([
        apiClient.getBranchResources(),
        apiClient.getBranchLiveClassOptions(),
      ]);
      setResources(nextResources);
      setOptions(nextOptions);
      setBranchId((current) => current || assignedBranchId || nextOptions.branches[0]?.id || '');
      setMessage(null);
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('শাখার তথ্য লোড করা যায়নি।', 'Unable to load branch resources.') });
    } finally {
      setLoading(false);
    }
  }, [assignedBranchId, t]);

  useEffect(() => { void load(); }, [load]);

  const availableCourses = useMemo(() => (options?.courses || []).filter((course) => {
    const teacher = options?.teachers.find((item) => item.id === course.instructorId);
    return course.branchId === branchId || teacher?.branchId === branchId;
  }), [options, branchId]);
  const batches = useMemo(
    () => (resources?.batches || []).filter((batch) => !isAdmin || !branchId || batch.branchId === branchId),
    [resources, isAdmin, branchId],
  );
  const rooms = useMemo(
    () => (resources?.rooms || []).filter((room) => !isAdmin || !branchId || room.branchId === branchId),
    [resources, isAdmin, branchId],
  );

  const resetBatch = () => { setEditingBatchId(''); setBatchForm(emptyBatch); setPendingBatchDelete(''); };
  const resetRoom = () => { setEditingRoomId(''); setRoomForm(emptyRoom); setPendingRoomDelete(''); };

  const saveBatch = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (!branchId || !batchForm.courseId || batchForm.name.trim().length < 2) {
      setMessage({ type: 'error', text: t('শাখা, কোর্স এবং ব্যাচের নাম নির্বাচন করুন।', 'Select a branch, course and batch name.') });
      return;
    }
    setSaving(true);
    try {
      if (editingBatchId) {
        await apiClient.updateBranchBatch(editingBatchId, {
          name: batchForm.name.trim(), startsAt: batchForm.startsAt, endsAt: batchForm.endsAt,
        });
      } else {
        await apiClient.createBranchBatch({
          branchId, courseId: batchForm.courseId, name: batchForm.name.trim(),
          startsAt: batchForm.startsAt, endsAt: batchForm.endsAt,
        });
      }
      resetBatch();
      await load();
      setMessage({ type: 'success', text: t('ব্যাচের তথ্য সংরক্ষণ হয়েছে।', 'Batch saved successfully.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('ব্যাচ সংরক্ষণ করা যায়নি।', 'Unable to save batch.') });
    } finally { setSaving(false); }
  };

  const editBatch = (row: BatchRow) => {
    setBranchId(row.branchId);
    setEditingBatchId(row.id);
    setBatchForm({ courseId: row.courseId, name: row.name, startsAt: row.startsAt, endsAt: row.endsAt });
    setPendingBatchDelete('');
    setMessage(null);
  };

  const toggleBatch = async (row: BatchRow) => {
    setMessage(null);
    try {
      await apiClient.updateBranchBatch(row.id, { active: !row.active });
      await load();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('ব্যাচের অবস্থা পরিবর্তন করা যায়নি।', 'Unable to change batch status.') });
    }
  };

  const deleteBatch = async (id: string) => {
    setMessage(null);
    try {
      await apiClient.deleteBranchBatch(id);
      setPendingBatchDelete('');
      if (editingBatchId === id) resetBatch();
      await load();
      setMessage({ type: 'success', text: t('ব্যাচ মুছে ফেলা হয়েছে।', 'Batch deleted.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('ব্যাচ মুছে ফেলা যায়নি।', 'Unable to delete batch.') });
    }
  };

  const saveRoom = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (!branchId || roomForm.name.trim().length < 2) {
      setMessage({ type: 'error', text: t('শাখা ও রুমের নাম লিখুন।', 'Select a branch and enter a room name.') });
      return;
    }
    setSaving(true);
    try {
      const payload = { name: roomForm.name.trim(), capacity: Number(roomForm.capacity), location: roomForm.location.trim() };
      if (editingRoomId) await apiClient.updateBranchRoom(editingRoomId, payload);
      else await apiClient.createBranchRoom({ branchId, ...payload });
      resetRoom();
      await load();
      setMessage({ type: 'success', text: t('রুমের তথ্য সংরক্ষণ হয়েছে।', 'Room saved successfully.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুম সংরক্ষণ করা যায়নি।', 'Unable to save room.') });
    } finally { setSaving(false); }
  };

  const editRoom = (row: RoomRow) => {
    setBranchId(row.branchId);
    setEditingRoomId(row.id);
    setRoomForm({ name: row.name, capacity: String(row.capacity), location: row.location });
    setPendingRoomDelete('');
    setMessage(null);
  };

  const toggleRoom = async (row: RoomRow) => {
    setMessage(null);
    try {
      await apiClient.updateBranchRoom(row.id, { active: !row.active });
      await load();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুমের অবস্থা পরিবর্তন করা যায়নি।', 'Unable to change room status.') });
    }
  };

  const deleteRoom = async (id: string) => {
    setMessage(null);
    try {
      await apiClient.deleteBranchRoom(id);
      setPendingRoomDelete('');
      if (editingRoomId === id) resetRoom();
      await load();
      setMessage({ type: 'success', text: t('রুম মুছে ফেলা হয়েছে।', 'Room deleted.') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : t('রুম মুছে ফেলা যায়নি।', 'Unable to delete room.') });
    }
  };

  return (
    <section className={`space-y-4 ${panelCls} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">{t('ব্যাচ ও ক্লাসরুম ব্যবস্থাপনা', 'Batch & classroom management')}</h2>
          <p className={`mt-1 text-xs ${mutedText}`}>{t('শাখার ব্যাচ, আসনসংখ্যা ও রুম পরিচালনা করুন।', 'Manage branch batches, seat capacity and physical rooms.')}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/5">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> {t('রিফ্রেশ', 'Refresh')}
        </button>
      </div>

      {isAdmin && (
        <label className="block text-xs font-bold text-white">{t('শাখা নির্বাচন', 'Select branch')}
          <select value={branchId} onChange={(event) => { setBranchId(event.target.value); resetBatch(); resetRoom(); }} className={`mt-1 h-11 w-full rounded-xl border px-3 ${inputCls}`}>
            <option value="">{t('শাখা নির্বাচন করুন', 'Choose a branch')}</option>
            {(options?.branches || []).map((branch) => <option key={branch.id} value={branch.id}>{branch.nameBn || branch.nameEn}</option>)}
          </select>
        </label>
      )}

      {message && <div role="status" className={`rounded-xl border px-3 py-2 text-xs font-semibold ${message.type === 'error' ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'}`}>{message.text}</div>}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setSection('batches'); resetRoom(); }} className={`rounded-xl px-4 py-2 text-xs font-black ${section === 'batches' ? 'bg-cyan-400 text-slate-950' : 'border border-white/10 text-white'}`}>
          <Users className="mr-1 inline h-4 w-4" /> {t('ব্যাচসমূহ', 'Batches')} ({batches.length})
        </button>
        <button type="button" onClick={() => { setSection('rooms'); resetBatch(); }} className={`rounded-xl px-4 py-2 text-xs font-black ${section === 'rooms' ? 'bg-cyan-400 text-slate-950' : 'border border-white/10 text-white'}`}>
          <DoorOpen className="mr-1 inline h-4 w-4" /> {t('ক্লাসরুম', 'Classrooms')} ({rooms.length})
        </button>
      </div>

      {section === 'batches' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(280px,360px)_1fr]">
          <form onSubmit={saveBatch} className={`${subPanelCls} space-y-3 p-4`}>
            <h3 className="text-sm font-black text-white">{editingBatchId ? t('ব্যাচ সম্পাদনা', 'Edit batch') : t('নতুন ব্যাচ', 'Create batch')}</h3>
            <label className="block text-[11px] font-bold text-white">{t('কোর্স', 'Course')}
              <select required value={batchForm.courseId} onChange={(event) => setBatchForm({ ...batchForm, courseId: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`}>
                <option value="">{t('কোর্স নির্বাচন করুন', 'Choose a course')}</option>
                {availableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
            </label>
            <label className="block text-[11px] font-bold text-white">{t('ব্যাচের নাম', 'Batch name')}
              <input required minLength={2} maxLength={80} value={batchForm.name} onChange={(event) => setBatchForm({ ...batchForm, name: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-bold text-white">{t('শুরুর তারিখ', 'Start date')}
                <input type="date" value={batchForm.startsAt} onChange={(event) => setBatchForm({ ...batchForm, startsAt: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-2 ${inputCls}`} />
              </label>
              <label className="block text-[11px] font-bold text-white">{t('শেষের তারিখ', 'End date')}
                <input type="date" value={batchForm.endsAt} onChange={(event) => setBatchForm({ ...batchForm, endsAt: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-2 ${inputCls}`} />
              </label>
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={saving || loading || !branchId || !availableCourses.length} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-3 text-xs font-black text-slate-950 disabled:opacity-50">
                {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('সংরক্ষণ', 'Save batch')}
              </button>
              {editingBatchId && <button type="button" onClick={resetBatch} className="rounded-xl border border-white/10 px-3 text-white"><X className="h-4 w-4" /></button>}
            </div>
          </form>

          <div className="space-y-2">
            {loading ? <div className={`${subPanelCls} p-5 text-center text-xs ${mutedText}`}>{t('লোড হচ্ছে...', 'Loading...')}</div> : batches.length ? batches.map((row) => (
              <article key={row.id} className={`${subPanelCls} flex flex-wrap items-center justify-between gap-3 p-3`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h4 className="truncate text-sm font-black text-white">{row.name}</h4><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${row.active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>{row.active ? t('সক্রিয়', 'Active') : t('নিষ্ক্রিয়', 'Inactive')}</span></div>
                  <p className={`mt-1 text-[11px] ${mutedText}`}>{row.courseTitle} · {row.startsAt || '—'} → {row.endsAt || '—'}</p>
                  <p className={`mt-1 text-[10px] ${mutedText}`}>{row.enrolledCount} {t('জন শিক্ষার্থী', 'enrolled students')}{isAdmin ? ` · ${row.branchName}` : ''}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => void toggleBatch(row)} className="rounded-lg border border-white/10 px-2 py-2 text-[10px] font-bold text-amber-200">{row.active ? t('বন্ধ', 'Deactivate') : t('চালু', 'Activate')}</button>
                  <button type="button" onClick={() => editBatch(row)} className="rounded-lg border border-white/10 p-2 text-cyan-300" aria-label={t('সম্পাদনা', 'Edit')}><Edit2 className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setPendingBatchDelete(row.id)} className="rounded-lg border border-rose-400/20 p-2 text-rose-300" aria-label={t('মুছুন', 'Delete')}><Trash2 className="h-4 w-4" /></button>
                </div>
                {pendingBatchDelete === row.id && <div className="w-full rounded-lg border border-rose-400/20 bg-rose-500/5 p-3 text-xs text-rose-100">{t('ব্যাচটি মুছে ফেলবেন? রেকর্ড যুক্ত থাকলে মুছতে পারবেন না।', 'Delete this batch? Batches with linked records cannot be deleted.')} <div className="mt-2 flex gap-2"><button type="button" onClick={() => void deleteBatch(row.id)} className="rounded-lg bg-rose-500 px-3 py-1.5 font-black text-white">{t('নিশ্চিত করুন', 'Confirm delete')}</button><button type="button" onClick={() => setPendingBatchDelete('')} className="rounded-lg border border-white/10 px-3 py-1.5">{t('বাতিল', 'Cancel')}</button></div></div>}
              </article>
            )) : <div className={`${subPanelCls} p-5 text-center text-xs ${mutedText}`}>{t('কোনো ব্যাচ পাওয়া যায়নি।', 'No batches found.')}</div>}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(280px,360px)_1fr]">
          <form onSubmit={saveRoom} className={`${subPanelCls} space-y-3 p-4`}>
            <h3 className="text-sm font-black text-white">{editingRoomId ? t('রুম সম্পাদনা', 'Edit room') : t('নতুন ক্লাসরুম', 'Add classroom')}</h3>
            <label className="block text-[11px] font-bold text-white">{t('রুমের নাম', 'Room name')}
              <input required minLength={2} maxLength={96} value={roomForm.name} onChange={(event) => setRoomForm({ ...roomForm, name: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} />
            </label>
            <label className="block text-[11px] font-bold text-white">{t('আসনসংখ্যা', 'Seat capacity')}
              <input required type="number" min={1} max={500} value={roomForm.capacity} onChange={(event) => setRoomForm({ ...roomForm, capacity: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} />
            </label>
            <label className="block text-[11px] font-bold text-white">{t('অবস্থান / ফ্লোর', 'Location / floor')}
              <input maxLength={191} value={roomForm.location} onChange={(event) => setRoomForm({ ...roomForm, location: event.target.value })} className={`mt-1 h-10 w-full rounded-lg border px-3 ${inputCls}`} />
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={saving || loading || !branchId} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-3 text-xs font-black text-slate-950 disabled:opacity-50">
                {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t('সংরক্ষণ', 'Save room')}
              </button>
              {editingRoomId && <button type="button" onClick={resetRoom} className="rounded-xl border border-white/10 px-3 text-white"><X className="h-4 w-4" /></button>}
            </div>
          </form>

          <div className="space-y-2">
            {loading ? <div className={`${subPanelCls} p-5 text-center text-xs ${mutedText}`}>{t('লোড হচ্ছে...', 'Loading...')}</div> : rooms.length ? rooms.map((row) => (
              <article key={row.id} className={`${subPanelCls} flex flex-wrap items-center justify-between gap-3 p-3`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h4 className="truncate text-sm font-black text-white">{row.name}</h4><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${row.active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-300'}`}>{row.active ? t('সক্রিয়', 'Active') : t('নিষ্ক্রিয়', 'Inactive')}</span></div>
                  <p className={`mt-1 text-[11px] ${mutedText}`}>{row.capacity} {t('আসন', 'seats')}{row.location ? ` · ${row.location}` : ''}{isAdmin ? ` · ${row.branchName}` : ''}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => void toggleRoom(row)} className="rounded-lg border border-white/10 px-2 py-2 text-[10px] font-bold text-amber-200">{row.active ? t('বন্ধ', 'Deactivate') : t('চালু', 'Activate')}</button>
                  <button type="button" onClick={() => editRoom(row)} className="rounded-lg border border-white/10 p-2 text-cyan-300" aria-label={t('সম্পাদনা', 'Edit')}><Edit2 className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setPendingRoomDelete(row.id)} className="rounded-lg border border-rose-400/20 p-2 text-rose-300" aria-label={t('মুছুন', 'Delete')}><Trash2 className="h-4 w-4" /></button>
                </div>
                {pendingRoomDelete === row.id && <div className="w-full rounded-lg border border-rose-400/20 bg-rose-500/5 p-3 text-xs text-rose-100">{t('রুমটি মুছে ফেলবেন? রুটিনে ব্যবহৃত হলে মুছতে পারবেন না।', 'Delete this room? Rooms used by weekly routines cannot be deleted.')} <div className="mt-2 flex gap-2"><button type="button" onClick={() => void deleteRoom(row.id)} className="rounded-lg bg-rose-500 px-3 py-1.5 font-black text-white">{t('নিশ্চিত করুন', 'Confirm delete')}</button><button type="button" onClick={() => setPendingRoomDelete('')} className="rounded-lg border border-white/10 px-3 py-1.5">{t('বাতিল', 'Cancel')}</button></div></div>}
              </article>
            )) : <div className={`${subPanelCls} p-5 text-center text-xs ${mutedText}`}>{t('কোনো রুম পাওয়া যায়নি।', 'No rooms found.')}</div>}
          </div>
        </div>
      )}
    </section>
  );
}
