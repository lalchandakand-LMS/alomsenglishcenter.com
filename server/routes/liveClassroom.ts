import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/adapter.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const liveClassroomRouter = Router();

const SIGNAL_TYPES = new Set(['offer', 'answer', 'ice-candidate', 'chat', 'mute-state', 'leave']);
const MAX_SIGNAL_BYTES = 16 * 1024;

/** Reject stale JWT role claims before issuing media credentials or starting a room. */
export function isActiveRoleClaimCurrent(
  claimedRole: string,
  actor: { role: string; active: number } | undefined
) {
  return Boolean(actor && Number(actor.active) === 1 && actor.role === claimedRole);
}

/** A media token is valid only while the user holds a fresh, active LMS room membership. */
export function isActiveLiveClassroomMember(
  member: { left_at: string | null; last_seen_at: string } | undefined,
  nowMs = Date.now(),
  maximumHeartbeatGapMs = 2 * 60 * 1000
) {
  if (!member || member.left_at !== null || !member.last_seen_at) return false;
  const lastSeenAt = Date.parse(member.last_seen_at);
  return Number.isFinite(lastSeenAt)
    && nowMs - lastSeenAt <= maximumHeartbeatGapMs
    && lastSeenAt <= nowMs;
}

/** Attendance requires five minutes of continuous membership with a recent heartbeat. */
export function isEligibleForLiveClassAttendance(
  member: { joined_at: string; last_seen_at: string; left_at: string | null } | undefined,
  nowMs = Date.now(),
  minimumPresenceMs = 5 * 60 * 1000,
  maximumHeartbeatGapMs = 2 * 60 * 1000
) {
  if (!member || member.left_at !== null || !member.joined_at || !member.last_seen_at) return false;
  const joinedAt = Date.parse(member.joined_at);
  const lastSeenAt = Date.parse(member.last_seen_at);
  return Number.isFinite(joinedAt) && Number.isFinite(lastSeenAt)
    && nowMs - joinedAt >= minimumPresenceMs
    && nowMs - lastSeenAt <= maximumHeartbeatGapMs
    && lastSeenAt <= nowMs;
}

const DEFAULT_STUN_URLS = ['stun:stun.l.google.com:19302'];

function getClassroomIceServers(userId: string) {
  const configuredStunUrls = String(process.env.AEC_STUN_URLS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const iceServers: Array<Record<string, string | string[]>> = [
    { urls: configuredStunUrls.length ? configuredStunUrls : DEFAULT_STUN_URLS },
  ];
  const turnUrls = String(process.env.AEC_TURN_URLS || '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => /^turns?:/i.test(value));
  const sharedSecret = String(process.env.AEC_TURN_SHARED_SECRET || '');
  // coturn REST credentials are short-lived and user-scoped. Never expose the
  // shared secret itself to clients or fall back to static TURN credentials.
  if (turnUrls.length && sharedSecret.length >= 32) {
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
    const username = `${expiresAt}:${userId}`;
    const credential = crypto.createHmac('sha1', sharedSecret).update(username).digest('base64');
    iceServers.push({ urls: turnUrls, username, credential });
  }
  return iceServers;
}

async function recordClassAttendanceAfterMinimumPresence(
  classId: string,
  userId: string,
  liveClass: Record<string, unknown>
) {
  const db = getDb();
  const minimumPresenceMs = 5 * 60 * 1000;
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const member = await db.get<{ joined_at: string; last_seen_at: string; left_at: string | null }>(
    'SELECT joined_at, last_seen_at, left_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ?',
    [classId, userId]
  );
  if (!member || member.left_at !== null || !member.joined_at) return false;
  if (!isEligibleForLiveClassAttendance(member, nowDate.getTime(), minimumPresenceMs)) return false;

  const courseId = String(liveClass.course_id || '');
  if (!courseId) return false;
  const [student, course] = await Promise.all([
    db.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
      "SELECT uid, email, display_name, branch_id FROM users WHERE uid = ? AND role = 'student' AND active = 1",
      [userId]
    ),
    db.get<{ id: string; title: string }>(
      'SELECT id, title FROM courses WHERE id = ? AND trashed = 0',
      [courseId]
    ),
  ]);
  if (!student || !course) return false;

  const branchId = String(student.branch_id || '');
  const branch = branchId
    ? await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [branchId])
    : undefined;
  const branchName = branch?.name_en || (branchId ? branchId : 'Online');
  const sessionDate = now.slice(0, 10);
  const mode = 'online';
  const recordedBy = 'AEC Live Classroom (automatic)';
  const recordId = `att-live-${crypto.randomUUID()}`;

  await db.transaction(async (tx) => {
    const existingKey = await tx.get<{ record_id: string }>(
      'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
      [student.uid, course.id, sessionDate, mode]
    );
    if (existingKey) {
      await tx.run(
        'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
        [student.display_name, student.email, branchId, branchName, course.id, course.title, 'present', recordedBy, now, existingKey.record_id]
      );
      return;
    }

    const legacy = await tx.get<{ id: string }>(
      'SELECT id FROM attendance_records WHERE student_id = ? AND course_id = ? AND session_date = ? AND mode = ? ORDER BY created_at DESC LIMIT 1',
      [student.uid, course.id, sessionDate, mode]
    );
    const id = legacy?.id || recordId;
    if (legacy) {
      await tx.run(
        'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_id = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
        [student.display_name, student.email, branchId, branchName, course.id, course.title, 'present', recordedBy, now, id]
      );
    } else {
      await tx.run(
        'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, student.uid, student.display_name, student.email, branchId, branchName, course.id, course.title, sessionDate, mode, 'present', recordedBy, now]
      );
    }
    try {
      await tx.run(
        'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
        [student.uid, course.id, sessionDate, mode, id]
      );
    } catch (error) {
      const raced = await tx.get<{ record_id: string }>(
        'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ?',
        [student.uid, course.id, sessionDate, mode]
      );
      if (!raced) throw error;
      await tx.run(
        'UPDATE attendance_records SET status = ?, recorded_by = ?, created_at = ? WHERE id = ?',
        ['present', recordedBy, now, raced.record_id]
      );
    }
  });
  return true;
}

async function getClassAccess(classId: string, req: AuthenticatedRequest) {
  const db = getDb();
  const liveClass = await db.get<Record<string, unknown>>(
    'SELECT * FROM live_classes WHERE id = ?',
    [classId]
  );
  if (!liveClass) return { error: 'not_found' as const };
  const user = req.user!;
  // Staff authorization must use the immutable account UID only. Display names
  // are editable and may collide, so legacy classes without instructor_id fail closed.
  const isStaff = user.role === 'admin' || (
    user.role === 'teacher' && String(liveClass.instructor_id || '') === user.uid
  );
  if (isStaff) return { liveClass, staff: true as const };
  if (user.role !== 'student') return { error: 'forbidden' as const };
  const batchId = String(liveClass.batch_id || '');
  const courseId = String(liveClass.course_id || '');
  if (!batchId || !courseId) return { error: 'not_assigned' as const };
  const activeBatch = await db.get<{ id: string }>(
    'SELECT cb.id FROM course_batches cb INNER JOIN courses c ON c.id = cb.course_id WHERE cb.id = ? AND cb.course_id = ? AND cb.active = 1 AND c.published = 1 AND c.trashed = 0',
    [batchId, courseId]
  );
  if (!activeBatch) return { error: 'not_assigned' as const };
  const enrollment = await db.get<{ id: string }>(
    "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND batch_id = ? AND status IN ('active', 'completed')",
    [user.uid, courseId, batchId]
  );
  if (!enrollment) return { error: 'forbidden' as const };
  return { liveClass, staff: false as const };
}


function encodeJwtPart(value: Record<string, unknown>) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Mint a short-lived, room-scoped LiveKit token without exposing the API secret. */
export function createLiveKitAccessToken(input: {
  apiKey: string;
  apiSecret: string;
  roomName: string;
  identity: string;
  displayName: string;
  role: string;
  nowSeconds?: number;
}) {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const header = encodeJwtPart({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJwtPart({
    iss: input.apiKey,
    sub: input.identity,
    name: input.displayName.slice(0, 120),
    nbf: now - 5,
    exp: now + 5 * 60,
    video: {
      roomJoin: true,
      room: input.roomName,
      // Students join listen-only. Teacher/Admin can publish the initial teacher stream;
      // a separate server-authorized permission flow must grant student speaking later.
      canPublish: input.role === 'teacher' || input.role === 'admin',
      canSubscribe: true,
      canPublishData: true,
    },
    metadata: JSON.stringify({ role: input.role }),
  });
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', input.apiSecret).update(unsigned).digest('base64url');
  return { token: `${unsigned}.${signature}`, expiresAt: new Date((now + 5 * 60) * 1000).toISOString() };
}

liveClassroomRouter.post('/:classId/livekit-token', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const actor = await getDb().get<{ role: string; active: number }>(
      'SELECT role, active FROM users WHERE uid = ?',
      [req.user!.uid]
    );
    if (!isActiveRoleClaimCurrent(req.user!.role, actor)) {
      res.status(403).json({ error: 'Your account role or active status has changed. Sign in again.' });
      return;
    }
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      const status = access.error === 'not_found' ? 404 : access.error === 'not_assigned' ? 409 : 403;
      res.status(status).json({ error: 'You are not allowed to join this classroom.' });
      return;
    }
    if (Number(access.liveClass.active ?? 0) !== 1 || String(access.liveClass.class_mode || '') !== 'livekit') {
      res.status(409).json({ error: 'This classroom is not configured for LiveKit.' });
      return;
    }

    // Do not let an enrolled user bypass the LMS seat limit by requesting a
    // media token directly. The join endpoint must first claim a room seat.
    const membership = await getDb().get<{ left_at: string | null; last_seen_at: string }>(
      'SELECT left_at, last_seen_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ?',
      [req.params.classId, req.user!.uid]
    );
    if (!isActiveLiveClassroomMember(membership)) {
      res.status(403).json({ error: 'Join the classroom and claim a seat before requesting media credentials.' });
      return;
    }

    const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
      res.status(503).json({ error: 'AEC LiveKit service is not configured. Contact the administrator.' });
      return;
    }

    const roomName = `aec-${req.params.classId}`;
    const issued = createLiveKitAccessToken({
      apiKey,
      apiSecret,
      roomName,
      identity: req.user!.uid,
      displayName: req.user!.displayName,
      role: req.user!.role,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ url: liveKitUrl, roomName, token: issued.token, expiresAt: issued.expiresAt });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to issue LiveKit room credentials.' });
  }
});


/** Mint a short-lived server-side room-admin token for LiveKit RoomService calls. */
export function createLiveKitRoomAdminToken(input: {
  apiKey: string;
  apiSecret: string;
  roomName: string;
  nowSeconds?: number;
}) {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const header = encodeJwtPart({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJwtPart({
    iss: input.apiKey,
    sub: 'aec-live-classroom-service',
    nbf: now - 5,
    exp: now + 60,
    video: { roomAdmin: true, room: input.roomName },
  });
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', input.apiSecret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

/** Mint a short-lived token for server-side room listing and creation. */
export function createLiveKitRoomCreateToken(input: {
  apiKey: string;
  apiSecret: string;
  nowSeconds?: number;
}) {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const header = encodeJwtPart({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJwtPart({
    iss: input.apiKey,
    sub: 'aec-live-classroom-service',
    nbf: now - 5,
    exp: now + 60,
    video: { roomCreate: true, roomList: true },
  });
  const unsigned = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', input.apiSecret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

/**
 * Ensure the SFU room has a hard server-enforced 100-seat ceiling.
 * Existing rooms with no explicit cap or a smaller cap are rejected rather
 * than silently treated as 100-seat rooms.
 */
export async function ensureLiveKitRoom(input: {
  liveKitUrl: string;
  apiKey: string;
  apiSecret: string;
  roomName: string;
}) {
  const serviceUrl = input.liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
  const token = createLiveKitRoomCreateToken({ apiKey: input.apiKey, apiSecret: input.apiSecret });
  const call = async (method: 'ListRooms' | 'CreateRoom', body: Record<string, unknown>) => {
    const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/${method}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`LiveKit ${method} request failed (HTTP ${response.status}).`);
    return response.json() as Promise<{ rooms?: Array<{ name?: string; maxParticipants?: number; max_participants?: number }> }>;
  };
  const verifyRoom = (rooms: Array<{ name?: string; maxParticipants?: number; max_participants?: number }> = []) => {
    const room = rooms.find((item) => item.name === input.roomName);
    if (!room) return false;
    const cap = Number(room.maxParticipants ?? room.max_participants ?? 0);
    return cap === 100;
  };

  const listed = await call('ListRooms', { names: [input.roomName] });
  if (verifyRoom(listed.rooms)) return { roomName: input.roomName, maxParticipants: 100, created: false };

  const existing = (listed.rooms || []).find((item) => item.name === input.roomName);
  if (existing) {
    throw new Error('The existing LiveKit room does not have the required 100-participant limit. End and recreate this room after clearing its old SFU room.');
  }

  let created = false;
  try {
    await call('CreateRoom', {
      name: input.roomName,
      emptyTimeout: 300,
      departureTimeout: 20,
      maxParticipants: 100,
    });
    created = true;
  } catch (createError) {
    // A simultaneous start may have created the same room. Re-read and only
    // accept it if the server confirms the required explicit participant cap.
    const retry = await call('ListRooms', { names: [input.roomName] });
    if (!verifyRoom(retry.rooms)) throw createError;
  }
  const verified = await call('ListRooms', { names: [input.roomName] });
  if (!verifyRoom(verified.rooms)) {
    throw new Error('LiveKit did not confirm the required 100-participant room limit.');
  }
  return { roomName: input.roomName, maxParticipants: 100, created };
}

/** Admin-only AEC LiveKit service and active-room health snapshot. Never returns credentials or service URLs. */
liveClassroomRouter.get('/admin-status', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const actor = await db.get<{ role: string; active: number }>('SELECT role, active FROM users WHERE uid = ?', [req.user!.uid]);
    if (!actor || Number(actor.active) !== 1 || actor.role !== 'admin') {
      res.status(403).json({ error: 'Only an active administrator can view LiveKit service health.' });
      return;
    }
    const classes = await db.all<{
      id: string; title: string; scheduled_iso: string | null; seats_total: number; seats_booked: number;
    }>(
      "SELECT id, title, scheduled_iso, seats_total, seats_booked FROM live_classes WHERE active = 1 AND class_mode = 'livekit' ORDER BY scheduled_iso ASC"
    );
    const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    const configured = /^wss:\/\//i.test(liveKitUrl) && Boolean(apiKey) && apiSecret.length >= 32;
    res.setHeader('Cache-Control', 'no-store');
    if (!configured) {
      res.json({
        configured: false, reachable: false, status: 'not_configured',
        activeRooms: 0, connectedParticipants: 0, participantCapacity: 0,
        classes: classes.map((item) => ({
          classId: item.id, title: item.title, roomName: `aec-${item.id}`,
          state: 'waiting_for_service', connectedParticipants: 0, maxParticipants: 100,
          learnerSeatsBooked: Number(item.seats_booked || 0), learnerSeatsTotal: Number(item.seats_total || 99),
          scheduledAt: item.scheduled_iso,
        })),
      });
      return;
    }
    const token = createLiveKitRoomCreateToken({ apiKey, apiSecret });
    const serviceUrl = liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
    const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/ListRooms`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      res.status(502).json({
        configured: true, reachable: false, status: 'unreachable',
        activeRooms: 0, connectedParticipants: 0, participantCapacity: 0,
        error: 'AEC LiveKit server did not respond successfully.',
      });
      return;
    }
    const result = await response.json() as {
      rooms?: Array<{ name?: string; numParticipants?: number; num_participants?: number; maxParticipants?: number; max_participants?: number }>;
    };
    const roomIndex = new Map((result.rooms || []).filter((room) => String(room.name || '').startsWith('aec-')).map((room) => [String(room.name), room]));
    const snapshots = classes.map((item) => {
      const roomName = `aec-${item.id}`;
      const room = roomIndex.get(roomName);
      const connectedParticipants = Math.max(0, Number(room?.numParticipants ?? room?.num_participants ?? 0));
      const maxParticipants = Math.max(0, Number(room?.maxParticipants ?? room?.max_participants ?? 0));
      return {
        classId: item.id, title: item.title, roomName,
        state: room ? (maxParticipants === 100 ? 'connected' : 'capacity_mismatch') : 'room_not_found',
        connectedParticipants, maxParticipants, capacityVerified: Boolean(room && maxParticipants === 100),
        learnerSeatsBooked: Number(item.seats_booked || 0), learnerSeatsTotal: Number(item.seats_total || 99),
        scheduledAt: item.scheduled_iso,
      };
    });
    const connectedParticipants = snapshots.reduce((sum, item) => sum + item.connectedParticipants, 0);
    res.json({
      configured: true, reachable: true, status: 'healthy',
      activeRooms: snapshots.filter((item) => item.state === 'connected').length,
      connectedParticipants,
      participantCapacity: snapshots.reduce((sum, item) => sum + item.maxParticipants, 0),
      classes: snapshots,
      sampledAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to retrieve LiveKit service health.' });
  }
});

/** Staff-only participant roster for the LiveKit SFU room. */
liveClassroomRouter.get('/:classId/livekit-participants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const actor = await db.get<{ role: string; active: number }>(
      'SELECT role, active FROM users WHERE uid = ?',
      [req.user!.uid]
    );
    if (!actor || Number(actor.active) !== 1 || !['admin', 'teacher'].includes(actor.role)) {
      res.status(403).json({ error: 'Only an active teacher or admin can view the LiveKit participant list.' });
      return;
    }
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access || !access.staff) {
      res.status(access && 'error' in access && access.error === 'not_found' ? 404 : 403)
        .json({ error: 'Only the assigned teacher or an admin can view LiveKit participants.' });
      return;
    }
    if (Number(access.liveClass.active ?? 0) !== 1 || String(access.liveClass.class_mode || '') !== 'livekit') {
      res.status(409).json({ error: 'Participant roster is available only in an active LiveKit classroom.' });
      return;
    }
    const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
      res.status(503).json({ error: 'AEC LiveKit service is not configured.' });
      return;
    }
    const roomName = `aec-${req.params.classId}`;
    const adminToken = createLiveKitRoomAdminToken({ apiKey, apiSecret, roomName });
    const serviceUrl = liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
    const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/ListParticipants`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: roomName }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      res.status(response.status === 404 ? 409 : 502).json({
        error: response.status === 404 ? 'The LiveKit room is not currently available.' : 'LiveKit could not retrieve the participant list.',
      });
      return;
    }
    const result = await response.json() as {
      participants?: Array<{
        identity?: string;
        name?: string;
        metadata?: string;
        joinedAt?: string | number;
        permission?: { canPublish?: boolean; canSubscribe?: boolean };
      }>;
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      classId: req.params.classId,
      roomName,
      participants: (result.participants || []).map((participant) => ({
        userId: String(participant.identity || ''),
        displayName: String(participant.name || participant.identity || 'AEC Participant').slice(0, 120),
        metadata: String(participant.metadata || '').slice(0, 500),
        joinedAt: participant.joinedAt ?? null,
        canPublish: Boolean(participant.permission?.canPublish),
        canSubscribe: Boolean(participant.permission?.canSubscribe),
      })).filter((participant) => participant.userId),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to retrieve LiveKit participants.' });
  }
});

/** Return only the authenticated participant's current SFU publish permission. */
liveClassroomRouter.get('/:classId/livekit-self-permission', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    if (Number(access.liveClass.active ?? 0) !== 1 || String(access.liveClass.class_mode || '') !== 'livekit') {
      res.status(409).json({ error: 'Microphone permissions are available only in an active LiveKit classroom.' });
      return;
    }
    const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
      res.status(503).json({ error: 'AEC LiveKit service is not configured.' });
      return;
    }
    const roomName = `aec-${req.params.classId}`;
    const adminToken = createLiveKitRoomAdminToken({ apiKey, apiSecret, roomName });
    const serviceUrl = liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
    const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/GetParticipant`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: roomName, identity: req.user!.uid }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ classId: req.params.classId, connected: false, canPublish: false });
      return;
    }
    if (!response.ok) {
      res.status(502).json({ error: 'LiveKit could not verify your microphone permission.' });
      return;
    }
    const result = await response.json() as { participant?: { permission?: { canPublish?: boolean } } };
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      classId: req.params.classId,
      connected: Boolean(result.participant),
      canPublish: Boolean(result.participant?.permission?.canPublish),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to verify microphone permission.' });
  }
});

/**
 * Teacher/Admin can grant or revoke a learner's microphone permission.
 * The student JWT remains listen-only; the authoritative permission is changed
 * by the server through LiveKit RoomService after verifying class enrollment.
 */
liveClassroomRouter.post('/:classId/participants/:userId/speaking-permission', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    // Re-check the actor's current database role; never trust a stale or
    // mis-scoped JWT role claim for privileged room-management operations.
    const db = getDb();
    const actor = await db.get<{ role: string; active: number }>(
      'SELECT role, active FROM users WHERE uid = ?',
      [req.user!.uid]
    );
    if (!actor || Number(actor.active) !== 1 || !['admin', 'teacher'].includes(actor.role)) {
      res.status(403).json({ error: 'Only an active teacher or admin can manage speaking permissions.' });
      return;
    }
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access || !access.staff) {
      res.status(access && 'error' in access && access.error === 'not_found' ? 404 : 403)
        .json({ error: 'Only the assigned teacher or an admin can manage speaking permissions.' });
      return;
    }
    if (Number(access.liveClass.active ?? 0) !== 1 || String(access.liveClass.class_mode || '') !== 'livekit') {
      res.status(409).json({ error: 'Speaking permissions are available only in an active LiveKit classroom.' });
      return;
    }
    const canPublish = req.body?.canPublish;
    if (typeof canPublish !== 'boolean') {
      res.status(400).json({ error: 'canPublish must be true or false.' });
      return;
    }
    const target = await db.get<{ uid: string }>(
      "SELECT uid FROM users WHERE uid = ? AND role = 'student' AND active = 1",
      [req.params.userId]
    );
    if (!target) {
      res.status(404).json({ error: 'Active student account not found.' });
      return;
    }
    const courseId = String(access.liveClass.course_id || '');
    const batchId = String(access.liveClass.batch_id || '');
    const enrollment = await db.get<{ id: string }>(
      "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND batch_id = ? AND status IN ('active', 'completed')",
      [target.uid, courseId, batchId]
    );
    if (!enrollment) {
      res.status(403).json({ error: 'This student is not enrolled in the classroom batch.' });
      return;
    }

    const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
    const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
      res.status(503).json({ error: 'AEC LiveKit service is not configured.' });
      return;
    }
    const roomName = `aec-${req.params.classId}`;
    const adminToken = createLiveKitRoomAdminToken({ apiKey, apiSecret, roomName });
    const serviceUrl = liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
    const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/UpdateParticipant`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: roomName,
        identity: target.uid,
        permission: { canSubscribe: true, canPublish, canPublishData: true, canUpdateMetadata: false },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      res.status(response.status === 404 ? 409 : 502).json({
        error: response.status === 404 ? 'Student is not currently connected to this Live Class.' : 'LiveKit could not update the student permission.',
        detail,
      });
      return;
    }
    res.json({ classId: req.params.classId, userId: target.uid, canPublish, updated: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update speaking permission.' });
  }
});

liveClassroomRouter.post('/:classId/start', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const actor = await getDb().get<{ role: string; active: number }>(
      'SELECT role, active FROM users WHERE uid = ?',
      [req.user!.uid]
    );
    if (!isActiveRoleClaimCurrent(req.user!.role, actor)) {
      res.status(403).json({ error: 'Your account role or active status has changed. Sign in again.' });
      return;
    }
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'You cannot start this classroom.' });
      return;
    }
    if (!access.staff) {
      res.status(403).json({ error: 'Only the assigned teacher or an admin can start a classroom.' });
      return;
    }
    if (!access.liveClass.course_id || !access.liveClass.batch_id) {
      res.status(409).json({ error: 'Assign this live class to a course and batch before starting it.' });
      return;
    }
    const requestedMode = req.body?.mode === undefined ? 'p2p' : req.body.mode;
    if (requestedMode !== 'p2p' && requestedMode !== 'livekit') {
      res.status(400).json({ error: 'mode must be p2p or livekit.' });
      return;
    }
    let liveKitRoom: { roomName: string; maxParticipants: number; created: boolean } | undefined;
    if (requestedMode === 'livekit') {
      const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
      const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
      const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
      if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
        res.status(503).json({ error: 'AEC LiveKit service is not configured. Configure the institution-controlled SFU before starting a large class.' });
        return;
      }
      try {
        liveKitRoom = await ensureLiveKitRoom({
          liveKitUrl,
          apiKey,
          apiSecret,
          roomName: `aec-${req.params.classId}`,
        });
      } catch (error) {
        res.status(503).json({
          error: error instanceof Error ? error.message : 'AEC LiveKit room could not be prepared.',
        });
        return;
      }
    }
    const now = new Date().toISOString();
    // The SFU room cap is 100 total participants, including the teacher;
    // reserve 99 learner seats in the LMS booking layer. Legacy P2P remains six total.
    await getDb().run(
      'UPDATE live_classes SET active = 1, class_mode = ?, seats_total = ? WHERE id = ?',
      [requestedMode, requestedMode === 'livekit' ? 99 : 6, req.params.classId]
    );
    res.json({ classId: req.params.classId, status: 'live', startedAt: now, mode: requestedMode, ...(liveKitRoom ? { room: liveKitRoom } : {}) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to start classroom.' });
  }
});

liveClassroomRouter.post('/:classId/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      const status = access.error === 'not_found' ? 404 : access.error === 'not_assigned' ? 409 : 403;
      res.status(status).json({ error: access.error === 'not_assigned' ? 'This class has no assigned course batch.' : 'You are not allowed to join this classroom.' });
      return;
    }
    const classroomMode = String(access.liveClass.class_mode || '');
    if (Number(access.liveClass.active ?? 0) !== 1 || !['p2p', 'livekit'].includes(classroomMode)) {
      res.status(409).json({ error: 'This classroom is not live yet.' });
      return;
    }
    if (classroomMode === 'livekit') {
      const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
      const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
      const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
      if (!/^wss:\/\//i.test(liveKitUrl) || !apiKey || apiSecret.length < 32) {
        res.status(503).json({ error: 'AEC LiveKit service is not configured. Contact the administrator.' });
        return;
      }
    }
    const db = getDb();
    const uid = req.user!.uid;
    const now = new Date().toISOString();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    // Claim the student's single active-room slot and create membership atomically.
    // The primary key on user_id makes simultaneous joins to two rooms race-safe on MySQL and SQLite.
    const joinResult = await db.transaction(async (tx) => {
      // Serialize seat allocation for this room on MySQL. Without a row lock,
      // two concurrent joins can both read the same active count and each claim
      // the final seat. SQLite already starts this transaction with BEGIN IMMEDIATE.
      const roomLockQuery = db.client === 'mysql'
        ? 'SELECT id FROM live_classes WHERE id = ? FOR UPDATE'
        : 'SELECT id FROM live_classes WHERE id = ?';
      await tx.get<{ id: string }>(roomLockQuery, [req.params.classId]);
      await tx.run(
        'UPDATE live_classroom_members SET left_at = ? WHERE user_id = ? AND left_at IS NULL AND last_seen_at < ?',
        [now, uid, staleBefore]
      );
      let claimedLock = false;
      if (req.user!.role === 'student') {
        // Membership is the authoritative fallback if an older deployment or
        // interrupted request left the lock table out of sync.
        const activeOtherRoom = await tx.get<{ live_class_id: string }>(
          'SELECT m.live_class_id FROM live_classroom_members m INNER JOIN live_classes lc ON lc.id = m.live_class_id WHERE m.user_id = ? AND m.live_class_id <> ? AND m.left_at IS NULL AND m.last_seen_at >= ? AND lc.active = 1 LIMIT 1',
          [uid, req.params.classId, staleBefore]
        );
        if (activeOtherRoom) {
          return { blocked: true as const, full: false as const };
        }
        await tx.run(
          'DELETE FROM live_classroom_student_locks WHERE user_id = ? AND NOT EXISTS (SELECT 1 FROM live_classroom_members m INNER JOIN live_classes lc ON lc.id = m.live_class_id WHERE m.user_id = live_classroom_student_locks.user_id AND m.live_class_id = live_classroom_student_locks.live_class_id AND m.left_at IS NULL AND m.last_seen_at >= ? AND lc.active = 1)',
          [uid, staleBefore]
        );
        let lock = await tx.get<{ live_class_id: string }>(
          'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ?',
          [uid]
        );
        if (lock && lock.live_class_id !== req.params.classId) {
          return { blocked: true as const, full: false as const };
        }
        if (!lock) {
          try {
            await tx.run(
              'INSERT INTO live_classroom_student_locks (user_id, live_class_id, created_at) VALUES (?, ?, ?)',
              [uid, req.params.classId, now]
            );
            claimedLock = true;
          } catch (insertError) {
            // A concurrent request may have won the unique user_id claim.
            const currentLock = await tx.get<{ live_class_id: string }>(
              db.client === 'mysql'
                ? 'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ? FOR UPDATE'
                : 'SELECT live_class_id FROM live_classroom_student_locks WHERE user_id = ?',
              [uid]
            );
            if (!currentLock) throw insertError;
            if (currentLock.live_class_id !== req.params.classId) {
              return { blocked: true as const, full: false as const };
            }
          }
        }
      }
      const existing = await tx.get<{ uid: string; left_at: string | null }>(
        'SELECT uid, left_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ?',
        [req.params.classId, uid]
      );
      if (!existing || existing.left_at !== null) {
        // Reclaim seats from disconnected participants before enforcing the room limit.
        await tx.run(
          'UPDATE live_classroom_members SET left_at = ? WHERE live_class_id = ? AND left_at IS NULL AND last_seen_at < ?',
          [now, req.params.classId, staleBefore]
        );
        await tx.run(
          'DELETE FROM live_classroom_student_locks WHERE live_class_id = ? AND NOT EXISTS (SELECT 1 FROM live_classroom_members m WHERE m.user_id = live_classroom_student_locks.user_id AND m.live_class_id = live_classroom_student_locks.live_class_id AND m.left_at IS NULL)',
          [req.params.classId]
        );
        const activeCount = await tx.get<{ total: number }>(
          'SELECT COUNT(*) AS total FROM live_classroom_members WHERE live_class_id = ? AND left_at IS NULL',
          [req.params.classId]
        );
        const participantLimit = classroomMode === 'livekit' ? 100 : 6;
        if (Number(activeCount?.total || 0) >= participantLimit) {
          if (claimedLock) {
            await tx.run('DELETE FROM live_classroom_student_locks WHERE user_id = ? AND live_class_id = ?', [uid, req.params.classId]);
          }
          return { blocked: false as const, full: true as const };
        }
      }
      if (existing) {
        await tx.run(
          'UPDATE live_classroom_members SET joined_at = ?, left_at = NULL, last_seen_at = ? WHERE live_class_id = ? AND user_id = ?',
          [now, now, req.params.classId, uid]
        );
      } else {
        await tx.run(
          'INSERT INTO live_classroom_members (uid, live_class_id, user_id, display_name, role, joined_at, last_seen_at, left_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
          [`lcm-${crypto.randomUUID()}`, req.params.classId, uid, req.user!.displayName, req.user!.role, now, now]
        );
      }
      if (!existing || existing.left_at !== null) {
        // Notify existing participants on both first join and a genuine rejoin.
        await tx.run(
          'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
          [`lcs-${crypto.randomUUID()}`, req.params.classId, uid, 'peer-joined', JSON.stringify({ userId: uid, displayName: req.user!.displayName, role: req.user!.role }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
        );
      }
      return { blocked: false as const, full: false as const };
    });
    if (joinResult.blocked) {
      res.status(409).json({ error: 'আপনি ইতিমধ্যে অন্য একটি লাইভ ক্লাসে যুক্ত আছেন। আগে সেই ক্লাস থেকে Leave করুন, তারপর এই ক্লাসে যোগ দিন।' });
      return;
    }
    if (joinResult.full) {
      res.status(409).json({
        error: classroomMode === 'livekit'
          ? 'This Live Class has reached its 100-participant room limit.'
          : 'This cPanel peer-to-peer classroom supports up to 6 connected participants. Use the institution media server for larger classes.',
      });
      return;
    }
    const peers = classroomMode === 'p2p'
      ? await db.all<{ user_id: string; display_name: string; role: string }>(
        'SELECT user_id, display_name, role FROM live_classroom_members WHERE live_class_id = ? AND user_id <> ? AND left_at IS NULL ORDER BY joined_at ASC',
        [req.params.classId, uid]
      )
      : [];
    res.json({
      classId: req.params.classId,
      self: { userId: uid, displayName: req.user!.displayName, role: req.user!.role },
      peers,
      mode: classroomMode,
      signaling: 'https-polling',
      iceServers: classroomMode === 'p2p' ? getClassroomIceServers(req.user!.uid) : [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to join classroom.' });
  }
});

liveClassroomRouter.post('/:classId/signals', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const body = req.body as { type?: string; toUserId?: string; payload?: unknown };
    const type = String(body.type || '');
    if (!SIGNAL_TYPES.has(type)) {
      res.status(400).json({ error: 'Unsupported classroom signal type.' });
      return;
    }
    const payloadJson = JSON.stringify(body.payload ?? {});
    if (Buffer.byteLength(payloadJson, 'utf8') > MAX_SIGNAL_BYTES) {
      res.status(413).json({ error: 'Classroom signal payload is too large.' });
      return;
    }
    const db = getDb();
    const sender = await db.get<{ uid: string }>(
      'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
      [req.params.classId, req.user!.uid]
    );
    if (!sender) {
      res.status(403).json({ error: 'Join the classroom before sending signals.' });
      return;
    }
    const toUserId = body.toUserId ? String(body.toUserId) : null;
    if (toUserId) {
      const recipient = await db.get<{ uid: string }>(
        'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
        [req.params.classId, toUserId]
      );
      if (!recipient) {
        res.status(404).json({ error: 'Classroom recipient is not connected.' });
        return;
      }
    }
    const now = new Date().toISOString();
    await db.run(
      'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, toUserId, type, payloadJson, now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
    );
    res.status(202).json({ accepted: true, createdAt: now });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to send classroom signal.' });
  }
});

liveClassroomRouter.get('/:classId/signals', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const db = getDb();
    const member = await db.get<{ uid: string; last_seen_at: string }>(
      'SELECT uid, last_seen_at FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
      [req.params.classId, req.user!.uid]
    );
    if (!member) {
      res.status(403).json({ error: 'Join the classroom before receiving signals.' });
      return;
    }
    const after = typeof req.query.after === 'string' && !Number.isNaN(Date.parse(req.query.after))
      ? new Date(req.query.after).toISOString()
      : new Date(Date.now() - 60 * 1000).toISOString();
    const afterId = typeof req.query.afterId === 'string' && req.query.afterId.length <= 128
      ? req.query.afterId
      : '';
    const rows = await db.all<Record<string, unknown>>(
      'SELECT uid, from_user_id, to_user_id, signal_type, payload_json, created_at FROM live_classroom_signals WHERE live_class_id = ? AND from_user_id <> ? AND (to_user_id IS NULL OR to_user_id = ?) AND (created_at > ? OR (created_at = ? AND uid > ?)) AND expires_at > ? ORDER BY created_at ASC, uid ASC LIMIT 100',
      [req.params.classId, req.user!.uid, req.user!.uid, after, after, afterId, new Date().toISOString()]
    );
    const now = new Date().toISOString();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    // A heartbeat gap beyond the room's two-minute lease starts a fresh
    // attendance window; old disconnected time must never count as presence.
    await db.run(
      'UPDATE live_classroom_members SET joined_at = CASE WHEN last_seen_at < ? THEN ? ELSE joined_at END, last_seen_at = ? WHERE live_class_id = ? AND user_id = ?',
      [staleBefore, now, now, req.params.classId, req.user!.uid]
    );
    // A learner is marked present only after five continuous minutes of active
    // classroom heartbeats. The existing attendance dedup key makes this idempotent.
    if (req.user!.role === 'student') {
      await recordClassAttendanceAfterMinimumPresence(req.params.classId, req.user!.uid, access.liveClass);
    }
    res.json({
      signals: rows.map((row) => {
        let payload: unknown = {};
        try { payload = JSON.parse(String(row.payload_json || '{}')); } catch { payload = {}; }
        return { id: String(row.uid), fromUserId: String(row.from_user_id), toUserId: row.to_user_id ? String(row.to_user_id) : null, type: String(row.signal_type), payload, createdAt: String(row.created_at) };
      }),
      serverTime: now,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to retrieve classroom signals.' });
  }
});

liveClassroomRouter.post('/:classId/leave', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    const now = new Date().toISOString();
    const db = getDb();
    const left = await db.transaction(async (tx) => {
      const member = await tx.get<{ uid: string }>(
        'SELECT uid FROM live_classroom_members WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
        [req.params.classId, req.user!.uid]
      );
      if (!member) return false;
      await tx.run(
        'UPDATE live_classroom_members SET left_at = ?, last_seen_at = ? WHERE live_class_id = ? AND user_id = ? AND left_at IS NULL',
        [now, now, req.params.classId, req.user!.uid]
      );
      await tx.run(
        'DELETE FROM live_classroom_student_locks WHERE user_id = ? AND live_class_id = ?',
        [req.user!.uid, req.params.classId]
      );
      await tx.run(
        'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
        [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, 'peer-left', JSON.stringify({ userId: req.user!.uid }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
      );
      return true;
    });
    if (!left) {
      res.status(403).json({ error: 'Join the classroom before leaving it.' });
      return;
    }
    res.json({ left: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to leave classroom.' });
  }
});

/** Close an SFU room after the LMS has durably ended its class. */
export async function deleteLiveKitRoom(input: {
  liveKitUrl: string;
  apiKey: string;
  apiSecret: string;
  roomName: string;
}) {
  const serviceUrl = input.liveKitUrl.replace(/^wss:/i, 'https:').replace(/\/$/, '');
  const adminToken = createLiveKitRoomAdminToken({
    apiKey: input.apiKey,
    apiSecret: input.apiSecret,
    roomName: input.roomName,
  });
  const response = await fetch(`${serviceUrl}/twirp/livekit.RoomService/DeleteRoom`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ room: input.roomName }),
    signal: AbortSignal.timeout(8000),
  });
  // Deleting an already-absent room is an idempotent success.
  if (response.status === 404) return true;
  if (!response.ok) {
    throw new Error(`LiveKit DeleteRoom request failed (HTTP ${response.status}).`);
  }
  return true;
}

liveClassroomRouter.post('/:classId/end', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const access = await getClassAccess(req.params.classId, req);
    if ('error' in access) {
      res.status(access.error === 'not_found' ? 404 : 403).json({ error: 'Classroom access denied.' });
      return;
    }
    if (!access.staff) {
      res.status(403).json({ error: 'Only the assigned teacher or admin can end this classroom.' });
      return;
    }
    const now = new Date().toISOString();
    const db = getDb();
    await db.transaction(async (tx) => {
      // Persist the terminal event and deactivate the room atomically. If either
      // write fails, clients must not be told that a still-live class has ended.
      await tx.run(
        'INSERT INTO live_classroom_signals (uid, live_class_id, from_user_id, to_user_id, signal_type, payload_json, created_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)',
        [`lcs-${crypto.randomUUID()}`, req.params.classId, req.user!.uid, 'class-ended', JSON.stringify({ endedBy: req.user!.uid, endedAt: now }), now, new Date(Date.now() + 10 * 60 * 1000).toISOString()]
      );
      await tx.run("UPDATE live_classes SET active = 0 WHERE id = ?", [req.params.classId]);
      // Release student room claims while keeping membership pollable for class-ended.
      await tx.run('DELETE FROM live_classroom_student_locks WHERE live_class_id = ?', [req.params.classId]);
    });
    // Stop issuing tokens immediately (the class is inactive above), then close
    // the SFU room so connected participants are removed instead of waiting for
    // the room's empty-timeout. LMS class ending remains successful if the SFU
    // is temporarily unavailable; expose the cleanup result for Admin diagnostics.
    let mediaRoomClosed: boolean | undefined;
    if (String(access.liveClass.class_mode || '') === 'livekit') {
      const liveKitUrl = String(process.env.LIVEKIT_URL || '').trim();
      const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
      const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
      if (/^wss:\/\//i.test(liveKitUrl) && apiKey && apiSecret.length >= 32) {
        try {
          mediaRoomClosed = await deleteLiveKitRoom({
            liveKitUrl,
            apiKey,
            apiSecret,
            roomName: `aec-${req.params.classId}`,
          });
        } catch {
          mediaRoomClosed = false;
        }
      } else {
        mediaRoomClosed = false;
      }
    }
    // Keep members pollable so legacy clients can receive class-ended.
    res.json({ classId: req.params.classId, status: 'ended', endedAt: now, ...(mediaRoomClosed === undefined ? {} : { mediaRoomClosed }) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to end classroom.' });
  }
});
