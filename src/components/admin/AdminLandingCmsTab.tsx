import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  Award,
  Footprints,
  LayoutTemplate,
  MessageSquareQuote,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SEED_SITE_SETTINGS } from '../../data/seedCatalog';
import type {
  AcademicTimelinePhase,
  AppView,
  FaqItem,
  FeatureIconKey,
  FooterConfig,
  FooterLinkItem,
  LandingFeatureCard,
  LandingHeroEntry,
  MeritShowcaseItem,
  SiteSettings,
  StorePromoSlide,
  TestimonialItem,
} from '../../types/lms';
import { ImagePickerField } from '../ImagePickerField';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminLandingCmsTabProps {
  cmsDraft: SiteSettings;
  setCmsDraft: Dispatch<SetStateAction<SiteSettings>>;
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  savingSettings: boolean;
  onNotify: (msg: string) => void;
}

type LandingSubTab = 'features' | 'heroes' | 'timelines-merit' | 'proof-faq' | 'footer';

const HERO_KEYS: Array<{
  key: keyof NonNullable<SiteSettings['landingHeroConfig']>;
  label: string;
}> = [
  { key: 'landing-hsc', label: 'HSC Program Landing' },
  { key: 'landing-ssc', label: 'SSC Program Landing' },
  { key: 'landing-class', label: 'Class 5–12 Landing' },
  { key: 'landing-english', label: 'English & IELTS Landing' },
  { key: 'landing-skills', label: 'Skills & Career Landing' },
  { key: 'landing-free', label: 'Free Demo & Hub Landing' },
  { key: 'landing-store', label: 'Book Store Landing' },
];

const TARGET_VIEWS: Array<{ value: AppView; label: string }> = [
  { value: 'landing-hsc', label: 'HSC Batches' },
  { value: 'landing-ssc', label: 'SSC Batches' },
  { value: 'landing-class', label: 'Class 5–12' },
  { value: 'landing-english', label: 'English & IELTS' },
  { value: 'landing-skills', label: 'Career & Skills' },
  { value: 'landing-free', label: 'Free Courses & Demo' },
  { value: 'landing-store', label: 'Book Store' },
  { value: 'live-classes', label: 'Live Classes' },
  { value: 'verify-cert', label: 'Verify Certificate' },
  { value: 'home', label: 'Homepage' },
];

export function AdminLandingCmsTab({
  cmsDraft,
  setCmsDraft,
  onSaveSettings,
  savingSettings,
}: AdminLandingCmsTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [subTab, setSubTab] = useState<LandingSubTab>('features');

  const featureCards: LandingFeatureCard[] =
    cmsDraft.landingFeatureCards || SEED_SITE_SETTINGS.landingFeatureCards || [];
  const heroConfig = cmsDraft.landingHeroConfig || SEED_SITE_SETTINGS.landingHeroConfig || {};
  const storeSlides: StorePromoSlide[] =
    cmsDraft.storePromoSlides || SEED_SITE_SETTINGS.storePromoSlides || [];
  const timelines = cmsDraft.academicTimelines ||
    SEED_SITE_SETTINGS.academicTimelines || { hsc: [], ssc: [] };
  const meritHeading = cmsDraft.landingMeritHeading ||
    SEED_SITE_SETTINGS.landingMeritHeading || {
      eyebrowBn: '',
      eyebrowEn: '',
      titleBn: '',
      titleEn: '',
    };
  const meritGallery: MeritShowcaseItem[] =
    cmsDraft.landingMeritGallery || SEED_SITE_SETTINGS.landingMeritGallery || [];
  const testimonials: TestimonialItem[] =
    cmsDraft.testimonials || SEED_SITE_SETTINGS.testimonials || [];
  const faqItems: FaqItem[] = cmsDraft.faqItems || SEED_SITE_SETTINGS.faqItems || [];
  const footerCfg: FooterConfig =
    cmsDraft.footerConfig || (SEED_SITE_SETTINGS.footerConfig as FooterConfig);
  const sectionCopy = {
    ...(SEED_SITE_SETTINGS.sectionCopy as NonNullable<SiteSettings['sectionCopy']>),
    ...(cmsDraft.sectionCopy || {}),
  };

  const updateFooterCfg = (patch: Partial<FooterConfig>) => {
    setCmsDraft((prev) => ({
      ...prev,
      footerConfig: {
        ...(prev.footerConfig || (SEED_SITE_SETTINGS.footerConfig as FooterConfig)),
        ...patch,
      },
    }));
  };

  const renderLinksEditor = (
    listKey: 'companyLinks' | 'othersLinks',
    title: string,
    links: FooterLinkItem[]
  ) => (
    <div className={`rounded-xl p-4 space-y-3 ${subPanelCls}`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-extrabold text-slate-900">{title}</h4>
        <button
          type="button"
          onClick={() =>
            updateFooterCfg({
              [listKey]: [
                ...links,
                {
                  id: `fl-${Date.now()}`,
                  labelBn: 'নতুন লিংক',
                  labelEn: 'New Link',
                  targetView: 'home',
                  active: true,
                },
              ],
            })
          }
          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Link</span>
        </button>
      </div>
      <div className="space-y-2">
        {links.map((lk, idx) => (
          <div
            key={lk.id}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-slate-200"
          >
            <input
              placeholder="Label (BN)"
              value={lk.labelBn}
              onChange={(e) => {
                const next = links.map((x, i) => (i === idx ? { ...x, labelBn: e.target.value } : x));
                updateFooterCfg({ [listKey]: next });
              }}
              className={`sm:col-span-3 h-8 px-2.5 rounded border ${inputCls}`}
            />
            <input
              placeholder="Label (EN)"
              value={lk.labelEn}
              onChange={(e) => {
                const next = links.map((x, i) => (i === idx ? { ...x, labelEn: e.target.value } : x));
                updateFooterCfg({ [listKey]: next });
              }}
              className={`sm:col-span-3 h-8 px-2.5 rounded border ${inputCls}`}
            />
            <select
              aria-label={`Target page for ${lk.labelEn}`}
              value={lk.targetView || ''}
              onChange={(e) => {
                const next = links.map((x, i) =>
                  i === idx
                    ? {
                        ...x,
                        targetView: e.target.value ? (e.target.value as AppView) : undefined,
                      }
                    : x
                );
                updateFooterCfg({ [listKey]: next });
              }}
              className={`sm:col-span-3 h-8 px-2 rounded border ${inputCls}`}
            >
              <option value="">External URL Only</option>
              {TARGET_VIEWS.map((tv) => (
                <option key={tv.value} value={tv.value}>
                  {tv.label}
                </option>
              ))}
            </select>
            <input
              placeholder="or https://..."
              value={lk.href || ''}
              onChange={(e) => {
                const next = links.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x));
                updateFooterCfg({ [listKey]: next });
              }}
              className={`sm:col-span-2 h-8 px-2 rounded border font-mono ${inputCls}`}
            />
            <div className="sm:col-span-1 flex items-center justify-end gap-1">
              <input
                type="checkbox"
                checked={lk.active}
                title="Visible"
                onChange={(e) => {
                  const next = links.map((x, i) =>
                    i === idx ? { ...x, active: e.target.checked } : x
                  );
                  updateFooterCfg({ [listKey]: next });
                }}
                className="accent-blue-600"
              />
              <button
                type="button"
                aria-label={`Remove link ${lk.labelEn}`}
                onClick={() =>
                  updateFooterCfg({ [listKey]: links.filter((_, i) => i !== idx) })
                }
                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5 text-xs" data-testid="admin-landing-cms-tab">
      {/* Sticky Top Action Bar */}
      <div className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'features' as const,
              label: '8 Course Features (সুবিধাসমূহ)',
              icon: <Sparkles className="w-3.5 h-3.5" />,
            },
            {
              id: 'heroes' as const,
              label: 'Landing Heroes & Store Promo',
              icon: <LayoutTemplate className="w-3.5 h-3.5" />,
            },
            {
              id: 'timelines-merit' as const,
              label: 'Roadmaps & Merit Gallery',
              icon: <Award className="w-3.5 h-3.5" />,
            },
            {
              id: 'proof-faq' as const,
              label: 'Testimonials, FAQ & Advisor',
              icon: <MessageSquareQuote className="w-3.5 h-3.5" />,
            },
            {
              id: 'footer' as const,
              label: 'Footer CRUD',
              icon: <Footprints className="w-3.5 h-3.5" />,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={savingSettings}
          data-testid="admin-save-landing-cms-btn"
          onClick={() => void onSaveSettings(cmsDraft)}
          className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{savingSettings ? 'Saving...' : 'Save All Landing & Footer'}</span>
        </button>
      </div>

      {/* SUB-TAB 1: 8 COURSE FEATURES */}
      {subTab === 'features' && (
        <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                ইংরেজি কোর্সের বিশেষ সুবিধাসমূহ ({featureCards.length})
              </h2>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Edit, reorder, add, or disable any feature card shown on HSC, SSC, Class, English, Skills &amp; Free program landing pages.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setCmsDraft({
                  ...cmsDraft,
                  landingFeatureCards: [
                    ...featureCards,
                    {
                      id: `lf-${Date.now()}`,
                      iconKey: 'sparkles',
                      colorTheme: 'blue',
                      titleBn: 'নতুন কোর্স সুবিধা',
                      titleEn: 'New Feature Highlight',
                      descBn: 'শিক্ষার্থীদের জন্য বিশেষ সাপোর্ট বিবরণ।',
                      descEn: 'Detailed learner benefit summary.',
                      active: true,
                    },
                  ],
                })
              }
              className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Feature Card</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {featureCards.map((fc, idx) => (
              <div key={fc.id} className={`rounded-xl p-4 space-y-2.5 ${subPanelCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-blue-700">Feature #{idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fc.active}
                        onChange={(e) => {
                          const next = featureCards.map((x) =>
                            x.id === fc.id ? { ...x, active: e.target.checked } : x
                          );
                          setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                        }}
                        className="accent-emerald-600"
                      />
                      <span>Active</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsDraft({
                          ...cmsDraft,
                          landingFeatureCards: featureCards.filter((x) => x.id !== fc.id),
                        })
                      }
                      aria-label={`Delete feature ${fc.titleEn}`}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label={`Icon for ${fc.titleEn}`}
                    value={fc.iconKey}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id ? { ...x, iconKey: e.target.value as FeatureIconKey } : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`h-8 px-2 rounded border ${inputCls}`}
                  >
                    {['radio', 'video', 'sparkles', 'book', 'file', 'message', 'trophy', 'users'].map(
                      (ic) => (
                        <option key={ic} value={ic}>
                          Icon: {ic}
                        </option>
                      )
                    )}
                  </select>
                  <select
                    aria-label={`Theme color for ${fc.titleEn}`}
                    value={fc.colorTheme}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id
                          ? { ...x, colorTheme: e.target.value as LandingFeatureCard['colorTheme'] }
                          : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`h-8 px-2 rounded border ${inputCls}`}
                  >
                    {['rose', 'blue', 'purple', 'amber', 'indigo', 'teal', 'orange', 'sky'].map(
                      (col) => (
                        <option key={col} value={col}>
                          Color: {col}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    placeholder="Title (BN)"
                    value={fc.titleBn}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id ? { ...x, titleBn: e.target.value } : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`h-8 px-2.5 rounded border font-semibold ${inputCls}`}
                  />
                  <input
                    placeholder="Title (EN)"
                    value={fc.titleEn}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id ? { ...x, titleEn: e.target.value } : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`h-8 px-2.5 rounded border font-semibold ${inputCls}`}
                  />
                  <textarea
                    rows={2}
                    placeholder="Description (BN)"
                    value={fc.descBn}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id ? { ...x, descBn: e.target.value } : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`p-2 rounded border ${inputCls}`}
                  />
                  <textarea
                    rows={2}
                    placeholder="Description (EN)"
                    value={fc.descEn}
                    onChange={(e) => {
                      const next = featureCards.map((x) =>
                        x.id === fc.id ? { ...x, descEn: e.target.value } : x
                      );
                      setCmsDraft({ ...cmsDraft, landingFeatureCards: next });
                    }}
                    className={`p-2 rounded border ${inputCls}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: LANDING HEROES & STORE SLIDES */}
      {subTab === 'heroes' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <h2 className="text-base font-extrabold text-slate-900">
              Program &amp; Store Landing Page Heroes
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {HERO_KEYS.map(({ key, label }) => {
                const entry: LandingHeroEntry = heroConfig[key] || {
                  badgeBn: '',
                  badgeEn: '',
                  titleBn: '',
                  titleEn: '',
                  subBn: '',
                  subEn: '',
                };
                const patchHero = (patch: Partial<LandingHeroEntry>) =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingHeroConfig: {
                      ...heroConfig,
                      [key]: { ...entry, ...patch },
                    },
                  });
                return (
                  <div key={key} className={`rounded-xl p-4 space-y-2 ${subPanelCls}`}>
                    <p className="font-extrabold text-blue-700">{label}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        placeholder="Badge (BN)"
                        value={entry.badgeBn}
                        onChange={(e) => patchHero({ badgeBn: e.target.value })}
                        className={`h-8 px-2.5 rounded border ${inputCls}`}
                      />
                      <input
                        placeholder="Badge (EN)"
                        value={entry.badgeEn}
                        onChange={(e) => patchHero({ badgeEn: e.target.value })}
                        className={`h-8 px-2.5 rounded border ${inputCls}`}
                      />
                      <input
                        placeholder="Title (BN)"
                        value={entry.titleBn}
                        onChange={(e) => patchHero({ titleBn: e.target.value })}
                        className={`h-8 px-2.5 rounded border font-semibold ${inputCls}`}
                      />
                      <input
                        placeholder="Title (EN)"
                        value={entry.titleEn}
                        onChange={(e) => patchHero({ titleEn: e.target.value })}
                        className={`h-8 px-2.5 rounded border font-semibold ${inputCls}`}
                      />
                      <input
                        placeholder="Subtitle (BN)"
                        value={entry.subBn}
                        onChange={(e) => patchHero({ subBn: e.target.value })}
                        className={`h-8 px-2.5 rounded border ${inputCls}`}
                      />
                      <input
                        placeholder="Subtitle (EN)"
                        value={entry.subEn}
                        onChange={(e) => patchHero({ subEn: e.target.value })}
                        className={`h-8 px-2.5 rounded border ${inputCls}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Book Store Promo Showcase Slides ({storeSlides.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCmsDraft({
                    ...cmsDraft,
                    storePromoSlides: [
                      ...storeSlides,
                      {
                        id: `sp-${Date.now()}`,
                        badgeBn: 'স্পেশাল বান্ডেল',
                        badgeEn: 'Special Offer',
                        titleBn: 'বোর্ড মাস্টারবুক ও গাইড',
                        titleEn: 'Board Masterbook Collection',
                        subtitleBn: 'সারা বাংলাদেশে ফ্রি হোম ডেলিভারি সুবিধা।',
                        subtitleEn: 'Nationwide delivery across Bangladesh.',
                        active: true,
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Slide</span>
              </button>
            </div>
            <div className="space-y-3">
              {storeSlides.map((sl, idx) => (
                <div key={sl.id} className={`rounded-xl p-3 space-y-2 ${subPanelCls}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">Slide #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 font-semibold">
                        <input
                          type="checkbox"
                          checked={sl.active}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              storePromoSlides: storeSlides.map((x) =>
                                x.id === sl.id ? { ...x, active: e.target.checked } : x
                              ),
                            })
                          }
                          className="accent-blue-600"
                        />
                        <span>Active</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setCmsDraft({
                            ...cmsDraft,
                            storePromoSlides: storeSlides.filter((x) => x.id !== sl.id),
                          })
                        }
                        className="p-1 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <input
                      placeholder="Badge (BN)"
                      value={sl.badgeBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, badgeBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Title (BN)"
                      value={sl.titleBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, titleBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Subtitle (BN)"
                      value={sl.subtitleBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, subtitleBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Badge (EN)"
                      value={sl.badgeEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, badgeEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Title (EN)"
                      value={sl.titleEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, titleEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Subtitle (EN)"
                      value={sl.subtitleEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          storePromoSlides: storeSlides.map((x) =>
                            x.id === sl.id ? { ...x, subtitleEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: TIMELINES & MERIT GALLERY */}
      {subTab === 'timelines-merit' && (
        <div className="space-y-6">
          {(['hsc', 'ssc'] as const).map((track) => {
            const phases: AcademicTimelinePhase[] = timelines[track] || [];
            return (
              <div key={track} className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
                <h2 className="text-base font-extrabold uppercase text-slate-900">
                  {track} Academic Roadmap Phases ({phases.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {phases.map((ph, idx) => (
                    <div key={ph.id} className={`rounded-xl p-3 space-y-2 ${subPanelCls}`}>
                      <p className="font-extrabold text-blue-700">Phase {idx + 1}</p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          placeholder="Month (BN)"
                          value={ph.monthLabelBn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, monthLabelBn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                        <input
                          placeholder="Month (EN)"
                          value={ph.monthLabelEn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, monthLabelEn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                        <input
                          placeholder="Title (BN)"
                          value={ph.titleBn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, titleBn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                        <input
                          placeholder="Title (EN)"
                          value={ph.titleEn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, titleEn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                        <input
                          placeholder="Subtitle (BN)"
                          value={ph.subtitleBn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, subtitleBn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                        <input
                          placeholder="Subtitle (EN)"
                          value={ph.subtitleEn}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              academicTimelines: {
                                ...timelines,
                                [track]: phases.map((x) =>
                                  x.id === ph.id ? { ...x, subtitleEn: e.target.value } : x
                                ),
                              },
                            })
                          }
                          className={`h-8 px-2 rounded border ${inputCls}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Merit Reception Heading &amp; Photo Gallery ({meritGallery.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingMeritGallery: [
                      ...meritGallery,
                      {
                        id: `merit-${Date.now()}`,
                        url: '/src/assets/images/smart_english_classroom_1795970288741.jpg',
                        captionBn: 'কৃতি শিক্ষার্থী সংবর্ধনা',
                        captionEn: 'Merit Award Ceremony',
                        active: true,
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Photo</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Eyebrow (BN)"
                value={meritHeading.eyebrowBn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingMeritHeading: { ...meritHeading, eyebrowBn: e.target.value },
                  })
                }
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Eyebrow (EN)"
                value={meritHeading.eyebrowEn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingMeritHeading: { ...meritHeading, eyebrowEn: e.target.value },
                  })
                }
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Main Title (BN)"
                value={meritHeading.titleBn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingMeritHeading: { ...meritHeading, titleBn: e.target.value },
                  })
                }
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Main Title (EN)"
                value={meritHeading.titleEn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    landingMeritHeading: { ...meritHeading, titleEn: e.target.value },
                  })
                }
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {meritGallery.map((mg) => (
                <div key={mg.id} className={`rounded-xl p-3 space-y-2 ${subPanelCls}`}>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={mg.active}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            landingMeritGallery: meritGallery.map((x) =>
                              x.id === mg.id ? { ...x, active: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-blue-600"
                      />
                      <span>Visible</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsDraft({
                          ...cmsDraft,
                          landingMeritGallery: meritGallery.filter((x) => x.id !== mg.id),
                        })
                      }
                      className="p-1 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Caption (BN)"
                      value={mg.captionBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          landingMeritGallery: meritGallery.map((x) =>
                            x.id === mg.id ? { ...x, captionBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Caption (EN)"
                      value={mg.captionEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          landingMeritGallery: meritGallery.map((x) =>
                            x.id === mg.id ? { ...x, captionEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                  </div>
                  <ImagePickerField
                    label="Gallery Image"
                    value={mg.url}
                    onChange={(url) =>
                      setCmsDraft({
                        ...cmsDraft,
                        landingMeritGallery: meritGallery.map((x) =>
                          x.id === mg.id ? { ...x, url } : x
                        ),
                      })
                    }
                    isDark={false}
                    folder="merit"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: TESTIMONIALS, FAQS & ADVISOR CTA */}
      {subTab === 'proof-faq' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <h2 className="text-base font-extrabold text-slate-900">
              Student Advisor Help Card (FAQ Side CTA)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Advisor Title (BN)"
                value={footerCfg.advisorTitleBn || ''}
                onChange={(e) => updateFooterCfg({ advisorTitleBn: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Advisor Title (EN)"
                value={footerCfg.advisorTitleEn || ''}
                onChange={(e) => updateFooterCfg({ advisorTitleEn: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Advisor Description (BN)"
                value={footerCfg.advisorDescBn || ''}
                onChange={(e) => updateFooterCfg({ advisorDescBn: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <input
                placeholder="Advisor Description (EN)"
                value={footerCfg.advisorDescEn || ''}
                onChange={(e) => updateFooterCfg({ advisorDescEn: e.target.value })}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Testimonials ({testimonials.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCmsDraft({
                    ...cmsDraft,
                    testimonials: [
                      ...testimonials,
                      {
                        id: `tm-${Date.now()}`,
                        nameBn: 'নতুন শিক্ষার্থী',
                        nameEn: 'New Student',
                        roleBn: 'HSC Batch',
                        roleEn: 'HSC Batch',
                        quoteBn: 'অসাধারণ ক্লাস এবং মেন্টর সাপোর্ট।',
                        quoteEn: 'Great live classes and mentor guidance.',
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Testimonial</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {testimonials.map((tm) => (
                <div key={tm.id} className={`rounded-xl p-3 space-y-2 ${subPanelCls}`}>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setCmsDraft({
                          ...cmsDraft,
                          testimonials: testimonials.filter((x) => x.id !== tm.id),
                        })
                      }
                      className="text-rose-600 text-[11px] font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Name (BN)"
                      value={tm.nameBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          testimonials: testimonials.map((x) =>
                            x.id === tm.id ? { ...x, nameBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Name (EN)"
                      value={tm.nameEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          testimonials: testimonials.map((x) =>
                            x.id === tm.id ? { ...x, nameEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Role / Score (BN)"
                      value={tm.roleBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          testimonials: testimonials.map((x) =>
                            x.id === tm.id ? { ...x, roleBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Role / Score (EN)"
                      value={tm.roleEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          testimonials: testimonials.map((x) =>
                            x.id === tm.id ? { ...x, roleEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2 rounded border ${inputCls}`}
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Quote (BN)"
                    value={tm.quoteBn}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        testimonials: testimonials.map((x) =>
                          x.id === tm.id ? { ...x, quoteBn: e.target.value } : x
                        ),
                      })
                    }
                    className={`w-full p-2 rounded border ${inputCls}`}
                  />
                  <textarea
                    rows={2}
                    placeholder="Quote (EN)"
                    value={tm.quoteEn}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        testimonials: testimonials.map((x) =>
                          x.id === tm.id ? { ...x, quoteEn: e.target.value } : x
                        ),
                      })
                    }
                    className={`w-full p-2 rounded border ${inputCls}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Frequently Asked Questions ({faqItems.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCmsDraft({
                    ...cmsDraft,
                    faqItems: [
                      ...faqItems,
                      {
                        id: `faq-${Date.now()}`,
                        questionBn: 'নতুন প্রশ্ন?',
                        questionEn: 'New Question?',
                        answerBn: 'উত্তর লিখুন...',
                        answerEn: 'Write answer...',
                        order: faqItems.length + 1,
                        active: true,
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add FAQ</span>
              </button>
            </div>
            <div className="space-y-3">
              {faqItems.map((fq) => (
                <div key={fq.id} className={`rounded-xl p-3 space-y-2 ${subPanelCls}`}>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={fq.active}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            faqItems: faqItems.map((x) =>
                              x.id === fq.id ? { ...x, active: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-blue-600"
                      />
                      <span>Active</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsDraft({
                          ...cmsDraft,
                          faqItems: faqItems.filter((x) => x.id !== fq.id),
                        })
                      }
                      className="text-rose-600 font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      placeholder="Question (BN)"
                      value={fq.questionBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          faqItems: faqItems.map((x) =>
                            x.id === fq.id ? { ...x, questionBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <input
                      placeholder="Question (EN)"
                      value={fq.questionEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          faqItems: faqItems.map((x) =>
                            x.id === fq.id ? { ...x, questionEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`h-8 px-2.5 rounded border ${inputCls}`}
                    />
                    <textarea
                      rows={2}
                      placeholder="Answer (BN)"
                      value={fq.answerBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          faqItems: faqItems.map((x) =>
                            x.id === fq.id ? { ...x, answerBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`p-2 rounded border ${inputCls}`}
                    />
                    <textarea
                      rows={2}
                      placeholder="Answer (EN)"
                      value={fq.answerEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          faqItems: faqItems.map((x) =>
                            x.id === fq.id ? { ...x, answerEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`p-2 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: FOOTER CRUD */}
      {subTab === 'footer' && (
        <div className={`rounded-2xl p-6 space-y-5 ${panelCls}`}>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Website &amp; Landing Pages Footer CRUD
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Customize Footer tagline, contact hotlines, partnership email, mobile app download buttons, navigation link columns, social URLs, and copyright notice across all pages.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">Hotline</label>
              <input
                value={cmsDraft.hotline}
                onChange={(e) => setCmsDraft({ ...cmsDraft, hotline: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Outside Bangladesh Phone</label>
              <input
                value={footerCfg.outsidePhone}
                onChange={(e) => updateFooterCfg({ outsidePhone: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Support Email</label>
              <input
                value={cmsDraft.supportEmail}
                onChange={(e) => setCmsDraft({ ...cmsDraft, supportEmail: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Partnership / Event Email</label>
              <input
                value={footerCfg.partnershipEmail}
                onChange={(e) => updateFooterCfg({ partnershipEmail: e.target.value })}
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Footer Tagline (BN)</label>
              <input
                value={sectionCopy.footerTaglineBn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    sectionCopy: { ...sectionCopy, footerTaglineBn: e.target.value },
                  })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Footer Tagline (EN)</label>
              <input
                value={sectionCopy.footerTaglineEn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    sectionCopy: { ...sectionCopy, footerTaglineEn: e.target.value },
                  })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Copyright Line (BN)</label>
              <input
                value={sectionCopy.footerCopyrightBn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    sectionCopy: { ...sectionCopy, footerCopyrightBn: e.target.value },
                  })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Copyright Line (EN)</label>
              <input
                value={sectionCopy.footerCopyrightEn}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    sectionCopy: { ...sectionCopy, footerCopyrightEn: e.target.value },
                  })
                }
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
          </div>

          {/* Mobile App Buttons & Socials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`rounded-xl p-4 space-y-2.5 ${subPanelCls}`}>
              <div className="flex items-center justify-between">
                <h4 className="font-extrabold text-slate-900">Mobile App Download Badges</h4>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={footerCfg.showAppButtons}
                    onChange={(e) => updateFooterCfg({ showAppButtons: e.target.checked })}
                    className="accent-blue-600"
                  />
                  <span>Show App Badges</span>
                </label>
              </div>
              <input
                placeholder="Google Play URL"
                value={footerCfg.playStoreUrl || ''}
                onChange={(e) => updateFooterCfg({ playStoreUrl: e.target.value })}
                className={`w-full h-8 px-2.5 rounded border font-mono ${inputCls}`}
              />
              <input
                placeholder="Apple App Store URL"
                value={footerCfg.appStoreUrl || ''}
                onChange={(e) => updateFooterCfg({ appStoreUrl: e.target.value })}
                className={`w-full h-8 px-2.5 rounded border font-mono ${inputCls}`}
              />
            </div>

            <div className={`rounded-xl p-4 space-y-2 ${subPanelCls}`}>
              <h4 className="font-extrabold text-slate-900">Social Media Links</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['facebook', 'youtube', 'instagram', 'linkedin', 'tiktok'] as const).map((net) => (
                  <input
                    key={net}
                    placeholder={`${net} URL`}
                    value={footerCfg.socialLinks?.[net] || ''}
                    onChange={(e) =>
                      updateFooterCfg({
                        socialLinks: {
                          ...(footerCfg.socialLinks || {}),
                          [net]: e.target.value,
                        },
                      })
                    }
                    className={`h-8 px-2.5 rounded border font-mono ${inputCls}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Column Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              placeholder="Col 1 Heading (BN)"
              value={footerCfg.companyTitleBn}
              onChange={(e) => updateFooterCfg({ companyTitleBn: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Col 1 Heading (EN)"
              value={footerCfg.companyTitleEn}
              onChange={(e) => updateFooterCfg({ companyTitleEn: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Col 2 Heading (BN)"
              value={footerCfg.othersTitleBn}
              onChange={(e) => updateFooterCfg({ othersTitleBn: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Col 2 Heading (EN)"
              value={footerCfg.othersTitleEn}
              onChange={(e) => updateFooterCfg({ othersTitleEn: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
          </div>

          {renderLinksEditor('companyLinks', 'Column 1 Links (Programs & Company)', footerCfg.companyLinks || [])}
          {renderLinksEditor('othersLinks', 'Column 2 Links (Resources & Info)', footerCfg.othersLinks || [])}
        </div>
      )}
    </div>
  );
}
