import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Plus,
  Save,
  Settings2,
  Tag,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import type {
  Coupon,
  PaymentGatewayOption,
  PaymentTransaction,
  SiteSettings,
} from '../../types/lms';
import { computePaymentSummary } from '../../utils/lmsLogic';
import { formatLocalizedBdt, type AppLanguage } from '../../i18n/translations';
import { usePortalTheme } from '../PortalWorkspaceShell';

interface AdminPaymentSettingsTabProps {
  payments: PaymentTransaction[];
  coupons: Coupon[];
  cmsDraft: SiteSettings;
  setCmsDraft: Dispatch<SetStateAction<SiteSettings>>;
  searchQuery: string;
  onSaveSettings: (override?: SiteSettings) => Promise<void>;
  savingSettings: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
  lang: AppLanguage;
}

const GATEWAY_PRESETS: Array<{ id: string; label: string; accountInfo: string; en: string; bn: string }> = [
  {
    id: 'bkash',
    label: 'bKash (Personal / Merchant)',
    accountInfo: '01700-000000',
    en: 'Send fee via bKash Send Money / Payment and submit your TrxID.',
    bn: 'বিকাশে ফি পাঠিয়ে TrxID সাবমিট করুন।',
  },
  {
    id: 'nagad',
    label: 'Nagad',
    accountInfo: '01700-000000',
    en: 'Send fee via Nagad and submit the transaction reference.',
    bn: 'নগদে ফি পাঠিয়ে ট্রানজেকশন আইডি দিন।',
  },
  {
    id: 'rocket',
    label: 'Rocket (DBBL)',
    accountInfo: '01700-000000-0',
    en: 'Transfer via Rocket mobile banking and provide TrxID.',
    bn: 'রকেট একাউন্টে ফি পাঠিয়ে TrxID দিন।',
  },
  {
    id: 'sslcommerz',
    label: 'SSLCommerz / Card',
    accountInfo: 'Gateway Reference / Card',
    en: 'Pay online via Card / MFS gateway reference.',
    bn: 'কার্ড বা অনলাইন গেটওয়ে রেফারেন্স দিন।',
  },
  {
    id: 'bank',
    label: 'Bank Transfer / Offline Cash',
    accountInfo: 'City Bank / Campus Front Desk',
    en: 'Deposit at bank or campus front desk and enter receipt number.',
    bn: 'ব্যাংক বা ক্যাম্পাস ডেস্কে জমা দিয়ে রিসিপ্ট নম্বর দিন।',
  },
];

export function AdminPaymentSettingsTab({
  payments,
  coupons,
  cmsDraft,
  setCmsDraft,
  searchQuery,
  onSaveSettings,
  savingSettings,
  onReload,
  onNotify,
  lang,
}: AdminPaymentSettingsTabProps) {
  const { panelCls, subPanelCls, inputCls, mutedText } = usePortalTheme();
  const [subTab, setSubTab] = useState<'transactions' | 'settings'>('transactions');
  const [payFilter, setPayFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');

  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(20);
  const [couponExpires, setCouponExpires] = useState('');

  const q = searchQuery.trim().toLowerCase();
  const paySummary = computePaymentSummary(payments);
  const gateways = cmsDraft.paymentGateways || [];

  const visiblePayments = payments.filter((p) => {
    if (payFilter !== 'all' && p.status !== payFilter) return false;
    if (!q) return true;
    return (
      p.txId.toLowerCase().includes(q) ||
      p.studentName.toLowerCase().includes(q) ||
      p.studentEmail.toLowerCase().includes(q) ||
      p.courseTitle.toLowerCase().includes(q)
    );
  });

  const addPresetGateway = (preset: (typeof GATEWAY_PRESETS)[number]) => {
    const exists = gateways.some((g) => g.id.toLowerCase() === preset.id);
    const id = exists ? `${preset.id}-${Date.now().toString().slice(-4)}` : preset.id;
    const nextGw: PaymentGatewayOption = {
      id,
      label: preset.label,
      enabled: true,
      accountInfo: preset.accountInfo,
      instructionsEn: preset.en,
      instructionsBn: preset.bn,
    };
    setCmsDraft({ ...cmsDraft, paymentGateways: [...gateways, nextGw] });
  };

  return (
    <div className="space-y-6 text-xs" data-testid="admin-payments-hub">
      {/* Sub-navigation Switcher + KPI Strip */}
      <div className={`rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 ${panelCls}`}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('transactions')}
            data-testid="payments-subtab-transactions"
            className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'transactions'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Transactions &amp; Verification ({payments.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            data-testid="payments-subtab-settings"
            className={`px-4 py-2 rounded-xl font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              subTab === 'settings'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>Payment System Settings ({gateways.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 tabular-nums">
            Verified: {formatLocalizedBdt(paySummary.verifiedRevenueBdt, lang)} ({paySummary.verifiedCount})
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 tabular-nums">
            Pending: {paySummary.pendingCount} ({formatLocalizedBdt(paySummary.pendingRevenueBdt, lang)})
          </span>
        </div>
      </div>

      {subTab === 'transactions' ? (
        <div className="space-y-6">
          {/* Payment Verification Ledger */}
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-slate-900">
                Payment Verification Ledger ({visiblePayments.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'pending', 'verified', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPayFilter(f)}
                    className={`px-3 py-1.5 rounded-lg font-bold capitalize cursor-pointer ${
                      payFilter === f ? 'bg-[#10B981] text-white' : `${subPanelCls} hover:bg-sky-50`
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {visiblePayments.length === 0 ? (
              <p className={`py-6 text-center ${mutedText}`}>
                No payment transactions match this filter.
              </p>
            ) : (
              <div className="space-y-2.5">
                {visiblePayments.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {p.studentName} ({p.studentEmail}) · {p.courseTitle}
                      </p>
                      <p className={`text-[11px] font-mono mt-0.5 ${mutedText}`}>
                        TrxID: {p.txId} · Gateway: {p.gateway.toUpperCase()} · Amount:{' '}
                        {formatLocalizedBdt(p.amountBdt, lang)}
                        {p.couponCode ? ` · Coupon: ${p.couponCode}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          p.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-700'
                            : p.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                      {p.status !== 'verified' && (
                        <button
                          type="button"
                          data-testid={`verify-payment-${p.id}`}
                          onClick={async () => {
                            try {
                              await apiClient.verifyPayment(p.id, 'verified');
                              onNotify(`Payment ${p.txId} verified & enrollment unlocked.`);
                              await onReload();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Unable to verify payment.');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verify</span>
                        </button>
                      )}
                      {p.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiClient.verifyPayment(p.id, 'rejected');
                              onNotify(`Payment ${p.txId} marked rejected.`);
                              await onReload();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Unable to reject payment.');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 text-rose-700 hover:text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Promo Coupons Manager */}
          <div className={`rounded-2xl p-6 space-y-4 ${panelCls}`}>
            <h3 className="text-sm font-extrabold inline-flex items-center gap-2 text-slate-900">
              <Tag className="w-4 h-4 text-blue-600" />
              <span>Promo Coupons &amp; Discounts ({coupons.length})</span>
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiClient.saveCoupon({
                    code: couponCode.trim().toUpperCase(),
                    discountPercent: couponDiscount,
                    expiresAt: couponExpires || undefined,
                    active: true,
                  });
                  onNotify(`Coupon ${couponCode.toUpperCase()} (${couponDiscount}% OFF) saved.`);
                  setCouponCode('');
                  await onReload();
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Unable to save coupon.');
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                required
                aria-label="Coupon Code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. WINTER25)"
                className={`h-9 px-3 rounded-lg border font-mono uppercase ${inputCls}`}
              />
              <input
                type="number"
                aria-label="Discount Percent"
                min={1}
                max={100}
                value={couponDiscount}
                onChange={(e) => setCouponDiscount(Number(e.target.value))}
                className={`h-9 px-3 rounded-lg border font-mono ${inputCls}`}
              />
              <input
                type="date"
                aria-label="Expiry Date"
                value={couponExpires}
                onChange={(e) => setCouponExpires(e.target.value)}
                className={`h-9 px-3 rounded-lg border ${inputCls}`}
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                Save Coupon
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {coupons.map((cpn) => (
                <div
                  key={cpn.id}
                  className={`rounded-xl p-3 flex items-center justify-between ${subPanelCls}`}
                >
                  <div>
                    <p className="font-extrabold font-mono text-emerald-700">
                      {cpn.code} — {cpn.discountPercent}% OFF
                    </p>
                    <p className={`text-[11px] ${mutedText}`}>
                      {cpn.expiresAt ? `Expires: ${cpn.expiresAt}` : 'No expiry'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete coupon ${cpn.code}`}
                    onClick={async () => {
                      try {
                        await apiClient.deleteCoupon(cpn.id);
                        onNotify(`Deleted coupon ${cpn.code}.`);
                        await onReload();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Unable to delete coupon.');
                      }
                    }}
                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Payment System Settings */
        <div className={`rounded-2xl p-6 space-y-5 ${panelCls}`} data-testid="payment-system-settings-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-extrabold inline-flex items-center gap-2 text-slate-900">
                <Wallet className="w-4 h-4 text-blue-600" />
                <span>Payment System Settings &amp; Gateway Accounts</span>
              </h2>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Configure bKash, Nagad, Rocket, SSLCommerz, Bank Transfer numbers, instructions, and storefront promo code.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCmsDraft({
                    ...cmsDraft,
                    paymentGateways: [
                      ...gateways,
                      {
                        id: `gw-${Date.now().toString().slice(-5)}`,
                        label: 'New Payment Method',
                        enabled: true,
                        accountInfo: '01700-000000',
                        instructionsEn: 'Send fee and submit your TrxID.',
                        instructionsBn: 'ফি পাঠিয়ে TrxID সাবমিট করুন।',
                      },
                    ],
                  })
                }
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 text-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom Gateway</span>
              </button>
              <button
                type="button"
                disabled={savingSettings}
                data-testid="save-payment-settings-btn"
                onClick={() => void onSaveSettings(cmsDraft)}
                className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Payment Settings'}</span>
              </button>
            </div>
          </div>

          {/* Quick Gateway Presets + Featured Coupon */}
          <div className={`rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 ${subPanelCls}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700">Quick Add Preset:</span>
              {GATEWAY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => addPresetGateway(preset)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-blue-400 text-slate-800 font-semibold cursor-pointer"
                >
                  + {preset.label.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="ps-featured-coupon" className="font-bold text-slate-700 whitespace-nowrap">
                Banner Promo Coupon:
              </label>
              <input
                id="ps-featured-coupon"
                value={cmsDraft.featuredCouponCode || ''}
                onChange={(e) =>
                  setCmsDraft({ ...cmsDraft, featuredCouponCode: e.target.value.toUpperCase() })
                }
                placeholder="ALOM20"
                className={`h-8 w-28 px-2.5 rounded-lg border font-mono uppercase ${inputCls}`}
              />
            </div>
          </div>

          {/* Gateway Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gateways.map((gw, idx) => (
              <div key={`${gw.id}-${idx}`} className={`rounded-xl p-4 space-y-2.5 ${subPanelCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900">{gw.label || gw.id}</span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={gw.enabled !== false}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            paymentGateways: gateways.map((x, i) =>
                              i === idx ? { ...x, enabled: e.target.checked } : x
                            ),
                          })
                        }
                        className="accent-emerald-600"
                      />
                      <span>Enabled</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-600 font-bold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      Gateway Key
                    </label>
                    <input
                      value={gw.id}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.map((x, i) =>
                            i === idx ? { ...x, id: e.target.value } : x
                          ),
                        })
                      }
                      className={`w-full h-8 px-2.5 rounded border font-mono ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      Display Label
                    </label>
                    <input
                      value={gw.label}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.map((x, i) =>
                            i === idx ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      Account / Merchant Number / Details
                    </label>
                    <input
                      aria-label={`${gw.label} account number`}
                      value={gw.accountInfo}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.map((x, i) =>
                            i === idx ? { ...x, accountInfo: e.target.value } : x
                          ),
                        })
                      }
                      className={`w-full h-8 px-2.5 rounded border font-mono ${inputCls}`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      Checkout Instructions (EN)
                    </label>
                    <input
                      value={gw.instructionsEn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.map((x, i) =>
                            i === idx ? { ...x, instructionsEn: e.target.value } : x
                          ),
                        })
                      }
                      className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      Checkout Instructions (BN)
                    </label>
                    <input
                      value={gw.instructionsBn}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          paymentGateways: gateways.map((x, i) =>
                            i === idx ? { ...x, instructionsBn: e.target.value } : x
                          ),
                        })
                      }
                      className={`w-full h-8 px-2.5 rounded border ${inputCls}`}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
