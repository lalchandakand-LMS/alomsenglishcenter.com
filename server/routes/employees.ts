import { Router, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { hashSecret, mapDbUserToProfile, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';

export const employeeAdminRouter = Router();
export const employeePortalRouter = Router();

export const EMPLOYEE_PERMISSION_KEYS = [
  'students.read', 'students.manage',
  'admissions.read', 'admissions.review', 'payments.read', 'payments.verify', 'attendance.read', 'attendance.manage',
  'courses.read', 'courses.manage', 'live_classes.read', 'live_classes.manage', 'reports.read', 'branches.read', 'certificates.read', 'payments.export', 'seo.manage', 'marketing.promote', 'hr.directory.read', 'support.tickets.manage',
] as const;
export type EmployeePermission = typeof EMPLOYEE_PERMISSION_KEYS[number];

function validPermissionList(value: unknown): value is EmployeePermission[] {
  return Array.isArray(value) && value.every((item) =>
    typeof item === 'string' && (EMPLOYEE_PERMISSION_KEYS as readonly string[]).includes(item)
  ) && new Set(value).size === value.length;
}

async function getActiveEmployeeBranch(req: AuthenticatedRequest): Promise<string | null> {
  const branchId = String(req.user?.branchId || '');
  if (!branchId) return null;
  const branch = await getDb().get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [branchId]);
  return branch ? branchId : null;
}

async function loadEmployee(uid: string) {
  const db = getDb();
  const row = await db.get<Record<string, unknown>>(
    "SELECT u.*, ep.job_title FROM users u INNER JOIN employee_profiles ep ON ep.user_uid = u.uid WHERE u.uid = ? AND u.role = 'employee'",
    [uid]
  );
  if (!row) return null;
  const permissions = await db.all<{ permission_key: string }>(
    'SELECT permission_key FROM employee_permissions WHERE user_uid = ? ORDER BY permission_key',
    [uid]
  );
  return { user: mapDbUserToProfile(row), jobTitle: String(row.job_title), permissions: permissions.map((item) => item.permission_key as EmployeePermission) };
}

export function requireEmployeePermission(permission: EmployeePermission) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user || req.user.role !== 'employee') {
      res.status(403).json({ error: 'Employee access required.' });
      return;
    }
    try {
      const impliedReadPermission: Partial<Record<EmployeePermission, EmployeePermission>> = {
        'students.read': 'students.manage',
        'admissions.read': 'admissions.review',
        'payments.read': 'payments.verify',
        'attendance.read': 'attendance.manage',
        'courses.read': 'courses.manage',
        'live_classes.read': 'live_classes.manage',
      };
      const impliedPermission = impliedReadPermission[permission];
      const row = await getDb().get<{ permission_key: string }>(
        impliedPermission
          ? 'SELECT permission_key FROM employee_permissions WHERE user_uid = ? AND permission_key IN (?, ?) LIMIT 1'
          : 'SELECT permission_key FROM employee_permissions WHERE user_uid = ? AND permission_key = ?',
        impliedPermission ? [req.user.uid, permission, impliedPermission] : [req.user.uid, permission]
      );
      if (!row) {
        res.status(403).json({ error: 'This employee account does not have the required permission.' });
        return;
      }
      next();
    } catch {
      res.status(500).json({ error: 'Unable to verify employee permission.' });
    }
  };
}

employeeAdminRouter.use(requireRole('admin'));
employeeAdminRouter.use(requireAdminPin);

employeeAdminRouter.get('/audit', async (_req: AuthenticatedRequest, res) => {
  try {
    const rows = await getDb().all<{
      actor_email: string; actor_role: string; action_type: string; summary: string; created_at: string;
    }>(
      "SELECT actor_email, actor_role, action_type, summary, created_at FROM activity_logs WHERE action_type LIKE 'employee%' OR actor_role = 'employee' ORDER BY created_at DESC LIMIT 100"
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ events: rows.map((row) => ({
      actorEmail: String(row.actor_email || ''),
      actorRole: String(row.actor_role || ''),
      actionType: String(row.action_type || ''),
      summary: String(row.summary || '').slice(0, 500),
      createdAt: String(row.created_at || ''),
    })) });
  } catch {
    res.status(500).json({ error: 'Employee activity history could not be loaded.' });
  }
});

employeeAdminRouter.get('/', async (_req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      "SELECT u.*, ep.job_title FROM users u INNER JOIN employee_profiles ep ON ep.user_uid = u.uid WHERE u.role = 'employee' ORDER BY u.created_at DESC, u.uid DESC"
    );
    const employees = await Promise.all(rows.map(async (row) => {
      const permissions = await db.all<{ permission_key: string }>(
        'SELECT permission_key FROM employee_permissions WHERE user_uid = ? ORDER BY permission_key',
        [String(row.uid)]
      );
      return {
        user: mapDbUserToProfile(row),
        jobTitle: String(row.job_title),
        permissions: permissions.map((item) => item.permission_key),
      };
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ employees, availablePermissions: EMPLOYEE_PERMISSION_KEYS });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load employee accounts.' });
  }
});

employeeAdminRouter.post('/', async (req: AuthenticatedRequest, res) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : '';
    const permissions = body.permissions;
    if (displayName.length < 2 || displayName.length > 100 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191 ||
        password.length < 8 || password.length > 128 ||
        jobTitle.length < 2 || jobTitle.length > 100 ||
        !branchId || !validPermissionList(permissions)) {
      res.status(400).json({ error: 'Provide a valid name, email, password, job title, branch and permission list.' });
      return;
    }
    const db = getDb();
    const branch = await db.get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [branchId]);
    if (!branch) { res.status(400).json({ error: 'Select an active branch for this employee.' }); return; }
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) { res.status(409).json({ error: 'An account with this email already exists.' }); return; }
    const normalizedPhone = phone.replace(/[\s()+-]/g, '');
    if (phone && !/^\d{8,15}$/.test(normalizedPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' }); return;
    }
    if (normalizedPhone) {
      const duplicate = await db.get<{ uid: string }>(
        "SELECT uid FROM users WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? LIMIT 1",
        [normalizedPhone]
      );
      if (duplicate) { res.status(409).json({ error: 'This mobile number is already linked to another account.' }); return; }
    }
    const uid = 'emp-' + crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashSecret(password);
    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, email, passwordHash, displayName, phone, 'employee', branchId, now]
      );
      await tx.run(
        'INSERT INTO employee_profiles (user_uid, job_title, created_by, updated_at) VALUES (?, ?, ?, ?)',
        [uid, jobTitle, req.user!.uid, now]
      );
      for (const permission of permissions) {
        await tx.run(
          'INSERT INTO employee_permissions (id, user_uid, permission_key, created_at) VALUES (?, ?, ?, ?)',
          [crypto.randomUUID(), uid, permission, now]
        );
      }
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'admin', 'employee_created', 'Created employee ' + uid + ' (' + jobTitle + ') for branch ' + branchId + ' with ' + permissions.length + ' explicit permissions.', now]
      );
    });
    const employee = await loadEmployee(uid);
    if (!employee) { res.status(500).json({ error: 'Employee was created but could not be loaded.' }); return; }
    res.status(201).json(employee);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create employee account.' });
  }
});

employeeAdminRouter.patch('/:uid', async (req: AuthenticatedRequest, res) => {
  try {
    const uid = String(req.params.uid || '').trim();
    if (!uid || uid === req.user!.uid) {
      res.status(400).json({ error: 'The Admin account cannot be managed as an employee.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      const target = await tx.get<Record<string, unknown>>(
        "SELECT u.*, ep.job_title FROM users u INNER JOIN employee_profiles ep ON ep.user_uid = u.uid WHERE u.uid = ? AND u.role = 'employee'",
        [uid]
      );
      if (!target) return { status: 404, error: 'Employee account not found.' };
      const jobTitle = body.jobTitle === undefined ? String(target.job_title) : String(body.jobTitle).trim();
      const branchId = body.branchId === undefined ? String(target.branch_id || '') : String(body.branchId).trim();
      const active = body.active === undefined ? Number(target.active ?? 1) : body.active === true ? 1 : body.active === false ? 0 : -1;
      const permissions: EmployeePermission[] | null = body.permissions === undefined
        ? null
        : validPermissionList(body.permissions) ? body.permissions : [];
      if (jobTitle.length < 2 || jobTitle.length > 100 || !branchId || active < 0 ||
          (body.permissions !== undefined && !validPermissionList(body.permissions))) {
        return { status: 400, error: 'Invalid job title, branch, active status or permissions.' };
      }
      const branch = await tx.get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [branchId]);
      if (!branch) return { status: 400, error: 'Select an active branch for this employee.' };
      const displayName = body.displayName === undefined ? String(target.display_name) : String(body.displayName).trim();
      const phone = body.phone === undefined ? String(target.phone || '') : String(body.phone).trim();
      if (displayName.length < 2 || displayName.length > 100) return { status: 400, error: 'Enter a valid employee name.' };
      const normalizedPhone = phone.replace(/[\s()+-]/g, '');
      if (phone && !/^\d{8,15}$/.test(normalizedPhone)) return { status: 400, error: 'Enter a valid mobile number.' };
      if (normalizedPhone) {
        const duplicate = await tx.get<{ uid: string }>(
          "SELECT uid FROM users WHERE uid <> ? AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? LIMIT 1",
          [uid, normalizedPhone]
        );
        if (duplicate) return { status: 409, error: 'This mobile number is already linked to another account.' };
      }
      const now = new Date().toISOString();
      await tx.run(
        'UPDATE users SET display_name = ?, phone = ?, branch_id = ?, active = ?, session_version = session_version + 1 WHERE uid = ? AND role = ?',
        [displayName, phone, branchId, active, uid, 'employee']
      );
      await tx.run('UPDATE employee_profiles SET job_title = ?, updated_at = ? WHERE user_uid = ?', [jobTitle, now, uid]);
      if (permissions !== null) {
        await tx.run('DELETE FROM employee_permissions WHERE user_uid = ?', [uid]);
        for (const permission of permissions) {
          await tx.run(
            'INSERT INTO employee_permissions (id, user_uid, permission_key, created_at) VALUES (?, ?, ?, ?)',
            [crypto.randomUUID(), uid, permission, now]
          );
        }
      }
      await tx.run(
        'UPDATE user_sessions SET revoked_at = ?, revoked_by = ? WHERE user_uid = ? AND revoked_at IS NULL',
        [now, req.user!.email, uid]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'admin', 'employee_access_updated', 'Updated employee ' + uid + ': job title ' + jobTitle + ', branch ' + branchId + ', active ' + active + ', permissions ' + (permissions === null ? 'unchanged' : permissions.length) + '. Existing sessions revoked.', now]
      );
      return { status: 200, error: null };
    });
    if (outcome.status !== 200) { res.status(outcome.status).json({ error: outcome.error }); return; }
    const employee = await loadEmployee(uid);
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update employee account.' });
  }
});

employeePortalRouter.get('/employee/students', requireRole('employee'), requireEmployeePermission('students.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      "SELECT uid, email, display_name, phone, created_at FROM users WHERE role = 'student' AND branch_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 200",
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ students: rows.map((row) => ({ uid: String(row.uid), email: String(row.email), displayName: String(row.display_name), phone: String(row.phone || ''), createdAt: String(row.created_at) })) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch students.' });
  }
});

employeePortalRouter.post('/employee/students', requireRole('employee'), requireEmployeePermission('students.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const body = (req.body || {}) as { displayName?: unknown; email?: unknown; phone?: unknown; password?: unknown };
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const branchId = String(req.user!.branchId || '');
    if (displayName.length < 2 || displayName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191 || password.length < 8 || password.length > 128 || !branchId) {
      res.status(400).json({ error: 'Provide a valid student name, email, password and assigned employee branch.' }); return;
    }
    const db = getDb();
    const branch = await db.get<{ id: string }>('SELECT id FROM branches WHERE id = ? AND active = 1', [branchId]);
    if (!branch) { res.status(403).json({ error: 'The assigned branch is no longer active.' }); return; }
    const existing = await db.get<{ uid: string }>('SELECT uid FROM users WHERE email = ?', [email]);
    if (existing) { res.status(409).json({ error: 'An account with this email already exists.' }); return; }
    const normalizedPhone = phone.replace(/[\s()+-]/g, '');
    if (phone && !/^\d{8,15}$/.test(normalizedPhone)) { res.status(400).json({ error: 'Please enter a valid mobile number.' }); return; }
    if (normalizedPhone) {
      const duplicatePhone = await db.get<{ uid: string }>(
        "SELECT uid FROM users WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? LIMIT 1",
        [normalizedPhone]
      );
      if (duplicatePhone) { res.status(409).json({ error: 'This mobile number is already linked to another account.' }); return; }
    }
    const uid = 'usr-' + crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashSecret(password);
    await db.transaction(async (tx) => {
      await tx.run(
        'INSERT INTO users (id, uid, email, password_hash, display_name, phone, role, branch_id, active, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)',
        [uid, uid, email, passwordHash, displayName, phone, 'student', branchId, now]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'employee', 'employee_student_created', 'Employee ' + req.user!.uid + ' created student ' + uid + ' in assigned branch ' + branchId + '.', now]
      );
    });
    res.status(201).json({ student: { uid, email, displayName, phone, createdAt: now, branchId } });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create branch student.' });
  }
});

employeePortalRouter.patch('/employee/students/:studentUid', requireRole('employee'), requireEmployeePermission('students.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { displayName?: unknown; phone?: unknown };
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Student name must contain between 2 and 100 characters.' }); return;
    }
    const normalizedPhone = phone.replace(/[\s()+-]/g, '');
    if (phone && !/^\d{8,15}$/.test(normalizedPhone)) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' }); return;
    }
    const db = getDb();
    const student = await db.get<{ uid: string; email: string }>(
      "SELECT uid, email FROM users WHERE uid = ? AND role = 'student' AND branch_id = ? AND active = 1",
      [req.params.studentUid, branchId]
    );
    if (!student) { res.status(404).json({ error: 'Student was not found in your assigned branch.' }); return; }
    if (normalizedPhone) {
      const duplicatePhone = await db.get<{ uid: string }>(
        "SELECT uid FROM users WHERE uid <> ? AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', '') = ? LIMIT 1",
        [student.uid, normalizedPhone]
      );
      if (duplicatePhone) { res.status(409).json({ error: 'This mobile number is already linked to another account.' }); return; }
    }
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      await tx.run(
        "UPDATE users SET display_name = ?, phone = ? WHERE uid = ? AND role = 'student' AND branch_id = ? AND active = 1",
        [displayName, phone, student.uid, branchId]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'employee', 'employee_student_updated', 'Employee ' + req.user!.uid + ' updated student ' + student.uid + ' in assigned branch ' + branchId + '.', now]
      );
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ student: { uid: student.uid, email: student.email, displayName, phone } });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update branch student.' });
  }
});

employeePortalRouter.patch('/employee/admissions/:applicationId/review', requireRole('employee'), requireEmployeePermission('admissions.review'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { status?: unknown; reviewNote?: unknown };
    if (body.status !== 'pending' && body.status !== 'rejected') {
      res.status(400).json({ error: 'Employees may return an application to pending or mark it rejected. Approval remains Admin-only.' }); return;
    }
    const reviewStatus = body.status as 'pending' | 'rejected';
    const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim() : '';
    if (reviewNote.length > 2000) { res.status(400).json({ error: 'Review note is too long.' }); return; }
    const db = getDb();
    const now = new Date().toISOString();
    const result = await db.transaction(async (tx) => {
      const application = await tx.get<{ id: string; applicant_name: string; status: string; enrollment_id: string | null }>(
        'SELECT id, applicant_name, status, enrollment_id FROM admission_applications WHERE id = ? AND branch_id = ?',
        [req.params.applicationId, branchId]
      );
      if (!application) return { status: 404, error: 'Admission application not found in your branch.' };
      if (application.status === 'approved' || String(application.enrollment_id || '').trim()) {
        return { status: 409, error: 'Approved or enrolled applications can only be changed by Admin.' };
      }
      await tx.run(
        "UPDATE admission_applications SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ? AND branch_id = ? AND status <> 'approved' AND COALESCE(enrollment_id, '') = ''",
        [reviewStatus, reviewNote, req.user!.email, now, now, req.params.applicationId, branchId]
      );
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', 'employee_admission_reviewed', `Employee ${req.user!.email} marked admission ${req.params.applicationId} as ${reviewStatus}`, now]
      );
      return { status: 200, error: null };
    });
    if (result.status !== 200) { res.status(result.status).json({ error: result.error }); return; }
    res.json({ id: req.params.applicationId, status: reviewStatus, reviewedAt: now });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to review admission application.' }); }
});

employeePortalRouter.patch('/employee/payments/:paymentId/verify', requireRole('employee'), requireEmployeePermission('payments.verify'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { status?: unknown; note?: unknown };
    if (body.status !== 'verified' && body.status !== 'rejected') { res.status(400).json({ error: 'Status must be verified or rejected.' }); return; }
    const paymentStatus = body.status as 'verified' | 'rejected';
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 1000) { res.status(400).json({ error: 'Payment note must be 1000 characters or fewer.' }); return; }
    const db = getDb();
    const txRow = await db.get<Record<string, unknown>>('SELECT * FROM payment_transactions WHERE id = ? AND branch_id = ?', [req.params.paymentId, branchId]);
    if (!txRow) { res.status(404).json({ error: 'Payment transaction not found in your branch.' }); return; }
    if (String(txRow.status) !== 'pending') { res.status(409).json({ error: 'Only pending payments can be verified or rejected by employees.' }); return; }
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const changed = await tx.run(
        "UPDATE payment_transactions SET status = ?, verification_note = ?, verified_at = ? WHERE id = ? AND branch_id = ? AND status = 'pending'",
        [paymentStatus, note || (paymentStatus === 'verified' ? 'Verified by employee' : 'Rejected by employee'), now, req.params.paymentId, branchId]
      );
      if (changed.changes !== 1) throw new Error('Payment status changed. Refresh and try again.');
      if (paymentStatus === 'verified') {
        const enrollment = await tx.get<{ id: string; status: string }>(
          'SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?',
          [String(txRow.user_id), String(txRow.course_id)]
        );
        if (enrollment) {
          if (enrollment.status !== 'active' && enrollment.status !== 'completed') {
            await tx.run("UPDATE enrollments SET status = 'active' WHERE id = ?", [enrollment.id]);
            await tx.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [String(txRow.course_id)]);
          }
        } else {
          await tx.run(
            `INSERT INTO enrollments (id, user_id, course_id, enrolled_at, completed_lesson_ids_json, quiz_scores_json, progress_percent, payment_method, transaction_id, amount_paid_bdt, coupon_code, status)
             VALUES (?, ?, ?, ?, '[]', '{}', 0, ?, ?, ?, ?, 'active')`,
            [`enr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, String(txRow.user_id), String(txRow.course_id), now, String(txRow.gateway), String(txRow.tx_id), Number(txRow.amount_bdt), String(txRow.coupon_code || '')]
          );
          await tx.run('UPDATE courses SET enrolled_count = enrolled_count + 1 WHERE id = ?', [String(txRow.course_id)]);
        }
      } else {
        const suspended = await tx.run(
          "UPDATE enrollments SET status = 'suspended' WHERE user_id = ? AND course_id = ? AND transaction_id = ? AND status IN ('active', 'completed')",
          [String(txRow.user_id), String(txRow.course_id), String(txRow.tx_id)]
        );
        if (suspended.changes > 0) await tx.run(
          'UPDATE courses SET enrolled_count = CASE WHEN enrolled_count > 0 THEN enrolled_count - 1 ELSE 0 END WHERE id = ?',
          [String(txRow.course_id)]
        );
        const reservation = await tx.get<{ id: string }>(
          "SELECT id FROM inventory_movements WHERE reference_id = ? AND movement_type = 'sale_out'",
          [req.params.paymentId]
        );
        if (reservation) {
          await tx.run('UPDATE courses SET stock_quantity = COALESCE(stock_quantity, 0) + 1 WHERE id = ?', [String(txRow.course_id)]);
          await tx.run("UPDATE inventory_movements SET movement_type = 'sale_return', note = 'Returned after employee payment rejection' WHERE id = ?", [reservation.id]);
        }
      }
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', `employee_payment_${body.status}`, `Employee ${req.user!.email} marked payment ${String(txRow.tx_id)} as ${paymentStatus}`, now]
      );
    });
    res.json({ id: req.params.paymentId, status: paymentStatus, verifiedAt: now });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to verify payment.' }); }
});

employeePortalRouter.patch('/employee/attendance/:attendanceId', requireRole('employee'), requireEmployeePermission('attendance.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { sessionDate?: unknown; mode?: unknown; status?: unknown };
    const sessionDate = typeof body.sessionDate === 'string' ? body.sessionDate : '';
    const parsedDate = new Date(sessionDate + 'T00:00:00.000Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== sessionDate ||
        !['online', 'offline', 'hybrid'].includes(String(body.mode)) || !['present', 'late', 'absent', 'excused'].includes(String(body.status))) {
      res.status(400).json({ error: 'Valid session date, mode and attendance status are required.' }); return;
    }
    const attendanceMode = body.mode as 'online' | 'offline' | 'hybrid';
    const attendanceStatus = body.status as 'present' | 'late' | 'absent' | 'excused';
    const db = getDb();
    const existing = await db.get<{ id: string; student_id: string | null; course_id: string | null; course_title: string }>(
      'SELECT id, student_id, course_id, course_title FROM attendance_records WHERE id = ? AND branch_id = ?',
      [req.params.attendanceId, branchId]
    );
    if (!existing) { res.status(404).json({ error: 'Attendance record not found in your branch.' }); return; }
    const resolvedCourse = existing.course_id
      ? null
      : await db.get<{ id: string }>('SELECT id FROM courses WHERE title = ? ORDER BY created_at DESC LIMIT 1', [existing.course_title]);
    const courseKey = String(existing.course_id || resolvedCourse?.id || existing.course_title || '').trim();
    const studentId = String(existing.student_id || '').trim();
    const now = new Date().toISOString();
    const updated = await db.transaction(async (tx) => {
      if (studentId && courseKey) {
        const conflict = await tx.get<{ record_id: string }>(
          'SELECT record_id FROM attendance_dedup_keys WHERE student_id = ? AND course_key = ? AND session_date = ? AND mode = ? AND record_id <> ? LIMIT 1',
          [studentId, courseKey, sessionDate, attendanceMode, req.params.attendanceId]
        );
        if (conflict) throw new Error('ATTENDANCE_DEDUP_CONFLICT');
        await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
        try {
          await tx.run(
            'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
            [studentId, courseKey, sessionDate, attendanceMode, req.params.attendanceId]
          );
        } catch {
          throw new Error('ATTENDANCE_DEDUP_CONFLICT');
        }
      } else {
        await tx.run('DELETE FROM attendance_dedup_keys WHERE record_id = ?', [req.params.attendanceId]);
      }
      const result = await tx.run(
        'UPDATE attendance_records SET session_date = ?, mode = ?, status = ? WHERE id = ? AND branch_id = ?',
        [sessionDate, attendanceMode, attendanceStatus, req.params.attendanceId, branchId]
      );
      if (result.changes !== 1) throw new Error('ATTENDANCE_RECORD_NOT_FOUND');
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', 'employee_attendance_corrected', `Employee ${req.user!.email} corrected attendance ${req.params.attendanceId}`, now]
      );
      return true;
    });
    if (!updated) { res.status(404).json({ error: 'Attendance record not found in your branch.' }); return; }
    res.json({ id: req.params.attendanceId, sessionDate, mode: attendanceMode, status: attendanceStatus });
  } catch (error) {
    if (error instanceof Error && error.message === 'ATTENDANCE_DEDUP_CONFLICT') {
      res.status(409).json({ error: 'Another attendance record already exists for this student, course, date and mode.' }); return;
    }
    if (error instanceof Error && error.message === 'ATTENDANCE_RECORD_NOT_FOUND') {
      res.status(404).json({ error: 'Attendance record is no longer available in your assigned branch.' }); return;
    }
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update attendance.' });
  }
});

employeePortalRouter.get('/employee/admissions', requireRole('employee'), requireEmployeePermission('admissions.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      'SELECT id, applicant_name, phone, email, course_id, status, created_at FROM admission_applications WHERE branch_id = ? ORDER BY created_at DESC LIMIT 100',
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ applications: rows.map((row) => ({ id: String(row.id), applicantName: String(row.applicant_name), phone: String(row.phone), email: String(row.email || ''), courseId: String(row.course_id || ''), status: String(row.status), createdAt: String(row.created_at) })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch admissions.' }); }
});

employeePortalRouter.get('/employee/payments/export.csv', requireRole('employee'), requireEmployeePermission('payments.export'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const db = getDb();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT tx_id, student_name, course_title, amount_bdt, status, created_at FROM payment_transactions WHERE branch_id = ? ORDER BY created_at DESC',
      [branchId]
    );
    const csvCell = (value: unknown) => {
      let cell = String(value ?? '');
      if (/^\s*[=+\-@]/.test(cell)) cell = "'" + cell;
      return '"' + cell.replace(/"/g, '""') + '"';
    };
    const csv = [
      ['Transaction ID', 'Student', 'Course', 'Amount (BDT)', 'Status', 'Created At'],
      ...rows.map((row) => [row.tx_id, row.student_name, row.course_title, row.amount_bdt, row.status, row.created_at]),
    ].map((line) => line.map(csvCell).join(',')).join('\r\n');
    await db.run(
      'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), req.user!.email, 'employee', 'employee_payments_exported', 'Employee ' + req.user!.uid + ' exported ' + rows.length + ' payment records for assigned branch ' + branchId + '.', new Date().toISOString()]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="aec-branch-payment-history.csv"');
    res.send('\uFEFF' + csv);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to export branch payments.' });
  }
});

employeePortalRouter.get('/employee/payments', requireRole('employee'), requireEmployeePermission('payments.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      'SELECT id, tx_id, student_name, course_title, amount_bdt, status, created_at FROM payment_transactions WHERE branch_id = ? ORDER BY created_at DESC LIMIT 100',
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ payments: rows.map((row) => ({ id: String(row.id), transactionId: String(row.tx_id), studentName: String(row.student_name), courseTitle: String(row.course_title), amountBdt: Number(row.amount_bdt || 0), status: String(row.status), createdAt: String(row.created_at) })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch payments.' }); }
});

employeePortalRouter.get('/employee/attendance/options', requireRole('employee'), requireEmployeePermission('attendance.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const db = getDb();
    const parsePositive = (value: unknown, fallback: number, max: number) => {
      const parsed = Number.parseInt(String(value ?? ''), 10);
      return Number.isFinite(parsed) ? Math.max(1, Math.min(max, parsed)) : fallback;
    };
    const page = parsePositive(req.query.page, 1, 100000);
    const limit = parsePositive(req.query.limit, 50, 100);
    const offset = (page - 1) * limit;
    const search = String(req.query.search || '').trim().slice(0, 120);
    const searchClause = search
      ? " AND (LOWER(u.display_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR COALESCE(u.phone, '') LIKE ?)"
      : '';
    const searchPattern = '%' + search + '%';
    const params: Array<string | number> = [branchId, branchId];
    if (search) params.push(searchPattern, searchPattern, searchPattern);
    const [students, count] = await Promise.all([
      db.all<{ uid: string; email: string; display_name: string; phone: string }>(
        `SELECT u.uid, u.email, u.display_name, COALESCE(u.phone, '') AS phone
         FROM users u
         WHERE u.role = 'student' AND u.active = 1 AND u.branch_id = ?
           AND EXISTS (
             SELECT 1 FROM enrollments e
             INNER JOIN courses c ON c.id = e.course_id
             WHERE e.user_id = u.uid AND e.status IN ('active', 'completed') AND c.trashed = 0
               AND (c.branch_id = ? OR COALESCE(c.branch_id, '') = '')
           )${searchClause}
         ORDER BY LOWER(u.display_name) ASC, LOWER(u.email) ASC, u.uid ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
      db.get<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM users u
         WHERE u.role = 'student' AND u.active = 1 AND u.branch_id = ?
           AND EXISTS (
             SELECT 1 FROM enrollments e
             INNER JOIN courses c ON c.id = e.course_id
             WHERE e.user_id = u.uid AND e.status IN ('active', 'completed') AND c.trashed = 0
               AND (c.branch_id = ? OR COALESCE(c.branch_id, '') = '')
           )${searchClause}`,
        params
      ),
    ]);
    const studentIds = students.map((student) => String(student.uid));
    const enrollmentRows = studentIds.length
      ? await db.all<{ user_id: string; course_id: string; title: string }>(
          `SELECT e.user_id, c.id AS course_id, c.title
           FROM enrollments e
           INNER JOIN courses c ON c.id = e.course_id
           WHERE e.user_id IN (${studentIds.map(() => '?').join(', ')})
             AND e.status IN ('active', 'completed') AND c.trashed = 0
             AND (c.branch_id = ? OR COALESCE(c.branch_id, '') = '')
           ORDER BY c.title ASC`,
          [...studentIds, branchId]
        )
      : [];
    const coursesByStudent = new Map<string, Array<{ id: string; title: string }>>();
    for (const row of enrollmentRows) {
      const key = String(row.user_id);
      const courses = coursesByStudent.get(key) || [];
      if (!courses.some((course) => course.id === String(row.course_id))) courses.push({ id: String(row.course_id), title: String(row.title) });
      coursesByStudent.set(key, courses);
    }
    const total = Number(count?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      students: students.map((student) => ({
        uid: String(student.uid),
        email: String(student.email),
        displayName: String(student.display_name || ''),
        phone: String(student.phone || ''),
        courses: coursesByStudent.get(String(student.uid)) || [],
      })),
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
      truncated: page < totalPages,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load attendance roster options.' });
  }
});

employeePortalRouter.post('/employee/attendance', requireRole('employee'), requireEmployeePermission('attendance.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { studentEmail?: unknown; courseTitle?: unknown; sessionDate?: unknown; mode?: unknown; status?: unknown };
    const studentEmail = typeof body.studentEmail === 'string' ? body.studentEmail.trim().toLowerCase() : '';
    const courseTitle = typeof body.courseTitle === 'string' ? body.courseTitle.trim() : '';
    const sessionDate = typeof body.sessionDate === 'string' ? body.sessionDate : '';
    const parsedDate = new Date(sessionDate + 'T00:00:00.000Z');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail) || studentEmail.length > 191 ||
        courseTitle.length < 1 || courseTitle.length > 191 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== sessionDate ||
        !['online', 'offline', 'hybrid'].includes(String(body.mode)) || !['present', 'late', 'absent', 'excused'].includes(String(body.status))) {
      res.status(400).json({ error: 'Provide a valid student email, course, date, mode and attendance status.' }); return;
    }
    const db = getDb();
    const student = await db.get<{ uid: string; email: string; display_name: string; branch_id: string }>(
      "SELECT uid, email, display_name, branch_id FROM users WHERE LOWER(email) = ? AND role = 'student' AND active = 1 LIMIT 1",
      [studentEmail]
    );
    if (!student) { res.status(404).json({ error: 'No active registered student was found for that email.' }); return; }
    if (String(student.branch_id || '') !== branchId) {
      res.status(403).json({ error: 'You can only record attendance for students in your assigned branch.' }); return;
    }
    const course = await db.get<{ id: string; title: string; branch_id: string }>(
      "SELECT id, title, branch_id FROM courses WHERE LOWER(title) = LOWER(?) AND trashed = 0 AND (branch_id = ? OR COALESCE(branch_id, '') = '') LIMIT 1",
      [courseTitle, branchId]
    );
    if (!course) { res.status(404).json({ error: 'Select a course assigned to your branch.' }); return; }
    const enrollment = await db.get<{ id: string }>(
      "SELECT id FROM enrollments WHERE user_id = ? AND course_id = ? AND status IN ('active', 'completed') LIMIT 1",
      [student.uid, course.id]
    );
    if (!enrollment) { res.status(403).json({ error: 'The student does not have an active enrollment in this course.' }); return; }
    const mode = body.mode as 'online' | 'offline' | 'hybrid';
    const status = body.status as 'present' | 'late' | 'absent' | 'excused';
    const branch = await db.get<{ name_en: string }>('SELECT name_en FROM branches WHERE id = ?', [branchId]);
    const branchName = branch?.name_en || branchId;
    const now = new Date().toISOString();
    const proposedId = 'att-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');
    const saved = await db.transaction(async (tx) => {
      const existingKey = await tx.get<{ record_id: string; branch_id: string | null }>(
        'SELECT k.record_id, ar.branch_id FROM attendance_dedup_keys k INNER JOIN attendance_records ar ON ar.id = k.record_id WHERE k.student_id = ? AND k.course_key = ? AND k.session_date = ? AND k.mode = ?',
        [student.uid, course.id, sessionDate, mode]
      );
      if (existingKey) {
        if (String(existingKey.branch_id || '') !== branchId) {
          throw new Error('ATTENDANCE_BRANCH_SCOPE_CONFLICT');
        }
        const updated = await tx.run(
          'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ? AND branch_id = ?',
          [student.display_name, student.email, branchName, course.id, course.title, status, req.user!.email, now, existingKey.record_id, branchId]
        );
        if (updated.changes !== 1) throw new Error('ATTENDANCE_BRANCH_SCOPE_CONFLICT');
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', 'employee_attendance_recorded', `Employee ${req.user!.email} updated attendance record ${existingKey.record_id} for ${student.email} in ${course.title}`, now]
        );
        return { id: existingKey.record_id, updated: true };
      }
      const legacy = await tx.get<{ id: string }>(
        'SELECT id FROM attendance_records WHERE student_id = ? AND course_title = ? AND session_date = ? AND mode = ? AND branch_id = ? ORDER BY created_at DESC LIMIT 1',
        [student.uid, course.title, sessionDate, mode, branchId]
      );
      const id = legacy?.id || proposedId;
      if (legacy) {
        await tx.run(
          'UPDATE attendance_records SET student_name = ?, student_email = ?, branch_name = ?, course_id = ?, course_title = ?, status = ?, recorded_by = ?, created_at = ? WHERE id = ? AND branch_id = ?',
          [student.display_name, student.email, branchName, course.id, course.title, status, req.user!.email, now, id, branchId]
        );
      } else {
        await tx.run(
          'INSERT INTO attendance_records (id, student_id, student_name, student_email, branch_id, branch_name, course_id, course_title, session_date, mode, status, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [id, student.uid, student.display_name, student.email, branchId, branchName, course.id, course.title, sessionDate, mode, status, req.user!.email, now]
        );
      }
      try {
        await tx.run(
          'INSERT INTO attendance_dedup_keys (student_id, course_key, session_date, mode, record_id) VALUES (?, ?, ?, ?, ?)',
          [student.uid, course.id, sessionDate, mode, id]
        );
      } catch (error) {
        const raced = await tx.get<{ record_id: string; branch_id: string | null }>(
          'SELECT k.record_id, ar.branch_id FROM attendance_dedup_keys k INNER JOIN attendance_records ar ON ar.id = k.record_id WHERE k.student_id = ? AND k.course_key = ? AND k.session_date = ? AND k.mode = ?',
          [student.uid, course.id, sessionDate, mode]
        );
        if (!raced) throw error;
        if (String(raced.branch_id || '') !== branchId) throw new Error('ATTENDANCE_BRANCH_SCOPE_CONFLICT');
        const racedUpdate = await tx.run(
          'UPDATE attendance_records SET status = ?, recorded_by = ?, created_at = ? WHERE id = ? AND branch_id = ?',
          [status, req.user!.email, now, raced.record_id, branchId]
        );
        if (racedUpdate.changes !== 1) throw new Error('ATTENDANCE_BRANCH_SCOPE_CONFLICT');
        await tx.run(
          'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', 'employee_attendance_recorded', `Employee ${req.user!.email} updated attendance record ${raced.record_id} for ${student.email} in ${course.title}`, now]
        );
        return { id: raced.record_id, updated: true };
      }
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [`log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, req.user!.email, 'employee', 'employee_attendance_recorded', `Employee ${req.user!.email} recorded attendance record ${id} for ${student.email} in ${course.title}`, now]
      );
      return { id, updated: Boolean(legacy) };
    });
    res.status(200).json({ id: saved.id, studentName: student.display_name, courseTitle: course.title, sessionDate, mode, status, recorded: true, updated: saved.updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'ATTENDANCE_BRANCH_SCOPE_CONFLICT') {
      res.status(409).json({ error: 'An attendance record for this student and session already exists in another branch. Ask Admin to review the branch history.' });
      return;
    }
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create attendance record.' });
  }
});

employeePortalRouter.get('/employee/attendance', requireRole('employee'), requireEmployeePermission('attendance.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      'SELECT id, student_name, course_title, session_date, mode, status FROM attendance_records WHERE branch_id = ? ORDER BY session_date DESC, created_at DESC LIMIT 100',
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ attendance: rows.map((row) => ({ id: String(row.id), studentName: String(row.student_name), courseTitle: String(row.course_title), sessionDate: String(row.session_date), mode: String(row.mode), status: String(row.status) })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch attendance.' }); }
});

employeePortalRouter.get('/employee/courses', requireRole('employee'), requireEmployeePermission('courses.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      "SELECT id, title, category, level, price_bdt, published FROM courses WHERE (branch_id = ? OR COALESCE(branch_id, '') = '') AND trashed = 0 ORDER BY updated_at DESC LIMIT 100",
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ courses: rows.map((row) => ({ id: String(row.id), title: String(row.title), category: String(row.category), level: String(row.level), priceBdt: Number(row.price_bdt || 0), published: Number(row.published ?? 0) === 1 })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load courses.' }); }
});

employeePortalRouter.patch('/employee/courses/:courseId', requireRole('employee'), requireEmployeePermission('courses.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { title?: unknown; category?: unknown; level?: unknown; priceBdt?: unknown };
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const level = typeof body.level === 'string' ? body.level.trim() : '';
    const priceBdt = Number(body.priceBdt);
    if (title.length < 2 || title.length > 191 || category.length < 1 || category.length > 100 ||
        level.length < 1 || level.length > 80 || !Number.isInteger(priceBdt) || priceBdt < 0 || priceBdt > 10000000) {
      res.status(400).json({ error: 'Provide a valid course title, category, level and price.' }); return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const updated = await db.transaction(async (tx) => {
      const result = await tx.run(
        'UPDATE courses SET title = ?, category = ?, level = ?, price_bdt = ?, updated_at = ? WHERE id = ? AND branch_id = ? AND trashed = 0',
        [title, category, level, priceBdt, now, req.params.courseId, branchId]
      );
      if (result.changes !== 1) return false;
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'employee', 'employee_course_updated', 'Employee ' + req.user!.uid + ' updated course ' + req.params.courseId + ' in branch ' + branchId + '.', now]
      );
      return true;
    });
    if (!updated) { res.status(404).json({ error: 'Course not found in your assigned branch. Shared and other-branch courses cannot be edited.' }); return; }
    res.json({ id: req.params.courseId, title, category, level, priceBdt, updatedAt: now });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update branch course.' }); }
});

employeePortalRouter.get('/employee/live-classes', requireRole('employee'), requireEmployeePermission('live_classes.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      'SELECT id, title, instructor_name, scheduled_at_label, scheduled_iso, active FROM live_classes WHERE branch_id = ? ORDER BY scheduled_iso DESC LIMIT 100',
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ liveClasses: rows.map((row) => ({ id: String(row.id), title: String(row.title), instructorName: String(row.instructor_name), scheduledAt: String(row.scheduled_at_label), scheduledIso: String(row.scheduled_iso), active: Number(row.active ?? 0) === 1 })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch live classes.' }); }
});

employeePortalRouter.patch('/employee/live-classes/:classId', requireRole('employee'), requireEmployeePermission('live_classes.manage'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const body = (req.body || {}) as { title?: unknown; scheduledAtLabel?: unknown; scheduledIso?: unknown };
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const scheduledAtLabel = typeof body.scheduledAtLabel === 'string' ? body.scheduledAtLabel.trim() : '';
    const scheduledIso = typeof body.scheduledIso === 'string' ? body.scheduledIso.trim() : '';
    const parsedSchedule = new Date(scheduledIso);
    if (title.length < 2 || title.length > 191 || scheduledAtLabel.length < 2 || scheduledAtLabel.length > 120 ||
        !scheduledIso || Number.isNaN(parsedSchedule.getTime()) || parsedSchedule.toISOString() !== scheduledIso) {
      res.status(400).json({ error: 'Provide a valid class title and ISO schedule date/time.' }); return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const updated = await db.transaction(async (tx) => {
      const result = await tx.run(
        'UPDATE live_classes SET title = ?, scheduled_at_label = ?, scheduled_iso = ? WHERE id = ? AND branch_id = ? AND active = 0',
        [title, scheduledAtLabel, scheduledIso, req.params.classId, branchId]
      );
      if (result.changes !== 1) return false;
      await tx.run(
        'INSERT INTO activity_logs (id, actor_email, actor_role, action_type, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [crypto.randomUUID(), req.user!.email, 'employee', 'employee_live_class_updated', 'Employee ' + req.user!.uid + ' updated live class ' + req.params.classId + ' in branch ' + branchId + '.', now]
      );
      return true;
    });
    if (!updated) { res.status(404).json({ error: 'Live class is not editable: it may be active or outside your assigned branch.' }); return; }
    res.json({ id: req.params.classId, title, scheduledAt: scheduledAtLabel, scheduledIso });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to update branch live class.' }); }
});

employeePortalRouter.get('/employee/branch', requireRole('employee'), requireEmployeePermission('branches.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const branch = await getDb().get<Record<string, unknown>>(
      'SELECT id, name_bn, name_en, address_bn, address_en, city, phone FROM branches WHERE id = ? AND active = 1',
      [branchId]
    );
    if (!branch) { res.status(404).json({ error: 'Assigned branch not found.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ branch: { id: String(branch.id), nameBn: String(branch.name_bn), nameEn: String(branch.name_en), addressBn: String(branch.address_bn), addressEn: String(branch.address_en), city: String(branch.city || ''), phone: String(branch.phone || '') } });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch details.' }); }
});

employeePortalRouter.get('/employee/reports', requireRole('employee'), requireEmployeePermission('reports.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const db = getDb();
    const [students, admissions, pendingPayments, verifiedPayments, attendance, courses, liveClasses] = await Promise.all([
      db.get<{ total: number | string }>("SELECT COUNT(*) AS total FROM users WHERE role = 'student' AND branch_id = ? AND active = 1", [branchId]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM admission_applications WHERE branch_id = ?', [branchId]),
      db.get<{ total: number | string; amount: number | string }>("SELECT COUNT(*) AS total, COALESCE(SUM(amount_bdt), 0) AS amount FROM payment_transactions WHERE branch_id = ? AND status = 'pending'", [branchId]),
      db.get<{ total: number | string; amount: number | string }>("SELECT COUNT(*) AS total, COALESCE(SUM(amount_bdt), 0) AS amount FROM payment_transactions WHERE branch_id = ? AND status = 'verified'", [branchId]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM attendance_records WHERE branch_id = ?', [branchId]),
      db.get<{ total: number | string }>("SELECT COUNT(*) AS total FROM courses WHERE (branch_id = ? OR COALESCE(branch_id, '') = '') AND trashed = 0", [branchId]),
      db.get<{ total: number | string }>('SELECT COUNT(*) AS total FROM live_classes WHERE branch_id = ? AND active = 1', [branchId]),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ branchId, students: Number(students?.total || 0), admissions: Number(admissions?.total || 0), pendingPayments: Number(pendingPayments?.total || 0), pendingAmountBdt: Number(pendingPayments?.amount || 0), verifiedPayments: Number(verifiedPayments?.total || 0), verifiedAmountBdt: Number(verifiedPayments?.amount || 0), attendanceRecords: Number(attendance?.total || 0), courses: Number(courses?.total || 0), activeLiveClasses: Number(liveClasses?.total || 0) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch report.' }); }
});

employeePortalRouter.get('/employee/certificates', requireRole('employee'), requireEmployeePermission('certificates.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      "SELECT c.cert_id, c.student_name, c.course_title, c.score_percent, c.issued_at_label, c.revoked FROM certificates c INNER JOIN users u ON u.uid = c.user_id AND u.role = 'student' WHERE u.branch_id = ? ORDER BY c.id DESC LIMIT 100",
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ certificates: rows.map((row) => ({ certId: String(row.cert_id), studentName: String(row.student_name), courseTitle: String(row.course_title), scorePercent: Number(row.score_percent ?? 100), issuedAtLabel: String(row.issued_at_label), revoked: Number(row.revoked ?? 0) === 1 })) });
  } catch (error) { res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load branch certificates.' }); }
});

employeePortalRouter.get('/employee/hr/staff-directory', requireRole('employee'), requireEmployeePermission('hr.directory.read'), async (req: AuthenticatedRequest, res) => {
  try {
    const branchId = await getActiveEmployeeBranch(req);
    if (!branchId) { res.status(403).json({ error: 'Employee branch scope is missing or inactive.' }); return; }
    const rows = await getDb().all<Record<string, unknown>>(
      "SELECT u.uid, u.display_name, u.active, ep.job_title FROM users u INNER JOIN employee_profiles ep ON ep.user_uid = u.uid WHERE u.role = 'employee' AND u.branch_id = ? ORDER BY u.display_name ASC LIMIT 200",
      [branchId]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ staff: rows.map((row) => ({ uid: String(row.uid), displayName: String(row.display_name), jobTitle: String(row.job_title), active: Number(row.active ?? 0) === 1 })) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load the assigned-branch staff directory.' });
  }
});

employeePortalRouter.get('/employee/me', requireRole('employee'), async (req: AuthenticatedRequest, res) => {
  try {
    const employee = await loadEmployee(req.user!.uid);
    if (!employee) { res.status(403).json({ error: 'Employee profile is not configured.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to load employee profile.' });
  }
});
