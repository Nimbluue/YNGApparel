import {
  MODEL_COLOR_MODE,
  SHIPPING_CONFIG_LIMITS,
  type AppSettingKey,
  type CollectionStatus,
  type CreateCatalogCategoryDto,
  type CreateCatalogCollectionDto,
  type CreateFabricColorDto,
  type CreateFabricDto,
  type CreateGarmentModelDto,
  type CreateModelColorVariantDto,
  type CreatePaymentAccountDto,
  type CreatePrintSizeDto,
  type CreateSizeDto,
  type HomepageConfigDto,
  type ModelColorMode,
  type PaymentMethod,
  type ReorderCatalogEntitiesDto,
  type ReorderModelColorVariantsDto,
  type ShippingConfigDto,
  type UpdateCatalogCategoryDto,
  type UpdateCatalogCollectionDto,
  type UpdateFabricColorDto,
  type UpdateFabricDto,
  type UpdateGarmentModelDto,
  type UpdateModelColorVariantDto,
  type UpdatePaymentAccountDto,
  type UpdatePrintSizeDto,
  type UpdateSizeDto,
} from '@yng/shared';
import { query, withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

export interface CatalogCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  size_chart_image_path: string | null;
  sort_order: number;
  is_active: boolean;
  active_model_count?: number;
  collection_ids?: string[];
  collection_slugs?: string[];
  created_at: Date | string;
  updated_at: Date | string;
}

export interface CatalogCollectionRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: CollectionStatus;
  sort_order: number;
  is_active: boolean;
  active_model_count?: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ModelColorVariantRow {
  id: string;
  model_id: number;
  name: string;
  hex_code: string;
  image_path: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface GarmentModelRow {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  base_price: number;
  weight_gram?: number;
  image_path: string | null;
  mockup_template: string | null;
  category_id: string | null;
  collection_id: string | null;
  color_mode?: ModelColorMode;
  default_color_name?: string | null;
  default_color_hex?: string | null;
  allow_custom_color?: boolean;
  sort_order: number;
  is_active: boolean;
  order_usage_count?: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface FabricRow {
  id: number;
  code: string;
  name: string;
  description: string | null;
  gsm_weight: number | null;
  thickness_level: number;
  comfort_level: number | null;
  additional_price: number;
  image_path: string | null;
  macro_image_path: string | null;
  sort_order: number;
  is_active: boolean;
  order_usage_count?: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface FabricColorRow {
  id: number;
  fabric_id: number;
  color_name: string;
  color_hex: string;
  sort_order: number;
  is_active: boolean;
  order_usage_count?: number;
}

export interface SizeRow {
  id: number;
  code: string;
  sort_order: number;
  extra_charge: number;
  is_active: boolean;
  order_usage_count?: number;
}

export interface PrintSizeRow {
  id: number;
  code: string;
  name: string;
  dimensions_cm: string;
  width_cm: number;
  height_cm: number;
  price_per_spot: number;
  /** Tarif sablon grosir 12+ (Batch 13, migrasi 017); null/undefined = ikut price_per_spot. */
  wholesale_price_12_plus?: number | null;
  sort_order: number;
  is_active: boolean;
  order_usage_count?: number;
}

export interface PaymentAccountRow {
  id: number;
  method: PaymentMethod;
  provider_name: string;
  account_number: string | null;
  account_holder: string;
  qr_image_path: string | null;
  instructions: string | null;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface AppSettingRow {
  setting_key: AppSettingKey;
  setting_value: string;
  homepage_config?: unknown;
  shipping_config?: unknown;
  description: string | null;
  updated_at: Date | string;
}

export interface AppSettingUpdateItem {
  key: AppSettingKey;
  value: string;
  homepageConfig?: HomepageConfigDto;
  shippingConfig?: ShippingConfigDto;
}

export interface MasterRepository {
  listCategories(includeInactive: boolean): Promise<CatalogCategoryRow[]>;
  findCategoryById(id: string): Promise<CatalogCategoryRow | null>;
  createCategory(input: CreateCatalogCategoryDto): Promise<CatalogCategoryRow>;
  updateCategory(id: string, patch: UpdateCatalogCategoryDto): Promise<CatalogCategoryRow | null>;
  deactivateCategory(id: string): Promise<CatalogCategoryRow | null>;
  hardDeleteCategory(
    id: string
  ): Promise<{ deleted: CatalogCategoryRow; storagePaths: string[] } | null>;
  replaceCategoryCollections(
    categoryId: string,
    collectionIds: string[]
  ): Promise<CatalogCategoryRow | null>;
  reorderCategories(items: ReorderCatalogEntitiesDto['items']): Promise<CatalogCategoryRow[]>;

  listCollections(includeInactive: boolean): Promise<CatalogCollectionRow[]>;
  findCollectionById(id: string): Promise<CatalogCollectionRow | null>;
  createCollection(input: CreateCatalogCollectionDto): Promise<CatalogCollectionRow>;
  updateCollection(
    id: string,
    patch: UpdateCatalogCollectionDto
  ): Promise<CatalogCollectionRow | null>;
  deactivateCollection(id: string): Promise<CatalogCollectionRow | null>;
  hardDeleteCollection(id: string): Promise<{ deleted: CatalogCollectionRow } | null>;
  reorderCollections(items: ReorderCatalogEntitiesDto['items']): Promise<CatalogCollectionRow[]>;

  listModels(includeInactive: boolean): Promise<{
    models: GarmentModelRow[];
    fabricIdsByModel: Map<number, number[]>;
    categoriesById: Map<string, CatalogCategoryRow>;
    collectionsById: Map<string, CatalogCollectionRow>;
    colorVariantsByModel: Map<number, ModelColorVariantRow[]>;
  }>;
  findModelById(id: number): Promise<GarmentModelRow | null>;
  findModelFabricIds(modelId: number): Promise<number[]>;
  createModel(input: CreateGarmentModelDto): Promise<GarmentModelRow>;
  updateModel(id: number, patch: UpdateGarmentModelDto): Promise<GarmentModelRow | null>;
  deactivateModel(id: number): Promise<GarmentModelRow | null>;
  hardDeleteModel(id: number): Promise<{ deleted: GarmentModelRow; storagePaths: string[] } | null>;
  replaceModelFabrics(modelId: number, fabricIds: number[]): Promise<number[] | null>;

  listModelColorVariants(
    modelId: number,
    includeInactive: boolean
  ): Promise<ModelColorVariantRow[]>;
  findModelColorVariantById(
    modelId: number,
    variantId: string
  ): Promise<ModelColorVariantRow | null>;
  createModelColorVariant(
    modelId: number,
    input: CreateModelColorVariantDto
  ): Promise<ModelColorVariantRow>;
  updateModelColorVariant(
    modelId: number,
    variantId: string,
    patch: UpdateModelColorVariantDto
  ): Promise<ModelColorVariantRow | null>;
  deleteModelColorVariant(modelId: number, variantId: string): Promise<ModelColorVariantRow | null>;
  reorderModelColorVariants(
    modelId: number,
    items: ReorderModelColorVariantsDto['items']
  ): Promise<ModelColorVariantRow[]>;

  listFabrics(includeInactive: boolean): Promise<{
    fabrics: FabricRow[];
    colorsByFabric: Map<number, FabricColorRow[]>;
  }>;
  findFabricById(id: number): Promise<FabricRow | null>;
  createFabric(input: CreateFabricDto): Promise<FabricRow>;
  updateFabric(id: number, patch: UpdateFabricDto): Promise<FabricRow | null>;
  deactivateFabric(id: number): Promise<FabricRow | null>;
  hardDeleteFabric(id: number): Promise<{ deleted: FabricRow; storagePaths: string[] } | null>;

  listFabricColors(fabricId: number, includeInactive: boolean): Promise<FabricColorRow[]>;
  findFabricColorById(fabricId: number, colorId: number): Promise<FabricColorRow | null>;
  createFabricColor(fabricId: number, input: CreateFabricColorDto): Promise<FabricColorRow>;
  updateFabricColor(
    fabricId: number,
    colorId: number,
    patch: UpdateFabricColorDto
  ): Promise<FabricColorRow | null>;
  deactivateFabricColor(fabricId: number, colorId: number): Promise<FabricColorRow | null>;
  hardDeleteFabricColor(
    fabricId: number,
    colorId: number
  ): Promise<{ deleted: FabricColorRow } | null>;

  listSizes(includeInactive: boolean): Promise<SizeRow[]>;
  findSizeById(id: number): Promise<SizeRow | null>;
  createSize(input: CreateSizeDto): Promise<SizeRow>;
  updateSize(id: number, patch: UpdateSizeDto): Promise<SizeRow | null>;
  deactivateSize(id: number): Promise<SizeRow | null>;
  hardDeleteSize(id: number): Promise<{ deleted: SizeRow } | null>;

  listPrintSizes(includeInactive: boolean): Promise<PrintSizeRow[]>;
  findPrintSizeById(id: number): Promise<PrintSizeRow | null>;
  createPrintSize(input: CreatePrintSizeDto): Promise<PrintSizeRow>;
  updatePrintSize(id: number, patch: UpdatePrintSizeDto): Promise<PrintSizeRow | null>;
  deactivatePrintSize(id: number): Promise<PrintSizeRow | null>;
  hardDeletePrintSize(id: number): Promise<{ deleted: PrintSizeRow } | null>;

  listPaymentAccounts(includeInactive: boolean): Promise<PaymentAccountRow[]>;
  findPaymentAccountById(id: number): Promise<PaymentAccountRow | null>;
  createPaymentAccount(input: CreatePaymentAccountDto): Promise<PaymentAccountRow>;
  updatePaymentAccount(
    id: number,
    patch: UpdatePaymentAccountDto
  ): Promise<PaymentAccountRow | null>;
  deactivatePaymentAccount(id: number): Promise<PaymentAccountRow | null>;

  listSettings(): Promise<AppSettingRow[]>;
  updateSettingsAtomically(
    buildUpdates: (currentRows: AppSettingRow[]) => AppSettingUpdateItem[]
  ): Promise<AppSettingRow[]>;
}

function buildUpdateSetClause(entries: ReadonlyArray<readonly [string, unknown]>): {
  setSql: string;
  values: unknown[];
} {
  const clauses: string[] = [];
  const values: unknown[] = [];

  for (const [column, value] of entries) {
    if (value !== undefined) {
      values.push(value);
      clauses.push(`${column} = $${values.length}`);
    }
  }

  return {
    setSql: clauses.join(', '),
    values,
  };
}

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
const FABRIC_COLOR_COLUMNS = 'id, fabric_id, color_name, color_hex, sort_order, is_active';
const SIZE_COLUMNS = 'id, code, sort_order, extra_charge, is_active';
const PRINT_SIZE_COLUMNS =
  'id, code, name, dimensions_cm, width_cm, height_cm, price_per_spot, wholesale_price_12_plus, sort_order, is_active';
const PAYMENT_ACCOUNT_COLUMNS =
  'id, method, provider_name, account_number, account_holder, qr_image_path, instructions, is_active, created_at, updated_at';

async function attachCategoryCollectionIds(
  rows: readonly CatalogCategoryRow[]
): Promise<CatalogCategoryRow[]> {
  if (rows.length === 0) {
    return [];
  }

  const categoryIds = rows.map((row) => row.id);
  const relRes = await query<{ category_id: string; collection_id: string }>(
    `SELECT ccc.category_id, ccc.collection_id
     FROM catalog_category_collections ccc
     INNER JOIN catalog_collections col ON col.id = ccc.collection_id
     WHERE ccc.category_id = ANY($1::uuid[])
     ORDER BY col.sort_order ASC, col.name ASC`,
    [categoryIds]
  );

  const idsByCat = new Map<string, string[]>();
  for (const rel of relRes.rows) {
    const list = idsByCat.get(rel.category_id) ?? [];
    list.push(rel.collection_id);
    idsByCat.set(rel.category_id, list);
  }

  return rows.map((row) => ({
    ...row,
    collection_ids: idsByCat.get(row.id) ?? [],
  }));
}

export const masterModel: MasterRepository = {
  async listCategories(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE c.is_active = TRUE';
    const result = await query<CatalogCategoryRow>(
      `SELECT c.id, c.name, c.slug, c.description, c.size_chart_image_path, c.sort_order,
              c.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              c.created_at, c.updated_at
       FROM catalog_categories c
       LEFT JOIN garment_models gm ON gm.category_id = c.id
       ${whereClause}
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    return attachCategoryCollectionIds(result.rows);
  },

  async findCategoryById(id: string) {
    const result = await query<CatalogCategoryRow>(
      `SELECT c.id, c.name, c.slug, c.description, c.size_chart_image_path, c.sort_order,
              c.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              c.created_at, c.updated_at
       FROM catalog_categories c
       LEFT JOIN garment_models gm ON gm.category_id = c.id
       WHERE c.id = $1
       GROUP BY c.id
       LIMIT 1`,
      [id]
    );
    const row = result.rows[0];
    if (!row) return null;
    const [enriched] = await attachCategoryCollectionIds([row]);
    return enriched ?? null;
  },

  async createCategory(input: CreateCatalogCategoryDto) {
    const result = await query<CatalogCategoryRow>(
      `INSERT INTO catalog_categories (
         name, slug, description, size_chart_image_path, sort_order, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${CATEGORY_COLUMNS}, 0::int AS active_model_count`,
      [
        input.name,
        input.slug,
        input.description ?? null,
        input.sizeChartImagePath ?? null,
        input.sortOrder ?? 0,
        input.isActive ?? true,
      ]
    );
    return {
      ...result.rows[0],
      collection_ids: [],
    };
  },

  async updateCategory(id: string, patch: UpdateCatalogCategoryDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['name', patch.name],
      ['slug', patch.slug],
      ['description', patch.description],
      ['size_chart_image_path', patch.sizeChartImagePath],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findCategoryById(id);
    }

    const result = await query<CatalogCategoryRow>(
      `UPDATE catalog_categories
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${CATEGORY_COLUMNS}`,
      [...values, id]
    );
    if (!result.rows[0]) return null;
    return this.findCategoryById(id);
  },

  async deactivateCategory(id: string) {
    const result = await query<CatalogCategoryRow>(
      `UPDATE catalog_categories
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${CATEGORY_COLUMNS}`,
      [id]
    );
    if (!result.rows[0]) return null;
    return this.findCategoryById(id);
  },

  async hardDeleteCategory(id: string) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<CatalogCategoryRow>(
        `SELECT ${CATEGORY_COLUMNS}
         FROM catalog_categories
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const usageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM garment_models
         WHERE category_id = $1 AND is_active = TRUE`,
        [id]
      );
      const activeCount = usageRes.rows[0]?.cnt ?? 0;
      if (activeCount > 0) {
        throw new AppError(
          `Kategori tidak dapat dihapus permanen karena masih dipakai oleh ${activeCount} model aktif. Pindahkan atau nonaktifkan model terkait terlebih dahulu.`,
          409
        );
      }

      await client.query(`DELETE FROM catalog_categories WHERE id = $1`, [id]);
      return {
        deleted: row,
        storagePaths: row.size_chart_image_path ? [row.size_chart_image_path] : [],
      };
    });
  },

  async replaceCategoryCollections(categoryId: string, collectionIds: string[]) {
    const uniqueIds = [...new Set(collectionIds)];

    const foundCategory = await withTransaction(async (client) => {
      const catCheck = await client.query<{ id: string }>(
        `SELECT id FROM catalog_categories WHERE id = $1 FOR UPDATE`,
        [categoryId]
      );
      if (catCheck.rows.length === 0) {
        return false;
      }

      if (uniqueIds.length > 0) {
        const colCheck = await client.query<{ id: string }>(
          `SELECT id FROM catalog_collections WHERE id = ANY($1::uuid[])`,
          [uniqueIds]
        );
        const foundSet = new Set(colCheck.rows.map((row) => row.id));
        const missingIds = uniqueIds.filter((cid) => !foundSet.has(cid));
        if (missingIds.length > 0) {
          throw new AppError(`ID koleksi tidak ditemukan: ${missingIds.join(', ')}.`, 400);
        }
      }

      await client.query(`DELETE FROM catalog_category_collections WHERE category_id = $1`, [
        categoryId,
      ]);

      if (uniqueIds.length > 0) {
        await client.query(
          `INSERT INTO catalog_category_collections (category_id, collection_id)
           SELECT $1, unnest($2::uuid[])
           ON CONFLICT (category_id, collection_id) DO NOTHING`,
          [categoryId, uniqueIds]
        );
      }

      return true;
    });

    if (!foundCategory) {
      return null;
    }

    return this.findCategoryById(categoryId);
  },

  async reorderCategories(items: ReorderCatalogEntitiesDto['items']) {
    await withTransaction(async (client) => {
      for (const item of items) {
        await client.query(`UPDATE catalog_categories SET sort_order = $1 WHERE id = $2`, [
          item.sortOrder,
          item.id,
        ]);
      }
    });
    return this.listCategories(true);
  },

  async listCollections(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE col.is_active = TRUE';
    const result = await query<CatalogCollectionRow>(
      `SELECT col.id, col.name, col.slug, col.description, col.status, col.sort_order,
              col.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              col.created_at, col.updated_at
       FROM catalog_collections col
       LEFT JOIN garment_models gm ON gm.collection_id = col.id
       ${whereClause}
       GROUP BY col.id
       ORDER BY col.sort_order ASC, col.name ASC`
    );
    return result.rows;
  },

  async findCollectionById(id: string) {
    const result = await query<CatalogCollectionRow>(
      `SELECT col.id, col.name, col.slug, col.description, col.status, col.sort_order,
              col.is_active,
              COUNT(gm.id) FILTER (WHERE gm.is_active = TRUE)::int AS active_model_count,
              col.created_at, col.updated_at
       FROM catalog_collections col
       LEFT JOIN garment_models gm ON gm.collection_id = col.id
       WHERE col.id = $1
       GROUP BY col.id
       LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async createCollection(input: CreateCatalogCollectionDto) {
    const result = await query<CatalogCollectionRow>(
      `INSERT INTO catalog_collections (
         name, slug, description, status, sort_order, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${COLLECTION_COLUMNS}, 0::int AS active_model_count`,
      [
        input.name,
        input.slug,
        input.description ?? null,
        input.status ?? 'ACTIVE',
        input.sortOrder ?? 0,
        input.isActive ?? true,
      ]
    );
    return result.rows[0];
  },

  async updateCollection(id: string, patch: UpdateCatalogCollectionDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['name', patch.name],
      ['slug', patch.slug],
      ['description', patch.description],
      ['status', patch.status],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findCollectionById(id);
    }

    const result = await query<CatalogCollectionRow>(
      `UPDATE catalog_collections
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${COLLECTION_COLUMNS}`,
      [...values, id]
    );
    if (!result.rows[0]) return null;
    return this.findCollectionById(id);
  },

  async deactivateCollection(id: string) {
    const result = await query<CatalogCollectionRow>(
      `UPDATE catalog_collections
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${COLLECTION_COLUMNS}`,
      [id]
    );
    if (!result.rows[0]) return null;
    return this.findCollectionById(id);
  },

  async hardDeleteCollection(id: string) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<CatalogCollectionRow>(
        `SELECT ${COLLECTION_COLUMNS}
         FROM catalog_collections
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const usageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM garment_models
         WHERE collection_id = $1 AND is_active = TRUE`,
        [id]
      );
      const activeCount = usageRes.rows[0]?.cnt ?? 0;
      if (activeCount > 0) {
        throw new AppError(
          `Koleksi tidak dapat dihapus permanen karena masih dipakai oleh ${activeCount} model aktif. Pindahkan atau nonaktifkan model terkait terlebih dahulu.`,
          409
        );
      }

      await client.query(`DELETE FROM catalog_collections WHERE id = $1`, [id]);
      return { deleted: row };
    });
  },

  async reorderCollections(items: ReorderCatalogEntitiesDto['items']) {
    await withTransaction(async (client) => {
      for (const item of items) {
        await client.query(`UPDATE catalog_collections SET sort_order = $1 WHERE id = $2`, [
          item.sortOrder,
          item.id,
        ]);
      }
    });
    return this.listCollections(true);
  },

  async listModels(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE is_active = TRUE';
    const modelsResult = await query<GarmentModelRow>(
      `SELECT ${MODEL_COLUMNS}
       FROM garment_models
       ${whereClause}
       ORDER BY sort_order ASC, id ASC`
    );

    const fabricIdsByModel = new Map<number, number[]>();
    const categoriesById = new Map<string, CatalogCategoryRow>();
    const collectionsById = new Map<string, CatalogCollectionRow>();
    const colorVariantsByModel = new Map<number, ModelColorVariantRow[]>();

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

      const [relResult, categoriesRes, collectionsRes, variantsRes, usageRes] = await Promise.all([
        query<{ model_id: number; fabric_id: number }>(
          `SELECT model_id, fabric_id
           FROM model_fabrics
           WHERE model_id = ANY($1::bigint[])
           ORDER BY fabric_id ASC`,
          [modelIds]
        ),
        categoryIds.length > 0
          ? query<CatalogCategoryRow>(
              `SELECT ${CATEGORY_COLUMNS} FROM catalog_categories WHERE id = ANY($1::uuid[])`,
              [categoryIds]
            )
          : Promise.resolve({ rows: [] as CatalogCategoryRow[] }),
        collectionIds.length > 0
          ? query<CatalogCollectionRow>(
              `SELECT ${COLLECTION_COLUMNS} FROM catalog_collections WHERE id = ANY($1::uuid[])`,
              [collectionIds]
            )
          : Promise.resolve({ rows: [] as CatalogCollectionRow[] }),
        query<ModelColorVariantRow>(
          `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
           FROM garment_model_color_variants
           WHERE model_id = ANY($1::bigint[])
           ORDER BY sort_order ASC, created_at ASC`,
          [modelIds]
        ),
        query<{ model_id: number; order_usage_count: number }>(
          `SELECT model_id, COUNT(DISTINCT order_id)::int AS order_usage_count
           FROM order_items
           WHERE model_id = ANY($1::bigint[])
           GROUP BY model_id`,
          [modelIds]
        ),
      ]);

      const usageByModel = new Map<number, number>();
      for (const u of usageRes.rows) {
        usageByModel.set(u.model_id, Number(u.order_usage_count));
      }
      for (const row of modelsResult.rows) {
        row.order_usage_count = usageByModel.get(row.id) ?? 0;
      }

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
    }

    return {
      models: modelsResult.rows,
      fabricIdsByModel,
      categoriesById,
      collectionsById,
      colorVariantsByModel,
    };
  },

  async findModelById(id: number) {
    const result = await query<GarmentModelRow>(
      `SELECT ${MODEL_COLUMNS} FROM garment_models WHERE id = $1 LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async findModelFabricIds(modelId: number) {
    const result = await query<{ fabric_id: number }>(
      `SELECT fabric_id FROM model_fabrics WHERE model_id = $1 ORDER BY fabric_id ASC`,
      [modelId]
    );
    return result.rows.map((row) => row.fabric_id);
  },

  async createModel(input: CreateGarmentModelDto) {
    const initialVariants = input.colorVariants ?? [];
    const weightGram = input.weightGram ?? SHIPPING_CONFIG_LIMITS.DEFAULT_MODEL_WEIGHT_GRAM;
    if (initialVariants.length === 0) {
      const result = await query<GarmentModelRow>(
        `INSERT INTO garment_models (
           slug, name, description, base_price, weight_gram, image_path, mockup_template,
           category_id, collection_id, color_mode, default_color_name, default_color_hex,
           allow_custom_color, sort_order, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING ${MODEL_COLUMNS}`,
        [
          input.slug,
          input.name,
          input.description ?? null,
          input.basePrice,
          weightGram,
          input.imagePath ?? null,
          input.mockupTemplate ?? null,
          input.categoryId ?? null,
          input.collectionId ?? null,
          input.colorMode ?? MODEL_COLOR_MODE.FABRIC_PRESET,
          input.defaultColorName ?? null,
          input.defaultColorHex ?? null,
          input.allowCustomColor ?? false,
          input.sortOrder ?? 0,
          input.isActive ?? true,
        ]
      );
      return result.rows[0];
    }

    return withTransaction(async (client) => {
      const result = await client.query<GarmentModelRow>(
        `INSERT INTO garment_models (
           slug, name, description, base_price, weight_gram, image_path, mockup_template,
           category_id, collection_id, color_mode, default_color_name, default_color_hex,
           allow_custom_color, sort_order, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING ${MODEL_COLUMNS}`,
        [
          input.slug,
          input.name,
          input.description ?? null,
          input.basePrice,
          weightGram,
          input.imagePath ?? null,
          input.mockupTemplate ?? null,
          input.categoryId ?? null,
          input.collectionId ?? null,
          input.colorMode ?? MODEL_COLOR_MODE.FABRIC_PRESET,
          input.defaultColorName ?? null,
          input.defaultColorHex ?? null,
          input.allowCustomColor ?? false,
          input.sortOrder ?? 0,
          input.isActive ?? true,
        ]
      );
      const created = result.rows[0];

      for (let idx = 0; idx < initialVariants.length; idx += 1) {
        const variant = initialVariants[idx]!;
        await client.query(
          `INSERT INTO garment_model_color_variants (
             model_id, name, hex_code, image_path, sort_order, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            created.id,
            variant.name.trim(),
            variant.hexCode.trim().toUpperCase(),
            variant.imagePath ?? null,
            variant.sortOrder ?? idx,
            variant.isActive ?? true,
          ]
        );
      }

      return created;
    });
  },

  async updateModel(id: number, patch: UpdateGarmentModelDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['slug', patch.slug],
      ['name', patch.name],
      ['description', patch.description],
      ['base_price', patch.basePrice],
      ['weight_gram', patch.weightGram],
      ['image_path', patch.imagePath],
      ['mockup_template', patch.mockupTemplate],
      ['category_id', patch.categoryId],
      ['collection_id', patch.collectionId],
      ['color_mode', patch.colorMode],
      ['default_color_name', patch.defaultColorName],
      ['default_color_hex', patch.defaultColorHex],
      ['allow_custom_color', patch.allowCustomColor],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findModelById(id);
    }

    const result = await query<GarmentModelRow>(
      `UPDATE garment_models
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${MODEL_COLUMNS}`,
      [...values, id]
    );
    return result.rows[0] ?? null;
  },

  async deactivateModel(id: number) {
    const result = await query<GarmentModelRow>(
      `UPDATE garment_models
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${MODEL_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async hardDeleteModel(id: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<GarmentModelRow>(
        `SELECT ${MODEL_COLUMNS}
         FROM garment_models
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const orderUsageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(DISTINCT order_id)::int AS cnt
         FROM order_items
         WHERE model_id = $1`,
        [id]
      );
      const orderCount = orderUsageRes.rows[0]?.cnt ?? 0;
      if (orderCount > 0) {
        throw new AppError(
          `Model tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }

      const collectiveRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM collective_links
         WHERE model_id = $1`,
        [id]
      );
      if ((collectiveRes.rows[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Model tidak dapat dihapus permanen karena masih digunakan pada tautan kolektif. Biarkan berstatus Nonaktif.',
          409
        );
      }

      const variantImagesRes = await client.query<{ image_path: string }>(
        `SELECT image_path
         FROM garment_model_color_variants
         WHERE model_id = $1 AND image_path IS NOT NULL`,
        [id]
      );

      await client.query(`DELETE FROM cart_items WHERE model_id = $1`, [id]);
      await client.query(`DELETE FROM garment_models WHERE id = $1`, [id]);

      const storagePaths = [
        row.image_path,
        ...variantImagesRes.rows.map((v) => v.image_path),
      ].filter((p): p is string => Boolean(p));

      return { deleted: row, storagePaths };
    });
  },

  async replaceModelFabrics(modelId: number, fabricIds: number[]) {
    const uniqueFabricIds = [...new Set(fabricIds)];

    return withTransaction(async (client) => {
      const modelCheck = await client.query<{ id: number }>(
        `SELECT id FROM garment_models WHERE id = $1 FOR UPDATE`,
        [modelId]
      );
      if (modelCheck.rows.length === 0) {
        return null;
      }

      if (uniqueFabricIds.length > 0) {
        const fabricCheck = await client.query<{ id: number }>(
          `SELECT id FROM fabrics WHERE id = ANY($1::bigint[])`,
          [uniqueFabricIds]
        );
        const foundSet = new Set(fabricCheck.rows.map((row) => row.id));
        const missingIds = uniqueFabricIds.filter((fid) => !foundSet.has(fid));
        if (missingIds.length > 0) {
          throw new AppError(`ID bahan tidak ditemukan: ${missingIds.join(', ')}.`, 400);
        }
      }

      await client.query(`DELETE FROM model_fabrics WHERE model_id = $1`, [modelId]);

      if (uniqueFabricIds.length > 0) {
        await client.query(
          `INSERT INTO model_fabrics (model_id, fabric_id)
           SELECT $1, unnest($2::bigint[])
           ON CONFLICT DO NOTHING`,
          [modelId, uniqueFabricIds]
        );
      }

      return uniqueFabricIds;
    });
  },

  async listModelColorVariants(modelId: number, includeInactive: boolean) {
    const activeFilter = includeInactive ? '' : 'AND is_active = TRUE';
    const result = await query<ModelColorVariantRow>(
      `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
       FROM garment_model_color_variants
       WHERE model_id = $1 ${activeFilter}
       ORDER BY sort_order ASC, created_at ASC`,
      [modelId]
    );
    return result.rows;
  },

  async findModelColorVariantById(modelId: number, variantId: string) {
    const result = await query<ModelColorVariantRow>(
      `SELECT ${MODEL_COLOR_VARIANT_COLUMNS}
       FROM garment_model_color_variants
       WHERE id = $1 AND model_id = $2
       LIMIT 1`,
      [variantId, modelId]
    );
    return result.rows[0] ?? null;
  },

  async createModelColorVariant(modelId: number, input: CreateModelColorVariantDto) {
    const result = await query<ModelColorVariantRow>(
      `INSERT INTO garment_model_color_variants (
         model_id, name, hex_code, image_path, sort_order, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${MODEL_COLOR_VARIANT_COLUMNS}`,
      [
        modelId,
        input.name.trim(),
        input.hexCode.trim().toUpperCase(),
        input.imagePath ?? null,
        input.sortOrder ?? 0,
        input.isActive ?? true,
      ]
    );
    return result.rows[0];
  },

  async updateModelColorVariant(
    modelId: number,
    variantId: string,
    patch: UpdateModelColorVariantDto
  ) {
    const { setSql, values } = buildUpdateSetClause([
      ['name', patch.name !== undefined ? patch.name.trim() : undefined],
      ['hex_code', patch.hexCode !== undefined ? patch.hexCode.trim().toUpperCase() : undefined],
      ['image_path', patch.imagePath],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findModelColorVariantById(modelId, variantId);
    }

    const result = await query<ModelColorVariantRow>(
      `UPDATE garment_model_color_variants
       SET ${setSql}
       WHERE id = $${values.length + 1} AND model_id = $${values.length + 2}
       RETURNING ${MODEL_COLOR_VARIANT_COLUMNS}`,
      [...values, variantId, modelId]
    );
    return result.rows[0] ?? null;
  },

  async deleteModelColorVariant(modelId: number, variantId: string) {
    const result = await query<ModelColorVariantRow>(
      `DELETE FROM garment_model_color_variants
       WHERE id = $1 AND model_id = $2
       RETURNING ${MODEL_COLOR_VARIANT_COLUMNS}`,
      [variantId, modelId]
    );
    return result.rows[0] ?? null;
  },

  async reorderModelColorVariants(modelId: number, items: ReorderModelColorVariantsDto['items']) {
    await withTransaction(async (client) => {
      const variantIds = items.map((item) => item.id);
      const checkRes = await client.query<{ id: string }>(
        `SELECT id
         FROM garment_model_color_variants
         WHERE model_id = $1 AND id = ANY($2::uuid[])`,
        [modelId, variantIds]
      );
      const foundSet = new Set(checkRes.rows.map((row) => row.id));
      if (foundSet.size !== new Set(variantIds).size) {
        throw new AppError('Sebagian varian warna tidak ditemukan pada model pakaian ini.', 400);
      }

      for (const item of items) {
        await client.query(
          `UPDATE garment_model_color_variants
           SET sort_order = $1
           WHERE id = $2 AND model_id = $3`,
          [item.sortOrder, item.id, modelId]
        );
      }
    });
    return this.listModelColorVariants(modelId, true);
  },

  async listFabrics(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE is_active = TRUE';
    const fabricsResult = await query<FabricRow>(
      `SELECT ${FABRIC_COLUMNS}
       FROM fabrics
       ${whereClause}
       ORDER BY sort_order ASC, id ASC`
    );

    const colorsByFabric = new Map<number, FabricColorRow[]>();
    if (fabricsResult.rows.length > 0) {
      const fabricIds = fabricsResult.rows.map((row) => row.id);
      const colorFilter = includeInactive ? '' : 'AND is_active = TRUE';
      const [colorsResult, fabricUsageRes] = await Promise.all([
        query<FabricColorRow>(
          `SELECT ${FABRIC_COLOR_COLUMNS}
           FROM fabric_colors
           WHERE fabric_id = ANY($1::bigint[]) ${colorFilter}
           ORDER BY sort_order ASC, id ASC`,
          [fabricIds]
        ),
        query<{ fabric_id: number; order_usage_count: number }>(
          `SELECT fabric_id, COUNT(DISTINCT order_id)::int AS order_usage_count
           FROM order_items
           WHERE fabric_id = ANY($1::bigint[])
           GROUP BY fabric_id`,
          [fabricIds]
        ),
      ]);

      const fabricUsageMap = new Map<number, number>();
      for (const u of fabricUsageRes.rows) {
        fabricUsageMap.set(u.fabric_id, Number(u.order_usage_count));
      }
      for (const fabric of fabricsResult.rows) {
        fabric.order_usage_count = fabricUsageMap.get(fabric.id) ?? 0;
      }

      const colorIds = colorsResult.rows.map((c) => c.id);
      const colorUsageMap = new Map<number, number>();
      if (colorIds.length > 0) {
        const colorUsageRes = await query<{ fabric_color_id: number; order_usage_count: number }>(
          `SELECT fabric_color_id, COUNT(DISTINCT order_id)::int AS order_usage_count
           FROM order_items
           WHERE fabric_color_id = ANY($1::bigint[])
           GROUP BY fabric_color_id`,
          [colorIds]
        );
        for (const u of colorUsageRes.rows) {
          colorUsageMap.set(u.fabric_color_id, Number(u.order_usage_count));
        }
      }

      for (const color of colorsResult.rows) {
        color.order_usage_count = colorUsageMap.get(color.id) ?? 0;
        const list = colorsByFabric.get(color.fabric_id) ?? [];
        list.push(color);
        colorsByFabric.set(color.fabric_id, list);
      }
    }

    return { fabrics: fabricsResult.rows, colorsByFabric };
  },

  async findFabricById(id: number) {
    const result = await query<FabricRow>(
      `SELECT ${FABRIC_COLUMNS} FROM fabrics WHERE id = $1 LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async createFabric(input: CreateFabricDto) {
    const result = await query<FabricRow>(
      `INSERT INTO fabrics (
         code, name, description, gsm_weight, thickness_level, comfort_level,
         additional_price, image_path, macro_image_path, sort_order, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${FABRIC_COLUMNS}`,
      [
        input.code,
        input.name,
        input.description ?? null,
        input.gsmWeight ?? null,
        input.thicknessLevel ?? 3,
        input.comfortLevel ?? null,
        input.additionalPrice ?? 0,
        input.imagePath ?? null,
        input.macroImagePath ?? null,
        input.sortOrder ?? 0,
        input.isActive ?? true,
      ]
    );
    return result.rows[0];
  },

  async updateFabric(id: number, patch: UpdateFabricDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['code', patch.code],
      ['name', patch.name],
      ['description', patch.description],
      ['gsm_weight', patch.gsmWeight],
      ['thickness_level', patch.thicknessLevel],
      ['comfort_level', patch.comfortLevel],
      ['additional_price', patch.additionalPrice],
      ['image_path', patch.imagePath],
      ['macro_image_path', patch.macroImagePath],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findFabricById(id);
    }

    const result = await query<FabricRow>(
      `UPDATE fabrics
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${FABRIC_COLUMNS}`,
      [...values, id]
    );
    return result.rows[0] ?? null;
  },

  async deactivateFabric(id: number) {
    const result = await query<FabricRow>(
      `UPDATE fabrics
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${FABRIC_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async hardDeleteFabric(id: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<FabricRow>(
        `SELECT ${FABRIC_COLUMNS}
         FROM fabrics
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const orderUsageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(DISTINCT order_id)::int AS cnt
         FROM order_items
         WHERE fabric_id = $1
            OR fabric_color_id IN (SELECT id FROM fabric_colors WHERE fabric_id = $1)`,
        [id]
      );
      const orderCount = orderUsageRes.rows[0]?.cnt ?? 0;
      if (orderCount > 0) {
        throw new AppError(
          `Bahan tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }

      const collectiveRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM collective_links
         WHERE fabric_id = $1
            OR fabric_color_id IN (SELECT id FROM fabric_colors WHERE fabric_id = $1)`,
        [id]
      );
      if ((collectiveRes.rows[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Bahan tidak dapat dihapus permanen karena masih digunakan pada tautan kolektif. Biarkan berstatus Nonaktif.',
          409
        );
      }

      await client.query(`DELETE FROM cart_items WHERE fabric_id = $1`, [id]);
      await client.query(`DELETE FROM fabrics WHERE id = $1`, [id]);

      const storagePaths = [row.image_path, row.macro_image_path].filter((p): p is string =>
        Boolean(p)
      );
      return { deleted: row, storagePaths };
    });
  },

  async listFabricColors(fabricId: number, includeInactive: boolean) {
    const activeFilter = includeInactive ? '' : 'AND is_active = TRUE';
    const result = await query<FabricColorRow>(
      `SELECT ${FABRIC_COLOR_COLUMNS}
       FROM fabric_colors
       WHERE fabric_id = $1 ${activeFilter}
       ORDER BY sort_order ASC, id ASC`,
      [fabricId]
    );

    if (result.rows.length > 0) {
      const colorIds = result.rows.map((c) => c.id);
      const usageRes = await query<{ fabric_color_id: number; order_usage_count: number }>(
        `SELECT fabric_color_id, COUNT(DISTINCT order_id)::int AS order_usage_count
         FROM order_items
         WHERE fabric_color_id = ANY($1::bigint[])
         GROUP BY fabric_color_id`,
        [colorIds]
      );
      const usageMap = new Map<number, number>();
      for (const u of usageRes.rows) {
        usageMap.set(u.fabric_color_id, Number(u.order_usage_count));
      }
      for (const color of result.rows) {
        color.order_usage_count = usageMap.get(color.id) ?? 0;
      }
    }

    return result.rows;
  },

  async findFabricColorById(fabricId: number, colorId: number) {
    const result = await query<FabricColorRow>(
      `SELECT ${FABRIC_COLOR_COLUMNS}
       FROM fabric_colors
       WHERE id = $1 AND fabric_id = $2
       LIMIT 1`,
      [colorId, fabricId]
    );
    return result.rows[0] ?? null;
  },

  async createFabricColor(fabricId: number, input: CreateFabricColorDto) {
    const result = await query<FabricColorRow>(
      `INSERT INTO fabric_colors (fabric_id, color_name, color_hex, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${FABRIC_COLOR_COLUMNS}`,
      [fabricId, input.colorName, input.colorHex, input.sortOrder ?? 0, input.isActive ?? true]
    );
    return result.rows[0];
  },

  async updateFabricColor(fabricId: number, colorId: number, patch: UpdateFabricColorDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['color_name', patch.colorName],
      ['color_hex', patch.colorHex],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findFabricColorById(fabricId, colorId);
    }

    const result = await query<FabricColorRow>(
      `UPDATE fabric_colors
       SET ${setSql}
       WHERE id = $${values.length + 1} AND fabric_id = $${values.length + 2}
       RETURNING ${FABRIC_COLOR_COLUMNS}`,
      [...values, colorId, fabricId]
    );
    return result.rows[0] ?? null;
  },

  async deactivateFabricColor(fabricId: number, colorId: number) {
    const result = await query<FabricColorRow>(
      `UPDATE fabric_colors
       SET is_active = FALSE
       WHERE id = $1 AND fabric_id = $2
       RETURNING ${FABRIC_COLOR_COLUMNS}`,
      [colorId, fabricId]
    );
    return result.rows[0] ?? null;
  },

  async hardDeleteFabricColor(fabricId: number, colorId: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<FabricColorRow>(
        `SELECT ${FABRIC_COLOR_COLUMNS}
         FROM fabric_colors
         WHERE id = $1 AND fabric_id = $2
         FOR UPDATE`,
        [colorId, fabricId]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const orderUsageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(DISTINCT order_id)::int AS cnt
         FROM order_items
         WHERE fabric_color_id = $1`,
        [colorId]
      );
      const orderCount = orderUsageRes.rows[0]?.cnt ?? 0;
      if (orderCount > 0) {
        throw new AppError(
          `Warna bahan tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }

      const collectiveRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM collective_links
         WHERE fabric_color_id = $1`,
        [colorId]
      );
      if ((collectiveRes.rows[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Warna bahan tidak dapat dihapus permanen karena masih digunakan pada tautan kolektif. Biarkan berstatus Nonaktif.',
          409
        );
      }

      await client.query(`DELETE FROM fabric_colors WHERE id = $1 AND fabric_id = $2`, [
        colorId,
        fabricId,
      ]);
      return { deleted: row };
    });
  },

  async listSizes(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE s.is_active = TRUE';
    const result = await query<SizeRow>(
      `SELECT s.id, s.code, s.sort_order, s.extra_charge, s.is_active,
              COALESCE(u.order_usage_count, 0)::int AS order_usage_count
       FROM sizes s
       LEFT JOIN (
         SELECT ois.size_id, COUNT(DISTINCT oi.order_id)::int AS order_usage_count
         FROM order_item_sizes ois
         JOIN order_items oi ON oi.id = ois.order_item_id
         GROUP BY ois.size_id
       ) u ON u.size_id = s.id
       ${whereClause}
       ORDER BY s.sort_order ASC, s.id ASC`
    );
    return result.rows;
  },

  async findSizeById(id: number) {
    const result = await query<SizeRow>(`SELECT ${SIZE_COLUMNS} FROM sizes WHERE id = $1 LIMIT 1`, [
      id,
    ]);
    return result.rows[0] ?? null;
  },

  async createSize(input: CreateSizeDto) {
    const result = await query<SizeRow>(
      `INSERT INTO sizes (code, sort_order, extra_charge, is_active)
       VALUES ($1, $2, $3, $4)
       RETURNING ${SIZE_COLUMNS}`,
      [input.code, input.sortOrder ?? 0, input.extraCharge ?? 0, input.isActive ?? true]
    );
    return result.rows[0];
  },

  async updateSize(id: number, patch: UpdateSizeDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['code', patch.code],
      ['sort_order', patch.sortOrder],
      ['extra_charge', patch.extraCharge],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findSizeById(id);
    }

    const result = await query<SizeRow>(
      `UPDATE sizes
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${SIZE_COLUMNS}`,
      [...values, id]
    );
    return result.rows[0] ?? null;
  },

  async deactivateSize(id: number) {
    const result = await query<SizeRow>(
      `UPDATE sizes
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${SIZE_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async hardDeleteSize(id: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<SizeRow>(
        `SELECT ${SIZE_COLUMNS}
         FROM sizes
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const orderUsageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(DISTINCT oi.order_id)::int AS cnt
         FROM order_item_sizes ois
         JOIN order_items oi ON oi.id = ois.order_item_id
         WHERE ois.size_id = $1`,
        [id]
      );
      const orderCount = orderUsageRes.rows[0]?.cnt ?? 0;
      if (orderCount > 0) {
        throw new AppError(
          `Ukuran tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }

      const [collectiveEntriesRes, readyVariantsRes] = await Promise.all([
        client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM collective_entries WHERE size_id = $1`,
          [id]
        ),
        client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM ready_product_variants WHERE size_id = $1`,
          [id]
        ),
      ]);
      if (
        (collectiveEntriesRes.rows[0]?.cnt ?? 0) > 0 ||
        (readyVariantsRes.rows[0]?.cnt ?? 0) > 0
      ) {
        throw new AppError(
          'Ukuran tidak dapat dihapus permanen karena masih digunakan pada entri kolektif atau ready drops. Biarkan berstatus Nonaktif.',
          409
        );
      }

      await client.query(`DELETE FROM sizes WHERE id = $1`, [id]);
      return { deleted: row };
    });
  },

  async listPrintSizes(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE ps.is_active = TRUE';
    const result = await query<PrintSizeRow>(
      `SELECT ps.id, ps.code, ps.name, ps.dimensions_cm, ps.width_cm, ps.height_cm,
              ps.price_per_spot, ps.sort_order, ps.is_active,
              COALESCE(u.order_usage_count, 0)::int AS order_usage_count
       FROM print_sizes ps
       LEFT JOIN (
         SELECT oip.print_size_id, COUNT(DISTINCT oi.order_id)::int AS order_usage_count
         FROM order_item_prints oip
         JOIN order_items oi ON oi.id = oip.order_item_id
         GROUP BY oip.print_size_id
       ) u ON u.print_size_id = ps.id
       ${whereClause}
       ORDER BY ps.sort_order ASC, ps.id ASC`
    );
    return result.rows;
  },

  async findPrintSizeById(id: number) {
    const result = await query<PrintSizeRow>(
      `SELECT ${PRINT_SIZE_COLUMNS} FROM print_sizes WHERE id = $1 LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async createPrintSize(input: CreatePrintSizeDto) {
    const result = await query<PrintSizeRow>(
      `INSERT INTO print_sizes (code, name, dimensions_cm, width_cm, height_cm, price_per_spot, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${PRINT_SIZE_COLUMNS}`,
      [
        input.code,
        input.name,
        input.dimensionsCm,
        input.widthCm,
        input.heightCm,
        input.pricePerSpot,
        input.sortOrder ?? 0,
        input.isActive ?? true,
      ]
    );
    return result.rows[0];
  },

  async updatePrintSize(id: number, patch: UpdatePrintSizeDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['code', patch.code],
      ['name', patch.name],
      ['dimensions_cm', patch.dimensionsCm],
      ['width_cm', patch.widthCm],
      ['height_cm', patch.heightCm],
      ['price_per_spot', patch.pricePerSpot],
      ['sort_order', patch.sortOrder],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findPrintSizeById(id);
    }

    const result = await query<PrintSizeRow>(
      `UPDATE print_sizes
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${PRINT_SIZE_COLUMNS}`,
      [...values, id]
    );
    return result.rows[0] ?? null;
  },

  async deactivatePrintSize(id: number) {
    const result = await query<PrintSizeRow>(
      `UPDATE print_sizes
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${PRINT_SIZE_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async hardDeletePrintSize(id: number) {
    return withTransaction(async (client) => {
      const lockRes = await client.query<PrintSizeRow>(
        `SELECT ${PRINT_SIZE_COLUMNS}
         FROM print_sizes
         WHERE id = $1
         FOR UPDATE`,
        [id]
      );
      const row = lockRes.rows[0];
      if (!row) {
        return null;
      }
      if (row.is_active) {
        throw new AppError('Nonaktifkan item terlebih dahulu sebelum menghapus permanen.', 409);
      }

      const orderUsageRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(DISTINCT oi.order_id)::int AS cnt
         FROM order_item_prints oip
         JOIN order_items oi ON oi.id = oip.order_item_id
         WHERE oip.print_size_id = $1`,
        [id]
      );
      const orderCount = orderUsageRes.rows[0]?.cnt ?? 0;
      if (orderCount > 0) {
        throw new AppError(
          `Ukuran sablon tidak dapat dihapus permanen karena sudah tercatat pada ${orderCount} pesanan. Biarkan berstatus Nonaktif.`,
          409
        );
      }

      await client.query(`DELETE FROM print_sizes WHERE id = $1`, [id]);
      return { deleted: row };
    });
  },

  async listPaymentAccounts(includeInactive: boolean) {
    const whereClause = includeInactive ? '' : 'WHERE is_active = TRUE';
    const result = await query<PaymentAccountRow>(
      `SELECT ${PAYMENT_ACCOUNT_COLUMNS}
       FROM payment_accounts
       ${whereClause}
       ORDER BY id ASC`
    );
    return result.rows;
  },

  async findPaymentAccountById(id: number) {
    const result = await query<PaymentAccountRow>(
      `SELECT ${PAYMENT_ACCOUNT_COLUMNS} FROM payment_accounts WHERE id = $1 LIMIT 1`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async createPaymentAccount(input: CreatePaymentAccountDto) {
    const result = await query<PaymentAccountRow>(
      `INSERT INTO payment_accounts (method, provider_name, account_number, account_holder, qr_image_path, instructions, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${PAYMENT_ACCOUNT_COLUMNS}`,
      [
        input.method,
        input.providerName,
        input.accountNumber ?? null,
        input.accountHolder,
        input.qrImagePath ?? null,
        input.instructions ?? null,
        input.isActive ?? true,
      ]
    );
    return result.rows[0];
  },

  async updatePaymentAccount(id: number, patch: UpdatePaymentAccountDto) {
    const { setSql, values } = buildUpdateSetClause([
      ['method', patch.method],
      ['provider_name', patch.providerName],
      ['account_number', patch.accountNumber],
      ['account_holder', patch.accountHolder],
      ['qr_image_path', patch.qrImagePath],
      ['instructions', patch.instructions],
      ['is_active', patch.isActive],
    ]);

    if (!setSql) {
      return this.findPaymentAccountById(id);
    }

    const result = await query<PaymentAccountRow>(
      `UPDATE payment_accounts
       SET ${setSql}
       WHERE id = $${values.length + 1}
       RETURNING ${PAYMENT_ACCOUNT_COLUMNS}`,
      [...values, id]
    );
    return result.rows[0] ?? null;
  },

  async deactivatePaymentAccount(id: number) {
    const result = await query<PaymentAccountRow>(
      `UPDATE payment_accounts
       SET is_active = FALSE
       WHERE id = $1
       RETURNING ${PAYMENT_ACCOUNT_COLUMNS}`,
      [id]
    );
    return result.rows[0] ?? null;
  },

  async listSettings() {
    const result = await query<AppSettingRow>(
      `SELECT setting_key, setting_value, homepage_config, shipping_config, description, updated_at
       FROM app_settings
       ORDER BY setting_key ASC`
    );
    return result.rows;
  },

  async updateSettingsAtomically(
    buildUpdates: (currentRows: AppSettingRow[]) => AppSettingUpdateItem[]
  ) {
    return withTransaction(async (client) => {
      const currentResult = await client.query<AppSettingRow>(
        `SELECT setting_key, setting_value, homepage_config, shipping_config, description, updated_at
         FROM app_settings
         ORDER BY setting_key ASC
         FOR UPDATE`
      );

      const updates = buildUpdates(currentResult.rows);
      for (const item of updates) {
        if (item.key === 'homepage_config' && item.homepageConfig !== undefined) {
          await client.query(
            `INSERT INTO app_settings (setting_key, setting_value, description, homepage_config)
             VALUES (
               'homepage_config',
               '{}',
               'Konfigurasi guardrailed tata letak dan kurasi Beranda publik (JSONB)',
               $1::jsonb
             )
             ON CONFLICT (setting_key)
             DO UPDATE SET homepage_config = EXCLUDED.homepage_config`,
            [JSON.stringify(item.homepageConfig)]
          );
          continue;
        }
        if (item.key === 'shipping_config' && item.shippingConfig !== undefined) {
          await client.query(
            `INSERT INTO app_settings (setting_key, setting_value, description, shipping_config)
             VALUES (
               'shipping_config',
               '{}',
               'Konfigurasi pengiriman, berat kemasan, self-pickup, dan tarif zona per provinsi (JSONB)',
               $1::jsonb
             )
             ON CONFLICT (setting_key)
             DO UPDATE SET shipping_config = EXCLUDED.shipping_config`,
            [JSON.stringify(item.shippingConfig)]
          );
          continue;
        }
        await client.query(
          `UPDATE app_settings
           SET setting_value = $1
           WHERE setting_key = $2`,
          [item.value, item.key]
        );
      }

      const refreshedResult = await client.query<AppSettingRow>(
        `SELECT setting_key, setting_value, homepage_config, shipping_config, description, updated_at
         FROM app_settings
         ORDER BY setting_key ASC`
      );
      return refreshedResult.rows;
    });
  },
};

export default masterModel;
