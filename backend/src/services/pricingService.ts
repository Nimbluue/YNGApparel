import {
  calculateExtraLines,
  getPaymentSchemeLabel,
  MODEL_COLOR_MODE,
  PAYMENT_SCHEME,
  PRICELIST_PLAIN_PRINT_CODE,
  PRICELIST_WHOLESALE_MIN_QTY,
  pricelistCellKey,
  PRINT_POSITION,
  resolveMatrixUnitPrice,
  type MatrixExtraSpotInput,
  type PaymentScheme,
  type PricingPaymentSchemeOptionDto,
  type PricingQuoteItemBreakdownDto,
  type PricingQuotePrintBreakdownDto,
  type PricingQuoteRequestDto,
  type PricingQuoteResponseDto,
  type PricingQuoteSizeBreakdownDto,
  type PrintPosition,
  type Rupiah,
} from '@yng/shared';
import { AppError } from '../middleware/errorHandler.js';
import catalogModel, {
  type CatalogRepository,
  type PricingLookupIds,
  type PricingReferenceData,
  type SqlQueryExecutor,
} from '../models/catalogModel.js';

export interface PricingCalculationOptions {
  discountAmount?: Rupiah;
}

export interface PricingQuoteOptions extends PricingCalculationOptions {
  executor?: SqlQueryExecutor;
}

export interface InitialPaymentRequirement {
  paymentScheme: PaymentScheme;
  dpRequiredAmount: Rupiah;
  dpPercentSnapshot: number | null;
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function toRupiahInt(value: number): Rupiah {
  return Math.round(Number(value));
}

function collectPricingLookupIds(input: PricingQuoteRequestDto): PricingLookupIds {
  const modelIds = new Set<number>();
  const fabricIds = new Set<number>();
  const fabricColorIds = new Set<number>();
  const sizeIds = new Set<number>();
  const printSizeIds = new Set<number>();

  for (const item of input.items) {
    modelIds.add(item.modelId);
    fabricIds.add(item.fabricId);

    if (item.fabricColorId !== undefined && item.fabricColorId !== null) {
      fabricColorIds.add(item.fabricColorId);
    }

    for (const sizeEntry of item.sizes) {
      sizeIds.add(sizeEntry.sizeId);
    }

    for (const printEntry of item.prints ?? []) {
      printSizeIds.add(printEntry.printSizeId);
    }
  }

  return {
    modelIds: [...modelIds],
    fabricIds: [...fabricIds],
    fabricColorIds: [...fabricColorIds],
    sizeIds: [...sizeIds],
    printSizeIds: [...printSizeIds],
    includeExtras: (input.extras?.length ?? 0) > 0,
  };
}

/**
 * Satu-satunya sumber kebenaran rumus harga YNG Apparel (SPEC 6.1 & 6.2).
 * Seluruh nominal dihitung dengan integer rupiah dan bersifat murni agar mudah dipakai ulang & diuji.
 */
export function calculateQuoteFromReferenceData(
  input: PricingQuoteRequestDto,
  ref: PricingReferenceData,
  options: PricingCalculationOptions = {}
): PricingQuoteResponseDto {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new AppError('Minimal satu item konfigurasi harus dikirim untuk menghitung harga.', 400);
  }

  if (!Number.isInteger(ref.dpMinQty) || ref.dpMinQty < 1) {
    throw new AppError('Konfigurasi minimal kuantitas DP tidak valid.', 500);
  }
  if (!Number.isInteger(ref.dpPercent) || ref.dpPercent < 1 || ref.dpPercent > 99) {
    throw new AppError('Konfigurasi persentase DP tidak valid.', 500);
  }

  const itemBreakdowns: PricingQuoteItemBreakdownDto[] = [];
  let subtotalAmount: Rupiah = 0;
  let totalQty = 0;

  // Qty per bahan di seluruh pesanan: penentu tier grosir 12+ pada pricelist matrix.
  const fabricQtyById = new Map<number, number>();
  for (const rawItem of input.items) {
    let qty = 0;
    for (const rawSize of rawItem.sizes ?? []) {
      if (Number.isInteger(rawSize.qty) && rawSize.qty > 0) qty += rawSize.qty;
    }
    fabricQtyById.set(rawItem.fabricId, (fabricQtyById.get(rawItem.fabricId) ?? 0) + qty);
  }

  input.items.forEach((item, itemIndex) => {
    const label = `Item #${itemIndex + 1}`;
    const model = ref.modelsById.get(item.modelId);
    if (!model || !model.is_active) {
      throw new AppError(`${label}: model pakaian tidak ditemukan atau sedang nonaktif.`, 400);
    }

    const fabric = ref.fabricsById.get(item.fabricId);
    if (!fabric || !fabric.is_active) {
      throw new AppError(`${label}: bahan pakaian tidak ditemukan atau sedang nonaktif.`, 400);
    }

    if (!ref.compatibleModelFabrics.has(`${item.modelId}:${item.fabricId}`)) {
      throw new AppError(
        `${label}: bahan "${fabric.name}" tidak kompatibel dengan model "${model.name}".`,
        400
      );
    }

    // Validasi & resolusi warna berdasarkan mode warna model (FIXED | VARIANTS | FABRIC_PRESET)
    const colorMode = model.color_mode ?? MODEL_COLOR_MODE.FABRIC_PRESET;
    const allowCustomColor = model.allow_custom_color ?? false;
    const isCustomColor = item.isCustomColor === true;
    let resolvedColorId: number | null = null;
    let resolvedColorName: string;
    let resolvedColorHex: string | null = null;

    if (isCustomColor) {
      if (colorMode !== MODEL_COLOR_MODE.FABRIC_PRESET && !allowCustomColor) {
        throw new AppError(
          `${label}: model "${model.name}" tidak mengizinkan permintaan warna custom.`,
          400
        );
      }

      if (item.fabricColorId !== undefined && item.fabricColorId !== null) {
        throw new AppError(
          `${label}: warna custom tidak boleh menyertakan fabricColorId preset.`,
          400
        );
      }

      const trimmedColorName = typeof item.colorName === 'string' ? item.colorName.trim() : '';
      if (!trimmedColorName || trimmedColorName.length > 50) {
        throw new AppError(`${label}: nama warna custom wajib diisi (maksimal 50 karakter).`, 400);
      }

      let normalizedHex: string | null = null;
      if (item.colorHex !== undefined && item.colorHex !== null) {
        const trimmedHex = item.colorHex.trim();
        if (!HEX_COLOR_REGEX.test(trimmedHex)) {
          throw new AppError(`${label}: format kode warna hex harus #RRGGBB.`, 400);
        }
        normalizedHex = trimmedHex.toUpperCase();
      }

      resolvedColorId = null;
      resolvedColorName = trimmedColorName;
      resolvedColorHex = normalizedHex;
    } else if (colorMode === MODEL_COLOR_MODE.FIXED) {
      if (item.fabricColorId !== undefined && item.fabricColorId !== null) {
        throw new AppError(
          `${label}: model dengan warna tetap tidak menggunakan preset warna bahan (fabricColorId).`,
          400
        );
      }

      const canonicalName = model.default_color_name?.trim() || 'Sesuai Foto Model';
      const canonicalHex = model.default_color_hex?.trim().toUpperCase() || null;

      if (typeof item.colorName === 'string' && item.colorName.trim().length > 0) {
        if (item.colorName.trim().toLowerCase() !== canonicalName.toLowerCase()) {
          throw new AppError(
            `${label}: warna harus sesuai warna bawaan model "${canonicalName}".`,
            400
          );
        }
      }

      resolvedColorId = null;
      resolvedColorName = canonicalName;
      resolvedColorHex = canonicalHex;
    } else if (colorMode === MODEL_COLOR_MODE.VARIANTS) {
      if (item.fabricColorId !== undefined && item.fabricColorId !== null) {
        throw new AppError(
          `${label}: model dengan varian warna tersendiri tidak menggunakan fabricColorId bahan.`,
          400
        );
      }

      const requestedName = typeof item.colorName === 'string' ? item.colorName.trim() : '';
      if (!requestedName) {
        throw new AppError(`${label}: pilih salah satu varian warna model yang tersedia.`, 400);
      }

      const activeVariants = (ref.colorVariantsByModelId?.get(model.id) ?? []).filter(
        (variant) => variant.is_active
      );
      const matchedVariant = activeVariants.find(
        (variant) => variant.name.trim().toLowerCase() === requestedName.toLowerCase()
      );
      if (!matchedVariant) {
        throw new AppError(
          `${label}: varian warna "${requestedName}" tidak tersedia atau sedang nonaktif untuk model "${model.name}".`,
          400
        );
      }

      resolvedColorId = null;
      resolvedColorName = matchedVariant.name;
      resolvedColorHex = matchedVariant.hex_code.trim().toUpperCase();
    } else {
      // Mode FABRIC_PRESET (bawaan): memakai preset warna dari tabel fabric_colors
      if (
        (item.colorName !== undefined && item.colorName !== null) ||
        (item.colorHex !== undefined && item.colorHex !== null)
      ) {
        throw new AppError(
          `${label}: warna non-preset hanya diperbolehkan jika isCustomColor bernilai true.`,
          400
        );
      }

      if (item.fabricColorId === undefined || item.fabricColorId === null) {
        throw new AppError(
          `${label}: preset warna (fabricColorId) wajib dipilih jika bukan warna custom.`,
          400
        );
      }

      const preset = ref.fabricColorsById.get(item.fabricColorId);
      if (!preset || !preset.is_active || preset.fabric_id !== item.fabricId) {
        throw new AppError(
          `${label}: preset warna tidak valid, tidak aktif, atau bukan milik bahan yang dipilih.`,
          400
        );
      }

      resolvedColorId = Number(preset.id);
      resolvedColorName = preset.color_name;
      resolvedColorHex = preset.color_hex;
    }

    // Validasi & hitung titik sablon
    const printInputs = item.prints ?? [];
    const seenPositions = new Set<PrintPosition>();
    const printBreakdowns: PricingQuotePrintBreakdownDto[] = [];
    const matrixExtraSpots: MatrixExtraSpotInput[] = [];
    let printSpotsTotal: Rupiah = 0;

    // Pricelist matrix berlaku bila bahan memiliki sel harga; selain itu fallback ke rumus modular.
    const fabricMatrix = ref.pricelistByFabricId?.get(item.fabricId);
    const useMatrix = fabricMatrix !== undefined && fabricMatrix.size > 0;
    const fabricQty = fabricQtyById.get(item.fabricId) ?? 0;
    const isWholesaleQty = fabricQty >= PRICELIST_WHOLESALE_MIN_QTY;

    for (const [spotIndex, spot] of printInputs.entries()) {
      if (spot.printPosition !== PRINT_POSITION.OTHER) {
        if (seenPositions.has(spot.printPosition)) {
          throw new AppError(
            `${label}: setiap posisi sablon hanya boleh dipilih satu kali per item (kecuali Lainnya).`,
            400
          );
        }
        seenPositions.add(spot.printPosition);
      }

      const printSize = ref.printSizesById.get(spot.printSizeId);
      if (!printSize || !printSize.is_active) {
        throw new AppError(`${label}: ukuran sablon tidak ditemukan atau sedang nonaktif.`, 400);
      }

      const retailSpotPrice = toRupiahInt(printSize.price_per_spot);
      const wholesaleSpotPrice =
        printSize.wholesale_price_12_plus === null ||
        printSize.wholesale_price_12_plus === undefined
          ? null
          : toRupiahInt(printSize.wholesale_price_12_plus);
      const includedInMatrix = useMatrix && spotIndex === 0;
      const pricePerSpot = includedInMatrix
        ? 0
        : useMatrix && isWholesaleQty && wholesaleSpotPrice !== null
          ? wholesaleSpotPrice
          : retailSpotPrice;
      if (useMatrix && spotIndex > 0) {
        matrixExtraSpots.push({
          retailPrice: retailSpotPrice,
          wholesale12PlusPrice: wholesaleSpotPrice,
        });
      }
      printSpotsTotal += pricePerSpot;
      printBreakdowns.push({
        printSizeId: Number(printSize.id),
        printSizeCode: printSize.code,
        printSizeName: printSize.name,
        printPosition: spot.printPosition,
        pricePerSpot,
        ...(includedInMatrix ? { includedInMatrix: true } : {}),
      });
    }

    // Validasi & hitung harga per ukuran
    if (!Array.isArray(item.sizes) || item.sizes.length === 0) {
      throw new AppError(
        `${label}: minimal satu ukuran dengan jumlah lebih dari 0 harus dipilih.`,
        400
      );
    }

    const basePrice = useMatrix ? 0 : toRupiahInt(model.base_price);
    const fabricAdditionalPrice = useMatrix ? 0 : toRupiahInt(fabric.additional_price);
    const firstPrintCode = printBreakdowns[0]?.printSizeCode ?? PRICELIST_PLAIN_PRINT_CODE;
    const seenSizeIds = new Set<number>();
    const sizeBreakdowns: PricingQuoteSizeBreakdownDto[] = [];
    let itemQty = 0;
    let lineSubtotal: Rupiah = 0;

    for (const sizeEntry of item.sizes) {
      if (seenSizeIds.has(sizeEntry.sizeId)) {
        throw new AppError(`${label}: terdapat ukuran ganda dalam satu item.`, 400);
      }
      seenSizeIds.add(sizeEntry.sizeId);

      if (!Number.isInteger(sizeEntry.qty) || sizeEntry.qty <= 0) {
        throw new AppError(`${label}: kuantitas ukuran harus bilangan bulat lebih dari 0.`, 400);
      }

      const size = ref.sizesById.get(sizeEntry.sizeId);
      if (!size || !size.is_active) {
        throw new AppError(`${label}: ukuran pakaian tidak ditemukan atau sedang nonaktif.`, 400);
      }

      const extraCharge = toRupiahInt(size.extra_charge);
      let unitPrice: Rupiah;
      let sizeExtraCharge: Rupiah;
      let pricingTier: 'RETAIL' | 'WHOLESALE_12' | 'MODULAR' = 'MODULAR';

      if (useMatrix && fabricMatrix) {
        // Harga persis dari pricelist matrix (pakaian + sablon pertama); titik ke-2 dst. ditambah tarif sablon.
        const matrixResult = resolveMatrixUnitPrice({
          cell: fabricMatrix.get(pricelistCellKey(size.code, firstPrintCode)),
          fabricQty,
          extraSpots: matrixExtraSpots,
          sizeCode: size.code,
          printCode: firstPrintCode,
        });
        if (!matrixResult.ok) {
          throw new AppError(`${label}: ${matrixResult.reason}`, 400);
        }
        unitPrice = matrixResult.unitPrice;
        // base 0 + bahan 0 + extraCharge(sel matrix) + sablon tambahan = harga satuan (konsisten dengan snapshot order).
        sizeExtraCharge = matrixResult.cellPrice;
        pricingTier = matrixResult.tier;
      } else {
        sizeExtraCharge = extraCharge;
        unitPrice = basePrice + fabricAdditionalPrice + extraCharge + printSpotsTotal;
      }
      const lineTotal = sizeEntry.qty * unitPrice;

      itemQty += sizeEntry.qty;
      lineSubtotal += lineTotal;

      sizeBreakdowns.push({
        sizeId: Number(size.id),
        sizeCode: size.code,
        qty: sizeEntry.qty,
        extraCharge: sizeExtraCharge,
        unitPrice,
        lineTotal,
        pricingTier,
      });
    }

    subtotalAmount += lineSubtotal;
    totalQty += itemQty;

    itemBreakdowns.push({
      itemIndex,
      modelId: Number(model.id),
      modelSlug: model.slug,
      modelName: model.name,
      fabricId: Number(fabric.id),
      fabricCode: fabric.code,
      fabricName: fabric.name,
      isCustomColor,
      fabricColorId: resolvedColorId,
      colorName: resolvedColorName,
      colorHex: resolvedColorHex,
      basePrice,
      fabricAdditionalPrice,
      printSpotsTotal,
      itemQty,
      lineSubtotal,
      sizes: sizeBreakdowns,
      prints: printBreakdowns,
    });
  });

  const itemsSubtotalAmount = subtotalAmount;
  const extrasResult = calculateExtraLines(ref.extrasCatalog ?? [], input.extras);
  if (!extrasResult.ok) {
    throw new AppError(extrasResult.reason, 400);
  }
  subtotalAmount += extrasResult.total;

  const discountAmount = options.discountAmount ?? 0;
  if (!Number.isInteger(discountAmount) || discountAmount < 0 || discountAmount > subtotalAmount) {
    throw new AppError('Nominal diskon tidak valid atau melebihi subtotal pesanan.', 400);
  }

  const netSubtotal = subtotalAmount - discountAmount;
  const dpEligible = totalQty >= ref.dpMinQty;
  const dpAmount = Math.round((netSubtotal * ref.dpPercent) / 100);
  const settlementAmount = netSubtotal - dpAmount;

  const availablePaymentSchemes: PaymentScheme[] = dpEligible
    ? [PAYMENT_SCHEME.FULL, PAYMENT_SCHEME.DP]
    : [PAYMENT_SCHEME.FULL];

  const paymentSchemeOptions: PricingPaymentSchemeOptionDto[] = [
    {
      scheme: PAYMENT_SCHEME.FULL,
      label: getPaymentSchemeLabel(PAYMENT_SCHEME.FULL),
      available: true,
      initialAmount: netSubtotal,
      remainingAfterInitial: 0,
      reason: null,
    },
    {
      scheme: PAYMENT_SCHEME.DP,
      label: getPaymentSchemeLabel(PAYMENT_SCHEME.DP, ref.dpPercent),
      available: dpEligible,
      initialAmount: dpAmount,
      remainingAfterInitial: settlementAmount,
      reason: dpEligible
        ? null
        : `Minimal ${ref.dpMinQty} pcs untuk pembayaran DP ${ref.dpPercent}%.`,
    },
  ];

  return {
    items: itemBreakdowns,
    itemsSubtotalAmount,
    extras: extrasResult.lines,
    extrasTotalAmount: extrasResult.total,
    subtotalAmount,
    totalQty,
    dpEligible,
    dpMinQty: ref.dpMinQty,
    dpPercent: ref.dpPercent,
    dpAmount,
    settlementAmount,
    availablePaymentSchemes,
    paymentSchemeOptions,
  };
}

/**
 * Memvalidasi skema pembayaran yang dipilih terhadap gatekeeper DP dan menghitung kewajiban bayar awal.
 * Disiapkan untuk dipakai ulang di Tahap 3b (checkout) dan Tahap 5 (order manual / edit order).
 */
export function resolveInitialPaymentRequirement(
  quote: PricingQuoteResponseDto,
  paymentScheme: PaymentScheme,
  discountAmount?: Rupiah
): InitialPaymentRequirement {
  if (paymentScheme === PAYMENT_SCHEME.DP && !quote.dpEligible) {
    throw new AppError(
      `Total kuantitas (${quote.totalQty} pcs) belum memenuhi minimal DP (${quote.dpMinQty} pcs).`,
      400
    );
  }

  if (discountAmount !== undefined) {
    if (
      !Number.isInteger(discountAmount) ||
      discountAmount < 0 ||
      discountAmount > quote.subtotalAmount
    ) {
      throw new AppError('Nominal diskon tidak valid atau melebihi subtotal pesanan.', 400);
    }

    const netSubtotal = quote.subtotalAmount - discountAmount;
    if (paymentScheme === PAYMENT_SCHEME.DP) {
      return {
        paymentScheme: PAYMENT_SCHEME.DP,
        dpRequiredAmount: Math.round((netSubtotal * quote.dpPercent) / 100),
        dpPercentSnapshot: quote.dpPercent,
      };
    }

    return {
      paymentScheme: PAYMENT_SCHEME.FULL,
      dpRequiredAmount: netSubtotal,
      dpPercentSnapshot: null,
    };
  }

  const fullOption = quote.paymentSchemeOptions.find(
    (option) => option.scheme === PAYMENT_SCHEME.FULL
  );
  const netSubtotal = fullOption ? fullOption.initialAmount : quote.subtotalAmount;

  if (paymentScheme === PAYMENT_SCHEME.DP) {
    return {
      paymentScheme: PAYMENT_SCHEME.DP,
      dpRequiredAmount: quote.dpAmount,
      dpPercentSnapshot: quote.dpPercent,
    };
  }

  return {
    paymentScheme: PAYMENT_SCHEME.FULL,
    dpRequiredAmount: netSubtotal,
    dpPercentSnapshot: null,
  };
}

/**
 * Membuat service kalkulasi harga server-side yang membaca master katalog dan `app_settings` dari repository.
 */
export function createPricingService(deps: {
  catalogRepo: Pick<CatalogRepository, 'loadPricingReferenceData'>;
}) {
  const { catalogRepo } = deps;

  return {
    async calculateQuote(
      input: PricingQuoteRequestDto,
      options: PricingQuoteOptions = {}
    ): Promise<PricingQuoteResponseDto> {
      const lookup = collectPricingLookupIds(input);
      const refData = await catalogRepo.loadPricingReferenceData(lookup, options.executor);
      return calculateQuoteFromReferenceData(input, refData, {
        discountAmount: options.discountAmount,
      });
    },
  };
}

export type PricingService = ReturnType<typeof createPricingService>;

export const pricingService = createPricingService({ catalogRepo: catalogModel });

export default pricingService;
