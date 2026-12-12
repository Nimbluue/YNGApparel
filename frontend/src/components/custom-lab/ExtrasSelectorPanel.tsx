import {
  calculateExtraLines,
  MASTER_EXTRA_GROUP,
  MAX_EXTRA_QTY,
  type ExtraSelectionInput,
  type MasterExtraDto,
} from '@yng/shared';
import { ChevronDown, Minus, PackagePlus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatRupiah } from '../../utils/formatRupiah';

export interface ExtrasSelectorPanelProps {
  extras: readonly MasterExtraDto[];
  selections: readonly ExtraSelectionInput[];
  onChange: (next: ExtraSelectionInput[]) => void;
  defaultOpen?: boolean;
}

/**
 * Panel opsional "Tambahan Kemasan & Merchandise (Extra)" untuk alur Checkout / Custom Lab.
 * Mematuhi `minQty` tiap item (contoh Pouch Zipper min 300 pcs) dan surcharge die-cut Stiker.
 */
export function ExtrasSelectorPanel({
  extras,
  selections,
  onChange,
  defaultOpen = false,
}: ExtrasSelectorPanelProps) {
  const { pick } = useLanguage();
  const [expanded, setExpanded] = useState(defaultOpen || selections.length > 0);

  const selectionMap = useMemo(() => {
    const map = new Map<string, ExtraSelectionInput>();
    for (const s of selections) {
      map.set(s.slug, s);
    }
    return map;
  }, [selections]);

  const calculation = useMemo(() => calculateExtraLines(extras, selections), [extras, selections]);

  if (extras.length === 0) {
    return null;
  }

  function updateItem(extra: MasterExtraDto, nextQty: number, nextEyes?: number): void {
    const cleanQty = Math.min(MAX_EXTRA_QTY, Math.max(0, Math.floor(nextQty)));
    const current = selectionMap.get(extra.slug);
    const filtered = selections.filter((s) => s.slug !== extra.slug);
    if (cleanQty <= 0) {
      onChange(filtered);
      return;
    }
    const clampedQty = Math.max(extra.minQty, cleanQty);
    const eyesValue =
      extra.dieCutSurchargePer100 !== null
        ? Math.max(0, Math.min(MAX_EXTRA_QTY, Math.floor(nextEyes ?? current?.dieCutEyes ?? 0)))
        : undefined;
    onChange([
      ...filtered,
      {
        slug: extra.slug,
        qty: clampedQty,
        ...(eyesValue !== undefined && eyesValue > 0 ? { dieCutEyes: eyesValue } : {}),
      },
    ]);
  }

  const packagingItems = extras.filter((e) => e.groupType === MASTER_EXTRA_GROUP.PACKAGING);
  const merchItems = extras.filter((e) => e.groupType === MASTER_EXTRA_GROUP.MERCHANDISE);
  const groups = [
    {
      key: 'packaging',
      title: pick('Kemasan & Branding', 'Packaging & Branding'),
      items: packagingItems,
    },
    {
      key: 'merchandise',
      title: pick('Merchandise Pendukung', 'Studio Merchandise'),
      items: merchItems,
    },
  ].filter((g) => g.items.length > 0);

  const selectedCount = selections.length;
  const totalExtraAmount = calculation.ok ? calculation.total : 0;

  return (
    <section className="overflow-hidden rounded-sm border border-line bg-surface">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-parchment/50 sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-line bg-parchment text-ink">
            <PackagePlus size={16} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-ink sm:text-base">
                {pick(
                  'Tambahan Kemasan & Merchandise (Extra)',
                  'Packaging & Merchandise Add-ons (Extra)'
                )}
              </h3>
              {selectedCount > 0 ? (
                <span className="rounded-full bg-crimson px-2 py-0.5 font-sans text-[10px] font-semibold text-white tabular-nums">
                  {selectedCount} {pick('dipilih', 'selected')} · {formatRupiah(totalExtraAmount)}
                </span>
              ) : (
                <span className="rounded-[2px] border border-line bg-parchment px-2 py-0.5 font-sans text-[10px] font-medium text-ink-muted">
                  {pick('Opsional', 'Optional')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              {pick(
                'Pouch, box die cut, hangtag, stiker A3+, tumbler, mug, dan topi.',
                'Pouch, die-cut box, hangtags, A3+ stickers, tumbler, mug, and cap.'
              )}
            </p>
          </div>
        </div>
        <ChevronDown
          size={18}
          strokeWidth={1.6}
          className={`shrink-0 text-ink-muted transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {expanded ? (
        <div className="space-y-5 border-t border-line p-4 sm:p-5">
          {groups.map((group) => (
            <div key={group.key} className="space-y-2.5">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                {group.title}
              </p>

              <div className="divide-y divide-line rounded-sm border border-line bg-parchment/30">
                {group.items.map((extra) => {
                  const sel = selectionMap.get(extra.slug);
                  const qty = sel?.qty ?? 0;
                  const isSelected = qty > 0;
                  const eyes = sel?.dieCutEyes ?? 0;
                  const surcharge =
                    isSelected && extra.dieCutSurchargePer100 !== null && eyes > 0
                      ? Math.ceil(eyes / 100) * extra.dieCutSurchargePer100
                      : 0;
                  const lineTotal = qty * extra.unitPrice + surcharge;
                  const step = extra.minQty >= 50 ? 50 : 1;

                  return (
                    <div key={extra.slug} className="space-y-2.5 p-3.5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-semibold text-ink">
                              {extra.name}
                            </span>
                            {extra.minQty > 1 ? (
                              <span className="rounded-[2px] border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-800">
                                Min. {extra.minQty} {extra.unitLabel}
                              </span>
                            ) : null}
                          </div>
                          <p className="font-sans text-xs font-semibold text-ink tabular-nums">
                            {formatRupiah(extra.unitPrice)} / {extra.unitLabel}
                            {isSelected ? (
                              <span className="ml-2 font-bold text-crimson">
                                · Subtotal {formatRupiah(lineTotal)}
                              </span>
                            ) : null}
                          </p>
                          {extra.notes ? (
                            <p className="text-[11px] leading-relaxed text-ink-muted">
                              {extra.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!isSelected) return;
                              if (qty <= extra.minQty) {
                                updateItem(extra, 0);
                              } else {
                                updateItem(extra, Math.max(extra.minQty, qty - step));
                              }
                            }}
                            disabled={!isSelected}
                            aria-label={pick(`Kurangi ${extra.name}`, `Decrease ${extra.name}`)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-line-strong bg-surface text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Minus size={15} aria-hidden="true" />
                          </button>

                          <input
                            type="number"
                            min={0}
                            max={MAX_EXTRA_QTY}
                            inputMode="numeric"
                            aria-label={pick(`Jumlah ${extra.name}`, `Quantity for ${extra.name}`)}
                            value={qty}
                            onChange={(e) => {
                              const raw = Number.parseInt(e.target.value, 10);
                              if (!Number.isFinite(raw) || raw <= 0) {
                                updateItem(extra, 0);
                              } else {
                                updateItem(extra, Math.max(extra.minQty, raw));
                              }
                            }}
                            className="input-sharp tabular-price no-spinner h-11 w-16 px-1.5 text-center font-semibold"
                          />

                          <button
                            type="button"
                            onClick={() => {
                              if (!isSelected) {
                                updateItem(extra, extra.minQty);
                              } else {
                                updateItem(extra, qty + step);
                              }
                            }}
                            aria-label={pick(`Tambah ${extra.name}`, `Increase ${extra.name}`)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-line-strong bg-surface text-ink transition-colors hover:border-ink"
                          >
                            <Plus size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isSelected && extra.dieCutSurchargePer100 !== null ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-sm border border-line bg-surface px-3 py-2.5 text-xs">
                          <span className="font-semibold text-ink">
                            {pick('Opsi Cutting:', 'Cutting Option:')}
                          </span>
                          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5">
                            <input
                              type="radio"
                              name={`cut-${extra.slug}`}
                              checked={eyes === 0}
                              onChange={() => updateItem(extra, qty, 0)}
                              className="h-4 w-4 accent-crimson"
                            />
                            <span>{pick('Manual (Gratis)', 'Manual (Free)')}</span>
                          </label>
                          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5">
                            <input
                              type="radio"
                              name={`cut-${extra.slug}`}
                              checked={eyes > 0}
                              onChange={() => updateItem(extra, qty, eyes > 0 ? eyes : 100)}
                              className="h-4 w-4 accent-crimson"
                            />
                            <span>
                              {pick(
                                `Die Cut Mesin (+${formatRupiah(extra.dieCutSurchargePer100)}/100 mata)`,
                                `Machine Die Cut (+${formatRupiah(extra.dieCutSurchargePer100)}/100 pcs)`
                              )}
                            </span>
                          </label>
                          {eyes > 0 ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={MAX_EXTRA_QTY}
                                inputMode="numeric"
                                value={eyes}
                                onChange={(e) => {
                                  const v = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                                  updateItem(extra, qty, v);
                                }}
                                aria-label={pick('Jumlah mata stiker', 'Sticker die-cut count')}
                                className="input-sharp tabular-price no-spinner h-11 w-20 px-2 text-center"
                              />
                              <span className="text-ink-muted">
                                {pick('mata', 'pcs')} (+{formatRupiah(surcharge)})
                              </span>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
