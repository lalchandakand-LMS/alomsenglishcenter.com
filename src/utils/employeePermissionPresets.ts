export type EmployeePermissionPreset = {
  key: string;
  title: string;
  jobTitle: string;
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
    jobTitle: 'Manager',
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
    jobTitle: 'Teacher',
    permissions: ['courses.read', 'courses.manage', 'live_classes.read', 'live_classes.manage', 'attendance.read', 'attendance.manage'],
  },
  {
    key: 'branch-manager',
    title: 'Branch Manager',
    jobTitle: 'Branch Manager',
    permissions: ['students.read', 'students.manage', 'admissions.read', 'admissions.review', 'payments.read', 'payments.verify', 'attendance.read', 'attendance.manage', 'courses.read', 'live_classes.read', 'reports.read', 'branches.read', 'certificates.read'],
  },
  {
    key: 'admission-officer',
    title: 'Admission Officer',
    jobTitle: 'Admission Officer',
    permissions: ['students.read', 'admissions.read', 'admissions.review'],
  },
  {
    key: 'accountant',
    title: 'Accountant',
    jobTitle: 'Accountant',
    permissions: ['payments.read', 'payments.export', 'reports.read'],
  },
  {
    key: 'marketing-officer',
    title: 'Marketing Officer',
    jobTitle: 'Marketing Officer',
    permissions: ['courses.read', 'live_classes.read', 'seo.manage', 'marketing.promote'],
  },
  {
    key: 'hr-officer',
    title: 'HR Officer (branch staff directory)',
    jobTitle: 'HR Officer',
    permissions: ['hr.directory.read'],
  },
  {
    key: 'support-staff',
    title: 'Support Staff (no default access)',
    jobTitle: 'Support Staff',
    permissions: [],
  },
];
