import { useEffect, useState } from 'react';
import { apiClient } from '../lib/apiClient';
import type { UserProfile } from '../types/lms';

interface EmployeeProfile {
  user: UserProfile;
  jobTitle: string;
  permissions: string[];
}

interface EmployeePortalViewProps {
  user: UserProfile | null;
  onSignOut: () => void;
  lang: 'bn' | 'en';
}

const permissionLabels: Record<string, { en: string; bn: string }> = {
  'students.read': { en: 'View students', bn: 'শিক্ষার্থী দেখা' },
  'students.manage': { en: 'Manage students', bn: 'শিক্ষার্থী পরিচালনা' },
  'admissions.read': { en: 'View admissions', bn: 'ভর্তি আবেদন দেখা' },
  'payments.read': { en: 'View payments', bn: 'পেমেন্ট দেখা' },
  'attendance.read': { en: 'View attendance', bn: 'উপস্থিতি দেখা' },
  'courses.read': { en: 'View courses', bn: 'কোর্স দেখা' },
  'live_classes.read': { en: 'View live classes', bn: 'লাইভ ক্লাস দেখা' },
  'reports.read': { en: 'View branch reports', bn: 'শাখার রিপোর্ট দেখা' },
  'branches.read': { en: 'View branch details', bn: 'শাখার তথ্য দেখা' },
  'admissions.read': { en: 'View admissions', bn: 'ভর্তি আবেদন দেখা' },
  'admissions.manage': { en: 'Manage admissions', bn: 'ভর্তি পরিচালনা' },
  'courses.read': { en: 'View courses', bn: 'কোর্স দেখা' },
  'courses.manage': { en: 'Manage courses', bn: 'কোর্স পরিচালনা' },
  'attendance.read': { en: 'View attendance', bn: 'উপস্থিতি দেখা' },
  'attendance.manage': { en: 'Manage attendance', bn: 'উপস্থিতি পরিচালনা' },
  'payments.read': { en: 'View payments', bn: 'পেমেন্ট দেখা' },
  'payments.manage': { en: 'Manage payments', bn: 'পেমেন্ট পরিচালনা' },
  'reports.read': { en: 'View reports', bn: 'রিপোর্ট দেখা' },
  'live_classes.manage': { en: 'Manage live classes', bn: 'লাইভ ক্লাস পরিচালনা' },
  'certificates.manage': { en: 'Manage certificates', bn: 'সার্টিফিকেট পরিচালনা' },
  'branches.read': { en: 'View branch information', bn: 'শাখার তথ্য দেখা' },
};

export function EmployeePortalView({ user, onSignOut, lang }: EmployeePortalViewProps) {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [students, setStudents] = useState<Array<{ uid: string; email: string; displayName: string; phone: string; createdAt: string }>>([]);
  const [studentsError, setStudentsError] = useState('');
  const [studentForm, setStudentForm] = useState({ displayName: '', email: '', phone: '', password: '' });
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [workspace, setWorkspace] = useState<{
    admissions?: Array<{ id: string; applicantName: string; phone: string; email: string; status: string; createdAt: string }>;
    payments?: Array<{ id: string; transactionId: string; studentName: string; courseTitle: string; amountBdt: number; status: string; createdAt: string }>;
    attendance?: Array<{ id: string; studentName: string; courseTitle: string; sessionDate: string; mode: string; status: string }>;
    courses?: Array<{ id: string; title: string; category: string; level: string; priceBdt: number; published: boolean }>;
    liveClasses?: Array<{ id: string; title: string; instructorName: string; scheduledAt: string; active: boolean }>;
    branch?: { id: string; nameBn: string; nameEn: string; addressBn: string; addressEn: string; city: string; phone: string };
    reports?: { students: number; admissions: number; pendingPayments: number; pendingAmountBdt: number; verifiedPayments: number; verifiedAmountBdt: number; attendanceRecords: number; courses: number; activeLiveClasses: number };
  }>({});
  const [workspaceError, setWorkspaceError] = useState('');
  useEffect(() => {
    let active = true;
    apiClient.getEmployeeProfile()
      .then((result) => { if (active) setProfile(result); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Employee profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!profile?.permissions.includes('students.read') && !profile?.permissions.includes('students.manage')) return;
    let active = true;
    apiClient.getEmployeeStudents()
      .then((result) => { if (active) setStudents(result.students); })
      .catch((err) => { if (active) setStudentsError(err instanceof Error ? err.message : 'Students could not be loaded.'); });
    return () => { active = false; };
  }, [profile?.permissions]);
  useEffect(() => {
    if (!profile) return;
    let active = true;
    const permissions = new Set(profile.permissions);
    const tasks: Promise<void>[] = [];
    if (permissions.has('admissions.read')) tasks.push(apiClient.getEmployeeAdmissions().then((r) => { if (active) setWorkspace((v) => ({ ...v, admissions: r.applications })); }));
    if (permissions.has('payments.read')) tasks.push(apiClient.getEmployeePayments().then((r) => { if (active) setWorkspace((v) => ({ ...v, payments: r.payments })); }));
    if (permissions.has('attendance.read')) tasks.push(apiClient.getEmployeeAttendance().then((r) => { if (active) setWorkspace((v) => ({ ...v, attendance: r.attendance })); }));
    if (permissions.has('courses.read')) tasks.push(apiClient.getEmployeeCourses().then((r) => { if (active) setWorkspace((v) => ({ ...v, courses: r.courses })); }));
    if (permissions.has('live_classes.read')) tasks.push(apiClient.getEmployeeLiveClasses().then((r) => { if (active) setWorkspace((v) => ({ ...v, liveClasses: r.liveClasses })); }));
    if (permissions.has('branches.read')) tasks.push(apiClient.getEmployeeBranch().then((r) => { if (active) setWorkspace((v) => ({ ...v, branch: r.branch })); }));
    if (permissions.has('reports.read')) tasks.push(apiClient.getEmployeeReports().then((r) => { if (active) setWorkspace((v) => ({ ...v, reports: r })); }));
    Promise.all(tasks).catch((err) => { if (active) setWorkspaceError(err instanceof Error ? err.message : 'Some branch information could not be loaded.'); });
    return () => { active = false; };
  }, [profile]);
  const bn = lang === 'bn';
  return (
    <main className="min-h-[70vh] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-orange-400/20 bg-slate-950/70 p-6 text-white shadow-xl">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-orange-300">{bn ? 'কর্মচারী পোর্টাল' : 'Employee Portal'}</p>
            <h1 className="mt-2 text-2xl font-black">{profile?.user.displayName || user?.displayName || (bn ? 'কর্মচারী' : 'Employee')}</h1>
            <p className="mt-1 text-sm text-slate-300">{profile?.jobTitle || (bn ? 'আপনার নির্ধারিত দায়িত্ব' : 'Your assigned position')}</p>
          </div>
          <button type="button" onClick={onSignOut} className="rounded-xl border border-white/20 px-4 py-2 text-sm font-bold hover:bg-white/10">{bn ? 'লগ আউট' : 'Sign out'}</button>
        </header>
        {loading && <p className="rounded-2xl border border-slate-500/20 p-5 text-sm">{bn ? 'অনুমতি লোড হচ্ছে…' : 'Loading your access…'}</p>}
        {error && <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 text-sm text-red-500">{error}</p>}
        {profile && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-extrabold">{bn ? 'আপনার দায়িত্ব ও অনুমতি' : 'Your responsibilities & permissions'}</h2><p className="mt-1 text-xs text-slate-500">{bn ? 'শুধু Admin কর্তৃক নির্ধারিত অনুমতিগুলো দেখানো হচ্ছে।' : 'Only permissions explicitly assigned by the Admin are shown.'}</p></div>
              <span className="rounded-full bg-orange-500/10 px-3 py-1 text-xs font-bold text-orange-600">{bn ? 'শাখা' : 'Branch'}: {profile.user.branchId || '—'}</span>
            </div>
            {profile.permissions.length ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profile.permissions.map((permission) => (
                  <div key={permission} className="rounded-xl border border-slate-500/15 bg-slate-500/5 p-4 text-sm font-semibold">
                    <span className="mr-2 text-emerald-500">✓</span>{permissionLabels[permission]?.[lang] || permission}
                  </div>
                ))}
              </div>
            ) : <p className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm">{bn ? 'এখনো কোনো কাজের অনুমতি দেওয়া হয়নি। Admin-এর সঙ্গে যোগাযোগ করুন।' : 'No work permissions have been assigned yet. Please contact the Admin.'}</p>}
          </section>
        )}
        {workspaceError && <p role="alert" className="rounded-xl border border-red-500/30 p-3 text-sm text-red-500">{workspaceError}</p>}
        {workspace.reports && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার সারসংক্ষেপ' : 'Branch overview'}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                [bn ? 'শিক্ষার্থী' : 'Students', workspace.reports.students],
                [bn ? 'ভর্তি আবেদন' : 'Admissions', workspace.reports.admissions],
                [bn ? 'অপেক্ষমাণ পেমেন্ট' : 'Pending payments', workspace.reports.pendingPayments],
                [bn ? 'উপস্থিতি রেকর্ড' : 'Attendance records', workspace.reports.attendanceRecords],
                [bn ? 'সক্রিয় লাইভ ক্লাস' : 'Live classes', workspace.reports.activeLiveClasses],
              ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-slate-500/15 p-3"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-xl font-black">{Number(value).toLocaleString()}</p></div>)}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-slate-500/5 p-3 text-xs">{bn ? 'অপেক্ষমাণ অর্থ' : 'Pending amount'}: ৳{workspace.reports.pendingAmountBdt.toLocaleString()}</p><p className="rounded-lg bg-slate-500/5 p-3 text-xs">{bn ? 'যাচাইকৃত অর্থ' : 'Verified amount'}: ৳{workspace.reports.verifiedAmountBdt.toLocaleString()}</p></div>
          </section>
        )}
        {workspace.branch && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? workspace.branch.nameBn : workspace.branch.nameEn}</h2><p className="mt-2 text-sm text-slate-500">{bn ? workspace.branch.addressBn : workspace.branch.addressEn}</p><p className="mt-1 text-xs text-slate-500">{workspace.branch.city} · {workspace.branch.phone}</p></section>
        )}
        {workspace.admissions && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'ভর্তি আবেদন' : 'Admission applications'}</h2><div className="mt-4 space-y-2">{workspace.admissions.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span className="font-bold">{item.applicantName} · {item.phone}</span><span className="text-slate-500">{item.status}</span></div>)}{!workspace.admissions.length && <p className="text-sm text-slate-500">{bn ? 'কোনো আবেদন নেই।' : 'No applications.'}</p>}</div></section>
        )}
        {workspace.payments && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'পেমেন্ট রেকর্ড' : 'Payment records'}</h2><div className="mt-4 space-y-2">{workspace.payments.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span>{item.studentName} · {item.courseTitle}</span><span className="font-bold">৳{item.amountBdt.toLocaleString()} · {item.status}</span></div>)}{!workspace.payments.length && <p className="text-sm text-slate-500">{bn ? 'কোনো পেমেন্ট নেই।' : 'No payments.'}</p>}</div></section>
        )}
        {workspace.attendance && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'উপস্থিতি' : 'Attendance'}</h2><div className="mt-4 space-y-2">{workspace.attendance.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span>{item.studentName} · {item.courseTitle}</span><span className="text-slate-500">{item.sessionDate} · {item.status}</span></div>)}{!workspace.attendance.length && <p className="text-sm text-slate-500">{bn ? 'কোনো রেকর্ড নেই।' : 'No records.'}</p>}</div></section>
        )}
        {workspace.courses && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'কোর্স' : 'Courses'}</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{workspace.courses.map((item) => <div key={item.id} className="rounded-xl border border-slate-500/15 p-3 text-sm"><p className="font-bold">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.category} · {item.level} · ৳{item.priceBdt.toLocaleString()}</p></div>)}</div></section>
        )}
        {workspace.liveClasses && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6"><h2 className="text-lg font-extrabold">{bn ? 'লাইভ ক্লাস' : 'Live classes'}</h2><div className="mt-4 space-y-2">{workspace.liveClasses.map((item) => <div key={item.id} className="rounded-xl border border-slate-500/15 p-3 text-sm"><p className="font-bold">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.instructorName} · {item.scheduledAt}</p></div>)}</div></section>
        )}
        {(profile?.permissions.includes('students.read') || profile?.permissions.includes('students.manage')) && (
          <section className="rounded-3xl border border-orange-400/20 bg-white/5 p-6">
            <h2 className="text-lg font-extrabold">{bn ? 'শাখার শিক্ষার্থী' : 'Students in your branch'}</h2>
            <p className="mt-1 text-xs text-slate-500">{bn ? 'সিস্টেম শুধু আপনার নির্ধারিত শাখার শিক্ষার্থী দেখায়।' : 'The server limits this list to your assigned branch.'}</p>
            {studentsError && <p role="alert" className="mt-3 text-sm text-red-500">{studentsError}</p>}
            <div className="mt-4 space-y-2">{students.map((student) => <div key={student.uid} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-500/15 p-3 text-sm"><span className="font-bold">{student.displayName}</span><span className="text-slate-500">{student.email}</span></div>)}{!students.length && !studentsError && <p className="text-sm text-slate-500">{bn ? 'এই শাখায় কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।' : 'No active students found in this branch.'}</p>}</div>
            {profile.permissions.includes('students.manage') && (
              <form className="mt-5 grid gap-3 border-t border-slate-500/15 pt-5 sm:grid-cols-2" onSubmit={async (event) => {
                event.preventDefault(); setCreatingStudent(true); setStudentsError('');
                try {
                  await apiClient.createEmployeeStudent(studentForm);
                  setStudentForm({ displayName: '', email: '', phone: '', password: '' });
                  const refreshed = await apiClient.getEmployeeStudents(); setStudents(refreshed.students);
                } catch (err) { setStudentsError(err instanceof Error ? err.message : 'Student could not be created.'); }
                finally { setCreatingStudent(false); }
              }}>
                <h3 className="sm:col-span-2 text-sm font-extrabold">{bn ? 'নতুন শিক্ষার্থী যোগ করুন' : 'Add a student to your branch'}</h3>
                <input required minLength={2} maxLength={100} placeholder={bn ? 'শিক্ষার্থীর নাম' : 'Student name'} value={studentForm.displayName} onChange={(e) => setStudentForm((v) => ({ ...v, displayName: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input required type="email" placeholder="Email" value={studentForm.email} onChange={(e) => setStudentForm((v) => ({ ...v, email: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input type="tel" placeholder={bn ? 'মোবাইল' : 'Mobile'} value={studentForm.phone} onChange={(e) => setStudentForm((v) => ({ ...v, phone: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" placeholder={bn ? 'প্রাথমিক পাসওয়ার্ড' : 'Initial password'} value={studentForm.password} onChange={(e) => setStudentForm((v) => ({ ...v, password: e.target.value }))} className="h-10 rounded-lg border border-slate-500/25 bg-transparent px-3 text-sm" />
                <button disabled={creatingStudent} className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50 sm:col-span-2">{creatingStudent ? (bn ? 'তৈরি হচ্ছে…' : 'Creating…') : (bn ? 'শিক্ষার্থী তৈরি করুন' : 'Create student')}</button>
              </form>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
