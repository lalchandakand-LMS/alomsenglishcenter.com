import { useEffect, useState } from 'react';
import type { Certificate } from '../types/lms';
import type { apiClient } from '../lib/apiClient';

type AdminApi = typeof apiClient;

export function AdminCertificatesPanel({
  adminApi,
  onNotify,
}: {
  adminApi: AdminApi;
  onNotify: (message: string) => void;
}) {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'revoked'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editing, setEditing] = useState<Certificate | null>(null);
  const [form, setForm] = useState({ studentName: '', courseTitle: '', issuedAtLabel: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminApi.getAdminCertificates({ page, limit: 25, search, status })
      .then((result) => {
        if (!active) return;
        setCertificates(result.certificates);
        setTotal(result.total);
        setPages(Math.max(1, result.totalPages));
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load certificates.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adminApi, page, search, status, refreshKey]);

  const startEdit = (certificate: Certificate) => {
    setEditing(certificate);
    setForm({
      studentName: certificate.studentName,
      courseTitle: certificate.courseTitle,
      issuedAtLabel: certificate.issuedAtLabel,
    });
  };

  const saveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    try {
      await adminApi.updateAdminCertificate(editing.certId, form);
      onNotify(`Certificate ${editing.certId} updated.`);
      setEditing(null);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update certificate.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-orange-500/20 bg-slate-950/25 p-4 sm:p-6" data-testid="admin-certificates-workspace">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black">Issued Digital Certificates</h2>
          <p className="mt-1 text-xs text-slate-400">Search, edit, revoke and restore issued certificates.</p>
        </div>
        <span className="rounded-full bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-300">{total} certificates</span>
      </div>

      {editing && (
        <form onSubmit={saveEdit} className="grid grid-cols-1 gap-3 rounded-xl border border-orange-400/25 bg-orange-500/5 p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold">Student name
            <input required maxLength={191} value={form.studentName} onChange={(event) => setForm((current) => ({ ...current, studentName: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/30 bg-slate-900 px-3 text-sm text-white" />
          </label>
          <label className="space-y-1 text-xs font-semibold">Course title
            <input required maxLength={255} value={form.courseTitle} onChange={(event) => setForm((current) => ({ ...current, courseTitle: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/30 bg-slate-900 px-3 text-sm text-white" />
          </label>
          <label className="space-y-1 text-xs font-semibold">Issue date label
            <input required maxLength={120} value={form.issuedAtLabel} onChange={(event) => setForm((current) => ({ ...current, issuedAtLabel: event.target.value }))} className="h-10 w-full rounded-lg border border-slate-500/30 bg-slate-900 px-3 text-sm text-white" />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="submit" disabled={saving} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save certificate'}</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-500/30 px-4 py-2 text-xs font-bold">Cancel</button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search certificate ID, student or course…" aria-label="Search certificates" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-500/30 bg-slate-900 px-3 text-sm text-white" />
        <select value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} aria-label="Filter certificates by status" className="h-10 rounded-lg border border-slate-500/30 bg-slate-900 px-3 text-sm text-white">
          <option value="all">All certificates</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
      {loading ? <p className="py-6 text-center text-sm text-slate-400">Loading certificates…</p>
        : certificates.length === 0 ? <p className="rounded-xl border border-dashed border-slate-500/30 p-8 text-center text-sm text-slate-400">No certificates match this search.</p>
        : <div className="space-y-2">
          {certificates.map((certificate) => (
            <article key={certificate.id} className="flex flex-col gap-3 rounded-xl border border-slate-500/20 bg-slate-900/45 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-words font-mono text-xs font-bold text-emerald-300">{certificate.certId} <span className="font-sans text-white">— {certificate.studentName}</span></p>
                <p className="mt-1 text-xs text-slate-400">{certificate.courseTitle} · {certificate.scorePercent}% · {certificate.issuedAtLabel}</p>
                <p className={`mt-1 text-[10px] font-bold ${certificate.revoked ? 'text-rose-300' : 'text-emerald-300'}`}>{certificate.revoked ? 'Revoked' : 'Active'}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" onClick={() => startEdit(certificate)} className="rounded-lg bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-300">Edit</button>
                <button type="button" onClick={async () => {
                  try {
                    await adminApi.toggleCertificateRevoke(certificate.certId, !certificate.revoked);
                    onNotify(`Certificate ${certificate.certId} ${certificate.revoked ? 'restored' : 'revoked'}.`);
                    setRefreshKey((value) => value + 1);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Unable to update certificate.');
                  }
                }} className={`rounded-lg px-3 py-2 text-xs font-bold ${certificate.revoked ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                  {certificate.revoked ? 'Restore' : 'Revoke'}
                </button>
              </div>
            </article>
          ))}
        </div>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-500/15 pt-3">
        <span className="text-xs text-slate-400">Page {total === 0 ? 0 : page} / {pages} · 25 per page</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-bold disabled:opacity-40">Previous</button>
          <button type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-bold disabled:opacity-40">Next</button>
        </div>
      </div>
    </section>
  );
}
