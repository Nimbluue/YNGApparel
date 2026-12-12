import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, withTransaction } from '../src/config/database.js';
import {
  CANONICAL_CATEGORIES,
  CANONICAL_FABRIC_SORT_ORDER,
  CANONICAL_PRINT_CODES,
  CANONICAL_SIZE_ORDER,
  CATEGORY_CANONICAL_FABRIC_SLUGS,
  DEFAULT_STUDIO_FABRIC_COLORS,
  LEGACY_FABRIC_CODE_TO_CATEGORY,
  buildCanonicalMatrixCells,
  loadCanonicalPricelist,
  parsePrintDimensionsCm,
  resolveModelCategorySlug,
  slugToFabricCode,
} from '../src/utils/pricelistSyncHelpers.js';

export interface SyncMasterPricelistSummary {
  categories: number;
  fabrics: number;
  activeFabrics: number;
  fabricsWithColors: number;
  sizes: number;
  activeSizes: number;
  printSizes: number;
  activePrintSizes: number;
  matrixCells: number;
  extras: number;
  deactivatedPrintSizes: number;
  deactivatedSizes: number;
  deactivatedFabrics: number;
  linkedModelsByCategory: Record<string, number>;
}

/**
 * Sinkronisasi idempoten master pricelist, ukuran, sablon, bahan, warna bahan,
 * auto-link model->bahan, size chart dimensi, & item Extra dari `yng_master_pricelist_canonical.json`.
 *
 * ATURAN KETAT:
 * - TIDAK pernah menjalankan DELETE pada `garment_models`, `fabrics`, `sizes`, `print_sizes`,
 *   `fabric_colors`, `orders`, atau `users` (hanya soft-deactivate `is_active = FALSE` di luar PDF resmi).
 * - TIDAK pernah menimpa `catalog_categories.size_chart_image_path` yang sudah diunggah di Admin.
 */
export async function syncMasterPricelist(): Promise<SyncMasterPricelistSummary> {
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

    // 2. Sizes: pastikan tepat 23 ukuran resmi PDF aktif; nonaktifkan ukuran di luar daftar.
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
    const deactSizesRes = await client.query(
      `UPDATE sizes
       SET is_active = FALSE
       WHERE NOT (code = ANY($1::text[]))
         AND is_active = TRUE`,
      [orderedSizes]
    );

    // 3. Print sizes: pastikan tepat 8 sablon DTF resmi aktif (1..8); nonaktifkan sisanya (mis. A2_UJI, LOGO 10x10).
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
    const deactPrintsRes = await client.query(
      `UPDATE print_sizes
       SET is_active = FALSE
       WHERE NOT (code = ANY($1::text[]))
         AND is_active = TRUE`,
      [[...CANONICAL_PRINT_CODES]]
    );

    // 4. Fabrics: upsert 17 bahan kanonik dengan sort_order agar default kategori selalu tampil pertama.
    const fabricIdBySlug = new Map<string, number>();
    for (const [idx, garment] of canonical.garments.entries()) {
      const code = slugToFabricCode(garment.slug);
      const notes = garment.notes.length > 0 ? garment.notes.join(' · ') : null;
      const sizeChartJson = JSON.stringify(
        garment.rows.map((r) => ({ sizeCode: r.size, dimensionsCm: r.dimensions_cm }))
      );
      const sortIdx = CANONICAL_FABRIC_SORT_ORDER.indexOf(garment.slug);
      const sortOrder = sortIdx >= 0 ? sortIdx + 1 : 100 + idx + 1;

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
               sort_order = $7,
               is_active = TRUE
           WHERE id = $1`,
          [fabricId, garment.slug, garment.name, garment.category, notes, sizeChartJson, sortOrder]
        );
      } else {
        const insertedFabric = await client.query<{ id: number }>(
          `INSERT INTO fabrics (
             code, slug, name, category_name, notes, size_chart_rows,
             thickness_level, additional_price, sort_order, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, 3, 0, $7, TRUE)
           RETURNING id`,
          [code, garment.slug, garment.name, garment.category, notes, sizeChartJson, sortOrder]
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

    // 6. Warna 17 bahan kanonik: pastikan tiap bahan punya warna aktif (salin dari warna aktif eksisting kategori terkait tanpa menghapus warna/varian model).
    const existingColorsRes = await client.query<{
      fabric_id: number;
      code: string;
      category_name: string | null;
      color_name: string;
      color_hex: string;
    }>(
      `SELECT fc.fabric_id, f.code, f.category_name, fc.color_name, fc.color_hex
       FROM fabric_colors fc
       JOIN fabrics f ON f.id = fc.fabric_id
       WHERE fc.is_active = TRUE
       ORDER BY fc.sort_order ASC, fc.id ASC`
    );

    const activeColorCountByFabricId = new Map<number, number>();
    const poolByCategorySlug = new Map<string, Array<{ colorName: string; colorHex: string }>>();
    const globalColorPool: Array<{ colorName: string; colorHex: string }> = [];
    const seenGlobalColors = new Set<string>();

    for (const row of existingColorsRes.rows) {
      const fid = Number(row.fabric_id);
      activeColorCountByFabricId.set(fid, (activeColorCountByFabricId.get(fid) ?? 0) + 1);

      const globalKey = row.color_name.trim().toLowerCase();
      if (!seenGlobalColors.has(globalKey)) {
        seenGlobalColors.add(globalKey);
        globalColorPool.push({ colorName: row.color_name, colorHex: row.color_hex });
      }

      const catSlug =
        LEGACY_FABRIC_CODE_TO_CATEGORY[row.code.toUpperCase()] ??
        resolveModelCategorySlug({ categoryName: row.category_name });
      const catList = poolByCategorySlug.get(catSlug) ?? [];
      if (!catList.some((c) => c.colorName.trim().toLowerCase() === globalKey)) {
        catList.push({ colorName: row.color_name, colorHex: row.color_hex });
        poolByCategorySlug.set(catSlug, catList);
      }
    }

    for (const garment of canonical.garments) {
      const fabricId = fabricIdBySlug.get(garment.slug);
      if (!fabricId) continue;
      if ((activeColorCountByFabricId.get(fabricId) ?? 0) > 0) continue;

      const catSlug = resolveModelCategorySlug({ categoryName: garment.category });
      const categoryColors = poolByCategorySlug.get(catSlug);
      const sourceColors =
        categoryColors && categoryColors.length > 0
          ? categoryColors
          : globalColorPool.length > 0
            ? globalColorPool
            : DEFAULT_STUDIO_FABRIC_COLORS;

      for (const [cIdx, col] of sourceColors.entries()) {
        await client.query(
          `INSERT INTO fabric_colors (fabric_id, color_name, color_hex, sort_order, is_active)
           VALUES ($1, $2, $3, $4, TRUE)
           ON CONFLICT (fabric_id, color_name) DO UPDATE
             SET is_active = TRUE,
                 color_hex = EXCLUDED.color_hex`,
          [fabricId, col.colorName, col.colorHex, cIdx + 1]
        );
      }
    }

    // 7. Auto-link model aktif -> 17 bahan kanonik sesuai kategori; hapus hanya pivot ke bahan di luar kategori/legacy.
    const modelsRes = await client.query<{
      id: number;
      slug: string;
      name: string;
      category_slug: string | null;
      category_name: string | null;
    }>(
      `SELECT gm.id, gm.slug, gm.name, c.slug AS category_slug, c.name AS category_name
       FROM garment_models gm
       LEFT JOIN catalog_categories c ON c.id = gm.category_id
       WHERE gm.is_active = TRUE`
    );

    const linkedModelsByCategory: Record<string, number> = {};
    for (const model of modelsRes.rows) {
      const catSlug = resolveModelCategorySlug({
        categorySlug: model.category_slug,
        categoryName: model.category_name,
        modelName: model.name,
        modelSlug: model.slug,
      });
      const targetSlugs =
        CATEGORY_CANONICAL_FABRIC_SLUGS[catSlug] ?? CATEGORY_CANONICAL_FABRIC_SLUGS['t-shirt']!;
      const targetFabricIds = targetSlugs
        .map((s) => fabricIdBySlug.get(s))
        .filter((id): id is number => typeof id === 'number');
      if (targetFabricIds.length === 0) continue;

      await client.query(
        `DELETE FROM model_fabrics
         WHERE model_id = $1
           AND NOT (fabric_id = ANY($2::bigint[]))`,
        [model.id, targetFabricIds]
      );
      for (const fid of targetFabricIds) {
        await client.query(
          `INSERT INTO model_fabrics (model_id, fabric_id)
           VALUES ($1, $2)
           ON CONFLICT (model_id, fabric_id) DO NOTHING`,
          [model.id, fid]
        );
      }
      linkedModelsByCategory[catSlug] = (linkedModelsByCategory[catSlug] ?? 0) + 1;
    }

    // 8. Soft-deactivate semua bahan legacy di luar 17 slug kanonik (SETELAH relasi model dipindahkan).
    const canonicalFabricIds = [...fabricIdBySlug.values()];
    const deactFabricsRes = await client.query(
      `UPDATE fabrics
       SET is_active = FALSE
       WHERE NOT (id = ANY($1::bigint[]))
         AND is_active = TRUE`,
      [canonicalFabricIds]
    );

    // 9. Master Extras: upsert 7 item Extra.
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

    // 10. Ringkasan verifikasi pasca-sinkronisasi.
    const countsRes = await client.query<{
      active_fabrics: number;
      active_sizes: number;
      active_print_sizes: number;
      fabrics_with_colors: number;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM fabrics WHERE is_active = TRUE) AS active_fabrics,
         (SELECT COUNT(*)::int FROM sizes WHERE is_active = TRUE) AS active_sizes,
         (SELECT COUNT(*)::int FROM print_sizes WHERE is_active = TRUE) AS active_print_sizes,
         (SELECT COUNT(DISTINCT fc.fabric_id)::int
          FROM fabric_colors fc
          WHERE fc.fabric_id = ANY($1::bigint[]) AND fc.is_active = TRUE) AS fabrics_with_colors`,
      [canonicalFabricIds]
    );
    const counts = countsRes.rows[0];

    return {
      categories: CANONICAL_CATEGORIES.length,
      fabrics: canonical.garments.length,
      activeFabrics: Number(counts?.active_fabrics ?? canonical.garments.length),
      fabricsWithColors: Number(counts?.fabrics_with_colors ?? 0),
      sizes: orderedSizes.length,
      activeSizes: Number(counts?.active_sizes ?? orderedSizes.length),
      printSizes: canonical.print_sizes.length,
      activePrintSizes: Number(counts?.active_print_sizes ?? canonical.print_sizes.length),
      matrixCells: matrixCells.length,
      extras: canonical.extras.length,
      deactivatedPrintSizes: deactPrintsRes.rowCount ?? 0,
      deactivatedSizes: deactSizesRes.rowCount ?? 0,
      deactivatedFabrics: deactFabricsRes.rowCount ?? 0,
      linkedModelsByCategory,
    };
  });
}

async function main(): Promise<void> {
  try {
    const s = await syncMasterPricelist();
    const linkSummary = Object.entries(s.linkedModelsByCategory)
      .map(([cat, count]) => `${cat}:${count}`)
      .join(', ');
    console.log(
      `[sync:pricelist] Selesai sinkronisasi idempoten: ` +
        `${s.activeFabrics} bahan aktif (${s.fabricsWithColors}/${s.fabrics} punya warna), ` +
        `${s.activeSizes} ukuran aktif, ${s.activePrintSizes} sablon aktif, ` +
        `${s.matrixCells} sel matrix, ${s.extras} Extra | ` +
        `Deactivated legacy -> sablon:${s.deactivatedPrintSizes}, ukuran:${s.deactivatedSizes}, bahan:${s.deactivatedFabrics} | ` +
        `Model ter-link per kategori -> [${linkSummary || 'tidak ada model aktif'}]`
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
