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
