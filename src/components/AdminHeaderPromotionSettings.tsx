import type { Dispatch, SetStateAction } from 'react';
import { Save } from 'lucide-react';
import type { SiteSettings } from '../types/lms';

interface AdminHeaderPromotionSettingsProps {
  mode: 'announcement' | 'cta';
  draft: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  onSaveSettings: (override?: Partial<SiteSettings>) => Promise<boolean>;
  saving: boolean;
  panelCls: string;
  subPanelCls: string;
  inputCls: string;
  mutedText: string;
}

export function AdminHeaderPromotionSettings({ mode, draft, setDraft, onSaveSettings, saving, panelCls, subPanelCls, inputCls, mutedText }: AdminHeaderPromotionSettingsProps) {
  return (
    <>
      {mode === 'announcement' && (
        <div className="space-y-5" data-testid="admin-header-announcement-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Header Announcement Strip</h3><p className={`mt-1 text-xs ${mutedText}`}>Manage the single promotional strip displayed at the top of the public website header.</p></div>
                        <div className={`rounded-xl p-4 border space-y-3 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Top Promotional Strip</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.announcementActive}
                    onChange={(e) => setDraft({ ...draft, announcementActive: e.target.checked })}
                    className="w-4 h-4 accent-orange-500"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Banner Text (EN)</label>
                  <input
                    value={draft.announcementText}
                    onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Banner Text (BN)</label>
                  <input
                    value={draft.announcementTextBn || ''}
                    onChange={(e) => setDraft({ ...draft, announcementTextBn: e.target.value })}
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Featured Promo Code</label>
                  <input
                    value={draft.featuredCouponCode || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, featuredCouponCode: e.target.value.toUpperCase() })
                    }
                    className={`w-full h-9 px-3 rounded-lg border font-mono uppercase ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Banner CTA (EN / BN)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={draft.announcementCta}
                      onChange={(e) => setDraft({ ...draft, announcementCta: e.target.value })}
                      className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                    />
                    <input
                      value={draft.announcementCtaBn || ''}
                      onChange={(e) => setDraft({ ...draft, announcementCtaBn: e.target.value })}
                      className={`h-9 px-2.5 rounded-lg border ${inputCls}`}
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({announcementText:draft.announcementText,announcementTextBn:draft.announcementTextBn,announcementCta:draft.announcementCta,announcementCtaBn:draft.announcementCtaBn,announcementActive:draft.announcementActive,featuredCouponCode:draft.featuredCouponCode})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Header Announcement'}</button></div>
          </section>
        </div>
      )}

      {mode === 'cta' && (
        <div className="space-y-5" data-testid="admin-header-cta-settings">
          <section className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div><h3 className="text-base font-extrabold">Header Quick Enroll Button</h3><p className={`mt-1 text-xs ${mutedText}`}>Control the floating quick-enrollment button and its Bangla/English labels.</p></div>
                        <div className={`rounded-xl p-4 border space-y-3 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Floating Quick-Enroll CTA</span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.floatingEnrollActive !== false}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollActive: e.target.checked })}
                    className="w-4 h-4 accent-orange-500"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Floating Button Label (EN)</label>
                  <input
                    value={draft.floatingEnrollEn || ''}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollEn: e.target.value })}
                    placeholder="Quick Enroll"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Floating Button Label (BN)</label>
                  <input
                    value={draft.floatingEnrollBn || ''}
                    onChange={(e) => setDraft({ ...draft, floatingEnrollBn: e.target.value })}
                    placeholder="দ্রুত ভর্তি হোন"
                    className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end"><button type="button" disabled={saving} onClick={() => void onSaveSettings({floatingEnrollBn:draft.floatingEnrollBn,floatingEnrollEn:draft.floatingEnrollEn,floatingEnrollActive:draft.floatingEnrollActive})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Quick Enroll Button'}</button></div>
          </section>
        </div>
      )}
    </>
  );
}
