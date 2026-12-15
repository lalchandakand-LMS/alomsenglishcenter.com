import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  BriefcaseBusiness,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Search,
  Star,
  Users,
} from 'lucide-react';
import type { SiteSettings, TeacherProfile } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { isSafeImageSrc, normalizeHexColor, resolveCdnImageUrl } from '../utils/lmsLogic';
import type { AppLanguage } from '../i18n/translations';

interface TeacherDirectoryLandingProps {
  settings: SiteSettings;
  lang: AppLanguage;
  onBack: () => void;
}

function splitList(value?: string): string[] {
  return (value || '').split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
}

function TeacherCard({ teacher, lang, accent, cdnBaseUrl }: {
  teacher: TeacherProfile;
  lang: AppLanguage;
  accent: string;
  cdnBaseUrl?: string;
}) {
  const image = isSafeImageSrc(teacher.imageUrl) ? resolveCdnImageUrl(teacher.imageUrl, cdnBaseUrl) : '/aec-logo.png';
  const name = lang === 'bn' ? teacher.nameBn || teacher.name : teacher.name;
  const title = lang === 'bn' ? teacher.titleBn || teacher.title : teacher.title;
  const specialty = lang === 'bn' ? teacher.specialtyBn || teacher.specialty : teacher.specialty;
  const bio = lang === 'bn' ? teacher.bioBn || teacher.bioEn : teacher.bioEn || teacher.bioBn;
  const subjects = splitList(lang === 'bn' ? teacher.subjectsBn || teacher.subjects : teacher.subjects || teacher.subjectsBn);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0D1424] shadow-[0_18px_60px_rgba(0,0,0,.22)] transition duration-300 hover:-translate-y-1 hover:border-white/25 hover:shadow-[0_24px_70px_rgba(0,0,0,.38)]">
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-800 to-slate-950 px-6 pt-7">
        <div className="absolute inset-0 opacity-30" style={{ background: `radial-gradient(circle at 50% 0%, ${accent} 0%, transparent 68%)` }} />
        <img
          src={image}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="relative mx-auto h-36 w-36 rounded-full border-4 border-white/15 object-cover shadow-2xl"
        />
        <div className="relative mx-auto mt-4 w-fit rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] font-bold text-white/90">
          {specialty}
        </div>
        <div className="h-5" />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="text-center">
          <h2 className="text-xl font-extrabold tracking-tight text-white">{name}</h2>
          <p className="mt-1 text-sm font-semibold" style={{ color: accent }}>{title}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {teacher.rating.toFixed(1)}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1"><Users className="h-3 w-3" /> {teacher.studentsCount.toLocaleString()} {lang === 'bn' ? 'শিক্ষার্থী' : 'learners'}</span>
          </div>
        </div>

        {bio && <p className="mt-4 text-sm leading-7 text-slate-300">{bio}</p>}

        <div className="mt-4 space-y-2 text-xs text-slate-300">
          {teacher.qualifications && <p className="flex items-start gap-2"><GraduationCap className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} /><span>{teacher.qualifications}</span></p>}
          {teacher.experienceYears && <p className="flex items-start gap-2"><BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} /><span>{teacher.experienceYears}</span></p>}
          {teacher.location && <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} /><span>{teacher.location}</span></p>}
        </div>

        {subjects.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.16em] text-slate-500">{lang === 'bn' ? 'যে বিষয়গুলো পড়ান' : 'Teaching areas'}</p>
            <div className="flex flex-wrap gap-1.5">
              {subjects.slice(0, 3).map((subject) => <span key={subject} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200">{subject}</span>)}
            </div>
          </div>
        )}

        {(teacher.email || teacher.phone) && (
          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            {teacher.phone && <a href={`tel:${teacher.phone.replace(/[^+\d]/g, '')}`} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-white transition hover:brightness-110" style={{ backgroundColor: accent }}><Phone className="h-3.5 w-3.5" /> {lang === 'bn' ? 'যোগাযোগ' : 'Contact'}</a>}
            {teacher.email && <a href={`mailto:${teacher.email}`} aria-label={lang === 'bn' ? `${name}-কে ইমেইল করুন` : `Email ${name}`} className="inline-flex items-center justify-center rounded-xl border border-white/15 px-3 py-2.5 text-slate-200 transition hover:bg-white/10"><Mail className="h-4 w-4" /></a>}
          </div>
        )}
      </div>
    </article>
  );
}

export function TeacherDirectoryLanding({ settings, lang, onBack }: TeacherDirectoryLandingProps) {
  const [query, setQuery] = useState('');
  const accent = normalizeHexColor(settings.themeColors?.primaryAccent, '#F97316');
  const pageCopy = settings.landingPageCopy?.['landing-teachers'] || {};
  const cdnBaseUrl = settings.seoMeta?.cdnBaseUrl;
  const teachers = settings.teachers || SEED_SITE_SETTINGS.teachers || [];
  const activeTeachers = useMemo(() => teachers.filter((teacher) => teacher.active), [teachers]);
  const filteredTeachers = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return activeTeachers;
    return activeTeachers.filter((teacher) => [
      teacher.name, teacher.nameBn, teacher.title, teacher.titleBn,
      teacher.specialty, teacher.specialtyBn, teacher.bioBn, teacher.bioEn,
      teacher.qualifications, teacher.subjects, teacher.subjectsBn, teacher.location,
    ].some((value) => value?.toLocaleLowerCase().includes(term)));
  }, [activeTeachers, query]);

  return (
    <main className="min-h-[75vh] bg-[#050914] text-white">
      <section className="relative isolate overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(249,115,22,.18),transparent_58%),linear-gradient(145deg,#0b1426,#050914_65%)]">
        <div className="absolute inset-0 -z-10 opacity-30" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.6) .7px, transparent .7px)', backgroundSize: '30px 30px' }} />
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
          <button type="button" onClick={onBack} className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" /> {lang === 'bn' ? 'হোম পেজে ফিরুন' : 'Back to Home'}
          </button>
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[10px] font-extrabold tracking-[.2em]" style={{ color: accent }}>
              <Award className="h-3.5 w-3.5" /> ALOM’S ENGLISH CENTER
            </span>
            <h1 className="mt-5 text-balance text-3xl font-black leading-tight sm:text-5xl">
              {lang === 'bn' ? pageCopy.titleBn || 'আমাদের শিক্ষক মণ্ডলী' : pageCopy.titleEn || 'Meet Our Expert Faculty'}
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
              {lang === 'bn'
                ? pageCopy.descriptionBn || 'অভিজ্ঞ শিক্ষক ও মেন্টরদের কাছ থেকে IELTS, Spoken English এবং একাডেমিক ইংরেজি শিখুন।'
                : pageCopy.descriptionEn || 'Learn IELTS, Spoken English and academic English with experienced teachers and dedicated mentors.'}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/25 px-4 py-2 text-xs text-slate-300">
              <BookOpen className="h-4 w-4" style={{ color: accent }} />
              {activeTeachers.length} {lang === 'bn' ? 'জন সক্রিয় শিক্ষক' : 'active faculty members'}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.18em]" style={{ color: accent }}>{lang === 'bn' ? 'আমাদের টিম' : 'OUR FACULTY'}</p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">{lang === 'bn' ? 'আপনার শেখার সঙ্গী' : 'Your Learning Mentors'}</h2>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={lang === 'bn' ? 'শিক্ষক বা বিষয় খুঁজুন...' : 'Search teachers or subjects...'} className="h-11 w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-white/35" />
          </label>
        </div>

        {filteredTeachers.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredTeachers.map((teacher) => <TeacherCard key={teacher.id} teacher={teacher} lang={lang} accent={accent} cdnBaseUrl={cdnBaseUrl} />)}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-white/15 bg-white/[.03] px-5 py-16 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-500" />
            <h3 className="mt-4 text-lg font-bold">{query ? (lang === 'bn' ? 'কোনো শিক্ষক পাওয়া যায়নি' : 'No teachers found') : (lang === 'bn' ? 'শিক্ষক পরিচিতি শীঘ্রই প্রকাশিত হবে' : 'Faculty profiles are coming soon')}</h3>
            <p className="mt-2 text-sm text-slate-400">{lang === 'bn' ? 'অনুগ্রহ করে পরে আবার দেখুন।' : 'Please check back soon.'}</p>
          </div>
        )}
      </section>
    </main>
  );
}
