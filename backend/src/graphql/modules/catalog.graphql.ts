import type {
  MasterExtraDto,
  PublicCatalogCategoryDto,
  PublicCatalogCollectionDto,
  PublicCatalogConfigDto,
  PublicFabricDto,
  PublicGarmentModelDto,
  PublicModelDetailDto,
  PublicPaymentAccountDto,
  PublicPricelistDto,
  PublicPrintSizeDto,
  PublicSizeDto,
} from '@yng/shared';
import { z } from 'zod';
import { modelSlugParamSchema } from '../../controllers/catalogController.js';
import catalogService, {
  type CatalogModelsFilter,
  type CatalogService,
} from '../../services/catalogService.js';
import defaultPricelistCatalogService, {
  type PricelistCatalogService,
} from '../../services/pricelistCatalogService.js';

const catalogModelsFilterSchema = z
  .object({
    categorySlug: z
      .string({ invalid_type_error: 'Slug kategori harus berupa teks.' })
      .trim()
      .max(120, 'Slug kategori maksimal 120 karakter.')
      .nullable()
      .optional(),
    collectionSlug: z
      .string({ invalid_type_error: 'Slug koleksi harus berupa teks.' })
      .trim()
      .max(120, 'Slug koleksi maksimal 120 karakter.')
      .nullable()
      .optional(),
    search: z
      .string({ invalid_type_error: 'Kata kunci pencarian harus berupa teks.' })
      .trim()
      .max(120, 'Kata kunci pencarian maksimal 120 karakter.')
      .nullable()
      .optional(),
  })
  .strict();

export const catalogTypeDefs = `#graphql
  enum CollectionStatus {
    ACTIVE
    SOLD_OUT
    ARCHIVED
  }

  enum ModelColorMode {
    FIXED
    VARIANTS
    FABRIC_PRESET
  }

  enum PaymentMethod {
    QRIS
    BANK_TRANSFER
  }

  enum HomepageSectionId {
    hero
    categories
    studio_spotlight
    collection_chapters
    production_capabilities
    capsule_drops
    catalog_callout
    studio_process
  }

  enum HomepageCurationMode {
    AUTO
    MANUAL
  }

  enum HomepageStudioSpotlightDisplayMode {
    HORIZONTAL_RUNWAY
    GRID_4_COL
  }

  type CatalogCategorySummary {
    id: String!
    name: String!
    slug: String!
    sizeChartImageUrl: String
  }

  type PublicCategory {
    id: String!
    name: String!
    slug: String!
    description: String
    sizeChartImageUrl: String
    sortOrder: Int!
    activeModelCount: Int!
    collectionIds: [String!]!
    collectionSlugs: [String!]!
  }

  type CatalogCollectionSummary {
    id: String!
    name: String!
    slug: String!
    status: CollectionStatus!
  }

  type PublicCollection {
    id: String!
    name: String!
    slug: String!
    description: String
    status: CollectionStatus!
    sortOrder: Int!
    activeModelCount: Int!
  }

  type ModelColorVariant {
    id: String!
    name: String!
    hexCode: String!
    imagePath: String
    imageUrl: String
    sortOrder: Int!
    isActive: Boolean!
  }

  type PublicFabricColor {
    id: SafeInt!
    fabricId: SafeInt!
    colorName: String!
    colorHex: String!
    sortOrder: Int!
  }

  type PublicFabric {
    id: SafeInt!
    code: String!
    name: String!
    description: String
    gsmWeight: Int
    thicknessLevel: Int!
    comfortLevel: Int
    additionalPrice: Rupiah!
    imageUrl: String
    macroImageUrl: String
    sortOrder: Int!
    colors: [PublicFabricColor!]!
  }

  type PublicGarmentModel {
    id: SafeInt!
    slug: String!
    name: String!
    description: String
    basePrice: Rupiah!
    weightGram: Int!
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
    fabricIds: [SafeInt!]!
    averageRating: Float!
    reviewCount: Int!
  }

  type PublicModelDetail {
    id: SafeInt!
    slug: String!
    name: String!
    description: String
    basePrice: Rupiah!
    weightGram: Int!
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
    fabricIds: [SafeInt!]!
    averageRating: Float!
    reviewCount: Int!
    fabrics: [PublicFabric!]!
  }

  type PublicSize {
    id: SafeInt!
    code: String!
    sortOrder: Int!
    extraCharge: Rupiah!
  }

  type PublicPrintSize {
    id: SafeInt!
    code: String!
    name: String!
    dimensionsCm: String!
    widthCm: Float!
    heightCm: Float!
    pricePerSpot: Rupiah!
    wholesalePrice12Plus: Rupiah
    sortOrder: Int!
  }

  type PricelistMatrixCell {
    sizeCode: String!
    printCode: String!
    dimensionsCm: String
    retailPrice: Rupiah
    wholesale12Price: Rupiah
    isAvailable: Boolean!
  }

  type FabricSizeChartRow {
    sizeCode: String!
    dimensionsCm: String!
  }

  type FabricPricelist {
    fabricId: SafeInt!
    slug: String
    name: String!
    categoryName: String
    notes: String
    sizeChartRows: [FabricSizeChartRow!]!
    cells: [PricelistMatrixCell!]!
  }

  type MasterExtra {
    id: SafeInt!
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

  type PublicPricelist {
    fabrics: [FabricPricelist!]!
    extras: [MasterExtra!]!
    unisexSizeCharts: JSONObject!
    printWholesale12Plus: JSONObject!
  }

  type HomepageSectionConfig {
    id: HomepageSectionId!
    enabled: Boolean!
  }

  type HomepageHeroConfig {
    mode: HomepageCurationMode!
    eyebrowId: String!
    eyebrowEn: String!
    headlineId: String!
    headlineEn: String!
    collectionSlugs: [String!]!
    coverModelSlugs: JSONObject!
  }

  type HomepageCategoriesConfig {
    mode: HomepageCurationMode!
    categorySlugs: [String!]!
    coverModelSlugs: JSONObject!
  }

  type HomepageCollectionChaptersConfig {
    mode: HomepageCurationMode!
    collectionSlugs: [String!]!
    coverModelSlugs: JSONObject!
    chapterDisplayConfigs: JSONObject
  }

  type HomepageStudioSpotlightConfig {
    titleId: String!
    titleEn: String!
    subtitleId: String!
    subtitleEn: String!
    displayMode: HomepageStudioSpotlightDisplayMode!
    cardLimit: Int!
    curatedModelSlugs: [String!]!
  }

  type HomepageCapsuleDropsConfig {
    titleId: String!
    titleEn: String!
  }

  type HomepageCatalogCalloutConfig {
    titleId: String!
    titleEn: String!
    subtitleId: String!
    subtitleEn: String!
  }

  type HomepageConfig {
    sections: [HomepageSectionConfig!]!
    hero: HomepageHeroConfig!
    categories: HomepageCategoriesConfig!
    collectionChapters: HomepageCollectionChaptersConfig!
    studioSpotlight: HomepageStudioSpotlightConfig!
    capsuleDrops: HomepageCapsuleDropsConfig!
    catalogCallout: HomepageCatalogCalloutConfig!
  }

  type PublicShippingConfig {
    originLabel: String!
    packagingWeightGram: Int!
    enablePickup: Boolean!
    pickupAddress: String!
    pickupHours: String!
  }

  type PublicCatalogConfig {
    storeName: String!
    adminWhatsapp: String!
    dpPercent: Int!
    dpMinQty: Int!
    productionEstimateText: String!
    maxDesignFileMb: Int!
    homepageConfig: HomepageConfig!
    shippingConfig: PublicShippingConfig!
  }

  type PublicPaymentAccount {
    id: SafeInt!
    method: PaymentMethod!
    providerName: String!
    accountNumber: String
    accountHolder: String!
    qrImageUrl: String
    instructions: String
  }

  input CatalogModelsFilterInput {
    categorySlug: String
    collectionSlug: String
    search: String
  }

  extend type Query {
    catalogCategories: [PublicCategory!]!
    catalogCollections: [PublicCollection!]!
    catalogModels(filter: CatalogModelsFilterInput): [PublicGarmentModel!]!
    catalogModel(slug: String!): PublicModelDetail
    catalogFabrics: [PublicFabric!]!
    catalogSizes: [PublicSize!]!
    catalogPrintSizes: [PublicPrintSize!]!
    catalogPricelist: PublicPricelist!
    masterExtras: [MasterExtra!]!
    catalogConfig: PublicCatalogConfig!
    publicPaymentAccounts: [PublicPaymentAccount!]!
  }
`;

export function createCatalogResolvers(
  service: CatalogService = catalogService,
  pricelistSvc: PricelistCatalogService = defaultPricelistCatalogService
) {
  return {
    Query: {
      catalogCategories: async (): Promise<PublicCatalogCategoryDto[]> => {
        return service.listCategories();
      },

      catalogCollections: async (): Promise<PublicCatalogCollectionDto[]> => {
        return service.listCollections();
      },

      catalogModels: async (
        _parent: unknown,
        args: { filter?: CatalogModelsFilter | null }
      ): Promise<PublicGarmentModelDto[]> => {
        if (!args.filter) {
          return service.listModels();
        }
        const parsedFilter = catalogModelsFilterSchema.parse({ ...args.filter });
        return service.listModels(parsedFilter);
      },

      catalogModel: async (
        _parent: unknown,
        args: { slug: string }
      ): Promise<PublicModelDetailDto> => {
        const parsed = modelSlugParamSchema.parse({ slug: args.slug });
        return service.getModelBySlug(parsed.slug);
      },

      catalogFabrics: async (): Promise<PublicFabricDto[]> => {
        return service.listFabrics();
      },

      catalogSizes: async (): Promise<PublicSizeDto[]> => {
        return service.listSizes();
      },

      catalogPrintSizes: async (): Promise<PublicPrintSizeDto[]> => {
        return service.listPrintSizes();
      },

      catalogPricelist: async (): Promise<PublicPricelistDto> => {
        return pricelistSvc.getPublicPricelist();
      },

      masterExtras: async (): Promise<MasterExtraDto[]> => {
        return pricelistSvc.listPublicExtras();
      },

      catalogConfig: async (): Promise<PublicCatalogConfigDto> => {
        return service.getConfig();
      },

      publicPaymentAccounts: async (): Promise<PublicPaymentAccountDto[]> => {
        return service.listPaymentAccounts();
      },
    },
  };
}
