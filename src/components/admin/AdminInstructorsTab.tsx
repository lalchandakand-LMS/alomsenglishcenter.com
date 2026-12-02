import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type {
  CampusItem,
  Course,
  RoleApplicationRecord,
  SiteSettings,
  TeacherProfile,
  UserProfile,
} from '../../types/lms';
import { isSafeImageSrc } from '../../utils/lmsLogic';
import { ImagePickerField } from '../ImagePickerField';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminInstructorsTabProps {
  users: UserProfile[];
  courses: Course[];
  campuses: CampusItem[];
  applications?: RoleApplicationRecord[];
  cmsDraft: SiteSettings;
  setCmsDraft: Dispatch<SetStateAction<SiteSettings>>;
  searchQuery: string;
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  savingSettings: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminInstructorsTab({
  users,
  courses,
  campuses,
  applications = [],
  cmsDraft,
  setCmsDraft,
  searchQuery,
  onSaveSettings,
  savingSettings,
  onReload,
  onNotify,
}: AdminInstructorsTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const q = searchQuery.trim().toLowerCase();

  const teachersShowcase = cmsDraft.teachers || [];
  const teacherAccounts = users.filter((u) => u.role === 'teacher');

  const [mentorForm, setMentorForm] = useState<TeacherProfile>({
    id: '',
    name: '',
    title: 'Senior English & IELTS Mentor',
    specialty: 'IELTS Speaking & Writing',
    imageUrl: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
    studentsCount: 450,
    rating: 4.9,
    active: true,
  });

  const [userForm, setUserForm] = useState({
    displayName: '',
    email: '',
    password: '',
    phone: '',
    branchId: 'online',
    avatarUrl: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
  });
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [assigningCourseId, setAssigningCourseId] = useState<string | null>(null);

  const resetMentorForm = () =>
    setMentorForm({
      id: '',
      name: '',
      title: 'Senior English & IELTS Mentor',
      specialty: 'IELTS Speaking & Writing',
      imageUrl: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
      studentsCount: 450,
      rating: 4.9,
      active: true,
    });

  const handleSaveShowcaseMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorForm.name.trim()) return;
    const id = mentorForm.id || `t-${Date.now()}`;
    const entry: TeacherProfile = {
      ...mentorForm,
      id,
      name: mentorForm.name.trim(),
      title: mentorForm.title.trim(),
      specialty: mentorForm.specialty.trim(),
      studentsCount: Math.max(0, Number(mentorForm.studentsCount || 0)),
      rating: Math.min(5, Math.max(1, Number(mentorForm.rating || 4.9))),
    };
    const exists = teachersShowcase.some((t) => t.id === id);
    const nextList = exists
      ? teachersShowcase.map((t) => (t.id === id ? entry : t))
      : [...teachersShowcase, entry];
    const updatedDraft: SiteSettings = { ...cmsDraft, teachers: nextList };
    setCmsDraft(updatedDraft);
    await onSaveSettings(updatedDraft);
    resetMentorForm();
  };

  const handleDeleteShowcaseMentor = async (id: string, name: string) => {
    const nextList = teachersShowcase.filter((t) => t.id !== id);
    const updatedDraft: SiteSettings = { ...cmsDraft, teachers: nextList };
    setCmsDraft(updatedDraft);
    await onSaveSettings(updatedDraft);
    onNotify(`Removed instructor "${name}" from public showcase.`);
  };

  const handleToggleShowcaseActive = async (id: string) => {
    const nextList = teachersShowcase.map((t) => (t.id === id ? { ...t, active: !t.active } : t));
    const updatedDraft: SiteSettings = { ...cmsDraft, teachers: nextList };
    setCmsDraft(updatedDraft);
    await onSaveSettings(updatedDraft);
  };

  const handleCreateTeacherAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAccount(true);
    try {
      const created = await apiClient.createAdminUser({
        displayName: userForm.displayName.trim(),
        email: userForm.email.trim(),
        password: userForm.password,
        phone: userForm.phone.trim(),
        role: 'teacher',
        branchId: userForm.branchId || 'online',
        avatarUrl: userForm.avatarUrl.trim(),
      });
      onNotify(`Teacher account created for ${created.displayName} (${created.email}).`);
      setUserForm({
        displayName: '',
        email: '',
        password: '',
        phone: '',
        branchId: 'online',
        avatarUrl: '/src/assets/images/teacher_mentor_studio_1795970287988.jpg',
      });
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create teacher account.');
    } finally {
      setCreatingAccount(false);
    }
  };

  const visibleShowcase = teachersShowcase.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.specialty.toLowerCase().includes(q)
  );

  const visibleCourses = courses.filter(
    (c) =>
      !c.trashed &&
      c.category !== 'Book Store' &&
      (!q ||
        c.title.toLowerCase().includes(q) ||
        c.instructorName.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q))
  );

  const pendingTeacherApps = applications.filter(
    (app) => app.requestedRole === 'teacher' && app.status === 'pending'
  );

  return (
    <div className="space-y-6 text-xs" data-testid="admin-instructors-tab">
      {pendingTeacherApps.length > 0 && (
        <div className={`rounded-2xl p-6 space-y-3 border-2 border-amber-400/50 ${panelCls}`}>
          <h2 className="text-base font-extrabold text-amber-700">
            Pending Teacher Applications ({pendingTeacherApps.length})
          </h2>
          <div className="space-y-2.5">
            {pendingTeacherApps.map((app) => (
              <div
                key={app.id}
                className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold text-slate-900">
                    {app.displayName} ({app.email})
                  </p>
                  <p className={`text-[11px] ${mutedText}`}>
                    Phone: {app.phone} · Qualification: {app.qualification || 'N/A'} · Experience:{' '}
                    {app.experience || 'N/A'}
                  </p>
                  {app.bio && <p className="text-[11px] text-slate-700 mt-0.5">{app.bio}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.reviewAdminApplication(app.id, {
                        status: 'approved',
                        branchId: app.branchId || campuses[0]?.id || 'online',
                      });
                      onNotify(`Approved teacher application for ${app.displayName}.`);
                      await onReload();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Approve Teacher
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.reviewAdminApplication(app.id, { status: 'rejected' });
                      onNotify(`Rejected application for ${app.displayName}.`);
                      await onReload();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-bold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1. Public Website Faculty Showcase CRUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveShowcaseMentor}
          className={`lg:col-span-5 rounded-2xl p-6 space-y-3.5 ${panelCls}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <span>
                  {mentorForm.id ? 'Edit Public Instructor' : 'Add Public Faculty Mentor'}
                </span>
              </h2>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Displayed in the Homepage Instructors &amp; Mentors spotlight carousel.
              </p>
            </div>
            {mentorForm.id && (
              <button
                type="button"
                onClick={resetMentorForm}
                className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="inst-name" className="block font-semibold mb-1">
                Instructor Name *
              </label>
              <input
                id="inst-name"
                required
                value={mentorForm.name}
                onChange={(e) => setMentorForm({ ...mentorForm, name: e.target.value })}
                placeholder="e.g. Alomgir Hossain"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label htmlFor="inst-title" className="block font-semibold mb-1">
                Role / Title *
              </label>
              <input
                id="inst-title"
                required
                value={mentorForm.title}
                onChange={(e) => setMentorForm({ ...mentorForm, title: e.target.value })}
                placeholder="Founder & Lead IELTS Mentor"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inst-specialty" className="block font-semibold mb-1">
                Specialty / Credentials *
              </label>
              <input
                id="inst-specialty"
                required
                value={mentorForm.specialty}
                onChange={(e) => setMentorForm({ ...mentorForm, specialty: e.target.value })}
                placeholder="IELTS Band 8.5 · DU English · 10+ yrs exp"
                className={`w-full h-9 px-3 rounded-lg border ${inputCls}`}
              />
            </div>
            <div>
              <label htmlFor="inst-students" className="block font-semibold mb-1">
                Students Mentored
              </label>
              <input
                id="inst-students"
                type="number"
                min={0}
                value={mentorForm.studentsCount}
                onChange={(e) =>
                  setMentorForm({ ...mentorForm, studentsCount: Number(e.target.value) })
                }
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
            <div>
              <label htmlFor="inst-rating" className="block font-semibold mb-1">
                Rating (1.0 – 5.0)
              </label>
              <input
                id="inst-rating"
                type="number"
                step="0.1"
                min={1}
                max={5}
                value={mentorForm.rating}
                onChange={(e) => setMentorForm({ ...mentorForm, rating: Number(e.target.value) })}
                className={`w-full h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
            </div>
          </div>

          <ImagePickerField
            label="Instructor Portrait"
            value={mentorForm.imageUrl}
            onChange={(url) => setMentorForm({ ...mentorForm, imageUrl: url })}
            isDark={false}
            folder="avatars"
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={mentorForm.active}
                onChange={(e) => setMentorForm({ ...mentorForm, active: e.target.checked })}
                className="accent-blue-600"
              />
              <span>Visible on Storefront</span>
            </label>
            <button
              type="submit"
              disabled={savingSettings}
              data-testid="admin-save-instructor-btn"
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{mentorForm.id ? 'Update Mentor' : 'Save Mentor'}</span>
            </button>
          </div>
        </form>

        <div className={`lg:col-span-7 rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              Homepage Mentors Directory ({visibleShowcase.length})
            </h3>
            <span className={`text-[11px] ${mutedText}`}>Synced live with Home &amp; Programs</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
            {visibleShowcase.map((t) => (
              <div
                key={t.id}
                className={`rounded-xl p-3 flex flex-col justify-between gap-2.5 ${subPanelCls}`}
              >
                <div className="flex items-start gap-3">
                  {t.imageUrl && isSafeImageSrc(t.imageUrl) ? (
                    <img
                      src={t.imageUrl}
                      alt={t.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 font-extrabold flex items-center justify-center shrink-0">
                      {t.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold text-slate-900 truncate">{t.name}</p>
                    <p className="text-[11px] font-semibold text-blue-700 truncate">{t.title}</p>
                    <p className={`text-[11px] truncate ${mutedText}`}>{t.specialty}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {t.rating} · {t.studentsCount.toLocaleString()} students
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleShowcaseActive(t.id)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                        t.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {t.active ? 'Visible' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMentorForm(t)}
                      aria-label={`Edit mentor ${t.name}`}
                      className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteShowcaseMentor(t.id, t.name)}
                      aria-label={`Delete mentor ${t.name}`}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Teacher Portal User Accounts & Course Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateTeacherAccount}
          className={`lg:col-span-5 rounded-2xl p-6 space-y-3 ${panelCls}`}
        >
          <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
            <UserPlus className="w-4 h-4 text-emerald-600" />
            <span>Create Teacher Login Account</span>
          </h2>
          <p className={`text-[11px] ${mutedText}`}>
            Teachers sign in and go directly to the Teacher Portal to manage courses, unlisted YouTube lessons, live classes, exams &amp; attendance.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Full Name *"
              value={userForm.displayName}
              onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              type="email"
              placeholder="Teacher Email *"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              required
              type="password"
              minLength={6}
              placeholder="Password (min 6 chars) *"
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              className={`h-9 px-3 rounded-lg border ${inputCls}`}
            />
            <input
              placeholder="Phone (e.g. 017XXXXXXXX)"
              value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
              className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
            />
            <select
              aria-label="Assigned Branch"
              value={userForm.branchId}
              onChange={(e) => setUserForm({ ...userForm, branchId: e.target.value })}
              className={`h-9 px-3 rounded-lg border sm:col-span-2 ${inputCls}`}
            >
              <option value="online">Online Live Studio</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creatingAccount}
            data-testid="admin-create-teacher-account-btn"
            className="w-full h-9 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creatingAccount ? 'Creating Account...' : 'Create Teacher Account'}</span>
          </button>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <h3 className="font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              <span>Active Teacher Accounts ({teacherAccounts.length})</span>
            </h3>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {teacherAccounts.map((t) => (
                <div
                  key={t.uid}
                  className={`rounded-xl p-2.5 flex items-center justify-between gap-2 ${subPanelCls}`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{t.displayName}</p>
                    <p className={`text-[10px] font-mono truncate ${mutedText}`}>
                      {t.email} · {t.branchId || 'online'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.updateUserRole(t.uid, { active: !t.active });
                      onNotify(`Updated ${t.email} status.`);
                      await onReload();
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] cursor-pointer ${
                      t.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {t.active ? 'Active' : 'Suspended'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* 3. Course -> Instructor Assignment */}
        <div className={`lg:col-span-7 rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <div>
            <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
              <BookOpen className="w-4 h-4 text-purple-600" />
              <span>Assign Instructors to Courses ({visibleCourses.length})</span>
            </h2>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              Link any course directly to a registered Teacher user so it appears in their Teacher Portal for live class &amp; video lesson management.
            </p>
          </div>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {visibleCourses.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 truncate">{c.title}</p>
                  <p className={`text-[11px] ${mutedText}`}>
                    {c.category} · Mode: {(c.deliveryMode || 'online').toUpperCase()} · Current:{' '}
                    <strong className="text-slate-800">{c.instructorName}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Assign instructor for ${c.title}`}
                    disabled={assigningCourseId === c.id}
                    value={c.instructorId || ''}
                    onChange={async (e) => {
                      const nextUid = e.target.value;
                      const picked = teacherAccounts.find((u) => u.uid === nextUid);
                      if (!picked) return;
                      setAssigningCourseId(c.id);
                      try {
                        await apiClient.saveAdminCourse({
                          ...c,
                          instructorId: picked.uid,
                          instructorName: picked.displayName,
                        });
                        onNotify(`Assigned ${picked.displayName} to "${c.title}".`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to assign instructor.');
                      } finally {
                        setAssigningCourseId(null);
                      }
                    }}
                    className={`h-8 px-2.5 rounded-lg border font-semibold ${inputCls}`}
                  >
                    <option value="">-- Select Teacher Account --</option>
                    {teacherAccounts.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.displayName} ({t.email})
                      </option>
                    ))}
                  </select>
                  {c.instructorId && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
