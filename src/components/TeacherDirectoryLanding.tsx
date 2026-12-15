import { useMemo, useState } from 'react';
import { ArrowLeft, Award, BookOpen, Mail, MapPin, Phone, Search, Star, Users, X, PlayCircle, UserPlus } from 'lucide-react';
import type { SiteSettings, TeacherProfile } from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { isSafeImageSrc, normalizeHexColor, resolveCdnImageUrl } from '../utils/lmsLogic';
import type { AppLanguage } from '../i18n/translations';

interface TeacherDirectoryLandingProps { settings: SiteSettings; lang: AppLanguage; onBack: () => void; }
type FacultyCategory = 'all' | 'ielts' | 'spoken' | 'academic' | 'kids' | 'job';
const categories: { id: FacultyCategory; en: string; bn: string; terms: string[] }[] = [
 {id:'all',en:'Everyone',bn:'সবাই',terms:[]},
 {id:'ielts',en:'IELTS',bn:'IELTS',terms:['ielts']},
 {id:'spoken',en:'Spoken',bn:'স্পোকেন',terms:['spoken','conversation','fluency']},
 {id:'academic',en:'HSC / SSC',bn:'HSC / SSC',terms:['hsc','ssc','academic','grammar','writing']},
 {id:'kids',en:'Kids',bn:'Kids',terms:['kids','phonics','children']},
 {id:'job',en:'Job / Admission',bn:'চাকরি / ভর্তি',terms:['job','admission','career','bc s','bank']},
];
function splitList(value?: string): string[] { return (value || '').split(/[,，\n]/).map(x=>x.trim()).filter(Boolean); }
function teacherText(t: TeacherProfile) { return [t.name,t.nameBn,t.title,t.titleBn,t.specialty,t.specialtyBn,t.subjects,t.subjectsBn,t.bioBn,t.bioEn,t.campusLabel,t.location].filter(Boolean).join(' ').toLocaleLowerCase(); }
function videoEmbed(url?: string) {
 if(!url) return '';
 try {
  const parsed=new URL(url);
  if(parsed.hostname==='youtu.be') return 'https://www.youtube-nocookie.com/embed/'+parsed.pathname.slice(1);
  if(parsed.hostname.endsWith('youtube.com')) { const id=parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).pop(); return id ? 'https://www.youtube-nocookie.com/embed/'+id : ''; }
  if(parsed.hostname.endsWith('vimeo.com')) return 'https://player.vimeo.com/video/'+parsed.pathname.split('/').filter(Boolean).pop();
 } catch {}
 return '';
}
function FacultyCard({teacher,lang,accent,cdnBaseUrl,onOpen}:{teacher:TeacherProfile;lang:AppLanguage;accent:string;cdnBaseUrl?:string;onOpen:()=>void}) {
 const image=isSafeImageSrc(teacher.imageUrl)?resolveCdnImageUrl(teacher.imageUrl,cdnBaseUrl):'/aec-logo.png';
 const name=lang==='bn'?teacher.nameBn||teacher.name:teacher.name;
 const title=lang==='bn'?teacher.titleBn||teacher.title:teacher.title;
 const badge=lang==='bn'?teacher.specialtyBn||teacher.specialty:teacher.specialty;
 const subjects=splitList(lang==='bn'?teacher.subjectsBn||teacher.subjects:teacher.subjects||teacher.subjectsBn);
 const campus=teacher.campusLabel || teacher.location || (lang==='bn'?'অনলাইন':'Online');
 return <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-[1.65rem] border border-white/10 bg-gradient-to-b from-[#142039] to-[#0a1221] shadow-[0_14px_42px_rgba(0,0,0,.22)] transition-[border-color,box-shadow] duration-200 hover:border-orange-400/35 hover:shadow-[0_18px_48px_rgba(249,115,22,.10)]">
  <div className="relative overflow-hidden bg-[#101a2c] p-4 pb-0">
   <div className="pointer-events-none absolute inset-0" style={{background:`radial-gradient(ellipse at 50% 0%, ${accent}22 0%, transparent 66%)`}}/>
   <div className="relative mx-auto aspect-[4/3] w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-[0_12px_30px_rgba(0,0,0,.28)]">
    <img src={image} alt={name} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover object-[center_25%]"/>
   </div>
   <div className="relative mx-auto mt-3 flex min-h-7 max-w-full items-center justify-center">
    <span className="max-w-full truncate rounded-full border border-orange-300/20 bg-orange-400/10 px-3 py-1 text-[10px] font-extrabold tracking-wide text-orange-200">{badge || (lang==='bn'?'শিক্ষক':'FACULTY')}</span>
   </div>
   <div className="h-4"/>
  </div>
  <div className="flex flex-1 flex-col px-5 pb-5 pt-2">
   <div className="text-center">
    <h3 className="line-clamp-1 text-lg font-extrabold tracking-tight text-white">{name}</h3>
    <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-slate-400">{title}</p>
   </div>
   <div className="mt-3 flex min-h-8 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-y border-white/[.07] py-2 text-[11px] text-slate-300">
    <span className="inline-flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400"/>{Number(teacher.rating||0).toFixed(1)}</span>
    {teacher.experienceYears&&<span>{lang==='bn'?'অভিজ্ঞতা':'Experience'} {teacher.experienceYears} {lang==='bn'?'বছর':'yrs'}</span>}
    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-orange-300"/><span className="max-w-[125px] truncate">{campus}</span></span>
   </div>
   <div className="mt-4 flex min-h-[54px] flex-wrap content-start justify-center gap-1.5">
    {subjects.slice(0,3).map(s=><span key={s} className="rounded-lg border border-white/[.08] bg-white/[.045] px-2.5 py-1 text-[10px] text-slate-200">{s}</span>)}
    {subjects.length>3&&<span className="rounded-lg border border-orange-400/15 bg-orange-500/10 px-2.5 py-1 text-[10px] font-bold text-orange-200">+{subjects.length-3} {lang==='bn'?'আরও':'more'}</span>}
   </div>
   <div className="mt-auto flex items-center gap-2 pt-4">
    <button type="button" onClick={onOpen} className="flex-1 rounded-xl px-3 py-3 text-xs font-extrabold text-white shadow-sm transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101a2c]" style={{background:accent}}>{lang==='bn'?'প্রোফাইল দেখুন':'View Profile'}</button>
    {teacher.phone&&<a href={`tel:${teacher.phone.replace(/[^+\\d]/g,'')}`} aria-label={lang==='bn'?'ফোনে যোগাযোগ':'Call teacher'} className="rounded-xl border border-white/15 p-3 text-slate-200 transition-colors hover:border-orange-300/40 hover:bg-orange-400/10"><Phone className="h-4 w-4"/></a>}
    {!teacher.phone&&teacher.email&&<a href={`mailto:${teacher.email}`} aria-label="Email teacher" className="rounded-xl border border-white/15 p-3 text-slate-200 transition-colors hover:border-orange-300/40 hover:bg-orange-400/10"><Mail className="h-4 w-4"/></a>}
   </div>
  </div>
 </article>;
}
export function TeacherDirectoryLanding({settings,lang,onBack}:TeacherDirectoryLandingProps) {
 const [query,setQuery]=useState(''),[category,setCategory]=useState<FacultyCategory>('all'),[campus,setCampus]=useState('all'),[selected,setSelected]=useState<TeacherProfile|null>(null);
 const accent=normalizeHexColor(settings.themeColors?.primaryAccent,'#F97316');
 const pageCopy=settings.landingPageCopy?.['landing-teachers']||{};
 const cdnBaseUrl=settings.seoMeta?.cdnBaseUrl;
 const teachers=settings.teachers||SEED_SITE_SETTINGS.teachers||[];
 const activeTeachers=useMemo(()=>teachers.filter(t=>t.active!==false).slice().sort((a,b)=>Number(b.isFeatured===true)-Number(a.isFeatured===true)||(a.displayOrder??999)-(b.displayOrder??999)||a.name.localeCompare(b.name)),[teachers]);
 const founder=activeTeachers.find(t=>t.name.trim().toLocaleLowerCase()==='zahangir alom');
 const featured=founder || activeTeachers.find(t=>t.isFeatured===true);
 const faculty=activeTeachers.filter(t=>t.id!==featured?.id);
 const campusOptions=useMemo(()=>Array.from(new Set(activeTeachers.map(t=>t.campusLabel||t.location).filter((x):x is string=>Boolean(x)))),[activeTeachers]);
 const filtered=useMemo(()=>faculty.filter(t=>{
  const text=teacherText(t), term=query.trim().toLocaleLowerCase();
  const categoryMatch=category==='all'||categories.find(c=>c.id===category)?.terms.some(k=>text.includes(k));
  const label=t.campusLabel||t.location||'Online';
  const campusMatch=campus==='all'||(campus==='online'?/online|লাইভ|অনলাইন/i.test(label):label.toLocaleLowerCase().includes(campus.toLocaleLowerCase()));
  return categoryMatch&&campusMatch&&(!term||text.includes(term));
 }),[faculty,category,campus,query,lang]);
 const featuredMatches=featured&&(!query.trim()||teacherText(featured).includes(query.trim().toLocaleLowerCase()));
 const featuredBio=featured?(lang==='bn'?featured.bioBn||featured.bioEn:featured.bioEn||featured.bioBn):'';
 const video=videoEmbed(selected?.demoVideoUrl);
 const campusFilterOptions=campusOptions.map(label=>({value:label,label}));
 const openCourses=(teacher:TeacherProfile)=>splitList(teacher.courseIds);
 return <main className="min-h-[75vh] bg-[#050914] text-white">
  <section className="relative isolate overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(249,115,22,.18),transparent_58%),linear-gradient(145deg,#0b1426,#050914_65%)]">
   <div className="absolute inset-0 -z-10 opacity-30" style={{backgroundImage:'radial-gradient(rgba(255,255,255,.6) .7px, transparent .7px)',backgroundSize:'30px 30px'}}/>
   <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
    <button type="button" onClick={onBack} className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"><ArrowLeft className="h-4 w-4"/>{lang==='bn'?'হোম পেজে ফিরুন':'Back to Home'}</button>
    <div className="mx-auto max-w-3xl text-center"><span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[10px] font-extrabold tracking-[.2em]" style={{color:accent}}><Award className="h-3.5 w-3.5"/> ALOM’S ENGLISH CENTER</span>
     <h1 className="mt-5 text-balance text-3xl font-black leading-tight sm:text-5xl">{lang==='bn'?pageCopy.titleBn||'আমাদের শিক্ষক মণ্ডলী':pageCopy.titleEn||'Meet Our Expert Faculty'}</h1>
     <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">{lang==='bn'?pageCopy.descriptionBn||'অভিজ্ঞ শিক্ষক ও মেন্টরদের কাছ থেকে IELTS, Spoken English এবং একাডেমিক ইংরেজি শিখুন।':pageCopy.descriptionEn||'Learn IELTS, Spoken English and academic English with experienced teachers and dedicated mentors.'}</p>
     <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/25 px-4 py-2 text-xs text-slate-300"><BookOpen className="h-4 w-4" style={{color:accent}}/>{activeTeachers.length} {lang==='bn'?'জন সক্রিয় শিক্ষক':'active faculty members'}</div>
    </div>
   </div>
  </section>
  {featured&&featuredMatches&&<section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 sm:pt-14"><div className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.18em]" style={{color:accent}}><Award className="h-4 w-4"/> {lang==='bn'?'প্রতিষ্ঠাতা ও প্রধান মেন্টর':'Founder Spotlight'}</div>
   <article className="grid overflow-hidden rounded-[2rem] border border-orange-400/25 bg-[linear-gradient(135deg,#17243b_0%,#101a2d_58%,#0b1220_100%)] shadow-[0_24px_70px_rgba(0,0,0,.32)] lg:grid-cols-[minmax(260px,340px)_1fr]">
    <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden bg-[#0b1425] p-6 sm:p-8"><div className="pointer-events-none absolute inset-0" style={{background:`radial-gradient(ellipse at 50% 20%, ${accent}30 0%, transparent 70%)`}}/><div className="relative aspect-[4/5] w-full max-w-[250px] overflow-hidden rounded-[1.5rem] border border-orange-300/20 bg-slate-900 shadow-[0_18px_50px_rgba(0,0,0,.4)]"><img src={isSafeImageSrc(featured.imageUrl)?resolveCdnImageUrl(featured.imageUrl,cdnBaseUrl):'/aec-logo.png'} alt={featured.name} className="h-full w-full object-cover object-[center_20%]"/></div></div>
    <div className="flex flex-col justify-center p-6 sm:p-9"><span className="w-fit rounded-full border border-orange-400/30 bg-orange-400/10 px-3 py-1 text-[11px] font-bold text-orange-200">Founder &amp; Lead Mentor</span><h2 className="mt-4 text-3xl font-black">{lang==='bn'?featured.nameBn||featured.name:featured.name}</h2><p className="mt-1 text-sm font-semibold text-orange-300">{lang==='bn'?featured.titleBn||featured.title:featured.title}</p>{featuredBio&&<p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300">{featuredBio}</p>}
     <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-300"><span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400"/>{Number(featured.rating||0).toFixed(1)}</span><span>{featured.experienceYears||''} {lang==='bn'?'বছরের অভিজ্ঞতা':'years experience'}</span><span><MapPin className="mr-1 inline h-3.5 w-3.5"/>{featured.campusLabel||featured.location||'Online'}</span></div>
     <div className="mt-6 flex flex-wrap gap-3"><button onClick={()=>setSelected(featured)} className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-extrabold text-white">{lang==='bn'?'সম্পূর্ণ প্রোফাইল':'Full Profile'}</button>{videoEmbed(featured.demoVideoUrl)&&<button onClick={()=>setSelected(featured)} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-bold"><PlayCircle className="h-4 w-4"/> Demo Class</button>}{openCourses(featured).map(id=><a key={id} href={`/courses?course=${encodeURIComponent(id)}`} className="rounded-xl border border-white/15 px-4 py-3 text-sm font-bold">{lang==='bn'?'কোর্স দেখুন':'View Course'}</a>)}</div>
    </div>
   </article>
  </section>}
  <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
   <div className="mb-7 flex flex-col gap-4"><div><p className="text-xs font-extrabold uppercase tracking-[.18em]" style={{color:accent}}>{lang==='bn'?'আমাদের টিম':'OUR FACULTY'}</p><h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">{lang==='bn'?'আপনার শেখার সঙ্গী':'Your Learning Mentors'}</h2></div>
    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-3">
     <div className="flex flex-wrap gap-2">{categories.map(c=><button key={c.id} onClick={()=>setCategory(c.id)} className={`rounded-full px-3 py-2 text-xs font-bold transition ${category===c.id?'bg-orange-500 text-white':'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}>{lang==='bn'?c.bn:c.en}</button>)}</div>
     <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(220px,280px)]"><label className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={lang==='bn'?'নাম বা বিষয় লিখুন...':'Search by name or subject...'} className="h-11 w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-orange-400"/></label>
      <select value={campus} onChange={e=>setCampus(e.target.value)} className="h-11 rounded-xl border border-white/15 bg-[#111c30] px-3 text-sm text-white"><option value="all">{lang==='bn'?'সব ক্যাম্পাস':'All campuses'}</option><option value="online">{lang==='bn'?'অনলাইন লাইভ':'Online Live'}</option>{campusFilterOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
     </div>
    </div>
   </div>
   {filtered.length>0?<div className={`mx-auto grid w-full items-stretch gap-5 ${filtered.length===1 ? "max-w-md grid-cols-1" : filtered.length===2 ? "max-w-5xl grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>{filtered.map(teacher=><FacultyCard key={teacher.id} teacher={teacher} lang={lang} accent={accent} cdnBaseUrl={cdnBaseUrl} onOpen={()=>setSelected(teacher)}/>)}</div>:<div className="rounded-3xl border border-dashed border-white/15 bg-white/[.03] px-5 py-16 text-center"><Users className="mx-auto h-10 w-10 text-slate-500"/><h3 className="mt-4 text-lg font-bold">{query||category!=='all'||campus!=='all'?(lang==='bn'?'কোনো শিক্ষক পাওয়া যায়নি':'No teachers found'):(lang==='bn'?'শিক্ষক পরিচিতি শীঘ্রই প্রকাশিত হবে':'Faculty profiles are coming soon')}</h3><p className="mt-2 text-sm text-slate-400">{lang==='bn'?'অনুগ্রহ করে পরে আবার দেখুন।':'Please check back soon.'}</p></div>}
  </section>
  <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6"><div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-orange-400/20 bg-gradient-to-r from-orange-500/10 via-white/[.03] to-cyan-500/10 p-6 text-center sm:flex-row sm:text-left sm:p-8"><div><h2 className="text-xl font-extrabold">{lang==='bn'?'আমাদের সঙ্গে শিক্ষক হিসেবে যুক্ত হোন':'Join Our Faculty'}</h2><p className="mt-1 text-sm text-slate-300">{lang==='bn'?'দক্ষ শিক্ষক হিসেবে আবেদন পাঠান। যাচাই ও অনুমোদনের পরই প্রোফাইল প্রকাশ করা হবে।':'Apply to teach with us. Profiles are published only after review and approval.'}</p></div><a href="mailto:support@alomsenglishcenter.com?subject=Teacher%20Application%20-%20Alom%27s%20English%20Center" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-extrabold text-white"><UserPlus className="h-4 w-4"/>{lang==='bn'?'শিক্ষক হিসেবে আবেদন':'Apply as Teacher'}</a></div></section>
  {selected&&<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}><section role="dialog" aria-modal="true" aria-label={selected.name+' profile'} className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/15 bg-[#0c1729] p-5 shadow-2xl sm:p-8"><button onClick={()=>setSelected(null)} aria-label="Close profile" className="absolute right-4 top-4 rounded-full border border-white/15 p-2"><X className="h-4 w-4"/></button><div className="grid gap-5 sm:grid-cols-[180px_1fr]"><img src={isSafeImageSrc(selected.imageUrl)?resolveCdnImageUrl(selected.imageUrl,cdnBaseUrl):'/aec-logo.png'} alt={selected.name} className="h-44 w-44 rounded-2xl object-cover object-top"/><div className="pr-8"><h2 className="text-2xl font-black">{lang==='bn'?selected.nameBn||selected.name:selected.name}</h2><p className="mt-1 text-orange-300">{lang==='bn'?selected.titleBn||selected.title:selected.title}</p><p className="mt-3 text-sm leading-7 text-slate-300">{lang==='bn'?selected.bioBn||selected.bioEn:selected.bioEn||selected.bioBn}</p><div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-300"><span>★ {Number(selected.rating||0).toFixed(1)}</span><span>{selected.experienceYears} {lang==='bn'?'বছর অভিজ্ঞতা':'years experience'}</span><span>{selected.campusLabel||selected.location}</span></div></div></div>
   {video&&<div className="mt-6 overflow-hidden rounded-2xl border border-white/10"><div className="flex items-center gap-2 p-3 text-sm font-bold"><PlayCircle className="h-4 w-4 text-orange-400"/>Demo Class</div><div className="aspect-video"><iframe src={video} title={selected.name+' demo class'} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/></div></div>}
   <div className="mt-5 flex flex-wrap gap-2">{splitList(selected.subjects).map(s=><span key={s} className="rounded-full bg-white/5 px-3 py-1.5 text-xs">{s}</span>)}{openCourses(selected).map(id=><a key={id} href={`/courses?course=${encodeURIComponent(id)}`} className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold">{lang==='bn'?'কোর্স দেখুন':'View Course'} · {id}</a>)}</div>
   <div className="mt-6 flex gap-2">{selected.phone&&<a href={`tel:${selected.phone.replace(/[^+\d]/g,'')}`} className="rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-bold"><Phone className="mr-2 inline h-4 w-4"/>{lang==='bn'?'যোগাযোগ':'Contact'}</a>}{selected.email&&<a href={`mailto:${selected.email}`} className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold"><Mail className="mr-2 inline h-4 w-4"/>Email</a>}</div>
  </section></div>}
 </main>;
}
