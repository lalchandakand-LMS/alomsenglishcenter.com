import { useRef, useState } from 'react';
import { Image as ImageIcon, Library, Trash2, Upload, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { isSafeImageSrc } from '../utils/lmsLogic';
import onlineBatchStudio from '../assets/images/slider_online_batch_studio_1796016673104.jpg';
import ieltsLiveMasterclass from '../assets/images/slider_ielts_live_masterclass_1796016673495.jpg';
import admissionJobPrep from '../assets/images/course_admission_job_prep_1796016685757.jpg';
import heroStudioClassroom from '../assets/images/hero_aloms_english_1795966049002.jpg';
import ieltsMasteryDesk from '../assets/images/course_ielts_mastery_1795966048880.jpg';
import spokenEnglishStudio from '../assets/images/course_spoken_english_1795966048554.jpg';
import grammarWritingDesk from '../assets/images/course_grammar_writing_1795966049746.jpg';
import kidsPhonicsDesk from '../assets/images/course_kids_english_1795966049784.jpg';
import teacherMentorStudio from '../assets/images/teacher_mentor_studio_1795970287988.jpg';
import studyNotesMockTests from '../assets/images/study_notes_mocktest_1795970288489.jpg';
import smartEnglishClassroom from '../assets/images/smart_english_classroom_1795970288741.jpg';

export const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Online Batch Studio (Slider)',
    url: onlineBatchStudio,
    sourcePath: '/src/assets/images/slider_online_batch_studio_1796016673104.jpg',
  },
  {
    label: 'IELTS Live Masterclass (Slider)',
    url: ieltsLiveMasterclass,
    sourcePath: '/src/assets/images/slider_ielts_live_masterclass_1796016673495.jpg',
  },
  {
    label: 'Admission & Job Prep Desk',
    url: admissionJobPrep,
    sourcePath: '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
  },
  {
    label: 'Hero Studio Classroom',
    url: heroStudioClassroom,
    sourcePath: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
  },
  {
    label: 'IELTS Mastery Desk',
    url: ieltsMasteryDesk,
    sourcePath: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
  },
  {
    label: 'Spoken English Studio',
    url: spokenEnglishStudio,
    sourcePath: '/src/assets/images/course_spoken_english_1795966048554.jpg',
  },
  {
    label: 'Grammar & Writing Desk',
    url: grammarWritingDesk,
    sourcePath: '/src/assets/images/course_grammar_writing_1795966049746.jpg',
  },
  {
    label: 'Kids Phonics Desk',
    url: kidsPhonicsDesk,
    sourcePath: '/src/assets/images/course_kids_english_1795966049784.jpg',
  },
  {
    label: 'Teacher Mentor Studio',
    url: teacherMentorStudio,
    sourcePath: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
  },
  {
    label: 'Study Notes & Mock Tests',
    url: studyNotesMockTests,
    sourcePath: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
  },
  {
    label: 'Smart English Classroom',
    url: smartEnglishClassroom,
    sourcePath: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
  },
  {
    label: 'PWA App Icon',
    url: '/pwa-512x512.png',
    sourcePath: '/pwa-512x512.png',
  },
];

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  isDark?: boolean;
  compactIconMode?: boolean;
  allowEmpty?: boolean;
  folder?: string;
  placeholder?: string;
}

async function compressToDataUrl(
  file: File,
  compactIconMode: boolean
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = compactIconMode ? 256 : 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(16, Math.round(img.width * scale));
        const targetH = Math.max(16, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const mime = compactIconMode ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, compactIconMode ? undefined : 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ImagePickerField({
  label,
  value,
  onChange,
  isDark = true,
  compactIconMode = false,
  allowEmpty = true,
  folder = 'banners',
  placeholder = 'https://... or /uploads/... or select preset',
}: ImagePickerFieldProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<Awaited<ReturnType<typeof apiClient.getMediaLibrary>>>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const openLibrary = async () => {
    setLibraryOpen(true);
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      setLibraryAssets(await apiClient.getMediaLibrary());
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Unable to load media library.');
    } finally {
      setLibraryLoading(false);
    }
  };

  const labelCls = isDark
    ? 'block text-[11px] font-semibold text-slate-300 mb-1'
    : 'block text-[11px] font-semibold text-slate-700 mb-1';
  const inputCls = isDark
    ? 'w-full h-9 px-3 rounded-lg bg-[#050914] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400'
    : 'w-full h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500';
  const boxCls = isDark
    ? `bg-[#060B1A] border rounded-xl p-3 space-y-2.5 transition-colors ${
        dragActive ? 'border-orange-400 bg-orange-500/10' : 'border-white/10'
      }`
    : `bg-slate-50 border rounded-xl p-3 space-y-2.5 transition-colors ${
        dragActive ? 'border-orange-500 bg-orange-50' : 'border-slate-200'
      }`;

  const processFile = async (file: File) => {
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setUploadError('Please drop a PNG, JPG, or WEBP image file.');
      return;
    }
    setUploadError(null);
    setProcessing(true);
    try {
      const compressedDataUrl = await compressToDataUrl(file, compactIconMode);
      const uploaded = await apiClient.uploadMedia({
        dataUrl: compressedDataUrl,
        filename: file.name,
        folder,
      });
      onChange(uploaded.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setProcessing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const matchingPreset = STUDIO_IMAGE_PRESETS.find((preset) => preset.url === value || preset.sourcePath === value);
  const presetMatch = matchingPreset?.url || '__custom__';
  const previewUrl = matchingPreset?.url || value;
  const hasPreview = Boolean(value) && isSafeImageSrc(previewUrl);

  return (
    <div
      className={boxCls}
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={labelCls}>{label}</span>
        {allowEmpty && value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div
          onClick={() => fileRef.current?.click()}
          title="Click or drop image here"
          className={`shrink-0 rounded-lg overflow-hidden border flex items-center justify-center cursor-pointer ${
            compactIconMode ? 'w-14 h-14' : 'w-24 h-16'
          } ${isDark ? 'bg-slate-900 border-white/15 hover:border-orange-400/60' : 'bg-white border-slate-200 hover:border-orange-500'}`}
        >
          {hasPreview ? (
            <img
              src={previewUrl}
              alt={label}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-5 h-5 text-slate-500" />
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label={`${label} gallery preset`}
              value={presetMatch}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  onChange(e.target.value);
                }
              }}
              className={`${inputCls} flex-1 min-w-[160px]`}
            >
              <option value="__custom__">-- Custom / Uploaded Image --</option>
              {allowEmpty && <option value="">No Image (Typography Only)</option>}
              {STUDIO_IMAGE_PRESETS.map((opt) => (
                <option key={opt.url} value={opt.url}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => void openLibrary()}
              className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${isDark ? 'border-white/15 text-slate-200 hover:border-orange-400' : 'border-slate-200 text-slate-700 hover:border-orange-500'}`}
            >
              <Library className="w-3.5 h-3.5" />
              <span>Browse Library</span>
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{processing ? 'Uploading...' : 'Upload / Drop'}</span>
            </button>
          </div>

          <input
            type="text"
            aria-label={`${label} URL`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`${inputCls} font-mono text-[11px]`}
          />
          <p className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {dragActive
              ? 'Release mouse to upload dropped image...'
              : 'Drag & drop PNG/JPG/WEBP anywhere on this box, or click Upload.'}
          </p>
        </div>
      </div>

      {uploadError && <p className="text-[11px] text-rose-400">{uploadError}</p>}
      {libraryOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/80 p-3 sm:p-6 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Choose an image from Media Library">
          <div className="w-full max-w-4xl max-h-[85vh] overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div><h3 className="font-extrabold text-base">Choose from Media Library</h3><p className="text-xs text-slate-500">Select an uploaded image to use here.</p></div>
              <button type="button" onClick={() => setLibraryOpen(false)} aria-label="Close media library" className="p-2 rounded-lg hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 overflow-y-auto">
              {libraryLoading ? <p className="text-sm text-slate-500 py-8 text-center">Loading media...</p> : libraryError ? <p role="alert" className="text-sm text-rose-600 py-8 text-center">{libraryError}</p> : libraryAssets.length === 0 ? <p className="text-sm text-slate-500 py-8 text-center">No uploaded images found. Upload an image first from Media Library.</p> : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {libraryAssets.map((asset) => (
                    <button key={asset.id} type="button" onClick={() => { onChange(asset.url); setLibraryOpen(false); }} className="text-left rounded-xl border border-slate-200 overflow-hidden hover:border-orange-500 hover:ring-2 hover:ring-orange-100 focus:outline-none focus:ring-2 focus:ring-orange-500">
                      <div className="aspect-[4/3] bg-slate-100"><img src={asset.url} alt={asset.name} loading="lazy" className="w-full h-full object-cover" /></div>
                      <div className="p-2"><p className="text-xs font-semibold truncate">{asset.name}</p><p className="text-[10px] text-slate-500">{asset.folder}</p></div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
