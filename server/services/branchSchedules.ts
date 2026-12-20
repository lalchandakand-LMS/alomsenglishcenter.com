export const BRANCH_SCHEDULE_SELECT = `
  SELECT
    bs.id, bs.branch_id, bs.course_id, bs.batch_id, bs.teacher_id,
    bs.room_name, bs.day_of_week, bs.start_time, bs.end_time,
    bs.effective_from, bs.effective_to, bs.active, bs.created_by,
    bs.created_at, bs.updated_at,
    b.name_en AS branch_name,
    c.title AS course_title,
    cb.name AS batch_name,
    u.display_name AS teacher_name
  FROM branch_schedules bs
  LEFT JOIN branches b ON b.id = bs.branch_id
  LEFT JOIN courses c ON c.id = bs.course_id
  LEFT JOIN course_batches cb ON cb.id = bs.batch_id
  LEFT JOIN users u ON u.uid = bs.teacher_id
`;

export function mapBranchScheduleRow(row: Record<string, unknown>) {
  return {
    id: String(row.id || ''),
    branchId: String(row.branch_id || ''),
    branchName: String(row.branch_name || ''),
    courseId: String(row.course_id || ''),
    courseTitle: String(row.course_title || ''),
    batchId: String(row.batch_id || ''),
    batchName: String(row.batch_name || ''),
    teacherId: String(row.teacher_id || ''),
    teacherName: String(row.teacher_name || ''),
    roomName: String(row.room_name || ''),
    dayOfWeek: Number(row.day_of_week || 0),
    startTime: String(row.start_time || ''),
    endTime: String(row.end_time || ''),
    effectiveFrom: String(row.effective_from || ''),
    effectiveTo: String(row.effective_to || ''),
    active: Boolean(Number(row.active)),
    createdBy: String(row.created_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}
