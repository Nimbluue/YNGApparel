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
import { graphqlRequest } from './graphqlClient';

export const catalogQueryKeys = {
  categories: ['catalog', 'categories'] as const,
  collections: ['catalog', 'collections'] as const,
  models: ['catalog', 'models'] as const,
  modelDetail: (slug: string) => ['catalog', 'models', slug] as const,
  fabrics: ['catalog', 'fabrics'] as const,
  sizes: ['catalog', 'sizes'] as const,
  printSizes: ['catalog', 'print-sizes'] as const,
  pricelist: ['catalog', 'pricelist'] as const,
  extras: ['catalog', 'extras'] as const,
  config: ['catalog', 'config'] as const,
  paymentAccounts: ['catalog', 'payment-accounts'] as const,
};

const FABRIC_COLOR_FIELDS = `
  id
  fabricId
  colorName
  colorHex
  sortOrder
`;

const FABRIC_FIELDS = `
  id
  code
  name
  description
  gsmWeight
  thicknessLevel
  comfortLevel
  additionalPrice
  imageUrl
  macroImageUrl
  sortOrder
  colors {
    ${FABRIC_COLOR_FIELDS}
  }
`;

const MODEL_FIELDS = `
  id
  slug
  name
  description
  basePrice
  weightGram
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
    id
    name
    hexCode
    imagePath
    imageUrl
    sortOrder
    isActive
  }
  averageRating
  reviewCount
  sortOrder
  fabricIds
`;

const CATALOG_CATEGORIES_QUERY = `
  query CatalogCategories {
    catalogCategories {
      id
      name
      slug
      description
      sizeChartImageUrl
      sortOrder
      activeModelCount
      collectionIds
      collectionSlugs
    }
  }
`;

const CATALOG_COLLECTIONS_QUERY = `
  query CatalogCollections {
    catalogCollections {
      id
      name
      slug
      description
      status
      sortOrder
      activeModelCount
    }
  }
`;

const CATALOG_MODELS_QUERY = `
  query CatalogModels {
    catalogModels {
      ${MODEL_FIELDS}
    }
  }
`;

const CATALOG_MODEL_BY_SLUG_QUERY = `
  query CatalogModelBySlug($slug: String!) {
    catalogModel(slug: $slug) {
      ${MODEL_FIELDS}
      fabrics {
        ${FABRIC_FIELDS}
      }
    }
  }
`;

const CATALOG_FABRICS_QUERY = `
  query CatalogFabrics {
    catalogFabrics {
      ${FABRIC_FIELDS}
    }
  }
`;

const CATALOG_SIZES_QUERY = `
  query CatalogSizes {
    catalogSizes {
      id
      code
      sortOrder
      extraCharge
    }
  }
`;

const CATALOG_PRINT_SIZES_QUERY = `
  query CatalogPrintSizes {
    catalogPrintSizes {
      id
      code
      name
      dimensionsCm
      widthCm
      heightCm
      pricePerSpot
      wholesalePrice12Plus
      sortOrder
    }
  }
`;

const CATALOG_CONFIG_QUERY = `
  query CatalogConfig {
    catalogConfig {
      storeName
      adminWhatsapp
      dpPercent
      dpMinQty
      productionEstimateText
      maxDesignFileMb
      shippingConfig {
        originLabel
        packagingWeightGram
        enablePickup
        pickupAddress
        pickupHours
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
    }
  }
`;

const PUBLIC_PAYMENT_ACCOUNTS_QUERY = `
  query PublicPaymentAccounts {
    publicPaymentAccounts {
      id
      method
      providerName
      accountNumber
      accountHolder
      qrImageUrl
      instructions
    }
  }
`;

export async function getCatalogCategories(): Promise<PublicCatalogCategoryDto[]> {
  const data = await graphqlRequest<{ catalogCategories: PublicCatalogCategoryDto[] }>({
    operationName: 'CatalogCategories',
    query: CATALOG_CATEGORIES_QUERY,
  });
  return data.catalogCategories;
}

export async function getCatalogCollections(): Promise<PublicCatalogCollectionDto[]> {
  const data = await graphqlRequest<{ catalogCollections: PublicCatalogCollectionDto[] }>({
    operationName: 'CatalogCollections',
    query: CATALOG_COLLECTIONS_QUERY,
  });
  return data.catalogCollections;
}

export async function getCatalogModels(): Promise<PublicGarmentModelDto[]> {
  const data = await graphqlRequest<{ catalogModels: PublicGarmentModelDto[] }>({
    operationName: 'CatalogModels',
    query: CATALOG_MODELS_QUERY,
  });
  return data.catalogModels;
}

export async function getCatalogModelBySlug(slug: string): Promise<PublicModelDetailDto> {
  const data = await graphqlRequest<{ catalogModel: PublicModelDetailDto }, { slug: string }>({
    operationName: 'CatalogModelBySlug',
    query: CATALOG_MODEL_BY_SLUG_QUERY,
    variables: { slug },
  });
  return data.catalogModel;
}

export async function getCatalogFabrics(): Promise<PublicFabricDto[]> {
  const data = await graphqlRequest<{ catalogFabrics: PublicFabricDto[] }>({
    operationName: 'CatalogFabrics',
    query: CATALOG_FABRICS_QUERY,
  });
  return data.catalogFabrics;
}

export async function getCatalogSizes(): Promise<PublicSizeDto[]> {
  const data = await graphqlRequest<{ catalogSizes: PublicSizeDto[] }>({
    operationName: 'CatalogSizes',
    query: CATALOG_SIZES_QUERY,
  });
  return data.catalogSizes;
}

export async function getCatalogPrintSizes(): Promise<PublicPrintSizeDto[]> {
  const data = await graphqlRequest<{ catalogPrintSizes: PublicPrintSizeDto[] }>({
    operationName: 'CatalogPrintSizes',
    query: CATALOG_PRINT_SIZES_QUERY,
  });
  return data.catalogPrintSizes;
}

const CATALOG_PRICELIST_QUERY = `
  query CatalogPricelist {
    catalogPricelist {
      fabrics {
        fabricId
        slug
        name
        categoryName
        notes
        sizeChartRows {
          sizeCode
          dimensionsCm
        }
        cells {
          sizeCode
          printCode
          dimensionsCm
          retailPrice
          wholesale12Price
          isAvailable
        }
      }
      extras {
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
      unisexSizeCharts
      printWholesale12Plus
    }
  }
`;

export async function getCatalogPricelist(): Promise<PublicPricelistDto> {
  const data = await graphqlRequest<{ catalogPricelist: PublicPricelistDto }>({
    operationName: 'CatalogPricelist',
    query: CATALOG_PRICELIST_QUERY,
  });
  return data.catalogPricelist;
}

const MASTER_EXTRAS_QUERY = `
  query MasterExtras {
    masterExtras {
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
  }
`;

export async function getMasterExtras(): Promise<MasterExtraDto[]> {
  const data = await graphqlRequest<{ masterExtras: MasterExtraDto[] }>({
    operationName: 'MasterExtras',
    query: MASTER_EXTRAS_QUERY,
  });
  return data.masterExtras;
}

export async function getCatalogConfig(): Promise<PublicCatalogConfigDto> {
  const data = await graphqlRequest<{ catalogConfig: PublicCatalogConfigDto }>({
    operationName: 'CatalogConfig',
    query: CATALOG_CONFIG_QUERY,
  });
  return data.catalogConfig;
}

export async function getPaymentAccounts(): Promise<PublicPaymentAccountDto[]> {
  const data = await graphqlRequest<{ publicPaymentAccounts: PublicPaymentAccountDto[] }>({
    operationName: 'PublicPaymentAccounts',
    query: PUBLIC_PAYMENT_ACCOUNTS_QUERY,
  });
  return data.publicPaymentAccounts;
}
