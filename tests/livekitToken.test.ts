import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveKitAccessToken, createLiveKitRoomAdminToken } from '../server/routes/liveClassroom.js';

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
