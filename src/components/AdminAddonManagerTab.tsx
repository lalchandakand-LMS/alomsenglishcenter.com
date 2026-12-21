import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, PlugZap, RefreshCw, ShieldCheck } from 'lucide-react';
import { ApiError, apiClient } from '../lib/apiClient';
import type { AppLanguage } from '../i18n/translations';
import { confirmAction } from '../utils/confirmDialog';

type AddonLifecycleState = 'installed' | 'configured' | 'tested' | 'enabled' | 'degraded' | 'disabled';
interface AddonRecord {
  addonId: string;
  lifecycleState: AddonLifecycleState;
  testStatus: string;
  lastTestAt: string | null;
  safeErrorSummary: string;
  installedAt: string;
  updatedAt: string;
  updatedBy: string;
  configured: boolean;
  secretPresent: boolean;
  providerId: string | null;
  endpoint: string | null;
}

const TRANSITIONS: Record<AddonLifecycleState, AddonLifecycleState[]> = {
  installed: ['configured', 'disabled'],
  configured: ['disabled'],
  tested: ['enabled', 'configured', 'disabled'],
  enabled: ['degraded', 'disabled'],
  degraded: ['disabled'],
  disabled: ['configured', 'tested'],
};

const STATE_LABELS: Record<AddonLifecycleState, { en: string; bn: string }> = {
  installed: { en: 'Installed', bn: 'ইনস্টলড' },
  configured: { en: 'Configured', bn: 'কনফিগারড' },
  tested: { en: 'Tested', bn: 'পরীক্ষিত' },
  enabled: { en: 'Enabled', bn: 'সক্রিয়' },
  degraded: { en: 'Degraded', bn: 'সমস্যাযুক্ত' },
  disabled: { en: 'Disabled', bn: 'নিষ্ক্রিয়' },
};

export function AdminAddonManagerTab({ lang }: { lang: AppLanguage }) {
  const isBn = lang === 'bn';
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAddon, setBusyAddon] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [providerEndpoint, setProviderEndpoint] = useState('');
  const [providerApiKey, setProviderApiKey] = useState('');
  const [providerApiSecret, setProviderApiSecret] = useState('');
  const [providerSaving, setProviderSaving] = useState(false);
  const [providerTesting, setProviderTesting] = useState(false);
  const [auditAddon, setAuditAddon] = useState<string | null>(null);
  const [auditEvents, setAuditEvents] = useState<Array<{ id: string; actorUid: string; action: string; outcome: string; details: Record<string, string | number | boolean>; createdAt: string }>>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  type LiveKitAdminSnapshot = Awaited<ReturnType<typeof apiClient.getLiveKitAdminStatus>>;
  const [liveKitSnapshot, setLiveKitSnapshot] = useState<LiveKitAdminSnapshot | null>(null);
  const [liveKitLoading, setLiveKitLoading] = useState(false);
  const [liveKitError, setLiveKitError] = useState('');

  const loadAddons = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiClient.getAdminAddons();
      setAddons(result.addons);
      const liveClassAddon = result.addons.find((item) => item.addonId === 'aec.live-class');
      if (liveClassAddon?.endpoint) setProviderEndpoint(liveClassAddon.endpoint);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isBn ? 'Addon তালিকা লোড করা যায়নি।' : 'Unable to load addons.'));
    } finally {
      setLoading(false);
    }
  }, [isBn]);

  useEffect(() => { void loadAddons(); }, [loadAddons]);

  const refreshLiveKitStatus = useCallback(async () => {
    setLiveKitLoading(true);
    setLiveKitError('');
    try {
      const snapshot = await apiClient.getLiveKitAdminStatus();
      setLiveKitSnapshot(snapshot);
      if (snapshot.error) setLiveKitError(snapshot.error);
    } catch (err) {
      setLiveKitError(err instanceof Error ? err.message : (isBn ? 'LiveKit সার্ভারের অবস্থা পাওয়া যায়নি।' : 'Unable to read LiveKit service status.'));
    } finally {
      setLiveKitLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    void refreshLiveKitStatus();
    const timer = window.setInterval(() => void refreshLiveKitStatus(), 30000);
    return () => window.clearInterval(timer);
  }, [refreshLiveKitStatus]);

  const counts = useMemo(() => ({
    total: addons.length,
    enabled: addons.filter((item) => item.lifecycleState === 'enabled').length,
    attention: addons.filter((item) => item.lifecycleState === 'degraded').length,
  }), [addons]);

  const changeState = async (addon: AddonRecord, nextState: AddonLifecycleState) => {
    const label = STATE_LABELS[nextState][isBn ? 'bn' : 'en'];
    const prompt = isBn
      ? `${addon.addonId} Addon-এর অবস্থা ${label} করতে চান?`
      : `Change ${addon.addonId} to ${label}?`;
    if (!(await confirmAction(prompt, { title: isBn ? 'Addon পরিবর্তন নিশ্চিত করুন' : 'Confirm addon change' }))) return;
    setBusyAddon(addon.addonId);
    setError('');
    setNotice('');
    try {
      await apiClient.updateAdminAddonLifecycle(addon.addonId, nextState, 'Changed by Admin from Addon Manager.');
      setNotice(isBn ? 'Addon lifecycle আপডেট হয়েছে।' : 'Addon lifecycle updated.');
      await loadAddons();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err instanceof Error ? err.message : 'Addon update failed.'));
    } finally {
      setBusyAddon(null);
    }
  };


  const loadAuditHistory = async (addonId: string) => {
    setAuditAddon(addonId);
    setAuditLoading(true);
    setError('');
    try {
      const result = await apiClient.getAdminAddonAudit(addonId);
      setAuditEvents(result.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isBn ? 'Audit History লোড করা যায়নি।' : 'Could not load audit history.'));
      setAuditEvents([]);
    } finally {
      setAuditLoading(false);
    }
  };

  const saveProviderConfig = async () => {
    if (!providerEndpoint.trim() || !providerApiKey.trim() || !providerApiSecret.trim()) {
      setError(isBn ? 'Endpoint, API Key এবং API Secret দিন।' : 'Enter the endpoint, API Key and API Secret.');
      return;
    }
    setProviderSaving(true);
    setError('');
    setNotice('');
    try {
      await apiClient.saveAdminAddonProviderConfig('aec.live-class', {
        providerId: 'livekit',
        endpoint: providerEndpoint.trim(),
        apiKey: providerApiKey.trim(),
        apiSecret: providerApiSecret.trim(),
      });
      setProviderApiKey('');
      setProviderApiSecret('');
      setNotice(isBn ? 'LiveKit configuration নিরাপদে সংরক্ষিত হয়েছে। এখন Connection Test করুন।' : 'LiveKit configuration saved securely. Run the connection test next.');
      await loadAddons();
    } catch (err) {
      setError(err instanceof Error ? err.message : (isBn ? 'Provider configuration সংরক্ষণ করা যায়নি।' : 'Could not save provider configuration.'));
    } finally {
      setProviderSaving(false);
    }
  };

  const testProviderConnection = async () => {
    setProviderTesting(true);
    setError('');
    setNotice('');
    try {
      const result = await apiClient.testAdminAddonProviderConnection('aec.live-class');
      setNotice(result.message);
      await loadAddons();
    } catch (err) {
      setError(err instanceof Error ? err.message : (isBn ? 'Connection Test ব্যর্থ হয়েছে।' : 'Connection test failed.'));
      await loadAddons();
    } finally {
      setProviderTesting(false);
    }
  };

  const panel = 'rounded-2xl border border-orange-400/20 bg-slate-950/55 shadow-[0_0_28px_rgba(249,115,22,0.08)]';
  const muted = 'text-slate-400';

  return (
    <section className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-orange-400/25 bg-gradient-to-br from-orange-500/15 via-slate-950/90 to-slate-900/80 p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-orange-500/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-orange-300"><PlugZap className="h-5 w-5" /><span className="text-xs font-black uppercase tracking-[0.18em]">AEC Addon Center</span></div>
            <h2 className="text-2xl font-black text-white">{isBn ? 'Addon Manager' : 'Addon Manager'}</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">{isBn ? 'ঐচ্ছিক সেবা ও Provider এক জায়গা থেকে পরিচালনা করুন। গোপন API Key কখনো এই তালিকায় দেখানো হয় না।' : 'Manage optional services and providers in one place. Secret API credentials are never displayed here.'}</p>
          </div>
          <button type="button" onClick={() => void loadAddons()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-orange-300/30 bg-orange-400/10 px-4 py-2 text-sm font-bold text-orange-200 hover:bg-orange-400/20 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{isBn ? 'রিফ্রেশ' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: isBn ? 'মোট Addon' : 'Total Addons', value: counts.total, icon: <PlugZap className="h-5 w-5" /> },
          { label: isBn ? 'সক্রিয়' : 'Enabled', value: counts.enabled, icon: <CheckCircle2 className="h-5 w-5" /> },
          { label: isBn ? 'মনোযোগ প্রয়োজন' : 'Needs Attention', value: counts.attention, icon: <CircleAlert className="h-5 w-5" /> },
        ].map((item) => <div key={item.label} className={`${panel} p-4`}>
          <div className="flex items-center justify-between text-orange-300">{item.icon}<span className="text-2xl font-black tabular-nums text-white">{item.value}</span></div>
          <p className={`mt-2 text-xs font-bold ${muted}`}>{item.label}</p>
        </div>)}
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}

      <div className={`${panel} p-4 sm:p-5`}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h3 className="font-black text-white">{isBn ? 'ইনস্টল করা Addon' : 'Installed Addons'}</h3><p className={`mt-1 text-xs ${muted}`}>{isBn ? 'Lifecycle পরিবর্তন কেবল Admin PIN যাচাইয়ের পর করা যাবে।' : 'Lifecycle changes require the Admin PIN grant.'}</p></div>
          <ShieldCheck className="h-6 w-6 text-orange-300" />
        </div>
        {loading ? <div className={`py-10 text-center text-sm ${muted}`}>{isBn ? 'লোড হচ্ছে…' : 'Loading addons…'}</div> :
          addons.length === 0 ? <div className="rounded-xl border border-dashed border-slate-600/70 px-5 py-10 text-center">
            <PlugZap className="mx-auto h-9 w-9 text-orange-300/80" />
            <p className="mt-3 font-bold text-white">{isBn ? 'এখনো কোনো Addon নিবন্ধিত হয়নি' : 'No addons registered yet'}</p>
            <p className={`mx-auto mt-2 max-w-xl text-xs leading-6 ${muted}`}>{isBn ? 'Live Class Provider হবে প্রথম Addon। Provider সংযোগ, Credential Save ও Connection Test API সম্পন্ন হলে এখানে LiveKit, Zoom বা Google Meet-এর অবস্থা দেখা যাবে।' : 'The Addon Manager APIs are ready. Configure the institution-controlled LiveKit SFU below, save its credentials securely, and pass the connection test before enabling the Live Class addon. Zoom and Google Meet are not yet available providers.'}</p>
          </div> :
          <div className="space-y-3">{addons.map((addon) => <article key={addon.addonId} className="rounded-xl border border-slate-700/70 bg-slate-900/55 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><h4 className="break-all font-bold text-white">{addon.addonId}</h4><p className={`mt-1 text-xs ${muted}`}>{addon.providerId || (isBn ? 'Provider নির্ধারিত নয়' : 'No provider selected')}</p></div>
              <span className="rounded-full border border-orange-300/25 bg-orange-400/10 px-3 py-1 text-xs font-bold text-orange-200">{STATE_LABELS[addon.lifecycleState][isBn ? 'bn' : 'en']}</span>
            </div>
            <div className={`mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs ${muted}`}>
              <span>{isBn ? 'Credential' : 'Credential'}: {addon.secretPresent ? (isBn ? 'সংরক্ষিত' : 'Stored') : (isBn ? 'নেই' : 'Not set')}</span>
              <span>{isBn ? 'কনফিগারেশন' : 'Configuration'}: {addon.configured ? '✓' : '—'}</span>
              <span>{isBn ? 'সর্বশেষ পরীক্ষা' : 'Last test'}: {addon.lastTestAt ? new Date(addon.lastTestAt).toLocaleString(isBn ? 'bn-BD' : 'en-GB') : '—'}</span>
              {addon.testStatus && <span>{isBn ? 'পরীক্ষার ফল' : 'Test result'}: {addon.testStatus}</span>}
            </div>
            {addon.safeErrorSummary && <p className="mt-2 text-xs text-rose-300">{addon.safeErrorSummary}</p>}
            <div className="mt-4 flex flex-wrap gap-2">{TRANSITIONS[addon.lifecycleState].map((state) => <button key={state} type="button" disabled={busyAddon === addon.addonId} onClick={() => void changeState(addon, state)} className="rounded-lg border border-orange-300/25 bg-orange-400/10 px-3 py-2 text-xs font-bold text-orange-100 hover:bg-orange-400/20 disabled:opacity-50">{busyAddon === addon.addonId ? '…' : (isBn ? STATE_LABELS[state].bn : STATE_LABELS[state].en)}</button>)}</div>
            <button type="button" onClick={() => void loadAuditHistory(addon.addonId)} className="mt-3 rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 hover:border-orange-300/50 hover:text-orange-200">{isBn ? 'Audit History দেখুন' : 'View Audit History'}</button>
          </article>)}</div>}
      </div>



      {auditAddon && <div className={`${panel} space-y-3 p-4 sm:p-5`}>
        <div className="flex items-center justify-between gap-3"><div><h3 className="font-black text-white">{isBn ? 'Audit History' : 'Audit History'}</h3><p className={`mt-1 text-xs ${muted}`}>{auditAddon} · {isBn ? 'সর্বশেষ ৫০টি ঘটনা' : 'Latest 50 events'}</p></div><button type="button" onClick={() => void loadAuditHistory(auditAddon)} className="rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-200">{isBn ? 'রিফ্রেশ' : 'Refresh'}</button></div>
        {auditLoading ? <p className={`text-sm ${muted}`}>{isBn ? 'লোড হচ্ছে…' : 'Loading…'}</p> : auditEvents.length === 0 ? <p className={`text-sm ${muted}`}>{isBn ? 'কোনো Audit Event নেই।' : 'No audit events yet.'}</p> : <div className="space-y-2">{auditEvents.map((event) => <div key={event.id} className="rounded-xl border border-slate-700/70 bg-slate-900/55 p-3"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-bold text-white">{event.action}</span><span className="text-[11px] text-slate-400">{new Date(event.createdAt).toLocaleString(isBn ? 'bn-BD' : 'en-GB')}</span></div><p className="mt-1 text-[11px] text-slate-400">{event.actorUid} · {event.outcome}</p>{Object.keys(event.details).length > 0 && <p className="mt-1 break-words text-[11px] text-slate-300">{Object.entries(event.details).map(([key, value]) => `${key}: ${value}`).join(' · ')}</p>}</div>)}</div>}
      </div>}

      {addons.some((addon) => addon.addonId === 'aec.live-class') && <div className={`${panel} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-black text-white">{isBn ? 'Live Class সার্ভার মনিটর' : 'Live Class Server Monitor'}</h3>
            <p className={`mt-1 text-xs leading-5 ${muted}`}>{isBn ? 'LiveKit SFU সংযোগ, সক্রিয় রুম ও অংশগ্রহণকারীর বর্তমান অবস্থা।' : 'LiveKit SFU connectivity, active rooms and current participant status.'}</p>
          </div>
          <button type="button" onClick={() => void refreshLiveKitStatus()} disabled={liveKitLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 hover:border-orange-300/50 disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${liveKitLoading ? 'animate-spin' : ''}`} />{isBn ? 'রিফ্রেশ' : 'Refresh'}
          </button>
        </div>
        {liveKitError && <p role="alert" className="rounded-lg border border-rose-400/25 bg-rose-500/10 p-3 text-xs text-rose-200">{liveKitError}</p>}
        {liveKitSnapshot ? <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: isBn ? 'সার্ভার অবস্থা' : 'Service status', value: liveKitSnapshot.reachable ? (isBn ? 'সংযুক্ত' : 'Connected') : liveKitSnapshot.configured ? (isBn ? 'অপ্রাপ্য' : 'Unreachable') : (isBn ? 'কনফিগার হয়নি' : 'Not configured'), good: liveKitSnapshot.reachable },
              { label: isBn ? 'সক্রিয় SFU রুম' : 'Active SFU rooms', value: liveKitSnapshot.activeRooms, good: liveKitSnapshot.reachable },
              { label: isBn ? 'সংযুক্ত অংশগ্রহণকারী' : 'Connected participants', value: liveKitSnapshot.connectedParticipants, good: true },
              { label: isBn ? 'রুমের কনফিগার্ড সীমা' : 'Configured room capacity', value: liveKitSnapshot.participantCapacity, good: false },
            ].map((metric) => <div key={metric.label} className="rounded-xl border border-slate-700/70 bg-slate-900/55 p-3">
              <p className="text-[10px] font-bold text-slate-400">{metric.label}</p>
              <p className={`mt-1 break-words text-sm font-black ${metric.good ? 'text-emerald-300' : 'text-amber-200'}`}>{metric.value}</p>
            </div>)}
          </div>
          {liveKitSnapshot.classes?.length ? <div className="space-y-2">
            <h4 className="text-xs font-black text-slate-200">{isBn ? 'সক্রিয় LiveKit ক্লাস' : 'Active LiveKit classes'}</h4>
            {liveKitSnapshot.classes.map((item) => {
              const verified = item.state === 'connected' && item.capacityVerified === true && item.maxParticipants === 100;
              const stateLabel = verified ? (isBn ? 'রুমের ১০০ আসন সীমা যাচাই হয়েছে' : '100-seat room cap verified')
                : item.state === 'room_not_found' ? (isBn ? 'রুম পাওয়া যায়নি' : 'Room not found')
                : item.state === 'waiting_for_service' ? (isBn ? 'SFU সংযোগের অপেক্ষায়' : 'Waiting for SFU')
                : item.state === 'capacity_mismatch' ? (isBn ? 'রুমের আসন সীমা মেলেনি' : 'Room capacity mismatch')
                : (isBn ? 'রুমের সীমা যাচাই হয়নি' : 'Room cap not verified');
              return <div key={item.classId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-900/55 p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-xs font-bold text-white">{item.title}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{item.connectedParticipants}/{item.maxParticipants || 100} {isBn ? 'সংযুক্ত' : 'connected'} · {item.learnerSeatsBooked}/{item.learnerSeatsTotal} {isBn ? 'বুকিং' : 'booked'}</p>
                </div>
                <span className={`text-[10px] font-bold ${verified ? 'text-emerald-300' : 'text-amber-200'}`}>{stateLabel}</span>
              </div>;
            })}
          </div> : <p className={`text-xs ${muted}`}>{isBn ? 'এখন কোনো সক্রিয় LiveKit ক্লাস নেই।' : 'No active LiveKit classes right now.'}</p>}
          {liveKitSnapshot.sampledAt && <p className="text-[10px] text-slate-500">{isBn ? 'সর্বশেষ পরীক্ষা: ' : 'Last checked: '}{new Date(liveKitSnapshot.sampledAt).toLocaleString(isBn ? 'bn-BD' : 'en-GB')}</p>}
        </> : liveKitLoading ? <p className={`text-xs ${muted}`}>{isBn ? 'সার্ভার পরীক্ষা হচ্ছে…' : 'Checking service…'}</p> : null}
        <p className="rounded-lg border border-amber-400/20 bg-amber-500/5 p-3 text-[11px] leading-5 text-amber-100/80">{isBn ? 'সতর্কতা: ১০০ আসনের room cap যাচাই হওয়া মানে ১০০ জনের বাস্তব ক্লাস সক্ষমতা প্রমাণিত নয়। উৎপাদনে চালুর আগে VPS, নেটওয়ার্ক এবং ২০→৩০→৫০→১০০ জনের load test পাস করতে হবে।' : 'Important: a verified 100-seat room cap does not prove real-world capacity. Production use still requires the media VPS, network verification and staged 20→30→50→100 participant load tests.'}</p>
      </div>}

      {addons.some((addon) => addon.addonId === 'aec.live-class') && <div className={`${panel} space-y-4 p-4 sm:p-5`}>
        <div>
          <h3 className="font-black text-white">{isBn ? 'Live Class Provider সংযোগ' : 'Live Class Provider Connection'}</h3>
          <p className={`mt-1 text-xs leading-6 ${muted}`}>{isBn ? 'প্রথম সমর্থিত Provider হলো LiveKit SFU। আপনার VPS/Cloud LiveKit সার্ভারের WSS URL, API Key ও Secret দিন। Secret সংরক্ষণের পর আর browser-এ ফেরত পাঠানো হবে না।' : 'LiveKit SFU is the first supported provider. Enter your VPS/cloud LiveKit WSS URL, API Key and Secret. The secret is encrypted at rest and never returned to the browser.'}</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs font-bold text-slate-300 md:col-span-2">
            <span>LiveKit WSS Endpoint</span>
            <input value={providerEndpoint} onChange={(event) => setProviderEndpoint(event.target.value)} placeholder="wss://livekit.example.com" autoComplete="url" className="w-full rounded-xl border border-slate-600 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400" />
          </label>
          <label className="space-y-1 text-xs font-bold text-slate-300">
            <span>API Key</span>
            <input type="password" value={providerApiKey} onChange={(event) => setProviderApiKey(event.target.value)} placeholder={isBn ? 'API Key লিখুন' : 'Enter API Key'} autoComplete="new-password" className="w-full rounded-xl border border-slate-600 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400" />
          </label>
          <label className="space-y-1 text-xs font-bold text-slate-300">
            <span>API Secret</span>
            <input type="password" value={providerApiSecret} onChange={(event) => setProviderApiSecret(event.target.value)} placeholder={isBn ? 'নতুন Secret লিখুন' : 'Enter API Secret'} autoComplete="new-password" className="w-full rounded-xl border border-slate-600 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void saveProviderConfig()} disabled={providerSaving || providerTesting} className="rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-black text-white hover:bg-orange-400 disabled:opacity-50">{providerSaving ? (isBn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : (isBn ? 'নিরাপদে সংরক্ষণ' : 'Save Securely')}</button>
          <button type="button" onClick={() => void testProviderConnection()} disabled={providerSaving || providerTesting || !addons.find((addon) => addon.addonId === 'aec.live-class')?.secretPresent} className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-black text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50">{providerTesting ? (isBn ? 'পরীক্ষা হচ্ছে…' : 'Testing…') : (isBn ? 'Connection Test' : 'Test Connection')}</button>
          {addons.find((addon) => addon.addonId === 'aec.live-class')?.secretPresent && <span className="text-xs text-emerald-300">{isBn ? 'Credential সংরক্ষিত' : 'Credentials stored'}</span>}
        </div>
        <p className={`text-xs leading-5 ${muted}`}>{isBn ? 'নিরাপত্তার জন্য private/local IP, HTTP, URL path, redirect এবং non-public DNS address ব্লক করা হয়। Connection Test সফল না হওয়া পর্যন্ত Addon Enable করবেন না।' : 'For security, private/local IPs, HTTP, URL paths, redirects and non-public DNS answers are blocked. Do not enable the addon until the connection test passes.'}</p>
      </div>}

      <div className={`${panel} flex items-start gap-3 p-4`}>
        <Activity className="mt-0.5 h-5 w-5 shrink-0 text-orange-300" />
        <div><p className="text-sm font-bold text-white">{isBn ? 'নিরাপত্তা ও পরিচালনা' : 'Security & Operations'}</p><p className={`mt-1 text-xs leading-6 ${muted}`}>{isBn ? 'এই স্ক্রিনে শুধু নিরাপদ Addon metadata দেখানো হয়। Secret, API Key বা encrypted credential কখনো browser-এ ফেরত পাঠানো হয় না।' : 'This screen displays safe addon metadata only. Secrets, API keys and encrypted credentials are never returned to the browser.'}</p></div>
      </div>
    </section>
  );
}
