import type { PublicSizeDto } from '@yng/shared';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';

interface SizeMatrixProps {
  sizes: readonly PublicSizeDto[];
  quantities: Readonly<Record<number, number>>;
  onChangeQuantity: (sizeId: number, nextQty: number) => void;
}

export function SizeMatrix({ sizes, quantities, onChangeQuantity }: SizeMatrixProps) {
  const { pick } = useLanguage();
  const totalQty = sizes.reduce((sum, size) => sum + Math.max(0, quantities[size.id] ?? 0), 0);

  if (sizes.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-line-strong bg-parchment p-4 text-sm text-ink-muted">
        {pick('Daftar ukuran belum tersedia di katalog.', 'Size matrix is not available yet.')}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="divide-y divide-line overflow-hidden rounded-sm border border-line bg-surface">
        {sizes.map((size) => {
          const qty = Math.max(0, quantities[size.id] ?? 0);
          return (
            <div
              key={size.id}
              className="flex items-center justify-between gap-2 px-3.5 py-3 sm:px-4"
            >
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-ink sm:text-base">
                  {size.code}
                </p>
                <p className="text-xs text-ink-muted">
                  {size.extraCharge > 0 ? (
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
                  aria-label={pick(`Jumlah ukuran ${size.code}`, `Quantity for size ${size.code}`)}
                  value={qty}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    const safeQty =
                      Number.isFinite(parsed) && parsed > 0 ? Math.min(100000, parsed) : 0;
                    onChangeQuantity(size.id, safeQty);
                  }}
                  className="tabular-price no-spinner h-11 w-14 rounded-sm border border-line bg-parchment px-1.5 text-center text-sm font-semibold text-ink focus:border-ink focus:bg-surface focus:outline-none sm:w-16"
                />

                <button
                  type="button"
                  onClick={() => onChangeQuantity(size.id, Math.min(100000, qty + 1))}
                  aria-label={pick(`Tambah ukuran ${size.code}`, `Increase size ${size.code}`)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-line-strong bg-surface text-lg font-medium text-ink transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.985]"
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
