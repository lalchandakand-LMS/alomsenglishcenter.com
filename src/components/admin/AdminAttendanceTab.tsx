import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type {
  AttendanceRecord,
  CampusItem,
  Course,
  Enrollment,
  UserProfile,
} from '../../types/lms';
import {
  computeAttendanceMetrics,
  serializeAttendanceCsv,
} from '../../utils/lmsLogic';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminAttendanceTabProps {
  attendance: AttendanceRecord[];
  courses: Course[];
  users: UserProfile[];
  enrollments: Enrollment[];
  campuses: CampusItem[];
  searchQuery: string;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminAttendanceTab({
  attendance,
  courses,
  users,
  enrollments,
  campuses,
  searchQuery,
  onReload,
  onNotify,
}: AdminAttendanceTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const q = searchQuery.trim().toLowerCase();

  const teachableCourses = useMemo(
    () => courses.filter((c) => !c.trashed && c.category !== 'Book Store'),
    [courses]
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedCourseId, setSelectedCourseId] = useState(teachableCourses[0]?.id || '');
  const [sessionDate, setSessionDate] = useState(todayIso);
  const [mode, setMode] = useState<'online' | 'offline'>('online');
  const [branchId, setBranchId] = useState('online');
  const [statusMap, setStatusMap] = useState<Record<string, 'present' | 'late' | 'absent'>>({});
  const [savingBatch, setSavingBatch] = useState(false);

  // Single-student quick entry
  const [quickEmail, setQuickEmail] = useState('');
  const [quickStatus, setQuickStatus] = useState<'present' | 'late' | 'absent'>('present');

  // Ledger filters
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');

  useEffect(() => {
    if (!selectedCourseId && teachableCourses[0]?.id) {
      setSelectedCourseId(teachableCourses[0].id);
    }
  }, [selectedCourseId, teachableCourses]);

  const selectedCourse = teachableCourses.find((c) => c.id === selectedCourseId) || null;

  const rosterStudents = useMemo(() => {
    if (!selectedCourseId) return [];
    const userByUid = new Map(users.map((u) => [u.uid, u]));
    const seen = new Set<string>();
    const list: UserProfile[] = [];
    for (const enr of enrollments) {
      if (enr.courseId !== selectedCourseId || enr.status === 'suspended') continue;
      const u = userByUid.get(enr.userId);
      if (u && !seen.has(u.email)) {
        seen.add(u.email);
        list.push(u);
      }
    }
    return list;
  }, [enrollments, selectedCourseId, users]);

  const handleSubmitBatch = async () => {
    if (!selectedCourse || rosterStudents.length === 0) return;
    setSavingBatch(true);
    try {
      const pickedCampus = campuses.find((c) => c.id === branchId);
      const res = await apiClient.recordBulkAttendance({
        courseId: selectedCourse.id,
        courseTitle: selectedCourse.title,
        sessionDate,
        mode,
        branchId,
        branchName: pickedCampus ? pickedCampus.nameEn : 'Online',
        entries: rosterStudents.map((stu) => ({
          studentEmail: stu.email,
          status: statusMap[stu.email] || 'present',
        })),
      });
      onNotify(`Saved batch attendance for ${res.recordedCount} enrolled student(s) on ${res.sessionDate}.`);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save batch attendance.');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleExportCsv = (rows: AttendanceRecord[]) => {
    const csv = serializeAttendanceCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-ledger-${sessionDate || todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRecords = useMemo(() => {
    return attendance.filter((a) => {
      if (modeFilter !== 'all' && a.mode !== modeFilter) return false;
      if (dateFilter && a.sessionDate !== dateFilter) return false;
      if (courseFilter !== 'all' && a.courseTitle !== courseFilter) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.courseTitle.toLowerCase().includes(q) ||
        (a.studentEmail || '').toLowerCase().includes(q)
      );
    });
  }, [attendance, modeFilter, dateFilter, courseFilter, q]);

  const metrics = computeAttendanceMetrics(filteredRecords, 'all');

  return (
    <div className="space-y-6 text-xs" data-testid="admin-attendance-tab">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-2xl p-4 ${panelCls}`}>
          <p className={`text-[11px] font-semibold ${mutedText}`}>Present Records</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
            {metrics.presentCount}
          </p>
        </div>
        <div className={`rounded-2xl p-4 ${panelCls}`}>
          <p className={`text-[11px] font-semibold ${mutedText}`}>Late Arrivals</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">
            {metrics.lateCount}
          </p>
        </div>
        <div className={`rounded-2xl p-4 ${panelCls}`}>
          <p className={`text-[11px] font-semibold ${mutedText}`}>Absent Records</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1 tabular-nums">
            {metrics.absentCount}
          </p>
        </div>
        <div className={`rounded-2xl p-4 ${panelCls}`}>
          <p className={`text-[11px] font-semibold ${mutedText}`}>Attendance Rate</p>
          <p className="text-2xl font-extrabold text-blue-600 mt-1 tabular-nums">
            {metrics.attendanceRatePercent}%
          </p>
        </div>
      </div>

      {/* Batch Roster Attendance */}
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Course Roster &amp; Batch Attendance</span>
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Pick a course and session date to mark Present / Late / Absent for every enrolled student in one batch.
            </p>
          </div>
          {rosterStudents.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const next: Record<string, 'present'> = {};
                for (const s of rosterStudents) next[s.email] = 'present';
                setStatusMap(next);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold cursor-pointer"
            >
              Mark All Present
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="att-course" className="block font-semibold mb-1">
              Course
            </label>
            <select
              id="att-course"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              {teachableCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="att-date" className="block font-semibold mb-1">
              Session Date
            </label>
            <input
              id="att-date"
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
          </div>
          <div>
            <label htmlFor="att-mode" className="block font-semibold mb-1">
              Mode
            </label>
            <select
              id="att-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as 'online' | 'offline')}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="online">Online</option>
              <option value="offline">Offline Campus</option>
            </select>
          </div>
          <div>
            <label htmlFor="att-branch" className="block font-semibold mb-1">
              Branch
            </label>
            <select
              id="att-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
            >
              <option value="online">Online Live Studio</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rosterStudents.length === 0 ? (
          <div className={`rounded-xl p-5 text-center ${subPanelCls}`}>
            <p className="font-bold text-slate-700">No active enrollments found for this course yet.</p>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              You can still record attendance for an individual student below.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rosterStudents.map((stu) => {
              const current = statusMap[stu.email] || 'present';
              return (
                <div
                  key={stu.uid}
                  className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{stu.displayName}</p>
                    <p className={`text-[11px] font-mono truncate ${mutedText}`}>{stu.email}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['present', 'late', 'absent'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusMap({ ...statusMap, [stu.email]: st })}
                        className={`px-3 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                          current === st
                            ? st === 'present'
                              ? 'bg-emerald-600 text-white'
                              : st === 'late'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-rose-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={savingBatch}
                data-testid="admin-submit-batch-attendance-btn"
                onClick={() => void handleSubmitBatch()}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {savingBatch
                    ? 'Recording Batch...'
                    : `Submit Batch Attendance (${rosterStudents.length})`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Single-Student Fallback */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiClient.recordAttendance({
              studentEmail: quickEmail.trim(),
              courseTitle: selectedCourse?.title || 'IELTS Mastery',
              sessionDate,
              mode,
              status: quickStatus,
            });
            onNotify(`Attendance recorded for ${quickEmail.trim()}.`);
            setQuickEmail('');
            await onReload();
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Unable to record attendance.');
          }
        }}
        className={`rounded-2xl p-6 space-y-3 ${panelCls}`}
      >
        <h3 className="text-sm font-extrabold inline-flex items-center gap-2 text-slate-900">
          <UserCheck className="w-4 h-4 text-emerald-600" />
          <span>Quick Single-Student Entry</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            type="email"
            placeholder="Student Email"
            value={quickEmail}
            onChange={(e) => setQuickEmail(e.target.value)}
            className={`h-9 px-3 rounded-lg border ${inputCls}`}
          />
          <select
            aria-label="Quick attendance status"
            value={quickStatus}
            onChange={(e) =>
              setQuickStatus(e.target.value as 'present' | 'late' | 'absent')
            }
            className={`h-9 px-3 rounded-lg border ${inputCls}`}
          >
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
          </select>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white font-bold cursor-pointer"
          >
            Save Student Attendance
          </button>
        </div>
      </form>

      {/* Ledger + Filters + CSV Export */}
      <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            Attendance Ledger ({filteredRecords.length} records)
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className={`h-8 px-2.5 rounded-lg border font-mono ${inputCls}`}
            />
            <select
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className={`h-8 px-2.5 rounded-lg border ${inputCls}`}
            >
              <option value="all">All Courses</option>
              {teachableCourses.map((c) => (
                <option key={c.id} value={c.title}>
                  {c.title}
                </option>
              ))}
            </select>
            {(['all', 'online', 'offline'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1.5 rounded-lg font-bold capitalize cursor-pointer ${
                  modeFilter === m ? 'bg-[#2563EB] text-white' : subPanelCls
                }`}
              >
                {m}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleExportCsv(filteredRecords)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto">
          {filteredRecords.map((a) => (
            <div
              key={a.id}
              className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 ${subPanelCls}`}
            >
              <div>
                <p className="font-bold text-slate-900">
                  {a.studentName} · {a.courseTitle}
                </p>
                <p className={`text-[11px] font-mono ${mutedText}`}>
                  {a.sessionDate} · {a.mode.toUpperCase()} · {a.branchName || 'Online'} · By {a.recordedBy}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] ${
                    a.status === 'present'
                      ? 'bg-emerald-100 text-emerald-700'
                      : a.status === 'late'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {a.status}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.deleteAttendanceRecord(a.id);
                    onNotify(`Deleted attendance record for ${a.studentName}.`);
                    await onReload();
                  }}
                  aria-label={`Delete attendance record ${a.id}`}
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
