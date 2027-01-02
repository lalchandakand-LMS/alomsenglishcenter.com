import { useState, type Dispatch, type SetStateAction } from 'react';
import { GripVertical, Plus, Save, Trash2 } from 'lucide-react';
import { NAVIGATION_ICON_OPTIONS, NavigationMenuIcon } from './NavigationMenuIcon';
import type { AppView, NavigationMenuItem, SiteSettings } from '../types/lms';
import { confirmAction } from '../utils/confirmDialog';
import { ImagePickerField } from './ImagePickerField';

interface AdminNavigationMenuBuilderProps {
  draft: SiteSettings;
  setDraft: Dispatch<SetStateAction<SiteSettings>>;
  onSaveSettings: (override?: Partial<SiteSettings>) => Promise<boolean>;
  saving: boolean;
  panelCls: string;
  inputCls: string;
  mutedText: string;
}

const DEFAULT_NAVIGATION_MENU: NavigationMenuItem[] = [
  { id: 'nav-store', group: 'primary', view: 'landing-store', labelBn: 'বুক স্টোর', labelEn: 'Store', icon: 'shopping-bag', active: true, order: 1 },
  { id: 'nav-live', group: 'primary', view: 'live-classes', labelBn: 'লাইভ ক্লাস', labelEn: 'Live Classes', icon: 'video', active: true, order: 2 },
  { id: 'nav-certificate', group: 'primary', view: 'verify-cert', labelBn: 'সার্টিফিকেট যাচাই', labelEn: 'Certificates', icon: 'badge-check', active: true, order: 3 },
  { id: 'nav-teachers', group: 'primary', view: 'landing-teachers', labelBn: 'শিক্ষকমণ্ডলী', labelEn: 'Our Teachers', icon: 'users', active: true, order: 4 },
  { id: 'nav-activities', group: 'primary', view: 'activities', labelBn: 'কার্যক্রম ও অর্জন', labelEn: 'Activities & Gallery', icon: 'images', active: true, order: 5 },
  { id: 'nav-class', group: 'class', view: 'landing-class', labelBn: 'ক্লাস ৫–১২', labelEn: 'Class 5–12 Academic', icon: 'graduation-cap', active: true, order: 1 },
  { id: 'nav-ssc', group: 'class', view: 'landing-ssc', labelBn: 'এসএসসি ব্যাচ', labelEn: 'SSC Batches', icon: 'book-open', active: true, order: 2 },
  { id: 'nav-hsc', group: 'class', view: 'landing-hsc', labelBn: 'এইচএসসি ব্যাচ', labelEn: 'HSC Batches', icon: 'book-open', active: true, order: 3 },
  { id: 'nav-english', group: 'english', view: 'landing-english', labelBn: 'ইংরেজি অনলাইন ও অফলাইন', labelEn: 'English Online/Offline', icon: 'laptop', active: true, order: 1 },
  { id: 'nav-skills', group: 'english', view: 'landing-skills', labelBn: 'স্কিলস ও IELTS', labelEn: 'Skills & IELTS', icon: 'award', active: true, order: 2 },
  { id: 'nav-free', group: 'english', view: 'landing-free', labelBn: 'ফ্রি কোর্স', labelEn: 'Free Courses', icon: 'gift', active: true, order: 3 },
];

export function AdminNavigationMenuBuilder({ draft, setDraft, onSaveSettings, saving, panelCls, inputCls, mutedText }: AdminNavigationMenuBuilderProps) {
  const [selectedNavigationId, setSelectedNavigationId] = useState<string | null>(null);
  const [navigationPreviewLang, setNavigationPreviewLang] = useState<'en' | 'bn'>('bn');
  const [navigationPreviewDevice, setNavigationPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [navigationDragId, setNavigationDragId] = useState<string | null>(null);
  return (
    <div className="space-y-4" data-testid="admin-navigation-menu-builder">
          {(() => {
            const items = [...(draft.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a,b) => a.order-b.order);
            const groups = [{id:'primary' as const,title:'Top-level Header',hint:'Always visible in the main navbar'},{id:'class' as const,title:'Class 5–12 Dropdown',hint:'Items inside the Class 5–12 dropdown'},{id:'english' as const,title:'English Dropdown',hint:'Items inside the English dropdown'}];
            const selected = items.find(item => item.id === selectedNavigationId) || null;
            const update = (id:string, patch:Partial<NavigationMenuItem>) => setDraft(prev => ({...prev,navigationMenus:(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU).map(item=>item.id===id?{...item,...patch}:item)}));
            const move = (id:string,targetId:string) => setDraft(prev => {
              const all=[...(prev.navigationMenus ?? DEFAULT_NAVIGATION_MENU)].sort((a,b)=>a.order-b.order);
              const from=all.findIndex(x=>x.id===id),to=all.findIndex(x=>x.id===targetId);
              if(from<0||to<0||from===to)return prev;
              const [moved]=all.splice(from,1); all.splice(to,0,moved);
              const targetGroup=all.find(x=>x.id===targetId)?.group || moved.group;
              const next=all.map((x,index)=>({...x,group:x.id===id?targetGroup:x.group,order:index+1}));
              return {...prev,navigationMenus:next};
            });
            const label=(item:NavigationMenuItem)=>navigationPreviewLang==='bn'?(item.labelBn||item.labelEn):(item.labelEn||item.labelBn);
            const primary=items.filter(x=>x.group==='primary'&&x.active);
            const overflow=primary.length>6;
            return <>
              <section className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${panelCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold text-sm">Live Header Preview</h3><p className={`text-[10px] mt-1 ${mutedText}`}>Preview the real header grouping and link order before publishing.</p></div><div className="flex flex-wrap gap-1.5"><div className="flex rounded-lg border border-slate-500/20 p-0.5"><button type="button" onClick={()=>setNavigationPreviewLang('en')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewLang==='en'?'bg-orange-500 text-white':''}`}>EN</button><button type="button" onClick={()=>setNavigationPreviewLang('bn')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewLang==='bn'?'bg-orange-500 text-white':''}`}>BN</button></div><div className="flex rounded-lg border border-slate-500/20 p-0.5"><button type="button" onClick={()=>setNavigationPreviewDevice('desktop')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewDevice==='desktop'?'bg-orange-500 text-white':''}`}>Desktop</button><button type="button" onClick={()=>setNavigationPreviewDevice('mobile')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${navigationPreviewDevice==='mobile'?'bg-orange-500 text-white':''}`}>Mobile</button></div></div></div>
                <div className={`rounded-xl border border-slate-500/15 bg-slate-950 text-white p-3 overflow-hidden ${navigationPreviewDevice==='mobile'?'max-w-[390px] mx-auto':''}`}>
                  <div className="flex items-center gap-3"><div className="shrink-0 rounded-lg bg-orange-500 px-2 py-1.5 text-xs font-black">AEC</div><div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-2">{primary.map(item=><span key={item.id} className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap">{item.group !== 'primary' && (item.iconUrl ? <img src={item.iconUrl} alt="" className="h-3.5 w-3.5 object-contain"/> : <NavigationMenuIcon icon={item.icon} className="h-3.5 w-3.5"/>)}{label(item)}</span>)}{items.some(x=>x.group==='class'&&x.active)&&<span className="text-[11px] font-semibold whitespace-nowrap">{navigationPreviewLang==='bn'?'ক্লাস ৫–১২':'Class 5–12'} ▾</span>}{items.some(x=>x.group==='english'&&x.active)&&<span className="text-[11px] font-semibold whitespace-nowrap">{navigationPreviewLang==='bn'?'ইংরেজি':'English'} ▾</span>}</div><span className="shrink-0 rounded-full bg-rose-500/20 text-rose-200 px-2 py-1 text-[9px]">LIVE</span></div>
                  <div className="mt-2 border-t border-white/10 pt-2 flex flex-wrap gap-1.5">{groups.filter(g=>g.id!=='primary').map(g=><span key={g.id} className="rounded-md bg-white/10 px-2 py-1 text-[9px] text-slate-200">{g.title}: {items.filter(x=>x.group===g.id&&x.active).map(label).join(' · ')||'No visible links'}</span>)}</div>
                  {overflow&&<p className="mt-2 text-[10px] text-amber-300">Header overflow warning: too many top-level links may wrap on smaller laptops.</p>}
                </div>
                {overflow&&<p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-500">৬–৭টির বেশি Top-level link থাকলে ছোট ল্যাপটপে হেডার ২ লাইনে ভেঙে যেতে পারে।</p>}
              </section>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-extrabold text-sm">Navigation Structure</h3><p className={`text-[10px] mt-1 ${mutedText}`}>Drag rows to reorder or move them between menu groups. Select a row to edit.</p></div><button type="button" onClick={()=>{const next={id:`nav-${Date.now()}`,group:'primary' as const,view:'landing-store' as AppView,labelBn:'নতুন মেনু',labelEn:'New Menu',icon:'book-open',active:true,order:items.length+1,destinationType:'internal' as const};setDraft(prev=>({...prev,navigationMenus:[...(prev.navigationMenus??DEFAULT_NAVIGATION_MENU),next]}));setSelectedNavigationId(next.id);}} className="rounded-xl bg-orange-500 px-3.5 py-2 text-white font-bold text-xs inline-flex items-center gap-1.5"><Plus className="w-4 h-4"/> Add Menu Item</button></div>
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)] gap-4">
                <div className="space-y-3">
                  {groups.map(group=><section key={group.id} className={`rounded-xl border p-3 space-y-2 ${panelCls}`}><div className="flex items-center justify-between"><div><h4 className="font-extrabold text-xs">{group.title}</h4><p className={`text-[10px] ${mutedText}`}>{group.hint}</p></div><span className="text-[10px] rounded-full bg-slate-500/10 px-2 py-1">{items.filter(x=>x.group===group.id).length} items</span></div>
                    {items.filter(x=>x.group===group.id).map(item=><div key={item.id} draggable onDragStart={()=>setNavigationDragId(item.id)} onDragOver={event=>event.preventDefault()} onDrop={()=>{if(navigationDragId&&navigationDragId!==item.id)move(navigationDragId,item.id);setNavigationDragId(null);}} className={`min-h-11 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition ${selectedNavigationId===item.id?'border-orange-500 bg-orange-500/10':'border-slate-500/15 hover:border-orange-500/40'} ${navigationDragId===item.id?'opacity-40':''}`}>
                      <GripVertical className="w-4 h-4 shrink-0 text-slate-400 cursor-grab"/><button type="button" onClick={()=>setSelectedNavigationId(item.id)} className="min-w-0 flex-1 text-left"><span className="flex min-w-0 items-center gap-2"><NavigationMenuIcon icon={item.icon} className="h-4 w-4 shrink-0 text-orange-400"/><span className="block truncate text-xs font-bold">{item.labelBn||item.labelEn||'Unnamed menu item'}</span></span><span className={`block truncate text-[10px] ${mutedText}`}>{item.labelEn||item.customUrl||item.view}</span></button>
                      <label className="relative inline-flex items-center cursor-pointer" title={item.active?'Visible':'Hidden'}><input type="checkbox" checked={item.active} onChange={e=>update(item.id,{active:e.target.checked})} className="sr-only peer"/><span className="w-8 h-[18px] rounded-full bg-slate-500/30 peer-checked:bg-emerald-500 transition-colors after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:w-3 after:h-3 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-[14px]"/></label><button type="button" onClick={()=>setSelectedNavigationId(item.id)} className="rounded-md px-2 py-1 text-[10px] font-bold text-orange-500 hover:bg-orange-500/10">Edit</button>
                    </div>)}
                    {items.filter(x=>x.group===group.id).length===0&&<p className={`rounded-lg border border-dashed border-slate-500/20 p-3 text-center text-[10px] ${mutedText}`}>No items in this group.</p>}
                  </section>)}
                </div>
                <aside className={`rounded-xl border p-4 space-y-3 h-fit xl:sticky xl:top-4 ${panelCls}`}>
                  <div><h4 className="font-extrabold text-sm">Quick Item Inspector</h4><p className={`text-[10px] mt-1 ${mutedText}`}>Select any menu row to edit its details.</p></div>
                  {!selected?<div className={`rounded-lg border border-dashed border-slate-500/20 p-6 text-center text-xs ${mutedText}`}>Select a menu item from the tree.</div>:<>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="space-y-1 block text-[11px] font-bold"><span>Bangla Label</span><input value={selected.labelBn} onChange={e=>update(selected.id,{labelBn:e.target.value})} className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label><label className="space-y-1 block text-[11px] font-bold"><span>English Label</span><input value={selected.labelEn} onChange={e=>update(selected.id,{labelEn:e.target.value})} className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label></div>
                    {selected.group === 'primary' ? <p className={`rounded-lg border border-slate-500/15 px-3 py-2 text-[10px] ${mutedText}`}>Top-level header links display without icons. Choose a dropdown group to configure submenu icons.</p> : <><label className="block space-y-1 text-[11px] font-bold"><span>Submenu Icon</span><span className="flex items-center gap-2"><span className="grid h-9 w-10 place-items-center rounded-lg border border-orange-500/30 bg-orange-500/10 text-orange-500">{selected.iconUrl ? <img src={selected.iconUrl} alt="" className="h-6 w-6 object-contain"/> : <NavigationMenuIcon icon={selected.icon} className="h-5 w-5"/>}</span><select value={selected.icon || 'file-text'} onChange={e=>update(selected.id,{icon:e.target.value,iconUrl:''})} className={`h-9 min-w-0 flex-1 rounded-lg border px-2 ${inputCls}`}><option value="file-text">Default (Document)</option>{NAVIGATION_ICON_OPTIONS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></span></label><ImagePickerField label="Upload Custom Submenu Icon" value={selected.iconUrl || ''} onChange={iconUrl=>update(selected.id,{iconUrl})} compactIconMode allowEmpty folder="navigation-icons"/><p className={`text-[10px] ${mutedText}`}>Upload a transparent PNG or SVG-style icon. The uploaded icon overrides the selected built-in icon.</p></>}
                    <label className="block space-y-1 text-[11px] font-bold"><span>Destination Type</span><select value={selected.destinationType||'internal'} onChange={e=>update(selected.id,{destinationType:e.target.value as 'internal'|'external'})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="internal">Internal Page</option><option value="external">Custom URL</option></select></label>
                    {(selected.destinationType||'internal')==='internal'?<label className="block space-y-1 text-[11px] font-bold"><span>Destination Page</span><select value={selected.view} onChange={e=>update(selected.id,{view:e.target.value as AppView})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="home">Home</option><option value="landing-class">Class 5–12</option><option value="landing-ssc">SSC</option><option value="landing-hsc">HSC</option><option value="landing-english">English</option><option value="landing-skills">Skills &amp; IELTS</option><option value="landing-free">Free Courses</option><option value="landing-store">Book Store</option><option value="landing-teachers">Teachers &amp; Faculty</option><option value="live-classes">Live Classes</option><option value="verify-cert">Verify Certificate</option></select></label>:<label className="block space-y-1 text-[11px] font-bold"><span>Custom URL (https://…)</span><input type="url" value={selected.customUrl||''} onChange={e=>update(selected.id,{customUrl:e.target.value})} placeholder="https://youtube.com/..." className={`w-full h-9 rounded-lg border px-2.5 ${inputCls}`}/></label>}
                    <label className="block space-y-1 text-[11px] font-bold"><span>Menu Group</span><select value={selected.group} onChange={e=>update(selected.id,{group:e.target.value as NavigationMenuItem['group']})} className={`w-full h-9 rounded-lg border px-2 ${inputCls}`}><option value="primary">Top-level Header</option><option value="class">Class 5–12 Dropdown</option><option value="english">English Dropdown</option></select></label>
                    <div className="space-y-3 border-t border-slate-500/15 pt-3"><label className="flex items-center justify-between gap-3 text-[11px] font-bold"><span>Visible on website</span><input type="checkbox" checked={selected.active} onChange={e=>update(selected.id,{active:e.target.checked})} className="w-4 h-4 accent-orange-500"/></label><label className="flex items-center justify-between gap-3 text-[11px] font-bold"><span>Open in new tab</span><input type="checkbox" checked={Boolean(selected.openInNewTab)} onChange={e=>update(selected.id,{openInNewTab:e.target.checked})} className="w-4 h-4 accent-orange-500"/></label></div>
                    <button type="button" onClick={async ()=>{if (!(await confirmAction(`Delete “${selected.labelEn||selected.labelBn}” from navigation?`)))return;setDraft(prev=>({...prev,navigationMenus:(prev.navigationMenus??DEFAULT_NAVIGATION_MENU).filter(x=>x.id!==selected.id).map((x,index)=>({...x,order:index+1}))}));setSelectedNavigationId(null);}} className="w-full rounded-lg border border-rose-500/30 px-3 py-2.5 text-rose-500 font-bold text-xs inline-flex items-center justify-center gap-2"><Trash2 className="w-4 h-4"/> Delete Item</button>
                  </>}
                </aside>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3"><p className={`text-[10px] ${mutedText}`}>Student, Teacher, Guardian, Branch and Admin portal shortcuts remain role-protected.</p><button type="button" disabled={saving} onClick={() => void onSaveSettings({navigationMenus:draft.navigationMenus})} className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-2"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Navigation Menu'}</button></div>
            </>;
          })()}
        </div>
  );
}
