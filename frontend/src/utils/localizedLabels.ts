import {
  DESIGN_STATUS,
  FULFILLMENT_TYPE,
  PAYMENT_METHOD,
  PAYMENT_SCHEME,
  PAYMENT_STAGE,
  PAYMENT_STATUS,
  PRINT_POSITION,
  PRINT_POSITION_LABELS,
  PRODUCTION_STATUS,
  getDesignStatusLabel,
  getFulfillmentLabel,
  getPaymentSchemeLabel,
  getPaymentStageLabel,
  getPaymentStatusLabel,
  getProductionStatusLabel,
  type DesignStatus,
  type FulfillmentType,
  type PaymentMethod,
  type PaymentScheme,
  type PaymentStage,
  type PaymentStatus,
  type PrintPosition,
  type ProductionStatus,
  type Rupiah,
} from '@yng/shared';
import type { Locale } from '../context/LanguageContext';
import { formatRupiah } from './formatRupiah';

const EN_PRODUCTION_LABELS: Readonly<Record<ProductionStatus, string>> = {
  [PRODUCTION_STATUS.NEW_ORDER]: 'NEW ORDER & DESIGN CHECK',
  [PRODUCTION_STATUS.PRINT_QUEUE]: 'PRINTING QUEUE',
  [PRODUCTION_STATUS.PRESSING_QC]: 'PRESSING & QC',
  [PRODUCTION_STATUS.AWAITING_SETTLEMENT]: 'AWAITING SETTLEMENT',
  [PRODUCTION_STATUS.SHIPPING]: 'SHIPPING',
  [PRODUCTION_STATUS.COMPLETED]: 'COMPLETED',
  [PRODUCTION_STATUS.CANCELLED]: 'CANCELLED',
};

const EN_DESIGN_LABELS: Readonly<Record<DesignStatus, string>> = {
  [DESIGN_STATUS.PENDING]: 'PENDING REVIEW',
  [DESIGN_STATUS.NEED_REVISION]: 'NEEDS REVISION',
  [DESIGN_STATUS.APPROVED]: 'APPROVED',
};

const EN_FULFILLMENT_LABELS: Readonly<Record<FulfillmentType, string>> = {
  [FULFILLMENT_TYPE.SHIP]: 'DELIVERY',
  [FULFILLMENT_TYPE.PICKUP]: 'WORKSHOP PICKUP',
};

const EN_PRINT_POSITION_LABELS: Readonly<Record<PrintPosition, string>> = {
  [PRINT_POSITION.FRONT_CHEST]: 'Front Chest',
  [PRINT_POSITION.FRONT_CENTER]: 'Front Center',
  [PRINT_POSITION.BACK_CENTER]: 'Back Center',
  [PRINT_POSITION.BACK_UPPER]: 'Upper Back',
  [PRINT_POSITION.LEFT_SLEEVE]: 'Left Sleeve',
  [PRINT_POSITION.RIGHT_SLEEVE]: 'Right Sleeve',
  [PRINT_POSITION.COLLAR]: 'Collar',
  [PRINT_POSITION.OTHER]: 'Other',
};

export function getLocalizedProductionStatusLabel(
  status: ProductionStatus,
  fulfillmentType: FulfillmentType = FULFILLMENT_TYPE.SHIP,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return getProductionStatusLabel(status, fulfillmentType);
  }
  if (status === PRODUCTION_STATUS.SHIPPING && fulfillmentType === FULFILLMENT_TYPE.PICKUP) {
    return 'READY FOR PICKUP';
  }
  return EN_PRODUCTION_LABELS[status] || status;
}

export function getLocalizedDesignStatusLabel(status: DesignStatus, locale: Locale = 'id'): string {
  if (locale !== 'en') {
    return getDesignStatusLabel(status);
  }
  return EN_DESIGN_LABELS[status] || status;
}

export function getLocalizedPaymentStatusLabel(
  status: PaymentStatus,
  proofImagePath: string | null = null,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return getPaymentStatusLabel(status, proofImagePath);
  }
  if (status === PAYMENT_STATUS.PENDING) {
    return proofImagePath ? 'AWAITING VERIFICATION' : 'AWAITING PROOF';
  }
  if (status === PAYMENT_STATUS.VERIFIED) return 'VERIFIED';
  if (status === PAYMENT_STATUS.REJECTED) return 'REJECTED';
  return status;
}

export function getLocalizedPaymentStageLabel(
  stage: PaymentStage,
  dpPercentSnapshot: number | null = null,
  shippingCost = 0,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return getPaymentStageLabel(stage, dpPercentSnapshot, shippingCost);
  }
  const pct = Number(dpPercentSnapshot);
  const hasPct = Number.isFinite(pct) && pct > 0 && pct < 100;

  if (stage === PAYMENT_STAGE.DP) {
    return hasPct ? `DEPOSIT ${pct}%` : 'DEPOSIT';
  }
  if (stage === PAYMENT_STAGE.SETTLEMENT) {
    const baseLabel = hasPct ? `BALANCE ${100 - pct}%` : 'FINAL BALANCE';
    return Number(shippingCost) > 0 ? `${baseLabel} + SHIPPING` : baseLabel;
  }
  if (stage === PAYMENT_STAGE.FULL) return 'FULL PAYMENT';
  if (stage === PAYMENT_STAGE.SHIPPING_FEE) return 'SHIPPING FEE';
  return stage;
}

export function getLocalizedPaymentSchemeLabel(
  scheme: PaymentScheme,
  dpPercentSnapshot: number | null = null,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return getPaymentSchemeLabel(scheme, dpPercentSnapshot);
  }
  if (scheme === PAYMENT_SCHEME.FULL) return 'FULL PAYMENT';
  if (scheme === PAYMENT_SCHEME.DP) {
    const pct = Number(dpPercentSnapshot);
    return Number.isFinite(pct) && pct > 0 && pct < 100 ? `DEPOSIT ${pct}%` : 'DEPOSIT';
  }
  return scheme;
}

export function getLocalizedFulfillmentLabel(
  fulfillmentType: FulfillmentType,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return getFulfillmentLabel(fulfillmentType);
  }
  return EN_FULFILLMENT_LABELS[fulfillmentType] || fulfillmentType;
}

export function getLocalizedPrintPositionLabel(
  position: PrintPosition,
  locale: Locale = 'id'
): string {
  if (locale !== 'en') {
    return PRINT_POSITION_LABELS[position] || position;
  }
  return EN_PRINT_POSITION_LABELS[position] || position;
}

export function formatLocalizedWibDateTime(
  value: string | null | undefined,
  locale: Locale = 'id'
): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return (
    new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date) + ' WIB'
  );
}

export function formatLocalizedWibDate(
  value: string | null | undefined,
  locale: Locale = 'id'
): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatLocalizedShippingCostLabel(
  input: {
    fulfillmentType: FulfillmentType;
    shippingMethod?: string | null;
    shippingCourier?: string | null;
    shippingService?: string | null;
    shippingCost: Rupiah | null | undefined;
    productionStatus: ProductionStatus;
  },
  locale: Locale = 'id'
): string {
  if (input.fulfillmentType === FULFILLMENT_TYPE.PICKUP || input.shippingMethod === 'PICKUP') {
    return locale === 'en' ? 'Rp 0 (Workshop Pickup)' : 'Rp 0 (Ambil di Workshop)';
  }
  const cost = Number(input.shippingCost ?? 0);
  if (cost > 0 || Boolean(input.shippingCourier || input.shippingService)) {
    return formatRupiah(cost);
  }
  if (
    input.productionStatus === PRODUCTION_STATUS.NEW_ORDER ||
    input.productionStatus === PRODUCTION_STATUS.PRINT_QUEUE ||
    input.productionStatus === PRODUCTION_STATUS.PRESSING_QC
  ) {
    return locale === 'en' ? 'Pending QC' : 'Menunggu QC';
  }
  return formatRupiah(0);
}

/**
 * Menerjemahkan instruksi pembayaran bawaan ke EN saat locale === 'en' tanpa mengubah instruksi custom.
 */
export function localizePaymentInstructions(
  raw: string | null | undefined,
  method: PaymentMethod,
  locale: Locale = 'id'
): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    if (locale !== 'en') return null;
    return method === PAYMENT_METHOD.QRIS
      ? 'Scan the QRIS code, pay the exact amount, then upload your payment proof.'
      : 'Transfer the exact amount, then upload your payment proof.';
  }
  if (locale !== 'en') return trimmed;

  const lower = trimmed.toLowerCase();
  if (lower.includes('scan qris') && lower.includes('upload bukti')) {
    return 'Scan the QRIS code, pay the exact amount, then upload your payment proof.';
  }
  if (lower.includes('transfer sesuai nominal') && lower.includes('upload bukti')) {
    return 'Transfer the exact amount, then upload your payment proof.';
  }
  return trimmed;
}

/**
 * Memformat angka nominal rupiah mentah di dalam kalimat (mis. `Rp 258000` -> `Rp 258.000`).
 */
export function formatInlineRupiahAmounts(text: string): string {
  return text.replace(/\bRp\s*([0-9]+)(?![0-9.])/gi, (_match, rawDigits: string) => {
    const amount = Number(rawDigits);
    if (!Number.isFinite(amount)) return `Rp ${rawDigits}`;
    return `Rp ${amount.toLocaleString('id-ID')}`;
  });
}

/**
 * Melokalisasi estimasi waktu produksi standar ke ID atau EN.
 */
export function localizeProductionEstimate(raw: string, locale: Locale = 'id'): string {
  const trimmed = raw.trim();
  if (!trimmed || locale !== 'en') return trimmed;
  return trimmed.replace(/\bhari kerja\b/gi, 'business days').replace(/\bhari\b/gi, 'days');
}

function mapHistoryPaymentStageEn(stageToken: string): string {
  const upper = stageToken.trim().toUpperCase();
  if (upper === 'DP') return 'DP';
  if (upper === 'FULL') return 'FULL';
  if (upper === 'SETTLEMENT' || upper === 'PELUNASAN') return 'BALANCE';
  if (upper === 'SHIPPING_FEE' || upper === 'ONGKIR') return 'SHIPPING FEE';
  return upper;
}

function mapHistoryDesignStatusEn(statusToken: string): string {
  const upper = statusToken.trim().toUpperCase();
  if (upper === 'APPROVED') return 'Approved';
  if (upper === 'NEED_REVISION') return 'Needs Revision';
  if (upper === 'PENDING') return 'Pending Review';
  return statusToken;
}

/**
 * Memetakan catatan riwayat status standar backend ke Bahasa Indonesia (terformat rapi)
 * atau Bahasa Inggris ketika `locale === 'en'`.
 */
export function localizeOrderHistoryNote(
  raw: string | null | undefined,
  locale: Locale = 'id'
): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  if (locale !== 'en') {
    return formatInlineRupiahAmounts(trimmed);
  }

  if (trimmed === 'Pesanan dibuat dari keranjang website.') {
    return 'Order placed from website cart.';
  }

  const manualMatch = /^Order manual \((.+?)\) dibuat oleh admin(.*)$/i.exec(trimmed);
  if (manualMatch) {
    const source = manualMatch[1];
    const suffix = manualMatch[2]?.toLowerCase() ?? '';
    return suffix.includes('pembayaran awal diterima')
      ? `Manual order (${source}) created by admin with initial payment received.`
      : `Manual order (${source}) created by admin.`;
  }

  const verifiedMatch =
    /^Pembayaran\s+\(?([A-Z_]+)\)?\s+sebesar\s+Rp\s*([0-9.]+)\s+diverifikasi\.?$/i.exec(trimmed);
  if (verifiedMatch) {
    const stage = mapHistoryPaymentStageEn(verifiedMatch[1]!);
    const amountFormatted = formatInlineRupiahAmounts(`Rp ${verifiedMatch[2]!}`);
    return `Payment (${stage}) of ${amountFormatted} verified.`;
  }

  const rejectedPayMatch = /^Pembayaran\s+\(?([A-Z_]+)\)?\s+ditolak:\s*(.+)$/i.exec(trimmed);
  if (rejectedPayMatch) {
    const stage = mapHistoryPaymentStageEn(rejectedPayMatch[1]!);
    return `Payment (${stage}) rejected: ${formatInlineRupiahAmounts(rejectedPayMatch[2]!)}`;
  }

  const designReviewMatch = /^Review desain:\s*([A-Z_]+)(?:\s*[—-]\s*(.+))?$/i.exec(trimmed);
  if (designReviewMatch) {
    const statusLabel = mapHistoryDesignStatusEn(designReviewMatch[1]!);
    const note = designReviewMatch[2]?.trim();
    return note ? `Design review: ${statusLabel} — ${note}` : `Design review: ${statusLabel}`;
  }

  const qcUploadMatch = /^Admin mengunggah\s+(\d+)\s+foto QC\.?$/i.exec(trimmed);
  if (qcUploadMatch) {
    const count = Number(qcUploadMatch[1]);
    return `Admin uploaded ${count} QC ${count === 1 ? 'photo' : 'photos'}.`;
  }

  const shippingCostMatch = /^Ongkir diatur ke\s+Rp\s*([0-9.]+)(?:\s*\((.+)\))?\.?$/i.exec(trimmed);
  if (shippingCostMatch) {
    const feeFormatted = formatInlineRupiahAmounts(`Rp ${shippingCostMatch[1]!}`);
    const note = shippingCostMatch[2]?.trim();
    return note
      ? `Shipping fee set to ${feeFormatted} (${note}).`
      : `Shipping fee set to ${feeFormatted}.`;
  }

  const resiMatch = /^Resi pengiriman diperbarui:\s*(.+)$/i.exec(trimmed);
  if (resiMatch) {
    return `Tracking number updated: ${resiMatch[1]!.trim()}`;
  }

  const discountMatch = /^Diskon diperbarui menjadi\s+Rp\s*([0-9.]+)(?:\s*\((.+)\))?\.?$/i.exec(
    trimmed
  );
  if (discountMatch) {
    const discountFormatted = formatInlineRupiahAmounts(`Rp ${discountMatch[1]!}`);
    const note = discountMatch[2]?.trim();
    return note
      ? `Discount updated to ${discountFormatted} (${note}).`
      : `Discount updated to ${discountFormatted}.`;
  }

  if (/^Data pengiriman\s*\/\s*alamat diperbarui oleh admin\.?$/i.test(trimmed)) {
    return 'Shipping & address details updated by admin.';
  }

  const approvedCancelMatch =
    /^Dibatalkan \(pengajuan pelanggan disetujui\):\s*(.+?)\s*\(Refund:\s*Rp\s*([0-9.]+)\)\.?$/i.exec(
      trimmed
    );
  if (approvedCancelMatch) {
    const refundFormatted = formatInlineRupiahAmounts(`Rp ${approvedCancelMatch[2]!}`);
    return `Cancelled (customer request approved): ${approvedCancelMatch[1]!.trim()} (Refund: ${refundFormatted})`;
  }

  const adminCancelMatch = /^Dibatalkan:\s*(.+?)\s*\(Refund:\s*Rp\s*([0-9.]+)\)\.?$/i.exec(trimmed);
  if (adminCancelMatch) {
    const refundFormatted = formatInlineRupiahAmounts(`Rp ${adminCancelMatch[2]!}`);
    return `Cancelled: ${adminCancelMatch[1]!.trim()} (Refund: ${refundFormatted})`;
  }

  const instantCancelMatch = /^Dibatalkan langsung oleh pelanggan:\s*(.+)$/i.exec(trimmed);
  if (instantCancelMatch) {
    return `Cancelled directly by customer: ${instantCancelMatch[1]}`;
  }

  const requestCancelMatch = /^Pengajuan pembatalan oleh pelanggan:\s*(.+)$/i.exec(trimmed);
  if (requestCancelMatch) {
    return `Cancellation requested by customer: ${requestCancelMatch[1]}`;
  }

  const rejectedCancelMatch = /^Pengajuan pembatalan ditolak oleh admin:\s*(.+)$/i.exec(trimmed);
  if (rejectedCancelMatch) {
    return `Cancellation request rejected by admin: ${rejectedCancelMatch[1]}`;
  }

  if (/^Pesanan dibatalkan otomatis/i.test(trimmed)) {
    return 'Order automatically cancelled after payment deadline expired.';
  }

  if (/^Pesanan selesai otomatis/i.test(trimmed)) {
    return 'Order automatically completed after delivery.';
  }

  return formatInlineRupiahAmounts(trimmed);
}
