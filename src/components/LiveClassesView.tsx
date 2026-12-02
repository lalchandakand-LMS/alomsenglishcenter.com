import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, ExternalLink, Radio, TicketCheck, Users, Video } from 'lucide-react';
import type { LiveClass } from '../types/lms';
import { toLocalizedDigits, UI_COPY, type AppLanguage } from '../i18n/translations';
import { apiClient } from '../lib/apiClient';
import { computeLiveClassStatus, isSafeExternalHttpUrl } from '../utils/lmsLogic';

interface LiveClassesViewProps {
  liveClasses: LiveClass[];
  bookedLiveClassIds?: string[];
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onSeatBooked?: (liveClassId: string, seatsBooked: number) => void;
  lang: AppLanguage;
}

export function LiveClassesView({
  liveClasses,
  bookedLiveClassIds = [],
  isSignedIn,
  onRequireSignIn,
  onSeatBooked,
  lang,
}: LiveClassesViewProps) {
  const t = UI_COPY[lang].live;
  const bookedSet = new Set(bookedLiveClassIds);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [bookingNotice, setBookingNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleBookSeat = async (session: LiveClass) => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setBookingId(session.id);
    setBookingNotice(null);
    try {
      const res = await apiClient.bookLiveClass(session.id);
      onSeatBooked?.(session.id, res.seatsBooked);
      setBookingNotice({
        type: 'success',
        text:
          lang === 'bn'
            ? `"${session.title}" সেশনে আপনার সিট সংরক্ষিত হয়েছে।`
            : `Seat reserved for "${session.title}".`,
      });
    } catch (err) {
      setBookingNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reserve seat.',
      });
    } finally {
      setBookingId(null);
    }
  };


  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#1CAB55]">{t.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-extrabold text-white tracking-tight">
          {t.heading}
        </h1>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">{t.subheading}</p>
      </div>

      {bookingNotice && (
        <div
          className={`mt-6 rounded-xl px-4 py-3 text-xs font-semibold border ${
            bookingNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {bookingNotice.text}
        </div>
      )}


      {liveClasses.length === 0 ? (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          {t.empty}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {liveClasses.map((session) => {
            const bookedCount = session.seatsBooked || 0;
            const totalSeats = session.seatsTotal || 150;
            const seatsLeft = Math.max(0, totalSeats - bookedCount);
            const isReserved = bookedSet.has(session.id);
            const hasSafeMeetingUrl = isSafeExternalHttpUrl(session.meetingLink);
            const liveStatus = computeLiveClassStatus(session);

            return (
              <article
                key={session.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                          liveStatus === 'live'
                            ? 'bg-rose-600 text-white animate-pulse'
                            : liveStatus === 'completed'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {liveStatus === 'live' && <Radio className="w-3 h-3" />}
                        <span>
                          {liveStatus === 'live'
                            ? lang === 'bn'
                              ? 'এখন লাইভ'
                              : 'LIVE NOW'
                            : liveStatus === 'completed'
                              ? lang === 'bn'
                                ? 'সম্পন্ন'
                                : 'COMPLETED'
                              : lang === 'bn'
                                ? 'আসন্ন'
                                : 'UPCOMING'}
                        </span>
                      </span>
                      {session.platform && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                          {session.platform}
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums">
                      {toLocalizedDigits(seatsLeft, lang)} {t.seatsLeft}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#1CAB55]">
                    {session.track}
                    {session.branchName ? ` · ${session.branchName}` : ''}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900 leading-snug">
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
                    disabled={isReserved || seatsLeft <= 0 || bookingId === session.id}
                    onClick={() => void handleBookSeat(session)}
                    className={`w-full sm:w-auto py-2.5 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                      isReserved
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : seatsLeft <= 0
                          ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isReserved ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'সিট বুকড' : 'Reserved'}</span>
                      </>
                    ) : (
                      <>
                        <TicketCheck className="w-3.5 h-3.5" />
                        <span>
                          {bookingId === session.id
                            ? lang === 'bn'
                              ? 'বুক হচ্ছে...'
                              : 'Booking...'
                            : seatsLeft <= 0
                              ? lang === 'bn'
                                ? 'সিট পূর্ণ'
                                : 'Full'
                              : lang === 'bn'
                                ? 'সিট বুক করুন'
                                : 'Reserve Seat'}
                        </span>
                      </>
                    )}
                  </button>

                  {hasSafeMeetingUrl ? (
                    <a
                      href={session.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        if (!isSignedIn) {
                          event.preventDefault();
                          onRequireSignIn();
                        }
                      }}
                      aria-label={`Join live class ${session.title}`}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-[#1CAB55] hover:bg-[#169148] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'ক্লাসে জয়েন করুন' : 'Join Live Class'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="w-full py-2.5 px-3.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold text-center">
                      {lang === 'bn' ? 'ক্লাসের লিংক এখনো দেওয়া হয়নি' : 'Meeting link not available yet'}
                    </span>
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
