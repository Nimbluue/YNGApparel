import type { QueryResult, QueryResultRow } from 'pg';
import { query } from '../config/database.js';
import type {
  AppSettingRow,
  CatalogCategoryRow,
  CatalogCollectionRow,
  FabricColorRow,
  FabricRow,
  GarmentModelRow,
  ModelColorVariantRow,
  PaymentAccountRow,
  PrintSizeRow,
  SizeRow,
} from './masterModel.js';
import type { AppSettingKey, MasterExtraDto, PricelistMatrixCellDto } from '@yng/shared';
import pricelistModel from './pricelistModel.js';

export const PUBLIC_CATALOG_SETTING_KEYS: readonly AppSettingKey[] = [
  'store_name',
  'admin_whatsapp',
  'dp_percent',
  'dp_min_qty',
  'production_estimate_text',
  'max_design_file_mb',
  'homepage_config',
  'shipping_config',
];

export interface SqlQueryExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
}

export interface PricingLookupIds {
  modelIds: number[];
  fabricIds: number[];
  fabricColorIds: number[];
  sizeIds: number[];
  printSizeIds: number[];
  /** true = muat katalog Extra aktif (master_extras) untuk validasi & harga Extra. */
  includeExtras?: boolean;
}

export interface PricingReferenceData {
  modelsById: Map<number, GarmentModelRow>;
  fabricsById: Map<number, FabricRow>;
  compatibleModelFabrics: Set<string>;
  fabricColorsById: Map<number, FabricColorRow>;
  colorVariantsByModelId?: Map<number, ModelColorVariantRow[]>;
  sizesById: Map<number, SizeRow>;
  printSizesById: Map<number, PrintSizeRow>;
  /** Matrix harga persis per bahan (kunci dalam: `${sizeCode}|${printCode}`). Opsional agar backward-compatible. */
  pricelistByFabricId?: Map<number, Map<string, PricelistMatrixCellDto>>;
  /** Katalog Extra aktif (hanya dimuat bila lookup.includeExtras). */
  extrasCatalog?: MasterExtraDto[];
  dpMinQty: number;
  dpPercent: number;
}

export interface CatalogReviewStats {
  averageRating: number;
  reviewCount: number;
}

export interface ActiveModelDetailResult {
  model: GarmentModelRow;
  category: CatalogCategoryRow | null;
  collection: CatalogCollectionRow | null;
  fabrics: FabricRow[];
  colorsByFabric: Map<number, FabricColorRow[]>;
  colorVariants?: ModelColorVariantRow[];
  reviewStats?: CatalogReviewStats;
}

export interface CatalogRepository {
  listActiveCategories(): Promise<CatalogCategoryRow[]>;
  listActiveCollections(): Promise<CatalogCollectionRow[]>;
  listActiveModels(): Promise<{
    models: GarmentModelRow[];
    fabricIdsByModel: Map<number, number[]>;
    categoriesById: Map<string, CatalogCategoryRow>;
    collectionsById: Map<string, CatalogCollectionRow>;
    colorVariantsByModel?: Map<number, ModelColorVariantRow[]>;
    reviewStatsByModel?: Map<number, CatalogReviewStats>;
  }>;
  findActiveModelDetailBySlug(slug: string): Promise<ActiveModelDetailResult | null>;
  listActiveFabrics(): Promise<{
    fabrics: FabricRow[];
    colorsByFabric: Map<number, FabricColorRow[]>;
  }>;
  listActiveSizes(): Promise<SizeRow[]>;
  listActivePrintSizes(): Promise<PrintSizeRow[]>;
  listPublicSettings(): Promise<AppSettingRow[]>;
  listActivePaymentAccounts(): Promise<PaymentAccountRow[]>;
  loadPricingReferenceData(
    lookup: PricingLookupIds,
    executor?: SqlQueryExecutor
  ): Promise<PricingReferenceData>;
}

const defaultExecutor: SqlQueryExecutor = { query };

const CATEGORY_COLUMNS =
  'id, name, slug, description, size_chart_image_path, sort_order, is_active, created_at, updated_at';
const COLLECTION_COLUMNS =
  'id, name, slug, description, status, sort_order, is_active, created_at, updated_at';
const MODEL_COLUMNS =
  'id, slug, name, description, base_price, weight_gram, image_path, mockup_template, category_id, collection_id, color_mode, default_color_name, default_color_hex, allow_custom_color, sort_order, is_active, created_at, updated_at';
const MODEL_COLOR_VARIANT_COLUMNS =
  'id, model_id, name, hex_code, image_path, sort_order, is_active, created_at, updated_at';
const FABRIC_COLUMNS =
  'id, code, name, description, gsm_weight, thickness_level, comfort_level, additional_price, image_path, macro_image_path, sort_order, is_active, created_at, updated_at';
const FABRIC_COLUMNS_ALIASED =
  'f.id, f.code, f.name, f.description, f.gsm_weight, f.thickness_level, f.comfort_level, f.additional_price, f.image_path, f.macro_image_path, f.sort_order, f.is_active, f.created_at, f.updated_at';
const FABRIC_COLOR_COLUMNS = 'id, fabric_id, color_name, color_hex, sort_order, is_active';
const SIZE_COLUMNS = 'id, code, sort_order, extra_charge, is_active';
const PRINT_SIZE_COLUMNS =
  'id, code, name, dimensions_cm, width_cm, height_cm, price_per_spot, wholesale_price_12_plus, sort_order, is_active';
const PAYMENT_ACCOUNT_COLUMNS =
  'id, method, provider_name, account_number, account_holder, qr_image_path, instructions, is_active, created_at, updated_at';

function groupColorsByFabric(rows: readonly FabricColorRow[]): Map<number, FabricColorRow[]> {
  const colorsByFabric = new Map<number, FabricColorRow[]>();
  for (const color of rows) {
    const list = colorsByFabric.get(color.fabric_id) ?? [];
    list.push(color);
    colorsByFabric.set(color.fabric_id, list);
  }
  return colorsByFabric;
}

export const catalogModel: CatalogRepository = {
  async listActiveCategories() {
    const result = await query<CatalogCategoryRow>(
      `SELECT c.id, c.name, c.slug, c.description, c.size_chart_image_path, c.sort_order,
              c.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              c.created_at, c.updated_at
       FROM catalog_categories c
       LEFT JOIN garment_models gm ON gm.category_id = c.id
       WHERE c.is_active = TRUE
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );

    if (result.rows.length === 0) {
      return [];
    }

    const categoryIds = result.rows.map((row) => row.id);
    const relRes = await query<{
      category_id: string;
      collection_id: string;
      collection_slug: string;
    }>(
      `SELECT ccc.category_id, col.id AS collection_id, col.slug AS collection_slug
       FROM catalog_category_collections ccc
       INNER JOIN catalog_collections col ON col.id = ccc.collection_id
       WHERE ccc.category_id = ANY($1::uuid[])
         AND col.is_active = TRUE
         AND col.status <> 'ARCHIVED'
       ORDER BY col.sort_order ASC, col.name ASC`,
      [categoryIds]
    );

    const idsByCat = new Map<string, string[]>();
    const slugsByCat = new Map<string, string[]>();
    for (const rel of relRes.rows) {
      const idList = idsByCat.get(rel.category_id) ?? [];
      idList.push(rel.collection_id);
      idsByCat.set(rel.category_id, idList);

      const slugList = slugsByCat.get(rel.category_id) ?? [];
      slugList.push(rel.collection_slug);
      slugsByCat.set(rel.category_id, slugList);
    }

    return result.rows.map((row) => ({
      ...row,
      collection_ids: idsByCat.get(row.id) ?? [],
      collection_slugs: slugsByCat.get(row.id) ?? [],
    }));
  },

  async listActiveCollections() {
    const result = await query<CatalogCollectionRow>(
      `SELECT col.id, col.name, col.slug, col.description, col.status, col.sort_order,
              col.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              col.created_at, col.updated_at
       FROM catalog_collections col
       LEFT JOIN garment_models gm ON gm.collection_id = col.id
       WHERE col.is_active = TRUE AND col.status <> 'ARCHIVED'
       GROUP BY col.id
       ORDER BY col.sort_order ASC, col.name ASC`
    );
    return result.rows;
  },

  async listActiveModels() {
    const modelsResult = await query<GarmentModelRow>(
      `SELECT ${MODEL_COLUMNS}
       FROM garment_models
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, id ASC`
    );

    const fabricIdsByModel = new Map<number, number[]>();
    const categoriesById = new Map<string, CatalogCategoryRow>();
    const collectionsById = new Map<string, CatalogCollectionRow>();
    const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();
    const reviewStatsByModel = new Map<number, CatalogReviewStats>();

    if (modelsResult.rows.length > 0) {
      const modelIds = modelsResult.rows.map((row) => row.id);
      const categoryIds = [
        ...new Set(
          modelsResult.rows
            .map((row) => row.category_id)
            .filter((cid): cid is string => Boolean(cid))
        ),
      ];
      const collectionIds = [
        ...new Set(
          modelsResult.rows
            .map((row) => row.collection_id)
            .filter((cid): cid is string => Boolean(cid))
        ),
      ];

      const [relResult, categoriesRes, collectionsRes, variantsRes, reviewsAggRes] =
        await Promise.all([
          query<{ model_id: number; fabric_id: number }>(
            `SELECT mf.model_id, mf.fabric_id
             FROM model_fabrics mf
             INNER JOIN fabrics f ON f.id = mf.fabric_id
             WHERE mf.model_id = ANY($1::bigint[]) AND f.is_active = TRUE
             ORDER BY f.sort_order ASC, f.id ASC`,
            [modelIds]
          ),
          categoryIds.length > 0
            ? query<CatalogCategoryRow>(
                `SELECT ${CATEGORY_COLUMNS}
                 FROM catalog_categories
                 WHERE id = ANY($1::uuid[]) AND is_active = TRUE`,
                [categoryIds]
              )
            : Promise.resolve({ rows: [] as CatalogCategoryRow[] }),
          collectionIds.length > 0
            ? query<CatalogCollectionRow>(
                `SELECT ${COLLECTION_COLUMNS}
                 FROM catalog_collections
                 WHERE id = ANY($1::uuid[]) AND is_active = TRUE AND status <> 'ARCHIVED'`,
                [collectionIds]
              )
            : Promise.resolve({ rows: [] as CatalogCollectionRow[] }),
          query<ModelColorVariantRow>(
            `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
             FROM garment_model_color_variants
             WHERE model_id = ANY($1::bigint[]) AND is_active = TRUE
             ORDER BY sort_order ASC, created_at ASC`,
            [modelIds]
          ),
          query<{
            garment_model_id: number;
            avg_rating: string | number;
            review_count: number;
          }>(
            `SELECT garment_model_id,
                    COALESCE(AVG(rating), 0)::numeric(4,2) AS avg_rating,
                    COUNT(*)::int AS review_count
             FROM product_reviews
             WHERE garment_model_id = ANY($1::bigint[])
               AND is_hidden = FALSE
             GROUP BY garment_model_id`,
            [modelIds]
          ),
        ]);

      for (const rel of relResult.rows) {
        const list = fabricIdsByModel.get(rel.model_id) ?? [];
        list.push(rel.fabric_id);
        fabricIdsByModel.set(rel.model_id, list);
      }
      for (const cat of categoriesRes.rows) {
        categoriesById.set(cat.id, cat);
      }
      for (const col of collectionsRes.rows) {
        collectionsById.set(col.id, col);
      }
      for (const variant of variantsRes.rows) {
        const list = colorVariantsByModel.get(variant.model_id) ?? [];
        list.push(variant);
        colorVariantsByModel.set(variant.model_id, list);
      }
      for (const agg of reviewsAggRes.rows) {
        reviewStatsByModel.set(Number(agg.garment_model_id), {
          averageRating: Number(Number(agg.avg_rating ?? 0).toFixed(2)),
          reviewCount: Number(agg.review_count ?? 0),
        });
      }
    }

    return {
      models: modelsResult.rows,
      fabricIdsByModel,
      categoriesById,
      collectionsById,
      colorVariantsByModel,
      reviewStatsByModel,
    };
  },

  async findActiveModelDetailBySlug(slug: string) {
    const modelResult = await query<GarmentModelRow>(
      `SELECT ${MODEL_COLUMNS}
       FROM garment_models
       WHERE slug = $1 AND is_active = TRUE
       LIMIT 1`,
      [slug]
    );
    const model = modelResult.rows[0];
    if (!model) {
      return null;
    }

    const [fabricsResult, categoryRes, collectionRes, variantsRes, reviewAggRes] =
      await Promise.all([
        query<FabricRow>(
          `SELECT ${FABRIC_COLUMNS_ALIASED}
         FROM fabrics f
         INNER JOIN model_fabrics mf ON mf.fabric_id = f.id
         WHERE mf.model_id = $1 AND f.is_active = TRUE
         ORDER BY f.sort_order ASC, f.id ASC`,
          [model.id]
        ),
        model.category_id
          ? query<CatalogCategoryRow>(
              `SELECT ${CATEGORY_COLUMNS}
             FROM catalog_categories
             WHERE id = $1 AND is_active = TRUE
             LIMIT 1`,
              [model.category_id]
            )
          : Promise.resolve({ rows: [] as CatalogCategoryRow[] }),
        model.collection_id
          ? query<CatalogCollectionRow>(
              `SELECT ${COLLECTION_COLUMNS}
             FROM catalog_collections
             WHERE id = $1 AND is_active = TRUE AND status <> 'ARCHIVED'
             LIMIT 1`,
              [model.collection_id]
            )
          : Promise.resolve({ rows: [] as CatalogCollectionRow[] }),
        query<ModelColorVariantRow>(
          `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
         FROM garment_model_color_variants
         WHERE model_id = $1 AND is_active = TRUE
         ORDER BY sort_order ASC, created_at ASC`,
          [model.id]
        ),
        query<{ avg_rating: string | number; review_count: number }>(
          `SELECT COALESCE(AVG(rating), 0)::numeric(4,2) AS avg_rating,
                COUNT(*)::int AS review_count
         FROM product_reviews
         WHERE garment_model_id = $1
           AND is_hidden = FALSE`,
          [model.id]
        ),
      ]);

    let colorsByFabric = new Map<number, FabricColorRow[]>();
    if (fabricsResult.rows.length > 0) {
      const fabricIds = fabricsResult.rows.map((row) => row.id);
      const colorsResult = await query<FabricColorRow>(
        `SELECT ${FABRIC_COLOR_COLUMNS}
         FROM fabric_colors
         WHERE fabric_id = ANY($1::bigint[]) AND is_active = TRUE
         ORDER BY sort_order ASC, id ASC`,
        [fabricIds]
      );
      colorsByFabric = groupColorsByFabric(colorsResult.rows);
    }

    const reviewRow = reviewAggRes.rows[0];
    return {
      model,
      category: categoryRes.rows[0] ?? null,
      collection: collectionRes.rows[0] ?? null,
      fabrics: fabricsResult.rows,
      colorsByFabric,
      colorVariants: variantsRes.rows,
      reviewStats: {
        averageRating: Number(Number(reviewRow?.avg_rating ?? 0).toFixed(2)),
        reviewCount: Number(reviewRow?.review_count ?? 0),
      },
    };
  },

  async listActiveFabrics() {
    const fabricsResult = await query<FabricRow>(
      `SELECT ${FABRIC_COLUMNS}
       FROM fabrics
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, id ASC`
    );

    let colorsByFabric = new Map<number, FabricColorRow[]>();
    if (fabricsResult.rows.length > 0) {
      const fabricIds = fabricsResult.rows.map((row) => row.id);
      const colorsResult = await query<FabricColorRow>(
        `SELECT ${FABRIC_COLOR_COLUMNS}
         FROM fabric_colors
         WHERE fabric_id = ANY($1::bigint[]) AND is_active = TRUE
         ORDER BY sort_order ASC, id ASC`,
        [fabricIds]
      );
      colorsByFabric = groupColorsByFabric(colorsResult.rows);
    }

    return { fabrics: fabricsResult.rows, colorsByFabric };
  },

  async listActiveSizes() {
    const result = await query<SizeRow>(
      `SELECT ${SIZE_COLUMNS}
       FROM sizes
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, id ASC`
    );
    return result.rows;
  },

  async listActivePrintSizes() {
    const result = await query<PrintSizeRow>(
      `SELECT ${PRINT_SIZE_COLUMNS}
       FROM print_sizes
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, id ASC`
    );
    return result.rows;
  },

  async listPublicSettings() {
    const result = await query<AppSettingRow>(
      `SELECT setting_key, setting_value, homepage_config, shipping_config, description, updated_at
       FROM app_settings
       WHERE setting_key = ANY($1::text[])
       ORDER BY setting_key ASC`,
      [[...PUBLIC_CATALOG_SETTING_KEYS]]
    );
    return result.rows;
  },

  async listActivePaymentAccounts() {
    const result = await query<PaymentAccountRow>(
      `SELECT ${PAYMENT_ACCOUNT_COLUMNS}
       FROM payment_accounts
       WHERE is_active = TRUE
       ORDER BY id ASC`
    );
    return result.rows;
  },

  async loadPricingReferenceData(
    lookup: PricingLookupIds,
    executor: SqlQueryExecutor = defaultExecutor
  ): Promise<PricingReferenceData> {
    const modelsById = new Map<number, GarmentModelRow>();
    const fabricsById = new Map<number, FabricRow>();
    const compatibleModelFabrics = new Set<string>();
    const fabricColorsById = new Map<number, FabricColorRow>();
    const colorVariantsByModelId = new Map<number, ModelColorVariantRow[]>();
    const sizesById = new Map<number, SizeRow>();
    const printSizesById = new Map<number, PrintSizeRow>();

    if (lookup.modelIds.length > 0) {
      const [modelsRes, variantsRes] = await Promise.all([
        executor.query<GarmentModelRow>(
          `SELECT ${MODEL_COLUMNS} FROM garment_models WHERE id = ANY($1::bigint[])`,
          [lookup.modelIds]
        ),
        executor.query<ModelColorVariantRow>(
          `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
           FROM garment_model_color_variants
           WHERE model_id = ANY($1::bigint[])
           ORDER BY sort_order ASC, created_at ASC`,
          [lookup.modelIds]
        ),
      ]);
      for (const row of modelsRes.rows) {
        modelsById.set(row.id, row);
      }
      for (const variant of variantsRes.rows) {
        const list = colorVariantsByModelId.get(variant.model_id) ?? [];
        list.push(variant);
        colorVariantsByModelId.set(variant.model_id, list);
      }
    }

    if (lookup.fabricIds.length > 0) {
      const fabricsRes = await executor.query<FabricRow>(
        `SELECT ${FABRIC_COLUMNS} FROM fabrics WHERE id = ANY($1::bigint[])`,
        [lookup.fabricIds]
      );
      for (const row of fabricsRes.rows) {
        fabricsById.set(row.id, row);
      }
    }

    if (lookup.modelIds.length > 0 && lookup.fabricIds.length > 0) {
      const relRes = await executor.query<{ model_id: number; fabric_id: number }>(
        `SELECT model_id, fabric_id
         FROM model_fabrics
         WHERE model_id = ANY($1::bigint[]) AND fabric_id = ANY($2::bigint[])`,
        [lookup.modelIds, lookup.fabricIds]
      );
      for (const row of relRes.rows) {
        compatibleModelFabrics.add(`${row.model_id}:${row.fabric_id}`);
      }
    }

    if (lookup.fabricColorIds.length > 0) {
      const colorsRes = await executor.query<FabricColorRow>(
        `SELECT ${FABRIC_COLOR_COLUMNS} FROM fabric_colors WHERE id = ANY($1::bigint[])`,
        [lookup.fabricColorIds]
      );
      for (const row of colorsRes.rows) {
        fabricColorsById.set(row.id, row);
      }
    }

    if (lookup.sizeIds.length > 0) {
      const sizesRes = await executor.query<SizeRow>(
        `SELECT ${SIZE_COLUMNS} FROM sizes WHERE id = ANY($1::bigint[])`,
        [lookup.sizeIds]
      );
      for (const row of sizesRes.rows) {
        sizesById.set(row.id, row);
      }
    }

    if (lookup.printSizeIds.length > 0) {
      const printSizesRes = await executor.query<PrintSizeRow>(
        `SELECT ${PRINT_SIZE_COLUMNS} FROM print_sizes WHERE id = ANY($1::bigint[])`,
        [lookup.printSizeIds]
      );
      for (const row of printSizesRes.rows) {
        printSizesById.set(row.id, row);
      }
    }

    const settingsRes = await executor.query<AppSettingRow>(
      `SELECT setting_key, setting_value, description, updated_at
       FROM app_settings
       WHERE setting_key IN ('dp_percent', 'dp_min_qty')`
    );

    // Batch 13: matrix harga persis per bahan & katalog Extra (keduanya opsional / backward-compatible)
    const pricelistByFabricId =
      lookup.fabricIds.length > 0
        ? await pricelistModel.loadMatrixByFabricIds(lookup.fabricIds, executor)
        : new Map<number, Map<string, PricelistMatrixCellDto>>();
    const extrasCatalog: MasterExtraDto[] | undefined = lookup.includeExtras
      ? await pricelistModel.listExtras(false, executor)
      : undefined;

    // ASSUMPTION: fallback default migrasi 001 (70% & 12 pcs) hanya dipakai bila kunci belum tersedia di app_settings
    let dpPercent = 70;
    let dpMinQty = 12;
    for (const row of settingsRes.rows) {
      const parsed = Number.parseInt(String(row.setting_value ?? ''), 10);
      if (
        row.setting_key === 'dp_percent' &&
        Number.isInteger(parsed) &&
        parsed >= 1 &&
        parsed <= 99
      ) {
        dpPercent = parsed;
      } else if (row.setting_key === 'dp_min_qty' && Number.isInteger(parsed) && parsed >= 1) {
        dpMinQty = parsed;
      }
    }

    return {
      modelsById,
      fabricsById,
      compatibleModelFabrics,
      fabricColorsById,
      colorVariantsByModelId,
      sizesById,
      printSizesById,
      pricelistByFabricId,
      extrasCatalog,
      dpMinQty,
      dpPercent,
    };
  },
};

export default catalogModel;
