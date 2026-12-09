import {
  FULFILLMENT_TYPE,
  SHIPPING_METHOD,
  SHIPPING_RATE_SOURCE,
  type FulfillmentType,
  type ShippingRateSource,
} from '@yng/shared';
import type { Locale } from '../context/LanguageContext';
import { formatRupiah, formatWeightGram } from './formatRupiah';

export function computeChargeableWeightKg(totalWeightGram: number): number {
  if (!Number.isFinite(totalWeightGram) || totalWeightGram <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(totalWeightGram / 1000));
}

export function formatShippingRateSourceLabel(
  source: ShippingRateSource,
  locale: Locale = 'id'
): string {
  if (source === SHIPPING_RATE_SOURCE.API) {
    return locale === 'en' ? 'Courier API' : 'API Ekspedisi';
  }
  if (source === SHIPPING_RATE_SOURCE.PICKUP) {
    return locale === 'en' ? 'Workshop Pickup Rp 0' : 'Ambil di Workshop Rp 0';
  }
  return locale === 'en' ? 'Workshop Zone Rate' : 'Tarif Zona Workshop';
}

export function formatShippingBreakdownLine(
  input: {
    shippingMethod?: string | null;
    fulfillmentType?: FulfillmentType | null;
    totalWeightGram: number;
    chargeableWeightKg?: number;
    shippingCost: number;
  },
  locale: Locale = 'id'
): string | null {
  const isPickup =
    input.shippingMethod === SHIPPING_METHOD.PICKUP ||
    input.fulfillmentType === FULFILLMENT_TYPE.PICKUP;
  if (isPickup) {
    return locale === 'en' ? 'Workshop Pickup · Rp 0' : 'Ambil di Workshop · Rp 0';
  }

  const safeWeight = Math.max(0, Math.round(Number(input.totalWeightGram) || 0));
  if (safeWeight <= 0) {
    return null;
  }

  const billedKg = input.chargeableWeightKg ?? computeChargeableWeightKg(safeWeight);
  const safeCost = Math.max(0, Math.round(Number(input.shippingCost) || 0));
  const ratePerKg = billedKg > 0 && safeCost > 0 ? Math.round(safeCost / billedKg) : 0;
  const billedLabel = locale === 'en' ? 'billed' : 'dibulatkan';
  const ratePart = ratePerKg > 0 ? ` · ${formatRupiah(ratePerKg)}/kg` : '';

  return `${formatWeightGram(safeWeight)} → ${billedLabel} ${billedKg} kg${ratePart}`;
}
