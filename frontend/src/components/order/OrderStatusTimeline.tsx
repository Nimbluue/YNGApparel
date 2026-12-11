import {
  PRODUCTION_STATUS,
  type FulfillmentType,
  type OrderStatusHistoryDto,
  type ProductionStatus,
} from '@yng/shared';
import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLanguage, type Locale } from '../../context/LanguageContext';
import {
  formatLocalizedWibDateTime,
  getLocalizedProductionStatusLabel,
  localizeOrderHistoryNote,
} from '../../utils/localizedLabels';

function resolveHistoryStageLabel(
  rawStatus: string,
  fulfillmentType: FulfillmentType,
  locale: Locale
): string {
  if (Object.values(PRODUCTION_STATUS).includes(rawStatus as ProductionStatus)) {
    return getLocalizedProductionStatusLabel(
      rawStatus as ProductionStatus,
      fulfillmentType,
      locale
    );
  }
  return rawStatus;
}

const DEFAULT_VISIBLE_ENTRIES = 3;

export interface OrderStatusTimelineProps {
  entries: OrderStatusHistoryDto[];
  fulfillmentType: FulfillmentType;
  eyebrow: string;
  title: string;
}

/**
 * Linimasa progres pesanan bergaya Vertical Connected Timeline Rail
 * (garis vertikal halus tanpa tumpukan kotak abu-abu per baris, urut terbaru di atas).
 */
export function OrderStatusTimeline({
  entries,
  fulfillmentType,
  eyebrow,
  title,
}: OrderStatusTimelineProps) {
  const { locale, t } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  // Backend mengembalikan riwayat urut ascending (paling awal -> terbaru); balik agar terbaru di atas
  const orderedEntries = useMemo(() => [...entries].reverse(), [entries]);

  if (orderedEntries.length === 0) {
    return null;
  }

  const hiddenCount = Math.max(0, orderedEntries.length - DEFAULT_VISIBLE_ENTRIES);
  const visibleEntries =
    expanded || hiddenCount === 0
      ? orderedEntries
      : orderedEntries.slice(0, DEFAULT_VISIBLE_ENTRIES);

  return (
    <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
      <div className="border-b border-line pb-4">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-1 font-display text-lg font-semibold text-ink">{title}</h2>
      </div>

      <ol className="relative mt-5 space-y-5 pl-6">
        <span aria-hidden="true" className="absolute bottom-2 left-[4.5px] top-2 w-px bg-line" />

        {visibleEntries.map((entry, idx) => {
          const isLatest = idx === 0;
          const localizedNote = localizeOrderHistoryNote(entry.notes, locale);
          const stageTitle = resolveHistoryStageLabel(entry.toStatus, fulfillmentType, locale);

          return (
            <li key={`${entry.createdAt}-${entry.toStatus}-${idx}`} className="relative">
              <span
                aria-hidden="true"
                className={`absolute -left-6 top-1.5 rounded-full ${
                  isLatest
                    ? 'h-2.5 w-2.5 bg-crimson ring-4 ring-crimson/15'
                    : 'ml-[1px] h-2 w-2 bg-ink'
                }`}
              />

              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <p
                  className={`font-sans text-xs font-semibold sm:text-[13px] ${
                    isLatest ? 'text-ink' : 'text-ink/85'
                  }`}
                >
                  {stageTitle}
                </p>
                <span className="shrink-0 font-sans text-[11px] text-ink-muted tabular-nums">
                  {formatLocalizedWibDateTime(entry.createdAt, locale)}
                </span>
              </div>

              {localizedNote ? (
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{localizedNote}</p>
              ) : null}
            </li>
          );
        })}
      </ol>

      {hiddenCount > 0 ? (
        <div className="mt-4 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-1.5 font-sans text-xs font-semibold text-ink transition-colors duration-[180ms] hover:text-crimson"
          >
            <span>
              {expanded
                ? t('orders.timelineHideEarlier')
                : t('orders.timelineShowEarlier', { count: hiddenCount })}
            </span>
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      ) : null}
    </section>
  );
}
