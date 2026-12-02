import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  DollarSign,
  ExternalLink,
  LayoutDashboard,
  Link2,
  Lock,
  Share2,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AffiliateOverview,
  AppNotification,
  AppView,
  SiteSettings,
  UserProfile,
} from '../types/lms';
import { apiClient } from '../lib/apiClient';
import {
  PortalWorkspaceShell,
  usePortalTheme,
  type PortalNavGroup,
} from './PortalWorkspaceShell';
import { formatLocalizedBdt, toLocalizedDigits, type AppLanguage } from '../i18n/translations';

interface AffiliatePortalViewProps {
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

type AffiliateTab = 'overview' | 'referrals' | 'payouts';

function AffiliatePortalContent({
  tab,
  overview,
  searchQuery,
  lang,
}: {
  tab: AffiliateTab;
  overview: AffiliateOverview | null;
  searchQuery: string;
  lang: AppLanguage;
}) {
  const { panelCls, subPanelCls, mutedText, heroBannerCls, heroSubCls } = usePortalTheme();
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  if (!overview) {
    return (
      <div className={`rounded-2xl p-8 text-center text-sm ${panelCls}`}>
        {lang === 'bn' ? 'অ্যাফিলিয়েট ড্যাশবোর্ড লোড হচ্ছে...' : 'Loading affiliate stats...'}
      </div>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://alomsenglishcenter.com';
  const referralUrl = `${origin}/?ref=${encodeURIComponent(overview.referralCode)}`;

  const handleCopy = async (text: string, kind: 'link' | 'code') => {
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedType(kind);
    window.setTimeout(() => setCopiedType(null), 2200);
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredReferrals = (overview.referrals || []).filter(
    (r) =>
      !q ||
      r.studentName.toLowerCase().includes(q) ||
      r.courseTitle.toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      {(tab === 'overview' || tab === 'payouts') && (
        <div className={`rounded-2xl p-6 space-y-4 ${heroBannerCls}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {lang === 'bn' ? 'অ্যাফিলিয়েট পার্টনার ড্যাশবোর্ড' : 'Affiliate Partner Dashboard'}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">
                {lang === 'bn'
                  ? `রেফার করুন ও ${toLocalizedDigits(overview.commissionPercent, 'bn')}% কমিশন আয় করুন`
                  : `Refer Learners & Earn ${overview.commissionPercent}% Commission`}
              </h1>
              <p className={`mt-1 text-xs ${heroSubCls}`}>
                {lang === 'bn'
                  ? `আপনার প্রোমো কোড ব্যবহার করলে শিক্ষার্থী ${toLocalizedDigits(overview.couponDiscountPercent, 'bn')}% ছাড় পাবে এবং ভেরিফায়েড পেমেন্টে আপনি ${toLocalizedDigits(overview.commissionPercent, 'bn')}% কমিশন পাবেন।`
                  : `Students receive ${overview.couponDiscountPercent}% discount using your code, while you earn ${overview.commissionPercent}% commission on every verified enrollment.`}
              </p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-right">
              <p className="text-[10px] font-bold uppercase text-emerald-300">
                {lang === 'bn' ? 'রেফারেল কোড' : 'Promo & Referral Code'}
              </p>
              <p className="text-lg font-extrabold font-mono text-white" data-testid="affiliate-promo-code">
                {overview.referralCode}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2">
            <div className="lg:col-span-8 flex items-center gap-2 rounded-xl bg-black/30 border border-white/15 px-3.5 py-2.5 text-xs">
              <Link2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <code className="font-mono text-slate-200 truncate flex-1" data-testid="affiliate-referral-url">
                {referralUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy(referralUrl, 'link')}
                className="px-3 py-1.5 rounded-lg bg-[#1CAB55] hover:bg-emerald-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedType === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>
                  {copiedType === 'link'
                    ? lang === 'bn'
                      ? 'কপি হয়েছে'
                      : 'Copied!'
                    : lang === 'bn'
                      ? 'লিংক কপি'
                      : 'Copy Link'}
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(overview.referralCode, 'code')}
              className="lg:col-span-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Tag className="w-4 h-4 text-amber-400" />
              <span>
                {copiedType === 'code'
                  ? lang === 'bn'
                    ? 'কোড কপি হয়েছে!'
                    : 'Code Copied!'
                  : lang === 'bn'
                    ? `প্রোমো কোড কপি (${overview.referralCode})`
                    : `Copy Promo Code (${overview.referralCode})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <div className="flex items-center justify-between">
                <p className={`text-xs ${mutedText}`}>
                  {lang === 'bn' ? 'মোট রেফারেল' : 'Total Referrals'}
                </p>
                <Users className="w-4 h-4 text-sky-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-sky-400 tabular-nums">
                {toLocalizedDigits(overview.totalReferrals, lang)}
              </p>
            </div>
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <div className="flex items-center justify-between">
                <p className={`text-xs ${mutedText}`}>
                  {lang === 'bn' ? 'ভেরিফায়েড ভর্তি' : 'Verified Sales'}
                </p>
                <Share2 className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">
                {toLocalizedDigits(overview.verifiedReferrals, lang)}
              </p>
            </div>
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <div className="flex items-center justify-between">
                <p className={`text-xs ${mutedText}`}>
                  {lang === 'bn' ? 'মোট সেলস ভলিউম' : 'Total Sales BDT'}
                </p>
                <TrendingUp className="w-4 h-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-amber-400 tabular-nums">
                {formatLocalizedBdt(overview.totalSalesBdt, lang)}
              </p>
            </div>
            <div className={`rounded-2xl p-5 ${panelCls}`}>
              <div className="flex items-center justify-between">
                <p className={`text-xs ${mutedText}`}>
                  {lang === 'bn' ? 'অর্জিত কমিশন' : 'Commission Earned'}
                </p>
                <DollarSign className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">
                {formatLocalizedBdt(overview.earnedCommissionBdt, lang)}
              </p>
            </div>
          </div>

          <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">
                {lang === 'bn' ? 'সাম্প্রতিক রেফারেল কার্যক্রম' : 'Recent Referred Enrollments'} ({filteredReferrals.length})
              </h2>
              <span className={`text-xs font-mono ${mutedText}`}>
                {overview.payoutMethod} · {overview.payoutAccount || 'Not set'}
              </span>
            </div>
            {filteredReferrals.length === 0 ? (
              <p className={`text-xs py-6 text-center ${mutedText}`}>
                {lang === 'bn'
                  ? 'এখনো কোনো রেফারেল ভর্তি হয়নি। আপনার লিংক বা প্রোমো কোড শেয়ার করুন!'
                  : 'No referrals recorded yet. Share your link or promo code to start earning commissions.'}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredReferrals.map((refItem) => (
                  <div
                    key={refItem.id}
                    className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${subPanelCls}`}
                  >
                    <div>
                      <p className="font-bold">
                        {refItem.studentName} · {refItem.courseTitle}
                      </p>
                      <p className={`text-[11px] font-mono mt-0.5 ${mutedText}`}>
                        {new Date(refItem.createdAt).toLocaleDateString()} · Course Fee:{' '}
                        {formatLocalizedBdt(refItem.amountBdt, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-extrabold text-emerald-400">
                        +{formatLocalizedBdt(refItem.commissionBdt, lang)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          refItem.status === 'verified'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {refItem.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'referrals' && (
        <div className={`rounded-2xl p-6 space-y-3 ${panelCls}`}>
          <h2 className="text-base font-extrabold">
            {lang === 'bn' ? 'সকল রেফারেল তালিকা' : 'Complete Referral Ledger'} ({filteredReferrals.length})
          </h2>
          {filteredReferrals.length === 0 ? (
            <p className={`text-xs py-6 text-center ${mutedText}`}>
              {lang === 'bn' ? 'কোনো রেফারেল পাওয়া যায়নি।' : 'No referrals found.'}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredReferrals.map((refItem) => (
                <div
                  key={refItem.id}
                  className={`rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${subPanelCls}`}
                >
                  <div>
                    <p className="font-bold">{refItem.studentName}</p>
                    <p className={mutedText}>{refItem.courseTitle}</p>
                    <p className={`text-[11px] font-mono ${mutedText}`}>
                      {new Date(refItem.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-mono font-extrabold text-emerald-400">
                      Commission: {formatLocalizedBdt(refItem.commissionBdt, lang)}
                    </p>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        refItem.status === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {refItem.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'payouts' && (
        <div className={`rounded-2xl p-6 space-y-4 text-xs ${panelCls}`}>
          <h2 className="text-base font-extrabold">
            {lang === 'bn' ? 'পেমেন্ট ও পে-আউট তথ্য' : 'Payout Account & Commission Terms'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`rounded-xl p-4 ${subPanelCls}`}>
              <p className={mutedText}>{lang === 'bn' ? 'পে-আউট মাধ্যম' : 'Payout Method'}</p>
              <p className="mt-1 text-base font-extrabold uppercase">{overview.payoutMethod}</p>
            </div>
            <div className={`rounded-xl p-4 ${subPanelCls}`}>
              <p className={mutedText}>{lang === 'bn' ? 'অ্যাকাউন্ট নম্বর' : 'Account Number'}</p>
              <p className="mt-1 text-base font-extrabold font-mono">
                {overview.payoutAccount || 'Admin Contact Required'}
              </p>
            </div>
            <div className={`rounded-xl p-4 ${subPanelCls}`}>
              <p className={mutedText}>{lang === 'bn' ? 'কমিশন রেট' : 'Commission Rate'}</p>
              <p className="mt-1 text-base font-extrabold font-mono text-emerald-400">
                {toLocalizedDigits(overview.commissionPercent, lang)}%
              </p>
            </div>
          </div>
          <p className={`leading-relaxed ${mutedText}`}>
            {lang === 'bn'
              ? 'শিক্ষার্থী আপনার রেফারেল লিংক বা প্রোমো কোড ব্যবহার করে পেমেন্ট করলে এবং এডমিন পেমেন্ট ভেরিফাই করলে আপনার কমিশন স্বয়ংক্রিয়ভাবে যুক্ত হয়। প্রতি মাসের ৫ তারিখে bKash/Nagad/ব্যাংকের মাধ্যমে পে-আউট পাঠানো হয়।'
              : 'Commission is credited immediately when a referred payment is verified by Admin. Payouts are settled on the 5th of every month to your registered bKash/Nagad/Bank account.'}
          </p>
        </div>
      )}
    </div>
  );
}

export function AffiliatePortalView({
  user,
  notifications,
  seenNotificationIds,
  siteSettings,
  onMarkNotificationSeen,
  onMarkAllNotificationsSeen,
  onSignIn,
  onBackHome,
  onNavigateView,
  onProfileUpdated,
  lang,
}: AffiliatePortalViewProps) {
  const [activeTab, setActiveTab] = useState<AffiliateTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [overview, setOverview] = useState<AffiliateOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const allowed = user?.role === 'affiliate' || user?.role === 'admin';

  const loadData = useCallback(async () => {
    if (!allowed) return;
    setLoadError(null);
    try {
      const data = await apiClient.getAffiliateOverview();
      setOverview(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Affiliate Portal.');
    }
  }, [allowed]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 space-y-4">
          <Lock className="w-9 h-9 text-amber-600 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">
            {lang === 'bn' ? 'অ্যাফিলিয়েট পোর্টাল লগ-ইন' : 'Affiliate Partner Sign In Required'}
          </h1>
          <p className="text-sm text-slate-600">
            {lang === 'bn'
              ? 'আপনার অনুমোদিত অ্যাফিলিয়েট অ্যাকাউন্ট দিয়ে সাইন-ইন করুন অথবা নতুন পার্টনার হিসেবে আবেদন করুন।'
              : 'Sign in with your approved Affiliate account, or apply to become an Affiliate Partner.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 bg-[#1CAB55] text-white text-sm font-bold rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'সাইন-ইন করুন' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('landing-affiliate')}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{lang === 'bn' ? 'অ্যাফিলিয়েট রেজিস্ট্রেশন' : 'Become an Affiliate'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!allowed) {
    return (
      <section className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-10 space-y-4">
          <Lock className="w-9 h-9 text-rose-600 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">
            {lang === 'bn' ? 'অ্যাফিলিয়েট অ্যাক্সেস প্রয়োজন' : 'Affiliate Partner Role Required'}
          </h1>
          <p className="text-sm text-slate-600">
            {lang === 'bn'
              ? `আপনার অ্যাকাউন্টের রোল বর্তমানে "${user.role}"। নতুন অ্যাফিলিয়েট হিসেবে আবেদন করতে রেজিস্ট্রেশন পেজে যান।`
              : `Your current role is "${user.role}". Apply on the Affiliate Program page to unlock referral tracking.`}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateView('landing-affiliate')}
              className="px-5 py-2.5 bg-[#1CAB55] text-white text-sm font-bold rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'অ্যাফিলিয়েট আবেদন করুন' : 'Affiliate Registration'}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'হোমে ফিরে যান' : 'Back Home'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const navGroups: PortalNavGroup[] = [
    {
      groupLabel: lang === 'bn' ? 'অ্যাফিলিয়েট পোর্টাল' : 'Affiliate Partner',
      items: [
        {
          id: 'overview',
          label: lang === 'bn' ? 'ওভারভিউ ও লিংক' : 'Overview & Links',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          id: 'referrals',
          label: lang === 'bn' ? 'রেফারেল তালিকা' : 'Referrals',
          icon: <Users className="w-4 h-4" />,
          badge: overview?.totalReferrals || 0,
        },
        {
          id: 'payouts',
          label: lang === 'bn' ? 'কমিশন ও পে-আউট' : 'Commission & Payouts',
          icon: <DollarSign className="w-4 h-4" />,
        },
      ],
    },
  ];

  return (
    <PortalWorkspaceShell
      role={user.role}
      roleTitle={lang === 'bn' ? 'অ্যাফিলিয়েট পোর্টাল' : 'Affiliate Partner Portal'}
      roleSubtitle={user.email}
      user={user}
      userDisplayName={user.displayName}
      userAvatarUrl={user.avatarUrl}
      brandName={siteSettings?.brandName}
      logoUrl={siteSettings?.seoMeta?.logoUrl}
      lang={lang}
      navGroups={navGroups}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as AffiliateTab)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      notifications={notifications}
      seenNotificationIds={seenNotificationIds}
      onMarkNotificationSeen={onMarkNotificationSeen}
      onMarkAllNotificationsSeen={onMarkAllNotificationsSeen}
      onNavigateView={onNavigateView}
      onVisitWebsite={onBackHome}
      onProfileUpdated={onProfileUpdated}
    >
      {loadError && (
        <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-400/35 px-4 py-3 text-xs font-bold text-rose-300">
          {loadError}
        </div>
      )}
      <AffiliatePortalContent
        tab={activeTab}
        overview={overview}
        searchQuery={searchQuery}
        lang={lang}
      />
    </PortalWorkspaceShell>
  );
}
