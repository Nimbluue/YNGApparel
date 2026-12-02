/**
 * Badge status semantik dengan bentuk pill proporsional dan kontras monokrom bersih.
 */
import {
  DESIGN_STATUS,
  PAYMENT_STATUS,
  PRODUCTION_STATUS,
  type DesignStatus,
  type FulfillmentType,
  type PaymentStatus,
  type ProductionStatus,
} from '@yng/shared';
import type { ReactNode } from 'react';
import type { Locale } from '../../context/LanguageContext';
import {
  getLocalizedDesignStatusLabel,
  getLocalizedPaymentStatusLabel,
  getLocalizedProductionStatusLabel,
} from '../../utils/localizedLabels';

type BadgeVariant = 'neutral' | 'ok' | 'warn' | 'err' | 'info' | 'crimson';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-line bg-parchment text-ink',
  ok: 'border-[#059669]/25 bg-[#D1FAE5] text-[#047857]',
  warn: 'border-[#D97706]/30 bg-[#FEF3C7] text-[#B45309]',
  err: 'border-[#DC2626]/25 bg-[#FEE2E2] text-[#B91C1C]',
  info: 'border-[#2563EB]/25 bg-[#DBEAFE] text-[#1D4ED8]',
  crimson: 'border-crimson/25 bg-crimson-soft text-crimson',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-ink-muted',
  ok: 'bg-[#059669]',
  warn: 'bg-[#D97706]',
  err: 'bg-[#DC2626]',
  info: 'bg-[#2563EB]',
  crimson: 'bg-crimson',
};

export function Badge({ variant = 'neutral', children, className = '', dot = false }: BadgeProps) {
  return (
    <span
      className={`inline-flex min-h-7 items-center gap-2 rounded-sm border px-2.5 py-0.5 font-sans text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[variant]}`}
        />
      )}
      {children}
    </span>
  );
}

const PROD_STATUS_VARIANT: Record<ProductionStatus, BadgeVariant> = {
  [PRODUCTION_STATUS.NEW_ORDER]: 'info',
  [PRODUCTION_STATUS.PRINT_QUEUE]: 'info',
  [PRODUCTION_STATUS.PRESSING_QC]: 'info',
  [PRODUCTION_STATUS.AWAITING_SETTLEMENT]: 'warn',
  [PRODUCTION_STATUS.SHIPPING]: 'info',
  [PRODUCTION_STATUS.COMPLETED]: 'ok',
  [PRODUCTION_STATUS.CANCELLED]: 'err',
};

interface ProductionBadgeProps {
  status: ProductionStatus;
  fulfillmentType?: FulfillmentType;
  locale?: Locale;
  className?: string;
}

export function ProductionBadge({
  status,
  fulfillmentType,
  locale = 'id',
  className,
}: ProductionBadgeProps) {
  return (
    <Badge variant={PROD_STATUS_VARIANT[status]} dot className={className}>
      {getLocalizedProductionStatusLabel(status, fulfillmentType, locale)}
    </Badge>
  );
}

const PAY_STATUS_VARIANT: Record<PaymentStatus, BadgeVariant> = {
  [PAYMENT_STATUS.PENDING]: 'warn',
  [PAYMENT_STATUS.VERIFIED]: 'ok',
  [PAYMENT_STATUS.REJECTED]: 'err',
};

interface PaymentBadgeProps {
  status: PaymentStatus;
  proofImagePath?: string | null;
  locale?: Locale;
  className?: string;
}

export function PaymentBadge({
  status,
  proofImagePath,
  locale = 'id',
  className,
}: PaymentBadgeProps) {
  return (
    <Badge variant={PAY_STATUS_VARIANT[status]} dot className={className}>
      {getLocalizedPaymentStatusLabel(status, proofImagePath ?? null, locale)}
    </Badge>
  );
}

const DESIGN_STATUS_VARIANT: Record<DesignStatus, BadgeVariant> = {
  [DESIGN_STATUS.PENDING]: 'neutral',
  [DESIGN_STATUS.NEED_REVISION]: 'err',
  [DESIGN_STATUS.APPROVED]: 'ok',
};

interface DesignBadgeProps {
  status: DesignStatus;
  locale?: Locale;
  className?: string;
}

export function DesignBadge({ status, locale = 'id', className }: DesignBadgeProps) {
  return (
    <Badge variant={DESIGN_STATUS_VARIANT[status]} dot className={className}>
      {getLocalizedDesignStatusLabel(status, locale)}
    </Badge>
  );
}
