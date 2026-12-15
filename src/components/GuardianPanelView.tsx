import { useEffect, useMemo, useState } from 'react';
import {
  Award, CalendarCheck, CalendarDays, ClipboardList, CreditCard, Download,
  FileText, GraduationCap, LayoutDashboard, Lock, MessageCircle, Phone,
  Receipt, TrendingUp, Users, Wallet, Bell, BookOpen,
} from 'lucide-react';
import type {
  AppNotification, AppView, GuardianReport, SiteSettings, UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { PortalWorkspaceShell, type PortalNavGroup } from './PortalWorkspaceShell';
import type { AppLanguage } from '../i18n/translations';

interface GuardianPanelViewProps {
  user: UserProfile | null;
  notifications: AppNotification[];
  seenNotificationIds: string[];
  siteSettings?: SiteSettings;
  onMarkNotificationSeen: (id: string) => void;
  onMarkAllNotificationsSeen: () => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onNavigateView: (view: AppView) => void;
  onProfileUpdated?: (user: UserProfile) => void;
  lang: AppLanguage;
}

const digits = (value: string) => value.replace(/\D/g, '');
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('bn-BD', {
    day: 'numeric', month: 'long', year: 'numeric',
  }).format(date);
};

function GuardianContent({
  reports, hotline, userName,
}: { reports: GuardianReport[]; hotline: string; userName: string }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedStudent, setSelectedStudent] = useState('');
  const students = useMemo(() => {
    const unique = new Map<string, GuardianReport>();
    reports.forEach((report) => unique.set(report.studentId || report.studentName, report));
    return [...unique.entries()].map(([id, report]) => ({ id, name: report.studentName }));
  }, [reports]);

  useEffect(() => {
    if (!selectedStudent && students.length) setSelectedStudent(students[0].id);
  }, [selectedStudent, students]);

  const studentReports = reports.filter((report) =>
    !selectedStudent || (report.studentId || report.studentName) === selectedStudent
  );
  const latest = [...studentReports].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0];
  const avgAttendance = studentReports.length
    ? Math.round(studentReports.reduce((sum, report) => sum + report.attendancePercent, 0) / studentReports.length) : 0;
  const avgExam = studentReports.length
    ? Math.round(studentReports.reduce((sum, report) => sum + report.examAverage, 0) / studentReports.length) : 0;
  const dueCount = studentReports.filter((report) => report.feeStatus === 'Due').length;
  const paidCount = studentReports.filter((report) => report.feeStatus === 'Paid').length;
  const phone = digits(hotline);
  const whatsapp = phone ? `https://wa.me/${phone.startsWith('0') ? `88${phone}` : phone}` : '';
  const navGroups: PortalNavGroup[] = [{
    groupLabel: 'অভিভাবক সেবা',
    items: [
      { id: 'overview', label: 'ড্যাশবোর্ড / ওভারভিউ', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'attendance', label: 'উপস্থিতির হিসাব', icon: <CalendarCheck className="w-4 h-4" /> },
      { id: 'results', label: 'পরীক্ষা ও ফলাফল', icon: <Award className="w-4 h-4" /> },
      { id: 'fees', label: 'ফি ও পেমেন্ট রসিদ', icon: <Wallet className="w-4 h-4" /> },
      { id: 'routine', label: 'ক্লাস রুটিন ও নোটিশ', icon: <Bell className="w-4 h-4" /> },
      { id: 'contact', label: 'শিক্ষক / অ্যাডভাইজর যোগাযোগ', icon: <MessageCircle className="w-4 h-4" /> },
    ],
  }];
  const panel = 'rounded-2xl border border-cyan-300/15 bg-[#0D1D43] p-5 text-slate-100 shadow-xl shadow-blue-950/20';
  const subPanel = 'rounded-xl border border-blue-200/10 bg-[#102653] p-4';
  const muted = 'text-xs text-blue-100/60';
  const printReport = () => window.print();

  return (
    <div className="space-y-5" data-testid="guardian-family-dashboard">
      <section className="rounded-2xl border border-cyan-300/25 bg-gradient-to-r from-[#071B58] via-[#103E9E] to-[#087ED5] p-5 sm:p-6 text-white shadow-xl shadow-blue-950/30">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide text-cyan-200">অভিভাবক পর্যবেক্ষণ ড্যাশবোর্ড</p>
            <h1 className="mt-1 text-2xl font-extrabold">সন্তানের পড়াশোনার অগ্রগতি</h1>
            <p className="mt-2 text-sm text-blue-100/85">{latest?.studentName || 'শিক্ষার্থীর তথ্য পাওয়া যায়নি'}{latest?.courseTitle ? ` · ${latest.courseTitle}` : ''}{latest?.branchName ? ` · ${latest.branchName}` : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {students.length > 1 && (
              <label className="text-xs font-semibold">
                <span className="sr-only">সন্তান নির্বাচন</span>
                <select value={selectedStudent} onChange={(event) => setSelectedStudent(event.target.value)}
                  className="rounded-xl border border-white/25 bg-[#0B347F] px-3 py-2 text-sm text-white">
                  {students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
                </select>
              </label>
            )}
            <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-right">
              <p className="text-[10px] text-blue-100">অভিভাবক</p>
              <p className="text-xs font-bold">{userName}</p>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {phone && <a href={`tel:+${phone.startsWith('0') ? `88${phone}` : phone}`} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white"><Phone className="h-4 w-4" /> কল করুন · {hotline}</a>}
          {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-extrabold text-white"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: 'মোট উপস্থিতি', value: `${avgAttendance}%`, note: 'সংযুক্ত রিপোর্টের গড়', icon: <CalendarCheck />, color: 'text-emerald-300', glow: 'border-emerald-300/30' },
          { title: 'গড় পরীক্ষার স্কোর', value: `${avgExam}%`, note: 'সংযুক্ত রিপোর্টের গড়', icon: <Award />, color: 'text-cyan-300', glow: 'border-cyan-300/30' },
          { title: 'প্রোগ্রেস রিপোর্ট', value: String(studentReports.length), note: latest ? `সর্বশেষ: ${latest.reportPeriod}` : 'এখনো রিপোর্ট নেই', icon: <FileText />, color: 'text-violet-300', glow: 'border-violet-300/30' },
          { title: 'ফি স্ট্যাটাস', value: dueCount ? `${dueCount} বকেয়া` : paidCount ? 'পরিশোধিত' : 'তথ্য নেই', note: dueCount ? 'রিপোর্টে বকেয়া উল্লেখ আছে' : 'পেমেন্ট রেকর্ড সংযুক্ত নয়', icon: <CreditCard />, color: 'text-amber-300', glow: 'border-amber-300/30' },
        ].map((item) => (
          <div key={item.title} className={`rounded-2xl border ${item.glow} bg-gradient-to-br from-[#102653] to-[#091735] p-4 shadow-lg shadow-blue-950/20`}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-blue-100/75">{item.title}</p>
              <span className={`flex h-10 w-10 items-center justify-center rounded-full border border-current/20 bg-white/5 ${item.color}`}>{item.icon}</span>
            </div>
            <p className={`mt-3 text-2xl font-extrabold tabular-nums ${item.color}`}>{item.value}</p>
            <p className="mt-1 text-[11px] text-blue-100/55">{item.note}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${item.color.replace('text-', 'bg-')}`} style={{ width: item.title === 'মোট উপস্থিতি' ? `${avgAttendance}%` : item.title === 'গড় পরীক্ষার স্কোর' ? `${avgExam}%` : '100%' }} /></div>
          </div>
        ))}
      </div>

      {activeTab === 'overview' && (
        <>
          <section className={panel}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-extrabold">মাসিক কাউন্সেলর ও একাডেমিক রিপোর্ট</h2><p className={muted}>শিক্ষার্থীর সংরক্ষিত অগ্রগতি রিপোর্ট</p></div>
              {latest && <button onClick={printReport} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold text-white"><Download className="h-4 w-4" /> PDF / প্রিন্ট</button>}
            </div>
            {studentReports.length === 0 ? <p className={muted}>আপনার অ্যাকাউন্টের সঙ্গে কোনো শিক্ষার্থী রিপোর্ট যুক্ত নেই।</p> : (
              <div className="space-y-3">
                {studentReports.map((report) => (
                  <article key={report.id} className={subPanel}>
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{report.studentName}</h3><span className="text-xs font-mono text-amber-300">{report.reportPeriod}</span></div>
                        <p className={muted}>শাখা: {report.branchName}{report.courseTitle ? ` · কোর্স: ${report.courseTitle}` : ''}</p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <div className="rounded-lg bg-emerald-400/10 p-3"><p className={muted}>উপস্থিতি</p><p className="text-xl font-extrabold text-emerald-300">{report.attendancePercent}%</p></div>
                          <div className="rounded-lg bg-cyan-400/10 p-3"><p className={muted}>পরীক্ষার গড়</p><p className="text-xl font-extrabold text-cyan-300">{report.examAverage}%</p></div>
                        </div>
                        {report.summaryNote && <p className="mt-3 border-t border-white/10 pt-3 text-sm leading-relaxed text-blue-50/85">{report.summaryNote}</p>}
                      </div>
                      <div className="space-y-3">
                        <p className="text-xs font-bold text-blue-100/80">একাডেমিক অগ্রগতি</p>
                        {[{ label: 'উপস্থিতি', value: report.attendancePercent, color: 'bg-emerald-400' }, { label: 'পরীক্ষার ফলাফল', value: report.examAverage, color: 'bg-cyan-400' }, { label: 'সামগ্রিক অগ্রগতি', value: report.progressPercent, color: 'bg-violet-400' }].filter((item) => typeof item.value === 'number').map((item) => (
                          <div key={item.label}><div className="mb-1 flex justify-between text-xs"><span className="text-blue-100/70">{item.label}</span><b>{item.value}%</b></div><div className="h-2 rounded-full bg-white/10"><div className={`h-2 rounded-full ${item.color}`} style={{ width: `${Math.max(0, Math.min(100, item.value!))}%` }} /></div></div>
                        ))}
                        <p className={muted}>প্রতিবেদন তৈরি: {formatDate(report.createdAt)}</p>
                        <p className={muted}>ফি অবস্থা: {report.feeStatus === 'Paid' ? 'পরিশোধিত' : report.feeStatus === 'Due' ? 'বকেয়া' : report.feeStatus === 'Scholarship' ? 'বৃত্তি' : 'তথ্য নেই'}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                      {phone && <a href={`tel:+${phone.startsWith('0') ? `88${phone}` : phone}`} className="rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-200">কাউন্সেলরকে কল</a>}
                      {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="rounded-lg border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-200">কাউন্সেলরকে মেসেজ</a>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className={panel}>
            <div className="mb-3 flex items-center gap-2"><TrendingUp className="h-5 w-5 text-cyan-300" /><h2 className="font-extrabold">সাম্প্রতিক ফলাফলের প্রবণতা</h2></div>
            {studentReports.length ? <div className="flex h-36 items-end gap-3 border-b border-white/10 px-2">{[...studentReports].sort((a,b) => new Date(a.createdAt).getTime()-new Date(b.createdAt).getTime()).slice(-6).map((report) => <div key={report.id} className="flex min-w-0 flex-1 flex-col items-center gap-2"><span className="text-[10px] text-cyan-200">{report.examAverage}%</span><div className="w-full max-w-12 rounded-t-lg bg-gradient-to-t from-blue-600 to-cyan-300" style={{height:`${Math.max(4,Math.min(100,report.examAverage))}%`}}/><span className="max-w-full truncate text-[10px] text-blue-100/60">{report.reportPeriod}</span></div>)}</div> : <p className={muted}>গ্রাফ দেখানোর মতো ফলাফলের তথ্য এখনো নেই।</p>}
          </section>
        </>
      )}

      {activeTab === 'attendance' && <section className={panel}><h2 className="font-extrabold">উপস্থিতির ইতিহাস</h2><p className={`${muted} mt-2`}>তারিখভিত্তিক উপস্থিতি, অনুপস্থিতি ও দেরির রেকর্ড দেখানোর জন্য Attendance Log API সংযুক্ত করা প্রয়োজন। বর্তমান রিপোর্টে শুধু সামগ্রিক উপস্থিতির শতাংশ আছে।</p><div className="mt-4 rounded-xl border border-dashed border-blue-200/20 p-6 text-center"><CalendarDays className="mx-auto h-8 w-8 text-cyan-300" /><p className="mt-2 text-sm font-bold">দৈনিক উপস্থিতির রেকর্ড পাওয়া যায়নি</p></div></section>}
      {activeTab === 'results' && <section className={panel}><h2 className="font-extrabold">পরীক্ষা ও ফলাফল</h2><div className="mt-3 space-y-2">{studentReports.length ? studentReports.map((r) => <div key={r.id} className={subPanel}><div className="flex justify-between gap-3"><b>{r.reportPeriod}</b><b className="text-cyan-300">{r.examAverage}%</b></div><p className={muted}>{r.studentName} · {r.courseTitle || 'কোর্স উল্লেখ নেই'}</p></div>) : <p className={muted}>এখনো কোনো পরীক্ষার রিপোর্ট নেই।</p>}</div><p className={`${muted} mt-3`}>বিষয়ভিত্তিক IELTS/ইংরেজি দক্ষতার স্কোর আলাদাভাবে সংরক্ষিত হলে এখানে দেখানো যাবে।</p></section>}
      {activeTab === 'fees' && <section className={panel}><div className="flex items-center gap-2"><Receipt className="h-5 w-5 text-amber-300"/><h2 className="font-extrabold">ফি ও পেমেন্ট রসিদ</h2></div><p className={`${muted} mt-2`}>বর্তমান Guardian Report-এ কেবল ফি স্ট্যাটাস আছে; লেনদেন, টাকার পরিমাণ, রসিদ URL বা Pay Now API যুক্ত নেই।</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className={subPanel}><p className={muted}>রিপোর্টে পরিশোধিত</p><p className="mt-1 text-2xl font-bold text-emerald-300">{paidCount}</p></div><div className={subPanel}><p className={muted}>রিপোর্টে বকেয়া</p><p className="mt-1 text-2xl font-bold text-amber-300">{dueCount}</p></div></div></section>}
      {activeTab === 'routine' && <section className={panel}><div className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-cyan-300"/><h2 className="font-extrabold">ক্লাস রুটিন ও নোটিশ</h2></div><p className={`${muted} mt-2`}>Guardian portal-এর জন্য নির্দিষ্ট রুটিন ও ক্যাম্পাস নোটিশ API এখনো সংযুক্ত নেই।</p><div className="mt-4 rounded-xl border border-dashed border-blue-200/20 p-6 text-center"><Bell className="mx-auto h-8 w-8 text-cyan-300"/><p className="mt-2 text-sm">নতুন নোটিশ বা রুটিন পাওয়া যায়নি।</p></div></section>}
      {activeTab === 'contact' && <section className={panel}><h2 className="font-extrabold">শিক্ষক / অ্যাডভাইজর যোগাযোগ</h2><p className={`${muted} mt-2`}>সাহায্যের জন্য AEC অ্যাডভাইজরের সঙ্গে যোগাযোগ করুন।</p><div className="mt-4 flex flex-wrap gap-2">{phone && <a className="rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-white" href={`tel:+${phone.startsWith('0') ? `88${phone}` : phone}`}><Phone className="mr-2 inline h-4 w-4"/>কল করুন</a>}{whatsapp && <a className="rounded-xl bg-[#128C7E] px-4 py-3 text-sm font-bold text-white" href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle className="mr-2 inline h-4 w-4"/>WhatsApp</a>}</div></section>}
    </div>
  );
}

export function GuardianPanelView({
  user, notifications, seenNotificationIds, siteSettings,
  onMarkNotificationSeen, onMarkAllNotificationsSeen, onSignIn, onBackHome,
  onNavigateView, onProfileUpdated,
}: GuardianPanelViewProps) {
  const [reports, setReports] = useState<GuardianReport[]>([]);
  const [loadError, setLoadError] = useState('');
  const allowed = user?.role === 'guardian' || user?.role === 'admin';

  useEffect(() => {
    if (!allowed) return;
    apiClient.getGuardianOverview().then(setReports).catch((error: unknown) => {
      setLoadError(error instanceof Error ? error.message : 'রিপোর্ট লোড করা যায়নি।');
    });
  }, [allowed]);

  if (!user) return (
    <section className="mx-auto max-w-2xl px-4 py-16 text-center"><div className="rounded-2xl border border-slate-200 bg-white p-10"><Users className="mx-auto mb-3 h-9 w-9 text-emerald-600"/><h1 className="text-xl font-extrabold text-slate-900">অভিভাবক লগইন প্রয়োজন</h1><p className="mt-2 text-sm text-slate-600">সন্তানের রিপোর্ট দেখতে লগইন করুন।</p><button type="button" onClick={onSignIn} className="mt-5 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white">লগইন</button></div></section>
  );
  if (!allowed) return (
    <section className="mx-auto max-w-2xl px-4 py-16 text-center"><div className="rounded-2xl border border-rose-200 bg-white p-10"><Lock className="mx-auto mb-3 h-9 w-9 text-rose-600"/><h1 className="text-xl font-extrabold text-slate-900">অভিভাবক অ্যাকাউন্ট প্রয়োজন (403)</h1><button type="button" onClick={onBackHome} className="mt-5 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white">হোমে ফিরুন</button></div></section>
  );

  return (
    <PortalWorkspaceShell
      role={user.role} roleTitle="অভিভাবক পোর্টাল" roleBadgeOverride="GUARDIAN / অভিভাবক"
      roleSubtitle={user.email} user={user} userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl} brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl} glassSettings={siteSettings?.themeColors}
      lang="bn" navGroups={[{groupLabel:'অভিভাবক মেনু',items:[
        {id:'overview',label:'ড্যাশবোর্ড',icon:<LayoutDashboard className="h-4 w-4"/>},
        {id:'attendance',label:'উপস্থিতি',icon:<CalendarCheck className="h-4 w-4"/>},
        {id:'results',label:'পরীক্ষার ফলাফল',icon:<Award className="h-4 w-4"/>},
        {id:'fees',label:'ফি ও রসিদ',icon:<Wallet className="h-4 w-4"/>},
        {id:'routine',label:'রুটিন ও নোটিশ',icon:<Bell className="h-4 w-4"/>},
        {id:'contact',label:'যোগাযোগ',icon:<MessageCircle className="h-4 w-4"/>},
      ]}]}
      activeTab="overview" onSelectTab={() => {}}
      notifications={notifications} seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView} onVisitWebsite={onBackHome}
      onProfileUpdated={onProfileUpdated}
    >
      {loadError && <p role="alert" className="mb-3 rounded-xl border border-rose-300/20 bg-rose-500/10 p-3 text-sm text-rose-200">রিপোর্ট লোড হয়নি: {loadError}</p>}
      <GuardianContent reports={reports} hotline={siteSettings?.hotline || '01624214042'} userName={user.displayName}/>
    </PortalWorkspaceShell>
  );
}
