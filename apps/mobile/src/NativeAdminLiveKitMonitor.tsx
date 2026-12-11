import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { getAecLiveKitAdminStatus, LiveKitAdminStatus } from './api';

type Props = { token: string };

export function NativeAdminLiveKitMonitor({ token }: Props) {
  const [snapshot, setSnapshot] = useState<LiveKitAdminStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const next = await getAecLiveKitAdminStatus(token);
      setSnapshot(next);
      setError(next.error || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'LiveKit সার্ভারের অবস্থা পাওয়া যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => clearInterval(timer);
  }, [refresh]);

  const healthy = Boolean(snapshot?.configured && snapshot.reachable);
  const statusLabel = loading && !snapshot ? 'পরীক্ষা হচ্ছে…'
    : healthy ? 'সার্ভার সংযুক্ত'
    : snapshot?.configured ? 'সার্ভার পাওয়া যাচ্ছে না' : 'সার্ভার কনফিগার করা হয়নি';

  const metric = (label: string, value: string | number, accent: string) => (
    <View key={label} style={{ flex: 1, minWidth: '44%', borderRadius: 12, padding: 11, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' }}>
      <Text style={{ color: '#aab8d0', fontSize: 10 }}>{label}</Text>
      <Text style={{ color: accent, fontSize: 20, fontWeight: '900', marginTop: 4 }}>{value}</Text>
    </View>
  );

  return (
    <View style={{ borderRadius: 18, padding: 15, backgroundColor: '#0b1b3b', borderWidth: 1, borderColor: '#f9731666', gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: '#ff9a3d', fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>LIVE CLASS INFRASTRUCTURE</Text>
          <Text style={{ color: '#f8fafc', fontSize: 15, fontWeight: '900' }}>AEC LiveKit Server Health</Text>
          <Text style={{ color: healthy ? '#86efac' : '#fbbf24', fontSize: 11, fontWeight: '800' }}>{statusLabel}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={loading} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: '#f97316', opacity: loading ? 0.6 : 1 }}>
          <Text style={{ color: '#111827', fontSize: 11, fontWeight: '900' }}>{loading ? '...' : 'Refresh'}</Text>
        </Pressable>
      </View>

      {error ? <Text accessibilityRole="alert" style={{ color: '#fca5a5', fontSize: 11 }}>{error}</Text> : null}

      {snapshot ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {metric('Active SFU rooms', snapshot.activeRooms, '#60a5fa')}
            {metric('Connected participants', snapshot.connectedParticipants, '#4ade80')}
            {metric('Reported capacity', snapshot.participantCapacity, '#c4b5fd')}
            {metric('Configuration', snapshot.configured ? 'Ready' : 'Missing', snapshot.configured ? '#4ade80' : '#fbbf24')}
          </View>

          {snapshot.classes?.length ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: '#e2e8f0', fontSize: 12, fontWeight: '900' }}>Active LiveKit Classes</Text>
              {snapshot.classes.map((item) => {
                const verified = item.state === 'connected' && item.capacityVerified === true && item.maxParticipants === 100;
                const label = verified ? '১০০ আসন সীমা যাচাই হয়েছে'
                  : item.state === 'room_not_found' ? 'রুম পাওয়া যায়নি'
                  : item.state === 'waiting_for_service' ? 'SFU চালুর অপেক্ষায়'
                  : 'Capacity যাচাই হয়নি';
                return (
                  <View key={item.classId} style={{ borderRadius: 12, padding: 11, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: verified ? '#22c55e55' : '#f59e0b55', gap: 4 }}>
                    <Text numberOfLines={1} style={{ color: '#f8fafc', fontSize: 12, fontWeight: '800' }}>{item.title}</Text>
                    <Text style={{ color: '#cbd5e1', fontSize: 10 }}>{item.connectedParticipants}/{item.maxParticipants || 100} connected · {item.learnerSeatsBooked}/{item.learnerSeatsTotal} learner bookings</Text>
                    <Text style={{ color: verified ? '#86efac' : '#fcd34d', fontSize: 10, fontWeight: '800' }}>{label}</Text>
                  </View>
                );
              })}
            </View>
          ) : <Text style={{ color: '#94a3b8', fontSize: 11 }}>এখন কোনো সক্রিয় AEC LiveKit ক্লাস নেই।</Text>}

          {snapshot.sampledAt ? <Text style={{ color: '#64748b', fontSize: 9 }}>সর্বশেষ পরীক্ষা: {new Date(snapshot.sampledAt).toLocaleString()}</Text> : null}
        </>
      ) : loading ? <ActivityIndicator color="#f97316" /> : null}
      <Text style={{ color: '#94a3b8', fontSize: 10, lineHeight: 15 }}>এই মনিটর সার্ভারের বর্তমান অবস্থা দেখায়; ১০০ জনের বাস্তব সক্ষমতা নিশ্চিত করতে আলাদা লোড টেস্ট প্রয়োজন।</Text>
    </View>
  );
}
