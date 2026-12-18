export type EmployeePermissionPreset = {
  key: string;
  title: string;
  permissions: string[];
};

/**
 * Job-title presets are convenience starting points only. Server-side permission
 * checks remain authoritative, and custom job titles never grant access by name.
 */
export const EMPLOYEE_PERMISSION_PRESETS: EmployeePermissionPreset[] = [
  {
    key: 'manager',
    title: 'Manager (branch read-only)',
    permissions: [
      'students.read',
      'admissions.read',
      'payments.read',
      'attendance.read',
      'courses.read',
      'live_classes.read',
      'reports.read',
      'branches.read',
      'certificates.read',
    ],
  },
  {
    key: 'teacher',
    title: 'Teacher',
    permissions: ['courses.read', 'courses.manage', 'live_classes.read', 'live_classes.manage', 'attendance.read', 'attendance.manage'],
  },
  {
    key: 'branch-manager',
    title: 'Branch Manager',
    permissions: ['students.read', 'students.manage', 'admissions.read', 'admissions.review', 'payments.read', 'payments.verify', 'attendance.read', 'attendance.manage', 'courses.read', 'live_classes.read', 'reports.read', 'branches.read', 'certificates.read'],
  },
  {
    key: 'admission-officer',
    title: 'Admission Officer',
    permissions: ['students.read', 'admissions.read', 'admissions.review'],
  },
  {
    key: 'accountant',
    title: 'Accountant',
    permissions: ['payments.read', 'payments.export', 'reports.read'],
  },
  {
    key: 'marketing-officer',
    title: 'Marketing Officer',
    permissions: ['courses.read', 'live_classes.read', 'seo.manage', 'marketing.promote'],
  },
  {
    key: 'hr-officer',
    title: 'HR Officer (profile only)',
    permissions: [],
  },
  {
    key: 'support-staff',
    title: 'Support Staff (no default access)',
    permissions: [],
  },
];
