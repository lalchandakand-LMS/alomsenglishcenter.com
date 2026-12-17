import { useState } from 'react';
import { Award, CheckCircle2, Search, XCircle } from 'lucide-react';
import type { PublicCertificateVerification } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { toLocalizedDigits, UI_COPY, type AppLanguage } from '../i18n/translations';

interface CertificateVerifyViewProps {
  lang: AppLanguage;
}

export function CertificateVerifyView({ lang }: CertificateVerifyViewProps) {
  const [certIdInput, setCertIdInput] = useState('AEC-2026-1001');
  const [result, setResult] = useState<PublicCertificateVerification | null | undefined>(undefined);
  const [searching, setSearching] = useState(false);
  const t = UI_COPY[lang].cert;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certIdInput.trim()) return;
    setSearching(true);
    try {
      const res = await apiClient.verifyCertificate(certIdInput.trim());
      setResult(res.valid && res.certificate ? res.certificate : null);
    } catch {
      setResult(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Award className="w-6 h-6 text-[#1CAB55] shrink-0" />
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">{t.heading}</h1>
            <p className="text-sm text-slate-600">{t.subheading}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="cert-id-input" className="sr-only">
              Certificate ID
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="cert-id-input"
              type="text"
              value={certIdInput}
              onChange={(e) => setCertIdInput(e.target.value)}
              placeholder={t.placeholder}
              className="w-full h-11 pl-10 pr-4 border border-slate-200 rounded-lg text-sm font-mono uppercase focus:outline-none focus:border-[#1CAB55]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-11 px-5 bg-[#1CAB55] hover:bg-[#169148] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searching ? t.verifying : t.submit}
          </button>
        </form>

        {result === null && (
          <div className="mt-6 p-5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-rose-950">{t.notFound}</p>
              <p className="text-xs text-rose-800 mt-1">
                {lang === 'bn'
                  ? `"${certIdInput.trim().toUpperCase()}" আইডির কোনো সার্টিফিকেট পাওয়া যায়নি।`
                  : `No valid certificate matches ID "${certIdInput.trim().toUpperCase()}".`}
              </p>
            </div>
          </div>
        )}

        {result && (
          <div className="mt-6 p-6 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
              <span>{result.revoked ? t.revoked : t.verified}</span>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">{t.studentName}</dt>
                <dd className="font-bold text-slate-900 mt-0.5">{result.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">{t.certId}</dt>
                <dd className="font-mono font-semibold text-slate-900 mt-0.5">{result.certId}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">{t.program}</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{result.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">{t.scoreDate}</dt>
                <dd className="font-mono tabular-nums text-slate-900 mt-0.5">
                  {toLocalizedDigits(result.scorePercent, lang)}% · {result.issuedAtLabel}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </section>
  );
}
