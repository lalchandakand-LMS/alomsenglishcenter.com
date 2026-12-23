import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  HelpCircle,
  Lock,
  PlayCircle,
  Radio,
  ShieldCheck,
  Smartphone,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Assignment,
  Course,
  Enrollment,
  LiveClass,
  PaymentGatewayOption,
  PaymentMethodId,
  SiteSettings,
  SyllabusItem,
} from '../types/lms';
import { SEED_SITE_SETTINGS } from '../data/seedCatalog';
import { apiClient, type CheckoutQuote } from '../lib/apiClient';
import {
  resolveCdnImageUrl,
  summarizeCourseContentBreakdown,
  isStoreProductCategory,
} from '../utils/lmsLogic';
import {
  formatLocalizedBdt,
  getCategoryLabel,
  getLevelLabel,
  getLocalizedCourseFields,
  toLocalizedDigits,
  UI_COPY,
  type AppLanguage,
} from '../i18n/translations';

interface CourseDetailViewProps {
  course: Course;
  enrollment: Enrollment | undefined;
  liveClasses?: LiveClass[];
  siteSettings?: SiteSettings;
  isSignedIn: boolean;
  onBack: () => void;
  onOpenClassroom: (course: Course, initialLessonId?: string) => void;
  onCheckoutCompleted: (enrollment?: Enrollment) => Promise<void> | void;
  onSignIn: () => void;
  lang: AppLanguage;
}

function getMethodIcon(id: PaymentMethodId) {
  switch (id) {
    case 'bkash':
    case 'nagad':
    case 'rocket':
      return <Smartphone className="w-4 h-4 shrink-0" />;
    case 'sslcommerz':
      return <ShieldCheck className="w-4 h-4 shrink-0" />;
    case 'card':
      return <CreditCard className="w-4 h-4 shrink-0" />;
    case 'bank':
      return <Building2 className="w-4 h-4 shrink-0" />;
    case 'offline':
    default:
      return <Wallet className="w-4 h-4 shrink-0" />;
  }
}

export function CourseDetailView({
  course,
  enrollment,
  liveClasses = [],
  siteSettings,
  isSignedIn,
  onBack,
  onOpenClassroom,
  onCheckoutCompleted,
  onSignIn,
  lang,
}: CourseDetailViewProps) {
  const [promoInput, setPromoInput] = useState('');
  const [serverQuote, setServerQuote] = useState<CheckoutQuote | null>(null);
  const [promoStatus, setPromoStatus] = useState<string | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [contentFilter, setContentFilter] = useState<'all' | 'video' | 'quiz' | 'reading'>('all');
  const [courseAssignments, setCourseAssignments] = useState<Assignment[]>([]);
  useEffect(() => {
    let current = true;
    if (!isSignedIn || enrollment?.status !== 'active') {
      setCourseAssignments([]);
      return () => { current = false; };
    }
    apiClient.getCourseAssignments(course.id)
      .then((items) => { if (current) setCourseAssignments(items); })
      .catch(() => { if (current) setCourseAssignments([]); });
    return () => { current = false; };
  }, [course.id, isSignedIn, enrollment?.status]);

  const enabledGateways: PaymentGatewayOption[] = (
    siteSettings?.paymentGateways && siteSettings.paymentGateways.length > 0
      ? siteSettings.paymentGateways
      : SEED_SITE_SETTINGS.paymentGateways!
  ).filter((g) => g.enabled);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>(
    enabledGateways[0]?.id || 'bkash'
  );
  const [studentPhone, setStudentPhone] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    txReference: string;
    amountBdt: number;
    gateway: string;
    status: 'pending' | 'verified';
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const t = UI_COPY[lang].detail;
  const localized = getLocalizedCourseFields(course, lang);
  const cdnBaseUrl = siteSettings?.seoMeta?.cdnBaseUrl;

  const matchingLiveClasses = liveClasses.filter(
    (lc) =>
      !lc.trashed &&
      (lc.track.toLowerCase() === course.category.toLowerCase() ||
        lc.title.toLowerCase().includes(course.category.toLowerCase()))
  );
  const breakdown = summarizeCourseContentBreakdown(course, [], matchingLiveClasses.length);

  const syllabus = (course.syllabusSummary || []).filter((item) =>
    contentFilter === 'all' ? true : item.type === contentFilter
  );
  const groupedModules = syllabus.reduce<Record<string, SyllabusItem[]>>((acc, item) => {
    const mod = item.moduleTitle || 'Curriculum';
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(item);
    return acc;
  }, {});

  const payableBdt = serverQuote ? serverQuote.payableBdt : course.priceBdt;
  const savingsBdt = serverQuote ? serverQuote.savingsBdt : 0;
  const appliedCouponCode = serverQuote?.couponCode || '';
  const isStoreProduct = isStoreProductCategory(course.category);
  const storeOutOfStock = isStoreProduct && (course.stockQuantity === null || course.stockQuantity === undefined || course.stockQuantity < 1);



  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoInput.trim();
    if (!cleaned) {
      setServerQuote(null);
      setPromoStatus(
        lang === 'bn'
          ? 'ALOM20 এর মতো প্রোমো কোড লিখুন।'
          : 'Enter a promo code such as ALOM20.'
      );
      return;
    }
    setApplyingPromo(true);
    setPromoStatus(null);
    try {
      const check = await apiClient.validateCoupon(cleaned, course.id);
      if (check.valid && check.quote) {
        setServerQuote(check.quote);
        setPromoStatus(
          lang === 'bn'
            ? `প্রোমো ${check.code} প্রয়োগ হয়েছে (${toLocalizedDigits(check.discountPercent, 'bn')}% ছাড়)।`
            : `Promo ${check.code} applied (${check.discountPercent}% off).`
        );
      } else {
        setServerQuote(null);
        setPromoStatus(
          lang === 'bn'
            ? 'কোডটি সঠিক নয় বা মেয়াদ শেষ। ALOM20 ব্যবহার করে দেখুন।'
            : 'Code not found or expired. Try ALOM20.'
        );
      }
    } catch {
      setServerQuote(null);
      setPromoStatus(lang === 'bn' ? 'প্রোমো যাচাই করা যায়নি।' : 'Unable to validate coupon.');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleEnrollClick = async () => {
    if (storeOutOfStock) {
      setPromoStatus(lang === 'bn' ? 'এই পণ্যটি বর্তমানে স্টকে নেই।' : 'This product is currently out of stock.');
      return;
    }
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setSubmittedReceipt(null);
    setCheckoutError(null);
    setEnrolling(true);
    try {
      // Refresh authoritative server quote before opening checkout or enrolling free
      const quote = await apiClient.getCheckoutQuote(course.id, promoInput.trim() || undefined);
      setServerQuote(quote);

      if (quote.payableBdt === 0) {
        const res = await apiClient.submitCheckout({
          courseId: course.id,
          couponCode: quote.couponCode || undefined,
          gateway: 'free',
        });
        await onCheckoutCompleted(res.enrollment);
        return;
      }
      setCheckoutOpen(true);
    } catch (err) {
      setPromoStatus(err instanceof Error ? err.message : 'Unable to prepare checkout.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trxClean = transactionId.trim();
    if (selectedMethod !== 'offline' && trxClean.length < 4) {
      setCheckoutError(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক Transaction ID / রেফারেন্স নম্বর দিন।'
          : 'Please enter a valid Transaction ID or Payment Reference.'
      );
      return;
    }
    setCheckoutError(null);
    setEnrolling(true);
    try {
      const res = await apiClient.submitCheckout({
        courseId: course.id,
        couponCode: appliedCouponCode || undefined,
        gateway: selectedMethod,
        txId: trxClean || undefined,
        studentPhone: studentPhone.trim() || undefined,
        branchId: branchId || undefined,
      });
      setSubmittedReceipt({
        txReference: res.txReference,
        amountBdt: res.quote.payableBdt,
        gateway: selectedMethod,
        status: res.status,
      });
      setTransactionId('');
      await onCheckoutCompleted(res.enrollment);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit payment.');
    } finally {
      setEnrolling(false);
    }
  };

  const activeGateway =
    enabledGateways.find((g) => g.id === selectedMethod) || enabledGateways[0];

  const getLessonIcon = (type: SyllabusItem['type']) => {
    if (type === 'quiz') return <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />;
    if (type === 'reading') return <FileText className="w-4 h-4 text-sky-600 shrink-0" />;
    return <PlayCircle className="w-4 h-4 text-emerald-600 shrink-0" />;
  };

  return (
    <div className="aec-course-detail-dark min-h-screen pb-16">
      <style>{`
        .aec-course-detail-dark { background:#05070b !important; color:#f8fafc !important; }
        .aec-course-detail-dark [class~="bg-white"],
        .aec-course-detail-dark [class~="bg-slate-50"],
        .aec-course-detail-dark [class~="bg-slate-100"],
        .aec-course-detail-dark [class~="bg-slate-200"],
        .aec-course-detail-dark [class~="bg-white/95"],
        .aec-course-detail-dark [class~="bg-white/90"] {
          background:linear-gradient(145deg,rgba(255,255,255,.075),rgba(255,255,255,.025) 58%,rgba(0,0,0,.22)),rgba(12,10,14,.82) !important;
          border-color:rgba(255,255,255,.16) !important;
          color:#f8fafc !important;
          box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 10px 28px rgba(0,0,0,.24);
        }
        .aec-course-detail-dark button.bg-white { background:#1CAB55 !important; color:#fff !important; }
        .aec-course-detail-dark [class~="text-slate-900"],
        .aec-course-detail-dark [class~="text-slate-800"],
        .aec-course-detail-dark [class~="text-slate-700"] { color:#f1f5f9 !important; }
        .aec-course-detail-dark [class~="text-slate-600"],
        .aec-course-detail-dark [class~="text-slate-500"] { color:#aab6c7 !important; }
        .aec-course-detail-dark [class*="border-slate-"] { border-color:rgba(255,255,255,.14) !important; }
        .aec-course-detail-dark input,.aec-course-detail-dark select,.aec-course-detail-dark textarea { background:#0c1424 !important; color:#f8fafc !important; border-color:rgba(255,255,255,.18) !important; }
        .aec-course-detail-dark input::placeholder,.aec-course-detail-dark textarea::placeholder { color:#94a3b8 !important; }
      `}</style>
      <div className="bg-[#0B1221] text-white py-10 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.back}</span>
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400">
                <span className="font-semibold">{getCategoryLabel(course.category, lang)}</span>
                <span aria-hidden="true">·</span>
                <span>{getLevelLabel(course.level, lang)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{localized.durationLabel}</span>
              </div>
              <h1 className="mt-3 break-words [overflow-wrap:anywhere] text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white text-balance">
                {localized.title}
              </h1>
              {isStoreProduct && <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold ${storeOutOfStock ? 'bg-rose-500/15 text-rose-300' : course.stockQuantity! <= (course.lowStockThreshold ?? 5) ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>{storeOutOfStock ? (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock') : (lang === 'bn' ? `মজুত আছে: ${toLocalizedDigits(course.stockQuantity!, lang)}টি` : `In stock: ${course.stockQuantity}`)}</p>}
              <p className="mt-3 text-base text-slate-300 leading-relaxed max-w-2xl">
                {localized.subtitle}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-sm text-slate-300">
                <div>
                  <span className="text-slate-400">{t.instructor} </span>
                  <span className="font-semibold text-white">{localized.instructorName}</span>
                  {course.instructorTitle && (
                    <span className="text-slate-400"> ({course.instructorTitle})</span>
                  )}
                </div>
                <div className="font-mono tabular-nums text-xs text-slate-300">
                  {course.enrolledCount && course.enrolledCount > 0 ? (
                    <span>{toLocalizedDigits(course.enrolledCount.toLocaleString('en-US'), lang)} {t.enrolled}</span>
                  ) : (
                    <span>{lang === 'bn' ? 'নতুন কোর্স' : 'New course'}</span>
                  )}
                  {course.rating && course.rating > 0 ? (
                    <span> · {t.rating} {toLocalizedDigits(course.rating, lang)}/{toLocalizedDigits(5, lang)}</span>
                  ) : null}
                </div>
              </div>


            </div>

            <div className="lg:col-span-4 bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden">
              <div className="aspect-[16/9] bg-slate-900 overflow-hidden">
                {course.thumbnailUrl && !imgError ? (
                  <img
                    src={resolveCdnImageUrl(course.thumbnailUrl, cdnBaseUrl)}
                    alt={localized.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-900 to-rose-950 p-5 flex items-end text-white">
                    <p className="font-bold text-sm">{localized.title}</p>
                  </div>
                )}
              </div>

              <div className="p-6">
                {enrollment && enrollment.status === 'active' ? (
                  <div>
                    <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {toLocalizedDigits(enrollment.progressPercent, lang)}% {t.complete}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenClassroom(course)}
                      className="mt-4 w-full py-3 px-4 bg-[#1CAB55] hover:bg-[#169148] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {t.enterClassroom}
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                        {payableBdt === 0
                          ? UI_COPY[lang].catalog.freeLabel
                          : formatLocalizedBdt(payableBdt, lang)}
                      </span>
                      {course.originalPriceBdt && course.originalPriceBdt > payableBdt && (
                        <span className="text-sm text-slate-400 line-through font-mono tabular-nums">
                          {formatLocalizedBdt(course.originalPriceBdt, lang)}
                        </span>
                      )}
                    </div>
                    {savingsBdt > 0 && (
                      <p className="mt-1 text-xs font-medium text-emerald-700 font-mono tabular-nums">
                        {lang === 'bn'
                          ? `${appliedCouponCode} কোডে সাশ্রয় ${formatLocalizedBdt(savingsBdt, 'bn')}`
                          : `You save ${formatLocalizedBdt(savingsBdt, 'en')} with ${appliedCouponCode}`}
                      </p>
                    )}

                    <form onSubmit={handleApplyPromo} className="mt-4 flex gap-2">
                      <label htmlFor="promo-code-input" className="sr-only">
                        Promo code
                      </label>
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="promo-code-input"
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder={t.promoPlaceholder}
                          className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg text-xs uppercase font-mono focus:outline-none focus:border-[#1CAB55]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={applyingPromo}
                        className="px-3 h-9 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {applyingPromo ? t.checking : t.apply}
                      </button>
                    </form>
                    {promoStatus && (
                      <p
                        className={`mt-1.5 text-xs ${
                          serverQuote?.discountPercent ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {promoStatus}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={handleEnrollClick}
                      disabled={enrolling || storeOutOfStock}
                      className="mt-5 w-full py-3 px-4 bg-[#1CAB55] hover:bg-[#169148] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {storeOutOfStock ? (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock') : enrolling
                        ? t.enrolling
                        : isSignedIn
                          ? t.enrollNow
                          : t.signInToEnroll}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenClassroom(course)}
                      className="mt-2.5 w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {t.tryPreview}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-10">
        <div
          data-testid="course-content-breakdown"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8"
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3.5 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <PlayCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold font-mono text-slate-900">
                {toLocalizedDigits(breakdown.recordedCount, lang)}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'রেকর্ডেড ক্লাস' : 'Recorded Classes'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3.5 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold font-mono text-slate-900">
                {toLocalizedDigits(breakdown.liveCount, lang)}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'লাইভ ক্লাস ও সলভ' : 'Live Sessions'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3.5 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold font-mono text-slate-900">
                {toLocalizedDigits(breakdown.examCount, lang)}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'অনলাইন পরীক্ষা ও কুইজ' : 'Exams & Quizzes'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3.5 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold font-mono text-slate-900">
                {toLocalizedDigits(breakdown.notesCount, lang)}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'লেকচার শিট ও নোটস' : 'Lecture Notes & PDF'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{t.syllabusTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">{t.syllabusSubtitle}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', labelBn: 'সকল কনটেন্ট', labelEn: 'All' },
                    { id: 'video', labelBn: 'রেকর্ডেড ক্লাস', labelEn: 'Recorded' },
                    { id: 'quiz', labelBn: 'পরীক্ষা / কুইজ', labelEn: 'Exams' },
                    { id: 'reading', labelBn: 'লেকচার নোট', labelEn: 'Notes' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setContentFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      contentFilter === tab.id
                        ? 'bg-[#1CAB55] border-[#1CAB55] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {lang === 'bn' ? tab.labelBn : tab.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {(course.description || course.learningOutcomes?.length || course.requirements?.length || course.targetAudience?.length) && <section className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-5">
              {course.description && <div><h2 className="text-base font-extrabold">{lang === 'bn' ? 'কোর্স সম্পর্কে' : 'About this course'}</h2><p className="mt-2 text-sm text-slate-300 leading-7 whitespace-pre-line">{course.description}</p></div>}
              {course.learningOutcomes?.length ? <div><h3 className="text-sm font-bold">{lang === 'bn' ? 'আপনি যা শিখবেন' : 'What you will learn'}</h3><ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">{course.learningOutcomes.map((item, index) => <li key={index} className="flex items-start gap-2 text-xs text-slate-300"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />{item}</li>)}</ul></div> : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {course.requirements?.length ? <div><h3 className="text-sm font-bold">{lang === 'bn' ? 'যা জানা প্রয়োজন' : 'Requirements'}</h3><ul className="mt-2 space-y-1.5">{course.requirements.map((item, index) => <li key={index} className="text-xs text-slate-300">• {item}</li>)}</ul></div> : null}
                {course.targetAudience?.length ? <div><h3 className="text-sm font-bold">{lang === 'bn' ? 'কারা এই কোর্স করবেন' : 'Who this course is for'}</h3><ul className="mt-2 space-y-1.5">{course.targetAudience.map((item, index) => <li key={index} className="text-xs text-slate-300">• {item}</li>)}</ul></div> : null}
              </div>
            </section>}
            {courseAssignments.length > 0 && <section className="rounded-2xl border border-sky-400/20 bg-sky-500/5 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2"><h2 className="text-base font-extrabold">{lang === 'bn' ? 'কোর্স অ্যাসাইনমেন্ট' : 'Course Assignments'}</h2><span className="text-[10px] text-sky-300">{courseAssignments.length}</span></div>
              {courseAssignments.map((assignment) => <article key={assignment.id} className="rounded-xl border border-white/10 bg-white/5 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{assignment.title}</h3><span className="text-[10px] text-slate-400">{assignment.maxMarks} marks{assignment.dueDate ? ` · Due ${assignment.dueDate}` : ''}</span></div>{assignment.lessonTitle && <p className="mt-1 text-[10px] text-sky-300">{lang === 'bn' ? 'লেকচার' : 'Lesson'}: {assignment.lessonTitle}</p>}<p className="mt-2 text-xs text-slate-300 whitespace-pre-line">{assignment.instructions}</p><p className="mt-2 text-[10px] text-slate-400">{lang === 'bn' ? 'জমা দিতে Student Dashboard-এর Assignments অংশে যান।' : 'Submit from the Assignments area in your Student Dashboard.'}</p></article>)}
            </section>}
            <div className="mt-6 space-y-6">
              {Object.entries(groupedModules).length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                  {lang === 'bn'
                    ? 'এই ফিল্টারে কোনো লেসন পাওয়া যায়নি।'
                    : 'No lessons match this filter yet.'}
                </div>
              ) : (
                Object.entries(groupedModules).map(([moduleTitle, items]) => (
                  <section
                    key={moduleTitle}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{moduleTitle}</h3>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {toLocalizedDigits(items.length, lang)} {UI_COPY[lang].catalog.lessonsUnit}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {items.map((item) => {
                        const canOpen = enrollment?.status === 'active' || item.isFreePreview;
                        return (
                          <div
                            key={item.id}
                            className="px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              {getLessonIcon(item.type)}
                              <div className="min-w-0">
                                <p className="break-words [overflow-wrap:anywhere] text-sm font-medium text-slate-900">
                                  {item.title}
                                </p>
                                <p className="text-xs text-slate-500 font-mono tabular-nums">
                                  {item.type.toUpperCase()} · {item.durationLabel}
                                  {item.isFreePreview && !enrollment ? ` · ${t.freePreview}` : ''}
                                </p>
                              </div>
                            </div>

                            {canOpen ? (
                              <button
                                type="button"
                                onClick={() => onOpenClassroom(course, item.id)}
                                className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {t.openLesson}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-400 whitespace-nowrap shrink-0">
                                <Lock className="w-3.5 h-3.5" />
                                <span>{t.locked}</span>
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center gap-2 text-rose-600 text-xs font-bold uppercase tracking-wider">
                <Radio className="w-4 h-4" />
                <span>{lang === 'bn' ? 'আসন্ন লাইভ ক্লাস ও রুটিন' : 'Live Class Schedule'}</span>
              </div>
              {matchingLiveClasses.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  {lang === 'bn'
                    ? 'সাপ্তাহিক লাইভ ক্লাসের সময়সূচি ভর্তির পর স্টুডেন্ট প্যানেলে পাওয়া যাবে।'
                    : 'Weekly live session timetable unlocks inside your Student Workspace upon enrollment.'}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {matchingLiveClasses.slice(0, 4).map((lc) => (
                    <div
                      key={lc.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                    >
                      <p className="font-bold text-slate-900">{lc.title}</p>
                      <p className="text-slate-600 inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lc.scheduledAtLabel}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {lc.instructorName} · {lc.branchName}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {checkoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-xl w-full shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#0B1221] text-white flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
                  {lang === 'bn' ? 'নিরাপদ পেমেন্ট চেকআউট' : 'Server-Verified Checkout'}
                </p>
                <h2 id="checkout-modal-title" className="min-w-0 max-w-full whitespace-normal break-words [overflow-wrap:anywhere] text-base font-extrabold">
                  {localized.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close checkout"
                onClick={() => setCheckoutOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submittedReceipt ? (
              <div className="p-6 space-y-4">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      {submittedReceipt.status === 'verified'
                        ? lang === 'bn'
                          ? 'পেমেন্ট যাচাই সম্পন্ন ও কোর্স আনলক হয়েছে!'
                          : 'Payment Verified & Course Unlocked!'
                        : lang === 'bn'
                          ? 'পেমেন্ট রিকোয়েস্ট জমা হয়েছে (যাচাই অপেক্ষমাণ)'
                          : 'Payment Submitted — Pending Admin Verification'}
                    </h3>
                    <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                      {lang === 'bn'
                        ? `রসিদ নম্বর: ${submittedReceipt.txReference} · প্রদেয় ফি: ${formatLocalizedBdt(submittedReceipt.amountBdt, 'bn')} · মাধ্যম: ${submittedReceipt.gateway.toUpperCase()}।`
                        : `Reference: ${submittedReceipt.txReference} · Authoritative Amount: ${formatLocalizedBdt(submittedReceipt.amountBdt, 'en')} via ${submittedReceipt.gateway.toUpperCase()}.`}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  </button>
                  {submittedReceipt.status === 'verified' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutOpen(false);
                        onOpenClassroom(course);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#1CAB55] hover:bg-[#169148] text-white text-xs font-bold cursor-pointer"
                    >
                      {t.enterClassroom}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500">
                      {lang === 'bn' ? 'সর্বমোট প্রদেয় ফি' : 'Authoritative Total Payable'}
                    </p>
                    {appliedCouponCode && (
                      <p className="text-[11px] font-semibold text-emerald-700">
                        {appliedCouponCode} ({toLocalizedDigits(serverQuote?.discountPercent || 0, lang)}% OFF)
                      </p>
                    )}
                  </div>
                  <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                    {formatLocalizedBdt(payableBdt, lang)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    {lang === 'bn' ? 'পেমেন্ট মাধ্যম নির্বাচন করুন' : 'Select Payment Method'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {enabledGateways.map((gw) => {
                      const active = gw.id === selectedMethod;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          onClick={() => {
                            setSelectedMethod(gw.id);
                            setCheckoutError(null);
                          }}
                          className={`px-3 py-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1CAB55] bg-emerald-50 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {getMethodIcon(gw.id)}
                          <span className="truncate">{gw.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeGateway && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs space-y-1">
                    <p className="font-bold text-amber-950">
                      {activeGateway.label}:{' '}
                      <span className="font-mono select-all">{activeGateway.accountInfo}</span>
                    </p>
                    <p className="text-amber-900 leading-relaxed">
                      {lang === 'bn' ? activeGateway.instructionsBn : activeGateway.instructionsEn}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Student Phone Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={studentPhone}
                      onChange={(e) => setStudentPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#1CAB55]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {lang === 'bn' ? 'ক্যাম্পাস / ব্রাঞ্চ (ঐচ্ছিক)' : 'Branch Campus (Optional)'}
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#1CAB55]"
                    >
                      <option value="online">Online Batch</option>
                      {(siteSettings?.campuses || SEED_SITE_SETTINGS.campuses || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {selectedMethod === 'offline'
                      ? lang === 'bn'
                        ? 'মানি রিসিপ্ট / ভাউচার নং (ঐচ্ছিক)'
                        : 'Cash Receipt / Voucher No. (Optional)'
                      : lang === 'bn'
                        ? 'Transaction ID / ব্যাংক রেফারেন্স নম্বর *'
                        : 'Transaction ID / Bank Reference *'}
                  </label>
                  <input
                    type="text"
                    required={selectedMethod !== 'offline'}
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder={selectedMethod === 'offline' ? 'REC-2026-001' : 'e.g. TRX9A8B7C6D'}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-mono uppercase focus:outline-none focus:border-[#1CAB55]"
                  />
                </div>

                {checkoutError && (
                  <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {checkoutError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(false)}
                    className="px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={enrolling}
                    className="px-5 py-2.5 rounded-lg bg-[#1CAB55] hover:bg-[#169148] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    {enrolling
                      ? lang === 'bn'
                        ? 'জমা হচ্ছে...'
                        : 'Submitting...'
                      : lang === 'bn'
                        ? 'পেমেন্ট নিশ্চিত করুন'
                        : 'Submit Payment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
