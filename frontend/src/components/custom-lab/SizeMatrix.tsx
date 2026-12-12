import {
  PRICELIST_PLAIN_PRINT_CODE,
  PRICELIST_WHOLESALE_MIN_QTY,
  buildPricelistCellMap,
  pricelistCellKey,
  resolveMatrixUnitPrice,
  type FabricPricelistDto,
  type MatrixExtraSpotInput,
  type PublicPrintSizeDto,
  type PublicSizeDto,
  type Rupiah,
} from '@yng/shared';
import { useMemo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';

interface SizeMatrixProps {
  sizes: readonly PublicSizeDto[];
  quantities: Readonly<Record<number, number>>;
  onChangeQuantity: (sizeId: number, nextQty: number) => void;
  fabricPricelist?: FabricPricelistDto | null;
  selectedPrintSizes?: readonly PublicPrintSizeDto[];
  printWholesale12Plus?: Readonly<Record<string, Rupiah | null>>;
}

export function SizeMatrix({
  sizes,
  quantities,
  onChangeQuantity,
  fabricPricelist,
  selectedPrintSizes = [],
  printWholesale12Plus,
}: SizeMatrixProps) {
  const { pick } = useLanguage();
  const totalQty = sizes.reduce((sum, size) => sum + Math.max(0, quantities[size.id] ?? 0), 0);

  const hasMatrix = Boolean(fabricPricelist && fabricPricelist.cells.length > 0);
  const cellMap = useMemo(
    () => (hasMatrix && fabricPricelist ? buildPricelistCellMap(fabricPricelist.cells) : null),
    [hasMatrix, fabricPricelist]
  );

  const matrixKnownSizes = useMemo(() => {
    if (!fabricPricelist) return null;
    const set = new Set<string>();
    for (const r of fabricPricelist.sizeChartRows) set.add(r.sizeCode);
    for (const c of fabricPricelist.cells) set.add(c.sizeCode);
    return set.size > 0 ? set : null;
  }, [fabricPricelist]);

  const firstPrintCode = selectedPrintSizes[0]?.code ?? PRICELIST_PLAIN_PRINT_CODE;
  const extraSpots: MatrixExtraSpotInput[] = useMemo(
    () =>
      selectedPrintSizes.slice(1).map((spot) => ({
        retailPrice: Math.round(Number(spot.pricePerSpot) || 0),
        wholesale12PlusPrice:
          printWholesale12Plus?.[spot.code] ?? spot.wholesalePrice12Plus ?? null,
      })),
    [selectedPrintSizes, printWholesale12Plus]
  );

  const visibleSizes = useMemo(() => {
    if (!hasMatrix || !matrixKnownSizes) return sizes;
    return sizes.filter((s) => matrixKnownSizes.has(s.code) || (quantities[s.id] ?? 0) > 0);
  }, [hasMatrix, matrixKnownSizes, sizes, quantities]);

  if (visibleSizes.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-line-strong bg-parchment p-4 text-sm text-ink-muted">
        {pick('Daftar ukuran belum tersedia di katalog.', 'Size matrix is not available yet.')}
      </p>
    );
  }

  const isWholesale = totalQty >= PRICELIST_WHOLESALE_MIN_QTY;

  return (
    <div className="space-y-3">
      {hasMatrix && isWholesale ? (
        <div className="flex items-center justify-between gap-2 rounded-sm border border-emerald-700/25 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900">
          <span className="font-semibold">
            {pick('Tarif Grosir 12+ Pcs Aktif', 'Wholesale 12+ Pcs Rate Active')}
          </span>
          <span className="tabular-price font-medium">{totalQty} pcs</span>
        </div>
      ) : null}

      <div className="divide-y divide-line overflow-hidden rounded-sm border border-line bg-surface">
        {visibleSizes.map((size) => {
          const qty = Math.max(0, quantities[size.id] ?? 0);
          const matrixResolution =
            hasMatrix && cellMap
              ? resolveMatrixUnitPrice({
                  cell: cellMap.get(pricelistCellKey(size.code, firstPrintCode)),
                  fabricQty: totalQty,
                  extraSpots,
                  sizeCode: size.code,
                  printCode: firstPrintCode,
                })
              : null;
          const isUnavailable = matrixResolution !== null && !matrixResolution.ok;

          return (
            <div
              key={size.id}
              className={`flex items-center justify-between gap-2 px-3.5 py-3 sm:px-4 ${
                isUnavailable ? 'bg-parchment/60 opacity-65' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-semibold text-ink sm:text-base">
                    {size.code}
                  </p>
                  {matrixResolution &&
                  matrixResolution.ok &&
                  matrixResolution.tier === 'WHOLESALE_12' ? (
                    <span className="rounded-[2px] bg-emerald-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.04em] text-emerald-800">
                      12+
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-ink-muted">
                  {matrixResolution ? (
                    matrixResolution.ok ? (
                      <span className="tabular-price font-medium text-ink">
                        {formatRupiah(matrixResolution.unitPrice)} / pcs
                      </span>
                    ) : (
                      <span className="font-medium text-status-err">
                        {pick('Tidak tersedia', 'Unavailable')}
                      </span>
                    )
                  ) : size.extraCharge > 0 ? (
                    <span className="tabular-price">+{formatRupiah(size.extraCharge)}</span>
                  ) : (
                    pick('Harga standar', 'Standard rate')
                  )}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeQuantity(size.id, Math.max(0, qty - 1))}
                  disabled={qty === 0}
                  aria-label={pick(`Kurangi ukuran ${size.code}`, `Decrease size ${size.code}`)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-line-strong bg-surface text-lg font-medium text-ink transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100"
                >
                  −
                </button>

                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  inputMode="numeric"
                  disabled={isUnavailable && qty === 0}
                  aria-label={pick(`Jumlah ukuran ${size.code}`, `Quantity for size ${size.code}`)}
                  value={qty}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    const safeQty =
                      Number.isFinite(parsed) && parsed > 0 ? Math.min(100000, parsed) : 0;
                    onChangeQuantity(size.id, safeQty);
                  }}
                  className="input-sharp tabular-price no-spinner h-11 w-14 rounded-sm px-1.5 text-center font-semibold disabled:cursor-not-allowed sm:w-16"
                />

                <button
                  type="button"
                  onClick={() => onChangeQuantity(size.id, Math.min(100000, qty + 1))}
                  disabled={isUnavailable}
                  aria-label={pick(`Tambah ukuran ${size.code}`, `Increase size ${size.code}`)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-line-strong bg-surface text-lg font-medium text-ink transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between rounded-sm border border-line bg-parchment px-4 py-3">
        <span className="text-sm font-medium text-ink-muted">
          {pick('Total Pesanan', 'Order Total')}
        </span>
        <span className="tabular-price rounded-sm bg-ink px-3 py-1 text-xs font-semibold text-white">
          {totalQty} pcs
        </span>
      </div>
    </div>
  );
}
