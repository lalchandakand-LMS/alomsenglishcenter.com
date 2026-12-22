import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/apiClient';

export function AdminLiveKitMonitor() {
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof apiClient.getLiveKitAdminStatus>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const next = await apiClient.getLiveKitAdminStatus();
      setSnapshot(next);
      setError(next.error || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'LiveKit status could not be loaded.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const healthy = snapshot?.configured && snapshot.reachable;
  return (
    <section className="xl:col-span-12 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-sm font-extrabold">AEC LiveKit Server Health</h2><p className="text-[11px] text-slate-500 mt-1">Private SFU status · refreshes every 30 seconds</p></div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${healthy ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>{loading ? 'Checking…' : healthy ? 'Server reachable' : snapshot?.configured ? 'Server unreachable' : 'Not configured'}</span>
          <button type="button" onClick={() => void refresh()} className="rounded-lg border border-slate-500/20 px-3 py-1.5 text-xs font-bold">Refresh</button>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      {snapshot && <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ['Active SFU rooms', String(snapshot.activeRooms)],
            ['Connected participants', String(snapshot.connectedParticipants)],
            ['Reported room capacity', String(snapshot.participantCapacity)],
            ['Configured', snapshot.configured ? 'Yes' : 'No'],
          ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-500/15 bg-white/40 dark:bg-slate-950/20 p-3"><p className="text-[10px] text-slate-500">{label}</p><p className="text-lg font-extrabold tabular-nums">{value}</p></div>)}
        </div>
        {snapshot.classes?.length ? <div className="space-y-2">
          {snapshot.classes.map((item) => <div key={item.classId} className="rounded-xl border border-slate-500/15 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-xs font-bold truncate">{item.title}</p><p className="text-[10px] text-slate-500">{item.connectedParticipants}/{item.maxParticipants || 100} connected · {item.learnerSeatsBooked}/{item.learnerSeatsTotal} learner bookings</p></div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.state === 'connected' && item.capacityVerified ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>{item.state === 'connected' ? (item.capacityVerified ? '100-seat limit verified' : 'Capacity mismatch') : item.state === 'room_not_found' ? 'Room not found' : item.state === 'waiting_for_service' ? 'Waiting for SFU config' : 'Capacity mismatch'}</span>
          </div>)}
        </div> : <p className="text-xs text-slate-500">No active AEC LiveKit classes.</p>}
        {snapshot.sampledAt && <p className="text-[10px] text-slate-500">Last checked: {new Date(snapshot.sampledAt).toLocaleString()}</p>}
      </>}
    </section>
  );
}
