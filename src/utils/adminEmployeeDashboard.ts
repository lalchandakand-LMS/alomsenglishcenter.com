export interface AdminEmployeeRoleEntry {
  jobTitle?: string | null;
}

export interface AdminEmployeeRoleCount {
  role: string;
  count: number;
}

/**
 * Count every employee job title for the Admin dashboard.
 * Empty titles are grouped under "Other" so totals remain reconcilable.
 */
export function getAdminEmployeeRoleCounts(
  employees: AdminEmployeeRoleEntry[],
): AdminEmployeeRoleCount[] {
  const counts = new Map<string, number>();
  for (const employee of employees) {
    const role = employee.jobTitle?.trim() || 'Other';
    counts.set(role, (counts.get(role) || 0) + 1);
  }

  return [...counts.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((a, b) => b.count - a.count || a.role.localeCompare(b.role));
}
