import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AudioSession,
  LiveKitRoom,
  TrackReferenceOrPlaceholder,
  VideoTrack,
  isTrackReference,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import { getLiveKitReconnectDelay } from './liveKitReconnect';
import { isClassroomSignalAfterCursor } from './liveClassroomSignalCursor';
import {
  AppLiveClass,
  ClassroomSignal,
  LiveKitParticipant,
  endAecClassroom,
  getAecLiveKitParticipants,
  getAecLiveKitSelfPermission,
  getAecLiveKitToken,
  joinAecClassroom,
  leaveAecClassroom,
  pollAecClassroomSignals,
  sendAecClassroomSignal,
  setAecLiveKitSpeakingPermission,
} from './api';

type Props = {
  token: string;
  liveClass: AppLiveClass;
  userRole: string;
  onClose: () => void;
  canEnd?: boolean;
  primaryColor?: string;
  accentColor?: string;
};

type ChatLine = { id: string; name: string; text: string; mine: boolean };

function isStudentParticipant(participant: LiveKitParticipant) {
  try {
    return JSON.parse(participant.metadata || '{}').role === 'student';
  } catch {
    return false;
  }
}

export function LiveKitNativeClassroomScreen({
  token,
  liveClass,
  userRole,
  onClose,
  canEnd = false,
  primaryColor = '#c45a12',
  accentColor = '#ff7900',
}: Props) {
  const [credentials, setCredentials] = useState<{ url: string; token: string } | null>(null);
  const [joining, setJoining] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'reconnecting'>('connecting');
  const [retrying, setRetrying] = useState(false);
  const [retryScheduleVersion, setRetryScheduleVersion] = useState(0);
  const [error, setError] = useState('');
  const [classEnded, setClassEnded] = useState(false);
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [participants, setParticipants] = useState<LiveKitParticipant[]>([]);
  const [updatingPermissionUserId, setUpdatingPermissionUserId] = useState<string | null>(null);
  const [studentCanPublish, setStudentCanPublish] = useState(false);
  const [selfUserId, setSelfUserId] = useState('');
  const [audioEnabled, setAudioEnabled] = useState(userRole === 'teacher' || userRole === 'admin');
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [appIsActive, setAppIsActive] = useState(AppState.currentState === 'active');
  const joinedRef = useRef(false);
  const cursorRef = useRef(new Date(Date.now() - 60_000).toISOString());
  const cursorIdRef = useRef('');
  const pollingRef = useRef(false);
  const rosterPollingRef = useRef(false);
  const permissionPollingRef = useRef(false);
  const appIsActiveRef = useRef(AppState.currentState === 'active');
  const disposedRef = useRef(false);
  const mediaConnectedRef = useRef(false);
  const retryingRef = useRef(false);
  const retryAttemptRef = useRef(0);
  const isStaff = userRole === 'teacher' || userRole === 'admin';

  const retryConnection = useCallback(async () => {
    if (retryingRef.current || disposedRef.current || classEnded || !joinedRef.current) return;
    retryingRef.current = true;
    retryAttemptRef.current += 1;
    setRetrying(true);
    setConnectionStatus('reconnecting');
    setError('নতুন LiveKit সংযোগ তৈরি করা হচ্ছে…');
    mediaConnectedRef.current = false;
    try {
      const access = await getAecLiveKitToken(token, liveClass.id);
      if (disposedRef.current || classEnded) return;
      setCredentials({ url: access.url, token: access.token });
      setError('');
    } catch (retryError) {
      retryingRef.current = false;
      setRetrying(false);
      setConnectionStatus('disconnected');
      setRetryScheduleVersion((version) => version + 1);
      setError(retryError instanceof Error ? retryError.message : 'পুনরায় সংযোগ করা যায়নি। আবার চেষ্টা করা হবে।');
    }
  }, [token, liveClass.id, classEnded]);

  // Retry automatically after a dropped connection. Pausing while backgrounded
  // avoids repeated token requests when the app is not visible.
  useEffect(() => {
    if (!appIsActive || classEnded || connectionStatus !== 'disconnected' || !joinedRef.current) return;
    const backoffMs = getLiveKitReconnectDelay(retryAttemptRef.current);
    const timer = setTimeout(() => { void retryConnection(); }, backoffMs);
    return () => clearTimeout(timer);
  }, [appIsActive, classEnded, connectionStatus, retryConnection, retryScheduleVersion]);

  // Keep the user's preferred mic/camera toggles, but never publish while the app is backgrounded or locked.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const active = nextState === 'active';
      appIsActiveRef.current = active;
      setAppIsActive(active);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (classEnded) return;
    disposedRef.current = false;
    mediaConnectedRef.current = false;
    pollingRef.current = false;
    setConnectionStatus('connecting');
    setError('');
    let signalTimer: ReturnType<typeof setInterval> | undefined;
    let rosterTimer: ReturnType<typeof setInterval> | undefined;
    let permissionTimer: ReturnType<typeof setInterval> | undefined;
    let audioStarted = false;

    const connect = async () => {
      try {
        const joined = await joinAecClassroom(token, liveClass.id);
        if (joined.mode !== 'livekit') {
          throw new Error('এই ক্লাসটি LiveKit SFU মোডে চালু নেই।');
        }
        joinedRef.current = true;
        setSelfUserId(joined.self.userId);
        if (disposedRef.current) {
          await leaveAecClassroom(token, liveClass.id).catch(() => undefined);
          joinedRef.current = false;
          return;
        }
        const access = await getAecLiveKitToken(token, liveClass.id);
        if (disposedRef.current) {
          await leaveAecClassroom(token, liveClass.id).catch(() => undefined);
          joinedRef.current = false;
          return;
        }
        await AudioSession.startAudioSession();
        audioStarted = true;
        if (disposedRef.current) {
          void AudioSession.stopAudioSession();
          await leaveAecClassroom(token, liveClass.id).catch(() => undefined);
          joinedRef.current = false;
          return;
        }
        setCredentials({ url: access.url, token: access.token });
        setJoining(false);
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'Live Class-এ যুক্ত হওয়া যায়নি।');
        if (joinedRef.current) {
          try { await leaveAecClassroom(token, liveClass.id); } catch { /* Best effort cleanup. */ }
          joinedRef.current = false;
        }
        if (!disposedRef.current) setJoining(false);
      }
    };

    const pollSignals = async () => {
      if (!appIsActiveRef.current || pollingRef.current || disposedRef.current || !joinedRef.current || !mediaConnectedRef.current || classEnded) return;
      pollingRef.current = true;
      try {
        const result = await pollAecClassroomSignals(token, liveClass.id, cursorRef.current, cursorIdRef.current);
        for (const signal of result.signals as ClassroomSignal[]) {
          if (isClassroomSignalAfterCursor(signal, { createdAt: cursorRef.current, id: cursorIdRef.current })) {
            cursorRef.current = signal.createdAt;
            cursorIdRef.current = signal.id;
          }
          const payload = signal.payload as Record<string, unknown>;
          if (signal.type === 'class-ended') {
            setClassEnded(true);
            setError('শিক্ষক ক্লাস শেষ করেছেন।');
          } else if (signal.type === 'chat') {
            const messageText = payload.text;
            if (typeof messageText === 'string') {
              setChatLines((previous) => [...previous, {
                id: signal.id,
                name: 'AEC Participant',
                text: messageText.slice(0, 1000),
                mine: false,
              }].slice(-80));
            }
          }
        }
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'ক্লাস সংযোগে সমস্যা হয়েছে।');
      } finally {
        pollingRef.current = false;
      }
    };

    const refreshRoster = async () => {
      if (!appIsActiveRef.current || !isStaff || rosterPollingRef.current || disposedRef.current || !joinedRef.current || !mediaConnectedRef.current || classEnded) return;
      rosterPollingRef.current = true;
      try {
        const result = await getAecLiveKitParticipants(token, liveClass.id);
        if (!disposedRef.current) setParticipants(result.participants);
      } catch (err) {
        if (!disposedRef.current) setError(err instanceof Error ? err.message : 'অংশগ্রহণকারীর তালিকা পাওয়া যায়নি।');
      } finally {
        rosterPollingRef.current = false;
      }
    };

    const refreshStudentPermission = async () => {
      if (!appIsActiveRef.current || isStaff || permissionPollingRef.current || disposedRef.current || !joinedRef.current || !mediaConnectedRef.current || classEnded) return;
      permissionPollingRef.current = true;
      try {
        const result = await getAecLiveKitSelfPermission(token, liveClass.id);
        if (!disposedRef.current) {
          const canPublish = result.connected && result.canPublish;
          setStudentCanPublish(canPublish);
          if (!canPublish) setAudioEnabled(false);
        }
      } catch {
        if (!disposedRef.current) {
          setStudentCanPublish(false);
          setAudioEnabled(false);
        }
      } finally {
        permissionPollingRef.current = false;
      }
    };

    void connect();
    signalTimer = setInterval(() => { void pollSignals(); }, 1500);
    if (isStaff) {
      rosterTimer = setInterval(() => { void refreshRoster(); }, 5000);
    } else {
      permissionTimer = setInterval(() => { void refreshStudentPermission(); }, 2500);
    }
    return () => {
      disposedRef.current = true;
      if (signalTimer) clearInterval(signalTimer);
      if (rosterTimer) clearInterval(rosterTimer);
      if (permissionTimer) clearInterval(permissionTimer);
      if (joinedRef.current) void leaveAecClassroom(token, liveClass.id).catch(() => undefined);
      joinedRef.current = false;
      if (audioStarted) void AudioSession.stopAudioSession();
    };
  }, [token, liveClass.id, isStaff, classEnded]);

  const leaveRoom = useCallback(async () => {
    try {
      if (joinedRef.current) await leaveAecClassroom(token, liveClass.id);
    } catch {
      // The SFU disconnects when the room component unmounts; the LMS lease also expires.
    } finally {
      joinedRef.current = false;
      onClose();
    }
  }, [token, liveClass.id, onClose]);

  const endRoom = useCallback(async () => {
    try {
      const result = await endAecClassroom(token, liveClass.id);
      setClassEnded(true);
      setAudioEnabled(false);
      setVideoEnabled(false);
      if (result.mediaRoomClosed === false) {
        setError('ক্লাস শেষ হয়েছে, তবে SFU room বন্ধ করার অনুরোধ নিশ্চিত হয়নি। Admin-কে জানান।');
      } else {
        setError('শিক্ষক ক্লাস শেষ করেছেন।');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্লাস শেষ করা যায়নি।');
    }
  }, [token, liveClass.id]);

  const sendChat = useCallback(async () => {
    const message = chatDraft.trim();
    if (!message || classEnded) return;
    try {
      await sendAecClassroomSignal(token, liveClass.id, { type: 'chat', payload: { text: message } });
      setChatLines((previous) => [...previous, { id: `local-${Date.now()}`, name: 'You', text: message, mine: true }].slice(-80));
      setChatDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    }
  }, [chatDraft, classEnded, token, liveClass.id]);

  const changeSpeakingPermission = useCallback(async (participant: LiveKitParticipant) => {
    if (updatingPermissionUserId) return;
    setUpdatingPermissionUserId(participant.userId);
    try {
      const result = await setAecLiveKitSpeakingPermission(token, liveClass.id, participant.userId, !participant.canPublish);
      setParticipants((previous) => previous.map((item) => item.userId === participant.userId
        ? { ...item, canPublish: result.canPublish }
        : item));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মাইক্রোফোন অনুমতি পরিবর্তন করা যায়নি।');
    } finally {
      setUpdatingPermissionUserId(null);
    }
  }, [token, liveClass.id, updatingPermissionUserId]);

  if (joining) {
    return <View style={styles.root}><ActivityIndicator size="large" color={accentColor} /><Text style={styles.status}>AEC LiveKit SFU-তে সংযুক্ত হচ্ছে…</Text></View>;
  }
  if (!credentials) {
    return <View style={styles.root}><Text style={styles.error}>{error || 'Live Class-এ সংযোগ করা যায়নি।'}</Text><Pressable onPress={onClose} style={styles.action}><Text style={styles.actionText}>ফিরে যান</Text></Pressable></View>;
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.brand}>AEC LIVE CLASSROOM · SFU</Text>
          <Text numberOfLines={1} style={styles.title}>{liveClass.title}</Text>
          <Text style={styles.status}>{classEnded ? 'ক্লাস শেষ' : connectionStatus === 'connecting' ? 'LiveKit সংযোগ হচ্ছে…' : connectionStatus === 'reconnecting' ? 'ইন্টারনেট সংযোগ ফিরে পাওয়ার চেষ্টা চলছে…' : connectionStatus === 'disconnected' ? 'সংযোগ বিচ্ছিন্ন · পুনরায় সংযোগ প্রয়োজন' : 'LiveKit সংযুক্ত · প্রকৃত capacity যাচাই বাকি'}</Text>
        </View>
        <View style={styles.headerActions}>
          {canEnd && !classEnded && <Pressable onPress={() => void endRoom()} style={[styles.action, { backgroundColor: '#b91c1c' }]}><Text style={styles.actionText}>ক্লাস শেষ</Text></Pressable>}
          <Pressable onPress={() => void leaveRoom()} style={styles.action}><Text style={styles.actionText}>Leave</Text></Pressable>
        </View>
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {connectionStatus === 'disconnected' && !classEnded && <Pressable disabled={retrying} onPress={() => void retryConnection()} style={[styles.action, retrying && { opacity: 0.6 }]}><Text style={styles.actionText}>{retrying ? 'সংযোগ হচ্ছে…' : 'এখনই পুনরায় সংযোগ করুন'}</Text></Pressable>}
      <LiveKitRoom
        key={credentials.token}
        serverUrl={credentials.url}
        token={credentials.token}
        connect={!classEnded}
        onConnected={() => {
          retryingRef.current = false;
          setRetrying(false);
          mediaConnectedRef.current = true;
          retryAttemptRef.current = 0;
          setConnectionStatus('connected');
          setError('');
        }}
        onDisconnected={() => {
          mediaConnectedRef.current = false;
          if (!classEnded && !retryingRef.current) {
            setConnectionStatus('disconnected');
            setError('Live Class-এর সংযোগ বিচ্ছিন্ন হয়েছে। ইন্টারনেট পরীক্ষা করে আবার সংযোগ করুন।');
          }
        }}
        onError={(connectionError) => {
          mediaConnectedRef.current = false;
          retryingRef.current = false;
          setRetrying(false);
          if (!classEnded) {
            setConnectionStatus('disconnected');
            setError(connectionError.message || 'Live Class সংযোগে সমস্যা হয়েছে।');
          }
        }}
        audio={audioEnabled && appIsActive && !classEnded}
        video={videoEnabled && appIsActive && !classEnded}
        options={{ adaptiveStream: { pixelDensity: 'screen' }, dynacast: true }}
      >
        <View style={styles.videoPanel}>
          <LiveKitTrackGrid />
        </View>
      </LiveKitRoom>
      <View style={styles.controls}>
        {isStaff ? (
          <>
            <Pressable disabled={classEnded} onPress={() => setAudioEnabled((value) => !value)} style={styles.action}><Text style={styles.actionText}>{audioEnabled ? 'মাইক বন্ধ' : 'মাইক চালু'}</Text></Pressable>
            <Pressable disabled={classEnded} onPress={() => setVideoEnabled((value) => !value)} style={styles.action}><Text style={styles.actionText}>{videoEnabled ? 'ক্যামেরা বন্ধ' : 'ক্যামেরা চালু'}</Text></Pressable>
          </>
        ) : studentCanPublish ? (
          <Pressable disabled={classEnded} onPress={() => setAudioEnabled((value) => !value)} style={styles.action}>
            <Text style={styles.actionText}>{audioEnabled ? 'মাইক বন্ধ' : 'মাইক চালু'}</Text>
          </Pressable>
        ) : <Text style={styles.status}>শিক্ষকের মাইক্রোফোন অনুমতির অপেক্ষায়…</Text>}
      </View>
      {isStaff && (
        <View style={styles.rosterPanel}>
          <Text style={styles.sectionTitle}>অংশগ্রহণকারী · {participants.length}</Text>
          <ScrollView style={styles.rosterList}>
            {participants.map((participant) => (
              <View key={participant.userId} style={styles.rosterRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.participantName}>{participant.displayName}</Text>
                  <Text style={styles.participantMeta}>{participant.canPublish ? 'মাইক্রোফোন অনুমোদিত' : 'শুধু শুনতে পারবেন'}</Text>
                </View>
                {participant.userId !== selfUserId && isStudentParticipant(participant) && (
                  <Pressable disabled={classEnded || updatingPermissionUserId !== null} onPress={() => void changeSpeakingPermission(participant)} style={[styles.smallAction, (classEnded || updatingPermissionUserId !== null) && { opacity: 0.5 }]}>
                    <Text style={styles.smallActionText}>{updatingPermissionUserId === participant.userId ? 'Updating…' : participant.canPublish ? 'Mic revoke' : 'Mic allow'}</Text>
                  </Pressable>
                )}
              </View>
            ))}
            {!participants.length && <Text style={styles.status}>অংশগ্রহণকারী লোড হচ্ছে…</Text>}
          </ScrollView>
        </View>
      )}
      <View style={styles.chatPanel}>
        <Text style={styles.sectionTitle}>ক্লাস চ্যাট</Text>
        <ScrollView style={styles.chatList}>
          {chatLines.map((line) => <View key={line.id} style={[styles.chatBubble, line.mine && styles.chatMine]}>
            <Text style={styles.participantMeta}>{line.name}</Text><Text style={styles.chatText}>{line.text}</Text>
          </View>)}
          {!chatLines.length && <Text style={styles.status}>এখনো কোনো মেসেজ নেই।</Text>}
        </ScrollView>
        <View style={styles.chatComposer}>
          <TextInput value={chatDraft} onChangeText={setChatDraft} placeholder="মেসেজ লিখুন…" placeholderTextColor="#94a3b8" style={styles.chatInput} maxLength={1000} />
          <Pressable onPress={() => void sendChat()} style={styles.action}><Text style={styles.actionText}>পাঠান</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

function LiveKitTrackGrid() {
  const tracks = useTracks([Track.Source.Camera]);
  const renderTrack = ({ item }: { item: TrackReferenceOrPlaceholder }) => (
    isTrackReference(item)
      ? <VideoTrack trackRef={item} style={styles.track} />
      : <View style={styles.trackPlaceholder}><Text style={styles.status}>ক্যামেরা বন্ধ</Text></View>
  );
  return (
    <FlatList
      data={tracks}
      keyExtractor={(item, index) => isTrackReference(item) ? item.participant.identity : `placeholder-${index}`}
      renderItem={renderTrack}
      horizontal
      contentContainerStyle={{ gap: 10 }}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff7ed', padding: 14, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerCopy: { flex: 1, gap: 3 },
  brand: { color: '#c45a12', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: '#1f2937', fontSize: 18, fontWeight: '900' },
  status: { color: '#64748b', fontSize: 12 },
  headerActions: { flexDirection: 'row', gap: 6 },
  action: { backgroundColor: '#ea580c', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  actionText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  error: { color: '#b91c1c', backgroundColor: '#fee2e2', borderRadius: 10, padding: 9, fontSize: 12 },
  videoPanel: { minHeight: 190, backgroundColor: '#111827', borderRadius: 16, padding: 8 },
  track: { width: 220, height: 170, borderRadius: 12, backgroundColor: '#334155' },
  trackPlaceholder: { width: 220, height: 170, borderRadius: 12, backgroundColor: '#334155', alignItems: 'center', justifyContent: 'center' },
  controls: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rosterPanel: { maxHeight: 180, backgroundColor: '#ffffff', borderRadius: 14, padding: 10 },
  sectionTitle: { color: '#1f2937', fontSize: 13, fontWeight: '900', marginBottom: 8 },
  rosterList: { maxHeight: 145 },
  rosterRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8 },
  participantName: { color: '#1f2937', fontSize: 12, fontWeight: '800' },
  participantMeta: { color: '#64748b', fontSize: 10 },
  smallAction: { backgroundColor: '#ffedd5', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7 },
  smallActionText: { color: '#9a3412', fontSize: 10, fontWeight: '900' },
  chatPanel: { flex: 1, minHeight: 130, backgroundColor: '#ffffff', borderRadius: 14, padding: 10 },
  chatList: { flex: 1, maxHeight: 130 },
  chatBubble: { alignSelf: 'flex-start', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 8, marginBottom: 6, maxWidth: '92%' },
  chatMine: { alignSelf: 'flex-end', backgroundColor: '#ffedd5' },
  chatText: { color: '#1f2937', fontSize: 12 },
  chatComposer: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  chatInput: { flex: 1, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, color: '#1f2937' },
});
