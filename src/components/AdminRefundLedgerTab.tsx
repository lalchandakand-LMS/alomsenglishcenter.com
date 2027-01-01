import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import { formatLocalizedBdt, type AppLanguage } from '../i18n/translations';
import { confirmAction } from '../utils/confirmDialog';

type RefundStatus = 'requested' | 'approved' | 'rejected' | 'paid';
type RefundRow = {
  id: string; paymentId: string; txId: string; userId: string; amountBdt: number; reason: string;
  status: RefundStatus; requestedBy: string; reviewedBy: string; reviewNote: string; payoutReference: string;
  requestedAt: string; reviewedAt: string; paidAt: string;
};
type VerifiedPayment = { id: string; txId: string; studentName: string; courseTitle: string; amountBdt: number; status: string };

export function AdminRefundLedgerTab({ lang }: { lang: AppLanguage }) {
  const bn = lang === 'bn';
  const [rows, setRows] = useState<RefundRow[]>([]);
  const [payments, setPayments] = useState<VerifiedPayment[]>([]);
  const [paymentSearchInput, setPaymentSearchInput] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);
  const [status, setStatus] = useState<'all' | RefundStatus>('all');
  const [paymentId, setPaymentId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [payoutReferenceDrafts, setPayoutReferenceDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [refundResult, paymentResult] = await Promise.all([
        apiClient.getAdminRefunds({ page, limit: 25, status, search }),
        apiClient.getAdminPayments({ page: paymentPage, limit: 25, status: 'verified', search: paymentSearch }),
      ]);
      setRows(refundResult.refunds);
      setTotal(refundResult.total);
      setTotalPages(Math.max(1, refundResult.totalPages));
      const verifiedPayments = paymentResult.payments.filter((item) => item.status === 'verified') as VerifiedPayment[];
      setPayments(verifiedPayments);
      setPaymentTotalPages(Math.max(1, paymentResult.totalPages));
      setPaymentId((current) => verifiedPayments.some((item) => item.id === current) ? current : verifiedPayments[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load refund ledger.');
    } finally {
      setBusy(false);
    }
  }, [page, search, status, paymentPage, paymentSearch]);

  useEffect(() => { void load(); }, [load]);

  const createRequest = async () => {
    const parsedAmount = Number(amount);
    if (!paymentId || !Number.isSafeInteger(parsedAmount) || parsedAmount <= 0 || !reason.trim()) {
      setError(bn ? 'পেমেন্ট, সঠিক টাকা ও কারণ নির্বাচন করুন।' : 'Choose a payment, valid amount and reason.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiClient.createAdminRefund(paymentId, { amountBdt: parsedAmount, reason: reason.trim() });
      setAmount('');
      setReason('');
      setMessage(bn ? 'রিফান্ড অনুরোধ তৈরি হয়েছে।' : 'Refund request created.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create refund request.');
    } finally { setBusy(false); }
  };

  const transition = async (row: RefundRow, next: 'approved' | 'rejected' | 'paid') => {
    const note = noteDrafts[row.id] || '';
    const payoutReference = (payoutReferenceDrafts[row.id] || '').trim();
    if (next === 'paid' && !payoutReference) { setError(bn ? 'পেআউটের ট্রানজ্যাকশন/রেফারেন্স আইডি দিন।' : 'Enter the payout transaction/reference ID before confirming payment.'); return; }
    if (next === 'paid' && !(await confirmAction(bn ? 'আপনি কি নিশ্চিত যে টাকা ফেরত দেওয়া সম্পন্ন হয়েছে?' : 'Confirm that the refund payout has actually been completed?', { title: bn ? 'রিফান্ড নিশ্চিত করুন' : 'Confirm refund payout', confirmLabel: bn ? 'সম্পন্ন হয়েছে' : 'Payout completed' }))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiClient.updateAdminRefundStatus(row.id, { status: next, note, ...(next === 'paid' ? { payoutReference } : {}) });
      setMessage(bn ? 'রিফান্ডের অবস্থা আপডেট হয়েছে।' : 'Refund status updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update refund.');
    } finally { setBusy(false); }
  };

  const statusLabel = (value: RefundStatus) => bn
    ? ({ requested: 'অনুরোধ', approved: 'অনুমোদিত', rejected: 'বাতিল', paid: 'পরিশোধিত' }[value])
    : value[0].toUpperCase() + value.slice(1);

  return <div className="space-y-5">
    <section className="rounded-2xl border border-orange-400/20 bg-slate-950/50 p-5 shadow-xl shadow-orange-950/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-black text-white">{bn ? 'রিফান্ড ব্যবস্থাপনা' : 'Refund Management'}</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">{bn ? 'মূল পেমেন্টের সঙ্গে সংযুক্ত রিফান্ড অনুরোধ, অনুমোদন ও পেআউট রেকর্ড।' : 'Refund requests, approvals and payout records linked to their original payments.'}</p></div>
        <button type="button" onClick={() => void load()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />{bn ? 'রিফ্রেশ' : 'Refresh'}</button>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-3"><p className="text-[10px] uppercase tracking-wide text-slate-400">{bn ? 'মোট রেকর্ড' : 'Total records'}</p><strong className="mt-1 block text-xl text-white">{total}</strong></div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3"><p className="text-[10px] uppercase tracking-wide text-amber-300">{bn ? 'এই পাতায় অপেক্ষমাণ' : 'Awaiting review · page'}</p><strong className="mt-1 block text-xl text-white">{rows.filter((row) => row.status === 'requested').length}</strong></div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"><p className="text-[10px] uppercase tracking-wide text-emerald-300">{bn ? 'এই পাতায় পরিশোধিত' : 'Marked paid · page'}</p><strong className="mt-1 block text-xl text-white">{rows.filter((row) => row.status === 'paid').length}</strong></div>
      </div>
    </section>

    <section className="rounded-2xl border border-slate-700/70 bg-slate-900/65 p-4">
      <h3 className="text-sm font-black text-white">{bn ? 'নতুন রিফান্ড অনুরোধ' : 'Create refund request'}</h3>
      <p className="mt-1 text-[11px] text-slate-400">{bn ? 'শুধু যাচাইকৃত পেমেন্ট নির্বাচন করা যাবে। অনুরোধ/অনুমোদিত/পরিশোধিত রিফান্ড মূল পেমেন্টের সীমার মধ্যে গণনা হবে।' : 'Only verified payments are eligible. Requested, approved and paid refunds reserve the original payment balance.'}</p>
      <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); setPaymentPage(1); setPaymentSearch(paymentSearchInput.trim()); }}>
        <input aria-label="Search verified payments" value={paymentSearchInput} onChange={(event) => setPaymentSearchInput(event.target.value)} placeholder={bn ? 'লেনদেন / শিক্ষার্থীর নাম / ইমেইল খুঁজুন' : 'Search transaction, student name or email'} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
        <button type="submit" disabled={busy} className="h-9 rounded-lg border border-orange-400/40 px-3 text-xs font-bold text-orange-200 disabled:opacity-50">{bn ? 'পেমেন্ট খুঁজুন' : 'Find payments'}</button>
      </form>
      <div className="mt-3 grid gap-2 md:grid-cols-[minmax(0,2fr)_1fr_minmax(0,2fr)_auto]">
        <select aria-label="Original payment" value={paymentId} onChange={(event) => setPaymentId(event.target.value)} className="h-10 min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white">
          <option value="">{bn ? 'মূল পেমেন্ট নির্বাচন' : 'Select original payment'}</option>
          {payments.map((item) => <option key={item.id} value={item.id}>{item.txId} · {item.studentName} · {formatLocalizedBdt(item.amountBdt, lang)}</option>)}
        </select>
        <input aria-label="Refund amount BDT" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ''))} placeholder={bn ? 'টাকা (BDT)' : 'Amount (BDT)'} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
        <input aria-label="Refund reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} placeholder={bn ? 'রিফান্ডের কারণ' : 'Reason for refund'} className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
        <button type="button" onClick={() => void createRequest()} disabled={busy || !payments.length} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-black text-white disabled:opacity-40">{bn ? 'অনুরোধ তৈরি' : 'Create request'}</button>
      </div>
      {!payments.length && <p className="mt-2 text-[11px] text-slate-400">{bn ? 'এই অনুসন্ধানে যাচাইকৃত পেমেন্ট পাওয়া যায়নি।' : 'No verified payments found for this search.'}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>{bn ? `পেমেন্ট পৃষ্ঠা ${paymentPage}/${paymentTotalPages} · প্রতি পাতায় ২৫টি` : `Payment page ${paymentPage} of ${paymentTotalPages} · 25 per page`}</span>
        <div className="flex gap-2">
          <button type="button" disabled={busy || paymentPage <= 1} onClick={() => setPaymentPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-slate-600 px-3 py-1.5 font-bold disabled:opacity-40">{bn ? 'আগের পেমেন্ট' : 'Previous payments'}</button>
          <button type="button" disabled={busy || paymentPage >= paymentTotalPages} onClick={() => setPaymentPage((value) => Math.min(paymentTotalPages, value + 1))} className="rounded-lg border border-slate-600 px-3 py-1.5 font-bold disabled:opacity-40">{bn ? 'পরের পেমেন্ট' : 'Next payments'}</button>
        </div>
      </div>
    </section>

    <section className="overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/65">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 p-4">
        <div><h3 className="text-sm font-black text-white">{bn ? 'রিফান্ড লেজার' : 'Refund ledger'}</h3><p className="mt-1 text-[11px] text-slate-400">{bn ? 'প্রতিটি পরিবর্তন Activity Log-এ সংরক্ষিত হয়।' : 'Every status change is recorded in Activity Logs.'}</p></div>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}>
          <input aria-label="Search refunds" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={bn ? 'লেনদেন / শিক্ষার্থী ID / কারণ খুঁজুন' : 'Search transaction, student ID or reason'} className="h-9 w-56 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white" />
          <button type="submit" className="h-9 rounded-lg border border-orange-400/40 px-3 text-xs font-bold text-orange-200">{bn ? 'খুঁজুন' : 'Search'}</button>
          <select aria-label="Refund status filter" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as typeof status); }} className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white">
          <option value="all">{bn ? 'সব অবস্থা' : 'All statuses'}</option><option value="requested">{bn ? 'অনুরোধ' : 'Requested'}</option><option value="approved">{bn ? 'অনুমোদিত' : 'Approved'}</option><option value="rejected">{bn ? 'বাতিল' : 'Rejected'}</option><option value="paid">{bn ? 'পরিশোধিত' : 'Paid'}</option>
        </select>
        </form>
      </div>
      {error && <p role="alert" className="m-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</p>}
      {message && <p role="status" className="m-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">{message}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="bg-slate-950/70 text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">{bn ? 'মূল লেনদেন' : 'Original transaction'}</th><th className="px-4 py-3">{bn ? 'পরিমাণ' : 'Amount'}</th><th className="px-4 py-3">{bn ? 'কারণ' : 'Reason'}</th><th className="px-4 py-3">{bn ? 'অবস্থা' : 'Status'}</th><th className="px-4 py-3">{bn ? 'রিভিউ নোট' : 'Review note'}</th><th className="px-4 py-3">{bn ? 'কাজ' : 'Actions'}</th></tr></thead>
          <tbody className="divide-y divide-slate-800">
            {rows.map((row) => <tr key={row.id} className="align-top text-slate-200">
              <td className="px-4 py-3"><p className="font-mono font-bold">{row.txId}</p><p className="mt-1 text-[10px] text-slate-500">{new Date(row.requestedAt).toLocaleString(bn ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka' })}</p></td>
              <td className="px-4 py-3 font-black text-white">{formatLocalizedBdt(row.amountBdt, lang)}</td>
              <td className="max-w-[220px] whitespace-normal px-4 py-3 text-slate-300">{row.reason}</td>
              <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${row.status === 'paid' ? 'bg-emerald-500/15 text-emerald-300' : row.status === 'rejected' ? 'bg-rose-500/15 text-rose-300' : row.status === 'approved' ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/15 text-amber-300'}`}>{statusLabel(row.status)}</span></td>
              <td className="px-4 py-3"><input aria-label={`Review note ${row.txId}`} value={noteDrafts[row.id] ?? row.reviewNote} maxLength={1000} onChange={(event) => setNoteDrafts((current) => ({ ...current, [row.id]: event.target.value }))} className="h-8 w-44 rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] text-white" placeholder={bn ? 'ঐচ্ছিক নোট' : 'Optional note'} /></td>
              <td className="px-4 py-3"><div className="flex min-w-44 flex-col gap-2">
                {row.status === 'approved' && <input aria-label={`Payout reference ${row.txId}`} value={payoutReferenceDrafts[row.id] || ''} maxLength={191} onChange={(event) => setPayoutReferenceDrafts((current) => ({ ...current, [row.id]: event.target.value }))} placeholder={bn ? 'পেআউট রেফারেন্স / Txn ID *' : 'Payout reference / Txn ID *'} className="h-8 w-48 rounded-lg border border-orange-400/30 bg-slate-950 px-2 text-[11px] text-white" />}
                {row.status === 'paid' && <span className="break-all text-[10px] text-emerald-300">{bn ? 'পেআউট রেফারেন্স:' : 'Payout ref:'} {row.payoutReference || '—'}</span>}
                <div className="flex flex-wrap gap-1">
                {row.status === 'requested' && <><button type="button" disabled={busy} onClick={() => void transition(row, 'approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1.5 font-bold text-emerald-300"><CheckCircle2 className="h-3 w-3" />{bn ? 'অনুমোদন' : 'Approve'}</button><button type="button" disabled={busy} onClick={() => void transition(row, 'rejected')} className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1.5 font-bold text-rose-300"><XCircle className="h-3 w-3" />{bn ? 'বাতিল' : 'Reject'}</button></>}
                {row.status === 'approved' && <button type="button" disabled={busy} onClick={() => void transition(row, 'paid')} className="inline-flex items-center gap-1 rounded-lg bg-orange-500/15 px-2 py-1.5 font-bold text-orange-300"><ShieldAlert className="h-3 w-3" />{bn ? 'পেআউট নিশ্চিত' : 'Confirm payout'}</button>}
                {row.status !== 'requested' && row.status !== 'approved' && <span className="text-[10px] text-slate-500">—</span>}
              </div></div></td>
            </tr>)}
            {!rows.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">{busy ? (bn ? 'লোড হচ্ছে…' : 'Loading…') : (bn ? 'কোনো রিফান্ড রেকর্ড নেই।' : 'No refund records found.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-3 text-xs text-slate-300">
      <span>{bn ? `মোট ${total}টি রেকর্ড · পৃষ্ঠা ${page}/${totalPages}` : `${total} records · Page ${page} of ${totalPages}`}</span>
      <div className="flex gap-2">
        <button type="button" disabled={busy || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-slate-600 px-3 py-2 font-bold disabled:opacity-40">{bn ? 'আগের পৃষ্ঠা' : 'Previous'}</button>
        <button type="button" disabled={busy || page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="rounded-lg border border-slate-600 px-3 py-2 font-bold disabled:opacity-40">{bn ? 'পরের পৃষ্ঠা' : 'Next'}</button>
      </div>
    </div>
    <p className="text-[10px] leading-5 text-slate-500">{bn ? 'গুরুত্বপূর্ণ: “পরিশোধিত” মানে Admin পেআউট সম্পন্ন হওয়ার বিষয়টি নিশ্চিত করেছেন এবং রেফারেন্স আইডি সংরক্ষণ করেছেন। এই মডিউল নিজে থেকে bKash/Nagad বা অন্য গেটওয়েতে টাকা পাঠায় না।' : 'Important: “Paid” records an Admin-confirmed payout and requires its transaction/reference ID. This module does not send money through bKash, Nagad or any other gateway.'}</p>
  </div>;
}
