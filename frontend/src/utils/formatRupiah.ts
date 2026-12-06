import type { Rupiah } from '@yng/shared';

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: Rupiah | null | undefined): string {
  const value = Math.round(Number(amount) || 0);
  return rupiahFormatter.format(value);
}

export function formatWeightGram(grams: number | null | undefined): string {
  const safeGrams = Math.max(0, Math.round(Number(grams) || 0));
  if (safeGrams >= 1000) {
    const kg = (safeGrams / 1000).toLocaleString('id-ID', {
      minimumFractionDigits: safeGrams % 1000 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return `${kg} kg`;
  }
  return `${safeGrams} g`;
}
