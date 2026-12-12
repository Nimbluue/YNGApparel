import {
  COLLECTION_STATUS,
  DEFAULT_HOMEPAGE_CONFIG,
  HOMEPAGE_CHAPTER_DISPLAY_MODES,
  HOMEPAGE_CONFIG_LIMITS,
  HOMEPAGE_SECTION_IDS,
  HOMEPAGE_STUDIO_SPOTLIGHT_DISPLAY_MODES,
  MASTER_EXTRA_GROUP,
  MAX_EXTRA_QTY,
  MODEL_COLOR_MODE,
  PAYMENT_METHOD,
  SHIPPING_CONFIG_LIMITS,
  normalizeHomepageSections,
  type AppSettingsResponseDto,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type CatalogImageFolder,
  type CatalogImageUploadDto,
  type CreateCatalogCategoryDto,
  type CreateCatalogCollectionDto,
  type CreateFabricColorDto,
  type CreateFabricDto,
  type CreateGarmentModelDto,
  type CreateModelColorVariantDto,
  type CreatePaymentAccountDto,
  type CreatePrintSizeDto,
  type CreateSizeDto,
  type FabricColorDto,
  type FabricDto,
  type GarmentModelDto,
  type HardDeleteMasterResultDto,
  type ModelColorVariantDto,
  type PaymentAccountDto,
  type PrintSizeDto,
  type ReorderCatalogEntitiesDto,
  type ReorderModelColorVariantsDto,
  type ReplaceCategoryCollectionsDto,
  type ReplaceModelFabricsDto,
  type SizeDto,
  type UpdateAppSettingsDto,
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
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { CATALOG_IMAGE_FOLDERS, CATALOG_IMAGE_PATH_REGEX } from '../config/constants.js';
import { AppError } from '../middleware/errorHandler.js';
import adminMasterService, { type AdminMasterService } from '../services/adminMasterService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { normalizeWhatsApp } from '../utils/phone.js';
import { sendCreated, sendSuccess } from '../utils/response.js';

const positiveIntParam = z
  .string()
  .regex(/^[1-9]\d*$/, 'Parameter ID harus berupa bilangan bulat positif.')
  .refine((val) => {
    const parsed = Number(val);
    return Number.isSafeInteger(parsed) && parsed > 0;
  }, 'Parameter ID tidak valid.');

export const idParamSchema = z
  .object({
    id: positiveIntParam,
  })
  .strict();

export const uuidParamSchema = z
  .object({
    id: z.string().uuid('Parameter ID harus berupa UUID yang valid.'),
  })
  .strict();

export const modelIdParamSchema = z
  .object({
    modelId: positiveIntParam,
  })
  .strict();

export const modelColorVariantParamsSchema = z
  .object({
    modelId: positiveIntParam,
    variantId: z.string().uuid('Parameter ID varian warna harus berupa UUID yang valid.'),
  })
  .strict();

export const fabricColorParamsSchema = z
  .object({
    id: positiveIntParam,
    colorId: positiveIntParam,
  })
  .strict();

export const listMasterQuerySchema = z
  .object({
    includeInactive: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const uploadImageBodySchema = z
  .object({
    folder: z.enum(CATALOG_IMAGE_FOLDERS).optional(),
  })
  .strict();

export const uploadImageQuerySchema = z
  .object({
    folder: z.enum(CATALOG_IMAGE_FOLDERS).optional(),
  })
  .strict();

function rupiahSchema(label: string) {
  return z
    .number({
      required_error: `${label} wajib diisi.`,
      invalid_type_error: `${label} harus berupa angka.`,
    })
    .int(`${label} harus berupa bilangan bulat rupiah.`)
    .min(0, `${label} tidak boleh negatif.`)
    .max(999_999_999_999, `${label} melebihi batas maksimum.`);
}

const sortOrderSchema = z
  .number({
    invalid_type_error: 'Urutan tampilan harus berupa angka.',
  })
  .int('Urutan tampilan harus bilangan bulat.')
  .min(0, 'Urutan tampilan tidak boleh negatif.')
  .max(100_000, 'Urutan tampilan terlalu besar.');

function catalogImagePathSchema(
  folder: 'models' | 'model-variants' | 'fabrics' | 'qris' | 'size-charts'
) {
  return z
    .string({
      invalid_type_error: 'Path gambar harus berupa teks.',
    })
    .trim()
    .max(500, 'Path gambar maksimal 500 karakter.')
    .refine(
      (val) => CATALOG_IMAGE_PATH_REGEX.test(val) && val.startsWith(`${folder}/`),
      `Path gambar tidak valid. Harus berformat ${folder}/<32-hex>.(jpg|png|webp).`
    );
}

const variantImagePathSchema = z
  .string({
    invalid_type_error: 'Path gambar varian harus berupa teks.',
  })
  .trim()
  .max(500, 'Path gambar maksimal 500 karakter.')
  .refine(
    (val) =>
      CATALOG_IMAGE_PATH_REGEX.test(val) &&
      (val.startsWith('model-variants/') || val.startsWith('models/')),
    'Path gambar varian tidak valid. Harus berformat model-variants/<32-hex>.(jpg|png|webp) atau models/<32-hex>.(jpg|png|webp).'
  );

const slugSchema = z
  .string({
    required_error: 'Slug model wajib diisi.',
    invalid_type_error: 'Slug model harus berupa teks.',
  })
  .trim()
  .min(2, 'Slug model minimal 2 karakter.')
  .max(120, 'Slug model maksimal 120 karakter.')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).'
  );

function upperCodeSchema(label: string, maxLen: number, minLen = 1) {
  return z
    .string({
      required_error: `${label} wajib diisi.`,
      invalid_type_error: `${label} harus berupa teks.`,
    })
    .trim()
    .min(minLen, `${label} minimal ${minLen} karakter.`)
    .max(maxLen, `${label} maksimal ${maxLen} karakter.`)
    .regex(/^[A-Za-z0-9_-]+$/, `${label} hanya boleh berisi huruf, angka, _ atau -.`)
    .transform((val) => val.toUpperCase());
}

const colorHexSchema = z
  .string({
    required_error: 'Kode warna hex wajib diisi.',
    invalid_type_error: 'Kode warna hex harus berupa teks.',
  })
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format kode warna hex harus #RRGGBB.')
  .transform((val) => val.toUpperCase());

function nonEmptyPatch<Output extends Record<string, unknown>, Input = Output>(
  schema: z.ZodType<Output, z.ZodTypeDef, Input>
) {
  return schema.refine(
    (obj) => Object.keys(obj).length > 0,
    'Minimal satu field harus diisi untuk pembaruan.'
  );
}

// ── Skema Zod Kategori & Koleksi ───────────────────────────────────────────
export const createCategoryBodySchema = z
  .object({
    name: z
      .string({
        required_error: 'Nama kategori wajib diisi.',
        invalid_type_error: 'Nama kategori harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama kategori minimal 2 karakter.')
      .max(120, 'Nama kategori maksimal 120 karakter.'),
    slug: slugSchema,
    description: z.string().trim().max(2000).nullable().optional(),
    sizeChartImagePath: catalogImagePathSchema('size-charts').nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCategoryBodySchema = nonEmptyPatch(createCategoryBodySchema.partial().strict());

export const createCollectionBodySchema = z
  .object({
    name: z
      .string({
        required_error: 'Nama koleksi wajib diisi.',
        invalid_type_error: 'Nama koleksi harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama koleksi minimal 2 karakter.')
      .max(120, 'Nama koleksi maksimal 120 karakter.'),
    slug: slugSchema,
    description: z.string().trim().max(2000).nullable().optional(),
    status: z
      .enum([COLLECTION_STATUS.ACTIVE, COLLECTION_STATUS.SOLD_OUT, COLLECTION_STATUS.ARCHIVED])
      .optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCollectionBodySchema = nonEmptyPatch(
  createCollectionBodySchema.partial().strict()
);

export const reorderCatalogEntitiesBodySchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().uuid('ID item reorder harus berupa UUID valid.'),
            sortOrder: sortOrderSchema,
          })
          .strict()
      )
      .min(1, 'Minimal satu item urutan wajib dikirim.')
      .max(200, 'Maksimal 200 item per permintaan reorder.'),
  })
  .strict();

export const replaceCategoryCollectionsBodySchema = z
  .object({
    collectionIds: z
      .array(z.string().uuid('ID koleksi harus berupa UUID yang valid.'))
      .max(200, 'Maksimal 200 koleksi per kategori.'),
  })
  .strict();

// ── Skema Zod Model Pakaian & Varian Warna ─────────────────────────────────
export const createModelColorVariantBodySchema = z
  .object({
    name: z
      .string({
        required_error: 'Nama varian warna wajib diisi.',
        invalid_type_error: 'Nama varian warna harus berupa teks.',
      })
      .trim()
      .min(1, 'Nama varian warna wajib diisi.')
      .max(50, 'Nama varian warna maksimal 50 karakter.'),
    hexCode: colorHexSchema,
    imagePath: variantImagePathSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateModelColorVariantBodySchema = nonEmptyPatch(
  createModelColorVariantBodySchema.partial().strict()
);

export const reorderModelColorVariantsBodySchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().uuid('ID varian warna harus berupa UUID valid.'),
            sortOrder: sortOrderSchema,
          })
          .strict()
      )
      .min(1, 'Minimal satu item urutan varian wajib dikirim.')
      .max(200, 'Maksimal 200 varian per permintaan reorder.'),
  })
  .strict();

const baseModelBodyShape = {
  slug: slugSchema,
  name: z
    .string({
      required_error: 'Nama model wajib diisi.',
      invalid_type_error: 'Nama model harus berupa teks.',
    })
    .trim()
    .min(2, 'Nama model minimal 2 karakter.')
    .max(150, 'Nama model maksimal 150 karakter.'),
  description: z.string().trim().max(2000).nullable().optional(),
  basePrice: rupiahSchema('Harga dasar model'),
  weightGram: z
    .number({
      invalid_type_error: 'Berat model harus berupa angka (gram).',
    })
    .int('Berat model harus bilangan bulat gram.')
    .min(
      SHIPPING_CONFIG_LIMITS.MIN_MODEL_WEIGHT_GRAM,
      `Berat model minimal ${SHIPPING_CONFIG_LIMITS.MIN_MODEL_WEIGHT_GRAM} gram.`
    )
    .max(
      SHIPPING_CONFIG_LIMITS.MAX_MODEL_WEIGHT_GRAM,
      `Berat model maksimal ${SHIPPING_CONFIG_LIMITS.MAX_MODEL_WEIGHT_GRAM} gram.`
    )
    .optional(),
  imagePath: catalogImagePathSchema('models').nullable().optional(),
  mockupTemplate: z.string().trim().min(1).max(100).nullable().optional(),
  categoryId: z.string().uuid('ID kategori tidak valid.').nullable().optional(),
  collectionId: z.string().uuid('ID koleksi tidak valid.').nullable().optional(),
  colorMode: z
    .enum([MODEL_COLOR_MODE.FIXED, MODEL_COLOR_MODE.VARIANTS, MODEL_COLOR_MODE.FABRIC_PRESET])
    .optional(),
  defaultColorName: z
    .string({ invalid_type_error: 'Nama warna bawaan harus berupa teks.' })
    .trim()
    .min(1, 'Nama warna bawaan tidak boleh kosong.')
    .max(50, 'Nama warna bawaan maksimal 50 karakter.')
    .nullable()
    .optional(),
  defaultColorHex: colorHexSchema.nullable().optional(),
  allowCustomColor: z.boolean().optional(),
  sortOrder: sortOrderSchema.optional(),
  isActive: z.boolean().optional(),
};

export const createModelBodySchema = z
  .object({
    ...baseModelBodyShape,
    colorVariants: z
      .array(createModelColorVariantBodySchema)
      .max(50, 'Maksimal 50 varian warna per model.')
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.colorVariants && data.colorVariants.length > 0) {
      const seen = new Set<string>();
      data.colorVariants.forEach((variant, idx) => {
        const key = variant.name.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['colorVariants', idx, 'name'],
            message: `Nama varian warna "${variant.name}" duplikat.`,
          });
        }
        seen.add(key);
      });
    }
  });

export const updateModelBodySchema = nonEmptyPatch(z.object(baseModelBodyShape).partial().strict());

export const replaceModelFabricsBodySchema = z
  .object({
    fabricIds: z
      .array(
        z
          .number({ invalid_type_error: 'ID bahan harus berupa angka.' })
          .int('ID bahan harus bilangan bulat.')
          .positive('ID bahan harus bilangan bulat positif.')
      )
      .max(100, 'Maksimal 100 bahan per model.'),
  })
  .strict();

// ── Skema Zod Bahan & Preset Warna ─────────────────────────────────────────
export const createFabricBodySchema = z
  .object({
    code: upperCodeSchema('Kode bahan', 50, 2),
    name: z
      .string({
        required_error: 'Nama bahan wajib diisi.',
        invalid_type_error: 'Nama bahan harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama bahan minimal 2 karakter.')
      .max(150, 'Nama bahan maksimal 150 karakter.'),
    description: z.string().trim().max(2000).nullable().optional(),
    gsmWeight: z.number().int().min(50).max(1000).nullable().optional(),
    thicknessLevel: z
      .number({ invalid_type_error: 'Tingkat ketebalan harus berupa angka.' })
      .int('Tingkat ketebalan harus bilangan bulat.')
      .min(1, 'Tingkat ketebalan minimal 1.')
      .max(5, 'Tingkat ketebalan maksimal 5.')
      .optional(),
    comfortLevel: z
      .number({ invalid_type_error: 'Tingkat kenyamanan harus berupa angka.' })
      .int('Tingkat kenyamanan harus bilangan bulat.')
      .min(1, 'Tingkat kenyamanan minimal 1.')
      .max(5, 'Tingkat kenyamanan maksimal 5.')
      .nullable()
      .optional(),
    additionalPrice: rupiahSchema('Tambahan harga bahan').optional(),
    imagePath: catalogImagePathSchema('fabrics').nullable().optional(),
    macroImagePath: catalogImagePathSchema('fabrics').nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateFabricBodySchema = nonEmptyPatch(createFabricBodySchema.partial().strict());

export const createFabricColorBodySchema = z
  .object({
    colorName: z
      .string({
        required_error: 'Nama warna wajib diisi.',
        invalid_type_error: 'Nama warna harus berupa teks.',
      })
      .trim()
      .min(1, 'Nama warna wajib diisi.')
      .max(50, 'Nama warna maksimal 50 karakter.'),
    colorHex: colorHexSchema,
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateFabricColorBodySchema = nonEmptyPatch(
  createFabricColorBodySchema.partial().strict()
);

// ── Skema Zod Ukuran ───────────────────────────────────────────────────────
export const createSizeBodySchema = z
  .object({
    code: upperCodeSchema('Kode ukuran', 10, 1),
    sortOrder: sortOrderSchema.optional(),
    extraCharge: rupiahSchema('Biaya tambahan ukuran').optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateSizeBodySchema = nonEmptyPatch(createSizeBodySchema.partial().strict());

// ── Skema Zod Ukuran Sablon ────────────────────────────────────────────────
export const createPrintSizeBodySchema = z
  .object({
    code: upperCodeSchema('Kode ukuran sablon', 20, 1),
    name: z
      .string({
        required_error: 'Nama ukuran sablon wajib diisi.',
        invalid_type_error: 'Nama ukuran sablon harus berupa teks.',
      })
      .trim()
      .min(1, 'Nama ukuran sablon wajib diisi.')
      .max(100, 'Nama ukuran sablon maksimal 100 karakter.'),
    dimensionsCm: z
      .string({
        required_error: 'Dimensi cm wajib diisi.',
        invalid_type_error: 'Dimensi cm harus berupa teks.',
      })
      .trim()
      .min(1, 'Dimensi cm wajib diisi.')
      .max(30, 'Dimensi cm maksimal 30 karakter.'),
    widthCm: z
      .number({
        required_error: 'Lebar sablon (cm) wajib diisi.',
        invalid_type_error: 'Lebar sablon (cm) harus berupa angka.',
      })
      .positive('Lebar sablon harus lebih dari 0.')
      .max(200, 'Lebar sablon maksimal 200 cm.'),
    heightCm: z
      .number({
        required_error: 'Tinggi sablon (cm) wajib diisi.',
        invalid_type_error: 'Tinggi sablon (cm) harus berupa angka.',
      })
      .positive('Tinggi sablon harus lebih dari 0.')
      .max(200, 'Tinggi sablon maksimal 200 cm.'),
    pricePerSpot: rupiahSchema('Harga per titik sablon'),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updatePrintSizeBodySchema = nonEmptyPatch(
  createPrintSizeBodySchema.partial().strict()
);

export const updatePrintWholesaleBodySchema = z
  .object({
    wholesalePrice12Plus: rupiahSchema('Tarif grosir 12+').nullable(),
  })
  .strict();

export const updatePricelistCellBodySchema = z
  .object({
    fabricId: z
      .number({ invalid_type_error: 'ID bahan harus berupa angka.' })
      .int('ID bahan harus bilangan bulat.')
      .positive('ID bahan harus lebih dari 0.'),
    sizeCode: z.string().trim().min(1, 'Kode ukuran wajib diisi.').max(16),
    printCode: z.string().trim().min(1, 'Kode sablon wajib diisi.').max(32),
    retailPrice: rupiahSchema('Harga eceran').nullable(),
    wholesale12Price: rupiahSchema('Harga grosir 12+').nullable(),
    isAvailable: z.boolean(),
  })
  .strict();

const extraFieldsShape = {
  name: z.string().trim().min(2, 'Nama Extra minimal 2 karakter.').max(160),
  groupType: z.enum([MASTER_EXTRA_GROUP.PACKAGING, MASTER_EXTRA_GROUP.MERCHANDISE]),
  unitPrice: rupiahSchema('Harga satuan Extra'),
  minQty: z.number().int().min(1).max(MAX_EXTRA_QTY),
  unitLabel: z.string().trim().min(1).max(64),
  dieCutSurchargePer100: rupiahSchema('Biaya tambahan die cut per 100 mata').nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(9999),
};

export const createMasterExtraBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug Extra hanya boleh huruf kecil, angka, dan tanda hubung.'
      ),
    ...extraFieldsShape,
  })
  .strict();

export const updateMasterExtraBodySchema = z.object(extraFieldsShape).strict();

// ── Skema Zod Rekening Pembayaran & QRIS ───────────────────────────────────
export const createPaymentAccountBodySchema = z
  .object({
    method: z.enum([PAYMENT_METHOD.QRIS, PAYMENT_METHOD.BANK_TRANSFER], {
      required_error: 'Metode pembayaran wajib diisi.',
      invalid_type_error: 'Metode pembayaran harus QRIS atau BANK_TRANSFER.',
    }),
    providerName: z
      .string({
        required_error: 'Nama penyedia/bank wajib diisi.',
        invalid_type_error: 'Nama penyedia/bank harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama penyedia/bank minimal 2 karakter.')
      .max(100, 'Nama penyedia/bank maksimal 100 karakter.'),
    accountNumber: z
      .string({ invalid_type_error: 'Nomor rekening harus berupa teks.' })
      .trim()
      .min(3, 'Nomor rekening minimal 3 karakter.')
      .max(100, 'Nomor rekening maksimal 100 karakter.')
      .nullable()
      .optional(),
    accountHolder: z
      .string({
        required_error: 'Nama pemilik rekening wajib diisi.',
        invalid_type_error: 'Nama pemilik rekening harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama pemilik rekening minimal 2 karakter.')
      .max(150, 'Nama pemilik rekening maksimal 150 karakter.'),
    qrImagePath: catalogImagePathSchema('qris').nullable().optional(),
    instructions: z.string().trim().max(2000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updatePaymentAccountBodySchema = nonEmptyPatch(
  createPaymentAccountBodySchema.partial().strict()
);

const slugItemSchema = z
  .string({ invalid_type_error: 'Slug harus berupa teks.' })
  .trim()
  .min(1, 'Slug tidak boleh kosong.')
  .max(
    HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN,
    `Slug maksimal ${HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN} karakter.`
  );

function buildSlugArraySchema(maxItems: number, label: string) {
  return z
    .array(slugItemSchema)
    .max(maxItems, `${label} maksimal ${maxItems} item.`)
    .transform((items) => {
      const seen = new Set<string>();
      const deduped: string[] = [];
      for (const item of items) {
        if (!seen.has(item)) {
          seen.add(item);
          deduped.push(item);
        }
      }
      return deduped;
    });
}

const coverModelSlugsSchema = z
  .record(
    z.string().trim().min(1).max(HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN),
    z.string().trim().max(HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN)
  )
  .transform((record) => {
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(record)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (value.length > 0) {
        clean[key] = value;
      }
    }
    return clean;
  });

const curationModeSchema = z.enum(['AUTO', 'MANUAL']);

const runwayCardLimitSchema = z
  .union([z.literal(4), z.literal(5), z.literal(6), z.literal(8), z.literal(12)])
  .transform((val) => (val === 5 ? (6 as const) : val));

const chapterDisplayItemSchema = z
  .object({
    displayMode: z.enum(HOMEPAGE_CHAPTER_DISPLAY_MODES),
    runwayLimit: runwayCardLimitSchema,
    curatedModelSlugs: buildSlugArraySchema(
      HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_MODELS,
      'Kurasi model per bab'
    ),
    curatedVariantIds: buildSlugArraySchema(
      HOMEPAGE_CONFIG_LIMITS.CHAPTER_CURATED_MAX_VARIANTS,
      'Kurasi varian warna per bab'
    ).optional(),
  })
  .strict()
  .transform((entry) => {
    const { curatedVariantIds, ...rest } = entry;
    return curatedVariantIds && curatedVariantIds.length > 0
      ? { ...rest, curatedVariantIds }
      : rest;
  });

const chapterDisplayConfigsSchema = z
  .record(
    z.string().trim().min(1).max(HOMEPAGE_CONFIG_LIMITS.SLUG_MAX_LEN),
    chapterDisplayItemSchema
  )
  .optional()
  .transform((record) => {
    if (!record) return undefined;
    const clean: Record<string, z.infer<typeof chapterDisplayItemSchema>> = {};
    for (const [key, value] of Object.entries(record)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = value;
    }
    return Object.keys(clean).length > 0 ? clean : undefined;
  });

export const homepageConfigBodySchema = z
  .object({
    sections: z
      .array(
        z
          .object({
            id: z.enum(HOMEPAGE_SECTION_IDS),
            enabled: z.boolean(),
          })
          .strict()
      )
      .min(1, 'Daftar seksi Beranda wajib diisi.')
      .max(HOMEPAGE_SECTION_IDS.length * 2)
      .transform((sections) => normalizeHomepageSections(sections)),
    hero: z
      .object({
        mode: curationModeSchema,
        eyebrowId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN,
            `Label eyebrow ID maksimal ${HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN} karakter.`
          ),
        eyebrowEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN,
            `Label eyebrow EN maksimal ${HOMEPAGE_CONFIG_LIMITS.EYEBROW_MAX_LEN} karakter.`
          ),
        headlineId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN,
            `Headline ID maksimal ${HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN} karakter.`
          ),
        headlineEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN,
            `Headline EN maksimal ${HOMEPAGE_CONFIG_LIMITS.HEADLINE_MAX_LEN} karakter.`
          ),
        collectionSlugs: buildSlugArraySchema(
          HOMEPAGE_CONFIG_LIMITS.HERO_MAX_COLLECTIONS,
          'Koleksi sorotan Hero'
        ),
        coverModelSlugs: coverModelSlugsSchema,
      })
      .strict(),
    categories: z
      .object({
        mode: curationModeSchema,
        categorySlugs: buildSlugArraySchema(
          HOMEPAGE_CONFIG_LIMITS.CATEGORIES_MAX_ITEMS,
          'Kategori unggulan Beranda'
        ),
        coverModelSlugs: coverModelSlugsSchema,
      })
      .strict(),
    collectionChapters: z
      .object({
        mode: curationModeSchema,
        collectionSlugs: buildSlugArraySchema(
          HOMEPAGE_CONFIG_LIMITS.CHAPTERS_MAX_COLLECTIONS,
          'Bab Koleksi Beranda'
        ),
        coverModelSlugs: coverModelSlugsSchema,
        chapterDisplayConfigs: chapterDisplayConfigsSchema,
      })
      .strict(),
    studioSpotlight: z
      .object({
        titleId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN,
            `Judul Pilihan Studio ID maksimal ${HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN} karakter.`
          ),
        titleEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN,
            `Judul Pilihan Studio EN maksimal ${HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_TITLE_MAX_LEN} karakter.`
          ),
        subtitleId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN,
            `Subjudul Pilihan Studio ID maksimal ${HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN} karakter.`
          ),
        subtitleEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN,
            `Subjudul Pilihan Studio EN maksimal ${HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_SUBTITLE_MAX_LEN} karakter.`
          ),
        displayMode: z.enum(HOMEPAGE_STUDIO_SPOTLIGHT_DISPLAY_MODES),
        cardLimit: runwayCardLimitSchema,
        curatedModelSlugs: buildSlugArraySchema(
          HOMEPAGE_CONFIG_LIMITS.STUDIO_SPOTLIGHT_MAX_MODELS,
          'Kurasi model Pilihan Studio'
        ),
      })
      .strict()
      .optional()
      .transform(
        (val) =>
          val ?? {
            ...DEFAULT_HOMEPAGE_CONFIG.studioSpotlight,
            curatedModelSlugs: [],
          }
      ),
    capsuleDrops: z
      .object({
        titleId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN,
            `Judul Capsule Drops ID maksimal ${HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN} karakter.`
          ),
        titleEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN,
            `Judul Capsule Drops EN maksimal ${HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN} karakter.`
          ),
      })
      .strict()
      .optional()
      .transform((val) => val ?? { titleId: '', titleEn: '' }),
    catalogCallout: z
      .object({
        titleId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN,
            `Judul pita katalog ID maksimal ${HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN} karakter.`
          ),
        titleEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN,
            `Judul pita katalog EN maksimal ${HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN} karakter.`
          ),
        subtitleId: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN,
            `Subjudul pita katalog ID maksimal ${HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN} karakter.`
          ),
        subtitleEn: z
          .string()
          .trim()
          .max(
            HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN,
            `Subjudul pita katalog EN maksimal ${HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN} karakter.`
          ),
      })
      .strict(),
  })
  .strict();

const shippingZoneRateBodySchema = z
  .object({
    provinceId: z
      .string({
        required_error: 'ID provinsi wajib diisi.',
        invalid_type_error: 'ID provinsi harus berupa teks.',
      })
      .trim()
      .min(1, 'ID provinsi tidak boleh kosong.')
      .max(20, 'ID provinsi maksimal 20 karakter.'),
    provinceName: z
      .string({
        required_error: 'Nama provinsi wajib diisi.',
        invalid_type_error: 'Nama provinsi harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama provinsi minimal 2 karakter.')
      .max(
        SHIPPING_CONFIG_LIMITS.PROVINCE_NAME_MAX_LEN,
        `Nama provinsi maksimal ${SHIPPING_CONFIG_LIMITS.PROVINCE_NAME_MAX_LEN} karakter.`
      ),
    regRatePerKg: z
      .number({ invalid_type_error: 'Tarif reguler per kg harus berupa angka.' })
      .int('Tarif reguler harus bilangan bulat rupiah.')
      .min(
        SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
        `Tarif reguler minimal Rp ${SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}.`
      )
      .max(
        SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG,
        `Tarif reguler maksimal Rp ${SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}.`
      ),
    expressRatePerKg: z
      .number({ invalid_type_error: 'Tarif express per kg harus berupa angka.' })
      .int('Tarif express harus bilangan bulat rupiah.')
      .min(
        SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
        `Tarif express minimal Rp ${SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}.`
      )
      .max(
        SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG,
        `Tarif express maksimal Rp ${SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}.`
      ),
    etdReg: z
      .string({ invalid_type_error: 'Estimasi reguler harus berupa teks.' })
      .trim()
      .min(1, 'Estimasi waktu reguler wajib diisi.')
      .max(SHIPPING_CONFIG_LIMITS.ETD_MAX_LEN),
    etdExpress: z
      .string({ invalid_type_error: 'Estimasi express harus berupa teks.' })
      .trim()
      .min(1, 'Estimasi waktu express wajib diisi.')
      .max(SHIPPING_CONFIG_LIMITS.ETD_MAX_LEN),
  })
  .strict()
  .superRefine((zone, ctx) => {
    if (zone.expressRatePerKg < zone.regRatePerKg) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expressRatePerKg'],
        message: 'Tarif express tidak boleh lebih murah daripada tarif reguler.',
      });
    }
  });

export const shippingConfigBodySchema = z
  .object({
    originLabel: z
      .string({ invalid_type_error: 'Label kota asal harus berupa teks.' })
      .trim()
      .min(2, 'Label kota asal minimal 2 karakter.')
      .max(SHIPPING_CONFIG_LIMITS.ORIGIN_LABEL_MAX_LEN),
    originCityId: z
      .string({ invalid_type_error: 'ID kota asal harus berupa teks.' })
      .trim()
      .max(SHIPPING_CONFIG_LIMITS.ORIGIN_CITY_ID_MAX_LEN)
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    packagingWeightGram: z
      .number({ invalid_type_error: 'Berat kemasan harus berupa angka.' })
      .int('Berat kemasan harus bilangan bulat gram.')
      .min(SHIPPING_CONFIG_LIMITS.MIN_PACKAGING_WEIGHT_GRAM)
      .max(
        SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM,
        `Berat kemasan maksimal ${SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM} gram.`
      ),
    enablePickup: z.boolean(),
    pickupAddress: z
      .string({ invalid_type_error: 'Alamat workshop pickup harus berupa teks.' })
      .trim()
      .max(SHIPPING_CONFIG_LIMITS.PICKUP_ADDRESS_MAX_LEN),
    pickupHours: z
      .string({ invalid_type_error: 'Jam operasional pickup harus berupa teks.' })
      .trim()
      .max(SHIPPING_CONFIG_LIMITS.PICKUP_HOURS_MAX_LEN),
    defaultRatePerKg: z
      .number({ invalid_type_error: 'Tarif default per kg harus berupa angka.' })
      .int('Tarif default harus bilangan bulat rupiah.')
      .min(
        SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG,
        `Tarif default minimal Rp ${SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}.`
      )
      .max(
        SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG,
        `Tarif default maksimal Rp ${SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}.`
      ),
    zoneRates: z
      .array(shippingZoneRateBodySchema)
      .min(1, 'Minimal satu tarif zona provinsi wajib tersedia.')
      .max(SHIPPING_CONFIG_LIMITS.MAX_ZONE_RATES),
  })
  .strict()
  .superRefine((cfg, ctx) => {
    if (cfg.enablePickup && cfg.pickupAddress.length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pickupAddress'],
        message: 'Alamat pickup wajib diisi minimal 5 karakter saat Self-Pickup aktif.',
      });
    }
    if (cfg.enablePickup && cfg.pickupHours.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pickupHours'],
        message: 'Jam operasional pickup wajib diisi saat Self-Pickup aktif.',
      });
    }
    const seenProvinces = new Set<string>();
    cfg.zoneRates.forEach((zone, idx) => {
      const key = zone.provinceId.toLowerCase();
      if (seenProvinces.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['zoneRates', idx, 'provinceId'],
          message: `ID provinsi "${zone.provinceId}" duplikat pada daftar tarif zona.`,
        });
      }
      seenProvinces.add(key);
    });
  });

// ── Skema Zod 12 Kunci Resmi Pengaturan Aplikasi + Konfigurasi Beranda ─────
export const updateSettingsBodySchema = nonEmptyPatch(
  z
    .object({
      store_name: z.string().trim().min(1).max(100).optional(),
      admin_whatsapp: z
        .string()
        .trim()
        .min(1, 'Nomor WhatsApp admin tidak boleh kosong.')
        .transform((val, ctx) => {
          const normalized = normalizeWhatsApp(val);
          if (!normalized) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Format admin_whatsapp tidak valid. Gunakan awalan 08 atau 62 (9–17 digit).',
            });
            return z.NEVER;
          }
          return normalized;
        })
        .optional(),
      dp_percent: z.number().int().min(1).max(99).optional(),
      dp_min_qty: z.number().int().min(1).max(10_000).optional(),
      initial_payment_due_hours: z.number().int().min(1).max(720).optional(),
      auto_complete_days: z.number().int().min(1).max(90).optional(),
      dpi_ok_min: z.number().int().min(50).max(1200).optional(),
      dpi_warn_min: z.number().int().min(10).max(1200).optional(),
      max_design_file_mb: z.number().int().min(1).max(50).optional(),
      signed_url_expiry_seconds: z.number().int().min(60).max(86_400).optional(),
      temp_upload_ttl_hours: z.number().int().min(1).max(168).optional(),
      production_estimate_text: z.string().trim().min(1).max(200).optional(),
      homepageConfig: homepageConfigBodySchema.optional(),
      shippingConfig: shippingConfigBodySchema.optional(),
    })
    .strict()
);

export interface AdminMasterController {
  uploadImage: RequestHandler;
  listCategories: RequestHandler;
  createCategory: RequestHandler;
  updateCategory: RequestHandler;
  deactivateCategory: RequestHandler;
  hardDeleteCategory: RequestHandler;
  replaceCategoryCollections: RequestHandler;
  reorderCategories: RequestHandler;
  listCollections: RequestHandler;
  createCollection: RequestHandler;
  updateCollection: RequestHandler;
  deactivateCollection: RequestHandler;
  hardDeleteCollection: RequestHandler;
  reorderCollections: RequestHandler;
  listModels: RequestHandler;
  createModel: RequestHandler;
  updateModel: RequestHandler;
  deactivateModel: RequestHandler;
  hardDeleteModel: RequestHandler;
  replaceModelFabrics: RequestHandler;
  listModelColorVariants: RequestHandler;
  createModelColorVariant: RequestHandler;
  updateModelColorVariant: RequestHandler;
  deleteModelColorVariant: RequestHandler;
  reorderModelColorVariants: RequestHandler;
  listFabrics: RequestHandler;
  createFabric: RequestHandler;
  updateFabric: RequestHandler;
  deactivateFabric: RequestHandler;
  hardDeleteFabric: RequestHandler;
  listFabricColors: RequestHandler;
  createFabricColor: RequestHandler;
  updateFabricColor: RequestHandler;
  deactivateFabricColor: RequestHandler;
  hardDeleteFabricColor: RequestHandler;
  listSizes: RequestHandler;
  createSize: RequestHandler;
  updateSize: RequestHandler;
  deactivateSize: RequestHandler;
  hardDeleteSize: RequestHandler;
  listPrintSizes: RequestHandler;
  createPrintSize: RequestHandler;
  updatePrintSize: RequestHandler;
  deactivatePrintSize: RequestHandler;
  hardDeletePrintSize: RequestHandler;
  listPaymentAccounts: RequestHandler;
  createPaymentAccount: RequestHandler;
  updatePaymentAccount: RequestHandler;
  deactivatePaymentAccount: RequestHandler;
  getSettings: RequestHandler;
  updateSettings: RequestHandler;
}

/**
 * Membuat controller master data admin, upload gambar bucket `catalog`, dan pengaturan aplikasi.
 */
export function createAdminMasterController(
  service: AdminMasterService = adminMasterService
): AdminMasterController {
  return {
    uploadImage: asyncHandler(async (req, res) => {
      const bodyFolder = (req.body as { folder?: CatalogImageFolder } | undefined)?.folder;
      const queryFolder = (req.query as { folder?: CatalogImageFolder } | undefined)?.folder;

      if (bodyFolder && queryFolder && bodyFolder !== queryFolder) {
        throw new AppError('Folder pada query dan body tidak cocok.', 400);
      }

      const folder = bodyFolder ?? queryFolder;
      if (!folder) {
        throw new AppError(
          'Folder tujuan unggahan wajib diisi (models, model-variants, fabrics, qris, logs, ready, size-charts).',
          400
        );
      }

      if (!req.file || !req.file.buffer) {
        throw new AppError('File gambar pada field "image" wajib diunggah.', 400);
      }

      const uploaded = await service.uploadCatalogImage(req.file.buffer, folder);
      return sendCreated<CatalogImageUploadDto>(res, {
        message: 'Gambar berhasil diunggah ke bucket catalog.',
        data: uploaded,
      });
    }),

    listCategories: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listCategories(includeInactive);
      return sendSuccess<CatalogCategoryDto[]>(res, {
        message: 'Daftar kategori pakaian berhasil dimuat.',
        data,
      });
    }),

    createCategory: asyncHandler(async (req, res) => {
      const body = req.body as CreateCatalogCategoryDto;
      const created = await service.createCategory(body);
      return sendCreated<CatalogCategoryDto>(res, {
        message: 'Kategori pakaian berhasil dibuat.',
        data: created,
      });
    }),

    updateCategory: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const body = req.body as UpdateCatalogCategoryDto;
      const updated = await service.updateCategory(id, body);
      return sendSuccess<CatalogCategoryDto>(res, {
        message: 'Kategori pakaian berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateCategory: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const deactivated = await service.deactivateCategory(id);
      return sendSuccess<CatalogCategoryDto>(res, {
        message: 'Kategori pakaian berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteCategory: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const deleted = await service.hardDeleteCategory(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Kategori pakaian berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    reorderCategories: asyncHandler(async (req, res) => {
      const body = req.body as ReorderCatalogEntitiesDto;
      const data = await service.reorderCategories(body.items);
      return sendSuccess<CatalogCategoryDto[]>(res, {
        message: 'Urutan kategori pakaian berhasil diperbarui.',
        data,
      });
    }),

    replaceCategoryCollections: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const body = req.body as ReplaceCategoryCollectionsDto;
      const updated = await service.replaceCategoryCollections(id, body.collectionIds);
      return sendSuccess<CatalogCategoryDto>(res, {
        message: 'Pemetaan koleksi untuk kategori berhasil diperbarui.',
        data: updated,
      });
    }),

    listCollections: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listCollections(includeInactive);
      return sendSuccess<CatalogCollectionDto[]>(res, {
        message: 'Daftar koleksi berhasil dimuat.',
        data,
      });
    }),

    createCollection: asyncHandler(async (req, res) => {
      const body = req.body as CreateCatalogCollectionDto;
      const created = await service.createCollection(body);
      return sendCreated<CatalogCollectionDto>(res, {
        message: 'Koleksi berhasil dibuat.',
        data: created,
      });
    }),

    updateCollection: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const body = req.body as UpdateCatalogCollectionDto;
      const updated = await service.updateCollection(id, body);
      return sendSuccess<CatalogCollectionDto>(res, {
        message: 'Koleksi berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateCollection: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const deactivated = await service.deactivateCollection(id);
      return sendSuccess<CatalogCollectionDto>(res, {
        message: 'Koleksi berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteCollection: asyncHandler(async (req, res) => {
      const id = String(req.params.id ?? '');
      const deleted = await service.hardDeleteCollection(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Koleksi berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    reorderCollections: asyncHandler(async (req, res) => {
      const body = req.body as ReorderCatalogEntitiesDto;
      const data = await service.reorderCollections(body.items);
      return sendSuccess<CatalogCollectionDto[]>(res, {
        message: 'Urutan koleksi berhasil diperbarui.',
        data,
      });
    }),

    listModels: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listModels(includeInactive);
      return sendSuccess<GarmentModelDto[]>(res, {
        message: 'Daftar model pakaian berhasil dimuat.',
        data,
      });
    }),

    createModel: asyncHandler(async (req, res) => {
      const body = req.body as CreateGarmentModelDto;
      const created = await service.createModel(body);
      return sendCreated<GarmentModelDto>(res, {
        message: 'Model pakaian berhasil dibuat.',
        data: created,
      });
    }),

    updateModel: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as UpdateGarmentModelDto;
      const updated = await service.updateModel(id, body);
      return sendSuccess<GarmentModelDto>(res, {
        message: 'Model pakaian berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateModel: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deactivated = await service.deactivateModel(id);
      return sendSuccess<GarmentModelDto>(res, {
        message: 'Model pakaian berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteModel: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deleted = await service.hardDeleteModel(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Model pakaian berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    replaceModelFabrics: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as ReplaceModelFabricsDto;
      const updated = await service.replaceModelFabrics(id, body.fabricIds);
      return sendSuccess<GarmentModelDto>(res, {
        message: 'Daftar bahan yang kompatibel untuk model berhasil diperbarui.',
        data: updated,
      });
    }),

    listModelColorVariants: asyncHandler(async (req, res) => {
      const modelId = Number(req.params.modelId);
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listModelColorVariants(modelId, includeInactive);
      return sendSuccess<ModelColorVariantDto[]>(res, {
        message: 'Daftar varian warna model berhasil dimuat.',
        data,
      });
    }),

    createModelColorVariant: asyncHandler(async (req, res) => {
      const modelId = Number(req.params.modelId);
      const body = req.body as CreateModelColorVariantDto;
      const created = await service.createModelColorVariant(modelId, body);
      return sendCreated<ModelColorVariantDto>(res, {
        message: 'Varian warna model berhasil dibuat.',
        data: created,
      });
    }),

    updateModelColorVariant: asyncHandler(async (req, res) => {
      const modelId = Number(req.params.modelId);
      const variantId = String(req.params.variantId ?? '');
      const body = req.body as UpdateModelColorVariantDto;
      const updated = await service.updateModelColorVariant(modelId, variantId, body);
      return sendSuccess<ModelColorVariantDto>(res, {
        message: 'Varian warna model berhasil diperbarui.',
        data: updated,
      });
    }),

    deleteModelColorVariant: asyncHandler(async (req, res) => {
      const modelId = Number(req.params.modelId);
      const variantId = String(req.params.variantId ?? '');
      const deleted = await service.deleteModelColorVariant(modelId, variantId);
      return sendSuccess<ModelColorVariantDto>(res, {
        message: 'Varian warna model berhasil dihapus.',
        data: deleted,
      });
    }),

    reorderModelColorVariants: asyncHandler(async (req, res) => {
      const modelId = Number(req.params.modelId);
      const body = req.body as ReorderModelColorVariantsDto;
      const data = await service.reorderModelColorVariants(modelId, body.items);
      return sendSuccess<ModelColorVariantDto[]>(res, {
        message: 'Urutan varian warna model berhasil diperbarui.',
        data,
      });
    }),

    listFabrics: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listFabrics(includeInactive);
      return sendSuccess<FabricDto[]>(res, {
        message: 'Daftar bahan berhasil dimuat.',
        data,
      });
    }),

    createFabric: asyncHandler(async (req, res) => {
      const body = req.body as CreateFabricDto;
      const created = await service.createFabric(body);
      return sendCreated<FabricDto>(res, {
        message: 'Bahan pakaian berhasil dibuat.',
        data: created,
      });
    }),

    updateFabric: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as UpdateFabricDto;
      const updated = await service.updateFabric(id, body);
      return sendSuccess<FabricDto>(res, {
        message: 'Bahan pakaian berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateFabric: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deactivated = await service.deactivateFabric(id);
      return sendSuccess<FabricDto>(res, {
        message: 'Bahan pakaian berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteFabric: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deleted = await service.hardDeleteFabric(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Bahan pakaian berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    listFabricColors: asyncHandler(async (req, res) => {
      const fabricId = Number(req.params.id);
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listFabricColors(fabricId, includeInactive);
      return sendSuccess<FabricColorDto[]>(res, {
        message: 'Daftar preset warna bahan berhasil dimuat.',
        data,
      });
    }),

    createFabricColor: asyncHandler(async (req, res) => {
      const fabricId = Number(req.params.id);
      const body = req.body as CreateFabricColorDto;
      const created = await service.createFabricColor(fabricId, body);
      return sendCreated<FabricColorDto>(res, {
        message: 'Preset warna bahan berhasil dibuat.',
        data: created,
      });
    }),

    updateFabricColor: asyncHandler(async (req, res) => {
      const fabricId = Number(req.params.id);
      const colorId = Number(req.params.colorId);
      const body = req.body as UpdateFabricColorDto;
      const updated = await service.updateFabricColor(fabricId, colorId, body);
      return sendSuccess<FabricColorDto>(res, {
        message: 'Preset warna bahan berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateFabricColor: asyncHandler(async (req, res) => {
      const fabricId = Number(req.params.id);
      const colorId = Number(req.params.colorId);
      const deactivated = await service.deactivateFabricColor(fabricId, colorId);
      return sendSuccess<FabricColorDto>(res, {
        message: 'Preset warna bahan berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteFabricColor: asyncHandler(async (req, res) => {
      const fabricId = Number(req.params.id);
      const colorId = Number(req.params.colorId);
      const deleted = await service.hardDeleteFabricColor(fabricId, colorId);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Preset warna bahan berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    listSizes: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listSizes(includeInactive);
      return sendSuccess<SizeDto[]>(res, {
        message: 'Daftar ukuran berhasil dimuat.',
        data,
      });
    }),

    createSize: asyncHandler(async (req, res) => {
      const body = req.body as CreateSizeDto;
      const created = await service.createSize(body);
      return sendCreated<SizeDto>(res, {
        message: 'Ukuran berhasil dibuat.',
        data: created,
      });
    }),

    updateSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as UpdateSizeDto;
      const updated = await service.updateSize(id, body);
      return sendSuccess<SizeDto>(res, {
        message: 'Ukuran berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivateSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deactivated = await service.deactivateSize(id);
      return sendSuccess<SizeDto>(res, {
        message: 'Ukuran berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeleteSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deleted = await service.hardDeleteSize(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Ukuran berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    listPrintSizes: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listPrintSizes(includeInactive);
      return sendSuccess<PrintSizeDto[]>(res, {
        message: 'Daftar ukuran sablon berhasil dimuat.',
        data,
      });
    }),

    createPrintSize: asyncHandler(async (req, res) => {
      const body = req.body as CreatePrintSizeDto;
      const created = await service.createPrintSize(body);
      return sendCreated<PrintSizeDto>(res, {
        message: 'Ukuran sablon berhasil dibuat.',
        data: created,
      });
    }),

    updatePrintSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as UpdatePrintSizeDto;
      const updated = await service.updatePrintSize(id, body);
      return sendSuccess<PrintSizeDto>(res, {
        message: 'Ukuran sablon berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivatePrintSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deactivated = await service.deactivatePrintSize(id);
      return sendSuccess<PrintSizeDto>(res, {
        message: 'Ukuran sablon berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    hardDeletePrintSize: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deleted = await service.hardDeletePrintSize(id);
      return sendSuccess<HardDeleteMasterResultDto>(res, {
        message: 'Ukuran sablon berhasil dihapus permanen.',
        data: deleted,
      });
    }),

    listPaymentAccounts: asyncHandler(async (req, res) => {
      const includeInactive = req.query.includeInactive === 'true';
      const data = await service.listPaymentAccounts(includeInactive);
      return sendSuccess<PaymentAccountDto[]>(res, {
        message: 'Daftar rekening pembayaran berhasil dimuat.',
        data,
      });
    }),

    createPaymentAccount: asyncHandler(async (req, res) => {
      const body = req.body as CreatePaymentAccountDto;
      const created = await service.createPaymentAccount(body);
      return sendCreated<PaymentAccountDto>(res, {
        message: 'Rekening pembayaran berhasil dibuat.',
        data: created,
      });
    }),

    updatePaymentAccount: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const body = req.body as UpdatePaymentAccountDto;
      const updated = await service.updatePaymentAccount(id, body);
      return sendSuccess<PaymentAccountDto>(res, {
        message: 'Rekening pembayaran berhasil diperbarui.',
        data: updated,
      });
    }),

    deactivatePaymentAccount: asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const deactivated = await service.deactivatePaymentAccount(id);
      return sendSuccess<PaymentAccountDto>(res, {
        message: 'Rekening pembayaran berhasil dinonaktifkan.',
        data: deactivated,
      });
    }),

    getSettings: asyncHandler(async (_req, res) => {
      const data = await service.getSettings();
      return sendSuccess<AppSettingsResponseDto>(res, {
        message: 'Pengaturan aplikasi berhasil dimuat.',
        data,
      });
    }),

    updateSettings: asyncHandler(async (req, res) => {
      const body = req.body as UpdateAppSettingsDto;
      const updated = await service.updateSettings(body);
      return sendSuccess<AppSettingsResponseDto>(res, {
        message: 'Pengaturan aplikasi berhasil diperbarui.',
        data: updated,
      });
    }),
  };
}

export const adminMasterController = createAdminMasterController();
export default adminMasterController;
