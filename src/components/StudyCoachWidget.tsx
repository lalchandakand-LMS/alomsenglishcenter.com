import { useState } from 'react';
import { ArrowRight, BookOpenCheck, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient';
import type { Course } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';

interface ChatMessage {
  id: string;
  role: 'user' | 'mentor';
  text: string;
  recommendedCourseIds?: string[];
}

export function StudyCoachWidget({
  lang,
  courses = [],
  onOpenCourse,
}: {
  lang: AppLanguage;
  courses?: Course[];
  onOpenCourse?: (course: Course) => void;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'mentor',
      text:
        lang === 'bn'
          ? 'আসসালামু আলাইকুম! IELTS রাইটিং, ইংলিশ গ্রামার বা কোর্স বাছাই সম্পর্কে যেকোনো প্রশ্ন করুন।'
          : 'Welcome! Ask any question about IELTS strategy, English grammar, or batch schedules.',
    },
  ]);

  const sendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    setInput('');
    setBusy(true);
    try {
      const res = await apiClient.askStudyCoach(text, lang);
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'mentor',
          text: res.answer,
          recommendedCourseIds: res.recommendedCourseIds,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'mentor',
          text:
            lang === 'bn'
              ? 'দুঃখিত, স্টাডি গাইড এই মুহূর্তে সংযোগ পায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।'
              : 'Unable to reach study guide right now. Please try again in a moment.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div
          role="dialog"
          aria-label="Academic Study Coach"
          className="w-80 sm:w-96 rounded-2xl bg-[#0B1221] border border-white/15 shadow-2xl overflow-hidden text-white"
        >
          <div className="px-4 py-3 bg-[#10281E] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-emerald-400" />
              <p className="text-xs font-extrabold">
                {lang === 'bn' ? 'একাডেমিক স্টাডি মেন্টর' : 'Academic Study Guide'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close study mentor"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 h-72 overflow-y-auto space-y-2.5 text-xs">
            {messages.map((m) => {
              const recommended = (m.recommendedCourseIds || [])
                .map((id) => courses.find((c) => c.id === id))
                .filter((c): c is Course => Boolean(c));
              return (
                <div
                  key={m.id}
                  className={`p-2.5 rounded-xl max-w-[88%] leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-auto bg-[#1CAB55] text-white'
                      : 'mr-auto bg-white/[0.06] border border-white/10 text-slate-200'
                  }`}
                >
                  <p>{m.text}</p>
                  {recommended.length > 0 && onOpenCourse && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {recommended.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onOpenCourse(c);
                            setOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{c.title}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={sendPrompt} className="p-2.5 border-t border-white/10 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === 'bn' ? 'গ্রামার বা IELTS প্রশ্ন লিখুন...' : 'Ask grammar or IELTS...'}
              className="flex-1 h-9 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={busy}
              aria-label="Send study question"
              className="w-9 h-9 rounded-xl bg-[#1CAB55] hover:bg-emerald-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-4 py-3 rounded-full bg-[#1CAB55] hover:bg-emerald-600 text-white text-xs font-extrabold shadow-xl shadow-emerald-600/30 inline-flex items-center gap-2 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span>{lang === 'bn' ? 'স্টাডি হেল্প' : 'Study Guide'}</span>
        </button>
      )}
    </div>
  );
}
