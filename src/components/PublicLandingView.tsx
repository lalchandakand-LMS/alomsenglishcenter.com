import { ArrowLeft, BookOpen, GraduationCap, Star, Users } from 'lucide-react';
import type { Course, SiteSettings } from '../types/lms';
import type { AppLanguage } from '../i18n/translations';

export function PublicLandingView({
  mode,
  category,
  courses,
  settings,
  onBack,
  onOpenCourse,
  lang,
}: {
  mode: 'category' | 'teachers';
  category: string;
  courses: Course[];
  settings: SiteSettings;
  onBack: () => void;
  onOpenCourse: (course: Course) => void;
  lang: AppLanguage;
}) {
  const isBn = lang === 'bn';
  const visibleCourses = courses.filter((course) => {
    if (course.trashed || !course.published) return false;
    if (mode === 'teachers' || !category || category === 'All') return true;
    return course.category.toLowerCase() === category.toLowerCase();
  });
  const teachers = (settings.teachers || []).filter((teacher) => teacher.active);
  const title = mode === 'teachers'
    ? (isBn ? 'আমাদের অভিজ্ঞ শিক্ষকমণ্ডলী' : 'Meet Our Expert Instructors')
    : (isBn ? category === 'All' ? 'সকল কোর্স' : category + ' কোর্সসমূহ' : category === 'All' ? 'Explore All Courses' : category + ' Courses');
  const subtitle = mode === 'teachers'
    ? (isBn ? 'অভিজ্ঞ মেন্টরদের সঙ্গে পরিকল্পিতভাবে শিখুন এবং নিজের লক্ষ্য অর্জন করুন।' : 'Learn with experienced mentors and move confidently toward your goals.')
    : (isBn ? 'আপনার লক্ষ্য অনুযায়ী কোর্স বেছে নিন—লাইভ ক্লাস, ভিডিও লেসন ও অনুশীলনসহ।' : 'Choose the right learning path with live classes, recorded lessons and guided practice.');

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      <section className="relative overflow-hidden bg-[#071D2A] text-white">
        <div className="absolute inset-0 opacity-40 pointer-events-none" style={{ background: 'radial-gradient(circle at 82% 15%, rgba(16,185,129,.35), transparent 35%), radial-gradient(circle at 8% 90%, rgba(14,165,233,.22), transparent 38%)' }} />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white mb-7">
            <ArrowLeft className="w-4 h-4" />{isBn ? 'হোমপেজে ফিরুন' : 'Back to Home'}
          </button>
          <p className="text-xs font-bold tracking-[.22em] uppercase text-emerald-300 mb-3">ALOM'S ENGLISH CENTER</p>
          <h1 className="max-w-4xl text-3xl sm:text-5xl font-extrabold leading-tight">{title}</h1>
          <p className="max-w-2xl mt-4 text-sm sm:text-lg text-slate-300 leading-relaxed">{subtitle}</p>
          <div className="mt-7 flex flex-wrap gap-3 text-xs font-semibold">
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2 inline-flex items-center gap-2"><BookOpen className="w-4 h-4"/> {isBn ? 'গাইডেড লার্নিং' : 'Guided Learning'}</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-4 py-2 inline-flex items-center gap-2"><Users className="w-4 h-4"/> {isBn ? 'শিক্ষার্থী-কেন্দ্রিক' : 'Student Focused'}</span>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-9 sm:py-12">
        {mode === 'teachers' ? (
          teachers.length ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {teachers.map((teacher) => (
                <article key={teacher.id} className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg transition-shadow">
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    {teacher.imageUrl ? <img src={teacher.imageUrl} alt={teacher.name} loading="lazy" className="w-full h-full object-cover"/> : <div className="w-full h-full flex items-center justify-center"><GraduationCap className="w-12 h-12 text-slate-300"/></div>}
                  </div>
                  <div className="p-4">
                    <h2 className="font-extrabold text-sm sm:text-base">{teacher.name}</h2>
                    <p className="text-xs text-emerald-700 font-semibold mt-1">{teacher.title}</p>
                    <p className="text-xs text-slate-500 mt-2">{teacher.specialty}</p>
                    <div className="flex items-center justify-between gap-2 mt-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500"/>{teacher.rating.toFixed(1)}</span>
                      <span>{teacher.studentsCount.toLocaleString()} {isBn ? 'শিক্ষার্থী' : 'learners'}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-slate-500">{isBn ? 'শিক্ষকদের তথ্য শিগগিরই প্রকাশ করা হবে।' : 'Instructor profiles will be published soon.'}</div>
        ) : (
          visibleCourses.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleCourses.map((course) => (
                <article key={course.id} className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all">
                  <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                    {course.thumbnailUrl ? <img src={course.thumbnailUrl} alt={isBn ? course.titleBn || course.title : course.title} loading="lazy" className="w-full h-full object-cover"/> : <div className="w-full h-full flex items-center justify-center"><BookOpen className="w-12 h-12 text-slate-300"/></div>}
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">{course.category}</p>
                    <h2 className="mt-2 font-extrabold text-lg leading-snug">{isBn ? course.titleBn || course.title : course.title}</h2>
                    <p className="mt-2 text-sm text-slate-500 line-clamp-2">{isBn ? course.subtitleBn || course.subtitle : course.subtitle}</p>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <strong className="text-emerald-700">৳{course.priceBdt.toLocaleString('en-BD')}</strong>
                      <button type="button" onClick={() => onOpenCourse(course)} className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5">{isBn ? 'বিস্তারিত দেখুন' : 'View Details'}</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-slate-500">{isBn ? 'এই ক্যাটাগরিতে এখনো কোনো প্রকাশিত কোর্স নেই।' : 'No published courses are available in this category yet.'}</div>
        )}
      </section>
    </div>
  );
}
