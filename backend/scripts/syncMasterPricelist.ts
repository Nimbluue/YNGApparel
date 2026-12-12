import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, withTransaction } from '../src/config/database.js';
import {
  CANONICAL_CATEGORIES,
  CANONICAL_SIZE_ORDER,
  buildCanonicalMatrixCells,
  loadCanonicalPricelist,
  parsePrintDimensionsCm,
  slugToFabricCode,
} from '../src/utils/pricelistSyncHelpers.js';

/**
 * Sinkronisasi idempoten master pricelist, ukuran, sablon, bahan, size chart dimensi,
 * & item Extra dari `backend/src/data/yng_master_pricelist_canonical.json`.
 *
 * ATURAN KETAT:
 * - TIDAK pernah menghapus atau menimpa `garment_models`, `fabric_colors`, `orders`, atau `users`.
 * - TIDAK pernah menimpa `catalog_categories.size_chart_image_path` yang sudah diunggah di Admin.
 */
export async function syncMasterPricelist(): Promise<{
  categories: number;
  fabrics: number;
  sizes: number;
  printSizes: number;
  matrixCells: number;
  extras: number;
}> {
  const canonical = loadCanonicalPricelist();
  const matrixCells = buildCanonicalMatrixCells(canonical);

  return withTransaction(async (client) => {
    // 1. Kategori: upsert nama & slug; hanya update size_chart_rows & size_chart_tolerance (JANGAN sentuh size_chart_image_path).
    for (const cat of CANONICAL_CATEGORIES) {
      const unisex = canonical.unisex_size_charts[cat.name];
      const sizeChartRowsJson = unisex
        ? JSON.stringify(
            unisex.rows.map((r) => ({
              size: r.size,
              lengthCm: r.length_cm,
              widthCm: r.width_cm,
            }))
          )
        : null;
      const tolerance = unisex?.tolerance_cm ?? null;

      const existingCat = await client.query<{ id: string }>(
        `SELECT id FROM catalog_categories WHERE slug = $1 OR lower(name) = lower($2) LIMIT 1`,
        [cat.slug, cat.name]
      );
      if (existingCat.rows[0]) {
        await client.query(
          `UPDATE catalog_categories
           SET size_chart_rows = COALESCE($2::jsonb, size_chart_rows),
               size_chart_tolerance = COALESCE($3, size_chart_tolerance)
           WHERE id = $1`,
          [existingCat.rows[0].id, sizeChartRowsJson, tolerance]
        );
      } else {
        await client.query(
          `INSERT INTO catalog_categories
             (name, slug, sort_order, is_active, size_chart_rows, size_chart_tolerance)
           VALUES ($1, $2, $3, TRUE, $4::jsonb, $5)
           ON CONFLICT (slug) DO UPDATE
             SET size_chart_rows = COALESCE(EXCLUDED.size_chart_rows, catalog_categories.size_chart_rows),
                 size_chart_tolerance = COALESCE(EXCLUDED.size_chart_tolerance, catalog_categories.size_chart_tolerance)`,
          [cat.name, cat.slug, cat.sortOrder, sizeChartRowsJson, tolerance]
        );
      }
    }

    // 2. Sizes: pastikan seluruh ukuran (0..5XL & 2..13) tersedia dengan sort_order rapi.
    const seenSizes = new Set<string>(CANONICAL_SIZE_ORDER);
    for (const garment of canonical.garments) {
      for (const row of garment.rows) {
        seenSizes.add(row.size);
      }
    }
    const orderedSizes = [...seenSizes].sort((a, b) => {
      const idxA = CANONICAL_SIZE_ORDER.indexOf(a);
      const idxB = CANONICAL_SIZE_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
    for (const [idx, code] of orderedSizes.entries()) {
      await client.query(
        `INSERT INTO sizes (code, sort_order, extra_charge, is_active)
         VALUES ($1, $2, 0, TRUE)
         ON CONFLICT (code) DO UPDATE
           SET sort_order = EXCLUDED.sort_order,
               is_active = TRUE`,
        [code, idx + 1]
      );
    }

    // 3. Print sizes: 8 ukuran DTF (eceran + tarif 12+).
    for (const [idx, printSize] of canonical.print_sizes.entries()) {
      const dims = parsePrintDimensionsCm(printSize.dimensions);
      const dimCompact = `${dims.widthCm}x${dims.heightCm}`;
      await client.query(
        `INSERT INTO print_sizes (
           code, name, dimensions_cm, dimensions_label, width_cm, height_cm,
           price_per_spot, wholesale_price_12_plus, sort_order, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               dimensions_cm = EXCLUDED.dimensions_cm,
               dimensions_label = EXCLUDED.dimensions_label,
               width_cm = EXCLUDED.width_cm,
               height_cm = EXCLUDED.height_cm,
               price_per_spot = EXCLUDED.price_per_spot,
               wholesale_price_12_plus = EXCLUDED.wholesale_price_12_plus,
               sort_order = EXCLUDED.sort_order,
               is_active = TRUE`,
        [
          printSize.code,
          printSize.name,
          dimCompact,
          printSize.dimensions,
          dims.widthCm,
          dims.heightCm,
          printSize.retail_price,
          printSize.wholesale_12_plus_price,
          idx + 1,
        ]
      );
    }

    // 4. Fabrics: upsert 17 bahan kanonik tanpa memutus model_fabrics / fabric_colors eksisting.
    const fabricIdBySlug = new Map<string, number>();
    for (const [idx, garment] of canonical.garments.entries()) {
      const code = slugToFabricCode(garment.slug);
      const notes = garment.notes.length > 0 ? garment.notes.join(' · ') : null;
      const sizeChartJson = JSON.stringify(
        garment.rows.map((r) => ({ sizeCode: r.size, dimensionsCm: r.dimensions_cm }))
      );

      const existingFabric = await client.query<{ id: number }>(
        `SELECT id FROM fabrics
         WHERE slug = $1 OR lower(name) = lower($2) OR code = $3
         ORDER BY CASE WHEN slug = $1 THEN 0 WHEN lower(name) = lower($2) THEN 1 ELSE 2 END
         LIMIT 1`,
        [garment.slug, garment.name, code]
      );

      let fabricId: number;
      if (existingFabric.rows[0]) {
        fabricId = Number(existingFabric.rows[0].id);
        await client.query(
          `UPDATE fabrics
           SET slug = $2,
               name = $3,
               category_name = $4,
               notes = $5,
               size_chart_rows = $6::jsonb,
               is_active = TRUE
           WHERE id = $1`,
          [fabricId, garment.slug, garment.name, garment.category, notes, sizeChartJson]
        );
      } else {
        const insertedFabric = await client.query<{ id: number }>(
          `INSERT INTO fabrics (
             code, slug, name, category_name, notes, size_chart_rows,
             thickness_level, additional_price, sort_order, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, 3, 0, $7, TRUE)
           RETURNING id`,
          [code, garment.slug, garment.name, garment.category, notes, sizeChartJson, idx + 1]
        );
        fabricId = Number(insertedFabric.rows[0]!.id);
      }
      fabricIdBySlug.set(garment.slug, fabricId);
    }

    // 5. Pricelist matrix: upsert seluruh sel harga.
    for (const cell of matrixCells) {
      const fabricId = fabricIdBySlug.get(cell.fabricSlug);
      if (!fabricId) continue;
      await client.query(
        `INSERT INTO pricelist_matrix (
           fabric_id, size_code, print_code, dimensions_cm,
           retail_price, wholesale_12_price, is_available
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (fabric_id, size_code, print_code) DO UPDATE
           SET dimensions_cm = EXCLUDED.dimensions_cm,
               retail_price = EXCLUDED.retail_price,
               wholesale_12_price = EXCLUDED.wholesale_12_price,
               is_available = EXCLUDED.is_available`,
        [
          fabricId,
          cell.sizeCode,
          cell.printCode,
          cell.dimensionsCm,
          cell.retailPrice,
          cell.wholesale12Price,
          cell.isAvailable,
        ]
      );
    }

    // 6. Master Extras: upsert 7 item Extra.
    for (const [idx, extra] of canonical.extras.entries()) {
      await client.query(
        `INSERT INTO master_extras (
           slug, name, group_type, unit_price, min_qty, unit_label,
           die_cut_surcharge_per_100, notes, is_active, sort_order
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)
         ON CONFLICT (slug) DO UPDATE
           SET name = EXCLUDED.name,
               group_type = EXCLUDED.group_type,
               unit_price = EXCLUDED.unit_price,
               min_qty = EXCLUDED.min_qty,
               unit_label = EXCLUDED.unit_label,
               die_cut_surcharge_per_100 = EXCLUDED.die_cut_surcharge_per_100,
               notes = EXCLUDED.notes,
               sort_order = EXCLUDED.sort_order,
               is_active = TRUE`,
        [
          extra.slug,
          extra.name,
          extra.group,
          extra.unit_price,
          extra.min_qty,
          extra.unit_label,
          extra.die_cut_surcharge_per_100 ?? null,
          extra.notes ?? null,
          idx + 1,
        ]
      );
    }

    return {
      categories: CANONICAL_CATEGORIES.length,
      fabrics: canonical.garments.length,
      sizes: orderedSizes.length,
      printSizes: canonical.print_sizes.length,
      matrixCells: matrixCells.length,
      extras: canonical.extras.length,
    };
  });
}

async function main(): Promise<void> {
  try {
    const summary = await syncMasterPricelist();
    console.log(
      `[sync:pricelist] Selesai sinkronisasi idempoten: ${summary.categories} kategori, ${summary.fabrics} bahan, ${summary.sizes} ukuran, ${summary.printSizes} sablon, ${summary.matrixCells} sel matrix, ${summary.extras} item Extra.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[sync:pricelist] Gagal:', message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  void main();
}
