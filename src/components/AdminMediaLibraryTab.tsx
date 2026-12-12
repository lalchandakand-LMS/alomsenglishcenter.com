import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Pencil, RefreshCw, Trash2, UploadCloud, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { MediaAssetItem } from '../types/lms';
import { usePortalTheme } from './PortalWorkspaceShell';

const folders = ['carousel', 'banners', 'courses', 'books', 'teachers', 'testimonials', 'live-classes', 'certificates', 'landing-pages', 'blog', 'site-branding', 'general'];

export function AdminMediaLibraryTab() {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const softSurface = isDark ? 'bg-[#091735]' : 'bg-slate-50';
  const softBorder = isDark ? 'border-blue-200/15' : 'border-slate-200';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [folder, setFolder] = useState('general');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFolder, setEditFolder] = useState('general');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setAssets(await apiClient.getMediaLibrary());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media library could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const upload = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError('শুধু PNG, JPG অথবা WEBP ছবি আপলোড করা যাবে।');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('ছবির সাইজ সর্বোচ্চ ৫ MB হতে পারবে।');
      return;
    }
    setUploading(true);
    setError('');
    setMessage('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      await apiClient.uploadMedia({ dataUrl, filename: file.name, folder });
      setMessage('ছবিটি Media Library-তে সংরক্ষিত হয়েছে।');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const replaceImage = async (asset: MediaAssetItem, file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError('শুধু PNG, JPG অথবা WEBP ছবি আপলোড করা যাবে।');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('ছবির সাইজ সর্বোচ্চ ৫ MB হতে পারবে।');
      return;
    }
    const filename = asset.url.split('/').pop() || '';
    if (!filename) {
      setError('ছবির ফাইলের ঠিকানা পাওয়া যায়নি।');
      return;
    }
    setBusyId(asset.id);
    setError('');
    setMessage('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      await apiClient.replaceMedia(filename, dataUrl);
      setMessage('ছবিটি একই URL-এ পরিবর্তন হয়েছে; আগের সব জায়গায় নতুন ছবিটি দেখা যাবে।');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবিটি পরিবর্তন করা যায়নি। একই image format ব্যবহার করুন।');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (asset: MediaAssetItem) => {
    const filename = asset.url.split('/').pop() || '';
    if (!filename || !window.confirm(`“${asset.name}” ছবিটি স্থায়ীভাবে মুছে ফেলবেন?`)) return;
    setBusyId(asset.id);
    setError('');
    setMessage('');
    try {
      await apiClient.deleteMedia(filename);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setMessage('ছবিটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবিটি মুছতে সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  const beginEdit = (asset: MediaAssetItem) => {
    setEditingId(asset.id);
    setEditName(asset.name);
    setEditFolder(asset.folder);
    setError('');
    setMessage('');
  };

  const saveEdit = async (asset: MediaAssetItem) => {
    const filename = asset.url.split('/').pop() || '';
    if (!filename || !editName.trim() || !editFolder) return;
    setBusyId(asset.id);
    setError('');
    setMessage('');
    try {
      const result = await apiClient.updateMedia(filename, { name: editName.trim(), folder: editFolder });
      setAssets((current) => current.map((item) => item.id === asset.id ? result.asset : item));
      setEditingId(null);
      setMessage('ছবির নাম ও ফোল্ডার আপডেট হয়েছে। ছবির URL অপরিবর্তিত আছে।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবির তথ্য আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.origin).toString());
      setMessage('ছবির URL কপি হয়েছে।');
    } catch {
      setError('এই ব্রাউজারে URL কপি করা যায়নি।');
    }
  };

  const visible = filter === 'all' ? assets : assets.filter((asset) => asset.folder === filter);

  return (
    <section className="space-y-5" data-testid="admin-media-library">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Media Library</h2>
          <p className={`mt-1 text-sm ${mutedText}`}>সাইটের ছবি আপলোড, খুঁজে বের করা, URL কপি ও মুছে ফেলার জায়গা।</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50 ${subPanelCls}`}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className={`rounded-2xl border p-4 shadow-sm ${panelCls}`}>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <div>
            <label className={`mb-1.5 block text-xs font-bold ${mutedText}`}>Upload image (PNG / JPG / WEBP, max 5 MB)</label>
            <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void upload(event.target.files?.[0])} className={`block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-2 file:text-xs file:font-bold ${mutedText} file:bg-blue-500/15 file:text-blue-500`} />
          </div>
          <div>
            <label className={`mb-1.5 block text-xs font-bold ${mutedText}`}>Save to folder</label>
            <select value={folder} onChange={(event) => setFolder(event.target.value)} className={`h-10 w-full rounded-lg border px-3 text-sm ${inputCls}`}>
              {folders.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">
            <UploadCloud className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Choose & Upload'}
          </button>
        </div>
        <p className={`mt-2 text-xs ${mutedText}`}>ছবি সার্ভারের uploads ফোল্ডারে থাকবে এবং Media Library-তে তালিকাভুক্ত হবে।</p>
      </div>

      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold">{assets.length}টি সংরক্ষিত ছবি</p>
        <select aria-label="Filter media folder" value={filter} onChange={(event) => setFilter(event.target.value)} className={`h-9 rounded-lg border px-3 text-sm ${inputCls}`}>
          <option value="all">সব ফোল্ডার</option>
          {folders.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>

      {loading ? <div className={`rounded-xl border p-10 text-center text-sm ${panelCls} ${mutedText}`}>Media Library লোড হচ্ছে…</div> :
        visible.length === 0 ? <div className={`rounded-xl border border-dashed p-10 text-center ${panelCls}`}><ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-400" /><p className="text-sm font-semibold">এই ফোল্ডারে কোনো ছবি নেই।</p></div> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((asset) => (
            <article key={asset.id} className={`overflow-hidden rounded-xl border shadow-sm ${panelCls}`}>
              <div className={`aspect-[16/9] ${softSurface}`}>
                <img src={asset.url} alt={asset.name} loading="lazy" className="h-full w-full object-contain" />
              </div>
              <div className="space-y-2 p-3">
                {editingId === asset.id ? (
                  <div className="space-y-2 rounded-lg border border-blue-400/30 p-2">
                    <label className={`block text-[11px] font-bold ${mutedText}`}>ছবির নাম</label>
                    <input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={80} className={`h-9 w-full rounded-lg border px-2 text-sm ${inputCls}`} />
                    <label className={`block text-[11px] font-bold ${mutedText}`}>ফোল্ডার</label>
                    <select value={editFolder} onChange={(event) => setEditFolder(event.target.value)} className={`h-9 w-full rounded-lg border px-2 text-sm ${inputCls}`}>
                      {folders.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void saveEdit(asset)} disabled={busyId === asset.id || !editName.trim()} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Save</button>
                      <button type="button" onClick={() => setEditingId(null)} className={`inline-flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold ${softBorder} ${mutedText}`}><X className="h-3.5 w-3.5" /> Cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><p className="truncate text-sm font-bold" title={asset.name}>{asset.name}</p><p className={`text-[11px] ${mutedText}`}>{asset.folder} · {new Date(asset.addedAtIso).toLocaleDateString()}</p></div>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${softSurface} ${mutedText}`}>{asset.folder}</span>
                    </div>
                    <p className={`truncate rounded-md px-2 py-1.5 font-mono text-[10px] ${softSurface} ${mutedText}`} title={asset.url}>{asset.url}</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void copyUrl(asset.url)} className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold hover:opacity-80 ${softBorder} ${mutedText}`}><Copy className="h-3.5 w-3.5" /> Copy URL</button>
                      <label className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold ${softBorder} ${mutedText} ${busyId === asset.id ? 'pointer-events-none opacity-50' : ''}`} title="Replace image; keep its existing URL">
                        <RefreshCw className="h-3.5 w-3.5" /> Replace
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busyId === asset.id} onChange={(event) => { void replaceImage(asset, event.target.files?.[0]); event.currentTarget.value = ''; }} />
                      </label>
                      <button type="button" onClick={() => beginEdit(asset)} className={`inline-flex items-center justify-center rounded-lg border px-3 py-2 text-xs font-bold ${softBorder} ${mutedText}`} aria-label={`Edit ${asset.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => void remove(asset)} disabled={busyId === asset.id} aria-label={`Delete ${asset.name}`} className="inline-flex items-center justify-center rounded-lg border border-rose-300/40 px-3 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>}
    </section>
  );
}
