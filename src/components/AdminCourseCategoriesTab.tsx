import { type Dispatch, type SetStateAction } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Plus, Save, Trash2 } from 'lucide-react';
import type { CategoryDefinition, SiteSettings } from '../types/lms';
import { usePortalTheme } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface AdminCourseCategoriesTabProps {
  draft: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  saving: boolean;
  onSave: () => Promise<void>;
  lang: AppLanguage;
}

export function AdminCourseCategoriesTab({ draft, setDraft, saving, onSave, lang }: AdminCourseCategoriesTabProps) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const categories = [...(draft.categories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const updateCategory = (id: string, patch: Partial<CategoryDefinition>) => {
    setDraft((prev) => ({
      ...prev,
      categories: (prev.categories || []).map((item) => item.id === id ? { ...item, ...patch } : item),
    }));
  };
  const moveCategory = (id: string, direction: -1 | 1) => {
    const ordered = [...(draft.categories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const index = ordered.findIndex((item) => item.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setDraft((prev) => ({
      ...prev,
      categories: ordered.map((item, order) => ({ ...item, order: order + 1 })),
    }));
  };
  const addCategory = () => {
    const stamp = Date.now();
    const next: CategoryDefinition = {
      id: `cat-${stamp}`,
      slug: `new-category-${stamp}`,
      nameBn: 'নতুন ক্যাটাগরি',
      nameEn: 'New Category',
      badge: 'NEW',
      icon: 'BookOpen',
      colorFrom: '#1D4ED8',
      colorTo: '#06B6D4',
      active: true,
      order: categories.length + 1,
    };
    setDraft((prev) => ({ ...prev, categories: [...(prev.categories || []), next] }));
  };

  return (
    <section className="space-y-5" data-testid="admin-course-categories">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5 ${panelCls}`}>
        <div>
          <h2 className="text-lg font-extrabold">{lang === 'bn' ? 'কোর্স ক্যাটাগরি' : 'Course Categories'}</h2>
          <p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'ক্যাটাগরি যোগ, সম্পাদনা, রং, আইকন ও প্রদর্শনের ক্রম নিয়ন্ত্রণ করুন।' : 'Add, edit, style, reorder and publish course categories from the Courses workspace.'}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={addCategory} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-500">
            <Plus className="h-4 w-4" /> {lang === 'bn' ? 'ক্যাটাগরি যোগ' : 'Add Category'}
          </button>
          <button type="button" onClick={() => void onSave()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-50">
            <Save className="h-4 w-4" /> {saving ? (lang === 'bn' ? 'সেভ হচ্ছে…' : 'Saving…') : (lang === 'bn' ? 'পরিবর্তন সেভ' : 'Save Changes')}
          </button>
        </div>
      </div>

      {categories.length === 0 ? (
        <div className={`rounded-2xl border border-dashed p-10 text-center ${subPanelCls}`}>
          <BookOpen className="mx-auto mb-2 h-8 w-8 opacity-50" />
          <p className="text-sm font-bold">{lang === 'bn' ? 'এখনো কোনো ক্যাটাগরি নেই' : 'No course categories yet'}</p>
          <p className={`mt-1 text-xs ${mutedText}`}>{lang === 'bn' ? 'প্রথম ক্যাটাগরি তৈরি করতে Add Category চাপুন।' : 'Choose Add Category to create the first one.'}</p>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {categories.map((category, index) => (
            <article key={category.id} className={`space-y-3 rounded-2xl border p-4 ${subPanelCls}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundImage: `linear-gradient(135deg, ${category.colorFrom || '#1D4ED8'}, ${category.colorTo || '#06B6D4'})` }}>
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold">{category.nameBn || category.nameEn}</p>
                    <p className={`truncate text-[11px] ${mutedText}`}>{category.slug}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={() => moveCategory(category.id, -1)} disabled={index === 0} aria-label="Move category up" className="rounded-lg border p-2 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" onClick={() => moveCategory(category.id, 1)} disabled={index === categories.length - 1} aria-label="Move category down" className="rounded-lg border p-2 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setDraft((prev) => ({ ...prev, categories: (prev.categories || []).filter((item) => item.id !== category.id) }))} aria-label={`Delete ${category.nameEn}`} className="rounded-lg border border-rose-300/30 p-2 text-rose-500 hover:bg-rose-500/10"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={category.active !== false} onChange={(event) => updateCategory(category.id, { active: event.target.checked })} className="h-4 w-4 accent-blue-600" />
                  {lang === 'bn' ? 'ওয়েবসাইটে দেখান' : 'Visible on website'}
                </label>
                <span className="rounded-full px-3 py-1 text-[10px] font-extrabold text-white" style={{ backgroundImage: `linear-gradient(120deg, ${category.colorFrom || '#1D4ED8'}, ${category.colorTo || '#06B6D4'})` }}>{category.badge || category.nameEn}</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-[11px] font-semibold"><span>Category Slug / Course Value</span><input value={category.slug} onChange={(event) => updateCategory(category.id, { slug: event.target.value })} className={`h-9 w-full rounded-lg border px-2.5 font-mono ${inputCls}`} /></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>Badge</span><input value={category.badge || ''} onChange={(event) => updateCategory(category.id, { badge: event.target.value })} className={`h-9 w-full rounded-lg border px-2.5 ${inputCls}`} /></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>Name (English)</span><input value={category.nameEn} onChange={(event) => updateCategory(category.id, { nameEn: event.target.value })} className={`h-9 w-full rounded-lg border px-2.5 ${inputCls}`} /></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>নাম (বাংলা)</span><input value={category.nameBn} onChange={(event) => updateCategory(category.id, { nameBn: event.target.value })} className={`h-9 w-full rounded-lg border px-2.5 ${inputCls}`} /></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>Lucide Icon Name</span><input value={category.icon || 'BookOpen'} onChange={(event) => updateCategory(category.id, { icon: event.target.value })} className={`h-9 w-full rounded-lg border px-2.5 font-mono ${inputCls}`} /></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>Gradient Start</span><span className="flex h-9 items-center gap-2 rounded-lg border px-2"><input type="color" value={category.colorFrom || '#1D4ED8'} onChange={(event) => updateCategory(category.id, { colorFrom: event.target.value })} className="h-6 w-8 cursor-pointer border-0 bg-transparent" /><code className="text-[10px]">{category.colorFrom || '#1D4ED8'}</code></span></label>
                <label className="space-y-1 text-[11px] font-semibold"><span>Gradient End</span><span className="flex h-9 items-center gap-2 rounded-lg border px-2"><input type="color" value={category.colorTo || '#06B6D4'} onChange={(event) => updateCategory(category.id, { colorTo: event.target.value })} className="h-6 w-8 cursor-pointer border-0 bg-transparent" /><code className="text-[10px]">{category.colorTo || '#06B6D4'}</code></span></label>
              </div>
              <p className={`text-[10px] ${mutedText}`}>{isDark ? 'Dark workspace' : 'Light workspace'} · {lang === 'bn' ? 'পরিবর্তন সেভ না করা পর্যন্ত প্রকাশ হবে না।' : 'Changes publish only after Save Changes.'}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
