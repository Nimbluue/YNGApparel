import { PRODUCTION_STATUS, type ProductionStatus } from './enums.js';

export interface ProductionLeadTimeRange {
  minWorkdays: number;
  maxWorkdays: number;
}

export interface EstimatedLeadTimeDto extends ProductionLeadTimeRange {
  estimatedCompletionMinAt: string | null;
  estimatedCompletionMaxAt: string | null;
}

/**
 * Menghitung estimasi lama produksi (hari kerja Senin–Jumat) secara deterministik
 * berdasarkan total kuantitas pakaian pada pesanan.
 */
export function estimateProductionLeadTime(totalQty: number): ProductionLeadTimeRange {
  const safeQty = Number.isFinite(totalQty) ? Math.max(1, Math.floor(totalQty)) : 1;
  if (safeQty <= 12) {
    return { minWorkdays: 5, maxWorkdays: 7 };
  }
  if (safeQty <= 50) {
    return { minWorkdays: 7, maxWorkdays: 10 };
  }
  return { minWorkdays: 10, maxWorkdays: 14 };
}

/**
 * Menambahkan `workdays` hari kerja (melewati hari Sabtu & Minggu) dari tanggal awal berbasis UTC.
 */
export function addWorkdays(startDate: Date | string, workdays: number): Date {
  const cursor = startDate instanceof Date ? new Date(startDate.getTime()) : new Date(startDate);
  if (Number.isNaN(cursor.getTime())) {
    throw new Error('Tanggal awal perhitungan hari kerja tidak valid.');
  }
  const safeWorkdays = Number.isFinite(workdays) ? Math.max(0, Math.floor(workdays)) : 0;
  let added = 0;

  while (added < safeWorkdays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }

  return cursor;
}

/**
 * Menyusun DTO estimasi lead time produksi beserta rentang tanggal selesai estimasi
 * ketika pesanan sudah memasuki tahap produksi aktif (`PRINT_QUEUE` atau `PRESSING_QC`).
 */
export function buildOrderEstimatedLeadTime(input: {
  totalQty: number;
  productionStatus: ProductionStatus;
  productionStartedAt?: Date | string | null;
  fallbackUpdatedAt?: Date | string | null;
}): EstimatedLeadTimeDto {
  const range = estimateProductionLeadTime(input.totalQty);
  const inProduction =
    input.productionStatus === PRODUCTION_STATUS.PRINT_QUEUE ||
    input.productionStatus === PRODUCTION_STATUS.PRESSING_QC;

  if (!inProduction) {
    return {
      ...range,
      estimatedCompletionMinAt: null,
      estimatedCompletionMaxAt: null,
    };
  }

  const anchorRaw = input.productionStartedAt ?? input.fallbackUpdatedAt ?? null;
  if (!anchorRaw) {
    return {
      ...range,
      estimatedCompletionMinAt: null,
      estimatedCompletionMaxAt: null,
    };
  }

  const anchorDate = anchorRaw instanceof Date ? anchorRaw : new Date(anchorRaw);
  if (Number.isNaN(anchorDate.getTime())) {
    return {
      ...range,
      estimatedCompletionMinAt: null,
      estimatedCompletionMaxAt: null,
    };
  }

  return {
    ...range,
    estimatedCompletionMinAt: addWorkdays(anchorDate, range.minWorkdays).toISOString(),
    estimatedCompletionMaxAt: addWorkdays(anchorDate, range.maxWorkdays).toISOString(),
  };
}
