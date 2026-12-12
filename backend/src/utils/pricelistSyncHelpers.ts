import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface CanonicalPrintSize {
  code: string;
  name: string;
  dimensions: string;
  retail_price: number;
  wholesale_12_plus_price: number;
}

export interface CanonicalWholesaleBundle {
  fabric_key: string;
  min_qty: number;
  eligible_sizes: string[];
  prices: Record<string, number | null>;
}

export interface CanonicalExtra {
  slug: string;
  name: string;
  unit_price: number;
  min_qty: number;
  unit_label: string;
  notes: string | null;
  die_cut_surcharge_per_100?: number | null;
  group: 'packaging' | 'merchandise';
}

export interface CanonicalGarmentRow {
  size: string;
  pdf_size_label: string;
  dimensions_cm: string;
  available: boolean;
  prices: Record<string, number | null>;
}

export interface CanonicalGarment {
  slug: string;
  name: string;
  category: string;
  notes: string[];
  rows: CanonicalGarmentRow[];
}

export interface CanonicalUnisexSizeChart {
  title: string;
  tolerance_cm: string;
  rows: Array<{ size: string; length_cm: number; width_cm: number }>;
}

export interface CanonicalPricelistJson {
  source_document: string;
  verified_stats: {
    print_size_count: number;
    wholesale_bundle_count: number;
    extra_item_count: number;
    garment_fabric_count: number;
    total_matrix_rows: number;
    total_non_null_price_cells: number;
  };
  print_sizes: CanonicalPrintSize[];
  wholesale_12_plus: Record<string, CanonicalWholesaleBundle>;
  extras: CanonicalExtra[];
  garments: CanonicalGarment[];
  unisex_size_charts: Record<string, CanonicalUnisexSizeChart>;
  pdf_footnotes?: string;
}

export const CANONICAL_SIZE_ORDER: readonly string[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  '13',
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '3XL',
  '4XL',
  '5XL',
];

export const CANONICAL_CATEGORIES: ReadonlyArray<{
  name: string;
  slug: string;
  sortOrder: number;
}> = [
  { name: 'T-Shirt', slug: 't-shirt', sortOrder: 1 },
  { name: 'Hoodie', slug: 'hoodie', sortOrder: 2 },
  { name: 'Sweatshirt', slug: 'sweatshirt', sortOrder: 3 },
  { name: 'Polo Shirt', slug: 'polo-shirt', sortOrder: 4 },
  { name: 'Raglan', slug: 'raglan', sortOrder: 5 },
  { name: 'Kids', slug: 'kids', sortOrder: 6 },
];

export function resolveCanonicalPricelistPath(): string {
  const __filename = fileURLToPath(import.meta.url);
  const candidates = [
    path.resolve(path.dirname(__filename), '../data/yng_master_pricelist_canonical.json'),
    path.resolve(path.dirname(__filename), '../../src/data/yng_master_pricelist_canonical.json'),
    path.resolve(process.cwd(), 'src/data/yng_master_pricelist_canonical.json'),
    path.resolve(process.cwd(), 'backend/src/data/yng_master_pricelist_canonical.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('File yng_master_pricelist_canonical.json tidak ditemukan.');
}

export function loadCanonicalPricelist(
  filePath = resolveCanonicalPricelistPath()
): CanonicalPricelistJson {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as CanonicalPricelistJson;
}

export function parsePrintDimensionsCm(dimensions: string): { widthCm: number; heightCm: number } {
  const normalized = dimensions.replace(/,/g, '.').replace(/cm/gi, '').trim();
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)/);
  if (!match) {
    throw new Error(`Format dimensi sablon tidak dikenali: "${dimensions}"`);
  }
  return {
    widthCm: Number(match[1]),
    heightCm: Number(match[2]),
  };
}

export function normalizeWholesalePrintCode(rawKey: string): string {
  return rawKey === 'Logo Kerah' ? 'Logo' : rawKey;
}

export function slugToFabricCode(slug: string): string {
  return slug
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
}

export interface NormalizedMatrixCellRecord {
  fabricSlug: string;
  sizeCode: string;
  printCode: string;
  dimensionsCm: string;
  retailPrice: number | null;
  wholesale12Price: number | null;
  isAvailable: boolean;
}

/**
 * Membangun seluruh sel `(fabricSlug, sizeCode, printCode)` dari JSON kanonik,
 * termasuk menggabungkan tarif grosir `wholesale_12_plus` untuk ukuran yang memenuhi syarat.
 */
export function buildCanonicalMatrixCells(
  canonical: CanonicalPricelistJson
): NormalizedMatrixCellRecord[] {
  const wholesaleByFabricSlug = new Map<string, CanonicalWholesaleBundle>();
  for (const bundle of Object.values(canonical.wholesale_12_plus)) {
    wholesaleByFabricSlug.set(bundle.fabric_key, bundle);
  }

  const cells: NormalizedMatrixCellRecord[] = [];

  for (const garment of canonical.garments) {
    const bundle = wholesaleByFabricSlug.get(garment.slug);
    const eligibleSizes = new Set(bundle?.eligible_sizes ?? []);
    const wholesalePrices = new Map<string, number | null>();
    if (bundle) {
      for (const [rawPrintKey, price] of Object.entries(bundle.prices)) {
        wholesalePrices.set(normalizeWholesalePrintCode(rawPrintKey), price);
      }
    }

    for (const row of garment.rows) {
      for (const [printCode, rawRetail] of Object.entries(row.prices)) {
        const retailPrice = rawRetail === null ? null : Math.round(rawRetail);
        const rawWholesale = eligibleSizes.has(row.size)
          ? (wholesalePrices.get(printCode) ?? null)
          : null;
        const wholesale12Price = rawWholesale === null ? null : Math.round(rawWholesale);
        const isAvailable = Boolean(row.available) && retailPrice !== null;

        cells.push({
          fabricSlug: garment.slug,
          sizeCode: row.size,
          printCode,
          dimensionsCm: row.dimensions_cm,
          retailPrice,
          wholesale12Price,
          isAvailable,
        });
      }
    }
  }

  return cells;
}
