import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Copy, Folder, Grid2X2, Image as ImageIcon, List, Pencil, RefreshCw, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { MediaAssetItem } from '../types/lms';
import { usePortalTheme } from './PortalWorkspaceShell';
import { confirmAction } from '../utils/confirmDialog';

const folders = ['carousel', 'banners', 'courses', 'books', 'teachers', 'testimonials', 'live-classes', 'certificates', 'landing-pages', 'blog', 'site-branding', 'general'];
type FilterMode = 'all' | 'unused' | 'duplicates';
type SortMode = 'newest' | 'oldest' | 'name' | 'size';
type ViewMode = 'grid' | 'list';

const formatBytes = (bytes = 0) => bytes < 1024 ? bytes + ' B' : bytes < 1024 * 1024 ? (bytes / 1024).toFixed(0) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB';
const filenameOf = (asset: MediaAssetItem) => asset.url.split('/').pop() || '';

async function makeUploadDataUrl(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (webp && webp.type === 'image/webp') {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(webp);
      });
    }
  } catch { /* Fall back to the original supported image when browser WebP conversion is unavailable. */ }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

async function makeReplacementDataUrl(file: File, asset: MediaAssetItem): Promise<string> {
  const extension = filenameOf(asset).split('.').pop()?.toLowerCase();
  const targetMime = extension === 'jpg' || extension === 'jpeg'
    ? 'image/jpeg'
    : extension === 'png'
      ? 'image/png'
      : extension === 'webp'
        ? 'image/webp'
        : '';
  if (!targetMime) throw new Error('এই ফাইলের image format সমর্থিত নয়।');

  let blob: Blob = file;
  if (file.type !== targetMime) {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error('ছবিটি পড়া যায়নি। অন্য একটি PNG, JPG অথবা WEBP ছবি দিন।');
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      throw new Error('ছবিটি রূপান্তর করা যাচ্ছে না।');
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const converted = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, targetMime, targetMime === 'image/png' ? undefined : 0.82);
    });
    if (!converted || converted.type !== targetMime) {
      throw new Error('এই ব্রাউজারে পুরোনো ছবির format-এ রূপান্তর করা যায়নি। একই format-এর ছবি ব্যবহার করুন।');
    }
    blob = converted;
  }

  if (blob.size > 5 * 1024 * 1024) {
    throw new Error('রূপান্তরের পর ছবির সাইজ ৫ MB-এর বেশি। ছোট ছবি ব্যবহার করুন।');
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

export function AdminMediaLibraryTab() {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const softSurface = isDark ? 'bg-[#091735]' : 'bg-slate-50';
  const softBorder = isDark ? 'border-blue-200/15' : 'border-slate-200';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [folder, setFolder] = useState('all');
  const [uploadFolder, setUploadFolder] = useState('general');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('newest');
  const [view, setView] = useState<ViewMode>('grid');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFolder, setEditFolder] = useState('general');
  const [altText, setAltText] = useState('');
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setAssets(await apiClient.getMediaLibrary()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Media library could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const duplicateHashes = useMemo(() => {
    const counts = new Map<string, number>();
    assets.forEach((asset) => { if (asset.duplicateHash) counts.set(asset.duplicateHash, (counts.get(asset.duplicateHash) || 0) + 1); });
    return new Set([...counts].filter(([, count]) => count > 1).map(([hash]) => hash));
  }, [assets]);
  const counts = useMemo(() => ({
    all: assets.length,
    unused: assets.filter((asset) => !asset.usedIn?.length).length,
    duplicates: assets.filter((asset) => !!asset.duplicateHash && duplicateHashes.has(asset.duplicateHash)).length,
  }), [assets, duplicateHashes]);
  const visible = useMemo(() => {
    let list = assets.filter((asset) => folder === 'all' || asset.folder === folder);
    if (filter === 'unused') list = list.filter((asset) => !asset.usedIn?.length);
    if (filter === 'duplicates') list = list.filter((asset) => !!asset.duplicateHash && duplicateHashes.has(asset.duplicateHash));
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter((asset) => asset.name.toLowerCase().includes(q) || asset.folder.toLowerCase().includes(q) || asset.url.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'size' ? (b.fileSize || 0) - (a.fileSize || 0) : sort === 'oldest' ? a.addedAtIso.localeCompare(b.addedAtIso) : b.addedAtIso.localeCompare(a.addedAtIso));
  }, [assets, folder, filter, query, sort, duplicateHashes]);
  const activeAsset = assets.find((asset) => asset.id === activeId) || null;

  const upload = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) { setError('শুধু PNG, JPG অথবা WEBP ছবি আপলোড করা যাবে।'); return; }
    if (file.size > 20 * 1024 * 1024) { setError('আপলোডের আগে ছবির সাইজ ২০ MB-এর মধ্যে রাখুন।'); return; }
    setUploading(true); setError(''); setMessage('');
    try {
      const dataUrl = await makeUploadDataUrl(file);
      if (dataUrl.length > 6.7 * 1024 * 1024) throw new Error('কমপ্রেস করার পরও ছবিটি ৫ MB-এর বেশি। ছোট ছবি ব্যবহার করুন।');
      const result = await apiClient.uploadMedia({ dataUrl, filename: file.name.replace(/\.[^.]+$/, '') + '.webp', folder: uploadFolder });
      setActiveId(result.asset.id);
      setMessage('ছবি WebP-তে কমপ্রেস করে Media Library-তে সংরক্ষণ করা হয়েছে।');
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Upload failed.'); }
    finally { setUploading(false); if (inputRef.current) inputRef.current.value = ''; }
  };

  const replaceImage = async (asset: MediaAssetItem, file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > 5 * 1024 * 1024) { setError('Replace-এর জন্য PNG, JPG অথবা WEBP (সর্বোচ্চ ৫ MB) ছবি দিন।'); return; }
    setBusy(true); setError('');
    try {
      const dataUrl = await makeReplacementDataUrl(file, asset);
      await apiClient.replaceMedia(filenameOf(asset), dataUrl);
      setMessage('একই URL-এ ছবি পরিবর্তন হয়েছে।'); await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'ছবিটি পরিবর্তন করা যায়নি।'); }
    finally { setBusy(false); }
  };

  const copyUrl = async (asset: MediaAssetItem) => {
    try { await navigator.clipboard.writeText(new URL(asset.url, window.location.origin).toString()); setMessage('ছবির URL কপি হয়েছে।'); }
    catch { setError('এই ব্রাউজারে URL কপি করা যায়নি।'); }
  };

  const beginEdit = (asset: MediaAssetItem) => {
    setEditName(asset.name); setEditFolder(asset.folder); setAltText(asset.altText || ''); setEditing(true);
  };
  const saveEdit = async () => {
    if (!activeAsset || !editName.trim()) return;
    setBusy(true); setError('');
    try {
      const result = await apiClient.updateMedia(filenameOf(activeAsset), { name: editName.trim(), folder: editFolder, altText });
      setAssets((current) => current.map((item) => item.id === activeAsset.id ? { ...item, ...result.asset } : item));
      setEditing(false); setMessage('নাম, ফোল্ডার ও SEO Alt Text সংরক্ষিত হয়েছে।');
    } catch (err) { setError(err instanceof Error ? err.message : 'তথ্য আপডেট করা যায়নি।'); }
    finally { setBusy(false); }
  };

  const removeOne = async (asset: MediaAssetItem) => {
    if (asset.usedIn?.length) { setError('ছবিটি এখনো ব্যবহৃত হচ্ছে: ' + asset.usedIn.join(', ') + '। আগে ব্যবহার সরান।'); return; }
    if (!(await confirmAction('“' + asset.name + '” স্থায়ীভাবে মুছে ফেলবেন?', { title: 'ছবি মুছে ফেলুন' }))) return;
    setBusy(true); setError('');
    try { await apiClient.deleteMedia(filenameOf(asset)); setAssets((items) => items.filter((item) => item.id !== asset.id)); setActiveId(null); setMessage('ছবি মুছে ফেলা হয়েছে।'); }
    catch (err) { setError(err instanceof Error ? err.message : 'ছবিটি মুছতে সমস্যা হয়েছে।'); }
    finally { setBusy(false); }
  };

  const bulkDelete = async () => {
    const targets = assets.filter((asset) => selected.includes(asset.id) && !asset.usedIn?.length);
    if (!targets.length) { setError('নির্বাচিত ছবিগুলোর কোনোটিই নিরাপদে মুছে ফেলার উপযোগী নয়।'); return; }
    if (!(await confirmAction(targets.length + 'টি অব্যবহৃত ছবি স্থায়ীভাবে মুছবেন? ব্যবহৃত ছবি বাদ থাকবে।', { title: 'অব্যবহৃত ছবি মুছে ফেলুন' }))) return;
    setBusy(true); setError('');
    const deleted = new Set<string>(); const failures: string[] = [];
    for (const asset of targets) {
      try { await apiClient.deleteMedia(filenameOf(asset)); deleted.add(asset.id); }
      catch { failures.push(asset.name); }
    }
    setAssets((items) => items.filter((asset) => !deleted.has(asset.id)));
    setSelected((items) => items.filter((id) => !deleted.has(id)));
    setBusy(false);
    setMessage(deleted.size + 'টি ছবি মুছে ফেলা হয়েছে।');
    if (failures.length) setError('কিছু ছবি মুছতে পারেনি: ' + failures.join(', ') + '।');
  };

  const toggleSelected = (id: string) => setSelected((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);
  const openAsset = (asset: MediaAssetItem) => { setActiveId(asset.id); setEditing(false); };

  return (
    <section className="space-y-4" data-testid="admin-media-library">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-extrabold">Pro Media Library</h2><p className={`mt-1 text-sm ${mutedText}`}>ছবি, ফোল্ডার, duplicate ও live usage এক জায়গায় পরিচালনা করুন।</p></div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void refresh()} disabled={loading} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${subPanelCls}`}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-sm font-extrabold text-white shadow-lg shadow-orange-500/20 hover:bg-orange-400 disabled:opacity-50"><UploadCloud className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload'}</button>
          <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(event) => { const files = Array.from(event.target.files || []); void (async () => { for (const file of files) await upload(file); })(); }} />
        </div>
      </div>

      <div className={`grid gap-2 sm:grid-cols-3 ${isDark ? 'text-white' : 'text-slate-800'}`}>
        <button type="button" onClick={() => setFilter('all')} className={`rounded-xl border p-3 text-left ${filter === 'all' ? 'border-orange-400 bg-orange-500/10' : softBorder + ' ' + panelCls}`}><span className="block text-xs opacity-70">All files</span><strong className="text-xl">{counts.all}</strong></button>
        <button type="button" onClick={() => setFilter('unused')} className={`rounded-xl border p-3 text-left ${filter === 'unused' ? 'border-orange-400 bg-orange-500/10' : softBorder + ' ' + panelCls}`}><span className="block text-xs opacity-70">Unused</span><strong className="text-xl">{counts.unused}</strong></button>
        <button type="button" onClick={() => setFilter('duplicates')} className={`rounded-xl border p-3 text-left ${filter === 'duplicates' ? 'border-orange-400 bg-orange-500/10' : softBorder + ' ' + panelCls}`}><span className="block text-xs opacity-70">Duplicates</span><strong className="text-xl">{counts.duplicates}</strong></button>
      </div>

      <div className={`grid gap-4 xl:grid-cols-[190px_minmax(0,1fr)]`}>
        <aside className={`rounded-2xl border p-3 ${panelCls}`}>
          <p className={`mb-2 px-2 text-xs font-extrabold uppercase tracking-wider ${mutedText}`}>Folders</p>
          <button type="button" onClick={() => setFolder('all')} className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${folder === 'all' ? 'bg-orange-500/15 text-orange-500 font-bold' : ''}`}><span className="flex items-center gap-2"><Folder className="h-4 w-4" /> All files</span><span>{assets.length}</span></button>
          {folders.map((name) => <button key={name} type="button" onClick={() => setFolder(name)} className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${folder === name ? 'bg-orange-500/15 text-orange-500 font-bold' : ''}`}><span className="truncate">{name}</span><span>{assets.filter((asset) => asset.folder === name).length}</span></button>)}
        </aside>

        <div className="min-w-0 space-y-3">
          <div className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${panelCls}`}>
            <div className="relative min-w-[180px] flex-1"><Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedText}`} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files by name…" className={`h-10 w-full rounded-lg border pl-9 pr-3 text-sm ${inputCls}`} /></div>
            <label className="flex items-center gap-2 text-xs"><ArrowDownUp className="h-4 w-4" /><select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} className={`h-10 rounded-lg border px-2 text-sm ${inputCls}`}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="size">Largest size</option><option value="name">Name A–Z</option></select></label>
            <select aria-label="Upload destination folder" value={uploadFolder} onChange={(event) => setUploadFolder(event.target.value)} className={`h-10 max-w-36 rounded-lg border px-2 text-sm ${inputCls}`}>{folders.map((name) => <option key={name} value={name}>Upload: {name}</option>)}</select>
            <div className={`flex rounded-lg border p-1 ${softBorder}`}><button type="button" onClick={() => setView('grid')} aria-label="Grid view" className={`rounded p-1.5 ${view === 'grid' ? 'bg-orange-500 text-white' : ''}`}><Grid2X2 className="h-4 w-4" /></button><button type="button" onClick={() => setView('list')} aria-label="List view" className={`rounded p-1.5 ${view === 'list' ? 'bg-orange-500 text-white' : ''}`}><List className="h-4 w-4" /></button></div>
            {selected.length > 0 && <button type="button" onClick={() => void bulkDelete()} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete unused ({assets.filter((asset) => selected.includes(asset.id) && !asset.usedIn?.length).length})</button>}
          </div>

          <div onDragOver={(event) => { event.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(event) => { event.preventDefault(); setDragOver(false); const files = Array.from(event.dataTransfer.files); void (async () => { for (const file of files) await upload(file); })(); }} className={`rounded-xl border border-dashed p-3 text-center text-xs ${dragOver ? 'border-orange-400 bg-orange-500/10 text-orange-500' : softBorder + ' ' + mutedText}`}>ছবি এখানে Drag & Drop করুন · PNG / JPG / WEBP · Auto WebP compression</div>

          {message && <p role="status" className="rounded-lg border border-emerald-300/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600">{message}</p>}
          {error && <p role="alert" className="rounded-lg border border-rose-300/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</p>}
          {loading ? <div className={`rounded-xl border p-12 text-center ${panelCls} ${mutedText}`}>Media Library লোড হচ্ছে…</div> : visible.length === 0 ? <div className={`rounded-xl border border-dashed p-12 text-center ${panelCls}`}><ImageIcon className="mx-auto mb-2 h-8 w-8 opacity-40" /><p className="text-sm font-semibold">কোনো ছবি পাওয়া যায়নি।</p></div> :
            <div className={view === 'grid' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6' : 'space-y-2'}>
              {visible.map((asset) => <article key={asset.id} className={`group relative min-w-0 overflow-hidden rounded-xl border ${panelCls} ${view === 'list' ? 'flex items-center gap-3 p-2' : ''} ${activeId === asset.id ? 'border-orange-400 ring-1 ring-orange-400/30' : softBorder}`}>
                <div className={`relative ${view === 'grid' ? 'aspect-video' : 'h-16 w-24 shrink-0'} ${softSurface}`}>
                  <img src={asset.url} alt={asset.altText || asset.name} loading="lazy" className="h-full w-full object-cover" onClick={() => openAsset(asset)} />
                  <label className="absolute left-2 top-2 rounded-md bg-black/65 p-1.5 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100"><input type="checkbox" checked={selected.includes(asset.id)} onChange={() => toggleSelected(asset.id)} aria-label={'Select ' + asset.name} /></label>
                  <button type="button" onClick={() => void copyUrl(asset)} aria-label="Copy image URL" className="absolute right-2 top-2 rounded-md bg-black/65 p-1.5 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100"><Copy className="h-3.5 w-3.5" /></button>
                  {asset.duplicateHash && duplicateHashes.has(asset.duplicateHash) && <span className="absolute bottom-2 left-2 rounded bg-amber-500 px-1.5 py-1 text-[9px] font-bold text-white">DUPLICATE</span>}
                </div>
                <button type="button" onClick={() => openAsset(asset)} className={`min-w-0 flex-1 p-2 text-left ${view === 'grid' ? '' : 'py-1'}`}><p className="truncate text-xs font-bold" title={asset.name}>{asset.name}</p><p className={`mt-1 truncate text-[10px] ${mutedText}`}>{formatBytes(asset.fileSize)} · {asset.dimensions || asset.format || 'Image'}</p></button>
              </article>)}
            </div>}
        </div>
      </div>

      {activeAsset && <div className="fixed inset-0 z-[90] flex justify-end bg-black/40" onClick={() => { setActiveId(null); setEditing(false); }}>
        <aside onClick={(event) => event.stopPropagation()} className={`flex h-full w-full max-w-md flex-col overflow-y-auto border-l p-4 shadow-2xl ${isDark ? 'border-white/10 bg-[#07142e] text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-extrabold">File details</h3><p className={`text-xs ${mutedText}`}>Asset inspector</p></div><button type="button" onClick={() => { setActiveId(null); setEditing(false); }} className="rounded-lg p-2"><X className="h-5 w-5" /></button></div>
          <div className={`mb-4 flex min-h-48 items-center justify-center rounded-xl p-2 ${softSurface}`}><img src={activeAsset.url} alt={activeAsset.altText || activeAsset.name} className="max-h-72 max-w-full object-contain" /></div>
          {editing ? <div className="space-y-3">
            <label className="block text-xs font-bold">File name<input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={80} className={`mt-1 h-10 w-full rounded-lg border px-3 text-sm ${inputCls}`} /></label>
            <label className="block text-xs font-bold">Folder<select value={editFolder} onChange={(event) => setEditFolder(event.target.value)} className={`mt-1 h-10 w-full rounded-lg border px-3 text-sm ${inputCls}`}>{folders.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
            <label className="block text-xs font-bold">SEO Alt Text<input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={180} placeholder="Describe the image for search and accessibility" className={`mt-1 h-10 w-full rounded-lg border px-3 text-sm ${inputCls}`} /></label>
            <div className="flex gap-2"><button type="button" onClick={() => void saveEdit()} disabled={busy || !editName.trim()} className="flex-1 rounded-lg bg-orange-500 px-3 py-2 text-sm font-bold text-white">Save changes</button><button type="button" onClick={() => setEditing(false)} className={`rounded-lg border px-3 py-2 text-sm ${softBorder}`}>Cancel</button></div>
          </div> : <>
            <h4 className="break-words text-sm font-extrabold">{activeAsset.name}</h4>
            <dl className={`mt-3 grid grid-cols-2 gap-3 rounded-xl p-3 text-xs ${softSurface}`}>
              <div><dt className={mutedText}>Dimensions</dt><dd className="mt-1 font-bold">{activeAsset.dimensions || 'Not available'}</dd></div>
              <div><dt className={mutedText}>File size</dt><dd className="mt-1 font-bold">{formatBytes(activeAsset.fileSize)}</dd></div>
              <div><dt className={mutedText}>Format</dt><dd className="mt-1 font-bold">{activeAsset.format || 'Image'}</dd></div>
              <div><dt className={mutedText}>Uploaded</dt><dd className="mt-1 font-bold">{new Date(activeAsset.addedAtIso).toLocaleDateString()}</dd></div>
              <div><dt className={mutedText}>Folder</dt><dd className="mt-1 font-bold">{activeAsset.folder}</dd></div>
              <div><dt className={mutedText}>Status</dt><dd className="mt-1 font-bold">{activeAsset.missing ? 'Missing file' : activeAsset.usedIn?.length ? 'In use' : 'Unused'}</dd></div>
            </dl>
            <div className="mt-4"><h5 className="mb-2 text-xs font-extrabold">Used In</h5>{activeAsset.usedIn?.length ? <ul className="space-y-1">{activeAsset.usedIn.map((place) => <li key={place} className={`rounded-lg border px-3 py-2 text-xs ${softBorder}`}>{place}</li>)}</ul> : <p className={`rounded-lg border border-dashed p-3 text-xs ${softBorder} ${mutedText}`}>কোনো usage reference পাওয়া যায়নি। এটি unused হতে পারে; delete করার আগে যাচাই করুন।</p>}</div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => void copyUrl(activeAsset)} className={`rounded-lg border px-3 py-2 text-xs font-bold ${softBorder}`}><Copy className="mr-1 inline h-3.5 w-3.5" /> Copy URL</button>
              <label className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-xs font-bold ${softBorder}`}><RefreshCw className="mr-1 inline h-3.5 w-3.5" /> Replace<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(event) => { void replaceImage(activeAsset, event.target.files?.[0]); event.currentTarget.value = ''; }} /></label>
              <button type="button" onClick={() => beginEdit(activeAsset)} className={`rounded-lg border px-3 py-2 text-xs font-bold ${softBorder}`}><Pencil className="mr-1 inline h-3.5 w-3.5" /> Rename / Move</button>
              <button type="button" onClick={() => void removeOne(activeAsset)} disabled={busy || !!activeAsset.usedIn?.length} className="rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-bold text-rose-500 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="mr-1 inline h-3.5 w-3.5" /> Delete</button>
            </div>
            <p className={`mt-3 break-all text-[10px] ${mutedText}`}>{activeAsset.url}</p>
          </>}
        </aside>
      </div>}
    </section>
  );
}
