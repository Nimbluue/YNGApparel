import type { ModelColorVariantDto } from '@yng/shared';
import { useLanguage } from '../../context/LanguageContext';

interface ProductColorSwatchesProps {
  modelName: string;
  variants: readonly ModelColorVariantDto[];
  selectedVariantId: string | null;
  onSelectVariant: (variant: ModelColorVariantDto) => void;
  maxVisible?: number;
  className?: string;
}

/**
 * Titik swatch warna mini interaktif untuk kartu produk di Katalog & Koleksi Pilihan.
 * Hover atau klik akan langsung mengganti pratinjau foto warna produk pada kartu tersebut.
 */
export function ProductColorSwatches({
  modelName,
  variants,
  selectedVariantId,
  onSelectVariant,
  maxVisible = 5,
  className = '',
}: ProductColorSwatchesProps) {
  const { t } = useLanguage();

  if (variants.length < 2) {
    return null;
  }

  const visible = variants.slice(0, maxVisible);
  const remainingCount = variants.length - visible.length;

  return (
    <div
      className={`mt-2 flex flex-wrap items-center gap-1.5 ${className}`}
      role="group"
      aria-label={t('catalog.colorsCount', { count: variants.length })}
    >
      {visible.map((variant) => {
        const isActive = selectedVariantId === variant.id;
        return (
          <button
            key={variant.id}
            type="button"
            title={variant.name}
            aria-label={t('catalog.colorVariantAria', {
              color: variant.name,
              model: modelName,
            })}
            aria-pressed={isActive}
            onMouseEnter={() => onSelectVariant(variant)}
            onFocus={() => onSelectVariant(variant)}
            onClick={() => onSelectVariant(variant)}
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full border transition-transform ${
              isActive
                ? 'scale-110 border-ink ring-1 ring-ink ring-offset-1'
                : 'border-neutral-300 hover:scale-105 hover:border-ink'
            }`}
          >
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border border-black/10"
              style={{ backgroundColor: variant.hexCode }}
            />
          </button>
        );
      })}
      {remainingCount > 0 ? (
        <span
          title={t('catalog.moreColors', { count: remainingCount })}
          className="font-mono text-[10px] font-medium text-muted tabular-nums"
        >
          +{remainingCount}
        </span>
      ) : null}
    </div>
  );
}
