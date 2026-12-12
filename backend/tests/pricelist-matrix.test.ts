import crypto from 'node:crypto';
import {
  buildPricelistCellMap,
  calculateExtraLines,
  MODEL_COLOR_MODE,
  PRINT_POSITION,
  USER_ROLE,
  type MasterExtraDto,
  type PricelistMatrixCellDto,
} from '@yng/shared';
import { describe, expect, it } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import type { PricingReferenceData } from '../src/models/catalogModel.js';
import type {
  FabricRow,
  GarmentModelRow,
  PrintSizeRow,
  SizeRow,
} from '../src/models/masterModel.js';
import type { TeamMemberRow, TeamRepository } from '../src/models/teamModel.js';
import { createAdminTeamService } from '../src/services/adminTeamService.js';
import { calculateQuoteFromReferenceData } from '../src/services/pricingService.js';
import type { AuthenticatedUser } from '../src/types/auth.js';
import {
  CANONICAL_FABRIC_SORT_ORDER,
  CANONICAL_PRINT_CODES,
  CANONICAL_SIZE_ORDER,
  CATEGORY_CANONICAL_FABRIC_SLUGS,
  buildCanonicalMatrixCells,
  computeSyncDeactivationTargets,
  loadCanonicalPricelist,
  resolveModelCategorySlug,
} from '../src/utils/pricelistSyncHelpers.js';

function buildRefFromCanonical() {
  const canonical = loadCanonicalPricelist();
  const normalizedCells = buildCanonicalMatrixCells(canonical);

  const fabricsById = new Map<number, FabricRow>();
  const fabricIdBySlug = new Map<string, number>();
  const cellsByFabricId = new Map<number, PricelistMatrixCellDto[]>();
  const modelsById = new Map<number, GarmentModelRow>();
  const compatibleModelFabrics = new Set<string>();

  modelsById.set(1, {
    id: 1,
    slug: 'yng-canonical-model',
    name: 'YNG Studio Garment',
    description: null,
    base_price: 50_000,
    weight_gram: 220,
    image_path: null,
    mockup_template: null,
    category_id: null,
    collection_id: null,
    color_mode: MODEL_COLOR_MODE.FIXED,
    default_color_name: 'Hitam',
    default_color_hex: '#111111',
    allow_custom_color: false,
    sort_order: 1,
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
  });

  canonical.garments.forEach((g, idx) => {
    const id = idx + 1;
    fabricIdBySlug.set(g.slug, id);
    fabricsById.set(id, {
      id,
      code: g.slug,
      name: g.name,
      description: null,
      gsm_weight: null,
      thickness_level: 3,
      comfort_level: 4,
      additional_price: 0,
      image_path: null,
      macro_image_path: null,
      sort_order: id,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    });
    compatibleModelFabrics.add(`1:${id}`);
  });

  // Bahan non-matrix untuk menguji fallback ke rumus modular eksisting.
  fabricsById.set(999, {
    id: 999,
    code: 'LEGACY_FALLBACK',
    name: 'Legacy Non-Matrix Fabric',
    description: null,
    gsm_weight: null,
    thickness_level: 3,
    comfort_level: 4,
    additional_price: 10_000,
    image_path: null,
    macro_image_path: null,
    sort_order: 999,
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
  });
  compatibleModelFabrics.add('1:999');

  for (const cell of normalizedCells) {
    const fid = fabricIdBySlug.get(cell.fabricSlug)!;
    const list = cellsByFabricId.get(fid) ?? [];
    list.push({
      sizeCode: cell.sizeCode,
      printCode: cell.printCode,
      dimensionsCm: cell.dimensionsCm,
      retailPrice: cell.retailPrice,
      wholesale12Price: cell.wholesale12Price,
      isAvailable: cell.isAvailable,
    });
    cellsByFabricId.set(fid, list);
  }

  const pricelistByFabricId = new Map<number, Map<string, PricelistMatrixCellDto>>();
  for (const [fid, cells] of cellsByFabricId) {
    pricelistByFabricId.set(fid, buildPricelistCellMap(cells));
  }

  const sizesById = new Map<number, SizeRow>();
  const sizeIdByCode = new Map<string, number>();
  CANONICAL_SIZE_ORDER.forEach((code, idx) => {
    const id = idx + 1;
    sizeIdByCode.set(code, id);
    sizesById.set(id, {
      id,
      code,
      sort_order: id,
      extra_charge: code === 'XXL' ? 5_000 : 0,
      is_active: true,
    });
  });

  const printSizesById = new Map<number, PrintSizeRow>();
  const printSizeIdByCode = new Map<string, number>();
  canonical.print_sizes.forEach((ps, idx) => {
    const id = idx + 1;
    printSizeIdByCode.set(ps.code, id);
    printSizesById.set(id, {
      id,
      code: ps.code,
      name: ps.name,
      dimensions_cm: ps.dimensions,
      width_cm: 10,
      height_cm: 10,
      price_per_spot: ps.retail_price,
      wholesale_price_12_plus: ps.wholesale_12_plus_price,
      sort_order: id,
      is_active: true,
    });
  });

  const extrasCatalog: MasterExtraDto[] = canonical.extras.map((ex, idx) => ({
    id: idx + 1,
    slug: ex.slug,
    name: ex.name,
    groupType: ex.group,
    unitPrice: ex.unit_price,
    minQty: ex.min_qty,
    unitLabel: ex.unit_label,
    dieCutSurchargePer100: ex.die_cut_surcharge_per_100 ?? null,
    notes: ex.notes ?? null,
    isActive: true,
    sortOrder: idx + 1,
  }));

  const ref: PricingReferenceData = {
    modelsById,
    fabricsById,
    compatibleModelFabrics,
    fabricColorsById: new Map(),
    sizesById,
    printSizesById,
    pricelistByFabricId,
    extrasCatalog,
    dpMinQty: 12,
    dpPercent: 70,
  };

  return { canonical, ref, fabricIdBySlug, sizeIdByCode, printSizeIdByCode, extrasCatalog };
}

describe('Batch 13 — Exact Pricelist Matrix, Extra Add-ons, & Multi-Superadmin', () => {
  const { canonical, ref, fabricIdBySlug, sizeIdByCode, printSizeIdByCode, extrasCatalog } =
    buildRefFromCanonical();

  it('memverifikasi integritas statistik yng_master_pricelist_canonical.json', () => {
    expect(canonical.garments).toHaveLength(17);
    expect(canonical.print_sizes).toHaveLength(8);
    expect(Object.keys(canonical.wholesale_12_plus)).toHaveLength(4);
    expect(canonical.extras).toHaveLength(7);
    expect(Object.keys(canonical.unisex_size_charts)).toHaveLength(3);

    const totalRows = canonical.garments.reduce((sum, g) => sum + g.rows.length, 0);
    expect(totalRows).toBe(137);

    let nonNullCells = 0;
    for (const g of canonical.garments) {
      for (const r of g.rows) {
        for (const v of Object.values(r.prices)) {
          if (v !== null) nonNullCells += 1;
        }
      }
    }
    expect(nonNullCells).toBe(1078);

    const tumbler = canonical.extras.find((e) => e.slug === 'tumbler-sublim-2-sisi');
    expect(tumbler?.unit_price).toBe(72_000);
  });

  function quoteSingle(
    fabricSlug: string,
    sizeCode: string,
    qty: number,
    printCodes: string[] = [],
    extras?: Array<{ slug: string; qty: number; dieCutEyes?: number }>
  ) {
    return calculateQuoteFromReferenceData(
      {
        items: [
          {
            modelId: 1,
            fabricId: fabricSlug === 'legacy' ? 999 : fabricIdBySlug.get(fabricSlug)!,
            sizes: [{ sizeId: sizeIdByCode.get(sizeCode)!, qty }],
            prints: printCodes.map((code, idx) => ({
              printSizeId: printSizeIdByCode.get(code)!,
              printPosition: idx === 0 ? PRINT_POSITION.FRONT_CENTER : PRINT_POSITION.BACK_CENTER,
            })),
          },
        ],
        ...(extras ? { extras } : {}),
      },
      ref
    );
  }

  it('menghitung harga persis matrix termasuk anomali PDF & tier grosir 12+ Pcs', () => {
    // Cotton Combed Pendek 30s
    expect(quoteSingle('cotton-combed-pdk-30s', 'M', 1).items[0]!.sizes[0]!.unitPrice).toBe(43_000);
    expect(quoteSingle('cotton-combed-pdk-30s', 'M', 1, ['A4']).items[0]!.sizes[0]!.unitPrice).toBe(
      73_000
    );
    expect(
      quoteSingle('cotton-combed-pdk-30s', 'XXL', 1, ['A4']).items[0]!.sizes[0]!.unitPrice
    ).toBe(78_000);
    expect(
      quoteSingle('cotton-combed-pdk-30s', 'M', 12, ['A4']).items[0]!.sizes[0]!.unitPrice
    ).toBe(65_000);

    // Cotton Combed Pendek 24s
    expect(quoteSingle('cotton-combed-pdk-24s', 'L', 1, ['A4']).items[0]!.sizes[0]!.unitPrice).toBe(
      79_000
    );
    expect(
      quoteSingle('cotton-combed-pdk-24s', 'L', 12, ['A4']).items[0]!.sizes[0]!.unitPrice
    ).toBe(70_000);

    // Hoodie Cotton Fleece Reg
    expect(quoteSingle('hoodie-cotton-fleece-reg', 'M', 1).items[0]!.sizes[0]!.unitPrice).toBe(
      109_000
    );
    expect(
      quoteSingle('hoodie-cotton-fleece-reg', 'M', 1, ['A7']).items[0]!.sizes[0]!.unitPrice
    ).toBe(118_000);
    expect(
      quoteSingle('hoodie-cotton-fleece-reg', 'XXL', 1, ['A2']).items[0]!.sizes[0]!.unitPrice
    ).toBe(165_000);
    expect(
      quoteSingle('hoodie-cotton-fleece-reg', 'M', 12, ['A4']).items[0]!.sizes[0]!.unitPrice
    ).toBe(119_000);

    // Polo Standard & Polo Premium Easy Care 8165 (NSA)
    expect(quoteSingle('polo-standard', 'S', 1, ['Logo']).items[0]!.sizes[0]!.unitPrice).toBe(
      65_000
    );
    expect(quoteSingle('polo-standard', 'XXL', 1).items[0]!.sizes[0]!.unitPrice).toBe(65_000);
    expect(
      quoteSingle('polo-premium-easy-care-8165-nsa', '3XL', 1, ['A2']).items[0]!.sizes[0]!.unitPrice
    ).toBe(179_000);

    // Raglan 3/4 Cotton Combed 20s
    expect(
      quoteSingle('raglan-3-4-cotton-combed-20s', 'XXL', 1).items[0]!.sizes[0]!.unitPrice
    ).toBe(78_000);
  });

  it('menghitung sablon multi-spot (titik ke-2 memakai tarif eceran vs grosir 12+)', () => {
    // 1 pcs 30s M + A4 (sel 73.000) + titik ke-2 Logo (eceran 4.500) = 77.500
    const retailMulti = quoteSingle('cotton-combed-pdk-30s', 'M', 1, ['A4', 'Logo']);
    expect(retailMulti.items[0]!.sizes[0]!.unitPrice).toBe(77_500);

    // 12 pcs 30s M + A4 (sel grosir 65.000) + titik ke-2 A7 (grosir 8.000) = 73.000
    const wholesaleMulti = quoteSingle('cotton-combed-pdk-30s', 'M', 12, ['A4', 'A7']);
    expect(wholesaleMulti.items[0]!.sizes[0]!.unitPrice).toBe(73_000);
  });

  it('menolak kombinasi ukuran/sablon yang tidak tersedia', () => {
    expect(() => quoteSingle('cotton-combed-kids-pendek-30s', '6', 1, ['A3'])).toThrow(AppError);
    expect(() => quoteSingle('cotton-combed-kids-pendek-30s', '6', 1, ['A3+'])).toThrow(AppError);
    expect(() => quoteSingle('cotton-combed-kids-pendek-30s', '6', 1, ['A2'])).toThrow(AppError);
    expect(() => quoteSingle('raglan-panjang-cotton-combed-20s', '2', 1)).toThrow(AppError);
    expect(() => quoteSingle('polo-shirt-wangky-cvc-24s', '1', 1)).toThrow(AppError);
  });

  it('memvalidasi min_qty Extra (Pouch Zipper min 300) & menghitung total dengan Extra', () => {
    const tooSmall = calculateExtraLines(extrasCatalog, [{ slug: 'pouch-zipper', qty: 299 }]);
    expect(tooSmall.ok).toBe(false);

    expect(() =>
      quoteSingle('cotton-combed-pdk-30s', 'M', 1, [], [{ slug: 'pouch-zipper', qty: 299 }])
    ).toThrow(AppError);

    const withExtras = quoteSingle(
      'cotton-combed-pdk-30s',
      'M',
      1,
      [],
      [
        { slug: 'pouch-zipper', qty: 300 },
        { slug: 'tumbler-sublim-2-sisi', qty: 1 },
        { slug: 'sticker-lembar-a3-plus', qty: 1, dieCutEyes: 150 },
      ]
    );
    // Item: 43.000 + Pouch (300*3.000 = 900.000) + Tumbler (72.000) + Sticker (20.000 + 2*20.000 = 60.000)
    expect(withExtras.itemsSubtotalAmount).toBe(43_000);
    expect(withExtras.extrasTotalAmount).toBe(1_032_000);
    expect(withExtras.subtotalAmount).toBe(1_075_000);
  });

  it('tetap fallback ke rumus modular untuk bahan di luar matrix', () => {
    // base 50.000 + fabric 10.000 + XXL extra 5.000 + A4 eceran 33.000 = 98.000
    const res = quoteSingle('legacy', 'XXL', 1, ['A4']);
    expect(res.items[0]!.sizes[0]!.unitPrice).toBe(98_000);
    expect(res.items[0]!.sizes[0]!.pricingTier).toBe('MODULAR');
  });

  it('menolak (400 LAST_SUPERADMIN_PROTECTED) penonaktifan maupun penurunan role SUPERADMIN aktif terakhir', async () => {
    const ownerUuid = '00000000-0000-4000-8000-000000000011';
    const ownerRow: TeamMemberRow = {
      id: 1,
      user_uuid: ownerUuid,
      full_name: 'Owner Tunggal',
      email: 'owner@yngapparel.web.id',
      whatsapp: null,
      role: USER_ROLE.SUPERADMIN,
      is_active: true,
      email_verified_at: new Date().toISOString(),
      invited_by_user_id: null,
      invited_by_email: null,
      invited_by_name: null,
      deactivated_at: null,
      last_login_at: null,
      created_at: new Date().toISOString(),
    };
    const teamRepo: TeamRepository = {
      listStaffMembers: async () => [ownerRow],
      findStaffByUuid: async (u) => (u === ownerUuid ? ownerRow : null),
      findUserByEmail: async () => null,
      createInvitedStaff: async () => ownerRow,
      setStaffActiveStatusAtomic: async () => ({ ok: false, reason: 'LAST_SUPERADMIN' }),
      changeStaffRoleAtomic: async () => ({ ok: false, reason: 'LAST_SUPERADMIN' }),
    };
    const service = createAdminTeamService({ teamRepo });
    const actor: AuthenticatedUser = {
      id: 99,
      userUuid: crypto.randomUUID(),
      fullName: 'Actor',
      email: 'actor@yngapparel.web.id',
      whatsapp: null,
      role: USER_ROLE.SUPERADMIN,
      tokenVersion: 1,
    };

    const deactivateErr = await service
      .setTeamMemberStatus({ actor, input: { userUuid: ownerUuid, isActive: false } })
      .catch((e: unknown) => e);
    expect(deactivateErr).toBeInstanceOf(AppError);
    expect((deactivateErr as AppError).status).toBe(400);
    expect((deactivateErr as AppError).code).toBe('LAST_SUPERADMIN_PROTECTED');

    const demoteErr = await service
      .changeMemberRole({ actor, input: { userUuid: ownerUuid, role: 'ADMIN' } })
      .catch((e: unknown) => e);
    expect(demoteErr).toBeInstanceOf(AppError);
    expect((demoteErr as AppError).status).toBe(400);
    expect((demoteErr as AppError).code).toBe('LAST_SUPERADMIN_PROTECTED');
  });

  it('Batch 13B: memetakan 17 bahan kanonik per kategori dan mendeteksi item legacy untuk soft-deactivate', () => {
    expect(CANONICAL_FABRIC_SORT_ORDER).toHaveLength(17);
    expect(new Set(CANONICAL_FABRIC_SORT_ORDER).size).toBe(17);
    expect(CATEGORY_CANONICAL_FABRIC_SLUGS['t-shirt']![0]).toBe('cotton-combed-pdk-30s');
    expect(CATEGORY_CANONICAL_FABRIC_SLUGS.hoodie![0]).toBe('hoodie-cotton-fleece-reg');
    expect(CATEGORY_CANONICAL_FABRIC_SLUGS['polo-shirt']![0]).toBe('polo-standard');

    expect(resolveModelCategorySlug({ categorySlug: 'polo-shirt' })).toBe('polo-shirt');
    expect(resolveModelCategorySlug({ categoryName: 'Kids', modelName: 'Kaos Anak' })).toBe('kids');
    expect(resolveModelCategorySlug({ modelName: 'Raglan 3/4 Basic' })).toBe('raglan');
    expect(resolveModelCategorySlug({ modelName: 'Crewneck Fleece' })).toBe('sweatshirt');
    expect(resolveModelCategorySlug({ modelName: 'Boxy Tee' })).toBe('t-shirt');

    const targets = computeSyncDeactivationTargets({
      existingPrintCodes: [...CANONICAL_PRINT_CODES, 'A2_UJI', 'LOGO'],
      existingSizeCodes: [...CANONICAL_SIZE_ORDER, '6XL', 'JUMBO'],
      existingFabrics: [
        { id: 1, slug: 'cotton-combed-pdk-30s', code: 'COTTON_COMBED_PDK_30S' },
        { id: 2, slug: null, code: 'CC30S' },
        { id: 3, slug: null, code: 'CC24S' },
        { id: 4, slug: null, code: 'BTERRY' },
        { id: 5, slug: null, code: 'CF280' },
        { id: 6, slug: null, code: 'PQCVC' },
      ],
    });
    expect(targets.printCodesToDeactivate).toEqual(['A2_UJI', 'LOGO']);
    expect(targets.sizeCodesToDeactivate).toEqual(['6XL', 'JUMBO']);
    expect(targets.legacyFabricIdsToDeactivate).toEqual([2, 3, 4, 5, 6]);
  });
});
