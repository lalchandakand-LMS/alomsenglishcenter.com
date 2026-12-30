import { useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';

type Campaign = { id: string; title: string; channel: 'sms' | 'email' | 'both'; audienceType: string; audienceFilter: string; subject: string; messageBody: string; status: string; scheduledAt: string; createdAt: string };
type Props = { lang: AppLanguage };
type RecipientPreview = { candidateCount: number; eligibleCount: number; excludedCount: number; eligibleByChannel: { sms: number; email: number }; excludedByReason: Record<string, number>; truncated: boolean; sendingEnabled: boolean };
const initial = { title: '', channel: 'sms' as 'sms' | 'email' | 'both', audienceType: 'all_students', audienceFilter: '', subject: '', messageBody: '', scheduledAt: '' };

export function CommunicationsWorkspace({ lang }: Props) {
  const bn = lang === 'bn';
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<RecipientPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const reload = async () => {
    setLoading(true); setError('');
    try { const data = await apiClient.getAdminCommunicationCampaigns(); setCampaigns(data.campaigns); }
    catch (e) { setError(e instanceof Error ? e.message : 'Campaigns could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);
  const previewRecipients = async () => {
    setPreviewBusy(true); setError(''); setPreview(null);
    try { setPreview(await apiClient.previewAdminCommunicationRecipients({ channel: form.channel, audienceType: form.audienceType, audienceFilter: form.audienceFilter })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Recipient preview failed.'); }
    finally { setPreviewBusy(false); }
  };
  const saveDraft = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiClient.createAdminCommunicationCampaign(form);
      setCampaigns((items) => [result.campaign, ...items]);
      setForm(initial);
      setNotice(bn ? 'ক্যাম্পেইন Draft হিসেবে সংরক্ষিত হয়েছে।' : 'Campaign saved as a draft.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Draft could not be saved.'); }
    finally { setBusy(false); }
  };
  const field = 'mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400';
  return <section className="space-y-5 rounded-3xl border border-orange-400/20 bg-slate-950/70 p-5 text-white shadow-xl sm:p-7">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-black uppercase tracking-[.2em] text-orange-300">AEC · Communications</p><h2 className="mt-1 text-2xl font-black">{bn ? 'SMS ও Email Campaign Center' : 'SMS & Email Campaign Center'}</h2><p className="mt-1 text-xs text-slate-400">{bn ? 'এক জায়গা থেকে SMS ও Email ক্যাম্পেইন তৈরি ও পরিচালনা করুন।' : 'Create and manage SMS and email campaigns in one place.'}</p></div>
      <button type="button" onClick={() => void reload()} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold">{bn ? 'রিফ্রেশ' : 'Refresh'}</button>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      {(['sms','email','both'] as const).map((channel) => <button key={channel} type="button" onClick={() => setForm((v) => ({ ...v, channel }))} className={form.channel === channel ? 'rounded-2xl border border-orange-400 bg-orange-500/15 p-4 text-left' : 'rounded-2xl border border-white/10 bg-white/5 p-4 text-left'}>
        <span className="text-sm font-black">{channel === 'sms' ? 'SMS' : channel === 'email' ? 'Email' : 'SMS + Email'}</span><span className="mt-1 block text-xs text-slate-400">{channel === 'sms' ? 'Bulk mobile messages' : channel === 'email' ? 'Branded email campaign' : 'Cross-channel campaign'}</span>
      </button>)}
    </div>
    {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
    <form onSubmit={saveDraft} className="grid gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-4 sm:grid-cols-2">
      <label className="text-xs font-bold sm:col-span-2">{bn ? 'ক্যাম্পেইনের নাম' : 'Campaign name'}<input required minLength={3} maxLength={160} className={field} value={form.title} onChange={(e) => setForm((v) => ({ ...v, title: e.target.value }))} /></label>
      <label className="text-xs font-bold">{bn ? 'প্রাপক নির্বাচন' : 'Audience'}<select className={field} value={form.audienceType} onChange={(e) => setForm((v) => ({ ...v, audienceType: e.target.value, audienceFilter: '' }))}><option value="all_students">All students</option><option value="course">By course</option><option value="batch">By batch</option><option value="branch">By branch</option><option value="selected">Selected students (UID list)</option></select></label>
      {form.audienceType !== 'all_students' && <label className="text-xs font-bold">{bn ? 'Filter ID / contact list' : 'Filter ID / contact list'}<input required className={field} value={form.audienceFilter} onChange={(e) => setForm((v) => ({ ...v, audienceFilter: e.target.value }))} placeholder={form.audienceType === 'selected' ? 'Student UID(s), comma-separated (max 100)' : 'Enter course, batch or branch ID'} /></label>}
      {form.channel !== 'sms' && <label className="text-xs font-bold sm:col-span-2">{bn ? 'Email Subject' : 'Email subject'}<input required maxLength={191} className={field} value={form.subject} onChange={(e) => setForm((v) => ({ ...v, subject: e.target.value }))} /></label>}
      <label className="text-xs font-bold sm:col-span-2">{bn ? 'Message' : 'Message'}<textarea required rows={5} maxLength={10000} className={field} value={form.messageBody} onChange={(e) => setForm((v) => ({ ...v, messageBody: e.target.value }))} placeholder={bn ? 'বাংলা অথবা ইংরেজিতে বার্তা লিখুন…' : 'Write your message in Bangla or English…'} /><span className="mt-1 block text-right text-[10px] text-slate-500">{form.messageBody.length}/10000</span></label>
      <label className="text-xs font-bold">{bn ? 'Schedule (optional)' : 'Schedule (optional)'}<input type="datetime-local" className={field} value={form.scheduledAt} onChange={(e) => setForm((v) => ({ ...v, scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))} /></label>
      <div className="flex flex-wrap items-end gap-2"><button type="button" disabled={previewBusy || (form.audienceType !== 'all_students' && !form.audienceFilter.trim())} onClick={() => void previewRecipients()} className="flex-1 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3 text-sm font-black text-cyan-100 disabled:opacity-50">{previewBusy ? (bn ? 'যাচাই হচ্ছে…' : 'Checking…') : (bn ? 'প্রাপক যাচাই' : 'Preview recipients')}</button><button disabled={busy} className="flex-1 rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-white disabled:opacity-50">{busy ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'Draft সংরক্ষণ করুন' : 'Save campaign draft')}</button></div>
      <p className="text-xs text-amber-200 sm:col-span-2">{bn ? 'Gateway API key ও Sender ID যুক্ত না হওয়া পর্যন্ত কোনো SMS/Email পাঠানো হবে না। এই পর্যায়ে শুধু Draft সংরক্ষণ হবে।' : 'No SMS or email is sent until a gateway/provider is configured. This phase only saves campaign drafts.'}</p>
    </form>
    {preview && <section aria-live="polite" className="space-y-3 rounded-2xl border border-cyan-300/20 bg-cyan-400/[.06] p-4"><h3 className="text-sm font-black">{bn ? 'প্রাপক যাচাইয়ের ফলাফল' : 'Recipient eligibility preview'}</h3><div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-xl bg-white/5 p-3"><strong className="block text-xl">{preview.candidateCount}</strong><span className="text-[10px] text-slate-400">{bn ? 'মোট প্রার্থী' : 'Candidates'}</span></div><div className="rounded-xl bg-emerald-400/10 p-3"><strong className="block text-xl text-emerald-200">{preview.eligibleCount}</strong><span className="text-[10px] text-slate-400">{bn ? 'যোগ্য' : 'Eligible'}</span></div><div className="rounded-xl bg-red-400/10 p-3"><strong className="block text-xl text-red-200">{preview.excludedCount}</strong><span className="text-[10px] text-slate-400">{bn ? 'বাদ' : 'Excluded'}</span></div></div><p className="text-xs text-slate-300">SMS: {preview.eligibleByChannel.sms} · Email: {preview.eligibleByChannel.email}</p>{Object.entries(preview.excludedByReason).length > 0 && <ul className="space-y-1 text-xs text-slate-400">{Object.entries(preview.excludedByReason).map(([reason,count]) => <li key={reason}>{reason.replaceAll('_',' ')}: {count}</li>)}</ul>}{preview.truncated && <p role="alert" className="text-xs text-amber-200">{bn ? '১০,০০০-এর বেশি প্রার্থী থাকায় ফলাফল আংশিক।' : 'Preview is partial because the audience exceeds 10,000 students.'}</p>}<p className="text-[11px] text-amber-200">{bn ? 'এটি শুধু যাচাই; কোনো বার্তা পাঠানো হয়নি।' : 'Preview only. No messages were sent.'}</p></section>}
    <div className="space-y-3"><h3 className="text-sm font-black">{bn ? 'ক্যাম্পেইন হিস্ট্রি' : 'Campaign history'}</h3>{loading ? <p className="text-sm text-slate-400">Loading…</p> : campaigns.length === 0 ? <p className="rounded-xl border border-white/10 p-4 text-sm text-slate-400">{bn ? 'এখনো কোনো ক্যাম্পেইন নেই।' : 'No campaigns yet.'}</p> : campaigns.map((campaign) => <article key={campaign.id} className="rounded-xl border border-white/10 bg-white/[.03] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{campaign.title}</strong><span className="rounded-full border border-amber-300/30 px-2 py-1 text-[10px] font-bold text-amber-200">{campaign.status}</span></div><p className="mt-1 text-xs text-slate-400">{campaign.channel.toUpperCase()} · {campaign.audienceType.replaceAll('_',' ')} · {new Date(campaign.createdAt).toLocaleString()}</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{campaign.messageBody}</p></article>)}</div>
  </section>;
}
