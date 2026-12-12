import type {
  ApiSuccessResponse,
  AppSettingsResponseDto,
  CatalogCategoryDto,
  CatalogCollectionDto,
  CatalogImageFolder,
  CatalogImageUploadDto,
  CreateCatalogCategoryDto,
  CreateCatalogCollectionDto,
  CreateFabricColorDto,
  CreateFabricDto,
  CreateGarmentModelDto,
  CreateModelColorVariantDto,
  CreatePaymentAccountDto,
  CreatePrintSizeDto,
  CreateSizeDto,
  FabricColorDto,
  FabricDto,
  GarmentModelDto,
  HardDeleteMasterResultDto,
  MasterExtraDto,
  ModelColorVariantDto,
  PaymentAccountDto,
  PricelistMatrixCellDto,
  PrintSizeDto,
  ReorderCatalogEntitiesDto,
  ReorderModelColorVariantsDto,
  ReplaceCategoryCollectionsDto,
  ReplaceModelFabricsDto,
  Rupiah,
  SizeDto,
  UpdateAppSettingsDto,
  UpdateCatalogCategoryDto,
  UpdateCatalogCollectionDto,
  UpdateFabricColorDto,
  UpdateFabricDto,
  UpdateGarmentModelDto,
  UpdateModelColorVariantDto,
  UpdatePaymentAccountDto,
  UpdatePrintSizeDto,
  UpdateSizeDto,
} from '@yng/shared';
import api from './api';
import { graphqlRequest } from './graphqlClient';

const CATALOG_CATEGORY_FIELDS = /* GraphQL */ `
  fragment CatalogCategoryFields on CatalogCategory {
    id
    name
    slug
    description
    sizeChartImagePath
    sizeChartImageUrl
    sortOrder
    isActive
    activeModelCount
    collectionIds
    canHardDelete
    hardDeleteBlockedReason
    createdAt
    updatedAt
  }
`;

const CATALOG_COLLECTION_FIELDS = /* GraphQL */ `
  fragment CatalogCollectionFields on CatalogCollection {
    id
    name
    slug
    description
    status
    sortOrder
    isActive
    activeModelCount
    canHardDelete
    hardDeleteBlockedReason
    createdAt
    updatedAt
  }
`;

const MODEL_COLOR_VARIANT_FIELDS = /* GraphQL */ `
  fragment ModelColorVariantFields on ModelColorVariant {
    id
    name
    hexCode
    imagePath
    imageUrl
    sortOrder
    isActive
  }
`;

const ADMIN_GARMENT_MODEL_FIELDS = /* GraphQL */ `
  fragment AdminGarmentModelFields on AdminGarmentModel {
    id
    slug
    name
    description
    basePrice
    weightGram
    imagePath
    imageUrl
    mockupTemplate
    categoryId
    collectionId
    category {
      id
      name
      slug
      sizeChartImageUrl
    }
    collection {
      id
      name
      slug
      status
    }
    colorMode
    defaultColorName
    defaultColorHex
    allowCustomColor
    colorVariants {
      ...ModelColorVariantFields
    }
    sortOrder
    isActive
    fabricIds
    orderUsageCount
    canHardDelete
    hardDeleteBlockedReason
    createdAt
    updatedAt
  }
  ${MODEL_COLOR_VARIANT_FIELDS}
`;

const ADMIN_FABRIC_COLOR_FIELDS = /* GraphQL */ `
  fragment AdminFabricColorFields on AdminFabricColor {
    id
    fabricId
    colorName
    colorHex
    sortOrder
    isActive
    orderUsageCount
    canHardDelete
    hardDeleteBlockedReason
  }
`;

const ADMIN_FABRIC_FIELDS = /* GraphQL */ `
  fragment AdminFabricFields on AdminFabric {
    id
    code
    name
    description
    gsmWeight
    thicknessLevel
    comfortLevel
    additionalPrice
    imagePath
    imageUrl
    macroImagePath
    macroImageUrl
    sortOrder
    isActive
    colors {
      ...AdminFabricColorFields
    }
    orderUsageCount
    canHardDelete
    hardDeleteBlockedReason
    createdAt
    updatedAt
  }
  ${ADMIN_FABRIC_COLOR_FIELDS}
`;

const ADMIN_SIZE_FIELDS = /* GraphQL */ `
  fragment AdminSizeFields on AdminSize {
    id
    code
    sortOrder
    extraCharge
    isActive
    orderUsageCount
    canHardDelete
    hardDeleteBlockedReason
  }
`;

const ADMIN_PRINT_SIZE_FIELDS = /* GraphQL */ `
  fragment AdminPrintSizeFields on AdminPrintSize {
    id
    code
    name
    dimensionsCm
    widthCm
    heightCm
    pricePerSpot
    wholesalePrice12Plus
    sortOrder
    isActive
    orderUsageCount
    canHardDelete
    hardDeleteBlockedReason
  }
`;

const ADMIN_PAYMENT_ACCOUNT_FIELDS = /* GraphQL */ `
  fragment AdminPaymentAccountFields on AdminPaymentAccount {
    id
    method
    providerName
    accountNumber
    accountHolder
    qrImagePath
    qrImageUrl
    instructions
    isActive
    createdAt
    updatedAt
  }
`;

const ADMIN_SETTINGS_FIELDS = /* GraphQL */ `
  fragment AdminSettingsFields on AdminSettingsResponse {
    settings {
      store_name
      admin_whatsapp
      dp_percent
      dp_min_qty
      initial_payment_due_hours
      auto_complete_days
      dpi_ok_min
      dpi_warn_min
      max_design_file_mb
      signed_url_expiry_seconds
      temp_upload_ttl_hours
      production_estimate_text
    }
    items {
      key
      value
      description
      updatedAt
    }
    homepageConfig {
      sections {
        id
        enabled
      }
      hero {
        mode
        eyebrowId
        eyebrowEn
        headlineId
        headlineEn
        collectionSlugs
        coverModelSlugs
      }
      categories {
        mode
        categorySlugs
        coverModelSlugs
      }
      collectionChapters {
        mode
        collectionSlugs
        coverModelSlugs
        chapterDisplayConfigs
      }
      studioSpotlight {
        titleId
        titleEn
        subtitleId
        subtitleEn
        displayMode
        cardLimit
        curatedModelSlugs
      }
      capsuleDrops {
        titleId
        titleEn
      }
      catalogCallout {
        titleId
        titleEn
        subtitleId
        subtitleEn
      }
    }
    shippingConfig {
      originLabel
      originCityId
      packagingWeightGram
      enablePickup
      pickupAddress
      pickupHours
      defaultRatePerKg
      zoneRates {
        provinceId
        provinceName
        regRatePerKg
        expressRatePerKg
        etdReg
        etdExpress
      }
    }
  }
`;

export async function uploadCatalogImage(
  file: File,
  folder: CatalogImageFolder
): Promise<CatalogImageUploadDto> {
  const formData = new FormData();
  formData.append('folder', folder);
  formData.append('image', file);

  const response = await api.post<ApiSuccessResponse<CatalogImageUploadDto>>(
    '/admin/uploads/image',
    formData,
    {
      headers: { 'Content-Type': undefined },
      timeout: 30000,
    }
  );
  return response.data.data;
}

// ── Kategori Pakaian & Size Chart ──────────────────────────────────────────
export async function listCategories(includeInactive = false): Promise<CatalogCategoryDto[]> {
  const data = await graphqlRequest<
    { adminCategories: CatalogCategoryDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminCategories',
    query: `
      query AdminCategories($includeInactive: Boolean) {
        adminCategories(includeInactive: $includeInactive) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminCategories;
}

export async function createCategory(
  payload: CreateCatalogCategoryDto
): Promise<CatalogCategoryDto> {
  const data = await graphqlRequest<
    { createAdminCategory: CatalogCategoryDto },
    { input: CreateCatalogCategoryDto }
  >({
    operationName: 'CreateAdminCategory',
    query: `
      mutation CreateAdminCategory($input: CreateCatalogCategoryInput!) {
        createAdminCategory(input: $input) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminCategory;
}

export async function updateCategory(
  id: string,
  payload: UpdateCatalogCategoryDto
): Promise<CatalogCategoryDto> {
  const data = await graphqlRequest<
    { updateAdminCategory: CatalogCategoryDto },
    { id: string; input: UpdateCatalogCategoryDto }
  >({
    operationName: 'UpdateAdminCategory',
    query: `
      mutation UpdateAdminCategory($id: String!, $input: UpdateCatalogCategoryInput!) {
        updateAdminCategory(id: $id, input: $input) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminCategory;
}

export async function deactivateCategory(id: string): Promise<CatalogCategoryDto> {
  const data = await graphqlRequest<
    { deactivateAdminCategory: CatalogCategoryDto },
    { id: string }
  >({
    operationName: 'DeactivateAdminCategory',
    query: `
      mutation DeactivateAdminCategory($id: String!) {
        deactivateAdminCategory(id: $id) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminCategory;
}

export async function hardDeleteCategory(id: string): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminCategory: HardDeleteMasterResultDto },
    { id: string }
  >({
    operationName: 'HardDeleteAdminCategory',
    query: `
      mutation HardDeleteAdminCategory($id: String!) {
        hardDeleteAdminCategory(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminCategory;
}

export async function reorderCategories(
  payload: ReorderCatalogEntitiesDto
): Promise<CatalogCategoryDto[]> {
  const data = await graphqlRequest<
    { reorderAdminCategories: CatalogCategoryDto[] },
    { input: ReorderCatalogEntitiesDto }
  >({
    operationName: 'ReorderAdminCategories',
    query: `
      mutation ReorderAdminCategories($input: ReorderCatalogEntitiesInput!) {
        reorderAdminCategories(input: $input) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.reorderAdminCategories;
}

export async function replaceCategoryCollections(
  id: string,
  payload: ReplaceCategoryCollectionsDto
): Promise<CatalogCategoryDto> {
  const data = await graphqlRequest<
    { replaceAdminCategoryCollections: CatalogCategoryDto },
    { id: string; input: ReplaceCategoryCollectionsDto }
  >({
    operationName: 'ReplaceAdminCategoryCollections',
    query: `
      mutation ReplaceAdminCategoryCollections(
        $id: String!
        $input: ReplaceCategoryCollectionsInput!
      ) {
        replaceAdminCategoryCollections(id: $id, input: $input) {
          ...CatalogCategoryFields
        }
      }
      ${CATALOG_CATEGORY_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.replaceAdminCategoryCollections;
}

// ── Koleksi / Series ───────────────────────────────────────────────────────
export async function listCollections(includeInactive = false): Promise<CatalogCollectionDto[]> {
  const data = await graphqlRequest<
    { adminCollections: CatalogCollectionDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminCollections',
    query: `
      query AdminCollections($includeInactive: Boolean) {
        adminCollections(includeInactive: $includeInactive) {
          ...CatalogCollectionFields
        }
      }
      ${CATALOG_COLLECTION_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminCollections;
}

export async function createCollection(
  payload: CreateCatalogCollectionDto
): Promise<CatalogCollectionDto> {
  const data = await graphqlRequest<
    { createAdminCollection: CatalogCollectionDto },
    { input: CreateCatalogCollectionDto }
  >({
    operationName: 'CreateAdminCollection',
    query: `
      mutation CreateAdminCollection($input: CreateCatalogCollectionInput!) {
        createAdminCollection(input: $input) {
          ...CatalogCollectionFields
        }
      }
      ${CATALOG_COLLECTION_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminCollection;
}

export async function updateCollection(
  id: string,
  payload: UpdateCatalogCollectionDto
): Promise<CatalogCollectionDto> {
  const data = await graphqlRequest<
    { updateAdminCollection: CatalogCollectionDto },
    { id: string; input: UpdateCatalogCollectionDto }
  >({
    operationName: 'UpdateAdminCollection',
    query: `
      mutation UpdateAdminCollection($id: String!, $input: UpdateCatalogCollectionInput!) {
        updateAdminCollection(id: $id, input: $input) {
          ...CatalogCollectionFields
        }
      }
      ${CATALOG_COLLECTION_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminCollection;
}

export async function deactivateCollection(id: string): Promise<CatalogCollectionDto> {
  const data = await graphqlRequest<
    { deactivateAdminCollection: CatalogCollectionDto },
    { id: string }
  >({
    operationName: 'DeactivateAdminCollection',
    query: `
      mutation DeactivateAdminCollection($id: String!) {
        deactivateAdminCollection(id: $id) {
          ...CatalogCollectionFields
        }
      }
      ${CATALOG_COLLECTION_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminCollection;
}

export async function hardDeleteCollection(id: string): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminCollection: HardDeleteMasterResultDto },
    { id: string }
  >({
    operationName: 'HardDeleteAdminCollection',
    query: `
      mutation HardDeleteAdminCollection($id: String!) {
        hardDeleteAdminCollection(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminCollection;
}

export async function reorderCollections(
  payload: ReorderCatalogEntitiesDto
): Promise<CatalogCollectionDto[]> {
  const data = await graphqlRequest<
    { reorderAdminCollections: CatalogCollectionDto[] },
    { input: ReorderCatalogEntitiesDto }
  >({
    operationName: 'ReorderAdminCollections',
    query: `
      mutation ReorderAdminCollections($input: ReorderCatalogEntitiesInput!) {
        reorderAdminCollections(input: $input) {
          ...CatalogCollectionFields
        }
      }
      ${CATALOG_COLLECTION_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.reorderAdminCollections;
}

// ── Model Pakaian & Relasi Bahan ───────────────────────────────────────────
export async function listModels(includeInactive = false): Promise<GarmentModelDto[]> {
  const data = await graphqlRequest<
    { adminModels: GarmentModelDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminModels',
    query: `
      query AdminModels($includeInactive: Boolean) {
        adminModels(includeInactive: $includeInactive) {
          ...AdminGarmentModelFields
        }
      }
      ${ADMIN_GARMENT_MODEL_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminModels;
}

export async function createModel(payload: CreateGarmentModelDto): Promise<GarmentModelDto> {
  const data = await graphqlRequest<
    { createAdminModel: GarmentModelDto },
    { input: CreateGarmentModelDto }
  >({
    operationName: 'CreateAdminModel',
    query: `
      mutation CreateAdminModel($input: CreateGarmentModelInput!) {
        createAdminModel(input: $input) {
          ...AdminGarmentModelFields
        }
      }
      ${ADMIN_GARMENT_MODEL_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminModel;
}

export async function updateModel(
  id: number,
  payload: UpdateGarmentModelDto
): Promise<GarmentModelDto> {
  const data = await graphqlRequest<
    { updateAdminModel: GarmentModelDto },
    { id: number; input: UpdateGarmentModelDto }
  >({
    operationName: 'UpdateAdminModel',
    query: `
      mutation UpdateAdminModel($id: SafeInt!, $input: UpdateGarmentModelInput!) {
        updateAdminModel(id: $id, input: $input) {
          ...AdminGarmentModelFields
        }
      }
      ${ADMIN_GARMENT_MODEL_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminModel;
}

export async function deactivateModel(id: number): Promise<GarmentModelDto> {
  const data = await graphqlRequest<{ deactivateAdminModel: GarmentModelDto }, { id: number }>({
    operationName: 'DeactivateAdminModel',
    query: `
      mutation DeactivateAdminModel($id: SafeInt!) {
        deactivateAdminModel(id: $id) {
          ...AdminGarmentModelFields
        }
      }
      ${ADMIN_GARMENT_MODEL_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminModel;
}

export async function hardDeleteModel(id: number): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminModel: HardDeleteMasterResultDto },
    { id: number }
  >({
    operationName: 'HardDeleteAdminModel',
    query: `
      mutation HardDeleteAdminModel($id: SafeInt!) {
        hardDeleteAdminModel(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminModel;
}

export async function replaceModelFabrics(
  id: number,
  payload: ReplaceModelFabricsDto
): Promise<GarmentModelDto> {
  const data = await graphqlRequest<
    { replaceAdminModelFabrics: GarmentModelDto },
    { id: number; input: ReplaceModelFabricsDto }
  >({
    operationName: 'ReplaceAdminModelFabrics',
    query: `
      mutation ReplaceAdminModelFabrics($id: SafeInt!, $input: ReplaceModelFabricsInput!) {
        replaceAdminModelFabrics(id: $id, input: $input) {
          ...AdminGarmentModelFields
        }
      }
      ${ADMIN_GARMENT_MODEL_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.replaceAdminModelFabrics;
}

// ── Varian Warna per Model ─────────────────────────────────────────────────
export async function listModelColorVariants(
  modelId: number,
  includeInactive = false
): Promise<ModelColorVariantDto[]> {
  const data = await graphqlRequest<
    { adminModelColorVariants: ModelColorVariantDto[] },
    { modelId: number; includeInactive: boolean }
  >({
    operationName: 'AdminModelColorVariants',
    query: `
      query AdminModelColorVariants($modelId: SafeInt!, $includeInactive: Boolean) {
        adminModelColorVariants(modelId: $modelId, includeInactive: $includeInactive) {
          ...ModelColorVariantFields
        }
      }
      ${MODEL_COLOR_VARIANT_FIELDS}
    `,
    variables: { modelId, includeInactive },
  });
  return data.adminModelColorVariants;
}

export async function createModelColorVariant(
  modelId: number,
  payload: CreateModelColorVariantDto
): Promise<ModelColorVariantDto> {
  const data = await graphqlRequest<
    { createAdminModelColorVariant: ModelColorVariantDto },
    { modelId: number; input: CreateModelColorVariantDto }
  >({
    operationName: 'CreateAdminModelColorVariant',
    query: `
      mutation CreateAdminModelColorVariant(
        $modelId: SafeInt!
        $input: CreateModelColorVariantInput!
      ) {
        createAdminModelColorVariant(modelId: $modelId, input: $input) {
          ...ModelColorVariantFields
        }
      }
      ${MODEL_COLOR_VARIANT_FIELDS}
    `,
    variables: { modelId, input: payload },
  });
  return data.createAdminModelColorVariant;
}

export async function updateModelColorVariant(
  modelId: number,
  variantId: string,
  payload: UpdateModelColorVariantDto
): Promise<ModelColorVariantDto> {
  const data = await graphqlRequest<
    { updateAdminModelColorVariant: ModelColorVariantDto },
    { modelId: number; variantId: string; input: UpdateModelColorVariantDto }
  >({
    operationName: 'UpdateAdminModelColorVariant',
    query: `
      mutation UpdateAdminModelColorVariant(
        $modelId: SafeInt!
        $variantId: String!
        $input: UpdateModelColorVariantInput!
      ) {
        updateAdminModelColorVariant(modelId: $modelId, variantId: $variantId, input: $input) {
          ...ModelColorVariantFields
        }
      }
      ${MODEL_COLOR_VARIANT_FIELDS}
    `,
    variables: { modelId, variantId, input: payload },
  });
  return data.updateAdminModelColorVariant;
}

export async function deleteModelColorVariant(
  modelId: number,
  variantId: string
): Promise<ModelColorVariantDto> {
  const data = await graphqlRequest<
    { deleteAdminModelColorVariant: ModelColorVariantDto },
    { modelId: number; variantId: string }
  >({
    operationName: 'DeleteAdminModelColorVariant',
    query: `
      mutation DeleteAdminModelColorVariant($modelId: SafeInt!, $variantId: String!) {
        deleteAdminModelColorVariant(modelId: $modelId, variantId: $variantId) {
          ...ModelColorVariantFields
        }
      }
      ${MODEL_COLOR_VARIANT_FIELDS}
    `,
    variables: { modelId, variantId },
  });
  return data.deleteAdminModelColorVariant;
}

export async function reorderModelColorVariants(
  modelId: number,
  payload: ReorderModelColorVariantsDto
): Promise<ModelColorVariantDto[]> {
  const data = await graphqlRequest<
    { reorderAdminModelColorVariants: ModelColorVariantDto[] },
    { modelId: number; input: ReorderModelColorVariantsDto }
  >({
    operationName: 'ReorderAdminModelColorVariants',
    query: `
      mutation ReorderAdminModelColorVariants(
        $modelId: SafeInt!
        $input: ReorderModelColorVariantsInput!
      ) {
        reorderAdminModelColorVariants(modelId: $modelId, input: $input) {
          ...ModelColorVariantFields
        }
      }
      ${MODEL_COLOR_VARIANT_FIELDS}
    `,
    variables: { modelId, input: payload },
  });
  return data.reorderAdminModelColorVariants;
}

// ── Bahan & Warna Kain ─────────────────────────────────────────────────────
export async function listFabrics(includeInactive = false): Promise<FabricDto[]> {
  const data = await graphqlRequest<{ adminFabrics: FabricDto[] }, { includeInactive: boolean }>({
    operationName: 'AdminFabrics',
    query: `
      query AdminFabrics($includeInactive: Boolean) {
        adminFabrics(includeInactive: $includeInactive) {
          ...AdminFabricFields
        }
      }
      ${ADMIN_FABRIC_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminFabrics;
}

export async function createFabric(payload: CreateFabricDto): Promise<FabricDto> {
  const data = await graphqlRequest<{ createAdminFabric: FabricDto }, { input: CreateFabricDto }>({
    operationName: 'CreateAdminFabric',
    query: `
      mutation CreateAdminFabric($input: CreateFabricInput!) {
        createAdminFabric(input: $input) {
          ...AdminFabricFields
        }
      }
      ${ADMIN_FABRIC_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminFabric;
}

export async function updateFabric(id: number, payload: UpdateFabricDto): Promise<FabricDto> {
  const data = await graphqlRequest<
    { updateAdminFabric: FabricDto },
    { id: number; input: UpdateFabricDto }
  >({
    operationName: 'UpdateAdminFabric',
    query: `
      mutation UpdateAdminFabric($id: SafeInt!, $input: UpdateFabricInput!) {
        updateAdminFabric(id: $id, input: $input) {
          ...AdminFabricFields
        }
      }
      ${ADMIN_FABRIC_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminFabric;
}

export async function deactivateFabric(id: number): Promise<FabricDto> {
  const data = await graphqlRequest<{ deactivateAdminFabric: FabricDto }, { id: number }>({
    operationName: 'DeactivateAdminFabric',
    query: `
      mutation DeactivateAdminFabric($id: SafeInt!) {
        deactivateAdminFabric(id: $id) {
          ...AdminFabricFields
        }
      }
      ${ADMIN_FABRIC_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminFabric;
}

export async function hardDeleteFabric(id: number): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminFabric: HardDeleteMasterResultDto },
    { id: number }
  >({
    operationName: 'HardDeleteAdminFabric',
    query: `
      mutation HardDeleteAdminFabric($id: SafeInt!) {
        hardDeleteAdminFabric(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminFabric;
}

export async function listFabricColors(
  fabricId: number,
  includeInactive = false
): Promise<FabricColorDto[]> {
  const data = await graphqlRequest<
    { adminFabricColors: FabricColorDto[] },
    { fabricId: number; includeInactive: boolean }
  >({
    operationName: 'AdminFabricColors',
    query: `
      query AdminFabricColors($fabricId: SafeInt!, $includeInactive: Boolean) {
        adminFabricColors(fabricId: $fabricId, includeInactive: $includeInactive) {
          ...AdminFabricColorFields
        }
      }
      ${ADMIN_FABRIC_COLOR_FIELDS}
    `,
    variables: { fabricId, includeInactive },
  });
  return data.adminFabricColors;
}

export async function createFabricColor(
  fabricId: number,
  payload: CreateFabricColorDto
): Promise<FabricColorDto> {
  const data = await graphqlRequest<
    { createAdminFabricColor: FabricColorDto },
    { fabricId: number; input: CreateFabricColorDto }
  >({
    operationName: 'CreateAdminFabricColor',
    query: `
      mutation CreateAdminFabricColor($fabricId: SafeInt!, $input: CreateFabricColorInput!) {
        createAdminFabricColor(fabricId: $fabricId, input: $input) {
          ...AdminFabricColorFields
        }
      }
      ${ADMIN_FABRIC_COLOR_FIELDS}
    `,
    variables: { fabricId, input: payload },
  });
  return data.createAdminFabricColor;
}

export async function updateFabricColor(
  fabricId: number,
  colorId: number,
  payload: UpdateFabricColorDto
): Promise<FabricColorDto> {
  const data = await graphqlRequest<
    { updateAdminFabricColor: FabricColorDto },
    { fabricId: number; colorId: number; input: UpdateFabricColorDto }
  >({
    operationName: 'UpdateAdminFabricColor',
    query: `
      mutation UpdateAdminFabricColor(
        $fabricId: SafeInt!
        $colorId: SafeInt!
        $input: UpdateFabricColorInput!
      ) {
        updateAdminFabricColor(fabricId: $fabricId, colorId: $colorId, input: $input) {
          ...AdminFabricColorFields
        }
      }
      ${ADMIN_FABRIC_COLOR_FIELDS}
    `,
    variables: { fabricId, colorId, input: payload },
  });
  return data.updateAdminFabricColor;
}

export async function deactivateFabricColor(
  fabricId: number,
  colorId: number
): Promise<FabricColorDto> {
  const data = await graphqlRequest<
    { deactivateAdminFabricColor: FabricColorDto },
    { fabricId: number; colorId: number }
  >({
    operationName: 'DeactivateAdminFabricColor',
    query: `
      mutation DeactivateAdminFabricColor($fabricId: SafeInt!, $colorId: SafeInt!) {
        deactivateAdminFabricColor(fabricId: $fabricId, colorId: $colorId) {
          ...AdminFabricColorFields
        }
      }
      ${ADMIN_FABRIC_COLOR_FIELDS}
    `,
    variables: { fabricId, colorId },
  });
  return data.deactivateAdminFabricColor;
}

export async function hardDeleteFabricColor(
  fabricId: number,
  colorId: number
): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminFabricColor: HardDeleteMasterResultDto },
    { fabricId: number; colorId: number }
  >({
    operationName: 'HardDeleteAdminFabricColor',
    query: `
      mutation HardDeleteAdminFabricColor($fabricId: SafeInt!, $colorId: SafeInt!) {
        hardDeleteAdminFabricColor(fabricId: $fabricId, colorId: $colorId) {
          id
          deleted
        }
      }
    `,
    variables: { fabricId, colorId },
  });
  return data.hardDeleteAdminFabricColor;
}

// ── Ukuran Pakaian & Ukuran Sablon ─────────────────────────────────────────
export async function listSizes(includeInactive = false): Promise<SizeDto[]> {
  const data = await graphqlRequest<{ adminSizes: SizeDto[] }, { includeInactive: boolean }>({
    operationName: 'AdminSizes',
    query: `
      query AdminSizes($includeInactive: Boolean) {
        adminSizes(includeInactive: $includeInactive) {
          ...AdminSizeFields
        }
      }
      ${ADMIN_SIZE_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminSizes;
}

export async function createSize(payload: CreateSizeDto): Promise<SizeDto> {
  const data = await graphqlRequest<{ createAdminSize: SizeDto }, { input: CreateSizeDto }>({
    operationName: 'CreateAdminSize',
    query: `
      mutation CreateAdminSize($input: CreateSizeInput!) {
        createAdminSize(input: $input) {
          ...AdminSizeFields
        }
      }
      ${ADMIN_SIZE_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminSize;
}

export async function updateSize(id: number, payload: UpdateSizeDto): Promise<SizeDto> {
  const data = await graphqlRequest<
    { updateAdminSize: SizeDto },
    { id: number; input: UpdateSizeDto }
  >({
    operationName: 'UpdateAdminSize',
    query: `
      mutation UpdateAdminSize($id: SafeInt!, $input: UpdateSizeInput!) {
        updateAdminSize(id: $id, input: $input) {
          ...AdminSizeFields
        }
      }
      ${ADMIN_SIZE_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminSize;
}

export async function deactivateSize(id: number): Promise<SizeDto> {
  const data = await graphqlRequest<{ deactivateAdminSize: SizeDto }, { id: number }>({
    operationName: 'DeactivateAdminSize',
    query: `
      mutation DeactivateAdminSize($id: SafeInt!) {
        deactivateAdminSize(id: $id) {
          ...AdminSizeFields
        }
      }
      ${ADMIN_SIZE_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminSize;
}

export async function hardDeleteSize(id: number): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminSize: HardDeleteMasterResultDto },
    { id: number }
  >({
    operationName: 'HardDeleteAdminSize',
    query: `
      mutation HardDeleteAdminSize($id: SafeInt!) {
        hardDeleteAdminSize(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminSize;
}

export async function listPrintSizes(includeInactive = false): Promise<PrintSizeDto[]> {
  const data = await graphqlRequest<
    { adminPrintSizes: PrintSizeDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminPrintSizes',
    query: `
      query AdminPrintSizes($includeInactive: Boolean) {
        adminPrintSizes(includeInactive: $includeInactive) {
          ...AdminPrintSizeFields
        }
      }
      ${ADMIN_PRINT_SIZE_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminPrintSizes;
}

export async function createPrintSize(payload: CreatePrintSizeDto): Promise<PrintSizeDto> {
  const data = await graphqlRequest<
    { createAdminPrintSize: PrintSizeDto },
    { input: CreatePrintSizeDto }
  >({
    operationName: 'CreateAdminPrintSize',
    query: `
      mutation CreateAdminPrintSize($input: CreatePrintSizeInput!) {
        createAdminPrintSize(input: $input) {
          ...AdminPrintSizeFields
        }
      }
      ${ADMIN_PRINT_SIZE_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminPrintSize;
}

export async function updatePrintSize(
  id: number,
  payload: UpdatePrintSizeDto
): Promise<PrintSizeDto> {
  const data = await graphqlRequest<
    { updateAdminPrintSize: PrintSizeDto },
    { id: number; input: UpdatePrintSizeDto }
  >({
    operationName: 'UpdateAdminPrintSize',
    query: `
      mutation UpdateAdminPrintSize($id: SafeInt!, $input: UpdatePrintSizeInput!) {
        updateAdminPrintSize(id: $id, input: $input) {
          ...AdminPrintSizeFields
        }
      }
      ${ADMIN_PRINT_SIZE_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminPrintSize;
}

export async function deactivatePrintSize(id: number): Promise<PrintSizeDto> {
  const data = await graphqlRequest<{ deactivateAdminPrintSize: PrintSizeDto }, { id: number }>({
    operationName: 'DeactivateAdminPrintSize',
    query: `
      mutation DeactivateAdminPrintSize($id: SafeInt!) {
        deactivateAdminPrintSize(id: $id) {
          ...AdminPrintSizeFields
        }
      }
      ${ADMIN_PRINT_SIZE_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminPrintSize;
}

export async function hardDeletePrintSize(id: number): Promise<HardDeleteMasterResultDto> {
  const data = await graphqlRequest<
    { hardDeleteAdminPrintSize: HardDeleteMasterResultDto },
    { id: number }
  >({
    operationName: 'HardDeleteAdminPrintSize',
    query: `
      mutation HardDeleteAdminPrintSize($id: SafeInt!) {
        hardDeleteAdminPrintSize(id: $id) {
          id
          deleted
        }
      }
    `,
    variables: { id },
  });
  return data.hardDeleteAdminPrintSize;
}

// ── Rekening Pembayaran & QRIS ─────────────────────────────────────────────
export async function listPaymentAccounts(includeInactive = false): Promise<PaymentAccountDto[]> {
  const data = await graphqlRequest<
    { adminPaymentAccounts: PaymentAccountDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminPaymentAccounts',
    query: `
      query AdminPaymentAccounts($includeInactive: Boolean) {
        adminPaymentAccounts(includeInactive: $includeInactive) {
          ...AdminPaymentAccountFields
        }
      }
      ${ADMIN_PAYMENT_ACCOUNT_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminPaymentAccounts;
}

export async function createPaymentAccount(
  payload: CreatePaymentAccountDto
): Promise<PaymentAccountDto> {
  const data = await graphqlRequest<
    { createAdminPaymentAccount: PaymentAccountDto },
    { input: CreatePaymentAccountDto }
  >({
    operationName: 'CreateAdminPaymentAccount',
    query: `
      mutation CreateAdminPaymentAccount($input: CreatePaymentAccountInput!) {
        createAdminPaymentAccount(input: $input) {
          ...AdminPaymentAccountFields
        }
      }
      ${ADMIN_PAYMENT_ACCOUNT_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminPaymentAccount;
}

export async function updatePaymentAccount(
  id: number,
  payload: UpdatePaymentAccountDto
): Promise<PaymentAccountDto> {
  const data = await graphqlRequest<
    { updateAdminPaymentAccount: PaymentAccountDto },
    { id: number; input: UpdatePaymentAccountDto }
  >({
    operationName: 'UpdateAdminPaymentAccount',
    query: `
      mutation UpdateAdminPaymentAccount($id: SafeInt!, $input: UpdatePaymentAccountInput!) {
        updateAdminPaymentAccount(id: $id, input: $input) {
          ...AdminPaymentAccountFields
        }
      }
      ${ADMIN_PAYMENT_ACCOUNT_FIELDS}
    `,
    variables: { id, input: payload },
  });
  return data.updateAdminPaymentAccount;
}

export async function deactivatePaymentAccount(id: number): Promise<PaymentAccountDto> {
  const data = await graphqlRequest<
    { deactivateAdminPaymentAccount: PaymentAccountDto },
    { id: number }
  >({
    operationName: 'DeactivateAdminPaymentAccount',
    query: `
      mutation DeactivateAdminPaymentAccount($id: SafeInt!) {
        deactivateAdminPaymentAccount(id: $id) {
          ...AdminPaymentAccountFields
        }
      }
      ${ADMIN_PAYMENT_ACCOUNT_FIELDS}
    `,
    variables: { id },
  });
  return data.deactivateAdminPaymentAccount;
}

// ── Pengaturan Toko & Konfigurasi Beranda ──────────────────────────────────
export async function getSettings(): Promise<AppSettingsResponseDto> {
  const data = await graphqlRequest<{ adminSettings: AppSettingsResponseDto }>({
    operationName: 'AdminSettings',
    query: `
      query AdminSettings {
        adminSettings {
          ...AdminSettingsFields
        }
      }
      ${ADMIN_SETTINGS_FIELDS}
    `,
  });
  return data.adminSettings;
}

export async function updateSettings(
  payload: UpdateAppSettingsDto
): Promise<AppSettingsResponseDto> {
  const data = await graphqlRequest<
    { updateAdminSettings: AppSettingsResponseDto },
    { input: UpdateAppSettingsDto }
  >({
    operationName: 'UpdateAdminSettings',
    query: `
      mutation UpdateAdminSettings($input: UpdateAdminSettingsInput!) {
        updateAdminSettings(input: $input) {
          ...AdminSettingsFields
        }
      }
      ${ADMIN_SETTINGS_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.updateAdminSettings;
}

// ── Exact Pricelist Matrix & Master Extras (Batch 13) ──────────────────────

export interface AdminPricelistFabricSummary {
  id: number;
  name: string;
  slug: string | null;
  cellCount: number;
}

const MASTER_EXTRA_FIELDS = /* GraphQL */ `
  fragment MasterExtraFields on MasterExtra {
    id
    slug
    name
    groupType
    unitPrice
    minQty
    unitLabel
    dieCutSurchargePer100
    notes
    isActive
    sortOrder
  }
`;

export async function listAdminPricelistFabrics(): Promise<AdminPricelistFabricSummary[]> {
  const data = await graphqlRequest<{ adminPricelistFabrics: AdminPricelistFabricSummary[] }>({
    operationName: 'AdminPricelistFabrics',
    query: `
      query AdminPricelistFabrics {
        adminPricelistFabrics {
          id
          name
          slug
          cellCount
        }
      }
    `,
  });
  return data.adminPricelistFabrics;
}

export async function listAdminPricelistMatrix(
  fabricId: number
): Promise<PricelistMatrixCellDto[]> {
  const data = await graphqlRequest<
    { adminPricelistMatrix: PricelistMatrixCellDto[] },
    { fabricId: number }
  >({
    operationName: 'AdminPricelistMatrix',
    query: `
      query AdminPricelistMatrix($fabricId: SafeInt!) {
        adminPricelistMatrix(fabricId: $fabricId) {
          sizeCode
          printCode
          dimensionsCm
          retailPrice
          wholesale12Price
          isAvailable
        }
      }
    `,
    variables: { fabricId },
  });
  return data.adminPricelistMatrix;
}

export async function updateAdminPricelistCell(input: {
  fabricId: number;
  sizeCode: string;
  printCode: string;
  retailPrice: Rupiah | null;
  wholesale12Price: Rupiah | null;
  isAvailable: boolean;
}): Promise<PricelistMatrixCellDto> {
  const data = await graphqlRequest<
    { updateAdminPricelistCell: PricelistMatrixCellDto },
    { input: typeof input }
  >({
    operationName: 'UpdateAdminPricelistCell',
    query: `
      mutation UpdateAdminPricelistCell($input: UpdatePricelistCellInput!) {
        updateAdminPricelistCell(input: $input) {
          sizeCode
          printCode
          dimensionsCm
          retailPrice
          wholesale12Price
          isAvailable
        }
      }
    `,
    variables: { input },
  });
  return data.updateAdminPricelistCell;
}

export async function updateAdminPrintWholesale(
  id: number,
  wholesalePrice12Plus: Rupiah | null
): Promise<boolean> {
  const data = await graphqlRequest<
    { updateAdminPrintWholesale: boolean },
    { id: number; wholesalePrice12Plus: Rupiah | null }
  >({
    operationName: 'UpdateAdminPrintWholesale',
    query: `
      mutation UpdateAdminPrintWholesale($id: SafeInt!, $wholesalePrice12Plus: Rupiah) {
        updateAdminPrintWholesale(id: $id, wholesalePrice12Plus: $wholesalePrice12Plus)
      }
    `,
    variables: { id, wholesalePrice12Plus },
  });
  return data.updateAdminPrintWholesale;
}

export async function listAdminMasterExtras(includeInactive: boolean): Promise<MasterExtraDto[]> {
  const data = await graphqlRequest<
    { adminMasterExtras: MasterExtraDto[] },
    { includeInactive: boolean }
  >({
    operationName: 'AdminMasterExtras',
    query: `
      query AdminMasterExtras($includeInactive: Boolean) {
        adminMasterExtras(includeInactive: $includeInactive) {
          ...MasterExtraFields
        }
      }
      ${MASTER_EXTRA_FIELDS}
    `,
    variables: { includeInactive },
  });
  return data.adminMasterExtras;
}

export async function createAdminMasterExtra(
  input: Omit<MasterExtraDto, 'id'>
): Promise<MasterExtraDto> {
  const data = await graphqlRequest<
    { createAdminMasterExtra: MasterExtraDto },
    { input: Omit<MasterExtraDto, 'id'> }
  >({
    operationName: 'CreateAdminMasterExtra',
    query: `
      mutation CreateAdminMasterExtra($input: CreateMasterExtraInput!) {
        createAdminMasterExtra(input: $input) {
          ...MasterExtraFields
        }
      }
      ${MASTER_EXTRA_FIELDS}
    `,
    variables: { input },
  });
  return data.createAdminMasterExtra;
}

export async function updateAdminMasterExtra(
  id: number,
  input: Omit<MasterExtraDto, 'id' | 'slug'>
): Promise<MasterExtraDto> {
  const data = await graphqlRequest<
    { updateAdminMasterExtra: MasterExtraDto },
    { id: number; input: Omit<MasterExtraDto, 'id' | 'slug'> }
  >({
    operationName: 'UpdateAdminMasterExtra',
    query: `
      mutation UpdateAdminMasterExtra($id: SafeInt!, $input: UpdateMasterExtraInput!) {
        updateAdminMasterExtra(id: $id, input: $input) {
          ...MasterExtraFields
        }
      }
      ${MASTER_EXTRA_FIELDS}
    `,
    variables: { id, input },
  });
  return data.updateAdminMasterExtra;
}
