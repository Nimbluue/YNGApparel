import {
  MODEL_COLOR_MODE,
  type ModelColorMode,
  type ModelColorVariantDto,
  type PublicFabricColorDto,
} from '@yng/shared';
import { useLanguage } from '../../context/LanguageContext';

interface ColorPickerProps {
  colorMode?: ModelColorMode;
  colors: readonly PublicFabricColorDto[];
  selectedColorId: number | null;
  variants?: readonly ModelColorVariantDto[];
  selectedVariantId?: string | null;
  defaultColorName?: string | null;
  defaultColorHex?: string | null;
  allowCustomColor?: boolean;
  isCustomColor: boolean;
  customColorName: string;
  customColorHex: string;
  onSelectPresetColor: (colorId: number) => void;
  onSelectVariant?: (variantId: string) => void;
  onSelectCustomColor: () => void;
  onClearCustomColor?: () => void;
  onChangeCustomColorName: (value: string) => void;
  onChangeCustomColorHex: (value: string) => void;
  disabled?: boolean;
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function ColorPicker({
  colorMode = MODEL_COLOR_MODE.FABRIC_PRESET,
  colors,
  selectedColorId,
  variants = [],
  selectedVariantId = null,
  defaultColorName = null,
  defaultColorHex = null,
  allowCustomColor,
  isCustomColor,
  customColorName,
  customColorHex,
  onSelectPresetColor,
  onSelectVariant,
  onSelectCustomColor,
  onClearCustomColor,
  onChangeCustomColorName,
  onChangeCustomColorHex,
  disabled = false,
}: ColorPickerProps) {
  const { t, pick } = useLanguage();
  const trimmedHex = customColorHex.trim();
  const isHexInvalid = trimmedHex.length > 0 && !HEX_COLOR_REGEX.test(trimmedHex);
  const canUseCustomColor = allowCustomColor ?? colorMode === MODEL_COLOR_MODE.FABRIC_PRESET;

  const customColorForm = isCustomColor ? (
    <div className="space-y-4 rounded-sm border border-line bg-parchment p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="custom-color-name" className="block text-xs font-semibold text-ink">
            {pick('Nama Warna Custom *', 'Custom Color Name *')}
          </label>
          <input
            id="custom-color-name"
            type="text"
            maxLength={50}
            value={customColorName}
            onChange={(event) => onChangeCustomColorName(event.target.value)}
            placeholder={pick(
              'Contoh: Hijau Sage / Dusty Pink',
              'Example: Sage Green / Dusty Pink'
            )}
            className="input-sharp mt-1.5"
          />
          {customColorName.trim().length === 0 ? (
            <p className="mt-1 text-xs text-ink-muted">
              {pick(
                'Wajib diisi agar warna dapat dikonfirmasi.',
                'Required so the color can be confirmed.'
              )}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="custom-color-hex" className="block text-xs font-semibold text-ink">
            {pick('Kode Warna Hex (Opsional)', 'Hex Color Code (Optional)')}
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-10 w-10 shrink-0 rounded-sm border border-line-strong bg-surface"
              style={HEX_COLOR_REGEX.test(trimmedHex) ? { backgroundColor: trimmedHex } : undefined}
            />
            <input
              id="custom-color-hex"
              type="text"
              maxLength={7}
              value={customColorHex}
              onChange={(event) => onChangeCustomColorHex(event.target.value)}
              placeholder="#9CAF88"
              className={`input-sharp font-sans uppercase ${
                isHexInvalid ? 'border-status-err focus:border-status-err' : ''
              }`}
            />
          </div>
          {isHexInvalid ? (
            <p role="alert" className="mt-1 text-xs text-status-err">
              {pick(
                'Format kode warna harus #RRGGBB (contoh: #9CAF88).',
                'Color code format must be #RRGGBB (e.g. #9CAF88).'
              )}
            </p>
          ) : null}
        </div>
      </div>

      <p className="rounded-sm border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
        {pick(
          'Ketersediaan stok bahan untuk warna custom akan dikonfirmasi oleh admin melalui WhatsApp sebelum pesanan masuk proses cetak.',
          'Fabric stock availability for custom colors will be confirmed by admin via WhatsApp before printing starts.'
        )}
      </p>
    </div>
  ) : null;

  // â”€â”€ Mode 1: 1 Warna (Sesuai Foto Model / FIXED) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (colorMode === MODEL_COLOR_MODE.FIXED) {
    const fixedColorName = defaultColorName?.trim() || t('lab.colorMatchesPhoto');
    const fixedHex = defaultColorHex?.trim().toUpperCase() || null;

    if (!isCustomColor) {
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-parchment px-4 py-3">
            <h2
              id="step-color-heading"
              className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              {pick('Warna', 'Color')}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {fixedHex ? (
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: fixedHex }}
                  aria-hidden="true"
                />
              ) : null}
              <span className="font-display text-sm font-semibold text-ink">{fixedColorName}</span>
              <span className="rounded-sm border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                {t('lab.colorDefaultBadge')}
              </span>
            </div>
          </div>

          {canUseCustomColor ? (
            <button
              type="button"
              onClick={onSelectCustomColor}
              className="inline-flex min-h-[36px] items-center text-xs font-medium text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors duration-[180ms] hover:text-crimson hover:decoration-crimson"
            >
              {t('lab.colorRequestCustom')}
            </button>
          ) : null}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {onClearCustomColor ? (
          <button
            type="button"
            onClick={onClearCustomColor}
            className="inline-flex min-h-[36px] items-center rounded-sm border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment"
          >
            {t('lab.colorUseDefault')} ({fixedColorName})
          </button>
        ) : null}
        {customColorForm}
      </div>
    );
  }

  // â”€â”€ Mode 2: Multi-Varian Warna per Model (VARIANTS) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (colorMode === MODEL_COLOR_MODE.VARIANTS) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2.5">
          {variants.map((variant) => {
            const isSelected = !isCustomColor && selectedVariantId === variant.id;
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => onSelectVariant?.(variant.id)}
                aria-pressed={isSelected}
                className={`inline-flex min-h-touch max-w-full items-center gap-2.5 rounded-sm border px-3.5 py-2 text-left transition-colors duration-[180ms] ${
                  isSelected
                    ? 'border-ink bg-ink text-white'
                    : 'border-line-strong bg-surface text-ink hover:border-ink hover:bg-parchment'
                }`}
              >
                <span
                  className={`h-5 w-5 shrink-0 rounded-full border ${
                    isSelected ? 'border-white/35' : 'border-black/15'
                  }`}
                  style={{ backgroundColor: variant.hexCode }}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold sm:text-sm">{variant.name}</span>
              </button>
            );
          })}

          {canUseCustomColor ? (
            <button
              type="button"
              onClick={onSelectCustomColor}
              aria-pressed={isCustomColor}
              className={`inline-flex min-h-touch max-w-full items-center gap-2 rounded-sm border px-4 py-2 text-left text-xs font-semibold transition-colors duration-[180ms] sm:text-sm ${
                isCustomColor
                  ? 'border-ink bg-ink text-white'
                  : 'border-line-strong bg-parchment text-ink hover:border-ink'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-2.5 w-2.5 rounded-full border ${
                  isCustomColor ? 'border-white bg-white' : 'border-ink bg-transparent'
                }`}
              />
              {pick(
                'Warna custom (konfirmasi via WhatsApp)',
                'Custom color (confirm via WhatsApp)'
              )}
            </button>
          ) : null}
        </div>

        {variants.length === 0 && !isCustomColor ? (
          <p className="rounded-sm border border-dashed border-line-strong bg-parchment p-4 text-xs text-ink-muted">
            {t('lab.colorVariantsEmpty')}
          </p>
        ) : null}

        {customColorForm}
      </div>
    );
  }

  // â”€â”€ Mode 3: Warna Master Bahan (FABRIC_PRESET) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (disabled) {
    return (
      <div className="rounded-sm border border-dashed border-line-strong bg-parchment p-4 text-sm text-ink-muted">
        {pick(
          'Pilih bahan terlebih dahulu untuk menampilkan preset warna yang tersedia.',
          'Select a fabric first to view available preset colors.'
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2.5">
        {colors.map((color) => {
          const isSelected = !isCustomColor && selectedColorId === color.id;
          return (
            <button
              key={color.id}
              type="button"
              onClick={() => onSelectPresetColor(color.id)}
              aria-pressed={isSelected}
              className={`inline-flex min-h-touch max-w-full flex-wrap items-center gap-2 rounded-sm border px-3.5 py-2 text-left transition-colors duration-[180ms] ${
                isSelected
                  ? 'border-ink bg-ink text-white'
                  : 'border-line-strong bg-surface text-ink hover:border-ink hover:bg-parchment'
              }`}
            >
              <span
                className={`h-5 w-5 shrink-0 rounded-full border ${
                  isSelected ? 'border-white/35' : 'border-black/15'
                }`}
                style={{ backgroundColor: color.colorHex }}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold sm:text-sm">{color.colorName}</span>
              <span
                className={`font-sans text-[11px] ${
                  isSelected ? 'text-neutral-300' : 'text-ink-muted'
                }`}
              >
                {color.colorHex}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onSelectCustomColor}
          aria-pressed={isCustomColor}
          className={`inline-flex min-h-touch max-w-full items-center gap-2 rounded-sm border px-4 py-2 text-left text-xs font-semibold transition-colors duration-[180ms] sm:text-sm ${
            isCustomColor
              ? 'border-ink bg-ink text-white'
              : 'border-line-strong bg-parchment text-ink hover:border-ink'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-2.5 w-2.5 rounded-full border ${
              isCustomColor ? 'border-white bg-white' : 'border-ink bg-transparent'
            }`}
          />
          {pick('Warna custom (konfirmasi via WhatsApp)', 'Custom color (confirm via WhatsApp)')}
        </button>
      </div>

      {colors.length === 0 && !isCustomColor ? (
        <p className="text-xs text-ink-muted">
          {pick(
            'Belum ada preset warna pada bahan ini. Anda dapat memilih opsi warna custom di atas.',
            'No preset colors available for this fabric yet. You can choose the custom color option above.'
          )}
        </p>
      ) : null}

      {customColorForm}
    </div>
  );
}
