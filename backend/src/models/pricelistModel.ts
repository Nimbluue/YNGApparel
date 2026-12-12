import {
  buildPricelistCellMap,
  type FabricPricelistDto,
  type FabricSizeChartRowDto,
  type MasterExtraDto,
  type MasterExtraGroup,
  type PricelistMatrixCellDto,
  type PublicPricelistDto,
  type UnisexSizeChartDto,
} from '@yng/shared';
import { query } from '../config/database.js';
import type { SqlQueryExecutor } from './catalogModel.js';

export interface PricelistMatrixRow {
  fabric_id: number;
  size_code: string;
  print_code: string;
  dimensions_cm: string | null;
  retail_price: number | null;
  wholesale_12_price: number | null;
  is_available: boolean;
}

export interface MasterExtraRow {
  id: number;
  slug: string;
  name: string;
  group_type: string;
  unit_price: number;
  min_qty: number;
  unit_label: string;
  die_cut_surcharge_per_100: number | null;
  notes: string | null;
  is_active: boolean;
  sort_order: number;
}

const defaultExecutor: SqlQueryExecutor = { query };

const EXTRA_COLUMNS =
  'id, slug, name, group_type, unit_price, min_qty, unit_label, die_cut_surcharge_per_100, notes, is_active, sort_order';

function toNullableInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

export function matrixRowToCell(row: PricelistMatrixRow): PricelistMatrixCellDto {
  return {
    sizeCode: row.size_code,
    printCode: row.print_code,
    dimensionsCm: row.dimensions_cm,
    retailPrice: toNullableInt(row.retail_price),
    wholesale12Price: toNullableInt(row.wholesale_12_price),
    isAvailable: row.is_available,
  };
}

export function extraRowToDto(row: MasterExtraRow): MasterExtraDto {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    groupType: (row.group_type === 'merchandise' ? 'merchandise' : 'packaging') as MasterExtraGroup,
    unitPrice: Math.round(Number(row.unit_price)),
    minQty: Number(row.min_qty),
    unitLabel: row.unit_label,
    dieCutSurchargePer100: toNullableInt(row.die_cut_surcharge_per_100),
    notes: row.notes,
    isActive: row.is_active,
    sortOrder: Number(row.sort_order),
  };
}

function parseSizeChartRows(raw: unknown): FabricSizeChartRowDto[] {
  if (!Array.isArray(raw)) return [];
  const rows: FabricSizeChartRowDto[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      const sizeCode = record.sizeCode ?? record.size;
      const dimensions = record.dimensionsCm ?? record.dimensions_cm;
      if (typeof sizeCode === 'string' && typeof dimensions === 'string') {
        rows.push({ sizeCode, dimensionsCm: dimensions });
      }
    }
  }
  return rows;
}

function parseUnisexRows(raw: unknown): UnisexSizeChartDto['rows'] {
  if (!Array.isArray(raw)) return [];
  const rows: UnisexSizeChartDto['rows'] = [];
  for (const entry of raw) {
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      const length = Number(record.lengthCm ?? record.length_cm);
      const width = Number(record.widthCm ?? record.width_cm);
      if (typeof record.size === 'string' && Number.isFinite(length) && Number.isFinite(width)) {
        rows.push({ size: record.size, lengthCm: length, widthCm: width });
      }
    }
  }
  return rows;
}

export const pricelistModel = {
  /** Memuat sel matrix untuk sekumpulan bahan, dikelompokkan per bahan. */
  async loadMatrixByFabricIds(
    fabricIds: readonly number[],
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<Map<number, Map<string, PricelistMatrixCellDto>>> {
    const result = new Map<number, Map<string, PricelistMatrixCellDto>>();
    if (fabricIds.length === 0) return result;

    const res = await executor.query<PricelistMatrixRow>(
      `SELECT fabric_id, size_code, print_code, dimensions_cm, retail_price, wholesale_12_price, is_available
       FROM pricelist_matrix
       WHERE fabric_id = ANY($1::bigint[])`,
      [fabricIds]
    );
    const grouped = new Map<number, PricelistMatrixCellDto[]>();
    for (const row of res.rows) {
      const list = grouped.get(Number(row.fabric_id)) ?? [];
      list.push(matrixRowToCell(row));
      grouped.set(Number(row.fabric_id), list);
    }
    for (const [fabricId, cells] of grouped) {
      result.set(fabricId, buildPricelistCellMap(cells));
    }
    return result;
  },

  async listExtras(
    includeInactive: boolean,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<MasterExtraDto[]> {
    const res = await executor.query<MasterExtraRow>(
      `SELECT ${EXTRA_COLUMNS}
       FROM master_extras
       ${includeInactive ? '' : 'WHERE is_active = TRUE'}
       ORDER BY sort_order ASC, id ASC`
    );
    return res.rows.map(extraRowToDto);
  },

  async getPublicPricelist(
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<PublicPricelistDto> {
    const [fabricsRes, matrixRes, extras, categoriesRes, printRes] = await Promise.all([
      executor.query<{
        id: number;
        slug: string | null;
        name: string;
        category_name: string | null;
        notes: string | null;
        size_chart_rows: unknown;
      }>(
        `SELECT f.id, f.slug, f.name, f.category_name, f.notes, f.size_chart_rows
         FROM fabrics f
         WHERE f.is_active = TRUE
           AND (f.size_chart_rows IS NOT NULL
                OR EXISTS (SELECT 1 FROM pricelist_matrix m WHERE m.fabric_id = f.id))
         ORDER BY f.sort_order ASC, f.id ASC`
      ),
      executor.query<PricelistMatrixRow>(
        `SELECT fabric_id, size_code, print_code, dimensions_cm, retail_price, wholesale_12_price, is_available
         FROM pricelist_matrix
         ORDER BY fabric_id ASC, id ASC`
      ),
      pricelistModel.listExtras(false, executor),
      executor.query<{
        name: string;
        size_chart_rows: unknown;
        size_chart_tolerance: string | null;
      }>(
        `SELECT name, size_chart_rows, size_chart_tolerance
         FROM catalog_categories
         WHERE size_chart_rows IS NOT NULL`
      ),
      executor.query<{ code: string; wholesale_price_12_plus: number | null }>(
        `SELECT code, wholesale_price_12_plus FROM print_sizes WHERE is_active = TRUE`
      ),
    ]);

    const cellsByFabric = new Map<number, PricelistMatrixCellDto[]>();
    for (const row of matrixRes.rows) {
      const list = cellsByFabric.get(Number(row.fabric_id)) ?? [];
      list.push(matrixRowToCell(row));
      cellsByFabric.set(Number(row.fabric_id), list);
    }

    const fabrics: FabricPricelistDto[] = fabricsRes.rows.map((row) => ({
      fabricId: Number(row.id),
      slug: row.slug,
      name: row.name,
      categoryName: row.category_name,
      notes: row.notes,
      sizeChartRows: parseSizeChartRows(row.size_chart_rows),
      cells: cellsByFabric.get(Number(row.id)) ?? [],
    }));

    const unisexSizeCharts: Record<string, UnisexSizeChartDto> = {};
    for (const row of categoriesRes.rows) {
      const rows = parseUnisexRows(row.size_chart_rows);
      if (rows.length > 0) {
        unisexSizeCharts[row.name] = {
          categoryName: row.name,
          title: `SIZE CHART ${row.name.toUpperCase()} UNISEX`,
          toleranceCm: row.size_chart_tolerance,
          rows,
        };
      }
    }

    const printWholesale12Plus: Record<string, number | null> = {};
    for (const row of printRes.rows) {
      printWholesale12Plus[row.code] = toNullableInt(row.wholesale_price_12_plus);
    }

    return { fabrics, extras, unisexSizeCharts, printWholesale12Plus };
  },

  // ---------------------------------------------------------------- Admin

  async listMatrixForFabric(
    fabricId: number,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<PricelistMatrixCellDto[]> {
    const res = await executor.query<PricelistMatrixRow>(
      `SELECT fabric_id, size_code, print_code, dimensions_cm, retail_price, wholesale_12_price, is_available
       FROM pricelist_matrix
       WHERE fabric_id = $1
       ORDER BY id ASC`,
      [fabricId]
    );
    return res.rows.map(matrixRowToCell);
  },

  async listMatrixFabrics(
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<{ id: number; name: string; slug: string | null; cellCount: number }[]> {
    const res = await executor.query<{
      id: number;
      name: string;
      slug: string | null;
      cell_count: number;
    }>(
      `SELECT f.id, f.name, f.slug, COUNT(m.id)::int AS cell_count
       FROM fabrics f
       JOIN pricelist_matrix m ON m.fabric_id = f.id
       GROUP BY f.id, f.name, f.slug, f.sort_order
       ORDER BY f.sort_order ASC, f.id ASC`
    );
    return res.rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      cellCount: Number(row.cell_count),
    }));
  },

  async updateMatrixCell(
    input: {
      fabricId: number;
      sizeCode: string;
      printCode: string;
      retailPrice: number | null;
      wholesale12Price: number | null;
      isAvailable: boolean;
    },
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<PricelistMatrixCellDto | null> {
    const res = await executor.query<PricelistMatrixRow>(
      `UPDATE pricelist_matrix
       SET retail_price = $4, wholesale_12_price = $5, is_available = $6
       WHERE fabric_id = $1 AND size_code = $2 AND print_code = $3
       RETURNING fabric_id, size_code, print_code, dimensions_cm, retail_price, wholesale_12_price, is_available`,
      [
        input.fabricId,
        input.sizeCode,
        input.printCode,
        input.retailPrice,
        input.wholesale12Price,
        input.isAvailable,
      ]
    );
    return res.rows[0] ? matrixRowToCell(res.rows[0]) : null;
  },

  async createExtra(
    input: Omit<MasterExtraDto, 'id'>,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<MasterExtraDto> {
    const res = await executor.query<MasterExtraRow>(
      `INSERT INTO master_extras
         (slug, name, group_type, unit_price, min_qty, unit_label, die_cut_surcharge_per_100, notes, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${EXTRA_COLUMNS}`,
      [
        input.slug,
        input.name,
        input.groupType,
        input.unitPrice,
        input.minQty,
        input.unitLabel,
        input.dieCutSurchargePer100,
        input.notes,
        input.isActive,
        input.sortOrder,
      ]
    );
    return extraRowToDto(res.rows[0] as MasterExtraRow);
  },

  async updateExtra(
    id: number,
    input: Omit<MasterExtraDto, 'id' | 'slug'>,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<MasterExtraDto | null> {
    const res = await executor.query<MasterExtraRow>(
      `UPDATE master_extras
       SET name = $2, group_type = $3, unit_price = $4, min_qty = $5, unit_label = $6,
           die_cut_surcharge_per_100 = $7, notes = $8, is_active = $9, sort_order = $10
       WHERE id = $1
       RETURNING ${EXTRA_COLUMNS}`,
      [
        id,
        input.name,
        input.groupType,
        input.unitPrice,
        input.minQty,
        input.unitLabel,
        input.dieCutSurchargePer100,
        input.notes,
        input.isActive,
        input.sortOrder,
      ]
    );
    return res.rows[0] ? extraRowToDto(res.rows[0]) : null;
  },

  async listPrintWholesale(executor: SqlQueryExecutor = defaultExecutor): Promise<
    {
      id: number;
      code: string;
      name: string;
      retailPrice: number;
      wholesale12Plus: number | null;
    }[]
  > {
    const res = await executor.query<{
      id: number;
      code: string;
      name: string;
      price_per_spot: number;
      wholesale_price_12_plus: number | null;
    }>(
      `SELECT id, code, name, price_per_spot, wholesale_price_12_plus
       FROM print_sizes
       ORDER BY sort_order ASC, id ASC`
    );
    return res.rows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      name: row.name,
      retailPrice: Math.round(Number(row.price_per_spot)),
      wholesale12Plus: toNullableInt(row.wholesale_price_12_plus),
    }));
  },

  async updatePrintWholesale(
    id: number,
    wholesale12Plus: number | null,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<boolean> {
    const res = await executor.query(
      `UPDATE print_sizes SET wholesale_price_12_plus = $2 WHERE id = $1`,
      [id, wholesale12Plus]
    );
    return (res.rowCount ?? 0) > 0;
  },
};

export type PricelistModel = typeof pricelistModel;

export default pricelistModel;
