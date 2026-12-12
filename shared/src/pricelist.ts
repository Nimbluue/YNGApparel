/**
 * Kontrak & logika murni Exact Pricelist Matrix + Extra Add-ons (Batch 13).
 * Dipakai bersama oleh backend (pricingService, order) dan frontend (estimasi lokal Custom Lab).
 * Seluruh nominal adalah integer rupiah.
 */
import type { Rupiah } from './api.js';

/** Qty minimal (per bahan dalam satu pesanan) untuk memakai harga grosir 12+ Pcs. */
export const PRICELIST_WHOLESALE_MIN_QTY = 12;

/** Kode "sablon" untuk pakaian polos (tanpa titik sablon). */
export const PRICELIST_PLAIN_PRINT_CODE = 'Polos';

export const MASTER_EXTRA_GROUP = {
  PACKAGING: 'packaging',
  MERCHANDISE: 'merchandise',
} as const;

export type MasterExtraGroup = (typeof MASTER_EXTRA_GROUP)[keyof typeof MASTER_EXTRA_GROUP];

export const MAX_EXTRA_QTY = 100_000;

export interface PricelistMatrixCellDto {
  sizeCode: string;
  printCode: string;
  dimensionsCm: string | null;
  retailPrice: Rupiah | null;
  wholesale12Price: Rupiah | null;
  isAvailable: boolean;
}

export interface FabricSizeChartRowDto {
  sizeCode: string;
  dimensionsCm: string;
}

export interface FabricPricelistDto {
  fabricId: number;
  slug: string | null;
  name: string;
  categoryName: string | null;
  notes: string | null;
  sizeChartRows: FabricSizeChartRowDto[];
  cells: PricelistMatrixCellDto[];
}

export interface UnisexSizeChartRowDto {
  size: string;
  lengthCm: number;
  widthCm: number;
}

export interface UnisexSizeChartDto {
  categoryName: string;
  title: string | null;
  toleranceCm: string | null;
  rows: UnisexSizeChartRowDto[];
}

export interface MasterExtraDto {
  id: number;
  slug: string;
  name: string;
  groupType: MasterExtraGroup;
  unitPrice: Rupiah;
  minQty: number;
  unitLabel: string;
  dieCutSurchargePer100: Rupiah | null;
  notes: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface PublicPricelistDto {
  fabrics: FabricPricelistDto[];
  extras: MasterExtraDto[];
  /** Kunci = nama kategori (mis. "T-Shirt"). Fallback tabel dimensi bila bahan tak punya size chart. */
  unisexSizeCharts: Record<string, UnisexSizeChartDto>;
  /** Kunci = print_sizes.code. Harga sablon tambahan (titik ke-2 dst.) saat qty >= 12. */
  printWholesale12Plus: Record<string, Rupiah | null>;
}

export function pricelistCellKey(sizeCode: string, printCode: string): string {
  return `${sizeCode}|${printCode}`;
}

export function buildPricelistCellMap(
  cells: readonly PricelistMatrixCellDto[]
): Map<string, PricelistMatrixCellDto> {
  const map = new Map<string, PricelistMatrixCellDto>();
  for (const cell of cells) {
    map.set(pricelistCellKey(cell.sizeCode, cell.printCode), cell);
  }
  return map;
}

export interface MatrixExtraSpotInput {
  retailPrice: Rupiah;
  wholesale12PlusPrice: Rupiah | null;
}

export type MatrixPriceTier = 'RETAIL' | 'WHOLESALE_12';

export type MatrixPriceResult =
  | {
      ok: true;
      unitPrice: Rupiah;
      tier: MatrixPriceTier;
      /** Harga sel matrix (pakaian + sablon pertama). */
      cellPrice: Rupiah;
      /** Total tarif sablon titik ke-2 dst. */
      extraSpotsTotal: Rupiah;
    }
  | { ok: false; reason: string };

/**
 * Menghitung harga satuan dari satu sel matrix.
 * - qty bahan >= 12 dan wholesale_12_price tersedia -> harga grosir persis dari data kanonik.
 * - selain itu -> retail_price persis.
 * - sablon titik pertama sudah termasuk di sel; titik ke-2 dst. memakai tarif print_sizes
 *   (grosir bila qty >= 12, selain itu eceran).
 */
export function resolveMatrixUnitPrice(input: {
  cell: PricelistMatrixCellDto | undefined;
  fabricQty: number;
  extraSpots: readonly MatrixExtraSpotInput[];
  sizeCode: string;
  printCode: string;
}): MatrixPriceResult {
  const { cell, fabricQty, extraSpots, sizeCode, printCode } = input;
  if (!cell || !cell.isAvailable || cell.retailPrice === null) {
    const printLabel = printCode === PRICELIST_PLAIN_PRINT_CODE ? 'polos' : `sablon ${printCode}`;
    return {
      ok: false,
      reason: `Kombinasi ukuran ${sizeCode} dengan ${printLabel} tidak tersedia untuk bahan ini.`,
    };
  }

  const isWholesale = fabricQty >= PRICELIST_WHOLESALE_MIN_QTY;
  const useWholesale = isWholesale && cell.wholesale12Price !== null;
  const cellPrice = useWholesale ? (cell.wholesale12Price as Rupiah) : cell.retailPrice;

  let extraSpotsTotal = 0;
  for (const spot of extraSpots) {
    extraSpotsTotal +=
      isWholesale && spot.wholesale12PlusPrice !== null
        ? spot.wholesale12PlusPrice
        : spot.retailPrice;
  }

  return {
    ok: true,
    unitPrice: cellPrice + extraSpotsTotal,
    tier: useWholesale ? 'WHOLESALE_12' : 'RETAIL',
    cellPrice,
    extraSpotsTotal,
  };
}

export interface ExtraSelectionInput {
  slug: string;
  qty: number;
  /** Jumlah "mata" die cut (khusus item dengan dieCutSurchargePer100, mis. Sticker). */
  dieCutEyes?: number;
}

export interface ExtraLineDto {
  slug: string;
  name: string;
  groupType: MasterExtraGroup;
  unitLabel: string;
  qty: number;
  unitPrice: Rupiah;
  dieCutEyes: number;
  dieCutSurcharge: Rupiah;
  lineTotal: Rupiah;
  notes: string | null;
}

export type ExtrasCalculationResult =
  { ok: true; lines: ExtraLineDto[]; total: Rupiah } | { ok: false; reason: string };

export function calculateExtraLines(
  catalog: readonly MasterExtraDto[],
  selections: readonly ExtraSelectionInput[] | undefined | null
): ExtrasCalculationResult {
  const lines: ExtraLineDto[] = [];
  let total = 0;
  const seen = new Set<string>();

  for (const selection of selections ?? []) {
    const slug = typeof selection.slug === 'string' ? selection.slug.trim() : '';
    const extra = catalog.find((entry) => entry.slug === slug);
    if (!extra || !extra.isActive) {
      return { ok: false, reason: `Item tambahan "${slug || '-'}" tidak ditemukan atau nonaktif.` };
    }
    if (seen.has(slug)) {
      return { ok: false, reason: `Item tambahan "${extra.name}" dipilih lebih dari sekali.` };
    }
    seen.add(slug);

    const qty = selection.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_EXTRA_QTY) {
      return {
        ok: false,
        reason: `Jumlah "${extra.name}" harus bilangan bulat antara 1 dan ${MAX_EXTRA_QTY}.`,
      };
    }
    if (qty < extra.minQty) {
      return {
        ok: false,
        reason: `"${extra.name}" minimal ${extra.minQty} ${extra.unitLabel}.`,
      };
    }

    const dieCutEyes = selection.dieCutEyes ?? 0;
    if (!Number.isInteger(dieCutEyes) || dieCutEyes < 0 || dieCutEyes > MAX_EXTRA_QTY) {
      return { ok: false, reason: `Jumlah mata die cut "${extra.name}" tidak valid.` };
    }
    if (dieCutEyes > 0 && extra.dieCutSurchargePer100 === null) {
      return { ok: false, reason: `"${extra.name}" tidak memiliki opsi die cut.` };
    }

    const dieCutSurcharge =
      dieCutEyes > 0 && extra.dieCutSurchargePer100 !== null
        ? Math.ceil(dieCutEyes / 100) * extra.dieCutSurchargePer100
        : 0;
    const lineTotal = qty * extra.unitPrice + dieCutSurcharge;
    total += lineTotal;
    lines.push({
      slug: extra.slug,
      name: extra.name,
      groupType: extra.groupType,
      unitLabel: extra.unitLabel,
      qty,
      unitPrice: extra.unitPrice,
      dieCutEyes,
      dieCutSurcharge,
      lineTotal,
      notes: extra.notes,
    });
  }

  return { ok: true, lines, total };
}

/** Membaca kolom JSONB `orders.extras_json` secara aman untuk order lama maupun baru. */
export function parseOrderExtras(raw: unknown): ExtraLineDto[] {
  if (!Array.isArray(raw)) return [];
  const out: ExtraLineDto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.slug !== 'string' || typeof r.name !== 'string') continue;
    const qty = Number(r.qty);
    const unitPrice = Number(r.unitPrice);
    const lineTotal = Number(r.lineTotal);
    if (!Number.isFinite(qty) || !Number.isFinite(unitPrice) || !Number.isFinite(lineTotal)) {
      continue;
    }
    out.push({
      slug: r.slug,
      name: r.name,
      groupType: r.groupType === 'merchandise' ? 'merchandise' : 'packaging',
      unitLabel: typeof r.unitLabel === 'string' ? r.unitLabel : 'pcs',
      qty: Math.round(qty),
      unitPrice: Math.round(unitPrice),
      dieCutEyes: Math.max(0, Math.round(Number(r.dieCutEyes ?? 0) || 0)),
      dieCutSurcharge: Math.max(0, Math.round(Number(r.dieCutSurcharge ?? 0) || 0)),
      lineTotal: Math.round(lineTotal),
      notes: typeof r.notes === 'string' ? r.notes : null,
    });
  }
  return out;
}
