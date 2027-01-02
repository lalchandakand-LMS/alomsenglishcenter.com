import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/apiClient';
import { AdminModuleDashboard } from './AdminModuleDashboard';

type Channel = 'sms' | 'email' | 'both';
type Audience = 'all_students' | 'course' | 'batch' | 'branch' | 'selected';
type ConsentStudent = { uid: string; displayName: string; email: string; smsStatus: string | null; smsNote: string | null; smsUpdatedAt: string | null; emailStatus: string | null; emailNote: string | null; emailUpdatedAt: string | null };
type Campaign = {
  id: string; title: string; channel: Channel; audienceType: Audience; audienceFilter: string;
  subject: string; messageBody: string; status: string; scheduledAt: string;
  createdBy: string; createdAt: string; updatedAt: string;
};
type RecipientPreview = { candidateCount: number; eligibleCount: number; excludedCount: number; eligibleByChannel: { sms: number; email: number }; excludedByReason: Record<string, number>; truncated: boolean; sendingEnabled: boolean };

export function AdminCommunicationsTab({ lang = 'en', isDark = true }: { lang?: 'bn' | 'en'; isDark?: boolean }) {
  const bn = lang === 'bn';
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [recipientPreview, setRecipientPreview] = useState<RecipientPreview | null>(null);
  const [recipientPreviewBusy, setRecipientPreviewBusy] = useState(false);
  const [consentSummary, setConsentSummary] = useState({ sms: { granted: 0, revoked: 0 }, email: { granted: 0, revoked: 0 } });
  const [consentStudents, setConsentStudents] = useState<ConsentStudent[]>([]);
  const [consentTotal, setConsentTotal] = useState(0);
  const [consentOffset, setConsentOffset] = useState(0);
  const [consentSearch, setConsentSearch] = useState('');
  const [consentLoading, setConsentLoading] = useState(true);
  const [consentBusy, setConsentBusy] = useState('');
  const [consentNote, setConsentNote] = useState('');
  const [consentError, setConsentError] = useState('');
  const [consentAudit, setConsentAudit] = useState<Array<{ id: string; userUid: string; studentName: string | null; studentEmail: string | null; channel: 'sms' | 'email'; previousStatus: string | null; consentStatus: string; consentSource: string; evidenceNote: string; actorEmail: string; actorRole: string; changedAt: string }>>([]);
  const [consentAuditTotal, setConsentAuditTotal] = useState(0);
  const [consentAuditLoading, setConsentAuditLoading] = useState(false);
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
  const reloadConsents = useCallback(async (search = '', offset = 0, append = false) => {
    setConsentLoading(true); setConsentError('');
    try {
      const [summary, directory] = await Promise.all([apiClient.getAdminCommunicationConsentSummary(), apiClient.getAdminCommunicationConsents(search, offset)]);
      setConsentSummary(summary.summary);
      setConsentStudents(current => append ? [...current, ...directory.students] : directory.students);
      setConsentTotal(directory.total);
      setConsentOffset(offset + directory.students.length);
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : 'Unable to load student consent records.');
    } finally { setConsentLoading(false); }
  }, []);
  const reloadConsentAudit = useCallback(async () => {
    setConsentAuditLoading(true);
    try {
      const result = await apiClient.getAdminCommunicationConsentAudit(consentSearch);
      setConsentAudit(result.entries);
      setConsentAuditTotal(result.total);
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : 'Unable to load consent audit history.');
    } finally { setConsentAuditLoading(false); }
  }, [consentSearch]);
  const previewRecipients = async () => {
    setRecipientPreviewBusy(true); setError(''); setRecipientPreview(null);
    try {
      const result = await apiClient.previewAdminCommunicationRecipients({
        channel: form.channel, audienceType: form.audienceType, audienceFilter: form.audienceFilter,
      });
      setRecipientPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recipient preview failed.');
    } finally { setRecipientPreviewBusy(false); }
  };

  const updateConsent = async (student: ConsentStudent, channel: 'sms' | 'email', consentStatus: 'granted' | 'revoked') => {
    if (consentStatus === 'granted' && !consentNote.trim()) {
      setConsentError(bn
        ? 'সম্মতি মঞ্জুর করতে প্রমাণের নোট আবশ্যক। প্রত্যাহারের ক্ষেত্রে নোট লাগবে না।'
        : 'An evidence note is required to grant consent. A note is not required to revoke it.');
      return;
    }
    const key = student.uid + ':' + channel;
    setConsentBusy(key); setConsentError('');
    try {
      await apiClient.updateAdminCommunicationConsent({ userIdentifier: student.uid, channel, consentStatus, evidenceNote: consentNote.trim() });
      await reloadConsents(consentSearch, 0, false);
      await reloadConsentAudit();
      setRecipientPreview(null);
      setNotice(bn ? 'সম্মতির তথ্য সংরক্ষণ হয়েছে। কোনো বার্তা পাঠানো হয়নি।' : 'Consent preference saved. No message was sent.');
    } catch (err) {
      setConsentError(err instanceof Error ? err.message : 'Consent preference could not be saved.');
    } finally { setConsentBusy(''); }
  };
  useEffect(() => { void reload(); void reloadConsents(''); void reloadConsentAudit(); }, [reload, reloadConsents, reloadConsentAudit]);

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
    { label: bn ? 'মোট Draft' : 'Saved campaigns', value: campaigns.length, detail: bn ? 'সর্বশেষ ১০০টি ক্যাম্পেইন' : 'Latest 100 campaigns', onClick: () => document.getElementById('aec-communication-campaign-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    { label: bn ? 'SMS Provider' : 'SMS provider', value: bn ? 'সংযুক্ত নয়' : 'Not connected', detail: bn ? 'Sender ID অনুমোদন প্রয়োজন' : 'Approved Sender ID required', onClick: () => document.getElementById('aec-communication-provider-status')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    { label: bn ? 'Email Provider' : 'Email provider', value: bn ? 'সংযুক্ত নয়' : 'Not connected', detail: bn ? 'SMTP/API কনফিগারেশন প্রয়োজন' : 'SMTP/API configuration required', onClick: () => document.getElementById('aec-communication-provider-status')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
    { label: bn ? 'Sending Status' : 'Sending status', value: bn ? 'বন্ধ' : 'Disabled', detail: bn ? 'কোনো বাস্তব মেসেজ পাঠানো হচ্ছে না' : 'No live messages are sent', onClick: () => document.getElementById('aec-communication-provider-status')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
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
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-black">{bn ? 'শিক্ষার্থীর SMS ও Email সম্মতি' : 'Student SMS & Email consent'}</h3><p className={`mt-1 text-xs ${muted}`}>{bn ? 'প্রতিটি শিক্ষার্থীর জন্য আলাদা সম্মতি সংরক্ষণ করুন। এটি কোনো বার্তা পাঠায় না।' : 'Record permission separately for each student and channel. This never sends a message.'}</p></div><span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold text-amber-500">{bn ? 'প্রেরণ বন্ধ' : 'Sending disabled'}</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{([['SMS', consentSummary.sms.granted, bn ? 'অনুমোদিত' : 'Granted'], ['SMS', consentSummary.sms.revoked, bn ? 'প্রত্যাহার' : 'Revoked'], ['Email', consentSummary.email.granted, bn ? 'অনুমোদিত' : 'Granted'], ['Email', consentSummary.email.revoked, bn ? 'প্রত্যাহার' : 'Revoked']] as const).map(([channel, count, label], index) => <div key={index} className={`rounded-xl border p-3 ${surface}`}><p className={`text-[10px] font-bold ${muted}`}>{channel} · {label}</p><p className="mt-1 text-xl font-black tabular-nums">{count}</p></div>)}</div>
        <label className="mt-4 block space-y-1 text-xs font-semibold"><span>{bn ? 'সম্মতির প্রমাণ / নোট (অনুমতি দিতে আবশ্যক)' : 'Consent evidence / note (required to grant consent)'}</span><input maxLength={500} value={consentNote} onChange={e => setConsentNote(e.target.value)} className={`h-10 w-full rounded-lg border px-3 ${input}`} placeholder={bn ? 'যেমন: স্বাক্ষরিত ফরম, সম্মতির তারিখ বা রেফারেন্স' : 'e.g. signed form, consent date or reference'} /></label>
        <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); void reloadConsents(consentSearch, 0, false); }}><input value={consentSearch} onChange={e => setConsentSearch(e.target.value)} maxLength={120} className={`h-10 min-w-0 flex-1 rounded-lg border px-3 ${input}`} placeholder={bn ? 'নাম, UID অথবা Email দিয়ে শিক্ষার্থী খুঁজুন' : 'Find a student by name, UID or email'} /><button type="submit" className="h-10 rounded-lg border border-cyan-400/30 px-4 text-xs font-bold text-cyan-500">{bn ? 'খুঁজুন' : 'Search'}</button><button type="button" onClick={() => { setConsentSearch(''); void reloadConsents('', 0, false); }} className="h-10 rounded-lg border px-4 text-xs font-bold">{bn ? 'সব দেখুন' : 'Show all'}</button></form>
        {consentError && <p role="alert" className="mt-3 text-xs text-rose-500">{consentError}</p>}
        {consentLoading ? <p className={`py-6 text-center text-xs ${muted}`}>{bn ? 'লোড হচ্ছে…' : 'Loading consent records…'}</p> : consentStudents.length === 0 ? <p className={`py-6 text-center text-xs ${muted}`}>{bn ? 'কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।' : 'No active students found.'}</p> : <div className="mt-4 space-y-2">{consentStudents.map(student => <article key={student.uid} className={`rounded-xl border p-3 ${surface}`}><div className="min-w-0"><p className="truncate text-xs font-black">{student.displayName || student.email || student.uid}</p><p className={`mt-1 break-all text-[10px] ${muted}`}>{student.email} · {student.uid}</p></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{(['sms', 'email'] as const).map(channel => { const status = channel === 'sms' ? student.smsStatus : student.emailStatus; const key = student.uid + ':' + channel; return <div key={channel} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-current/10 p-2"><div><p className="text-[11px] font-bold">{channel.toUpperCase()}</p><p className={`mt-0.5 text-[10px] ${muted}`}>{status === 'granted' ? (bn ? 'সম্মতি আছে' : 'Granted') : status === 'revoked' ? (bn ? 'সম্মতি প্রত্যাহার' : 'Revoked') : (bn ? 'রেকর্ড নেই' : 'Not recorded')}</p></div><div className="flex flex-wrap gap-1"><button type="button" disabled={!!consentBusy} onClick={() => void updateConsent(student, channel, 'granted')} className="rounded-md bg-emerald-600 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-40">{consentBusy === key ? '…' : (bn ? 'অনুমতি দিন' : 'Grant')}</button><button type="button" disabled={!!consentBusy} onClick={() => void updateConsent(student, channel, 'revoked')} className="rounded-md bg-rose-600 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-40">{consentBusy === key ? '…' : (bn ? 'প্রত্যাহার' : 'Revoke')}</button></div></div>; })}</div></article>)}</div>}
        {consentStudents.length > 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className={`text-[10px] ${muted}`}>{bn ? `${consentStudents.length} / ${consentTotal} জন শিক্ষার্থী` : `Showing ${consentStudents.length} of ${consentTotal} students`}</p>{consentOffset < consentTotal && <button type="button" disabled={consentLoading} onClick={() => void reloadConsents(consentSearch, consentOffset, true)} className="rounded-lg border border-cyan-400/30 px-4 py-2 text-xs font-bold text-cyan-500 disabled:opacity-40">{consentLoading ? (bn ? 'লোড হচ্ছে…' : 'Loading…') : (bn ? 'আরও দেখুন' : 'Load more')}</button>}</div>}
      </section>

      <section className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-sm font-black">{bn ? 'সম্মতি পরিবর্তনের Audit History' : 'Consent change audit history'}</h3><p className={`mt-1 text-xs ${muted}`}>{bn ? 'কে, কখন, কোন শিক্ষার্থীর কোন Channel-এর অনুমতি পরিবর্তন করেছেন—আগের ও নতুন অবস্থা এবং প্রমাণসহ।' : 'Who changed which student channel, when, with previous and new status plus evidence.'}</p></div>
          <button type="button" onClick={() => void reloadConsentAudit()} className="rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-bold text-cyan-500">{bn ? 'Refresh History' : 'Refresh history'}</button>
        </div>
        {consentAuditLoading ? <p className={`py-5 text-center text-xs ${muted}`}>{bn ? 'লোড হচ্ছে…' : 'Loading audit history…'}</p> : consentAudit.length === 0 ? <p className={`py-5 text-center text-xs ${muted}`}>{bn ? 'এখনো কোনো Audit record নেই।' : 'No audit records yet.'}</p> : <div className="mt-3 space-y-2">{consentAudit.map(entry => <article key={entry.id} className="rounded-xl border border-current/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-black">{entry.studentName || entry.studentEmail || entry.userUid} · {entry.channel.toUpperCase()}</p><p className={`text-[10px] ${muted}`}>{new Date(entry.changedAt).toLocaleString()}</p></div>
          <p className="mt-1 text-xs">{entry.previousStatus || (bn ? 'রেকর্ড নেই' : 'Not recorded')} → <strong>{entry.consentStatus}</strong></p>
          <p className={`mt-1 break-words text-[10px] ${muted}`}>{bn ? 'পরিবর্তনকারী' : 'Changed by'}: {entry.actorEmail} ({entry.actorRole}) · {entry.consentSource}</p>
          <p className={`mt-1 break-words text-[10px] ${muted}`}>{bn ? 'প্রমাণ' : 'Evidence'}: {entry.evidenceNote || '—'}</p>
        </article>)}</div>}
        <p className={`mt-3 text-[10px] ${muted}`}>{bn ? 'মোট Audit record' : 'Total audit records'}: {consentAuditTotal}</p>
      </section>

      <section id="aec-communication-provider-status" className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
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
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Channel' : 'Channel'}</span><select value={form.channel} onChange={e => { setRecipientPreview(null); setForm(v => ({ ...v, channel: e.target.value as Channel })); }} className={`h-10 w-full rounded-lg border px-3 ${input}`}><option value="sms">SMS</option><option value="email">Email</option><option value="both">SMS + Email</option></select></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Audience' : 'Audience'}</span><select value={form.audienceType} onChange={e => { setRecipientPreview(null); setForm(v => ({ ...v, audienceType: e.target.value as Audience, audienceFilter: '' })); }} className={`h-10 w-full rounded-lg border px-3 ${input}`}><option value="all_students">{bn ? 'সকল শিক্ষার্থী' : 'All students'}</option><option value="course">{bn ? 'কোর্স অনুযায়ী' : 'By course'}</option><option value="batch">{bn ? 'ব্যাচ অনুযায়ী' : 'By batch'}</option><option value="branch">{bn ? 'শাখা অনুযায়ী' : 'By branch'}</option><option value="selected">{bn ? 'নির্বাচিত শিক্ষার্থী (UID/Email)' : 'Selected students (UID/email)'}</option></select></label>
          {form.audienceType !== 'all_students' && <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Audience Filter' : 'Audience filter'}</span><input required maxLength={191} value={form.audienceFilter} onChange={e => { setRecipientPreview(null); setForm(v => ({ ...v, audienceFilter: e.target.value })); }} placeholder={form.audienceType === 'selected' ? (bn ? 'কমা দিয়ে সর্বোচ্চ ১০০টি Student UID' : 'Comma-separated student UIDs (max 100)') : (bn ? 'Course/Batch/Branch ID' : 'Course/Batch/Branch ID')} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>}
          {form.channel !== 'sms' && <label className="space-y-1 text-xs font-semibold md:col-span-2"><span>{bn ? 'Email Subject' : 'Email subject'}</span><input required maxLength={191} value={form.subject} onChange={e => setForm(v => ({ ...v, subject: e.target.value }))} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>}
          <label className="space-y-1 text-xs font-semibold md:col-span-2"><span>{bn ? 'Message Content' : 'Message content'}</span><textarea required minLength={1} maxLength={10000} rows={5} value={form.messageBody} onChange={e => { setRecipientPreview(null); setForm(v => ({ ...v, messageBody: e.target.value })); }} className={`w-full rounded-lg border p-3 ${input}`} placeholder={bn ? 'আপনার বার্তা লিখুন…' : 'Write your message…'} /></label>
          <label className="space-y-1 text-xs font-semibold"><span>{bn ? 'Schedule (ঐচ্ছিক)' : 'Schedule (optional)'}</span><input type="datetime-local" value={form.scheduledAt} onChange={e => setForm(v => ({ ...v, scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))} className={`h-10 w-full rounded-lg border px-3 ${input}`} /></label>
          <div className="flex flex-wrap items-end gap-2"><button type="button" onClick={() => { setPreviewOpen(v => !v); setRecipientPreview(null); }} disabled={!form.messageBody.trim()} className="h-10 rounded-lg border border-cyan-400/30 px-4 text-xs font-bold text-cyan-500 disabled:opacity-40">{previewOpen ? (bn ? 'Preview বন্ধ' : 'Hide preview') : (bn ? 'Message Preview' : 'Preview message')}</button><button type="button" onClick={() => void previewRecipients()} disabled={recipientPreviewBusy || (form.audienceType !== 'all_students' && !form.audienceFilter.trim())} className="h-10 rounded-lg border border-cyan-400/30 px-4 text-xs font-bold text-cyan-500 disabled:opacity-40">{recipientPreviewBusy ? (bn ? 'যাচাই হচ্ছে…' : 'Checking…') : (bn ? 'প্রাপক যাচাই' : 'Preview recipients')}</button><button type="submit" disabled={saving} className="h-10 rounded-lg bg-orange-500 px-5 text-xs font-black text-white disabled:opacity-50">{saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (bn ? 'Draft Save করুন' : 'Save draft')}</button></div>
        </form>
        {previewOpen && <div className={`mt-4 rounded-xl border border-cyan-400/20 p-4 ${isDark ? 'bg-slate-900' : 'bg-cyan-50'}`}><p className="text-[10px] font-black uppercase tracking-wider text-cyan-500">{bn ? 'বার্তার Preview' : 'Message preview'} · {form.channel.toUpperCase()}</p>{form.subject && <p className="mt-2 text-sm font-bold">{form.subject}</p>}<p className="mt-2 whitespace-pre-wrap text-sm leading-6">{form.messageBody}</p><p className={`mt-3 text-[10px] ${muted}`}>{bn ? 'এটি কেবল Content Preview; Recipient Preview নয়।' : 'Content preview only; recipient eligibility is not yet evaluated.'}</p></div>}
        {recipientPreview && <div aria-live="polite" className={`mt-4 space-y-3 rounded-xl border border-cyan-400/20 p-4 ${isDark ? 'bg-slate-900' : 'bg-cyan-50'}`}><h4 className="text-xs font-black">{bn ? 'প্রাপক যাচাইয়ের ফলাফল' : 'Recipient eligibility preview'}</h4><div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-current/5 p-2"><strong className="block text-lg">{recipientPreview.candidateCount}</strong><span className={`text-[10px] ${muted}`}>{bn ? 'মোট' : 'Candidates'}</span></div><div className="rounded-lg bg-emerald-500/10 p-2"><strong className="block text-lg text-emerald-500">{recipientPreview.eligibleCount}</strong><span className={`text-[10px] ${muted}`}>{bn ? 'যোগ্য' : 'Eligible'}</span></div><div className="rounded-lg bg-rose-500/10 p-2"><strong className="block text-lg text-rose-500">{recipientPreview.excludedCount}</strong><span className={`text-[10px] ${muted}`}>{bn ? 'বাদ' : 'Excluded'}</span></div></div><p className={`text-xs ${muted}`}>SMS: {recipientPreview.eligibleByChannel.sms} · Email: {recipientPreview.eligibleByChannel.email}</p>{Object.entries(recipientPreview.excludedByReason).length > 0 && <ul className={`space-y-1 text-xs ${muted}`}>{Object.entries(recipientPreview.excludedByReason).map(([reason, count]) => <li key={reason}>{reason.replaceAll('_', ' ')}: {count}</li>)}</ul>}{recipientPreview.truncated && <p role="alert" className="text-xs text-amber-500">{bn ? '১০,০০০-এর বেশি হওয়ায় ফলাফল আংশিক।' : 'Preview is partial because the audience exceeds 10,000 students.'}</p>}<p className="text-[10px] text-amber-500">{bn ? 'এটি শুধু যাচাই; কোনো বার্তা পাঠানো হয়নি।' : 'Preview only. No messages were sent.'}</p></div>}
        {notice && <p role="status" className="mt-3 text-xs text-emerald-500">{notice}</p>}
        {error && <p role="alert" className="mt-3 text-xs text-rose-500">{error}</p>}
      </section>

      <section id="aec-communication-campaign-history" className={`rounded-2xl border p-4 sm:p-5 ${surface}`}>
        <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-black">{bn ? 'Campaign History' : 'Campaign history'}</h3><p className={`mt-1 text-xs ${muted}`}>{bn ? 'সর্বশেষ ১০০টি Campaign' : 'Latest 100 campaigns'}</p></div><button type="button" onClick={() => void reload()} className="text-xs font-bold text-cyan-500">{bn ? 'Refresh' : 'Refresh'}</button></div>
        {loading ? <p className={`py-8 text-center text-xs ${muted}`}>{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p> : campaigns.length === 0 ? <p className={`py-8 text-center text-xs ${muted}`}>{bn ? 'এখনো কোনো Campaign নেই।' : 'No campaigns yet.'}</p> : <div className="mt-3 space-y-2">{campaigns.map(c => <article key={c.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${surface}`}><div className="min-w-0"><p className="truncate text-xs font-bold">{c.title}</p><p className={`mt-1 text-[10px] ${muted}`}>{c.channel.toUpperCase()} · {c.audienceType.replaceAll('_', ' ')} · {c.scheduledAt || (bn ? 'Schedule নেই' : 'No schedule')}</p></div><span className="rounded-full bg-slate-500/10 px-2.5 py-1 text-[10px] font-bold capitalize">{c.status}</span></article>)}</div>}
      </section>
    </div>
  );
}
