import type { ExtraLineDto, Rupiah } from '@yng/shared';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';

export interface OrderExtrasSummaryBlockProps {
  extras?: readonly ExtraLineDto[] | null;
  extrasTotal?: Rupiah | null;
  forceIndonesian?: boolean;
}

/**
 * Menampilkan rincian item Tambahan (Extra) di dalam blok ringkasan tagihan Obsidian.
 */
export function OrderExtrasSummaryBlock({
  extras,
  extrasTotal,
  forceIndonesian = false,
}: OrderExtrasSummaryBlockProps) {
  const { pick } = useLanguage();
  if (!extras || extras.length === 0) {
    return null;
  }

  const label = (idText: string, enText: string) =>
    forceIndonesian ? idText : pick(idText, enText);
  const resolvedTotal =
    typeof extrasTotal === 'number' && extrasTotal > 0
      ? extrasTotal
      : extras.reduce((sum, item) => sum + item.lineTotal, 0);

  return (
    <div className="space-y-1.5 rounded-sm border border-white/10 bg-white/5 px-3 py-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 font-semibold text-[#F5F3EF]">
        <span>{label('Tambahan (Extra)', 'Add-ons (Extra)')}</span>
        <span className="tabular-price">{formatRupiah(resolvedTotal)}</span>
      </div>
      <div className="space-y-1 text-[11px] text-neutral-300">
        {extras.map((extra) => (
          <div key={extra.slug} className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              {extra.name} × <span className="tabular-price">{extra.qty}</span> {extra.unitLabel}
              {extra.dieCutEyes > 0 ? (
                <span className="text-neutral-400">
                  {' '}
                  ({label(`die cut ${extra.dieCutEyes} mata`, `${extra.dieCutEyes} die-cut pcs`)})
                </span>
              ) : null}
            </span>
            <span className="tabular-price shrink-0 font-medium text-white">
              {formatRupiah(extra.lineTotal)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
