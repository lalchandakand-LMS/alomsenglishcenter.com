import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Printer, RefreshCw, Search, Wallet } from 'lucide-react';
import { apiClient, ApiError } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';
import type { PaymentTransaction } from '../types/lms';
import { printPaymentReceipt } from '../utils/paymentReceipt';

type StudentOption = { uid: string; displayName: string; email: string; phone: string; branchId: string; branchName: string };
type LedgerData = Awaited<ReturnType<typeof apiClient.getStudentFeeLedger>>;

function money(value: number, lang: AppLanguage) {
  return new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-BD', { style: 'currency', currency: 'BDT', maximumFractionDigits: 0 }).format(value);
}

export function StudentFeeLedgerPanel({ lang }: { lang: AppLanguage }) {
  const bn = lang === 'bn';
  const now = new Date();
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [studentId, setStudentId] = useState('');
  const [periodType, setPeriodType] = useState<'month' | 'year'>('month');
  const [period, setPeriod] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [ledger, setLedger] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [courseId, setCourseId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket' | 'online'>('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.getStudentFeeLedgerStudents(search).then((result) => {
      if (!active) return;
      setStudents(result.students);
      setStudentId((current) => current || result.students[0]?.uid || '');
    }).catch((err) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load students.');
    });
    return () => { active = false; };
  }, [search]);

  const loadLedger = useCallback(async () => {
    if (!studentId || !period) { setLedger(null); return; }
    setLoading(true);
    setError('');
    try {
      const result = await apiClient.getStudentFeeLedger(studentId, periodType, period);
      setLedger(result);
      setCourseId((current) => result.enrollments.some((item) => item.courseId === current) ? current : (result.enrollments[0]?.courseId || ''));
    } catch (err) {
      setLedger(null);
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Unable to load student ledger.');
    } finally {
      setLoading(false);
    }
  }, [studentId, periodType, period]);

  useEffect(() => { void loadLedger(); }, [loadLedger]);

  const paymentGroups = useMemo(() => ledger?.payments ?? [], [ledger]);

  const collect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!studentId || !courseId || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const receipt = await apiClient.collectStudentFee({
        studentId, courseId, amountBdt: Number(amount), periodType, period, paymentMethod,
        reference: reference.trim() || undefined, note: note.trim() || undefined,
      });
      setNotice((bn ? 'পেমেন্ট রেকর্ড হয়েছে। রসিদ: ' : 'Payment recorded. Receipt: ') + receipt.receiptNumber);
      setAmount('');
      setReference('');
      setNote('');
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const print = () => window.print();

  return (
    <div className="student-fee-ledger space-y-5" data-testid="student-fee-ledger">
      <style>{`@media print { body * { visibility: hidden !important; } .student-fee-ledger, .student-fee-ledger * { visibility: visible !important; } .student-fee-ledger { position: absolute !important; inset: 0 !important; width: 100% !important; color: #111 !important; background: white !important; } .student-fee-ledger .no-print { display: none !important; } .student-fee-ledger .print-card { border: 1px solid #bbb !important; background: white !important; color: #111 !important; box-shadow: none !important; break-inside: avoid; } .student-fee-ledger .print-muted { color: #444 !important; } }`}</style>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{bn ? 'শিক্ষার্থী উপস্থিতি ও ফি লেজার' : 'Student Attendance & Fee Ledger'}</h2>
          <p className="mt-1 text-sm text-slate-500">{bn ? 'শিক্ষার্থীভিত্তিক মাসিক/বাৎসরিক হিসাব, অফলাইন কালেকশন ও প্রিন্ট' : 'Student-wise monthly/yearly records, offline collection and printable statements.'}</p>
        </div>
        <button type="button" onClick={print} disabled={!ledger} className="no-print inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"><Printer size={16}/>{bn ? 'প্রিন্ট / PDF' : 'Print / PDF'}</button>
      </header>

      <section className="no-print grid gap-3 rounded-2xl border border-slate-500/20 bg-slate-500/5 p-4 md:grid-cols-4">
        <label className="text-xs font-bold">{bn ? 'শিক্ষার্থী খুঁজুন' : 'Find student'}
          <div className="relative mt-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={bn ? 'নাম, ইমেইল বা ফোন' : 'Name, email or phone'} className="w-full rounded-xl border border-slate-500/20 bg-transparent py-2.5 pl-9 pr-3 text-sm"/></div>
        </label>
        <label className="text-xs font-bold">{bn ? 'শিক্ষার্থী' : 'Student'}
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"><option value="">{bn ? 'শিক্ষার্থী নির্বাচন' : 'Select student'}</option>{students.map((item) => <option key={item.uid} value={item.uid}>{item.displayName} · {item.phone || item.email}</option>)}</select>
        </label>
        <label className="text-xs font-bold">{bn ? 'হিসাবের ধরন' : 'Record period'}
          <select value={periodType} onChange={(e) => { setPeriodType(e.target.value as 'month' | 'year'); setPeriod(e.target.value === 'year' ? String(now.getFullYear()) : `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`); }} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"><option value="month">{bn ? 'মাসিক' : 'Monthly'}</option><option value="year">{bn ? 'বাৎসরিক' : 'Yearly'}</option></select>
        </label>
        <label className="text-xs font-bold">{bn ? 'মাস / বছর' : 'Month / Year'}
          <input type={periodType === 'month' ? 'month' : 'number'} min={periodType === 'year' ? '2000' : undefined} max={periodType === 'year' ? '2100' : undefined} value={period} onChange={(e) => setPeriod(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"/>
        </label>
      </section>

      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/5 p-3 text-sm text-rose-500">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/5 p-3 text-sm text-emerald-600">{notice}</p>}
      {loading && <p className="text-sm text-slate-500">{bn ? 'হিসাব লোড হচ্ছে…' : 'Loading ledger…'}</p>}

      {ledger && <>
        <section className="print-card rounded-2xl border border-slate-500/20 bg-slate-500/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-wide text-orange-500">Alom's English Center</p><h3 className="mt-1 text-lg font-black">{ledger.student.displayName}</h3><p className="print-muted text-xs text-slate-500">{ledger.student.email} · {ledger.student.phone} · {ledger.student.branchName || '—'}</p></div>
            <div className="text-right"><p className="text-xs text-slate-500">{periodType === 'month' ? (bn ? 'মাসিক স্টেটমেন্ট' : 'Monthly statement') : (bn ? 'বাৎসরিক স্টেটমেন্ট' : 'Yearly statement')}</p><strong>{period}</strong></div>
          </div>
        </section>
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [bn ? 'যাচাইকৃত জমা' : 'Verified collected', money(ledger.totals.verifiedBdt, lang)],
            [bn ? 'যাচাই অপেক্ষমাণ' : 'Pending online', money(ledger.totals.pendingBdt, lang)],
            [bn ? 'উপস্থিত' : 'Present', String(ledger.totals.attendance.present)],
            [bn ? 'অনুপস্থিত' : 'Absent', String(ledger.totals.attendance.absent)],
          ].map(([label, value]) => <div key={label} className="print-card rounded-xl border border-slate-500/20 bg-slate-500/5 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-black">{value}</p></div>)}
        </section>

        <section className="no-print rounded-2xl border border-orange-400/30 bg-orange-500/5 p-4">
          <h3 className="mb-3 flex items-center gap-2 font-black"><Wallet size={17}/>{bn ? 'নতুন ফি কালেকশন' : 'Collect fee payment'}</h3>
          <form onSubmit={collect} className="grid gap-3 md:grid-cols-3">
            <label className="text-xs font-bold">{bn ? 'কোর্স' : 'Enrolled course'}<select required value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"><option value="">{bn ? 'কোর্স নির্বাচন' : 'Select course'}</option>{ledger.enrollments.map((item) => <option key={item.courseId} value={item.courseId}>{item.courseTitle}</option>)}</select></label>
            <label className="text-xs font-bold">{bn ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT)'}<input required type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm" placeholder="1500"/></label>
            <label className="text-xs font-bold">{bn ? 'পেমেন্ট মাধ্যম' : 'Payment method'}<select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"><option value="cash">Cash</option><option value="bank">Bank</option><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="rocket">Rocket</option><option value="online">Online</option></select></label>
            <label className="text-xs font-bold">{bn ? 'ট্রানজেকশন রেফারেন্স (ঐচ্ছিক)' : 'Transaction reference (optional)'}<input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"/></label>
            <label className="text-xs font-bold md:col-span-2">{bn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}<input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-500/20 bg-transparent p-2.5 text-sm"/></label>
            <button disabled={saving || !studentId || !courseId || !amount} className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <RefreshCw className="h-4 w-4 animate-spin"/> : <Wallet size={16}/>} {bn ? 'পেমেন্ট সংরক্ষণ ও রসিদ তৈরি' : 'Save payment & create receipt'}</button>
          </form>
        </section>

        <section className="print-card overflow-hidden rounded-2xl border border-slate-500/20">
          <div className="border-b border-slate-500/20 p-4"><h3 className="font-black">{bn ? 'পেমেন্ট হিসাব' : 'Payment statement'}</h3></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead><tr className="bg-slate-500/5 text-slate-500"><th className="p-3">{bn ? 'তারিখ' : 'Date'}</th><th className="p-3">{bn ? 'কোর্স' : 'Course'}</th><th className="p-3">{bn ? 'মাধ্যম' : 'Method'}</th><th className="p-3">{bn ? 'রসিদ / রেফারেন্স' : 'Receipt / Reference'}</th><th className="p-3">{bn ? 'পরিমাণ' : 'Amount'}</th><th className="p-3">{bn ? 'অবস্থা' : 'Status'}</th><th className="no-print p-3">{bn ? 'রসিদ' : 'Receipt'}</th></tr></thead><tbody>{paymentGroups.map((item) => <tr key={item.id} className="border-t border-slate-500/10"><td className="p-3">{item.createdAt.slice(0,10)}</td><td className="p-3">{item.courseTitle}</td><td className="p-3 uppercase">{item.paymentMethod}</td><td className="p-3 font-mono">{item.receiptNumber}</td><td className="p-3 font-bold">{money(item.amountBdt, lang)}</td><td className="p-3 capitalize">{item.status}</td><td className="no-print p-3"><button type="button" onClick={() => printPaymentReceipt({ id: item.id, txId: item.receiptNumber, userId: ledger.student.uid, studentName: ledger.student.displayName, studentEmail: ledger.student.email, studentPhone: ledger.student.phone, courseId: item.courseId, courseTitle: item.courseTitle, gateway: item.paymentMethod, amountBdt: item.amountBdt, status: item.status as PaymentTransaction['status'], createdAt: item.createdAt, verifiedAt: item.verifiedAt, verificationNote: item.note })} className="rounded-lg border border-orange-400/30 px-2 py-1 font-bold text-orange-600">{bn ? 'রসিদ' : 'Receipt'}</button></td></tr>)}</tbody></table></div>
          {paymentGroups.length === 0 && <p className="p-4 text-sm text-slate-500">{bn ? 'এই সময়ের কোনো পেমেন্ট রেকর্ড নেই।' : 'No payments recorded for this period.'}</p>}
        </section>

        <section className="print-card overflow-hidden rounded-2xl border border-slate-500/20">
          <div className="border-b border-slate-500/20 p-4"><h3 className="font-black">{bn ? 'উপস্থিতির হিসাব' : 'Attendance statement'}</h3><p className="print-muted mt-1 text-xs text-slate-500">{bn ? 'মোট' : 'Total'}: {ledger.totals.attendance.total} · {bn ? 'দেরি' : 'Late'}: {ledger.totals.attendance.late} · {bn ? 'ছুটি' : 'Excused'}: {ledger.totals.attendance.excused}</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead><tr className="bg-slate-500/5 text-slate-500"><th className="p-3">{bn ? 'তারিখ' : 'Date'}</th><th className="p-3">{bn ? 'কোর্স' : 'Course'}</th><th className="p-3">{bn ? 'মোড' : 'Mode'}</th><th className="p-3">{bn ? 'অবস্থা' : 'Status'}</th><th className="p-3">{bn ? 'শিক্ষক' : 'Teacher'}</th></tr></thead><tbody>{ledger.attendance.map((item) => <tr key={item.id} className="border-t border-slate-500/10"><td className="p-3">{item.sessionDate}</td><td className="p-3">{item.courseTitle}</td><td className="p-3 capitalize">{item.mode}</td><td className="p-3 capitalize">{item.status}</td><td className="p-3">{item.teacherName || '—'}</td></tr>)}</tbody></table></div>
          {ledger.attendance.length === 0 && <p className="p-4 text-sm text-slate-500">{bn ? 'এই সময়ের কোনো উপস্থিতির রেকর্ড নেই।' : 'No attendance records for this period.'}</p>}
        </section>
        <p className="print-muted text-right text-[10px] text-slate-500">{bn ? 'প্রতিষ্ঠানের রেকর্ড থেকে তৈরি' : 'Generated from institute records'} · {new Date().toLocaleString()}</p>
      </>}
      {!ledger && !loading && !error && <div className="rounded-2xl border border-dashed border-slate-500/30 p-8 text-center text-sm text-slate-500">{bn ? 'হিসাব দেখতে একজন শিক্ষার্থী নির্বাচন করুন।' : 'Select a student to view their attendance and fee statement.'}</div>}
    </div>
  );
}
