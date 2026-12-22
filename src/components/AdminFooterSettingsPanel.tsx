import type { Dispatch, SetStateAction } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import type { SiteSettings } from '../types/lms';

export type AdminFooterSettingsMode = 'footer_content' | 'developer_info' | 'footer_contact' | 'footer_social';

interface AdminFooterSettingsPanelProps {
  mode: AdminFooterSettingsMode;
  draft: SiteSettings;
  publishedState: SiteSettings;
  sectionCopy: NonNullable<SiteSettings['sectionCopy']>;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  onSaveSettings: (override?: Partial<SiteSettings>) => Promise<boolean>;
  saving: boolean;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
}

export function AdminFooterSettingsPanel({ mode, draft, publishedState, sectionCopy, setDraft, onSaveSettings, saving, panelCls, subPanelCls, inputCls, mutedText }: AdminFooterSettingsPanelProps) {
  return (
    <>
      {mode === 'footer_content' && (
        <div className="space-y-5" data-testid="admin-footer-content-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Footer Content</h3><p className={`mt-1 text-xs ${mutedText}`}>Edit the Bangla and English footer tagline and copyright text. This page only controls footer text.</p></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {([['footerTaglineBn','Footer Tagline (Bangla)'],['footerTaglineEn','Footer Tagline (English)'],['footerCopyrightBn','Copyright Text (Bangla)'],['footerCopyrightEn','Copyright Text (English)']] as const).map(([key,label]) => <label key={key} className="block space-y-1.5 text-xs font-semibold"><span>{label}</span><input value={sectionCopy[key]} onChange={(event) => setDraft((prev) => ({...prev,sectionCopy:{...prev.sectionCopy,[key]:event.target.value}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`}/></label>)}
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({sectionCopy: {...publishedState.sectionCopy, footerTaglineBn: draft.sectionCopy?.footerTaglineBn, footerTaglineEn: draft.sectionCopy?.footerTaglineEn, footerCopyrightBn: draft.sectionCopy?.footerCopyrightBn, footerCopyrightEn: draft.sectionCopy?.footerCopyrightEn}})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Footer Content'}</button></div>
          </section>
        </div>
      )}

      {mode === 'developer_info' && (
        <div className="space-y-5" data-testid="admin-developer-information-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Developer Information</h3><p className={`mt-1 text-xs ${mutedText}`}>Add an optional developer credit to the public website footer. It stays hidden until enabled and saved.</p></div>
            <label className={`flex items-center justify-between gap-4 rounded-xl border p-3 ${subPanelCls}`}><span className="text-xs font-semibold">Show developer credit in public footer</span><input type="checkbox" checked={draft.developerInfo?.enabled === true} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:event.target.checked,name:prev.developerInfo?.name || '',...prev.developerInfo}}))} className="h-4 w-4 accent-orange-500" /></label>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold"><span>Developer / Company Name</span><input maxLength={100} value={draft.developerInfo?.name || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:event.target.value,role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="Name or company" /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Role / Credit Label</span><input maxLength={100} value={draft.developerInfo?.role || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:event.target.value,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="Website development" /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Description (Bangla)</span><textarea maxLength={240} rows={2} value={draft.developerInfo?.descriptionBn || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:event.target.value,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`w-full rounded-lg border p-3 ${inputCls}`} /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Description (English)</span><textarea maxLength={240} rows={2} value={draft.developerInfo?.descriptionEn || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:event.target.value,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:prev.developerInfo?.profileUrl}}))} className={`w-full rounded-lg border p-3 ${inputCls}`} /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Website URL</span><input type="url" maxLength={500} value={draft.developerInfo?.websiteUrl || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:event.target.value,profileUrl:prev.developerInfo?.profileUrl}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
              <label className="space-y-1.5 text-xs font-semibold"><span>Profile / Portfolio URL</span><input type="url" maxLength={500} value={draft.developerInfo?.profileUrl || ''} onChange={(event) => setDraft((prev) => ({...prev,developerInfo:{enabled:prev.developerInfo?.enabled ?? false,name:prev.developerInfo?.name || '',role:prev.developerInfo?.role,descriptionBn:prev.developerInfo?.descriptionBn,descriptionEn:prev.developerInfo?.descriptionEn,websiteUrl:prev.developerInfo?.websiteUrl,profileUrl:event.target.value}}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({developerInfo:draft.developerInfo})} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? 'Saving...' : 'Save Developer Information'}</button></div>
          </section>
        </div>
      )}

      {mode === 'footer_contact' && (
        <div className="space-y-5" data-testid="admin-footer-contact-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Footer Contact Information</h3><p className={`mt-1 text-xs ${mutedText}`}>Manage the phone hotline and support email displayed in the public website footer.</p></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block space-y-1.5 text-xs font-semibold"><span>Hotline / Phone</span><input value={draft.hotline || ''} onChange={(event) => setDraft((prev) => ({...prev,hotline:event.target.value}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="+880..." /></label>
              <label className="block space-y-1.5 text-xs font-semibold"><span>Support Email</span><input type="email" value={draft.supportEmail || ''} onChange={(event) => setDraft((prev) => ({...prev,supportEmail:event.target.value}))} className={`h-10 w-full rounded-lg border px-3 ${inputCls}`} placeholder="support@example.com" /></label>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({hotline:draft.hotline,supportEmail:draft.supportEmail})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Contact Information'}</button></div>
          </section>
        </div>
      )}

      {mode === 'footer_social' && (
        <div className="space-y-5" data-testid="admin-footer-social-settings">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-base font-extrabold">Footer Social Links</h3><p className={`text-xs mt-1 ${mutedText}`}>Add, edit, reorder and show or hide each official social profile independently.</p></div>
              <button type="button" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: [...(prev.socialLinks || []), { id: `social-${Date.now()}`, platform: 'facebook', label: 'Facebook', url: '', active: true }] }))} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2"><Plus className="w-4 h-4" /> Add Social Link</button>
            </div>
            {(draft.socialLinks || []).length === 0 && <p className={`text-xs ${mutedText}`}>No social profiles added. Use “Add Social Link” to add your official pages.</p>}
            <div className="space-y-3">
              {(draft.socialLinks || []).map((link, index) => (
                <div key={link.id} className={`grid grid-cols-1 md:grid-cols-[150px_1fr_2fr_auto_auto_auto] gap-3 items-end rounded-xl border p-3 ${subPanelCls}`}>
                  <label className="block text-xs font-semibold space-y-1"><span>Platform</span><select value={link.platform} onChange={(e) => {
                    const platform = e.target.value as NonNullable<SiteSettings['socialLinks']>[number]['platform'];
                    const label = ({ facebook: 'Facebook', youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', telegram: 'Telegram', x: 'X', threads: 'Threads', pinterest: 'Pinterest', vimeo: 'Vimeo', website: 'Website' } as const)[platform];
                    setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, platform, label } : item) }));
                  }} className={`w-full h-10 rounded-lg border px-2 ${inputCls}`}><option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="whatsapp">WhatsApp</option><option value="linkedin">LinkedIn</option><option value="telegram">Telegram</option><option value="x">X / Twitter</option><option value="threads">Threads</option><option value="pinterest">Pinterest</option><option value="vimeo">Vimeo</option><option value="website">Website</option></select></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Display Name</span><input value={link.label} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, label: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="Facebook" /></label>
                  <label className="block text-xs font-semibold space-y-1"><span>Profile URL</span><input type="url" value={link.url} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, url: e.target.value } : item) }))} className={`w-full h-10 rounded-lg border px-3 ${inputCls}`} placeholder="https://..." /></label>
                  <label className="flex items-center justify-center gap-2 text-xs font-semibold h-10 px-2"><input type="checkbox" checked={link.active} onChange={(e) => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).map((item) => item.id === link.id ? { ...item, active: e.target.checked } : item) }))} className="w-4 h-4 accent-emerald-500" /> Show</label>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Move ${link.label} up`} title="Move up" disabled={index === 0} onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; return { ...prev, socialLinks: items }; })} className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30"><ArrowUp className="w-4 h-4 mx-auto" /></button>
                    <button type="button" aria-label={`Move ${link.label} down`} title="Move down" disabled={index === (draft.socialLinks || []).length - 1} onClick={() => setDraft((prev) => { const items = [...(prev.socialLinks || [])]; [items[index], items[index + 1]] = [items[index + 1], items[index]]; return { ...prev, socialLinks: items }; })} className="h-9 w-8 rounded-lg hover:bg-white/10 disabled:opacity-30"><ArrowDown className="w-4 h-4 mx-auto" /></button>
                  </div>
                  <button type="button" aria-label={`Remove ${link.label || 'social link'}`} title="Remove link" onClick={() => setDraft((prev) => ({ ...prev, socialLinks: (prev.socialLinks || []).filter((item) => item.id !== link.id) }))} className="h-10 w-10 rounded-lg text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <div className={`rounded-xl border p-3 text-xs ${subPanelCls}`}><p className="font-bold mb-1">Publishing</p><p className={mutedText}>Only active links with a valid http/https address appear in the public footer.</p></div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({socialLinks:draft.socialLinks})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Social Links'}</button></div>
          </div>
        </div>
      )}
    </>
  );
}
