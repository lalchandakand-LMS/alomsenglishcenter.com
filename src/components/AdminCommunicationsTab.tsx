import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/apiClient';
import { AdminModuleDashboard } from './AdminModuleDashboard';

type Channel = 'sms' | 'email' | 'both';
type Audience = 'all_students' | 'course' | 'batch' | 'branch' | 'selected';
type Campaign = {
  id: string; title: string; channel: Channel; audienceType: Audience; audienceFilter: string;
  subject: string; messageBody: string; status: string; scheduledAt: string;
  createdBy: string; createdAt: string; updatedAt: string;
};

export function AdminCommunicationsTab({ lang = 'en', isDark = true }: { lang?: 'bn' | 'en'; isDark?: boolean }) {
  const bn = lang === 'bn';
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [form, setForm] = useState({
    title: '', channel: 'both' as Channel, audienceType: 'all_students' as Audience,
    audienceFilter: '', subject: '', messageBody: '', htmlBody: '', scheduledAt: '',
  });
  const surface = isDark ? 'border-white/10 bg-slate-950/65 text-slate-100' : 'border-slate-200 bg-white text-slate-900';
  const input = isDark ? 'border-white/15 bg-slate-900 text-white placeholder:text-slate-500' : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';

  const reload = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await apiClient.getAdminCommunicationCampaigns();
      setCampaigns(result.campaigns as Campaign[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaigns.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiClient.createAdminCommunicationCampaign(form);
      setNotice(bn ? 'ক্যাম্পেইন Draft হিসেবে সংরক্ষিত হয়েছে। Provider সংযুক্ত না হওয়া পর্যন্ত পাঠানো যাবে না।' : 'Campaign saved as a draft. Sending remains disabled until a provider is configured.');
      setForm({ title: '', channel: 'both', audienceType: 'all_students', audienceFilter: '', subject: '', messageBody: '', htmlBody: '', scheduledAt: '' });
      setPreviewOpen(false);
      await reload();
      if (result.sendingEnabled) setNotice(bn ? 'Provider status আপডেট হয়েছে।' : 'Provider status updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign could not be saved.');
    } finally { setSaving(false); }
  };

  const stats = [
    { label: bn ? 'মোট Draft' : 'Saved campaigns', value: campaigns.length, detail: bn ? 'সর্বশেষ ১০০টি ক্যাম্পেইন' : 'Latest 100 campaigns' },
    { label: bn ? 'SMS Provider' : 'SMS provider', value: bn ? 'সংযুক্ত নয়' : 'Not connected', detail: bn ? 'Sender ID অনুমোদন প্রয়োজন' : 'Approved Sender ID required' },
    { label: bn ? 'Email Provider' : 'Email provider', value: bn ? 'সংযুক্ত নয়' : 'Not connected', detail: bn ? 'SMTP/API কনফিগারেশন প্রয়োজন' : 'SMTP/API configuration required' },
    { label: bn ? 'Sending Status' : 'Sending status', value: bn ? 'বন্ধ' : 'Disabled', detail: bn ? 'কোনো বাস্তব মেসেজ পাঠানো হচ্ছে না' : 'No live messages are sent' },
  ];

  return (
    <div className="space-y-5">
      <AdminModuleDashboard
        title={bn ? 'SMS ও Email Campaign Center' : 'SMS & Email Campaign Center'}
        description={bn ? 'শিক্ষার্থীভিত্তিক Audience নির্বাচন, বার্তা তৈরি, Preview এবং Schedule করুন। Provider সংযুক্ত ও যাচাই না হওয়া পর্যন্ত সব Campaign নিরাপদ Draft হিসেবে থাকবে।' : 'Create targeted student communications, preview the message and schedule a campaign. All campaigns remain safe drafts until an approved delivery provider is connected.'}
        stats={stats}
        actions={[{ label: bn ? 'নতুন Campaign' : 'New campaign', onClick: () => document.getElementById('aec-communication-campaign-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, { label: bn ? 'Refresh' : 'Refresh', onClick: () => void reload() }]}
        isDark={isDark}
        lang={lang}
      />
      <section className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-sm font-black">{bn ? 'Delivery Provider Status' : 'Delivery provider status'}</h3><p className={`mt-1 text-xs ${muted}`}>{bn ? 'বাস্তব SMS/Email পাঠানো আপাতত বন্ধ।' : 'Live delivery is intentionally disabled.'}</p></div>
          <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold text-amber-500">{bn ? 'কনফিগারেশন অপেক্ষমাণ' : 'Configuration required'}</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className={`rounded-xl border p-3 ${surface}`}><p className="text-xs font-bold">SMS · ALOMS ENGLISH</p><p className={`mt-1 text-[11px] ${muted}`}>{bn ? 'বাংলাদেশি SMS Gateway ও Sender ID approval সংযুক্ত করতে হবে।' : 'A Bangladesh SMS gateway and approved Sender ID must be configured.'}</p></div>
          <div className={`rounded-xl border p-3 ${surface}`}><p className="text-xs font-bold">Email</p><p className={`mt-1 text-[11px] ${muted}`}>{bn ? 'Verified SMTP বা Email API সংযুক্ত করতে হবে।' : 'A verified SMTP or email API provider must be configured.'}</p></div>
        </div>
      </section>

      <section id="aec-communication-campaign-form" className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <h3 className="text-sm font-black">{bn ? 'নতুন Campaign তৈরি করুন' : 'Create a campaign draft'}</h3>
        <p className={`mt-1 text-xs ${muted}`}>{bn ? 'Save করলে Draft হবে—এখান থেকে স্বয়ংক্রিয়ভাবে পাঠানো হবে না।' : 'Saving creates a draft only; this form never sends messages.'}</p>
        <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Campaign নাম' : 'Campaign name'}</span><input required minLength={3} maxLength={160} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Channel' : 'Channel'}</span><select value={form.channel} onChange={e => setForm(v => ({ ...v, channel: e.target.value as Channel }))} className={`h-10 w-full rounded-lg border px-3 ${input}`}><option value="sms">SMS</option><option value="email">Email</option><option value="both">SMS + Email</option></select></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Audience' : 'Audience'}</span><select value={form.audienceType} onChange={e => setForm(v => ({ ...v, audienceType: e.target.value as Audience, audienceFilter: '' }))} className={`h-10 w-full rounded-lg border px-3 ${input}`}><option value="all_students">{bn ? 'সকল শিক্ষার্থী' : 'All students'}</option><option value="course">{bn ? 'কোর্স অনুযায়ী' : 'By course'}</option><option value="batch">{bn ? 'ব্যাচ অনুযায়ী' : 'By batch'}</option><option value="branch">{bn ? 'শাখা অনুযায়ী' : 'By branch'}</option><option value="selected">{bn ? 'নির্বাচিত শিক্ষার্থী (UID/Email)' : 'Selected students (UID/email)'}</option></select></label>
          {form.audienceType !== 'all_students' && <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Audience Filter' : 'Audience filter'}</span><input required maxLength={191} value={form.audienceFilter} onChange={e => setForm(v => ({ ...v, audienceFilter: e.target.value }))} placeholder={bn ? 'Course/Batch/Branch ID অথবা UID/Email' : 'Course/Batch/Branch ID or UID/email'} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>}
          {form.channel !== 'sms' && <label className="space-y-1 text-xs font-semibold md:col-span-2"><span>{bn ? 'Email Subject' : 'Email subject'}</span><input required maxLength={191} value={form.subject} onChange={e => setForm(v => ({ ...v, subject: e.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>}
          <label className="space-y-1 text-xs font-semibold md:col-span-2"><span>{bn ? 'Message Content' : 'Message content'}</span><textarea required minLength={1} maxLength={10000} rows={5} value={form.messageBody} onChange={e => setForm(v => ({ ...v, messageBody: e.target.value }))} className={`w-full rounded-lg border p-3 ${input}`} placeholder={bn ? 'আপনার বার্তা লিখুন…' : 'Write your message…'} /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Schedule (ঐচ্ছিক)' : 'Schedule (optional)'}</span><input type="datetime-local" value={form.scheduledAt} onChange={e => setForm(v => ({ ...v, scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>
          <div className="flex flex-wrap items-end gap-2"><button type="button" onClick={() => setPreviewOpen(v => !v)} disabled={!form.messageBody.trim()} className="h-10 rounded-lg border border-cyan-400/30 px-4 text-xs font-bold text-cyan-500 disabled:opacity-40">{previewOpen ? (bn ? 'Preview বন্ধ' : 'Hide preview') : (bn ? 'Message Preview' : 'Preview message')}</button><button type="submit" disabled={saving} className="h-10 rounded-lg bg-orange-500 px-5 text-xs font-black text-white disabled:opacity-50">{saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'Draft Save করুন' : 'Save draft')}</button></div>
        </form>
        {previewOpen && <div className={`mt-4 rounded-xl border border-cyan-400/20 p-4 ${isDark ? 'bg-slate-900' : 'bg-cyan-50'}`}><p className="text-[10px] font-black uppercase tracking-wider text-cyan-500">{bn ? 'বার্তার Preview' : 'Message preview'} · {form.channel.toUpperCase()}</p>{form.subject && <p className="mt-2 text-sm font-bold">{form.subject}</p>}<p className="mt-2 whitespace-pre-wrap text-sm leading-6">{form.messageBody}</p><p className={`mt-3 text-[10px] ${muted}`}>{bn ? 'এটি কেবল Content Preview; Recipient Preview নয়।' : 'Content preview only; recipient eligibility is not yet evaluated.'}</p></div>}
        {notice && <p role="status" className="mt-3 text-xs text-emerald-500">{notice}</p>}
        {error && <p role="alert" className="mt-3 text-xs text-rose-500">{error}</p>}
      </section>

      <section className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-black">{bn ? 'Campaign History' : 'Campaign history'}</h3><p className={`mt-1 text-xs ${muted}`}>{bn ? 'সর্বশেষ ১০০টি Campaign' : 'Latest 100 campaigns'}</p></div><button type="button" onClick={() => void reload()} className="text-xs font-bold text-cyan-500">{bn ? 'Refresh' : 'Refresh'}</button></div>
        {loading ? <p className={`py-8 text-center text-xs ${muted}`}>{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p> : campaigns.length === 0 ? <p className={`py-8 text-center text-xs ${muted}`}>{bn ? 'এখনো কোনো Campaign নেই।' : 'No campaigns yet.'}</p> : <div className="mt-3 space-y-2">{campaigns.map(c => <article key={c.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${surface}`}><div className="min-w-0"><p className="truncate text-xs font-bold">{c.title}</p><p className={`mt-1 text-[10px] ${muted}`}>{c.channel.toUpperCase()} · {c.audienceType.replaceAll('_', ' ')} · {c.scheduledAt || (bn ? 'Schedule নেই' : 'No schedule')}</p></div><span className="rounded-full bg-slate-500/10 px-2.5 py-1 text-[10px] font-bold capitalize">{c.status}</span></article>)}</div>}
      </section>
    </div>
  );
}
