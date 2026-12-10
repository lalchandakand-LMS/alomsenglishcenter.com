import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  mediaDevices,
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  RTCView,
} from 'react-native-webrtc';
import {
  AppLiveClass,
  ClassroomPeer,
  ClassroomIceServer,
  joinAecClassroom,
  leaveAecClassroom,
  endAecClassroom,
  pollAecClassroomSignals,
  sendAecClassroomSignal,
} from './api';

type Props = {
  token: string;
  liveClass: AppLiveClass;
  onClose: () => void;
  canEnd?: boolean;
  primaryColor?: string;
  accentColor?: string;
};

type RemoteTile = { userId: string; displayName: string; streamURL: string };
type ChatLine = { id: string; name: string; text: string; mine: boolean };

const ICE_CONFIGURATION = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};
type IceConfiguration = { iceServers: ClassroomIceServer[] };

export function LiveClassroomScreen({ token, liveClass, onClose, canEnd = false, primaryColor = '#c45a12', accentColor = '#ff7900' }: Props) {
  const styles = useMemo(() => createStyles(primaryColor, accentColor), [primaryColor, accentColor]);
  const [localStreamURL, setLocalStreamURL] = useState('');
  const [remoteTiles, setRemoteTiles] = useState<RemoteTile[]>([]);
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  // Join with microphone and camera disabled; participants explicitly opt in.
  const [muted, setMuted] = useState(true);
  const [cameraOff, setCameraOff] = useState(true);
  const mutedRef = useRef(true);
  const cameraOffRef = useRef(true);
  const [classEnded, setClassEnded] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState('');
  const [roomState, setRoomState] = useState('ক্লাসে যুক্ত হচ্ছে…');
  const localStreamRef = useRef<any>(null);
  const peersRef = useRef<Map<string, any>>(new Map());
  const remoteStreamsRef = useRef<Map<string, any>>(new Map());
  const peerNamesRef = useRef<Map<string, string>>(new Map());
  const pendingIceRef = useRef<Map<string, any[]>>(new Map());
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const cursorRef = useRef(new Date(Date.now() - 60_000).toISOString());
  const selfIdRef = useRef('');
  const joinedRef = useRef(false);
  const pollingRef = useRef(false);
  const disposedRef = useRef(false);

  useEffect(() => {
    disposedRef.current = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let iceConfiguration: IceConfiguration = ICE_CONFIGURATION;
    // Never leave the learner's camera or microphone transmitting while the app is
    // backgrounded or the device is locked. Preserve the user's mute/camera choices.
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      const foreground = nextState === 'active';
      localStreamRef.current?.getAudioTracks?.().forEach((track: any) => {
        track.enabled = foreground && !mutedRef.current;
      });
      localStreamRef.current?.getVideoTracks?.().forEach((track: any) => {
        track.enabled = foreground && !cameraOffRef.current;
      });
    });

    const sendSignal = async (type: string, toUserId: string, payload: unknown) => {
      try {
        await sendAecClassroomSignal(token, liveClass.id, { type, toUserId, payload });
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'ক্লাস সিগন্যাল পাঠানো যায়নি।');
      }
    };

    const closePeer = (userId: string) => {
      const pc = peersRef.current.get(userId);
      if (pc) {
        peersRef.current.delete(userId);
        pc.close();
      }
      remoteStreamsRef.current.delete(userId);
      pendingIceRef.current.delete(userId);
      setRemoteTiles(Array.from(remoteStreamsRef.current.entries()).map(([id, stream]) => ({
        userId: id,
        displayName: peerNamesRef.current.get(id) || 'AEC Participant',
        streamURL: stream.toURL(),
      })));
    };

    const createPeerConnection = (peer: ClassroomPeer | { user_id: string; display_name: string; role: string }) => {
      const peerId = peer.user_id;
      peerNamesRef.current.set(peerId, peer.display_name || 'AEC Participant');
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(iceConfiguration);
      peersRef.current.set(peerId, pc);
      const localStream = localStreamRef.current;
      if (localStream) {
        localStream.getTracks().forEach((track: any) => pc.addTrack(track, localStream));
      } else {
        // A listen-only participant still needs receive-only media transceivers
        // so offers/answers negotiate incoming teacher audio and video.
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      }
      // The native package exposes the standard event API at runtime; its published
      // TypeScript declaration omits EventTarget methods, so keep the narrow cast local.
      const peerEvents = pc as unknown as {
        addEventListener: (name: string, listener: (event: any) => void) => void;
      };
      peerEvents.addEventListener('icecandidate', (event: any) => {
        if (event.candidate && !disposedRef.current) {
          void sendSignal('ice-candidate', peerId, { candidate: event.candidate });
        }
      });
      peerEvents.addEventListener('track', (event: any) => {
        const stream = event.streams?.[0];
        if (!stream || disposedRef.current) return;
        remoteStreamsRef.current.set(peerId, stream);
        setRemoteTiles(Array.from(remoteStreamsRef.current.entries()).map(([id, remoteStream]) => ({
          userId: id,
          displayName: peerNamesRef.current.get(id) || 'AEC Participant',
          streamURL: remoteStream.toURL(),
        })));
      });
      peerEvents.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePeer(peerId);
      });
      return pc;
    };

    const initiateOffer = async (peer: ClassroomPeer | { user_id: string; display_name: string; role: string }) => {
      const pc = createPeerConnection(peer);
      if (selfIdRef.current.localeCompare(peer.user_id) >= 0) return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal('offer', peer.user_id, { description: pc.localDescription });
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'ভিডিও সংযোগ শুরু করা যায়নি।');
      }
    };

    const handleSignal = async (signal: { id: string; fromUserId: string; type: string; payload: unknown; createdAt: string }) => {
      if (seenSignalsRef.current.has(signal.id)) return;
      seenSignalsRef.current.add(signal.id);
      if (signal.createdAt > cursorRef.current) cursorRef.current = signal.createdAt;
      const payload = (signal.payload || {}) as Record<string, any>;

      if (signal.type === 'peer-joined') {
        const peer = { user_id: signal.fromUserId, display_name: String(payload.displayName || 'AEC Participant'), role: String(payload.role || 'student') };
        await initiateOffer(peer);
        return;
      }
      if (signal.type === 'peer-left') {
        closePeer(String(payload.userId || signal.fromUserId));
        return;
      }
      if (signal.type === 'class-ended') {
        if (pollTimer) clearInterval(pollTimer);
        setClassEnded(true);
        setRoomState('ক্লাস শেষ হয়েছে');
        setError('শিক্ষক এই লাইভ ক্লাস শেষ করেছেন।');
        // Release the one-room student lock as soon as the server ends the class,
        // even if the learner keeps the completed-class screen open.
        if (joinedRef.current) {
          try {
            await leaveAecClassroom(token, liveClass.id);
            joinedRef.current = false;
          } catch {
            // Unmount cleanup retries the leave request if the network is temporarily unavailable.
          }
        }
        localStreamRef.current?.getTracks?.().forEach((track: any) => track.stop());
        localStreamRef.current = null;
        setLocalStreamURL('');
        const activePeers = Array.from(peersRef.current.values());
        peersRef.current.clear();
        activePeers.forEach((pc) => pc.close());
        remoteStreamsRef.current.clear();
        setRemoteTiles([]);
        return;
      }
      if (signal.type === 'chat' && typeof payload.text === 'string') {
        setChatLines((previous) => [...previous, {
          id: signal.id,
          name: peerNamesRef.current.get(signal.fromUserId) || 'AEC Participant',
          text: payload.text.slice(0, 1000),
          mine: false,
        }].slice(-80));
        return;
      }
      if (signal.type === 'offer') {
        const peer = { user_id: signal.fromUserId, display_name: peerNamesRef.current.get(signal.fromUserId) || 'AEC Participant', role: 'participant' };
        const pc = createPeerConnection(peer);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
          const queued = pendingIceRef.current.get(signal.fromUserId) || [];
          for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
          pendingIceRef.current.delete(signal.fromUserId);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal('answer', signal.fromUserId, { description: pc.localDescription });
        } catch (err) {
          if (!disposedRef.current) setError(err instanceof Error ? err.message : 'ভিডিও অফার গ্রহণ করা যায়নি।');
        }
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
          } catch { /* Ignore stale answers after a peer leaves. */ }
        }
        return;
      }
      if (signal.type === 'ice-candidate') {
        const pc = peersRef.current.get(signal.fromUserId);
        if (!pc || !pc.remoteDescription) {
          const queue = pendingIceRef.current.get(signal.fromUserId) || [];
          queue.push(payload.candidate);
          pendingIceRef.current.set(signal.fromUserId, queue);
        } else {
          try { await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch { /* A late ICE candidate can be safely discarded. */ }
        }
      }
    };

    const pollSignals = async () => {
      if (pollingRef.current || disposedRef.current || !joinedRef.current) return;
      pollingRef.current = true;
      try {
        const result = await pollAecClassroomSignals(token, liveClass.id, cursorRef.current);
        for (const signal of result.signals) await handleSignal(signal);
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'ক্লাস সংযোগ বিচ্ছিন্ন হয়েছে।');
      } finally {
        pollingRef.current = false;
      }
    };

    const connect = async () => {
      try {
        setConnecting(true);
        const joined = await joinAecClassroom(token, liveClass.id);
        if (joined.iceServers?.length) iceConfiguration = { iceServers: joined.iceServers };
        joinedRef.current = true;
        selfIdRef.current = joined.self.userId;
        // The user can leave while the join request is still in flight. In that
        // case the effect cleanup ran before joinedRef was set, so release the
        // server-side room slot here instead of continuing to acquire media.
        if (disposedRef.current) {
          try {
            await leaveAecClassroom(token, liveClass.id);
          } catch {
            // Best effort: the server's participant lease will expire if offline.
          } finally {
            joinedRef.current = false;
          }
          return;
        }
        setRoomState('ক্লাসে সংযুক্ত');
        try {
          const stream = await mediaDevices.getUserMedia({
            audio: true,
            video: { facingMode: 'user', width: 640, height: 480, frameRate: 20 },
          });
          if (disposedRef.current) {
            stream.getTracks().forEach((track: any) => track.stop());
            return;
          }
          localStreamRef.current = stream;
          // getUserMedia may resolve after the app has already gone to the background.
          const foreground = AppState.currentState === 'active';
          stream.getAudioTracks().forEach((track: any) => { track.enabled = foreground && !mutedRef.current; });
          stream.getVideoTracks().forEach((track: any) => { track.enabled = foreground && !cameraOffRef.current; });
          setLocalStreamURL(stream.toURL());
        } catch {
          // Keep the learner in the room as a listen-only participant when media permission
          // is denied or the device has no available camera/microphone.
          if (!disposedRef.current) {
            setRoomState('শুধু শুনে ক্লাসে যুক্ত');
            setError('ক্যামেরা বা মাইক্রোফোন চালু করা যায়নি। আপনি ক্লাস শুনতে ও অন্যদের ভিডিও দেখতে পারবেন।');
          }
        }
        for (const peer of joined.peers) await initiateOffer(peer);
        pollTimer = setInterval(() => { void pollSignals(); }, 1500);
      } catch (err) {
        if (!disposedRef.current) {
          setError(err instanceof Error ? err.message : 'লাইভ ক্লাসে যুক্ত হওয়া যায়নি।');
          setRoomState('সংযোগ ব্যর্থ');
        }
        if (joinedRef.current) {
          try { await leaveAecClassroom(token, liveClass.id); } catch { /* Best-effort cleanup. */ }
          joinedRef.current = false;
        }
      } finally {
        if (!disposedRef.current) setConnecting(false);
      }
    };

    void connect();
    return () => {
      disposedRef.current = true;
      appStateSubscription.remove();
      if (pollTimer) clearInterval(pollTimer);
      if (joinedRef.current) void leaveAecClassroom(token, liveClass.id).catch(() => undefined);
      joinedRef.current = false;
      localStreamRef.current?.getTracks?.().forEach((track: any) => track.stop());
      localStreamRef.current = null;
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
      pendingIceRef.current.clear();
    };
  }, [token, liveClass.id]);

  const toggleMicrophone = () => {
    const next = !muted;
    mutedRef.current = next;
    localStreamRef.current?.getAudioTracks?.().forEach((track: any) => { track.enabled = !next && AppState.currentState === 'active'; });
    setMuted(next);
  };

  const toggleCamera = () => {
    const next = !cameraOff;
    cameraOffRef.current = next;
    localStreamRef.current?.getVideoTracks?.().forEach((track: any) => { track.enabled = !next && AppState.currentState === 'active'; });
    setCameraOff(next);
  };

  const sendChat = async () => {
    if (classEnded) return;
    const text = chatDraft.trim();
    if (!text) return;
    try {
      await sendAecClassroomSignal(token, liveClass.id, { type: 'chat', payload: { text } });
      setChatLines((previous) => [...previous, { id: `local-${Date.now()}`, name: 'আপনি', text, mine: true }].slice(-80));
      setChatDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    }
  };

  const leaveRoom = () => onClose();

  const endRoom = async () => {
    try {
      await endAecClassroom(token, liveClass.id);
      // The teacher's own class-ended signal is intentionally not returned to
      // its sender. Leave immediately after ending so the teacher does not keep
      // polling/refreshing the membership heartbeat behind the completed screen.
      if (joinedRef.current) {
        try {
          await leaveAecClassroom(token, liveClass.id);
        } finally {
          joinedRef.current = false;
        }
      }
      setClassEnded(true);
      setRoomState('ক্লাস শেষ হয়েছে');
      localStreamRef.current?.getTracks?.().forEach((track: any) => track.stop());
      localStreamRef.current = null;
      setLocalStreamURL('');
      const activePeers = Array.from(peersRef.current.values());
      peersRef.current.clear();
      activePeers.forEach((pc) => pc.close());
      remoteStreamsRef.current.clear();
      setRemoteTiles([]);
      setError('আপনি লাইভ ক্লাসটি শেষ করেছেন।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাস শেষ করা যায়নি।');
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.brand}>AEC LIVE CLASSROOM</Text>
          <Text numberOfLines={1} style={styles.title}>{liveClass.title}</Text>
          <Text style={styles.state}>{roomState}</Text>
        </View>
        <View style={styles.headerActions}>
          {canEnd && !classEnded && <Pressable onPress={() => void endRoom()} style={styles.endButton}><Text style={styles.leaveText}>ক্লাস শেষ</Text></Pressable>}
          <Pressable onPress={() => void leaveRoom()} style={styles.leaveButton}><Text style={styles.leaveText}>{classEnded ? 'ফিরে যান' : 'Leave'}</Text></Pressable>
        </View>
      </View>

      {connecting ? <View style={styles.loading}><ActivityIndicator size="large" color="#ff7900" /><Text style={styles.state}>ক্যামেরা ও মাইক্রোফোন প্রস্তুত হচ্ছে…</Text></View> : (
        <ScrollView contentContainerStyle={styles.content}>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <View style={styles.videoGrid}>
            {!!localStreamURL && <View style={styles.videoTile}>
              <RTCView streamURL={localStreamURL} style={styles.video} mirror objectFit="cover" />
              <Text style={styles.videoLabel}>আপনি{muted ? ' · Mic off' : ''}{cameraOff ? ' · Camera off' : ''}</Text>
            </View>}
            {remoteTiles.map((tile) => <View key={tile.userId} style={styles.videoTile}>
              <RTCView streamURL={tile.streamURL} style={styles.video} objectFit="cover" />
              <Text numberOfLines={1} style={styles.videoLabel}>{tile.displayName}</Text>
            </View>)}
          </View>
          {!remoteTiles.length && <Text style={styles.waiting}>{classEnded ? 'ক্লাস শেষ হয়েছে। ফিরে যেতে উপরের বাটনে চাপ দিন।' : 'শিক্ষক বা অন্য অংশগ্রহণকারীর সংযোগের অপেক্ষায়…'}</Text>}

          <View style={styles.controls}>
            <Pressable disabled={!localStreamURL || classEnded} onPress={toggleMicrophone} style={[styles.controlButton, (muted || !localStreamURL || classEnded) && styles.controlOff]}><Text style={styles.controlText}>{!localStreamURL ? 'মাইক অনুপলব্ধ' : muted ? 'মাইক চালু' : 'মাইক বন্ধ'}</Text></Pressable>
            <Pressable disabled={!localStreamURL || classEnded} onPress={toggleCamera} style={[styles.controlButton, (cameraOff || !localStreamURL || classEnded) && styles.controlOff]}><Text style={styles.controlText}>{!localStreamURL ? 'ক্যামেরা অনুপলব্ধ' : cameraOff ? 'ক্যামেরা চালু' : 'ক্যামেরা বন্ধ'}</Text></Pressable>
          </View>

          <View style={styles.chatPanel}>
            <Text style={styles.chatTitle}>ক্লাস চ্যাট</Text>
            <View style={styles.chatList}>
              {chatLines.map((line) => <View key={line.id} style={[styles.chatBubble, line.mine && styles.chatMine]}>
                <Text style={[styles.chatName, line.mine && styles.chatMineName]}>{line.name}</Text><Text style={[styles.chatText, line.mine && styles.chatMineText]}>{line.text}</Text>
              </View>)}
              {!chatLines.length && <Text style={styles.waiting}>এখনো কোনো মেসেজ নেই।</Text>}
            </View>
            <View style={styles.chatComposer}>
              <TextInput value={chatDraft} onChangeText={setChatDraft} placeholder="মেসেজ লিখুন…" placeholderTextColor="#64748b" style={styles.chatInput} maxLength={1000} />
              <Pressable onPress={() => void sendChat()} style={styles.sendButton}><Text style={styles.sendText}>পাঠান</Text></Pressable>
            </View>
          </View>
          <Text style={styles.note}>এই cPanel P2P ক্লাসে সর্বোচ্চ ৬ জন অংশ নিতে পারবেন। কিছু নেটওয়ার্কে TURN relay না থাকায় ভিডিও সংযোগ নাও হতে পারে।</Text>
        </ScrollView>
      )}
    </View>
  );
}

const createStyles = (primaryColor: string, accentColor: string) => StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff7ed' },
  header: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#ffead8', flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerCopy: { flex: 1 },
  brand: { color: accentColor, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: '#1f2937', fontSize: 17, fontWeight: '900', marginTop: 4 },
  state: { color: '#475569', fontSize: 11, marginTop: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  endButton: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: accentColor },
  leaveButton: { paddingHorizontal: 15, paddingVertical: 10, borderRadius: 12, backgroundColor: '#a82b2b' },
  leaveText: { color: '#ffffff', fontWeight: '900', fontSize: 12 },
  content: { padding: 14, paddingBottom: 30, gap: 14 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { color: '#fecaca', backgroundColor: '#7f1d1d55', padding: 12, borderRadius: 10, overflow: 'hidden' },
  videoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  videoTile: { width: '48%', minHeight: 150, backgroundColor: '#fff1e5', borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#f6c59e' },
  video: { width: '100%', height: 150, backgroundColor: '#fff7ed' },
  videoLabel: { color: '#1f2937', fontSize: 11, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 8 },
  waiting: { color: '#475569', fontSize: 12, textAlign: 'center', paddingVertical: 10 },
  controls: { flexDirection: 'row', gap: 10 },
  controlButton: { flex: 1, backgroundColor: accentColor, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  controlOff: { backgroundColor: '#34445b' },
  controlText: { color: '#1f2937', fontWeight: '900', fontSize: 12 },
  chatPanel: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ffead8', borderRadius: 15, padding: 13, gap: 10 },
  chatTitle: { color: '#1f2937', fontSize: 14, fontWeight: '900' },
  chatList: { gap: 8, maxHeight: 220 },
  chatBubble: { alignSelf: 'flex-start', maxWidth: '90%', backgroundColor: '#fff1e5', borderRadius: 10, padding: 9 },
  chatMine: { alignSelf: 'flex-end', backgroundColor: primaryColor },
  chatName: { color: '#9a3412', fontSize: 10, fontWeight: '900', marginBottom: 3 },
  chatMineName: { color: '#ffddb8' },
  chatText: { color: '#1f2937', fontSize: 12 },
  chatMineText: { color: '#ffffff' },
  chatComposer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatInput: { flex: 1, backgroundColor: '#fff7ed', color: '#1f2937', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 12 },
  sendButton: { backgroundColor: accentColor, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11 },
  sendText: { color: '#1f2937', fontWeight: '900', fontSize: 12 },
  note: { color: '#8da0b9', fontSize: 10, lineHeight: 16 },
});
