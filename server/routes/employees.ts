import { Router, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db/adapter.js';
import { hashSecret, mapDbUserToProfile, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from './admin.js';

export const employeeAdminRouter = Router();
export const employeePortalRouter = Router();

export const EMPLOYEE_PERMISSION_KEYS = [
  'students.read', 'students.manage',
  'admissions.read', 'payments.read', 'attendance.read',
  'courses.read', 'live_classes.read', 'reports.read', 'branches.read',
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
      const row = await getDb().get<{ permission_key: string }>(
        permission === 'students.read'
          ? "SELECT permission_key FROM employee_permissions WHERE user_uid = ? AND permission_key IN (?, 'students.manage') LIMIT 1"
          : 'SELECT permission_key FROM employee_permissions WHERE user_uid = ? AND permission_key = ?',
        [req.user.uid, permission]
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
