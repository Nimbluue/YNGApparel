import type { FabricPricelistDto, UnisexSizeChartDto } from '@yng/shared';
import { Maximize2, Minimize2, Ruler, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export interface SizeChartModalProps {
  open: boolean;
  onClose: () => void;
  categoryName?: string | null;
  categoryImageUrl?: string | null;
  fabricPricelist?: FabricPricelistDto | null;
  unisexSizeChart?: UnisexSizeChartDto | null;
}

/**
 * Modal Panduan Ukuran ter-upgrade:
 * - Gambar Size Chart diambil dari DB (`category.sizeChartImageUrl`) + zoom klik/tap.
 * - Tabel dimensi presisi (cm) dari `fabric.sizeChartRows` (atau fallback `unisexSizeCharts`).
 * - Desktop (`>= lg`): modal terpusat; Mobile (`< lg`): Bottom Sheet `max-h-[88dvh] rounded-t-2xl`.
 */
export function SizeChartModal({
  open,
  onClose,
  categoryName,
  categoryImageUrl,
  fabricPricelist,
  unisexSizeChart,
}: SizeChartModalProps) {
  const { pick } = useLanguage();
  const [imageZoomed, setImageZoomed] = useState(false);

  useBodyScrollLock(open);
  useEscapeKey(open, () => {
    if (imageZoomed) {
      setImageZoomed(false);
    } else {
      onClose();
    }
  });

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const fabricRows = fabricPricelist?.sizeChartRows ?? [];
  const unisexRows = unisexSizeChart?.rows ?? [];
  const toleranceLabel = unisexSizeChart?.toleranceCm ?? '1–2 cm';
  const headerTitle = categoryName
    ? pick(`Panduan Ukuran — ${categoryName}`, `Size Guide — ${categoryName}`)
    : pick('Panduan Ukuran Resmi', 'Official Size Guide');

  return createPortal(
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[999] flex items-end justify-center bg-black/60 backdrop-blur-[2px] lg:items-center lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
      onClick={onClose}
    >
      <div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-black/15 bg-surface shadow-2xl lg:max-w-2xl lg:rounded-sm lg:border lg:border-line"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 lg:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-black/20" />
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              YNG Apparel Studio · {pick('Standar Ukuran', 'Sizing Reference')}
            </p>
            <h2 className="mt-0.5 flex items-center gap-2 font-display text-base font-semibold text-ink sm:text-lg">
              <Ruler
                size={16}
                strokeWidth={1.6}
                className="shrink-0 text-crimson"
                aria-hidden="true"
              />
              <span className="truncate">{headerTitle}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={pick('Tutup panduan ukuran', 'Close size guide')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-line bg-surface text-ink transition-colors hover:border-ink hover:bg-parchment lg:h-9 lg:w-9"
          >
            <X size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          data-lenis-prevent
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-[calc(20px+env(safe-area-inset-bottom))] sm:px-6 sm:py-5"
        >
          {/* 1. Gambar Size Chart dari Database (bila ada) */}
          {categoryImageUrl ? (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-sm border border-line bg-stone">
                <img
                  src={categoryImageUrl}
                  alt={headerTitle}
                  onClick={() => setImageZoomed((prev) => !prev)}
                  className={`w-full cursor-zoom-in object-contain transition-transform duration-300 ${
                    imageZoomed ? 'max-h-none scale-100 cursor-zoom-out' : 'max-h-[42vh]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setImageZoomed((prev) => !prev)}
                  className="absolute bottom-2.5 right-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border border-black/20 bg-surface/95 px-2.5 py-1 font-sans text-[11px] font-semibold text-ink shadow-sm backdrop-blur-sm hover:border-ink"
                >
                  {imageZoomed ? (
                    <>
                      <Minimize2 size={13} aria-hidden="true" />
                      <span>{pick('Perkecil', 'Shrink')}</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 size={13} aria-hidden="true" />
                      <span>{pick('Perbesar Gambar', 'Zoom Image')}</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                {pick(
                  'Ketuk gambar untuk memperbesar diagram ukuran kategori.',
                  'Tap image to enlarge the category measurement diagram.'
                )}
              </p>
            </div>
          ) : null}

          {/* 2. Tabel Dimensi Presisi (cm) dari bahan aktif atau fallback unisex */}
          {fabricRows.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-ink">
                  {fabricPricelist?.name}
                </h3>
                <span className="rounded-[2px] border border-line bg-parchment px-2 py-0.5 font-sans text-[11px] font-medium text-ink-muted">
                  {pick(`Toleransi ${toleranceLabel}`, `Tolerance ${toleranceLabel}`)}
                </span>
              </div>

              <div className="overflow-x-auto rounded-sm border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-line bg-parchment/80 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      <th className="px-3.5 py-2.5">{pick('Ukuran', 'Size')}</th>
                      <th className="px-3.5 py-2.5 text-right">
                        {pick('Lebar × Panjang (cm)', 'Width × Length (cm)')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {fabricRows.map((row) => (
                      <tr key={row.sizeCode} className="hover:bg-parchment/40">
                        <td className="px-3.5 py-2 font-display font-semibold text-ink">
                          {row.sizeCode}
                        </td>
                        <td className="px-3.5 py-2 text-right font-sans text-ink tabular-nums">
                          {row.dimensionsCm.replace(/x/gi, ' × ')} cm
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : unisexRows.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-ink">
                  {unisexSizeChart?.title ?? pick('Tabel Dimensi Unisex', 'Unisex Dimension Chart')}
                </h3>
                <span className="rounded-[2px] border border-line bg-parchment px-2 py-0.5 font-sans text-[11px] font-medium text-ink-muted">
                  {pick(`Toleransi ${toleranceLabel}`, `Tolerance ${toleranceLabel}`)}
                </span>
              </div>

              <div className="overflow-x-auto rounded-sm border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-line bg-parchment/80 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      <th className="px-3.5 py-2.5">{pick('Ukuran', 'Size')}</th>
                      <th className="px-3.5 py-2.5 text-right">
                        {pick('Lebar (cm)', 'Width (cm)')}
                      </th>
                      <th className="px-3.5 py-2.5 text-right">
                        {pick('Panjang (cm)', 'Length (cm)')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {unisexRows.map((row) => (
                      <tr key={row.size} className="hover:bg-parchment/40">
                        <td className="px-3.5 py-2 font-display font-semibold text-ink">
                          {row.size}
                        </td>
                        <td className="px-3.5 py-2 text-right font-sans text-ink tabular-nums">
                          {row.widthCm} cm
                        </td>
                        <td className="px-3.5 py-2 text-right font-sans text-ink tabular-nums">
                          {row.lengthCm} cm
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* Catatan Bahan & Toleransi Jahit */}
          <div className="space-y-1.5 rounded-sm border border-line bg-parchment/70 p-3.5 text-xs leading-relaxed text-ink-muted">
            <p>
              <strong className="font-semibold text-ink">
                {pick('Cara ukur & toleransi:', 'Measuring & tolerance:')}
              </strong>{' '}
              {pick(
                `Toleransi potongan dan jahitan studio ±${toleranceLabel}. Lebar diukur mendatar dari ketiak kiri ke ketiak kanan.`,
                `Studio cut & sewing tolerance ±${toleranceLabel}. Width is measured flat across chest from armpit to armpit.`
              )}
            </p>
            {fabricPricelist?.notes ? (
              <p className="text-ink">
                <strong className="font-semibold">{pick('Catatan bahan:', 'Fabric note:')}</strong>{' '}
                {fabricPricelist.notes}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
