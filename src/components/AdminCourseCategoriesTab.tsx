import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Award, BookOpen, BriefcaseBusiness, Check, Code2, GraduationCap, GripVertical, Grid2X2, Headphones, Languages, Lightbulb, List, Mic, MonitorPlay, PenLine, Plus, Save, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import type { CategoryDefinition, Course, SiteSettings } from '../types/lms';
import { usePortalTheme } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface Props { draft: SiteSettings; setDraft: Dispatch<SetStateAction<SiteSettings>>; courses: Course[]; courseStats?: { totalCourses: number; categoryCounts: Record<string, number> } | null; saving: boolean; onSave: () => Promise<boolean>; lang: AppLanguage; }
const ICONS = [
  ['graduation', GraduationCap, '#38BDF8'], ['mic', Mic, '#F472B6'], ['pen', PenLine, '#F59E0B'], ['book', BookOpen, '#A78BFA'],
  ['sparkles', Sparkles, '#4ADE80'], ['headphones', Headphones, '#2DD4BF'], ['award', Award, '#FB923C'], ['briefcase', BriefcaseBusiness, '#C084FC'],
  ['languages', Languages, '#60A5FA'], ['monitor', MonitorPlay, '#34D399'], ['lightbulb', Lightbulb, '#FBBF24'], ['code', Code2, '#818CF8'], ['star', Star, '#FACC15'],
] as const;
const PRESETS = [['Ocean','#38BDF8','#2563EB'],['Violet','#A78BFA','#7C3AED'],['Sunset','#FB923C','#E11D48'],['Emerald','#4ADE80','#059669'],['Rose','#FB7185','#BE123C'],['Gold','#FBBF24','#D97706']] as const;
const slugify = (v: string) => v.toLowerCase().trim().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const getIcon = (id?: string) => ICONS.find(x => x[0] === (id || '').toLowerCase()) || ICONS[3];
const normalizeCategory = (value: unknown) => String(value || '').trim().toLowerCase();
const countCourses = (cat: CategoryDefinition, courses: Course[], stats?: { categoryCounts: Record<string, number> } | null) => {
  if (stats) return [...new Set([cat.slug, cat.nameEn, cat.id].map(normalizeCategory).filter(Boolean))]
    .reduce((total, key) => total + Number(stats.categoryCounts[key] || 0), 0);
  return courses.filter(c => !c.trashed && [cat.slug,cat.nameEn,cat.id].some(k => normalizeCategory(c.category) === normalizeCategory(k))).length;
};

export function AdminCourseCategoriesTab({ draft, setDraft, courses, courseStats, saving, onSave, lang }: Props) {
  const { panelCls, inputCls, mutedText } = usePortalTheme();
  const cats = useMemo(() => [...(draft.categories || [])].sort((a,b)=>(a.order||0)-(b.order||0)), [draft.categories]);
  const [selectedId,setSelectedId] = useState(cats[0]?.id || '');
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState<'all'|'live'|'hidden'>('all');
  const [view,setView] = useState<'list'|'grid'>('list');
  const [tab,setTab] = useState<'info'|'design'|'display'|'seo'>('info');
  const [baseline,setBaseline] = useState(JSON.stringify(draft.categories || []));
  const [slugTouched,setSlugTouched] = useState(false);
  const [deleteBlocked,setDeleteBlocked] = useState(false);
  const [dragging,setDragging] = useState<string|null>(null);
  const bn = lang === 'bn';
  const selected = cats.find(c=>c.id===selectedId) || cats[0];
  const dirty = JSON.stringify(draft.categories || []) !== baseline;
  const totalCourses = courseStats?.totalCourses ?? courses.filter(c=>!c.trashed).length;
  const live = cats.filter(c=>c.active!==false).length;
  useEffect(()=>{ if (!selectedId && cats[0]) setSelectedId(cats[0].id); else if(selectedId && !cats.some(c=>c.id===selectedId)) setSelectedId(cats[0]?.id||''); },[cats,selectedId]);

  const patch = (id:string, changes:Partial<CategoryDefinition>) => setDraft(prev=>({...prev,categories:(prev.categories||[]).map(c=>c.id===id?{...c,...changes}:c)}));
  const reorder = (fromId:string,toId:string) => {
    const next=[...cats], from=next.findIndex(c=>c.id===fromId), to=next.findIndex(c=>c.id===toId);
    if(from<0||to<0||from===to)return; const [item]=next.splice(from,1); next.splice(to,0,item);
    setDraft(prev=>({...prev,categories:next.map((c,i)=>({...c,order:i+1}))}));
  };
  const add = () => {
    const stamp=Date.now(), item:CategoryDefinition={id:'cat-'+stamp,slug:'new-category-'+stamp,nameBn:'নতুন ক্যাটাগরি',nameEn:'New Category',badge:'NEW',icon:'book',colorFrom:'#38BDF8',colorTo:'#2563EB',active:true,order:cats.length+1};
    setDraft(prev=>({...prev,categories:[...(prev.categories||[]),item]})); setSelectedId(item.id); setTab('info'); setSlugTouched(false);
  };
  const remove = () => {
    if(!selected)return;
    const count=countCourses(selected,courses,courseStats);
    if(count){setDeleteBlocked(true);return;}
    setDraft(prev=>({...prev,categories:(prev.categories||[]).filter(c=>c.id!==selected.id)}));
  };
  const filtered=cats.filter(c=>(filter==='all'||(filter==='live'?c.active!==false:c.active===false)) && (c.nameBn+' '+c.nameEn+' '+c.slug+' '+c.badge).toLowerCase().includes(query.toLowerCase()));
  const Icon = selected ? getIcon(selected.icon)[1] : BookOpen;
  const selectedCount=selected?countCourses(selected,courses,courseStats):0;

  return <section className="space-y-4 pb-24" data-testid="admin-course-categories">
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {[['মোট ক্যাটাগরি',cats.length,'text-sky-400'],['ওয়েবসাইটে লাইভ',live,'text-emerald-400'],['মোট কোর্স',totalCourses,'text-violet-400'],['লুকানো',cats.length-live,'text-orange-400']].map(([label,value,color])=><div key={String(label)} className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[.07] to-transparent p-4"><p className={'text-[11px] '+mutedText}>{bn ? String(label) : ({ 'মোট ক্যাটাগরি': 'Total categories', 'ওয়েবসাইটে লাইভ': 'Live on website', 'মোট কোর্স': 'Total courses', 'লুকানো': 'Hidden' } as Record<string, string>)[String(label)]}</p><p className={'mt-1 text-2xl font-black tabular-nums '+color}>{value}</p></div>)}
    </div>
    <div className={'flex flex-col md:flex-row gap-3 rounded-2xl border p-3 '+panelCls}>
      <label className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 opacity-50"/><input aria-label="Search categories" value={query} onChange={e=>setQuery(e.target.value)} placeholder={bn?'ক্যাটাগরি খুঁজুন…':'Search categories…'} className={'h-10 w-full rounded-xl border pl-9 pr-3 '+inputCls}/></label>
      <div className="flex gap-1 rounded-xl border border-white/10 p-1">{(['all','live','hidden'] as const).map(v=><button key={v} onClick={()=>setFilter(v)} className={'rounded-lg px-3 text-[11px] font-bold '+(filter===v?'bg-orange-500 text-white':'opacity-60')}>{v==='all'?(bn?'সব':'All'):v==='live'?(bn?'লাইভ':'Live'):(bn?'লুকানো':'Hidden')}</button>)}</div>
      <div className="flex gap-1 rounded-xl border border-white/10 p-1"><button aria-label="List view" onClick={()=>setView('list')} className={'rounded-lg p-2 '+(view==='list'?'bg-white/15 text-orange-400':'opacity-60')}><List className="h-4 w-4"/></button><button aria-label="Grid view" onClick={()=>setView('grid')} className={'rounded-lg p-2 '+(view==='grid'?'bg-white/15 text-orange-400':'opacity-60')}><Grid2X2 className="h-4 w-4"/></button></div>
      <button onClick={add} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 text-xs font-black text-white"><Plus className="h-4 w-4"/>{bn?'নতুন ক্যাটাগরি':'New Category'}</button>
    </div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(320px,3fr)]">
      <div className={view==='grid'?'grid gap-3 sm:grid-cols-2':'overflow-hidden rounded-2xl border border-white/10'}>
        {filtered.map(cat=>{const ItemIcon=getIcon(cat.icon)[1], count=countCourses(cat,courses,courseStats);return <article key={cat.id} draggable={view==='list'} onDragStart={()=>setDragging(cat.id)} onDragOver={e=>e.preventDefault()} onDrop={()=>{if(dragging)reorder(dragging,cat.id);setDragging(null)}} onDragEnd={()=>setDragging(null)} className={'flex min-w-0 items-center gap-3 border-b border-white/[.07] p-3 transition hover:bg-white/[.04] '+(view==='grid'?'rounded-xl border border-white/10':'')+(selected?.id===cat.id?' bg-orange-500/[.08] ring-1 ring-inset ring-orange-400/40':'')}>
          <span className="cursor-grab opacity-40"><GripVertical className="h-4 w-4"/></span>
          <button onClick={()=>{setSelectedId(cat.id);setTab('info');setSlugTouched(false)}} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-lg" style={{backgroundImage:'linear-gradient(135deg,'+cat.colorFrom+','+cat.colorTo+')'}}><ItemIcon className="h-5 w-5"/></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-extrabold">{cat.nameBn||cat.nameEn}</span><span className={'block truncate text-[11px] '+mutedText}>{cat.nameEn}</span></span>
            <span className="hidden rounded-full border border-white/10 px-2 py-1 text-[9px] font-black sm:inline-flex">{cat.badge}</span>
            <span className="hidden min-w-10 text-right text-xs font-bold tabular-nums md:block">{count}<small className={'block '+mutedText}>{bn?'কোর্স':'courses'}</small></span>
          </button>
          <button role="switch" aria-checked={cat.active!==false} aria-label={'Toggle '+cat.nameEn} onClick={()=>patch(cat.id,{active:cat.active===false})} className={'relative h-6 w-11 shrink-0 rounded-full '+(cat.active!==false?'bg-emerald-500':'bg-slate-500/50')}><span className={'absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all '+(cat.active!==false?'left-6':'left-1')}/></button>
        </article>})}
        {!filtered.length&&<div className="p-10 text-center text-sm opacity-60">{bn?'কোনো ক্যাটাগরি পাওয়া যায়নি':'No categories found'}</div>}
      </div>
      <aside className={'min-w-0 self-start rounded-2xl border p-4 shadow-2xl xl:sticky xl:top-4 '+panelCls}>
        {!selected?<p className="py-10 text-center text-sm opacity-60">Select a category</p>:<>
          <div className="mb-3 flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-widest text-orange-400">Live Inspector</p><h3 className="mt-1 text-sm font-extrabold">{bn?'ওয়েবসাইট প্রিভিউ':'Website Preview'}</h3></div><span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-400">LIVE PREVIEW</span></div>
          <div className="relative overflow-hidden rounded-2xl border border-white/15 p-4" style={{backgroundImage:'linear-gradient(135deg,'+selected.colorFrom+','+selected.colorTo+')'}}><div className="flex items-center gap-3 text-white"><span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/25 bg-white/15"><Icon className="h-7 w-7"/></span><div className="min-w-0"><span className="rounded-full bg-black/15 px-2 py-1 text-[9px] font-black">{selected.badge||'AEC'}</span><p className="mt-2 truncate text-lg font-black">{selected.nameBn||selected.nameEn}</p><p className="truncate text-[11px] text-white/80">{selected.nameEn}</p></div></div><div className="mt-4 flex justify-between border-t border-white/20 pt-3 text-[10px] font-bold text-white/90"><span>{selectedCount} {bn?'টি কোর্স':'courses'}</span><span>{selected.active!==false?(bn?'ভর্তি চলছে':'Explore courses'):(bn?'লুকানো':'Hidden')}</span></div></div>
          <div className="mt-4 flex border-b border-white/10">{(['info','design','display','seo'] as const).map(v=><button key={v} onClick={()=>setTab(v)} className={'flex-1 border-b-2 py-3 text-[11px] font-extrabold '+(tab===v?'border-orange-400 text-orange-400':'border-transparent opacity-55')}>{v==='info'?(bn?'তথ্য':'Info'):v==='design'?(bn?'ডিজাইন':'Design'):v==='display'?(bn?'প্রদর্শন':'Display'):(bn?'SEO':'SEO')}</button>)}</div>
          {tab==='info'&&<div className="space-y-3 pt-4">
            <label className="block space-y-1 text-[11px] font-bold">বাংলা নাম<input value={selected.nameBn} onChange={e=>patch(selected.id,{nameBn:e.target.value,...(!slugTouched?{slug:slugify(selected.nameEn||e.target.value)}:{})})} className={'h-10 w-full rounded-xl border px-3 '+inputCls}/></label>
            <label className="block space-y-1 text-[11px] font-bold">English name<input value={selected.nameEn} onChange={e=>patch(selected.id,{nameEn:e.target.value,...(!slugTouched?{slug:slugify(e.target.value)}:{})})} className={'h-10 w-full rounded-xl border px-3 '+inputCls}/></label>
            <label className="block space-y-1 text-[11px] font-bold">Badge<input value={selected.badge||''} onChange={e=>patch(selected.id,{badge:e.target.value})} className={'h-10 w-full rounded-xl border px-3 '+inputCls}/></label>
            <label className="block space-y-1 text-[11px] font-bold">Auto-generated slug<input value={selected.slug} onChange={e=>{setSlugTouched(true);patch(selected.id,{slug:slugify(e.target.value)})}} className={'h-10 w-full rounded-xl border px-3 font-mono text-xs '+inputCls}/></label>
          </div>}
          {tab==='design'&&<div className="space-y-4 pt-4"><div><p className="mb-2 text-[11px] font-bold">{bn?'ভিজ্যুয়াল আইকন পিকার':'Visual icon picker'}</p><div className="grid grid-cols-5 gap-2">{ICONS.map(([id,Comp,color])=><button key={id} title={id} aria-label={id} onClick={()=>patch(selected.id,{icon:id})} className={'grid aspect-square place-items-center rounded-xl border '+(selected.icon===id?'border-orange-400 bg-orange-500/15 ring-1 ring-orange-400':'border-white/10')}><Comp className="h-5 w-5" style={{color}}/></button>)}</div></div><div><p className="mb-2 text-[11px] font-bold">Gradient presets</p><div className="grid grid-cols-3 gap-2">{PRESETS.map(([name,from,to])=><button key={name} onClick={()=>patch(selected.id,{colorFrom:from,colorTo:to})} className="h-10 rounded-xl border border-white/15 text-[9px] font-black text-white" style={{backgroundImage:'linear-gradient(120deg,'+from+','+to+')'}}>{name}</button>)}</div></div><div className="grid grid-cols-2 gap-2">{(['colorFrom','colorTo'] as const).map((key,i)=><label key={key} className="space-y-1 text-[10px] font-bold">{i?'End HEX':'Start HEX'}<span className={'flex h-10 items-center gap-2 rounded-xl border px-2 '+inputCls}><input type="color" value={selected[key]} onChange={e=>patch(selected.id,{[key]:e.target.value})} className="h-7 w-8 bg-transparent"/><code>{selected[key]}</code></span></label>)}</div></div>}
          {tab==='seo'&&<div className="space-y-3 pt-4">
            <p className={'text-[10px] leading-5 '+mutedText}>{bn?'এই ক্যাটাগরি পেজের Google Search ও social sharing তথ্য এখানে নিয়ন্ত্রণ করুন। ফাঁকা রাখলে স্বয়ংক্রিয় তথ্য ব্যবহার হবে।':'Control this category page’s search and social-sharing metadata. Leave fields blank to use automatic defaults.'}</p>
            <label className="block space-y-1 text-[11px] font-bold">{bn?'SEO Title':'SEO Title'}<input maxLength={120} value={selected.seoTitle||''} onChange={e=>patch(selected.id,{seoTitle:e.target.value})} placeholder={selected.nameEn+' Courses'} className={'h-10 w-full rounded-xl border px-3 '+inputCls}/></label>
            <label className="block space-y-1 text-[11px] font-bold">{bn?'SEO Description':'SEO Description'}<textarea maxLength={320} rows={3} value={selected.seoDescription||''} onChange={e=>patch(selected.id,{seoDescription:e.target.value})} placeholder={selected.descriptionEn||'Explore courses in this category.'} className={'w-full rounded-xl border p-3 '+inputCls}/><span className={'block text-right text-[9px] '+mutedText}>{(selected.seoDescription||'').length}/320</span></label>
            <label className="block space-y-1 text-[11px] font-bold">{bn?'Social Share Image URL':'Social Share Image URL'}<input maxLength={2048} value={selected.seoImageUrl||''} onChange={e=>patch(selected.id,{seoImageUrl:e.target.value})} placeholder="/uploads/category-share.jpg" className={'h-10 w-full rounded-xl border px-3 '+inputCls}/></label>
            <label className="block space-y-1 text-[11px] font-bold">{bn?'Google indexing':'Google indexing'}<select value={selected.seoRobots||'index, follow'} onChange={e=>patch(selected.id,{seoRobots:e.target.value as CategoryDefinition['seoRobots']})} className={'h-10 w-full rounded-xl border px-3 '+inputCls}><option value="index, follow">Index, follow</option><option value="noindex, nofollow">Noindex, nofollow</option></select></label>
          </div>}
          {tab==='display'&&<div className="space-y-4 pt-4"><label className="flex items-center justify-between rounded-xl border border-white/10 p-3 text-xs font-bold">{bn?'ওয়েবসাইটে দেখান':'Visible on website'}<input type="checkbox" checked={selected.active!==false} onChange={e=>patch(selected.id,{active:e.target.checked})} className="h-4 w-4 accent-emerald-500"/></label><label className="flex items-center justify-between rounded-xl border border-white/10 p-3 text-xs font-bold">{bn?'হোমপেজে Featured':'Featured on homepage'}<input type="checkbox" checked={Boolean(selected.featured)} onChange={e=>patch(selected.id,{featured:e.target.checked})} className="h-4 w-4 accent-orange-500"/></label><label className="block space-y-1 text-[11px] font-bold">{bn?'সংক্ষিপ্ত বিবরণ':'Short description'}<textarea rows={3} value={selected.descriptionBn||''} onChange={e=>patch(selected.id,{descriptionBn:e.target.value})} className={'w-full rounded-xl border p-3 '+inputCls}/></label></div>}
          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4"><button onClick={remove} className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-[10px] font-bold text-rose-400"><Trash2 className="h-4 w-4"/>{bn?'ডিলিট':'Delete'}</button><span className={'text-[10px] '+mutedText}>{selectedCount} {bn?'টি কোর্স যুক্ত':'courses assigned'}</span></div>
        </>}
      </aside>
    </div>
    {deleteBlocked&&selected&&<div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4"><div className="w-full max-w-md rounded-2xl border border-rose-400/30 bg-slate-950 p-5 text-white shadow-2xl"><div className="flex justify-between"><b className="text-rose-300">{bn?'ডিলিট সুরক্ষা':'Smart delete protection'}</b><button onClick={()=>setDeleteBlocked(false)} aria-label="Close"><X/></button></div><p className="mt-3 text-sm leading-6">{bn?'এই ক্যাটাগরিতে '+selectedCount+'টি কোর্স আছে। ডিলিট না করে Hide করুন অথবা কোর্সগুলো অন্য ক্যাটাগরিতে সরান।':'This category has '+selectedCount+' courses. Hide it instead, or move the courses before deleting.'}</p><button onClick={()=>{patch(selected.id,{active:false});setDeleteBlocked(false);setTab('display')}} className="mt-4 h-10 w-full rounded-xl bg-orange-500 text-xs font-black">{bn?'ক্যাটাগরি Hide করুন':'Hide category instead'}</button></div></div>}
    {dirty&&<div className="fixed inset-x-0 bottom-4 z-[90] mx-auto flex w-[min(720px,calc(100%-2rem))] items-center justify-between gap-3 rounded-2xl border border-orange-400/30 bg-slate-950/95 px-4 py-3 text-white shadow-2xl backdrop-blur-xl"><div><p className="text-xs font-extrabold">{bn?'পরিবর্তন সেভ করা হয়নি':'Unsaved changes'}</p><p className="text-[10px] text-slate-400">{bn?'সেভ না করা পর্যন্ত প্রকাশ হবে না':'Changes publish only after saving'}</p></div><div className="flex gap-2"><button onClick={()=>setDraft(prev=>({...prev,categories:JSON.parse(baseline)}))} className="rounded-lg border border-white/15 px-3 py-2 text-[10px] font-bold">{bn?'বাতিল':'Discard'}</button><button disabled={saving} onClick={async()=>{const saved=await onSave();if(saved)setBaseline(JSON.stringify(draft.categories||[]))}} className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-4 py-2 text-[10px] font-black disabled:opacity-50"><Save className="h-3.5 w-3.5"/>{saving?(bn?'সেভ হচ্ছে…':'Saving…'):(bn?'সেভ করুন':'Save Changes')}</button></div></div>}
  </section>;
}
