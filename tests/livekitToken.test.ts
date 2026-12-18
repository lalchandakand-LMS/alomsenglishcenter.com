import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveKitAccessToken, createLiveKitRoomAdminToken, ensureLiveKitRoom, isActiveLiveClassroomMember, isActiveRoleClaimCurrent, isEligibleForLiveClassAttendance } from '../server/routes/liveClassroom.js';
import { setLiveKitApiRequestOverrideForTests } from '../server/services/addonProviders.js';

function decodePayload(token: string) {
  const payload = token.split('.')[1];
  assert.ok(payload, 'JWT payload must exist');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    sub: string;
    exp: number;
    video: { roomJoin: boolean; room: string; canPublish: boolean; canSubscribe: boolean };
  };
}

const tokenInput = {
  apiKey: 'aec-test-key',
  apiSecret: 'a'.repeat(64),
  roomName: 'aec-class-123',
  identity: 'user-123',
  displayName: 'AEC Test User',
  nowSeconds: 1_800_000_000,
};

test('LiveKit student token joins the assigned room in listen-only mode', () => {
  const { token, expiresAt } = createLiveKitAccessToken({ ...tokenInput, role: 'student' });
  const payload = decodePayload(token);

  assert.equal(payload.sub, tokenInput.identity);
  assert.equal(payload.video.roomJoin, true);
  assert.equal(payload.video.room, tokenInput.roomName);
  assert.equal(payload.video.canSubscribe, true);
  assert.equal(payload.video.canPublish, false);
  assert.equal(payload.exp, tokenInput.nowSeconds + 5 * 60);
  assert.equal(expiresAt, new Date(payload.exp * 1000).toISOString());
});

test('LiveKit teacher and Admin tokens can publish the teacher stream', () => {
  for (const role of ['teacher', 'admin']) {
    const { token } = createLiveKitAccessToken({ ...tokenInput, role });
    assert.equal(decodePayload(token).video.canPublish, true, role);
  }
});

test('LiveKit RoomService token is room-scoped and has room-admin permission', () => {
  const token = createLiveKitRoomAdminToken({
    apiKey: tokenInput.apiKey,
    apiSecret: tokenInput.apiSecret,
    roomName: tokenInput.roomName,
    nowSeconds: tokenInput.nowSeconds,
  });
  const payload = decodePayload(token);
  assert.equal(payload.sub, 'aec-live-classroom-service');
  assert.equal(payload.video.room, tokenInput.roomName);
  assert.equal((payload.video as unknown as { roomAdmin?: boolean }).roomAdmin, true);
  assert.equal(payload.exp, tokenInput.nowSeconds + 60);
});


test('LiveKit room creation requests and verifies an exact 100-participant cap', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  let listCount = 0;
  setLiveKitApiRequestOverrideForTests(async (config, method, body) => {
    calls.push({ url: `https://${new URL(config.liveKitUrl).host}/twirp/livekit.RoomService/${method}`, body });
    if (method === 'ListRooms') {
      listCount += 1;
      const data = { rooms: listCount === 1 ? [] : [{ name: tokenInput.roomName, maxParticipants: 100 }] };
      return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
    }
    return { status: 200, ok: true, json: async () => ({}), text: async () => '{}' };
  });

  try {
    const result = await ensureLiveKitRoom({
      liveKitUrl: 'wss://live.example.test',
      apiKey: tokenInput.apiKey,
      apiSecret: tokenInput.apiSecret,
      roomName: tokenInput.roomName,
    });

    assert.equal(result.maxParticipants, 100);
    assert.equal(result.created, true);
    assert.equal(calls.length, 3);
    assert.equal(calls[0].url, 'https://live.example.test/twirp/livekit.RoomService/ListRooms');
    assert.equal(calls[1].url, 'https://live.example.test/twirp/livekit.RoomService/CreateRoom');
    assert.equal(calls[1].body.maxParticipants, 100);
    assert.equal(calls[1].body.name, tokenInput.roomName);
  } finally {
    setLiveKitApiRequestOverrideForTests();
  }
});

test('LiveKit room creation rejects an existing room without the exact 100-seat cap', async () => {
  let calls = 0;
  setLiveKitApiRequestOverrideForTests(async () => {
    calls += 1;
    const data = { rooms: [{ name: tokenInput.roomName, maxParticipants: 99 }] };
    return { status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) };
  });

  try {
    await assert.rejects(
      ensureLiveKitRoom({
        liveKitUrl: 'wss://live.example.test',
        apiKey: tokenInput.apiKey,
        apiSecret: tokenInput.apiSecret,
        roomName: tokenInput.roomName,
      }),
      /does not have the required 100-participant limit/
    );
    assert.equal(calls, 1, 'must not silently recreate an existing room with the wrong cap');
  } finally {
    setLiveKitApiRequestOverrideForTests();
  }
});


test('LiveClassroom privileged actions reject stale or inactive role claims', () => {
  assert.equal(isActiveRoleClaimCurrent('admin', { role: 'admin', active: 1 }), true);
  assert.equal(isActiveRoleClaimCurrent('teacher', { role: 'student', active: 1 }), false);
  assert.equal(isActiveRoleClaimCurrent('admin', { role: 'admin', active: 0 }), false);
  assert.equal(isActiveRoleClaimCurrent('admin', undefined), false);
});

test('LiveKit media credentials require a current active room membership', () => {
  const now = Date.parse('2026-12-16T12:00:00.000Z');
  const recent = { left_at: null, last_seen_at: new Date(now - 5_000).toISOString() };
  assert.equal(isActiveLiveClassroomMember(recent, now), true);
  assert.equal(isActiveLiveClassroomMember(undefined, now), false);
  assert.equal(isActiveLiveClassroomMember({ ...recent, left_at: new Date(now - 1_000).toISOString() }, now), false);
  assert.equal(isActiveLiveClassroomMember({ ...recent, last_seen_at: new Date(now - 2 * 60 * 1000 - 1).toISOString() }, now), false);
  assert.equal(isActiveLiveClassroomMember({ ...recent, last_seen_at: new Date(now + 1_000).toISOString() }, now), false);
});

test('Live Class attendance requires five continuous minutes and a recent heartbeat', () => {
  const now = Date.parse('2026-12-11T12:10:00.000Z');
  const recent = {
    joined_at: new Date(now - 5 * 60 * 1000).toISOString(),
    last_seen_at: new Date(now - 5_000).toISOString(),
    left_at: null,
  };
  assert.equal(isEligibleForLiveClassAttendance(recent, now), true);
  assert.equal(isEligibleForLiveClassAttendance({
    ...recent,
    joined_at: new Date(now - 5 * 60 * 1000 + 1).toISOString(),
  }, now), false, 'less than five minutes must not count');
  assert.equal(isEligibleForLiveClassAttendance({
    ...recent,
    last_seen_at: new Date(now - 2 * 60 * 1000 - 1).toISOString(),
  }, now), false, 'stale heartbeat must not count');
  assert.equal(isEligibleForLiveClassAttendance({
    ...recent,
    left_at: new Date(now - 1_000).toISOString(),
  }, now), false, 'a participant who has left must not count');
  assert.equal(isEligibleForLiveClassAttendance({
    ...recent,
    last_seen_at: new Date(now + 1_000).toISOString(),
  }, now), false, 'future heartbeat timestamps must not count');
});
