import { useCallback, useEffect, useMemo, useState } from 'react';
import { IdCard, Printer, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiClient } from '../lib/apiClient';

interface IssuedStudentCard {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  email: string;
  phone: string;
  branchId: string;
  photoUrl: string;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  admissionDate: string;
  status: 'active' | 'completed' | string;
  verifyUrl: string;
}

export function AdminStudentIdCardsTab() {
  const [cards, setCards] = useState<IssuedStudentCard[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.getStudentIdCards();
      setCards(result.cards);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Student ID Card register could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  const filteredCards = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return cards;
    return cards.filter((card) =>
      [card.studentName, card.studentId, card.email, card.phone, card.courseName, card.batchName, card.branchId]
        .some((value) => value.toLowerCase().includes(query))
    );
  }, [cards, search]);

  return (
    <section className="space-y-5" data-testid="admin-student-id-card-register">
      <div className="rounded-2xl border border-orange-400/20 bg-gradient-to-br from-[#21170f] to-[#101827] p-5 sm:p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-orange-500/15 text-orange-300 flex items-center justify-center">
            <IdCard className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold">Student ID Card Register</h2>
            <p className="text-xs text-slate-300 mt-1">Approved admissions only · Signed verification links · Print-ready register</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold">{cards.length} issued cards</span>
          <button type="button" onClick={() => window.print()} disabled={!filteredCards.length} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-orange-500 disabled:opacity-40">
            <Printer className="h-4 w-4" /> Print register
          </button>
          <button type="button" onClick={() => void loadCards()} disabled={loading} aria-label="Refresh ID card register" className="rounded-xl border border-white/15 p-2.5 text-white hover:bg-white/10 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/30 px-3 py-2.5 text-slate-300">
        <Search className="h-4 w-4 shrink-0" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search student, ID, phone, course or batch..." className="w-full bg-transparent text-sm text-current outline-none placeholder:text-slate-500" />
      </label>

      {error && <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
      {loading ? (
        <div className="rounded-2xl border border-white/10 p-8 text-center text-sm text-slate-400">Loading issued student cards…</div>
      ) : filteredCards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-slate-400">{cards.length ? 'No student cards match your search.' : 'No approved student ID cards have been issued yet.'}</div>
      ) : (
        <div className="student-id-print-grid grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredCards.map((card) => (
            <article key={card.enrollmentId} className="student-id-print-card overflow-hidden rounded-2xl border border-orange-400/20 bg-[#101827] text-white shadow-lg">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#332014] to-[#14243a] px-4 py-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-orange-300" />
                  <span className="text-xs font-extrabold tracking-wide">ALOM’S ENGLISH CENTER</span>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase ${card.status === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-sky-500/15 text-sky-300'}`}>{card.status}</span>
              </div>
              <div className="grid grid-cols-[64px_minmax(0,1fr)_88px] gap-3 p-4 items-center">
                <div className="h-24 w-[76px] overflow-hidden rounded-xl border border-white/15 bg-white/5 flex items-center justify-center">
                  {card.photoUrl ? <img src={card.photoUrl} alt={card.studentName} className="h-full w-full object-cover" /> : <span className="text-2xl font-black text-orange-300">{card.studentName.slice(0, 1).toUpperCase() || 'A'}</span>}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="truncate text-base font-extrabold">{card.studentName || 'AEC Student'}</h3>
                  <p className="text-xs text-orange-200">Student ID: <strong className="font-mono">{card.studentId}</strong></p>
                  <p className="break-all text-[11px] text-slate-400">{card.email}{card.phone ? ` · ${card.phone}` : ''}</p>
                  <p className="text-xs text-slate-200">{card.courseName}</p>
                  <p className="text-[11px] text-slate-400">{card.batchName || 'Batch not assigned'} · {card.branchId || 'Main branch'}</p>
                </div>
                <div className="flex flex-col items-center gap-1 rounded-lg bg-white p-1.5 text-slate-900">
                  <QRCodeSVG value={card.verifyUrl} size={76} level="M" includeMargin aria-label={`QR verification for ${card.studentName}`} />
                  <span className="text-[8px] font-extrabold tracking-wide">SCAN TO VERIFY</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
                <span>Admission: {card.admissionDate ? new Date(card.admissionDate).toLocaleDateString() : '—'}</span>
                <a href={card.verifyUrl} target="_blank" rel="noreferrer" className="font-bold text-orange-300 underline underline-offset-2">Open verification record ↗</a>
              </div>
            </article>
          ))}
        </div>
      )}
      <style>{`@media print {
        body { background: #fff !important; }
        body * { visibility: hidden !important; }
        [data-testid="admin-student-id-card-register"],
        [data-testid="admin-student-id-card-register"] * { visibility: visible !important; }
        [data-testid="admin-student-id-card-register"] { position: absolute; inset: 0; width: 100%; padding: 0; }
        [data-testid="admin-student-id-card-register"] > :not(.student-id-print-grid):not(style) { display: none !important; }
        .student-id-print-grid { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .student-id-print-card { break-inside: avoid; box-shadow: none !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }`}</style>
    </section>
  );
}
