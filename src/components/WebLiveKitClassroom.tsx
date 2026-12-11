import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { apiClient } from '../lib/apiClient';
import type { LiveClass, UserRole } from '../types/lms';

type Props = {
  liveClass: LiveClass;
  userRole: UserRole;
  canEnd?: boolean;
  onClose: () => void;
};

type TrackLike = {
  kind: string;
  attach: () => HTMLMediaElement;
  detach: (element?: HTMLMediaElement) => unknown;
};

type RemoteTile = {
  sid: string;
  identity: string;
  name: string;
  kind: string;
  track: TrackLike;
};

type RosterParticipant = {
  userId: string;
  displayName: string;
  metadata: string;
  canPublish: boolean;
  canSubscribe: boolean;
};

type ChatLine = { id: string; name: string; text: string; mine: boolean };

function TrackMount({ track }: { track: TrackLike }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const element = track.attach();
    element.autoplay = true;
    if (element instanceof HTMLVideoElement) {
      element.playsInline = true;
      element.className = 'aspect-video w-full bg-black object-cover';
    } else {
      element.className = 'hidden';
    }
    host.appendChild(element);
    void element.play().catch(() => undefined);
    return () => {
      track.detach(element);
      element.remove();
    };
  }, [track]);
  return <div ref={hostRef} className="min-w-0" />;
}

function participantRole(metadata: string) {
  try {
    return String((JSON.parse(metadata || '{}') as { role?: string }).role || 'student');
  } catch {
    return 'student';
  }
}

export function WebLiveKitClassroom({ liveClass, userRole, canEnd = false, onClose }: Props) {
  const isStaff = userRole === 'admin' || userRole === 'teacher';
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [classEnded, setClassEnded] = useState(false);
  const [error, setError] = useState('');
  const [roomCount, setRoomCount] = useState(0);
  const [localMicOn, setLocalMicOn] = useState(false);
  const [localCameraOn, setLocalCameraOn] = useState(false);
  const [studentCanPublish, setStudentCanPublish] = useState(false);
  const [remoteTracks, setRemoteTracks] = useState<RemoteTile[]>([]);
  const [roster, setRoster] = useState<RosterParticipant[]>([]);
  const [updatingPermissionUserId, setUpdatingPermissionUserId] = useState<string | null>(null);
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [audioReady, setAudioReady] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const selfIdRef = useRef('');
  const joinedRef = useRef(false);
  const disposedRef = useRef(false);
  const cursorRef = useRef(new Date(Date.now() - 60_000).toISOString());
  const pollingRef = useRef(false);
  const micRef = useRef(false);
  const classEndedRef = useRef(false);
  const mediaConnectedRef = useRef(false);
  const retryingRef = useRef(false);

  const disconnectRoom = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      try { await room.disconnect(); } catch { /* Best-effort media cleanup. */ }
    }
    setConnected(false);
    setRemoteTracks([]);
    setRoomCount(0);
  }, []);

  const refreshRoster = useCallback(async () => {
    if (!isStaff || disposedRef.current || !joinedRef.current || classEndedRef.current) return;
    try {
      const result = await apiClient.getLiveKitParticipants(liveClass.id);
      if (!disposedRef.current) {
        setRoster(result.participants);
        setRoomCount(result.participants.length);
      }
    } catch (err) {
      if (!disposedRef.current) setError(err instanceof Error ? err.message : 'অংশগ্রহণকারীর তালিকা পাওয়া যায়নি।');
    }
  }, [isStaff, liveClass.id]);

  useEffect(() => {
    disposedRef.current = false;
    retryingRef.current = false;
    classEndedRef.current = false;
    mediaConnectedRef.current = false;
    pollingRef.current = false;
    setConnecting(true);
    setReconnecting(false);
    setError('');
    let signalTimer: ReturnType<typeof setInterval> | undefined;
    let rosterTimer: ReturnType<typeof setInterval> | undefined;
    let permissionTimer: ReturnType<typeof setInterval> | undefined;

    const connect = async () => {
      try {
        setConnecting(true);
        const membership = await apiClient.joinLiveClassroom(liveClass.id);
        if (membership.mode !== 'livekit') throw new Error('এই ক্লাসটি LiveKit SFU মোডে চালু নেই।');
        joinedRef.current = true;
        selfIdRef.current = membership.self.userId;
        if (disposedRef.current) {
          await apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
          joinedRef.current = false;
          return;
        }
        const credentials = await apiClient.getLiveKitToken(liveClass.id);
        if (disposedRef.current) {
          await apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
          joinedRef.current = false;
          return;
        }
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
          if (disposedRef.current) return;
          const item: RemoteTile = {
            sid: track.sid,
            identity: participant.identity,
            name: participant.name || participant.identity,
            kind: track.kind,
            track: track as unknown as TrackLike,
          };
          setRemoteTracks((previous) => [...previous.filter((entry) => entry.sid !== item.sid), item]);
        });
        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          setRemoteTracks((previous) => previous.filter((entry) => entry.sid !== track.sid));
        });
        room.on(RoomEvent.ParticipantConnected, () => {
          if (!disposedRef.current) setRoomCount(room.numParticipants);
        });
        room.on(RoomEvent.ParticipantDisconnected, (participant) => {
          setRemoteTracks((previous) => previous.filter((entry) => entry.identity !== participant.identity));
          if (!disposedRef.current) setRoomCount(room.numParticipants);
        });
        room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          if (!disposedRef.current) setRoomCount(Math.max(room.numParticipants, speakers.length));
        });
        room.on(RoomEvent.Reconnecting, () => {
          if (disposedRef.current || classEndedRef.current) return;
          setConnected(false);
          setReconnecting(true);
          setError('ইন্টারনেট সংযোগ ফিরে পাওয়ার চেষ্টা চলছে…');
        });
        room.on(RoomEvent.Reconnected, () => {
          if (disposedRef.current || classEndedRef.current) return;
          mediaConnectedRef.current = true;
          setConnected(true);
          setReconnecting(false);
          setError('');
          setRoomCount(room.numParticipants);
          if (isStaff) void refreshRoster();
        });
        room.on(RoomEvent.Disconnected, () => {
          mediaConnectedRef.current = false;
          if (!disposedRef.current && !classEndedRef.current) setError('LiveKit সংযোগ বিচ্ছিন্ন হয়েছে। নেটওয়ার্ক পরীক্ষা করে পুনরায় সংযোগ করুন।');
          setConnected(false);
          setConnecting(false);
          setReconnecting(false);
        });

        await room.connect(credentials.url, credentials.token);
        if (disposedRef.current) {
          await room.disconnect();
          return;
        }
        mediaConnectedRef.current = true;
        setConnected(true);
        setReconnecting(false);
        setRoomCount(room.numParticipants);
        if (isStaff) void refreshRoster();
        signalTimer = setInterval(() => {
          if (pollingRef.current || disposedRef.current || classEndedRef.current || !joinedRef.current || !mediaConnectedRef.current) return;
          pollingRef.current = true;
          void apiClient.pollLiveClassroomSignals(liveClass.id, cursorRef.current)
            .then((result) => {
              for (const signal of result.signals) {
                if (signal.createdAt > cursorRef.current) cursorRef.current = signal.createdAt;
                if (signal.type === 'class-ended') {
                  classEndedRef.current = true;
                  setClassEnded(true);
                  setError('শিক্ষক এই লাইভ ক্লাস শেষ করেছেন।');
                  void disconnectRoom();
                } else if (signal.type === 'chat' && typeof signal.payload?.text === 'string') {
                  setChatLines((previous) => [...previous, {
                    id: signal.id,
                    name: signal.fromUserId === selfIdRef.current ? 'You' : 'AEC Participant',
                    text: String(signal.payload.text).slice(0, 1000),
                    mine: signal.fromUserId === selfIdRef.current,
                  }].slice(-80));
                }
              }
            })
            .catch((err) => {
              if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Classroom heartbeat failed.');
            })
            .finally(() => { pollingRef.current = false; });
        }, 1800);
        if (isStaff) rosterTimer = setInterval(() => { void refreshRoster(); }, 5000);
        else {
          const refreshPermission = async () => {
            try {
              const permission = await apiClient.getLiveKitSelfPermission(liveClass.id);
              if (disposedRef.current || classEndedRef.current) return;
              setStudentCanPublish(permission.connected && permission.canPublish);
              if (!permission.connected || !permission.canPublish) {
                if (micRef.current) {
                  await room.localParticipant.setMicrophoneEnabled(false);
                  micRef.current = false;
                  setLocalMicOn(false);
                }
              }
            } catch {
              if (!disposedRef.current) setStudentCanPublish(false);
            }
          };
          void refreshPermission();
          permissionTimer = setInterval(() => { void refreshPermission(); }, 2500);
        }
      } catch (err) {
        mediaConnectedRef.current = false;
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'AEC LiveKit classroom-এ যোগ দেওয়া যায়নি।');
        if (joinedRef.current) {
          await apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
          joinedRef.current = false;
        }
        await disconnectRoom();
      } finally {
        if (!disposedRef.current) setConnecting(false);
      }
    };

    void connect();
    return () => {
      disposedRef.current = true;
      mediaConnectedRef.current = false;
      if (signalTimer) clearInterval(signalTimer);
      if (rosterTimer) clearInterval(rosterTimer);
      if (permissionTimer) clearInterval(permissionTimer);
      const room = roomRef.current;
      roomRef.current = null;
      if (room) void room.disconnect();
      if (joinedRef.current && !retryingRef.current) void apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
      joinedRef.current = false;
    };
  }, [connectionAttempt, disconnectRoom, isStaff, liveClass.id, refreshRoster]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room || classEnded) return;
    if (!isStaff && !studentCanPublish) return;
    try {
      const next = !localMicOn;
      await room.localParticipant.setMicrophoneEnabled(next);
      micRef.current = next;
      setLocalMicOn(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone চালু করা যায়নি।');
    }
  };

  const toggleCamera = async () => {
    const room = roomRef.current;
    if (!room || !isStaff || classEnded) return;
    try {
      const next = !localCameraOn;
      await room.localParticipant.setCameraEnabled(next);
      setLocalCameraOn(next);
      setRemoteTracks((previous) => [...previous]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera চালু করা যায়নি।');
    }
  };

  const sendChat = async () => {
    const message = chatDraft.trim();
    if (!message || classEnded) return;
    try {
      await apiClient.sendLiveClassroomSignal(liveClass.id, { type: 'chat', payload: { text: message } });
      setChatLines((previous) => [...previous, { id: `local-${Date.now()}`, name: 'You', text: message, mine: true }].slice(-80));
      setChatDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    }
  };

  const setStudentSpeaking = async (userId: string, canPublish: boolean) => {
    if (updatingPermissionUserId) return;
    setUpdatingPermissionUserId(userId);
    setError('');
    try {
      await apiClient.setLiveKitSpeakingPermission(liveClass.id, userId, canPublish);
      await refreshRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মাইক্রোফোন অনুমতি পরিবর্তন করা যায়নি।');
    } finally {
      setUpdatingPermissionUserId(null);
    }
  };

  const endClass = async () => {
    try {
      await apiClient.endLiveClassroom(liveClass.id);
      classEndedRef.current = true;
      setClassEnded(true);
      setError('আপনি লাইভ ক্লাস শেষ করেছেন।');
      await disconnectRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাস শেষ করা যায়নি।');
    }
  };

  const leaveClass = async () => {
    disposedRef.current = true;
    if (joinedRef.current) {
      await apiClient.leaveLiveClassroom(liveClass.id).catch(() => undefined);
      joinedRef.current = false;
    }
    await disconnectRoom();
    onClose();
  };

  const localVideoTrack = roomRef.current
    ? Array.from(roomRef.current.localParticipant.videoTrackPublications.values()).find((publication) => publication.track)?.track as unknown as TrackLike | undefined
    : undefined;
  const remoteVideoTracks = remoteTracks.filter((item) => item.kind === Track.Kind.Video);
  const remoteAudioTracks = remoteTracks.filter((item) => item.kind === Track.Kind.Audio);

  return (
    <section className="fixed inset-0 z-[110] flex flex-col overflow-y-auto bg-[#071426] text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#10233b] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="text-[10px] font-black tracking-[.2em] text-orange-300">AEC LIVEKIT SFU · CAPACITY NOT YET VERIFIED</p>
          <h2 className="truncate text-base font-extrabold">{liveClass.title}</h2>
          <p className="text-[11px] text-slate-300">{connecting ? 'Connecting…' : reconnecting ? 'Reconnecting…' : classEnded ? 'Class ended' : connected ? `Connected · ${roomCount || 1} participants` : 'Disconnected'}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {canEnd && !classEnded && <button type="button" onClick={() => void endClass()} className="rounded-xl bg-rose-700 px-3 py-2 text-xs font-extrabold hover:bg-rose-600">End Class</button>}
          <button type="button" onClick={() => void leaveClass()} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold hover:bg-white/10">{classEnded ? 'Close' : 'Leave'}</button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
          {!connected && !connecting && !reconnecting && !classEnded && <button type="button" onClick={() => { retryingRef.current = true; setError(''); setLocalMicOn(false); setLocalCameraOn(false); micRef.current = false; setConnectionAttempt((value) => value + 1); }} className="rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold hover:bg-orange-500">পুনরায় Live Class-এ সংযোগ করুন</button>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {localVideoTrack && <div className="overflow-hidden rounded-2xl border border-orange-400/30 bg-[#10233b]"><TrackMount track={localVideoTrack} /><p className="px-3 py-2 text-xs font-bold">You · Teacher</p></div>}
            {remoteVideoTracks.map((item) => <div key={item.sid} className="overflow-hidden rounded-2xl border border-white/10 bg-[#10233b]"><TrackMount track={item.track} /><p className="truncate px-3 py-2 text-xs font-bold">{item.name}</p></div>)}
          </div>
          {remoteAudioTracks.map((item) => <TrackMount key={item.sid} track={item.track} />)}
          {!remoteVideoTracks.length && !localVideoTrack && !classEnded && <p className="rounded-xl border border-white/10 p-6 text-center text-sm text-slate-400">Teacher video is off. Audio classroom is ready.</p>}
          {classEnded && <p className="rounded-xl border border-orange-300/20 bg-orange-400/10 p-5 text-center text-sm text-orange-100">এই লাইভ ক্লাস শেষ হয়েছে।</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={classEnded || (!isStaff && !studentCanPublish) || !connected} onClick={() => void toggleMic()} className="rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-extrabold disabled:opacity-40">{localMicOn ? 'মাইক বন্ধ করুন' : isStaff ? 'মাইক চালু করুন' : studentCanPublish ? 'মাইক চালু করুন' : 'শিক্ষকের অনুমতির অপেক্ষায়'}</button>
            {isStaff && <button type="button" disabled={classEnded || !connected} onClick={() => void toggleCamera()} className="rounded-xl bg-slate-700 px-4 py-2.5 text-xs font-extrabold disabled:opacity-40">{localCameraOn ? 'ক্যামেরা বন্ধ করুন' : 'ক্যামেরা চালু করুন'}</button>}
            <button type="button" disabled={!connected} onClick={() => { const room = roomRef.current; if (room) void room.startAudio().then(() => setAudioReady(true)).catch(() => setError('ব্রাউজার অডিও চালু করতে পারেনি।')); }} className="rounded-xl border border-white/20 px-4 py-2.5 text-xs font-bold disabled:opacity-40">{audioReady ? 'Audio enabled' : 'Enable class audio'}</button>
          </div>
          <p className="text-[11px] leading-5 text-slate-400">AEC LiveKit SFU সংযোগ সক্রিয়। বাস্তব সর্বোচ্চ অংশগ্রহণকারী সংখ্যা সার্ভার, নেটওয়ার্ক ও লোড টেস্টের পর নিশ্চিত হবে। শিক্ষার্থীরা শুরুতে listen-only থাকে; শিক্ষক অনুমতি দিলে মাইক চালু করতে পারে।</p>
        </div>

        <aside className="flex min-h-[420px] flex-col rounded-2xl border border-white/10 bg-[#10233b] p-3">
          {isStaff && <>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-extrabold">Participants ({roster.length})</h3><span className="text-[10px] text-slate-400">Teacher controls</span></div>
            <div className="mb-4 max-h-48 space-y-2 overflow-y-auto">
              {roster.map((participant) => {
                const role = participantRole(participant.metadata);
                if (participant.userId === selfIdRef.current || role !== 'student') return null;
                return <div key={participant.userId} className="flex items-center justify-between gap-2 rounded-lg bg-[#071426] p-2">
                  <span className="min-w-0 truncate text-[11px]">{participant.displayName}</span>
                  <button type="button" disabled={Boolean(updatingPermissionUserId)} onClick={() => void setStudentSpeaking(participant.userId, !participant.canPublish)} className="shrink-0 rounded-md bg-orange-700 px-2 py-1 text-[10px] font-bold disabled:cursor-wait disabled:opacity-50">{updatingPermissionUserId === participant.userId ? 'Updating…' : participant.canPublish ? 'Revoke mic' : 'Allow mic'}</button>
                </div>;
              })}
              {!roster.some((participant) => participant.userId !== selfIdRef.current && participantRole(participant.metadata) === 'student') && <p className="text-xs text-slate-400">No students connected yet.</p>}
            </div>
          </>}
          <h3 className="mb-3 text-sm font-extrabold">Class chat</h3>
          <div className="flex-1 space-y-2 overflow-y-auto">
            {chatLines.map((line) => <div key={line.id} className={`max-w-[95%] rounded-xl p-2.5 text-xs ${line.mine ? 'ml-auto bg-orange-700/50' : 'bg-[#203a57]'}`}><p className="mb-1 text-[10px] font-bold text-orange-200">{line.name}</p><p className="break-words">{line.text}</p></div>)}
            {!chatLines.length && <p className="py-6 text-center text-xs text-slate-400">No messages yet.</p>}
          </div>
          <form onSubmit={(event) => { event.preventDefault(); void sendChat(); }} className="mt-3 flex gap-2">
            <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} disabled={classEnded || !connected} maxLength={1000} placeholder="Write a message…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#071426] px-3 py-2 text-xs text-white outline-none focus:border-orange-400 disabled:opacity-50" />
            <button type="submit" disabled={classEnded || !connected || !chatDraft.trim()} className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-extrabold disabled:opacity-40">Send</button>
          </form>
        </aside>
      </main>
    </section>
  );
}
