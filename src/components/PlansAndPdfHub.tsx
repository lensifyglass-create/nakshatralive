import React, { useCallback, useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import { PLAN_CATALOG, canPlanDownloadReport } from '../lifeSummaryEngine';
import type {
  LanguageMode,
  PaymentMethodId,
  PdfReportType,
  PlanId,
  UserEntitlement,
  UserSubscription,
} from '../nakshatraData';

interface PlansAndPdfHubProps {
  language: LanguageMode;
  subscription: UserSubscription;
  entitlement: UserEntitlement | null;
  isSignedIn: boolean;
  downloadingReport: PdfReportType | null;
  billingError: string | null;
  onSelectPlanForCheckout: (planId: Exclude<PlanId, 'free'>) => void;
  onRequestPdfDownload: (reportType: PdfReportType) => void;
}

export function PlansAndPdfHub({
  language,
  subscription,
  entitlement,
  isSignedIn,
  downloadingReport,
  billingError,
  onSelectPlanForCheckout,
  onRequestPdfDownload,
}: PlansAndPdfHubProps) {
  const b = TRANSLATIONS[language].billing;
  const hasVerifiedEntitlement =
    isSignedIn &&
    entitlement !== null &&
    entitlement.kundliPDF === true &&
    entitlement.paymentStatus === 'SUCCESS' &&
    entitlement.payuSaltVerified === true;

  const effectivePlanId: PlanId = hasVerifiedEntitlement ? entitlement.planId : 'free';
  const activePlanDef = PLAN_CATALOG[effectivePlanId] || PLAN_CATALOG.free;
  const oneTimeUsed = hasVerifiedEntitlement
    ? entitlement.oneTimeDownloadsUsed ?? 0
    : subscription.oneTimeDownloadsUsed ?? 0;
  const effectiveExpiresAt = hasVerifiedEntitlement ? entitlement.expiresAt : subscription.expiresAt;

  const formattedExpiry = effectiveExpiresAt
    ? new Date(effectiveExpiresAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : b.noExpiryLabel;

  const reportCards: Array<{
    type: PdfReportType;
    title: string;
    desc: string;
    minPlan: Exclude<PlanId, 'free'>;
  }> = [
    {
      type: 'kundli',
      title: b.reportKundliTitle,
      desc: b.reportKundliDesc,
      minPlan: 'one_time',
    },
    {
      type: '30day',
      title: b.report30Title,
      desc: b.report30Desc,
      minPlan: 'monthly',
    },
    {
      type: '365day',
      title: b.report365Title,
      desc: b.report365Desc,
      minPlan: 'yearly',
    },
    {
      type: 'yearly',
      title: b.reportYearlyTitle,
      desc: b.reportYearlyDesc,
      minPlan: 'yearly',
    },
  ];

  const planIds: PlanId[] = ['free', 'one_time', 'monthly', 'yearly'];

  return (
    <div className="rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/88 backdrop-blur-xl p-6 sm:p-8 space-y-8 shadow-[0_0_48px_rgba(212,175,55,0.08)]">
      {/* Header + Active Subscription Badge */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <span className="text-xs font-mono-tech text-[#00E5FF] uppercase tracking-wider">
            {b.plansEyebrow}
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFD700] mt-1">
            {b.plansHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[#F5F2EB]/70 mt-1">{b.plansSubtitle}</p>
        </div>

        <div className="rounded-2xl border border-[#FFD700]/45 bg-[#D4AF37]/10 px-4 py-3 shrink-0 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#FFD700] font-semibold">
            <Crown className="w-4 h-4" />
            <span>
              {b.activePlanLabel}: {activePlanDef.name[language]}
            </span>
          </div>
          <div className="text-[11px] font-mono-tech text-[#F5F2EB]/70">
            {effectivePlanId === 'monthly' || effectivePlanId === 'yearly'
              ? `${b.expiresOnLabel}: ${formattedExpiry}`
              : effectivePlanId === 'one_time'
              ? `${oneTimeUsed}/1 · ${formattedExpiry}`
              : b.noExpiryLabel}
          </div>
        </div>
      </div>

      {billingError && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-500/12 px-4 py-3.5 text-xs sm:text-sm text-rose-100 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold text-rose-200 block">{b.verifyFailedPrefix}</span>
            <span>{billingError}</span>
          </div>
        </div>
      )}

      {/* 4 Pricing Plan Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {planIds.map((pid) => {
          const plan = PLAN_CATALOG[pid];
          const isCurrent =
            pid === 'free'
              ? effectivePlanId === 'free'
              : hasVerifiedEntitlement && effectivePlanId === pid;
          const isYearly = Boolean(plan.popular);
          const isOneTimeExhausted = pid === 'one_time' && isCurrent && oneTimeUsed >= 1;

          return (
            <div
              key={pid}
              className={`rounded-2xl border p-5 flex flex-col justify-between space-y-4 transition-all ${
                isYearly
                  ? 'border-[#FFD700] bg-gradient-to-b from-[#D4AF37]/14 to-[#080E21]/95 shadow-[0_0_32px_rgba(255,215,0,0.16)]'
                  : isCurrent
                  ? 'border-[#00E5FF]/60 bg-[#00E5FF]/[0.06]'
                  : 'border-white/12 bg-[#080E21]/90 hover:border-[#D4AF37]/45'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 min-h-[22px]">
                  {isYearly ? (
                    <span className="px-2.5 py-0.5 rounded-md bg-[#FFD700] text-[#050505] text-[10px] font-bold tracking-wide uppercase">
                      {b.bestValueBadge}
                    </span>
                  ) : isCurrent ? (
                    <span className="px-2.5 py-0.5 rounded-md border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF] text-[10px] font-bold">
                      {b.currentPlanBadge}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono-tech text-[#F5F2EB]/45 uppercase">
                      {pid.replace('_', ' ')}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold text-[#F5F2EB]">{plan.name[language]}</h3>
                  <div className="font-mono-tech text-lg font-bold text-[#FFD700] mt-1">
                    {plan.priceBadge[language]}
                  </div>
                  <p className="text-xs text-[#F5F2EB]/65 mt-1.5 leading-relaxed">
                    {plan.subtitle[language]}
                  </p>
                </div>

                <ul className="space-y-2 pt-2 border-t border-white/10 text-xs text-[#F5F2EB]/80">
                  {plan.features[language].map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FFD700] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {pid === 'free' ? (
                <div className="min-h-[42px] px-3 py-2 rounded-xl border border-white/15 bg-white/[0.03] text-xs font-semibold text-[#F5F2EB]/70 flex items-center justify-center">
                  {isCurrent ? b.currentPlanBadge : plan.ctaLabel[language]}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectPlanForCheckout(pid)}
                  disabled={isCurrent && !isOneTimeExhausted}
                  className={`min-h-[44px] w-full px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isCurrent && !isOneTimeExhausted
                      ? 'border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF] cursor-default'
                      : isYearly
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110'
                      : 'border border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#FFD700] hover:bg-[#D4AF37]/25'
                  }`}
                >
                  {isCurrent && !isOneTimeExhausted ? b.currentPlanBadge : plan.ctaLabel[language]}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Downloadable PDF Reports Section */}
      <div className="pt-4 border-t border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F5F2EB] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#FFD700]" />
              <span>{b.pdfReportsTitle}</span>
            </h3>
            <p className="text-xs text-[#F5F2EB]/65 mt-0.5">{b.pdfReportsSub}</p>
          </div>
          <span className="text-[11px] font-mono-tech text-[#00E5FF]">{b.wordCountNote}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reportCards.map((rc) => {
            const access = hasVerifiedEntitlement
              ? canPlanDownloadReport(
                  effectivePlanId,
                  'active',
                  rc.type,
                  oneTimeUsed,
                  effectiveExpiresAt
                )
              : { allowed: false, reason: 'free' as const };
            const isBusy = downloadingReport === rc.type;
            const isOneTimeUsedForThis = access.reason === 'one_time_exhausted';

            return (
              <div
                key={rc.type}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                  access.allowed
                    ? 'border-[#FFD700]/45 bg-[#080E21]/90'
                    : 'border-white/12 bg-[#080E21]/75'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-bold text-[#F5F2EB]">{rc.title}</span>
                    {access.allowed ? (
                      <span className="px-2 py-0.5 rounded-md border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] text-[10px] font-bold shrink-0">
                        {b.unlockedBadge}
                      </span>
                    ) : isOneTimeUsedForThis ? (
                      <span className="px-2 py-0.5 rounded-md border border-amber-400/40 bg-amber-400/10 text-amber-300 text-[10px] font-bold shrink-0">
                        {b.alreadyDownloadedBadge}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md border border-white/15 bg-white/5 text-[#F5F2EB]/60 text-[10px] font-bold flex items-center gap-1 shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>{b.lockedBadge}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#F5F2EB]/68 leading-relaxed">{rc.desc}</p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onRequestPdfDownload(rc.type)}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    access.allowed
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] hover:brightness-110'
                      : 'border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#FFD700] hover:bg-[#D4AF37]/20'
                  }`}
                >
                  {isBusy ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      <span>{b.downloadingPdfBtn}</span>
                    </>
                  ) : access.allowed ? (
                    <>
                      <Download className="w-4 h-4" />
                      <span>{b.downloadPdfBtn}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{b.upgradeToUnlockBtn}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface PaywallModalProps {
  open: boolean;
  language: LanguageMode;
  requestedReport: PdfReportType;
  currentPlanId: PlanId;
  oneTimeUsed: number;
  onClose: () => void;
  onChoosePlan: (planId: Exclude<PlanId, 'free'>) => void;
}

export function PaywallModal({
  open,
  language,
  requestedReport,
  currentPlanId,
  oneTimeUsed,
  onClose,
  onChoosePlan,
}: PaywallModalProps) {
  if (!open) return null;
  const b = TRANSLATIONS[language].billing;

  const eligiblePlans: Exclude<PlanId, 'free'>[] =
    requestedReport === 'kundli' && !(currentPlanId === 'one_time' && oneTimeUsed >= 1)
      ? ['one_time', 'monthly', 'yearly']
      : requestedReport === '30day' || requestedReport === 'kundli'
      ? ['monthly', 'yearly']
      : ['yearly'];

  return (
    <div className="fixed inset-0 z-50 bg-[#050A1F]/82 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-[20px] border border-[#D4AF37]/45 bg-[#0B1226]/95 p-6 sm:p-7 space-y-5 shadow-[0_0_70px_rgba(212,175,55,0.22)]">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono-tech text-[#FFD700]">
              <Lock className="w-3.5 h-3.5" />
              <span>NakshatraLive PDF</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{b.paywallTitle}</h2>
            <p className="text-xs sm:text-sm text-[#F5F2EB]/70 leading-relaxed">
              {currentPlanId === 'one_time' && oneTimeUsed >= 1 && requestedReport === 'kundli'
                ? b.oneTimeExhaustedMsg
                : b.paywallSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={b.closeBtn}
            className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {eligiblePlans.map((pid) => {
            const p = PLAN_CATALOG[pid];
            return (
              <div
                key={pid}
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  p.popular
                    ? 'border-[#FFD700] bg-[#D4AF37]/12'
                    : 'border-white/15 bg-[#080E21]/90'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display text-lg font-bold text-[#F5F2EB]">
                      {p.name[language]}
                    </span>
                    {p.popular && (
                      <span className="px-2 py-0.5 rounded bg-[#FFD700] text-[#050505] text-[10px] font-bold uppercase">
                        {b.bestValueBadge}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tech text-sm font-bold text-[#FFD700]">
                    {p.priceBadge[language]}
                  </div>
                  <p className="text-xs text-[#F5F2EB]/65">{p.subtitle[language]}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onChoosePlan(pid)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs font-bold shrink-0 cursor-pointer hover:brightness-110"
                >
                  {b.paywallCta}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface CheckoutModalProps {
  open: boolean;
  language: LanguageMode;
  planId: Exclude<PlanId, 'free'> | null;
  userEmail?: string;
  userName: string;
  isFirebaseSignedIn: boolean;
  getIdToken: () => Promise<string | null>;
  onClose: () => void;
  onSubscriptionActivated: (sub: UserSubscription, entitlement?: UserEntitlement) => void;
  onDownloadNow: () => void;
}

export function CheckoutModal({
  open,
  language,
  planId,
  userEmail,
  userName,
  isFirebaseSignedIn,
  getIdToken,
  onClose,
  onSubscriptionActivated,
  onDownloadNow,
}: CheckoutModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('payu_card');
  const [creatingOrder, setCreatingOrder] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [awaitingPayuReturn, setAwaitingPayuReturn] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testCardApplied, setTestCardApplied] = useState<boolean>(false);
  const [orderInfo, setOrderInfo] = useState<{
    orderId: string;
    txnid: string;
    invoiceNumber: string;
    orderToken: string;
    amountInr: number;
    payuEnv: 'TEST' | 'PROD';
    oauthConfigured: boolean;
    missingClientId?: boolean;
    missingClientSecret?: boolean;
    paymentLink?: string;
    productinfo?: string;
    customerName?: string;
    customerEmail?: string;
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutDetail, setCheckoutDetail] = useState<string | null>(null);
  const [paymentSucceeded, setPaymentSucceeded] = useState<boolean>(false);

  const b = TRANSLATIONS[language].billing;

  const copyText = (key: string, value: string) => {
    try {
      void navigator.clipboard?.writeText(value);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  useEffect(() => {
    if (!open || !planId) {
      setOrderInfo(null);
      setCheckoutError(null);
      setCheckoutDetail(null);
      setPaymentSucceeded(false);
      setCreatingOrder(false);
      setVerifying(false);
      setAwaitingPayuReturn(false);
      setTestCardApplied(false);
      return;
    }

    if (!isFirebaseSignedIn) {
      setCheckoutError(b.signInRequiredForBilling);
      return;
    }

    let cancelled = false;
    setCreatingOrder(true);
    setCheckoutError(null);
    setCheckoutDetail(null);
    setPaymentSucceeded(false);
    setAwaitingPayuReturn(false);

    (async () => {
      try {
        const idToken = await getIdToken();
        if (!idToken) {
          if (!cancelled) {
            setCheckoutError(b.signInRequiredForBilling);
            setCreatingOrder(false);
          }
          return;
        }
        const resp = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ planId, paymentMethod }),
        });
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          oauthConfigured?: boolean;
          missingClientId?: boolean;
          missingClientSecret?: boolean;
          payuEnv?: 'TEST' | 'PROD';
          paymentLink?: string;
          invoiceNumber?: string;
          txnid?: string;
          orderId?: string;
          orderToken?: string;
          amountInr?: number;
          productinfo?: string;
          customerName?: string;
          customerEmail?: string;
          reason?: string;
          detail?: string;
        } | null;

        if (cancelled) return;
        if (!resp.ok || !data?.ok || !data.orderId || !data.orderToken || !data.paymentLink) {
          setCheckoutError(data?.reason || b.paymentFailedMsg);
          setCheckoutDetail(data?.detail || null);
          setCreatingOrder(false);
          return;
        }
        const nextInfo = {
          orderId: data.orderId,
          txnid: data.txnid || data.orderId,
          invoiceNumber: data.invoiceNumber || data.txnid || data.orderId,
          orderToken: data.orderToken,
          amountInr: data.amountInr || PLAN_CATALOG[planId].priceInr,
          payuEnv: (data.payuEnv === 'PROD' ? 'PROD' : 'TEST') as 'TEST' | 'PROD',
          oauthConfigured: Boolean(data.oauthConfigured),
          missingClientId: Boolean(data.missingClientId),
          missingClientSecret: Boolean(data.missingClientSecret),
          paymentLink: data.paymentLink,
          productinfo: data.productinfo,
          customerName: data.customerName,
          customerEmail: data.customerEmail,
        };
        setOrderInfo(nextInfo);
        if (nextInfo.missingClientId || nextInfo.missingClientSecret) {
          setCheckoutError('PayU OAuth credentials missing');
          setCheckoutDetail(
            'PAYU_CLIENT_ID and PAYU_CLIENT_SECRET are missing on server.'
          );
        }
        setCreatingOrder(false);
      } catch {
        if (!cancelled) {
          setCheckoutError(b.paymentFailedMsg);
          setCreatingOrder(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    planId,
    paymentMethod,
    isFirebaseSignedIn,
    b.signInRequiredForBilling,
    b.paymentFailedMsg,
    getIdToken,
  ]);

  const verifyPayuWithServer = useCallback(
    async (cbOverrides?: { method?: PaymentMethodId }) => {
      if (!orderInfo || !planId) return;
      setVerifying(true);
      setCheckoutError(null);
      setCheckoutDetail(null);

      try {
        const idToken = await getIdToken();
        if (!idToken) {
          setCheckoutError(b.signInRequiredForBilling);
          setVerifying(false);
          return;
        }

        const resp = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            planId,
            orderId: orderInfo.orderId,
            txnid: orderInfo.txnid,
            invoiceNumber: orderInfo.invoiceNumber,
            orderToken: orderInfo.orderToken,
            paymentMethod: cbOverrides?.method || paymentMethod,
          }),
        });

        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          subscription?: UserSubscription;
          entitlement?: UserEntitlement;
          reason?: string;
          detail?: string;
        } | null;

        if (!resp.ok || !data?.ok || !data.subscription) {
          setCheckoutError(data?.reason || b.paymentFailedMsg);
          setCheckoutDetail(data?.detail || null);
          setVerifying(false);
          return;
        }

        onSubscriptionActivated(data.subscription, data.entitlement);
        setPaymentSucceeded(true);
        setAwaitingPayuReturn(false);
        setVerifying(false);

        try {
          confetti({
            particleCount: 110,
            spread: 80,
            origin: { y: 0.6 },
            colors: ['#FFD700', '#D4AF37', '#00E5FF', '#FFF3B0'],
          });
        } catch {
          // ignore confetti failures
        }
      } catch {
        setCheckoutError(b.paymentFailedMsg);
        setVerifying(false);
      }
    },
    [
      orderInfo,
      planId,
      paymentMethod,
      getIdToken,
      b.signInRequiredForBilling,
      b.paymentFailedMsg,
      onSubscriptionActivated,
    ]
  );

  // Listen for cross-tab BroadcastChannel completion from the PayU return tab
  useEffect(() => {
    if (!open || !orderInfo || paymentSucceeded || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('nakshatralive_payu');
    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as {
        txnid?: string;
        ok?: boolean;
        subscription?: UserSubscription;
        entitlement?: UserEntitlement;
        reason?: string;
        detail?: string;
      } | null;
      if (!msg || msg.txnid !== orderInfo.txnid) return;
      setAwaitingPayuReturn(false);
      if (msg.ok && msg.subscription) {
        onSubscriptionActivated(msg.subscription, msg.entitlement);
        setPaymentSucceeded(true);
        setCheckoutError(null);
        setCheckoutDetail(null);
      } else {
        setCheckoutError(msg.reason || b.paymentFailedMsg);
        setCheckoutDetail(msg.detail || null);
      }
    };
    return () => {
      channel.close();
    };
  }, [open, orderInfo, paymentSucceeded, onSubscriptionActivated, b.paymentFailedMsg]);

  // Poll /api/payments/payu/status after redirecting user to PayU Payment Link
  useEffect(() => {
    if (!open || !awaitingPayuReturn || !orderInfo || paymentSucceeded) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const idToken = await getIdToken();
        if (!idToken || cancelled) return;
        const resp = await fetch(
          `/api/payments/payu/status?txnid=${encodeURIComponent(orderInfo.txnid)}`,
          { headers: { Authorization: `Bearer ${idToken}` } }
        );
        const statusData = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          callbackReceived?: boolean;
          callbackVerified?: boolean;
          reason?: string;
          detail?: string;
          method?: PaymentMethodId;
        } | null;
        if (cancelled) return;
        if (!resp.ok) {
          if (statusData?.reason) {
            setAwaitingPayuReturn(false);
            setCheckoutError(statusData.reason);
            setCheckoutDetail(statusData.detail || null);
          }
          return;
        }
        if (statusData?.callbackReceived) {
          setAwaitingPayuReturn(false);
          if (statusData.callbackVerified) {
            void verifyPayuWithServer({
              method: statusData.method,
            });
          } else {
            setCheckoutError(statusData.reason || 'PayU Payment Link verification failed');
            setCheckoutDetail(statusData.detail || null);
          }
        }
      } catch {
        // retry on next interval
      }
    };

    const id = window.setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open, awaitingPayuReturn, orderInfo, paymentSucceeded, getIdToken, verifyPayuWithServer]);

  if (!open || !planId) return null;

  const plan = PLAN_CATALOG[planId];

  const mailSubject = `NakshatraLive ${plan.name[language]} Receipt`;
  const mailBody = `${userName} — ${plan.name[language]} unlocked on NakshatraLive. Order ID: ${orderInfo?.orderId || ''}. Download your PDF anytime at https://nakshatralive.com`;
  const emailHref = `mailto:${encodeURIComponent(userEmail || '')}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(mailBody)}`;

  const methods: Array<{
    id: PaymentMethodId;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'payu_card', label: b.methodPayuCard, Icon: CreditCard },
    { id: 'payu_upi', label: b.methodPayuUpi, Icon: Smartphone },
    { id: 'payu_nb', label: b.methodPayuNb, Icon: Landmark },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#050A1F]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-[20px] border border-[#D4AF37]/45 bg-[#0B1226]/95 p-6 sm:p-7 space-y-5 shadow-[0_0_70px_rgba(212,175,55,0.24)] my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono-tech text-[#00E5FF] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{b.checkoutTitle}</span>
              </span>
              {(!orderInfo || orderInfo.payuEnv === 'TEST') && (
                <span className="px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF] font-mono-tech text-[10px] font-bold">
                  {b.payuTestBadge}
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#FFD700] mt-1">
              {plan.name[language]} · {plan.priceBadge[language]}
            </h2>
            <p className="text-xs text-[#F5F2EB]/65 mt-0.5">{b.checkoutSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={b.closeBtn}
            className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {paymentSucceeded ? (
          <div className="space-y-5 pt-2">
            <div className="rounded-2xl border border-[#FFD700]/55 bg-[#D4AF37]/12 p-5 text-center space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-[#FFD700] mx-auto" />
              <h3 className="font-display text-2xl font-bold text-[#FFD700]">
                {b.paymentSuccessTitle}
              </h3>
              <p className="text-xs sm:text-sm text-[#F5F2EB]/85 leading-relaxed">
                {b.paymentSuccessDesc}
              </p>
              {orderInfo && (
                <div className="font-mono-tech text-[11px] text-[#00E5FF] pt-1">
                  PayU Txn: {orderInfo.txnid}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onDownloadNow();
              }}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_28px_rgba(255,215,0,0.35)] hover:brightness-110"
            >
              <Download className="w-4 h-4" />
              <span>{b.downloadNowBtn}</span>
            </button>

            <div className="grid grid-cols-2 gap-3">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#25D366] text-[#050505] text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{b.whatsappPdfLinkBtn}</span>
              </a>
              <a
                href={emailHref}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#080E21]/90 text-[#FFD700] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>{b.emailPdfLinkBtn}</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#F5F2EB]/75 block">{b.selectPayMethod}</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {methods.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                      paymentMethod === id
                        ? 'border-[#FFD700] bg-[#D4AF37]/16 text-[#FFD700]'
                        : 'border-white/15 bg-[#080E21]/90 text-[#F5F2EB]/75 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* TEST MODE: Dedicated "Use Test Card" Box with Copyable PayU Sandbox Test Details */}
            {(!orderInfo || orderInfo.payuEnv === 'TEST') && (
              <div className="rounded-xl border border-[#FFD700]/45 bg-[#080E21]/92 p-4 space-y-3 text-xs shadow-[0_0_24px_rgba(255,215,0,0.08)]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-bold text-[#FFD700]">
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>{b.useTestCardTitle}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('payu_card');
                      copyText('primaryCard', '5123456789012346');
                      setTestCardApplied(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-[#050505] font-bold text-[11px] hover:brightness-110 cursor-pointer flex items-center gap-1.5"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{testCardApplied ? b.copiedLabel : b.useTestCardBtn}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-tech text-[11px]">
                  <div className="px-3 py-2 rounded-lg border border-white/15 bg-[#050A1F] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[#F5F2EB]/55 text-[10px] block">Mastercard Test</span>
                      <span className="text-[#FFD700] font-semibold">5123456789012346</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText('mc', '5123456789012346')}
                      className="text-[10px] text-[#00E5FF] hover:underline cursor-pointer shrink-0"
                    >
                      {copiedKey === 'mc' ? b.copiedLabel : b.copyLabel}
                    </button>
                  </div>

                  <div className="px-3 py-2 rounded-lg border border-white/15 bg-[#050A1F] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[#F5F2EB]/55 text-[10px] block">Visa Test</span>
                      <span className="text-[#FFD700] font-semibold">4111111111111111</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText('visa', '4111111111111111')}
                      className="text-[10px] text-[#00E5FF] hover:underline cursor-pointer shrink-0"
                    >
                      {copiedKey === 'visa' ? b.copiedLabel : b.copyLabel}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 font-mono-tech text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-[#050A1F]">
                    <span className="text-[#F5F2EB]/50 text-[9px] block">EXPIRY</span>
                    <span className="text-[#F5F2EB]">12/28</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-[#050A1F]">
                    <span className="text-[#F5F2EB]/50 text-[9px] block">CVV</span>
                    <span className="text-[#F5F2EB]">123</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-[#050A1F]">
                    <span className="text-[#F5F2EB]/50 text-[9px] block">OTP</span>
                    <span className="text-[#00E5FF]">123456</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg border border-white/12 bg-[#050A1F]">
                    <span className="text-[#F5F2EB]/50 text-[9px] block">UPI VPA</span>
                    <span className="text-[#00E5FF] truncate block">success@payu</span>
                  </div>
                </div>

                {testCardApplied && (
                  <p className="text-[11px] text-[#00E5FF] font-medium">{b.testCardCopiedMsg}</p>
                )}
              </div>
            )}

            {creatingOrder && (
              <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/5 p-3 text-xs text-[#00E5FF] flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-[#00E5FF] border-t-transparent rounded-full animate-spin" />
                <span>{b.paymentProcessing}</span>
              </div>
            )}

            {checkoutError && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-500/12 p-3.5 text-xs text-rose-100 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-rose-200">
                    {b.verifyFailedPrefix}: {checkoutError}
                  </div>
                  {checkoutDetail && <div className="text-rose-200/80">{checkoutDetail}</div>}
                </div>
              </div>
            )}

            {awaitingPayuReturn && !checkoutError && (
              <div className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 p-3 text-xs text-[#00E5FF] flex items-center gap-2.5">
                <span className="w-3.5 h-3.5 border-2 border-[#00E5FF] border-t-transparent rounded-full animate-spin shrink-0" />
                <span>{b.waitingPayuReturn}</span>
              </div>
            )}

            {orderInfo && (
              <div className="rounded-xl border border-white/12 bg-[#080E21]/85 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono-tech text-[11px] text-[#F5F2EB]/70">
                  <span>Invoice: {orderInfo.invoiceNumber}</span>
                  <span className="text-[#FFD700] font-bold">₹{orderInfo.amountInr} INR</span>
                </div>
                {orderInfo.productinfo && (
                  <div className="text-[11px] text-[#F5F2EB]/75 flex items-center justify-between gap-2">
                    <span>{orderInfo.productinfo}</span>
                    <span className="truncate text-[#00E5FF]">{orderInfo.customerName || userName}</span>
                  </div>
                )}
                <p className="text-[11px] text-[#F5F2EB]/65">{b.hashVerifyNote}</p>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              {orderInfo?.paymentLink &&
                orderInfo.paymentLink.startsWith('https://') &&
                (() => {
                  const isFramed =
                    typeof window !== 'undefined' && window.self !== window.top;
                  return (
                    <a
                      href={orderInfo.paymentLink}
                      target={isFramed ? '_blank' : '_self'}
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (creatingOrder || verifying) {
                          e.preventDefault();
                          return;
                        }
                        setCheckoutError(null);
                        setCheckoutDetail(null);
                        setAwaitingPayuReturn(true);
                      }}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>{b.payuGatewayBtn}</span>
                    </a>
                  );
                })()}

              <button
                type="button"
                disabled={!orderInfo || creatingOrder || verifying}
                onClick={() => void verifyPayuWithServer()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#00E5FF] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#00E5FF]/20 cursor-pointer disabled:opacity-45"
              >
                {verifying ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-[#00E5FF] border-t-transparent rounded-full animate-spin" />
                    <span>{b.paymentProcessing}</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{b.verifyReturnBtn}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
