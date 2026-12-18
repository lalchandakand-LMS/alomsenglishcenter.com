import { useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';

type LandingPageSeo = { title?: string; description?: string; canonicalUrl?: string; ogImageUrl?: string; robots?: 'index, follow' | 'noindex, nofollow'; targetQueries?: string };
type CategorySeo = { id: string; slug: string; nameBn: string; nameEn: string; active: boolean; seoTitle: string; seoDescription: string; seoImageUrl: string; seoRobots: 'index, follow' | 'noindex, nofollow' };
type SeoState = { siteTitle: string; metaDescription: string; metaKeywords: string; canonicalUrl: string; ogImageUrl: string; landingPageSeo: Record<string, LandingPageSeo>; categories: CategorySeo[] };
type Campaign = { id: string; title: string; platform: string; objective: string; content: string; startDate: string; endDate: string; requestedBudgetBdt: number; approvedBudgetBdt: number; status: string; adminNote: string; createdBy: string; createdByEmail: string; updatedAt: string };
type Props = { mode: 'admin' | 'employee'; lang: AppLanguage; permissions?: string[] };
const emptySeo: SeoState = { siteTitle: '', metaDescription: '', metaKeywords: '', canonicalUrl: '', ogImageUrl: '', landingPageSeo: {}, categories: [] };
const landingPages = [
  { key: 'landing-class', en: 'Class Landing Page', bn: 'ক্লাস ল্যান্ডিং পেজ' },
  { key: 'landing-ssc', en: 'SSC Landing Page', bn: 'এসএসসি ল্যান্ডিং পেজ' },
  { key: 'landing-hsc', en: 'HSC Landing Page', bn: 'এইচএসসি ল্যান্ডিং পেজ' },
  { key: 'landing-english', en: 'English Learning Page', bn: 'ইংরেজি শেখার পেজ' },
  { key: 'landing-skills', en: 'Skills Landing Page', bn: 'স্কিলস ল্যান্ডিং পেজ' },
  { key: 'landing-free', en: 'Free Learning Page', bn: 'ফ্রি লার্নিং পেজ' },
  { key: 'landing-store', en: 'Book Store Page', bn: 'বুক স্টোর পেজ' },
  { key: 'landing-teachers', en: 'Teachers Page', bn: 'শিক্ষক মণ্ডলী পেজ' },
] as const;

export function MarketingWorkspace({ mode, lang, permissions = [] }: Props) {
  const bn = lang === 'bn';
  const isAdmin = mode === 'admin';
  const canSeo = isAdmin || permissions.includes('seo.manage');
  const canPromote = isAdmin || permissions.includes('marketing.promote');
  const [seo, setSeo] = useState<SeoState>(emptySeo);
  const [activeLandingPage, setActiveLandingPage] = useState<string>(landingPages[0].key);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [tab, setTab] = useState<'seo' | 'promotion'>(canSeo ? 'seo' : 'promotion');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ title: '', platform: 'facebook', objective: '', content: '', startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10), requestedBudgetBdt: '0' });
  const [approvalBudgets, setApprovalBudgets] = useState<Record<string, string>>({});
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const reload = async () => {
    setLoading(true); setError('');
    try {
      if (isAdmin) {
        const data = await apiClient.getAdminMarketing();
        setSeo(data.seo); setActiveCategory(data.seo.categories?.[0]?.id || ''); setCampaigns(data.campaigns);
      } else {
        const tasks: Promise<void>[] = [];
        if (canSeo) tasks.push(apiClient.getEmployeeMarketing().then((data) => { setSeo(data.seo); setActiveCategory(data.seo.categories?.[0]?.id || ''); setCampaigns(data.campaigns); }));
        else if (canPromote) tasks.push(apiClient.getEmployeeMarketingCampaigns().then((data) => setCampaigns(data.campaigns)));
        await Promise.all(tasks);
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Marketing workspace could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, [mode, permissions.join('|')]);
  const saveSeo = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = isAdmin ? await apiClient.saveAdminMarketingSeo(seo) : await apiClient.saveEmployeeMarketingSeo({ categories: seo.categories });
      setSeo(result.seo); setNotice(bn ? 'SEO পরিবর্তন সংরক্ষণ হয়েছে।' : 'SEO settings saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'SEO settings could not be saved.'); }
    finally { setBusy(false); }
  };
  const createCampaign = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { ...form, requestedBudgetBdt: Number(form.requestedBudgetBdt), submitForApproval: true };
      if (!isAdmin && editingCampaignId) {
        const result = await apiClient.updateEmployeeMarketingCampaign(editingCampaignId, { ...payload, status: 'pending_approval' });
        setCampaigns((current) => current.map((item) => item.id === editingCampaignId ? result.campaign : item));
        setEditingCampaignId(null);
        setNotice(bn ? 'ক্যাম্পেইন আপডেট করে Admin-এর অনুমোদনের জন্য পাঠানো হয়েছে।' : 'Campaign updated and resubmitted for Admin approval.');
      } else {
        const result = isAdmin
          ? await apiClient.createAdminMarketingCampaign(payload)
          : await apiClient.createEmployeeMarketingCampaign(payload);
        setCampaigns((current) => [result.campaign, ...current]);
        setNotice(bn ? (isAdmin ? 'ক্যাম্পেইন তৈরি হয়েছে।' : 'ক্যাম্পেইন Admin-এর অনুমোদনের জন্য পাঠানো হয়েছে।') : (isAdmin ? 'Campaign created.' : 'Campaign submitted for Admin approval.'));
      }
      setForm({ title: '', platform: 'facebook', objective: '', content: '', startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10), requestedBudgetBdt: '0' });
    } catch (err) { setError(err instanceof Error ? err.message : 'Campaign could not be saved.'); }
    finally { setBusy(false); }
  };
  const editCampaign = (campaign: Campaign) => {
    setEditingCampaignId(campaign.id);
    setForm({
      title: campaign.title,
      platform: campaign.platform,
      objective: campaign.objective,
      content: campaign.content,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      requestedBudgetBdt: String(campaign.requestedBudgetBdt),
    });
    setTab('promotion');
    setNotice(bn ? 'খসড়া ক্যাম্পেইন সম্পাদনা করুন। পুনরায় পাঠালে Admin অনুমোদন প্রয়োজন হবে।' : 'Edit this campaign draft. Resubmitting will require Admin approval.');
  };
  const cancelCampaignEdit = () => {
    setEditingCampaignId(null);
    setForm({ title: '', platform: 'facebook', objective: '', content: '', startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10), requestedBudgetBdt: '0' });
  };
  const reviewCampaign = async (campaign: Campaign, status: 'approved' | 'rejected' | 'completed') => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiClient.updateAdminMarketingCampaign(campaign.id, { status, approvedBudgetBdt: Number(approvalBudgets[campaign.id] ?? campaign.requestedBudgetBdt), adminNote: campaign.adminNote || '' });
      setCampaigns((current) => current.map((item) => item.id === campaign.id ? result.campaign : item));
      setNotice(bn ? 'ক্যাম্পেইনের অবস্থা আপডেট হয়েছে।' : 'Campaign status updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Campaign could not be updated.'); }
    finally { setBusy(false); }
  };
  return <section className="space-y-5 rounded-3xl border border-orange-400/20 bg-slate-950/70 p-5 text-white shadow-xl sm:p-7">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-black uppercase tracking-[.2em] text-orange-300">AEC · Marketing</p><h2 className="mt-1 text-2xl font-black">{bn ? 'SEO ও Promotional Management' : 'SEO & Promotional Management'}</h2><p className="mt-1 text-xs text-slate-400">{bn ? 'ওয়েবসাইটের SEO, প্রচারণার পরিকল্পনা এবং Admin অনুমোদন।' : 'Website SEO, campaign planning and Admin approval.'}</p></div>
      <button type="button" onClick={() => void reload()} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold">{bn ? 'রিফ্রেশ' : 'Refresh'}</button>
    </header>
    <div className="flex flex-wrap gap-2">
      {canSeo && <button type="button" onClick={() => setTab('seo')} className={tab === 'seo' ? 'rounded-xl bg-orange-500 px-4 py-2 text-xs font-black' : 'rounded-xl border border-white/15 px-4 py-2 text-xs font-bold'}>SEO</button>}
      {canPromote && <button type="button" onClick={() => setTab('promotion')} className={tab === 'promotion' ? 'rounded-xl bg-orange-500 px-4 py-2 text-xs font-black' : 'rounded-xl border border-white/15 px-4 py-2 text-xs font-bold'}>{bn ? 'প্রমোশন ও ক্যাম্পেইন' : 'Promotion & Campaigns'}</button>}
    </div>
    {loading && <p className="text-sm text-slate-400">{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
    {!loading && tab === 'seo' && canSeo && <form onSubmit={saveSeo} className="grid gap-3 sm:grid-cols-2">
      {isAdmin && <>
      <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'Website SEO Title' : 'Website SEO Title'}<input maxLength={120} value={seo.siteTitle} onChange={(e) => setSeo((v) => ({ ...v, siteTitle: e.target.value }))} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" /></label>
      <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'Meta Description' : 'Meta Description'}<textarea maxLength={320} rows={3} value={seo.metaDescription} onChange={(e) => setSeo((v) => ({ ...v, metaDescription: e.target.value }))} className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm" /></label>
      <label className="grid gap-1 text-xs font-bold sm:col-span-2">Meta Keywords<input maxLength={500} value={seo.metaKeywords} onChange={(e) => setSeo((v) => ({ ...v, metaKeywords: e.target.value }))} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" /></label>
      <label className="grid gap-1 text-xs font-bold">Canonical URL<input maxLength={2048} type="url" value={seo.canonicalUrl} onChange={(e) => setSeo((v) => ({ ...v, canonicalUrl: e.target.value }))} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" /></label>
      <label className="grid gap-1 text-xs font-bold">Social sharing image URL<input maxLength={2048} value={seo.ogImageUrl} onChange={(e) => setSeo((v) => ({ ...v, ogImageUrl: e.target.value }))} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" /></label>
      <div className="space-y-4 rounded-2xl border border-orange-400/25 bg-orange-500/5 p-4 sm:col-span-2">
        <div>
          <h3 className="text-sm font-black">{bn ? 'প্রতিটি Landing Page-এর SEO' : 'Landing-page specific SEO'}</h3>
          <p className="mt-1 text-xs text-slate-400">{bn ? 'প্রতিটি পেজের title, description, canonical, social image, robots ও target keywords আলাদাভাবে নিয়ন্ত্রণ করুন।' : 'Manage title, description, canonical URL, social image, robots and target keywords separately for each page.'}</p>
        </div>
        <label className="grid gap-1 text-xs font-bold">{bn ? 'পেজ নির্বাচন করুন' : 'Select landing page'}
          <select value={activeLandingPage} onChange={(e) => setActiveLandingPage(e.target.value)} className="h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm">
            {landingPages.map((page) => <option key={page.key} value={page.key}>{bn ? page.bn : page.en}</option>)}
          </select>
        </label>
        {(() => {
          const pageSeo = seo.landingPageSeo[activeLandingPage] || {};
          const updatePageSeo = (patch: Partial<LandingPageSeo>) => setSeo((current) => ({
            ...current,
            landingPageSeo: {
              ...current.landingPageSeo,
              [activeLandingPage]: { ...(current.landingPageSeo[activeLandingPage] || {}), ...patch },
            },
          }));
          return <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'পেজ SEO Title' : 'Page SEO title'}
              <input maxLength={120} value={pageSeo.title || ''} onChange={(e) => updatePageSeo({ title: e.target.value })} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'Meta Description' : 'Meta description'}
              <textarea maxLength={320} rows={3} value={pageSeo.description || ''} onChange={(e) => updatePageSeo({ description: e.target.value })} className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold">{bn ? 'Canonical URL (নিজস্ব ডোমেইন)' : 'Canonical URL (site domain only)'}
              <input maxLength={2048} type="url" value={pageSeo.canonicalUrl || ''} onChange={(e) => updatePageSeo({ canonicalUrl: e.target.value })} placeholder="https://alomsenglishcenter.com/..." className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold">{bn ? 'Social Sharing Image URL' : 'Social sharing image URL'}
              <input maxLength={2048} value={pageSeo.ogImageUrl || ''} onChange={(e) => updatePageSeo({ ogImageUrl: e.target.value })} placeholder="/uploads/landing-page.jpg" className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold">{bn ? 'Search engine visibility' : 'Search engine visibility'}
              <select value={pageSeo.robots || 'index, follow'} onChange={(e) => updatePageSeo({ robots: e.target.value as LandingPageSeo['robots'] })} className="h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm">
                <option value="index, follow">Index, follow</option>
                <option value="noindex, nofollow">Noindex, nofollow</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'Target Keywords / Search Queries' : 'Target keywords / search queries'}
              <textarea maxLength={500} rows={2} value={pageSeo.targetQueries || ''} onChange={(e) => updatePageSeo({ targetQueries: e.target.value })} placeholder={bn ? 'কমা দিয়ে আলাদা করুন' : 'Separate keywords with commas'} className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm" />
            </label>
          </div>;
        })()}
      </div>
      </>}
      {!isAdmin && <div className="space-y-4 rounded-2xl border border-cyan-400/25 bg-cyan-500/5 p-4 sm:col-span-2">
        <div>
          <h3 className="text-sm font-black">{bn ? 'কোর্স ক্যাটাগরি SEO' : 'Course category SEO'}</h3>
          <p className="mt-1 text-xs text-slate-400">{bn ? 'আপনার SEO permission অনুযায়ী ক্যাটাগরির title, description, social image ও Google indexing নিয়ন্ত্রণ করুন। ক্যাটাগরির নাম, কোর্স বা ওয়েবসাইটের অন্য সেটিংস এখানে পরিবর্তন করা যাবে না।' : 'Use your SEO permission to manage category titles, descriptions, social images and Google indexing. Category names, courses and other website settings are not editable here.'}</p>
        </div>
        {seo.categories.length === 0 ? <p className="rounded-xl border border-dashed border-white/15 p-4 text-xs text-slate-400">{bn ? 'কোনো ক্যাটাগরি পাওয়া যায়নি।' : 'No course categories are available.'}</p> : (() => {
          const category = seo.categories.find((item) => item.id === activeCategory) || seo.categories[0];
          const updateCategory = (patch: Partial<CategorySeo>) => setSeo((current) => ({
            ...current,
            categories: current.categories.map((item) => item.id === category.id ? { ...item, ...patch } : item),
          }));
          return <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'ক্যাটাগরি নির্বাচন করুন' : 'Select category'}
              <select value={category.id} onChange={(e) => setActiveCategory(e.target.value)} className="h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm">
                {seo.categories.map((item) => <option key={item.id} value={item.id}>{item.nameBn || item.nameEn}{item.active ? '' : (bn ? ' (লুকানো)' : ' (Hidden)')}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'ক্যাটাগরি SEO Title' : 'Category SEO title'}
              <input maxLength={120} value={category.seoTitle} onChange={(e) => updateCategory({ seoTitle: e.target.value })} placeholder={category.nameEn + ' Courses'} className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'SEO Description' : 'SEO description'}
              <textarea maxLength={320} rows={3} value={category.seoDescription} onChange={(e) => updateCategory({ seoDescription: e.target.value })} placeholder={bn ? 'ক্যাটাগরির কোর্স সম্পর্কে সংক্ষিপ্ত বিবরণ' : 'Short description of the category courses'} className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm" />
              <span className="text-right text-[10px] text-slate-400">{category.seoDescription.length}/320</span>
            </label>
            <label className="grid gap-1 text-xs font-bold">{bn ? 'Social Share Image URL' : 'Social sharing image URL'}
              <input maxLength={2048} value={category.seoImageUrl} onChange={(e) => updateCategory({ seoImageUrl: e.target.value })} placeholder="/uploads/category-share.jpg" className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm" />
            </label>
            <label className="grid gap-1 text-xs font-bold">{bn ? 'Google indexing' : 'Google indexing'}
              <select value={category.seoRobots} onChange={(e) => updateCategory({ seoRobots: e.target.value as CategorySeo['seoRobots'] })} className="h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm">
                <option value="index, follow">Index, follow</option>
                <option value="noindex, nofollow">Noindex, nofollow</option>
              </select>
            </label>
          </div>;
        })()}
      </div>}
      <button disabled={busy} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3 text-sm font-black sm:col-span-2 disabled:opacity-50">{busy ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'SEO সংরক্ষণ করুন' : 'Save SEO')}</button>
      <p className="text-[11px] text-slate-400 sm:col-span-2">{!isAdmin ? (bn ? 'শুধু কোর্স ক্যাটাগরির SEO metadata পরিবর্তন করা যাবে। Website SEO, Landing Page ও Admin settings এখানে পরিবর্তন করা যাবে না।' : 'Only course category SEO metadata is editable here. Website SEO, landing-page SEO and Admin settings cannot be changed here.') : (bn ? 'শুধু public SEO metadata পরিবর্তন করা যাবে। Analytics token, system settings ও Admin security settings এই workspace থেকে উন্মুক্ত নয়।' : 'Only public SEO metadata is editable here. Analytics tokens, system settings and Admin security settings are not exposed.')}</p>
    </form>}
    {!loading && tab === 'promotion' && canPromote && <div className="space-y-5">
      <form onSubmit={createCampaign} className="grid gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/5 p-4 sm:grid-cols-2">
        <h3 className="text-sm font-black sm:col-span-2">{editingCampaignId ? (bn ? 'ক্যাম্পেইন সম্পাদনা' : 'Edit campaign') : (bn ? 'নতুন Promotional Campaign' : 'New promotional campaign')}</h3>
        <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'ক্যাম্পেইনের নাম' : 'Campaign title'}<input required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm((v) => ({ ...v, title: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-white/5 px-3 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold">Platform<select value={form.platform} onChange={(e) => setForm((v) => ({ ...v, platform: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-slate-900 px-3 text-sm"><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="google">Google</option><option value="website">Website</option><option value="youtube">YouTube</option><option value="other">Other</option></select></label>
        <label className="grid gap-1 text-xs font-bold">{bn ? 'প্রস্তাবিত বাজেট (৳)' : 'Proposed budget (BDT)'}<input type="number" min="0" max="100000000" value={form.requestedBudgetBdt} onChange={(e) => setForm((v) => ({ ...v, requestedBudgetBdt: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-white/5 px-3 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold">{bn ? 'শুরুর তারিখ' : 'Start date'}<input required type="date" value={form.startDate} onChange={(e) => setForm((v) => ({ ...v, startDate: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-white/5 px-3 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold">{bn ? 'শেষের তারিখ' : 'End date'}<input required type="date" value={form.endDate} onChange={(e) => setForm((v) => ({ ...v, endDate: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-white/5 px-3 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'লক্ষ্য ও উদ্দেশ্য' : 'Objective'}<input maxLength={500} value={form.objective} onChange={(e) => setForm((v) => ({ ...v, objective: e.target.value }))} className="h-10 rounded-lg border border-white/15 bg-white/5 px-3 text-sm" /></label>
        <label className="grid gap-1 text-xs font-bold sm:col-span-2">{bn ? 'পোস্ট/বিজ্ঞাপনের কনটেন্ট খসড়া' : 'Promotional content draft'}<textarea rows={4} maxLength={10000} value={form.content} onChange={(e) => setForm((v) => ({ ...v, content: e.target.value }))} className="rounded-lg border border-white/15 bg-white/5 p-3 text-sm" /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={busy} className="flex-1 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3 text-sm font-black disabled:opacity-50">{bn ? (editingCampaignId ? 'আপডেট করে অনুমোদনে পাঠান' : (isAdmin ? 'ক্যাম্পেইন তৈরি করুন' : 'Admin অনুমোদনের জন্য পাঠান')) : (editingCampaignId ? 'Update & submit for approval' : (isAdmin ? 'Create campaign' : 'Submit for Admin approval'))}</button>{editingCampaignId && <button type="button" disabled={busy} onClick={cancelCampaignEdit} className="rounded-xl border border-white/20 px-4 py-3 text-sm font-bold">{bn ? 'বাতিল' : 'Cancel'}</button>}</div>
      </form>
      <div className="space-y-3"><h3 className="text-sm font-black">{bn ? 'ক্যাম্পেইন তালিকা' : 'Campaign register'}</h3>
        {campaigns.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-slate-400">{bn ? 'এখনো কোনো ক্যাম্পেইন নেই।' : 'No campaigns yet.'}</p>}
        {campaigns.map((campaign) => <article key={campaign.id} className="space-y-3 rounded-2xl border border-white/10 bg-white/[.03] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-black">{campaign.title}</h4><p className="mt-1 text-xs text-slate-400">{campaign.platform} · {campaign.startDate} → {campaign.endDate} · {campaign.createdByEmail}</p></div><span className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-bold text-orange-200">{campaign.status}</span></div>
          <p className="whitespace-pre-wrap text-sm text-slate-300">{campaign.objective}</p>
          {campaign.content && <p className="whitespace-pre-wrap rounded-xl bg-black/20 p-3 text-xs text-slate-300">{campaign.content}</p>}
          <p className="text-xs text-slate-400">{bn ? 'প্রস্তাবিত বাজেট' : 'Requested'}: ৳{campaign.requestedBudgetBdt.toLocaleString()} · {bn ? 'অনুমোদিত বাজেট' : 'Approved'}: ৳{campaign.approvedBudgetBdt.toLocaleString()}</p>
          {!isAdmin && (campaign.status === 'draft' || campaign.status === 'rejected') && <button type="button" disabled={busy} onClick={() => editCampaign(campaign)} className="rounded-lg border border-orange-300/30 px-3 py-2 text-xs font-bold text-orange-200 disabled:opacity-50">{bn ? 'সম্পাদনা করুন' : 'Edit draft'}</button>}
          {isAdmin && campaign.status === 'pending_approval' && <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-xs font-bold">{bn ? 'অনুমোদিত বাজেট (৳)' : 'Approved budget (BDT)'}<input type="number" min="0" max={campaign.requestedBudgetBdt} value={approvalBudgets[campaign.id] ?? String(campaign.requestedBudgetBdt)} onChange={(e) => setApprovalBudgets((v) => ({ ...v, [campaign.id]: e.target.value }))} className="h-9 w-40 rounded-lg border border-white/15 bg-white/5 px-2" /></label><button type="button" disabled={busy} onClick={() => void reviewCampaign(campaign, 'approved')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black disabled:opacity-50">{bn ? 'অনুমোদন' : 'Approve'}</button><button type="button" disabled={busy} onClick={() => void reviewCampaign(campaign, 'rejected')} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-black disabled:opacity-50">{bn ? 'প্রত্যাখ্যান' : 'Reject'}</button></div>}
          {isAdmin && campaign.status === 'approved' && <button type="button" disabled={busy} onClick={() => void reviewCampaign(campaign, 'completed')} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold disabled:opacity-50">{bn ? 'সম্পন্ন হিসেবে চিহ্নিত' : 'Mark completed'}</button>}
          {campaign.adminNote && <p className="text-xs text-amber-200">{bn ? 'Admin নোট' : 'Admin note'}: {campaign.adminNote}</p>}
        </article>)}
      </div>
      <p className="text-[11px] text-slate-400">{bn ? 'ক্যাম্পেইন পরিকল্পনা ও অনুমোদন এই সিস্টেমে থাকবে। Facebook/Google-এ স্বয়ংক্রিয় পোস্ট বা বিজ্ঞাপন খরচ এখনো সংযুক্ত নয়; অনুমোদন ছাড়া কোনো খরচ হবে না।' : 'This workspace plans and approves campaigns. Automatic Facebook/Google publishing and ad spending are not connected; no spend occurs without Admin approval.'}</p>
    </div>}
  </section>;
}
