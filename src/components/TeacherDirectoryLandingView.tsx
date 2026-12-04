import { ArrowLeft, Award, BookOpen, BriefcaseBusiness, GraduationCap, Languages, Mail, MapPin, Phone, Star } from 'lucide-react';
import type { SiteSettings } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';

interface Props {
  settings: SiteSettings;
  lang: AppLanguage;
  onBack: () => void;
}

export function TeacherDirectoryLandingView({ settings, lang, onBack }: Props) {
  const teachers = [...(settings.teachers || [])]
    .filter((teacher) => teacher.active)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const bn = lang === 'bn';

  return (
    <div className="min-h-[70vh] bg-[#050914] text-white">
      <section className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-900/50 via-[#081326] to-[#050914] px-4 py-14 sm:py-20">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative mx-auto max-w-7xl">
          <button type="button" onClick={onBack} className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-slate-300 hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" /> {bn ? 'হোমপেজে ফিরুন' : 'Back to Home'}
          </button>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-300">{bn ? "ALOM'S ENGLISH CENTER" : "ALOM'S ENGLISH CENTER"}</p>
          <h1 className="mt-3 text-3xl font-black sm:text-5xl">{bn ? 'আমাদের শিক্ষক মণ্ডলী' : 'Meet Our Teachers'}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
            {bn ? 'অভিজ্ঞ শিক্ষক ও মেন্টরদের পরিচিতি, যোগ্যতা এবং শিক্ষাদানের অভিজ্ঞতা এক জায়গায়।' : 'Meet the experienced teachers and mentors guiding your learning journey.'}
          </p>
          <div className="mt-7 flex flex-wrap gap-3 text-xs text-slate-300">
            <span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-4 py-2">{teachers.length} {bn ? 'জন সক্রিয় শিক্ষক' : 'active faculty members'}</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2">{bn ? 'IELTS · Spoken · Academic English' : 'IELTS · Spoken · Academic English'}</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
        {teachers.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-10 text-center">
            <GraduationCap className="mx-auto h-10 w-10 text-emerald-300" />
            <h2 className="mt-4 text-xl font-bold">{bn ? 'শিক্ষক পরিচিতি শীঘ্রই যুক্ত হবে' : 'Faculty profiles coming soon'}</h2>
            <p className="mt-2 text-sm text-slate-400">{bn ? 'অ্যাডমিন প্যানেল থেকে শিক্ষক পরিচিতি প্রকাশ করা হবে।' : 'Teacher profiles will appear here once published by the administrator.'}</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {teachers.map((teacher) => (
              <article key={teacher.id} className="group overflow-hidden rounded-3xl border border-white/10 bg-[#0C1425] shadow-xl transition duration-300 hover:-translate-y-1 hover:border-emerald-300/40">
                <div className="flex gap-4 border-b border-white/10 bg-gradient-to-r from-emerald-950/60 to-slate-900/40 p-5">
                  <img src={teacher.imageUrl || '/aec-logo.png'} alt={teacher.name} loading="lazy" className="h-24 w-24 shrink-0 rounded-2xl border border-emerald-300/30 bg-slate-800 object-cover" />
                  <div className="min-w-0 self-center">
                    <h2 className="text-lg font-extrabold">{teacher.name}</h2>
                    <p className="mt-1 text-sm font-semibold text-emerald-300">{teacher.specialty}</p>
                    <p className="mt-1 text-xs text-slate-400">{teacher.title}</p>
                    <div className="mt-2 flex items-center gap-1 text-xs text-amber-300"><Star className="h-3.5 w-3.5 fill-current" /> {Number(teacher.rating || 0).toFixed(1)} <span className="text-slate-500">· {teacher.studentsCount || 0}+ {bn ? 'শিক্ষার্থী' : 'learners'}</span></div>
                  </div>
                </div>
                <div className="space-y-3 p-5 text-sm">
                  {(teacher.bioBn || teacher.bioEn) && <p className="leading-7 text-slate-300">{bn ? teacher.bioBn || teacher.bioEn : teacher.bioEn || teacher.bioBn}</p>}
                  <div className="grid grid-cols-1 gap-2 text-xs text-slate-300">
                    {teacher.qualification && <p className="flex gap-2"><GraduationCap className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.qualification}</p>}
                    {teacher.experience && <p className="flex gap-2"><BriefcaseBusiness className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.experience}</p>}
                    {teacher.languages && <p className="flex gap-2"><Languages className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.languages}</p>}
                    {teacher.branch && <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.branch}</p>}
                    {teacher.courses && <p className="flex gap-2"><BookOpen className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.courses}</p>}
                    {teacher.achievements && <p className="flex gap-2"><Award className="h-4 w-4 shrink-0 text-amber-300" />{teacher.achievements}</p>}
                    {teacher.phone && <p className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.phone}</p>}
                    {teacher.email && <p className="flex gap-2"><Mail className="h-4 w-4 shrink-0 text-emerald-300" />{teacher.email}</p>}
                  </div>
                  {(teacher.facebookUrl || teacher.linkedinUrl) && <div className="flex gap-3 border-t border-white/10 pt-3 text-xs font-semibold text-emerald-300">{teacher.facebookUrl && <a href={teacher.facebookUrl} target="_blank" rel="noreferrer">Facebook ↗</a>}{teacher.linkedinUrl && <a href={teacher.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn ↗</a>}</div>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
