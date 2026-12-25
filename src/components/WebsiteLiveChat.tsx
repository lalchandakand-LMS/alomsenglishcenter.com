import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MessageCircle, Send, X, RefreshCw } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';

type ChatMessage = { id: string; authorRole: 'visitor' | 'admin' | 'ai'; body: string; createdAt: string };
type ChatConversation = { id: string; visitorName?: string; visitorEmail?: string; status: 'open' | 'in_progress' | 'closed'; aiPaused?: boolean | number; aiConsent?: boolean | number; aiConsentAt?: string | null; createdAt: string; updatedAt: string };
type ChatSession = { conversationId: string; visitorToken: string };

const SESSION_KEY = 'aec_public_website_chat_v1';
const bnText = (lang: AppLanguage, bn: string, en: string) => lang === 'bn' ? bn : en;

function readChatSession(): ChatSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatSession>;
    return typeof parsed.conversationId === 'string' && typeof parsed.visitorToken === 'string'
      ? { conversationId: parsed.conversationId, visitorToken: parsed.visitorToken }
      : null;
  } catch { return null; }
}

export function WebsiteLiveChatWidget({ lang }: { lang: AppLanguage }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<ChatSession | null>(() => readChatSession());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [draft, setDraft] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [aiProcessingEnabled, setAiProcessingEnabled] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);

  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const result = await apiClient.getPublicWebsiteChat(session.conversationId, session.visitorToken);
      if (!conversation) setAiConsent(Boolean(result.conversation.aiConsent));
      setConversation(result.conversation);
      setMessages(result.messages);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : bnText(lang, 'চ্যাট লোড করা যাচ্ছে না।', 'Unable to load chat.'));
    }
  }, [session, lang, conversation]);

  useEffect(() => {
    if (!open || !session) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(timer);
  }, [open, session, refresh]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      if (!session) {
        const created = await apiClient.startPublicWebsiteChat({ message: draft.trim(), name, email, aiConsent });
        const next = { conversationId: created.conversationId, visitorToken: created.visitorToken };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
        setSession(next);
        setDraft('');
        await refreshAfterCreate(next);
      } else {
        await apiClient.sendPublicWebsiteChatMessage(session.conversationId, session.visitorToken, draft.trim(), aiConsent);
        setDraft('');
        await refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : bnText(lang, 'বার্তা পাঠানো যায়নি।', 'Unable to send message.'));
    } finally { setBusy(false); }
  };

  const refreshAfterCreate = async (next: ChatSession) => {
    try {
      const result = await apiClient.getPublicWebsiteChat(next.conversationId, next.visitorToken);
      setConversation(result.conversation);
      setAiConsent(Boolean(result.conversation.aiConsent));
      setMessages(result.messages);
    } catch { /* The next poll can recover after a transient response failure. */ }
  };

  const toggleOpen = () => {
    if (!open) void apiClient.getPublicWebsiteChatSettings().then((result) => setAiProcessingEnabled(result.aiProcessingEnabled)).catch(() => setAiProcessingEnabled(false));
    setOpen(value => !value);
  };

  return <div className="fixed bottom-5 right-5 z-[90] flex flex-col items-end gap-3">
    {open && <section aria-label={bnText(lang, 'ওয়েবসাইট লাইভ চ্যাট', 'Website live chat')} className="flex h-[min(620px,78vh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-orange-300/25 bg-[#071126] text-white shadow-2xl shadow-black/40">
      <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-4">
        <div><h2 className="font-black">{bnText(lang, 'Alom’s English Center', 'Alom’s English Center')}</h2><p className="text-xs text-white/85">{bnText(lang, 'আমাদের টিমের সাথে কথা বলুন', 'Chat with our team')}</p></div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-2 hover:bg-black/15"><X size={18}/></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {!session && <p className="rounded-2xl bg-white/5 p-3 text-sm text-slate-200">{bnText(lang, 'আপনার প্রশ্ন লিখে পাঠান। আমাদের টিম উত্তর দেবে।', 'Send your question and our team will reply here.')}</p>}
        {messages.map(message => <div key={message.id} className={message.authorRole === 'visitor' ? 'flex justify-end' : 'flex justify-start'}>
          <div className={message.authorRole === 'visitor' ? 'max-w-[88%] rounded-2xl rounded-br-sm bg-orange-500 px-3 py-2 text-sm' : 'max-w-[88%] rounded-2xl rounded-bl-sm bg-white/10 px-3 py-2 text-sm'}>
            <p className="mb-1 text-[10px] font-bold uppercase opacity-65">{message.authorRole === 'visitor' ? bnText(lang, 'আপনি', 'You') : message.authorRole === 'ai' ? bnText(lang, 'AI সহকারী', 'AI assistant') : bnText(lang, 'সাপোর্ট টিম', 'Support team')}</p>
            <p className="whitespace-pre-wrap break-words">{message.body}</p>
            <time className="mt-1 block text-[10px] opacity-60">{new Date(message.createdAt).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit' })}</time>
          </div>
        </div>)}
        {conversation?.status === 'closed' && <p className="rounded-xl bg-emerald-500/10 p-3 text-center text-xs text-emerald-200">{bnText(lang, 'এই কথোপকথনটি বন্ধ করা হয়েছে।', 'This conversation is closed.')}</p>}
        {error && <p role="alert" className="rounded-xl bg-rose-500/15 p-3 text-xs text-rose-200">{error}</p>}
      </div>
      <form onSubmit={submit} className="space-y-2 border-t border-white/10 p-3">
        {!session && <div className="grid grid-cols-2 gap-2"><input value={name} onChange={e=>setName(e.target.value)} maxLength={100} placeholder={bnText(lang,'নাম (ঐচ্ছিক)','Name (optional)')} className="min-w-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs outline-none"/><input value={email} onChange={e=>setEmail(e.target.value)} type="email" maxLength={191} placeholder={bnText(lang,'ইমেইল (ঐচ্ছিক)','Email (optional)')} className="min-w-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs outline-none"/></div>}
        {aiProcessingEnabled && <label className="flex items-start gap-2 rounded-xl border border-violet-400/20 bg-violet-500/5 p-2 text-[10px] leading-relaxed text-violet-100"><input type="checkbox" checked={aiConsent} onChange={e=>setAiConsent(e.target.checked)} className="mt-0.5 accent-violet-400"/><span>{bnText(lang,'উত্তর তৈরির জন্য আমার বার্তা AI সেবায় প্রক্রিয়াকরণের সম্মতি দিচ্ছি। এটি প্রচারণামূলক বার্তার সম্মতি নয়। সম্মতি না দিলেও বার্তা মানব সাপোর্ট টিম পাবে। পাসওয়ার্ড, OTP বা কার্ডের তথ্য দেবেন না।','I consent to AI processing of my message for support replies. This is not marketing consent. You can send without consent; your message will go to human support. Do not share passwords, OTPs or card details.')}</span></label>}
        <div className="flex items-end gap-2"><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} minLength={2} rows={2} disabled={busy || conversation?.status === 'closed'} placeholder={bnText(lang,'আপনার বার্তা লিখুন…','Write your message…')} className="min-h-12 flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-orange-400 disabled:opacity-50"/><button type="submit" disabled={busy || draft.trim().length<2 || conversation?.status === 'closed'} aria-label={bnText(lang,'পাঠান','Send')} className="rounded-xl bg-orange-500 p-3 text-white disabled:opacity-40"><Send size={17}/></button></div>
        <p className="text-[10px] text-slate-400">{bnText(lang,'চ্যাট চালু রাখতে এই ব্রাউজার সেশনে একটি নিরাপদ টোকেন রাখা হয়।','A private session token keeps this chat available in this browser session.')}</p>
      </form>
    </section>}
    <button type="button" onClick={toggleOpen} aria-expanded={open} aria-label={bnText(lang,'লাইভ চ্যাট খুলুন','Open live chat')} className="flex items-center gap-2 rounded-full bg-orange-500 px-5 py-3 font-bold text-white shadow-xl shadow-orange-950/30 transition hover:-translate-y-0.5">
      {open ? <X size={19}/> : <MessageCircle size={20}/>}<span>{bnText(lang,'লাইভ চ্যাট','Live chat')}</span>
    </button>
  </div>;
}

export function WebsiteLiveChatInboxPanel({ lang }: { lang: AppLanguage }) {
  const [status, setStatus] = useState<'all' | 'open' | 'in_progress' | 'closed'>('all');
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [aiSettings, setAiSettings] = useState<{ enabled: boolean; providerConfigured: boolean } | null>(null);
  const [aiSettingsBusy, setAiSettingsBusy] = useState(false);

  const loadAiSettings = useCallback(async () => {
    try { setAiSettings(await apiClient.getAdminWebsiteChatAiSettings()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to load AI support settings.'); }
  }, []);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.getAdminWebsiteChatConversations(status);
      setConversations(result.conversations);
      setSelectedId(current => current && result.conversations.some(item=>item.id===current) ? current : (result.conversations[0]?.id || ''));
      setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load website chat inbox.'); }
    finally { setLoading(false); }
  }, [status]);

  const loadSelected = useCallback(async () => {
    if (!selectedId) { setMessages([]); return; }
    try {
      const result = await apiClient.getAdminWebsiteChatConversation(selectedId);
      setMessages(result.messages);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load conversation.'); }
  }, [selectedId]);

  useEffect(() => { void loadInbox(); const timer=window.setInterval(()=>void loadInbox(),12000); return ()=>window.clearInterval(timer); }, [loadInbox]);
  useEffect(() => { void loadAiSettings(); }, [loadAiSettings]);
  useEffect(() => { void loadSelected(); const timer=window.setInterval(()=>void loadSelected(),8000); return ()=>window.clearInterval(timer); }, [loadSelected]);

  const reply = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || draft.trim().length<2 || busy) return;
    setBusy(true);
    try { await apiClient.replyAdminWebsiteChat(selectedId,draft.trim()); setDraft(''); await loadSelected(); await loadInbox(); }
    catch(err) { setError(err instanceof Error ? err.message : 'Unable to send reply.'); }
    finally { setBusy(false); }
  };
  const changeStatus = async (next: 'open'|'in_progress'|'closed') => {
    if (!selectedId) return;
    setBusy(true);
    try { await apiClient.updateAdminWebsiteChatStatus(selectedId,next); await loadInbox(); await loadSelected(); }
    catch(err) { setError(err instanceof Error ? err.message : 'Unable to update conversation.'); }
    finally { setBusy(false); }
  };
  const active = conversations.find(item=>item.id===selectedId);
  const activeAiPaused = active?.aiPaused === true || Number(active?.aiPaused) === 1;
  const toggleGlobalAi = async () => {
    if (!aiSettings || (!aiSettings.providerConfigured && !aiSettings.enabled) || aiSettingsBusy) return;
    setAiSettingsBusy(true);
    try { setAiSettings(await apiClient.updateAdminWebsiteChatAiSettings(!aiSettings.enabled)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update AI support settings.'); }
    finally { setAiSettingsBusy(false); }
  };
  const toggleConversationAi = async () => {
    if (!active || !aiSettings || (!aiSettings.providerConfigured && !aiSettings.enabled) || busy) return;
    setBusy(true);
    try {
      await apiClient.updateAdminWebsiteChatConversationAi(active.id, !activeAiPaused);
      await loadInbox();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update conversation AI settings.'); }
    finally { setBusy(false); }
  };

  return <section className="space-y-4 rounded-2xl border border-orange-400/20 bg-slate-950/40 p-4 text-sm text-inherit">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black">{bnText(lang,'ওয়েবসাইট লাইভ চ্যাট ইনবক্স','Website live chat inbox')}</h2><p className="text-xs opacity-65">{bnText(lang,'ভিজিটরের বার্তা দেখুন এবং সরাসরি উত্তর দিন। ৮–১২ সেকেন্ড পরপর আপডেট হয়।','Read visitor messages and reply. Updates every 8–12 seconds.')}</p></div><button type="button" onClick={()=>void loadInbox()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold disabled:opacity-50"><RefreshCw size={14}/>{bnText(lang,'রিফ্রেশ','Refresh')}</button></header>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-400/20 bg-violet-500/5 p-3">
      <div>
        <b>{bnText(lang,'AI কাস্টমার রিপ্লাই','AI customer replies')}</b>
        <p className="mt-1 text-xs opacity-70">{!aiSettings ? bnText(lang,'AI সেটিংস লোড হচ্ছে…','Loading AI settings…') : !aiSettings.providerConfigured ? bnText(lang,'AI provider কনফিগার করা নেই। বিদ্যমান Study Coach external AI provider সেট করতে হবে।','AI provider is not configured. Configure the existing Study Coach external AI provider first.') : aiSettings.enabled ? bnText(lang,'ভিজিটরের স্পষ্ট সম্মতি থাকলেই AI উত্তর দেবে; প্রকাশিত কোর্সের তথ্য/ফি ব্যবহার করবে এবং অনিশ্চিত প্রশ্ন টিমে পাঠাবে। Admin উত্তর দিলে ওই চ্যাটে AI pause হবে।','AI replies only after visitor opt-in, uses published course facts and fees, and hands uncertain questions to the team. An Admin reply pauses AI for that chat.') : bnText(lang,'Provider প্রস্তুত, তবে স্বয়ংক্রিয় উত্তর বন্ধ।','Provider is ready, but automatic replies are off.')}</p>
      </div>
      {aiSettings && (aiSettings.providerConfigured || aiSettings.enabled) && <button type="button" onClick={()=>void toggleGlobalAi()} disabled={aiSettingsBusy} className="rounded-lg bg-violet-500 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{aiSettingsBusy ? bnText(lang,'অপেক্ষা করুন…','Please wait…') : aiSettings.enabled ? bnText(lang,'AI বন্ধ করুন','Turn AI off') : bnText(lang,'AI চালু করুন','Turn AI on')}</button>}
    </div>
    {error&&<p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-rose-500">{error}</p>}
    <div className="flex flex-wrap gap-2">{(['all','open','in_progress','closed'] as const).map(value=><button type="button" key={value} onClick={()=>setStatus(value)} className={status===value?'rounded-full bg-orange-500 px-3 py-1.5 text-xs font-bold text-white':'rounded-full border border-white/15 px-3 py-1.5 text-xs'}>{value==='all'?bnText(lang,'সব','All'):value==='open'?bnText(lang,'নতুন','Open'):value==='in_progress'?bnText(lang,'চলমান','In progress'):bnText(lang,'বন্ধ','Closed')}</button>)}</div>
    <div className="grid min-h-[360px] gap-3 lg:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.5fr)]">
      <div className="max-h-[520px] space-y-2 overflow-y-auto">{conversations.map(item=><button type="button" key={item.id} onClick={()=>setSelectedId(item.id)} className={selectedId===item.id?'w-full rounded-xl border border-orange-400/60 bg-orange-500/10 p-3 text-left':'w-full rounded-xl border border-white/10 p-3 text-left hover:bg-white/5'}><div className="flex items-center justify-between gap-2"><b className="truncate">{item.visitorName||bnText(lang,'নামহীন ভিজিটর','Website visitor')}</b><span className="text-[10px] opacity-65">{item.status}</span></div><p className="mt-1 truncate text-xs opacity-65">{item.visitorEmail||item.id}</p><p className="mt-1 text-[10px] text-violet-300">{item.aiConsent===true||Number(item.aiConsent)===1?bnText(lang,'AI সম্মতি দেওয়া হয়েছে','AI consent granted'):bnText(lang,'AI সম্মতি নেই','No AI consent')}</p><time className="mt-1 block text-[10px] opacity-50">{new Date(item.updatedAt).toLocaleString(lang==='bn'?'bn-BD':'en-US')}</time></button>)}
      {!conversations.length&&<p className="rounded-xl border border-dashed border-white/15 p-5 text-center opacity-60">{loading?bnText(lang,'লোড হচ্ছে…','Loading…'):bnText(lang,'এখনো কোনো চ্যাট নেই।','No website chats yet.')}</p>}</div>
      <div className="flex min-h-[340px] flex-col rounded-xl border border-white/10 p-3">
        {active?<><div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3"><div><b>{active.visitorName||bnText(lang,'নামহীন ভিজিটর','Website visitor')}</b><p className="text-xs opacity-60">{active.visitorEmail||active.id}</p><p className="mt-1 text-[10px] text-violet-200">{bnText(lang,'AI সম্মতি: ','AI consent: ')}{active.aiConsent===true||Number(active.aiConsent)===1?bnText(lang,'দেওয়া হয়েছে','Granted'):bnText(lang,'দেওয়া হয়নি','Not granted')}{active.aiConsentAt?` · ${new Date(active.aiConsentAt).toLocaleString(lang==='bn'?'bn-BD':'en-US')}`:''}</p></div><select aria-label="Conversation status" disabled={busy} value={active.status} onChange={e=>void changeStatus(e.target.value as 'open'|'in_progress'|'closed')} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-2 text-xs"><option value="open">Open</option><option value="in_progress">In progress</option><option value="closed">Closed</option></select>{aiSettings && (aiSettings.providerConfigured || aiSettings.enabled)&&<button type="button" onClick={()=>void toggleConversationAi()} disabled={busy} className="rounded-lg border border-violet-400/30 px-2 py-2 text-xs font-bold text-violet-200 disabled:opacity-50">{activeAiPaused?bnText(lang,'AI চালু করুন','Resume AI'):bnText(lang,'AI pause করুন','Pause AI')}</button>}</div>
          <div className="flex-1 space-y-2 overflow-y-auto py-3">{messages.map(message=><div key={message.id} className={message.authorRole==='admin'?'ml-auto max-w-[85%] rounded-xl bg-sky-500/15 p-3':message.authorRole==='ai'?'mr-auto max-w-[85%] rounded-xl border border-violet-400/20 bg-violet-500/10 p-3':'mr-auto max-w-[85%] rounded-xl bg-white/5 p-3'}><p className="mb-1 text-[10px] font-bold uppercase opacity-60">{message.authorRole==='ai'?bnText(lang,'AI সহকারী','AI assistant'):message.authorRole==='admin'?bnText(lang,'Admin','Admin'):bnText(lang,'ভিজিটর','Visitor')}</p><p className="whitespace-pre-wrap break-words">{message.body}</p><time className="mt-1 block text-[10px] opacity-50">{new Date(message.createdAt).toLocaleString(lang==='bn'?'bn-BD':'en-US')}</time></div>)}</div>
          {active.status!=='closed'&&<form onSubmit={reply} className="flex gap-2 border-t border-white/10 pt-3"><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} minLength={2} rows={2} placeholder={bnText(lang,'উত্তর লিখুন…','Write a reply…')} className="min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-transparent p-3 outline-none"/><button type="submit" disabled={busy||draft.trim().length<2} className="self-end rounded-xl bg-orange-500 p-3 text-white disabled:opacity-40"><Send size={16}/></button></form>}
          {active.status==='closed'&&<p className="pt-3 text-xs opacity-65">{bnText(lang,'এই চ্যাট বন্ধ। উত্তর দিতে Open করুন।','This chat is closed. Reopen it to reply.')}</p>}
        </>:<div className="flex flex-1 items-center justify-center text-center text-xs opacity-50">{bnText(lang,'একটি কথোপকথন নির্বাচন করুন।','Select a conversation.')}</div>}
      </div>
    </div>
  </section>;
}
