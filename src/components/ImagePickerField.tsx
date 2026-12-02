import { useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { isSafeImageSrc } from '../utils/lmsLogic';

export const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Online Batch Studio (Slider)',
    url: '/src/assets/images/slider_online_batch_studio_1796016673104.jpg',
  },
  {
    label: 'IELTS Live Masterclass (Slider)',
    url: '/src/assets/images/slider_ielts_live_masterclass_1796016673495.jpg',
  },
  {
    label: 'Admission & Job Prep Desk',
    url: '/src/assets/images/course_admission_job_prep_1796016685757.jpg',
  },
  {
    label: 'Hero Studio Classroom',
    url: '/src/assets/images/hero_aloms_english_1795966049002.jpg',
  },
  {
    label: 'IELTS Mastery Desk',
    url: '/src/assets/images/course_ielts_mastery_1795966048880.jpg',
  },
  {
    label: 'Spoken English Studio',
    url: '/src/assets/images/course_spoken_english_1795966048554.jpg',
  },
  {
    label: 'Grammar & Writing Desk',
    url: '/src/assets/images/course_grammar_writing_1795966049746.jpg',
  },
  {
    label: 'Kids Phonics Desk',
    url: '/src/assets/images/course_kids_english_1795966049784.jpg',
  },
  {
    label: 'Teacher Mentor Studio',
    url: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
  },
  {
    label: 'Study Notes & Mock Tests',
    url: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
  },
  {
    label: 'Smart English Classroom',
    url: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
  },
  {
    label: 'PWA App Icon',
    url: '/pwa-512x512.png',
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
        const maxWidth = compactIconMode ? 256 : 1600;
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

        const isPng = compactIconMode || file.type === 'image/png';
        const mime = isPng ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, isPng ? undefined : 0.9);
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

  const presetMatch = STUDIO_IMAGE_PRESETS.some((p) => p.url === value) ? value : '__custom__';
  const hasPreview = Boolean(value) && isSafeImageSrc(value);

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
            compactIconMode ? 'w-14 h-14' : 'w-28 h-16'
          } ${isDark ? 'bg-slate-950/70 border-white/15 hover:border-orange-400/60' : 'bg-slate-100 border-slate-200 hover:border-orange-500'}`}
        >
          {hasPreview ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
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
    </div>
  );
}
