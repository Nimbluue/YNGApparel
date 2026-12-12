import {
  ADMIN_AUDIT_ACTION,
  type AppSettingsResponseDto,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type FabricColorDto,
  type FabricDto,
  type GarmentModelDto,
  type HardDeleteMasterResultDto,
  type MasterExtraDto,
  type ModelColorVariantDto,
  type PaymentAccountDto,
  type PricelistMatrixCellDto,
  type PrintSizeDto,
  type SizeDto,
  type UpdateAppSettingsDto,
} from '@yng/shared';
import {
  createCategoryBodySchema,
  createCollectionBodySchema,
  createFabricBodySchema,
  createFabricColorBodySchema,
  createModelBodySchema,
  createModelColorVariantBodySchema,
  createPaymentAccountBodySchema,
  createPrintSizeBodySchema,
  createSizeBodySchema,
  fabricColorParamsSchema,
  idParamSchema,
  modelColorVariantParamsSchema,
  modelIdParamSchema,
  reorderCatalogEntitiesBodySchema,
  reorderModelColorVariantsBodySchema,
  replaceCategoryCollectionsBodySchema,
  replaceModelFabricsBodySchema,
  updateCategoryBodySchema,
  updateCollectionBodySchema,
  createMasterExtraBodySchema,
  updateMasterExtraBodySchema,
  updateFabricBodySchema,
  updateFabricColorBodySchema,
  updateModelBodySchema,
  updateModelColorVariantBodySchema,
  updatePaymentAccountBodySchema,
  updatePricelistCellBodySchema,
  updatePrintSizeBodySchema,
  updatePrintWholesaleBodySchema,
  updateSettingsBodySchema,
  updateSizeBodySchema,
  uuidParamSchema,
} from '../../controllers/adminMasterController.js';
import adminMasterService, { type AdminMasterService } from '../../services/adminMasterService.js';
import auditLogService, { type AuditLogService } from '../../services/auditLogService.js';
import defaultPricelistCatalogService, {
  type PricelistCatalogService,
} from '../../services/pricelistCatalogService.js';
import { requireGraphQLStaff, requireGraphQLSuperadmin, type GraphQLContext } from '../context.js';

export const adminMasterTypeDefs = `#graphql
  type CatalogCategory {
    id: String!
    name: String!
    slug: String!
    description: String
    sizeChartImagePath: String
    sizeChartImageUrl: String
    sortOrder: Int!
    isActive: Boolean!
    activeModelCount: Int
    collectionIds: [String!]!
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
    createdAt: String!
    updatedAt: String!
  }

  type CatalogCollection {
    id: String!
    name: String!
    slug: String!
    description: String
    status: CollectionStatus!
    sortOrder: Int!
    isActive: Boolean!
    activeModelCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
    createdAt: String!
    updatedAt: String!
  }

  type AdminFabricColor {
    id: SafeInt!
    fabricId: SafeInt!
    colorName: String!
    colorHex: String!
    sortOrder: Int!
    isActive: Boolean!
    orderUsageCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
  }

  type AdminFabric {
    id: SafeInt!
    code: String!
    name: String!
    description: String
    gsmWeight: Int
    thicknessLevel: Int!
    comfortLevel: Int
    additionalPrice: Rupiah!
    imagePath: String
    imageUrl: String
    macroImagePath: String
    macroImageUrl: String
    sortOrder: Int!
    isActive: Boolean!
    colors: [AdminFabricColor!]!
    orderUsageCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
    createdAt: String!
    updatedAt: String!
  }

  type AdminGarmentModel {
    id: SafeInt!
    slug: String!
    name: String!
    description: String
    basePrice: Rupiah!
    weightGram: Int!
    imagePath: String
    imageUrl: String
    mockupTemplate: String
    categoryId: String
    collectionId: String
    category: CatalogCategorySummary
    collection: CatalogCollectionSummary
    colorMode: ModelColorMode!
    defaultColorName: String
    defaultColorHex: String
    allowCustomColor: Boolean!
    colorVariants: [ModelColorVariant!]!
    sortOrder: Int!
    isActive: Boolean!
    fabricIds: [SafeInt!]!
    orderUsageCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
    createdAt: String!
    updatedAt: String!
  }

  type AdminSize {
    id: SafeInt!
    code: String!
    sortOrder: Int!
    extraCharge: Rupiah!
    isActive: Boolean!
    orderUsageCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
  }

  type AdminPrintSize {
    id: SafeInt!
    code: String!
    name: String!
    dimensionsCm: String!
    widthCm: Float!
    heightCm: Float!
    pricePerSpot: Rupiah!
    wholesalePrice12Plus: Rupiah
    sortOrder: Int!
    isActive: Boolean!
    orderUsageCount: Int
    canHardDelete: Boolean
    hardDeleteBlockedReason: String
  }

  type AdminPricelistFabricSummary {
    id: SafeInt!
    name: String!
    slug: String
    cellCount: Int!
  }

  type AdminPaymentAccount {
    id: SafeInt!
    method: PaymentMethod!
    providerName: String!
    accountNumber: String
    accountHolder: String!
    qrImagePath: String
    qrImageUrl: String
    instructions: String
    isActive: Boolean!
    createdAt: String!
    updatedAt: String!
  }

  type HardDeleteMasterStringResult {
    id: String!
    deleted: Boolean!
  }

  type HardDeleteMasterIntResult {
    id: SafeInt!
    deleted: Boolean!
  }

  type AppSettingsMap {
    store_name: String!
    admin_whatsapp: String!
    dp_percent: Int!
    dp_min_qty: Int!
    initial_payment_due_hours: Int!
    auto_complete_days: Int!
    dpi_ok_min: Int!
    dpi_warn_min: Int!
    max_design_file_mb: Int!
    signed_url_expiry_seconds: Int!
    temp_upload_ttl_hours: Int!
    production_estimate_text: String!
  }

  type AppSettingItem {
    key: String!
    value: String!
    description: String
    updatedAt: String!
  }

  type ShippingZoneRate {
    provinceId: String!
    provinceName: String!
    regRatePerKg: Rupiah!
    expressRatePerKg: Rupiah!
    etdReg: String!
    etdExpress: String!
  }

  type ShippingConfig {
    originLabel: String!
    originCityId: String
    packagingWeightGram: Int!
    enablePickup: Boolean!
    pickupAddress: String!
    pickupHours: String!
    defaultRatePerKg: Rupiah!
    zoneRates: [ShippingZoneRate!]!
  }

  type AdminSettingsResponse {
    settings: AppSettingsMap!
    items: [AppSettingItem!]!
    homepageConfig: HomepageConfig!
    shippingConfig: ShippingConfig!
  }

  input CreateCatalogCategoryInput {
    name: String!
    slug: String!
    description: String
    sizeChartImagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateCatalogCategoryInput {
    name: String
    slug: String
    description: String
    sizeChartImagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input ReorderCatalogEntityItemInput {
    id: String!
    sortOrder: Int!
  }

  input ReorderCatalogEntitiesInput {
    items: [ReorderCatalogEntityItemInput!]!
  }

  input ReplaceCategoryCollectionsInput {
    collectionIds: [String!]!
  }

  input CreateCatalogCollectionInput {
    name: String!
    slug: String!
    description: String
    status: CollectionStatus
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateCatalogCollectionInput {
    name: String
    slug: String
    description: String
    status: CollectionStatus
    sortOrder: Int
    isActive: Boolean
  }

  input CreateModelColorVariantInput {
    name: String!
    hexCode: String!
    imagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateModelColorVariantInput {
    name: String
    hexCode: String
    imagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input ReorderModelColorVariantsInput {
    items: [ReorderCatalogEntityItemInput!]!
  }

  input CreateGarmentModelInput {
    slug: String!
    name: String!
    description: String
    basePrice: Rupiah!
    weightGram: Int
    imagePath: String
    mockupTemplate: String
    categoryId: String
    collectionId: String
    colorMode: ModelColorMode
    defaultColorName: String
    defaultColorHex: String
    allowCustomColor: Boolean
    colorVariants: [CreateModelColorVariantInput!]
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateGarmentModelInput {
    slug: String
    name: String
    description: String
    basePrice: Rupiah
    weightGram: Int
    imagePath: String
    mockupTemplate: String
    categoryId: String
    collectionId: String
    colorMode: ModelColorMode
    defaultColorName: String
    defaultColorHex: String
    allowCustomColor: Boolean
    sortOrder: Int
    isActive: Boolean
  }

  input ReplaceModelFabricsInput {
    fabricIds: [SafeInt!]!
  }

  input CreateFabricInput {
    code: String!
    name: String!
    description: String
    gsmWeight: Int
    thicknessLevel: Int
    comfortLevel: Int
    additionalPrice: Rupiah
    imagePath: String
    macroImagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateFabricInput {
    code: String
    name: String
    description: String
    gsmWeight: Int
    thicknessLevel: Int
    comfortLevel: Int
    additionalPrice: Rupiah
    imagePath: String
    macroImagePath: String
    sortOrder: Int
    isActive: Boolean
  }

  input CreateFabricColorInput {
    colorName: String!
    colorHex: String!
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateFabricColorInput {
    colorName: String
    colorHex: String
    sortOrder: Int
    isActive: Boolean
  }

  input CreateSizeInput {
    code: String!
    sortOrder: Int
    extraCharge: Rupiah
    isActive: Boolean
  }

  input UpdateSizeInput {
    code: String
    sortOrder: Int
    extraCharge: Rupiah
    isActive: Boolean
  }

  input CreatePrintSizeInput {
    code: String!
    name: String!
    dimensionsCm: String!
    widthCm: Float!
    heightCm: Float!
    pricePerSpot: Rupiah!
    sortOrder: Int
    isActive: Boolean
  }

  input UpdatePrintSizeInput {
    code: String
    name: String
    dimensionsCm: String
    widthCm: Float
    heightCm: Float
    pricePerSpot: Rupiah
    sortOrder: Int
    isActive: Boolean
  }

  input UpdatePricelistCellInput {
    fabricId: SafeInt!
    sizeCode: String!
    printCode: String!
    retailPrice: Rupiah
    wholesale12Price: Rupiah
    isAvailable: Boolean!
  }

  input CreateMasterExtraInput {
    slug: String!
    name: String!
    groupType: String!
    unitPrice: Rupiah!
    minQty: Int!
    unitLabel: String!
    dieCutSurchargePer100: Rupiah
    notes: String
    isActive: Boolean!
    sortOrder: Int!
  }

  input UpdateMasterExtraInput {
    name: String!
    groupType: String!
    unitPrice: Rupiah!
    minQty: Int!
    unitLabel: String!
    dieCutSurchargePer100: Rupiah
    notes: String
    isActive: Boolean!
    sortOrder: Int!
  }

  input CreatePaymentAccountInput {
    method: PaymentMethod!
    providerName: String!
    accountNumber: String
    accountHolder: String!
    qrImagePath: String
    instructions: String
    isActive: Boolean
  }

  input UpdatePaymentAccountInput {
    method: PaymentMethod
    providerName: String
    accountNumber: String
    accountHolder: String
    qrImagePath: String
    instructions: String
    isActive: Boolean
  }

  input HomepageSectionConfigInput {
    id: HomepageSectionId!
    enabled: Boolean!
  }

  input HomepageHeroConfigInput {
    mode: HomepageCurationMode!
    eyebrowId: String!
    eyebrowEn: String!
    headlineId: String!
    headlineEn: String!
    collectionSlugs: [String!]!
    coverModelSlugs: JSONObject!
  }

  input HomepageCategoriesConfigInput {
    mode: HomepageCurationMode!
    categorySlugs: [String!]!
    coverModelSlugs: JSONObject!
  }

  input HomepageCollectionChaptersConfigInput {
    mode: HomepageCurationMode!
    collectionSlugs: [String!]!
    coverModelSlugs: JSONObject!
    chapterDisplayConfigs: JSONObject
  }

  input HomepageStudioSpotlightConfigInput {
    titleId: String!
    titleEn: String!
    subtitleId: String!
    subtitleEn: String!
    displayMode: HomepageStudioSpotlightDisplayMode!
    cardLimit: Int!
    curatedModelSlugs: [String!]!
  }

  input HomepageCapsuleDropsConfigInput {
    titleId: String!
    titleEn: String!
  }

  input HomepageCatalogCalloutConfigInput {
    titleId: String!
    titleEn: String!
    subtitleId: String!
    subtitleEn: String!
  }

  input HomepageConfigInput {
    sections: [HomepageSectionConfigInput!]!
    hero: HomepageHeroConfigInput!
    categories: HomepageCategoriesConfigInput!
    collectionChapters: HomepageCollectionChaptersConfigInput!
    studioSpotlight: HomepageStudioSpotlightConfigInput
    capsuleDrops: HomepageCapsuleDropsConfigInput
    catalogCallout: HomepageCatalogCalloutConfigInput!
  }

  input ShippingZoneRateInput {
    provinceId: String!
    provinceName: String!
    regRatePerKg: Rupiah!
    expressRatePerKg: Rupiah!
    etdReg: String!
    etdExpress: String!
  }

  input ShippingConfigInput {
    originLabel: String!
    originCityId: String
    packagingWeightGram: Int!
    enablePickup: Boolean!
    pickupAddress: String!
    pickupHours: String!
    defaultRatePerKg: Rupiah!
    zoneRates: [ShippingZoneRateInput!]!
  }

  input UpdateAdminSettingsInput {
    store_name: String
    admin_whatsapp: String
    dp_percent: Int
    dp_min_qty: Int
    initial_payment_due_hours: Int
    auto_complete_days: Int
    dpi_ok_min: Int
    dpi_warn_min: Int
    max_design_file_mb: Int
    signed_url_expiry_seconds: Int
    temp_upload_ttl_hours: Int
    production_estimate_text: String
    homepageConfig: HomepageConfigInput
    shippingConfig: ShippingConfigInput
  }

  extend type Query {
    adminCategories(includeInactive: Boolean): [CatalogCategory!]!
    adminCollections(includeInactive: Boolean): [CatalogCollection!]!
    adminModels(includeInactive: Boolean): [AdminGarmentModel!]!
    adminModelColorVariants(modelId: SafeInt!, includeInactive: Boolean): [ModelColorVariant!]!
    adminFabrics(includeInactive: Boolean): [AdminFabric!]!
    adminFabricColors(fabricId: SafeInt!, includeInactive: Boolean): [AdminFabricColor!]!
    adminSizes(includeInactive: Boolean): [AdminSize!]!
    adminPrintSizes(includeInactive: Boolean): [AdminPrintSize!]!
    adminPricelistFabrics: [AdminPricelistFabricSummary!]!
    adminPricelistMatrix(fabricId: SafeInt!): [PricelistMatrixCell!]!
    adminMasterExtras(includeInactive: Boolean): [MasterExtra!]!
    adminPaymentAccounts(includeInactive: Boolean): [AdminPaymentAccount!]!
    adminSettings: AdminSettingsResponse!
  }

  extend type Mutation {
    createAdminCategory(input: CreateCatalogCategoryInput!): CatalogCategory!
    updateAdminCategory(id: String!, input: UpdateCatalogCategoryInput!): CatalogCategory!
    deactivateAdminCategory(id: String!): CatalogCategory!
    hardDeleteAdminCategory(id: String!): HardDeleteMasterStringResult!
    reorderAdminCategories(input: ReorderCatalogEntitiesInput!): [CatalogCategory!]!
    replaceAdminCategoryCollections(
      id: String!
      input: ReplaceCategoryCollectionsInput!
    ): CatalogCategory!

    createAdminCollection(input: CreateCatalogCollectionInput!): CatalogCollection!
    updateAdminCollection(id: String!, input: UpdateCatalogCollectionInput!): CatalogCollection!
    deactivateAdminCollection(id: String!): CatalogCollection!
    hardDeleteAdminCollection(id: String!): HardDeleteMasterStringResult!
    reorderAdminCollections(input: ReorderCatalogEntitiesInput!): [CatalogCollection!]!

    createAdminModel(input: CreateGarmentModelInput!): AdminGarmentModel!
    updateAdminModel(id: SafeInt!, input: UpdateGarmentModelInput!): AdminGarmentModel!
    deactivateAdminModel(id: SafeInt!): AdminGarmentModel!
    hardDeleteAdminModel(id: SafeInt!): HardDeleteMasterIntResult!
    replaceAdminModelFabrics(id: SafeInt!, input: ReplaceModelFabricsInput!): AdminGarmentModel!

    createAdminModelColorVariant(
      modelId: SafeInt!
      input: CreateModelColorVariantInput!
    ): ModelColorVariant!
    updateAdminModelColorVariant(
      modelId: SafeInt!
      variantId: String!
      input: UpdateModelColorVariantInput!
    ): ModelColorVariant!
    deleteAdminModelColorVariant(modelId: SafeInt!, variantId: String!): ModelColorVariant!
    reorderAdminModelColorVariants(
      modelId: SafeInt!
      input: ReorderModelColorVariantsInput!
    ): [ModelColorVariant!]!

    createAdminFabric(input: CreateFabricInput!): AdminFabric!
    updateAdminFabric(id: SafeInt!, input: UpdateFabricInput!): AdminFabric!
    deactivateAdminFabric(id: SafeInt!): AdminFabric!
    hardDeleteAdminFabric(id: SafeInt!): HardDeleteMasterIntResult!

    createAdminFabricColor(fabricId: SafeInt!, input: CreateFabricColorInput!): AdminFabricColor!
    updateAdminFabricColor(
      fabricId: SafeInt!
      colorId: SafeInt!
      input: UpdateFabricColorInput!
    ): AdminFabricColor!
    deactivateAdminFabricColor(fabricId: SafeInt!, colorId: SafeInt!): AdminFabricColor!
    hardDeleteAdminFabricColor(fabricId: SafeInt!, colorId: SafeInt!): HardDeleteMasterIntResult!

    createAdminSize(input: CreateSizeInput!): AdminSize!
    updateAdminSize(id: SafeInt!, input: UpdateSizeInput!): AdminSize!
    deactivateAdminSize(id: SafeInt!): AdminSize!
    hardDeleteAdminSize(id: SafeInt!): HardDeleteMasterIntResult!

    createAdminPrintSize(input: CreatePrintSizeInput!): AdminPrintSize!
    updateAdminPrintSize(id: SafeInt!, input: UpdatePrintSizeInput!): AdminPrintSize!
    deactivateAdminPrintSize(id: SafeInt!): AdminPrintSize!
    hardDeleteAdminPrintSize(id: SafeInt!): HardDeleteMasterIntResult!
    updateAdminPrintWholesale(id: SafeInt!, wholesalePrice12Plus: Rupiah): Boolean!
    updateAdminPricelistCell(input: UpdatePricelistCellInput!): PricelistMatrixCell!
    createAdminMasterExtra(input: CreateMasterExtraInput!): MasterExtra!
    updateAdminMasterExtra(id: SafeInt!, input: UpdateMasterExtraInput!): MasterExtra!

    createAdminPaymentAccount(input: CreatePaymentAccountInput!): AdminPaymentAccount!
    updateAdminPaymentAccount(id: SafeInt!, input: UpdatePaymentAccountInput!): AdminPaymentAccount!
    deactivateAdminPaymentAccount(id: SafeInt!): AdminPaymentAccount!

    updateAdminSettings(input: UpdateAdminSettingsInput!): AdminSettingsResponse!
  }
`;

const CATEGORY_NULLABLE_KEYS = new Set(['description', 'sizeChartImagePath']);
const COLLECTION_NULLABLE_KEYS = new Set(['description']);
const MODEL_NULLABLE_KEYS = new Set([
  'description',
  'imagePath',
  'mockupTemplate',
  'categoryId',
  'collectionId',
  'defaultColorName',
  'defaultColorHex',
]);
const MODEL_VARIANT_NULLABLE_KEYS = new Set(['imagePath']);
const FABRIC_NULLABLE_KEYS = new Set([
  'description',
  'gsmWeight',
  'comfortLevel',
  'imagePath',
  'macroImagePath',
]);
const PAYMENT_ACCOUNT_NULLABLE_KEYS = new Set(['accountNumber', 'qrImagePath', 'instructions']);

function sanitizePlainObject(
  raw: unknown,
  nullableKeys: ReadonlySet<string> = new Set()
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (value === null && !nullableKeys.has(key)) continue;
    clean[key] = value;
  }
  return clean;
}

function sanitizeHomepageConfig(raw: unknown): Record<string, unknown> | undefined {
  if (raw === undefined || raw === null) return undefined;
  const obj = sanitizePlainObject(raw);
  if (Array.isArray(obj.sections)) {
    obj.sections = obj.sections.map((section) => sanitizePlainObject(section));
  }
  for (const nestedKey of [
    'hero',
    'categories',
    'collectionChapters',
    'studioSpotlight',
    'capsuleDrops',
    'catalogCallout',
  ]) {
    if (obj[nestedKey] !== undefined) {
      obj[nestedKey] = sanitizePlainObject(obj[nestedKey]);
    }
  }
  const chaptersObj = obj.collectionChapters;
  if (
    chaptersObj &&
    typeof chaptersObj === 'object' &&
    !Array.isArray(chaptersObj) &&
    'chapterDisplayConfigs' in chaptersObj
  ) {
    const chaptersRecord = chaptersObj as Record<string, unknown>;
    const rawDisplayConfigs = chaptersRecord.chapterDisplayConfigs;
    if (rawDisplayConfigs === null || rawDisplayConfigs === undefined) {
      delete chaptersRecord.chapterDisplayConfigs;
    } else if (typeof rawDisplayConfigs === 'object' && !Array.isArray(rawDisplayConfigs)) {
      const sanitizedEntries: Record<string, unknown> = {};
      for (const [slug, entry] of Object.entries(rawDisplayConfigs as Record<string, unknown>)) {
        if (slug === '__proto__' || slug === 'constructor' || slug === 'prototype') continue;
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          sanitizedEntries[slug] = sanitizePlainObject(entry);
        }
      }
      if (Object.keys(sanitizedEntries).length > 0) {
        chaptersRecord.chapterDisplayConfigs = sanitizedEntries;
      } else {
        delete chaptersRecord.chapterDisplayConfigs;
      }
    }
  }
  return obj;
}

function sanitizeShippingConfig(raw: unknown): Record<string, unknown> | undefined {
  if (raw === undefined || raw === null) return undefined;
  const obj = sanitizePlainObject(raw, new Set(['originCityId']));
  if (Array.isArray(obj.zoneRates)) {
    obj.zoneRates = obj.zoneRates.map((item) => sanitizePlainObject(item));
  }
  return obj;
}

function requireStaffAndNoStore(ctx: GraphQLContext) {
  const actor = requireGraphQLStaff(ctx);
  ctx.res.setHeader('Cache-Control', 'no-store');
  return actor;
}

function requireSuperadminAndNoStore(ctx: GraphQLContext) {
  const actor = requireGraphQLSuperadmin(ctx);
  ctx.res.setHeader('Cache-Control', 'no-store');
  return actor;
}

function parseUuidId(rawId: unknown): string {
  return uuidParamSchema.parse({ id: rawId }).id;
}

function parseNumericId(rawId: unknown): number {
  return Number(idParamSchema.parse({ id: String(rawId) }).id);
}

function parseModelNumericId(rawModelId: unknown): number {
  return Number(modelIdParamSchema.parse({ modelId: String(rawModelId) }).modelId);
}

export function createAdminMasterResolvers(
  service: AdminMasterService = adminMasterService,
  auditService: Pick<AuditLogService, 'recordSafely'> = auditLogService,
  pricelistSvc: PricelistCatalogService = defaultPricelistCatalogService
) {
  return {
    Query: {
      adminCategories: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listCategories(Boolean(args.includeInactive));
      },

      adminCollections: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<CatalogCollectionDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listCollections(Boolean(args.includeInactive));
      },

      adminModels: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<GarmentModelDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listModels(Boolean(args.includeInactive));
      },

      adminModelColorVariants: async (
        _parent: unknown,
        args: { modelId: number; includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<ModelColorVariantDto[]> => {
        requireStaffAndNoStore(ctx);
        const modelId = parseModelNumericId(args.modelId);
        return service.listModelColorVariants(modelId, Boolean(args.includeInactive));
      },

      adminFabrics: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<FabricDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listFabrics(Boolean(args.includeInactive));
      },

      adminFabricColors: async (
        _parent: unknown,
        args: { fabricId: number; includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<FabricColorDto[]> => {
        requireStaffAndNoStore(ctx);
        const fabricId = parseNumericId(args.fabricId);
        return service.listFabricColors(fabricId, Boolean(args.includeInactive));
      },

      adminSizes: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<SizeDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listSizes(Boolean(args.includeInactive));
      },

      adminPrintSizes: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<PrintSizeDto[]> => {
        requireStaffAndNoStore(ctx);
        return service.listPrintSizes(Boolean(args.includeInactive));
      },

      adminPricelistFabrics: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<{ id: number; name: string; slug: string | null; cellCount: number }[]> => {
        requireStaffAndNoStore(ctx);
        return pricelistSvc.listPricelistFabrics();
      },

      adminPricelistMatrix: async (
        _parent: unknown,
        args: { fabricId: number },
        ctx: GraphQLContext
      ): Promise<PricelistMatrixCellDto[]> => {
        requireStaffAndNoStore(ctx);
        const fabricId = parseNumericId(args.fabricId);
        return pricelistSvc.listPricelistMatrix(fabricId);
      },

      adminMasterExtras: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<MasterExtraDto[]> => {
        requireStaffAndNoStore(ctx);
        return pricelistSvc.listMasterExtras(Boolean(args.includeInactive));
      },

      adminPaymentAccounts: async (
        _parent: unknown,
        args: { includeInactive?: boolean | null },
        ctx: GraphQLContext
      ): Promise<PaymentAccountDto[]> => {
        // Pembacaan rekening diizinkan untuk ADMIN (verifikasi transfer) dan SUPERADMIN.
        requireStaffAndNoStore(ctx);
        return service.listPaymentAccounts(Boolean(args.includeInactive));
      },

      adminSettings: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<AppSettingsResponseDto> => {
        requireSuperadminAndNoStore(ctx);
        return service.getSettings();
      },
    },

    Mutation: {
      createAdminCategory: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto> => {
        requireStaffAndNoStore(ctx);
        const body = createCategoryBodySchema.parse(
          sanitizePlainObject(args.input, CATEGORY_NULLABLE_KEYS)
        );
        return service.createCategory(body);
      },

      updateAdminCategory: async (
        _parent: unknown,
        args: { id: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        const body = updateCategoryBodySchema.parse(
          sanitizePlainObject(args.input, CATEGORY_NULLABLE_KEYS)
        );
        return service.updateCategory(id, body);
      },

      deactivateAdminCategory: async (
        _parent: unknown,
        args: { id: string },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        return service.deactivateCategory(id);
      },

      hardDeleteAdminCategory: async (
        _parent: unknown,
        args: { id: string },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        return service.hardDeleteCategory(id);
      },

      reorderAdminCategories: async (
        _parent: unknown,
        args: { input: { items?: unknown[] } },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto[]> => {
        requireStaffAndNoStore(ctx);
        const body = reorderCatalogEntitiesBodySchema.parse({
          items: Array.isArray(args.input?.items)
            ? args.input.items.map((item) => sanitizePlainObject(item))
            : args.input?.items,
        });
        return service.reorderCategories(body.items);
      },

      replaceAdminCategoryCollections: async (
        _parent: unknown,
        args: { id: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<CatalogCategoryDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        const body = replaceCategoryCollectionsBodySchema.parse(sanitizePlainObject(args.input));
        return service.replaceCategoryCollections(id, body.collectionIds);
      },

      createAdminCollection: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<CatalogCollectionDto> => {
        requireStaffAndNoStore(ctx);
        const body = createCollectionBodySchema.parse(
          sanitizePlainObject(args.input, COLLECTION_NULLABLE_KEYS)
        );
        return service.createCollection(body);
      },

      updateAdminCollection: async (
        _parent: unknown,
        args: { id: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<CatalogCollectionDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        const body = updateCollectionBodySchema.parse(
          sanitizePlainObject(args.input, COLLECTION_NULLABLE_KEYS)
        );
        return service.updateCollection(id, body);
      },

      deactivateAdminCollection: async (
        _parent: unknown,
        args: { id: string },
        ctx: GraphQLContext
      ): Promise<CatalogCollectionDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        return service.deactivateCollection(id);
      },

      hardDeleteAdminCollection: async (
        _parent: unknown,
        args: { id: string },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseUuidId(args.id);
        return service.hardDeleteCollection(id);
      },

      reorderAdminCollections: async (
        _parent: unknown,
        args: { input: { items?: unknown[] } },
        ctx: GraphQLContext
      ): Promise<CatalogCollectionDto[]> => {
        requireStaffAndNoStore(ctx);
        const body = reorderCatalogEntitiesBodySchema.parse({
          items: Array.isArray(args.input?.items)
            ? args.input.items.map((item) => sanitizePlainObject(item))
            : args.input?.items,
        });
        return service.reorderCollections(body.items);
      },

      createAdminModel: async (
        _parent: unknown,
        args: { input: Record<string, unknown> },
        ctx: GraphQLContext
      ): Promise<GarmentModelDto> => {
        requireStaffAndNoStore(ctx);
        const payload = sanitizePlainObject(args.input, MODEL_NULLABLE_KEYS);
        if (Array.isArray(payload.colorVariants)) {
          payload.colorVariants = payload.colorVariants.map((variant) =>
            sanitizePlainObject(variant, MODEL_VARIANT_NULLABLE_KEYS)
          );
        }
        const body = createModelBodySchema.parse(payload);
        return service.createModel(body);
      },

      updateAdminModel: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<GarmentModelDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updateModelBodySchema.parse(
          sanitizePlainObject(args.input, MODEL_NULLABLE_KEYS)
        );
        return service.updateModel(id, body);
      },

      deactivateAdminModel: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<GarmentModelDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.deactivateModel(id);
      },

      hardDeleteAdminModel: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.hardDeleteModel(id);
      },

      replaceAdminModelFabrics: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<GarmentModelDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = replaceModelFabricsBodySchema.parse(sanitizePlainObject(args.input));
        return service.replaceModelFabrics(id, body.fabricIds);
      },

      createAdminModelColorVariant: async (
        _parent: unknown,
        args: { modelId: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<ModelColorVariantDto> => {
        requireStaffAndNoStore(ctx);
        const modelId = parseModelNumericId(args.modelId);
        const body = createModelColorVariantBodySchema.parse(
          sanitizePlainObject(args.input, MODEL_VARIANT_NULLABLE_KEYS)
        );
        return service.createModelColorVariant(modelId, body);
      },

      updateAdminModelColorVariant: async (
        _parent: unknown,
        args: { modelId: number; variantId: string; input: unknown },
        ctx: GraphQLContext
      ): Promise<ModelColorVariantDto> => {
        requireStaffAndNoStore(ctx);
        const parsed = modelColorVariantParamsSchema.parse({
          modelId: String(args.modelId),
          variantId: args.variantId,
        });
        const body = updateModelColorVariantBodySchema.parse(
          sanitizePlainObject(args.input, MODEL_VARIANT_NULLABLE_KEYS)
        );
        return service.updateModelColorVariant(Number(parsed.modelId), parsed.variantId, body);
      },

      deleteAdminModelColorVariant: async (
        _parent: unknown,
        args: { modelId: number; variantId: string },
        ctx: GraphQLContext
      ): Promise<ModelColorVariantDto> => {
        requireStaffAndNoStore(ctx);
        const parsed = modelColorVariantParamsSchema.parse({
          modelId: String(args.modelId),
          variantId: args.variantId,
        });
        return service.deleteModelColorVariant(Number(parsed.modelId), parsed.variantId);
      },

      reorderAdminModelColorVariants: async (
        _parent: unknown,
        args: { modelId: number; input: { items?: unknown[] } },
        ctx: GraphQLContext
      ): Promise<ModelColorVariantDto[]> => {
        requireStaffAndNoStore(ctx);
        const modelId = parseModelNumericId(args.modelId);
        const body = reorderModelColorVariantsBodySchema.parse({
          items: Array.isArray(args.input?.items)
            ? args.input.items.map((item) => sanitizePlainObject(item))
            : args.input?.items,
        });
        return service.reorderModelColorVariants(modelId, body.items);
      },

      createAdminFabric: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<FabricDto> => {
        requireStaffAndNoStore(ctx);
        const body = createFabricBodySchema.parse(
          sanitizePlainObject(args.input, FABRIC_NULLABLE_KEYS)
        );
        return service.createFabric(body);
      },

      updateAdminFabric: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<FabricDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updateFabricBodySchema.parse(
          sanitizePlainObject(args.input, FABRIC_NULLABLE_KEYS)
        );
        return service.updateFabric(id, body);
      },

      deactivateAdminFabric: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<FabricDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.deactivateFabric(id);
      },

      hardDeleteAdminFabric: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.hardDeleteFabric(id);
      },

      createAdminFabricColor: async (
        _parent: unknown,
        args: { fabricId: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<FabricColorDto> => {
        requireStaffAndNoStore(ctx);
        const fabricId = parseNumericId(args.fabricId);
        const body = createFabricColorBodySchema.parse(sanitizePlainObject(args.input));
        return service.createFabricColor(fabricId, body);
      },

      updateAdminFabricColor: async (
        _parent: unknown,
        args: { fabricId: number; colorId: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<FabricColorDto> => {
        requireStaffAndNoStore(ctx);
        const parsed = fabricColorParamsSchema.parse({
          id: String(args.fabricId),
          colorId: String(args.colorId),
        });
        const body = updateFabricColorBodySchema.parse(sanitizePlainObject(args.input));
        return service.updateFabricColor(Number(parsed.id), Number(parsed.colorId), body);
      },

      deactivateAdminFabricColor: async (
        _parent: unknown,
        args: { fabricId: number; colorId: number },
        ctx: GraphQLContext
      ): Promise<FabricColorDto> => {
        requireStaffAndNoStore(ctx);
        const parsed = fabricColorParamsSchema.parse({
          id: String(args.fabricId),
          colorId: String(args.colorId),
        });
        return service.deactivateFabricColor(Number(parsed.id), Number(parsed.colorId));
      },

      hardDeleteAdminFabricColor: async (
        _parent: unknown,
        args: { fabricId: number; colorId: number },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const parsed = fabricColorParamsSchema.parse({
          id: String(args.fabricId),
          colorId: String(args.colorId),
        });
        return service.hardDeleteFabricColor(Number(parsed.id), Number(parsed.colorId));
      },

      createAdminSize: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<SizeDto> => {
        requireStaffAndNoStore(ctx);
        const body = createSizeBodySchema.parse(sanitizePlainObject(args.input));
        return service.createSize(body);
      },

      updateAdminSize: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<SizeDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updateSizeBodySchema.parse(sanitizePlainObject(args.input));
        return service.updateSize(id, body);
      },

      deactivateAdminSize: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<SizeDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.deactivateSize(id);
      },

      hardDeleteAdminSize: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.hardDeleteSize(id);
      },

      createAdminPrintSize: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<PrintSizeDto> => {
        requireStaffAndNoStore(ctx);
        const body = createPrintSizeBodySchema.parse(sanitizePlainObject(args.input));
        return service.createPrintSize(body);
      },

      updateAdminPrintSize: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<PrintSizeDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updatePrintSizeBodySchema.parse(sanitizePlainObject(args.input));
        return service.updatePrintSize(id, body);
      },

      deactivateAdminPrintSize: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<PrintSizeDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.deactivatePrintSize(id);
      },

      hardDeleteAdminPrintSize: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<HardDeleteMasterResultDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        return service.hardDeletePrintSize(id);
      },

      updateAdminPrintWholesale: async (
        _parent: unknown,
        args: { id: number; wholesalePrice12Plus?: number | null },
        ctx: GraphQLContext
      ): Promise<boolean> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updatePrintWholesaleBodySchema.parse({
          wholesalePrice12Plus: args.wholesalePrice12Plus ?? null,
        });
        return pricelistSvc.updatePrintWholesale(id, body.wholesalePrice12Plus);
      },

      updateAdminPricelistCell: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<PricelistMatrixCellDto> => {
        requireStaffAndNoStore(ctx);
        const body = updatePricelistCellBodySchema.parse(
          sanitizePlainObject(args.input, new Set(['retailPrice', 'wholesale12Price']))
        );
        return pricelistSvc.updatePricelistCell(body);
      },

      createAdminMasterExtra: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<MasterExtraDto> => {
        requireStaffAndNoStore(ctx);
        const body = createMasterExtraBodySchema.parse(
          sanitizePlainObject(args.input, new Set(['dieCutSurchargePer100', 'notes']))
        );
        return pricelistSvc.createMasterExtra({
          ...body,
          dieCutSurchargePer100: body.dieCutSurchargePer100 ?? null,
          notes: body.notes ?? null,
        });
      },

      updateAdminMasterExtra: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<MasterExtraDto> => {
        requireStaffAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updateMasterExtraBodySchema.parse(
          sanitizePlainObject(args.input, new Set(['dieCutSurchargePer100', 'notes']))
        );
        return pricelistSvc.updateMasterExtra(id, {
          ...body,
          dieCutSurchargePer100: body.dieCutSurchargePer100 ?? null,
          notes: body.notes ?? null,
        });
      },

      createAdminPaymentAccount: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<PaymentAccountDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        const body = createPaymentAccountBodySchema.parse(
          sanitizePlainObject(args.input, PAYMENT_ACCOUNT_NULLABLE_KEYS)
        );
        const created = await service.createPaymentAccount(body);
        await auditService.recordSafely({
          actor: superadmin,
          action: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_CREATED,
          targetType: 'PAYMENT_ACCOUNT',
          targetId: String(created.id),
          summary: `Menambahkan rekening/metode pembayaran ${created.providerName} (${created.method}).`,
          metadata: {
            method: created.method,
            providerName: created.providerName,
            accountHolder: created.accountHolder,
          },
          ipAddress: ctx.req.ip ?? null,
        });
        return created;
      },

      updateAdminPaymentAccount: async (
        _parent: unknown,
        args: { id: number; input: unknown },
        ctx: GraphQLContext
      ): Promise<PaymentAccountDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const body = updatePaymentAccountBodySchema.parse(
          sanitizePlainObject(args.input, PAYMENT_ACCOUNT_NULLABLE_KEYS)
        );
        const updated = await service.updatePaymentAccount(id, body);
        await auditService.recordSafely({
          actor: superadmin,
          action: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_UPDATED,
          targetType: 'PAYMENT_ACCOUNT',
          targetId: String(updated.id),
          summary: `Memperbarui rekening pembayaran ${updated.providerName} (#${updated.id}).`,
          metadata: {
            method: updated.method,
            providerName: updated.providerName,
            changedFields: Object.keys(body),
          },
          ipAddress: ctx.req.ip ?? null,
        });
        return updated;
      },

      deactivateAdminPaymentAccount: async (
        _parent: unknown,
        args: { id: number },
        ctx: GraphQLContext
      ): Promise<PaymentAccountDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        const id = parseNumericId(args.id);
        const deactivated = await service.deactivatePaymentAccount(id);
        await auditService.recordSafely({
          actor: superadmin,
          action: ADMIN_AUDIT_ACTION.PAYMENT_ACCOUNT_DEACTIVATED,
          targetType: 'PAYMENT_ACCOUNT',
          targetId: String(deactivated.id),
          summary: `Menonaktifkan rekening pembayaran ${deactivated.providerName} (#${deactivated.id}).`,
          metadata: {
            method: deactivated.method,
            providerName: deactivated.providerName,
          },
          ipAddress: ctx.req.ip ?? null,
        });
        return deactivated;
      },

      updateAdminSettings: async (
        _parent: unknown,
        args: { input: Record<string, unknown> },
        ctx: GraphQLContext
      ): Promise<AppSettingsResponseDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        const payload = sanitizePlainObject(args.input);
        const homepageConfig = sanitizeHomepageConfig(payload.homepageConfig);
        if (homepageConfig !== undefined) {
          payload.homepageConfig = homepageConfig;
        }
        const shippingConfig = sanitizeShippingConfig(payload.shippingConfig);
        if (shippingConfig !== undefined) {
          payload.shippingConfig = shippingConfig;
        }
        const body = updateSettingsBodySchema.parse(payload);
        const updatePayload: UpdateAppSettingsDto = {
          ...body,
          homepageConfig: body.homepageConfig
            ? {
                ...body.homepageConfig,
                capsuleDrops: body.homepageConfig.capsuleDrops ?? {
                  titleId: '',
                  titleEn: '',
                },
              }
            : undefined,
          shippingConfig: body.shippingConfig
            ? {
                ...body.shippingConfig,
                originCityId: body.shippingConfig.originCityId ?? null,
              }
            : undefined,
        };
        const updated = await service.updateSettings(updatePayload);
        await auditService.recordSafely({
          actor: superadmin,
          action: ADMIN_AUDIT_ACTION.SETTINGS_UPDATED,
          targetType: 'APP_SETTINGS',
          targetId: 'store_settings',
          summary: 'Memperbarui konfigurasi sistem, ongkir, atau tata letak homepage.',
          metadata: {
            updatedKeys: Object.keys(body),
          },
          ipAddress: ctx.req.ip ?? null,
        });
        return updated;
      },
    },
  };
}
