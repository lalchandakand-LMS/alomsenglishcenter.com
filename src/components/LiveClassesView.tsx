import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, ExternalLink, Users, Video } from 'lucide-react';
import type { AttendanceRecord, LiveClass } from '../types/lms';
import { apiClient } from '../lib/apiClient';
import { toLocalizedDigits, UI_COPY, type AppLanguage } from '../i18n/translations';

interface LiveClassesViewProps {
  liveClasses: LiveClass[];
  attendanceRecords?: AttendanceRecord[];
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  lang: AppLanguage;
}

export function LiveClassesView({
  liveClasses,
  attendanceRecords = [],
  isSignedIn,
  onRequireSignIn,
  lang,
}: LiveClassesViewProps) {
  const [bookedIds, setBookedIds] = useState<Record<string, boolean>>({});
  const [attendanceBanner, setAttendanceBanner] = useState<string | null>(null);
  const t = UI_COPY[lang].live;

  const isEnrolledInSession = (session: LiveClass) => {
    if (bookedIds[session.id]) return true;
    return attendanceRecords.some(
      (r) => r.courseTitle?.toLowerCase() === session.title.toLowerCase()
    );
  };

  const enrollAndMarkAttendance = async (session: LiveClass) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setBookedIds((prev) => ({ ...prev, [session.id]: true }));
    try {
      await apiClient.markOnlineAttendance({
        liveClassId: session.id,
        courseTitle: session.title,
        branchName: session.branchName,
      });
      setAttendanceBanner(
        lang === 'bn'
          ? `"${session.title}" ক্লাসে উপস্থিতি (Attendance) সফলভাবে যুক্ত হয়েছে!`
          : `Attendance enrolled for "${session.title}".`
      );
    } catch {
      // ignore duplicate
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#1CAB55]">{t.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-extrabold text-slate-900 tracking-tight">
          {t.heading}
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t.subheading}</p>
      </div>

      {attendanceBanner && (
        <div
          data-testid="live-attendance-banner"
          className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{attendanceBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setAttendanceBanner(null)}
            className="text-emerald-700 underline cursor-pointer"
          >
            {lang === 'bn' ? 'ঠিক আছে' : 'Dismiss'}
          </button>
        </div>
      )}

      {liveClasses.length === 0 ? (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          {t.empty}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {liveClasses.map((session) => {
            const isBooked = isEnrolledInSession(session);
            const bookedCount = (session.seatsBooked || 0) + (bookedIds[session.id] ? 1 : 0);
            const totalSeats = session.seatsTotal || 150;
            const seatsLeft = Math.max(0, totalSeats - bookedCount);

            return (
              <article
                key={session.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-[#1CAB55]">
                      {session.track}
                      {session.branchName ? ` · ${session.branchName}` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {toLocalizedDigits(seatsLeft, lang)} {t.seatsLeft}
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-lg font-bold text-slate-900 leading-snug">
                    {session.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {t.mentor}{' '}
                    <span className="font-semibold text-slate-800">{session.instructorName}</span>
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{session.scheduledAtLabel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono tabular-nums">
                        {toLocalizedDigits(session.durationMinutes, lang)} {t.minutes}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono tabular-nums">
                        {toLocalizedDigits(bookedCount, lang)} / {toLocalizedDigits(totalSeats, lang)} {t.registered}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    data-testid={`enroll-attendance-${session.id}`}
                    onClick={() => void enrollAndMarkAttendance(session)}
                    className={`flex-1 py-2.5 px-3.5 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      isBooked
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : 'bg-slate-900 text-white hover:bg-[#1CAB55]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {isBooked
                        ? lang === 'bn'
                          ? 'উপস্থিতি নিশ্চিত ✓'
                          : 'Attendance Enrolled ✓'
                        : lang === 'bn'
                          ? 'উপস্থিতি যুক্ত করুন'
                          : 'Enroll Attendance'}
                    </span>
                  </button>

                  {session.meetingLink && (
                    <a
                      href={session.meetingLink}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => void enrollAndMarkAttendance(session)}
                      aria-label={`Join live class ${session.title}`}
                      className="py-2.5 px-3.5 rounded-xl bg-[#1CAB55] hover:bg-[#169148] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'ক্লাসে জয়েন করুন' : 'Join Live'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
