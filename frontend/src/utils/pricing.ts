import {
  PAYMENT_SCHEME,
  PRICELIST_PLAIN_PRINT_CODE,
  PRICELIST_WHOLESALE_MIN_QTY,
  buildPricelistCellMap,
  getPaymentSchemeLabel,
  pricelistCellKey,
  resolveMatrixUnitPrice,
  type FabricPricelistDto,
  type MatrixExtraSpotInput,
  type PaymentScheme,
  type PublicCatalogConfigDto,
  type PublicFabricDto,
  type PublicGarmentModelDto,
  type PublicPrintSizeDto,
  type PublicSizeDto,
  type Rupiah,
} from '@yng/shared';

export interface LocalSizeQuantity {
  size: PublicSizeDto;
  qty: number;
}

export interface LocalSizeBreakdown {
  sizeId: number;
  sizeCode: string;
  qty: number;
  extraCharge: Rupiah;
  unitPrice: Rupiah;
  lineTotal: Rupiah;
  pricingTier?: 'RETAIL' | 'WHOLESALE_12' | 'MODULAR';
}

export interface LocalPricingEstimate {
  basePrice: Rupiah;
  fabricAdditionalPrice: Rupiah;
  printSpotsTotal: Rupiah;
  totalQty: number;
  subtotalAmount: Rupiah;
  dpEligible: boolean;
  dpMinQty: number;
  dpPercent: number;
  dpAmount: Rupiah;
  settlementAmount: Rupiah;
  fullLabel: string;
  dpLabel: string;
  sizeBreakdowns: LocalSizeBreakdown[];
  usedMatrix: boolean;
  activeTier: 'RETAIL' | 'WHOLESALE_12' | 'MODULAR';
  unavailableErrors: string[];
}

export interface LocalEstimateInput {
  model: PublicGarmentModelDto | null;
  fabric: PublicFabricDto | null;
  sizes: readonly PublicSizeDto[];
  quantities: Readonly<Record<number, number>>;
  selectedPrintSizes: readonly PublicPrintSizeDto[];
  config: Pick<PublicCatalogConfigDto, 'dpMinQty' | 'dpPercent'>;
  fabricPricelist?: FabricPricelistDto | null;
  printWholesale12Plus?: Readonly<Record<string, Rupiah | null>>;
}

function toRupiahInt(value: number): Rupiah {
  return Math.round(Number(value) || 0);
}

/**
 * Estimasi harga instan di browser memakai exact pricelist matrix bila tersedia,
 * atau fallback rumus modular. Sumber kebenaran akhir tetap dihitung server.
 */
export function estimateCustomLabPricing(input: LocalEstimateInput): LocalPricingEstimate {
  let totalQty = 0;
  for (const size of input.sizes) {
    const rawQty = input.quantities[size.id] ?? 0;
    if (Number.isInteger(rawQty) && rawQty > 0) {
      totalQty += rawQty;
    }
  }

  const useMatrix = Boolean(input.fabricPricelist && input.fabricPricelist.cells.length > 0);
  const cellMap =
    useMatrix && input.fabricPricelist ? buildPricelistCellMap(input.fabricPricelist.cells) : null;
  const firstPrintCode = input.selectedPrintSizes[0]?.code ?? PRICELIST_PLAIN_PRINT_CODE;
  const isWholesale = totalQty >= PRICELIST_WHOLESALE_MIN_QTY;

  const matrixExtraSpots: MatrixExtraSpotInput[] = useMatrix
    ? input.selectedPrintSizes.slice(1).map((spot) => ({
        retailPrice: toRupiahInt(spot.pricePerSpot),
        wholesale12PlusPrice:
          input.printWholesale12Plus?.[spot.code] ?? spot.wholesalePrice12Plus ?? null,
      }))
    : [];

  const basePrice = useMatrix ? 0 : input.model ? toRupiahInt(input.model.basePrice) : 0;
  const fabricAdditionalPrice = useMatrix
    ? 0
    : input.fabric
      ? toRupiahInt(input.fabric.additionalPrice)
      : 0;
  const printSpotsTotal = useMatrix
    ? matrixExtraSpots.reduce(
        (sum, spot) =>
          sum +
          (isWholesale && spot.wholesale12PlusPrice !== null
            ? spot.wholesale12PlusPrice
            : spot.retailPrice),
        0
      )
    : input.selectedPrintSizes.reduce((sum, spot) => sum + toRupiahInt(spot.pricePerSpot), 0);

  const sizeBreakdowns: LocalSizeBreakdown[] = [];
  const unavailableErrors: string[] = [];
  let subtotalAmount = 0;
  let activeTier: 'RETAIL' | 'WHOLESALE_12' | 'MODULAR' = useMatrix ? 'RETAIL' : 'MODULAR';

  if (input.model && input.fabric) {
    for (const size of input.sizes) {
      const rawQty = input.quantities[size.id] ?? 0;
      const qty = Number.isInteger(rawQty) && rawQty > 0 ? rawQty : 0;
      if (qty === 0) continue;

      if (useMatrix && cellMap) {
        const result = resolveMatrixUnitPrice({
          cell: cellMap.get(pricelistCellKey(size.code, firstPrintCode)),
          fabricQty: totalQty,
          extraSpots: matrixExtraSpots,
          sizeCode: size.code,
          printCode: firstPrintCode,
        });
        if (!result.ok) {
          unavailableErrors.push(result.reason);
          continue;
        }
        if (result.tier === 'WHOLESALE_12') {
          activeTier = 'WHOLESALE_12';
        }
        const lineTotal = qty * result.unitPrice;
        subtotalAmount += lineTotal;
        sizeBreakdowns.push({
          sizeId: size.id,
          sizeCode: size.code,
          qty,
          extraCharge: result.cellPrice,
          unitPrice: result.unitPrice,
          lineTotal,
          pricingTier: result.tier,
        });
      } else {
        const extraCharge = toRupiahInt(size.extraCharge);
        const unitPrice = basePrice + fabricAdditionalPrice + extraCharge + printSpotsTotal;
        const lineTotal = qty * unitPrice;
        subtotalAmount += lineTotal;
        sizeBreakdowns.push({
          sizeId: size.id,
          sizeCode: size.code,
          qty,
          extraCharge,
          unitPrice,
          lineTotal,
          pricingTier: 'MODULAR',
        });
      }
    }
  }

  const dpMinQty = Math.max(1, Math.round(Number(input.config.dpMinQty) || 1));
  const dpPercent = Math.min(99, Math.max(1, Math.round(Number(input.config.dpPercent) || 70)));
  const dpEligible = totalQty >= dpMinQty;
  const dpAmount = Math.round((subtotalAmount * dpPercent) / 100);
  const settlementAmount = subtotalAmount - dpAmount;

  return {
    basePrice,
    fabricAdditionalPrice,
    printSpotsTotal,
    totalQty,
    subtotalAmount,
    dpEligible,
    dpMinQty,
    dpPercent,
    dpAmount,
    settlementAmount,
    fullLabel: getPaymentSchemeLabel(PAYMENT_SCHEME.FULL),
    dpLabel: getPaymentSchemeLabel(PAYMENT_SCHEME.DP, dpPercent),
    sizeBreakdowns,
    usedMatrix: useMatrix,
    activeTier,
    unavailableErrors,
  };
}

export function resolveActivePaymentScheme(
  selectedScheme: PaymentScheme,
  dpEligible: boolean
): PaymentScheme {
  if (!dpEligible && selectedScheme === PAYMENT_SCHEME.DP) {
    return PAYMENT_SCHEME.FULL;
  }
  return selectedScheme;
}
