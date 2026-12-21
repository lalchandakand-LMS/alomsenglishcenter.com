import { useEffect, useMemo, useState } from 'react';
import { Copy, GripVertical, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { CarouselAnimationType, HeroSliderItem, MediaAssetItem, SiteSettings } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { ImagePickerField } from './ImagePickerField';
import { usePortalTheme } from './PortalWorkspaceShell';
import { confirmAction } from '../utils/confirmDialog';

type SlideStudioItem = HeroSliderItem & { startDate?: string; endDate?: string };
type StudioTab = 'content' | 'media' | 'design' | 'schedule';
interface Props {
  draft: SiteSettings;
  publishedSlides: HeroSliderItem[];
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  lang: 'bn' | 'en';
}
const fieldLabels = {
  badge: ['Badge', 'ব্যাজ'], title: ['Heading', 'শিরোনাম'], subtitle: ['Subtitle', 'সাবটাইটেল'], cta: ['Button text', 'বাটনের লেখা'],
} as const;
const positions = [
  { value: 'top-left', label: 'Top left' }, { value: 'top-center', label: 'Top' }, { value: 'top-right', label: 'Top right' },
  { value: 'center-left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'center-right', label: 'Right' },
  { value: 'bottom-left', label: 'Bottom left' }, { value: 'bottom-center', label: 'Bottom' }, { value: 'bottom-right', label: 'Bottom right' },
] as const;

export function AdminCarouselStudio({ draft, publishedSlides, setDraft, lang }: Props) {
  const { isDark, panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const slides = useMemo(() => [...(draft.heroSliders || [])].sort((a,b) => a.order-b.order) as SlideStudioItem[], [draft.heroSliders]);
  const [selectedId, setSelectedId] = useState(slides[0]?.id || '');
  const [tab, setTab] = useState<StudioTab>('content');
  const [device, setDevice] = useState<'desktop'|'mobile'>('desktop');
  const [language, setLanguage] = useState<'en'|'bn'>(lang === 'bn' ? 'bn' : 'en');
  const [advanced, setAdvanced] = useState(false);
  const [dragId, setDragId] = useState<string|null>(null);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>([]);
  useEffect(() => { let active = true; void apiClient.getMediaLibrary().then((assets) => { if (active) setMediaAssets(assets); }).catch(() => undefined); return () => { active = false; }; }, []);
  const selected = slides.find(s => s.id === selectedId) || slides[0];
  const selectedMediaAssets = mediaAssets.filter((asset) => [selected?.imageUrl, selected?.mobileImageUrl].includes(asset.url));
  const formatMediaSize = (bytes?: number) => !Number.isFinite(bytes) || !bytes ? 'Size unavailable' : bytes >= 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  const isSlidePublished = (slide: HeroSliderItem) => {
    const liveVersion = publishedSlides.find((item) => item.id === slide.id);
    return Boolean(liveVersion && slide.active && JSON.stringify(liveVersion) === JSON.stringify(slide));
  };
  const selectedIndex = selected ? slides.findIndex((slide) => slide.id === selected.id) : -1;
  const selectRelativeSlide = (direction: -1 | 1) => {
    if (!slides.length || selectedIndex < 0) return;
    const nextIndex = (selectedIndex + direction + slides.length) % slides.length;
    setSelectedId(slides[nextIndex].id);
  };
  const cfg = { ...SEED_SITE_SETTINGS.carouselSettings, ...(draft.carouselSettings || {}), animationType: draft.carouselSettings?.animationType === 'slide' ? 'slide' as const : 'fade' as const };
  const update = (patch: Partial<SlideStudioItem>) => {
    if (!selected) return;
    setDraft(prev => ({ ...prev, heroSliders: (prev.heroSliders || []).map(s => s.id === selected.id ? ({ ...s, ...patch } as HeroSliderItem) : s) }));
  };
  const addSlide = () => {
    const id = `slide-${Date.now()}`;
    const item: SlideStudioItem = { id, badgeBn:'নতুন অফার', badgeEn:'NEW OFFER', titleBn:'আপনার নতুন ব্যানার শিরোনাম', titleEn:'Your new banner headline', subtitleBn:'এখানে বাংলা সাবটাইটেল লিখুন', subtitleEn:'Write your subtitle here', ctaBn:'বিস্তারিত দেখুন', ctaEn:'Explore now', linkUrl:'/', imageUrl:'', mobileImageUrl:'', targetCategory:'', active:true, order:slides.length+1 };
    setDraft(prev => ({ ...prev, heroSliders:[...(prev.heroSliders||[]), item] }));
    setSelectedId(id); setTab('content');
  };
  const reorder = (sourceId:string, targetId:string) => {
    const next=[...slides]; const from=next.findIndex(s=>s.id===sourceId); const to=next.findIndex(s=>s.id===targetId);
    if(from<0||to<0||from===to)return;
    const [moved]=next.splice(from,1); next.splice(to,0,moved);
    setDraft(prev=>({...prev,heroSliders:next.map((s,i)=>({...s,order:i+1}))}));
  };
  const input = 'w-full min-w-0 rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-orange-500/40 '+inputCls;
  const textField = (key:'badge'|'title'|'subtitle'|'cta') => {
    const suffix=language==='bn'?'Bn':'En';
    const prop=(key+suffix) as keyof SlideStudioItem;
    return <label className="block space-y-1.5" key={key}><span className="text-xs font-bold">{fieldLabels[key][language==='bn'?1:0]}</span>
      {key==='subtitle'?<textarea rows={4} value={String(selected?.[prop]||'')} onChange={e=>update({[prop]:e.target.value} as Partial<SlideStudioItem>)} className={input+' resize-y leading-6'} />:<input value={String(selected?.[prop]||'')} onChange={e=>update({[prop]:e.target.value})} className={input}/>}</label>;
  };
  const image=device==='mobile'?(selected?.mobileImageUrl||selected?.imageUrl):selected?.imageUrl;
  const previewPosition=selected?.contentPosition||'bottom-left';
  const previewAlign=previewPosition.endsWith('right')?'items-end text-right':previewPosition.endsWith('center')||previewPosition==='center'?'items-center text-center':'items-start text-left';
  const previewJustify=previewPosition.startsWith('top')?'justify-start':previewPosition.startsWith('center')?'justify-center':'justify-end';
  return <section className="space-y-4" data-testid="admin-carousel-live-studio">
    <header className={`rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}>
      <div><h3 className="text-base font-extrabold">Live Slide Studio</h3><p className={`text-xs mt-1 ${mutedText}`}>Compact slide manager · live preview · focused editing</p></div>
      <button type="button" onClick={addSlide} className="px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold"><Plus className="inline w-4 h-4 mr-1"/>Add slide</button>
    </header>
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)] gap-4 items-start">
      <aside className={`xl:col-span-2 rounded-2xl p-3 space-y-3 ${panelCls}`}>
        <div className="flex items-center justify-between"><h4 className="text-xs font-extrabold">Slides <span className={mutedText}>({slides.length})</span></h4><button type="button" onClick={addSlide} title="Add slide" className="p-1.5 rounded-lg bg-orange-500/15 text-orange-400"><Plus className="w-4 h-4"/></button></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-2">
          {slides.map((slide,i)=><button key={slide.id} type="button" draggable onDragStart={()=>setDragId(slide.id)} onDragOver={e=>{if(dragId){e.preventDefault();}}} onDrop={e=>{e.preventDefault();if(dragId)reorder(dragId,slide.id);setDragId(null);}} onDragEnd={()=>setDragId(null)} onClick={()=>setSelectedId(slide.id)} className={`text-left rounded-xl border p-2 transition ${selected?.id===slide.id?'border-orange-400 ring-1 ring-orange-400/50 bg-orange-500/10':'border-white/10 hover:border-sky-400/50'}`}>
            <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-slate-900 mb-2">{slide.imageUrl?<img src={slide.imageUrl} alt="" className="w-full h-full object-cover"/>:<div className="w-full h-full flex items-center justify-center text-slate-500"><ImageIcon className="w-6 h-6"/></div>}<span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-white">#{i+1}</span><span className={`absolute top-1 right-1 w-2 h-2 rounded-full ${slide.active?'bg-emerald-400':'bg-slate-500'}`}/></div>
            <div className="flex items-center gap-1"><GripVertical className="w-3 h-3 shrink-0 text-slate-400"/><span className="text-[10px] font-bold truncate flex-1">{slide.titleEn||slide.titleBn||'Untitled slide'}</span></div>
            <span className={`text-[9px] ${slide.active?'text-emerald-500':'text-slate-500'}`}>{isSlidePublished(slide)?'Live':'Draft'}</span>
          </button>)}
        </div>
      </aside>
      <main className={`rounded-2xl p-3 sm:p-4 space-y-3 ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-extrabold">Live preview</h4><div className="flex gap-1 rounded-xl p-1 bg-black/10"><button type="button" onClick={()=>setDevice('desktop')} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold ${device==='desktop'?'bg-orange-500 text-white':'opacity-70'}`}>Desktop</button><button type="button" onClick={()=>setDevice('mobile')} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold ${device==='mobile'?'bg-orange-500 text-white':'opacity-70'}`}>Mobile</button></div></div>
        <div className="flex justify-end gap-1"><button type="button" onClick={()=>setLanguage('en')} className={`px-3 py-1 rounded-lg text-[10px] font-bold ${language==='en'?'bg-sky-600 text-white':'bg-white/5'}`}>EN</button><button type="button" onClick={()=>setLanguage('bn')} className={`px-3 py-1 rounded-lg text-[10px] font-bold ${language==='bn'?'bg-sky-600 text-white':'bg-white/5'}`}>BN</button></div>
        <div className={`mx-auto relative overflow-hidden rounded-xl border border-white/15 bg-slate-950 shadow-2xl ${device==='mobile'?'max-w-[360px] aspect-[4/5]':'w-full aspect-[16/7]'}`} style={{backgroundImage:image?`url("${image}")`:undefined,backgroundSize:cfg.imageFit==='contain'?'contain':'cover',backgroundPosition:selected?.imagePosition||'center',backgroundRepeat:'no-repeat'}}>
          <div className="absolute inset-0" style={{background:`rgba(0,0,0,${(selected?.overlayOpacity??58)/100})`}}/>
          {selected&&<div className={`absolute inset-0 ${cfg.showArrows ? 'px-12 sm:px-14 py-4 sm:py-7' : 'p-4 sm:p-7'} flex flex-col ${previewJustify} ${previewAlign} gap-2`}>
            {!!(language==='bn'?selected.badgeBn:selected.badgeEn)&&<span className="rounded-full px-3 py-1 text-[10px] font-bold text-white" style={{background:selected.badgeBgColor||'#EA580C'}}>{language==='bn'?selected.badgeBn:selected.badgeEn}</span>}
            <h2 className="max-w-full font-black leading-tight break-words" style={{fontSize:device==='mobile'?(selected.titleScale==='small'?17:selected.titleScale==='large'?29:23):(selected.titleScale==='small'?22:selected.titleScale==='large'?46:34),color:selected.titleColor||'#fff'}}>{language==='bn'?selected.titleBn:selected.titleEn}</h2>
            <p className="max-w-full whitespace-pre-wrap break-words text-sm leading-relaxed" style={{color:selected.subtitleColor||'#E2E8F0'}}>{language==='bn'?selected.subtitleBn:selected.subtitleEn}</p>
            <span className="inline-flex rounded-lg px-4 py-2 text-xs font-bold" style={{background:selected.ctaBgColor||'#EA580C',color:selected.ctaTextColor||'#fff'}}>{language==='bn'?selected.ctaBn:selected.ctaEn}</span>
          </div>}
          {!selected&&<div className="absolute inset-0 grid place-items-center text-slate-400 text-sm">Add a slide to begin</div>}
          {selected && cfg.showArrows && slides.length > 1 && <>
            <button type="button" aria-label="Previous preview slide" onClick={() => selectRelativeSlide(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/65 text-white text-xl hover:bg-black/85">‹</button>
            <button type="button" aria-label="Next preview slide" onClick={() => selectRelativeSlide(1)} className="absolute right-2 top-1/2 -translate-y-1/2 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/65 text-white text-xl hover:bg-black/85">›</button>
          </>}
          {selected && cfg.showDots && slides.length > 1 && <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">{slides.map((slide,index)=><button key={slide.id} type="button" aria-label={`Preview slide ${index+1}`} onClick={()=>setSelectedId(slide.id)} className={`h-2 rounded-full transition-all ${slide.id===selected.id?'w-5 bg-orange-400':'w-2 bg-white/65'}`}/>)}</div>}
        </div>
        <p className={`text-[10px] ${mutedText}`}>Preview updates instantly as you edit. Mobile uses its own banner when uploaded.</p>
      </main>
      <aside className={`rounded-2xl p-3 sm:p-4 space-y-4 ${panelCls}`}>
        {!selected?<p className={mutedText}>Select or add a slide to edit.</p>:<>
          <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-extrabold">Slide #{slides.findIndex(s=>s.id===selected.id)+1} settings</h4><button type="button" onClick={()=>update({active:!selected.active})} className="text-[10px] font-bold text-orange-400">{selected.active?'Hide slide':'Show slide'}</button></div>
          <div className="grid grid-cols-4 gap-1">{(['content','media','design','schedule'] as StudioTab[]).map(t=><button key={t} type="button" onClick={()=>setTab(t)} className={`rounded-lg px-1 py-2 text-[10px] font-bold capitalize ${tab===t?'bg-orange-600 text-white':'bg-white/5 hover:bg-white/10'}`}>{t==='schedule'?'Link & Schedule':t}</button>)}</div>
          {tab==='content'&&<div className="space-y-3"><div className="flex gap-1"><button type="button" onClick={()=>setLanguage('en')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${language==='en'?'bg-sky-600 text-white':'bg-white/5'}`}>English</button><button type="button" onClick={()=>setLanguage('bn')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${language==='bn'?'bg-sky-600 text-white':'bg-white/5'}`}>বাংলা</button></div>{(['badge','title','subtitle','cta'] as const).map(textField)}</div>}
          {tab==='media'&&<div className="space-y-4"><ImagePickerField label="Desktop banner" value={selected.imageUrl||''} onChange={url=>update({imageUrl:url})} isDark={isDark} folder="banners"/><ImagePickerField label="Mobile banner" value={selected.mobileImageUrl||''} onChange={url=>update({mobileImageUrl:url})} isDark={isDark} folder="banners"/><div className={"space-y-2 rounded-xl p-3 " + subPanelCls}>{selectedMediaAssets.length > 0 && <><p className="text-[11px] font-extrabold">Uploaded image details</p>{selectedMediaAssets.map((asset) => <div key={asset.id} className="flex flex-wrap items-center justify-between gap-2 text-[10px]"><span className="min-w-0 truncate font-semibold">{asset.name}</span><span className={mutedText}>{[asset.format?.toUpperCase(), asset.dimensions, formatMediaSize(asset.fileSize)].filter(Boolean).join(" · ")}</span></div>)}</>}</div><div className={`rounded-xl p-3 text-xs ${subPanelCls}`}>Image URL is stored internally and kept out of the editor. Use the media library to replace the artwork.</div></div>}
          {tab==='design'&&<div className="space-y-4"><label className="block space-y-2"><span className="flex justify-between text-xs font-bold"><span>Dark overlay</span><span className="text-orange-400">{selected.overlayOpacity??58}%</span></span><input type="range" min="0" max="90" value={selected.overlayOpacity??58} onChange={e=>update({overlayOpacity:Number(e.target.value)})} className="w-full accent-orange-500"/></label><div><p className="text-xs font-bold mb-2">Text placement</p><div className="grid grid-cols-3 gap-1.5 max-w-[190px]">{positions.map(p=><button key={p.value} type="button" title={p.label} onClick={()=>update({contentPosition:p.value as HeroSliderItem['contentPosition']})} className={`aspect-square rounded-lg border ${(selected.contentPosition||'bottom-left')===p.value?'border-orange-400 bg-orange-500/20':'border-white/10 bg-white/5'}`}><span className="block w-2 h-2 mx-auto rounded-full bg-current"/></button>)}</div><p className={`text-[10px] mt-1 ${mutedText}`}>Nine-point placement grid</p></div><label className="block space-y-1"><span className="text-xs font-bold">Heading size</span><select value={selected.titleScale||'medium'} onChange={e=>update({titleScale:e.target.value as HeroSliderItem['titleScale']})} className={input}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label><label className="flex items-center justify-between text-xs font-bold"><span>Advanced / Custom Mode</span><input type="checkbox" checked={advanced} onChange={e=>setAdvanced(e.target.checked)} className="accent-orange-500"/></label>{advanced&&<div className="space-y-2 rounded-xl p-3 bg-black/10"><p className="text-xs font-bold">Visual Layer Builder</p><p className={`text-[10px] ${mutedText}`}>Advanced layers remain available in the native Admin Slider Builder; this web studio keeps standard editing focused.</p><div className="grid grid-cols-2 gap-2">{(['titleColor','subtitleColor','badgeBgColor','ctaBgColor','ctaTextColor'] as const).map(k=><label key={k} className="text-[10px] font-semibold">{k}<input type="color" value={selected[k]||({titleColor:'#FFFFFF',subtitleColor:'#E2E8F0',badgeBgColor:'#EA580C',ctaBgColor:'#EA580C',ctaTextColor:'#FFFFFF'}[k])} onChange={e=>update({[k]:e.target.value} as Partial<SlideStudioItem>)} className="block w-full h-9 mt-1 bg-transparent"/></label>)}</div></div>}</div>}
          {tab==='schedule'&&<div className="space-y-3"><label className="block space-y-1"><span className="text-xs font-bold">Destination URL</span><input value={selected.linkUrl||''} onChange={e=>update({linkUrl:e.target.value})} placeholder="/courses or https://…" className={input}/></label><label className="block space-y-1"><span className="text-xs font-bold">Fallback category</span><input value={selected.targetCategory||''} onChange={e=>update({targetCategory:e.target.value})} placeholder="IELTS, Spoken English…" className={input}/></label><div className="grid grid-cols-2 gap-2"><label className="block space-y-1"><span className="text-xs font-bold">Start date</span><input type="date" value={selected.startDate||''} onChange={e=>update({startDate:e.target.value})} className={input}/></label><label className="block space-y-1"><span className="text-xs font-bold">End date</span><input type="date" value={selected.endDate||''} onChange={e=>update({endDate:e.target.value})} className={input}/></label></div><p className={`text-[10px] ${mutedText}`}>Date fields are saved with the slide. Automatic public visibility scheduling requires the homepage renderer to enforce these dates.</p></div>}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10"><button type="button" onClick={()=>{const copy={...selected,id:`slide-copy-${Date.now()}`,order:slides.length+1,active:true};setDraft(prev=>({...prev,heroSliders:[...(prev.heroSliders||[]),copy]}));setSelectedId(copy.id);}} className="px-3 py-2 rounded-lg border border-white/10 text-xs font-bold"><Copy className="inline w-3.5 h-3.5 mr-1"/>Duplicate</button><button type="button" disabled={slides.length <= 1} onClick={async ()=>{if(slides.length<=1||!(await confirmAction('Delete this slide?', { title: 'Delete carousel slide' })))return;const next=slides.filter(s=>s.id!==selected.id);setDraft(prev=>({...prev,heroSliders:next.map((s,i)=>({...s,order:i+1}))}));setSelectedId(next[0]?.id||'');}} className="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"><Trash2 className="inline w-3.5 h-3.5 mr-1"/>Delete</button></div>
        </>}
      </aside>
    </div>
    <details className={`rounded-2xl p-4 ${panelCls}`}><summary className="cursor-pointer text-xs font-extrabold">Slider Behavior · Playback &amp; Animation</summary>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {([{label:'Autoplay',key:'autoplay',value:cfg.autoplay},{label:'Show arrows',key:'showArrows',value:cfg.showArrows},{label:'Show dots',key:'showDots',value:cfg.showDots},{label:'Side preview cards',key:'sidePreviewsEnabled',value:cfg.sidePreviewsEnabled ?? false},{label:'Subtle image zoom',key:'subtleZoomEnabled',value:cfg.subtleZoomEnabled ?? false}] as const).map(toggle=><button key={toggle.key} type="button" role="switch" aria-checked={toggle.value} onClick={()=>setDraft(p=>({...p,carouselSettings:{...cfg,[toggle.key]:!toggle.value}}))} className={`flex items-center justify-between rounded-xl border p-3 text-xs font-bold ${subPanelCls}`}><span>{toggle.label}</span><span className={`relative h-6 w-11 rounded-full transition ${toggle.value?'bg-emerald-500':'bg-slate-500'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${toggle.value?'left-6':'left-1'}`}/></span></button>)}
        <label className="text-xs font-bold">Transition<select value={cfg.animationType} onChange={e=>setDraft(p=>({...p,carouselSettings:{...cfg,animationType:e.target.value as CarouselAnimationType}}))} className={input}><option value="fade">Fade</option><option value="slide">Slide</option></select></label>
        <label className="block space-y-2 text-xs font-bold"><span className="flex justify-between"><span>Transition duration</span><span className="text-orange-400">{((cfg.transitionDurationMs||900)/1000).toFixed(1)}s</span></span><input type="range" min="0.3" max="1.6" step="0.1" value={(cfg.transitionDurationMs||900)/1000} onChange={e=>setDraft(p=>({...p,carouselSettings:{...cfg,transitionDurationMs:Math.round(Number(e.target.value)*1000)}}))} className="w-full accent-orange-500"/></label>
        <label className="block space-y-2 text-xs font-bold"><span className="flex justify-between"><span>Autoplay interval</span><span className="text-orange-400">{(cfg.intervalMs/1000).toFixed(1)}s</span></span><input type="range" min="2" max="10" step="0.2" value={cfg.intervalMs/1000} onChange={e=>setDraft(p=>({...p,carouselSettings:{...cfg,intervalMs:Math.round(Number(e.target.value)*1000)}}))} className="w-full accent-orange-500"/></label>
      </div>
    </details>
  </section>;
}