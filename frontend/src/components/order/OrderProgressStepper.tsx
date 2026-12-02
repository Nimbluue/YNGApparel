import {
  FULFILLMENT_TYPE,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  type FulfillmentType,
  type OrderPaymentDto,
  type ProductionStatus,
} from '@yng/shared';
import { motion } from 'framer-motion';
import {
  Check,
  ClipboardCheck,
  CreditCard,
  PackageCheck,
  Printer,
  ShieldCheck,
  Truck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatLocalizedWibDate } from '../../utils/localizedLabels';
import { STUDIO_EASE } from '../../utils/motion';

export interface OrderProgressStepperProps {
  productionStatus: ProductionStatus;
  fulfillmentType: FulfillmentType;
  payments: readonly OrderPaymentDto[];
  cancelledReason?: string | null;
  estimatedFinishDate?: string | null;
  className?: string;
}

type StepVisualState = 'done' | 'active' | 'upcoming';

interface StepDescriptor {
  key: string;
  label: string;
  icon: LucideIcon;
  state: StepVisualState;
  hint?: string;
}

function resolveFiveStepProgress(input: {
  productionStatus: ProductionStatus;
  fulfillmentType: FulfillmentType;
  payments: readonly OrderPaymentDto[];
  t: (key: Parameters<ReturnType<typeof useLanguage>['t']>[0]) => string;
}): { steps: StepDescriptor[]; progressRatio: number } {
  const { productionStatus, fulfillmentType, payments, t } = input;
  const hasVerifiedPayment = payments.some((p) => p.status === PAYMENT_STATUS.VERIFIED);

  const isPickup = fulfillmentType === FULFILLMENT_TYPE.PICKUP;
  const lastStepLabel = isPickup ? t('order.step.pickupReady') : t('order.step.shipped');
  const LastIcon = isPickup ? PackageCheck : Truck;

  let activeIndex = 1;
  let progressRatio = 0.25;
  let lastStepHint: string | undefined;

  if (productionStatus === PRODUCTION_STATUS.NEW_ORDER) {
    if (hasVerifiedPayment) {
      activeIndex = 2;
      progressRatio = 0.5;
    } else {
      activeIndex = 1;
      progressRatio = 0.25;
    }
  } else if (productionStatus === PRODUCTION_STATUS.PRINT_QUEUE) {
    activeIndex = 2;
    progressRatio = 0.5;
  } else if (productionStatus === PRODUCTION_STATUS.PRESSING_QC) {
    activeIndex = 3;
    progressRatio = 0.75;
  } else if (productionStatus === PRODUCTION_STATUS.AWAITING_SETTLEMENT) {
    activeIndex = 4;
    progressRatio = 0.88;
    lastStepHint = t('order.step.awaitingSettlementHint');
  } else if (productionStatus === PRODUCTION_STATUS.SHIPPING) {
    activeIndex = 4;
    progressRatio = 1;
  } else if (productionStatus === PRODUCTION_STATUS.COMPLETED) {
    activeIndex = 5;
    progressRatio = 1;
  }

  const baseSteps: Array<{ key: string; label: string; icon: LucideIcon; hint?: string }> = [
    { key: 'received', label: t('order.step.received'), icon: ClipboardCheck },
    { key: 'payment', label: t('order.step.payment'), icon: CreditCard },
    { key: 'production', label: t('order.step.production'), icon: Printer },
    { key: 'qc', label: t('order.step.qc'), icon: ShieldCheck },
    { key: 'shipped', label: lastStepLabel, icon: LastIcon, hint: lastStepHint },
  ];

  const steps: StepDescriptor[] = baseSteps.map((step, index) => ({
    ...step,
    state: index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'upcoming',
  }));

  return { steps, progressRatio };
}

/**
 * Stepper progres pesanan 5-tahap (Order Masuk -> Pembayaran -> Produksi -> QC -> Dikirim)
 * dengan status khusus CANCELLED berwarna Crimson tertahan.
 */
export function OrderProgressStepper({
  productionStatus,
  fulfillmentType,
  payments,
  cancelledReason,
  estimatedFinishDate,
  className = '',
}: OrderProgressStepperProps) {
  const { locale, t } = useLanguage();

  if (productionStatus === PRODUCTION_STATUS.CANCELLED) {
    return (
      <section
        role="alert"
        className={`rounded-sm border border-crimson/30 bg-crimson-soft px-5 py-4 text-crimson ${className}`}
      >
        <div className="flex items-start gap-3">
          <XCircle size={20} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-sm font-semibold uppercase tracking-[0.08em] text-crimson sm:text-base">
              {t('order.cancelledBannerTitle')}
            </h2>
            {cancelledReason ? (
              <p className="text-xs leading-relaxed text-ink sm:text-sm">
                {t('order.cancelledBannerReason', { reason: cancelledReason })}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  const { steps, progressRatio } = resolveFiveStepProgress({
    productionStatus,
    fulfillmentType,
    payments,
    t,
  });

  return (
    <section
      aria-label={t('order.stepperAria')}
      className={`rounded-sm border border-line bg-surface p-5 sm:p-6 ${className}`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
        <p className="eyebrow">{t('order.stepperAria')}</p>
        {estimatedFinishDate ? (
          <p className="tabular-price text-xs font-medium text-ink-muted">
            {t('order.summary.estimatedFinish', {
              date: formatLocalizedWibDate(estimatedFinishDate, locale),
            })}
          </p>
        ) : null}
      </div>

      {/* Desktop 5-Column Horizontal Track */}
      <div className="relative hidden md:block">
        <div
          aria-hidden="true"
          className="absolute left-[10%] right-[10%] top-[18px] h-[2px] bg-stone"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progressRatio }}
            transition={{ duration: 0.55, ease: STUDIO_EASE }}
            className="h-full w-full origin-left bg-ink"
          />
        </div>

        <ol className="relative z-10 grid grid-cols-5 gap-3">
          {steps.map((step) => {
            const Icon = step.icon;
            const isDone = step.state === 'done';
            const isActive = step.state === 'active';

            return (
              <li key={step.key} className="flex flex-col items-center text-center">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 items-center justify-center rounded-sm border transition-colors duration-[180ms] ${
                    isDone
                      ? 'border-ink bg-ink text-white'
                      : isActive
                        ? 'border-2 border-crimson bg-surface text-crimson ring-4 ring-crimson/15'
                        : 'border-line-strong bg-parchment text-ink-muted'
                  }`}
                >
                  {isDone ? (
                    <Check size={16} strokeWidth={2.25} />
                  ) : (
                    <Icon size={16} strokeWidth={1.75} />
                  )}
                </span>

                <p
                  className={`mt-3 font-display text-xs font-semibold leading-snug ${
                    isDone || isActive ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {step.label}
                </p>

                <p
                  className={`mt-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                    isActive ? 'text-crimson' : 'text-ink-muted'
                  }`}
                >
                  {step.hint ??
                    (isDone
                      ? t('order.step.done')
                      : isActive
                        ? t('order.step.active')
                        : t('order.step.upcoming'))}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Mobile Compact Vertical Timeline (360px safe) */}
      <ol className="space-y-0 md:hidden">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isDone = step.state === 'done';
          const isActive = step.state === 'active';
          const isLast = index === steps.length - 1;

          return (
            <li key={step.key} className="relative flex gap-3.5 pb-4 last:pb-0">
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-[17px] top-9 w-[2px] ${
                    isDone ? 'bg-ink' : 'bg-stone'
                  }`}
                />
              ) : null}

              <span
                aria-hidden="true"
                className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border ${
                  isDone
                    ? 'border-ink bg-ink text-white'
                    : isActive
                      ? 'border-2 border-crimson bg-surface text-crimson ring-4 ring-crimson/15'
                      : 'border-line-strong bg-parchment text-ink-muted'
                }`}
              >
                {isDone ? (
                  <Check size={15} strokeWidth={2.25} />
                ) : (
                  <Icon size={15} strokeWidth={1.75} />
                )}
              </span>

              <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pt-1.5">
                <p
                  className={`font-display text-sm font-semibold ${
                    isDone || isActive ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {step.label}
                </p>
                <span
                  className={`shrink-0 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                    isActive ? 'text-crimson' : 'text-ink-muted'
                  }`}
                >
                  {step.hint ??
                    (isDone
                      ? t('order.step.done')
                      : isActive
                        ? t('order.step.active')
                        : t('order.step.upcoming'))}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      {productionStatus === PRODUCTION_STATUS.COMPLETED ? (
        <div className="mt-5 flex items-center gap-2.5 rounded-sm border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-status-ok">
          <Check size={15} strokeWidth={2} aria-hidden="true" className="shrink-0" />
          <span>{t('order.completedBanner')}</span>
        </div>
      ) : null}
    </section>
  );
}
