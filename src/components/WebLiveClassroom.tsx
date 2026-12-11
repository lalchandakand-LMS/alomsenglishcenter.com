import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../lib/apiClient';

type Props = { liveClass: { id: string; title: string }; onClose: () => void };
type Peer = { user_id: string; display_name: string; role: string };
type Tile = { userId: string; displayName: string; stream: MediaStream };
type ChatLine = { id: string; name: string; text: string; mine: boolean };

export function WebLiveClassroom({ liveClass, onClose }: Props) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteTiles, setRemoteTiles] = useState<Tile[]>([]);
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [classEnded, setClassEnded] = useState(false);
  const [error, setError] = useState('');
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const peerNamesRef = useRef<Map<string, string>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const cursorRef = useRef(new Date(Date.now() - 60_000).toISOString());
  const selfIdRef = useRef('');
  const localStreamRef = useRef<MediaStream | null>(null);
  const joinedRef = useRef(false);
  const pollingRef = useRef(false);
  const classEndedRef = useRef(false);
  const disposedRef = useRef(false);

  useEffect(() => {
    disposedRef.current = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    // The backend issues short-lived per-user TURN credentials when coturn is configured.
    // Keep the public STUN fallback for installations that have not configured a relay yet.
    let rtcConfig: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

    const refreshTiles = () => setRemoteTiles(Array.from(remoteStreamsRef.current.entries()).map(([userId, stream]) => ({
      userId, displayName: peerNamesRef.current.get(userId) || 'AEC Participant', stream,
    })));

    const sendSignal = async (type: string, toUserId: string, payload: unknown) => {
      try { await apiClient.sendLiveClassroomSignal(liveClass.id, { type, toUserId, payload }); }
      catch (err) { if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Class signal could not be sent.'); }
    };

    const closePeer = (userId: string) => {
      const pc = peersRef.current.get(userId);
      if (pc) { peersRef.current.delete(userId); pc.close(); }
      remoteStreamsRef.current.delete(userId);
      pendingIceRef.current.delete(userId);
      refreshTiles();
    };

    const createPeer = (peer: Peer) => {
      peerNamesRef.current.set(peer.user_id, peer.display_name || 'AEC Participant');
      const existing = peersRef.current.get(peer.user_id);
      if (existing) return existing;
      const pc = new RTCPeerConnection(rtcConfig);
      peersRef.current.set(peer.user_id, pc);
      localStreamRef.current?.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current!));
      pc.onicecandidate = (event) => {
        if (event.candidate && !disposedRef.current) void sendSignal('ice-candidate', peer.user_id, { candidate: event.candidate.toJSON() });
      };
      pc.ontrack = (event) => {
        const stream = event.streams[0];
        if (!stream || disposedRef.current) return;
        remoteStreamsRef.current.set(peer.user_id, stream);
        refreshTiles();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePeer(peer.user_id);
      };
      return pc;
    };

    const initiateOffer = async (peer: Peer) => {
      const pc = createPeer(peer);
      if (selfIdRef.current.localeCompare(peer.user_id) >= 0) return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal('offer', peer.user_id, { description: pc.localDescription });
      } catch (err) { if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Could not start video connection.'); }
    };

    const handleSignal = async (signal: { id: string; fromUserId: string; type: string; payload: any; createdAt: string }) => {
      if (seenSignalsRef.current.has(signal.id)) return;
      seenSignalsRef.current.add(signal.id);
      if (signal.createdAt > cursorRef.current) cursorRef.current = signal.createdAt;
      const payload = signal.payload || {};
      if (signal.type === 'peer-joined') {
        await initiateOffer({ user_id: signal.fromUserId, display_name: String(payload.displayName || 'AEC Participant'), role: String(payload.role || 'student') });
        return;
      }
      if (signal.type === 'peer-left') { closePeer(String(payload.userId || signal.fromUserId)); return; }
      if (signal.type === 'class-ended') {
        classEndedRef.current = true;
        if (pollTimer) clearInterval(pollTimer);
        setClassEnded(true);
        setError('The teacher has ended this live class.');
        localStreamRef.current?.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
        setLocalStream(null);
        Array.from(peersRef.current.values()).forEach((pc) => pc.close());
        peersRef.current.clear();
        remoteStreamsRef.current.clear();
        setRemoteTiles([]);
        return;
      }
      if (signal.type === 'chat' && typeof payload.text === 'string') {
        setChatLines((previous) => [...previous, { id: signal.id, name: peerNamesRef.current.get(signal.fromUserId) || 'AEC Participant', text: payload.text.slice(0, 1000), mine: false }].slice(-80));
        return;
      }
      if (signal.type === 'offer') {
        const peer = { user_id: signal.fromUserId, display_name: peerNamesRef.current.get(signal.fromUserId) || 'AEC Participant', role: 'student' };
        const pc = createPeer(peer);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
          const queued = pendingIceRef.current.get(signal.fromUserId) || [];
          for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
          pendingIceRef.current.delete(signal.fromUserId);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal('answer', signal.fromUserId, { description: pc.localDescription });
        } catch (err) { if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Could not accept video connection.'); }
        return;
      }
      if (signal.type === 'answer') {
        const pc = peersRef.current.get(signal.fromUserId);
        if (pc) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
            const queued = pendingIceRef.current.get(signal.fromUserId) || [];
            for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
            pendingIceRef.current.delete(signal.fromUserId);
          } catch { /* Ignore stale answers after a participant leaves. */ }
        }
        return;
      }
      if (signal.type === 'ice-candidate') {
        const pc = peersRef.current.get(signal.fromUserId);
        if (!pc || !pc.remoteDescription) {
          const queue = pendingIceRef.current.get(signal.fromUserId) || [];
          queue.push(payload.candidate as RTCIceCandidateInit);
          pendingIceRef.current.set(signal.fromUserId, queue);
        } else {
          try { await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch { /* Discard stale candidates. */ }
        }
      }
    };

    const poll = async () => {
      if (pollingRef.current || disposedRef.current || classEndedRef.current || !joinedRef.current) return;
      pollingRef.current = true;
      try {
        const result = await apiClient.pollLiveClassroomSignals(liveClass.id, cursorRef.current);
        for (const signal of result.signals) await handleSignal(signal);
      } catch (err) { if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Live classroom connection lost.'); }
      finally { pollingRef.current = false; }
    };

    const connect = async () => {
      try {
        setConnecting(true);
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone require a secure HTTPS connection in a supported browser.');
        const joined = await apiClient.joinLiveClassroom(liveClass.id);
        if (Array.isArray(joined.iceServers) && joined.iceServers.length > 0) {
          rtcConfig = { iceServers: joined.iceServers };
        }
        joinedRef.current = true;
        selfIdRef.current = joined.self.userId;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480, frameRate: 20 } });
        if (disposedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
        localStreamRef.current = stream;
        setLocalStream(stream);
        for (const peer of joined.peers) await initiateOffer(peer);
        pollTimer = setInterval(() => { void poll(); }, 1500);
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Could not join the AEC classroom.');
        if (joinedRef.current) { try { await apiClient.leaveLiveClassroom(liveClass.id); } catch { /* Best-effort cleanup. */ } joinedRef.current = false; }
      } finally { if (!disposedRef.current) setConnecting(false); }
    };

    void connect();
    return () => {
      disposedRef.current = true;
      if (pollTimer) clearInterval(pollTimer);
      if (joinedRef.current) void apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
      joinedRef.current = false;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
    };
  }, [liveClass.id]);

  const toggleMic = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = !next; });
    setCameraOff(next);
  };
  const sendChat = async () => {
    const text = chatDraft.trim();
    if (!text || classEnded) return;
    try {
      await apiClient.sendLiveClassroomSignal(liveClass.id, { type: 'chat', payload: { text } });
      setChatLines((previous) => [...previous, { id: `local-${Date.now()}`, name: 'You', text, mine: true }].slice(-80));
      setChatDraft('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send message.'); }
  };
  const endClass = async () => {
    try {
      await apiClient.endLiveClassroom(liveClass.id);
      classEndedRef.current = true;
      setClassEnded(true);
      setError('You ended this live class.');
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setLocalStream(null);
      Array.from(peersRef.current.values()).forEach((pc) => pc.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
      setRemoteTiles([]);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not end the class.'); }
  };

  return (
    <section className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-[#071426] text-white">
      <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#10233b] px-4 py-3 sm:px-6">
        <div className="min-w-0"><p className="text-[10px] font-black tracking-[.2em] text-orange-300">AEC LIVE CLASSROOM</p><h2 className="truncate text-base font-extrabold">{liveClass.title}</h2><p className="text-[11px] text-slate-300">{connecting ? 'Connecting…' : classEnded ? 'Class ended' : 'Connected to classroom'}</p></div>
        <div className="flex shrink-0 gap-2">
          {!classEnded && <button type="button" onClick={() => void endClass()} className="rounded-xl bg-rose-700 px-3 py-2 text-xs font-extrabold hover:bg-rose-600">End Class</button>}
          <button type="button" onClick={onClose} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold hover:bg-white/10">{classEnded ? 'Close' : 'Leave'}</button>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {localStream && <div className="overflow-hidden rounded-2xl border border-orange-400/30 bg-[#10233b]"><video autoPlay playsInline muted ref={(node) => { if (node && node.srcObject !== localStream) node.srcObject = localStream; }} className="aspect-video w-full bg-black object-cover" /><p className="px-3 py-2 text-xs font-bold">You{muted ? ' · Mic off' : ''}{cameraOff ? ' · Camera off' : ''}</p></div>}
            {remoteTiles.map((tile) => <div key={tile.userId} className="overflow-hidden rounded-2xl border border-white/10 bg-[#10233b]"><video autoPlay playsInline ref={(node) => { if (node && node.srcObject !== tile.stream) node.srcObject = tile.stream; }} className="aspect-video w-full bg-black object-cover" /><p className="truncate px-3 py-2 text-xs font-bold">{tile.displayName}</p></div>)}
          </div>
          {!remoteTiles.length && !classEnded && <p className="rounded-xl border border-white/10 p-6 text-center text-sm text-slate-400">Waiting for students to join…</p>}
          {classEnded && <p className="rounded-xl border border-orange-300/20 bg-orange-400/10 p-5 text-center text-sm text-orange-100">This classroom has ended. You can close this window.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={classEnded} onClick={toggleMic} className="rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold disabled:opacity-50">{muted ? 'Turn mic on' : 'Mute mic'}</button>
            <button type="button" disabled={classEnded} onClick={toggleCamera} className="rounded-xl bg-slate-700 px-4 py-2.5 text-xs font-extrabold disabled:opacity-50">{cameraOff ? 'Turn camera on' : 'Turn camera off'}</button>
          </div>
          <p className="text-[11px] leading-5 text-slate-400">cPanel P2P mode supports up to 6 connected participants. It uses direct WebRTC media; networks that require TURN relay may not connect. A self-hosted TURN/SFU server is required for reliable larger classes.</p>
        </div>
        <aside className="flex min-h-[360px] flex-col rounded-2xl border border-white/10 bg-[#10233b] p-3">
          <h3 className="mb-3 text-sm font-extrabold">Class chat</h3>
          <div className="flex-1 space-y-2 overflow-y-auto">
            {chatLines.map((line) => <div key={line.id} className={`max-w-[95%] rounded-xl p-2.5 text-xs ${line.mine ? 'ml-auto bg-orange-700/50' : 'bg-[#203a57]'}`}><p className="mb-1 text-[10px] font-bold text-orange-200">{line.name}</p><p className="break-words">{line.text}</p></div>)}
            {!chatLines.length && <p className="py-6 text-center text-xs text-slate-400">No messages yet.</p>}
          </div>
          <form onSubmit={(event) => { event.preventDefault(); void sendChat(); }} className="mt-3 flex gap-2">
            <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} disabled={classEnded} maxLength={1000} placeholder="Write a message…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#071426] px-3 py-2 text-xs text-white outline-none focus:border-orange-400 disabled:opacity-50" />
            <button type="submit" disabled={classEnded || !chatDraft.trim()} className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-extrabold disabled:opacity-40">Send</button>
          </form>
        </aside>
      </main>
    </section>
  );
}
