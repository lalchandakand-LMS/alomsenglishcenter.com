import { useState } from 'react';
import { BookOpen, ExternalLink, FileText, Pencil, Plus, RotateCcw, ShoppingBag, Trash2, UploadCloud } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type { Course, CourseMasterbookItem } from '../../types/lms';
import {
  buildBookStoreDurationTag,
  isSafeImageSrc,
  isSafeNavigationUrl,
  parseBookStoreMetadata,
  sanitizeSlug,
  type StoreBookFormat,
  type StoreBookGroup,
} from '../../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../../i18n/translations';
import { ImagePickerField } from '../ImagePickerField';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminBookStoreTabProps {
  courses: Course[];
  masterbooks?: CourseMasterbookItem[];
  searchQuery: string;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
  lang: AppLanguage;
}

const BOOK_GROUPS: StoreBookGroup[] = ['HSC', 'SSC', 'Class 8', 'Class 7', 'Class 6', 'English'];
const BOOK_FORMATS: StoreBookFormat[] = ['Printed Book', 'PDF Guide'];

export function AdminBookStoreTab({
  courses,
  masterbooks = [],
  searchQuery,
  onReload,
  onNotify,
  lang,
}: AdminBookStoreTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const q = searchQuery.trim().toLowerCase();

  const [subTab, setSubTab] = useState<'store' | 'masterbooks'>('store');
  const [groupFilter, setGroupFilter] = useState<'All' | StoreBookGroup>('All');
  const [saving, setSaving] = useState(false);

  const teachableCourses = courses.filter((c) => !c.trashed && c.category !== 'Book Store');
  const [mbBusy, setMbBusy] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [mbForm, setMbForm] = useState<{
    id: string;
    courseId: string;
    titleBn: string;
    titleEn: string;
    descBn: string;
    descEn: string;
    format: CourseMasterbookItem['format'];
    pdfUrl: string;
    coverUrl: string;
    isFreePreview: boolean;
    active: boolean;
  }>({
    id: '',
    courseId: teachableCourses[0]?.id || '',
    titleBn: '',
    titleEn: '',
    descBn: '',
    descEn: '',
    format: 'PDF',
    pdfUrl: '',
    coverUrl: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
    isFreePreview: false,
    active: true,
  });

  const resetMbForm = () =>
    setMbForm({
      id: '',
      courseId: teachableCourses[0]?.id || '',
      titleBn: '',
      titleEn: '',
      descBn: '',
      descEn: '',
      format: 'PDF',
      pdfUrl: '',
      coverUrl: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
      isFreePreview: false,
      active: true,
    });

  const handleUploadPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read PDF file'));
        reader.readAsDataURL(file);
      });
      const res = await apiClient.uploadMedia({ dataUrl, filename: file.name, folder: 'masterbooks' });
      setMbForm((prev) => ({ ...prev, pdfUrl: res.url }));
      onNotify(`Uploaded "${file.name}" (${res.url}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSaveMasterbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mbForm.courseId || !mbForm.titleEn.trim()) return;
    setMbBusy(true);
    try {
      await apiClient.saveCourseMasterbook({
        id: mbForm.id || undefined,
        courseId: mbForm.courseId,
        titleBn: mbForm.titleBn.trim() || mbForm.titleEn.trim(),
        titleEn: mbForm.titleEn.trim(),
        descBn: mbForm.descBn.trim(),
        descEn: mbForm.descEn.trim(),
        format: mbForm.format,
        pdfUrl: mbForm.pdfUrl.trim(),
        coverUrl: mbForm.coverUrl.trim(),
        isFreePreview: mbForm.isFreePreview,
        active: mbForm.active,
      });
      onNotify(`Saved Masterbook "${mbForm.titleBn || mbForm.titleEn}".`);
      resetMbForm();
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save masterbook.');
    } finally {
      setMbBusy(false);
    }
  };

  const [form, setForm] = useState<{
    id: string;
    title: string;
    titleBn: string;
    subtitle: string;
    subtitleBn: string;
    group: StoreBookGroup;
    format: StoreBookFormat;
    deliveryNote: string;
    priceBdt: number;
    originalPriceBdt: number;
    thumbnailUrl: string;
    instructorName: string;
    published: boolean;
    trashed: boolean;
  }>({
    id: '',
    title: '',
    titleBn: '',
    subtitle: '',
    subtitleBn: '',
    group: 'HSC',
    format: 'Printed Book',
    deliveryNote: 'ফ্রি হোম ডেলিভারি',
    priceBdt: 350,
    originalPriceBdt: 490,
    thumbnailUrl: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
    instructorName: "Alom's Academic Editorial",
    published: true,
    trashed: false,
  });

  const resetForm = () =>
    setForm({
      id: '',
      title: '',
      titleBn: '',
      subtitle: '',
      subtitleBn: '',
      group: 'HSC',
      format: 'Printed Book',
      deliveryNote: 'ফ্রি হোম ডেলিভারি',
      priceBdt: 350,
      originalPriceBdt: 490,
      thumbnailUrl: '/src/assets/images/study_notes_mocktest_1795970288489.jpg',
      instructorName: "Alom's Academic Editorial",
      published: true,
      trashed: false,
    });

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const slug =
        form.id.trim() ||
        sanitizeSlug(`book-${form.group}-${form.title}`) ||
        `book-${Date.now()}`;
      const durationLabel = buildBookStoreDurationTag(
        form.group,
        form.format,
        form.deliveryNote
      );
      const saved = await apiClient.saveAdminCourse({
        id: slug,
        title: form.title.trim(),
        titleBn: form.titleBn.trim() || form.title.trim(),
        subtitle:
          form.subtitle.trim() ||
          `${form.group} ${form.format} Masterbook with board exam solutions.`,
        subtitleBn:
          form.subtitleBn.trim() ||
          `${form.group} শিক্ষার্থীদের জন্য পূর্ণাঙ্গ বোর্ড সমাধান ও প্র্যাকটিস মাস্টারবুক।`,
        category: 'Book Store',
        level: 'All Levels',
        deliveryMode: form.format === 'PDF Guide' ? 'online' : 'offline',
        instructorName: form.instructorName.trim() || "Alom's Academic Editorial",
        priceBdt: Math.max(0, Number(form.priceBdt || 0)),
        originalPriceBdt: Math.max(0, Number(form.originalPriceBdt || form.priceBdt || 0)),
        durationLabel,
        thumbnailUrl: form.thumbnailUrl,
        published: form.published,
        trashed: form.trashed,
      });
      onNotify(`Book "${saved.titleBn || saved.title}" saved to Book Store!`);
      resetForm();
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save book.');
    } finally {
      setSaving(false);
    }
  };

  const allBooks = courses.filter((c) => c.category === 'Book Store');
  const visibleBooks = allBooks.filter((b) => {
    const meta = parseBookStoreMetadata(b);
    if (groupFilter !== 'All' && meta.group !== groupFilter) return false;
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      (b.titleBn || '').toLowerCase().includes(q) ||
      meta.group.toLowerCase().includes(q)
    );
  });

  const visibleMasterbooks = masterbooks.filter((m) => {
    if (!q) return true;
    return (
      m.titleEn.toLowerCase().includes(q) ||
      m.titleBn.toLowerCase().includes(q) ||
      m.courseId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 text-xs" data-testid="admin-bookstore-tab">
      <div className={`rounded-2xl p-3 flex flex-wrap items-center gap-2 ${panelCls}`}>
        <button
          type="button"
          onClick={() => setSubTab('store')}
          data-testid="subtab-bookstore-catalog"
          className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'store' ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Book Store Catalog ({allBooks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('masterbooks')}
          data-testid="subtab-course-masterbooks"
          className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'masterbooks' ? 'bg-[#10B981] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Course Masterbooks &amp; PDFs ({masterbooks.length})</span>
        </button>
      </div>

      {subTab === 'masterbooks' ? (
        <div className="space-y-6" data-testid="admin-masterbooks-panel">
          <form onSubmit={handleSaveMasterbook} className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>
                    {mbForm.id
                      ? `Edit Course Masterbook (${mbForm.id})`
                      : 'Course-Wise Masterbook & PDF CRUD'}
                  </span>
                </h2>
                <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                  Attach downloadable PDF lecture sheets and printed masterbooks directly to any course (visible on Course Details &amp; inside Classroom Player).
                </p>
              </div>
              {mbForm.id && (
                <button
                  type="button"
                  onClick={resetMbForm}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Linked Course *</label>
                <select
                  required
                  value={mbForm.courseId || teachableCourses[0]?.id || ''}
                  onChange={(e) => setMbForm({ ...mbForm, courseId: e.target.value })}
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  {teachableCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Masterbook Title (EN) *</label>
                <input
                  required
                  value={mbForm.titleEn}
                  onChange={(e) => setMbForm({ ...mbForm, titleEn: e.target.value })}
                  placeholder="e.g. IELTS Writing Task 2 Masterbook PDF"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Masterbook Title (BN)</label>
                <input
                  value={mbForm.titleBn}
                  onChange={(e) => setMbForm({ ...mbForm, titleBn: e.target.value })}
                  placeholder="যেমন: IELTS রাইটিং মাস্টারবুক PDF"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Format *</label>
                <select
                  value={mbForm.format}
                  onChange={(e) =>
                    setMbForm({ ...mbForm, format: e.target.value as CourseMasterbookItem['format'] })
                  }
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                >
                  <option value="PDF">PDF</option>
                  <option value="Printed + PDF">Printed + PDF</option>
                  <option value="Printed Book">Printed Book</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">PDF Download URL or Upload PDF</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={mbForm.pdfUrl}
                    onChange={(e) => setMbForm({ ...mbForm, pdfUrl: e.target.value })}
                    placeholder="/uploads/... or https://..."
                    className={`flex-1 min-w-[200px] h-9 px-3 rounded-lg border font-mono ${inputCls}`}
                  />
                  <label className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <UploadCloud className="w-4 h-4" />
                    <span>{uploadingPdf ? 'Uploading...' : 'Upload PDF'}</span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={handleUploadPdfFile}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Description (EN)</label>
                <input
                  value={mbForm.descEn}
                  onChange={(e) => setMbForm({ ...mbForm, descEn: e.target.value })}
                  placeholder="Summary of included sheets & exercises"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Description (BN)</label>
                <input
                  value={mbForm.descBn}
                  onChange={(e) => setMbForm({ ...mbForm, descBn: e.target.value })}
                  placeholder="সংক্ষিপ্ত বিবরণ"
                  className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                />
              </div>
            </div>

            <ImagePickerField
              label="Cover Thumbnail (optional)"
              value={mbForm.coverUrl}
              onChange={(url) => setMbForm({ ...mbForm, coverUrl: url })}
              isDark={false}
              folder="masterbooks"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mbForm.isFreePreview}
                    onChange={(e) => setMbForm({ ...mbForm, isFreePreview: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  <span>Free Preview (Anyone can download)</span>
                </label>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mbForm.active}
                    onChange={(e) => setMbForm({ ...mbForm, active: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  <span>Active</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={mbBusy}
                data-testid="admin-save-masterbook-btn"
                className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{mbBusy ? 'Saving...' : mbForm.id ? 'Update Masterbook' : 'Save Masterbook PDF'}</span>
              </button>
            </div>
          </form>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h3 className="text-sm font-extrabold text-slate-900">
              Course Masterbooks &amp; PDFs ({visibleMasterbooks.length})
            </h3>
            {visibleMasterbooks.length === 0 ? (
              <p className={mutedText}>No course masterbooks configured yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleMasterbooks.map((mb) => {
                  const crs = courses.find((c) => c.id === mb.courseId);
                  return (
                    <div
                      key={mb.id}
                      className={`rounded-xl p-3.5 flex items-center justify-between gap-3 ${subPanelCls}`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            {mb.format}
                          </span>
                          {mb.isFreePreview && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Free Preview
                            </span>
                          )}
                          {!mb.active && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 truncate">{mb.titleBn || mb.titleEn}</p>
                        <p className={`text-[11px] truncate ${mutedText}`}>
                          Course: {crs?.title || mb.courseId}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {mb.pdfUrl && isSafeNavigationUrl(mb.pdfUrl) && (
                          <a
                            href={mb.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open PDF ${mb.titleEn}`}
                            className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setMbForm({
                              id: mb.id,
                              courseId: mb.courseId,
                              titleBn: mb.titleBn,
                              titleEn: mb.titleEn,
                              descBn: mb.descBn || '',
                              descEn: mb.descEn || '',
                              format: mb.format,
                              pdfUrl: mb.pdfUrl || '',
                              coverUrl: mb.coverUrl || '',
                              isFreePreview: Boolean(mb.isFreePreview),
                              active: mb.active,
                            })
                          }
                          aria-label={`Edit masterbook ${mb.titleEn}`}
                          className="p-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiClient.deleteCourseMasterbook(mb.id);
                            onNotify(`Deleted masterbook "${mb.titleEn}".`);
                            await onReload();
                          }}
                          aria-label={`Delete masterbook ${mb.titleEn}`}
                          className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <form onSubmit={handleSaveBook} className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              <span>
                {form.id ? `Edit Book (${form.id})` : 'Book Store CRUD — Add Printed Book or PDF Guide'}
              </span>
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Books added here appear immediately on the Store landing page organized by class shelves (HSC, SSC, Class 8, Class 7, Class 6, English).
            </p>
          </div>
          {form.id && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="bs-title-en" className="block font-semibold mb-1">
              Book Title (EN) *
            </label>
            <input
              id="bs-title-en"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. HSC English Masterbook Bundle"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="bs-title-bn" className="block font-semibold mb-1">
              Book Title (BN)
            </label>
            <input
              id="bs-title-bn"
              value={form.titleBn}
              onChange={(e) => setForm({ ...form, titleBn: e.target.value })}
              placeholder="যেমন: HSC ইংরেজি মাস্টারবুক"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="bs-group" className="block font-semibold mb-1">
              Shelf Group *
            </label>
            <select
              id="bs-group"
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value as StoreBookGroup })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {BOOK_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bs-format" className="block font-semibold mb-1">
              Format *
            </label>
            <select
              id="bs-format"
              value={form.format}
              onChange={(e) => setForm({ ...form, format: e.target.value as StoreBookFormat })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {BOOK_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bs-price" className="block font-semibold mb-1">
              Sale Price (BDT) *
            </label>
            <input
              id="bs-price"
              type="number"
              min={0}
              required
              value={form.priceBdt}
              onChange={(e) => setForm({ ...form, priceBdt: Number(e.target.value) })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="bs-orig-price" className="block font-semibold mb-1">
              Original Price (BDT)
            </label>
            <input
              id="bs-orig-price"
              type="number"
              min={0}
              value={form.originalPriceBdt}
              onChange={(e) => setForm({ ...form, originalPriceBdt: Number(e.target.value) })}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="bs-delivery" className="block font-semibold mb-1">
              Delivery / Badge Note
            </label>
            <input
              id="bs-delivery"
              value={form.deliveryNote}
              onChange={(e) => setForm({ ...form, deliveryNote: e.target.value })}
              placeholder="ফ্রি হোম ডেলিভারি"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="bs-author" className="block font-semibold mb-1">
              Editorial / Author
            </label>
            <input
              id="bs-author"
              value={form.instructorName}
              onChange={(e) => setForm({ ...form, instructorName: e.target.value })}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="bs-sub-en" className="block font-semibold mb-1">
              Description (EN)
            </label>
            <input
              id="bs-sub-en"
              value={form.subtitle}
              onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
              placeholder="Brief highlight of chapters and board papers included"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="bs-sub-bn" className="block font-semibold mb-1">
              Description (BN)
            </label>
            <input
              id="bs-sub-bn"
              value={form.subtitleBn}
              onChange={(e) => setForm({ ...form, subtitleBn: e.target.value })}
              placeholder="সংক্ষিপ্ত বইয়ের বিবরণ"
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>
        </div>

        <ImagePickerField
          label="Book Cover Image"
          value={form.thumbnailUrl}
          onChange={(url) => setForm({ ...form, thumbnailUrl: url })}
          isDark={false}
          folder="books"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => setForm({ ...form, published: e.target.checked })}
              className="accent-emerald-600"
            />
            <span>Published on Book Store</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            data-testid="admin-save-book-btn"
            className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : form.id ? 'Update Book' : 'Add Book to Store'}</span>
          </button>
        </div>
      </form>

      {/* Store Books List */}
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            Book Store Inventory ({visibleBooks.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', ...BOOK_GROUPS] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupFilter(g)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  groupFilter === g ? 'bg-[#2563EB] text-white' : subPanelCls
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {visibleBooks.length === 0 ? (
          <div className={`rounded-xl p-8 text-center ${subPanelCls}`}>
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="font-bold text-slate-700">No books match the selected filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleBooks.map((b) => {
              const meta = parseBookStoreMetadata(b);
              return (
                <div
                  key={b.id}
                  className={`rounded-xl p-3.5 flex items-center justify-between gap-3 ${subPanelCls}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {b.thumbnailUrl && isSafeImageSrc(b.thumbnailUrl) ? (
                      <img
                        src={b.thumbnailUrl}
                        alt={b.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-16 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5 text-slate-500" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                          {meta.group}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          {meta.format}
                        </span>
                        {b.trashed && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                            Trashed
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-slate-900 truncate">{b.titleBn || b.title}</p>
                      <p className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        {formatLocalizedBdt(b.priceBdt, lang)} · {meta.deliveryNoteBn}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          id: b.id,
                          title: b.title,
                          titleBn: b.titleBn || '',
                          subtitle: b.subtitle,
                          subtitleBn: b.subtitleBn || '',
                          group: meta.group,
                          format: meta.format,
                          deliveryNote: meta.deliveryNoteBn,
                          priceBdt: b.priceBdt,
                          originalPriceBdt: b.originalPriceBdt || b.priceBdt,
                          thumbnailUrl: b.thumbnailUrl || '',
                          instructorName: b.instructorName,
                          published: b.published,
                          trashed: Boolean(b.trashed),
                        });
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      aria-label={`Edit book ${b.title}`}
                      className="p-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {b.trashed && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.saveAdminCourse({ ...b, trashed: false, published: true });
                          onNotify(`Restored "${b.title}".`);
                          await onReload();
                        }}
                        aria-label={`Restore book ${b.title}`}
                        className="p-2 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.deleteAdminCourse(b.id, Boolean(b.trashed));
                        onNotify(
                          b.trashed
                            ? `Deleted "${b.title}" permanently.`
                            : `Moved "${b.title}" to trash.`
                        );
                        await onReload();
                      }}
                      aria-label={`Delete book ${b.title}`}
                      className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
